# Changelog

Earlier versions are described in their commit messages.

## 0.28.0 (10 Dec 2026): Feed Dashboard

- New card in Settings, **Feed Dashboard**: tick Send to Dashboard and paste the hub code from Dashboard (Settings, Connected apps). After each sync that changed something, Work sends Dashboard a short list of your jobs, so Dashboard's Job search area shows where each application stands.
- What is sent: company, title, status, the day added, the day you applied and how many resume versions each job has (newest 500). Never the job description, the job link, your fact base, resumes, notes or keys.
- The file sits in the same hidden Drive folder as the sync copy, locked with the hub code, so only Dashboard can open it, and Dashboard only reads it. Send now and Remove the feed from Drive are on the card. The format is in docs/HUB-FEED.md.
- The hub code and the feed settings stay on this device: not synced, not in backups or problem reports. Delete everything clears them.

## 0.27.1 (10 Dec 2026): work.tazabbas.com only

- The move to work.tazabbas.com is finished, so the Worker no longer serves jobs.tazabbas.com.

## 0.27.0 (10 Dec 2026): Work, at work.tazabbas.com

- The app is now called **Work** and lives at **work.tazabbas.com**: header, tab title, home-screen name, alerts, calendar file, guide, problem reports and docs. The deploy now offers work.tazabbas.com, and the double-click file is **Deploy Work.bat**.
- jobs.tazabbas.com keeps answering until the move is finished, so nothing breaks meanwhile. Data in the browser belongs to each address, so on the new address connect Drive sync again with the same passphrase and enter the AI key again; turn phone alerts on again and add the app to the home screen again.
- The repository, the Worker, the sync file and every stored key keep their old names, so saved data and sync carry on unchanged.

## 0.26.1 (10 Dec 2026): a business-like icon

- New app icon: a cream briefcase with a gold clasp on navy, in place of the paper sheet. It shows on the home screen, in phone alerts and, new, in the browser tab.

## 0.26.0 (10 Dec 2026): Jobs, with simpler menus

- The app is now called **Jobs**, the name of its address (jobs.tazabbas.com): header, tab title, home-screen name, alerts, calendar file, guide and docs. The repository, the Worker and every stored key keep their old names, so saved data, sync and alerts carry on unchanged.
- Thirteen tabs are now five sections: **Home** (Overview, Alerts), **Profile** (Sources, Fact base, Wins, Intake, Learned), **Apply** (Postings, Tailor, Outreach), **Interview** (Prep, Mock interview) and **Settings**. Pages of the open section show as tabs under the header. On a phone the five sections sit in a bar at the bottom of the screen.
- The app opens on Home, which now holds the start checklist. Old links (#sources, #tailor and so on) still work.
- The header keeps only the name, the save note and Sync. The theme switch, the counts and the guide moved to Settings.
- Settings is grouped into cards: AI engine, Sync, Backup and restore, Appearance, Help (guide, checklist, how it works, sharing), Report a problem, Health check and Start over.
- The guided tour is down from 17 steps to 8, and can be shown again from Settings, under Help.

## 0.25.0 (9 Dec 2026): the hosted copy at jobs.tazabbas.com

- Resume Engine can now be hosted at `https://jobs.tazabbas.com` behind a Cloudflare Access sign-in, as LifeOS and Ppl are. That address is what lets a phone sync with a computer, take phone alerts and install the app, and lets testers use it with nothing to install. Steps, testers and updates: docs/HOSTING.md.
- `deploy/cloudflare`: a Cloudflare Worker with static assets only (no server code, no workers.dev or preview address), and **Deploy Resume Engine.bat**, a double-click deploy that checks the address first, signs in to Cloudflare, deploys, then checks from outside that the address asks for the Access sign-in and offers to take the app offline if it does not.
- `scripts/site.mjs` makes `site/`, the lean folder that is served: the app's own files and nothing else, and it refuses to make one if a file the app loads is missing.
- Every hosted page says `noindex, nofollow, noarchive`, and a new `robots.txt` turns away GPTBot and every other crawler.
- The page asks for its manifest with the Access sign-in (`crossorigin="use-credentials"`), so installing on a phone works behind the sign-in.
- The guides for Drive sync, phone alerts and testers (SYNC-SETUP.md, PHONE-ALERTS.md, START-HERE.md) now name the address and the Access sign-in.
- New tests/hosting.test.mjs (plain node, stand-ins for Cloudflare and the address).

## 0.24.0 (9 Dec 2026): sync across devices

- New **Sync across devices** card in Setup: keeps the fact base, jobs and resumes the same on your phone and your computer through your own Google Drive. Setup steps: docs/SYNC-SETUP.md.
- One locked file in the hidden app-data folder of your Drive (AES-256-GCM, PBKDF2-SHA256 with 600,000 rounds, your sync passphrase). The app asks Google only for the app-data permission.
- Merges item by item: each role, fact, lesson, source, job, resume version and profile field. The newer change wins, deletes reach the other devices and are remembered for 400 days, and many items missing at once are brought back from Drive instead of being deleted everywhere.
- Never synced: the AI key, the Whisper key, the phone alert subscription, theme and other settings, and the sync passphrase.
- Syncs by itself while the app is open (about 15 seconds after a change, every 10 minutes, and when you switch away), and signs in to Google again once per session when "Sync when the app opens" is on.
- The **Sync** button at the top runs a Drive sync when sync is set up, and still reloads the saved data.
- **Turn off here** and **Delete the Drive copy**. **Delete everything** also turns sync off on this device and leaves the Drive copy alone.
- The guided tour has a sync step (standalone copy only).
- The sync core (js/03a-sync-core.js) is the same file as in Ppl, Work, Life and follows Wellness 1.2. New tests: tests/sync-core.test.js and tests/sync-re.test.js (plain node, with a stand-in for Google Drive).

## 0.23.0 (9 Dec 2026): alerts and phone alerts

- New **Alerts** tab, next to the Dashboard, with a count of what is overdue or due today on the tab itself.
- Alerts for application follow-ups (the follow-up date in the job table, or 3 workdays after applying when none is set), interviews coming up, roles saved but not applied to after 5 days, no job-search activity for 7 days, and the weekly application goal.
- Professional development: certifications with an expiry date, courses, reading and other learning with a target date, a weekly learning goal in hours, and a quick log of learning time.
- Each alert can be opened, snoozed until tomorrow or next week, or marked done. Done never changes the job itself.
- Alert settings: switch each kind on or off, days of heads-up, the day counts, and which weekday the goals are checked.
- Phone alerts at the hosted address, even while the app is closed: one alert a day at a chosen hour and one two hours before an interview with a time. Uses the shared push service (app id `resume`); it gets only alert times. Choose whether an alert shows a general line, the kind of reminder (default) or names. Setup steps: docs/PHONE-ALERTS.md.
- A copy started on this computer does not offer phone alerts and says why; the rest of the Alerts tab works there.
- **Download calendar file** (.ics) with follow-ups, interviews, certification expiries and learning targets, each with a reminder.
- The start guide has an eighth step, Set up your alerts; Run alert setup again brings it back. The guided tour has an alerts step.
- The app can be added to a phone home screen (manifest and icons), which iPhone needs for alerts.
- New tests/alerts.js.
