/**
 * Small runtime type guards for data read back from storage.
 * They check structure, not business rules (stores validate those on write).
 */
import type { DailyLog, DailyLogMap } from '@/types/dashboard'
import type { JourneyState } from '@/types/journey'
import type {
  ResourceLink,
  TopicGuide,
  LearningState,
  LearningStateV1,
  LearningStateV2,
  LearningTopic,
  PlanItem,
  StudySession,
  StudySlot,
  StudyTimerState,
} from '@/types/learning'
import type {
  DayFitnessPlan,
  DayKind,
  Exercise,
  ExerciseKind,
  ExerciseSet,
  FitnessState,
  ScheduleDay,
  SessionExercise,
  WorkoutSession,
  WorkoutTemplate,
} from '@/types/fitness'
import type {
  DayNotes,
  DayNutrition,
  DayNutritionV1,
  FoodItem,
  FoodPortion,
  FoodUnit,
  GroceryWeek,
  LoggedFood,
  MealLog,
  MealSlot,
  MealSlotId,
  MealTemplate,
  NutritionState,
  NutritionStateV1,
  PgEstimate,
  PlannedMeal,
  WaterEntry,
} from '@/types/nutrition'
import type { GoalVersion, Preferences, PreferencesV1, PreferencesV2, PreferencesV3, PreferencesV4 } from '@/types/preferences'
import type { WeightEntry, WeightState } from '@/types/weight'
import { isISODate, isTime, isValidTimeZone } from '@/utils/date'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isString = (v: unknown): v is string => typeof v === 'string'
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString)
const isIntIn = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && Number.isInteger(v) && v >= min && v <= max

function isResource(v: unknown): v is ResourceLink {
  return isRecord(v) && isString(v.title) && isString(v.url) && isString(v.source)
}

function isGuide(v: unknown): v is TopicGuide {
  return (
    isRecord(v) &&
    isStringArray(v.objectives) &&
    isStringArray(v.concepts) &&
    Array.isArray(v.resources) &&
    v.resources.every(isResource) &&
    isStringArray(v.exercises) &&
    isStringArray(v.interviewQuestions) &&
    isString(v.outcome) &&
    isStringArray(v.completionCriteria)
  )
}

function isTopic(v: unknown): v is LearningTopic {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isIntIn(v.month, 1, 12) &&
    isIntIn(v.week, 1, 6) &&
    isFiniteNumber(v.order) &&
    isString(v.title) &&
    isString(v.description) &&
    isFiniteNumber(v.estimatedMinutes) &&
    (v.priority === 'high' || v.priority === 'medium' || v.priority === 'low') &&
    (v.completedAt === null || isString(v.completedAt)) &&
    isString(v.notes) &&
    typeof v.isCustom === 'boolean' &&
    (v.guide === undefined || isGuide(v.guide)) &&
    isString(v.createdAt) &&
    isString(v.updatedAt)
  )
}

function isSession(v: unknown): v is StudySession {
  return (
    isRecord(v) &&
    isString(v.id) &&
    (v.topicId === null || isString(v.topicId)) &&
    isISODate(v.date) &&
    isString(v.startedAt) &&
    isFiniteNumber(v.durationSeconds) &&
    v.durationSeconds >= 0 &&
    (v.source === 'timer' || v.source === 'manual')
  )
}

function isSlot(v: unknown): v is StudySlot {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isIntIn(v.weekday, 0, 6) &&
    isTime(v.start) &&
    isTime(v.end) &&
    (v.kind === 'study' || v.kind === 'revision' || v.kind === 'project' || v.kind === 'review') &&
    isString(v.label)
  )
}

function isTimer(v: unknown): v is StudyTimerState {
  return (
    isRecord(v) &&
    (v.status === 'idle' || v.status === 'running' || v.status === 'paused') &&
    (v.topicId === null || isString(v.topicId)) &&
    (v.startedAt === null || isString(v.startedAt)) &&
    (v.runningSince === null || isFiniteNumber(v.runningSince)) &&
    isFiniteNumber(v.accumulatedMs)
  )
}

function isPlanItem(v: unknown): v is PlanItem {
  return isRecord(v) && isString(v.topicId) && isFiniteNumber(v.minutes) && v.minutes >= 0 && (v.slotId === null || isString(v.slotId))
}

function hasLearningCore(v: Record<string, unknown>): boolean {
  return (
    Array.isArray(v.topics) &&
    v.topics.every(isTopic) &&
    Array.isArray(v.sessions) &&
    v.sessions.every(isSession) &&
    Array.isArray(v.schedule) &&
    v.schedule.every(isSlot) &&
    isTimer(v.timer)
  )
}

export function isLearningStateV1(v: unknown): v is LearningStateV1 {
  return isRecord(v) && hasLearningCore(v) && isRecord(v.dailyAssignments) && Object.values(v.dailyAssignments).every(isString)
}

export function isLearningState(v: unknown): v is LearningState {
  if (!isLearningStateV2(v)) return false
  const history = (v as unknown as Record<string, unknown>).scheduleHistory
  return (
    isRecord(history) &&
    Object.entries(history).every(([date, slots]) => isISODate(date) && Array.isArray(slots) && slots.every(isSlot))
  )
}

/** Stage 2.1 – 3.1 learning data (no schedule history yet). */
export function isLearningStateV2(v: unknown): v is LearningStateV2 {
  return (
    isRecord(v) &&
    hasLearningCore(v) &&
    isRecord(v.dailyPlans) &&
    Object.entries(v.dailyPlans).every(([date, items]) => isISODate(date) && Array.isArray(items) && items.every(isPlanItem)) &&
    Array.isArray(v.skippedDates) &&
    v.skippedDates.every(isISODate) &&
    isRecord(v.deferrals) &&
    Object.values(v.deferrals).every(isISODate)
  )
}

export function isPreferencesV1(v: unknown): v is PreferencesV1 {
  return (
    isRecord(v) &&
    isString(v.profileName) &&
    isISODate(v.challengeStartDate) &&
    isIntIn(v.challengeLengthDays, 1, 366) &&
    isFiniteNumber(v.startWeightKg) &&
    isFiniteNumber(v.currentWeightKg) &&
    isFiniteNumber(v.targetWeightKg) &&
    isFiniteNumber(v.calorieTarget) &&
    isFiniteNumber(v.proteinTargetG) &&
    Array.isArray(v.workoutDays) &&
    v.workoutDays.every((d) => isIntIn(d, 0, 6))
  )
}

export function isPreferencesV2(v: unknown): v is PreferencesV2 {
  if (!isPreferencesV1(v)) return false
  const added = v as unknown as Record<string, unknown>
  return (
    isValidTimeZone(added.timeZone) &&
    isIntIn(added.weeklyGoalMinutes, 0, 7 * 24 * 60) &&
    isIntIn(added.weeklyTopicGoal, 0, 50)
  )
}

function isGoalVersion(v: unknown): v is GoalVersion {
  return (
    isRecord(v) &&
    isFiniteNumber(v.proteinTargetG) &&
    (v.calorieTarget === null || isFiniteNumber(v.calorieTarget)) &&
    isFiniteNumber(v.waterTargetMl) &&
    isFiniteNumber(v.weeklyGoalMinutes) &&
    isFiniteNumber(v.weeklyTopicGoal) &&
    isFiniteNumber(v.startWeightKg) &&
    isFiniteNumber(v.targetWeightKg) &&
    isISODate(v.challengeStartDate) &&
    isIntIn(v.challengeLengthDays, 1, 366)
  )
}

export function isPreferences(v: unknown): v is Preferences {
  if (!isPreferencesV4(v)) return false
  const history = (v as unknown as Record<string, unknown>).goalHistory
  return isRecord(history) && Object.entries(history).every(([from, goals]) => isISODate(from) && isGoalVersion(goals))
}

export function isPreferencesV4(v: unknown): v is PreferencesV4 {
  return isPreferencesV3(v) && isIntIn((v as unknown as Record<string, unknown>).waterTargetMl, 0, 20_000)
}

export function isPreferencesV3(v: unknown): v is PreferencesV3 {
  return (
    isRecord(v) &&
    isString(v.profileName) &&
    isISODate(v.challengeStartDate) &&
    isIntIn(v.challengeLengthDays, 1, 366) &&
    isFiniteNumber(v.startWeightKg) &&
    isFiniteNumber(v.targetWeightKg) &&
    (v.calorieTarget === null || isFiniteNumber(v.calorieTarget)) &&
    isFiniteNumber(v.proteinTargetG) &&
    isValidTimeZone(v.timeZone) &&
    isIntIn(v.weeklyGoalMinutes, 0, 7 * 24 * 60) &&
    isIntIn(v.weeklyTopicGoal, 0, 50) &&
    typeof v.eggsEnabled === 'boolean' &&
    isStringArray(v.excludedFoodIds) &&
    typeof v.groceryIncludeOptional === 'boolean'
  )
}

function isDailyLog(v: unknown): v is DailyLog {
  return isRecord(v) && isStringArray(v.completedItemIds) && isStringArray(v.completedMealIds)
}

export function isDailyLogMap(v: unknown): v is DailyLogMap {
  return isRecord(v) && Object.entries(v).every(([date, log]) => isISODate(date) && isDailyLog(log))
}

// ── Fitness ─────────────────────────────────────────────────────────────────

const isNullableNumber = (v: unknown): v is number | null => v === null || isFiniteNumber(v)
const isExerciseKind = (v: unknown): v is ExerciseKind => v === 'reps' || v === 'time'
const isDayKind = (v: unknown): v is DayKind => v === 'workout' || v === 'recovery' || v === 'rest'

function isExercise(v: unknown): v is Exercise {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.name) &&
    isExerciseKind(v.kind) &&
    isIntIn(v.sets, 0, 20) &&
    isIntIn(v.repMin, 0, 100) &&
    isIntIn(v.repMax, 0, 100) &&
    isIntIn(v.durationSec, 0, 3600) &&
    isString(v.notes)
  )
}

function isWorkoutTemplate(v: unknown): v is WorkoutTemplate {
  return isRecord(v) && isString(v.id) && isString(v.name) && isString(v.focus) && Array.isArray(v.exercises) && v.exercises.every(isExercise) && isString(v.updatedAt)
}

function isScheduleDay(v: unknown): v is ScheduleDay {
  return isRecord(v) && isString(v.id) && isIntIn(v.weekday, 0, 6) && isDayKind(v.kind) && (v.templateId === null || isString(v.templateId)) && isString(v.title)
}

function isDayFitnessPlan(v: unknown): v is DayFitnessPlan {
  return isRecord(v) && isDayKind(v.kind) && (v.templateId === null || isString(v.templateId)) && isString(v.title)
}

function isExerciseSet(v: unknown): v is ExerciseSet {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isNullableNumber(v.reps) &&
    isNullableNumber(v.weightKg) &&
    isNullableNumber(v.durationSec) &&
    typeof v.done === 'boolean'
  )
}

function isSessionExercise(v: unknown): v is SessionExercise {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.name) &&
    isExerciseKind(v.kind) &&
    isFiniteNumber(v.targetSets) &&
    isFiniteNumber(v.repMin) &&
    isFiniteNumber(v.repMax) &&
    isFiniteNumber(v.targetDurationSec) &&
    Array.isArray(v.sets) &&
    v.sets.every(isExerciseSet) &&
    typeof v.completed === 'boolean' &&
    isString(v.notes)
  )
}

function isWorkoutSession(v: unknown): v is WorkoutSession {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isISODate(v.date) &&
    (v.templateId === null || isString(v.templateId)) &&
    isString(v.title) &&
    (v.status === 'in_progress' || v.status === 'completed') &&
    isString(v.startedAt) &&
    (v.finishedAt === null || isString(v.finishedAt)) &&
    isNullableNumber(v.runningSince) &&
    isFiniteNumber(v.activeMs) &&
    v.activeMs >= 0 &&
    Array.isArray(v.exercises) &&
    v.exercises.every(isSessionExercise) &&
    isString(v.notes) &&
    typeof v.quick === 'boolean' &&
    isString(v.updatedAt)
  )
}

export function isFitnessState(v: unknown): v is FitnessState {
  return (
    isRecord(v) &&
    Array.isArray(v.templates) &&
    v.templates.every(isWorkoutTemplate) &&
    Array.isArray(v.schedule) &&
    v.schedule.every(isScheduleDay) &&
    Array.isArray(v.sessions) &&
    v.sessions.every(isWorkoutSession) &&
    isRecord(v.dayPlans) &&
    Object.entries(v.dayPlans).every(([date, plan]) => isISODate(date) && isDayFitnessPlan(plan)) &&
    Array.isArray(v.recoveryDone) &&
    v.recoveryDone.every(isISODate)
  )
}

// ── Nutrition ───────────────────────────────────────────────────────────────

const SLOT_IDS = ['pre_workout', 'morning_snack', 'breakfast', 'lunch', 'evening_snack', 'dinner', 'night_snack'] as const
const isSlotId = (v: unknown): v is MealSlotId => typeof v === 'string' && (SLOT_IDS as readonly string[]).includes(v)
const isFoodUnit = (v: unknown): v is FoodUnit => v === 'g' || v === 'ml' || v === 'piece'
const isFoodState = (v: unknown): boolean => v === 'raw' || v === 'cooked' || v === 'ready'
const FOOD_CATEGORIES = ['dairy', 'grain', 'legume', 'nuts', 'fruit', 'egg', 'pg', 'other']

function isFood(v: unknown): v is FoodItem {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.name) &&
    isFoodUnit(v.unit) &&
    isFiniteNumber(v.per) &&
    v.per > 0 &&
    isNullableNumber(v.kcal) &&
    isNullableNumber(v.proteinG) &&
    isFoodState(v.state) &&
    typeof v.category === 'string' &&
    FOOD_CATEGORIES.includes(v.category)
  )
}

function isPortion(v: unknown): v is FoodPortion {
  return isRecord(v) && isString(v.foodId) && isFiniteNumber(v.quantity) && v.quantity >= 0 && (v.optional === undefined || typeof v.optional === 'boolean')
}

function isMealSlot(v: unknown): v is MealSlot {
  return (
    isRecord(v) &&
    isSlotId(v.id) &&
    isString(v.label) &&
    isTime(v.time) &&
    typeof v.optional === 'boolean' &&
    typeof v.pg === 'boolean' &&
    (v.days === 'workout' || v.days === 'non-workout' || v.days === 'all')
  )
}

function isMealTemplate(v: unknown): v is MealTemplate {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isSlotId(v.slotId) &&
    isString(v.name) &&
    Array.isArray(v.items) &&
    v.items.every(isPortion) &&
    isString(v.prep) &&
    typeof v.requiresEggs === 'boolean' &&
    typeof v.isCustom === 'boolean'
  )
}

function isLoggedFood(v: unknown): v is LoggedFood {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isString(v.foodId) &&
    isString(v.name) &&
    isFoodUnit(v.unit) &&
    isFiniteNumber(v.per) &&
    isNullableNumber(v.kcal) &&
    isNullableNumber(v.proteinG) &&
    isFoodState(v.state) &&
    isFiniteNumber(v.quantity) &&
    v.quantity >= 0
  )
}

function isPlannedMeal(v: unknown): v is PlannedMeal {
  return (
    isRecord(v) &&
    isSlotId(v.slotId) &&
    isString(v.label) &&
    isTime(v.time) &&
    typeof v.optional === 'boolean' &&
    typeof v.pg === 'boolean' &&
    isString(v.templateId) &&
    isString(v.name) &&
    Array.isArray(v.items) &&
    v.items.every(isLoggedFood) &&
    isString(v.prep)
  )
}

function isMealLog(v: unknown): v is MealLog {
  return (
    isRecord(v) &&
    (v.status === 'pending' || v.status === 'done' || v.status === 'skipped') &&
    (v.items === null || (Array.isArray(v.items) && v.items.every(isLoggedFood))) &&
    isString(v.updatedAt)
  )
}

function isWaterEntry(v: unknown): v is WaterEntry {
  return isRecord(v) && isString(v.id) && isFiniteNumber(v.ml) && v.ml > 0 && isString(v.at)
}

function isDayNotes(v: unknown): v is DayNotes {
  return isRecord(v) && isString(v.digestion) && isString(v.availability)
}

function isDayNutrition(v: unknown): v is DayNutrition {
  if (!isDayNutritionV1(v)) return false
  const day = v as unknown as Record<string, unknown>
  return (
    Array.isArray(day.water) &&
    day.water.every(isWaterEntry) &&
    isDayNotes(day.notes) &&
    isRecord(day.mealNotes) &&
    Object.entries(day.mealNotes).every(([slot, note]) => isSlotId(slot) && isString(note))
  )
}

function isPgEstimate(v: unknown): v is PgEstimate {
  return isRecord(v) && isNullableNumber(v.kcal) && isNullableNumber(v.proteinG) && isString(v.updatedAt)
}

function isDayNutritionV1(v: unknown): v is DayNutritionV1 {
  return (
    isRecord(v) &&
    typeof v.isWorkoutDay === 'boolean' &&
    Array.isArray(v.meals) &&
    v.meals.every(isPlannedMeal) &&
    isRecord(v.logs) &&
    Object.entries(v.logs).every(([slot, log]) => isSlotId(slot) && isMealLog(log)) &&
    Array.isArray(v.extras) &&
    v.extras.every(isLoggedFood)
  )
}

function isGroceryWeek(v: unknown): v is GroceryWeek {
  return isRecord(v) && isStringArray(v.purchased) && isRecord(v.adjustments) && Object.values(v.adjustments).every(isFiniteNumber)
}

export function isNutritionState(v: unknown): v is NutritionState {
  if (!isNutritionStateBase(v)) return false
  const state = v as unknown as Record<string, unknown>
  return (
    isRecord(state.days) &&
    Object.values(state.days).every(isDayNutrition) &&
    isRecord(state.pgEstimates) &&
    Object.values(state.pgEstimates).every(isPgEstimate)
  )
}

/** Stage 3 data (before water, notes and PG estimates). */
export function isNutritionStateV1(v: unknown): v is NutritionStateV1 {
  return isNutritionStateBase(v)
}

function isNutritionStateBase(v: unknown): v is NutritionStateV1 {
  return (
    isRecord(v) &&
    Array.isArray(v.slots) &&
    v.slots.every(isMealSlot) &&
    Array.isArray(v.templates) &&
    v.templates.every(isMealTemplate) &&
    isRecord(v.weeklyPlan) &&
    Object.entries(v.weeklyPlan).every(([day, plan]) => /^[0-6]$/.test(day) && isRecord(plan) && Object.entries(plan).every(([slot, id]) => isSlotId(slot) && isString(id))) &&
    Array.isArray(v.customFoods) &&
    v.customFoods.every(isFood) &&
    isRecord(v.days) &&
    Object.entries(v.days).every(([date, day]) => isISODate(date) && isDayNutritionV1(day)) &&
    isRecord(v.grocery) &&
    Object.entries(v.grocery).every(([date, week]) => isISODate(date) && isGroceryWeek(week))
  )
}

// ── Personal transformation (Stage 5.2) ─────────────────────────────────────

const isNumberOrNull = (v: unknown): v is number | null => v === null || isFiniteNumber(v)
const isDateOrNull = (v: unknown): v is string | null => v === null || isISODate(v)
const isMapOf = (v: unknown, check: (x: unknown) => boolean): boolean => isRecord(v) && Object.values(v).every(check)
const isStamped = (v: Record<string, unknown>): boolean => isString(v.id) && isString(v.createdAt) && isString(v.updatedAt)
const isGoalTarget = (v: unknown): boolean => isRecord(v) && isNumberOrNull(v.target) && isNumberOrNull(v.targetMax) && isDateOrNull(v.deadline)

const isChallengeGoal = (v: unknown): boolean =>
  isRecord(v) && isStamped(v) && [v.area, v.kind, v.measure, v.ref, v.title, v.description, v.unit, v.priority, v.notes].every(isString) &&
  isNumberOrNull(v.startValue) && typeof v.startIsManual === 'boolean' && isISODate(v.startDate) && isGoalTarget(v.original) &&
  isMapOf(v.history, isGoalTarget) && isMapOf(v.progress, isFiniteNumber) && isDateOrNull(v.completedOn) && typeof v.dropped === 'boolean'
const isReview = (v: unknown): boolean =>
  isRecord(v) && isStamped(v) && (v.kind === 'milestone' || v.kind === 'final') && isFiniteNumber(v.day) && isMapOf(v.answers, isString) &&
  (v.reviewedAt === null || isString(v.reviewedAt)) && (v.snapshot === null || (isRecord(v.snapshot) && isMapOf(v.snapshot.metrics, isNumberOrNull) && Array.isArray(v.snapshot.goalsAchieved)))
const isMeasurement = (v: unknown): boolean =>
  isRecord(v) && isStamped(v) && isISODate(v.date) && (v.time === null || isString(v.time)) && (v.unit === 'cm' || v.unit === 'in') &&
  isMapOf(v.values, isFiniteNumber) && isString(v.conditions) && isString(v.notes)
const isPhoto = (v: unknown): boolean =>
  isRecord(v) && isStamped(v) && isISODate(v.date) && [v.view, v.label, v.caption, v.notes, v.fileId, v.hash].every(isString) &&
  (v.measurementId === null || isString(v.measurementId)) && [v.width, v.height, v.bytes].every(isFiniteNumber) && typeof v.uploaded === 'boolean'
const isReflection = (v: unknown): boolean => isRecord(v) && isStamped(v) && isISODate(v.weekStart) && isMapOf(v.answers, isString) && isMapOf(v.ratings, isFiniteNumber)

export function isJourneyState(v: unknown): v is JourneyState {
  const list = (x: unknown, check: (y: unknown) => boolean) => Array.isArray(x) && x.every(check)
  return isRecord(v) && list(v.goals, isChallengeGoal) && list(v.reviews, isReview) && list(v.measurements, isMeasurement) && list(v.photos, isPhoto) && list(v.reflections, isReflection)
}

// ── Weight ──────────────────────────────────────────────────────────────────

function isWeightEntry(v: unknown): v is WeightEntry {
  return (
    isRecord(v) &&
    isString(v.id) &&
    isISODate(v.date) &&
    isFiniteNumber(v.weightKg) &&
    v.weightKg > 0 &&
    isString(v.note) &&
    isString(v.createdAt) &&
    isString(v.updatedAt)
  )
}

export function isWeightState(v: unknown): v is WeightState {
  return isRecord(v) && Array.isArray(v.entries) && v.entries.every(isWeightEntry)
}
