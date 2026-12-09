#!/usr/bin/env node
// Resume Engine: puts the hosted copy live on your Cloudflare account in one command, run on your own computer.
//
//   node deploy/cloudflare/deploy.mjs              (or double-click "Deploy Resume Engine.bat" on Windows)
//   node deploy/cloudflare/deploy.mjs --dry-run    (shows every step, changes nothing)
//   node deploy/cloudflare/deploy.mjs --check-only (only checks that the address asks for the Access sign-in)
//
// It asks for the address (resume.tazabbas.com unless you type another), makes sure you have made the Access application first, checks
// that nothing else already answers at that address, makes the lean site/ folder, signs you in to Cloudflare (your browser opens, once
// per computer), deploys, and then checks from outside that the address asks for the Access sign-in. If the app answers without a
// sign-in, it offers to take it offline at once. It reads no secret and writes only site/ and, for another address,
// deploy/cloudflare/wrangler.deploy.jsonc. Run it again after every update to redeploy.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { makeSite } from '../../scripts/site.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const BASE_CONFIG = 'wrangler.jsonc';
export const OTHER_CONFIG = 'wrangler.deploy.jsonc';
export const DEFAULT_HOST = 'resume.tazabbas.com';
export const WORKER = 'resume-engine';
export const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

export const cleanHost = (v) => { const h = String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, ''); return HOST_RE.test(h) && h.split('.').length >= 3 ? h : ''; };
export const yes = (a, dflt = false) => { const t = String(a == null ? '' : a).trim().toLowerCase(); return t ? /^(y|yes)$/.test(t) : dflt; };

// The base settings file with its comment lines removed.
export function readBase(text) { return JSON.parse(String(text).replace(/^\s*\/\/.*$/gm, '')); }

// Settings for another address: the same Worker, its own custom domain.
export function configFor(baseText, host) {
  if (!HOST_RE.test(host)) throw new Error('Not an address: ' + host);
  const w = readBase(baseText);
  w.routes = [{ pattern: host, custom_domain: true }];
  return '// Made by deploy/cloudflare/deploy.mjs from wrangler.jsonc for ' + host + '. No secrets. Safe to delete.\n' + JSON.stringify(w, null, 2) + '\n';
}

const isAccess = (loc) => { try { return /(^|\.)cloudflareaccess\.com$/.test(new URL(loc).hostname); } catch (e) { return false; } };

// What a request to https://<host>/ without signing in means, before the deploy.
export function judgeBefore(status, location) {
  if (status === 0) return { go: true, text: 'Nothing answers at this address yet. The deploy will set it up.' };
  if ((status >= 301 && status <= 308) && isAccess(location)) return { go: true, text: 'The address already asks for the Access sign-in. Good.' };
  if (status === 401 || status === 403) return { go: true, text: 'The address already refuses visitors who have not signed in. Good.' };
  return { go: false, text: 'Something already answers at this address without a sign-in (' + status + (location ? ', to ' + location : '') + '). If it is an earlier Resume Engine deploy, fix its Access application first (docs/HOSTING.md, step 2), then run this again. If it is something else, choose another address.' };
}

// The same check after the deploy.
export function judgeAfter(status, location) {
  if ((status >= 301 && status <= 308) && isAccess(location)) return { ok: true, text: 'asks for the Access sign-in, as it should.' };
  if (status === 401 || status === 403) return { ok: true, text: 'refuses visitors who have not signed in, as it should.' };
  if (status === 200) return { ok: false, open: true, text: 'opens WITHOUT a sign-in. Anyone with the address can load the app.' };
  if (status === 0) return { ok: false, text: 'does not answer yet.' };
  return { ok: false, text: 'answered ' + status + (location ? ' (to ' + location + ')' : '') + '.' };
}

export async function probe(fetchFn, host) {
  try { const r = await fetchFn('https://' + host + '/', { redirect: 'manual' }); return { status: r.status, location: (r.headers && r.headers.get && r.headers.get('location')) || '' }; } catch (e) { return { status: 0, location: '' }; }
}

// ---- running things ----
const WIN = process.platform === 'win32';
function realWrangler(args, o = {}) {
  const custom = process.env.RE_DEPLOY_WRANGLER; // tests point this at a stand-in
  const [cmd, pre] = custom ? [process.execPath, [custom]] : [WIN ? 'npx.cmd' : 'npx', ['--yes', 'wrangler@4']];
  // Runs in this folder with plain file names, so a path with spaces (C:\Users\Taz Abbas\...) never reaches the Windows shell.
  const r = spawnSync(cmd, [...pre, ...args], { cwd: HERE, input: o.input, stdio: o.inherit ? 'inherit' : ['pipe', 'pipe', 'pipe'], encoding: 'utf8', shell: WIN && !custom, env: Object.assign({}, process.env, { WRANGLER_SEND_METRICS: 'false' }) });
  return { code: r.status === null ? 1 : r.status, out: r.stdout || '', err: r.stderr || '' };
}

// Reads answers one line at a time, from a terminal or from a pipe.
function asker() {
  const rl = createInterface({ input: process.stdin, terminal: false });
  const lines = [], waiting = [];
  let closed = false;
  rl.on('line', (l) => { if (waiting.length) waiting.shift()(l); else lines.push(l); });
  rl.on('close', () => { closed = true; while (waiting.length) waiting.shift()(null); });
  const ask = (q) => { process.stdout.write(q); if (lines.length) return Promise.resolve(lines.shift()); if (closed) return Promise.resolve(null); return new Promise((res) => waiting.push(res)); };
  return { ask, close: () => rl.close() };
}

export async function main(argv, deps = {}) {
  const say = deps.say || ((s = '') => process.stdout.write(s + '\n'));
  const io = deps.ask ? { ask: deps.ask, close: () => {} } : asker();
  const wrangler = deps.wrangler || realWrangler;
  const fetchFn = deps.fetch || globalThis.fetch;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const build = deps.makeSite || makeSite;
  const read = deps.readFile || ((f) => readFileSync(join(HERE, f), 'utf8'));
  const write = deps.writeFile || ((f, t) => writeFileSync(join(HERE, f), t));
  const dry = argv.includes('--dry-run'), checkOnly = argv.includes('--check-only');
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) { say('This needs Node 18 or later. You have ' + process.versions.node + '. Install the current Node LTS from nodejs.org and run it again.'); return 1; }
  try {
    say('Resume Engine: deploying the hosted copy to your Cloudflare account.' + (dry ? ' DRY RUN: nothing changes on Cloudflare.' : ''));
    say('');
    let host = '';
    for (let i = 0; i < 3 && !host; i++) {
      const a = await io.ask('Address [' + DEFAULT_HOST + ']: ');
      if (a === null) throw new Error('Stopped: no answer.');
      host = a.trim() ? cleanHost(a) : DEFAULT_HOST;
      if (!host) say('  An address like resume.tazabbas.com, on a domain in your Cloudflare account.');
    }
    if (!host) throw new Error('Stopped after three tries.');

    const after = async () => {
      say('\nChecking https://' + host + ' from outside, without signing in (Cloudflare can take a minute or two to start a new address):');
      let v = { ok: false, text: '' };
      const tries = Number(deps.tries || process.env.RE_DEPLOY_TRIES || 8), gap = Number(deps.gap != null ? deps.gap : (process.env.RE_DEPLOY_GAP_MS || 15000));
      for (let i = 0; i < tries; i++) {
        if (i) await sleep(gap);
        const p = await probe(fetchFn, host);
        v = judgeAfter(p.status, p.location);
        if (v.ok || v.open) break;
      }
      say('  https://' + host + ' ' + v.text);
      return v;
    };

    if (checkOnly) { const v = await after(); return v.ok ? 0 : 1; }

    say('');
    say('Before the first deploy, the Access application for ' + host + ' must exist (docs/HOSTING.md, step 2):');
    say('  Zero Trust, Access, Applications, Self-hosted, domain ' + host + ' with no path,');
    say('  and an Allow policy that includes your own email and each tester\'s email.');
    const ready = await io.ask('Is it set up? (y/n): ');
    if (!yes(ready)) { say('\nMake the Access application first, then run this again. Nothing was changed.'); return 1; }

    say('\nStep 1 of 4: check the address.');
    const before = dry ? { go: true, text: 'would check that nothing else answers at https://' + host } : judgeBefore(...Object.values(await probe(fetchFn, host)));
    say('  ' + before.text);
    if (!before.go) return 1;

    say('\nStep 2 of 4: make the site folder.');
    const files = build();
    say('  site/ has ' + files.length + ' files: the app and nothing else.');

    say('\nStep 3 of 4: sign in to Cloudflare.');
    if (dry) say('  would run: wrangler whoami, and wrangler login if needed');
    else {
      const who = wrangler(['whoami']);
      if (who.code !== 0 || /not authenticated|You are not logged in/i.test(who.out + who.err)) {
        say('  Your browser opens for the Cloudflare sign-in. Come back here when it says you are signed in.');
        if (wrangler(['login'], { inherit: true }).code !== 0) { say('  The sign-in did not finish. Run this again.'); return 1; }
      } else say('  Already signed in.');
    }

    say('\nStep 4 of 4: deploy.');
    let cfg = BASE_CONFIG;
    if (host !== DEFAULT_HOST) { cfg = OTHER_CONFIG; if (!dry) write(OTHER_CONFIG, configFor(read(BASE_CONFIG), host)); say('  Using ' + host + ' (settings in deploy/cloudflare/' + OTHER_CONFIG + ').'); }
    if (dry) say('  would run: wrangler deploy --config ' + cfg);
    else {
      const d = wrangler(['deploy', '--config', cfg], { inherit: true });
      if (d.code !== 0) { say('  The deploy did not go through. If the message says the domain already has a DNS record, check what that record is for in your DNS settings before changing it. Then run this again.'); return 1; }
    }
    if (dry) { say('\nDry run finished. Nothing was changed on Cloudflare.'); return 0; }

    const v = await after();
    if (v.open) {
      say('\nResume Engine is live but NOT behind the sign-in. Check that the Access application\'s domain is exactly ' + host + ' with no path.');
      const down = await io.ask('Take it offline now until Access is fixed? (Y/n): ');
      if (yes(down, true)) {
        say('  Cloudflare asks you to confirm.');
        const r = wrangler(['delete', '--config', cfg], { inherit: true });
        say(r.code === 0 ? '  Taken offline. Fix Access, then run this again.' : '  Could not take it offline here. In Cloudflare, Workers and Pages, open resume-engine and delete it or remove its custom domain.');
      }
      return 1;
    }
    if (!v.ok) { say('\nCould not confirm the sign-in yet. Open https://' + host + ' in a private window: you must see the Access sign-in, not the app.\nTo check again later: node deploy/cloudflare/deploy.mjs --check-only'); return 1; }

    say('\nDone. Resume Engine is live at https://' + host + ' behind your Access sign-in.');
    say('Next (docs/HOSTING.md, "After the first deploy"):');
    say('  1. Google Drive sync: add https://' + host + ' to the OAuth client\'s JavaScript origins and https://' + host + '/ to its redirect URIs.');
    say('  2. Phone alerts: run the push service setup again and give ' + host + ' as Resume Engine\'s address, with this Access application\'s AUD tag.');
    say('  3. On your phone: open https://' + host + ' in Chrome, sign in with the code Cloudflare emails you, then Chrome menu, Install app.');
    say('Run this again after any update to redeploy. Your data and your testers\' data stay in each browser; a redeploy never touches it.');
    return 0;
  } catch (e) {
    say('\n' + e.message);
    return 1;
  } finally { io.close(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2)).then((c) => { process.exitCode = c; });
