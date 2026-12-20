-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0006 · Stage 2: learning planner + preferences
-- ════════════════════════════════════════════════════════════════════════════
-- Aligns the schema with the Stage 2 client model (src/types/learning.ts,
-- src/types/preferences.ts) so a Supabase repository can replace the
-- localStorage one without data loss. Not applied anywhere yet.
-- ════════════════════════════════════════════════════════════════════════════

-- ── profiles: nutrition targets + gym plan ─────────────────────────────────
alter table public.profiles
  add column calorie_target    integer  not null default 2800 check (calorie_target between 1200 and 6000),
  add column protein_target_g  integer  not null default 115  check (protein_target_g between 30 and 300),
  -- JS weekday numbers: 0 = Sunday … 6 = Saturday. Default: Mon, Tue, Thu, Sat.
  add column workout_days      smallint[] not null default '{1,2,4,6}'
    check (workout_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]);

-- ── learning_topics: week, priority, notes, custom flag ────────────────────
alter table public.learning_topics
  add column week_number  smallint not null default 1 check (week_number between 1 and 6),
  add column priority     text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  add column notes        text not null default '' check (char_length(notes) <= 5000),
  -- Seeded roadmap topics have is_custom = false and a stable seed_key; only custom topics may be deleted by the app.
  add column is_custom    boolean not null default true,
  add column seed_key     text;

create unique index learning_topics_user_seed_key_idx
  on public.learning_topics (user_id, seed_key)
  where seed_key is not null;

drop index public.learning_topics_user_month_idx;
create index learning_topics_user_month_week_idx
  on public.learning_topics (user_id, month_number, week_number, sort_order);

-- ── learning_sessions: precise duration + source ───────────────────────────
-- Timer sessions are tracked to the second; `task` becomes optional because
-- a session is now always attached to a topic (or detached when one is deleted).
alter table public.learning_sessions
  alter column task drop not null,
  add column duration_seconds  integer not null default 0 check (duration_seconds >= 0),
  add column source            text not null default 'manual' check (source in ('timer', 'manual')),
  add column started_at        timestamptz;

-- ── study_slots: the editable weekly study schedule ────────────────────────
create table public.study_slots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  start_time  time not null,
  end_time    time not null,
  kind        text not null default 'study' check (kind in ('study', 'revision', 'project', 'review')),
  label       text not null check (char_length(label) between 1 and 40),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint study_slots_time_order check (end_time > start_time)
  -- Overlap between slots of the same day is validated in the app; an
  -- exclusion constraint would need the btree_gist extension.
);

comment on table public.study_slots is 'Recurring weekly study windows. Learning is planned only inside these slots.';

create index study_slots_user_weekday_idx on public.study_slots (user_id, weekday, start_time);

create trigger study_slots_set_updated_at
  before update on public.study_slots
  for each row execute function public.set_updated_at();

alter table public.study_slots enable row level security;

create policy "study_slots: owner can read" on public.study_slots
  for select to authenticated using (user_id = (select auth.uid()));
create policy "study_slots: owner can insert" on public.study_slots
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "study_slots: owner can update" on public.study_slots
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "study_slots: owner can delete" on public.study_slots
  for delete to authenticated using (user_id = (select auth.uid()));
