/**
 * The one Supabase client. Loaded on demand (its own chunk), so Preview mode
 * never downloads it. Sessions are kept in localStorage by supabase-js,
 * refreshed automatically, and OAuth / email links are handled with PKCE.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { cloudConfig } from './config'

/** Untyped at the client level: every row is typed and mapped by `mappers/*` (tested against the schema). */
export type AppSupabaseClient = SupabaseClient

let client: Promise<AppSupabaseClient> | null = null

export function getSupabase(): Promise<AppSupabaseClient> {
  if (!cloudConfig.configured) return Promise.reject(new Error('Supabase is not configured (see .env.example).'))
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(cloudConfig.url, cloudConfig.anonKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'my-growth-tracker:auth',
      },
      realtime: { params: { eventsPerSecond: 5 } },
    }),
  )
  return client
}
