/**
 * Shared types and helpers for mapping store state ⇄ database rows.
 *
 * A store's state is turned into a flat list of `CloudRecord`s (one per row,
 * keyed by table + the app's own id). The sync engine compares those records
 * with the last rows confirmed by the server and sends only what changed.
 */
import { recordId } from './uuid'

/** Every table the app syncs, parents before children (matches public.sync_tables()). */
export const SYNC_TABLES = [
  'profiles',
  'goal_versions',
  'learning_topics',
  'learning_sessions',
  'study_slots',
  'study_schedule_versions',
  'study_day_plans',
  'study_skipped_days',
  'study_timer',
  'routine_checks',
  'workout_templates',
  'template_exercises',
  'workout_schedule',
  'fitness_days',
  'workout_sessions',
  'exercises',
  'exercise_sets',
  'foods',
  'pg_food_estimates',
  'meal_slots',
  'meal_templates',
  'meal_template_items',
  'weekly_meal_plan',
  'nutrition_days',
  'meals',
  'meal_food_logs',
  'water_entries',
  'nutrition_day_notes',
  'grocery_items',
  'weight_history',
  'challenge_goals',
  'challenge_reviews',
  'body_measurements',
  'progress_photos',
  'weekly_reflections',
] as const

export type SyncTable = (typeof SYNC_TABLES)[number]

/**
 * Tables added after Stage 4. If a database doesn't have one yet, the rest
 * still syncs and those rows wait on this device (see `supabaseTransport`).
 */
export const OPTIONAL_TABLES: readonly SyncTable[] = ['goal_versions', 'challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections']

/** Column → value, as sent to / received from the database (JSON). */
export type Row = Record<string, unknown>

/** One row the app wants to exist. `row` holds only the columns the app manages. */
export interface CloudRecord {
  table: SyncTable
  clientId: string
  row: Row
}

/** A row as stored on the server (all columns, including id, version, deleted_at). */
export interface ServerRow extends Row {
  id: string
  version: number
  deleted_at?: string | null
  client_id?: string
}

/** Live (non-deleted) server rows grouped by table — what a mapper decodes. */
export type RowsByTable = Partial<Record<SyncTable, Row[]>>

export interface MapperContext {
  userId: string
  /** Database id of another record (for foreign keys). */
  idFor: (table: SyncTable, clientId: string) => string
}

export interface StoreMapper<S> {
  /** Tables this store owns. */
  tables: readonly SyncTable[]
  encode(state: S, ctx: MapperContext): CloudRecord[]
  /** Rebuilds the state from live rows (server or encoded format). */
  decode(rows: RowsByTable, ctx: MapperContext): S
  /**
   * True for a row the app filled in by itself (e.g. today's meal plan,
   * nothing ticked). If another device created the same row first, that
   * device's row is taken: a device that starts the day offline must never
   * reset a meal ticked elsewhere.
   */
  isAutomatic?(table: SyncTable, row: Row): boolean
}

export const recordKey = (table: string, clientId: string): string => `${table}\u0001${clientId}`

export function mapperContext(userId: string): MapperContext {
  return { userId, idFor: (table, clientId) => recordId(userId, table, clientId) }
}

/** A row for an app record: its id, sync bookkeeping and order. Profiles have none of these. */
export function rec(table: SyncTable, clientId: string, row: Row, position = 0): CloudRecord {
  if (table === 'profiles') return { table, clientId, row }
  return { table, clientId, row: { client_id: clientId, position, deleted_at: null, ...row } }
}

// ── Values ──────────────────────────────────────────────────────────────────

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/
const CLOCK_TIME = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

/**
 * Canonical form of a column value, so a value the app wrote and the same
 * value read back from Postgres compare equal (timestamps in any offset,
 * `20:00` vs `20:00:00`, jsonb key order, numeric strings).
 */
export function canon(value: unknown): unknown {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') {
    if (ISO_TIMESTAMP.test(value)) {
      const ms = Date.parse(value.replace(' ', 'T'))
      return Number.isNaN(ms) ? value : new Date(ms).toISOString()
    }
    if (CLOCK_TIME.test(value)) return value.slice(0, 5)
    return value
  }
  if (Array.isArray(value)) return value.map(canon)
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value as object).sort()) {
      const v = (value as Record<string, unknown>)[key]
      if (v !== undefined) out[key] = canon(v)
    }
    return out
  }
  return value
}

export const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(canon(a)) === JSON.stringify(canon(b))

/** True when every column the app manages (`local`'s keys) has the same value in `server`. */
export function sameRow(local: Row, server: Row): boolean {
  return Object.keys(local).every((key) => sameValue(local[key], server[key]))
}

// Reading values back (rows may come from the server or straight from encode).
export const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : v === null || v === undefined ? fallback : String(v))
export const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
export const num = (v: unknown, fallback = 0): number => (v === null || v === undefined || v === '' ? fallback : Number(v))
export const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v))
export const bool = (v: unknown): boolean => v === true
/** Timestamps always come back as `toISOString()` (what the app stores). */
export const ts = (v: unknown): string => new Date(String(v)).toISOString()
export const tsOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : ts(v))
export const clock = (v: unknown): string => str(v).slice(0, 5)
export const date = (v: unknown): string => str(v).slice(0, 10)
export const json = <T>(v: unknown): T => (typeof v === 'string' ? (JSON.parse(v) as T) : (v as T))
export const msToIso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString())
export const isoToMs = (v: unknown): number | null => (v === null || v === undefined ? null : Date.parse(String(v)))

/** Rows of a table in list order. */
export const ordered = (rows: Row[] | undefined): Row[] => [...(rows ?? [])].sort((a, b) => num(a.position) - num(b.position) || str(a.client_id).localeCompare(str(b.client_id)))

/** Removes `undefined` so optional fields round-trip exactly. */
export function compact<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T
}
