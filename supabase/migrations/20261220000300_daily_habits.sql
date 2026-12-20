-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0003 · Daily habits ("Today's schedule" checklist)
-- ════════════════════════════════════════════════════════════════════════════

create table public.daily_habits (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  habit_date      date not null default current_date,
  title           text not null check (char_length(title) between 1 and 120),
  category        text not null default 'routine'
                  check (category in ('routine', 'fitness', 'nutrition', 'work', 'learning', 'rest')),
  scheduled_time  time,
  sort_order      integer not null default 0,
  is_completed    boolean not null default false,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint daily_habits_unique_per_day unique (user_id, habit_date, title),
  constraint daily_habits_completed_consistent check (completed_at is null or is_completed)
);

comment on table public.daily_habits is 'One row per scheduled activity per day (wake up, gym, office, sleep…).';

-- The unique constraint already indexes (user_id, habit_date, title) for per-day lookups.
create index daily_habits_user_date_time_idx
  on public.daily_habits (user_id, habit_date, scheduled_time);

create trigger daily_habits_set_updated_at
  before update on public.daily_habits
  for each row execute function public.set_updated_at();

alter table public.daily_habits enable row level security;

create policy "daily_habits: owner can read" on public.daily_habits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "daily_habits: owner can insert" on public.daily_habits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "daily_habits: owner can update" on public.daily_habits
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "daily_habits: owner can delete" on public.daily_habits
  for delete to authenticated using (user_id = (select auth.uid()));
