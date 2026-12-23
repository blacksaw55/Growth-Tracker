/**
 * Storage contract used by the Pinia stores.
 *
 * Stores only ever talk to a `Repository<T>`. Stage 2 provides a
 * localStorage implementation; a later stage can swap in a Supabase-backed
 * one with the same async interface without touching any UI component.
 */
/** A stored value plus the revision ids used to merge saves from several tabs. */
export interface StoredEntry<T> {
  value: T
  /** Id of this save; `null` for data written before revisions existed. */
  revision: string | null
  /** Revision the saving tab had last seen (what its change was based on). */
  parent: string | null
  /** True when the data was upgraded from an older stored version (and should be re-saved). */
  upgraded: boolean
}

export interface Repository<T> {
  /** Resolves to `null` when nothing is stored yet (or stored data is unusable). */
  load(): Promise<T | null>
  /** Like `load`, with the revision ids. */
  loadEntry(): Promise<StoredEntry<T> | null>
  /** Revision currently stored, read synchronously (cheap check for "did anyone else save?"). */
  revision(): string | null
  /** Saves `value` as a change based on revision `parent`; resolves to the new revision id. */
  save(value: T, parent?: string | null): Promise<string>
  clear(): Promise<void>
  /**
   * Calls `listener` when the stored value is changed elsewhere (another tab,
   * or another device later). Returns an unsubscribe function.
   */
  subscribe(listener: () => void): () => void
}
