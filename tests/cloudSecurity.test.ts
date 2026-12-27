import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { before, describe, it } from 'node:test'
import { isPrivilegedKey } from '@/services/cloud/apiKey'
import { createTestDatabase } from './support/pgDatabase'

const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.x`

describe('client API key', () => {
  it('accepts publishable and legacy anon keys, refuses secret and service_role keys', () => {
    assert.equal(isPrivilegedKey('sb_publishable_abc'), false)
    assert.equal(isPrivilegedKey(jwt('anon')), false)
    assert.equal(isPrivilegedKey(''), false)
    assert.equal(isPrivilegedKey('sb_secret_abc'), true)
    assert.equal(isPrivilegedKey(jwt('service_role')), true)
  })
})

describe('database permissions (no automatic grants, as on new Supabase projects)', () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>
  let tables: string[]
  before(async () => {
    t = await createTestDatabase()
    tables = (await t.db.query<{ relname: string }>(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`)).rows.map((r) => r.relname)
  })

  it('every table has RLS, owner access for signed-in users and nothing for visitors', async () => {
    assert.equal(tables.length, 31)
    for (const name of tables) {
      const { rows } = await t.db.query<Record<string, boolean>>(
        `select c.relrowsecurity as rls,
           has_table_privilege('authenticated', c.oid, 'select') and has_table_privilege('authenticated', c.oid, 'insert') and has_table_privilege('authenticated', c.oid, 'update') as rw,
           has_table_privilege('authenticated', c.oid, 'delete') as del,
           has_table_privilege('authenticated', c.oid, 'truncate') as trunc,
           has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate') as anon
         from pg_class c where c.oid = ('public.' || $1)::regclass`, [name])
      assert.deepEqual(rows[0], { rls: true, rw: true, del: name !== 'profiles', trunc: false, anon: false }, name)
    }
  })

  it('visitors can’t call the sync functions', async () => {
    await assert.rejects(t.as(null, 'select public.sync_pull()'), /permission denied/)
    await assert.rejects(t.as(null, `select public.sync_push('[]'::jsonb)`), /permission denied/)
  })

  it('an account created before the migrations gets its profile; existing profiles are untouched', async () => {
    const early = '00000000-0000-4000-8000-0000000000e1'
    const existing = '00000000-0000-4000-8000-0000000000e2'
    await t.addUser(early)
    await t.addUser(existing)
    await t.db.query('delete from public.profiles where id = $1', [early])
    await t.db.query(`update public.profiles set display_name = 'Mine' where id = $1`, [existing])
    await t.db.exec(readFileSync('supabase/migrations/20261227000100_stage42_explicit_grants.sql', 'utf8'))
    const { rows } = await t.db.query('select id, display_name from public.profiles where id in ($1, $2) order by id', [early, existing])
    assert.deepEqual(rows, [{ id: early, display_name: null }, { id: existing, display_name: 'Mine' }])
  })
})
