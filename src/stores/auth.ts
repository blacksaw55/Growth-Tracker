import type { AuthError, Session, User } from '@supabase/supabase-js'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import type { DataSummary, SetupDecision } from '@/services/cloud/accountSetup'
import { cloudConfig } from '@/services/cloud/config'
import { getSupabase, type AppSupabaseClient } from '@/services/cloud/supabase'
import { AUTH_STORAGE_KEY, rememberReady, savedUser, wasReadyHere, within } from '@/services/cloud/offlineAccount'
import { accountNamespace, deviceStorage, KEY_PREFIX, openDeviceStorage, setStorageNamespace } from '@/services/persistence'
import type { ActionResult } from '@/types/common'
import { useSyncStore } from './sync'

export type AuthMode = 'preview' | 'account'

/** Why the user is on the sign-in page after a reload (shown once). */
const NOTICE_KEY = `${KEY_PREFIX}auth-notice`
/** This browser chose "Continue in Preview mode" on the sign-in page (until someone signs in). */
const PREVIEW_KEY = `${KEY_PREFIX}preview-chosen`
/** Per account and device: "don't ask again about importing this device's preview data". */
export const deviceDecisionKey = (userId: string) => `${KEY_PREFIX}device-decision:${userId}`

export const PASSWORD_MIN = 8

/** How long start-up waits for the server when this account already has a copy on this device. */
const KNOWN_ACCOUNT_WAIT_MS = 3500

/** This tab must check the account before opening it (the check after opening found that it isn't set up any more). */
const CHECK_FIRST_KEY = `${KEY_PREFIX}check-first`

/** Plain-language messages for Supabase Auth errors. */
export function friendlyAuthError(error: AuthError | Error | { message?: string } | null | undefined): string {
  const message = (error?.message ?? '').toLowerCase()
  if (!message) return 'Something went wrong. Please try again.'
  if (message.includes('invalid login credentials')) return 'That email and password don’t match. Check them, or reset your password.'
  if (message.includes('email not confirmed')) return 'Please confirm your email first — open the link we sent you. You can resend it below.'
  if (message.includes('already registered') || message.includes('already been registered')) return 'An account with this email already exists. Sign in instead, or reset your password.'
  if (message.includes('password should be') || message.includes('weak password')) return `Choose a stronger password: at least ${PASSWORD_MIN} characters with letters and numbers.`
  if (message.includes('rate limit') || message.includes('too many') || message.includes('security purposes')) return 'Too many attempts. Wait a minute and try again.'
  if (message.includes('expired') || message.includes('invalid') && message.includes('link')) return 'This link has expired or was already used. Request a new one.'
  if (message.includes('same as the old') || message.includes('should be different')) return 'Choose a password you haven’t used for this account.'
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You’re offline. Connect to the internet for this step — your tracker itself keeps working offline.'
  if (message.includes('fetch') || message.includes('network') || message.includes('load failed')) return 'Can’t reach the server. Check your connection and try again.'
  if (message.includes('provider is not enabled') || message.includes('unsupported provider')) return 'Google sign-in isn’t enabled for this project yet (see README › Google sign-in).'
  return error?.message ?? 'Something went wrong. Please try again.'
}

const redirect = (path: string) => `${window.location.origin}${path}`

/**
 * Sign-in state and the start-up decision between Preview mode (data in
 * this browser) and an account (data synced through Supabase).
 *
 * Signing in, out or switching accounts reloads the page: every store then
 * starts fresh from that account's own storage, so one account's data can
 * never appear for another, not even for a moment.
 */
export const useAuthStore = defineStore('auth', () => {
  const configured = cloudConfig.configured
  const ready = ref(false)
  const mode = ref<AuthMode>('preview')
  const user = shallowRef<User | null>(null)
  const session = shallowRef<Session | null>(null)
  const recovery = ref(false)
  /** Signed out, and chose to use the tracker without an account: the sign-in page isn't shown first. */
  const previewChosen = ref(false)
  /** Account has no tracker data yet, or this device's preview data hasn't been offered for import. */
  const needsSetup = ref<null | { initialized: boolean; source: string | null; hasRows: boolean; cloud: DataSummary }>(null)
  const notice = ref<string | null>(null)
  /** The account's state couldn't be confirmed (offline, expired session, server error): nothing loads or writes. */
  const setupError = ref<null | { reason: 'offline' | 'auth' | 'error'; message: string }>(null)
  /** Saved data on this device couldn't be opened or moved: the recovery screen is shown and nothing loads. */
  const storageError = ref<string | null>(null)
  /** Working from this device's copy: the server hasn't confirmed the session since this page opened. */
  const unverified = ref(false)
  // After an offline refresh with a login that is still valid, supabase-js reports nothing on reconnecting.
  // A sync completed since this page opened is the proof: the server accepted this account's own token.
  // (A time from before that is only what this device remembered.)
  const openedAt = Date.now()
  watch(() => useSyncStore().lastSyncedAt, (at) => { if (at && Date.parse(at) >= openedAt && unverified.value && session.value) unverified.value = false })
  let client: AppSupabaseClient | null = null
  let readyPromise: Promise<void> | null = null

  const provider = computed(() => (user.value?.app_metadata?.provider as string | undefined) ?? 'email')
  const displayName = computed(() => (user.value?.user_metadata?.full_name as string | undefined) ?? user.value?.email?.split('@')[0] ?? '')

  function choosePreview(): void {
    previewChosen.value = true
    try {
      localStorage.setItem(PREVIEW_KEY, '1')
    } catch {
      // Remembered until this page closes.
    }
  }

  function restorePreviewChoice(): void {
    try {
      // Signing in ends the choice, so signing out leads back to the sign-in page.
      if (mode.value === 'account') localStorage.removeItem(PREVIEW_KEY)
      previewChosen.value = mode.value === 'preview' && localStorage.getItem(PREVIEW_KEY) !== null
    } catch {
      previewChosen.value = false
    }
  }

  function takeNotice(): void {
    try {
      notice.value = sessionStorage.getItem(NOTICE_KEY)
      sessionStorage.removeItem(NOTICE_KEY)
    } catch {
      notice.value = null
    }
  }

  function reloadAs(message: string | null, path = '/'): void {
    try {
      if (message) sessionStorage.setItem(NOTICE_KEY, message)
    } catch {
      // ignore
    }
    window.location.assign(path)
  }

  /**
   * Runs once at start-up, before any data store loads: restores the
   * session (refreshing it if needed), handles email / OAuth links, and
   * points storage at the right account.
   */
  function init(): Promise<void> {
    readyPromise ??= (async () => {
      try {
        // Before anything is read: open this device's storage (and move older data into it once).
        await openDeviceStorage()
      } catch (error) {
        storageError.value = error instanceof Error ? error.message : String(error)
        // Stays "not ready": no page, no store and no sync may start without the data.
        return new Promise<void>(() => undefined)
      }
      takeNotice()
      if (!configured) {
        ready.value = true
        return
      }
      const saved = savedUser()
      try {
        client = await getSupabase()
        const restoring = client.auth.getSession()
        restoring.catch(() => undefined)
        // An expired session can't be refreshed offline (supabase-js would keep trying for ~30 s).
        const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false
        // Nor is it worth waiting for online when this account has its copy here: it is renewed while the
        // tracker is open. Sign-in links are the exception, they may belong to another account.
        const openNow = !!saved?.expired && (offlineNow || (wasReadyHere(saved.user.id) && !window.location.pathname.startsWith('/auth/')))
        const restored = saved ? await within(restoring, openNow ? 0 : KNOWN_ACCOUNT_WAIT_MS, null) : await restoring
        session.value = restored?.data.session ?? null
        // Still saved, just not refreshed: the same account, from this device's copy only.
        const localUser = session.value ? null : (savedUser()?.user ?? null)
        if (restored?.error && !localUser) notice.value = friendlyAuthError(restored.error)
        user.value = session.value?.user ?? localUser
        unverified.value = localUser !== null
        const bootUserId = user.value?.id ?? null

        client.auth.onAuthStateChange((event, next) => {
          session.value = next
          if (event === 'PASSWORD_RECOVERY') recovery.value = true
          const nextId = next?.user?.id ?? null
          if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') user.value = next?.user ?? user.value
          if (unverified.value && nextId && nextId === bootUserId) {
            // The connection is back and the server confirmed the same account: catch up.
            unverified.value = false
            setTimeout(() => void useSyncStore().syncNow(), 0)
          }
          // No session yet, but it is still saved (offline start): nobody signed out.
          if (!nextId && bootUserId && event !== 'SIGNED_OUT') return
          // Signed in, out, or as someone else: restart in the right storage.
          if (nextId !== bootUserId && event !== 'INITIAL_SESSION') {
            if (event === 'SIGNED_OUT' && bootUserId) reloadAs('You were signed out. Your changes on this device are kept and sync when you sign in again.', '/auth/login')
            else if (nextId) reloadAs(null, recovery.value ? '/auth/reset' : window.location.pathname.startsWith('/auth/') ? '/' : window.location.pathname)
            else reloadAs(null, '/')
          }
        })

        if (user.value) {
          mode.value = 'account'
          setStorageNamespace(accountNamespace(user.value.id))
          useSyncStore().activate(user.value.id, client)
          await checkSetup()
        }
      } catch (error) {
        // Someone is signed in here: never fall back to Preview data.
        if (saved && mode.value !== 'account') {
          user.value = saved.user
          mode.value = 'account'
          setStorageNamespace(accountNamespace(saved.user.id))
        }
        notice.value = friendlyAuthError(error as Error)
        // Signed in but the account couldn't be checked: stay locked (no loading, no writing).
        if (mode.value === 'account') setupError.value = { reason: 'error', message: friendlyAuthError(error as Error) }
      } finally {
        restorePreviewChoice()
        ready.value = true
      }
    })()
    return readyPromise
  }

  /** Decides whether the welcome / import screen is needed for this account on this device. */
  async function checkSetup(): Promise<void> {
    if (!client || !user.value) return
    const sync = useSyncStore()
    // Locked until confirmed: no store may sync or seed while this is unknown.
    sync.setupPending = true
    const [{ decideSetup }, { createSupabaseTransport }] = await Promise.all([import('@/services/cloud/accountSetup'), import('@/services/cloud/supabaseTransport')])
    let decided = false
    try {
      decided = localStorage.getItem(deviceDecisionKey(user.value.id)) !== null
    } catch {
      decided = false
    }
    const previewDataOnDevice = deviceStorage().keys().some((k) => /^my-growth-tracker:(preferences|learning|fitness|nutrition|weight|daily-log|journey)$/.test(k))
    const uid = user.value.id
    const known = wasReadyHere(uid)
    const checking = decideSetup(createSupabaseTransport(client), { previewDataOnDevice, decided })
    let checkFirst = previewDataOnDevice && !decided
    try {
      checkFirst ||= sessionStorage.getItem(CHECK_FIRST_KEY) !== null
      sessionStorage.removeItem(CHECK_FIRST_KEY)
    } catch {
      // ignore
    }
    if (known && !checkFirst) {
      // Its copy is on this device: open it now. Syncing waits for the check (as long as opening used to).
      needsSetup.value = null
      setupError.value = null
      const checked = checking.then((decision) => {
        if (decision.kind === 'needs-setup') {
          // Set up again elsewhere: send nothing, and start over with the check first.
          try {
            sessionStorage.setItem(CHECK_FIRST_KEY, '1')
          } catch {
            // ignore
          }
          reloadAs(null, '/')
          return new Promise<void>(() => undefined)
        }
        if (decision.kind === 'unknown' && decision.reason !== 'error') unverified.value = true
      })
      sync.syncAfter(within(checked, KNOWN_ACCOUNT_WAIT_MS, undefined))
      return
    }
    const decision: SetupDecision = known
      ? await within(checking, KNOWN_ACCOUNT_WAIT_MS, { kind: 'unknown', reason: 'offline', message: '' } as const)
      : await checking
    if (decision.kind === 'ready') rememberReady(uid)
    if (known && decision.kind === 'unknown') {
      // Set up on this device before, but the server can't confirm right now
      // (offline, slow or an expired session): open this account's local copy.
      // Changes wait here until the server accepts this account again.
      if (decision.reason !== 'error') unverified.value = true
      needsSetup.value = null
      setupError.value = null
      sync.setupPending = false
      return
    }
    needsSetup.value = decision.kind === 'needs-setup' ? { initialized: decision.initialized, source: decision.source, hasRows: decision.hasRows, cloud: decision.cloud } : null
    setupError.value = decision.kind === 'unknown' ? { reason: decision.reason, message: decision.message } : null
    sync.setupPending = decision.kind !== 'ready'
  }

  async function withClient<T>(fn: (c: AppSupabaseClient) => Promise<T>): Promise<T> {
    if (!configured) throw new Error('Accounts aren’t set up for this app yet (see README › Supabase setup).')
    client ??= await getSupabase()
    return fn(client)
  }

  async function signUp(input: { name: string; email: string; password: string }): Promise<ActionResult & { needsConfirmation?: boolean }> {
    try {
      return await withClient(async (c) => {
        const { data, error } = await c.auth.signUp({
          email: input.email.trim(),
          password: input.password,
          options: { data: { full_name: input.name.trim() }, emailRedirectTo: redirect('/auth/callback') },
        })
        if (error) return { ok: false, error: friendlyAuthError(error) }
        // With email confirmation on, there's no session until the link is opened.
        // Supabase returns a user without identities when the email is already registered.
        if (data.user && data.user.identities && data.user.identities.length === 0) return { ok: false, error: friendlyAuthError({ message: 'already registered' }) }
        return { ok: true, needsConfirmation: !data.session }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  async function signIn(email: string, password: string): Promise<ActionResult> {
    try {
      return await withClient(async (c) => {
        const { error } = await c.auth.signInWithPassword({ email: email.trim(), password })
        // Success reloads the app through onAuthStateChange.
        return error ? { ok: false, error: friendlyAuthError(error) } : { ok: true }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  async function signInWithGoogle(): Promise<ActionResult> {
    try {
      return await withClient(async (c) => {
        const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect('/auth/callback') } })
        return error ? { ok: false, error: friendlyAuthError(error) } : { ok: true }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  async function resendConfirmation(email: string): Promise<ActionResult> {
    try {
      return await withClient(async (c) => {
        const { error } = await c.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirect('/auth/callback') } })
        return error ? { ok: false, error: friendlyAuthError(error) } : { ok: true }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  async function sendPasswordReset(email: string): Promise<ActionResult> {
    try {
      return await withClient(async (c) => {
        const { error } = await c.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect('/auth/reset') })
        return error ? { ok: false, error: friendlyAuthError(error) } : { ok: true }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  async function updatePassword(password: string): Promise<ActionResult> {
    try {
      return await withClient(async (c) => {
        const { error } = await c.auth.updateUser({ password })
        if (error) return { ok: false, error: friendlyAuthError(error) }
        recovery.value = false
        return { ok: true }
      })
    } catch (error) {
      return { ok: false, error: friendlyAuthError(error as Error) }
    }
  }

  /** Sends pending changes first (if online), then signs out and reloads at the sign-in page. */
  async function signOut(): Promise<void> {
    const sync = useSyncStore()
    try {
      await Promise.race([sync.flushAll(), new Promise((r) => setTimeout(r, 4000))])
    } catch {
      // Pending changes stay on this device for this account and sync at the next sign-in.
    }
    // Private photos already in the cloud don't stay on a signed-out device (unless you chose to keep them here).
    if (user.value) await within(import('./photos').then((m) => m.dropCachedPhotos(user.value!.id)).catch(() => undefined), 4000, undefined)
    await sync.deactivate()
    if (client) await within(client.auth.signOut({ scope: 'local' }).catch(() => null), 4000, null)
    // Signing out must work offline too: no session may stay on this device.
    localStorage.removeItem(AUTH_STORAGE_KEY)
    reloadAs(null, '/auth/login')
  }

  return {
    configured,
    ready,
    mode,
    user,
    session,
    provider,
    displayName,
    recovery,
    previewChosen,
    choosePreview,
    needsSetup,
    setupError,
    storageError,
    unverified,
    notice,
    init,
    whenReady: () => init(),
    checkSetup,
    signUp,
    signIn,
    signInWithGoogle,
    resendConfirmation,
    sendPasswordReset,
    updatePassword,
    signOut,
    client: () => client,
  }
})
