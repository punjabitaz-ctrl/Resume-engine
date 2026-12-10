# Security and code review (v0.15.0, 12 Nov 2026)

Scope: everything in this repository. Method: reading the code, static searches for risky patterns, `npm audit` on the bundled libraries, and automated tests in `tests/security.js`.

## What the app holds

Resume text, work history, wins, job postings, interview notes and an AI provider key. All of it lives in the user's browser (IndexedDB plus local or session storage), or in the user's own Claude account in the inside-Claude copy. There is no server.

## Findings and fixes

| # | Finding | Risk | Fix |
| --- | --- | --- | --- |
| 1 | Fonts were loaded from Google on every visit | Third party learns the visit and IP address | Removed. System fonts only. The page now makes no third-party request except the chosen AI engine |
| 2 | All code sat in an inline script, so no script policy could be set | An injected script would run freely | Split into `index.html`, `app.js`, `app.css`. Standalone copies set a content security policy: scripts from own files only, no plugins, no form posts, no base tag |
| 3 | The page could be framed by another site | Clickjacking the approval taps | Standalone copies blank themselves and stop when framed |
| 4 | Provider errors could echo the API key into toasts, the error log, problem reports and the console | Key leaks into a public GitHub issue | `scrub()` removes the live key and key-shaped strings everywhere text leaves the app |
| 5 | Resume, posting and source text went into prompts unmarked | A posting could carry instructions for the AI | Text is fenced as material and the house rule tells the AI to treat it as data. Human approval of every change remains the hard stop |
| 6 | Imported backups were trusted as is | A crafted file could plant odd ids, types or prototype keys | `cleanData()` runs on every load and import |
| 7 | Bundled jsPDF 2.5.1, mammoth 1.6.0 and PDF.js 3.11.174 had published advisories, including script execution from a crafted PDF | Opening a hostile file | Upgraded to jsPDF 4.2.1, mammoth 1.13.0, PDF.js 6.5.438; `npm audit` reports none. PDF reader runs with evaluation off |
| 8 | "Delete everything" left restore points, drafts, incident records and the error log | Data thought deleted stays on disk | All cleared |
| 10 | Backups were plain JSON holding the whole work history | Anyone with the file reads everything | v0.14: every backup is encrypted with the user's password (AES-256-GCM, PBKDF2-SHA256, 600,000 rounds, fresh salt and nonce each time). No plain export exists. Wrong passwords and tampered files are rejected. Older plain backups still restore, with a warning |
| 11 | The injection defence was a single fixed marker and a rule | Material could guess the marker, hide text in invisible characters, or pose as a system message | v0.15: one-time code on real markers per request; zero-width, direction-override, tag and control characters stripped from what is sent; a scan for wording aimed at an AI flags the source or posting; a flagged source is untrusted, so none of its facts is approved automatically; versions are checked for links and addresses missing from the user's facts; every number needs the user's confirmation before export |
| 12 | One 170 KB code file | Hard to review and change safely | Split into twelve ordered files under `js/` |
| 9 | Key storage was not explained | False sense of safety | Settings now says the key is stored unencrypted in this browser |

## Checked and found sound

- No `eval`, `new Function` or `document.write`. Six `innerHTML` writes, all fed by strings built with the escaping helper.
- No unused top-level names; no dead code paths found.
- The approval gate still needs a real user tap (`isTrusted`) and cannot be granted by code.
- No key, account or model name in the code.

## Accepted limits

- Injection defences reduce risk; they do not remove it. A posting can still colour how the AI words things. The number lock, the fact review and the user's read of each version are the backstop.
- Rules and material travel in one message. Moving the rules to a separate system message would be stronger and is worth doing once it can be tested against real providers.
- Technical retries run without a tap (see README). They are limited to a frozen list that changes no saved content.

- The key is not encrypted at rest. Any encryption done in the page could be undone by the same page, so it would add no real protection. Use a revocable key with a spend cap; "this session only" storage is available.
- Styles allow inline style attributes (`style-src 'unsafe-inline'`); scripts do not.
- The connect policy allows any https or http host, because the user may point the app at any provider or a local model.
- Anyone with access to the browser profile can read the data held there. Backups are locked, but only as strong as the password chosen; a forgotten password cannot be recovered.
- Text sent to an AI provider is governed by that provider's terms.

## Not yet verified

- The app has never been opened in a real browser or used with a real provider. The policy, frame refusal and PDF reader are tested in jsdom and Node only.
- PDF upload is expected to fail when the page is opened straight from disk, since browsers block module imports on `file://`. It fails with a clear message.

## Launch review (v0.21.0, 25 Nov 2026)

Reviewed before the first tester group. Fixed:

- Problem reports no longer open a public GitHub issue. **Email this report** opens the tester's own mail, addressed privately, with the report (no resume content, no key) filled in.
- A second tab of the app loads nothing and says the app is open in another tab, so two tabs cannot overwrite each other.
- Plain http connections are allowed only to this computer (localhost, 127.0.0.1), in the page's policy and in the Settings and Whisper address checks. Providers use https.
- A crafted backup could place markup through a saved mock interview's speaker label. It now accepts only the two known values.
- Settings shows requests and tokens used this session, as the provider reported them, and says the remembered key is saved unencrypted in this browser.
- Leaving the page while recording, or with unsaved audio, asks first; recordings show their size and warn when too large for hosted Whisper services.
- The hosted copy sends security headers from `_headers` (the same content policy plus no framing, no referrer, microphone for this site only).
- The full test suite runs on GitHub on every push.
- Success text in the light theme now meets the 4.5 to 1 contrast standard.

Hosting the app at its own https address also removes a localhost risk: every program served at localhost:8000 shares one storage area, so another local tool on that port could read the saved key and data. The local copy remains available; testers who use it should not run other tools on port 8000.

## Alerts and phone alerts (v0.23.0, 9 Dec 2026)

- Alerts are worked out in the page from the user's own data. Settings, snoozes, done marks and learning items are kept in the profile and cleaned on every read (`alCfg`, `learnItems`), so a crafted backup cannot plant markup, odd keys or out-of-range values; every value printed on the page is escaped.
- Phone alerts are offered only at an https address outside Claude. The page talks only to `/push/*` on its own address (same origin, credentials same-origin, redirects not followed), so the push Worker's Access check and origin check apply. It sends the push address once and then only alert times; tests check that no role, company or name is in any request.
- The alert text waits on the phone in IndexedDB (`resume-engine-push`), outside the main data, so the service worker can show it while the app is closed. By default it names only the kind of reminder; names are shown only if the user picks that.
- `sw.js` caches nothing and has no fetch handler, so it cannot serve a stale or tampered copy of the app. It reads only that small store and opens only the app's own address.
- Turning alerts off, or Delete everything, tells the server to forget the phone, drops the browser's push address and deletes the store.
- Accepted limit: the push service needs Cloudflare Access on the hosted address, so testers sign in with an email code before the app opens. The push Worker holds at most 12 phones for Jobs (docs/PHONE-ALERTS.md).

## Sync across devices (v0.24.0, 9 Dec 2026)

- Optional, and only in the standalone copy at `http://localhost:8000` or an https address; never inside Claude.
- **What is in the Drive copy:** the saved data only, as items: each profile field, role, fact, lesson, source, job and resume version, with the time each last changed and a list of deletes from the last 400 days. Nothing else.
- **What is not in it:** the AI key, the Whisper key, the phone alert subscription, the theme and other settings (`Prefs`), drafts and screen state, the error log, the backup folders, and the sync passphrase. `tests/sync-re.test.js` opens the uploaded copy and checks that no key, passphrase or setting is in it.
- The copy is locked in the page before upload (AES-256-GCM, PBKDF2-SHA256 with 600,000 rounds, fresh salt and nonce). Google stores it but cannot read it. A wrong passphrase changes nothing on either side.
- Google sign-in uses the OAuth token flow with the `drive.appdata` scope only, so the app can reach only its own hidden folder. The token stays in memory for about an hour, is taken out of the address bar as the page loads, and is checked against a one-time state value. No client secret is used or stored.
- On each device the client ID, the passphrase and the sync ledger (fingerprints of the items at the last sync) are kept in this browser's IndexedDB with the rest of the data. They are not synced, not in backups and not in problem reports. **Turn off here** and **Delete everything** remove them.
- What comes from Drive is untrusted: it goes through `cleanData()` like a loaded backup, ids and profile field names must be plain, prototype keys are dropped, and items that are not objects are ignored.
- An item changed on the device while a sync runs is left alone and goes up at the next sync. Many items missing at once are not deleted on other devices.
- New outside addresses in the code: `https://accounts.google.com/o/oauth2/v2/auth` (sign-in, a page navigation) and `https://www.googleapis.com` (Drive calls). The content policy already allowed https connections, and page navigations are not limited by it.
- Not yet verified: never run against real Google Drive or on a phone. The tests use a stand-in for the Drive calls.


## Hosted copy behind Cloudflare Access (v0.25.0, 9 Dec 2026)

- The hosted copy is a Worker with static assets only: no Worker script, no server code, no database, no secret. The host delivers files; data stays in each browser.
- Its only address is the custom domain, protected by its own Access application (domain with no path, so `/push/*` is covered too). `workers_dev` and `preview_urls` are off, because those addresses would sit outside Access.
- The served folder (`site/`) is made from an allow list: docs, tests, local start files and package files are never uploaded. The repository is public under AGPL-3.0, so the app's code itself is not secret; the sign-in keeps the running app and phone alerts private to Taz and the testers.
- The deploy checks from outside that the address asks for the Access sign-in, and offers to take the app offline at once if it opens without one.
- `X-Robots-Tag: noindex, nofollow, noarchive` on every page and a `robots.txt` that disallows GPTBot and every other crawler.
- Not yet verified against a real Cloudflare account: the checks use stand-ins and `wrangler deploy --dry-run`.
