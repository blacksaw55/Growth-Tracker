# Changelog

## Unreleased
- Signed out, the sign-in page opens first. *Continue in Preview mode* is remembered in this browser until you sign in.
- Pre-workout is at 6:10 instead of wake-up time, gym 6:30–8:30, breakfast 8:45. Saved meal times move only if they were still the old defaults.
- `npm run test:live` needs a separate test project and refuses the live site's one.
- New two-account test for every synced table, on an isolated database.
- Production checklist updated from the published site.

## 0.6.0 — 28 December 2026 (Stage 6: production readiness)
### Security
- Removed test logins from `.env.test.example`. They remain in Git history; the owner has changed the password and deleted the exposed test users.
- Security headers, including a Content-Security-Policy.
### Fixed
- A missing file on the live site returned the HTML page with status 200; it is now a 404.
- A report on an unfinished challenge showed the end date as if it had been reached. It now ends today and says "(so far)".
- A chart could stay wider than a narrow screen if the phone was turned while it was being drawn.
- If a page's file is gone after an update, the app loads the new version instead of doing nothing.
- Small grey text is easier to read, and headings are in the right order for screen readers.
### Changed
- Node.js 24 everywhere. Files with unique names are cached for a year.
- Tests and build run on GitHub for every change.
- New guides: deployment, backup and recovery, production checklist.

## 0.5.4
- Opens this device's copy straight away and syncs in the background.

## 0.5.3
- Private details stay out of PDFs unless chosen. Goal dates follow the target of the time. "Almost reached" for study goals.

## 0.5.2
- Goals, milestones, body measurements, private photos, reflections, achievements and PDF reports.

## 0.5.1
- Backups hold only the current account. Weight targets by date.

## 0.5.0
- Installable, works offline, Progress page, reminders. Data moved to IndexedDB.

## Earlier
- Stage 4: accounts and sync. Stage 3: fitness, diet, weight. Stage 2: learning. Stage 1: dashboard.
