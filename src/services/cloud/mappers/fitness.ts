/**
 * Fitness ⇄ workout_templates, template_exercises, workout_schedule,
 * fitness_days (pinned day plans + recovery ticks), workout_sessions,
 * exercises, exercise_sets. Sessions keep their own copy of exercises and
 * sets, so editing a template never changes history.
 */
import type {
  DayFitnessPlan,
  DayKind,
  ExerciseKind,
  FitnessState,
  ScheduleDay,
  SessionExercise,
  WorkoutSession,
  WorkoutStatus,
  WorkoutTemplate,
} from '@/types/fitness'
import {
  bool,
  date,
  isoToMs,
  msToIso,
  num,
  numOrNull,
  ordered,
  rec,
  str,
  strOrNull,
  ts,
  tsOrNull,
  type CloudRecord,
  type Row,
  type StoreMapper,
} from '../rows'

export const fitnessMapper: StoreMapper<FitnessState> = {
  tables: ['workout_templates', 'template_exercises', 'workout_schedule', 'fitness_days', 'workout_sessions', 'exercises', 'exercise_sets'],

  isAutomatic: (table, r) => table === 'fitness_days' && r.recovery_done !== true,

  encode: (state, ctx) => {
    const records: CloudRecord[] = []
    const templateIds = new Set(state.templates.map((t) => t.id))
    const templateFk = (id: string | null) => (id && templateIds.has(id) ? ctx.idFor('workout_templates', id) : null)

    state.templates.forEach((t, i) => {
      records.push(rec('workout_templates', t.id, { name: t.name, focus: t.focus, client_updated_at: t.updatedAt }, i))
      t.exercises.forEach((e, j) =>
        records.push(
          rec(
            'template_exercises',
            e.id,
            {
              template_id: ctx.idFor('workout_templates', t.id),
              template_client_id: t.id,
              name: e.name,
              kind: e.kind,
              sets: e.sets,
              rep_min: e.kind === 'reps' ? e.repMin : null,
              rep_max: e.kind === 'reps' ? e.repMax : null,
              target_duration_sec: e.kind === 'time' ? e.durationSec : null,
              notes: e.notes,
              sort_order: j,
            },
            j,
          ),
        ),
      )
    })

    state.schedule.forEach((d, i) =>
      records.push(
        rec(
          'workout_schedule',
          d.id,
          { weekday: d.weekday, kind: d.kind, template_id: d.kind === 'workout' ? templateFk(d.templateId) : null, template_client_id: d.templateId, title: d.title },
          i,
        ),
      ),
    )

    const days = new Set([...Object.keys(state.dayPlans), ...state.recoveryDone])
    for (const day of days) {
      const plan = state.dayPlans[day]
      records.push(
        rec('fitness_days', day, {
          day,
          kind: plan?.kind ?? null,
          template_seed: plan?.templateId ?? null,
          title: plan?.title ?? null,
          recovery_done: state.recoveryDone.includes(day),
        }),
      )
    }

    state.sessions.forEach((s, i) => {
      records.push(
        rec(
          'workout_sessions',
          s.id,
          {
            session_date: s.date,
            template_id: templateFk(s.templateId),
            template_client_id: s.templateId,
            title: s.title,
            status: s.status,
            started_at: s.startedAt,
            ended_at: s.finishedAt,
            running_since: msToIso(s.runningSince),
            active_ms: s.activeMs,
            notes: s.notes,
            is_quick: s.quick,
            client_updated_at: s.updatedAt,
          },
          i,
        ),
      )
      s.exercises.forEach((e, j) => {
        records.push(
          rec(
            'exercises',
            e.id,
            {
              workout_session_id: ctx.idFor('workout_sessions', s.id),
              session_client_id: s.id,
              name: e.name,
              kind: e.kind,
              target_sets: e.targetSets,
              rep_min: e.repMin || null,
              rep_max: e.repMax || null,
              target_duration_sec: e.targetDurationSec || null,
              is_completed: e.completed,
              notes: e.notes,
              sort_order: j,
            },
            j,
          ),
        )
        e.sets.forEach((set, k) =>
          records.push(
            rec(
              'exercise_sets',
              set.id,
              {
                exercise_id: ctx.idFor('exercises', e.id),
                exercise_client_id: e.id,
                set_number: k + 1,
                reps: set.reps,
                weight_kg: set.weightKg,
                duration_seconds: set.durationSec,
                is_done: set.done,
              },
              k,
            ),
          ),
        )
      })
    })
    return records
  },

  decode: (rows) => {
    const byParent = (list: Row[] | undefined, key: string) => {
      const map = new Map<string, Row[]>()
      for (const r of ordered(list)) {
        const parent = str(r[key])
        map.set(parent, [...(map.get(parent) ?? []), r])
      }
      return map
    }
    const templateExercises = byParent(rows.template_exercises, 'template_client_id')
    const sessionExercises = byParent(rows.exercises, 'session_client_id')
    const exerciseSets = byParent(rows.exercise_sets, 'exercise_client_id')

    const templates: WorkoutTemplate[] = ordered(rows.workout_templates).map((t) => ({
      id: str(t.client_id),
      name: str(t.name),
      focus: str(t.focus),
      updatedAt: ts(t.client_updated_at ?? t.created_at),
      exercises: (templateExercises.get(str(t.client_id)) ?? []).map((e) => {
        const kind = str(e.kind, 'reps') as ExerciseKind
        return {
          id: str(e.client_id),
          name: str(e.name),
          kind,
          sets: num(e.sets, 3),
          repMin: num(e.rep_min),
          repMax: num(e.rep_max),
          durationSec: num(e.target_duration_sec),
          notes: str(e.notes),
        }
      }),
    }))

    const schedule: ScheduleDay[] = ordered(rows.workout_schedule).map((d) => ({
      id: str(d.client_id),
      weekday: num(d.weekday),
      kind: str(d.kind, 'rest') as DayKind,
      templateId: strOrNull(d.template_client_id),
      title: str(d.title),
    }))

    const dayPlans: Record<string, DayFitnessPlan> = {}
    const recoveryDone: string[] = []
    for (const d of rows.fitness_days ?? []) {
      const day = date(d.day)
      if (d.kind) dayPlans[day] = { kind: str(d.kind) as DayKind, templateId: strOrNull(d.template_seed), title: str(d.title) }
      if (bool(d.recovery_done)) recoveryDone.push(day)
    }

    const sessions: WorkoutSession[] = ordered(rows.workout_sessions).map((s) => ({
      id: str(s.client_id),
      date: date(s.session_date),
      templateId: strOrNull(s.template_client_id),
      title: str(s.title),
      status: str(s.status, 'completed') as WorkoutStatus,
      startedAt: ts(s.started_at),
      finishedAt: tsOrNull(s.ended_at),
      runningSince: isoToMs(s.running_since),
      activeMs: num(s.active_ms),
      notes: str(s.notes),
      quick: bool(s.is_quick),
      updatedAt: ts(s.client_updated_at ?? s.started_at),
      exercises: (sessionExercises.get(str(s.client_id)) ?? []).map(
        (e): SessionExercise => ({
          id: str(e.client_id),
          name: str(e.name),
          kind: str(e.kind, 'reps') as ExerciseKind,
          targetSets: num(e.target_sets, 3),
          repMin: num(e.rep_min),
          repMax: num(e.rep_max),
          targetDurationSec: num(e.target_duration_sec),
          completed: bool(e.is_completed),
          notes: str(e.notes),
          sets: (exerciseSets.get(str(e.client_id)) ?? []).map((set) => ({
            id: str(set.client_id),
            reps: numOrNull(set.reps),
            weightKg: numOrNull(set.weight_kg),
            durationSec: numOrNull(set.duration_seconds),
            done: bool(set.is_done),
          })),
        }),
      ),
    }))

    return { templates, schedule, sessions, dayPlans, recoveryDone: recoveryDone.sort() }
  },
}
