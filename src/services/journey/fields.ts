/** Names, questions and limits for goals, measurements, reviews and reflections. */
import type { GoalArea, GoalKind, GoalMeasure, PhotoView } from '@/types/journey'

export const round3 = (n: number): number => Math.round(n * 1000) / 1000

// ── Body measurements ───────────────────────────────────────────────────────

export interface BodyPart { key: string; label: string; help: string }
export const BODY_PARTS: readonly BodyPart[] = [
  { key: 'neck', label: 'Neck', help: 'Around the middle of the neck, tape level, looking straight ahead.' },
  { key: 'shoulders', label: 'Shoulders', help: 'Around the widest part of both shoulders, arms relaxed.' },
  { key: 'chest', label: 'Chest', help: 'Around the fullest part, after breathing out normally.' },
  { key: 'bicepsLeft', label: 'Left biceps', help: 'Thickest part of the upper arm. Always relaxed or always flexed.' },
  { key: 'bicepsRight', label: 'Right biceps', help: 'Thickest part of the upper arm. Always relaxed or always flexed.' },
  { key: 'forearmLeft', label: 'Left forearm', help: 'Thickest part, a little below the elbow.' },
  { key: 'forearmRight', label: 'Right forearm', help: 'Thickest part, a little below the elbow.' },
  { key: 'waist', label: 'Waist', help: 'Narrowest part, just above the navel, without pulling in.' },
  { key: 'abdomen', label: 'Abdomen', help: 'Level with the navel, relaxed.' },
  { key: 'hips', label: 'Hips', help: 'Around the widest part, feet together.' },
  { key: 'thighLeft', label: 'Left thigh', help: 'Halfway between hip and knee, weight on both feet.' },
  { key: 'thighRight', label: 'Right thigh', help: 'Halfway between hip and knee, weight on both feet.' },
  { key: 'calfLeft', label: 'Left calf', help: 'Thickest part, standing.' },
  { key: 'calfRight', label: 'Right calf', help: 'Thickest part, standing.' },
  { key: 'bodyFat', label: 'Body fat', help: 'Only if a device or a professional measured it. It is never estimated here.' },
]
export const CUSTOM_PART = 'custom:'
export const partLabel = (key: string): string => BODY_PARTS.find((p) => p.key === key)?.label ?? (key.startsWith(CUSTOM_PART) ? key.slice(CUSTOM_PART.length) : key)
/** Left and right of the same body part. */
export const PAIRS: readonly { label: string; left: string; right: string }[] = [
  { label: 'Biceps', left: 'bicepsLeft', right: 'bicepsRight' },
  { label: 'Forearms', left: 'forearmLeft', right: 'forearmRight' },
  { label: 'Thighs', left: 'thighLeft', right: 'thighRight' },
  { label: 'Calves', left: 'calfLeft', right: 'calfRight' },
]

// ── Goals ───────────────────────────────────────────────────────────────────

export const AREA_LABELS: Record<GoalArea, string> = { learning: 'Learning', fitness: 'Fitness', body: 'Body', nutrition: 'Nutrition', personal: 'Personal' }
export const KIND_LABELS: Record<GoalKind, string> = {
  increase: 'Reach a higher number',
  decrease: 'Bring a number down',
  range: 'Stay within a range',
  complete: 'Get something done',
  consistency: 'Do it on a number of days',
  milestone: 'Milestone you tick yourself',
}
export interface MeasureInfo { id: GoalMeasure; label: string; unit: string; areas: GoalArea[]; kinds: GoalKind[]; /** Needs an exercise or body part. */ ref?: 'exercise' | 'part' }
const COUNT: GoalKind[] = ['increase']
export const MEASURES: readonly MeasureInfo[] = [
  { id: 'manual', label: 'I’ll log it myself', unit: '', areas: ['learning', 'fitness', 'body', 'nutrition', 'personal'], kinds: ['increase', 'decrease', 'range', 'complete', 'consistency', 'milestone'] },
  { id: 'studyHours', label: 'Study hours logged', unit: 'hours', areas: ['learning'], kinds: COUNT },
  { id: 'topics', label: 'Topics completed', unit: 'topics', areas: ['learning'], kinds: COUNT },
  { id: 'roadmap', label: 'Roadmap completed', unit: '%', areas: ['learning'], kinds: COUNT },
  { id: 'attendance', label: 'Planned workouts done', unit: '%', areas: ['fitness'], kinds: ['increase', 'range'] },
  { id: 'workoutsPerWeek', label: 'Workouts per week (average)', unit: 'a week', areas: ['fitness'], kinds: ['increase', 'range'] },
  { id: 'strength', label: 'Heaviest set of an exercise', unit: 'kg', areas: ['fitness'], kinds: COUNT, ref: 'exercise' },
  { id: 'measurement', label: 'A body measurement', unit: 'cm', areas: ['body'], kinds: ['increase', 'decrease', 'range'], ref: 'part' },
  { id: 'meals', label: 'Planned meals eaten', unit: '%', areas: ['nutrition'], kinds: ['increase', 'range'] },
]
export const measureInfo = (id: GoalMeasure): MeasureInfo => MEASURES.find((m) => m.id === id) ?? (MEASURES[0] as MeasureInfo)

export interface GoalIdea { title: string; area: GoalArea; kind: GoalKind; measure: GoalMeasure; unit: string; target: number | null; startValue: number | null }
/** Starting points for the form. Nothing is saved until you do. */
export const GOAL_IDEAS: readonly GoalIdea[] = [
  { title: 'Complete the learning roadmap', area: 'learning', kind: 'increase', measure: 'roadmap', unit: '%', target: 100, startValue: 0 },
  { title: 'Total study hours', area: 'learning', kind: 'increase', measure: 'studyHours', unit: 'hours', target: null, startValue: 0 },
  { title: 'Projects to build', area: 'learning', kind: 'increase', measure: 'manual', unit: 'projects', target: null, startValue: 0 },
  { title: 'Mock interviews', area: 'learning', kind: 'increase', measure: 'manual', unit: 'interviews', target: null, startValue: 0 },
  { title: 'Workout attendance', area: 'fitness', kind: 'increase', measure: 'attendance', unit: '%', target: null, startValue: null },
  { title: 'Workouts per week', area: 'fitness', kind: 'increase', measure: 'workoutsPerWeek', unit: 'a week', target: null, startValue: null },
  { title: 'Strength target', area: 'fitness', kind: 'increase', measure: 'strength', unit: 'kg', target: null, startValue: null },
  { title: 'Body measurement target', area: 'body', kind: 'increase', measure: 'measurement', unit: 'cm', target: null, startValue: null },
  { title: 'Meals eaten as planned', area: 'nutrition', kind: 'increase', measure: 'meals', unit: '%', target: null, startValue: null },
]

// ── Reviews and reflections ─────────────────────────────────────────────────

export interface Question { key: string; label: string }
export const MILESTONE_QUESTIONS: readonly Question[] = [
  { key: 'achievements', label: 'What did you achieve?' },
  { key: 'challenges', label: 'What was difficult?' },
  { key: 'nextPlan', label: 'What will you improve next?' },
  { key: 'notes', label: 'Notes' },
]
export const FINAL_QUESTIONS: readonly Question[] = [
  { key: 'biggestAchievement', label: 'What was my biggest achievement?' },
  { key: 'routineChange', label: 'What changed in my daily routine?' },
  { key: 'skills', label: 'What skills did I develop?' },
  { key: 'fitness', label: 'How did my fitness improve?' },
  { key: 'habits', label: 'What habits will I continue?' },
  { key: 'mistakes', label: 'What mistakes should I avoid?' },
  { key: 'proud', label: 'What am I most proud of?' },
  { key: 'nextGoals', label: 'What should my next goals be?' },
]
export const REFLECTION_QUESTIONS: readonly Question[] = [
  { key: 'wentWell', label: 'What went well this week?' },
  { key: 'learned', label: 'What did I learn?' },
  { key: 'achievement', label: 'What was my biggest achievement?' },
  { key: 'struggle', label: 'What did I struggle with?' },
  { key: 'missedHabits', label: 'Which habits did I miss?' },
  { key: 'affected', label: 'What affected my consistency?' },
  { key: 'improve', label: 'What should I improve next week?' },
  { key: 'focus', label: 'What is my main focus for next week?' },
  { key: 'notes', label: 'Additional personal notes' },
]
export const RATINGS: readonly Question[] = [
  { key: 'focus', label: 'Focus' },
  { key: 'energy', label: 'Energy' },
  { key: 'discipline', label: 'Discipline' },
  { key: 'motivation', label: 'Motivation' },
  { key: 'sleep', label: 'Sleep quality' },
  { key: 'study', label: 'Study satisfaction' },
  { key: 'workout', label: 'Workout satisfaction' },
  { key: 'overall', label: 'Overall week' },
]
export const ANSWER_MAX = 4000

export const VIEW_LABELS: Record<PhotoView, string> = { front: 'Front', side: 'Side', back: 'Back', custom: 'Custom' }
