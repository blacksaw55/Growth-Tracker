-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0009 · Stage 3.1: water, food notes, PG estimates
-- ════════════════════════════════════════════════════════════════════════════
-- Matches the Stage 3.1 client model (DayNutrition.water / notes / mealNotes,
-- NutritionState.pgEstimates, Preferences.waterTargetMl). Not applied anywhere
-- yet; the app still stores everything in the browser until Stage 4.
-- ════════════════════════════════════════════════════════════════════════════

-- ── profiles: daily water target ───────────────────────────────────────────
alter table public.profiles
  add column water_target_ml integer not null default 3000 check (water_target_ml between 500 and 8000);

-- ── water_entries: quick-add drinks ────────────────────────────────────────
-- Water that is part of a meal (e.g. the pre-workout glass) is NOT stored
-- here; it is counted from meal_food_logs / the meal plan, so it is never
-- counted twice.
create table public.water_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  log_date    date not null,
  ml          integer not null check (ml between 10 and 2000),
  logged_at   timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index water_entries_user_date_idx on public.water_entries (user_id, log_date, logged_at);

-- ── nutrition_day_notes: digestion and food availability, per date ─────────
create table public.nutrition_day_notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  note_date     date not null,
  digestion     text not null default '' check (char_length(digestion) <= 1000),
  availability  text not null default '' check (char_length(availability) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint nutrition_day_notes_one_per_date unique (user_id, note_date)
);

-- ── meals: a personal note per meal ────────────────────────────────────────
alter table public.meals
  add column personal_note text not null default '' check (char_length(personal_note) <= 1000);

-- ── pg_food_estimates: your own values for PG food portions ────────────────
-- NULL = no estimate for that value. Logged foods copy the values and a flag
-- (meal_food_logs.is_user_estimate), so later edits never change past days.
create table public.pg_food_estimates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  food_key    text not null,  -- 'pg-dal', 'pg-sabzi', 'roti', …
  kcal        numeric(6, 1) check (kcal between 0 and 900),
  protein_g   numeric(5, 1) check (protein_g between 0 and 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint pg_food_estimates_one_per_food unique (user_id, food_key),
  constraint pg_food_estimates_not_empty check (kcal is not null or protein_g is not null)
);

alter table public.meal_food_logs
  add column is_user_estimate boolean not null default false;

-- ── updated_at triggers + owner-only RLS ───────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['water_entries', 'nutrition_day_notes', 'pg_food_estimates']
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
