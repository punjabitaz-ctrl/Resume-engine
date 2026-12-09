# Changelog

Earlier versions are described in their commit messages.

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
