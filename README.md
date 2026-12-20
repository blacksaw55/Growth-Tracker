# My Growth Tracker

A personal productivity app for a **120-day career and fitness journey**: daily schedule, technical learning, gym and diet, all in one dark, minimal SaaS-style UI.

| Stage | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, dashboard UI, responsive layout, database design | ✅ |
| 2 | Learning management module, local persistence, dashboard data fixes | ✅ |
| 2.1 | Study planner, study guides, interview drills, challenge settings, mobile UX | ✅ (this version) |
| 3 | Supabase auth and sync (see the roadmap below) | next |

> **Preview mode.** There is no sign-in yet. All data is saved in **this browser's localStorage**. A small "Preview mode" marker in the header says so. Clearing site data resets the app.

---

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Vue 3 (Composition API, `<script setup>`), TypeScript (strict + `noUncheckedIndexedAccess`) |
| Build | Vite 8 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`), design tokens in `src/style.css` |
| State | Pinia (setup stores) |
| Persistence | Own repository layer over `localStorage` (no extra dependency). Supabase-ready |
| Routing | Vue Router |
| Charts | Chart.js (tree-shaken: bar chart only), wrapped once in `BarChart.vue` |
| Icons | Lucide (`@lucide/vue`, the maintained successor of `lucide-vue-next`) |
| Database (Stage 3) | Supabase PostgreSQL. Migrations are in `supabase/migrations` |

No dependencies were added in Stage 2.

## Getting started

Requirements: **Node.js 20.19+ or 22.12+** (needed by Vite 8) and npm.

```bash
npm install        # install dependencies
npm run dev        # dev server → http://localhost:5173
npm run build      # type-check (vue-tsc) + production build → dist/
npm run preview    # serve the production build locally
```

The app uses HTML5 history routing (`/learning`, `/settings` …). When you deploy, configure the host to serve `index.html` for unknown paths (SPA fallback).

---

## Features

### Dashboard (`/`)
- **Header:** greeting, date, challenge day, and the subtle *Preview mode* marker.
- **Progress cards:**
  - **Challenge day:** counted from the first day the app was opened in this browser.
  - **Learning:** topics completed out of 66.
  - **Gym:** workouts done this week against the 4-day plan.
  - **Weight:** the starting baseline, marked as such.
- **Today's schedule:** built for the actual weekday.
  - **Gym:** only on **Mon / Tue / Thu / Sat**. Other days show a "Rest day" badge.
  - **Work:** "Office" on Mon / Tue / Thu, "Work from home" on Wed / Fri, nothing at weekends.
  - **Study blocks:** come from the editable study schedule.
  - **Saving:** ticks are saved **per date**.
- **Today's learning:** the same card as on the Learning page. It shows today's topic, estimate, today's study slots, time studied, status, Mark complete / Undo, and **Open Learning**.
- **Today's diet:**
  - **Meals:** a vegetarian plan with optional eggs and no protein powder. The pre-workout snack appears only on gym days.
  - **Targets:** defaults are 2,800 kcal and 115 g protein. Change them with the **Targets** button. Nothing is hard-coded in the UI.
- **Weekly overview:** built **only from tracked data**:
  - **Learning hours:** taken from study sessions.
  - **Gym:** from the "Gym" ticks.
  - **Diet and completion:** from the saved daily checklists.
  - **Untracked days:** days before the challenge started, or still ahead, show as "not tracked". No sample statistics remain.

### Learning (`/learning`)
- **Overview:**
  - **Position:** current month, week and technology.
  - **Totals:** overall roadmap completion, completed and pending topics, total learning hours (plus today and this week).
  - **Streak:** current and best learning streak.
- **Today's task:** pinned for the day (it doesn't jump when you finish it). After completion it shows "Up next".
- **Study timer:**
  - **Controls:** start, pause, resume, stop & save, discard (two-step).
  - **Topic:** each session is saved against the selected topic.
  - **Refreshes:** the timer works from timestamps, so a **running timer survives a refresh**.
  - **Totals:** shows today's and this week's study time.
- **120-day roadmap:** 4 months → 4 weeks, with progress for the whole roadmap, each month and each week. Clicking a month or week filters the planner.
- **Weekly learning hours chart:** studied (timer + logged) against planned slot hours, Mon–Sun.
- **Weekly planner:**
  - **Filters:** month, week and status (*Completed* is the "completed tasks" view).
  - **Topic fields:** each topic has a title, description, estimated duration, priority, completion status, notes and progress.
  - **Actions:** mark complete / undo, add custom topics, edit any topic, delete custom topics (with confirmation).
  - **Notes:** saved automatically.
  - **Study time:** record time manually, and remove individual sessions.
- **Capacity rule:** a week can't be planned beyond the weekly study slots. Adding or editing a topic that would overflow is rejected, and the error says the maximum that fits. If you shrink the schedule later, any week that now overflows is flagged.
- **Weekly study schedule (editable):**

  | Day | Default slots |
  | --- | --- |
  | Mon, Tue, Thu (office) | 8:00 – 9:30 PM study |
  | Wed, Fri (WFH) | 9:15 – 10:00 AM revision · 8:00 – 9:15 PM project work |
  | Sat | 10:30 AM – 12:30 PM deep project development |
  | Sun | 10:00 – 11:30 AM revision & weekly review |

  The total is 12 h per week. The editor checks times, names and overlaps, and has *Reset to default*.

### Stage 2.1: less deciding, more doing
- **Study planner** (`src/services/planner.ts`, pure functions with no Vue code):
  - **Filling days:** it fills each day's study slots in roadmap order and never plans more than a day's slots.
  - **Splitting:** large topics are split across days ("part 2 of 3"); pieces shorter than 15 min are never created.
  - **Roadmap weeks:** a topic is never planned before its roadmap week, so spare time in a week becomes flex time (catch-up, revision, interview drill).
  - **Today stays fixed:** today's plan is *pinned* when the day starts, so studying or finishing a topic doesn't reshuffle the day.
  - **Missed work:** anything missed is carried forward and marked "Carried over from …"; it is never marked complete for you.
  - **Rescheduling:** *Move to tomorrow* (postpone a topic) and *Skip today* each have an undo.
  - **Today and tomorrow:** the Today's task card shows today's blocks and tomorrow's plan (or the next study day).
  - **Planned vs actual:** planned time (from estimates) and actual time (from sessions) are tracked separately.
  - **Plan outlook:** shows *On track*, *Using buffer* or *Behind*.
- **Session split:** each block is split into concept / practical / interview / revision. A 90-min study slot is 25 / 35 / 20 / 10; other lengths scale (rounded to 5 min), and revision, project and review slots lean towards their purpose.
- **Study guides** (`src/data/guides/month1–4.ts`): every seeded topic has objectives, concepts, resources, exercises, interview questions, an expected outcome and completion criteria.
  - **Resources:** official docs only (MDN, TypeScript Handbook, react.dev, nodejs.org, PostgreSQL, OWASP, RFCs and so on).
  - **Link check:** every non-LeetCode URL was checked and resolves. LeetCode blocks automated checks, so its 16 problem links use the canonical problem slugs.
- **Interview drills:** each of the 16 weeks has a small drill done inside the interview part of each session (no extra time). It includes:
  - JavaScript or framework questions
  - a "build it without libraries" coding problem
  - a DSA fundamental that gets harder week by week (arrays → hashing → two pointers → … → graphs → DP)
  - project-explanation practice
- **Challenge settings** (Settings page):
  - start date
  - length (default 120 days; minimum 112, the 16 core weeks)
  - time zone (default **Asia/Kolkata**; "today" is always the date in this zone)
  - weekly study-hours goal (capped at the schedule's slot hours)
  - topics per week
  - the study schedule editor
- **Phases:**
  - **Core:** days 1–112 are the 16 core weeks.
  - **Buffer:** days 113–120 are buffer days for catch-up, revision, project completion and mock interviews.
  - **Elapsed vs completed:** challenge days *elapsed* and topics *completed* are shown as separate numbers.
- **Mobile:**
  - **Order:** Today's task and the timer come first, followed by a single compact overview panel.
  - **Collapsible sections:** the planner (current week only by default), roadmap, analytics and schedule collapse. On phones only the planner starts open. Desktop keeps the Stage 2 layout.
- **Data safety:**
  - **Upgrades:** stored data is upgraded from version 1 to 2 automatically. A backup copy is kept, and nothing you entered is dropped.
  - **Duplicate sessions:** a timer run saves exactly one session (its id comes from the start time), and a double-clicked manual log is refused.
  - **Forgotten timers:** they are capped at 10 h.
  - **Multiple tabs:** a second open tab picks up the other tab's changes instead of overwriting them.

### Roadmap content
66 seeded topics: **M1** JavaScript + TypeScript · **M2** React + TypeScript · **M3** Backend Development · **M4** Full Stack + AI. Each week's estimates fit within 12 h; the largest week, M4 W4, is exactly 12 h. The topics live in `src/data/learningRoadmap.ts`.

---

## Architecture

```
src/
  components/
    common/      AppBadge, AppButton (+ button.ts), BarChart, BaseCard, BaseDialog,
                 CheckboxControl, ComingSoon, EmptyState, PageHeader, PageSkeleton,
                 PreviewModeBadge, ProgressBar, StatCard
    layout/      AppLayout (initialises stores, loading + storage-error states), AppSidebar,
                 AppTopbar, MobileNav, AppLogo
    dashboard/   DashboardHeader, ProgressOverview, TodaySchedule, ScheduleItemRow,
                 TodayDiet, MealCard, NutritionTargetsDialog, WeeklyOverview, WeeklyActivityChart
    learning/    LearningOverview, TodayLearningCard, StudyTimer, RoadmapTimeline,
                 LearningProgressChart, LearningFilters, WeeklyLearningCard, LearningTaskCard,
                 LearningNotes, LogTimeForm, TopicFormDialog, TopicStatusBadge,
                 StudyScheduleCard, StudyScheduleDialog
  composables/   useNow (shared clock + todayISO), useGreeting
  data/          learningRoadmap, defaultStudySchedule, mealPlan, dailyRoutine   ← templates/seeds, not progress
  services/
    persistence/ repository.ts (interface), localStorageRepository.ts, autosave.ts,
                 validators.ts, index.ts (the 3 repositories)
  stores/        preferences, learning, dashboard
  types/         common, dashboard, learning, preferences, chart
  utils/         date, progress, id, chartTheme
  views/         DashboardView, LearningView, + placeholders (Fitness, Progress, Settings)
```

### State and persistence

```
UI components ──► Pinia stores ──► Repository<T> (interface) ──► localStorageRepository  (Stage 2)
                                                             └─► supabaseRepository      (Stage 3, same interface)
```

- **Stores never touch `localStorage` directly.** Each store calls `load()` once in `init()`, then saves through `createAutosave()`. Saves are debounced by 300 ms and flushed on `pagehide` / `visibilitychange`, so a quick refresh never loses an edit.
- **Repositories are async** (`Promise`-based), so a network-backed implementation can replace them without changing any store or component.
- **Stored data:**
  - **Envelope:** stored as `{ version, savedAt, data }` under `my-growth-tracker:<key>`.
  - **Validation:** checked by runtime type guards when it is read back.
  - **Bad data:** anything corrupt or unrecognised is **backed up** (`…:backup:<timestamp>`) before the app falls back to defaults.
- **Loading and errors:** `AppLayout` initialises `preferences` first, then `learning` and `dashboard`. It shows a skeleton while loading, and a warning banner if storage is unavailable or full.

| Store | Persisted key | Holds |
| --- | --- | --- |
| `preferences` (v2) | `preferences` | name, challenge start date, length and time zone, weekly goals, weights, calorie and protein targets, gym days |
| `learning` (v2) | `learning` | topics, study sessions, study slots, timer state, pinned daily plans (60 days), skipped days, postponed topics |
| `dashboard` | `daily-log` | per-date ticked schedule items and meals (kept for 400 days) |

### How the dashboard and the Learning page stay in sync
Both read the same `learning` store. Completing a topic on either page updates the other at once. The dashboard schedule's study blocks come from `learning.schedule`, and the weekly learning hours come from `learning`'s sessions.

---

## Database architecture (Supabase / PostgreSQL)

The migrations in `supabase/migrations/` are **written and verified but not connected**.

| File | Contents |
| --- | --- |
| `20261220000100_helpers_and_profiles.sql` | `set_updated_at()` trigger, `profiles`, auto-create a profile on sign-up |
| `20261220000200_learning.sql` | `learning_topics`, `learning_sessions` |
| `20261220000300_daily_habits.sql` | `daily_habits` |
| `20261220000400_fitness.sql` | `workout_sessions`, `exercises` |
| `20261220000500_nutrition_and_weight.sql` | `meals`, `weight_history` |
| `20261221000100_stage2_learning_planner.sql` | **Stage 2:** `profiles` calorie/protein targets and `workout_days`. `learning_topics` week, priority, notes, `is_custom`, `seed_key`. `learning_sessions` `duration_seconds`, `source`, `started_at`. New **`study_slots`** table with RLS |

### Entity relationships

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 (cascade)"
    PROFILES ||--o{ LEARNING_TOPICS : owns
    PROFILES ||--o{ LEARNING_SESSIONS : owns
    PROFILES ||--o{ STUDY_SLOTS : owns
    PROFILES ||--o{ DAILY_HABITS : owns
    PROFILES ||--o{ WORKOUT_SESSIONS : owns
    PROFILES ||--o{ EXERCISES : owns
    PROFILES ||--o{ MEALS : owns
    PROFILES ||--o{ WEIGHT_HISTORY : owns
    LEARNING_TOPICS ||--o{ LEARNING_SESSIONS : "topic (set null)"
    WORKOUT_SESSIONS ||--o{ EXERCISES : "session (cascade)"
```

### Client model → table mapping

| Client (TypeScript) | Table |
| --- | --- |
| `Preferences` | `profiles` |
| `LearningTopic` (`month`, `week`, `priority`, `notes`, `isCustom`, `completedAt`) | `learning_topics` (`month_number`, `week_number`, `priority`, `notes`, `is_custom`, `completed_at`, `status`). Seeded topics use `seed_key` = the client id, e.g. `m1-w1-closures` |
| `StudySession` | `learning_sessions` (`duration_seconds`, `source`, `session_date`, `started_at`) |
| `StudySlot` | `study_slots` |
| `DailyLog` (ticked items and meals per date) | `daily_habits.is_completed` and `meals.is_completed` |

### Tables

| Table | Purpose | Notable constraints / indexes |
| --- | --- | --- |
| `profiles` | User, challenge setup, nutrition targets, gym days | Auto-created by the `on_auth_user_created` trigger. Targets range-checked. `workout_days ⊆ {0..6}` |
| `learning_topics` | Roadmap topics (month → week) | `status` / `priority` CHECKs. Completed rows need `completed_at`. Unique `(user_id, seed_key)`. Index `(user_id, month_number, week_number, sort_order)` |
| `learning_sessions` | Study time per topic/day | Same-owner FK to topics, `on delete set null (topic_id)`. Index `(user_id, session_date desc)` |
| `study_slots` | Weekly study windows | `end_time > start_time`. Index `(user_id, weekday, start_time)`. The app checks for overlaps |
| `daily_habits` | Daily schedule checklist | Unique `(user_id, habit_date, title)` |
| `workout_sessions` / `exercises` | Gym log | Same-owner FK, cascade |
| `meals` | Planned/eaten meals | One of each named meal per day (partial unique index) |
| `weight_history` | Weigh-ins | Unique `(user_id, measured_on)` |

### Conventions
- **Keys:** `uuid` primary keys. `user_id uuid not null default auth.uid()` → `profiles(id) on delete cascade` on every user-owned table.
- **Same-owner foreign keys:** composite `(child_id, user_id)` references, so a row can never point at another user's topic or workout.
- **Timestamps:** `created_at` and `updated_at` (`timestamptz`), maintained by the `set_updated_at()` trigger.
- **Enumerations:** `text` + `CHECK` constraints. Functions use `set search_path = ''`.
- **Row Level Security:** **enabled on every table**. Policies for `authenticated` compare against `(select auth.uid())`, and `anon` gets nothing.

### Verification
All six migrations were applied in order to a real PostgreSQL engine (PGlite), with a minimal stand-in for Supabase's `auth` schema. These checks passed:
- **Isolation:** user B can't read, insert, update or delete user A's rows in any table.
- **Ownership:** same-owner FKs block cross-user links.
- **Access:** `anon` is denied.
- **Constraints:** the CHECK and unique constraints fire (including the Stage 2 ones: slot time order, `workout_days`, target ranges, `seed_key` per user).
- **Behaviour:** `updated_at` advances, and the cascades and `set null` behave as designed.

### Applying them (Stage 3)

```bash
npm i -D supabase
npx supabase init
npx supabase start             # local stack (Docker) → applies migrations
# or a hosted project:
npx supabase link --project-ref <ref>
npx supabase db push
```

---

## Testing checklist (manual)

1. `npm run build`: must finish with no TypeScript errors.
2. **Complete / undo:** on **Learning**, tick a topic, or use *Mark as complete* on Today's task. The status, the overview, the roadmap bars and the dashboard card all update. Undo from either page.
3. **Timer:**
   - Start it and pause it: the clock stops.
   - Resume it, then *Stop & save*. The session appears under the topic's "Recent sessions", and Today / This week increase.
   - Start it again and **refresh**: it is still running.
   - *Discard* asks for confirmation first.
4. **Persistence:** add a custom topic, write notes, log time, edit the schedule, tick dashboard items, then refresh. Everything is still there.
5. **Capacity:** add a 120-minute topic to Month 1 Week 4. It is rejected (13 h 30 min > 12 h) with the maximum that fits (30 min).
6. **Filters:** month, week and status, including *Completed* and the empty state.
7. **Responsive:** check 390 px (bottom nav, stacked cards), 768 px and desktop. There should be no horizontal scrolling.
8. **Rescheduling (2.1):**
   - Click *Move to tomorrow*: the topic moves and today fills with the next one.
   - Click *Skip today*, then *Undo skip*.
   - Missed days show "Carried over from …" and nothing is auto-completed.
9. **Settings (2.1):**
   - A weekly goal above the slot hours is rejected.
   - Changing the start date updates the challenge day, the roadmap dates and the plan.
   - The changes survive a refresh.
10. **Planner unit checks:** the scenarios behind them are listed in the Stage 2.1 notes. They are a scratch script, not part of the repository.

---

## Roadmap

### Stage 3 (next)
- Supabase client, env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`), email or OAuth sign-in. *Preview mode* turns off once signed in.
- Implement `Repository<T>` with Supabase, apply the migrations, and generate DB types.
- One-time import of the existing localStorage data after first sign-in.
- Settings page: profile, challenge start date, gym days, nutrition targets (the store actions already exist).
- Store "today's task" pins and the dashboard checklist server-side.
- Later stages: Fitness & Diet management (workouts, exercises, meal editing, weigh-ins) and the Progress page.
