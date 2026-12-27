import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import type { CloudSync, CloudSyncOptions, CloudSyncSnapshot, PendingEntry } from '@/services/cloud/engine'
import type { StoreKey } from '@/services/cloud/mappers'
import type { SyncTable } from '@/services/cloud/rows'
import type { AppSupabaseClient } from '@/services/cloud/supabase'
import type { SyncTransport } from '@/services/cloud/transport'
import { accountNamespace, KEY_PREFIX } from '@/services/persistence'

/** The sync code is loaded only when signed in (Preview mode never downloads it). */
const loadCloud = () =>
  Promise.all([import('@/services/cloud/engine'), import('@/services/cloud/mappers'), import('@/services/cloud/rows'), import('@/services/cloud/supabaseTransport')]).then(
    ([engine, mappers, rows, transport]) => ({ ...engine, ...mappers, ...rows, ...transport }),
  )

export type OverallSyncStatus = 'preview' | 'synced' | 'saving' | 'pending' | 'offline' | 'error'

/** A clear message when an account's data can't be loaded the first time on this device. */
export function cloudLoadError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return /fetch|network|offline/i.test(message)
    ? 'Can’t load your account’s data — you appear to be offline. Nothing was changed; reconnect and reload.'
    : `Can’t load your account’s data (${message}). Nothing was changed; reload to try again.`
}

/** The server rows each store last confirmed, cached per account so a refresh pulls only what changed. */
function localCache(userId: string, store: string) {
  const key = `${KEY_PREFIX}${accountNamespace(userId)}cloud:${store}`
  const pendingKey = `${key}:pending`
  const read = <T>(k: string): T | null => {
    try {
      const raw = localStorage.getItem(k)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }
  return {
    load: () => read<{ cursor: string | null; rows: never[] }>(key),
    save: (value: unknown) => localStorage.setItem(key, JSON.stringify(value)),
    loadPending: () => read<PendingEntry[]>(pendingKey),
    savePending: (entries: PendingEntry[]) => localStorage.setItem(pendingKey, JSON.stringify(entries)),
    clear: () => {
      localStorage.removeItem(key)
      localStorage.removeItem(pendingKey)
    },
  }
}

/**
 * Cloud sync for the signed-in account: one engine per store, the combined
 * status shown in the top bar, Realtime notices from the user's other
 * devices, and catch-up on reconnect. In Preview mode it does nothing.
 */
export const useSyncStore = defineStore('sync', () => {
  const mode = ref<'preview' | 'account'>('preview')
  /** True until the account's first-time choice (import / fresh) is made: nothing may sync before that. */
  const setupPending = ref(false)
  /** Set when an account's data couldn't be loaded on this device: no page may show defaults instead. */
  const loadError = ref<string | null>(null)
  const userId = ref<string | null>(null)
  const statuses = reactive<Partial<Record<StoreKey, CloudSyncSnapshot>>>({})
  const engines = new Map<StoreKey, CloudSync>()
  const pullTimers = new Map<StoreKey, ReturnType<typeof setTimeout>>()
  let transport: SyncTransport | null = null
  let client: AppSupabaseClient | null = null
  let channel: ReturnType<AppSupabaseClient['channel']> | null = null
  let lastWake = 0

  function requestPull(store: StoreKey): void {
    const existing = pullTimers.get(store)
    if (existing) clearTimeout(existing)
    pullTimers.set(
      store,
      setTimeout(() => {
        pullTimers.delete(store)
        void engines.get(store)?.pull()
      }, 500),
    )
  }

  function syncNow(): Promise<void> {
    return Promise.all([...engines.values()].map((e) => e.sync())).then(() => undefined)
  }

  /** Catch up when the device comes back online or the tab becomes visible again. */
  function onWake(): void {
    if (Date.now() - lastWake < 15_000) return
    lastWake = Date.now()
    void syncNow()
  }

  async function subscribeRealtime(uid: string): Promise<void> {
    if (!client || channel) return
    const { MAPPERS, SYNC_TABLES } = await loadCloud()
    /** Which store owns each table (Realtime notices are routed by table). */
    const STORE_OF_TABLE = new Map<SyncTable, StoreKey>(
      (Object.entries(MAPPERS) as [StoreKey, { tables: readonly SyncTable[] }][]).flatMap(([key, mapper]) => mapper.tables.map((t) => [t, key] as const)),
    )
    channel = client.channel(`mgt-sync-${uid}`)
    for (const table of SYNC_TABLES) {
      channel.on(
        'postgres_changes' as never,
        { event: '*', schema: 'public', table, filter: table === 'profiles' ? `id=eq.${uid}` : `user_id=eq.${uid}` },
        () => {
          const store = STORE_OF_TABLE.get(table)
          if (store) requestPull(store)
        },
      )
    }
    // SUBSCRIBED only means the channel is joined. The server starts listening to
    // the database a moment later and then sends this notice (also after every
    // reconnect); a change made in between is never announced, so catch up here.
    channel.on('system' as never, {}, (message: { status?: string }) => {
      if (message.status === 'ok') void syncNow()
    })
    let wasDown = false
    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        // Missed notices while disconnected are caught up with a pull.
        if (wasDown) void syncNow()
        wasDown = false
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        wasDown = true
      }
    })
  }

  /** Switches to the account: called once at start-up, before any store loads. */
  function activate(uid: string, supabase: AppSupabaseClient, customTransport?: SyncTransport): void {
    mode.value = 'account'
    userId.value = uid
    // Nothing syncs until the account's state is confirmed (see auth.checkSetup).
    setupPending.value = true
    client = supabase
    transport = customTransport ?? null
    void subscribeRealtime(uid)
    window.addEventListener('online', onWake)
    // Save every store's unsent changes when the page is hidden or closed.
    window.addEventListener('pagehide', savePendingAll)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') savePendingAll()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onWake()
    })
  }

  /**
   * Connects a store to the cloud. Returns null in Preview mode. Throws when
   * this is the first load of the account on this device and the server
   * can't be reached (the store must not show empty defaults instead).
   */
  async function connect<S>(
    store: StoreKey,
    options: {
      getState: () => S
      applyState: (state: S) => void
      hasLocalCopy: boolean
      resolveUnique?: CloudSyncOptions<S>['resolveUnique']
    },
  ): Promise<CloudSync | null> {
    if (mode.value !== 'account' || !userId.value || !client) return null
    if (setupPending.value) {
      loadError.value = 'Account set-up isn’t finished — choose how to start on the welcome page first.'
      throw new Error(loadError.value)
    }
    const { createCloudSync, MAPPERS, mapperContext, createSupabaseTransport } = await loadCloud()
    transport ??= createSupabaseTransport(client)
    const engine = createCloudSync<S>({
      store,
      mapper: MAPPERS[store] as never,
      ctx: mapperContext(userId.value),
      transport,
      cache: localCache(userId.value, store),
      getState: options.getState,
      applyState: options.applyState,
      resolveUnique: options.resolveUnique,
      onStatus: (snapshot) => (statuses[store] = snapshot),
    })
    engines.set(store, engine)
    try {
      await engine.start(options.hasLocalCopy)
    } catch (error) {
      loadError.value = cloudLoadError(error)
      throw error
    }
    return engine
  }

  const overall = computed<OverallSyncStatus>(() => {
    if (mode.value === 'preview') return 'preview'
    const list = Object.values(statuses) as CloudSyncSnapshot[]
    if (list.some((s) => s.status === 'error')) return 'error'
    if (list.some((s) => s.status === 'offline')) return 'offline'
    if (list.some((s) => s.status === 'syncing')) return 'saving'
    if (list.some((s) => s.status === 'pending' || s.pendingChanges > 0)) return 'pending'
    return 'synced'
  })
  const pendingChanges = computed(() => (Object.values(statuses) as CloudSyncSnapshot[]).reduce((sum, s) => sum + s.pendingChanges, 0))
  const lastError = computed(() => (Object.values(statuses) as CloudSyncSnapshot[]).map((s) => s.error).find(Boolean) ?? null)
  /** Last time every store finished a successful sync. */
  const lastSyncedAt = computed(() => {
    const list = Object.values(statuses) as CloudSyncSnapshot[]
    if (!list.length || list.some((s) => !s.lastSyncedAt)) return null
    return list.map((s) => s.lastSyncedAt as string).sort()[0] ?? null
  })

  function savePendingAll(): void {
    for (const e of engines.values()) e.savePendingNow()
  }

  /** Sends everything pending before signing out. */
  async function flushAll(): Promise<void> {
    await Promise.all([...engines.values()].map((e) => e.flush()))
  }

  async function deactivate(): Promise<void> {
    for (const e of engines.values()) e.stop()
    engines.clear()
    if (channel && client) await client.removeChannel(channel)
    channel = null
    window.removeEventListener('online', onWake)
    window.removeEventListener('pagehide', savePendingAll)
  }

  return { mode, setupPending, loadError, userId, statuses, overall, pendingChanges, lastError, lastSyncedAt, activate, connect, syncNow, flushAll, savePendingAll, deactivate }
})
