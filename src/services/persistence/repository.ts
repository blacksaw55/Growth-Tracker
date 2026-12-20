/**
 * Storage contract used by the Pinia stores.
 *
 * Stores only ever talk to a `Repository<T>`. Stage 2 provides a
 * localStorage implementation; a later stage can swap in a Supabase-backed
 * one with the same async interface without touching any UI component.
 */
export interface Repository<T> {
  /** Resolves to `null` when nothing is stored yet (or stored data is unusable). */
  load(): Promise<T | null>
  save(value: T): Promise<void>
  clear(): Promise<void>
}
