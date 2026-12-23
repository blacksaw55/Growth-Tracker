/**
 * Database row types the account screens read directly. Everything else is
 * read and written through the sync RPCs and typed by The sync payloads are mapped by
 * `src/services/cloud/mappers/*` (one mapper per store, unit-tested against
 * the real schema).
 *
 * To regenerate full types from your project after applying the migrations:
 *   npx supabase gen types typescript --project-id <ref> > src/types/database.generated.ts
 */
export interface ProfileRow {
  id: string
  display_name: string | null
  full_name: string | null
  data_initialized_at: string | null
  data_source: 'defaults' | 'device_import' | null
  imported_at: string | null
  version: number
}

