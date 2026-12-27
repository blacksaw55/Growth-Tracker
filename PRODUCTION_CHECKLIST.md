# Production checklist

PASS = really run. BLOCKED = can't be run yet. MANUAL = only a person with the device or inbox can check it.
Last run: 28 December 2026, version 0.6.0 (not published yet), against the live 0.5.4 and its Supabase project.

## Must be done before 1.0.0
| Check | Status |
| --- | --- |
| Change every password that was in `.env.test.example` (public in Git history) | **FAIL**: open |
| `npm run test:live` with two empty users on this version | **BLOCKED**: test user A no longer exists. Last pass: 0.5.4 |
| Live site after publishing: headers, 404 for missing files, sign-in, photo, update | BLOCKED: not published |
| Forgot password and confirmation email on the live site | MANUAL |
| Android and iPhone checks below | MANUAL |

## Checked
| Check | Status |
| --- | --- |
| Clean `npm ci` and build without any keys, Node 24 | PASS |
| `npm test` | PASS: 313, 0 skipped |
| `npm audit`, packages that reach the browser | PASS: 0 |
| `npm audit`, build tools | 4 moderate (`glob`, `minimatch` inside Workbox). Only used while building; the offered fix is a breaking downgrade |
| No secret keys in files or history | PASS |
| Every page opens directly and after a refresh | PASS |
| 26 screens at 320, 360, 390, 430, 768, 1024 and 1440 px | PASS |
| New security headers with sign-in, Realtime, photo upload and delete, PDF, offline | PASS: production build on this computer |
| Update 0.5.4 → 0.6.0 | PASS: one reload, saved data unchanged |
| Offline start and pages; no private data in the app cache | PASS |
| Database: row security on every table, visitors have no rights, Realtime on 35 tables, types match | PASS |
| Photo bucket private, owner only, JPEG only, 5 MB | PASS |
| Lighthouse on the live 0.5.4, simulated phone | Performance 67–80, Accessibility 93–97, Best Practices 100 |
| Lighthouse on this build | Accessibility 100, Best Practices 100. Measure performance again on the live site |

## On real devices
For each: open the live site, sign in, add water, reload.

**Android, Chrome:** page fits; the number keyboard opens; nothing is hidden behind the bottom bar.
**Android, installed:** Settings › Install app. Opens without the address bar. Flight mode: open it, log water and a workout set, reconnect, see *Synced*. Take one progress photo with the camera. Tap *Update now* when offered.
**iPhone, Safari:** the same as Android Chrome. Open a password email link in Safari.
**iPhone, Home Screen:** Share › Add to Home Screen. Sign in there again (its storage is separate). Check the space around the camera cut-out and the home bar, flight mode and one photo.
**Desktop, Chrome and Edge:** install from the address bar, use Tab to move around, save a PDF, open two tabs and see a change arrive.

## Every release
1. Version raised, changelog written.
2. `npm test`, `npm run build`, no secret or `.env` file in `git status`.
3. New migration? Dry run, approve, apply, then publish.
4. A fresh backup of your own data.
5. After publishing: open the live site, sign in, reload `/progress`, and check the header says *Synced*.
