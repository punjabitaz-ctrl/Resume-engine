# Phone alerts (v0.23.0): setting up the push service

Resume Engine keeps a list of alerts on its **Alerts** tab: follow-ups after you apply, interviews coming up, roles saved but not applied to, quiet spells, the weekly application goal, certifications that expire, learning target dates and a weekly learning goal. That list works everywhere, including a copy started on your own computer.

On top of that, at the hosted web address the app can put an alert on a phone even while the app is closed. A browser cannot schedule an alert by itself, so this uses the shared push service from LifeOS, the `push-hub` Worker (in the `lifeos-dash` repository, `deploy/push`). Resume Engine is the app id `resume` there. Nothing about the Worker changes except one route, one APPS entry and one secret.

What the push service gets, and nothing else:
- For each phone, the push address its browser gave and up to 21 alert times in the next 8 days.
- At each time it sends a push with no text. The phone shows the line Resume Engine saved on that phone.
- No role, company, person, date or note ever reaches the Worker, Cloudflare's logs or the push service.

A copy started on your own computer (`http://localhost:8000`) does not offer phone alerts. Everything else on the Alerts tab works there, and **Download calendar file** puts the dated reminders into any calendar app instead.

## Before you start
- The push Worker is already running for LifeOS (lifeos-dash `deploy/push/README.md`, steps 1 to 6). Its VAPID keys are shared by every app, so there is nothing new to generate.
- Resume Engine 0.23.0 is on Cloudflare Pages (docs/HOSTING.md).
- Node 18 or later and the `lifeos-dash` repository on your computer.

## Steps (about 20 minutes, all yours)
Menu names in Cloudflare move from time to time, so look around if a label differs slightly. The steps use `resume.tazabbas.com`; if you pick another subdomain, use it everywhere below.

1. **Give Resume Engine an address on tazabbas.com.** The push Worker runs on a route in the `tazabbas.com` zone, and an address ending in `.pages.dev` cannot carry it.
   - Workers & Pages, the Resume Engine Pages project, **Custom domains**, **Set up a custom domain**, `resume.tazabbas.com`.
   - Wait until it shows Active.
   - The data each person keeps is per address, so anyone who used the `.pages.dev` address backs up there and restores at the new one.
2. **Put Cloudflare Access in front of that address.** The Worker refuses every request without a valid Access sign-in for this app's own Access application.
   - Zero Trust, Access, Applications, **Add an application**, **Self-hosted**.
   - Name: Resume Engine. Domain: `resume.tazabbas.com` with **no path**, so it also covers `/push/*`.
   - Policy: Allow, with Include set to Emails: your own address and each tester's address.
   - Session duration: a long one, such as 1 month, so tapping an alert does not stop at a sign-in every day.
   - Save, then open the application's Overview (or Configure) and copy its **Application Audience (AUD) tag** (64 letters and digits).
   - From now on, everyone signs in with a one-time code to their email before the app opens. Their data still stays in their own browser.
3. **Add Resume Engine to the push Worker**, in the `lifeos-dash` repository, file `deploy/push/wrangler.jsonc`:
   - Under `routes`, add: `{ "pattern": "resume.tazabbas.com/push/*", "zone_name": "tazabbas.com" }`
   - Under `vars.APPS`, add: `"resume.tazabbas.com": "resume"`
   - Commit that change there as you normally would.
4. **Store the Access audience** (paste the AUD tag from step 2 when asked):
   ```
   npx wrangler secret put ACCESS_AUD_RESUME --config deploy/push/wrangler.jsonc
   ```
5. **Deploy the Worker again.** LifeOS keeps working throughout.
   ```
   npx wrangler deploy --config deploy/push/wrangler.jsonc
   ```
6. **Check it.**
   - Open `https://resume.tazabbas.com/push/key` in a private window. The Access sign-in must show first.
   - After you sign in, the page shows `{"key":"..."}`, the same key LifeOS uses.
   - If it shows the key without a sign-in, stop: check that the Access application's domain is `resume.tazabbas.com` with no path, before anyone turns alerts on.
7. **On an Android phone:**
   1. Open `https://resume.tazabbas.com` in Chrome and sign in.
   2. Optional: Chrome menu, **Install app** (or Add to Home screen), then open it from the home screen.
   3. Open the **Alerts** tab. Under **Phone alerts**, choose the alert hour and what an alert shows.
   4. Tap **Turn on phone alerts on this device**, then **Allow**.
   5. Tap **Send a test alert**. It should show within a few seconds.
8. **On an iPhone** (iOS 16.4 or later): open the address in Safari and sign in, tap **Share**, **Add to Home Screen**, open Resume Engine from the home screen, then do steps 7.3 to 7.5. Safari in a normal tab cannot take alerts.
9. **If no alert arrives:**
   - Check that the phone allows notifications for Chrome or for the installed app.
   - Check that battery saving does not restrict Chrome.
   - Send a test alert again. A message on the page says what the server answered.

## Good to know
- **Twelve phones for Resume Engine.** The push Worker keeps at most 12 phones for Resume Engine (`DEVICES` in lifeos-dash `deploy/push/wrangler.jsonc`, set 9 Dec 2026; other apps keep 4), shared by everyone who uses Resume Engine at that address. That covers you and your testers on a phone each with room to spare. To change it, edit that number (1 to 25) and redeploy the push Worker. A phone whose app has not updated its times for 8 days frees its place for a new one.
- **What an alert shows** is set on the Alerts tab: a general line, the kind of reminder with no names (the default), or role and item names. The lines wait on the phone, in this browser's storage, so the phone can show them while the app is closed.
- **When alerts come:** one alert a day at the chosen hour for everything due that day, and one two hours before an interview that has a time. Which kinds alert, and how many days ahead, is under Alert settings.
- **Alert times are worked out on the phone** when the app is open, for the next week, and again a few seconds after any change that moves an alert. If the app is not opened for a week, the alerts stop until it is.
- **Each phone is separate.** The app on a phone keeps its own data, so alerts follow what was recorded on that phone. To bring your computer's data to the phone, back up on the computer and restore on the phone.
- **To stop alerts on one phone:** Alerts tab, Phone alerts, **Turn off on this device**, or **Delete everything** in Setup. The server forgets that phone either way.
- **Before step 3 is done**, the hosted app says that phone alerts are not set up at this address yet, and the rest of the Alerts tab keeps working.
