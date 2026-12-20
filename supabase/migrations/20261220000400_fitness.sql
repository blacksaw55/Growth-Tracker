-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0004 · Fitness: workout sessions + exercises
-- ════════════════════════════════════════════════════════════════════════════

-- ── workout_sessions ────────────────────────────────────────────────────────
create table public.workout_sessions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  session_date      date not null default current_date,
  title             text not null default 'Workout' check (char_length(title) between 1 and 120),
  workout_type      text not null default 'strength'
                    check (workout_type in ('strength', 'cardio', 'mobility', 'sports', 'other')),
  status            text not null default 'planned'
                    check (status in ('planned', 'completed', 'skipped')),
  started_at        timestamptz,
  ended_at          timestamptz,
  duration_minutes  integer check (duration_minutes >= 0),
  perceived_effort  smallint check (perceived_effort between 1 and 10),
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint workout_sessions_id_user_key unique (id, user_id),
  constraint workout_sessions_time_order check (ended_at is null or started_at is null or ended_at >= started_at)
);

comment on table public.workout_sessions is 'One gym/cardio session; feeds the weekly workout count.';

create index workout_sessions_user_date_idx on public.workout_sessions (user_id, session_date desc);

create trigger workout_sessions_set_updated_at
  before update on public.workout_sessions
  for each row execute function public.set_updated_at();

-- ── exercises ───────────────────────────────────────────────────────────────
-- Exercises performed inside a session (one row per exercise; sets summarised).
create table public.exercises (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  workout_session_id  uuid not null,
  name                text not null check (char_length(name) between 1 and 120),
  muscle_group        text check (char_length(muscle_group) <= 60),
  sort_order          integer not null default 0,
  sets                smallint check (sets > 0),
  reps                smallint check (reps > 0),
  weight_kg           numeric(6, 2) check (weight_kg >= 0),
  duration_seconds    integer check (duration_seconds >= 0),
  distance_meters     numeric(8, 1) check (distance_meters >= 0),
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  -- Same-owner FK; deleting a session deletes its exercises.
  constraint exercises_workout_session_fkey
    foreign key (workout_session_id, user_id)
    references public.workout_sessions (id, user_id)
    on delete cascade
);

comment on table public.exercises is 'Exercises within a workout session (sets/reps/weight or time/distance).';

create index exercises_session_order_idx on public.exercises (workout_session_id, sort_order);
-- "Show my bench press history" style lookups.
create index exercises_user_name_idx on public.exercises (user_id, lower(name));

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function public.set_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.workout_sessions enable row level security;
alter table public.exercises enable row level security;

create policy "workout_sessions: owner can read" on public.workout_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "workout_sessions: owner can insert" on public.workout_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "workout_sessions: owner can update" on public.workout_sessions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "workout_sessions: owner can delete" on public.workout_sessions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "exercises: owner can read" on public.exercises
  for select to authenticated using (user_id = (select auth.uid()));
create policy "exercises: owner can insert" on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "exercises: owner can update" on public.exercises
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "exercises: owner can delete" on public.exercises
  for delete to authenticated using (user_id = (select auth.uid()));
