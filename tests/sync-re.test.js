'use strict';
// Resume Engine's side of Drive sync (js/03b-sync.js): its data as sync items and back, the checks on what comes in from Drive,
// and two devices kept in step through a stand-in for Google Drive. Plain node, no packages.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
if (!globalThis.crypto) globalThis.crypto = require('crypto').webcrypto;
const root = path.join(__dirname, '..');
const SyncCore = require(path.join(root, 'js', '03a-sync-core.js'));
const { resumeSyncKit } = require(path.join(root, 'js', '03b-sync.js'));
const { fakeDrive } = require('./fake-drive.js');

// The app's own cleanData, loaded from js/03-storage.js with the two helpers it needs.
let n = 0;
const uid = (p) => p + 't' + (++n).toString(36) + Math.random().toString(36).slice(2, 5);
const ctx = vm.createContext({ uid, clone: (o) => JSON.parse(JSON.stringify(o ?? null)), TPL: { classic: {}, modern: {} } });
vm.runInContext(fs.readFileSync(path.join(root, 'js', '03-storage.js'), 'utf8'), ctx);
const cleanData = vm.runInContext('cleanData', ctx);
const DATA_KEYS = vm.runInContext('DATA_KEYS', ctx);

const kit = resumeSyncKit({ SyncCore, cleanData, uid });
const PASS = 'a long sync passphrase';
const TOKEN = 'ya29.' + 'y'.repeat(60);
const AI_KEY = 'sk-ant-api03-' + 'k'.repeat(40);
const empty = () => ({ profile: {}, roles: [], facts: [], memory: [], sources: [], jobs: [], resumes: [], ui: { draft: {} } });
const data = (st) => { const o = {}; for (const k of DATA_KEYS) o[k] = st[k]; return JSON.parse(JSON.stringify(o)); };
const local = (st, ledger) => SyncCore.diffLocal(kit.itemsOf(st), ledger || null, {}).state;

function sample() {
  const st = empty();
  st.profile = { name: 'Sample Person', email: 's@example.com', tpl: 'classic', alerts: { follow: true } };
  st.roles = [{ id: 'r1', company: 'Acme XR', title: 'Channel Manager', start: 'Jan 2026', end: 'Present' }, { id: 'r2', company: 'OldCo', title: 'Partner Lead' }];
  st.facts = [{ id: 'f1', kind: 'achievement', text: 'Signed 12 new distribution partners', roleId: 'r1', ok: true }, { id: 'f2', kind: 'skill', text: 'Salesforce', roleId: '', ok: true }, { id: 'f3', kind: 'responsibility', text: 'Managed reseller accounts', roleId: 'r2', ok: true }];
  st.jobs = [{ id: 'j1', company: 'ExampleCo', title: 'PDM', jdText: 'x'.repeat(300), status: 'Saved', addedAt: 1 }];
  // Things that must never leave the device, placed where a careless mapping might pick them up.
  st.ui.draft = { aiKey: AI_KEY, syncPass: PASS };
  st.aiKey = AI_KEY;
  st.prefs = { theme: 'dark', 'resume-engine-ai': AI_KEY };
  return st;
}

test('items: one per profile field and one per list item, ids in the key only, nothing outside the saved data', () => {
  const it = kit.itemsOf(sample());
  assert.deepStrictEqual(Object.keys(it).sort(), ['fact:f1', 'fact:f2', 'fact:f3', 'job:j1', 'profile:alerts', 'profile:email', 'profile:name', 'profile:tpl', 'role:r1', 'role:r2']);
  assert.strictEqual(it['role:r1'].v.id, undefined);
  assert.strictEqual(it['profile:name'].v, 'Sample Person');
  assert.ok(!JSON.stringify(it).includes(AI_KEY) && !JSON.stringify(it).includes(PASS));
  for (const k of Object.keys(it)) assert.match(k, /^[a-z]{1,12}:[A-Za-z0-9_.:-]{0,160}$/);
});

test('items are copies, and odd profile fields and empty values are left out', () => {
  const st = empty();
  st.profile = JSON.parse('{"__proto__":{"x":1},"name":"A","gone":null,"bad field":"x"}');
  st.facts = [{ id: 'f1', text: 'one' }, 'not an item', null];
  const it = kit.itemsOf(st);
  assert.deepStrictEqual(Object.keys(it).sort(), ['fact:f1', 'profile:name']);
  it['fact:f1'].v.text = 'changed';
  assert.strictEqual(st.facts[0].text, 'one');
});

test('ensureIds gives missing and shared ids a new one, once', () => {
  const st = empty();
  st.facts = [{ text: 'no id' }, { id: 'f1', text: 'a' }, { id: 'f1', text: 'same id' }, { id: '<b>', text: 'unsafe id' }];
  st.jobs = [{ company: 'X' }];
  const fixed = kit.ensureIds(st);
  assert.strictEqual(fixed.length, 4);
  const ids = st.facts.map((f) => f.id);
  assert.strictEqual(new Set(ids).size, 4);
  assert.strictEqual(ids[1], 'f1');
  assert.ok(ids.every((x) => /^[A-Za-z0-9_.:-]{1,80}$/.test(x)));
  assert.ok(/^j/.test(st.jobs[0].id));
  assert.strictEqual(kit.ensureIds(st).length, 0);
});

test('apply: puts, removes, keeps list order, adds new items at the end, counts changes', () => {
  const st = sample();
  const snap = local(st);
  const merged = SyncCore.cleanState(JSON.parse(JSON.stringify(snap)));
  merged.items['fact:f2'].v = Object.assign({}, merged.items['fact:f2'].v, { text: 'Salesforce and HubSpot' });
  merged.items['fact:f9'] = { v: { kind: 'skill', text: 'New from the phone', roleId: 'r1', ok: true }, t: Date.now() };
  merged.items['profile:location'] = { v: 'Princeton, NJ', t: Date.now() };
  delete merged.items['role:r2'];
  delete merged.items['job:j1'];
  delete merged.items['profile:alerts'];
  const keepRef = st.facts[1];
  const r = kit.applyTo(st, merged, snap);
  assert.deepStrictEqual(st.facts.map((f) => f.id), ['f1', 'f2', 'f3', 'f9']);
  assert.strictEqual(st.facts[1], keepRef, 'an item is changed in place');
  assert.strictEqual(st.facts[1].text, 'Salesforce and HubSpot');
  assert.strictEqual(st.facts[3].id, 'f9');
  assert.deepStrictEqual(st.roles.map((x) => x.id), ['r1']);
  assert.strictEqual(st.jobs.length, 0);
  assert.strictEqual(st.profile.location, 'Princeton, NJ');
  assert.ok(!('alerts' in st.profile));
  assert.strictEqual(r.changed, 6);
  assert.deepStrictEqual(r.skipped, []);
  assert.deepStrictEqual([...r.touched.state].sort(), ['facts', 'profile', 'roles']);
  assert.deepStrictEqual(r.touched.removed, [['jobs', 'j1']]);
  assert.strictEqual(r.written['fact:f9'].text, 'New from the phone');
});

test('apply leaves alone what changed on this device during the sync', () => {
  const st = sample();
  const snap = local(st);
  const merged = SyncCore.cleanState(JSON.parse(JSON.stringify(snap)));
  merged.items['fact:f1'].v = Object.assign({}, merged.items['fact:f1'].v, { text: 'from Drive' });
  merged.items['profile:name'].v = 'Drive Name';
  delete merged.items['fact:f3'];
  // The user edits while the download runs.
  st.facts[0].text = 'typed here just now';
  st.facts[2].text = 'also edited here';
  const r = kit.applyTo(st, merged, snap);
  assert.strictEqual(st.facts[0].text, 'typed here just now');
  assert.ok(st.facts.some((f) => f.id === 'f3'), 'an item edited here is not deleted');
  assert.strictEqual(st.profile.name, 'Drive Name');
  assert.deepStrictEqual(r.skipped.sort(), ['fact:f1', 'fact:f3']);
  assert.strictEqual(r.changed, 1);
  // The ledger keeps the Drive version for skipped keys, so the next sync sees the edit here as new and sends it up.
  const ledger = SyncCore.syncLedger(merged, r.written, r.skipped);
  const next = SyncCore.diffLocal(kit.itemsOf(st), ledger, { now: Date.now() + 5000 });
  assert.ok(next.state.items['fact:f1'].t > merged.items['fact:f1'].t);
});

test('what comes from Drive is cleaned like a loaded backup', () => {
  const st = empty();
  const snap = local(st);
  const merged = { items: {
    'fact:f1': { v: JSON.parse('{"text":"x","roleId":"<img src=x onerror=alert(1)>","__proto__":{"admin":true},"strength":"9"}'), t: 5 },
    'res:v1': { v: { jobId: 'j"><script>', tpl: 'not-a-template', resume: { summary: 's' } }, t: 5 },
    'profile:tpl': { v: '<script>', t: 5 },
    'profile:__proto__': { v: { polluted: true }, t: 5 },
    'profile:name': { v: 'Fine', t: 5 },
    'job:j1': { v: 'not an object', t: 5 }
  }, tombs: {} };
  const r = kit.applyTo(st, merged, snap);
  const f = st.facts[0];
  assert.match(f.roleId, /^[A-Za-z0-9_.:-]{1,80}$/);
  assert.strictEqual(f.strength, 9);
  assert.strictEqual(f.admin, undefined);
  assert.strictEqual(({}).polluted, undefined);
  assert.strictEqual(Object.getPrototypeOf(f), Object.prototype);
  assert.match(st.resumes[0].jobId, /^[A-Za-z0-9_.:-]{1,80}$/);
  assert.ok(!('tpl' in st.resumes[0]));
  assert.ok(!('tpl' in st.profile));
  assert.strictEqual(st.profile.name, 'Fine');
  assert.strictEqual(Object.getPrototypeOf(st.profile), Object.prototype);
  assert.strictEqual(st.jobs.length, 0);
  assert.ok(!('profile:__proto__' in r.written));
});

// ---------- two devices through the stand-in Drive ----------
function device(drive, st) {
  const core = SyncCore.create({ app: 'resume-engine', fileName: 'resume-engine-sync.json', label: 'Resume Engine', autoConsume: false });
  core.useFetch(drive.fetch);
  core.setToken(TOKEN, 3600);
  const d = { S: st, core, ledger: null, held: 0, last: null };
  d.sync = async () => {
    kit.ensureIds(d.S);
    const df = SyncCore.diffLocal(kit.itemsOf(d.S), d.ledger, { allowBulk: false });
    d.held = df.held;
    const r = await core.syncWith(df.state, PASS, (merged, loc) => kit.applyTo(d.S, merged, loc));
    d.ledger = r.ledger;
    d.last = r;
    return r;
  };
  return d;
}
async function plain(drive) {
  const f = [...drive.files.values()][0];
  const reader = SyncCore.create({ app: 'resume-engine', fileName: 'resume-engine-sync.json', autoConsume: false });
  return { raw: f.content, state: (await reader.unseal(f.content, PASS)).state };
}

test('two devices: the phone starts empty, gets everything, then edits and deletes on both sides converge', async () => {
  const drive = fakeDrive();
  const A = device(drive, sample());
  const B = device(drive, empty());
  B.S.profile = {}; // a new device has no profile yet and must not wipe the one in Drive

  await A.sync();
  assert.strictEqual(drive.files.size, 1);
  await B.sync();
  assert.deepStrictEqual(data(B.S), data(A.S), 'the new device has the same data');
  assert.strictEqual(B.S.profile.name, 'Sample Person');

  // Each side changes something different, and both change the profile, field by field.
  B.S.facts.find((f) => f.id === 'f2').text = 'Salesforce, edited on the phone';
  B.S.jobs = [];
  B.S.profile.weekGoal = 5;
  A.S.roles[0].title = 'Senior Channel Manager';
  A.S.memory.push({ id: 'm1', text: 'Lead with partner numbers' });
  A.S.profile.name = 'Sample Q. Person';
  A.S.facts = A.S.facts.filter((f) => f.id !== 'f3');

  await A.sync();
  await B.sync();
  await A.sync();
  assert.deepStrictEqual(data(A.S), data(B.S), 'both devices end the same');
  assert.strictEqual(A.S.facts.find((f) => f.id === 'f2').text, 'Salesforce, edited on the phone');
  assert.strictEqual(A.S.jobs.length, 0);
  assert.strictEqual(B.S.roles[0].title, 'Senior Channel Manager');
  assert.strictEqual(B.S.memory.length, 1);
  assert.ok(!B.S.facts.some((f) => f.id === 'f3'));
  assert.strictEqual(B.S.profile.name, 'Sample Q. Person');
  assert.strictEqual(A.S.profile.weekGoal, 5);

  // Settled: another round changes nothing and uploads nothing.
  const r = await B.sync();
  assert.strictEqual(r.changed, 0);
  assert.strictEqual(r.uploaded, false);

  // The same item edited on both sides: one version wins on both.
  A.S.facts[0].text = 'A version';
  B.S.facts[0].text = 'B version';
  await A.sync();
  await B.sync();
  await A.sync();
  assert.deepStrictEqual(data(A.S), data(B.S));
});

test('the Drive copy is locked and holds only the saved data: no AI key, no passphrase, no settings', async () => {
  const drive = fakeDrive();
  const A = device(drive, sample());
  await A.sync();
  const { raw, state } = await plain(drive);
  assert.ok(!raw.includes('Sample Person') && !raw.includes('Acme XR'), 'the file in Drive is not readable without the passphrase');
  const text = JSON.stringify(state);
  assert.ok(text.includes('Sample Person') && text.includes('Acme XR'));
  assert.ok(!text.includes(AI_KEY) && !raw.includes(AI_KEY), 'no AI key');
  assert.ok(!text.includes(PASS) && !raw.includes(PASS), 'no sync passphrase');
  assert.ok(!text.includes('"theme"') && !text.includes('resume-engine-ai') && !text.includes('draft'), 'no settings or screen state');
  const tags = new Set(Object.keys(state.items).map((k) => k.split(':')[0]));
  assert.ok([...tags].every((t) => ['profile', 'role', 'fact', 'mem', 'src', 'job', 'res'].includes(t)), [...tags].join(','));
});

test('many items missing at once are not deleted elsewhere: they come back from Drive', async () => {
  const drive = fakeDrive();
  const st = sample();
  for (let i = 0; i < 12; i++) st.facts.push({ id: 'g' + i, kind: 'skill', text: 'Skill ' + i, ok: true });
  const A = device(drive, st);
  const B = device(drive, empty());
  await A.sync();
  await B.sync();
  A.S.facts = [];
  await A.sync();
  assert.strictEqual(A.held, 15);
  assert.strictEqual(A.S.facts.length, 15, 'they were brought back');
  await B.sync();
  assert.strictEqual(B.S.facts.length, 15, 'nothing was deleted on the other device');
  // A few at a time is an ordinary delete and does go everywhere.
  A.S.facts = A.S.facts.filter((f) => !['g0', 'g1'].includes(f.id));
  await A.sync();
  await B.sync();
  assert.strictEqual(B.S.facts.length, 13);
});

test('a device with the wrong passphrase changes nothing', async () => {
  const drive = fakeDrive();
  const A = device(drive, sample());
  await A.sync();
  const before = [...drive.files.values()][0].content;
  const B = device(drive, empty());
  B.S.facts = [{ id: 'z1', text: 'kept here' }];
  await assert.rejects(B.core.syncWith(local(B.S), 'a different passphrase', (m, l) => kit.applyTo(B.S, m, l)), (e) => e.code === 'BAD_PASS');
  assert.deepStrictEqual(B.S.facts.map((f) => f.id), ['z1']);
  assert.strictEqual([...drive.files.values()][0].content, before);
});

test('the page wiring: script order, wipe turns sync off, tour step, plain wording', () => {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const order = [...page.matchAll(/<script src="js\/([\w-]+)\.js"><\/script>/g)].map((m) => m[1]);
  assert.ok(order.indexOf('03a-sync-core') >= 0 && order.indexOf('03a-sync-core') < order.indexOf('03-storage') && order.indexOf('03b-sync') === order.indexOf('03-storage') + 1);
  const ev = fs.readFileSync(path.join(root, 'js', '12-events.js'), 'utf8');
  const wipe = (ev.match(/wipe:\(\)=>\{[^\n]*/) || [''])[0];
  assert.ok(wipe.indexOf('DriveSync.off()') >= 0 && wipe.indexOf('DriveSync.off()') < wipe.indexOf('Store.replaceAll({})'), 'sync is turned off before the data is cleared, so the delete is never sent');
  const sy = fs.readFileSync(path.join(root, 'js', '03b-sync.js'), 'utf8');
  assert.ok(/async off\(\)\{[^\n]*Local\.set\(null,'sync'\)[^\n]*Local\.set\(null,'syncLedger'\)/.test(sy) && /core\.disconnect\(\)/.test(sy));
  const tour = fs.readFileSync(path.join(root, 'js', '11c-tour.js'), 'utf8');
  assert.ok(/sel:'#syncCard',skip:\(\)=>IN_CLAUDE\|\|!DriveSync\|\|!DriveSync\.avail\(\)/.test(tour));
  const views = fs.readFileSync(path.join(root, 'js', '11-prep.js'), 'utf8');
  const card = (views.match(/function vSync\(\)[\s\S]*?\n(?=function vData)/) || [''])[0];
  for (const s of ['Sync across devices', 'Google OAuth client ID', 'Sync passphrase', 'Sync when the app opens', 'Sync now', 'Save', 'Turn off here', 'Delete the Drive copy']) assert.ok(card.includes(s), s);
  assert.ok(!/value="'\+esc\([^)]*pass/i.test(card), 'the saved passphrase is never written into the page');
  for (const t of [sy, card, tour]) assert.ok(!/[–—]/.test(t), 'no long dashes');
});
