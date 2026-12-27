import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { todayISO, useNow } from '@/composables/useNow'
import type { CloudSync } from '@/services/cloud/engine'
import { ANSWER_MAX, BODY_PARTS, CUSTOM_PART, measureInfo, round3 } from '@/services/journey/fields'
import { createSyncedAutosave, describeStorageError, journeyRepository, mergeJourneyState, type StoredEntry } from '@/services/persistence'
import type { ActionResult, LoadStatus } from '@/types/common'
import {
  emptyJourney,
  type BodyMeasurement,
  type ChallengeGoal,
  type GoalTarget,
  type JourneyState,
  type ProgressPhoto,
  type ReviewKind,
  type ReviewSnapshot,
} from '@/types/journey'
import { isISODate, isTime, startOfWeek, parseISODate, toISODate } from '@/utils/date'
import { createId } from '@/utils/id'
import { useSyncStore, cloudLoadError } from './sync'

const fail = (error: string): ActionResult => ({ ok: false, error })
const OK: ActionResult = { ok: true }
const clean = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const inLimits = (n: number | null): boolean => n === null || (Number.isFinite(n) && Math.abs(n) <= 1_000_000)

export type GoalInput = Pick<ChallengeGoal, 'area' | 'kind' | 'measure' | 'ref' | 'title' | 'description' | 'unit' | 'startValue' | 'startIsManual' | 'startDate' | 'priority' | 'notes'> & GoalTarget
export type MeasurementInput = Pick<BodyMeasurement, 'date' | 'time' | 'unit' | 'values' | 'conditions' | 'notes'>
export type PhotoInput = Omit<ProgressPhoto, 'id' | 'createdAt' | 'updatedAt' | 'uploaded'>

/**
 * The personal side of the challenge: your own goals, reviews, body
 * measurements, photo details and weekly reflections. Nothing here is ever
 * filled in automatically.
 */
export const useJourneyStore = defineStore('journey', () => {
  useNow()
  const state = ref<JourneyState>(emptyJourney())
  const status = ref<LoadStatus>('idle')
  const persistError = ref<string | null>(null)

  async function init(): Promise<void> {
    if (status.value !== 'idle') return
    status.value = 'loading'
    let loaded: StoredEntry<JourneyState> | null = null
    try {
      loaded = await journeyRepository.loadEntry()
      if (loaded) state.value = structuredClone(loaded.value)
      status.value = 'ready'
    } catch (error) {
      status.value = 'error'
      persistError.value = describeStorageError(error)
    }
    let cloud: CloudSync | null = null
    const autosave = createSyncedAutosave({
      repository: journeyRepository,
      loaded,
      snapshot: () => state.value,
      apply: (merged) => (state.value = merged),
      merge: mergeJourneyState,
      onError: (error) => (persistError.value = describeStorageError(error)),
    })
    watch(state, () => {
      autosave.schedule()
      cloud?.pushSoon()
    }, { deep: true })
    if (status.value !== 'ready') return
    try {
      cloud = await useSyncStore().connect<JourneyState>('journey', {
        getState: () => state.value,
        applyState: (next) => (state.value = structuredClone(next)),
        // This store has no defaults, so starting empty can never overwrite the
        // account. An account from before Stage 5.2 must open offline too.
        hasLocalCopy: true,
      })
    } catch (error) {
      status.value = 'error'
      persistError.value = cloudLoadError(error)
    }
  }

  const now = () => new Date().toISOString()

  // ── Goals ────────────────────────────────────────────────────────────────
  const goals = computed(() => state.value.goals)

  function checkGoal(g: GoalInput): string | null {
    if (!g.title.trim()) return 'Give the goal a name.'
    if (g.title.length > 120) return 'Keep the name under 120 characters.'
    if (g.description.length > 1000 || g.notes.length > 2000) return 'That text is too long.'
    if (g.unit.length > 20) return 'Keep the unit under 20 characters.'
    if (!isISODate(g.startDate)) return 'Choose a valid start date.'
    if (g.deadline !== null && !isISODate(g.deadline)) return 'Choose a valid deadline.'
    if (g.deadline !== null && g.deadline < g.startDate) return 'The deadline must be after the start date.'
    if (![g.startValue, g.target, g.targetMax].every(inLimits)) return 'Enter a number up to 1,000,000.'
    const info = measureInfo(g.measure)
    if (!info.kinds.includes(g.kind) || !info.areas.includes(g.area)) return 'This way of measuring doesn’t fit that kind of goal.'
    if (info.ref && !g.ref.trim()) return info.ref === 'exercise' ? 'Choose an exercise.' : 'Choose a body part.'
    if (g.kind === 'complete' || g.kind === 'milestone') return null
    if (g.target === null) return 'Enter a target number.'
    if (g.kind === 'range' && (g.targetMax === null || g.targetMax < g.target)) return 'Enter the lowest and highest value of the range.'
    if (g.kind === 'consistency' && (g.target < 1 || !Number.isInteger(g.target))) return 'Enter how many days (a whole number).'
    if (g.kind === 'increase' && g.startValue !== null && g.target <= g.startValue) return 'The target must be higher than the start.'
    if (g.kind === 'decrease' && g.startValue !== null && g.target >= g.startValue) return 'The target must be lower than the start.'
    return null
  }

  /** Adds a goal, or edits one. Editing the target keeps the original and records the change from today. */
  function saveGoal(input: GoalInput, id?: string): ActionResult {
    const error = checkGoal(input)
    if (error) return fail(error)
    const r = (n: number | null) => (n === null ? null : round3(n))
    const noNumber = input.kind === 'complete' || input.kind === 'milestone'
    const target: GoalTarget = { target: noNumber ? null : r(input.target), targetMax: input.kind === 'range' ? r(input.targetMax) : null, deadline: input.deadline }
    const { target: _t, targetMax: _m, deadline: _d, ...rest } = input
    void [_t, _m, _d]
    const fields = { ...rest, title: input.title.trim(), description: input.description.trim(), notes: input.notes.trim(), unit: input.unit.trim(), ref: input.ref.trim(), startValue: noNumber ? null : r(input.startValue) }
    if (!id) {
      state.value.goals.push(clean({ id: createId('goal'), ...fields, original: target, history: { [input.startDate]: target }, progress: {}, completedOn: null, dropped: false, createdAt: now(), updatedAt: now() }))
      return OK
    }
    const goal = state.value.goals.find((g) => g.id === id)
    if (!goal) return fail('Goal not found.')
    // The kind and measure decide what the recorded history means, so they can't change later.
    if (goal.kind !== input.kind || goal.measure !== input.measure || goal.ref !== fields.ref) return fail('To measure it differently, add a new goal. This keeps the old one’s history correct.')
    const current = goal.history[Object.keys(goal.history).filter((d) => d <= todayISO.value).sort().at(-1) ?? ''] ?? goal.original
    if (JSON.stringify(current) !== JSON.stringify(target)) goal.history[todayISO.value > goal.startDate ? todayISO.value : goal.startDate] = clean(target)
    Object.assign(goal, clean(fields), { updatedAt: now() })
    return OK
  }

  /** Logs a value for a day; null removes it. */
  function logGoalProgress(id: string, date: string, value: number | null): ActionResult {
    const goal = state.value.goals.find((g) => g.id === id)
    if (!goal) return fail('Goal not found.')
    if (goal.measure !== 'manual') return fail('This goal is measured from your records.')
    if (!isISODate(date) || date > todayISO.value) return fail('Choose today or an earlier date.')
    if (value !== null && !(Number.isFinite(value) && inLimits(value))) return fail('Enter a number.')
    if (value === null) delete goal.progress[date]
    else goal.progress[date] = round3(value)
    goal.updatedAt = now()
    return OK
  }

  function setGoalCompleted(id: string, date: string | null): ActionResult {
    const goal = state.value.goals.find((g) => g.id === id)
    if (!goal) return fail('Goal not found.')
    if (goal.kind !== 'complete' && goal.kind !== 'milestone') return fail('This goal is completed by its number.')
    if (date !== null && (!isISODate(date) || date > todayISO.value)) return fail('Choose today or an earlier date.')
    goal.completedOn = date
    goal.updatedAt = now()
    return OK
  }

  function setGoalDropped(id: string, dropped: boolean): void {
    const goal = state.value.goals.find((g) => g.id === id)
    if (goal) Object.assign(goal, { dropped, updatedAt: now() })
  }
  const deleteGoal = (id: string): void => void (state.value.goals = state.value.goals.filter((g) => g.id !== id))

  // ── Reviews ──────────────────────────────────────────────────────────────
  const reviews = computed(() => state.value.reviews)
  const reviewFor = (id: string) => state.value.reviews.find((r) => r.id === id) ?? null
  const trimAnswers = (answers: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(answers).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.slice(0, ANSWER_MAX)]))

  /** Saves the text. This never marks a review as done. */
  function saveReviewDraft(id: string, kind: ReviewKind, day: number, answers: Record<string, string>): void {
    const text = trimAnswers(answers)
    const review = reviewFor(id)
    if (review) {
      if (JSON.stringify(review.answers) !== JSON.stringify(text)) Object.assign(review, { answers: text, updatedAt: now() })
    } else if (Object.keys(text).length) {
      state.value.reviews.push({ id, kind, day, answers: text, reviewedAt: null, snapshot: null, createdAt: now(), updatedAt: now() })
    }
  }

  /** Marks it reviewed and keeps the numbers of this moment. */
  function completeReview(id: string, kind: ReviewKind, day: number, answers: Record<string, string>, snapshot: ReviewSnapshot): ActionResult {
    if (snapshot.to > todayISO.value) return fail('This milestone hasn’t been reached yet.')
    saveReviewDraft(id, kind, day, answers)
    let review = reviewFor(id)
    if (!review) {
      state.value.reviews.push({ id, kind, day, answers: {}, reviewedAt: null, snapshot: null, createdAt: now(), updatedAt: now() })
      review = reviewFor(id)
    }
    Object.assign(review as object, { reviewedAt: now(), snapshot: clean(snapshot), updatedAt: now() })
    return OK
  }
  /** Opens it again; the text stays. */
  function reopenReview(id: string): void {
    const review = reviewFor(id)
    if (review) Object.assign(review, { reviewedAt: null, snapshot: null, updatedAt: now() })
  }

  // ── Body measurements ────────────────────────────────────────────────────
  const measurements = computed(() => [...state.value.measurements].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt.localeCompare(b.createdAt)))

  function checkMeasurement(m: MeasurementInput): string | null {
    if (!isISODate(m.date)) return 'Choose a valid date.'
    if (m.date > todayISO.value) return 'You can’t log a measurement for a future date.'
    if (m.time !== null && !isTime(m.time)) return 'Enter a valid time, or leave it empty.'
    const entries = Object.entries(m.values)
    if (!entries.length) return 'Enter at least one measurement.'
    for (const [key, value] of entries) {
      if (!BODY_PARTS.some((p) => p.key === key) && !(key.startsWith(CUSTOM_PART) && key.length > CUSTOM_PART.length && key.length <= 50)) return 'Give each custom measurement a short name.'
      if (!Number.isFinite(value) || value <= 0) return 'Measurements must be more than 0. Leave a field empty if you didn’t measure it.'
      if (key === 'bodyFat' ? value >= 80 : value > (m.unit === 'cm' ? 300 : 118)) return 'One of the numbers looks too large. Check the unit.'
    }
    if (m.conditions.length > 300 || m.notes.length > 1000) return 'That note is too long.'
    return null
  }

  function saveMeasurement(input: MeasurementInput, id?: string): ActionResult & { id?: string } {
    const error = checkMeasurement(input)
    if (error) return fail(error)
    const fields = clean({ ...input, values: Object.fromEntries(Object.entries(input.values).map(([k, v]) => [k, round3(v)])), conditions: input.conditions.trim(), notes: input.notes.trim() })
    if (id) {
      const entry = state.value.measurements.find((m) => m.id === id)
      if (!entry) return fail('Measurement not found.')
      Object.assign(entry, fields, { updatedAt: now() })
      return { ok: true, id }
    }
    const created = createId('measure')
    state.value.measurements.push({ id: created, ...fields, createdAt: now(), updatedAt: now() })
    return { ok: true, id: created }
  }

  function deleteMeasurement(id: string): void {
    state.value.measurements = state.value.measurements.filter((m) => m.id !== id)
    for (const p of state.value.photos) if (p.measurementId === id) Object.assign(p, { measurementId: null, updatedAt: now() })
  }

  // ── Photo details (files: `services/photos`) ─────────────────────────────
  const photos = computed(() => [...state.value.photos].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)))
  const photoWithHash = (hash: string, exceptId?: string) => (hash ? (state.value.photos.find((p) => p.hash === hash && p.id !== exceptId) ?? null) : null)

  function checkPhoto(p: Pick<PhotoInput, 'date' | 'view' | 'label' | 'caption' | 'notes'>): string | null {
    if (!isISODate(p.date)) return 'Choose a valid date.'
    if (p.date > todayISO.value) return 'A photo can’t have a future date.'
    if (p.view === 'custom' && !p.label.trim()) return 'Give the custom view a name.'
    if (p.label.length > 60 || p.caption.length > 200 || p.notes.length > 1000) return 'That text is too long.'
    return null
  }
  function addPhoto(input: PhotoInput): ActionResult & { id?: string } {
    const error = checkPhoto(input)
    if (error) return fail(error)
    if (photoWithHash(input.hash)) return fail('You’ve already added this photo.')
    const id = createId('photo')
    state.value.photos.push(clean({ ...input, id, uploaded: false, createdAt: now(), updatedAt: now() }))
    return { ok: true, id }
  }
  function updatePhoto(id: string, patch: Partial<Omit<ProgressPhoto, 'id' | 'createdAt' | 'updatedAt'>>): ActionResult {
    const photo = state.value.photos.find((p) => p.id === id)
    if (!photo) return fail('Photo not found.')
    const error = checkPhoto({ ...photo, ...patch })
    if (error) return fail(error)
    Object.assign(photo, clean(patch), { updatedAt: now() })
    return OK
  }
  const removePhoto = (id: string): void => void (state.value.photos = state.value.photos.filter((p) => p.id !== id))

  // ── Weekly reflections ───────────────────────────────────────────────────
  const reflections = computed(() => [...state.value.reflections].sort((a, b) => a.weekStart.localeCompare(b.weekStart)))
  const reflectionFor = (weekStart: string) => state.value.reflections.find((r) => r.weekStart === weekStart) ?? null

  function saveReflection(weekStart: string, answers: Record<string, string>, ratings: Record<string, number>): ActionResult {
    if (!isISODate(weekStart) || toISODate(startOfWeek(parseISODate(weekStart))) !== weekStart) return fail('Choose a week.')
    if (weekStart > todayISO.value) return fail('That week hasn’t started yet.')
    const text = trimAnswers(answers)
    const stars = Object.fromEntries(Object.entries(ratings).filter(([, v]) => Number.isInteger(v) && v >= 1 && v <= 5))
    const existing = reflectionFor(weekStart)
    if (existing) {
      if (JSON.stringify([existing.answers, existing.ratings]) !== JSON.stringify([text, stars])) Object.assign(existing, { answers: text, ratings: stars, updatedAt: now() })
    } else if (Object.keys(text).length || Object.keys(stars).length) {
      state.value.reflections.push({ id: `week-${weekStart}`, weekStart, answers: text, ratings: stars, createdAt: now(), updatedAt: now() })
    }
    return OK
  }
  const deleteReflection = (weekStart: string): void => void (state.value.reflections = state.value.reflections.filter((r) => r.weekStart !== weekStart))

  /** A plain copy of everything this store holds right now (for the JSON export). */
  const exportState = (): JourneyState => clean(state.value)

  return {
    status, persistError, init, exportState,
    goals, saveGoal, logGoalProgress, setGoalCompleted, setGoalDropped, deleteGoal,
    reviews, reviewFor, saveReviewDraft, completeReview, reopenReview,
    measurements, saveMeasurement, deleteMeasurement,
    photos, photoWithHash, addPhoto, updatePhoto, removePhoto,
    reflections, reflectionFor, saveReflection, deleteReflection,
  }
})
