/**
 * Small runtime type guards for data read back from storage.
 * They check structure, not business rules (stores validate those on write).
 */
import type { DailyLog, DailyLogMap } from '@/types/dashboard'
import type {
  LearningState,
  LearningStateV1,
  LearningTopic,
  PlanItem,
  StudySession,
  StudySlot,
  StudyTimerState,
} from '@/types/learning'
import type { Preferences, PreferencesV1 } from '@/types/preferences'
import { isISODate, isTime, isValidTimeZone } from '@/utils/date'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isString = (v: unknown): v is string => typeof v === 'string'
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString)
const isIntIn = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && Number.isInteger(v) && v >= min && v <= max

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

export function isPreferences(v: unknown): v is Preferences {
  if (!isPreferencesV1(v)) return false
  const added = v as unknown as Record<string, unknown>
  return (
    isValidTimeZone(added.timeZone) &&
    isIntIn(added.weeklyGoalMinutes, 0, 7 * 24 * 60) &&
    isIntIn(added.weeklyTopicGoal, 0, 50)
  )
}

function isDailyLog(v: unknown): v is DailyLog {
  return isRecord(v) && isStringArray(v.completedItemIds) && isStringArray(v.completedMealIds)
}

export function isDailyLogMap(v: unknown): v is DailyLogMap {
  return isRecord(v) && Object.entries(v).every(([date, log]) => isISODate(date) && isDailyLog(log))
}
