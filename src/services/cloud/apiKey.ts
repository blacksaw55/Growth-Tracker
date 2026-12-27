/**
 * Recognises Supabase API keys that must never reach a browser: the new
 * `sb_secret_…` keys and the legacy `service_role` JWT. Publishable
 * (`sb_publishable_…`) and legacy `anon` keys are fine.
 */
export function isPrivilegedKey(key: string): boolean {
  const k = key.trim()
  if (k.startsWith('sb_secret_')) return true
  const payload = k.split('.')[1]
  if (!payload) return false
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return claims.role !== undefined && claims.role !== 'anon'
  } catch {
    return false
  }
}
