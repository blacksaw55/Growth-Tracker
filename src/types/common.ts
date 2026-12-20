/** Lifecycle of a store that loads from a repository. */
export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Result of a store action that validates its input. */
export type ActionResult = { ok: true } | { ok: false; error: string }

export interface ProgressSummary {
  completed: number
  total: number
  percent: number
}
