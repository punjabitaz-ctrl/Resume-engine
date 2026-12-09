# Hosting Resume Engine at jobs.tazabbas.com (0.25.0)

The hosted copy is how Resume Engine reaches your phone, syncs between phone and computer, sends phone alerts, and opens for testers without anything to install. It sits behind a Cloudflare Access sign-in, the same way as LifeOS at dashboard.tazabbas.com and Ppl at ppl.tazabbas.com.

What the host does, and what it does not:
- It only delivers the app's files. There is no server code and no database. Each person's data stays in their own browser at this address, and their AI requests go straight from their browser to the provider they chose, under their own key.
- It is a Cloudflare Worker with static assets only (`deploy/cloudflare/wrangler.jsonc`, Worker name `resume-engine`). Its only address is the custom domain. There is no workers.dev address and no preview address, because those would sit outside the sign-in.
- It serves `site/`, a lean folder that `node scripts/site.mjs` makes: the page, its scripts and styles, the libraries and fonts, the service worker, the manifest, the icons, `_headers`, `robots.txt` and the licence. Docs, tests, the local start files and package files never go in. `site/` is not committed.
- Every page answers with `X-Robots-Tag: noindex, nofollow, noarchive` and the security headers in `_headers`. `robots.txt` turns away GPTBot and every other crawler.

**The address is one setting.** Resume Engine's address is `jobs.tazabbas.com`, and the deploy offers it when you press Enter. To use another one, type it when the deploy asks for the address, and use it in place of `jobs.tazabbas.com` in every step here, in the Google entries and in the push setup. Nothing in the app itself names the address.

Menu names in Cloudflare move from time to time, so look around if a label differs slightly. Everything below happens in your own Cloudflare account and is yours to do.

## What you need

- Node 18 or later on your PC (https://nodejs.org, the LTS). The push service setup needs it too.
- This repository on your PC, or the setup zip, unzipped anywhere.
- Your Cloudflare account with tazabbas.com, and Zero Trust (already set up for LifeOS).

## One-time setup (about 15 minutes)

1. **Check the address is free.** In the DNS records for tazabbas.com, check that no record is named `jobs`. If one exists, stop and find out what it is for before changing anything. To use another address, use it everywhere below; the deploy asks for it.
2. **Make the Access application first**, so the address is never open:
   - Zero Trust, Access, Applications, **Add an application**, **Self-hosted**.
   - Name: Resume Engine. Domain: `jobs.tazabbas.com` with **no path**, so the sign-in also covers phone alerts on `/push/*`.
   - Session duration: a long one, such as 1 month, so opening the app or tapping an alert does not stop at a sign-in every day.
   - Policy: **Allow**, Include, **Emails**: your own address and each tester's address. Leave the login method at **One-time PIN** (a code sent by email), so testers need no Cloudflare account and no password.
   - Save. Open the application again and copy its **Application Audience (AUD) tag** (64 letters and digits). Phone alerts need it later.
3. **Connect the repository, once.** Cloudflare then builds and deploys from GitHub by itself every time a change lands on `main`, the same way as LifeOS at dashboard.tazabbas.com. There is nothing to upload or run on your PC.
   - First merge this hosting branch into `main` (the files Cloudflare needs are `deploy/cloudflare/wrangler.jsonc` and `scripts/site.mjs`).
   - Workers & Pages, **Create**, **Import a repository**, GitHub, `punjabitaz-ctrl/Resume-engine`. If it is not listed, use the link there to let Cloudflare's GitHub app see it.
   - Worker name: `resume-engine` (it must match the config).
   - Build command: `node scripts/site.mjs`
   - Deploy command: `npx wrangler deploy --config deploy/cloudflare/wrangler.jsonc`
   - Root directory: leave empty. Production branch: `main`. Builds for other branches: **off**.
   - Save. The first build adds the custom domain `jobs.tazabbas.com` and its DNS record. If the build log says the domain could not be added, add it in the Worker's settings under Domains and routes as a custom domain, then retry the build.
   - No PC at hand, or want the extra checks? **Deploy Resume Engine.bat** in `deploy\cloudflare` still works the same way (it checks nothing else answers at the address before, and that the sign-in shows after). On a Mac or Linux: `node deploy/cloudflare/deploy.mjs`. `--dry-run` shows every step without changing anything.
4. **Check it yourself.** Once the build shows as successful, open `https://jobs.tazabbas.com` in a private window. The Access sign-in must show, not the app. Sign in with the code Cloudflare emails you: the guided tour starts on an empty copy.

## After the first deploy

1. **Google Drive sync.** In the Google Cloud project that LifeOS, Wellness and Ppl sync use, open **APIs and Services**, **Credentials**, the Web application OAuth client, and add:
   - Authorised JavaScript origins: `https://jobs.tazabbas.com`
   - Authorised redirect URIs: `https://jobs.tazabbas.com/` (with the slash at the end)
   - Keep the `http://localhost:8000` entries for the copy on your computer. Save. Google can take a few minutes to apply a new address. The rest of the sync setup is in [SYNC-SETUP.md](SYNC-SETUP.md).
2. **Phone alerts.** Run the push service setup again (`Set up phone alerts.bat` in the LifeOS push setup). When it asks for Resume Engine's address, type `jobs.tazabbas.com`, then paste the AUD tag from step 2. Details in [PHONE-ALERTS.md](PHONE-ALERTS.md).
3. **Your phone.** Open `https://jobs.tazabbas.com` in Chrome and sign in with the emailed code. Then the Chrome menu, **Install app** (or Add to Home screen). On an iPhone: Safari, Share, **Add to Home Screen**.
4. **Move your data, if you already use the local copy.** Browser storage belongs to one address, so the hosted copy starts empty. Either set up Drive sync on both, or back up on the local copy (Setup, Back up) and restore on the hosted one.

## Testers

- **Add a tester:** add their email to the Allow policy of the Resume Engine Access application. They open the address, type their email, and type the code Cloudflare sends them. They need no Cloudflare account.
- **Remove a tester:** take their email out of the policy. To end a session that is still open, Zero Trust, Users (or My Team, Users), the person, **Revoke session**.
- **Their data is theirs.** Each tester's fact base, jobs and resumes stay in their own browser. You cannot see them and they cannot see yours. Each one brings their own AI key (START-HERE.md).
- **Problem reports** still go to hello@tazabbas.com from the app, as before.
- **Phone alerts** are shared at this address: at most 12 phones in all (PHONE-ALERTS.md).
- **Drive sync for testers** needs a Google client ID. Two ways, your choice:
  - Share yours: on the Google project's **OAuth consent screen** (or Audience), add each tester's Google account under **Test users** (up to 100), then send them the client ID. Each tester's sync file goes into their own Drive, locked with their own passphrase. Google shows them a warning that the app is unverified and names your project.
  - Or each tester makes their own Google project with SYNC-SETUP.md, using `https://jobs.tazabbas.com` as the address.
- Cloudflare Zero Trust's free plan covers up to 50 people.

## Updates

Merging to `main` is the deploy. Cloudflare makes `site/` afresh and redeploys in a minute or two. Nobody's data is touched: it lives in each browser, not on the host. Testers get the new version the next time they load the page. GitHub runs the tests on each push, but Cloudflare deploys whether or not they pass, so check the run on GitHub is green before telling testers to reload.

## Roll back or take it offline

- **Roll back:** Workers & Pages, `resume-engine`, Deployments, pick an earlier one and roll back. Data saved by a newer version is checked and cleaned on load, but back up first if a release changed how data is stored (CHANGELOG.md).
- **Offline:** Workers & Pages, `resume-engine`, Settings, Domains and routes, remove `jobs.tazabbas.com`; or delete the Worker. Everyone's data stays in their browser and comes back when the address does.

## Not tried yet

The deploy, the Access sign-in, installing on a phone and Drive sync at this address have only been checked with stand-ins and a `wrangler deploy --dry-run`, not against your Cloudflare account or a real phone.
