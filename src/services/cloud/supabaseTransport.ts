/** The sync engine's transport over Supabase: the sync_push / sync_pull RPCs. */
import type { Json } from '@/types/database'
import { OPTIONAL_TABLES, type SyncTable } from './rows'
import type { AppSupabaseClient } from './supabase'
import { classifyError, SyncError, type PullResult, type PushResult, type SyncTransport } from './transport'

export const isOffline = (): boolean => typeof navigator !== 'undefined' && navigator.onLine === false

/**
 * Never sends a request without a real session: without one the server would
 * answer "permission denied", which looks like a rejected change. A session
 * that just can't be refreshed right now is "offline" (retried); one that is
 * gone needs a new sign-in. Either way the changes stay on this device.
 */
async function requireSession(supabase: AppSupabaseClient): Promise<void> {
  if (isOffline()) throw new SyncError('offline', 'You are offline.')
  const { data, error } = await supabase.auth.getSession()
  if (data.session) return
  if (error && /fetch|network|timeout/i.test(`${error.name} ${error.message}`)) throw new SyncError('offline', error.message)
  throw new SyncError('auth', 'Not signed in')
}

export function createSupabaseTransport(supabase: AppSupabaseClient): SyncTransport {
  /** Optional tables this database doesn't have yet (its migration wasn't applied). */
  const missing = new Set<SyncTable>()
  return {
    async push(changes) {
      await requireSession(supabase)
      const { data, error } = await supabase.rpc('sync_push', { p_changes: changes as unknown as Json })
      if (error) throw classifyError(error)
      return data as unknown as PushResult
    },
    async pull(since, tables) {
      await requireSession(supabase)
      for (;;) {
        const { data, error } = await supabase.rpc('sync_pull', { p_since: since ?? undefined, p_tables: tables.filter((t) => !missing.has(t)) })
        if (!error) return data as unknown as PullResult
        const unknown = /Unknown sync table: (\w+)/.exec(error.message)?.[1] as SyncTable | undefined
        if (!unknown || !OPTIONAL_TABLES.includes(unknown) || missing.has(unknown)) throw classifyError(error)
        // Stage 5.2's tables come in one migration: if one is missing, all are.
        for (const t of unknown === 'goal_versions' ? [unknown] : OPTIONAL_TABLES.filter((t) => t !== 'goal_versions')) missing.add(t)
      }
    },
  }
}
