'use strict';
// The Drive sync core: merge, change finding, ledger, sealing, and two devices through a fake Drive.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
if (!globalThis.crypto) globalThis.crypto = require('crypto').webcrypto;
const SyncCore = require(process.env.SYNC_CORE || path.join(__dirname, '..', 'js', '03a-sync-core.js'));
const { fakeDrive } = require('./fake-drive.js');

const PASS = 'a long sync passphrase';
const TOKEN = 'ya29.' + 'x'.repeat(60);
const make = (drive) => {
  const s = SyncCore.create({ app: 'testapp', fileName: 'testapp-sync.json', label: 'Test', autoConsume: false });
  s.useFetch(drive.fetch);
  s.setToken(TOKEN, 3600);
  return s;
};

test('merge keeps both sides, newer change wins, ties settle the same way', () => {
  const a = { items: { 'r:1': { v: { n: 1 }, t: 10 }, 'r:2': { v: { n: 'a' }, t: 20 }, 'r:3': { v: { x: 1 }, t: 5 } }, tombs: {} };
  const b = { items: { 'r:2': { v: { n: 'b' }, t: 30 }, 'r:4': { v: { n: 4 }, t: 1 }, 'r:3': { v: { x: 2 }, t: 5 } }, tombs: {} };
  const m1 = SyncCore.mergeState(a, b, 1000);
  const m2 = SyncCore.mergeState(b, a, 1000);
  assert.deepStrictEqual(Object.keys(m1.items).sort(), ['r:1', 'r:2', 'r:3', 'r:4']);
  assert.deepStrictEqual(m1.items['r:2'].v, { n: 'b' });
  assert.ok(SyncCore.sameState(m1, m2), 'merge is the same both ways round');
});

test('a delete wins over older changes and loses to a later one', () => {
  const now = Date.now();
  const a = { items: {}, tombs: { 'p:1': now - 100, 'p:2': now - 100 } };
  const b = { items: { 'p:1': { v: { name: 'old' }, t: now - 200 }, 'p:2': { v: { name: 'edited later' }, t: now - 50 } }, tombs: {} };
  const m = SyncCore.mergeState(a, b, now);
  assert.ok(!m.items['p:1']);
  assert.ok(m.items['p:2']);
  assert.ok(!m.tombs['p:2'], 'the tomb of an item changed after its delete goes');
  assert.ok(m.tombs['p:1']);
});

test('old tombs are forgotten after 400 days', () => {
  const now = Date.now();
  const m = SyncCore.mergeState({ items: {}, tombs: { 'r:x': now - 401 * 86400000, 'r:y': now - 10 } }, {}, now);
  assert.deepStrictEqual(Object.keys(m.tombs), ['r:y']);
});

test('bad keys and empty values are dropped', () => {
  const c = SyncCore.cleanState({ items: { 'R:1': { v: 1, t: 1 }, 'r:<script>': { v: 1, t: 1 }, 'r:ok': { v: null, t: 1 }, 'r:fine': { v: 0, t: 1 } }, tombs: { 'r:1': -1 } });
  assert.deepStrictEqual(Object.keys(c.items), ['r:fine']);
  assert.deepStrictEqual(c.tombs, {});
});

test('diffLocal finds changes, keeps unchanged times, and records deletes', () => {
  const first = SyncCore.diffLocal({ 'r:1': { v: { a: 1 } }, 'r:2': { v: { a: 2 }, stamp: 500 } }, null, { now: 1000 });
  assert.strictEqual(first.state.items['r:1'].t, 1000);
  assert.strictEqual(first.state.items['r:2'].t, 500);
  const ledger = SyncCore.syncLedger(first.state, {}, []);
  const second = SyncCore.diffLocal({ 'r:1': { v: { a: 1 } }, 'r:3': { v: 3 } }, ledger, { now: 2000 });
  assert.strictEqual(second.state.items['r:1'].t, 1000, 'unchanged keeps its time');
  assert.strictEqual(second.state.items['r:3'].t, 2000);
  assert.strictEqual(second.state.tombs['r:2'], 2000, 'missing here is a delete');
  const third = SyncCore.diffLocal({ 'r:1': { v: { a: 9 } } }, ledger, { now: 3000 });
  assert.strictEqual(third.state.items['r:1'].t, 3000, 'changed gets the detection time');
  const fourth = SyncCore.diffLocal({ 'r:1': { v: { a: 9 }, stamp: 2500 } }, ledger, { now: 3000 });
  assert.strictEqual(fourth.state.items['r:1'].t, 2500, 'changed with its own newer stamp uses it');
});

test('a big vanish is held back unless the app says it was meant', () => {
  const cur = {};
  for (let i = 0; i < 20; i++) cur[`r:${i}`] = { v: i + 1 };
  const ledger = SyncCore.syncLedger(SyncCore.diffLocal(cur, null, { now: 10 }).state, {}, []);
  const held = SyncCore.diffLocal({}, ledger, { now: 20 });
  assert.strictEqual(held.held, 20);
  assert.deepStrictEqual(held.state.tombs, {});
  const meant = SyncCore.diffLocal({}, ledger, { now: 20, allowBulk: true });
  assert.strictEqual(meant.held, 0);
  assert.strictEqual(Object.keys(meant.state.tombs).length, 20);
  const few = SyncCore.diffLocal(Object.fromEntries(Object.entries(cur).slice(5)), ledger, { now: 20 });
  assert.strictEqual(few.held, 0, 'five of twenty is an ordinary delete');
  assert.strictEqual(Object.keys(few.state.tombs).length, 5);
});

test('sealed copy opens only with the right passphrase and the right app', async () => {
  const drive = fakeDrive();
  const s = make(drive);
  const text = await s.seal({ items: { 'm:x': { v: { secret: 'notes' }, t: 1 } }, tombs: {} }, PASS);
  assert.ok(!text.includes('notes'));
  const back = await s.unseal(text, PASS);
  assert.deepStrictEqual(back.state.items['m:x'].v, { secret: 'notes' });
  await assert.rejects(s.unseal(text, 'wrong passphrase here'), (e) => e.code === 'BAD_PASS');
  const other = SyncCore.create({ app: 'other', fileName: 'o.json', autoConsume: false });
  await assert.rejects(other.unseal(text, PASS), (e) => e.code === 'REMOTE_INVALID');
});

test('sign-in answer: state checked, token taken, address cleared', () => {
  const s = SyncCore.create({ app: 'testapp', fileName: 'f.json', autoConsume: false });
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const loc = { protocol: 'https:', hostname: 'app.example', href: 'https://app.example/page.html?x=1', pathname: '/page.html', search: '?x=1', hash: '' };
  const u = new URL(s.authUrl('123-abc.apps.googleusercontent.com', loc, storage, false));
  assert.strictEqual(u.searchParams.get('redirect_uri'), 'https://app.example/');
  assert.strictEqual(u.searchParams.get('scope'), SyncCore.SCOPE);
  const nonce = u.searchParams.get('state');
  let replaced = null;
  const hist = { replaceState: (a, b, url) => { replaced = url; } };
  s.consumeReturn(Object.assign({}, loc, { hash: `#access_token=${TOKEN}&token_type=Bearer&expires_in=3599&state=${nonce}` }), storage, hist);
  assert.strictEqual(replaced, '/page.html?x=1');
  assert.ok(s.connected());
  assert.deepStrictEqual(s.takeReturn(), { connected: true });
  s.disconnect();
  s.consumeReturn(Object.assign({}, loc, { hash: `#access_token=${TOKEN}&token_type=Bearer&state=forged` }), storage, hist);
  assert.ok(!s.connected());
  assert.strictEqual(s.takeReturn().code, 'STATE');
  assert.throws(() => s.authUrl('not a client', loc, storage), (e) => e.code === 'BAD_CLIENT_ID');
  assert.throws(() => s.authUrl('1-a.apps.googleusercontent.com', Object.assign({}, loc, { protocol: 'http:', hostname: 'evil.example' }), storage), (e) => e.code === 'NOT_HTTPS');
  assert.ok(s.available({ protocol: 'http:', hostname: 'localhost' }));
});

// A device: a key/value store of items plus its ledger.
function device(drive) {
  const d = { s: make(drive), data: {}, ledger: null };
  d.sync = async (opts) => {
    const diff = SyncCore.diffLocal(Object.fromEntries(Object.entries(d.data).map(([k, v]) => [k, { v }])), d.ledger, opts);
    const r = await d.s.syncWith(diff.state, PASS, async (merged, local) => {
      const ch = SyncCore.changesFor(local, merged);
      ch.put.forEach((k) => { d.data[k] = JSON.parse(JSON.stringify(merged.items[k].v)); });
      ch.remove.forEach((k) => { delete d.data[k]; });
      return { changed: ch.put.length + ch.remove.length };
    });
    d.ledger = r.ledger;
    return Object.assign(r, { held: diff.held });
  };
  return d;
}

test('two devices stay in step through Drive', async () => {
  const drive = fakeDrive();
  const pc = device(drive);
  const phone = device(drive);
  pc.data['r:1'] = { text: 'first' };
  pc.data['p:a'] = { name: 'Sam' };
  let r = await pc.sync();
  assert.ok(r.uploaded && !r.remoteFound);
  assert.strictEqual(drive.files.size, 1);
  const raw = [...drive.files.values()][0].content;
  assert.ok(!raw.includes('Sam'), 'Drive holds only the sealed copy');

  phone.data['r:2'] = { text: 'from phone' };
  r = await phone.sync();
  assert.deepStrictEqual(Object.keys(phone.data).sort(), ['p:a', 'r:1', 'r:2']);
  assert.strictEqual(r.changed, 2);

  await pc.sync();
  assert.deepStrictEqual(pc.data['r:2'], { text: 'from phone' });

  // Edit on one, delete on the other.
  await new Promise((res) => setTimeout(res, 5));
  pc.data['p:a'] = { name: 'Sam Lee' };
  delete phone.data['r:1'];
  await pc.sync();
  await phone.sync();
  await pc.sync();
  assert.deepStrictEqual(pc.data, phone.data);
  assert.deepStrictEqual(phone.data['p:a'], { name: 'Sam Lee' });
  assert.ok(!pc.data['r:1'], 'the delete reached the other device');

  // Nothing changed: no upload.
  r = await pc.sync();
  assert.ok(!r.uploaded);
});

test('a device that lost its data gets it back instead of wiping Drive', async () => {
  const drive = fakeDrive();
  const pc = device(drive);
  for (let i = 0; i < 15; i++) pc.data[`r:${i}`] = { i };
  await pc.sync();
  pc.data = {};
  const r = await pc.sync();
  assert.strictEqual(r.held, 15);
  assert.strictEqual(Object.keys(pc.data).length, 15);
});

test('a write by another device mid-sync is read again, not overwritten', async () => {
  const drive = fakeDrive();
  const pc = device(drive);
  const phone = device(drive);
  pc.data['r:1'] = { a: 1 };
  await pc.sync();
  phone.data['r:2'] = { b: 2 };
  let once = false;
  drive.before = async (method, u) => {
    if (!once && method === 'GET' && /\/files\/[^/]+$/.test(u.pathname) && u.searchParams.get('fields') === 'version') {
      once = true;
      drive.before = null;
      pc.data['r:3'] = { c: 3 };
      await pc.sync();
    }
  };
  await phone.sync();
  await pc.sync();
  assert.deepStrictEqual(Object.keys(pc.data).sort(), ['r:1', 'r:2', 'r:3']);
  assert.deepStrictEqual(Object.keys(phone.data).sort(), ['r:1', 'r:2', 'r:3']);
});

test('wrong passphrase changes nothing', async () => {
  const drive = fakeDrive();
  const pc = device(drive);
  pc.data['r:1'] = { a: 1 };
  await pc.sync();
  const before = [...drive.files.values()][0].content;
  const s = make(drive);
  await assert.rejects(s.syncWith({ items: { 'r:9': { v: 1, t: 1 } }, tombs: {} }, 'some other passphrase', async () => ({})), (e) => e.code === 'BAD_PASS');
  assert.strictEqual([...drive.files.values()][0].content, before);
});

test('expired sign-in asks for a tap', async () => {
  const drive = fakeDrive();
  const pc = device(drive);
  drive.expired = true;
  await assert.rejects(pc.sync(), (e) => e.code === 'RECONNECT');
  assert.ok(!pc.s.connected());
});
