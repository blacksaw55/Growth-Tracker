/** The open section, view and dates of the Progress page, kept in the address so a link, reload or Back returns to the same place. */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { RangePreset } from '@/services/analytics'
import { isISODate } from '@/utils/date'

export const SECTIONS = [
  { id: 'overview', label: 'Overview' }, { id: 'learning', label: 'Learning' }, { id: 'fitness', label: 'Fitness' }, { id: 'nutrition', label: 'Nutrition' },
  { id: 'body', label: 'Body' }, { id: 'milestones', label: 'Milestones' }, { id: 'reflections', label: 'Reflections' }, { id: 'reports', label: 'Reports' },
] as const
export type SectionId = (typeof SECTIONS)[number]['id']
export const VIEWS = {
  body: [{ id: 'weight', label: 'Weight' }, { id: 'measurements', label: 'Measurements' }, { id: 'photos', label: 'Photos' }, { id: 'compare', label: 'Before and after' }],
  milestones: [{ id: 'timeline', label: 'Timeline' }, { id: 'goals', label: 'Goals' }, { id: 'achievements', label: 'Achievements' }, { id: 'transformation', label: 'Day 1 and now' }, { id: 'final', label: 'Final review' }],
} as const
export const PRESETS: readonly { id: RangePreset; label: string }[] = [
  { id: 'last7', label: 'Last 7 days' }, { id: 'last30', label: 'Last 30 days' }, { id: 'week', label: 'This week' }, { id: 'month', label: 'This month' },
  { id: 'previousMonth', label: 'Last month' }, { id: 'challenge', label: 'Entire challenge' }, { id: 'custom', label: 'Custom dates' },
]

/** Anything unknown in the address falls back to a default instead of breaking the page. */
export function readProgressQuery(query: Record<string, unknown>) {
  const one = (v: unknown): string => (typeof v === 'string' ? v : '')
  const section = (SECTIONS.find((s) => s.id === query.section)?.id ?? 'overview') as SectionId
  const views: readonly { id: string }[] = section === 'body' || section === 'milestones' ? VIEWS[section] : []
  const date = (v: unknown) => (isISODate(one(v)) ? one(v) : '')
  return { section, view: views.find((v) => v.id === query.view)?.id ?? views[0]?.id ?? '', range: PRESETS.find((p) => p.id === query.range)?.id ?? ('last30' as RangePreset), from: date(query.from), to: date(query.to) }
}

export function useProgressRoute() {
  const route = useRoute()
  const router = useRouter()
  const state = computed(() => readProgressQuery(route.query))
  /** Changing the section adds a step to Back; filters don't. */
  function go(patch: Partial<Record<'section' | 'view' | 'range' | 'from' | 'to', string>>): void {
    const next = { ...state.value, ...(patch.section ? { view: '' } : {}), ...patch }
    const query: Record<string, string> = {}
    if (next.section !== 'overview') query.section = next.section
    if (next.view && next.view !== (VIEWS as Record<string, readonly { id: string }[]>)[next.section]?.[0]?.id) query.view = next.view
    if (next.range !== 'last30') query.range = next.range
    if (next.range === 'custom') Object.assign(query, next.from ? { from: next.from } : {}, next.to ? { to: next.to } : {})
    void router[patch.section ? 'push' : 'replace']({ path: '/progress', query })
  }
  return { state, go }
}
