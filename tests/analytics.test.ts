/** Analytics over a realistic 120-day challenge, checked against totals counted separately from the raw records. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { bestWeek, buildDays, calendar, calendarDay, challengeRange, monthEnd, monthlyBuckets, observations, overdueTopics, resolveRange, streaks, summarizePeriod, weeklyBuckets, weightReport, type AnalyticsSource, type DayRecord } from '@/services/analytics'
import { goalsOn, recordGoals } from '@/services/goals'
import type { WorkoutSession } from '@/types/fitness'
import type { LearningTopic, StudySession } from '@/types/learning'
import type { DayNutrition } from '@/types/nutrition'
import type { GoalVersion } from '@/types/preferences'
import { addDaysISO, diffInDays, weekdayOf } from '@/utils/date'

const START = '2026-11-02' // a Monday
const END = addDaysISO(START, 119)
const goals: GoalVersion = { proteinTargetG: 100, calorieTarget: null, waterTargetMl: 3000, weeklyGoalMinutes: 700, weeklyTopicGoal: 3, startWeightKg: 71, targetWeightKg: 75, challengeStartDate: START, challengeLengthDays: 120 }
const GYM = new Set([1, 2, 4, 5])

const food = (proteinG: number | null) => ({ id: 'f', foodId: 'x', name: 'Food', quantity: 1, unit: 'piece', per: 1, state: 'cooked', proteinG, kcal: proteinG === null ? null : proteinG * 20 }) as never
const nutrition = (proteinG: number | null, waterMl: number, done = true): DayNutrition =>
  ({ meals: [{ slotId: 'a', label: 'Lunch', time: '13:00', optional: false, templateId: null, name: 'Lunch', items: [food(proteinG)] }], logs: done ? { a: { status: 'done', items: null } } : {}, extras: [], water: waterMl ? [{ id: 'w', ml: waterMl, at: '' }] : [], notes: { digestion: '', availability: '' }, mealNotes: {} }) as never
const workout = (date: string, sets: { weightKg: number; reps: number }[]): WorkoutSession =>
  ({ id: `w-${date}`, date, title: 'Upper', status: 'completed', startedAt: `${date}T12:00:00Z`, activeMs: 3_600_000, runningSince: null, notes: '', exercises: [{ id: 'e', name: 'Bench press', kind: 'reps', sets: sets.map((s, i) => ({ id: String(i), ...s, durationSec: null, done: true })) }] }) as never

/** Study 60 min on weekdays, gym days trained except every 5th, water met on even days. */
function challenge(today: string, overrides: Partial<AnalyticsSource> = {}): AnalyticsSource {
  const dates = Array.from({ length: Math.max(0, diffInDays(START, today) + 1) }, (_, i) => addDaysISO(START, i))
  const gym = dates.filter((d) => GYM.has(weekdayOf(d)))
  return {
    today,
    challenge: { startDate: START, endDate: END, totalDays: 120 },
    goalsOn: () => ({ goals, known: true }),
    topics: [],
    completedOn: (t) => t.completedAt?.slice(0, 10) ?? null,
    dueOn: () => addDaysISO(START, 6),
    studySessions: dates.filter((d) => weekdayOf(d) % 6 !== 0).map((date) => ({ id: date, topicId: 't', date, durationSeconds: 3600 }) as unknown as StudySession),
    plannedStudyMinutes: (d) => (weekdayOf(d) % 6 === 0 ? 0 : 120),
    fitnessPlan: (d) => (GYM.has(weekdayOf(d)) ? { kind: 'workout', templateId: 'u', title: 'Upper' } : { kind: weekdayOf(d) === 0 ? 'rest' : 'recovery', templateId: null, title: 'Off' }),
    workouts: gym.filter((_, i) => i % 5 !== 4).map((d, i) => workout(d, i % 4 === 3 ? [] : [{ weightKg: 40 + Math.floor(i / 8) * 2.5, reps: 8 }])),
    recoveryDone: (d) => weekdayOf(d) === 3,
    nutritionDay: (d) => nutrition(95, diffInDays(START, d) % 2 === 0 ? 3000 : 1500),
    weights: [],
    routine: () => ({ done: 7, total: 10 }),
    hasChecklist: () => true,
    ...overrides,
  }
}

describe('date ranges', () => {
  const at = (today: string) => challenge(today)
  it('never counts future days or days before the start', () => {
    const r = resolveRange('month', at('2026-11-10'))
    assert.deepEqual([r.from, r.to, r.counted, r.countedDays, r.inProgress, r.startsBeforeChallenge], ['2026-11-01', '2026-11-30', { from: START, to: '2026-11-10' }, 9, true, true])
    assert.equal(resolveRange('previousMonth', at('2026-11-10')).counted, null)
    assert.equal(resolveRange('custom', at('2026-11-10'), { from: '2027-01-01', to: '2027-01-05' }).counted, null)
  })
  it('compares an unfinished period with the same number of earlier days', () => {
    assert.deepEqual(resolveRange('week', at('2026-11-18')).previous, { from: '2026-11-09', to: '2026-11-11' })
    assert.deepEqual(resolveRange('month', at('2026-12-05')).previous, { from: '2026-11-01', to: '2026-11-05' })
    // A long month vs a short one never runs past the end of the short one.
    assert.deepEqual(resolveRange('month', { today: '2027-03-31', challenge: { startDate: START, endDate: END, totalDays: 150 } }).previous, { from: '2027-02-01', to: '2027-02-28' })
    assert.deepEqual(resolveRange('last7', at('2026-11-20')).previous, { from: '2026-11-07', to: '2026-11-13' })
  })
  it('handles year ends and leap years', () => {
    assert.equal(monthEnd('2028-02-10'), '2028-02-29')
    assert.equal(monthEnd('2027-02-10'), '2027-02-28')
    assert.deepEqual([resolveRange('previousMonth', at('2027-01-15')).from, resolveRange('previousMonth', at('2027-01-15')).to], ['2026-12-01', '2026-12-31'])
  })
})

describe('the whole challenge', () => {
  const source = challenge(END)
  const days = buildDays(source)
  const all = summarizePeriod(source, days, challengeRange(source))

  it('matches totals counted from the raw records', () => {
    const gymDates = days.filter((d) => GYM.has(weekdayOf(d.date)))
    assert.equal(days.length, 120)
    assert.equal(all.learning.minutes, source.studySessions.length * 60)
    assert.equal(all.fitness.planned, gymDates.length)
    assert.equal(all.fitness.workouts, source.workouts.length)
    assert.equal(all.fitness.logged + all.fitness.quick, all.fitness.workouts)
    assert.ok(all.fitness.quick > 0)
    assert.equal(all.fitness.completed + all.fitness.missed + (gymDates.at(-1)!.isToday && !gymDates.at(-1)!.workout ? 1 : 0), all.fitness.planned)
    assert.equal(all.fitness.volumeKg, source.workouts.flatMap((w) => w.exercises[0]!.sets).reduce((s, x) => s + x.weightKg! * x.reps!, 0))
    assert.equal(all.nutrition.averageProteinG, 95)
    assert.equal(all.nutrition.protein.met, 120)
    assert.equal(all.nutrition.water.met, 60)
    assert.equal(all.nutrition.calories, null, 'no calorie target, so no result')
    assert.equal(all.routinePercent, 70)
  })
  it('weeks and months each add up to the whole', () => {
    for (const parts of [weeklyBuckets(source, days), monthlyBuckets(source, days)]) {
      const sum = (pick: (p: (typeof parts)[number]) => number) => parts.reduce((s, p) => s + pick(p), 0)
      assert.equal(sum((p) => p.summary.learning.minutes), all.learning.minutes)
      assert.equal(sum((p) => p.summary.fitness.workouts), all.fitness.workouts)
      assert.equal(sum((p) => p.summary.fitness.personalBests.length), all.fitness.personalBests.length)
      assert.equal(sum((p) => p.summary.days), 120)
    }
  })
  it('stays fast enough to recalculate while you type', () => {
    const t = performance.now()
    const d = buildDays(source)
    weeklyBuckets(source, d)
    assert.ok(performance.now() - t < 200)
  })
})

describe('fair to the day in progress, rest days and missing records', () => {
  const day = (over: Partial<DayRecord>): DayRecord => ({ ...buildDays(challenge(START))[0]!, isToday: false, ...over })

  it('streaks: today adds but never breaks; an empty day does', () => {
    const good = day({})
    const low = day({ routine: { done: 2, total: 10, percent: 20 } })
    assert.deepEqual(streaks([good, good, day({ hasRecord: false }), good]), { current: 1, longest: 2 })
    assert.deepEqual(streaks([good, good, { ...low, isToday: true }]), { current: 2, longest: 2 })
    assert.deepEqual(streaks([good, low]), { current: 0, longest: 1 })
  })
  it('calendar states', () => {
    const state = (d: Partial<DayRecord>, f: Parameters<typeof calendarDay>[1]) => calendarDay(day(d), f).state
    assert.equal(state({ planKind: 'rest', workout: null }, 'workout'), 'rest')
    assert.equal(state({ planKind: 'workout', workout: null }, 'workout'), 'missed')
    assert.equal(state({ planKind: 'workout', workout: null, isToday: true }, 'workout'), 'open')
    assert.equal(state({ plannedStudyMinutes: 0, studyMinutes: 0 }, 'learning'), 'rest')
    assert.equal(state({ plannedStudyMinutes: 100, studyMinutes: 99.9 }, 'learning'), 'partial')
    assert.equal(state({ waterMl: null }, 'water'), 'none')
    assert.equal(state({ hasRecord: false }, 'overall'), 'none')
    const source = challenge('2026-11-10')
    const cells = calendar(source, buildDays(source), 'overall')
    assert.equal(cells.length, 120)
    assert.deepEqual([cells[8]!.state, cells[9]!.state], ['partial', 'future'])
  })
  it('a day without a record is not zero; unknown foods are reported', () => {
    const source = challenge('2026-11-06', { nutritionDay: (d) => (d === '2026-11-03' ? nutrition(100, 0) : d === '2026-11-04' ? nutrition(null, 0) : null) })
    const p = summarizePeriod(source, buildDays(source), challengeRange(source))
    assert.equal(p.nutrition.loggedDays, 2)
    assert.equal(p.nutrition.averageProteinG, 50)
    assert.equal(p.nutrition.incompleteDays, 1)
    assert.equal(p.nutrition.averageWaterMl, null)
    assert.equal(p.nutrition.water.of, 0)
  })
  it('before the challenge starts there is nothing to judge', () => {
    const source = challenge(addDaysISO(START, -3))
    assert.deepEqual(buildDays(source), [])
    assert.equal(summarizePeriod(source, [], challengeRange(source)).routinePercent, null)
    assert.deepEqual(streaks([]), { current: 0, longest: 0 })
    assert.equal(bestWeek([]), null)
  })
  it('overdue topics: only unfinished ones whose week is over', () => {
    const topic = (id: string, completedAt: string | null) => ({ id, title: id, completedAt }) as unknown as LearningTopic
    const topics = [topic('done', `${START}T05:00:00Z`), topic('late', null)]
    assert.deepEqual(overdueTopics(challenge(addDaysISO(START, 7), { topics })).map((t) => t.id), ['late'])
    assert.deepEqual(overdueTopics(challenge(addDaysISO(START, 6), { topics })), [])
  })
})

describe('goal history', () => {
  it('a new target applies from its day on and never rewrites earlier days', () => {
    let history = recordGoals({}, goals, '2026-11-10')
    assert.equal(recordGoals(history, { ...goals }, '2026-11-12'), history, 'unchanged goals add nothing')
    history = recordGoals(history, { ...goals, proteinTargetG: 130 }, '2026-11-15')
    const on = (d: string) => goalsOn(history, d, goals)
    assert.deepEqual([on('2026-11-14').goals.proteinTargetG, on('2026-11-15').goals.proteinTargetG], [100, 130])
    assert.deepEqual([on('2026-11-09').known, on('2026-11-10').known], [false, true])
    const source = challenge('2026-11-20', { goalsOn: on })
    const p = summarizePeriod(source, buildDays(source), challengeRange(source))
    assert.deepEqual([p.nutrition.protein.met, p.nutrition.protein.goalsKnown], [13, false], '95 g passes 100 g until the 14th, not 130 g after')
  })
})

describe('report sentences', () => {
  it('come from the numbers, and say nothing without records', () => {
    const source = challenge('2026-11-22')
    const days = buildDays(source)
    const [first, second] = weeklyBuckets(source, days) as [ReturnType<typeof weeklyBuckets>[number], ReturnType<typeof weeklyBuckets>[number]]
    const text = observations(second.summary, { ...first.summary, learning: { ...first.summary.learning, minutes: 180 } }, 'last week').map((o) => o.text)
    assert.ok(text.includes('You studied 2 hours more than last week.'), text.join('\n'))
    assert.ok(text.some((t) => /^You completed \d of 4 planned workouts\.$/.test(t)))
    assert.ok(text.some((t) => /^You reached your water target on \d of 7 days\.$/.test(t)))
    const empty = challenge('2026-11-08', { studySessions: [], workouts: [], nutritionDay: () => null, hasChecklist: () => false, recoveryDone: () => false, plannedStudyMinutes: () => 0, fitnessPlan: () => ({ kind: 'rest', templateId: null, title: 'Rest' }) })
    assert.deepEqual(observations(summarizePeriod(empty, buildDays(empty), challengeRange(empty)), null, ''), [])
  })
})

describe('weight against the target of the time', () => {
  const entry = (date: string, weightKg: number) => ({ id: date, date, weightKg, note: '', createdAt: '', updatedAt: '' })
  const weights = [entry('2026-11-01', 70.6), entry('2026-11-04', 71), entry('2026-11-20', 72), entry('2026-12-01', 73), entry('2026-12-10', 73.4), entry('2026-12-21', 74)]
  /** 75 kg from 2 Nov, 80 kg from 5 Dec. Nothing was recorded before 2 Nov. */
  const before = recordGoals({}, goals, '2026-11-02')
  const after = recordGoals(before, { ...goals, targetWeightKg: 80 }, '2026-12-05')
  const source = (history = after, today = '2026-12-21') => ({ today, weights, goalsOn: (d: string) => goalsOn(history, d, goals) })
  const nov = { from: '2026-11-02', to: '2026-11-30' }
  const dec = { from: '2026-12-01', to: '2026-12-31' }

  it('changing the target from 75 to 80 kg leaves earlier weigh-ins at 75 kg', () => {
    const all = weightReport(source(), { from: '2026-10-25', to: '2026-12-21' })
    assert.deepEqual(all.points.map((p) => [p.date, p.targetKg]), [['2026-11-01', null], ['2026-11-04', 75], ['2026-11-20', 75], ['2026-12-01', 75], ['2026-12-10', 80], ['2026-12-21', 80]])
    assert.deepEqual(all.targetChanges, [{ date: '2026-12-05', fromKg: 75, toKg: 80 }])
    assert.equal(all.goalsKnownFrom, '2026-11-02', 'the earlier target is reported as unknown, not guessed')
    assert.deepEqual(weightReport(source(), nov), weightReport(source(before), nov), 'the November report is identical before and after the change')
  })
  it('each period has its own change, averages and progress', () => {
    const a = weightReport(source(), nov)
    const b = weightReport(source(), dec)
    assert.deepEqual([a.changeKg, a.averageKg, a.endGoals?.targetKg, a.progress?.percent], [1, 71.5, 75, 25], '72 kg on the way from 71 to 75')
    assert.deepEqual([b.changeKg, b.averageKg, b.endGoals?.targetKg, b.progress?.percent], [1, 73.47, 80, 33], '74 kg on the way from 71 to 80')
    assert.deepEqual(a.weeks.map((w) => [w.start, w.averageKg, w.entries, w.partial]), [['2026-11-02', 71, 1, false], ['2026-11-16', 72, 1, false]])
    assert.deepEqual(b.weeks.map((w) => [w.start, w.partial]), [['2026-11-30', true], ['2026-12-07', false], ['2026-12-21', true]], 'weeks cut off by the period or still running are marked')
    assert.deepEqual([b.months.length, b.months[0]?.averageKg, b.months[0]?.partial, b.end], [1, 73.47, true, '2026-12-21'])
  })
  it('a changed start weight applies from its date too', () => {
    const h = recordGoals(before, { ...goals, startWeightKg: 72 }, '2026-12-05')
    assert.deepEqual(weightReport(source(h), { from: nov.from, to: dec.to }).points.map((p) => p.startKg), [71, 71, 71, 72, 72])
  })
  it('gives no percentage it can’t stand behind', () => {
    assert.equal(weightReport(source(), { from: '2026-10-25', to: '2026-11-01' }).progress, null, 'target never recorded')
    assert.equal(weightReport(source(), { from: '2026-11-21', to: '2026-11-25' }).progress, null, 'no weigh-ins')
    assert.equal(weightReport(source(recordGoals({}, { ...goals, targetWeightKg: 71 }, '2026-11-02')), nov).progress, null, 'start equals target')
    const away = weightReport({ ...source(), weights: [entry('2026-11-04', 70)] }, nov)
    assert.deepEqual([away.movedAway, away.progress?.percent, away.changeKg], [true, 0, null])
  })
  it('one target entered long after the weigh-ins is not applied backwards', () => {
    const late = weightReport(source(recordGoals({}, goals, '2026-12-21')), { from: '2026-11-02', to: '2026-12-21' })
    assert.deepEqual(late.points.map((p) => p.targetKg), [null, null, null, null, 75])
  })
})
