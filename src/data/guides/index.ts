/**
 * Study guides for every seeded roadmap topic, plus the weekly interview
 * drills. Static content: it ships with the app and is never persisted, so
 * it can be improved without touching anyone's saved progress.
 */
import type { InterviewDrill, TopicGuide } from '@/types/learning'
import { MONTH_1_DRILLS, MONTH_1_GUIDES } from './month1'
import { MONTH_2_DRILLS, MONTH_2_GUIDES } from './month2'
import { MONTH_3_DRILLS, MONTH_3_GUIDES } from './month3'
import { MONTH_4_DRILLS, MONTH_4_GUIDES } from './month4'

const GUIDES: Readonly<Record<string, TopicGuide>> = {
  ...MONTH_1_GUIDES,
  ...MONTH_2_GUIDES,
  ...MONTH_3_GUIDES,
  ...MONTH_4_GUIDES,
}

const DRILLS: Readonly<Record<number, Readonly<Record<number, InterviewDrill>>>> = {
  1: MONTH_1_DRILLS,
  2: MONTH_2_DRILLS,
  3: MONTH_3_DRILLS,
  4: MONTH_4_DRILLS,
}

/** Study guide of a seeded topic (custom topics have none). */
export function guideFor(topicId: string): TopicGuide | null {
  return GUIDES[topicId] ?? null
}

/** Interview drill for a roadmap week. */
export function drillFor(month: number, week: number): InterviewDrill | null {
  return DRILLS[month]?.[week] ?? null
}

export const GUIDE_COUNT = Object.keys(GUIDES).length
