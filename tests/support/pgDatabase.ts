/**
 * A real PostgreSQL (PGlite, in-process) with all of supabase/migrations
 * applied, plus a minimal stand-in for Supabase's `auth` schema
 * (auth.users, auth.uid() from the JWT claim) and the anon / authenticated
 * roles. The sync engine talks to it through the same RPCs it uses on
 * Supabase — only the HTTP layer (PostgREST) is skipped.
 */
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SyncTransport } from '@/services/cloud/transport'

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url)

export async function createTestDatabase() {
  const db = new PGlite()
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `)
  const dir = fileURLToPath(MIGRATIONS)
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(join(dir, file), 'utf8'))
  }
  // Supabase grants table privileges to authenticated by default; RLS then restricts rows.
  await db.exec(`grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;`)

  let queue: Promise<unknown> = Promise.resolve()
  /** Runs SQL as a signed-in user (one at a time: PGlite has one connection). */
  function as<T = Record<string, unknown>>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
    const run = async () => {
      await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false); set role ${userId ? 'authenticated' : 'anon'};`)
      try {
        return (await db.query<T>(sql, params)).rows
      } finally {
        await db.exec('reset role')
      }
    }
    const next = queue.then(run, run)
    queue = next.catch(() => undefined)
    return next
  }

  async function addUser(userId: string, name = 'Test'): Promise<void> {
    await db.query(`insert into auth.users values ($1, $2)`, [userId, JSON.stringify({ full_name: name })])
  }

  /** A transport for one user. `network.offline = true` simulates losing the connection. */
  function transportFor(userId: string) {
    const network = { offline: false, delayMs: 0 }
    const guard = async () => {
      if (network.delayMs) await new Promise((r) => setTimeout(r, network.delayMs))
      if (network.offline) throw new TypeError('Failed to fetch')
    }
    const transport: SyncTransport = {
      async push(changes) {
        await guard()
        const [row] = await as<{ r: never }>(userId, 'select public.sync_push($1::jsonb) as r', [JSON.stringify(changes)])
        return row!.r
      },
      async pull(since, tables) {
        await guard()
        const [row] = await as<{ r: never }>(userId, 'select public.sync_pull($1::timestamptz, $2::text[]) as r', [since, tables])
        return row!.r
      },
    }
    return { transport, network }
  }

  return { db, as, addUser, transportFor }
}
