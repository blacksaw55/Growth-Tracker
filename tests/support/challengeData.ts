/** A made-up but realistic 120-day challenge for the Stage 5.2 calculations and reports. No real person's data. */
import { buildDays, type AnalyticsSource } from '@/services/analytics'
import { goalsOn } from '@/services/goals'
import { personalBestEvents } from '@/services/fitness'
import type { JourneyContext } from '@/services/journey/context'
import type { WorkoutSession } from '@/types/fitness'
import { emptyJourney, type BodyMeasurement, type ChallengeGoal, type GoalTarget, type JourneyState, type ProgressPhoto } from '@/types/journey'
import type { StudySession } from '@/types/learning'
import type { DayNutrition } from '@/types/nutrition'
import type { GoalHistory, GoalVersion } from '@/types/preferences'
import { addDaysISO, diffInDays, weekdayOf } from '@/utils/date'

export const START = '2026-11-02' // a Monday
export const LENGTH = 120
export const END = addDaysISO(START, LENGTH - 1)
export const dayDate = (n: number): string => addDaysISO(START, n - 1)
const GYM = new Set([1, 2, 4, 5])
export const baseGoals: GoalVersion = { proteinTargetG: 100, calorieTarget: 2600, waterTargetMl: 3000, weeklyGoalMinutes: 600, weeklyTopicGoal: 3, startWeightKg: 71, targetWeightKg: 75, challengeStartDate: START, challengeLengthDays: LENGTH }

const nutrition = (n: number): DayNutrition => {
  const item = (proteinG: number | null) => ({ id: 'f', foodId: 'x', name: 'Food', quantity: 1, unit: 'piece', per: 1, state: 'cooked', proteinG, kcal: proteinG === null ? null : proteinG * 24 }) as never
  const done = n % 10 !== 0
  return { meals: [{ slotId: 'a', label: 'Lunch', time: '13:00', optional: false, templateId: null, name: 'Lunch', items: [item(n % 17 === 0 ? null : 80 + (n % 5) * 8)] }], logs: done ? { a: { status: 'done', items: null } } : {}, extras: [], water: [{ id: 'w', ml: n % 3 === 0 ? 2000 : 3250, at: '' }], notes: { digestion: n === 12 ? 'Felt heavy after dinner' : '', availability: '' }, mealNotes: {} } as never
}

export function challengeContext(today = END, journey: Partial<JourneyState> = {}, options: { goalHistory?: GoalHistory; skipDays?: number[]; topicTitle?: (i: number) => string } = {}): JourneyContext {
  const reached = Math.min(LENGTH, Math.max(0, diffInDays(START, today) + 1))
  const skipped = new Set((options.skipDays ?? []).map(dayDate))
  const dates = Array.from({ length: reached }, (_, i) => addDaysISO(START, i)).filter((d) => !skipped.has(d))
  const goalHistory = options.goalHistory ?? { [START]: baseGoals }
  const gym = dates.filter((d) => GYM.has(weekdayOf(d)))
  const workouts = gym.filter((_, i) => i % 7 !== 6).map((date, i): WorkoutSession => {
    const set = (weightKg: number, k: number) => ({ id: String(k), weightKg, reps: 8, durationSec: null, done: true })
    const step = Math.floor(i / 6) * 2.5
    return { id: `w-${date}`, date, title: 'Upper', status: 'completed', startedAt: `${date}T12:00:00Z`, activeMs: 3_300_000, runningSince: null, notes: '', exercises: i % 9 === 8 ? [] : [{ id: 'b', name: 'Bench press', kind: 'reps', sets: [0, 1, 2].map((k) => set(40 + step, k)) }, { id: 's', name: 'Squat', kind: 'reps', sets: [0, 1, 2].map((k) => set(50 + step * 2, k)) }] } as never
  })
  const topics = Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, title: options.topicTitle?.(i) ?? `Topic ${i + 1}`, isCustom: i >= 55, completedAt: i * 2 + 2 <= reached && !skipped.has(dayDate(i * 2 + 2)) ? `${dayDate(i * 2 + 2)}T10:00:00Z` : null }))
  const source: AnalyticsSource = {
    today,
    challenge: { startDate: START, endDate: END, totalDays: LENGTH },
    goalsOn: (d) => goalsOn(goalHistory, d, baseGoals),
    topics: topics as never,
    completedOn: (t) => t.completedAt?.slice(0, 10) ?? null,
    dueOn: (t) => dayDate(Math.min(LENGTH, Number(t.id.slice(1)) * 2 + 7)),
    studySessions: dates.filter((d) => weekdayOf(d) !== 0).map((date) => ({ id: date, topicId: 't1', date, durationSeconds: (60 + (diffInDays(START, date) % 4) * 15) * 60 }) as unknown as StudySession),
    plannedStudyMinutes: (d) => (weekdayOf(d) === 0 ? 0 : 100),
    fitnessPlan: (d) => (GYM.has(weekdayOf(d)) ? { kind: 'workout', templateId: 'u', title: 'Upper' } : { kind: weekdayOf(d) === 0 ? 'rest' : 'recovery', templateId: null, title: 'Off' }) as never,
    workouts,
    recoveryDone: (d) => weekdayOf(d) === 3 && !skipped.has(d),
    nutritionDay: (d) => (skipped.has(d) || d > today ? null : nutrition(diffInDays(START, d) + 1)),
    weights: dates.filter((_, i) => i % 5 === 0).map((date, i) => ({ id: date, date, weightKg: Math.round((71 + i * 0.17 + (i % 3) * 0.1) * 10) / 10, notes: '' })) as never,
    routine: (d) => ({ done: skipped.has(d) ? 0 : 6 + (diffInDays(START, d) % 5), total: 10 }),
    hasChecklist: (d) => !skipped.has(d),
  }
  return { source, days: buildDays(source, { from: START, to: today < END ? today : END }), pbEvents: personalBestEvents(workouts), goalHistory, journey: { ...emptyJourney(), ...journey } }
}

export const target = (value: number | null, deadline: string | null = null, targetMax: number | null = null): GoalTarget => ({ target: value, targetMax, deadline })
export const goal = (over: Partial<ChallengeGoal> & { id: string }): ChallengeGoal => {
  const original = over.original ?? target(null)
  return { area: 'personal', kind: 'increase', measure: 'manual', ref: '', title: over.id, description: '', unit: '', startValue: null, startIsManual: false, startDate: START, priority: 'medium', notes: '', original, history: { [over.startDate ?? START]: original }, progress: {}, completedOn: null, dropped: false, createdAt: `${START}T00:00:00Z`, updatedAt: `${START}T00:00:00Z`, ...over }
}
export const measurement = (day: number, values: Record<string, number>, over: Partial<BodyMeasurement> = {}): BodyMeasurement => ({ id: `m${day}`, date: dayDate(day), time: null, unit: 'cm', values, conditions: '', notes: '', createdAt: `${dayDate(day)}T06:00:00Z`, updatedAt: `${dayDate(day)}T06:00:00Z`, ...over })
export const photo = (day: number, over: Partial<ProgressPhoto> = {}): ProgressPhoto => ({ id: `p${day}`, date: dayDate(day), view: 'front', label: '', caption: '', notes: '', measurementId: null, fileId: `00000000-0000-4000-8000-${String(day).padStart(12, '0')}`, width: 900, height: 1200, bytes: 1000, hash: `h${day}`, uploaded: true, createdAt: `${dayDate(day)}T06:00:00Z`, updatedAt: `${dayDate(day)}T06:00:00Z`, ...over })

/** Everything filled in, for the reports. */
export const fullJourney = (): Partial<JourneyState> => ({
  goals: [
    goal({ id: 'g1', title: 'Total study hours', area: 'learning', measure: 'studyHours', unit: 'hours', startValue: 0, original: target(100), priority: 'high' }),
    goal({ id: 'g2', title: 'Build projects', area: 'learning', unit: 'projects', startValue: 0, original: target(5), progress: { [dayDate(20)]: 1, [dayDate(70)]: 3 }, notes: 'PRIVATE-GOAL-NOTE' }),
    goal({ id: 'g3', title: 'Bench press', area: 'fitness', measure: 'strength', ref: 'Bench press', unit: 'kg', original: target(60) }),
    goal({ id: 'g4', title: 'Chest size', area: 'body', measure: 'measurement', ref: 'chest', unit: 'cm', original: target(100) }),
  ],
  measurements: [measurement(1, { chest: 94, waist: 80, bicepsLeft: 31, bicepsRight: 31.5 }), measurement(30, { chest: 95.5, waist: 80.5 }), measurement(90, { chest: 97 }, { notes: 'PRIVATE-MEASURE-NOTE' }), measurement(120, { chest: 98.5, waist: 81, bicepsLeft: 33, bicepsRight: 33.2 })],
  photos: [photo(1), photo(60), photo(120), photo(30, { view: 'side' })],
  reflections: Array.from({ length: 17 }, (_, i) => ({ id: `week-${addDaysISO(START, i * 7)}`, weekStart: addDaysISO(START, i * 7), answers: { wentWell: `PRIVATE-REFLECTION ${i + 1}. ${'Kept the evening study slot and slept on time. '.repeat(1 + (i % 6))}`, focus: 'Finish the current topic' }, ratings: { focus: 3 + (i % 3), overall: 4 }, createdAt: `${START}T00:00:00Z`, updatedAt: `${START}T00:00:00Z` })),
  reviews: [{ id: 'final', kind: 'final', day: LENGTH, answers: { proud: 'PRIVATE-FINAL-REVIEW I kept going.' }, reviewedAt: `${END}T10:00:00Z`, snapshot: null, createdAt: `${END}T10:00:00Z`, updatedAt: `${END}T10:00:00Z` }],
})
