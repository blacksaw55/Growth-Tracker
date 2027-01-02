# My Growth Tracker

A personal productivity app for a **120-day career and fitness journey**: daily schedule, technical learning, gym and diet, all in one dark, minimal SaaS-style UI.

| Stage | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, dashboard UI, responsive layout, database design | ✅ |
| 2 | Learning management module, local persistence, dashboard data fixes | ✅ |
| 2.1 | Study planner, study guides, interview drills, challenge settings, mobile UX | ✅ |
| 3 | Fitness, diet, nutrition and weight tracking | ✅ |
| 3.1 | Water, food notes, monthly workout analytics, PG estimates, history fixes | ✅ |
| 4 | Supabase accounts, cloud database and cross-device sync | ✅ built; database, security and sync verified live (Stage 4.2). Browser sign-in, emails and Google still to verify |

> **Two ways to use it.** The sign-in page opens first. Choose *Continue in Preview mode* there to use it without an account: everything then stays on this device. With an account it syncs between your devices. Both keep working offline. Clearing this site's data in the browser removes what hasn't synced, so export a backup first (Settings › Storage and sync).

---

**Guides:** [Deployment](DEPLOYMENT.md) · [Backup and recovery](BACKUP_AND_RECOVERY.md) · [Production checklist](PRODUCTION_CHECKLIST.md) · [Changelog](CHANGELOG.md)

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Vue 3 (Composition API, `<script setup>`), TypeScript (strict + `noUncheckedIndexedAccess`) |
| Build | Vite 8 |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`), design tokens in `src/style.css` |
| State | Pinia (setup stores) |
| Persistence | Own repository layer over IndexedDB (no extra dependency), synced to Supabase when signed in |
| Installable / offline | `vite-plugin-pwa` 2 with Workbox precaching (`src/sw.ts`) |
| Routing | Vue Router |
| Charts | Chart.js (tree-shaken: bar and line charts), wrapped in `BarChart.vue` / `LineChart.vue` and loaded on first use (`src/utils/loadChart.ts`) |
| Icons | Lucide (`@lucide/vue`, the maintained successor of `lucide-vue-next`) |
| Tests | Node's built-in test runner (`node --test`) running the TypeScript sources directly — no test dependency |
| Accounts & sync | Supabase (Auth, Postgres with row-level security, Realtime) via `@supabase/supabase-js`, loaded only when configured |
| Database | Supabase PostgreSQL. Migrations are in `supabase/migrations` |

No dependencies were added in Stage 2 or Stage 3.

## Getting started

Requirements: **Node.js 24** and npm (`.nvmrc`, and `engines` in `package.json`; Vercel and GitHub use the same version). `npm test` stops with a clear message on Node versions that can't run the tests.

```bash
npm ci             # install exactly what package-lock.json lists
npm run dev        # dev server → http://localhost:5173
npm run build      # type-check (vue-tsc) + production build → dist/
npm run preview    # serve the production build locally
npm test           # automated tests (calculations, scheduling, stores, sync against real Postgres)
npm run test:live  # optional: live checks against your Supabase dev project (see Testing)
```

The app uses HTML5 history routing (`/learning`, `/settings` …). On Vercel, `vercel.json` handles this; see [DEPLOYMENT.md](DEPLOYMENT.md).

---

## Features

### Dashboard (`/`)
- **Header:** greeting, date, challenge day, and the subtle *Preview mode* marker.
- **Progress cards:**
  - **Challenge day:** counted from the first day the app was opened in this browser.
  - **Learning:** topics completed out of 66.
  - **Fitness:** workouts actually finished this week against the planned gym days (4 by default).
  - **Weight:** the latest weigh-in with its date. Before the first weigh-in it shows the starting weight, labelled as a baseline.
- **Today's schedule:** built for the actual weekday.
  - **Gym:** only on workout days from the editable schedule (default **Mon / Tue / Thu / Sat**). Wed / Fri show a recovery item, Sunday nothing. The badge says Gym, Recovery or Rest day.
  - **Meals:** today's actual planned meals with their times; optional ones are marked and don't lower the percentage.
  - **Work:** "Office" on Mon / Tue / Thu, "Work from home" on Wed / Fri, nothing at weekends.
  - **Study blocks:** come from the editable study schedule.
  - **Saving:** ticks are saved **per date**.
- **Today's learning:** the same card as on the Learning page. It shows today's topic, estimate, today's study slots, time studied, status, Mark complete / Undo, and **Open Learning**.
- **Today's diet:** today's meals from the nutrition store, with protein eaten vs. target, calories (target optional) and meal completion. Ticking a meal here is the same tick as on Fitness & Diet. **Targets** edits protein and the optional calorie target.
- **Weekly overview:** built **only from tracked data**:
  - **Learning hours:** taken from study sessions.
  - **Gym:** finished workouts against planned gym days (recovery days never count against you).
  - **Diet:** required meals eaten / planned. **Completion:** from the day's schedule.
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
- **Custom-topic guides:** when you add or edit your own topic, the form has a *Study guide* section with the same fields: one item per line, and resources as `Title | https://…`. Objectives and *Done when* are required; only http(s) links are accepted. It is stored on the topic (`guide`, migration `20261221000200_custom_topic_guides.sql`).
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
  - **Multiple tabs** (`src/services/persistence/autosave.ts`, `merge.ts`):
    - **Merging:** when another tab saves, this tab *merges* that save with its own unsaved changes instead of replacing them. Topics, sessions and slots are matched by id, the timer is kept as one unit, and skipped days and checklist ticks are combined as sets. Completing a topic in one tab and starting the timer in another at the same moment both survive.
    - **Before saving:** each save first merges in any newer save from another tab.
    - **Version stamps:** saves carry a revision id and the revision they were based on, so even two saves that cross can be merged against their real common ancestor.
    - **No save loop:** content that storage already holds is never written again.

### Roadmap content
66 seeded topics: **M1** JavaScript + TypeScript · **M2** React + TypeScript · **M3** Backend Development · **M4** Full Stack + AI. Each week's estimates fit within 12 h; the largest week, M4 W4, is exactly 12 h. The topics live in `src/data/learningRoadmap.ts`.

### Fitness & Diet (`/fitness`) — Stage 3

Four tabs (`?tab=today|workout|nutrition|weight`). On phones the Today tab puts the workout and meals first, with a sticky tab bar and large buttons; on desktop they sit side by side.

**Workout**
- **Editable weekly schedule** (also in Settings): Mon Upper Body A, Tue Lower Body A, Wed Recovery & walking, Thu Upper Body B, Fri Recovery & mobility, Sat Lower Body B, Sun Rest. Recovery and rest days show no gym workout.
- **Templates** with the specified exercises, 3 × 8–12 as editable defaults, planks by time. **No starting weights are prescribed.** Add, edit, reorder and remove exercises; changes apply to future workouts only.
- **Workout tracking:** start, pause/resume (paused time is not counted), finish. Per-set weight (kg) and reps (or seconds), exercise completion, notes, adding/removing exercises mid-workout. An unfinished workout **resumes after a refresh**. Only one workout runs at a time; a forgotten timer is capped at 4 h.
- **Progressive overload, safely:** each exercise shows your previous performance ("Last time: 40 kg × 10, …"). You type what you actually lift — **weights are never filled in or increased automatically** (an added set only copies the set above it).
- **History** (edit or delete finished workouts, including duration), **personal bests** (heaviest weight, reps at that weight, most reps), **attendance** for this week and since day 1. Only planned gym days count; an extra workout on a recovery day is credited but recovery/rest days never lower consistency. On rest/recovery days you can still "train anyway" or tick recovery done.

**Nutrition**
- **Vegetarian by default, eggs optional** (Settings). No meat, no whey or protein powder anywhere.
- **Meal slots:** 6:10 pre-workout (gym days) or 6:30 optional morning snack (other days), 8:45 breakfast, 1:00 PG lunch, 5:00 evening snack, 7:30 PG dinner, 9:45 optional night snack. Times are editable.
- **7-day rotation** of simple meals you can make with an induction and a fridge (besan chilla, oats, paneer bhurji, poha; sattu, chana, peanuts, PB sandwich, milk; PG lunch/dinner with curd, roasted chana, paneer or soya). Each option lists foods, quantities (g / ml / pieces, raw vs cooked labelled), approximate kcal and protein, preparation and alternatives. You can edit the rotation, edit options and create your own.
- **Logging:** tick a meal as eaten, change portions or foods ("Edit what I ate"), swap to another option, skip optional meals, add extra food, add custom foods.
- **Planned vs consumed are separate.** Consumed totals come only from what you ticked and logged. Optional items (e.g. dates) count only if you keep them in.
- **Honest numbers:** values are approximate (USDA FDC, IFCT 2017, labels) and labelled so. **PG dal and sabzi are not estimated** — their recipe and portion are unknown — and are shown as "not estimated" instead of invented numbers. PG roti/paratha use a per-flour estimate, marked as such.
- **Summary:** protein eaten / target / remaining, calories (target optional), meal completion % (**optional meals never reduce it**), and a 7-day consistency strip.
- **Grocery list:** collapsible weekly checklist calculated from the selected plan's portions, rounded up; PG food is left out; eggs only if enabled; optional snacks per setting. Tick items bought, adjust quantities, reset. On Sundays it shows the coming week.

**Weight**
- Add, edit and delete weigh-ins (one per date, no future dates, 30–250 kg). Current, start, target, gained and remaining, weekly and monthly averages with changes, and a trend chart (weigh-ins + 7-day average + target).
- A morning weigh-in tip, a note that **not all gain is muscle**, empty states when there is not enough data, and — if the 7-day average hasn't risen over two weeks — a gentle suggestion to review portions or add a small snack. **Nothing is changed automatically.**

**Settings** now also holds body and nutrition goals (start/target weight, protein, optional calories), eggs on/off, foods to avoid, grocery preference, the workout schedule and meal timings. Changing templates or the plan never rewrites past days: each day's meals and gym plan are pinned once you interact with them, and logged foods keep a copy of their nutrient values.

### Stage 3.1 refinements

- **Water:** daily target (default 3 L, editable in Settings or the dashboard's *Targets*). Quick-add **+250 ml / +500 ml** or a custom amount, **Undo** the last drink, and correct or delete any entry. Today's progress and a Mon–Sun strip on Fitness › Today and Nutrition; a compact tracker with quick-add on the dashboard. Water that is part of a meal (e.g. the 400 ml with the pre-workout banana) is counted **once**, when you tick that meal, and shown as "incl. … with meals". Water can't be added as "extra food", so it can't be counted twice.
- **Food & digestion notes:** a note per meal (in the meal's details), plus daily *Digestion* and *Food availability* notes. Notes are kept per date; you can still add them for the last 7 days you used the app, and every earlier note is listed newest first.
- **Monthly workout analytics** (Workout tab): this month vs last month — attendance of planned gym days, workouts, sets and volume with the change; strength progression per exercise (heaviest logged set per workout, chart + first/latest/best this vs last month); personal-best improvements (the first log is a baseline, only real improvements are listed).
- **Finishing with no logged sets asks first** (and says when sets have numbers but weren't ticked). The dashboard's quick "gym done" tick is unchanged.
- **History is never recalculated:** before the weekly schedule changes, every past day (including days you didn't open the app) is pinned with the plan it actually had. Only today (if nothing is logged yet) and future days follow the new schedule.
- **Planned vs eaten:** a small table shows planned, eaten, target and *still needed* for protein and calories, and warns when the plan itself is short of the protein target.
- **PG estimates (optional):** add your own kcal/protein per PG portion (dal, sabzi, roti, paratha, rice). Items using them are marked **your estimate**; items without any value stay **not estimated** and are left out — the two are always shown separately. An estimate applies to today (even meals already ticked) and later days; earlier days keep what was logged.
- **Past study days keep their schedule:** editing the study schedule records the previous version for every day up to yesterday. The dashboard builds each past day (planned tasks, ticks, completion %) from the schedule that applied then, including days the app wasn't opened. Today and later use the new schedule.
- **Smaller start-up download:** pages, the study guides and Chart.js are loaded on demand. The main file went from 566 KB to 224 KB (192 → 80 KB gzipped); Chart.js (180 KB) loads the first time a chart is shown and the guides (96 KB) in the background after start-up.
- **Weight %** now rounds from the displayed values (71.3 of 71 → 75 kg shows 8%, not 7%) and never shows 100% before the target is reached.

---

## Architecture

```
src/
  components/
    common/      AppBadge, AppButton (+ button.ts), BarChart, BaseCard, BaseDialog,
                 CheckboxControl, CollapsibleSection, ComingSoon, ConfirmDialog, EmptyState,
                 LineChart, PageHeader, PageSkeleton, PreviewModeBadge, ProgressBar, StatCard
    layout/      AppLayout (initialises stores, loading + storage-error states), AppSidebar,
                 AppTopbar, MobileNav, AppLogo
    dashboard/   DashboardHeader, ProgressOverview, TodaySchedule, ScheduleItemRow,
                 TodayDiet, MealCard, NutritionTargetsDialog, WeeklyOverview, WeeklyActivityChart
    learning/    LearningOverview, TodayLearningCard, StudyTimer, RoadmapTimeline,
                 LearningProgressChart, LearningFilters, WeeklyLearningCard, LearningTaskCard,
                 LearningNotes, LogTimeForm, TopicFormDialog, TopicStatusBadge,
                 StudyScheduleCard, StudyScheduleDialog
    fitness/     FitnessTodayTab, WorkoutTab, TodayWorkoutCard, ActiveWorkout, ExerciseLogger,
                 SessionEditor, ExerciseFormDialog, WorkoutScheduleEditor, WorkoutTemplatesCard,
                 WorkoutHistory, PersonalBests
    nutrition/   NutritionTab, TodayMeals, MealRow, NutritionTotals, MealItemsDialog, AddFoodDialog,
                 FoodRowsEditor, WeeklyMealPlanEditor, MealTemplatesCard, MealTemplateDialog,
                 FoodDatabaseCard, CustomFoodDialog, GroceryList, NutritionWeekCard
    weight/      WeightTab, WeightEntryForm, WeightSummary, WeightChart, WeightAverages, WeightHistory
    settings/    ChallengeSettingsCard, GoalsSettingsCard, MealTimesCard
  composables/   useNow (shared clock + todayISO), useGreeting, useTicker
  data/          learningRoadmap, defaultStudySchedule, mealPlan, foods, workoutPlan, dailyRoutine
                 ← templates/seeds, not progress
  services/      nutrition.ts, fitness.ts, weight.ts   ← pure business logic (unit-tested)
    persistence/ repository.ts (interface), deviceRepository.ts, deviceStorage.ts (IndexedDB), storageMigration.ts, autosave.ts, merge.ts,
                 migrations.ts, validators.ts, index.ts (the repositories)
  stores/        preferences, learning, fitness, nutrition, weight, dashboard
  types/         common, dashboard, learning, preferences, fitness, nutrition, weight, chart
  utils/         date, progress, id, chartTheme, nutritionFormat
  views/         DashboardView, LearningView, FitnessView, SettingsView, ProgressView (placeholder)
tests/           *.test.ts (node --test) + support/ (alias resolver)
```

### State and persistence

```
UI components ──► Pinia stores ──► Repository<T> (interface) ──► deviceRepository (IndexedDB)
                                                             └─► supabaseRepository      (Stage 3, same interface)
```

- **Stores never touch the device storage directly.** Each store calls `load()` once in `init()`, then saves through `createAutosave()`. Saves are debounced by 300 ms and flushed on `pagehide` / `visibilitychange`, so a quick refresh never loses an edit.
- **Repositories are async** (`Promise`-based), so a network-backed implementation can replace them without changing any store or component.
- **Stored data:**
  - **Envelope:** stored as `{ version, savedAt, data }` under `my-growth-tracker:<key>`.
  - **Validation:** checked by runtime type guards when it is read back.
  - **Bad data:** anything corrupt or unrecognised is **backed up** (`…:backup:<timestamp>`) before the app falls back to defaults.
- **Loading and errors:** `AppLayout` initialises `preferences` first, then `learning`, `fitness` and `weight`, then `nutrition` (it needs the gym schedule) and `dashboard`. It shows a skeleton while loading, and a warning banner if storage is unavailable or full.

| Store | Persisted key | Holds |
| --- | --- | --- |
| `preferences` (v4) | `preferences` | name, challenge start date, length and time zone, weekly goals, start/target weight, protein target, optional calorie target, water target, eggs, foods to avoid, grocery preference. v3 → v4 adds the 3 L water target. The v2 → v3 upgrade keeps your values, but clears the old built-in 2,800 kcal default (calories are now optional) and moves the old 115 g default to 120 g |
| `learning` (v3) | `learning` | topics, study sessions, study slots, earlier study-schedule versions, timer state, pinned daily plans (60 days), skipped days, postponed topics. v2 → v3 adds an empty schedule history and keeps everything else |
| `fitness` | `fitness` | workout templates, weekly schedule, sessions (sets, notes, timer), pinned day plans, recovery ticks |
| `nutrition` (v2) | `nutrition` | meal slots, meal options, 7-day rotation, custom foods, per-date meals (pinned) + logs + extras + water + notes, grocery weeks, PG estimates. v1 → v2 keeps everything and adds empty water and notes per day (a backup of the old data is kept) |
| `weight` | `weight` | weigh-ins |
| `dashboard` | `daily-log` | per-date ticked non-fitness, non-meal schedule items (wake-up, work, sleep). Meal ticks from before Stage 3 are kept but no longer counted |

All stores use the same two-tab-safe autosave (three-way merge, no echo writes) introduced in Stage 2.1.

### How the dashboard and the Learning page stay in sync
**Single source of truth:** gym and recovery ticks live only in `fitness`, meal ticks only in `nutrition`, study in `learning`. The dashboard schedule reads from them and its checkboxes call those stores, so a tick on any page shows everywhere at once.

Both the dashboard and the Learning page read the same `learning` store. Completing a topic on either page updates the other at once. The dashboard schedule's study blocks come from `learning.schedule`, and the weekly learning hours come from `learning`'s sessions.

---

## Accounts and cloud sync (Stage 4)

The app has two modes:

| | Preview mode | Account |
| --- | --- | --- |
| When | *Continue in Preview mode* on the sign-in page, remembered in this browser until you sign in (or Supabase not configured) | Signed in |
| Data | This browser's IndexedDB (`my-growth-tracker:<store>`) | The Supabase database, plus a local copy per account (`my-growth-tracker:u:<user id>:<store>`) |
| Header | "Preview mode · Sign in to sync" | Sync status: Synced · Saving · Pending changes · Offline · Sync failed — Retry |

Signing in, out or switching accounts reloads the app into that account's own storage, so one account's data never appears for another, not even briefly. Nothing renders until sign-in is resolved.

### Supabase setup (development project)

1. **Create a project** at [supabase.com](https://supabase.com) → *New project* (a separate **development** project; region Mumbai is closest). Save the database password in your password manager — it is never needed by the app.
2. **Keys:** copy the **Project URL** (the *Connect* button at the top of the project) and the **Publishable key** (*Settings → API Keys*, starts with `sb_publishable_`) into `.env.local` in the project root (template: `.env.example`). A legacy `anon` key also works; Supabase is retiring those in early 2027.
   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable key>
   ```
   `.env.local` is git-ignored. **Never** put a secret key (`sb_secret_…`), the `service_role` key or the database password in any `VITE_` variable — those are shipped to the browser.
3. **Apply the migrations** (all of them, in file-name order) — either:
   - CLI: `npx supabase login` (opens your browser), `npx supabase link --project-ref <ref>` (asks for the database password in *your* terminal), `npx supabase db push --dry-run` to preview, then `npx supabase db push`; or
   - Dashboard: *SQL Editor* → run each file in `supabase/migrations/` in file-name order.
4. **Auth → URL Configuration:** *Site URL* `http://localhost:5173`; *Redirect URLs* add `http://localhost:5173/auth/callback` and `http://localhost:5173/auth/reset` (plus `http://localhost:4173/...` if you use `npm run preview`). For the live site, see [DEPLOYMENT.md](DEPLOYMENT.md).
5. **Auth → Providers → Email:** enabled. Keep *Confirm email* on (recommended). The built-in email sender is rate-limited (a few emails per hour) — fine for testing; use custom SMTP for real use.
6. **Realtime:** migration 0010 adds every synced table to the `supabase_realtime` publication. Check *Database → Publications → supabase_realtime* lists them (35 tables with every migration applied). `npm run test:live` then verifies a change on one client reaches another.
7. **Two test accounts** (never your real one): *Authentication → Users → Add user → Create new user*, tick **Auto Confirm User**, twice (e.g. `growth-test-a@…` and `growth-test-b@…` — any addresses you control or invent; they only need to be unique). Put them in a new git-ignored file `.env.test.local`:
   ```
   TEST_USER_A_EMAIL=…
   TEST_USER_A_PASSWORD=…
   TEST_USER_B_EMAIL=…
   TEST_USER_B_PASSWORD=…
   # optional, an inbox you own, to test registration + the confirmation email:
   TEST_SIGNUP_EMAIL=…
   ```
   These are test-only credentials for your development project; nothing prints them.
8. Restart `npm run dev`. The header shows *Sign in to sync*. Run `npm run test:live`: every check runs against the project (anything not configured is listed as skipped, never silently passed).

### Google sign-in

1. [Google Cloud Console](https://console.cloud.google.com) → *APIs & Services → Credentials → Create credentials → OAuth client ID* → *Web application*.
2. *Authorised redirect URI*: `https://<ref>.supabase.co/auth/v1/callback` (shown in Supabase under *Auth → Providers → Google*).
3. Copy the client ID and secret into *Supabase → Auth → Providers → Google* and enable it. (The secret lives only in Supabase, never in this app.)

### Database types

`src/types/database.generated.ts` is generated from the linked development project and types the Supabase client. Run `npm run db:types` after every migration (needs `npx supabase login` and `npx supabase link`).

### First sign-in: importing this device's data

- **Never automatic.** After the first sign-in, a welcome screen shows a summary of this browser's Preview data (and, if the account already has data, the account's summary side by side), offers a **JSON backup download**, and asks:
  - New account: **Copy this device's data into my account** or **Start fresh** (defaults: roadmap, study schedule, workout templates and schedule, meal options and rotation, settings).
  - Account with data (e.g. set up on the phone): **Keep my account's data** or **Add this device's records** — records only on this device are added; the account's settings stay. A record that exists in both places is **combined field by field**: a field filled on one side only takes that value; progress on either side wins (a meal ticked, an item bought, a set done, a topic completed); **personal notes from both sides are kept**; a genuine clash keeps the more recently edited side (or this device's when the account only holds the untouched default).
  - **"One per …" rules** in the account (one weigh-in per date, one active workout) are resolved instead of failing: the account's weigh-in for that date is kept and this device's value and note are added to its note; this device's active workout is saved as finished (sets kept). Every such decision is listed on screen after the import.
- **Safe and repeatable:** each record's database id is derived from your account and the app's own id, so retrying after a failure never creates duplicates and all relationships (topic → sessions, workout → exercises → sets, meal → logged foods) are rebuilt. Rows are written in parent-first batches (each batch is one transaction).
- **Verified:** every written row is read back and compared with the source. Only then is the account marked as set up (`profiles.data_initialized_at`). An interrupted import shows "A previous set-up didn't finish" and can simply be run again.
- **The Preview data is never changed or deleted.** Sign out and choose *Continue in Preview mode* to see it again. The choice is remembered per account on this device, so another account signing in on a shared device is asked separately and never gets this data automatically.
- Nothing syncs (and no defaults are written) until the choice is made.

### Start-up checks

On every start a signed-in account is **locked** (nothing loads, writes or seeds) until its state is confirmed: an already set-up account costs one small request (its profile row) — the full account is only read when the welcome screen is needed. A confirmed new account goes to the welcome screen; offline, an expired session, a server error or a missing profile show *"Your account couldn't be checked"* (Retry, or *Sign in again*) — never an empty account and never defaults.

### Synchronization architecture

```
Store (Pinia) ── local copy per account (IndexedDB, two-tab merge as before)
      │
      └─ cloud engine (one per store) ── sync_push / sync_pull RPCs ── Postgres (RLS)
                     ▲                                                   │
                     └──────────── Realtime "row changed" notice ◄───────┘
```

- **Records, not blobs:** each store is mapped to the relational tables (`src/services/cloud/mappers/*`): one row per topic, session, slot, template, exercise, set, meal, logged food, water entry, weigh-in… Small immutable snapshots (a pinned day plan, an earlier study schedule, a meal's planned foods, the timer) are `jsonb` columns of their own row.
- **Push** compares the store with the rows the server last confirmed and sends **only changed rows** (and tombstones for deletions) through `sync_push`, which checks each row's `version` and writes the whole batch in one transaction — or nothing.
- **Pull** (`sync_pull`) returns rows changed since a cursor (with a 2-minute overlap); it runs on start, on Realtime notices from your other devices (debounced), when the tab becomes visible, on reconnect, and from *Sync now*.
- **Pending changes survive refreshes, crashes and offline use** in an account-specific **pending queue** (the exact rows or deletions not yet confirmed by the server), saved as you edit and when the page is hidden. On every start a store is rebuilt from *confirmed server rows + this queue* — never from the local copy alone — so a local copy that missed an update (or wasn't saved before the page closed) can't be mistaken for a deletion or an edit. Retries back off (2 s → 60 s) and restart on reconnect. The status never shows *Synced* while anything is unsent, after a failed request, or when this device's storage is full.
- **First load on a new device** comes from the server. If the server can't be reached, the app shows "Your data couldn't be loaded — Retry" instead of empty defaults, and nothing is written.

### Conflict resolution

| Situation | Result |
| --- | --- |
| Different records changed on two devices (e.g. two water entries, two meals) | Both kept |
| Same record, different fields (digestion note here, availability there) | Merged field by field |
| Same field on two devices | The later save wins on both devices (the other device adopts it) |
| Deleted on one device, edited on the other | The edit wins — nothing typed disappears silently |
| Deleted on one device, untouched on the other | Deleted everywhere, never comes back (tombstones) |
| Study timer started/stopped on two devices | One timer row per account; the latest change wins |
| Two devices start a workout | The one already on the server stays active; the other is saved as **finished** with a note, sets kept |
| Two devices log a weigh-in for the same date | The synced one is kept; a different value is added to its note |
| Stale tab / delayed or out-of-order response | Rejected by version and merged; older rows never overwrite newer ones |

### Backup and recovery

- *Settings → Account → Export my data (JSON)* downloads exactly what the app shows — taken from the running stores (including changes received from your other devices and changes not sent yet), after saving the pending queue and sending what it can. It refuses (rather than exporting part) if a store isn't loaded.
- The welcome screen offers a backup of the Preview data before any import.
- Upgrades of saved data keep a `…:backup:<time>` copy in the browser, as before.
- Server side: Supabase's own backups (daily on paid plans). Deleting an account: *Supabase → Authentication → Users → Delete user* removes the user and (via `on delete cascade`) all their rows — there is deliberately no delete button in the app yet.

## Database architecture (Supabase / PostgreSQL)

The migrations in `supabase/migrations/` are applied to the development project and verified there (Stage 4.2).

| File | Contents |
| --- | --- |
| `20261220000100_helpers_and_profiles.sql` | `set_updated_at()` trigger, `profiles`, auto-create a profile on sign-up |
| `20261220000200_learning.sql` | `learning_topics`, `learning_sessions` |
| `20261220000300_daily_habits.sql` | `daily_habits` |
| `20261220000400_fitness.sql` | `workout_sessions`, `exercises` |
| `20261220000500_nutrition_and_weight.sql` | `meals`, `weight_history` |
| `20261221000100_stage2_learning_planner.sql` | **Stage 2:** `profiles` calorie/protein targets and `workout_days`. `learning_topics` week, priority, notes, `is_custom`, `seed_key`. `learning_sessions` `duration_seconds`, `source`, `started_at`. New **`study_slots`** table with RLS |
| `20261221000200_custom_topic_guides.sql` | Study guide for custom topics |
| `20261222000100_stage3_fitness_nutrition.sql` | **Stage 3 (tables needed for Stage 4 sync):** see below |
| `20261224000100_stage4_sync.sql` | **Stage 4:** sync columns (`client_id`, `version`, `deleted_at`, `position`) on every synced table; new tables `study_schedule_versions`, `study_day_plans`, `study_skipped_days`, `study_timer`, `routine_checks`, `nutrition_days`, `grocery_items`; remaining profile settings; constraints aligned with the app's own limits; tombstone-aware unique indexes; `sync_push` / `sync_pull` RPCs; Realtime publication |
| `20261223000100_stage31_water_notes.sql` | **Stage 3.1:** `profiles.water_target_ml`, `water_entries`, `nutrition_day_notes`, `meals.personal_note`, `pg_food_estimates`, `meal_food_logs.is_user_estimate` |
| `20261227000100_stage42_explicit_grants.sql` | **Stage 4.2:** explicit table and function permissions: signed-in users only, nothing for `anon`. New Supabase projects no longer grant these automatically |

#### Stage 3 additions (for Stage 4)

| Table / change | Holds | Client model |
| --- | --- | --- |
| `profiles` | `calorie_target` now nullable (no default), protein default 120, `eggs_enabled`, `excluded_food_keys`, `grocery_include_optional`; `workout_days` dropped | `Preferences` v3 |
| `workout_templates`, `template_exercises` | Editable templates; reps or time; rep range check | `WorkoutTemplate`, `Exercise` |
| `workout_schedule` | One row per weekday: workout / recovery / rest; a template only on gym days | `ScheduleDay` |
| `fitness_days` | The plan pinned per date + recovery done | `dayPlans`, `recoveryDone` |
| `workout_sessions` (+cols) | `in_progress` status, `active_seconds`, `running_since`, `is_quick`, template link (set null on delete). **Only one in-progress workout per user** | `WorkoutSession` |
| `exercises` (+cols), `exercise_sets` | Per-session exercise copy; one row per set (reps, kg, seconds, done) | `SessionExercise`, `ExerciseSet` |
| `foods` | Custom foods; `kcal`/`protein_g` nullable = not estimated; raw/cooked/ready | `FoodItem` |
| `meal_slots`, `meal_templates`, `meal_template_items`, `weekly_meal_plan` | Timings, options and the 7-day rotation | `MealSlot`, `MealTemplate`, `WeeklyMealPlan` |
| `meals` (+cols), `meal_food_logs` | Per-date meal with status (only optional meals may be skipped) and a planned-items snapshot; actual foods eaten and extras with copied nutrient values | `PlannedMeal`, `MealLog`, `LoggedFood` |
| `grocery_weeks` | Purchased ticks and manual quantities per Monday-start week | `GroceryWeek` |
| `weight_history` | Bound tightened to 30–250 kg (matches the app) | `WeightEntry` |

All new tables are owner-only with RLS, `updated_at` triggers and same-owner composite foreign keys.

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
All eleven migrations were applied in order to a real PostgreSQL engine (PGlite), with a minimal stand-in for Supabase's `auth` schema. These checks passed:
- **Isolation:** user B can't read, insert, update or delete user A's rows in any table.
- **Ownership:** same-owner FKs block cross-user links.
- **Access:** `anon` is denied.
- **Constraints:** the CHECK and unique constraints fire (including the Stage 2 ones: slot time order, `workout_days`, target ranges, `seed_key` per user).
- **Behaviour:** `updated_at` advances, and the cascades and `set null` behave as designed.
- **Stage 3:** all 12 new tables isolate users; cross-user links (sets, template items, food logs, schedule) are blocked; a second in-progress workout, skipping a required meal, a template on a recovery day, a time exercise without a duration, a non-Monday grocery week and a 10 kg weigh-in are all rejected; deleting a template keeps workout history.
- **Stage 3.1:** the 3 new tables isolate users; a 5 L single water entry, a second notes row for the same date, an empty PG estimate and a 100 ml water target are rejected.
- **Stage 4 (automated, `npm test`):** `sync_push` refuses stale versions, unknown tables and columns, anonymous callers and writes to another user's rows or profile; a batch with one bad row writes nothing; every store's data round-trips through the database unchanged; another user's pull returns nothing.

### Local field → table mapping

| Store (local) | Field | Table · columns |
| --- | --- | --- |
| preferences | all settings | `profiles` (display_name, challenge_start_date, challenge_length_days, timezone, weekly_goal_minutes, weekly_topic_goal, start/target_weight_kg, calorie_target, protein_target_g, water_target_ml, eggs_enabled, excluded_food_keys, grocery_include_optional) |
| learning | topics (+ `deferrals`) | `learning_topics` (…, notes, guide, completed_at, deferred_until, client_updated_at) |
| learning | sessions | `learning_sessions` (topic_id FK + topic_client_id, session_date, started_at, duration_seconds, source) |
| learning | schedule / scheduleHistory | `study_slots` / `study_schedule_versions` (until_date, slots) |
| learning | dailyPlans / skippedDates / timer | `study_day_plans` / `study_skipped_days` / `study_timer` |
| daily-log | completedItemIds, completedMealIds (legacy) | `routine_checks` (log_date, item_key, kind) |
| fitness | templates → exercises | `workout_templates` → `template_exercises` |
| fitness | schedule | `workout_schedule` |
| fitness | dayPlans + recoveryDone | `fitness_days` (kind, template_seed, title, recovery_done) |
| fitness | sessions → exercises → sets | `workout_sessions` (status, running_since, active_ms, …) → `exercises` → `exercise_sets` |
| nutrition | customFoods / pgEstimates | `foods` / `pg_food_estimates` |
| nutrition | slots / templates → items / weeklyPlan | `meal_slots` / `meal_templates` → `meal_template_items` / `weekly_meal_plan` |
| nutrition | days: isWorkoutDay · meals + logs + mealNotes · logged items + extras · water · notes | `nutrition_days` · `meals` (planned_items, status, has_log, items_edited, personal_note) · `meal_food_logs` · `water_entries` · `nutrition_day_notes` |
| nutrition | grocery | `grocery_items` (week_start, food_key, purchased, adjusted_quantity) |
| weight | entries | `weight_history` |

Gym, recovery, meals and study are stored only in their own tables — the dashboard checklist (`routine_checks`) holds just the routine items (wake-up, work, sleep), so there is one source of truth. `daily_habits` and `grocery_weeks` (earlier designs) are kept but unused.

### Applying them

See *Accounts and cloud sync › Supabase setup* above (CLI `db push` or the SQL editor). With Docker installed, `npx supabase start` runs a complete local stack instead.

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
10. **Automated tests:** `npm test` — the full offline suite (149 tests before Stage 5; see Stage 5 for the new ones), Node 22.12+ (tested on 22.23; Node 24 works too). Stage 4.2 adds 5 (`cloudSecurity`: secret keys refused, permissions on every table without automatic grants, profiles for accounts older than the migrations; `cloudStores`: a change made just before Realtime starts listening is still picked up). Stage 4.1 adds 18 audit regressions (`cloudLifecycle` and additions to `cloudSync` / `accountSetup`): the exact two-device / repeated-refresh weight loss, stale-copy updates and deletions, all six stores over three refreshes, offline changes and deletions across refreshes, a page closed before the local save, storage full, no false *Synced*, import with same-date weigh-ins / two active workouts / notes / meals / grocery on both sides (and a re-run), export vs app vs database, and every start-up state. Stage 4 added 37 (`cloudMappers`, `cloudSync`, `accountSetup`, `cloudStores`): every store round-trips through a **real PostgreSQL** (PGlite, in-process, all ten migrations, row-level security, the real `sync_push` / `sync_pull`); two-device sync (concurrent water, notes in different fields, same-field edits, delete vs edit, deletions not reappearing, timer, two active workouts); offline + refresh with pending changes; first load offline; account isolation; import (summary, backup, interrupted import + retry, repeat import, relationships and history, start fresh twice, progress on both devices); the real stores syncing between two simulated devices. These use the real SQL but not Supabase's HTTP/Auth/Realtime services.
    **Live checks** against your Supabase dev project: `npm run test:live` (anonymous access refused, session restore, Realtime between two clients, concurrent edits, user isolation through the REST API and RPCs, cross-user foreign keys refused, expired token, account switching, password reset and callback errors, optional registration). Needs `.env.test.local` with a separate test project (see [Stage 6](#stage-6-production)) and `TEST_USER_A_EMAIL`, `TEST_USER_A_PASSWORD`, `TEST_USER_B_EMAIL`, `TEST_USER_B_PASSWORD` (two test users you create in *Authentication → Users → Add user*, "Auto confirm"); skipped otherwise. `security.live.ts` fills all 29 synced tables with realistic data, loads it on a second session, then checks every table and all 9 cross-table links against a second user and a visitor. Both test accounts must be empty; the suite puts them back as they were.
    Earlier: 89 tests — the 79 below plus 10 from the final Stage 3.1 corrections: study-schedule history on the dashboard, including days the app wasn't opened, ticks on past days, several edits on one day, refresh, data upgrade, two tabs; and on-demand loading of guides, drills and Chart.js. 79 earlier tests — the 50 from Stage 3 plus 29 for Stage 3.1: water counting, notes, PG estimates, planned vs eaten gaps, monthly analytics, PB improvements, the zero-set check, schedule history (including days the app wasn't opened), weight rounding, data upgrades and two-tab merges. Stage 3: nutrition maths, planned vs consumed, optional meals, grocery quantities, attendance, previous performance and PBs, weight averages and plateau check, preferences upgrade, two-tab merges, and store-level checks for dashboard sync, date rollover, recovery days and refresh persistence with a mocked clock).

### Fitness & Diet (Stage 3)
11. **Workout:** on a gym day press **Start workout** (on other days open *Train anyway?*). Enter kg and reps for a set and tick it. Pause → the clock stops; Resume. **Refresh** → the workout and sets are still there and the clock continues. **Finish** → it appears in Workout › History, the dashboard gym item is ticked and Fitness shows 1/4. Open the next session of that template: "Last time" shows your sets.
12. **History:** edit a finished workout (duration, sets, notes) and delete one (asks first). Personal bests update.
13. **Meals:** tick breakfast on the dashboard → it is ticked on Fitness & Diet, and back. *Edit what I ate* → change paneer to 150 g → protein eaten rises, the plan stays the same. Add an extra food. Skip the night snack → completion % is unchanged. Required meals can't be skipped.
14. **Settings:** turn eggs on → egg breakfast becomes available; avoid besan → besan meals are swapped. Leave calories empty → "no target set". Ticked meals and past days don't change.
15. **Grocery:** expand the list, tick items, change a quantity, refresh, reset.
16. **Weight:** add today's weight → dashboard weight card updates. Edit and delete it. With two or more weigh-ins the chart appears; weekly/monthly tables show averages.
17. **Recovery / rest days:** set today to Recovery in the schedule → no gym item, a recovery tick, and an optional morning snack instead of pre-workout.
18. **Date rollover:** covered by `npm test` (mocked midnight); in the browser, data is stored per date so yesterday's ticks stay on yesterday.

### Stage 3.1
19. **Water:** tap +250 and +500, add a custom amount, *Undo*, then open *Today's entries* and correct one. On a gym day, tick the pre-workout meal: the total rises by 400 ml once ("incl. … with meals"). The dashboard tile shows the same total.
20. **Notes:** open a meal's details and write a note; write digestion and availability notes; refresh — all still there. Earlier dates appear under *Earlier notes*.
21. **PG estimate:** tick PG dinner, then add a dal estimate (e.g. 150 kcal, 7 g): eaten protein rises, the dinner row says "incl. your estimate", sabzi stays "not estimated". Clear it to go back.
22. **Finish check:** start a workout and press *Finish* with nothing logged → it asks first. Log and tick a set → it finishes straight away.
23. **History:** change a past weekday in the schedule (e.g. Monday → Rest): last Monday still counts as a gym day in Workout › Monthly analytics and *Since day 1*.
24. **Two tabs:** open the app twice, add water in both at once → both drinks are kept; write digestion in one and availability in the other → both are kept.

---

## Roadmap

Stage 5 (installable app, offline, analytics) is described below in [Stage 5](#stage-5-installable-app-offline-use-and-progress). Stage 6 (production readiness) is described [at the end](#stage-6-production).

### Known limitations (Stage 4)
- Live checks (`npm run test:live`) need your development project; until then they're listed as skipped. Browser-only flows (Google sign-in, clicking the email links) are verified by hand — see the checklist in the Stage 4.1 report.
- Same-field edits on two devices: the later save wins (no side-by-side "choose a version" screen).
- Account deletion is done in the Supabase dashboard, not in the app.

### Known limitations (Stage 3 / 3.1)
- Nutrition values are approximate; PG dal and sabzi are not estimated, so daily calories and protein are **lower bounds** on PG days.
- Exercises are matched by name for "last time" and personal bests; renaming an exercise starts a new history.
- Notes can be added for today and the last 7 days the app was opened (a day needs a record); older notes are read-only.
- Water inside meals is counted only for the water food in a meal (e.g. pre-workout, sattu drink); milk, curd and tea are not counted as water.
- A month in progress is compared with the whole previous month, and strength progression uses the heaviest logged set (not estimated 1-rep max).

## Stage 5: installable app, offline use and Progress

### Installing
The app must be served over **HTTPS** (or `localhost`). The dev server (`npm run dev`) never installs a service worker; use `npm run build && npm run preview` (port 4173).

| Device | How |
| --- | --- |
| Android (Chrome) | Settings › Install app, or the browser menu › *Add to Home screen* |
| Windows / Mac (Chrome, Edge) | Settings › Install app, or the install icon in the address bar |
| iPhone / iPad | Open in Safari › Share › *Add to Home Screen* › Add. The home-screen app has its own storage: sign in there |

The app never interrupts you with an install prompt. Icons are in `public/icons`; the manifest is `src/pwa/manifest.ts`.

### Service worker (`src/sw.ts`)
- Stores the app's own built files only: every page, guide, drill and Chart.js, including pages you haven't opened yet.
- Requests to Supabase are never intercepted or stored. It is built as one classic script (`rollupFormat: 'iife'`). Sign-in and password links always go to the network; nothing with a code or token is cached.
- It is active from the second page load after the first online visit. Settings shows **Works offline: Yes** when ready.

### Updates
A new version downloads in the background and waits. *"A new version of Growth Tracker is available."* offers **Update now** (saves everything, then reloads once) or **Later**. Other open tabs are told to reload; they are never reloaded for you. Raise `version` in `package.json` with each release.

### Where data is stored (IndexedDB)
Database `my-growth-tracker`, version 1:

| Store | Holds |
| --- | --- |
| `records` | Each tracker store, the confirmed server rows with their cursor and revisions, the pending changes and deletions, and whether an account finished set-up. Accounts are separated by key (`u:<user id>:…`); Preview has no prefix |
| `backups` | The untouched copy made before the move from localStorage |
| `meta` | The state of that move |

Reads come from memory; writes are saved in transactions with a sequence number, so a tab with old data can't overwrite newer data (it merges first). A page that is closed mid-save leaves a small journal in localStorage that is replayed at the next start. Small display settings, reminder settings and the Supabase session stay in localStorage.

### Moving from localStorage
Happens once, at the first start: find every record → back it up and copy it in one transaction → read it back and compare byte for byte → mark complete. The originals in localStorage are **kept** and never read again. If anything fails, nothing is changed and the app shows *"Your saved data couldn't be opened"* with **Try again** and **Download a backup**; it never starts with empty data.

### Offline use and reconnecting
- Everything works offline except creating an account, signing in, password reset, and the **first** download of an account on a device.
- An account set up on this device opens from its local copy, even if the sign-in expired. The session is never imitated: nothing is sent until the server accepts it again. The header says **Offline — saved on this device**.
- On reconnect: pull first, merge by record, then push. Sync also runs when the app becomes visible, on **Sync now**, and with growing pauses after a failure (2 s to 60 s). Background Sync (Chrome, Edge, Android) only wakes an open page; everything works without it.
- If two devices create the same day by themselves (e.g. today's meal plan), the one with something ticked wins.
- Signing out with unsent changes asks first. They stay on this device under that account.

### Progress page and its rules
All calculations are pure functions in `src/services/analytics.ts`, tested in `tests/analytics.test.ts`.

- Only days from the challenge start to today count. Today adds to totals, but never counts as missed.
- **Streak:** days in a row with at least 60% of the routine done.
- **Protein** target reached from 90% (values are estimates); **calories** within 10%; **water** at 100%.
- Averages use days with a record. Unknown foods are reported, not counted as zero. PG estimates are marked.
- Workouts, study and meals are judged by the plan each day had. Rest, recovery and free days are never missed.
- An unfinished week or month is compared with the same number of days of the one before.
- **Weight** is shown against the target and start weight recorded for each weigh-in's own date, so changing 75 kg to 80 kg never redraws earlier weeks. Dates without a recorded target show no line. The numbers and averages belong to the selected period; the last group is labelled *All time*. No percentage is shown when the target is unknown, equals the start weight, or there is no weigh-in.

### Goal history
From Stage 5 on, every change of goals is stored with its date (`goalHistory`, table `goal_versions`, migration `20261228000100`). Goals from before that were never recorded, so those days use your first recorded goals and the page says so. Until the migration is applied to a database, everything else syncs and the goal history waits on the device.

### Reminders
Off by default, set per device, with quiet hours, in the challenge time zone, and once across tabs. They work **only while the app is open** (also in the background). Reminders with the app closed would need Web Push: a VAPID key pair, a table of push subscriptions, and a scheduled Supabase Edge Function that sends them. That isn't built.

### Backups
Settings › Storage and sync: **Export backup** is what you see now, including unsent changes. **Raw backup** is the exact stored content for whoever is using the app: Preview mode gets Preview data, an account gets only its own records, unsent changes and journaled changes. Other accounts, sign-in tokens and passwords are never included. The recovery screen follows the same rule, using the account still signed in on the device (otherwise Preview). A journal too damaged to tell whose it is stays on the device and is only counted (`leftOut`). To back up another account, sign in to it.

This separates accounts inside the app. It isn't encryption: someone with access to this browser profile's developer tools can read what is stored on the device, so use separate browser or Windows profiles on a shared computer.

### Testing
`npm test` runs everything offline. New in Stage 5: `deviceStorage` (move, interruption, full disk, tabs, isolation), `offline` (restart, reconnect, deletions, expired session), `analytics` (120 days), `reminders`, `pwa`. New in Stage 5.1: `backupPrivacy`, and weight targets over time in `analytics`.

Check by hand on a real phone: install from Chrome on Android and Safari on iPhone; open in flight mode; log water, a workout set and a weigh-in; reconnect and see **Synced**; check the space around the camera cut-out and home bar; turn on a reminder with system notifications.

## Stage 5.2: goals, milestones, body, photos, reflections and PDF reports

The Progress page has eight sections: Overview, Learning, Fitness, Nutrition, Body, Milestones, Reflections and Reports. The section, view and date range are in the address (`/progress?section=body&view=photos&range=month`), so Back and bookmarks work. Unknown values fall back to a default.

### Goals and the starting baseline
- *Milestones → Goals*. Weight, protein, calorie, water and study targets still live only in Settings; they are shown here from their dated history, not stored twice.
- Kinds: increase, decrease, stay within a range, complete, consistency and a manual milestone. Study hours, topics, workouts, strength, meals and measurements are read from the existing records. Other goals are logged by hand.
- A new target applies from today. The original target is kept and shown beside it, and earlier dates are judged against the target of that time.
- Without a starting value there is no percentage. You can enter one later; it is marked as entered by hand. Nothing is filled in for you.
- Ranges and averages (attendance, meals) are judged at the deadline. Other goals are reached on the first day the records meet the target.

### Milestones
- Day 1, 7, 30, 60, 90 and the last day. Other challenge lengths leave out a milestone that is too close to the end.
- Reaching the date makes a milestone *ready to review*. Only you mark it as reviewed. The review keeps a snapshot of its numbers and lists what was edited in the records afterwards.
- The final review opens on the last day. Nothing is reset or deleted when the challenge ends.

### Body measurements
Measure at the same time of day, on bare skin, with the tape flat and not tight, and write down the conditions. Every field is optional. A part you didn't measure is missing, not zero. Values are stored in the unit you typed and converted exactly (1 in = 2.54 cm). A change is not called good or bad, and body fat is only shown if you enter it.

### Progress photos
- **Before saving, on the device:** the real file format is checked (JPEG, PNG, WebP or whatever the browser can open, up to 25 MB), the photo is turned upright, optionally cropped, and drawn again as a JPEG of at most 1600 px with a 320 px preview. Drawing it again removes camera and GPS details.
- **In the cloud:** the bucket `progress-photos` is **private**, 5 MB per file, JPEG only. Files are at `<user id>/<file id>.jpg` and `-thumb.jpg`. Four Storage policies allow only the owner to add, read, change or delete them. The app downloads them with your session; it never creates public or signed links.
- **On the device:** a separate IndexedDB database, by account. A photo waiting to upload always stays until the upload is confirmed. Previews stay until you sign out. Full-size photos stay only if *Settings → Progress photos → Keep full photos on this device* is on. Photos are never in the service worker cache, in localStorage or in the JSON backup.
- **Replacing** uploads the new photo first and removes the old one after that is confirmed. **Deleting** hides it at once and removes the cloud file as soon as it can be reached.
- In Preview mode photos exist only in this browser. Importing into an account copies them.

### Reflections, achievements and insights
Reflections are saved as you type, also offline, and are not sent to any AI service. Achievements and insights are calculated from the records each time and are not stored, so correcting or deleting a record corrects them too. A free study day neither adds to a learning streak nor breaks it. A day whose food has no estimate is shown as unknown in the charts. The recorded average still counts it as 0, and says that real intake was higher.

### Reports and PDF
Day, week, month, milestone, custom dates or the entire challenge, compared with the previous period, the previous milestone or the first days. Periods of different length are compared by averages. The PDF is made in the browser with [jsPDF](https://github.com/parallax/jsPDF), loaded only when you use it, and also works offline. Reflections, private notes, measurements, photos and your name are left out unless you tick them. Text is selectable, except text in scripts the PDF font lacks (Hindi, emoji), which is drawn as a picture.

### Backups
| File | Holds |
|---|---|
| JSON export | All records, including goals, reviews, measurements, reflections and the *list* of photos. **No pictures** |
| Photos ZIP (*Settings → Progress photos*) | The photo files that can be opened now |
| PDF report | A summary to read; it can't be restored |

### Database
`20261229000100_stage52_transformation.sql` adds `challenge_goals`, `challenge_reviews`, `body_measurements`, `progress_photos` and `weekly_reflections`, each private to its user, plus the photo bucket and its policies. It changes no existing table or row. On a project without it, everything else syncs, these records stay on the device, and the app shows them as not sent yet.

**Applied to the development project on 27 Dec 2026 and checked there** with an empty test account: row security, permissions and Realtime on all five tables; a private bucket that refuses visitors, other folders, other file names, anything but JPEG and files over 5 MB (`tests/live/photos.live.ts`); goals, measurements, reflections and review drafts between two sessions (`tests/live/features.live.ts`); and, in two signed-in Chrome sessions, a photo arriving without a refresh, a photo added offline and uploaded after a refresh and reconnect, deletion, and no photo files left after signing out. Not rerun on this version: `security.live.ts` and `supabase.live.ts`, which need a second empty account.

### Testing
`npm test` runs everything offline. New: `journey` (calculations and reports over a made-up 120-day challenge), `journeySync` (two devices, offline edits, access rules on a real PostgreSQL engine), `photos` (checks, upload queue, account isolation) and `pdfReport` (page breaks, margins, private parts).

### Limitations
- HEIC photos open only in browsers that support them (Safari). Elsewhere, choose a JPEG.
- Goals, reviews and settings have no history from before they were first saved.
- Data on the device isn't encrypted. Someone using the same browser profile could read it with developer tools.
- Taking a photo with a phone camera and installing the app have to be checked on a real phone.

## Stage 5.3: report privacy, goal dates and study wording

- **Reports:** `src/services/journey/privacy.ts` takes the private records out *before* a report is built, so no section can mention them. The preview and the PDF are made from that same report. Goals about your body (any goal in the *Body* area or measured by a body measurement) count as measurements. Goal notes, measurement notes and daily notes need *Private notes*; photo captions and photo notes are never printed. Private parts go back to off for every new report: another kind, other dates, or after closing the preview. Your weight and the titles of your other goals are normal parts of a report, so don't put private details in those titles.
- **Goal dates:** each target counts only while it applied. Progress that already meets a new target is credited on the day that target began. A target reached earlier stays in Achievements after you raise it. Ranges and averages are judged on the deadline by the target that applied that day. The weight target from Settings follows the same rules, and nothing is credited before the first recorded target. A report about an earlier period shows the targets of that period. Dates are worked out from your records; no record is changed.
- **Study goal:** reached only at or above the goal; 1 to 14 minutes short is "almost", with the minutes; 15 or more shows what was missing. A period that includes today is never called missed.
- **Tests:** `tests/stage53.test.ts` reads the text back from finished PDF files for all 16 combinations of private parts.

## Stage 6: production
The app is live at https://growth-tracker-rho.vercel.app; pushing to `main` publishes it. Set-up, undoing a release and troubleshooting are in [DEPLOYMENT.md](DEPLOYMENT.md).

- **Opening (0.5.4):** with a copy on the device, the app opens it after at most 0.3 s and checks the account in the background. The first sign-in on a device still downloads everything.
- **Headers and addresses:** `vercel.json`, checked by `tests/deployment.test.ts`.
- **CI:** `.github/workflows/ci.yml` runs `npm ci`, `npm test` and `npm run build` on Node 24. It has no keys and never runs the live tests.
- **Live tests need their own project:** `npm run test:live` writes and deletes rows, so it is skipped until `.env.test.local` names a separate Supabase project (`TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY`) with all migrations applied and two empty users. It refuses the live site's project and the one in `.env.local` (`tests/support/liveTarget.ts`).
- **Two accounts, always tested:** `tests/isolation.test.ts` runs the same attacks on every synced table in a local PostgreSQL, as part of `npm test`.
- **Logging:** the app sends nothing to any monitoring service, and its two console messages are about storage only. To watch for problems without sharing personal data, use the Supabase and Vercel logs. If you add an error service later, send only the error name, version and page; never records, notes, addresses with codes, or photo links.
