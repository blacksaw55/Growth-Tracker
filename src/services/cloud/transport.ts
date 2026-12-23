/**
 * How the sync engine talks to the database: two RPCs (see migration 0010).
 * The Supabase implementation lives in `supabaseTransport.ts`; tests use the
 * same SQL functions on an embedded Postgres (PGlite).
 */
import type { Row, ServerRow, SyncTable } from './rows'

export interface SyncChange {
  table: SyncTable
  id: string
  /** Version this device last saw; `null` = it believes the row is new. */
  base_version: number | null
  row: Row
}

export interface PushResult {
  conflicts: { table: SyncTable; id: string; row: ServerRow | null }[]
  applied: { table: SyncTable; id: string; row: ServerRow }[]
}

export interface PullResult {
  server_time: string
  tables: Partial<Record<SyncTable, ServerRow[]>>
}

export type SyncErrorKind = 'offline' | 'auth' | 'unique' | 'rejected' | 'server'

export class SyncError extends Error {
  readonly kind: SyncErrorKind
  /** Postgres constraint name for `unique` errors. */
  readonly constraint: string | null

  constructor(kind: SyncErrorKind, message: string, constraint: string | null = null) {
    super(message)
    this.name = 'SyncError'
    this.kind = kind
    this.constraint = constraint
  }
}

export interface SyncTransport {
  push(changes: SyncChange[]): Promise<PushResult>
  pull(since: string | null, tables: readonly SyncTable[]): Promise<PullResult>
}

/** Maps a Postgres / PostgREST / network error to a SyncError. */
export function classifyError(error: unknown): SyncError {
  if (error instanceof SyncError) return error
  const e = (error ?? {}) as { code?: string; message?: string; details?: string; status?: number }
  const message = e.message ?? String(error)
  if (e.code === '23505') {
    const match = /constraint "([^"]+)"/.exec(`${message} ${e.details ?? ''}`)
    return new SyncError('unique', message, match?.[1] ?? null)
  }
  if (e.code === '28000' || e.code === 'PGRST301' || e.code === 'PGRST303' || e.status === 401 || /jwt|not signed in/i.test(message)) {
    return new SyncError('auth', message)
  }
  if (/failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|offline/i.test(message) || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return new SyncError('offline', message)
  }
  if (e.code && /^(22|23|42)/.test(e.code)) return new SyncError('rejected', message)
  return new SyncError('server', message)
}
