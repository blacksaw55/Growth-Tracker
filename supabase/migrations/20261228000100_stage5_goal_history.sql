-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0012 · Stage 5: goal history
-- ════════════════════════════════════════════════════════════════════════════
-- Adds ONE table. No existing table, row, column or policy is changed.
--
-- Each row is the full set of goals that applied from a date until the next
-- row, so changing a target never changes how earlier days are judged.
-- Goals set before this existed are not known and are not invented here.
-- ════════════════════════════════════════════════════════════════════════════

create table public.goal_versions (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  effective_from         date not null,
  protein_target_g       integer not null check (protein_target_g between 0 and 1000),
  calorie_target         integer check (calorie_target between 0 and 20000),
  water_target_ml        integer not null check (water_target_ml between 0 and 20000),
  weekly_goal_minutes    integer not null check (weekly_goal_minutes between 0 and 10080),
  weekly_topic_goal      smallint not null check (weekly_topic_goal between 0 and 50),
  start_weight_kg        numeric(5, 1) not null check (start_weight_kg > 0),
  target_weight_kg       numeric(5, 1) not null check (target_weight_kg > 0),
  challenge_start_date   date not null,
  challenge_length_days  integer not null check (challenge_length_days between 1 and 366),
  client_id              text not null constraint goal_versions_client_id_len check (char_length(client_id) between 1 and 200),
  version                bigint not null default 1,
  deleted_at             timestamptz,
  position               integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
comment on table public.goal_versions is 'The goals that applied from effective_from until the next version (Stage 5).';

create unique index goal_versions_user_client_idx on public.goal_versions (user_id, client_id);
create index goal_versions_user_updated_idx on public.goal_versions (user_id, updated_at);

create trigger goal_versions_set_updated_at before update on public.goal_versions
  for each row execute function public.set_updated_at();

-- Owner-only, like every other table.
alter table public.goal_versions enable row level security;
create policy "goal_versions: owner can read" on public.goal_versions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "goal_versions: owner can insert" on public.goal_versions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "goal_versions: owner can update" on public.goal_versions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "goal_versions: owner can delete" on public.goal_versions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.goal_versions from public, anon, authenticated;
grant select, insert, update, delete on table public.goal_versions to authenticated;

-- sync_push / sync_pull accept the tables listed here. Same list plus the new
-- table (its grants are kept by "create or replace").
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
    'weight_history'
  ]::text[]
$$;

-- Tell the user's other devices about changes (Supabase only).
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.goal_versions;
  end if;
end
$$;
