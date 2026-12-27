/**
 * First sign-in on an account: seeding defaults, or importing the data this
 * device holds from Preview mode — safely.
 *
 *   • Nothing is written until the user chooses (never automatic).
 *   • Every record keeps its relationships: database ids are derived from
 *     (user, table, the app's own id), so a retry writes the same rows and
 *     can never duplicate anything.
 *   • Rows already in the account are kept (cloud wins for the same record);
 *     only missing ones are added.
 *   • After writing, every imported row is read back and compared with the
 *     source. Only then is the account marked as initialised.
 *   • The Preview data on this device is never changed or deleted.
 */
import type { DailyLogMap } from '@/types/dashboard'
import type { FitnessState } from '@/types/fitness'
import type { JourneyState } from '@/types/journey'
import type { LearningState } from '@/types/learning'
import type { NutritionState } from '@/types/nutrition'
import type { Preferences } from '@/types/preferences'
import type { WeightState } from '@/types/weight'
import { MAPPERS, type StoreKey } from './mappers'
import { mapperContext, OPTIONAL_TABLES, recordKey, sameRow, sameValue, type CloudRecord, type Row, type ServerRow, type SyncTable } from './rows'
import { classifyError, type SyncChange, type SyncTransport } from './transport'
import { recordId } from './uuid'

export interface TrackerData {
  preferences: Preferences
  learning: LearningState
  'daily-log': DailyLogMap
  fitness: FitnessState
  nutrition: NutritionState
  weight: WeightState
  journey: JourneyState
}

export const STORE_KEYS: StoreKey[] = ['preferences', 'learning', 'daily-log', 'fitness', 'nutrition', 'weight', 'journey']

export interface DataSummary {
  challengeStart: string | null
  topicsCompleted: number
  customTopics: number
  studySessions: number
  studyMinutes: number
  workouts: number
  nutritionDays: number
  waterEntries: number
  notes: number
  weighIns: number
  personalRecords: number
  customFoods: number
  checklistDays: number
}

export function summarize(data: Partial<TrackerData>): DataSummary {
  const days = Object.values(data.nutrition?.days ?? {})
  return {
    challengeStart: data.preferences?.challengeStartDate ?? null,
    topicsCompleted: data.learning?.topics.filter((t) => t.completedAt).length ?? 0,
    customTopics: data.learning?.topics.filter((t) => t.isCustom).length ?? 0,
    studySessions: data.learning?.sessions.length ?? 0,
    studyMinutes: Math.round((data.learning?.sessions.reduce((sum, s) => sum + s.durationSeconds, 0) ?? 0) / 60),
    workouts: data.fitness?.sessions.filter((s) => s.status === 'completed').length ?? 0,
    nutritionDays: days.filter((d) => Object.keys(d.logs).length || d.extras.length).length,
    waterEntries: days.reduce((sum, d) => sum + (d.water?.length ?? 0), 0),
    notes: days.reduce((sum, d) => sum + Object.keys(d.mealNotes ?? {}).length + (d.notes?.digestion ? 1 : 0) + (d.notes?.availability ? 1 : 0), 0),
    weighIns: data.weight?.entries.length ?? 0,
    personalRecords: Object.values(data.journey ?? {}).reduce((sum, list) => sum + list.length, 0),
    customFoods: data.nutrition?.customFoods.length ?? 0,
    checklistDays: Object.keys(data['daily-log'] ?? {}).length,
  }
}

/** True when the summary shows anything the user created or logged. */
export function hasProgress(s: DataSummary): boolean {
  return (
    s.topicsCompleted + s.customTopics + s.studySessions + s.workouts + s.nutritionDays + s.waterEntries + s.notes + s.weighIns + s.personalRecords + s.customFoods + s.checklistDays > 0
  )
}

/** A complete JSON backup, for download before an import and from Settings. */
export function backupFile(data: Partial<TrackerData>, label: string): { name: string; contents: string } {
  const stamp = new Date().toISOString().slice(0, 10)
  return {
    name: `my-growth-tracker-${label}-${stamp}.json`,
    contents: JSON.stringify({ app: 'my-growth-tracker', exportedAt: new Date().toISOString(), format: 1, data }, null, 2),
  }
}

export function downloadFile(file: { name: string; contents: string }): void {
  const url = URL.createObjectURL(new Blob([file.contents], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export interface ImportProgress {
  step: 'reading' | 'writing' | 'verifying' | 'done'
  written: number
  total: number
}

export interface ImportResult {
  added: number
  keptFromCloud: number
  /** Records that existed in both places and were combined field by field. */
  merged: number
  verified: number
  /** Plain-language notes about genuine conflicts and how each was resolved. */
  notes: string[]
}

/**
 * Writes `data` into the account. `includeProfile`: also write the settings
 * (first-time setup). Otherwise the account's settings are kept.
 * Safe to retry after any failure.
 */
export async function writeIntoAccount(
  transport: SyncTransport,
  userId: string,
  data: TrackerData,
  options: {
    includeProfile: boolean
    source: 'defaults' | 'device_import'
    /**
     * For a record that exists in both places: 'cloud' keeps the account's
     * version; 'newer' takes this device's version when it was edited more
     * recently, or when the account only has the untouched default.
     */
    overlap?: 'cloud' | 'newer'
    onProgress?: (p: ImportProgress) => void
  },
  attempt = 0,
): Promise<ImportResult> {
  const ctx = mapperContext(userId)
  options.onProgress?.({ step: 'reading', written: 0, total: 0 })
  const offered = new Set<string>()
  const server = await readAll(transport, offered)
  const accountSource = (server.get(recordKey('profiles', 'me'))?.data_source as string | null) ?? null

  const records: CloudRecord[] = JSON.parse(
    JSON.stringify(STORE_KEYS.flatMap((key) => (MAPPERS[key] as { encode: (s: unknown, c: typeof ctx) => CloudRecord[] }).encode(data[key], ctx))),
  ) as CloudRecord[]
  const changes: SyncChange[] = []
  const notes: string[] = []
  let keptFromCloud = 0
  let merged = 0
  const live = (row: ServerRow | undefined) => !!row && (row.deleted_at === null || row.deleted_at === undefined)
  /** Updates of account rows for natural-key clashes (several device records can fold into one). */
  const pendingUpdates = new Map<string, { table: SyncTable; row: ServerRow; patch: Row }>()
  const update = (table: SyncTable, row: ServerRow, patch: Row) => {
    const key = recordKey(table, String(row.client_id))
    const entry = pendingUpdates.get(key) ?? { table, row, patch: {} }
    Object.assign(entry.patch, patch)
    pendingUpdates.set(key, entry)
  }

  // Natural keys the account already uses, for clashes between different records.
  const cloudWeighIns = new Map<string, ServerRow>()
  let cloudActiveWorkout: ServerRow | null = null
  for (const [key, row] of server) {
    if (!live(row)) continue
    if (key.startsWith('weight_history\u0001')) cloudWeighIns.set(String(row.measured_on).slice(0, 10), row)
    if (key.startsWith('workout_sessions\u0001') && row.status === 'in_progress') cloudActiveWorkout = row
  }

  for (const record of records) {
    const existing = server.get(recordKey(record.table, record.clientId))
    // The account keeps its own settings, so it keeps its own goal history too.
    if (record.table === 'goal_versions' && !options.includeProfile) continue
    // Not on this server yet: the sync engine sends these rows once it is.
    if (OPTIONAL_TABLES.includes(record.table) && !offered.has(record.table)) continue
    if (record.table === 'profiles') {
      if (options.includeProfile) changes.push({ table: 'profiles', id: userId, base_version: existing ? Number(existing.version) : null, row: record.row })
      continue
    }
    if (existing) {
      if (options.overlap === 'newer' && live(existing)) {
        const result = mergeForImport(record, existing, accountSource)
        notes.push(...result.notes)
        if (result.changed) {
          merged += 1
          changes.push({ table: record.table, id: String(existing.id), base_version: Number(existing.version), row: result.row })
        } else keptFromCloud += 1
      } else {
        // Already in the account (or deleted there): the account's version is kept.
        keptFromCloud += 1
      }
      continue
    }

    // A different record that would break "one per …" rules in the account.
    if (record.table === 'weight_history') {
      const date = String(record.row.measured_on)
      const clash = cloudWeighIns.get(date)
      if (clash && clash.client_id !== record.clientId) {
        const kept = Number(clash.weight_kg)
        const mine = Number(record.row.weight_kg)
        const extra = [mine !== kept ? `this device logged ${mine.toFixed(1)} kg` : '', record.row.notes ? `note from this device: ${String(record.row.notes)}` : ''].filter(Boolean).join('; ')
        const current = String(pendingUpdates.get(recordKey('weight_history', String(clash.client_id)))?.patch.notes ?? clash.notes ?? '')
        // Added once: running the import again doesn't repeat it.
        if (extra && !current.includes(extra)) {
          update('weight_history', clash, { notes: [current, `Also: ${extra}`].filter(Boolean).join(' · ').slice(0, 200) })
        }
        notes.push(`Weigh-in on ${date}: your account already had ${kept.toFixed(1)} kg${mine !== kept ? `, this device ${mine.toFixed(1)} kg` : ''}. One weigh-in per day is kept (the account’s); this device’s value${record.row.notes ? ' and note were' : ' was'} added to its note.`)
        continue
      }
      cloudWeighIns.set(date, record.row as ServerRow)
    }
    if (record.table === 'workout_sessions' && record.row.status === 'in_progress' && cloudActiveWorkout && cloudActiveWorkout.client_id !== record.clientId) {
      record.row = {
        ...record.row,
        status: 'completed',
        ended_at: new Date().toISOString(),
        running_since: null,
        notes: [String(record.row.notes ?? ''), 'Saved as finished during import: your account already had a workout in progress.'].filter(Boolean).join('\n'),
      }
      notes.push(`Workout “${String(record.row.title)}” was in progress on this device while another workout is in progress in your account. Only one can be active, so this device’s was saved as finished (all sets kept).`)
    }
    changes.push({ table: record.table, id: recordId(userId, record.table, record.clientId), base_version: null, row: record.row })
  }
  for (const { table, row, patch } of pendingUpdates.values()) {
    changes.push({ table, id: String(row.id), base_version: Number(row.version), row: { client_id: row.client_id, ...patch } })
    merged += 1
  }

  // Parents first; each batch is one transaction.
  const order = new Map(records.map((r, i) => [r.table, i]))
  changes.sort((a, b) => (order.get(a.table) ?? 0) - (order.get(b.table) ?? 0))
  let written = 0
  for (let i = 0; i < changes.length; i += 400) {
    const batch = changes.slice(i, i + 400)
    let result
    try {
      result = await transport.push(batch)
    } catch (error) {
      const e = classifyError(error)
      if (e.kind === 'unique') {
        throw new Error(`The import stopped on a rule the account enforces (${e.constraint ?? 'unique'}). Nothing was marked as imported, and every batch that was saved is complete; you can safely try again.`)
      }
      throw error
    }
    if (result.conflicts.length) {
      // Another device wrote one of these rows meanwhile: re-read and retry (a few times at most).
      if (attempt >= 3) throw new Error('Your account kept changing during the import. Nothing was marked as imported; try again.')
      return writeIntoAccount(transport, userId, data, options, attempt + 1)
    }
    written += batch.length
    options.onProgress?.({ step: 'writing', written, total: changes.length })
  }

  // Verify: every row written must now be on the server, live and identical.
  options.onProgress?.({ step: 'verifying', written, total: changes.length })
  const after = await readAll(transport)
  let verified = 0
  for (const change of changes) {
    const key = recordKey(change.table, change.table === 'profiles' ? 'me' : String(change.row.client_id))
    const row = after.get(key)
    if (!row || (row.deleted_at !== null && row.deleted_at !== undefined) || !sameRow(change.row, row)) {
      throw new Error(`Verification failed for ${change.table} (${String(change.row.client_id ?? 'profile')}). Nothing was marked as imported; you can safely try again.`)
    }
    verified += 1
  }

  // Only now: mark the account as set up.
  const profile = after.get(recordKey('profiles', 'me'))
  const now = new Date().toISOString()
  const marked = await transport.push([
    {
      table: 'profiles',
      id: userId,
      base_version: profile ? Number(profile.version) : null,
      row: { data_initialized_at: now, data_source: options.source, ...(options.source === 'device_import' ? { imported_at: now } : {}) },
    },
  ])
  if (marked.conflicts.length) throw new Error('Your account changed while setting up. Please try again.')
  options.onProgress?.({ step: 'done', written, total: changes.length })
  return { added: changes.filter((c) => c.table !== 'profiles' && c.base_version === null).length, keptFromCloud, merged, verified, notes }
}

/** Text columns holding the user's own words: never dropped, combined when both sides wrote something. */
const NOTE_COLUMNS = new Set(['notes', 'personal_note', 'digestion', 'availability'])
/** Entries by question or date: both sides' entries are kept; for the same key the newer side wins. */
const MERGED_COLUMNS = new Set(['answers', 'ratings', 'progress', 'target_history'])
/** Progress flags: "done" on either device wins. */
const PROGRESS_FLAGS = new Set(['is_done', 'purchased', 'recovery_done', 'has_log', 'is_completed', 'items_edited'])
/** "Not started" values that any real progress replaces. */
const EMPTY_STATES = new Set(['pending', 'not_started'])
const BOOKKEEPING = new Set(['client_id', 'position', 'deleted_at', 'client_updated_at', 'log_updated_at', 'created_at'])

function isEmptyValue(column: string, value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return Object.keys(value as object).length === 0
  if (value === false) return PROGRESS_FLAGS.has(column)
  if (typeof value === 'string' && (column === 'status' || column.endsWith('_status'))) return EMPTY_STATES.has(value)
  return false
}

/**
 * The same record exists on this device and in the account ("progress on
 * both devices"). Combined field by field so both sides' meaningful changes
 * survive:
 *   • a field filled on one side only takes that value;
 *   • progress (done, bought, completed) on either side wins;
 *   • personal notes from both sides are kept;
 *   • a genuine clash keeps the more recently edited side (or this device's
 *     when the account only holds the untouched default), and is explained.
 */
function mergeForImport(record: CloudRecord, existing: ServerRow, accountSource: string | null): { row: Row; changed: boolean; notes: string[] } {
  const row: Row = { client_id: record.row.client_id }
  const notes: string[] = []
  const editedAt = (r: Row) => {
    const value = r.client_updated_at ?? r.log_updated_at
    return typeof value === 'string' ? Date.parse(value) : null
  }
  const deviceTime = editedAt(record.row)
  const cloudTime = editedAt(existing)
  const untouchedDefault = Number(existing.version) === 1 && accountSource === 'defaults'
  const deviceNewer = untouchedDefault || (deviceTime !== null && cloudTime !== null && deviceTime > cloudTime)
  let changed = false
  for (const [column, mine] of Object.entries(record.row)) {
    if (column === 'client_id') continue
    const theirs = existing[column]
    if (sameValue(mine, theirs)) continue
    let value: unknown = theirs
    if (BOOKKEEPING.has(column)) {
      value = deviceNewer ? mine : theirs
    } else if (isEmptyValue(column, theirs)) {
      value = mine
    } else if (isEmptyValue(column, mine)) {
      value = theirs
    } else if (MERGED_COLUMNS.has(column)) {
      value = deviceNewer ? { ...(theirs as object), ...(mine as object) } : { ...(mine as object), ...(theirs as object) }
    } else if (NOTE_COLUMNS.has(column) && typeof mine === 'string' && typeof theirs === 'string') {
      value = theirs.includes(mine) ? theirs : `${theirs}\n${mine}`
      notes.push(`Kept both notes for ${describeRecord(record)}.`)
    } else {
      value = deviceNewer ? mine : theirs
      if (!untouchedDefault) notes.push(`${describeRecord(record)}: “${column.replace(/_/g, ' ')}” differed — kept ${deviceNewer ? 'this device’s (edited more recently)' : 'your account’s'} value.`)
    }
    if (!sameValue(value, theirs)) {
      row[column] = value
      changed = true
    }
  }
  return { row, changed, notes }
}

function describeRecord(record: CloudRecord): string {
  const r = record.row
  const label = r.title ?? r.name ?? r.label ?? r.food_key ?? r.measured_on ?? r.meal_date ?? r.log_date ?? record.clientId
  return `${record.table.replace(/_/g, ' ')} “${String(label)}”`
}

/** `offered` collects the tables this server has. */
async function readAll(transport: SyncTransport, offered?: Set<string>): Promise<Map<string, ServerRow>> {
  const result = await transport.pull(null, [...new Set(STORE_KEYS.flatMap((k) => MAPPERS[k].tables))] as SyncTable[])
  const map = new Map<string, ServerRow>()
  for (const [table, rows] of Object.entries(result.tables) as [SyncTable, ServerRow[]][]) {
    offered?.add(table)
    for (const row of rows ?? []) map.set(recordKey(table, table === 'profiles' ? 'me' : String(row.client_id)), row)
  }
  return map
}

/** Whether the account already holds tracker data (other than the empty profile). */
export async function accountState(transport: SyncTransport): Promise<{ initialized: boolean; source: string | null; hasRows: boolean; summary: DataSummary }> {
  const server = await readAll(transport)
  const profile = server.get(recordKey('profiles', 'me'))
  const live = new Map([...server].filter(([, row]) => row.deleted_at === null || row.deleted_at === undefined))
  const ctx = mapperContext('00000000-0000-4000-8000-000000000000')
  const byTable: Partial<Record<SyncTable, ServerRow[]>> = {}
  for (const [key, row] of live) {
    const table = key.split('\u0001')[0] as SyncTable
    ;(byTable[table] ??= []).push(row)
  }
  const data = Object.fromEntries(STORE_KEYS.map((k) => [k, (MAPPERS[k] as { decode: (r: unknown, c: typeof ctx) => unknown }).decode(byTable, ctx)])) as unknown as TrackerData
  return {
    initialized: !!profile?.data_initialized_at,
    source: (profile?.data_source as string | null) ?? null,
    hasRows: live.size > 1,
    summary: summarize(data),
  }
}

export type SetupDecision =
  /** Confirmed: the account is set up, and this device has nothing left to decide. */
  | { kind: 'ready' }
  /** Confirmed: the welcome / import choice is needed (new account, unfinished set-up, or Preview data here). */
  | { kind: 'needs-setup'; initialized: boolean; source: string | null; hasRows: boolean; cloud: DataSummary }
  /** Unknown — nothing may be written or seeded until this is resolved. */
  | { kind: 'unknown'; reason: 'offline' | 'auth' | 'error'; message: string }

/**
 * Decides what start-up needs, reading as little as possible: an account
 * already set up costs one small request (its profile row); the full summary
 * is only read when the welcome screen will be shown. Any failure is
 * "unknown" — never treated as a new account.
 */
export async function decideSetup(transport: SyncTransport, device: { previewDataOnDevice: boolean; decided: boolean }): Promise<SetupDecision> {
  try {
    const profile = (await transport.pull(null, ['profiles'])).tables.profiles?.[0]
    if (!profile) {
      return { kind: 'unknown', reason: 'error', message: 'Your account’s profile wasn’t found on the server (the sign-up step may not have finished). Nothing was changed — try again in a moment.' }
    }
    const initialized = !!profile.data_initialized_at
    if (initialized && (!device.previewDataOnDevice || device.decided)) return { kind: 'ready' }
    const state = await accountState(transport)
    return { kind: 'needs-setup', initialized: state.initialized, source: state.source, hasRows: state.hasRows, cloud: state.summary }
  } catch (error) {
    const e = classifyError(error)
    if (e.kind === 'offline') return { kind: 'unknown', reason: 'offline', message: 'Can’t reach your account — you appear to be offline. Nothing was changed; reconnect and retry.' }
    if (e.kind === 'auth') return { kind: 'unknown', reason: 'auth', message: 'Your session has expired. Sign in again — nothing on this device was changed.' }
    return { kind: 'unknown', reason: 'error', message: `Couldn’t check your account (${e.message}). Nothing was changed; retry in a moment.` }
  }
}
