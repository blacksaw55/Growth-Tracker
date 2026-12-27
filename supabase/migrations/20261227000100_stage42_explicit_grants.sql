-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0011 · Stage 4.2: explicit Data API permissions
-- ════════════════════════════════════════════════════════════════════════════
-- Since 2026 Supabase no longer grants API roles access to new tables in
-- `public` automatically. Migrations 0001–0010 relied on that default, so this
-- one states every permission the app needs. It gives the same result on
-- projects with the old and the new default. Safe to run more than once;
-- changes no existing rows and no policies.
--
--   authenticated  read/write its own rows (row-level security still decides which)
--   anon           nothing
--
-- `revoke all` first also removes TRUNCATE, which row-level security does not cover.
-- ════════════════════════════════════════════════════════════════════════════

grant usage on schema public to authenticated;

do $$
declare t text;
begin
  -- Every synced table, plus the two older tables the app no longer writes.
  foreach t in array public.sync_tables() || array['daily_habits', 'grocery_weeks']
  loop
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on table public.%I to authenticated', t);
    -- A profile is removed only by deleting the auth user (see 0001).
    if t <> 'profiles' then
      execute format('grant delete on table public.%I to authenticated', t);
    end if;
  end loop;
end
$$;

-- sync_push / sync_pull run as the caller and call sync_tables().
revoke execute on function public.sync_tables() from public, anon;
grant execute on function public.sync_tables() to authenticated;
revoke execute on function public.sync_push(jsonb) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
revoke execute on function public.sync_pull(timestamptz, text[]) from public, anon;
grant execute on function public.sync_pull(timestamptz, text[]) to authenticated;

-- Trigger function: fired by the triggers, never called directly.
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Accounts created before 0001 was applied never fired its sign-up trigger.
-- Every other table references profiles, so give those accounts their row too.
insert into public.profiles (id, full_name)
select id, left(raw_user_meta_data ->> 'full_name', 120) from auth.users
on conflict (id) do nothing;
