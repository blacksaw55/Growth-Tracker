/** Stage 5.3: nothing private in a report unless chosen (checked in the PDF file itself), goal dates that respect when a target applied, and honest study-goal wording. */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { inflateSync } from 'node:zlib'
import { achievements } from '@/services/journey/achievements'
import { configuredGoals, goalsAchievedBy, goalStatus } from '@/services/journey/goals'
import { insights } from '@/services/journey/insights'
import { buildReport, NO_PRIVATE_PARTS, type ReportKind, type ReportOptions } from '@/services/journey/reports'
import { transformation } from '@/services/journey/transformation'
import { renderReport } from '@/services/pdf/renderReport'
import type { ChallengeGoal, JourneyState } from '@/types/journey'
import type { GoalHistory } from '@/types/preferences'
import { baseGoals, challengeContext, dayDate, END, fullJourney, goal, LENGTH, measurement, photo, START, target } from './support/challengeData'

// ── 1. Private parts ────────────────────────────────────────────────────────

/** The text in the finished PDF file: its page streams, unpacked, without any help from the code that wrote it. */
function pdfText(bytes: ArrayBuffer): string {
  const file = Buffer.from(bytes)
  const raw = file.toString('latin1')
  const out: string[] = [...raw.matchAll(/\/(?:Title|Subject|Author|Keywords)\s*\(((?:\\.|[^\\)])*)\)/g)].map((m) => m[1]!)
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const from = m.index + m[0].length
    const part = file.subarray(from, raw.indexOf('endstream', from))
    let page = part.toString('latin1')
    try { page = inflateSync(part).toString('latin1') } catch { /* not compressed */ }
    for (const t of page.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)) out.push(t[1]!.replace(/\\([()\\])/g, '$1'))
  }
  return out.join(' ')
}
type Part = keyof ReportOptions['include']
/** Each marker, and what has to be switched on before it may appear. `null` = never. */
const MARKERS: Record<string, Part[] | null> = {
  XGOALREACHED: ['measurements'], XGOALOVERDUE: ['measurements'], XBODYBYHAND: ['measurements'], XBODYPART: ['measurements'],
  XMEASURENOTE: ['measurements', 'notes'], XMEASUREGOALNOTE: ['measurements', 'notes'], XGOALNOTE: ['notes'],
  XPHOTOLABEL: ['photos'], XPHOTOCAPTION: null, XPHOTONOTE: null, XSNAPSHOT: null,
  XREFLECTION: ['reflections'], XREVIEW: ['reflections'], XFINAL: ['reflections'],
}
const PARTS: Part[] = ['reflections', 'notes', 'measurements', 'photos']
const review = (day: number, over: object) => ({ id: `day-${day}`, kind: 'milestone' as const, day, answers: { notes: 'XREVIEW' }, reviewedAt: `${dayDate(day)}T10:00:00Z`, snapshot: { takenAt: '', from: START, to: dayDate(day), metrics: {}, goalsAchieved: ['XSNAPSHOT'] }, createdAt: '', updatedAt: '', ...over })
const marked = (): Partial<JourneyState> => ({
  goals: [
    goal({ id: 'a', title: 'XGOALREACHED chest 97 cm', area: 'body', measure: 'measurement', ref: 'chest', unit: 'cm', original: target(97), notes: 'XMEASUREGOALNOTE' }),
    goal({ id: 'b', title: 'XGOALOVERDUE waist', area: 'personal', kind: 'decrease', measure: 'measurement', ref: 'waist', unit: 'cm', original: target(70, dayDate(110)), priority: 'high' }),
    goal({ id: 'c', title: 'XBODYBYHAND', area: 'body', unit: '%', original: target(15), progress: { [dayDate(20)]: 16 } }),
    goal({ id: 'd', title: 'Read books', unit: 'books', startValue: 0, original: target(5), progress: { [dayDate(20)]: 5 }, notes: 'XGOALNOTE' }),
  ],
  measurements: [measurement(1, { chest: 94, waist: 80, 'custom:XBODYPART': 20 }), measurement(90, { chest: 97.5, waist: 79, 'custom:XBODYPART': 21 }, { notes: 'XMEASURENOTE', conditions: 'XMEASURENOTE' })],
  photos: [photo(1, { view: 'custom', label: 'XPHOTOLABEL', caption: 'XPHOTOCAPTION', notes: 'XPHOTONOTE' })],
  reflections: [{ ...fullJourney().reflections![0]!, answers: { wentWell: 'XREFLECTION' } }],
  reviews: [review(30, {}), review(LENGTH, { id: 'final', kind: 'final', answers: { proud: 'XFINAL' } })],
})
const report = (over: Partial<ReportOptions> = {}, journey = marked()) => buildReport(challengeContext(END, journey), { kind: 'challenge', range: { from: START, to: END }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm', ...over })
const asPdf = (r: ReturnType<typeof report>) => pdfText(renderReport(r, { generatedOn: '1 March 2027' }).output('arraybuffer') as ArrayBuffer)

describe('private parts of a report', () => {
  it('every combination: the PDF and the preview hold exactly what was chosen', () => {
    for (let bits = 0; bits < 16; bits++) {
      const include = Object.fromEntries(PARTS.map((p, i) => [p, !!(bits & (1 << i))])) as unknown as ReportOptions['include']
      const r = report({ include })
      const pdf = asPdf(r)
      const preview = JSON.stringify(r)
      assert.match(pdf, /Read books/, 'the PDF text is really read')
      for (const [marker, needs] of Object.entries(MARKERS)) {
        const allowed = needs !== null && needs.every((p) => include[p])
        const on = PARTS.filter((p) => include[p]).join('+') || 'nothing'
        assert.equal(pdf.includes(marker), allowed, `${marker} in the PDF with ${on} on`)
        assert.equal(preview.includes(marker), allowed, `${marker} in the preview with ${on} on`)
      }
    }
  })
  it('every kind of report leaves private parts out by default, also when comparing', () => {
    const kinds: [ReportKind, string, string, number?][] = [['daily', dayDate(90), dayDate(90)], ['weekly', dayDate(85), dayDate(91)], ['monthly', '2027-01-01', '2027-01-31'], ['milestone', dayDate(61), dayDate(90), 90], ['milestone', dayDate(91), END, LENGTH], ['custom', dayDate(80), END], ['challenge', START, END]]
    for (const [kind, from, to, day] of kinds) for (const compare of ['previous', 'milestone', 'baseline'] as const) {
      const pdf = asPdf(report({ kind, range: { from, to }, day, compare }))
      for (const marker of Object.keys(MARKERS)) assert.ok(!pdf.includes(marker), `${marker} in a ${kind} report`)
      assert.doesNotMatch(pdf, /97(\.5)? cm|First body measurement|First progress photo|Felt heavy/)
    }
  })
  it('building a report changes no record, and the default can’t be switched on by accident', () => {
    const ctx = challengeContext(END, marked())
    const before = JSON.stringify(ctx.journey)
    buildReport(ctx, { kind: 'challenge', range: { from: START, to: END }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm' })
    assert.equal(JSON.stringify(ctx.journey), before)
    assert.ok(Object.isFrozen(NO_PRIVATE_PARTS) && Object.values(NO_PRIVATE_PARTS).every((v) => v === false))
  })
})

// ── 2. The day a goal was reached ───────────────────────────────────────────

const on = (progress: Record<number, number>) => Object.fromEntries(Object.entries(progress).map(([d, v]) => [dayDate(Number(d)), v]))
const versions = (...list: [number, ReturnType<typeof target>][]): Pick<ChallengeGoal, 'original' | 'history'> => ({ original: list[0]![1], history: Object.fromEntries(list.map(([d, t]) => [dayDate(d), t])) })
const at = (g: ChallengeGoal, day = LENGTH, journey: Partial<JourneyState> = {}) => goalStatus(g, challengeContext(dayDate(day), { goals: [g], ...journey }))
const earned = (g: ChallengeGoal, day = LENGTH) => achievements(challengeContext(dayDate(day), { goals: [g] })).filter((a) => a.id.startsWith('goal-') && a.earnedOn).map((a) => [a.title, a.earnedOn])

describe('the day a goal was reached', () => {
  it('a lowered target is credited from the day it applied, not before', () => {
    const g = goal({ id: 'g', title: 'Projects', unit: 'projects', startValue: 0, ...versions([1, target(5)], [100, target(2)]), progress: on({ 20: 1, 70: 3 }) })
    const s = at(g)
    assert.deepEqual([s.achievedOn, s.originalAchievedOn, s.state, s.percent], [dayDate(100), null, 'achieved', 100])
    assert.deepEqual(earned(g), [['Projects', dayDate(100)]])
    const ctx = challengeContext(END, { goals: [g] })
    assert.equal(goalStatus(g, ctx, dayDate(99)).state, 'active')
    assert.deepEqual([goalsAchievedBy(ctx, dayDate(99)), goalsAchievedBy(ctx, dayDate(100))], [[], ['Projects']])
  })
  it('a lowered target not met yet is credited when it is met', () => {
    assert.equal(at(goal({ id: 'g', ...versions([1, target(5)], [50, target(4)]), progress: on({ 20: 1, 70: 4 }) })).achievedOn, dayDate(70))
  })
  it('a raised target is open again, and what was earned stays earned', () => {
    const g = goal({ id: 'g', title: 'Projects', unit: 'projects', ...versions([1, target(3)], [80, target(8)]), progress: on({ 70: 3, 90: 5 }) })
    const s = at(g)
    assert.deepEqual([s.achievedOn, s.originalAchievedOn, s.state], [null, dayDate(70), 'active'])
    assert.deepEqual(earned(g), [['Projects (target 3 projects)', dayDate(70)]])
  })
  it('several changes: each target only counts while it applied', () => {
    const g = goal({ id: 'g', title: 'P', ...versions([1, target(10)], [30, target(4)], [60, target(8)], [90, target(6)]), progress: on({ 20: 3, 40: 4, 70: 7 }) })
    assert.deepEqual([29, 45, 75, 89, 90].map((d) => at(g, d).achievedOn), [null, dayDate(40), null, null, dayDate(90)])
    assert.deepEqual(earned(g), [['P (target 4)', dayDate(40)], ['P', dayDate(90)]])
  })
  it('lowering a target already beaten doesn’t award it twice', () => {
    const g = goal({ id: 'g', title: 'P', ...versions([1, target(5)], [100, target(2)]), progress: on({ 70: 5 }) })
    assert.deepEqual([at(g).achievedOn, at(g).originalAchievedOn], [dayDate(100), dayDate(70)])
    assert.deepEqual(earned(g), [['P', dayDate(70)]])
  })
  it('a goal that counts down, judged by the latest value on the day of the change', () => {
    const g = (progress: Record<number, number>) => goal({ id: 'g', kind: 'decrease', startValue: 60, ...versions([1, target(30)], [50, target(45)]), progress: on(progress) })
    assert.equal(at(g({ 20: 44 })).achievedOn, dayDate(50))
    assert.equal(at(g({ 20: 44, 40: 50 })).achievedOn, null, 'it had gone back up')
    assert.equal(at(g({ 20: 44, 40: 50, 60: 45 })).achievedOn, dayDate(60))
  })
  it('strength: the best lift so far meets a lowered target', () => {
    const g = goal({ id: 'g', measure: 'strength', ref: 'Bench press', unit: 'kg', ...versions([1, target(500)], [100, target(42.5)]) })
    assert.equal(at(g).achievedOn, dayDate(100))
  })
  it('moving only the deadline keeps the day it was reached', () => {
    const g = goal({ id: 'g', ...versions([1, target(3, dayDate(60))], [80, target(3, dayDate(110))]), progress: on({ 50: 3 }) })
    assert.deepEqual([at(g).achievedOn, earned(g).length], [dayDate(50), 1])
    const late = { ...g, progress: {} }
    assert.deepEqual([at(late, 70).state, at(late, 81).state, at(late, 111).state], ['overdue', 'active', 'overdue'])
  })
  it('ranges are judged at a deadline only if that range applied then', () => {
    const progress = on({ 10: 71 })
    const g = goal({ id: 'g', kind: 'range', ...versions([1, target(80, dayDate(60), 82)], [90, target(70, dayDate(60), 72)]), progress })
    assert.deepEqual([at(g, 89).achievedOn, at(g).achievedOn], [null, dayDate(90)])
    const extended = goal({ id: 'g', kind: 'range', ...versions([1, target(70, dayDate(40), 72)], [50, target(70, dayDate(100), 72)]), progress })
    assert.deepEqual([at(extended, 60).achievedOn, at(extended, 60).originalAchievedOn, at(extended, 101).achievedOn], [null, dayDate(40), dayDate(100)])
    assert.equal(earned(extended, 60).length, 1)
    const changedBefore = goal({ id: 'g', kind: 'range', ...versions([1, target(70, dayDate(40), 72)], [30, target(80, dayDate(100), 82)]), progress })
    assert.deepEqual(earned(changedBefore), [])
  })
  it('consistency goals count the days, and credit a lowered number on its own date', () => {
    const g = goal({ id: 'g', kind: 'consistency', ...versions([1, target(10)], [50, target(3)]), progress: on({ 2: 1, 3: 1, 4: 1 }) })
    assert.deepEqual([at(g).achievedOn, at(g, 49).achievedOn], [dayDate(50), null])
  })
  it('without a starting value the date still holds and no percentage is made up', () => {
    const g = goal({ id: 'g', ...versions([1, target(5)], [100, target(2)]), progress: {} })
    assert.deepEqual([at(g).achievedOn, at(g).percent, at(g).start], [null, null, null])
    assert.equal(at({ ...g, progress: on({ 70: 3 }) }).achievedOn, dayDate(100))
  })
  it('changed on the day it was set: the new target counts from the start', () => {
    const g = goal({ id: 'g', original: target(5), history: { [START]: target(2) }, progress: on({ 4: 2 }) })
    assert.deepEqual([at(g).achievedOn, at(g).originalAchievedOn], [dayDate(4), null])
  })
  it('the weight target from Settings follows the same rule', () => {
    const ctx = (goalHistory: GoalHistory, today = END) => {
      const c = challengeContext(today, {}, { goalHistory })
      const weights = [[1, 71], [40, 73], [70, 75.2], [80, 74]].filter(([d]) => dayDate(d!) <= today).map(([d, weightKg]) => ({ id: String(d), date: dayDate(d!), weightKg, notes: '' }))
      return { ...c, source: { ...c.source, weights: weights as never } }
    }
    const weight = (h: GoalHistory, asOf?: string) => configuredGoals(ctx(h), asOf).find((c) => c.id === 'targetWeight')!
    const lowered = { [START]: { ...baseGoals, targetWeightKg: 80 }, [dayDate(100)]: { ...baseGoals, targetWeightKg: 73 } }
    assert.deepEqual([weight(lowered).achievedOn, weight(lowered).originalAchievedOn], [dayDate(100), null])
    assert.deepEqual([weight(lowered, dayDate(90)).achievedOn, weight(lowered, dayDate(90)).current], [null, '80.0 kg'])
    const raised = { [START]: baseGoals, [dayDate(75)]: { ...baseGoals, targetWeightKg: 80 } }
    assert.deepEqual([weight(raised).achievedOn, weight(raised).originalAchievedOn], [null, dayDate(70)])
    const other = { [START]: baseGoals, [dayDate(75)]: { ...baseGoals, waterTargetMl: 4000 } }
    assert.equal(weight(other).achievedOn, dayDate(70), 'changing another target moves nothing')
    const losing = { [START]: { ...baseGoals, startWeightKg: 80, targetWeightKg: 60 }, [dayDate(90)]: { ...baseGoals, startWeightKg: 80, targetWeightKg: 74 } }
    assert.equal(weight(losing).achievedOn, dayDate(90))
    assert.match(transformation(ctx(lowered), 'cm').summary.achieved[0]!, /Target weight reached/)
  })
  it('a report about an earlier period shows the targets of that period', () => {
    const g = goal({ id: 'g', title: 'Projects', unit: 'projects', ...versions([1, target(5)], [100, target(2)]), progress: on({ 20: 1, 70: 3 }) })
    const later = goal({ id: 'n', title: 'Started later', startDate: dayDate(100), original: target(1) })
    const r = (to: number) => buildReport(challengeContext(END, { goals: [g, later] }, { goalHistory: { [START]: baseGoals, [dayDate(100)]: { ...baseGoals, targetWeightKg: 80 } } }), { kind: 'custom', range: { from: START, to: dayDate(to) }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm' })
    const rows = (to: number) => r(to).sections.find((s) => s.id === 'goals')!.blocks.flatMap((b) => (b.type === 'table' ? b.rows : []))
    assert.deepEqual(rows(90).find((x) => x[0] === 'Projects')!.slice(1, 4), ['3 projects', '5 projects', '5 projects'])
    assert.match(rows(90).find((x) => x[0] === 'Projects')![4]!, /^In progress/)
    assert.equal(rows(90).find((x) => x[0] === 'Target weight')![2], 'Unchanged')
    assert.ok(!rows(90).some((x) => x[0] === 'Started later'))
    assert.ok(!JSON.stringify(r(90).sections.find((s) => s.id === 'achievements')).includes('Projects'))
    assert.match(rows(120).find((x) => x[0] === 'Projects')![4]!, /^Reached/)
    assert.equal(rows(120).find((x) => x[0] === 'Target weight')![2], '80.0 kg')
  })
})

// ── 3. Study goal wording ───────────────────────────────────────────────────

describe('study goal wording', () => {
  /** One finished week with a goal of 600 minutes, and this many minutes logged. */
  const say = (minutes: number, today = dayDate(20)) => {
    const c = challengeContext(today)
    const days = c.days.map((d) => ({ ...d, studyMinutes: d.date === dayDate(8) ? minutes : 0 }))
    const list = insights({ ...c, days, source: { ...c.source, studySessions: [] } }, { from: dayDate(8), to: dayDate(14) }, null, { now: 'in this period', before: 'before' })
    return list.filter((i) => i.section === 'learning' && /study(-time)? goal|study time was/i.test(i.text))
  }
  const text = (minutes: number, today?: string) => { const l = say(minutes, today); assert.equal(l.length, 1, `${minutes}: ${l.map((i) => i.text).join(' | ')}`); return l[0]! }
  it('reached means reached', () => {
    for (const m of [600, 601, 700]) assert.deepEqual([text(m).text, text(m).tone], ['You reached your study-time goal.', 'good'])
  })
  it('1 to 14 minutes short is almost, with the minutes', () => {
    for (const left of [1, 5, 10, 14]) {
      const s = text(600 - left)
      assert.match(s.text, new RegExp(`almost reached.*\\b${left} minutes? left`, 'i'))
      assert.doesNotMatch(s.text, /^You reached/)
      assert.notEqual(s.tone, 'good')
    }
  })
  it('15 minutes or more shows what was missing', () => {
    assert.match(text(585).text, /missed by 15 minutes/)
    assert.match(text(584).text, /missed by 16 minutes/)
    assert.match(text(480).text, /missed by 2 hours/)
  })
  it('part of a minute is never rounded into a reached goal, and the numbers add up', () => {
    const s = text(599.6)
    assert.match(s.text, /1 minute left/)
    assert.match(s.basis, /9 h 59 min.*10 h/)
    assert.match(text(585.4).text, /missed by 15 minutes/)
  })
  it('nothing recorded is said as such', () => {
    assert.match(text(0).text, /No study time was recorded/)
  })
  it('a week still running is never called missed', () => {
    const s = text(120, dayDate(12))
    assert.doesNotMatch(s.text, /missed/)
    assert.match(s.text, /left/)
    assert.notEqual(s.tone, 'attention')
  })
  it('a deadline that hasn’t passed on the last day of a report isn’t reported as passed', () => {
    const g = goal({ id: 'g', title: 'Essay', kind: 'complete', original: target(null, dayDate(35)) })
    const c = challengeContext(dayDate(60), { goals: [g] })
    const said = (to: number) => insights(c, { from: START, to: dayDate(to) }, null, { now: 'n', before: 'b' }).filter((i) => i.section === 'goals').map((i) => i.text)
    assert.ok(said(30).length === 1 && !/passed/.test(said(30)[0]!))
    assert.match(said(60)[0]!, /passed its deadline/)
    assert.deepEqual(said(10), [])
  })
  it('the report table shows the same minutes as the sentence', () => {
    const c = challengeContext(dayDate(20))
    const days = c.days.map((d) => ({ ...d, studyMinutes: d.date === dayDate(8) ? 599.6 : 0 }))
    const r = buildReport({ ...c, days }, { kind: 'weekly', range: { from: dayDate(8), to: dayDate(14) }, compare: 'none', include: { ...NO_PRIVATE_PARTS }, unit: 'cm' })
    const rows = r.sections.find((s) => s.id === 'learning')!.blocks.flatMap((b) => (b.type === 'table' ? b.rows : []))
    assert.deepEqual([rows[0]![1], rows[3]![1]], ['9 h 59 min', '10 h'])
  })
})
