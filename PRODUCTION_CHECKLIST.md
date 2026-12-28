# Production checklist

Live: https://growth-tracker-rho.vercel.app, version **0.6.0**, commit `81332b8`, published 28 December 2026.
Last checked: 28 December 2026.

**PASS** = really run, on the version above. **OWNER** = only you can check it. **BLOCKED** = can't be run yet, with the reason.

## Before 1.0.0: owner checks
Tick these yourself. 1.0.0 waits for all of them.

- [x] Change the password that was public in Git history. Confirmed by the owner on 28 December; the old logins were tried once and are refused. The other two exposed test users were deleted by the owner.
- [ ] **Forgot password** on the live site: the email arrives, its link opens, and the new password works. *No reset email has ever been requested on this project.*
- [ ] Android phone: *Update now*, header says *Synced*, records are there, offline and back online (steps below).
- [ ] Camera: one progress photo uploads. *No photo has been stored on the live project yet.*
- [ ] Google sign-in on the live site, all the way back into the app, with 0.6.0.
- [ ] Export a JSON backup and keep it somewhere safe (the Free plan has no backups to restore).

Useful, but not needed for 1.0.0: iPhone, Edge, and the confirmation email for a new account.

## Automated: live site (read-only)
| Check | Result |
| --- | --- |
| Vercel deployment | PASS: Ready, built with Node 24 (build log; the dashboard's 26.x is overridden by `engines`) |
| 26 pages and sections in Chrome, console errors | PASS: none |
| Direct links, refresh, unknown addresses | PASS |
| Missing files | PASS: 404 |
| Security headers and caching | PASS: CSP, nosniff, no framing, referrer, permissions, HSTS; assets 1 year, page and `sw.js` always checked |
| Service worker, manifest, offline start and pages | PASS: 88 app files stored, none from another address, no code or token |
| Google button | PASS up to Google's own page, with the right return address |
| Visitor access to the database | PASS: refused on all 37 tables and on sync; no photo listed or public |
| Row security, 13 migrations, 35 Realtime tables, private bucket | PASS |
| Email sign-in and staying signed in | PASS by server record: the owner's account signed in after the password change and has its 66 topics |
| Lighthouse accessibility and best practices, simulated phone | PASS: 100 and 100 in every completed run |
| Lighthouse performance, target 90 | **Not met on every page.** Home 85, Learning 92, Progress 89 (one run each). Later the same night, with this computer about 3 times slower: 60–71 in 7 runs, and 5 more gave no result. Measure again at https://pagespeed.web.dev, which doesn't depend on this computer |

## Automated: isolated two-user tests
Run on this computer against a separate PostgreSQL with the same migrations and security rules. The live project was not contacted.

| Check | Result |
| --- | --- |
| `tests/isolation.test.ts`: B can't read, change, delete, overwrite, plant or link to A's rows, on all 35 synced tables | PASS |
| Real production build in Chrome: A signs out, B signs in on the same browser and sees nothing of A | PASS |
| A's unsent change isn't sent by B, and goes out exactly once when A returns | PASS |
| B can't open or delete A's photo with its exact address; GPS details removed from photos | PASS |
| Server down: changes kept over refreshes, never says *Synced* | PASS |
| Expired login: nothing sent, data stays | PASS |
| JSON backup, photos ZIP and PDF: complete, own account only, private parts off by default | PASS |
| Update 0.5.4 → 0.6.0: one reload, data unchanged | PASS |
| `npm run test:live` on real Supabase (Auth, Realtime, Storage) | **BLOCKED**: needs a separate test project. Last PASS on 0.5.4. The tests now refuse the live project |

## Automated: code
| Check | Result |
| --- | --- |
| `npm test` | PASS: 318, 0 skipped |
| `npm run build` | PASS, no warnings |
| GitHub Actions on `81332b8` | PASS |
| Node 24 in `package.json`, `.nvmrc`, GitHub, Vercel | PASS |
| Example env files | PASS: names only |
| Secret keys in files and history | PASS: none. Old test logins remain in history and no longer work |
| `npm audit` | Browser packages: 0. Build tools: 4 moderate (`glob`, `minimatch` inside Workbox); they only read this project's own files while building, and the offered fix is a breaking downgrade. Check again when `workbox-build` is updated |

## Known risks
- Free Supabase plan: no automatic backups, and an unused project may be paused.
- The app can't restore from its JSON file.
- Supabase's leaked-password check is off (it needs a paid plan).
- Data on a device isn't encrypted; use a screen lock.
- Vercel publishes without waiting for the GitHub tests.

## Steps on real devices
Open the live site, sign in, add water, reload.

**Android, installed:** Settings › Install app; it opens without the address bar. Flight mode: open it, log water and a workout set, reconnect, see *Synced*. Add a photo with the camera. Nothing is hidden behind the bottom bar or keyboard.
**iPhone, Home Screen:** Safari › Share › Add to Home Screen, then sign in there (its storage is separate). Check the space around the camera cut-out and home bar, flight mode and one photo.
**Desktop Chrome and Edge:** install from the address bar, move around with Tab, save a PDF, open two tabs and see a change arrive.

## Every release
1. Raise the version, write the changelog.
2. `npm test`, `npm run build`, and no secret or `.env` file in `git status`.
3. New migration? Dry run, approve, apply, then publish.
4. A fresh backup of your own data.
5. After publishing: open the live site, sign in, reload `/progress`, and check the header says *Synced*.
