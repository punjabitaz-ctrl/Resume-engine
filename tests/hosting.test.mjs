// 0.25.0: the hosted copy on Cloudflare (deploy/cloudflare, scripts/site.mjs). Plain node, no packages, no network:
// Cloudflare and the address are stand-ins.
import test from 'node:test';
import assert from 'node:assert';
import { readFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { siteFiles, referenced, problems, makeSite, TOP } from '../scripts/site.mjs';
import * as D from '../deploy/cloudflare/deploy.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

test('site/ holds the app and nothing else', () => {
  const files = siteFiles(root);
  assert.deepStrictEqual(problems(root), []);
  for (const f of referenced(root)) assert.ok(files.includes(f), f + ' is loaded by the app');
  for (const f of TOP) assert.ok(files.includes(f), f);
  for (const f of files) assert.ok(!/^(docs|tests|node_modules|deploy|scripts|\.github)\//.test(f) && !/\.(md|py|bat|command)$/.test(f) && !/^package/.test(f) && f !== 'serve.py', f + ' must not be served');
  assert.ok(files.includes('lib/pdf.worker.min.js') && files.includes('lib/fonts/hanken-grotesk.woff2') && files.includes('js/03b-sync.js'));
});

test('makeSite copies exactly the listed files', () => {
  const out = join(mkdtempSync(join(tmpdir(), 're-site-')), 'site');
  try {
    const files = makeSite(root, join(root, 'site'));
    assert.ok(existsSync(join(root, 'site', 'index.html')) && existsSync(join(root, 'site', '_headers')) && existsSync(join(root, 'site', 'robots.txt')));
    assert.ok(!existsSync(join(root, 'site', 'docs')) && !existsSync(join(root, 'site', 'tests')) && !existsSync(join(root, 'site', 'package.json')));
    assert.strictEqual(readFileSync(join(root, 'site', 'js', '01-state.js'), 'utf8'), read('js/01-state.js'));
    assert.strictEqual(files.length, siteFiles(root).length);
    assert.throws(() => makeSite(root, out), /inside the repository/);
  } finally { rmSync(join(root, 'site'), { recursive: true, force: true }); rmSync(dirname(out), { recursive: true, force: true }); }
});

test('headers and robots keep the hosted copy private and out of AI training', () => {
  const h = read('_headers');
  assert.match(h, /^\/\*$/m);
  assert.match(h, /X-Robots-Tag: noindex, nofollow, noarchive/);
  assert.match(h, /Content-Security-Policy: default-src 'self'; script-src 'self';/);
  assert.match(h, /frame-ancestors 'none'/);
  assert.match(h, /X-Frame-Options: DENY/);
  const r = read('robots.txt');
  assert.match(r, /User-agent: GPTBot\nDisallow: \//);
  assert.match(r, /User-agent: \*\nDisallow: \//);
});

test('the Worker settings: static assets only, custom domains only, nothing outside Access', () => {
  const w = D.readBase(read('deploy/cloudflare/wrangler.jsonc'));
  assert.strictEqual(w.name, 'resume-engine');
  assert.strictEqual(w.main, undefined, 'no Worker script');
  assert.strictEqual(w.assets.directory, '../../site');
  assert.strictEqual(w.workers_dev, false);
  assert.strictEqual(w.preview_urls, false);
  assert.deepStrictEqual(w.routes, [{ pattern: 'work.tazabbas.com', custom_domain: true }, { pattern: 'jobs.tazabbas.com', custom_domain: true }]);
  const other = D.readBase(D.configFor(read('deploy/cloudflare/wrangler.jsonc'), 'jobs.example.com'));
  assert.deepStrictEqual(other.routes, [{ pattern: 'jobs.example.com', custom_domain: true }]);
  assert.strictEqual(other.workers_dev, false);
  assert.strictEqual(other.preview_urls, false);
  assert.match(read('.gitignore'), /^site\/$/m);
});

test('the page can be installed behind the Access sign-in', () => {
  assert.match(read('index.html'), /<link rel="manifest" href="manifest\.webmanifest" crossorigin="use-credentials">/);
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.strictEqual(m.scope, './');
});

test('addresses and answers', () => {
  assert.strictEqual(D.cleanHost('https://Jobs.TazAbbas.com/'), 'jobs.tazabbas.com');
  assert.strictEqual(D.cleanHost('jobs.tazabbas.com/#x'), 'jobs.tazabbas.com');
  assert.strictEqual(D.cleanHost('tazabbas.com'), '', 'the bare domain holds the main site');
  assert.strictEqual(D.cleanHost('not an address'), '');
  assert.strictEqual(D.yes('Y'), true); assert.strictEqual(D.yes(''), false); assert.strictEqual(D.yes('', true), true); assert.strictEqual(D.yes('n', true), false);
  const acc = 'https://taz.cloudflareaccess.com/cdn-cgi/access/login/work.tazabbas.com';
  assert.ok(D.judgeBefore(0, '').go);
  assert.ok(D.judgeBefore(302, acc).go);
  assert.ok(!D.judgeBefore(200, '').go);
  assert.ok(!D.judgeBefore(302, 'https://evil.example/cloudflareaccess.com').go);
  assert.ok(D.judgeAfter(302, acc).ok);
  assert.ok(D.judgeAfter(403, '').ok);
  const open = D.judgeAfter(200, '');
  assert.ok(!open.ok && open.open);
  assert.ok(!D.judgeAfter(302, 'https://cloudflareaccess.com.evil.example/').ok);
});

// A run of the whole command with stand-ins for the person, Cloudflare and the address.
function run(answers, answersAt, opts = {}) {
  const said = [], calls = [], writes = {};
  let i = 0, built = 0, n = 0;
  const deps = {
    say: (s = '') => said.push(s),
    ask: async (q) => { said.push(q); return i < answers.length ? answers[i++] : null; },
    wrangler: (args) => { calls.push(args.join(' ')); return (opts.wrangler && opts.wrangler(args)) || { code: 0, out: 'You are logged in', err: '' }; },
    fetch: async () => { const a = answersAt[Math.min(n++, answersAt.length - 1)]; if (a === 'down') throw new Error('ENOTFOUND'); return { status: a[0], headers: { get: () => a[1] || null } }; },
    sleep: async () => {},
    makeSite: () => { built++; return ['index.html', 'js/01-state.js']; },
    readFile: (f) => read('deploy/cloudflare/' + f),
    writeFile: (f, t) => { writes[f] = t; },
    tries: 3, gap: 0,
  };
  return { deps, said, calls, writes, built: () => built };
}
const ACC = [302, 'https://taz.cloudflareaccess.com/cdn-cgi/access/login/work.tazabbas.com'];

test('first deploy: nothing at the address, then it asks for the sign-in', async () => {
  const r = run(['', 'y'], ['down', 'down', ACC]);
  assert.strictEqual(await D.main([], r.deps), 0);
  assert.strictEqual(r.built(), 1);
  assert.deepStrictEqual(r.calls, ['whoami', 'deploy --config wrangler.jsonc']);
  assert.deepStrictEqual(r.writes, {});
  assert.ok(r.said.some((s) => /asks for the Access sign-in/.test(s)));
  assert.ok(r.said.some((s) => /https:\/\/work\.tazabbas\.com\/ to its redirect URIs/.test(s)));
});

test('no Access application yet: stops before touching anything', async () => {
  const r = run(['', 'n'], ['down']);
  assert.strictEqual(await D.main([], r.deps), 1);
  assert.strictEqual(r.built(), 0);
  assert.deepStrictEqual(r.calls, []);
});

test('something else answers at the address: stops', async () => {
  const r = run(['', 'y'], [[200]]);
  assert.strictEqual(await D.main([], r.deps), 1);
  assert.deepStrictEqual(r.calls, []);
  assert.ok(r.said.some((s) => /without a sign-in/.test(s)));
});

test('live but open: offers to take it offline at once', async () => {
  const r = run(['', 'y', ''], ['down', [200]]);
  assert.strictEqual(await D.main([], r.deps), 1);
  assert.deepStrictEqual(r.calls, ['whoami', 'deploy --config wrangler.jsonc', 'delete --config wrangler.jsonc']);
  const k = run(['', 'y', 'n'], ['down', [200]]);
  assert.strictEqual(await D.main([], k.deps), 1);
  assert.ok(!k.calls.some((c) => /^delete/.test(c)));
});

test('another address gets its own settings file; sign-in when not signed in; a failed deploy stops', async () => {
  const r = run(['jobs.example.com', 'yes'], [ACC], { wrangler: (a) => (a[0] === 'whoami' ? { code: 1, out: '', err: 'You are not logged in' } : null) });
  assert.strictEqual(await D.main([], r.deps), 0);
  assert.deepStrictEqual(r.calls, ['whoami', 'login', 'deploy --config wrangler.deploy.jsonc']);
  assert.deepStrictEqual(D.readBase(r.writes['wrangler.deploy.jsonc']).routes, [{ pattern: 'jobs.example.com', custom_domain: true }]);
  const f = run(['', 'y'], ['down'], { wrangler: (a) => (a[0] === 'deploy' ? { code: 1, out: '', err: 'x' } : null) });
  assert.strictEqual(await D.main([], f.deps), 1);
});

test('dry run and check only change nothing', async () => {
  const r = run(['', 'y'], ['down']);
  assert.strictEqual(await D.main(['--dry-run'], r.deps), 0);
  assert.deepStrictEqual(r.calls, []);
  const c = run([''], [ACC]);
  assert.strictEqual(await D.main(['--check-only'], c.deps), 0);
  assert.deepStrictEqual(c.calls, []);
  assert.strictEqual(c.built(), 0);
  const u = run([''], [[200]]);
  assert.strictEqual(await D.main(['--check-only'], u.deps), 1);
});

test('three bad addresses stop', async () => {
  const r = run(['x', 'y y', 'tazabbas.com'], []);
  assert.strictEqual(await D.main([], r.deps), 1);
  assert.deepStrictEqual(r.calls, []);
});
