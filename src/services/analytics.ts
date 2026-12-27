/**
 * Progress analytics: every number on the Progress page is worked out here
 * from the records the app already keeps. Pure functions — no Vue, no
 * storage. Rules that apply everywhere:
 *
 *   • Only days from the challenge start up to today are counted. Future
 *     days are never "missed".
 *   • Today is still in progress: it adds to totals and counts for a goal
 *     once reached, but never against one.
 *   • Every day is judged by the plan and goals it had at the time. Where
 *     those goals weren't recorded yet, the result says so (`goalsKnown`).
 *   • "Nothing recorded" (null) is never treated as zero.
 */
import { attendance, exerciseKey, personalBestEvents, setCounts, setHasData, type Attendance, type PersonalBestEvent } from '@/services/fitness'
import type { GoalsOnDate } from '@/services/goals'
import { summarizeDay, summarizeWater } from '@/services/nutrition'
import type { DayFitnessPlan, WorkoutSession } from '@/types/fitness'
import type { LearningTopic, StudySession } from '@/types/learning'
import type { DayNutrition } from '@/types/nutrition'
import { average as averageKg, monthlyAverages, round1 as roundKg, sortEntries, weeklyAverages, weightProgress, type WeightProgress } from '@/services/weight'
import type { PeriodAverage, WeightEntry } from '@/types/weight'
import { addDaysISO, diffInDays, parseISODate, startOfWeek, toISODate, weekdayName, weekdayOf } from '@/utils/date'
import { percent } from '@/utils/progress'

/** A day counts towards the consistency streak from this share of its routine. */
export const STREAK_PERCENT = 60
/** The protein goal is met from 90% of the target (the rule used across the app: values are estimates). */
export const PROTEIN_GOAL_SHARE = 0.9
/** The calorie goal is met within 10% either side. */
export const CALORIE_TOLERANCE = 0.1

export interface AnalyticsSource {
  today: string
  challenge: { startDate: string; endDate: string; totalDays: number }
  goalsOn: (date: string) => GoalsOnDate
  topics: readonly LearningTopic[]
  /** Date a topic was completed (challenge time zone), or null. */
  completedOn: (topic: LearningTopic) => string | null
  /** Last day of the roadmap week a topic belongs to. */
  dueOn: (topic: LearningTopic) => string
  studySessions: readonly StudySession[]
  /** Study minutes planned for a day (0 = free day). */
  plannedStudyMinutes: (date: string) => number
  fitnessPlan: (date: string) => DayFitnessPlan
  workouts: readonly WorkoutSession[]
  recoveryDone: (date: string) => boolean
  nutritionDay: (date: string) => DayNutrition | null
  weights: readonly WeightEntry[]
  /** Checklist items done / planned that day (optional items count only when done). */
  routine: (date: string) => { done: number; total: number }
  /** Something was ticked on that day's checklist. */
  hasChecklist: (date: string) => boolean
}

// ── Date ranges ─────────────────────────────────────────────────────────────

export type RangePreset = 'last7' | 'last30' | 'week' | 'month' | 'previousMonth' | 'challenge' | 'custom'

export interface DateRange {
  from: string
  to: string
}

export interface ResolvedRange extends DateRange {
  /** The days that count: inside the challenge so far. Null when there are none. */
  counted: DateRange | null
  countedDays: number
  /** The period hasn't finished. */
  inProgress: boolean
  /** Part of the period is before the challenge started. */
  startsBeforeChallenge: boolean
  /** The period to compare with (same number of days while in progress). Null when it has no counted days. */
  previous: DateRange | null
}

const min = (a: string, b: string): string => (a < b ? a : b)
const max = (a: string, b: string): string => (a > b ? a : b)
export const weekStart = (date: string): string => toISODate(startOfWeek(parseISODate(date)))
export const monthStart = (date: string): string => `${date.slice(0, 7)}-01`
export const monthEnd = (date: string): string => {
  const [y, m] = date.split('-').map(Number) as [number, number]
  return `${date.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export function datesBetween({ from, to }: DateRange): string[] {
  const days = diffInDays(from, to)
  return days < 0 ? [] : Array.from({ length: days + 1 }, (_, i) => addDaysISO(from, i))
}

function presetRange(preset: Exclude<RangePreset, 'custom'>, source: Pick<AnalyticsSource, 'today' | 'challenge'>): DateRange {
  const { today, challenge } = source
  switch (preset) {
    case 'last7':
      return { from: addDaysISO(today, -6), to: today }
    case 'last30':
      return { from: addDaysISO(today, -29), to: today }
    case 'week':
      return { from: weekStart(today), to: addDaysISO(weekStart(today), 6) }
    case 'month':
      return { from: monthStart(today), to: monthEnd(today) }
    case 'previousMonth': {
      const last = addDaysISO(monthStart(today), -1)
      return { from: monthStart(last), to: last }
    }
    case 'challenge':
      return { from: challenge.startDate, to: challenge.endDate }
  }
}

const countedPart = (range: DateRange, source: Pick<AnalyticsSource, 'today' | 'challenge'>): DateRange | null => {
  const part = { from: max(range.from, source.challenge.startDate), to: min(range.to, source.today) }
  return part.from <= part.to ? part : null
}

/** The whole challenge as a date range. */
export const challengeRange = ({ challenge }: Pick<AnalyticsSource, 'challenge'>): DateRange => ({ from: challenge.startDate, to: challenge.endDate })

const isWholeMonth = (r: DateRange): boolean => r.from === monthStart(r.from) && r.to === monthEnd(r.from)

export function resolveRange(preset: RangePreset, source: Pick<AnalyticsSource, 'today' | 'challenge'>, custom?: DateRange): ResolvedRange {
  const range = preset === 'custom' ? (custom ?? { from: source.today, to: source.today }) : presetRange(preset, source)
  const counted = countedPart(range, source)
  const inProgress = range.to >= source.today && range.from <= source.today
  let previous: DateRange | null = null
  if (counted && preset !== 'challenge') {
    const from = isWholeMonth(range) ? monthStart(addDaysISO(range.from, -1)) : addDaysISO(range.from, -(diffInDays(range.from, range.to) + 1))
    const end = addDaysISO(range.from, -1)
    // While in progress, compare like with like: the same number of days into the previous period.
    const candidate = { from, to: inProgress ? min(end, addDaysISO(from, diffInDays(range.from, min(range.to, source.today)))) : end }
    previous = countedPart(candidate, source) ? candidate : null
  }
  return { ...range, counted, countedDays: counted ? diffInDays(counted.from, counted.to) + 1 : 0, inProgress, startsBeforeChallenge: range.from < source.challenge.startDate, previous }
}

// ── One day ─────────────────────────────────────────────────────────────────

export interface DayRecord extends GoalsOnDate {
  date: string
  isToday: boolean
  /** Anything at all was recorded (or the app was opened, which saves the day's meal plan). */
  hasRecord: boolean
  routine: { done: number; total: number; percent: number }
  studyMinutes: number
  plannedStudyMinutes: number
  topics: string[]
  planKind: DayFitnessPlan['kind']
  planTitle: string
  /** `logged` = sets were recorded; `quick` = only ticked as done. */
  workout: 'logged' | 'quick' | null
  workoutTitle: string | null
  recoveryDone: boolean
  /** Null = no nutrition record that day. */
  nutrition: {
    mealsDone: number
    mealsPlanned: number
    /** Any food was logged; the amounts below mean nothing otherwise. */
    logged: boolean
    proteinG: number
    kcal: number
    plannedProteinG: number
    plannedKcal: number
    /** Eaten foods without an estimate: the real totals are higher. */
    unknownItems: number
    /** Eaten foods counted with your own PG estimate. */
    estimatedItems: number
  } | null
  waterMl: number | null
  weightKg: number | null
  notes: { label: string; text: string }[]
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string | null): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    if (key === null) continue
    const list = map.get(key)
    if (list) list.push(item)
    else map.set(key, [item])
  }
  return map
}

/** Everything recorded for each day of the challenge so far, oldest first. */
export function buildDays(source: AnalyticsSource, range: DateRange = { from: source.challenge.startDate, to: source.today }): DayRecord[] {
  const counted = countedPart(range, source)
  if (!counted) return []
  const sessions = groupBy(source.studySessions, (s) => s.date)
  const topics = groupBy(source.topics, source.completedOn)
  const workouts = groupBy(source.workouts, (w) => (w.status === 'completed' ? w.date : null))
  const weights = new Map(source.weights.map((w) => [w.date, w]))

  return datesBetween(counted).map((date) => {
    const day = source.nutritionDay(date)
    const summary = day ? summarizeDay(day) : null
    const goals = source.goalsOn(date)
    const studied = sessions.get(date) ?? []
    const done = topics.get(date) ?? []
    const trained = workouts.get(date) ?? []
    const logged = trained.find((w) => setCounts(w).logged > 0)
    const plan = source.fitnessPlan(date)
    const routine = source.routine(date)
    const weight = weights.get(date) ?? null
    const recoveryDone = source.recoveryDone(date)
    const notes: DayRecord['notes'] = []
    if (day?.notes.digestion.trim()) notes.push({ label: 'Digestion', text: day.notes.digestion.trim() })
    if (day?.notes.availability.trim()) notes.push({ label: 'Food availability', text: day.notes.availability.trim() })
    for (const meal of day?.meals ?? []) {
      const text = day?.mealNotes[meal.slotId]?.trim()
      if (text) notes.push({ label: meal.label, text })
    }
    for (const w of trained) if (w.notes.trim()) notes.push({ label: w.title, text: w.notes.trim() })
    if (weight?.note) notes.push({ label: 'Weigh-in', text: weight.note })
    return {
      ...goals,
      date,
      isToday: date === source.today,
      hasRecord: !!day || source.hasChecklist(date) || studied.length > 0 || done.length > 0 || trained.length > 0 || recoveryDone || !!weight,
      routine: { ...routine, percent: percent(routine.done, routine.total) },
      studyMinutes: studied.reduce((sum, s) => sum + s.durationSeconds, 0) / 60,
      plannedStudyMinutes: source.plannedStudyMinutes(date),
      topics: done.map((t) => t.title),
      planKind: plan.kind,
      planTitle: plan.title,
      workout: logged ? 'logged' : trained.length ? 'quick' : null,
      workoutTitle: (logged ?? trained[0])?.title ?? null,
      recoveryDone,
      nutrition: summary
        ? {
            mealsDone: summary.requiredDone,
            mealsPlanned: summary.requiredMeals,
            logged: summary.requiredDone + summary.optionalDone > 0 || (day?.extras.length ?? 0) > 0,
            proteinG: summary.consumed.proteinG,
            kcal: summary.consumed.kcal,
            plannedProteinG: summary.planned.proteinG,
            plannedKcal: summary.planned.kcal,
            unknownItems: summary.consumed.unknownItems,
            estimatedItems: summary.consumed.estimatedItems,
          }
        : null,
      waterMl: day ? summarizeWater(day, goals.goals.waterTargetMl).totalMl : null,
      weightKg: weight?.weightKg ?? null,
      notes,
    }
  })
}

// ── Calendar ────────────────────────────────────────────────────────────────

export type CalendarFilter = 'overall' | 'learning' | 'workout' | 'nutrition' | 'water'
export type DayState = 'full' | 'partial' | 'missed' | 'rest' | 'none' | 'open' | 'future'

export interface CalendarDay {
  date: string
  state: DayState
  /** 0–4, for the colour strength. */
  level: number
  percent: number | null
}

export const DAY_STATE_LABELS: Record<DayState, string> = {
  full: 'Fully completed',
  partial: 'Partly completed',
  missed: 'Missed',
  rest: 'Rest or free day',
  none: 'Nothing recorded',
  open: 'Today, not started',
  future: 'Still ahead',
}

const levelOf = (pct: number): number => (pct >= 100 ? 4 : pct >= 67 ? 3 : pct >= 34 ? 2 : pct > 0 ? 1 : 0)

function share(done: number, total: number, day: DayRecord): Pick<CalendarDay, 'state' | 'level' | 'percent'> {
  const pct = percent(done, total)
  // Rounding must not turn "almost" into "all", or "a little" into "nothing".
  if (done >= total) return { state: 'full', level: 4, percent: 100 }
  if (done > 0) return { state: 'partial', level: Math.min(3, Math.max(1, levelOf(pct))), percent: Math.min(99, pct) }
  return day.isToday ? { state: 'open', level: 0, percent: 0 } : { state: 'missed', level: 0, percent: 0 }
}

export function calendarDay(day: DayRecord, filter: CalendarFilter): CalendarDay {
  const at = (rest: Pick<CalendarDay, 'state' | 'level' | 'percent'>): CalendarDay => ({ date: day.date, ...rest })
  const rest = at({ state: 'rest', level: 0, percent: null })
  const none = at({ state: 'none', level: 0, percent: null })
  switch (filter) {
    case 'overall':
      return day.hasRecord && day.routine.total ? at(share(day.routine.done, day.routine.total, day)) : none
    case 'learning':
      // Studying on a free day is a bonus, never a failure.
      if (day.plannedStudyMinutes <= 0) return day.studyMinutes > 0 ? at({ state: 'full', level: 4, percent: 100 }) : rest
      return day.hasRecord || day.isToday ? at(share(day.studyMinutes, day.plannedStudyMinutes, day)) : none
    case 'workout':
      if (day.workout) return at({ state: 'full', level: 4, percent: 100 })
      if (day.planKind !== 'workout') return day.recoveryDone ? at({ state: 'rest', level: 2, percent: null }) : rest
      return at(share(0, 1, day))
    case 'nutrition':
      return day.nutrition?.mealsPlanned ? at(share(day.nutrition.mealsDone, day.nutrition.mealsPlanned, day)) : none
    case 'water':
      return day.waterMl !== null && day.goals.waterTargetMl > 0 ? at(share(day.waterMl, day.goals.waterTargetMl, day)) : none
  }
}

/** The whole challenge, including days still ahead. */
export function calendar(source: AnalyticsSource, days: readonly DayRecord[], filter: CalendarFilter): CalendarDay[] {
  const byDate = new Map(days.map((d) => [d.date, d]))
  return datesBetween({ from: source.challenge.startDate, to: source.challenge.endDate }).map((date) => {
    const day = byDate.get(date)
    return day ? calendarDay(day, filter) : { date, state: 'future', level: 0, percent: null }
  })
}

// ── A period ────────────────────────────────────────────────────────────────

/** Days that met a goal, out of the days it could be judged on. */
export interface GoalDays {
  met: number
  of: number
  /** False when any of these days had no recorded goal. */
  goalsKnown: boolean
}

export interface PeriodSummary {
  days: number
  recordedDays: number
  includesToday: boolean
  /** Average routine completion over recorded days (past days; today only if it is all there is). */
  routinePercent: number | null
  /** Days at or above `STREAK_PERCENT`. */
  consistentDays: number
  learning: {
    minutes: number
    averageMinutes: number
    daysStudied: number
    /** Planned study days so far, and how many had any study. */
    plannedDays: number
    plannedDaysStudied: number
    plannedMinutes: number
    /** The weekly goal, spread over the days counted. */
    goalMinutes: number
    goalKnown: boolean
    topics: number
    bestWeekday: { name: string; averageMinutes: number } | null
  }
  fitness: Attendance & {
    /** Planned gym days before today that weren't made up. */
    missed: number
    workouts: number
    logged: number
    quick: number
    activeMinutes: number
    sets: number
    volumeKg: number
    recoveryDone: number
    recoveryPlanned: number
    personalBests: PersonalBestEvent[]
  }
  nutrition: {
    /** Days with food logged. */
    loggedDays: number
    averageProteinG: number | null
    averageKcal: number | null
    protein: GoalDays
    /** Null when no calorie target applied. */
    calories: GoalDays | null
    mealsDone: number
    mealsPlanned: number
    mealPercent: number | null
    plannedProteinG: number
    plannedKcal: number
    consumedProteinG: number
    consumedKcal: number
    /** Days whose totals leave out foods without an estimate. */
    incompleteDays: number
    /** Days that include your own PG estimates. */
    estimatedDays: number
    averageWaterMl: number | null
    water: GoalDays
  }
  weight: { entries: number; firstKg: number | null; lastKg: number | null; changeKg: number | null }
}

const average = (values: readonly number[]): number | null => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null)
const round1 = (n: number): number => Math.round(n * 10) / 10

/** Past days, or today when there is nothing else: a day in progress shouldn't pull an average down. */
const settledDays = (days: readonly DayRecord[]): DayRecord[] => {
  const past = days.filter((d) => !d.isToday)
  return past.length ? past : [...days]
}

function goalDays(days: readonly DayRecord[], isMet: (d: DayRecord) => boolean): GoalDays {
  const judged = days.filter((d) => !d.isToday || isMet(d))
  return { met: judged.filter(isMet).length, of: judged.length, goalsKnown: judged.every((d) => d.known) }
}

/** What was recorded that day, or null when nothing eaten had an estimate: that is unknown, not zero. */
export const recordedAmount = (d: DayRecord, key: 'proteinG' | 'kcal'): number | null =>
  !d.nutrition?.logged || (d.nutrition[key] === 0 && d.nutrition.unknownItems > 0) ? null : d.nutrition[key]

export const proteinMet = (d: DayRecord): boolean => !!d.nutrition?.logged && d.nutrition.proteinG >= d.goals.proteinTargetG * PROTEIN_GOAL_SHARE
export const waterMet = (d: DayRecord): boolean => d.waterMl !== null && d.waterMl >= d.goals.waterTargetMl
const caloriesMet = (d: DayRecord): boolean =>
  d.goals.calorieTarget !== null && !!d.nutrition?.logged && Math.abs(d.nutrition.kcal - d.goals.calorieTarget) <= d.goals.calorieTarget * CALORIE_TOLERANCE

/** `pbEvents`: pass the full list once when summarising many periods. */
export function summarizePeriod(source: AnalyticsSource, all: readonly DayRecord[], range: DateRange, pbEvents = personalBestEvents(source.workouts)): PeriodSummary {
  const days = all.filter((d) => d.date >= range.from && d.date <= range.to)
  const inPeriod = new Set(days.map((d) => d.date))
  const recorded = days.filter((d) => d.hasRecord && d.routine.total > 0)

  // Learning
  const minutes = days.reduce((sum, d) => sum + d.studyMinutes, 0)
  const studied = days.filter((d) => d.studyMinutes > 0)
  const planned = days.filter((d) => d.plannedStudyMinutes > 0)
  const byWeekday = new Map<number, number[]>()
  for (const d of days) byWeekday.set(weekdayOf(d.date), [...(byWeekday.get(weekdayOf(d.date)) ?? []), d.studyMinutes])
  const best = [...byWeekday].map(([weekday, values]) => ({ name: weekdayName(weekday), averageMinutes: average(values) ?? 0 })).sort((a, b) => b.averageMinutes - a.averageMinutes)[0]

  // Fitness
  const finished = source.workouts.filter((w) => w.status === 'completed' && inPeriod.has(w.date))
  const workoutDates = new Set(finished.map((w) => w.date))
  const byDate = new Map(days.map((d) => [d.date, d]))
  const planFor = (date: string): DayFitnessPlan => ({ kind: byDate.get(date)?.planKind ?? 'rest', templateId: null, title: '' })
  const gym = attendance([...inPeriod], planFor, workoutDates)
  const past = attendance(days.filter((d) => !d.isToday).map((d) => d.date), planFor, workoutDates)
  let sets = 0
  let volumeKg = 0
  let logged = 0
  for (const w of finished) {
    const count = setCounts(w).logged
    sets += count
    if (count) logged += 1
    for (const set of w.exercises.flatMap((e) => e.sets).filter(setHasData)) volumeKg += (set.weightKg ?? 0) * (set.reps ?? 0)
  }
  const recovery = days.filter((d) => d.planKind === 'recovery')

  // Nutrition
  const food = days.filter((d) => d.nutrition?.logged)
  const settledFood = settledDays(food)
  const sumFood = (list: readonly DayRecord[], pick: (n: NonNullable<DayRecord['nutrition']>) => number) => list.reduce((sum, d) => sum + (d.nutrition ? pick(d.nutrition) : 0), 0)
  const mealDays = settledDays(days.filter((d) => d.nutrition))
  const mealsDone = sumFood(mealDays, (n) => n.mealsDone)
  const mealsPlanned = sumFood(mealDays, (n) => n.mealsPlanned)
  const calorieDays = food.filter((d) => d.goals.calorieTarget !== null)
  const water = days.filter((d) => (d.waterMl ?? 0) > 0)

  // Weight
  const weights = source.weights.filter((w) => inPeriod.has(w.date)).sort((a, b) => a.date.localeCompare(b.date))
  const firstKg = weights[0]?.weightKg ?? null
  const lastKg = weights.at(-1)?.weightKg ?? null

  const routine = average(settledDays(recorded).map((d) => (d.routine.done / d.routine.total) * 100))
  return {
    days: days.length,
    recordedDays: days.filter((d) => d.hasRecord).length,
    includesToday: days.some((d) => d.isToday),
    routinePercent: routine === null ? null : Math.round(routine),
    consistentDays: days.filter(isConsistent).length,
    learning: {
      minutes,
      averageMinutes: days.length ? minutes / days.length : 0,
      daysStudied: studied.length,
      plannedDays: planned.filter((d) => !d.isToday || d.studyMinutes > 0).length,
      plannedDaysStudied: planned.filter((d) => d.studyMinutes > 0).length,
      plannedMinutes: planned.reduce((sum, d) => sum + d.plannedStudyMinutes, 0),
      goalMinutes: days.reduce((sum, d) => sum + d.goals.weeklyGoalMinutes / 7, 0),
      goalKnown: days.every((d) => d.known),
      topics: days.reduce((sum, d) => sum + d.topics.length, 0),
      bestWeekday: best && best.averageMinutes > 0 ? best : null,
    },
    fitness: {
      ...gym,
      missed: Math.max(0, past.planned - past.completed),
      workouts: finished.length,
      logged,
      quick: finished.length - logged,
      activeMinutes: Math.round(finished.reduce((sum, w) => sum + w.activeMs, 0) / 60_000),
      sets,
      volumeKg: Math.round(volumeKg),
      recoveryDone: recovery.filter((d) => d.recoveryDone).length,
      recoveryPlanned: recovery.filter((d) => !d.isToday || d.recoveryDone).length,
      personalBests: pbEvents.filter((e) => inPeriod.has(e.date)),
    },
    nutrition: {
      loggedDays: food.length,
      averageProteinG: average(settledFood.map((d) => d.nutrition?.proteinG ?? 0)),
      averageKcal: average(settledFood.map((d) => d.nutrition?.kcal ?? 0)),
      protein: goalDays(food, proteinMet),
      calories: calorieDays.length ? goalDays(calorieDays, caloriesMet) : null,
      mealsDone,
      mealsPlanned,
      mealPercent: mealsPlanned ? percent(mealsDone, mealsPlanned) : null,
      plannedProteinG: sumFood(settledFood, (n) => n.plannedProteinG),
      plannedKcal: sumFood(settledFood, (n) => n.plannedKcal),
      consumedProteinG: sumFood(settledFood, (n) => n.proteinG),
      consumedKcal: sumFood(settledFood, (n) => n.kcal),
      incompleteDays: food.filter((d) => (d.nutrition?.unknownItems ?? 0) > 0).length,
      estimatedDays: food.filter((d) => (d.nutrition?.estimatedItems ?? 0) > 0).length,
      averageWaterMl: average(settledDays(water).map((d) => d.waterMl ?? 0)),
      water: goalDays(water, waterMet),
    },
    weight: { entries: weights.length, firstKg, lastKg, changeKg: weights.length > 1 ? round1((lastKg ?? 0) - (firstKg ?? 0)) : null },
  }
}

// ── Challenge overview ──────────────────────────────────────────────────────

export const isConsistent = (d: DayRecord): boolean => d.hasRecord && d.routine.total > 0 && (d.routine.done / d.routine.total) * 100 >= STREAK_PERCENT

/** For a learning streak: studied, missed, or null for a free day, which neither adds to the streak nor breaks it. */
export const studiedDay = (d: DayRecord): boolean | null => (d.studyMinutes > 0 ? true : d.plannedStudyMinutes <= 0 ? null : false)

/** Days in a row that pass `counts`; null skips a day. Today adds to the current streak once it passes and never breaks it. */
export function streaks(days: readonly DayRecord[], counts: (d: DayRecord) => boolean | null = isConsistent): { current: number; longest: number } {
  let longest = 0
  let run = 0
  let current = 0
  for (const day of days) {
    const counted = counts(day)
    if (counted) run += 1
    else if (counted === false && !day.isToday) run = 0
    longest = Math.max(longest, run)
    current = run
  }
  return { current, longest }
}

export interface Bucket {
  from: string
  to: string
  summary: PeriodSummary
  /** Still running. */
  inProgress: boolean
}

function buckets(source: AnalyticsSource, days: readonly DayRecord[], startOf: (d: string) => string, endOf: (d: string) => string): Bucket[] {
  const events = personalBestEvents(source.workouts)
  return [...new Set(days.map((d) => startOf(d.date)))].map((from) => {
    const to = endOf(from)
    return { from, to, summary: summarizePeriod(source, days, { from, to }, events), inProgress: to >= source.today }
  })
}

/** Monday-to-Sunday weeks of the challenge so far, oldest first. */
export const weeklyBuckets = (source: AnalyticsSource, days: readonly DayRecord[]): Bucket[] => buckets(source, days, weekStart, (d) => addDaysISO(d, 6))
/** Calendar months of the challenge so far, oldest first. */
export const monthlyBuckets = (source: AnalyticsSource, days: readonly DayRecord[]): Bucket[] => buckets(source, days, monthStart, monthEnd)

/** The week with the highest routine completion, among weeks with at least 3 recorded days. */
export function bestWeek(weeks: readonly Bucket[]): Bucket | null {
  return weeks.filter((w) => w.summary.recordedDays >= 3 && (w.summary.routinePercent ?? 0) > 0).reduce<Bucket | null>((best, w) => (!best || (w.summary.routinePercent ?? 0) > (best.summary.routinePercent ?? 0) ? w : best), null)
}

/** Pending topics whose roadmap week is over. */
export const overdueTopics = (source: AnalyticsSource): LearningTopic[] => source.topics.filter((t) => source.completedOn(t) === null && source.dueOn(t) < source.today)

/** Top set per workout for one exercise inside a period (weighted sets only). */
export function volumeByWeek(weeks: readonly Bucket[]): { from: string; volumeKg: number }[] {
  return weeks.map((w) => ({ from: w.from, volumeKg: w.summary.fitness.volumeKg }))
}

export { exerciseKey }

// ── Observations ────────────────────────────────────────────────────────────

export interface Observation {
  tone: 'good' | 'attention' | 'neutral'
  text: string
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const hours = (minutes: number): string => {
  const m = Math.round(Math.abs(minutes))
  if (m < 60) return plural(m, 'minute')
  const h = Math.floor(m / 60)
  return m % 60 ? `${h} h ${m % 60} min` : plural(h, 'hour')
}

/**
 * Plain sentences worked out from a period's own numbers. Nothing is said
 * about an area without records. `previousLabel`, e.g. "last week".
 */
export function observations(current: PeriodSummary, previous: PeriodSummary | null, previousLabel: string): Observation[] {
  const out: Observation[] = []
  const add = (tone: Observation['tone'], text: string) => out.push({ tone, text })
  const { learning, fitness, nutrition, weight } = current

  if (learning.minutes > 0 && previous && previous.learning.minutes > 0) {
    const diff = learning.minutes - previous.learning.minutes
    if (Math.abs(diff) >= 15) add(diff > 0 ? 'good' : 'attention', `You studied ${hours(diff)} ${diff > 0 ? 'more' : 'less'} than ${previousLabel}.`)
    else add('neutral', `Your study time was about the same as ${previousLabel}.`)
  } else if (learning.minutes > 0) add('neutral', `You studied ${hours(learning.minutes)} on ${plural(learning.daysStudied, 'day')}.`)
  else if (learning.plannedDays > 0) add('attention', `No study time was logged on ${plural(learning.plannedDays, 'planned study day')}.`)
  if (learning.minutes > 0 && learning.goalMinutes > 0 && learning.minutes >= learning.goalMinutes) add('good', 'You reached your study-time goal for these days.')
  if (learning.topics > 0) add('good', `You completed ${plural(learning.topics, 'topic')}.`)

  if (fitness.planned > 0) {
    const text = `You completed ${fitness.completed} of ${plural(fitness.planned, 'planned workout')}.`
    add(fitness.missed === 0 && fitness.completed > 0 ? 'good' : fitness.missed > 0 ? 'attention' : 'neutral', text)
  }
  if (fitness.extra > 0) add('good', `You did ${plural(fitness.extra, 'extra workout')} beyond the plan.`)
  if (fitness.personalBests.length) add('good', `You recorded ${plural(fitness.personalBests.length, 'new personal best')}.`)

  if (nutrition.protein.of > 0) {
    const { met, of } = nutrition.protein
    add(met === of ? 'good' : met * 2 < of ? 'attention' : 'neutral', `You reached your protein target on ${met} of ${plural(of, 'logged day')}.`)
  }
  if (nutrition.water.of > 0) {
    const { met, of } = nutrition.water
    add(met === of ? 'good' : met * 2 < of ? 'attention' : 'neutral', `You reached your water target on ${met} of ${plural(of, 'day')}.`)
  }
  if (nutrition.mealPercent !== null && nutrition.mealsDone > 0) add(nutrition.mealPercent >= 80 ? 'good' : nutrition.mealPercent < 50 ? 'attention' : 'neutral', `You ate ${nutrition.mealPercent}% of your planned meals.`)
  if (nutrition.incompleteDays > 0) add('neutral', `${plural(nutrition.incompleteDays, 'day')} included food without an estimate, so the recorded protein and calories are lower than what you ate.`)

  if (weight.changeKg !== null) add('neutral', weight.changeKg === 0 ? 'Your weight stayed the same between your first and last weigh-in.' : `Your weight went ${weight.changeKg > 0 ? 'up' : 'down'} ${Math.abs(weight.changeKg).toFixed(1)} kg between your first and last weigh-in.`)

  if (previous && current.routinePercent !== null && previous.routinePercent !== null) {
    const diff = current.routinePercent - previous.routinePercent
    if (Math.abs(diff) >= 5) add(diff > 0 ? 'good' : 'attention', `Your daily routine was ${Math.abs(diff)} points ${diff > 0 ? 'higher' : 'lower'} than ${previousLabel}.`)
  }
  return out
}

// ── Weight ──────────────────────────────────────────────────────────────────

export interface WeightPoint {
  date: string
  weightKg: number
  /** Goals of that day. Null when they were never recorded. */
  targetKg: number | null
  startKg: number | null
}

export interface WeightReport {
  points: WeightPoint[]
  /** First to last weigh-in of the period; null with fewer than two. */
  changeKg: number | null
  averageKg: number | null
  /** Averages of this period's weigh-ins only. `partial`: the week or month reaches outside the period. */
  weeks: (PeriodAverage & { partial: boolean })[]
  months: (PeriodAverage & { partial: boolean })[]
  /** Target changes inside the period. */
  targetChanges: { date: string; fromKg: number; toKg: number }[]
  /** The first day of the period with recorded goals. Null when there is none. */
  goalsKnownFrom: string | null
  /** Last day of the period so far, and the goals of that day (null = not recorded). */
  end: string
  endGoals: { startKg: number; targetKg: number } | null
  /** Progress of the period's last weigh-in towards the target of `end`. Null when it can't be judged. */
  progress: WeightProgress | null
  /** The last weigh-in is further from the target than the start weight was. */
  movedAway: boolean
}

/** Weigh-ins of a period, each next to the goals that applied that day: changing a target never redraws the past. */
export function weightReport(source: Pick<AnalyticsSource, 'goalsOn' | 'today' | 'weights'>, range: DateRange): WeightReport {
  const end = min(range.to, source.today)
  const entries = sortEntries(source.weights).filter((e) => e.date >= range.from && e.date <= end)
  const goalsAt = (date: string) => {
    const { goals, known } = source.goalsOn(date)
    return known ? { startKg: goals.startWeightKg, targetKg: goals.targetWeightKg } : null
  }
  const targetChanges: WeightReport['targetChanges'] = []
  let goalsKnownFrom: string | null = null
  let before = goalsAt(addDaysISO(range.from, -1))
  for (let date = range.from; date <= end; date = addDaysISO(date, 1)) {
    const now = goalsAt(date)
    if (now) goalsKnownFrom ??= date
    if (now && before && now.targetKg !== before.targetKg) targetChanges.push({ date, fromKg: before.targetKg, toKg: now.targetKg })
    before = now
  }
  const partial = (from: string, to: string) => from < range.from || to > end
  const endGoals = goalsAt(end)
  const first = entries[0]
  const last = entries.at(-1)
  // Without a distance to cover, a percentage would mean nothing.
  const progress = last && endGoals && endGoals.startKg !== endGoals.targetKg ? weightProgress(entries, endGoals.startKg, endGoals.targetKg) : null
  return {
    points: entries.map((e) => ({ date: e.date, weightKg: e.weightKg, targetKg: goalsAt(e.date)?.targetKg ?? null, startKg: goalsAt(e.date)?.startKg ?? null })),
    changeKg: first && last && entries.length > 1 ? roundKg(last.weightKg - first.weightKg) : null,
    averageKg: averageKg(entries.map((e) => e.weightKg)),
    weeks: weeklyAverages(entries).map((w) => ({ ...w, partial: partial(w.start, addDaysISO(w.start, 6)) })),
    months: monthlyAverages(entries).map((m) => ({ ...m, partial: partial(m.start, monthEnd(m.start)) })),
    targetChanges,
    goalsKnownFrom,
    end,
    endGoals,
    progress,
    movedAway: !!progress && (progress.gainedKg ?? 0) * (progress.targetKg - progress.startKg) < 0,
  }
}
