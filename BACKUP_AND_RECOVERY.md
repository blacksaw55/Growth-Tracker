# Backup and recovery

## Where your data is
| Place | What it holds |
| --- | --- |
| Your Supabase account | Everything synced: records and private photos |
| This browser or installed app | A copy of the account, plus changes not sent yet |
| Preview mode | Only on that browser, at that address |

Browser storage belongs to **one address**. Data saved at `localhost:5173` does not appear at `localhost:4173` or on the live site. The iPhone home-screen app also has its own storage, separate from Safari. Your account is what connects them.

## Make a backup
Do this once a week and before anything big. **Settings › Storage and sync**:
1. If you're signed in, press **Sync now** and wait for *Synced* with nothing waiting.
2. **Export backup (JSON)**: all records, including unsent changes.
3. **Settings › Progress photos › Download photos (ZIP)**: the pictures. The JSON only lists them.

Keep both files private, and never in the project folder's Git history.

## What can and can't be restored
- **There is no "restore from JSON" button in the app.** The file is a complete, readable copy of your records, but putting it back needs manual work by a developer.
- Deleted a record, and the deletion synced? It is gone from every device. Only a backup file or a database backup has it.
- Lost or changed your phone? Sign in on the new one; everything synced comes back.
- Cleared the browser's data before it synced? Those unsent changes are lost.
- Deleted an account in Supabase? Its records are deleted with it.
- Database backups depend on your Supabase plan. See *Database › Backups* in the dashboard; this project is on the **Free plan, which has no automatic backups you can restore**, and Supabase may pause a free project that nobody uses for a week. Restoring one takes the **whole database**, for every user, back to that moment. Photo files are not part of it.

**Undoing a release is not a data restore.** Vercel's rollback changes the app's files only.

## Copy a database backup yourself
```
npx supabase db dump --remote -f schema.sql
npx supabase db dump --remote --data-only -f data.sql
```
Needs Docker. `data.sql` holds everyone's private data: store it outside the project.

## Move Preview data from localhost to the live site
Preview data can't be carried to another address, but your account can carry it. Do it **once**:

1. Open the localhost address where the data is. Export the JSON, and the photos ZIP. Keep both.
2. Sign in there, to the account you want to use. Check the email address shown in Settings.
3. The app shows this device and the account side by side:
   - **Empty account:** import this device's data.
   - **Account with data:** keep the account as it is, or add this device's data to it. Same-day records are combined, and you're told what was kept.
4. Wait for *Synced*, with nothing waiting in Settings › Storage and sync, and no photos waiting to upload.
5. Open the live site and sign in to the same account. If it asks about Preview data there, choose to keep the account's data.
6. Compare with the old address: topics completed, study hours, workouts, last weigh-in, number of photos. Open one photo.
7. Keep the localhost data and both files until everything matches. The app never deletes the Preview data.

If the import is interrupted, run it again: records already saved are not duplicated.

## If something looks wrong
1. Don't clear the browser's data and don't uninstall the app: unsent changes are only there.
2. Export a backup first. If the app doesn't open, the recovery screen has **Download a backup**.
3. Then try *Sync now*, or sign in on another device to see what the account has.
