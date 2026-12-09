# Sync across devices: one-time Google setup (v0.24.0)

Resume Engine can keep your fact base, jobs and resumes the same on every device you use, through your own Google Drive. You do the Google part once. After that, each device needs only the client ID and your sync passphrase.

## What it does

- One file, `resume-engine-sync.json`, in the hidden app-data folder of your Drive. It does not show in your Drive files, and other apps cannot open it.
- The file is locked with your sync passphrase (AES-256-GCM, key from PBKDF2-SHA256 with 600,000 rounds). Google stores it but cannot read it.
- Every device merges; nothing is overwritten wholesale. Each role, fact, lesson, source, job and resume version is its own item, and so is each profile field (your name, your alert settings, your learning plan and so on). Items from every device are kept, a change wins over an older change to the same item, and a delete on one device removes the item on the others (unless it was changed again later).
- What is synced: the profile, roles, facts, lessons (memory), sources, jobs and resume versions. Nothing else.
- What is never synced: your AI key, your Whisper key, the phone alert subscription, the theme and other settings on this device, and the sync passphrase itself. Each device keeps its own.
- The app asks Google only for the app-data permission (`https://www.googleapis.com/auth/drive.appdata`). It cannot see anything else in your Drive.

## Where it works

- The copy on your computer, started with `start-windows.bat` or `start-mac.command` at `http://localhost:8000`. Always open it at `localhost`, as the start files do: `127.0.0.1:8000` is a different address to Google.
- The hosted copy at `https://resume.tazabbas.com` (docs/HOSTING.md), once it is deployed. That is what lets a phone and a computer sync: a phone cannot open your computer's `localhost`. Until it is deployed, sync works between computers that each run the local copy.
- Not inside Claude, and not when `index.html` is opened straight from a folder.

## Reuse the Google project from LifeOS and Wellness sync

Use the same Google Cloud project and the same Web application OAuth client that LifeOS and Wellness sync use. Open https://console.cloud.google.com, pick that project, then **APIs and Services** > **Credentials** > your Web application OAuth client, and add:

For the copy on your computer:

- Authorised JavaScript origins: `http://localhost:8000`
- Authorised redirect URIs: `http://localhost:8000/`

For the hosted copy (if you deploy it at another address, use that one):

- Authorised JavaScript origins: `https://resume.tazabbas.com`
- Authorised redirect URIs: `https://resume.tazabbas.com/` (with the slash at the end)

Testers who use your client ID: add each one's Google account under **Test users** on the project's OAuth consent screen (or Audience) first (docs/HOSTING.md, Testers).

Save, then copy the client ID (it ends in `.apps.googleusercontent.com`). Google can take a few minutes to apply a new address. Skip to **On each device**.

## New Google Cloud project (only if you have none)

1. Go to https://console.cloud.google.com and sign in with the Google account whose Drive should hold the sync file.
2. Create a project (for example "Sync").
3. **APIs and Services** > **Library** > "Google Drive API" > **Enable**.
4. **APIs and Services** > **OAuth consent screen**: External, an app name, your email for support and developer contact. Add no scopes. Add your own Google account as the only test user. Leave it in Testing; do not publish it.
5. **APIs and Services** > **Credentials** > **Create credentials** > **OAuth client ID** > Web application. Add the origins and redirect URIs listed above. Create it and copy the client ID. The client secret is not needed and the app never asks for it.

## On each device

1. **First device** (the one with your data): **Setup** > **Sync across devices**. Paste the client ID, choose a sync passphrase of 10 characters or more, type it twice, and press **Sync now**. Google asks you to sign in and allow access to the app's own data. Google warns that the app is unverified because it is your own test project; that is expected. You come back to the app and it uploads the locked copy.
2. **Another device**: open Resume Engine there, **Setup** > **Sync across devices**, the same client ID and the same passphrase, **Sync now**. Everything from the first device arrives. If that device already had data, both sides are merged.
3. The AI key is not synced, so connect the AI engine on each device (Setup > AI engine).

## Day to day

- While the app is open it syncs by itself: about 15 seconds after you change something, every 10 minutes, and when you switch away from it.
- The **Sync** button at the top runs a sync straight away (and reloads the saved data). With sync off it only reloads.
- The Google sign-in lasts about an hour and is kept in memory only. With **Sync when the app opens** on, the app signs you back in to Google by itself once per session, after the first successful sync. If Google wants a tap, the status line says "Tap Sync now".
- Setup > Sync across devices shows when it last synced.

## Limits, stated plainly

- If you lose the sync passphrase, nobody can open the Drive copy. Each device still has its own data: **Turn off here**, **Delete the Drive copy**, and start again with a new passphrase. The passphrase is kept on each device in this browser's storage, like the rest of your data.
- A device with a different passphrase cannot open the copy and changes nothing; it says so.
- While the Google project is in Testing, Google asks you to sign in again after seven days.
- Two devices that change the same item before either syncs settle on one version; the other change to that item is lost. Different items are never lost. A job is one item, notes and prep included.
- Deletes are remembered for 400 days. A device that has been off for longer than that may bring an old deleted item back.
- If many items vanish from a device at once (10 or more, and at least half of what was synced) without being deleted one by one, the app treats it as a mistake: nothing is deleted on the other devices, the items come back from Drive, and the app says so. The same happens when restoring a backup removes most of what was synced. To start fresh from a backup, **Turn off here**, **Delete the Drive copy**, restore, then set sync up again.
- **Turn off here** stops sync on that device only. **Delete everything** in Setup clears the device and turns sync off there, but does not touch the Drive copy. **Delete the Drive copy** removes it from Drive; the devices keep their data, and the next sync from any device makes a new copy.
- Not yet tried with a real Google account or on a phone: the tests use a stand-in for Google Drive.

## Cloudflare Access in front of the app

If the hosted address sits behind Cloudflare Access (as phone alerts need), Google sends the browser back to the app's address, and that return passes Access too. Sign in to Access first, then press Sync now. If you land on an Access page instead of the app, sign in to Access in the same tab, reload, and press Sync now again. A long Access session (for example 1 month) avoids this.
