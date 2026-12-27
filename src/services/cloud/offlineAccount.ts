/**
 * Opening an account without a connection.
 *
 * This never creates or imitates a session. supabase-js keeps the last
 * session in localStorage; if it can't be refreshed right now (offline), the
 * app only reads WHO was signed in on this device, to open that account's
 * own local copy. Every request to the server still needs a real, valid
 * session, and row-level security still decides what it may touch.
 */
import type { User } from '@supabase/supabase-js'
import { accountNamespace, deviceStorage, KEY_PREFIX } from '@/services/persistence'

export const AUTH_STORAGE_KEY = `${KEY_PREFIX}auth`

/** The user whose session is still saved here, or null when signed out (supabase-js removes it then). */
export function savedUser(): { user: User; expired: boolean } | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    const saved = raw ? (JSON.parse(raw) as { user?: User; expires_at?: number }) : null
    if (!saved?.user?.id) return null
    return { user: saved.user, expired: (saved.expires_at ?? 0) * 1000 < Date.now() + 60_000 }
  } catch {
    return null
  }
}

/** Whose data the recovery screen may export: the account still signed in on this device, otherwise Preview. */
export function recoveryOwner(): string {
  const saved = savedUser()
  return saved ? accountNamespace(saved.user.id) : ''
}

const readyKey = (userId: string) => `${KEY_PREFIX}${accountNamespace(userId)}account-state`

/** This account finished its set-up on this device (confirmed by the server at least once). */
export const wasReadyHere = (userId: string): boolean => deviceStorage().getItem(readyKey(userId)) !== null

export function rememberReady(userId: string): void {
  if (!wasReadyHere(userId)) deviceStorage().setItem(readyKey(userId), JSON.stringify({ confirmedAt: new Date().toISOString() }))
}

/** `work`, or `fallback` if it takes longer than `ms`. */
export function within<T, F>(work: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([work, new Promise<F>((resolve) => (timer = setTimeout(() => resolve(fallback), ms)))]).finally(() => clearTimeout(timer))
}
