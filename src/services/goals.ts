/**
 * Goals over time. Each version applies from its date until the next one, so
 * changing a target today never changes how earlier days are judged.
 *
 * Goals weren't recorded before Stage 5. Nothing is made up for those days:
 * they are compared with the first recorded goals and marked `known: false`,
 * which the Progress page explains.
 */
import type { GoalHistory, GoalVersion, Preferences } from '@/types/preferences'

export function currentGoals(p: Preferences): GoalVersion {
  return {
    proteinTargetG: p.proteinTargetG,
    calorieTarget: p.calorieTarget,
    waterTargetMl: p.waterTargetMl,
    weeklyGoalMinutes: p.weeklyGoalMinutes,
    weeklyTopicGoal: p.weeklyTopicGoal,
    startWeightKg: p.startWeightKg,
    targetWeightKg: p.targetWeightKg,
    challengeStartDate: p.challengeStartDate,
    challengeLengthDays: p.challengeLengthDays,
  }
}

const sameGoals = (a: GoalVersion, b: GoalVersion): boolean => (Object.keys(a) as (keyof GoalVersion)[]).every((k) => a[k] === b[k])

const datesOf = (history: GoalHistory): string[] => Object.keys(history).sort()

/** The history with today's goals recorded, or the same object when they already are. */
export function recordGoals(history: GoalHistory, goals: GoalVersion, today: string): GoalHistory {
  const latest = datesOf(history).filter((d) => d <= today).at(-1)
  if (latest && sameGoals(history[latest] as GoalVersion, goals)) return history
  return { ...history, [today]: { ...goals } }
}

export interface GoalsOnDate {
  goals: GoalVersion
  /** False when the goals of that day were never recorded (before the first version). */
  known: boolean
}

/** Goals that applied on `date`. `fallback` is used only when nothing was ever recorded. */
export function goalsOn(history: GoalHistory, date: string, fallback: GoalVersion): GoalsOnDate {
  const dates = datesOf(history)
  const from = dates.filter((d) => d <= date).at(-1)
  if (from) return { goals: history[from] as GoalVersion, known: true }
  return { goals: dates[0] ? (history[dates[0]] as GoalVersion) : fallback, known: false }
}
