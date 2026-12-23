-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0008 · Stage 3: fitness, nutrition and weight
-- ════════════════════════════════════════════════════════════════════════════
-- Aligns the schema with the Stage 3 client model (src/types/fitness.ts,
-- src/types/nutrition.ts, src/types/weight.ts, src/types/preferences.ts) so a
-- Supabase repository can replace the localStorage ones in Stage 4.
-- Not applied anywhere yet.
--
-- Principles (same as the client):
--   • Templates are editable; history is never rewritten. Sessions copy their
--     exercises, and logged foods copy their nutrient values (snapshots).
--   • Nutrient values are approximate and may be NULL ("not estimated", e.g.
--     PG dal/sabzi with unknown recipe and portion).
--   • Every row is owned by one user; RLS = owner only. Child rows use
--     same-owner composite foreign keys so a user can't attach rows to
--     another user's parent.
-- ════════════════════════════════════════════════════════════════════════════

-- ── profiles: goals and food preferences ───────────────────────────────────
-- The calorie target is optional until maintenance calories are known.
alter table public.profiles
  alter column calorie_target drop not null,
  alter column calorie_target drop default,
  alter column protein_target_g set default 120,
  drop column workout_days,  -- replaced by workout_schedule
  add column eggs_enabled              boolean not null default false,
  add column excluded_food_keys        text[]  not null default '{}',
  add column grocery_include_optional  boolean not null default true;

comment on column public.profiles.calorie_target is 'Optional daily kcal target; NULL = not set.';
comment on column public.profiles.excluded_food_keys is 'Foods to avoid; meal options containing them are not planned.';

-- ── workout_templates + template_exercises ─────────────────────────────────
create table public.workout_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  seed_key    text,  -- 'upper-a', 'lower-a', … for the default plan
  name        text not null check (char_length(name) between 1 and 60),
  focus       text not null default '' check (char_length(focus) <= 120),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint workout_templates_id_user_key unique (id, user_id)
);
create unique index workout_templates_user_seed_idx on public.workout_templates (user_id, seed_key) where seed_key is not null;

create table public.template_exercises (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  template_id          uuid not null,
  name                 text not null check (char_length(name) between 1 and 60),
  kind                 text not null default 'reps' check (kind in ('reps', 'time')),
  sets                 smallint not null default 3 check (sets between 1 and 10),
  rep_min              smallint check (rep_min between 1 and 100),
  rep_max              smallint check (rep_max between 1 and 100),
  target_duration_sec  integer check (target_duration_sec between 5 and 3600),
  notes                text not null default '' check (char_length(notes) <= 500),
  sort_order           integer not null default 0,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint template_exercises_template_fkey foreign key (template_id, user_id)
    references public.workout_templates (id, user_id) on delete cascade,
  constraint template_exercises_reps_range check (rep_min is null or rep_max is null or rep_max >= rep_min),
  constraint template_exercises_kind_target check (
    (kind = 'reps' and rep_min is not null and rep_max is not null) or (kind = 'time' and target_duration_sec is not null))
);
create index template_exercises_template_idx on public.template_exercises (template_id, sort_order);

-- ── workout_schedule: the editable weekly plan ─────────────────────────────
-- Default: Mon Upper A, Tue Lower A, Wed recovery, Thu Upper B, Fri recovery, Sat Lower B, Sun rest.
create table public.workout_schedule (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  weekday      smallint not null check (weekday between 0 and 6),  -- 0 = Sunday
  kind         text not null check (kind in ('workout', 'recovery', 'rest')),
  template_id  uuid,
  title        text not null check (char_length(title) between 1 and 60),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint workout_schedule_one_per_day unique (user_id, weekday),
  constraint workout_schedule_template_fkey foreign key (template_id, user_id)
    references public.workout_templates (id, user_id) on delete set null (template_id),
  constraint workout_schedule_template_only_on_gym_days check (kind = 'workout' or template_id is null)
);

-- ── fitness_days: the plan pinned per date + recovery ticks ─────────────────
-- Changing the schedule later never changes what a past day was.
create table public.fitness_days (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day               date not null,
  kind              text not null check (kind in ('workout', 'recovery', 'rest')),
  template_seed     text,
  title             text not null check (char_length(title) between 1 and 60),
  recovery_done     boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint fitness_days_one_per_date unique (user_id, day)
);

-- ── workout_sessions / exercises: in-progress sessions, per-set logging ─────
alter table public.workout_sessions drop constraint workout_sessions_status_check;
alter table public.workout_sessions
  add constraint workout_sessions_status_check check (status in ('in_progress', 'completed', 'planned', 'skipped')),
  add column template_id      uuid,
  add column active_seconds   integer not null default 0 check (active_seconds between 0 and 14400),
  -- Set while the timer runs; NULL while paused or finished. Paused time is not counted.
  add column running_since    timestamptz,
  add column is_quick         boolean not null default false,  -- ticked done without logging sets
  add constraint workout_sessions_template_fkey foreign key (template_id, user_id)
    references public.workout_templates (id, user_id) on delete set null (template_id);

-- Only one unfinished workout at a time (it resumes after a refresh).
create unique index workout_sessions_one_in_progress_idx on public.workout_sessions (user_id) where status = 'in_progress';

alter table public.exercises
  add column kind                 text not null default 'reps' check (kind in ('reps', 'time')),
  add column target_sets          smallint check (target_sets between 1 and 10),
  add column rep_min              smallint check (rep_min between 1 and 100),
  add column rep_max              smallint check (rep_max between 1 and 100),
  add column target_duration_sec  integer check (target_duration_sec between 5 and 3600),
  add column is_completed         boolean not null default false,
  add constraint exercises_id_user_key unique (id, user_id);

comment on column public.exercises.sets is 'Stage 1 summary column; Stage 3 logs each set in exercise_sets.';

create table public.exercise_sets (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  exercise_id       uuid not null,
  set_number        smallint not null check (set_number between 1 and 20),
  reps              smallint check (reps between 0 and 200),
  weight_kg         numeric(6, 2) check (weight_kg between 0 and 500),
  duration_seconds  integer check (duration_seconds between 0 and 3600),
  is_done           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint exercise_sets_exercise_fkey foreign key (exercise_id, user_id)
    references public.exercises (id, user_id) on delete cascade,
  constraint exercise_sets_number_unique unique (exercise_id, set_number)
);
comment on table public.exercise_sets is 'Actual sets: weight and reps (or time). Weights are never increased automatically.';

-- ── foods: custom foods (built-in foods ship with the app) ─────────────────
create table public.foods (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  food_key    text not null,  -- what meal rows reference; built-ins use the app's keys ('paneer', …)
  name        text not null check (char_length(name) between 1 and 60),
  unit        text not null check (unit in ('g', 'ml', 'piece')),
  per_amount  numeric(7, 1) not null check (per_amount > 0),  -- values are per 100 g/ml or per 1 piece
  kcal        numeric(7, 1) check (kcal >= 0),       -- NULL = not estimated
  protein_g   numeric(6, 1) check (protein_g >= 0),  -- NULL = not estimated
  food_state  text not null default 'ready' check (food_state in ('raw', 'cooked', 'ready')),
  category    text not null default 'other',
  piece_label text check (char_length(piece_label) <= 60),
  note        text check (char_length(note) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint foods_user_key unique (user_id, food_key)
);
comment on table public.foods is 'Custom foods. Approximate values; raw/cooked state is explicit.';

-- ── meal_slots: timings and which days a meal applies to ───────────────────
create table public.meal_slots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  slot_key    text not null check (slot_key in ('pre_workout', 'morning_snack', 'breakfast', 'lunch', 'evening_snack', 'dinner', 'night_snack')),
  label       text not null check (char_length(label) between 1 and 40),
  meal_time   time not null,
  is_optional boolean not null default false,
  is_pg       boolean not null default false,  -- provided by the PG; staples are not shopped for
  applies_on  text not null default 'all' check (applies_on in ('workout', 'non-workout', 'all')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint meal_slots_one_per_key unique (user_id, slot_key)
);

-- ── meal_templates + items, and the 7-day rotation ─────────────────────────
create table public.meal_templates (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  seed_key       text,
  slot_key       text not null,
  name           text not null check (char_length(name) between 1 and 80),
  prep           text not null default '' check (char_length(prep) <= 600),
  requires_eggs  boolean not null default false,
  is_custom      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint meal_templates_id_user_key unique (id, user_id)
);
create unique index meal_templates_user_seed_idx on public.meal_templates (user_id, seed_key) where seed_key is not null;

create table public.meal_template_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  template_id  uuid not null,
  food_key     text not null,
  quantity     numeric(7, 1) not null check (quantity > 0),
  is_optional  boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint meal_template_items_template_fkey foreign key (template_id, user_id)
    references public.meal_templates (id, user_id) on delete cascade
);
create index meal_template_items_template_idx on public.meal_template_items (template_id, sort_order);

create table public.weekly_meal_plan (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  weekday      smallint not null check (weekday between 0 and 6),
  slot_key     text not null,
  template_id  uuid not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint weekly_meal_plan_one_per_slot unique (user_id, weekday, slot_key),
  constraint weekly_meal_plan_template_fkey foreign key (template_id, user_id)
    references public.meal_templates (id, user_id) on delete cascade
);

-- ── meals: one row per planned meal per day, with what was eaten ───────────
alter table public.meals drop constraint meals_meal_type_check;
alter table public.meals
  add constraint meals_meal_type_check check (meal_type in
    ('pre_workout', 'morning_snack', 'breakfast', 'lunch', 'evening_snack', 'dinner', 'night_snack', 'before_bed', 'other')),
  add column status         text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  add column is_optional    boolean not null default false,
  add column template_seed  text,
  -- Snapshot of the planned foods (with nutrient values) when the day was planned.
  add column planned_items  jsonb not null default '[]'::jsonb check (jsonb_typeof(planned_items) = 'array'),
  add constraint meals_id_user_key unique (id, user_id),
  add constraint meals_optional_skip check (status <> 'skipped' or is_optional);

comment on column public.meals.calories is 'Stage 1 column; Stage 3 derives totals from meal_food_logs.';

-- Actual consumption: edited portions and extra foods. Nutrient values are
-- copied so editing the food database later doesn't change past days.
create table public.meal_food_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  log_date    date not null,
  meal_id     uuid,  -- NULL = extra food outside a planned meal
  food_key    text not null,
  food_name   text not null check (char_length(food_name) between 1 and 60),
  unit        text not null check (unit in ('g', 'ml', 'piece')),
  per_amount  numeric(7, 1) not null check (per_amount > 0),
  kcal        numeric(7, 1) check (kcal >= 0),
  protein_g   numeric(6, 1) check (protein_g >= 0),
  quantity    numeric(7, 1) not null check (quantity > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint meal_food_logs_meal_fkey foreign key (meal_id, user_id)
    references public.meals (id, user_id) on delete cascade
);
create index meal_food_logs_user_date_idx on public.meal_food_logs (user_id, log_date);

-- ── grocery_weeks: purchased ticks and manual quantities ───────────────────
create table public.grocery_weeks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  week_start   date not null check (extract(isodow from week_start) = 1),  -- Monday
  purchased    text[] not null default '{}',
  adjustments  jsonb  not null default '{}'::jsonb check (jsonb_typeof(adjustments) = 'object'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint grocery_weeks_one_per_week unique (user_id, week_start)
);

-- ── weight_history: realistic bounds (matches the app's 30–250 kg) ─────────
alter table public.weight_history
  add constraint weight_history_realistic check (weight_kg between 30 and 250);

-- ── updated_at triggers + owner-only RLS for every new table ───────────────
do $$
declare t text;
begin
  foreach t in array array['workout_templates', 'template_exercises', 'workout_schedule', 'fitness_days', 'exercise_sets',
                           'foods', 'meal_slots', 'meal_templates', 'meal_template_items', 'weekly_meal_plan',
                           'meal_food_logs', 'grocery_weeks']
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
