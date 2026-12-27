-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0013 · Stage 5.2: personal transformation
-- ════════════════════════════════════════════════════════════════════════════
-- Adds FIVE tables and ONE private storage bucket. No existing table, row,
-- column or policy is changed.
--
--   challenge_goals      goals you set yourself. Weight, protein, calorie, water
--                        and study targets stay in profiles / goal_versions.
--   challenge_reviews    milestone reviews (day-1, day-7 …) and the final review
--   body_measurements    one row per measuring session
--   progress_photos      details of a photo; the file is in the private bucket
--   weekly_reflections   one per week
-- ════════════════════════════════════════════════════════════════════════════

create table public.challenge_goals (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  area             text not null check (area in ('learning', 'fitness', 'body', 'nutrition', 'personal')),
  kind             text not null check (kind in ('increase', 'decrease', 'range', 'complete', 'consistency', 'milestone')),
  measure          text not null check (char_length(measure) between 1 and 40),
  measure_ref      text not null default '' check (char_length(measure_ref) <= 120),
  title            text not null check (char_length(title) between 1 and 120),
  description      text not null default '' check (char_length(description) <= 1000),
  unit             text not null default '' check (char_length(unit) <= 20),
  start_value      numeric(12, 3),
  start_is_manual  boolean not null default false,
  start_date       date not null,
  priority         text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  notes            text not null default '' check (char_length(notes) <= 2000),
  original_target  jsonb not null check (jsonb_typeof(original_target) = 'object'),
  target_history   jsonb not null default '{}'::jsonb check (jsonb_typeof(target_history) = 'object'),
  progress         jsonb not null default '{}'::jsonb check (jsonb_typeof(progress) = 'object'),
  completed_on     date,
  is_dropped       boolean not null default false
);
comment on table public.challenge_goals is 'Personal goals with their original target and dated target history (Stage 5.2).';

create table public.challenge_reviews (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind           text not null check (kind in ('milestone', 'final')),
  challenge_day  integer not null check (challenge_day between 1 and 366),
  answers        jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  reviewed_at    timestamptz,
  snapshot       jsonb check (snapshot is null or jsonb_typeof(snapshot) = 'object')
);
comment on table public.challenge_reviews is 'Milestone and final reviews, with the numbers as they were when reviewed (Stage 5.2).';

create table public.body_measurements (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  measured_on    date not null,
  measured_time  time,
  unit           text not null check (unit in ('cm', 'in')),
  readings       jsonb not null check (jsonb_typeof(readings) = 'object'),
  conditions     text not null default '' check (char_length(conditions) <= 300),
  notes          text not null default '' check (char_length(notes) <= 1000),
  constraint body_measurements_owner_key unique (id, user_id)
);
comment on table public.body_measurements is 'Body measurements exactly as typed, in the unit they were typed in (Stage 5.2).';

create table public.progress_photos (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  taken_on        date not null,
  view            text not null check (view in ('front', 'side', 'back', 'custom')),
  view_label      text not null default '' check (char_length(view_label) <= 60),
  caption         text not null default '' check (char_length(caption) <= 200),
  notes           text not null default '' check (char_length(notes) <= 1000),
  measurement_id  uuid,
  file_id         uuid not null,
  width           integer not null check (width between 1 and 10000),
  height          integer not null check (height between 1 and 10000),
  byte_size       integer not null check (byte_size between 1 and 10485760),
  content_hash    text not null default '' check (char_length(content_hash) <= 64),
  is_uploaded     boolean not null default false,
  -- Same-owner link: a photo can't point at someone else's measurement.
  constraint progress_photos_measurement_fkey foreign key (measurement_id, user_id)
    references public.body_measurements (id, user_id) on delete set null (measurement_id)
);
comment on table public.progress_photos is 'Details of a progress photo. The file is in the private progress-photos bucket (Stage 5.2).';
create index progress_photos_measurement_idx on public.progress_photos (measurement_id) where measurement_id is not null;

create table public.weekly_reflections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  answers     jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  ratings     jsonb not null default '{}'::jsonb check (jsonb_typeof(ratings) = 'object')
);
comment on table public.weekly_reflections is 'One private reflection per week, Monday to Sunday (Stage 5.2).';

-- The same sync columns, indexes, trigger, owner-only security and grants as every other table.
do $$
declare t text;
begin
  foreach t in array array['challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections']
  loop
    execute format('alter table public.%I
      add column client_id text not null constraint %I check (char_length(client_id) between 1 and 200),
      add column version bigint not null default 1,
      add column deleted_at timestamptz,
      add column position integer not null default 0,
      add column client_updated_at timestamptz,
      add column created_at timestamptz not null default now(),
      add column updated_at timestamptz not null default now()', t, t || '_client_id_len');
    execute format('create unique index %I on public.%I (user_id, client_id)', t || '_user_client_idx', t);
    execute format('create index %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))', t || ': owner can read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || ': owner can insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t || ': owner can update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t || ': owner can delete', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end
$$;

-- sync_push / sync_pull accept the tables listed here: the same list plus the new ones.
create or replace function public.sync_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  -- Parents before children: sync_push applies a batch in this order.
  select array[
    'profiles', 'goal_versions',
    'learning_topics', 'learning_sessions', 'study_slots', 'study_schedule_versions',
    'study_day_plans', 'study_skipped_days', 'study_timer',
    'routine_checks',
    'workout_templates', 'template_exercises', 'workout_schedule', 'fitness_days',
    'workout_sessions', 'exercises', 'exercise_sets',
    'foods', 'pg_food_estimates', 'meal_slots', 'meal_templates', 'meal_template_items',
    'weekly_meal_plan', 'nutrition_days', 'meals', 'meal_food_logs', 'water_entries',
    'nutrition_day_notes', 'grocery_items',
    'weight_history',
    'challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections'
  ]::text[]
$$;

-- Tell the user's other devices about changes (Supabase only).
do $$
declare t text;
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['challenge_goals', 'challenge_reviews', 'body_measurements', 'progress_photos', 'weekly_reflections']
    loop
      execute format('alter publication supabase_realtime add table public.%I', t);
    end loop;
  end if;
end
$$;

-- ── Private photo storage ──────────────────────────────────────────────────
-- Never public: there are no public links. A signed-in user reaches only files
-- whose first folder is their own user id, and only names the app makes:
--   <user id>/<file id>.jpg   and   <user id>/<file id>-thumb.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "progress-photos: owner can read" on storage.objects
  for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "progress-photos: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'progress-photos'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(-thumb)?\.jpg$'));
create policy "progress-photos: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'progress-photos'
    and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(-thumb)?\.jpg$'));
create policy "progress-photos: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
