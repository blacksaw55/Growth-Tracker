/** Searching and exporting weekly reflections. Everything stays on this device. */
import { weekStart } from '@/services/analytics'
import type { WeeklyReflection } from '@/types/journey'
import { addDaysISO, diffInDays } from '@/utils/date'
import { RATINGS, REFLECTION_QUESTIONS } from './fields'

/** `month` = YYYY-MM or empty for all. */
export function filterReflections(list: readonly WeeklyReflection[], query: string, month: string): WeeklyReflection[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((r) => {
    if (month && !r.weekStart.startsWith(month)) return false
    const text = Object.values(r.answers).join('\n').toLocaleLowerCase()
    return words.every((w) => text.includes(w))
  })
}

export function reflectionsText(list: readonly WeeklyReflection[], startDate: string): string {
  const first = weekStart(startDate)
  const weeks = [...list].sort((a, b) => a.weekStart.localeCompare(b.weekStart)).map((r) => [
    `Week ${diffInDays(first, r.weekStart) / 7 + 1}: ${r.weekStart} to ${addDaysISO(r.weekStart, 6)}`,
    ...(Object.keys(r.ratings).length ? [RATINGS.filter((q) => r.ratings[q.key]).map((q) => `${q.label} ${r.ratings[q.key]}/5`).join(', ')] : []),
    ...REFLECTION_QUESTIONS.filter((q) => r.answers[q.key]).map((q) => `\n${q.label}\n${r.answers[q.key]}`),
  ].join('\n'))
  return `My Growth Tracker: weekly reflections\n\n${weeks.join('\n\n----------\n\n')}\n`
}
