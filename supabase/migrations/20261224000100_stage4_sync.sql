-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0010 · Stage 4: cloud sync for every store
-- ════════════════════════════════════════════════════════════════════════════
-- Incremental, non-destructive. Builds on migrations 0001–0009.
--
-- Sync model (see README › Synchronization architecture):
--   • Every synced row carries
--       client_id   the app's own id (e.g. 'm1-w1-closures', 'workout-…'),
--                   unique per user. The uuid primary key is derived from
--                   (user, table, client_id) on the client, so retries and
--                   imports can never create duplicates.
--       version     bumped by sync_push on every write (optimistic concurrency).
--       deleted_at  tombstone: deletions sync to other devices and never
--                   "come back"; nothing is hard-deleted by the app.
--       position    order of the item in its list.
--   • All writes go through public.sync_push (one transaction per batch,
--     version-checked, RLS applies: SECURITY INVOKER).
--   • Reads go through public.sync_pull (rows changed since a cursor).
--   • Foreign keys keep the existing same-owner (id, user_id) design. Each
--     reference also stores the referenced client_id, so a missing parent
--     never blocks a save and the app can always rebuild its own ids.
-- ════════════════════════════════════════════════════════════════════════════

-- ── profiles: every remaining preference ───────────────────────────────────
alter table public.profiles
  add column weekly_goal_minutes integer not null default 600 check (weekly_goal_minutes between 0 and 10080),
  add column weekly_topic_goal   smallint not null default 4 check (weekly_topic_goal between 0 and 50),
  add column version             bigint not null default 1,
  -- Set once the account has its data: seeded defaults or an import from a device.
  add column data_initialized_at timestamptz,
  add column data_source         text check (data_source in ('defaults', 'device_import')),
  add column imported_at         timestamptz;

-- ── Learning: relax Stage 1 columns the app doesn't use ────────────────────
alter table public.learning_topics
  alter column track drop not null,
  add column client_updated_at timestamptz,
  add column deferred_until    date;

alter table public.learning_sessions
  add column topic_client_id text;

-- ── New learning tables ────────────────────────────────────────────────────
-- An earlier study schedule, kept for the days it applied to (Stage 3.1).
create table public.study_schedule_versions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  until_date  date not null,
  slots       jsonb not null check (jsonb_typeof(slots) = 'array' and pg_column_size(slots) <= 32768),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.study_schedule_versions is 'Study schedule that applied up to and including until_date (immutable snapshot).';

-- The study plan pinned for a day (topic client ids, minutes, slot).
create table public.study_day_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  plan_date   date not null,
  items       jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) <= 32768),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.study_skipped_days (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  skipped_on  date not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One study timer per user (status, topic, start, running since, accumulated ms).
create table public.study_timer (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  state       jsonb not null check (jsonb_typeof(state) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint study_timer_one_per_user unique (user_id)
);

-- ── Dashboard: one row per ticked routine item per day ─────────────────────
-- Gym, recovery, meals and study are NOT stored here: they live in their
-- own tables (single source of truth). kind 'meal_legacy' keeps pre-Stage-3
-- meal ticks, which are preserved but not counted.
create table public.routine_checks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  log_date    date not null,
  item_key    text not null check (char_length(item_key) between 1 and 120),
  kind        text not null default 'item' check (kind in ('item', 'meal_legacy')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ── Fitness ────────────────────────────────────────────────────────────────
alter table public.workout_templates drop constraint workout_templates_name_check;
alter table public.workout_templates
  add constraint workout_templates_name_check check (char_length(name) between 1 and 80),
  add column client_updated_at timestamptz;

alter table public.template_exercises drop constraint template_exercises_name_check;
alter table public.template_exercises
  add constraint template_exercises_name_check check (char_length(name) between 1 and 80);

alter table public.workout_schedule
  add column template_client_id text;

-- A day can hold only a recovery tick (its plan was pruned), so the plan is optional.
alter table public.fitness_days
  alter column kind drop not null,
  alter column title drop not null;

alter table public.workout_sessions
  add column template_client_id text,
  add column active_ms bigint not null default 0 check (active_ms >= 0),
  add column client_updated_at timestamptz;
-- running_since already exists (timestamptz).

alter table public.exercises
  add column session_client_id text;

-- Sets are ordered by position; a removed set keeps its tombstone, so set_number can't be unique.
alter table public.exercise_sets drop constraint exercise_sets_number_unique;
alter table public.exercise_sets
  add column exercise_client_id text;

alter table public.template_exercises
  add column template_client_id text;

-- ── Nutrition ──────────────────────────────────────────────────────────────
alter table public.meal_template_items
  add column template_client_id text;

alter table public.weekly_meal_plan
  alter column template_id drop not null,
  add column template_client_id text;

-- The app keeps its own "last edited" times; stored so they survive a round trip.
alter table public.pg_food_estimates add column client_updated_at timestamptz;
alter table public.weight_history add column client_updated_at timestamptz;

-- Day-level record: was it a gym day (decides pre-workout vs morning snack).
create table public.nutrition_days (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day             date not null,
  is_workout_day  boolean not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table public.meals
  add column label          text check (char_length(label) <= 40),
  add column prep           text check (char_length(prep) <= 600),
  add column is_pg          boolean not null default false,
  -- false = only a note exists for this slot (no planned meal that day).
  add column is_planned     boolean not null default true,
  -- true once the meal was ticked, skipped, swapped or edited (then never re-planned).
  add column has_log        boolean not null default false,
  add column items_edited   boolean not null default false,
  add column log_updated_at timestamptz;

alter table public.meal_food_logs
  add column item_id     text not null default '' check (char_length(item_id) <= 120),
  add column slot_key    text,
  add column food_state  text not null default 'ready' check (food_state in ('raw', 'cooked', 'ready')),
  add column is_optional boolean not null default false;

-- Per-food grocery ticks and manual quantities for a shopping week.
-- (Supersedes the array columns of grocery_weeks, which the app never used.)
create table public.grocery_items (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week_start         date not null check (extract(isodow from week_start) = 1),
  food_key           text not null check (char_length(food_key) between 1 and 120),
  purchased          boolean not null default false,
  adjusted_quantity  numeric(9, 1) check (adjusted_quantity >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on table public.grocery_weeks is 'Superseded by grocery_items (Stage 4). Kept for compatibility; not used by the app.';


-- ── Sync columns on every synced table ─────────────────────────────────────
create or replace function public.sync_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  -- Parents before children: sync_push applies a batch in this order.
  select array[
    'profiles',
    'learning_topics', 'learning_sessions', 'study_slots', 'study_schedule_versions',
    'study_day_plans', 'study_skipped_days', 'study_timer',
    'routine_checks',
    'workout_templates', 'template_exercises', 'workout_schedule', 'fitness_days',
    'workout_sessions', 'exercises', 'exercise_sets',
    'foods', 'pg_food_estimates', 'meal_slots', 'meal_templates', 'meal_template_items',
    'weekly_meal_plan', 'nutrition_days', 'meals', 'meal_food_logs', 'water_entries',
    'nutrition_day_notes', 'grocery_items',
    'weight_history'
  ]::text[]
$$;

do $$
declare t text;
begin
  foreach t in array public.sync_tables()
  loop
    continue when t = 'profiles';
    execute format('alter table public.%I add column if not exists client_id text', t);
    execute format('alter table public.%I add column if not exists version bigint not null default 1', t);
    execute format('alter table public.%I add column if not exists deleted_at timestamptz', t);
    execute format('alter table public.%I add column if not exists position integer not null default 0', t);
    execute format('alter table public.%I alter column client_id set not null', t);
    execute format('alter table public.%I add constraint %I check (char_length(client_id) between 1 and 200)', t, t || '_client_id_len');
    execute format('create unique index if not exists %I on public.%I (user_id, client_id)', t || '_user_client_idx', t);
    -- Incremental pulls: rows changed since a cursor.
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
  end loop;
end
$$;

-- Uniqueness that must ignore tombstones (needs deleted_at, added above).
-- One unfinished workout at a time — deleted sessions don't count.
drop index public.workout_sessions_one_in_progress_idx;
create unique index workout_sessions_one_in_progress_idx
  on public.workout_sessions (user_id) where status = 'in_progress' and deleted_at is null;
-- One live weigh-in per date: a deleted one doesn't block a new one.
alter table public.weight_history drop constraint weight_history_one_per_day;
create unique index weight_history_one_per_day
  on public.weight_history (user_id, measured_on) where deleted_at is null;

-- New tables: updated_at triggers and owner-only RLS (same pattern as 0001–0009).
do $$
declare t text;
begin
  foreach t in array array['study_schedule_versions', 'study_day_plans', 'study_skipped_days', 'study_timer',
                           'routine_checks', 'nutrition_days', 'grocery_items']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || ': owner can read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || ': owner can insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || ': owner can update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || ': owner can delete', t);
  end loop;
end
$$;

create index profiles_updated_idx on public.profiles (id, updated_at);

-- ── sync_push: version-checked, all-or-nothing batch write ─────────────────
-- p_changes: [{ "table": text, "id": uuid, "base_version": bigint|null, "row": {column: value} }]
--   base_version = the version this device last saw (null = it believes the row is new).
--   row          = the columns to write (never user_id / version / updated_at).
-- If any row's version differs from base_version, NOTHING is written and the
-- current rows are returned as conflicts; the client merges and retries.
-- Returns { "conflicts": [{table,id,row}], "applied": [{table,id,row}] }.
create or replace function public.sync_push(p_changes jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_change    jsonb;
  v_table     text;
  v_owner     text;
  v_id        uuid;
  v_current   jsonb;
  v_row       jsonb;
  v_keys      text[];
  v_bad       text;
  v_set       text;
  v_cols      text;
  v_vals      text;
  v_result    jsonb;
  v_conflicts jsonb := '[]'::jsonb;
  v_applied   jsonb := '[]'::jsonb;
  v_order     text[] := public.sync_tables();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) > 1000 then
    raise exception 'A sync batch must be an array of at most 1000 changes' using errcode = '22023';
  end if;

  -- 1. Lock the affected rows and compare versions.
  for v_change in select value from jsonb_array_elements(p_changes)
  loop
    v_table := v_change ->> 'table';
    if v_table is null or not (v_table = any (v_order)) then
      raise exception 'Unknown sync table: %', coalesce(v_table, 'null') using errcode = '22023';
    end if;
    v_owner := case when v_table = 'profiles' then 'id' else 'user_id' end;
    v_id := (v_change ->> 'id')::uuid;
    if v_table = 'profiles' and v_id <> v_uid then
      raise exception 'A profile can only be written by its owner' using errcode = '42501';
    end if;
    execute format('select to_jsonb(t) from public.%I t where t.id = $1 and t.%I = $2 for update', v_table, v_owner)
      into v_current using v_id, v_uid;
    if (v_current is null and v_change -> 'base_version' is not null and v_change -> 'base_version' <> 'null'::jsonb and v_table <> 'profiles')
       or (v_current is not null and (v_change ->> 'base_version') is distinct from (v_current ->> 'version')) then
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object('table', v_table, 'id', v_id, 'row', v_current));
    end if;
  end loop;

  if jsonb_array_length(v_conflicts) > 0 then
    return jsonb_build_object('conflicts', v_conflicts, 'applied', '[]'::jsonb);
  end if;

  -- 2. Apply, parents before children.
  for v_change in
    select value from jsonb_array_elements(p_changes)
    order by array_position(v_order, value ->> 'table')
  loop
    v_table := v_change ->> 'table';
    v_owner := case when v_table = 'profiles' then 'id' else 'user_id' end;
    v_id := (v_change ->> 'id')::uuid;
    v_row := coalesce(v_change -> 'row', '{}'::jsonb) - 'id' - 'user_id' - 'version' - 'updated_at';
    select coalesce(array_agg(k order by k), '{}') into v_keys from jsonb_object_keys(v_row) k;

    -- Every key must be a real column (catches mapping mistakes instead of silently dropping data).
    select k into v_bad from unnest(v_keys) k
    where not exists (
      select 1 from pg_catalog.pg_attribute a
      where a.attrelid = format('public.%I', v_table)::regclass and a.attname = k and a.attnum > 0 and not a.attisdropped
    )
    limit 1;
    if v_bad is not null then
      raise exception 'Unknown column %.%', v_table, v_bad using errcode = '42703';
    end if;

    execute format('select to_jsonb(t) from public.%I t where t.id = $1 and t.%I = $2', v_table, v_owner)
      into v_current using v_id, v_uid;

    if v_current is not null then
      select string_agg(format('%I = r.%I', k, k), ', ') into v_set from unnest(v_keys) k;
      execute format(
        'update public.%I t set %s version = t.version + 1 from jsonb_populate_record(null::public.%I, $1) r
         where t.id = $2 and t.%I = $3 returning to_jsonb(t)',
        v_table, coalesce(v_set || ',', ''), v_table, v_owner)
        into v_result using v_row, v_id, v_uid;
    else
      select coalesce(string_agg(format('%I', k), ', '), ''), coalesce(string_agg(format('r.%I', k), ', '), '')
        into v_cols, v_vals from unnest(v_keys) k;
      execute format(
        'insert into public.%I as t (id, %I, version%s) select $2, $3, 1%s from jsonb_populate_record(null::public.%I, $1) r
         returning to_jsonb(t)',
        v_table, v_owner,
        case when v_cols = '' then '' else ', ' || v_cols end,
        case when v_vals = '' then '' else ', ' || v_vals end,
        v_table)
        into v_result using v_row, v_id, v_uid;
    end if;
    v_applied := v_applied || jsonb_build_array(jsonb_build_object('table', v_table, 'id', v_id, 'row', v_result));
  end loop;

  return jsonb_build_object('conflicts', '[]'::jsonb, 'applied', v_applied);
end;
$$;

comment on function public.sync_push(jsonb) is
  'Stage 4 sync: version-checked, all-or-nothing batch upsert of the caller''s own rows (RLS applies).';

-- ── sync_pull: the caller's rows changed since a cursor ────────────────────
-- p_since null = everything. Tombstones are included so deletions propagate.
create or replace function public.sync_pull(p_since timestamptz default null, p_tables text[] default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_table  text;
  v_owner  text;
  v_rows   jsonb;
  v_result jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  foreach v_table in array coalesce(p_tables, public.sync_tables())
  loop
    if not (v_table = any (public.sync_tables())) then
      raise exception 'Unknown sync table: %', v_table using errcode = '22023';
    end if;
    v_owner := case when v_table = 'profiles' then 'id' else 'user_id' end;
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I t where t.%I = $1 and ($2::timestamptz is null or t.updated_at > $2)',
      v_table, v_owner)
      into v_rows using v_uid, p_since;
    v_result := v_result || jsonb_build_object(v_table, v_rows);
  end loop;
  return jsonb_build_object('server_time', clock_timestamp(), 'tables', v_result);
end;
$$;

comment on function public.sync_pull(timestamptz, text[]) is
  'Stage 4 sync: the caller''s rows (including tombstones) changed after p_since.';

revoke execute on function public.sync_push(jsonb) from public, anon;
revoke execute on function public.sync_pull(timestamptz, text[]) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(timestamptz, text[]) to authenticated;

-- ── Realtime: notify a user's other devices of changes (Supabase only) ─────
do $$
declare t text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    foreach t in array public.sync_tables()
    loop
      if not exists (
        select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end
$$;
