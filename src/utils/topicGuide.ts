/**
 * Study guides written by the user for their own (custom) topics.
 * The form edits a guide as plain text, one item per line; these helpers
 * convert between that text and a `TopicGuide`, and validate it.
 */
import type { ResourceLink, TopicGuide } from '@/types/learning'

export const GUIDE_LIMITS = {
  /** Most items in one list (objectives, concepts, …). */
  items: 12,
  /** Longest single list item or the outcome. */
  itemLength: 300,
  urlLength: 500,
} as const

/** The guide form: every list is a textarea with one item per line. */
export interface GuideForm {
  objectives: string
  concepts: string
  resources: string
  exercises: string
  interviewQuestions: string
  outcome: string
  completionCriteria: string
}

export const emptyGuideForm = (): GuideForm => ({
  objectives: '',
  concepts: '',
  resources: '',
  exercises: '',
  interviewQuestions: '',
  outcome: '',
  completionCriteria: '',
})

const lines = (text: string): string[] => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))]

/** `https://…` URLs only, so a stored link can never run script. */
export function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

const sourceOf = (url: string): string => new URL(url).hostname.replace(/^www\./, '')

/** A resource line is `Title | https://…` or just a URL. */
function parseResource(line: string): ResourceLink | string {
  const bar = line.lastIndexOf('|')
  const title = bar === -1 ? '' : line.slice(0, bar).trim()
  const url = (bar === -1 ? line : line.slice(bar + 1)).trim()
  if (!isWebUrl(url)) return `“${line.slice(0, 60)}” is not a link. Use “Title | https://…” or a plain https:// address.`
  if (url.length > GUIDE_LIMITS.urlLength) return 'One of the resource links is too long.'
  return { title: title || sourceOf(url), url, source: sourceOf(url) }
}

export function guideToForm(guide: TopicGuide | undefined): GuideForm {
  if (!guide) return emptyGuideForm()
  return {
    objectives: guide.objectives.join('\n'),
    concepts: guide.concepts.join('\n'),
    resources: guide.resources.map((r) => (r.title && r.title !== r.source ? `${r.title} | ${r.url}` : r.url)).join('\n'),
    exercises: guide.exercises.join('\n'),
    interviewQuestions: guide.interviewQuestions.join('\n'),
    outcome: guide.outcome,
    completionCriteria: guide.completionCriteria.join('\n'),
  }
}

export type GuideParseResult = { ok: true; guide: TopicGuide | undefined } | { ok: false; error: string }

/**
 * Turns the form into a guide. Learning objectives and completion criteria
 * are required (they are what make a topic actionable); everything else is
 * optional. An entirely empty form gives `undefined` (no guide).
 */
export function formToGuide(form: GuideForm): GuideParseResult {
  const lists = {
    objectives: lines(form.objectives),
    concepts: lines(form.concepts),
    exercises: lines(form.exercises),
    interviewQuestions: lines(form.interviewQuestions),
    completionCriteria: lines(form.completionCriteria),
  }
  const resourceLines = lines(form.resources)
  const outcome = form.outcome.trim()
  if (Object.values(lists).every((l) => l.length === 0) && resourceLines.length === 0 && !outcome) {
    return { ok: true, guide: undefined }
  }

  const tooLong = [...Object.values(lists).flat(), outcome].some((item) => item.length > GUIDE_LIMITS.itemLength)
  if (tooLong) return { ok: false, error: `Keep each study-guide line under ${GUIDE_LIMITS.itemLength} characters.` }
  if ([...Object.values(lists), resourceLines].some((l) => l.length > GUIDE_LIMITS.items)) {
    return { ok: false, error: `Keep each study-guide list to ${GUIDE_LIMITS.items} lines or fewer.` }
  }

  const resources: ResourceLink[] = []
  for (const line of resourceLines) {
    const parsed = parseResource(line)
    if (typeof parsed === 'string') return { ok: false, error: parsed }
    if (!resources.some((r) => r.url === parsed.url)) resources.push(parsed)
  }

  if (lists.objectives.length === 0) return { ok: false, error: 'Add at least one learning objective to the study guide.' }
  if (lists.completionCriteria.length === 0) {
    return { ok: false, error: 'Add at least one “Done when” line, so you know when the topic is complete.' }
  }
  return { ok: true, guide: { ...lists, resources, outcome } }
}
