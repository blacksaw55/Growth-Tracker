/**
 * Supabase configuration from the environment (.env.local). Without it the
 * app runs in Preview mode, exactly as before Stage 4.
 * Only the project URL and the public client key are read here: a publishable
 * key (`sb_publishable_…`) or a legacy anon key. A privileged key is refused.
 */
import { isPrivilegedKey } from './apiKey'

// `import.meta.env` is provided by Vite (absent when tests run the sources in Node).
const env: Partial<ImportMetaEnv> = import.meta.env ?? {}
const url = (env.VITE_SUPABASE_URL ?? '').trim()
const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? '').trim()

function looksValid(): boolean {
  if (!url || !anonKey || url.includes('your-project-ref') || isPrivilegedKey(anonKey)) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

export const cloudConfig = { url, anonKey, configured: looksValid() } as const
