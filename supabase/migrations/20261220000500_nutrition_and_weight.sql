-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0005 · Nutrition (meals) + body weight history
-- ════════════════════════════════════════════════════════════════════════════

-- ── meals ───────────────────────────────────────────────────────────────────
create table public.meals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  meal_date       date not null default current_date,
  meal_type       text not null
                  check (meal_type in ('pre_workout', 'breakfast', 'lunch', 'evening_snack', 'dinner', 'before_bed', 'other')),
  scheduled_time  time,
  description     text not null default '' check (char_length(description) <= 500),
  calories        integer check (calories >= 0),
  protein_g       numeric(6, 1) check (protein_g >= 0),
  carbs_g         numeric(6, 1) check (carbs_g >= 0),
  fat_g           numeric(6, 1) check (fat_g >= 0),
  is_completed    boolean not null default false,
  completed_at    timestamptz,
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint meals_completed_consistent check (completed_at is null or is_completed)
);

comment on table public.meals is 'Planned/eaten meals per day; feeds "Today''s diet" and diet consistency.';

-- One of each named meal per day; any number of 'other' meals.
create unique index meals_one_named_meal_per_day_idx
  on public.meals (user_id, meal_date, meal_type)
  where meal_type <> 'other';

create index meals_user_date_idx on public.meals (user_id, meal_date, scheduled_time);

create trigger meals_set_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

-- ── weight_history ──────────────────────────────────────────────────────────
create table public.weight_history (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  measured_on   date not null default current_date,
  weight_kg     numeric(5, 2) not null check (weight_kg between 20 and 400),
  body_fat_pct  numeric(4, 1) check (body_fat_pct between 0 and 100),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  -- One weigh-in per day; also serves as the (user_id, measured_on) index.
  constraint weight_history_one_per_day unique (user_id, measured_on)
);

comment on table public.weight_history is 'Body-weight log. Latest row = "Current weight" on the dashboard.';

create trigger weight_history_set_updated_at
  before update on public.weight_history
  for each row execute function public.set_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.meals enable row level security;
alter table public.weight_history enable row level security;

create policy "meals: owner can read" on public.meals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "meals: owner can insert" on public.meals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "meals: owner can update" on public.meals
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "meals: owner can delete" on public.meals
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "weight_history: owner can read" on public.weight_history
  for select to authenticated using (user_id = (select auth.uid()));
create policy "weight_history: owner can insert" on public.weight_history
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "weight_history: owner can update" on public.weight_history
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "weight_history: owner can delete" on public.weight_history
  for delete to authenticated using (user_id = (select auth.uid()));
