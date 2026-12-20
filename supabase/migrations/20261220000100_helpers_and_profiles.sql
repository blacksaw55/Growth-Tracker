-- ════════════════════════════════════════════════════════════════════════════
-- My Growth Tracker · 0001 · Shared helpers + profiles
-- ════════════════════════════════════════════════════════════════════════════
-- Conventions used by every migration:
--   • Every user-owned table has `user_id uuid not null default auth.uid()`
--     referencing public.profiles(id) ON DELETE CASCADE.
--   • `created_at` / `updated_at` are timestamptz; `updated_at` is maintained
--     by the public.set_updated_at() trigger.
--   • Enumerations are text + CHECK constraints (easy to extend later).
--   • RLS is enabled on every table; policies only allow the signed-in owner.
--     `(select auth.uid())` is used so Postgres evaluates it once per query.
-- ════════════════════════════════════════════════════════════════════════════

-- ── updated_at trigger function ─────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function public.set_updated_at() is 'BEFORE UPDATE trigger: stamps updated_at with now().';

-- ── profiles ────────────────────────────────────────────────────────────────
-- One row per auth user (1:1 with auth.users). Also stores the challenge setup.
create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  full_name              text check (char_length(full_name) <= 120),
  display_name           text check (char_length(display_name) <= 60),
  avatar_url             text,
  timezone               text not null default 'Asia/Kolkata',
  challenge_start_date   date,
  challenge_length_days  smallint not null default 120 check (challenge_length_days between 1 and 366),
  start_weight_kg        numeric(5, 2) check (start_weight_kg between 20 and 400),
  target_weight_kg       numeric(5, 2) check (target_weight_kg between 20 and 400),
  height_cm              numeric(5, 1) check (height_cm between 50 and 260),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on table public.profiles is 'User profile and 120-day challenge settings. 1:1 with auth.users.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles: owner can read"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: owner can insert"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

create policy "profiles: owner can update"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- No DELETE policy: a profile is removed only by deleting the auth user (cascade).

-- ── Auto-create a profile when a user signs up ──────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

comment on function public.handle_new_user() is 'AFTER INSERT on auth.users: creates the matching public.profiles row.';

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
