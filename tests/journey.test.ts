/** Goals, milestones, measurements, achievements, insights, transformation and reports, checked against the raw records. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readProgressQuery } from '@/composables/useProgressRoute'
import { achievements } from '@/services/journey/achievements'
import { allGoalStatuses, configuredGoals, goalsAchievedBy, goalStatus, targetChanges } from '@/services/journey/goals'
import { insights } from '@/services/journey/insights'
import { convertLength, partReport, partSeries, readingOf, sessionNear, sideBySide } from '@/services/journey/measurements'
import { milestoneDays, milestoneRange, milestones, milestoneTitle, snapshotChanges, takeSnapshot } from '@/services/journey/milestones'
import { photoDifferences, photoNearDay, weightNear } from '@/services/journey/photos'
import { filterReflections, reflectionsText } from '@/services/journey/reflections'
import { buildReport, comparisonRange, NO_PRIVATE_PARTS, reportFileName, type Report, type ReportOptions } from '@/services/journey/reports'
import { transformation } from '@/services/journey/transformation'
import { addDaysISO } from '@/utils/date'
import { baseGoals, challengeContext, dayDate, END, fullJourney, goal, LENGTH, measurement, photo, START, target } from './support/challengeData'

const options = (over: Partial<ReportOptions>): ReportOptions => ({ kind: 'custom', range: { from: START, to: END }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm', ...over })
const flat = (r: Report) => JSON.stringify(r)
const cell = (r: Report, section: string, label: string) => r.sections.find((s) => s.id === section)?.blocks.flatMap((b) => (b.type === 'table' ? b.rows : [])).find((row) => row[0] === label)?.[1]

describe('goals', () => {
  it('increase: value, percent and the first day the target was reached', () => {
    const g = goal({ id: 'g', unit: 'projects', startValue: 0, original: target(4), progress: { [dayDate(5)]: 1, [dayDate(9)]: 4, [dayDate(12)]: 5 } })
    const ctx = challengeContext(dayDate(20), { goals: [g] })
    assert.deepEqual([goalStatus(g, ctx, dayDate(6)).percent, goalStatus(g, ctx, dayDate(6)).state], [25, 'active'])
    const now = goalStatus(g, ctx)
    assert.deepEqual([now.value, now.percent, now.achievedOn, now.state], [5, 100, dayDate(9), 'achieved'])
  })
  it('decrease goals count downwards', () => {
    const g = goal({ id: 'g', kind: 'decrease', unit: 'min', startValue: 60, original: target(30), progress: { [dayDate(3)]: 45 } })
    const ctx = challengeContext(dayDate(10), { goals: [g] })
    assert.equal(goalStatus(g, ctx).percent, 50)
    assert.equal(goalStatus({ ...g, progress: { [dayDate(3)]: 30 } }, ctx).achievedOn, dayDate(3))
  })
  it('a missing start is never invented: no percent without one', () => {
    const none = goal({ id: 'g', original: target(10) })
    const s = goalStatus(none, challengeContext(dayDate(10), { goals: [none] }))
    assert.deepEqual([s.start, s.value, s.percent], [null, null, null])
    const logged = goalStatus({ ...none, progress: { [dayDate(4)]: 2, [dayDate(6)]: 6 } }, challengeContext(dayDate(10)))
    assert.deepEqual([logged.start, logged.percent], [{ value: 2, from: 'record', date: dayDate(4) }, 50])
  })
  it('changing a target keeps the original, and the past keeps its own target', () => {
    const g = goal({ id: 'g', startValue: 0, original: target(4), history: { [START]: target(4), [dayDate(30)]: target(8) }, progress: { [dayDate(20)]: 4 } })
    const ctx = challengeContext(dayDate(40), { goals: [g] })
    const now = goalStatus(g, ctx)
    assert.deepEqual([now.achievedOn, now.originalAchievedOn, now.percent, now.target.target, now.goal.original.target], [null, dayDate(20), 50, 8, 4])
    assert.equal(goalStatus(g, ctx, dayDate(25)).achievedOn, dayDate(20))
    assert.deepEqual(targetChanges(g).map((c) => c.date), [dayDate(30)])
  })
  it('deadlines: overdue only after the day has passed', () => {
    const g = goal({ id: 'g', kind: 'complete', original: target(null, dayDate(10)) })
    const ctx = challengeContext(dayDate(12), { goals: [g] })
    assert.equal(goalStatus(g, ctx, dayDate(10)).state, 'active')
    assert.equal(goalStatus(g, ctx, dayDate(11)).state, 'overdue')
    assert.equal(goalStatus({ ...g, completedOn: dayDate(12) }, ctx).state, 'achieved')
  })
  it('ranges and averages are judged at the end, not the first time they touch the target', () => {
    const range = goal({ id: 'r', kind: 'range', original: target(70, dayDate(20), 72), progress: { [dayDate(2)]: 71, [dayDate(19)]: 75 } })
    const ctx = challengeContext(dayDate(30), { goals: [range] })
    assert.deepEqual([goalStatus(range, ctx, dayDate(5)).onTarget, goalStatus(range, ctx, dayDate(5)).achievedOn], [true, null])
    assert.equal(goalStatus(range, ctx).achievedOn, null)
    const attendance = goal({ id: 'a', area: 'fitness', measure: 'attendance', unit: '%', original: target(80) })
    assert.equal(goalStatus(attendance, challengeContext(dayDate(10), { goals: [attendance] })).achievedOn, null)
  })
  it('consistency goals count days, once each', () => {
    const g = goal({ id: 'c', kind: 'consistency', original: target(3), progress: { [dayDate(1)]: 1, [dayDate(2)]: 0, [dayDate(3)]: 1, [dayDate(8)]: 1 } })
    const s = goalStatus(g, challengeContext(dayDate(10), { goals: [g] }))
    assert.deepEqual([s.value, s.achievedOn], [3, dayDate(8)])
  })
  it('measured goals read the existing records', () => {
    const ctx = challengeContext(END, fullJourney())
    const by = Object.fromEntries(allGoalStatuses(ctx).map((s) => [s.goal.id, s]))
    const hours = ctx.source.studySessions.reduce((s, x) => s + x.durationSeconds, 0) / 3600
    assert.ok(Math.abs(by.g1!.value! - hours) < 0.01)
    assert.equal(by.g3!.value, Math.max(...ctx.source.workouts.flatMap((w) => w.exercises.filter((e) => e.name === 'Bench press').flatMap((e) => e.sets.map((s) => s.weightKg!)))))
    assert.equal(by.g4!.value, 98.5)
    assert.ok(goalsAchievedBy(ctx).includes('Total study hours'))
  })
  it('targets from Settings are read from their dated history, original and current', () => {
    const ctx = challengeContext(dayDate(60), {}, { goalHistory: { [START]: baseGoals, [dayDate(40)]: { ...baseGoals, targetWeightKg: 80 } } })
    const w = configuredGoals(ctx).find((c) => c.id === 'targetWeight')!
    assert.deepEqual([w.original, w.current, w.changed], ['75.0 kg', '80.0 kg', true])
    assert.deepEqual(configuredGoals({ ...ctx, goalHistory: {} }), [])
  })
})

describe('milestones', () => {
  it('fits the length of the challenge', () => {
    assert.deepEqual(milestoneDays(120), [1, 7, 30, 60, 90, 120])
    assert.deepEqual(milestoneDays(100), [1, 7, 30, 60, 90, 100])
    assert.deepEqual(milestoneDays(92), [1, 7, 30, 60, 92])
    assert.deepEqual(milestoneDays(7), [1, 7])
    assert.deepEqual(milestoneDays(1), [1])
    assert.deepEqual([60, 90, 120].map((d) => milestoneTitle(d, 120)), ['Halfway review', 'Final month preparation', 'Final transformation report'])
  })
  it('periods meet without gaps or overlaps', () => {
    const ctx = challengeContext()
    const ranges = milestoneDays(LENGTH).map((d) => milestoneRange(ctx, d))
    assert.equal(ranges[0]!.from, START)
    assert.equal(ranges.at(-1)!.to, END)
    ranges.slice(1).forEach((r, i) => assert.equal(r.from, addDaysISO(ranges[i]!.to, 1)))
  })
  it('reaching the date makes it available, never reviewed', () => {
    const at = (day: number, journey = {}) => Object.fromEntries(milestones(challengeContext(dayDate(day), journey)).map((m) => [m.day, m.status]))
    assert.equal(at(29)[30], 'upcoming')
    assert.equal(at(30)[30], 'available')
    const draft = { id: 'day-30', kind: 'milestone' as const, day: 30, answers: { notes: 'x' }, reviewedAt: null, snapshot: null, createdAt: '', updatedAt: '' }
    assert.equal(at(45, { reviews: [draft] })[30], 'available')
    assert.equal(at(45, { reviews: [{ ...draft, reviewedAt: `${dayDate(45)}T00:00:00Z` }] })[30], 'reviewed')
  })
  it('a saved review keeps its numbers and shows what was edited later', () => {
    const before = challengeContext(dayDate(35))
    const snapshot = takeSnapshot(before, dayDate(30), 'now')
    assert.equal(snapshot.to, dayDate(30))
    assert.deepEqual(snapshotChanges(before, snapshot), [])
    assert.deepEqual(snapshotChanges(challengeContext(dayDate(60)), snapshot), [], 'later days don’t change an earlier period')
    const edited = challengeContext(dayDate(60), {}, { skipDays: [12] })
    assert.ok(snapshotChanges(edited, snapshot).some((c) => c.key === 'studyMinutes' && c.saved! > c.now!))
  })
})

describe('body measurements', () => {
  const list = [measurement(1, { chest: 94, waist: 80 }), measurement(30, { chest: 38, bodyFat: 18 }, { unit: 'in' }), measurement(60, { waist: 82, bicepsLeft: 32, bicepsRight: 33 })]
  it('converts exactly and back', () => {
    assert.equal(convertLength(10, 'in', 'cm'), 25.4)
    assert.ok(Math.abs(convertLength(convertLength(94.3, 'cm', 'in'), 'in', 'cm') - 94.3) < 1e-9)
    assert.equal(readingOf(list[1]!, 'bodyFat', 'cm'), 18, 'a percentage is never converted')
  })
  it('a part not measured is missing, not zero', () => {
    assert.equal(readingOf(list[1]!, 'waist', 'cm'), null)
    assert.deepEqual(partSeries(list, 'waist', 'cm').map((r) => r.value), [80, 82])
    assert.equal(partReport(list, 'neck', 'cm'), null)
  })
  it('compares across units, and in a period only with its own values', () => {
    const r = partReport(list, 'chest', 'cm')!
    assert.ok(Math.abs(r.change! - 2.52) < 1e-9)
    assert.ok(Math.abs(r.changePercent! - (2.52 / 94) * 100) < 1e-9)
    assert.equal(partReport(list, 'chest', 'cm', { from: dayDate(20), to: dayDate(40) })!.change, null)
    assert.equal(partReport([...list, measurement(90, { bodyFat: 16 })], 'bodyFat', 'cm')!.changePercent, null)
  })
  it('left/right needs both sides on one day', () => {
    assert.deepEqual(sideBySide(list, 'cm').map((p) => [p.label, p.difference]), [['Biceps', -1]])
    assert.deepEqual(sideBySide([measurement(1, { bicepsLeft: 30 }), measurement(2, { bicepsRight: 31 })], 'cm'), [])
  })
  it('photo comparisons use real records near both dates only', () => {
    const weights = [{ id: 'a', date: dayDate(2), weightKg: 71, notes: '' }, { id: 'b', date: dayDate(60), weightKg: 73.5, notes: '' }] as never[]
    const d = photoDifferences(photo(1), photo(60), weights, list, 'cm')
    assert.deepEqual(d.map((x) => [x.label, x.change]), [['Weight', 2.5], ['Waist', 2]])
    assert.equal(weightNear(weights, dayDate(20)), null)
    assert.equal(sessionNear(list, dayDate(20)), null)
    assert.equal(photoNearDay([photo(33)], START, 30)?.id, 'p33')
    assert.equal(photoNearDay([photo(50)], START, 30), null)
  })
})

describe('achievements', () => {
  const by = (ctx: ReturnType<typeof challengeContext>) => Object.fromEntries(achievements(ctx).map((a) => [a.id, a]))
  it('nothing is awarded without records', () => {
    const ctx = challengeContext(START)
    const empty = { ...ctx, source: { ...ctx.source, topics: [], studySessions: [], workouts: [], weights: [], nutritionDay: () => null, routine: () => ({ done: 0, total: 10 }), hasChecklist: () => false } }
    assert.deepEqual(achievements({ ...empty, days: [], pbEvents: [] }).filter((a) => a.earnedOn).map((a) => a.id), [])
  })
  it('dates match the raw records, each achievement once, none in the future', () => {
    const ctx = challengeContext(dayDate(70), fullJourney())
    const all = achievements(ctx)
    assert.equal(new Set(all.map((a) => a.id)).size, all.length)
    assert.ok(all.every((a) => !a.earnedOn || a.earnedOn <= dayDate(70)))
    const a = by(ctx)
    const topics = ctx.source.topics.map(ctx.source.completedOn).filter(Boolean).sort()
    assert.equal(a['topic-10']!.earnedOn, topics[9])
    assert.equal(a['workout-10']!.earnedOn, ctx.source.workouts.map((w) => w.date).sort()[9])
    assert.equal(a['day-60']!.earnedOn, dayDate(60))
    assert.equal(a['day-90']!.earnedOn, null)
    assert.equal(a.finished!.earnedOn, null)
  })
  it('free study days don’t break a learning streak, a missed one does', () => {
    assert.equal(by(challengeContext(dayDate(20)))['study-streak-7']!.earnedOn, dayDate(8), 'Sunday is free: day 7 is skipped, not counted')
    assert.equal(by(challengeContext(dayDate(20), {}, { skipDays: [4] }))['study-streak-7']!.earnedOn, dayDate(12))
  })
  it('protein is judged against the target of each day', () => {
    const strict = { [START]: { ...baseGoals, proteinTargetG: 60 }, [dayDate(10)]: { ...baseGoals, proteinTargetG: 500 } }
    assert.ok(by(challengeContext(dayDate(30), {}, { goalHistory: strict }))['protein-7']!.earnedOn! < dayDate(10))
  })
  it('deleting the records takes the achievement back', () => {
    const ctx = challengeContext(dayDate(40))
    assert.ok(by(ctx)['workout-1']!.earnedOn)
    assert.equal(by({ ...ctx, source: { ...ctx.source, workouts: [] } })['workout-1']!.earnedOn, null)
  })
})

describe('insights', () => {
  it('say what was recorded, with their basis, and nothing for an empty period', () => {
    const ctx = challengeContext(dayDate(60))
    const list = insights(ctx, { from: dayDate(31), to: dayDate(60) }, { from: dayDate(1), to: dayDate(30) }, { now: 'in this period', before: 'before' })
    assert.ok(list.length >= 4)
    assert.ok(list.every((i) => i.text && i.basis))
    assert.doesNotMatch(list.map((i) => i.text).join(' '), /because|caused|due to|NaN|undefined|Infinity/)
    const empty = challengeContext(dayDate(10), {}, { skipDays: Array.from({ length: 10 }, (_, i) => i + 1) })
    assert.doesNotMatch(insights(empty, { from: START, to: dayDate(10) }, null, { now: 'now', before: 'before' }).map((i) => i.text).join(' '), /studied 0|0 min|NaN/)
  })
})

describe('Day 1 and Day 120', () => {
  it('matches the records and names the last day', () => {
    const ctx = challengeContext(END, fullJourney())
    const t = transformation(ctx, 'cm')
    assert.deepEqual([t.finished, t.nowLabel], [true, 'Day 120'])
    assert.equal(t.body[0]!.start, '71.0 kg')
    assert.equal(t.body.find((b) => b.label === 'Chest')!.change, '+4.5 cm')
    assert.equal(t.learning[0]!.value, '60 of 60')
    assert.equal(t.learning.find((r) => r.label === 'Longest learning streak')!.value, `${ctx.source.studySessions.length} days`, 'free days aren’t study days')
    assert.equal(t.fitness[0]!.value, String(ctx.source.workouts.length))
    assert.doesNotMatch(JSON.stringify(t), /NaN|undefined|Infinity/)
  })
  it('before the end it compares with the latest day', () => {
    assert.deepEqual([transformation(challengeContext(dayDate(40)), 'cm').finished, transformation(challengeContext(dayDate(40)), 'cm').nowLabel], [false, 'Day 40'])
  })
  it('a late first measurement is labelled, never shown as Day 1', () => {
    const t = transformation(challengeContext(dayDate(60), { measurements: [measurement(25, { chest: 95 }), measurement(55, { chest: 96 })] }), 'cm')
    assert.match(t.body[1]!.note!, /Day 25, not Day 1/)
    assert.ok(!t.summary.started.some((s) => s.includes('Chest')))
    assert.equal(transformation(challengeContext(dayDate(60)), 'cm').body.length, 1, 'no measurements: no made-up rows')
  })
})

describe('reports', () => {
  const ctx = challengeContext(END, fullJourney())
  it('file names', () => {
    const name = (o: Partial<ReportOptions>) => reportFileName(options(o), LENGTH)
    assert.equal(name({ kind: 'weekly', range: { from: '2026-12-21', to: '2026-12-27' } }), 'My-Growth-Tracker-Weekly-2026-12-21.pdf')
    assert.equal(name({ kind: 'monthly', range: { from: '2026-12-01', to: '2026-12-31' } }), 'My-Growth-Tracker-Monthly-2026-12.pdf')
    assert.equal(name({ kind: 'challenge' }), 'My-Growth-Tracker-Day-120-Report.pdf')
    assert.equal(name({ kind: 'milestone', day: 30 }), 'My-Growth-Tracker-Day-30-Report.pdf')
  })
  it('private parts are left out unless asked for, each on its own', () => {
    const text = flat(buildReport(ctx, options({ kind: 'challenge' })))
    assert.doesNotMatch(text, /PRIVATE-|Chest|chest|"photos"|First body measurement|First progress photo/)
    const only = (key: keyof ReportOptions['include']) => flat(buildReport(ctx, options({ kind: 'challenge', include: { ...NO_PRIVATE_PARTS, [key]: true } })))
    assert.match(only('reflections'), /PRIVATE-REFLECTION[\s\S]*PRIVATE-FINAL-REVIEW/)
    assert.doesNotMatch(only('reflections'), /PRIVATE-(GOAL|MEASURE)-NOTE|"type":"photos"/)
    assert.match(only('notes'), /PRIVATE-GOAL-NOTE/)
    assert.match(only('notes'), /Felt heavy after dinner/)
    assert.doesNotMatch(only('notes'), /PRIVATE-(REFLECTION|MEASURE)/)
    assert.match(only('measurements'), /Chest/)
    assert.match(only('photos'), /"type":"photos"/)
    assert.equal(buildReport(ctx, options({})).name, null)
  })
  it('weekly and monthly numbers match the records', () => {
    const range = { from: '2026-12-01', to: '2026-12-31' }
    const r = buildReport(ctx, options({ kind: 'monthly', range, compare: 'previous' }))
    const minutes = ctx.source.studySessions.filter((s) => s.date >= range.from && s.date <= range.to).reduce((s, x) => s + x.durationSeconds / 60, 0)
    assert.equal(cell(r, 'learning', 'Study time'), `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)
    assert.equal(r.sections.find((s) => s.id === 'comparison')?.title, 'Compared with: November 2026')
    const weekly = buildReport(ctx, options({ kind: 'weekly', range: { from: dayDate(8), to: dayDate(14) }, compare: 'previous' }))
    assert.match(cell(weekly, 'fitness', 'Finished workouts')!, new RegExp(`^${ctx.source.workouts.filter((w) => w.date >= dayDate(8) && w.date <= dayDate(14)).length} `))
  })
  it('each day keeps the targets of that day', () => {
    const changed = challengeContext(END, {}, { goalHistory: { [START]: baseGoals, [dayDate(60)]: { ...baseGoals, targetWeightKg: 80 } } })
    const early = buildReport(changed, options({ range: { from: START, to: dayDate(30) } }))
    assert.equal(cell(early, 'weight', 'Target at the end'), '75.0 kg')
    assert.equal(cell(buildReport(changed, options({ range: { from: dayDate(70), to: dayDate(90) } })), 'weight', 'Target at the end'), '80.0 kg')
  })
  it('missing days are named and never drawn as zero', () => {
    const gaps = challengeContext(dayDate(14), {}, { skipDays: [9, 10, 11] })
    const r = buildReport(gaps, options({ kind: 'weekly', range: { from: dayDate(8), to: dayDate(14) } }))
    assert.ok(r.notes.some((n) => /3 days of 7 have no records/.test(n)), r.notes.join('|'))
    const chart = r.sections.find((s) => s.id === 'nutrition')!.blocks.find((b) => b.type === 'chart')!
    assert.equal(chart.type === 'chart' && chart.series[0]!.data[1], null)
  })
  it('food without an estimate is unknown, not 0 g', () => {
    const ctx = challengeContext(dayDate(35))
    const day34 = { from: dayDate(33), to: dayDate(35) }
    const chart = buildReport(ctx, options({ range: day34 })).sections.find((s) => s.id === 'nutrition')!.blocks.find((b) => b.type === 'chart')!
    assert.ok(chart.type === 'chart' && chart.series[0]!.data[1] === null && chart.series[0]!.data[0]! > 0)
  })
  it('an unfinished challenge says so; a future period is empty, not zero', () => {
    const now = challengeContext(dayDate(40))
    assert.ok(buildReport(now, options({ kind: 'challenge' })).notes.some((n) => n.includes('isn’t finished')))
    const future = buildReport(now, options({ range: { from: dayDate(50), to: dayDate(60) } }))
    assert.deepEqual([future.sections, future.notes.at(-1)], [[], 'There are no challenge days in this period yet.'])
  })
  it('comparisons: previous, milestone and baseline, never with itself', () => {
    const c = (o: Partial<ReportOptions>) => comparisonRange(ctx, options(o))
    assert.deepEqual(c({ kind: 'weekly', range: { from: dayDate(8), to: dayDate(14) }, compare: 'previous' })!.range, { from: START, to: dayDate(7) })
    assert.equal(c({ kind: 'weekly', range: { from: START, to: dayDate(7) }, compare: 'previous' }), null)
    assert.equal(c({ kind: 'weekly', range: { from: START, to: dayDate(7) }, compare: 'baseline' }), null)
    assert.deepEqual(c({ kind: 'milestone', day: 60, range: milestoneRange(ctx, 60), compare: 'milestone' })!.range, milestoneRange(ctx, 30))
    assert.equal(c({ kind: 'milestone', day: 1, range: milestoneRange(ctx, 1), compare: 'milestone' }), null)
  })
  it('no report ever shows a broken number', () => {
    for (const today of [START, dayDate(3), dayDate(45), END]) for (const kind of ['daily', 'weekly', 'monthly', 'milestone', 'challenge'] as const) {
      const c = challengeContext(today, fullJourney())
      const range = kind === 'daily' ? { from: today, to: today } : kind === 'challenge' ? { from: START, to: END } : { from: START, to: dayDate(7) }
      assert.doesNotMatch(flat(buildReport(c, options({ kind, day: 1, range, compare: 'baseline', include: { reflections: true, notes: true, measurements: true, photos: true } }))), /NaN|undefined|Infinity|\[object/)
    }
  })
})

describe('reflections and page address', () => {
  it('search finds every word, in any answer, and filters by month', () => {
    const list = fullJourney().reflections!
    assert.equal(filterReflections(list, 'evening SLOT', '').length, list.length)
    assert.equal(filterReflections(list, 'evening nothing', '').length, 0)
    assert.deepEqual(filterReflections(list, '', '2026-12').map((r) => r.weekStart.slice(0, 7)), Array(4).fill('2026-12'))
    assert.match(reflectionsText(list, START), /Week 1: 2026-11-02 to 2026-11-08[\s\S]*What went well this week\?/)
  })
  it('unknown sections, views and dates fall back safely', () => {
    assert.deepEqual(readProgressQuery({}), { section: 'overview', view: '', range: 'last30', from: '', to: '' })
    assert.deepEqual(readProgressQuery({ section: 'body', view: 'photos', range: 'custom', from: '2026-11-05', to: 'x' }), { section: 'body', view: 'photos', range: 'custom', from: '2026-11-05', to: '' })
    assert.deepEqual(readProgressQuery({ section: ['a'], view: 'final', range: '<x>' }), { section: 'overview', view: '', range: 'last30', from: '', to: '' })
  })
})
