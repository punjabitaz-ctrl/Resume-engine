# Work (formerly Jobs and Resume Engine)

A browser app that builds a reusable fact base from your career material and writes a tailored, ATS-safe resume for each job posting.

It is one HTML file plus four bundled libraries. There is no server and nothing is built in: every user connects their own AI engine, either an API key from a provider or a model running on their own computer. No keys, accounts or model names are hard-coded anywhere in this project.

## What it does

Five sections in one bar (at the bottom on a phone, at the top on a computer), each with a few pages as tabs:

- **Home:** Overview (with the start checklist) and Alerts.
- **Profile:** Sources, Fact base, Wins, Intake and Learned.
- **Apply:** Postings, Tailor and Outreach.
- **Interview:** Prep and Mock interview.
- **Settings:** AI engine, sync, backup, theme, help and the getting-started guide.

| Page | Job |
| --- | --- |
| Overview | Your search at a glance: applications, jobs that reached an interview, interview rounds and offers as tiles; a pipeline chart (applied, 1st, 2nd and later interviews, offer); status mix; applications per week; rounds by type; a Due next list (follow-ups and interviews in the coming week, overdue first); a weekly application goal; which sources (referral, LinkedIn, job board and so on) lead to interviews; and one table of every role with status, source, next step and its date, posting link and point of contact, editable in place and downloadable as a spreadsheet. Every number comes from what you recorded. |
| Alerts | Reminders that keep the search moving and keep you learning: follow-ups after you apply (3 workdays unless you set a date), interviews coming up, roles saved but not applied to, quiet spells with no activity, your weekly application goal, certifications that expire, learning target dates and a weekly learning goal with a time log. Open, snooze or mark done; choose which kinds and how far ahead. At the hosted address, phone alerts arrive even while the app is closed ([docs/PHONE-ALERTS.md](docs/PHONE-ALERTS.md)); anywhere, a calendar file carries the dated ones. |
| Sources | Upload PDF, DOCX or text (resume, LinkedIn, portfolio, project notes). Claude splits it into atomic facts. Long documents are read in parts. |
| Wins | Your accomplishments told in full using STAR (situation, task, action, result): projects, awards, deliverables, recognition. Scored for strength, tracked per role, checked against a posting. |
| Intake | Asks 7 questions aimed at gaps in the fact base, optionally targeted at one job. Answers become facts. |
| Fact base | The only material the writer may use. Edit, switch off, move between roles, merge duplicate roles. |
| Postings | Paste a posting. Get a weighted keyword map, an evidence score against your facts, and a status tracker. |
| Tailor | Writes a version per job. Keyword match, checks, gaps, four templates, DOCX / PDF / TXT export, version history, compare, mark as sent. |
| Prep | Story bank by theme, interview rounds, likely questions matched to your stories, timed practice with feedback, "tell me about yourself", research notes, debrief and thank-you drafts. |
| Mock interview | A live practice interview with the same key: pick a job, round and seniority, answer by typing, and the interviewer asks follow-ups the way a real one would. At the end you get scores for structure, specificity, relevance and concision, what worked and what to improve per answer, and which of your own wins to use instead. Saved with the job. |
| Outreach | Drafts cover letters, recruiter and hiring manager notes, referral asks, follow-ups and connection requests from your approved facts only; any number not in your facts or the posting is flagged and blocks copying until you check it. Call review: load a transcript file from Whisper or OpenWhisper (txt, vtt, srt, json) or paste notes, and get feedback on the call, what they asked, next steps, follow-up points and a follow-up email to personalise. Optional recording in the browser with a consent check, transcribed by a Whisper server you choose. Nothing is ever sent by the app. |
| Learned | Learned lessons (from your hand edits and results), results table, and your own standing instructions. |
| Settings | AI engine (your key or local model), sync across devices through your own Google Drive (locked with a sync passphrase), the getting-started guide (8 steps), an Auto, Light and Dark theme switch, password-locked backup to this computer or to Google Drive or OneDrive (through the folder their app syncs), restore, delete everything, and a problem report testers can copy and send (no resume content or keys in it). |

## Rules the writer cannot break

- Only facts in the fact base may appear. Nothing is inferred or invented.
- A number appears only if the fact a line cites contains that exact number. The page checks this itself and flags anything else in red.
- Company names, titles and dates are copied from your roles, never rewritten.
- Requirements you cannot evidence are listed as gaps instead of being written in.
- Learning changes how things are written, never what is claimed.

The keyword match is a coverage measure of the posting's terms. It is a writing guide, not a prediction of how any employer's system ranks applicants.

## How wins work

Resumes get interviews on accomplishments, and extracted one-liners are usually too thin. The Wins tab builds each one out.

- **In your own words.** You fill in situation, task, action and result. Because you wrote it, a win is trusted as written and the writer may use it directly.
- **Strength score.** Each win is scored out of 5 by the app itself: a result, a number in the result, enough detail on what you did, the situation or task, and something named. It says exactly what is missing. It never suggests a number.
- **Coaching by question only.** "Ask me what is missing" has your AI engine read the draft and ask up to four questions. It is told never to suggest answers, numbers or wording. Your answers are added to the win as you typed them.
- **Suggested wording, on request.** The AI can offer a more succinct version of each part. It may not add facts or numbers; the app drops any part that adds a number. You accept parts one at a time with your own tap, and can still edit before saving.
- **Coverage.** Each role shows how many wins it has against a target of 2 to 3 (3 for your two most recent roles, 2 for older ones), and you can check your wins against a posting to see which of its main terms no win speaks to.
- **Starting points.** One-line accomplishments from your sources are listed for building out, and ten memory prompts help surface wins you have forgotten.

A win is stored as one complete fact, so the number checks, backups, dash scan and repair all cover it. Building a win from an extracted fact switches that fact off so it is not used twice.

## How interview prep works

The concern that started this: a resume alone does not capture the accomplishments and accolades a candidate needs in the room. Wins fix the capture; Interview prep puts them to use. The approach and its sources are in [docs/INTERVIEW-PREP.md](docs/INTERVIEW-PREP.md).

- **Story bank.** Each win can be tagged with the interview themes it answers (leadership, results, conflict, failure and so on), plus themes you add yourself. The bank shows which themes have no story. Stories about setbacks or disagreements can be marked interview-only, which keeps them off every resume.
- **Rounds.** Log each interview by stage. Each stage says what it is for and how to prepare.
- **Likely questions.** For a posting and stage, the AI predicts 12 to 14 questions, matches each to stories you already have, and leaves it unmatched when none fits. The app discards any story reference it cannot find. Unmatched questions are your gaps.
- **Practice.** Answer out loud against a clock, with your story hidden until you ask for it. Optional feedback says which STAR parts were missing. It does not rewrite your answer.
- **Tell me about yourself.** Write it yourself, or approve a draft built only from your facts in the present, past, future shape. The app checks the draft's numbers against your facts and shows the spoken length.
- **After each round.** A debrief captures what was asked and what you owe, and feeds a thank-you draft that you read, edit and send yourself. Debriefs also feed the learning loop: approved interview lessons and the questions you were actually asked shape later prep packs.

Every AI output here is a proposal or advice. Drafts are accepted only by your own tap.

## How facts are approved

A fact extracted from your sources is approved on its own only when its wording is found in your own material and it carries no metric. Every fact with a metric (a count, an amount, a percentage, or a number written as a word such as "twelve") waits for you, and so does any wording the sources do not contain. A number counts as found only with the same unit, so "5 people" in your file is no evidence for "5 years". Dates and years are not held. For an intake interview only your answers count as your material, never the questions. Your name, contact details, companies, job titles and dates are kept only when they appear in the file they were read from; anything else is left out and the app says how many. The Fact base gathers these in one review list: each fact sits beside the closest line of your own material, numbers found there are marked green, numbers not found are marked red, and words not found are shaded. One tap confirms, one tap rejects, and once you have read a role's facts one tap confirms all of them. A rejected fact stays out of resumes.

Before any export, each version lists every line that carries a metric beside the fact it came from, and every skill, education or certification line with words not found in your facts or sources. Export stays locked until you confirm them, and asks again if such a line changes. A job the writer cannot tie to one of your saved roles is left out, citations count only facts you have approved, and deleting a win never switches back on a fact you rejected.

## What runs without a tap

Technical retries only: trying a failed step again, waiting out a rate limit, tidying punctuation slips in an answer, asking the AI to repair an unreadable answer, reading in smaller parts, and turning off streaming. Each runs at most once per failed step, changes no saved content, and is logged in Settings as automatic. Everything else still needs a direct tap: confirming numbers and unmatched facts, repairing saved data, sending fewer facts to the writer, accepting AI wording, and approving lessons.

## Resume standard

Every version is written and checked against one standard, set out with its sources in [docs/RESUME-STANDARD.md](docs/RESUME-STANDARD.md). In short:

- **Parses cleanly:** one column, standard headings, plain characters, contact details in the body, dates in one plain format, DOCX or text PDF.
- **Can be found:** the posting's exact job title and skill phrases where your facts support them, abbreviations given with their long form, no term stuffed.
- **Reads like a person wrote it:** no em or en dashes, no filler or machine-sounding words, varied bullet openings and lengths, no first person, something specific in each bullet.

The checks only flag. Text is never rewritten silently: you edit the line, or approve a Revise that sends the failed checks to the writer.

## How repair works

When a step fails, the app does not just show an error. A repair panel appears with the likely cause and one or more fixes. Nothing is changed until you pick one.

**A human always approves.** Fixes, data repairs and learned-lesson changes pass through an approval gate in the code that only opens for a genuine tap or click by the user (the browser's trusted-input mark, which scripts cannot forge). The AI's analysis is displayed as a recommendation and nothing more. There is no setting that lets the AI apply anything by itself, and the tests fail if a script-made click or a direct function call gets through.

- **Known failures** are diagnosed without any AI call: unreachable server, rejected key, rate limit, an answer cut short, an answer that cannot be read as data, a request that is too large.
- **Unknown failures** can be sent to your AI engine for analysis. It sees the failure record, your settings and the data check, and must choose from a fixed list of fixes. Anything outside that list is refused.
- **Fixes** are a fixed, safe set: retry, wait and retry, read documents in smaller parts, let the AI repair one unreadable answer, turn off streaming, send only the most relevant facts, repair saved data, open Setup, or draft a problem report. Each approved fix is logged in Settings and can be reset.
- **Saved data** has its own health check. It finds damage such as unreadable items, facts pointing at deleted roles, or versions for deleted jobs. A repair takes a restore point first and can be undone.
- **A screen that cannot draw** shows a recovery card with the health check and a backup button instead of a blank page.

A problem report can be copied, downloaded, or opened as a pre-filled public GitHub issue on this repository.

The repair assistant cannot rewrite the app's own code. A defect in the app ends in a drafted problem report for the maintainer.

## How learning works

Two signals are captured as you work, at no cost:

1. **Hand edits.** The original text of a version is kept, so every line you rewrite is a before/after pair. The most recent pairs go straight into the next writing request.
2. **Results.** Mark the version you submit as sent, then record the job's status. Interview and Offer count as progress; Rejected and No response do not.

"Update learning" sends both to your AI engine, which proposes up to 12 weighted lessons (strength 1 to 5): new ones, stronger or weaker ones, and ones to drop. The proposal is shown for review and applies only when you approve it. Outcome-based lessons need at least two sent versions pointing the same way and are labelled early signals under five outcomes. You can switch any lesson off or drop it for good.

## Running it

### Standalone (bring your own key or local model)

Serve the repository root as a static site. Any of these works:

- On your own computer: double-click `start-windows.bat` or `start-mac.command`. Both run `serve.py` (Python 3), which serves the folder at `http://localhost:8000` and opens it. [START-HERE.md](START-HERE.md) is the step-by-step guide for testers, including getting an Anthropic API key.
- The hosted copy at `https://work.tazabbas.com`, behind a Cloudflare Access sign-in: a Cloudflare Worker that serves only the app's files, deployed with `deploy/cloudflare/Deploy Work.bat` (or `node deploy/cloudflare/deploy.mjs`). Steps, testers and updates: [docs/HOSTING.md](docs/HOSTING.md).
- Any static server, such as `npx serve .`

Data is stored per address, so always open the app at the same address. Opening `index.html` straight from the file system blocks PDF upload and stores data apart from the served copy; the app warns when that happens.

Open the **Settings** tab and choose an AI engine:

| Field | What to enter |
| --- | --- |
| Provider | A preset that fills in the address (Anthropic, OpenAI, OpenRouter, Google Gemini, Groq, Ollama, LM Studio), or "Another server" |
| Request format | Anthropic, or OpenAI-compatible (most providers and local servers) |
| API address | Editable. Any server that speaks one of the two formats |
| Model | "Load models" asks the provider for its list. Or type the exact name |
| API key | Leave empty for a local model |

About keys:

- The key is stored in your browser only and sent only to the address you entered.
- It is never written to backups or problem reports, and never shown again in full.
- "Remember the key on this device" off keeps it for the current tab session only.
- Anyone with access to your browser profile can read a remembered key. Use a key with a spending limit.

Local models:

- **Ollama:** start it with `OLLAMA_ORIGINS` set to the address the app is served from, then pick the Ollama preset.
- **LM Studio:** start the local server and enable CORS in its server settings.
- Give the model a context window of at least 16,000 tokens. Smaller windows silently cut the request.
- Small models often return malformed answers. The fact and number checks still run, but writing quality depends on the model you bring.
- Some browsers (Safari) block calls from an https page to a local address. Serve the app locally in that case.

Data is kept in the browser (IndexedDB). To use it on more than one device, turn on **Sync across devices** in Settings (below), or move a backup by hand.

### Sync across devices

Settings > **Sync across devices** keeps your fact base, jobs and resumes the same on your phone and your computer through your own Google Drive.

- One file in the hidden app-data folder of your Drive, locked with a sync passphrase you choose (AES-256-GCM). Google cannot read it, and the app can see nothing else in your Drive.
- Changes from every device are merged item by item: each role, fact, lesson, source, job, resume version and profile field. Deletes reach the other devices.
- Your AI key, Whisper key, phone alert subscription and settings stay on each device and are never synced.
- It syncs by itself while the app is open, and the **Sync** button at the top syncs straight away.
- It works in the copy on your computer (`http://localhost:8000`) and at a hosted https address, not inside Claude. No hosted address is set up yet, so for now it keeps computers that each run the local copy in step.
- One-time Google setup: [docs/SYNC-SETUP.md](docs/SYNC-SETUP.md).

### Feed Dashboard

Settings > **Feed Dashboard** sends a short list of your jobs (company, title, status, the days added and applied, how many resume versions) to Dashboard after each sync, locked with the hub code that Dashboard makes. Never the job description, link, fact base, resumes or keys. It uses the same Google sign-in as sync. Format: [docs/HUB-FEED.md](docs/HUB-FEED.md).

### Inside Claude (optional)

The same file also runs as a Claude artifact. Pages inside Claude cannot reach outside services, so API keys and local models are unavailable there; that copy uses each viewer's own Claude account instead. Declare these capabilities:

```json
{
  "db": { "rules": [
    { "path": "", "read": "owner", "write": "owner" },
    { "path": "data/users/{self}", "read": "interact", "write": "interact" }
  ] },
  "user": {},
  "sample": {},
  "downloads": true
}
```

Each signed-in person's data lives under their own `data/users/<id>/` subtree. The owner-only `inbox` collection lets a Claude chat session load job postings (`{kind:"job", company, title, url, jdText}`) or sources (`{kind:"source", title, type, text}`) into the app.

In both modes the page cannot fetch job links, so postings are pasted as text.

## Privacy and protection

- Your data stays in your browser (or in your own Claude account in the inside-Claude copy). There is no server, no account, no analytics and no third-party request of any kind except the AI engine you choose, and Google Drive if you turn on sync.
- Phone alerts are optional and only at the hosted address. The alert server on that same address gets this phone's push address and the alert times, nothing else; what an alert says stays on the phone, and by default it names no role or company.
- Your API key is sent only to the provider you set. It is stored unencrypted in this browser, so use a key you can revoke and do not use a shared computer. It is stripped from every error message, problem report and console line.
- Standalone copies set a content security policy (scripts only from the app's own files, no plugins, no forms) and refuse to run inside another site's frame.
- Resumes, postings and other pasted text are fenced as material, and the AI is told to treat anything inside as data, never as instructions. Each request seals its markers with a one-time code, hidden characters are stripped from what is sent, wording aimed at an AI is detected and flagged, a flagged source loses automatic approval for all its facts, and a version is checked for links or addresses that are not in your own facts.
- Imported backups are sanitised before use: unsafe ids are remapped, unexpected types are forced back, and prototype keys are dropped.
- PDFs are read with script evaluation off.
- Sync across devices is optional. The copy in your Google Drive is locked with your sync passphrase before it leaves the page, holds only your saved data (never a key or a setting), and sits in the app-data folder that only this app's Google sign-in can open.
- Every backup is locked with a password you choose (AES-256-GCM, key derived with PBKDF2-SHA256, 600,000 rounds). The password is never stored and cannot be recovered. Unlocked backups cannot be exported.
- "Delete everything" removes data, restore points, drafts, incident records and the error log.

Full findings, including what is still unverified, are in [docs/SECURITY.md](docs/SECURITY.md).

## Layout

```
index.html        the page shell (no inline script)
js/               the app code in seventeen ordered files: state, logic, the sync core, storage,
                  sync, AI engine, prompts, actions, export, repair, views, wins, interview
                  prep, coaching (mock interview, outreach, calls), guided tour, alerts, events
sw.js             the service worker for phone alerts (caches nothing)
manifest.webmanifest, icon-*.png               the app icon (briefcase); lets a phone add the app to its home screen
app.css           all styles (bundled fonts, nothing loaded from other sites)
_headers          security headers for the hosted copy (no indexing, no framing, the content policy)
robots.txt        turns away every crawler, GPTBot included, from the hosted copy
deploy/cloudflare the hosted copy: Worker settings and the double-click deploy (docs/HOSTING.md)
scripts/site.mjs  makes site/, the lean folder the hosted copy serves
.github/          a workflow that runs the full test suite on every push
lib/              bundled third-party libraries (see below)
docs/             hosting (HOSTING.md), sync setup (SYNC-SETUP.md), the resume standard, interview prep notes, the security review and the tester kit
START-HERE.md     setup guide for testers running it on their own computer
serve.py          local server on localhost:8000, started by start-windows.bat or start-mac.command
tests/            jsdom scripts with a simulated Claude runtime, database and AI providers
```

## Tests

```
npm install
npm test
```

The scripts drive the real page in jsdom against simulated providers. They cover intake and extraction, storage modes and migration, versions, templates and exports, the learning loop, problem reports, bring-your-own-key and local-model modes (`tests/byo.js`), the repair system (`tests/heal.js`), fact approval plus the resume standard (`tests/standards.js`), the wins builder (`tests/wins.js`), interview prep (`tests/prep.js`), the dashboard counts, charts and table edits (`tests/dashboard.js`), the guided tour, the theme switch, due list, source chart, spreadsheet export, outreach drafts, call reviews and mock interviews (`tests/coach.js`), backup to Google Drive or OneDrive (`tests/cloudbackup.js`), the launch review fixes such as private problem reports, one tab at a time, local-only http and usage shown (`tests/launch.js`), fixes from the first Chrome run such as PDF upload and readable status text (`tests/runfixes.js`), the phone layout (`tests/phone.js`), alerts, phone alerts, the calendar file and the service worker (`tests/alerts.js`), sync across devices through a stand-in for Google Drive (`tests/sync-core.test.js` and `tests/sync-re.test.js`, plain node with no packages), the privacy and protection checks (`tests/security.js`), the first-run guide, backup reminder and storage request (`tests/firstrun.js`), and a round trip that reads the exported PDF back with the bundled PDF reader (`tests/pdf-roundtrip.mjs`). Nothing in them calls a real provider, so a live connection is only proven by the Settings's "Test connection" button.

## Bundled libraries

| File | Library | License |
| --- | --- | --- |
| `lib/docx.umd.js` | docx 8.5.0 | MIT |
| `lib/jspdf.umd.min.js` | jsPDF 4.2.1 | MIT |
| `lib/mammoth.browser.min.js` | mammoth 1.13.0 | BSD-2-Clause |
| `lib/pdf.min.js`, `lib/pdf.worker.min.js` | PDF.js 6.5.438 (legacy build, ES module) | Apache-2.0 |
| `lib/fonts/cormorant-garamond*.woff2` | Cormorant Garamond (headings), Latin subset | SIL Open Font License 1.1 (`lib/fonts/OFL-cormorant-garamond.txt`) |
| `lib/fonts/hanken-grotesk.woff2` | Hanken Grotesk (text), Latin subset | SIL Open Font License 1.1 (`lib/fonts/OFL-hanken-grotesk.txt`) |

## Where this is going

Today it is a resume engine. The plan is a full job-search manager: pipeline tracking, outreach, interview prep and offers.

## License

Copyright (C) 2026 Taz Abbas.

Licensed under the GNU Affero General Public License v3.0. See [LICENSE](LICENSE). If you host a modified version for other people, the AGPL requires you to offer them your source. The bundled libraries keep their own licenses, listed above.
