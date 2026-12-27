/** Goals, reviews, measurements, photo details and reflections ⇄ their Stage 5.2 tables. */
import type { ChallengeGoal, ChallengeReview, GoalTarget, JourneyState, ProgressPhoto, WeeklyReflection } from '@/types/journey'
import { bool, clock, date, json, num, numOrNull, ordered, rec, str, strOrNull, ts, tsOrNull, type StoreMapper } from '../rows'

const stamps = (x: { createdAt: string; updatedAt: string }) => ({ created_at: x.createdAt, client_updated_at: x.updatedAt })
const readStamps = (r: Record<string, unknown>) => ({ createdAt: ts(r.created_at), updatedAt: ts(r.client_updated_at ?? r.created_at) })

export const journeyMapper: StoreMapper<JourneyState> = {
  tables: ['challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections'],
  // `state` is missing in data saved before Stage 5.2: that simply has none of these rows.
  encode: (state: JourneyState | undefined, ctx) => {
    if (!state) return []
    const measured = new Set(state.measurements.map((m) => m.id))
    return [
      ...state.goals.map((g, i) =>
        rec('challenge_goals', g.id, {
          area: g.area, kind: g.kind, measure: g.measure, measure_ref: g.ref, title: g.title, description: g.description, unit: g.unit,
          start_value: g.startValue, start_is_manual: g.startIsManual, start_date: g.startDate, priority: g.priority, notes: g.notes,
          original_target: g.original, target_history: g.history, progress: g.progress, completed_on: g.completedOn, is_dropped: g.dropped, ...stamps(g),
        }, i)),
      ...state.reviews.map((r, i) =>
        rec('challenge_reviews', r.id, { kind: r.kind, challenge_day: r.day, answers: r.answers, reviewed_at: r.reviewedAt, snapshot: r.snapshot, ...stamps(r) }, i)),
      ...state.measurements.map((m, i) =>
        rec('body_measurements', m.id, { measured_on: m.date, measured_time: m.time, unit: m.unit, readings: m.values, conditions: m.conditions, notes: m.notes, ...stamps(m) }, i)),
      ...state.photos.map((p, i) =>
        rec('progress_photos', p.id, {
          taken_on: p.date, view: p.view, view_label: p.label, caption: p.caption, notes: p.notes,
          measurement_id: p.measurementId && measured.has(p.measurementId) ? ctx.idFor('body_measurements', p.measurementId) : null,
          file_id: p.fileId, width: p.width, height: p.height, byte_size: p.bytes, content_hash: p.hash, is_uploaded: p.uploaded, ...stamps(p),
        }, i)),
      ...state.reflections.map((w, i) => rec('weekly_reflections', w.id, { week_start: w.weekStart, answers: w.answers, ratings: w.ratings, ...stamps(w) }, i)),
    ]
  },
  decode: (rows, ctx) => {
    const measurements = ordered(rows.body_measurements).map((r) => ({
      id: str(r.client_id),
      date: date(r.measured_on),
      time: r.measured_time === null || r.measured_time === undefined ? null : clock(r.measured_time),
      unit: str(r.unit) as 'cm' | 'in',
      values: json<Record<string, number>>(r.readings),
      conditions: str(r.conditions),
      notes: str(r.notes),
      ...readStamps(r),
    }))
    const measurementOf = new Map(measurements.map((m) => [ctx.idFor('body_measurements', m.id), m.id]))
    return {
      goals: ordered(rows.challenge_goals).map((r): ChallengeGoal => ({
        id: str(r.client_id),
        area: str(r.area) as ChallengeGoal['area'],
        kind: str(r.kind) as ChallengeGoal['kind'],
        measure: str(r.measure) as ChallengeGoal['measure'],
        ref: str(r.measure_ref),
        title: str(r.title),
        description: str(r.description),
        unit: str(r.unit),
        startValue: numOrNull(r.start_value),
        startIsManual: bool(r.start_is_manual),
        startDate: date(r.start_date),
        priority: str(r.priority) as ChallengeGoal['priority'],
        notes: str(r.notes),
        original: json<GoalTarget>(r.original_target),
        history: json<Record<string, GoalTarget>>(r.target_history),
        progress: json<Record<string, number>>(r.progress),
        completedOn: r.completed_on ? date(r.completed_on) : null,
        dropped: bool(r.is_dropped),
        ...readStamps(r),
      })),
      reviews: ordered(rows.challenge_reviews).map((r): ChallengeReview => ({
        id: str(r.client_id),
        kind: str(r.kind) as ChallengeReview['kind'],
        day: num(r.challenge_day),
        answers: json<Record<string, string>>(r.answers),
        reviewedAt: tsOrNull(r.reviewed_at),
        snapshot: r.snapshot === null || r.snapshot === undefined ? null : json<ChallengeReview['snapshot']>(r.snapshot),
        ...readStamps(r),
      })),
      measurements,
      photos: ordered(rows.progress_photos).map((r): ProgressPhoto => ({
        id: str(r.client_id),
        date: date(r.taken_on),
        view: str(r.view) as ProgressPhoto['view'],
        label: str(r.view_label),
        caption: str(r.caption),
        notes: str(r.notes),
        measurementId: measurementOf.get(strOrNull(r.measurement_id) ?? '') ?? null,
        fileId: str(r.file_id),
        width: num(r.width),
        height: num(r.height),
        bytes: num(r.byte_size),
        hash: str(r.content_hash),
        uploaded: bool(r.is_uploaded),
        ...readStamps(r),
      })),
      reflections: ordered(rows.weekly_reflections).map((r): WeeklyReflection => ({
        id: str(r.client_id),
        weekStart: date(r.week_start),
        answers: json<Record<string, string>>(r.answers),
        ratings: json<Record<string, number>>(r.ratings),
        ...readStamps(r),
      })),
    }
  },
}
