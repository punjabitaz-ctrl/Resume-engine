const test = require('node:test');
const assert = require('node:assert');
const HubFeed = require('../js/03c-hub-feed.js');

function fakeDrive() {
  const files = new Map(); let n = 0;
  async function api(path, o = {}) {
    const method = o.method || 'GET';
    let m;
    if (method === 'GET' && path.startsWith('/drive/v3/files?')) {
      const q = decodeURIComponent(path.match(/q=([^&]*)/)[1]);
      const name = q.match(/name='([^']+)'/)[1];
      const out = [...files.entries()].filter(([, f]) => f.name === name).reverse().map(([id, f]) => ({ id, size: String(f.text.length) }));
      return { status: 200, text: JSON.stringify({ files: out }) };
    }
    if (method === 'GET' && (m = path.match(/^\/drive\/v3\/files\/([^?]+)\?alt=media$/))) {
      const f = files.get(m[1]); return f ? { status: 200, text: f.text } : { status: 404, text: '' };
    }
    if (method === 'PATCH' && (m = path.match(/^\/upload\/drive\/v3\/files\/([^?]+)\?/))) {
      const f = files.get(m[1]); if (!f) return { status: 404, text: '' }; f.text = o.body; return { status: 200, text: JSON.stringify({ id: m[1] }) };
    }
    if (method === 'POST' && path.startsWith('/upload/drive/v3/files?uploadType=multipart')) {
      const b = o.headers['Content-Type'].split('boundary=')[1];
      const parts = o.body.split(`--${b}`);
      const meta = JSON.parse(parts[1].split('\r\n\r\n')[1].trim());
      const text = parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
      const id = `file${++n}abc`; files.set(id, { name: meta.name, parents: meta.parents, text });
      return { status: 200, text: JSON.stringify({ id }) };
    }
    if (method === 'DELETE' && (m = path.match(/^\/drive\/v3\/files\/(.+)$/))) { files.delete(m[1]); return { status: 204, text: '' }; }
    throw new Error('unexpected ' + method + ' ' + path);
  }
  return { api, files };
}

test('codes', () => {
  const c = HubFeed.newCode();
  assert.match(c, /^([A-HJ-NP-Z2-9]{4}-){5}[A-HJ-NP-Z2-9]{4}$/);
  assert.notStrictEqual(c, HubFeed.newCode());
  assert.strictEqual(HubFeed.codeProblem(c), '');
  assert.ok(HubFeed.codeProblem('short'));
  assert.ok(HubFeed.codeProblem(''));
  assert.strictEqual(HubFeed.codeProblem('  ' + c + ' '), '');
});

test('seal and unseal round trip, bound to the app', async () => {
  const code = HubFeed.newCode();
  const text = await HubFeed.seal('live', '1.5.0', { days: [{ d: '2026-12-10', steps: 9000 }] }, code);
  assert.ok(!text.includes('9000'));
  const out = await HubFeed.unseal(text, ' ' + code, 'live');
  assert.strictEqual(out.appVersion, '1.5.0');
  assert.deepStrictEqual(out.data.days[0], { d: '2026-12-10', steps: 9000 });
  await assert.rejects(HubFeed.unseal(text, code + 'x', 'live'), (e) => e.code === 'BAD_CODE');
  // Swapping the source label on the outside fails the lock.
  const swapped = JSON.stringify({ ...JSON.parse(text), source: 'work' });
  await assert.rejects(HubFeed.unseal(swapped, code, 'work'), (e) => e.code === 'BAD_CODE');
  await assert.rejects(HubFeed.unseal(text, code, 'work'), (e) => e.code === 'INVALID');
  await assert.rejects(HubFeed.unseal('nope', code, 'live'), (e) => e.code === 'INVALID');
  await assert.rejects(HubFeed.seal('evil', '1', {}, code), (e) => e.code === 'BAD_SOURCE');
});

test('drive write, update, read, publish skips unchanged', async () => {
  const d = fakeDrive(); const code = HubFeed.newCode();
  assert.strictEqual(await HubFeed.drive(d.api).read('live'), null);
  const r1 = await HubFeed.publish(d.api, 'live', '1.5.0', { a: 1 }, code, '');
  assert.ok(r1.written); assert.strictEqual(d.files.size, 1);
  const r2 = await HubFeed.publish(d.api, 'live', '1.5.0', { a: 1 }, code, r1.fp);
  assert.ok(!r2.written);
  const r3 = await HubFeed.publish(d.api, 'live', '1.5.0', { a: 2 }, code, r1.fp);
  assert.ok(r3.written); assert.strictEqual(d.files.size, 1);
  const text = await HubFeed.drive(d.api).read('live');
  assert.deepStrictEqual((await HubFeed.unseal(text, code, 'live')).data, { a: 2 });
  const [f] = d.files.values(); assert.deepStrictEqual(f.parents, ['appDataFolder']); assert.strictEqual(f.name, 'hub-feed-live.json');
  // A different code is a different fingerprint, so it writes again.
  const r4 = await HubFeed.publish(d.api, 'live', '1.5.0', { a: 2 }, HubFeed.newCode(), r3.fp);
  assert.ok(r4.written);
  assert.strictEqual(await HubFeed.drive(d.api).remove('live'), 1);
});

test('fingerprint ignores key order', () => {
  assert.strictEqual(HubFeed.fingerprint({ a: 1, b: [1, { c: 2, d: 3 }] }), HubFeed.fingerprint({ b: [1, { d: 3, c: 2 }], a: 1 }));
  assert.notStrictEqual(HubFeed.fingerprint({ a: 1 }), HubFeed.fingerprint({ a: 2 }));
});

// ---- Work's side (js/03d-hub.js, 0.28.0) ----
const path = require('node:path');
const SyncCore = require(path.join(__dirname, '..', 'js', '03a-sync-core.js'));
const { workFeedData, WORK_FEED_MAX } = require(path.join(__dirname, '..', 'js', '03d-hub.js'));
const { fakeDrive: realisticDrive } = require('./fake-drive.js');
const STATUSES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected', 'No response'];
const at = (s) => new Date(s + 'T12:00:00').getTime();

test('work feed: only the job list fields, never the description, link or resumes', () => {
  const st = {
    jobs: [
      { id: 'j1', company: ' Anthropic ', title: 'Partner  Manager', jdText: 'SECRET JD TEXT', url: 'https://example.com/job', status: 'Interview', addedAt: at('2026-11-20'), appliedAt: at('2026-11-21'), statusAt: at('2026-12-01'), notes: 'private note', prep: { rounds: [1] } },
      { id: 'j2', company: 'Nvidia', title: 'Alliances', status: 'Weird', addedAt: at('2026-12-02') },
      { id: 'j3', company: 'NoDate', title: 'x', status: 'Saved' },
      { company: 'NoId', addedAt: at('2026-12-03') },
      null
    ],
    resumes: [{ id: 'v1', jobId: 'j1', body: 'RESUME BODY' }, { id: 'v2', jobId: 'j1' }, { id: 'v3', jobId: 'j2' }],
    facts: [{ id: 'f1', text: 'FACT' }], profile: { name: 'Someone' }
  };
  const d = workFeedData(st, STATUSES);
  assert.deepStrictEqual(Object.keys(d), ['jobs']);
  assert.strictEqual(d.jobs.length, 2, 'jobs without an id or an added day are left out');
  assert.deepStrictEqual(d.jobs[0], { id: 'j2', company: 'Nvidia', title: 'Alliances', status: 'Saved', added: '2026-12-02', applied: null, resumes: 1 });
  assert.deepStrictEqual(d.jobs[1], { id: 'j1', company: 'Anthropic', title: 'Partner Manager', status: 'Interview', added: '2026-11-20', applied: '2026-11-21', resumes: 2 });
  const txt = JSON.stringify(d);
  for (const s of ['SECRET JD', 'example.com', 'RESUME BODY', 'FACT', 'Someone', 'private note']) assert.ok(!txt.includes(s), s);
  assert.deepStrictEqual(workFeedData({}, STATUSES), { jobs: [] });
  assert.deepStrictEqual(workFeedData(null), { jobs: [] });
});

test('work feed: newest first, capped', () => {
  const jobs = [];
  for (let i = 0; i < WORK_FEED_MAX + 40; i++) jobs.push({ id: 'j' + i, company: 'C', title: 'T', status: 'Saved', addedAt: at('2026-01-01') + i * 3600000 * 6 });
  const d = workFeedData({ jobs }, STATUSES);
  assert.strictEqual(d.jobs.length, WORK_FEED_MAX);
  for (let i = 1; i < d.jobs.length; i++) assert.ok(d.jobs[i - 1].added >= d.jobs[i].added);
});

test('work feed goes through the sync core\'s Drive calls and Dashboard opens it', async () => {
  const drive = realisticDrive();
  const s = SyncCore.create({ app: 'resume-engine', fileName: 'resume-engine-sync.json', label: 'Work', autoConsume: false });
  s.useFetch(drive.fetch);
  s.setToken('ya29.' + 'x'.repeat(60), 3600);
  assert.strictEqual(typeof s.api, 'function');
  const code = HubFeed.newCode();
  const data = workFeedData({ jobs: [{ id: 'j1', company: 'A', title: 'B', status: 'Applied', addedAt: at('2026-12-01'), appliedAt: at('2026-12-02') }] }, STATUSES);
  const a = await HubFeed.publish(s.api, 'work', '0.28.0', data, code, '');
  assert.strictEqual(a.written, true);
  const b = await HubFeed.publish(s.api, 'work', '0.28.0', data, code, a.fp);
  assert.strictEqual(b.written, false, 'nothing changed, nothing written');
  const names = [...drive.files.values()].map((f) => f.name);
  assert.deepStrictEqual(names, ['hub-feed-work.json']);
  const text = await HubFeed.drive(s.api).read('work');
  assert.ok(!text.includes('"company"'), 'the file in Drive is locked');
  const f = await HubFeed.unseal(text, code, 'work');
  assert.deepStrictEqual(f.data, data);
  await assert.rejects(HubFeed.unseal(text, code, 'live'), (e) => e.hub);
  assert.strictEqual(await HubFeed.drive(s.api).remove('work'), 1);
  assert.strictEqual(drive.files.size, 0);
});

test('page wiring: feed after sync, card, wipe clears it, nothing in backups', () => {
  const fs = require('node:fs');
  const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const page = rd('index.html');
  const order = [...page.matchAll(/<script src="js\/([\w-]+)\.js"><\/script>/g)].map((m) => m[1]);
  assert.ok(order.indexOf('03c-hub-feed') === order.indexOf('03b-sync') + 1 && order.indexOf('03d-hub') === order.indexOf('03c-hub-feed') + 1);
  assert.match(rd('js/03b-sync.js'), /saveCfg\(\);\n\s*if\(typeof Hub!=='undefined'&&Hub\)Hub\.send\(false\)/);
  const ev = rd('js/12-events.js');
  const wipe = (ev.match(/wipe:\(\)=>\{[^\n]*/) || [''])[0];
  assert.ok(wipe.includes('if(Hub)Hub.off();'));
  const prep = rd('js/11-prep.js');
  const card = (prep.match(/function vHub\(\)[\s\S]*?\n(?=\/\* Sync across)/) || [''])[0];
  for (const s of ['Feed Dashboard', 'Send to Dashboard', 'Hub code', 'Send now', 'Remove the feed from Drive']) assert.ok(card.includes(s), s);
  assert.ok(!/value="'\+esc\([^)]*code/i.test(card), 'the saved hub code is never written into the page');
  assert.ok(prep.includes('vAI()+vSync()+vHub()'));
  const hub = rd('js/03d-hub.js');
  assert.ok(!/jdText|\.url\b/.test(hub.replace(/\/\*[\s\S]*?\*\//g, '')), 'the feed code never reads the description or link');
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'js'))) if (f !== '03d-hub.js') assert.ok(!/Local\.(get|set)\([^)]*'hub'\)/.test(rd('js/' + f)), f + ' reads or writes the hub settings');
  assert.ok(/Local\.get\('hub'\)/.test(hub) && /Local\.set\([^\n]*'hub'\)/.test(hub), 'hub settings stay in this browser\'s database (not in the synced or backed-up state)');
});
