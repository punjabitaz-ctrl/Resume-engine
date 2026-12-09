# Changelog

Earlier versions are described in their commit messages.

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
