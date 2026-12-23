/** The sync engine's transport over Supabase: the sync_push / sync_pull RPCs. */
import type { AppSupabaseClient } from './supabase'
import { classifyError, type PullResult, type PushResult, type SyncTransport } from './transport'

export function createSupabaseTransport(supabase: AppSupabaseClient): SyncTransport {
  return {
    async push(changes) {
      const { data, error } = await supabase.rpc('sync_push', { p_changes: changes })
      if (error) throw classifyError(error)
      return data as PushResult
    },
    async pull(since, tables) {
      const { data, error } = await supabase.rpc('sync_pull', { p_since: since, p_tables: [...tables] })
      if (error) throw classifyError(error)
      return data as PullResult
    },
  }
}
