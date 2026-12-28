# Deployment

Live site: https://growth-tracker-rho.vercel.app

**Every push to `main` publishes to the live site.** Vercel hosts the app's files; Supabase holds accounts, data and photos. They are separate: publishing never changes the database, and a database change never publishes the app.

## Run it on your computer
1. Install Node.js 24 (`.nvmrc`). With nvm: `nvm install 24`, then `nvm use 24`.
2. `npm ci`
3. Copy `.env.example` to `.env.local` and fill in the two values below. Leave them empty for Preview mode.
4. `npm run dev` → http://localhost:5173

To try the real production build, including offline use: `npm run build`, then `npm run preview` → http://localhost:4173.

## Environment variables
| Name | Value | Where to find it |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` | Supabase › Connect |
| `VITE_SUPABASE_ANON_KEY` | the **publishable** key, `sb_publishable_…` | Supabase › Settings › API Keys |

Everything named `VITE_…` is visible to anyone who opens the site. Never put a secret key, the `service_role` key, a database password or a test login there. The example files hold names only; `tests/deployment.test.ts` fails if a value is added.

## Vercel
`vercel.json` sets most of this:

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Install / build / output | `npm ci` / `npm run build` / `dist` |
| Node.js | 24.x (from `engines` in `package.json`; the dashboard may still show 26.x, and the build log says which was used) |
| Production branch | `main` |

**First time only:** Vercel › Add New › Project › import the GitHub repository › add the two environment variables for *Production* › Deploy. After changing a variable, redeploy: values are built into the files.

What `vercel.json` does:
- **Pages:** any address without a file ending opens the app, so refresh and direct links work.
- **Missing files** return 404. They must never return the HTML page, or an old open tab would try to run HTML as a script.
- **Caching:** files in `/assets/` have a unique name per version and are kept for a year; the page and `/sw.js` are always checked.
- **Security headers:** a Content-Security-Policy allowing only this site and `*.supabase.co` (HTTPS and WebSocket), no embedding in other sites, camera for this site only, no microphone or location. If you add another service, add its address to `connect-src`, or the browser will block it. The same applies to a custom Supabase domain.

## Supabase
### Check the migrations
```
npx supabase migration list --remote
npx supabase db push --dry-run --remote
```
The first shows the local and remote lists side by side; the second should say there is nothing to apply. Only run `db push` after reading the dry run. Never edit a migration that was already applied; add a new one.

### Authentication › URL Configuration
| Setting | Value |
| --- | --- |
| Site URL | `https://growth-tracker-rho.vercel.app` |
| Redirect URLs | `https://growth-tracker-rho.vercel.app/auth/callback` and `/auth/reset`; the same two for `http://localhost:5173` and `http://localhost:4173` |

`supabase/config.jsonc` holds the same values. Running `supabase config push` overwrites the dashboard with that file, so read its preview first.

### Google sign-in
1. Google Cloud › Google Auth Platform › Clients › your web client.
   - *Authorised JavaScript origins:* the live address and `http://localhost:5173`.
   - *Authorised redirect URI:* `https://<ref>.supabase.co/auth/v1/callback` (Supabase, not this site).
2. Supabase › Authentication › Sign In / Providers › Google: paste the client ID and secret.
3. While the Google app is in *Testing*, only the listed test users can sign in. Publish it to let others in.

### Confirmation and password emails
Supabase's built-in sender is for testing and only sends a few emails an hour. If other people will use the app, set up *Authentication › Emails › SMTP Settings* with your own provider. Links must be opened in the browser that asked for them.

## Publish an update
1. Raise `version` in `package.json` and add a section to `CHANGELOG.md`.
2. `npm test` and `npm run build`.
3. If there is a new migration, apply it **before** pushing the app that needs it.
4. Commit and push to `main`. GitHub runs the tests; Vercel publishes at the same time and doesn't wait for them.
5. Open the live site. Installed apps show **Update now**; nothing is reloaded without asking.

To test before publishing, push another branch: Vercel makes a private preview address. Previews use the same database unless you give *Preview* its own variables, and signing in there needs its address in the Redirect URLs.

## Undo a release
Vercel › Deployments › the last good one › ⋯ › **Instant Rollback**. This changes the app's files only. It does **not** bring back data, undo a migration or change anyone's records. For data, see [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md). After a rollback, new pushes are not published until you promote a deployment again.

## Problems
| What you see | Check |
| --- | --- |
| "Preview mode" on the live site for everyone | The two environment variables are missing in Vercel. Add them and redeploy |
| Google shows `redirect_uri_mismatch` | The redirect URI in Google must be the Supabase address above |
| The email link opens localhost | Site URL in Supabase |
| "Link expired" | Ask for a new one, and open it in the same browser |
| *Sync failed* | Supabase status, then Settings › Storage and sync › Sync now. Changes wait on the device |
| The console says *Content Security Policy* | An address missing from `connect-src` in `vercel.json` |
| An old version keeps opening | Tap **Update now**, or close every tab of the app and open it again |
| Vercel can't build | Run `npm ci` and `npm run build` with Node 24 on your computer |
