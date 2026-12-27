/**
 * Learning ⇄ learning_topics, learning_sessions, study_slots,
 * study_schedule_versions, study_day_plans, study_skipped_days, study_timer.
 *
 * Postponed topics (`deferrals`) live on the topic row (deferred_until).
 * Schedule versions, day plans and the timer are small immutable/atomic
 * snapshots stored as jsonb per row.
 */
import type { LearningState, LearningTopic, PlanItem, Priority, SessionSource, StudySlot, StudySlotKind, StudyTimerState, TopicGuide } from '@/types/learning'
import {
  bool,
  clock,
  compact,
  date,
  json,
  num,
  ordered,
  rec,
  str,
  strOrNull,
  ts,
  tsOrNull,
  type CloudRecord,
  type StoreMapper,
} from '../rows'

export const TIMER_CLIENT_ID = 'timer'

export const learningMapper: StoreMapper<LearningState> = {
  tables: ['learning_topics', 'learning_sessions', 'study_slots', 'study_schedule_versions', 'study_day_plans', 'study_skipped_days', 'study_timer'],

  isAutomatic: (table) => table === 'study_day_plans',

  encode: (state, ctx) => {
    const topicIds = new Set(state.topics.map((t) => t.id))
    const records: CloudRecord[] = []
    state.topics.forEach((t, i) =>
      records.push(
        rec(
          'learning_topics',
          t.id,
          {
            month_number: t.month,
            week_number: t.week,
            sort_order: t.order,
            title: t.title,
            description: t.description,
            estimated_minutes: t.estimatedMinutes,
            priority: t.priority,
            status: t.completedAt ? 'completed' : 'not_started',
            completed_at: t.completedAt,
            notes: t.notes,
            is_custom: t.isCustom,
            seed_key: t.isCustom ? null : t.id,
            guide: t.guide ?? null,
            created_at: t.createdAt,
            client_updated_at: t.updatedAt,
            deferred_until: state.deferrals[t.id] ?? null,
          },
          i,
        ),
      ),
    )
    state.sessions.forEach((s, i) =>
      records.push(
        rec(
          'learning_sessions',
          s.id,
          {
            // The foreign key is only set when the topic exists; the client id always is.
            topic_id: s.topicId && topicIds.has(s.topicId) ? ctx.idFor('learning_topics', s.topicId) : null,
            topic_client_id: s.topicId,
            session_date: s.date,
            started_at: s.startedAt,
            duration_seconds: s.durationSeconds,
            source: s.source,
            status: 'completed',
            completed_at: s.startedAt,
          },
          i,
        ),
      ),
    )
    state.schedule.forEach((slot, i) =>
      records.push(rec('study_slots', slot.id, { weekday: slot.weekday, start_time: slot.start, end_time: slot.end, kind: slot.kind, label: slot.label }, i)),
    )
    for (const [until, slots] of Object.entries(state.scheduleHistory)) {
      records.push(rec('study_schedule_versions', until, { until_date: until, slots }))
    }
    for (const [day, items] of Object.entries(state.dailyPlans)) {
      records.push(rec('study_day_plans', day, { plan_date: day, items }))
    }
    state.skippedDates.forEach((day, i) => records.push(rec('study_skipped_days', day, { skipped_on: day }, i)))
    records.push(rec('study_timer', TIMER_CLIENT_ID, { state: state.timer }))
    return records
  },

  decode: (rows) => {
    const topicRows = ordered(rows.learning_topics)
    const deferrals: Record<string, string> = {}
    const topics: LearningTopic[] = topicRows.map((r) => {
      const id = str(r.client_id)
      if (r.deferred_until) deferrals[id] = date(r.deferred_until)
      return compact({
        id,
        month: num(r.month_number),
        week: num(r.week_number, 1),
        order: num(r.sort_order),
        title: str(r.title),
        description: str(r.description),
        estimatedMinutes: num(r.estimated_minutes),
        priority: str(r.priority, 'medium') as Priority,
        completedAt: tsOrNull(r.completed_at),
        notes: str(r.notes),
        isCustom: bool(r.is_custom),
        guide: r.guide ? json<TopicGuide>(r.guide) : undefined,
        createdAt: ts(r.created_at),
        updatedAt: ts(r.client_updated_at ?? r.created_at),
      }) as LearningTopic
    })
    const timerRow = rows.study_timer?.[0]
    return {
      topics,
      sessions: ordered(rows.learning_sessions).map((r) => ({
        id: str(r.client_id),
        topicId: strOrNull(r.topic_client_id),
        date: date(r.session_date),
        startedAt: ts(r.started_at),
        durationSeconds: num(r.duration_seconds),
        source: str(r.source, 'manual') as SessionSource,
      })),
      schedule: ordered(rows.study_slots).map(
        (r): StudySlot => ({ id: str(r.client_id), weekday: num(r.weekday), start: clock(r.start_time), end: clock(r.end_time), kind: str(r.kind, 'study') as StudySlotKind, label: str(r.label) }),
      ),
      timer: timerRow ? json<StudyTimerState>(timerRow.state) : { status: 'idle', topicId: null, startedAt: null, runningSince: null, accumulatedMs: 0 },
      dailyPlans: Object.fromEntries((rows.study_day_plans ?? []).map((r) => [date(r.plan_date), json<PlanItem[]>(r.items)])),
      skippedDates: ordered(rows.study_skipped_days).map((r) => date(r.skipped_on)),
      deferrals,
      scheduleHistory: Object.fromEntries((rows.study_schedule_versions ?? []).map((r) => [date(r.until_date), json<StudySlot[]>(r.slots)])),
    }
  },
}
