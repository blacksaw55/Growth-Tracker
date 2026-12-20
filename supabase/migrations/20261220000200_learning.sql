-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0002 · Learning: topics (roadmap) + sessions (daily log)
-- ════════════════════════════════════════════════════════════════════════════

-- ── learning_topics ─────────────────────────────────────────────────────────
-- The roadmap, e.g. Month 1 · "JavaScript + TypeScript" · "JavaScript Closures".
create table public.learning_topics (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month_number       smallint not null check (month_number between 1 and 12),
  track              text not null check (char_length(track) between 1 and 120),
  title              text not null check (char_length(title) between 1 and 200),
  description        text,
  sort_order         integer not null default 0,
  estimated_minutes  integer check (estimated_minutes > 0),
  status             text not null default 'not_started'
                     check (status in ('not_started', 'in_progress', 'completed')),
  started_at         timestamptz,
  completed_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- Lets child tables reference (id, user_id) so a row can never point at another user's topic.
  constraint learning_topics_id_user_key unique (id, user_id),
  constraint learning_topics_completed_has_timestamp
    check (status <> 'completed' or completed_at is not null)
);

comment on table public.learning_topics is 'Learning roadmap: one row per topic, grouped by month and track.';

create index learning_topics_user_month_idx
  on public.learning_topics (user_id, month_number, sort_order);

create trigger learning_topics_set_updated_at
  before update on public.learning_topics
  for each row execute function public.set_updated_at();

-- ── learning_sessions ───────────────────────────────────────────────────────
-- What was planned/done on a given day ("Today's learning" on the dashboard).
create table public.learning_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  topic_id         uuid,
  session_date     date not null default current_date,
  task             text not null check (char_length(task) between 1 and 500),
  planned_minutes  integer check (planned_minutes > 0),
  actual_minutes   integer check (actual_minutes >= 0),
  status           text not null default 'planned'
                   check (status in ('planned', 'completed', 'skipped')),
  notes            text,
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- Same-owner FK. Deleting a topic keeps the session but clears topic_id only.
  constraint learning_sessions_topic_fkey
    foreign key (topic_id, user_id)
    references public.learning_topics (id, user_id)
    on delete set null (topic_id),
  constraint learning_sessions_completed_has_timestamp
    check (status <> 'completed' or completed_at is not null)
);

comment on table public.learning_sessions is 'Daily learning log; feeds learning hours and completed-task counts.';

create index learning_sessions_user_date_idx on public.learning_sessions (user_id, session_date desc);
create index learning_sessions_topic_idx on public.learning_sessions (topic_id) where topic_id is not null;

create trigger learning_sessions_set_updated_at
  before update on public.learning_sessions
  for each row execute function public.set_updated_at();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.learning_topics enable row level security;
alter table public.learning_sessions enable row level security;

create policy "learning_topics: owner can read" on public.learning_topics
  for select to authenticated using (user_id = (select auth.uid()));
create policy "learning_topics: owner can insert" on public.learning_topics
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "learning_topics: owner can update" on public.learning_topics
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "learning_topics: owner can delete" on public.learning_topics
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "learning_sessions: owner can read" on public.learning_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "learning_sessions: owner can insert" on public.learning_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "learning_sessions: owner can update" on public.learning_sessions
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "learning_sessions: owner can delete" on public.learning_sessions
  for delete to authenticated using (user_id = (select auth.uid()));
