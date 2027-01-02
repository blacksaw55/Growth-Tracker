/**
 * Cloud sync for one store.
 *
 *   working copy  the store's state (also saved locally per account, so
 *                 nothing typed is lost on refresh or offline)
 *   base          the rows the server last confirmed (cached per account)
 *
 * Push: encode the working copy, compare with `base`, send only changed
 * rows (version-checked, all-or-nothing). Pull: fetch rows changed since a
 * cursor and merge them in.
 *
 *   pending       the rows (or deletions) this device changed that the
 *                 server hasn't confirmed yet — an account-specific queue,
 *                 saved as you edit (and when the page is hidden).
 *
 * On start, the state is rebuilt from `base` + `pending`, never inferred
 * from the local copy alone: a local copy that missed a server update (or
 * wasn't saved before the page closed) can then never be mistaken for a
 * deletion or an edit. Stage 4.1 audit fix.
 *
 * Merge rules (per row, three-way: base / this device / server):
 *   • Unchanged here → take the server's row (including deletions).
 *   • Changed here and on the server → field by field: a field changed only
 *     on the server takes the server's value; a field changed here keeps
 *     this device's value (it is then pushed).
 *   • Deleted on one side, edited on the other → the edit wins, so nothing
 *     anyone typed silently disappears.
 *   • Different rows (e.g. two water entries) never conflict.
 * Out-of-order or stale responses are ignored by version.
 */
import { OPTIONAL_TABLES, recordKey, sameRow, sameValue, type CloudRecord, type MapperContext, type Row, type RowsByTable, type ServerRow, type StoreMapper, type SyncTable } from './rows'
import { recordId } from './uuid'
import { classifyError, SyncError, type SyncChange, type SyncTransport } from './transport'

export type CloudSyncStatus = 'idle' | 'syncing' | 'pending' | 'offline' | 'error'

export interface CloudSyncSnapshot {
  status: CloudSyncStatus
  lastSyncedAt: string | null
  error: string | null
  pendingChanges: number
  /** The server's data was really read since this page opened (`lastSyncedAt` may be remembered, or a push with nothing to send). */
  pulled: boolean
}

/** A change this device made that the server hasn't confirmed: the row to write, or `null` = delete. */
export interface PendingEntry {
  table: SyncTable
  clientId: string
  row: Row | null
}

export interface CloudCache {
  /** `tables`: what the server offered at the last pull (missing in caches from before Stage 5). */
  load(): { cursor: string | null; rows: ServerRow[]; tables?: SyncTable[] } | null
  save(value: { cursor: string | null; rows: ServerRow[]; tables?: SyncTable[] }): void
  /** `null` = no queue saved yet (e.g. data from Stage 4.0). */
  loadPending(): PendingEntry[] | null
  savePending(entries: PendingEntry[]): void
  clear(): void
}

export interface CloudSyncOptions<S> {
  /** With a copy on this device, `start` waits at most this long for the server; syncing continues in the background. */
  startWaitMs?: number
  store: string
  mapper: StoreMapper<S>
  ctx: MapperContext
  transport: SyncTransport
  cache: CloudCache
  getState: () => S
  applyState: (state: S) => void
  onStatus?: (snapshot: CloudSyncSnapshot) => void
  /**
   * A unique rule rejected a row this device created (e.g. two devices
   * logged a weigh-in for the same date). The store changes its state so the
   * rows fit — without losing what was entered — and returns true.
   */
  resolveUnique?: (constraint: string | null, isSynced: (table: SyncTable, clientId: string) => boolean) => boolean
  debounceMs?: number
  now?: () => Date
}

/** Pulls overlap by this much, so a write committed just before the cursor is never missed. */
const PULL_OVERLAP_MS = 2 * 60 * 1000
const MAX_BATCH = 500
const MAX_CONFLICT_ROUNDS = 5
/** How long `start` waits when `startWaitMs` isn't given (the app gives its own, much shorter, budget). */
const START_WAIT_MS = 3000
const RETRY_DELAYS_MS = [2000, 5000, 15000, 30000, 60000]

const isDead = (row: Row | undefined | null): boolean => !row || (row.deleted_at !== null && row.deleted_at !== undefined)

function clientIdOf(table: SyncTable, row: Row): string {
  return table === 'profiles' ? 'me' : String(row.client_id)
}

export function createCloudSync<S>(options: CloudSyncOptions<S>) {
  const { mapper, ctx, transport, cache } = options
  const now = options.now ?? (() => new Date())
  const base = new Map<string, { table: SyncTable; row: ServerRow }>()
  let cursor: string | null = null
  /** Tables the server has. An optional one it doesn't know yet is kept here and sent once it exists. */
  let serverTables = new Set<SyncTable>(mapper.tables)
  let chain: Promise<unknown> = Promise.resolve()
  let pushTimer: ReturnType<typeof setTimeout> | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let retryIndex = 0
  let stopped = false
  let pendingTimer: ReturnType<typeof setTimeout> | null = null
  /** Last saved queue (JSON), to skip identical writes. */
  let savedPending = ''
  let storageProblem: string | null = null
  const snapshot: CloudSyncSnapshot = { status: 'idle', lastSyncedAt: null, error: null, pendingChanges: 0, pulled: false }

  function report(patch: Partial<CloudSyncSnapshot>): void {
    Object.assign(snapshot, patch)
    options.onStatus?.({ ...snapshot })
  }

  /** Runs sync steps one at a time (a pull and a push never overlap). */
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = chain.then(task, task)
    chain = next.catch(() => undefined)
    return next
  }

  // ── Records ────────────────────────────────────────────────────────────
  function localRecords(): Map<string, CloudRecord> {
    const map = new Map<string, CloudRecord>()
    // Plain data: encoded rows can hold objects of the live (reactive) state,
    // which must never leak into a decoded state (it couldn't be cloned or saved).
    const plain = JSON.parse(JSON.stringify(mapper.encode(options.getState(), ctx))) as CloudRecord[]
    for (const record of plain) map.set(recordKey(record.table, record.clientId), record)
    return map
  }

  function decodeRows(rows: Iterable<{ table: SyncTable; row: Row }>): S {
    const byTable: RowsByTable = {}
    for (const { table, row } of rows) if (!isDead(row)) (byTable[table] ??= []).push(row)
    return mapper.decode(byTable, ctx)
  }

  /** `recordQueue` false while the store still holds defaults (first load), so they're never queued as changes. */
  function persistBase(recordQueue = true): void {
    try {
      cache.save({ cursor, rows: [...base.values()].map(({ table, row }) => ({ ...row, __table: table }) as ServerRow), tables: [...serverTables] })
    } catch {
      // Storage full: the cache is only an optimisation; the next start does a full pull.
    }
    // The queue is written after the base: if the page closes in between, the
    // queue still holds the (already confirmed) rows, which then simply match.
    if (recordQueue) recordPending()
  }

  /**
   * Saves what this device changed but the server hasn't confirmed. Runs
   * shortly after every change (and on page hide), so a refresh can rebuild
   * exactly: confirmed rows + these changes.
   */
  function recordPending(): number {
    const list = changes(true)
    const entries: PendingEntry[] = list.map((c) => ({
      table: c.table,
      clientId: c.table === 'profiles' ? 'me' : String(c.row.client_id),
      row: c.row.deleted_at ? null : c.row,
    }))
    const json = JSON.stringify(entries)
    if (json !== savedPending) {
      try {
        cache.savePending(entries)
        savedPending = json
        storageProblem = null
      } catch {
        storageProblem = 'This device’s storage is full, so unsent changes may not survive a refresh. Stay online until “Synced”, or free up space.'
      }
    }
    return list.length
  }

  /**
   * The state to start from when this device has a cache: confirmed server
   * rows, then this device's unconfirmed changes on top. A Stage 4.0 cache
   * without a saved queue falls back to the local copy, but only for
   * additions — anything missing locally is restored, not deleted.
   */
  function rebuildFromCache(pending: PendingEntry[] | null): S {
    const working = new Map<string, { table: SyncTable; row: Row }>()
    for (const [key, { table, row }] of base) if (!isDead(row)) working.set(key, { table, row })
    if (pending) {
      for (const p of pending) {
        const key = recordKey(p.table, p.clientId)
        if (p.row === null) working.delete(key)
        else working.set(key, { table: p.table, row: p.row })
      }
    } else {
      for (const [key, record] of localRecords()) {
        const known = base.get(key)?.row
        if (!known) working.set(key, { table: record.table, row: record.row })
      }
    }
    return decodeRows(working.values())
  }

  function loadBase(): boolean {
    const cached = cache.load()
    if (!cached) return false
    cursor = cached.cursor
    serverTables = new Set(cached.tables ?? mapper.tables.filter((t) => !OPTIONAL_TABLES.includes(t)))
    // The cursor is the server's time at the last successful pull.
    report({ lastSyncedAt: cursor })
    for (const row of cached.rows) {
      const table = (row as Row).__table as SyncTable
      const { __table: _t, ...clean } = row as Row
      void _t
      base.set(recordKey(table, clientIdOf(table, clean)), { table, row: clean as ServerRow })
    }
    return true
  }

  function setBase(table: SyncTable, row: ServerRow | null, key: string): void {
    if (row) base.set(key, { table, row })
    else base.delete(key)
  }

  /** `waiting`: also rows for tables this server doesn't have yet. They can't be sent, but must be kept and shown as unsent. */
  function changes(waiting = false): SyncChange[] {
    const local = localRecords()
    const out: SyncChange[] = []
    for (const [key, record] of local) {
      if (!waiting && !serverTables.has(record.table)) continue
      const known = base.get(key)?.row
      if (known && !isDead(known) && sameRow(record.row, known)) continue
      out.push({ table: record.table, id: recordId(ctx.userId, record.table, record.clientId), base_version: known ? Number(known.version) : null, row: record.row })
    }
    for (const [key, { table, row }] of base) {
      if (local.has(key) || isDead(row) || table === 'profiles') continue
      out.push({ table, id: String(row.id), base_version: Number(row.version), row: { client_id: row.client_id, deleted_at: now().toISOString() } })
    }
    return out
  }

  /**
   * Three-way merge of one record. `previous` = what the server had before,
   * `local` = this device's row (undefined = absent here), `remote` = the
   * server's row now. Returns the row this device should hold (undefined = absent).
   */
  function mergeOne(table: SyncTable, previous: Row | undefined, local: Row | undefined, remote: Row | undefined): Row | undefined {
    const remoteDead = isDead(remote)
    if (!local) {
      if (isDead(previous)) return remoteDead ? undefined : remote
      if (remoteDead) return undefined
      // Deleted here, edited elsewhere: the edit wins.
      return Number(remote?.version) !== Number(previous?.version) ? remote : undefined
    }
    // Both devices created it; this one only by default: the other's row stands.
    if (isDead(previous) && !remoteDead && mapper.isAutomatic?.(table, local)) return remote
    const unchangedHere = !isDead(previous) && sameRow(local, previous as Row)
    if (unchangedHere) return remoteDead ? undefined : remote
    // Changed here: an edit beats a deletion elsewhere.
    if (remoteDead) return { ...local, deleted_at: null }
    const merged: Row = { ...remote }
    for (const key of Object.keys(local)) {
      const changedHere = isDead(previous) || !sameValue(local[key], (previous as Row)[key])
      merged[key] = changedHere ? local[key] : (remote as Row)[key]
    }
    return merged
  }

  /** Applies merged state; a failure is reported (never a silent "Synced"). */
  function applyMerged(state: S): void {
    try {
      options.applyState(state)
    } catch (error) {
      throw new SyncError('rejected', `Couldn’t apply changes from your other devices (${error instanceof Error ? error.message : String(error)}). Nothing was lost; reload to retry.`)
    }
  }

  /** Merges server rows into the working copy and the base. Returns true when the state changed. */
  function mergeRemote(rows: { table: SyncTable; row: ServerRow | null; key: string }[]): boolean {
    const local = localRecords()
    const working = new Map<string, { table: SyncTable; row: Row }>()
    for (const [key, r] of local) working.set(key, { table: r.table, row: r.row })
    let changed = false
    for (const { table, row, key } of rows) {
      const previous = base.get(key)?.row
      // Stale or out-of-order: we already have this version (or newer).
      if (row && previous && Number(row.version) < Number(previous.version)) continue
      if (row && previous && Number(row.version) === Number(previous.version) && sameValue(row.deleted_at ?? null, previous.deleted_at ?? null)) continue
      const before = working.get(key)?.row
      const next = mergeOne(table, previous, before, row ?? undefined)
      setBase(table, row, key)
      if (next === undefined) {
        if (before !== undefined) {
          working.delete(key)
          changed = true
        }
      } else if (!before || !sameRow(before, next)) {
        working.set(key, { table, row: next })
        changed = true
      }
    }
    if (changed) applyMerged(decodeRows(working.values()))
    return changed
  }

  // ── Pull ───────────────────────────────────────────────────────────────
  /** `replace`: take the server's rows as they are (first load on this device), no merging. */
  async function pullNow(full = false, replace = false): Promise<void> {
    const since = full || !cursor ? null : new Date(Date.parse(cursor) - PULL_OVERLAP_MS).toISOString()
    let result = await transport.pull(since, mapper.tables)
    const offered = new Set(mapper.tables.filter((t) => t in result.tables))
    // A table that is new on the server: rows older than the cursor were never read.
    if (since && [...offered].some((t) => !serverTables.has(t))) result = await transport.pull(null, mapper.tables)
    serverTables = offered
    const rows: { table: SyncTable; row: ServerRow; key: string }[] = []
    for (const table of mapper.tables) {
      for (const row of result.tables[table] ?? []) rows.push({ table, row, key: recordKey(table, clientIdOf(table, row)) })
    }
    if (replace) {
      for (const { table, row, key } of rows) {
        const previous = base.get(key)?.row
        if (!previous || Number(row.version) >= Number(previous.version)) setBase(table, row, key)
      }
    } else {
      mergeRemote(rows)
    }
    cursor = result.server_time
    persistBase(!replace)
    report({ pulled: true })
  }

  // ── Push ───────────────────────────────────────────────────────────────
  async function pushNow(): Promise<number> {
    for (let round = 0; round < MAX_CONFLICT_ROUNDS; round++) {
      const pending = changes()
      report({ pendingChanges: pending.length })
      if (!pending.length) return changes(true).length
      let conflicted = false
      for (let i = 0; i < pending.length; i += MAX_BATCH) {
        const batch = pending.slice(i, i + MAX_BATCH)
        let result
        try {
          result = await transport.push(batch)
        } catch (error) {
          const e = classifyError(error)
          if (e.kind === 'unique' && options.resolveUnique) {
            // Bring in the other device's row first, then let the store make room.
            await pullNow()
            const isSynced = (table: SyncTable, clientId: string) => {
              const row = base.get(recordKey(table, clientId))?.row
              return !!row && !isDead(row)
            }
            if (options.resolveUnique(e.constraint, isSynced)) {
              conflicted = true
              break
            }
          }
          throw e
        }
        for (const { table, row } of result.applied) setBase(table, row, recordKey(table, clientIdOf(table, row)))
        if (result.conflicts.length) {
          conflicted = true
          mergeRemote(
            result.conflicts.map(({ table, id, row }) => {
              const sent = batch.find((c) => c.table === table && c.id === id)
              const clientId = row ? clientIdOf(table, row) : String(sent?.row.client_id ?? 'me')
              return { table, row, key: recordKey(table, clientId) }
            }),
          )
          break
        }
      }
      persistBase()
      if (!conflicted) {
        const left = changes(true).length
        report({ pendingChanges: left })
        return left
      }
    }
    throw new SyncError('server', 'Changes kept conflicting with another device. They are kept here and will be retried.')
  }

  // ── Scheduling & status ────────────────────────────────────────────────
  function scheduleRetry(): void {
    if (stopped || retryTimer) return
    const delay = RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)] as number
    retryIndex += 1
    retryTimer = setTimeout(() => {
      retryTimer = null
      void sync()
    }, delay)
    // In Node (tests) a pending retry must not keep the process alive; browsers ignore this.
    ;(retryTimer as unknown as { unref?: () => void }).unref?.()
  }

  /** Saves the queue without letting a storage problem hide the real error. */
  function tryRecordPending(): void {
    try {
      recordPending()
    } catch {
      // reported through storageProblem
    }
  }

  function fail(error: unknown): void {
    tryRecordPending()
    const e = classifyError(error)
    const pendingChanges = safePendingCount()
    if (e.kind === 'offline') report({ status: 'offline', error: null, pendingChanges })
    else report({ status: e.kind === 'auth' ? 'error' : 'error', error: e.kind === 'auth' ? 'Your session expired. Sign in again to sync — changes are kept on this device.' : e.message, pendingChanges })
    if (e.kind !== 'auth' && e.kind !== 'rejected') scheduleRetry()
  }

  /** Reports the outcome of a sync step — never "idle" (Synced) while anything is unsent or unsaved. */
  function finish(left: number): void {
    retryIndex = 0
    if (storageProblem) report({ status: 'error', error: storageProblem, pendingChanges: left, lastSyncedAt: now().toISOString() })
    else report({ status: left ? 'pending' : 'idle', error: null, lastSyncedAt: now().toISOString(), pendingChanges: left })
  }

  function safePendingCount(): number {
    try {
      return changes(true).length
    } catch {
      return snapshot.pendingChanges
    }
  }

  /** Pull, then push what's pending. */
  function sync(): Promise<void> {
    return serial(async () => {
      if (stopped) return
      // The queue is saved before any network call, so a failure can't lose an edit.
      tryRecordPending()
      report({ status: 'syncing' })
      try {
        await pullNow()
        const left = await pushNow()
        finish(left)
      } catch (error) {
        fail(error)
      }
    })
  }

  function pushSoon(): void {
    if (stopped) return
    report({ status: snapshot.status === 'offline' ? 'offline' : 'pending', pendingChanges: snapshot.pendingChanges || 1 })
    // Save the pending queue soon (before the push, and before the local copy's own save).
    if (!pendingTimer) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null
        try {
          report({ pendingChanges: recordPending() })
        } catch {
          // The push below reports any problem.
        }
      }, 150)
    }
    if (pushTimer) clearTimeout(pushTimer)
    pushTimer = setTimeout(() => {
      pushTimer = null
      void serial(async () => {
        if (stopped) return
        report({ status: 'syncing' })
        try {
          const left = await pushNow()
          finish(left)
        } catch (error) {
          fail(error)
        }
      })
    }, options.debounceMs ?? 400)
  }

  return {
    /**
     * Connects the store. With no local copy for this account (first time on
     * this device), the state is replaced by the server's data — and if the
     * server can't be reached, this throws instead of showing empty defaults.
     */
    start(hasLocalCopy: boolean): Promise<void> {
      let usable: () => void = () => undefined
      const localReady = new Promise<void>((resolve) => (usable = resolve))
      const connected = serial(async () => {
        const cached = loadBase()
        report({ status: 'syncing' })
        if (!hasLocalCopy && !cached) {
          try {
            await pullNow(true, true)
          } catch (error) {
            const e = classifyError(error)
            report({ status: e.kind === 'offline' ? 'offline' : 'error', error: e.message })
            throw e
          }
          // This device holds exactly what the server has (nothing is pending).
          options.applyState(decodeRows(base.values()))
          recordPending()
          report({ status: 'idle', lastSyncedAt: now().toISOString(), error: null, pendingChanges: 0 })
          return
        }
        if (cached) {
          // Confirmed rows + this device's own unconfirmed changes (never the stale local copy).
          options.applyState(rebuildFromCache(cache.loadPending() ?? (hasLocalCopy ? null : [])))
          const timer = setTimeout(usable, options.startWaitMs ?? START_WAIT_MS)
          ;(timer as unknown as { unref?: () => void }).unref?.()
        }
        try {
          await pullNow(!cached)
          const left = await pushNow()
          finish(left)
        } catch (error) {
          fail(error)
        }
      })
      connected.catch(() => undefined)
      return Promise.race([connected, localReady])
    },
    /** Saves the pending queue now (page hide / before export). */
    savePendingNow: () => {
      if (pendingTimer) clearTimeout(pendingTimer)
      pendingTimer = null
      try {
        return recordPending()
      } catch {
        return snapshot.pendingChanges
      }
    },
    /** Call after every local change (debounced). */
    pushSoon,
    /** Pull + push now (Realtime notice, reconnect, "Sync now"). */
    sync,
    pull: (): Promise<void> =>
      serial(async () => {
        try {
          await pullNow()
          report({ status: snapshot.pendingChanges ? 'pending' : 'idle', lastSyncedAt: now().toISOString(), error: null })
        } catch (error) {
          fail(error)
        }
      }),
    status: (): CloudSyncSnapshot => ({ ...snapshot }),
    pendingCount: safePendingCount,
    /** Server-confirmed live rows (used to verify imports). */
    serverRows: () => [...base.values()].filter(({ row }) => !isDead(row)),
    stop(): void {
      stopped = true
      if (pushTimer) clearTimeout(pushTimer)
      if (retryTimer) clearTimeout(retryTimer)
      if (pendingTimer) clearTimeout(pendingTimer)
    },
    /** Waits for queued sync steps (tests and sign-out). */
    flush: async (): Promise<void> => {
      if (pushTimer) {
        clearTimeout(pushTimer)
        pushTimer = null
        await serial(async () => {
          try {
            const left = await pushNow()
            finish(left)
          } catch (error) {
            fail(error)
          }
        })
      }
      await chain
    },
  }
}

export type CloudSync = ReturnType<typeof createCloudSync>
