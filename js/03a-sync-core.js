/* Drive sync core: keeps every device you use in step through your own Google Drive.

   Shared by Ppl, Work, Life and Resume Engine (the same file in both repos; it
   follows the design of Wellness 1.2's sync.js). Each app calls
   SyncCore.create({ app, fileName, label }) once and gets its own instance.

   How it works
   - One file in the hidden app-data folder of your Google Drive. Only your own
     Google Cloud OAuth client can see it; it does not show in your Drive and
     other apps cannot read it.
   - The file is locked with your sync passphrase (AES-256-GCM, key from
     PBKDF2-SHA256, 600,000 rounds). Google stores it but cannot read it.
   - The data is a set of items, each under a key such as "r:<id>" or
     "m:settings", each with the time it last changed. A sync downloads the
     Drive copy, merges it with this device item by item (the newer change
     wins, deletions are remembered for 400 days), saves the result here and
     uploads it. Nothing is replaced wholesale.
   - Each device keeps a ledger: a fingerprint of every item as it was at the
     last sync. Comparing the ledger with what is on the device now finds what
     changed and what was deleted here, without every edit having to record a
     time. If most of the items vanish at once without the app saying it was
     a deliberate delete, nothing is deleted on the other devices; the items
     come back from Drive instead.
   - Google sign-in uses the plain OAuth token flow with the drive.appdata
     scope only. The token stays in memory and lasts about an hour.

   No DOM code here. The app calls it. */
(function (root) {
  'use strict';

  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
  const API = 'https://www.googleapis.com';
  const TOMB_DAYS = 400;
  const TIMEOUT_MS = 60000;
  const KDF_ITERATIONS = 600000;
  const KEY_RE = /^[a-z]{1,12}:[A-Za-z0-9_.:-]{0,160}$/;
  const FILE_ID_RE = /^[A-Za-z0-9_-]{5,200}$/;
  const CLIENT_RE = /^[A-Za-z0-9._-]{1,150}\.apps\.googleusercontent\.com$/;
  // A delete of this many items or more, and of at least half of what was synced, is held back
  // unless the app says it was meant (see diffLocal).
  const BULK_MIN = 10;

  const cryptoObj = () => root.crypto;
  const subtle = () => root.crypto.subtle;

  function err(code, message) { const e = new Error(message); e.code = code; e.sync = true; return e; }
  function hex(bytes) { return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join(''); }

  // Same content, ignoring key order.
  function canon(v) {
    if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
    return JSON.stringify(v === undefined ? null : v);
  }
  // A short fingerprint (cyrb53, two seeds): enough to notice that an item changed.
  function hash(v) {
    const s = typeof v === 'string' ? v : canon(v);
    const one = (seed) => {
      let h1 = 0xdeadbeef ^ seed; let h2 = 0x41c6ce57 ^ seed;
      for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    };
    return one(1) + one(2);
  }

  // ---------- Merge (pure) ----------
  // A state is { items: { key: { v, t } }, tombs: { key: time } }.
  function cleanState(s) {
    const out = { items: {}, tombs: {} };
    if (!s || typeof s !== 'object') return out;
    if (s.items && typeof s.items === 'object') {
      Object.keys(s.items).forEach((k) => {
        const it = s.items[k];
        if (KEY_RE.test(k) && it && typeof it === 'object' && 'v' in it && it.v !== null && it.v !== undefined) out.items[k] = { v: it.v, t: Number(it.t) || 0 };
      });
    }
    if (s.tombs && typeof s.tombs === 'object') {
      Object.keys(s.tombs).forEach((k) => { const t = Number(s.tombs[k]); if (KEY_RE.test(k) && t > 0) out.tombs[k] = t; });
    }
    return out;
  }
  // On a tie (same change time, different content) both devices pick the same copy,
  // so they settle on one answer instead of uploading their own in turn.
  function newer(x, tx, y, ty) { return tx !== ty ? tx > ty : canon(x) > canon(y); }
  function mergeState(localState, remoteState, now) {
    const a = cleanState(localState);
    const b = cleanState(remoteState);
    const cutoff = (now || Date.now()) - TOMB_DAYS * 86400000;
    const tombs = {};
    [a.tombs, b.tombs].forEach((src) => Object.keys(src).forEach((k) => {
      if (src[k] >= cutoff && (!tombs[k] || src[k] > tombs[k])) tombs[k] = src[k];
    }));
    const items = {};
    const keys = new Set(Object.keys(a.items).concat(Object.keys(b.items)));
    keys.forEach((k) => {
      const x = a.items[k];
      const y = b.items[k];
      const pick = !y ? x : !x ? y : (newer(x.v, x.t, y.v, y.t) ? x : y);
      // A delete wins over every change made before it; a later change brings the item back.
      if (tombs[k] && tombs[k] >= pick.t) return;
      items[k] = { v: pick.v, t: pick.t };
    });
    // An item changed after its delete clears the tomb.
    Object.keys(items).forEach((k) => { if (tombs[k] && tombs[k] < items[k].t) delete tombs[k]; });
    return { items, tombs };
  }
  function sameState(x, y) { return canon(cleanState(x)) === canon(cleanState(y)); }

  // ---------- What changed on this device since the last sync ----------
  /* current: { key: { v, stamp } } read from the device now. stamp (optional) is the item's own
     change time in ms, used when it is newer than the last sync. ledger: what syncLedger made last
     time, or null on a device that has never synced. allowBulk: the app knows a big delete was
     meant (for example "Delete all briefs").
     Returns { state, held } where held counts deletes held back by the bulk rule. */
  function emptyLedger() { return { v: 1, items: {}, tombs: {} }; }
  function cleanLedger(l) {
    const out = emptyLedger();
    if (!l || typeof l !== 'object') return out;
    if (l.items && typeof l.items === 'object') {
      Object.keys(l.items).forEach((k) => { const x = l.items[k]; if (KEY_RE.test(k) && x && typeof x.h === 'string') out.items[k] = { h: x.h, t: Number(x.t) || 0 }; });
    }
    if (l.tombs && typeof l.tombs === 'object') {
      Object.keys(l.tombs).forEach((k) => { const t = Number(l.tombs[k]); if (KEY_RE.test(k) && t > 0) out.tombs[k] = t; });
    }
    return out;
  }
  function diffLocal(current, ledger, opts) {
    opts = opts || {};
    const now = opts.now || Date.now();
    const L = cleanLedger(ledger);
    const items = {};
    Object.keys(current || {}).forEach((k) => {
      const c = current[k];
      if (!KEY_RE.test(k) || !c || c.v === undefined || c.v === null) return;
      const h = hash(c.v);
      const was = L.items[k];
      const stamp = Number(c.stamp) || 0;
      let t;
      if (was && was.h === h) t = was.t;
      else if (was) t = stamp > was.t ? stamp : Math.max(now, was.t + 1);
      else t = stamp || now;
      items[k] = { v: c.v, t };
    });
    const tombs = Object.assign({}, L.tombs);
    const gone = Object.keys(L.items).filter((k) => !items[k]);
    const total = Object.keys(L.items).length;
    let held = 0;
    if (gone.length >= BULK_MIN && gone.length * 2 >= total && !opts.allowBulk) held = gone.length;
    else gone.forEach((k) => { tombs[k] = Math.max(now, L.items[k].t + 1); });
    return { state: { items, tombs }, held };
  }
  // The ledger after a sync. written: { key: value as stored on this device } for the items the
  // apply step saved; skipped: keys left alone because they changed here during the sync.
  function syncLedger(merged, written, skipped) {
    const out = emptyLedger();
    const m = cleanState(merged);
    const w = written || {};
    const skip = new Set(skipped || []);
    Object.keys(m.items).forEach((k) => {
      const v = !skip.has(k) && Object.prototype.hasOwnProperty.call(w, k) ? w[k] : m.items[k].v;
      out.items[k] = { h: hash(v), t: m.items[k].t };
    });
    out.tombs = m.tombs;
    return out;
  }
  // What the apply step needs to do: put the merged items that differ from the snapshot here,
  // remove the ones deleted elsewhere.
  function changesFor(localState, merged) {
    const a = cleanState(localState);
    const m = cleanState(merged);
    const put = [];
    const remove = [];
    Object.keys(m.items).forEach((k) => { if (!a.items[k] || canon(a.items[k].v) !== canon(m.items[k].v)) put.push(k); });
    Object.keys(a.items).forEach((k) => { if (!m.items[k]) remove.push(k); });
    return { put, remove };
  }

  // ---------- Base64 ----------
  function b64(bytes) { let s = ''; const b = new Uint8Array(bytes); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return root.btoa ? root.btoa(s) : Buffer.from(s, 'binary').toString('base64'); }
  function unb64(str) { const s = root.atob ? root.atob(str) : Buffer.from(str, 'base64').toString('binary'); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

  function create(opts) {
    const APP = String(opts.app);
    const LABEL = String(opts.label || APP);
    const FILE_NAME = String(opts.fileName);
    const NONCE_KEY = `${APP}.oauth.state`;
    const SILENT_KEY = `${APP}.oauth.silentTried`;
    const MAX_REMOTE = opts.maxBytes || 80 * 1024 * 1024;

    // ---------- Lock and unlock the Drive copy ----------
    const keyCache = new Map();
    async function keyFor(pass, saltB64, iterations) {
      const id = `${iterations}:${saltB64}:${hash(pass)}`;
      if (keyCache.has(id)) return keyCache.get(id);
      const base = await subtle().importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
      const key = await subtle().deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      keyCache.clear();
      keyCache.set(id, key);
      return key;
    }
    async function seal(state, pass, saltB64) {
      const salt = saltB64 || b64(cryptoObj().getRandomValues(new Uint8Array(16)));
      const iv = cryptoObj().getRandomValues(new Uint8Array(12));
      const key = await keyFor(pass, salt, KDF_ITERATIONS);
      const body = JSON.stringify({ app: APP, kind: 'sync', v: 1, saved_at: new Date().toISOString(), data: state });
      const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(body));
      return JSON.stringify({ app: APP, kind: 'sync', sealed: true, v: 1, kdf: 'PBKDF2-SHA256', iterations: KDF_ITERATIONS, salt, iv: b64(iv), ct: b64(ct) });
    }
    async function unseal(text, pass) {
      let file;
      try { file = JSON.parse(text); } catch (e) { throw err('REMOTE_INVALID', 'The copy in Google Drive is damaged.'); }
      if (!file || file.app !== APP || file.kind !== 'sync' || !file.sealed || typeof file.salt !== 'string' || typeof file.iv !== 'string' || typeof file.ct !== 'string') throw err('REMOTE_INVALID', `The copy in Google Drive is not a ${LABEL} sync file.`);
      const iterations = Math.min(5000000, Math.max(100000, Number(file.iterations) || KDF_ITERATIONS));
      let body;
      try {
        const key = await keyFor(pass, file.salt, iterations);
        const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.ct));
        body = JSON.parse(new TextDecoder().decode(plain));
      } catch (e) {
        throw err('BAD_PASS', 'Your sync passphrase does not open the copy in Google Drive. Use the same passphrase as on your other device.');
      }
      if (!body || body.app !== APP || body.kind !== 'sync' || !body.data) throw err('REMOTE_INVALID', `The copy in Google Drive is not a ${LABEL} sync file.`);
      return { state: cleanState(body.data), salt: file.salt };
    }

    // ---------- Google sign-in (OAuth token flow, full-page redirect) ----------
    let token = null;
    let tokenExp = 0;
    let returned = null;
    function setToken(t, ttlSec) { token = t || null; tokenExp = t ? Date.now() + Math.max(60, (ttlSec || 3600) - 60) * 1000 : 0; }
    const connected = () => !!token && Date.now() < tokenExp;
    function disconnect() { token = null; tokenExp = 0; }
    function available(loc) {
      if (!loc) return false;
      if (loc.protocol === 'https:') return true;
      return loc.protocol === 'http:' && (loc.hostname === 'localhost' || loc.hostname === '127.0.0.1');
    }
    function validClientId(id) { return typeof id === 'string' && CLIENT_RE.test(id.trim()); }
    // The address Google sends the browser back to: the app's folder, never the page file,
    // so one redirect address works however the app was opened.
    function redirectUri(loc) { return new URL('.', loc.href).href.split('#')[0].split('?')[0]; }
    function authUrl(clientId, loc, storage, silent) {
      if (!available(loc)) throw err('NOT_HTTPS', 'Sync needs the app to be opened from its https address, or from localhost on this computer.');
      if (!validClientId(clientId)) throw err('BAD_CLIENT_ID', 'That is not a Google OAuth client ID. It ends with .apps.googleusercontent.com.');
      const nonce = hex(cryptoObj().getRandomValues(new Uint8Array(16)));
      storage.setItem(NONCE_KEY, nonce);
      const u = new URL(AUTH_URL);
      u.searchParams.set('client_id', clientId.trim());
      u.searchParams.set('redirect_uri', redirectUri(loc));
      u.searchParams.set('response_type', 'token');
      u.searchParams.set('scope', SCOPE);
      u.searchParams.set('state', nonce);
      u.searchParams.set('include_granted_scopes', 'false');
      if (silent) u.searchParams.set('prompt', 'none');
      return u.toString();
    }
    // Returns null when the fragment is not a sign-in answer.
    function parseFragment(hashText, expected) {
      const raw = typeof hashText === 'string' ? hashText.replace(/^#/, '') : '';
      if (!raw) return null;
      const p = new URLSearchParams(raw);
      if (!p.has('access_token') && !p.has('error')) return null;
      const st = p.get('state') || '';
      let diff = expected && st.length === expected.length ? 0 : 1;
      for (let i = 0; i < st.length && !diff; i++) diff |= st.charCodeAt(i) ^ expected.charCodeAt(i);
      if (diff) throw err('STATE', 'The Google sign-in answer could not be checked. Try again.');
      if (p.has('error')) {
        const e = p.get('error');
        if (e === 'interaction_required' || e === 'login_required' || e === 'consent_required') throw err('NEEDS_TAP', 'Tap Sync now to sign in to Google again.');
        throw err('DENIED', 'Google sign-in was cancelled.');
      }
      const t = p.get('access_token') || '';
      if (!/^[A-Za-z0-9._~+/=-]{20,4096}$/.test(t) || String(p.get('token_type') || '').toLowerCase() !== 'bearer') throw err('BAD_TOKEN', 'Google sent an unexpected sign-in answer.');
      const sc = p.get('scope');
      if (sc && sc.split(/\s+/).indexOf(SCOPE) < 0) throw err('BAD_SCOPE', 'Google did not give the app-data permission.');
      return { token: t, expiresIn: Math.min(86400, Math.max(60, parseInt(p.get('expires_in'), 10) || 3600)) };
    }
    // Runs once at load: takes the token from the address and removes it from the address bar.
    function consumeReturn(loc, storage, hist) {
      if (!loc || !loc.hash || !/(^#|&)(access_token|error)=/.test(loc.hash)) return;
      const h = String(loc.hash); // read before the address bar is cleared below
      let nonce = null;
      try { hist.replaceState(null, '', loc.pathname + loc.search); } catch (e) { /* ignore */ }
      try { nonce = storage.getItem(NONCE_KEY); storage.removeItem(NONCE_KEY); } catch (e) { /* ignore */ }
      try {
        const r = parseFragment(h, nonce);
        if (r) { setToken(r.token, r.expiresIn); returned = { connected: true }; }
      } catch (e) { returned = { error: e.message, code: e.code }; }
    }
    function takeReturn() { const r = returned; returned = null; return r; }
    function silentTried(storage) { try { return storage.getItem(SILENT_KEY) === '1'; } catch (e) { return true; } }
    function markSilent(storage) { try { storage.setItem(SILENT_KEY, '1'); } catch (e) { /* ignore */ } }

    // ---------- Drive ----------
    let fetchImpl = null;
    function useFetch(f) { fetchImpl = typeof f === 'function' ? f : null; }
    async function api(path, o) {
      o = o || {};
      if (!connected()) { disconnect(); throw err('RECONNECT', 'Google sign-in has run out. Tap Sync now.'); }
      const f = fetchImpl || root.fetch;
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => ctl && ctl.abort(), TIMEOUT_MS);
      let res;
      let text = '';
      try {
        res = await f(API + path, {
          method: o.method || 'GET', body: o.body, signal: ctl ? ctl.signal : undefined,
          headers: Object.assign({ Authorization: `Bearer ${token}` }, o.headers || {}),
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
        });
        if (res.status !== 204) text = await res.text();
      } catch (e) {
        throw err(ctl && ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK', ctl && ctl.signal.aborted ? 'Google Drive did not answer in time.' : 'Could not reach Google Drive.');
      } finally { clearTimeout(timer); }
      if (text.length > MAX_REMOTE) throw err('TOO_LARGE', 'The copy in Google Drive is too large.');
      if (res.status === 401) { disconnect(); throw err('RECONNECT', 'Google sign-in has run out. Tap Sync now.'); }
      if (res.status === 404) return { status: 404, text: '' };
      if (!res.ok) throw err('HTTP', `Google Drive answered with an error (${Number(res.status) || 0}).`);
      return { status: res.status, text };
    }
    function parse(text) {
      try { const v = JSON.parse(text); if (v && typeof v === 'object') return v; } catch (e) { /* fall through */ }
      throw err('REMOTE_INVALID', 'Google Drive sent an unexpected answer.');
    }
    async function findFile() {
      const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
      const r = await api(`/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=createdTime&pageSize=10&fields=${encodeURIComponent('files(id,version)')}`);
      const files = parse(r.text).files;
      if (!Array.isArray(files) || !files.length) return null;
      const f = files[0];
      if (!f || typeof f.id !== 'string' || !FILE_ID_RE.test(f.id)) throw err('REMOTE_INVALID', 'Google Drive sent an unexpected answer.');
      return { id: f.id, version: String(f.version || '') };
    }
    async function fileVersion(id) {
      const r = await api(`/drive/v3/files/${id}?fields=version`);
      return r.status === 404 ? null : String(parse(r.text).version || '');
    }
    async function download(id) {
      const r = await api(`/drive/v3/files/${id}?alt=media`);
      if (r.status === 404) throw err('CHANGED', 'The copy in Google Drive changed while syncing. Sync again.');
      return r.text;
    }
    async function createFile(text) {
      const b = `syncpart${hex(cryptoObj().getRandomValues(new Uint8Array(8)))}`;
      const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
      const r = await api('/upload/drive/v3/files?uploadType=multipart&fields=id,version', { method: 'POST', body, headers: { 'Content-Type': `multipart/related; boundary=${b}` } });
      return parse(r.text);
    }
    async function updateFile(id, text) {
      const r = await api(`/upload/drive/v3/files/${id}?uploadType=media&fields=id,version`, { method: 'PATCH', body: text, headers: { 'Content-Type': 'application/json' } });
      if (r.status === 404) throw err('CHANGED', 'The copy in Google Drive changed while syncing. Sync again.');
      return parse(r.text);
    }
    async function removeAll() {
      let n = 0;
      for (;;) {
        const f = await findFile();
        if (!f) return n;
        await api(`/drive/v3/files/${f.id}`, { method: 'DELETE' });
        n++;
        if (n > 10) return n;
      }
    }

    // ---------- One sync ----------
    /* local: the state on this device (from diffLocal). pass: the sync passphrase.
       apply(merged, local): saves the merged state on this device before the upload and returns
       { written: { key: stored value }, skipped: [keys], changed: number } (all optional).
       Returns { merged, ledger, uploaded, remoteFound, changed }. */
    async function syncWith(local, pass, apply) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const file = await findFile();
        let remote = null;
        let salt = null;
        if (file) {
          const u = await unseal(await download(file.id), pass);
          remote = u.state; salt = u.salt;
        }
        const merged = mergeState(local, remote || { items: {}, tombs: {} });
        const res = (await apply(merged, local)) || {};
        const ledger = syncLedger(merged, res.written, res.skipped);
        const changed = Number(res.changed) || 0;
        if (remote && sameState(merged, remote)) return { merged, ledger, uploaded: false, remoteFound: true, changed };
        const text = await seal(merged, pass, salt);
        if (text.length > MAX_REMOTE) throw err('TOO_LARGE', 'There is too much to sync through Google Drive. Delete old items you no longer need.');
        if (file) {
          // Another device may have written since we read: read again rather than overwrite it.
          const v = await fileVersion(file.id);
          if (v !== file.version) { local = merged; continue; }
          await updateFile(file.id, text);
        } else {
          if (await findFile()) { local = merged; continue; }
          await createFile(text);
        }
        return { merged, ledger, uploaded: true, remoteFound: !!file, changed };
      }
      throw err('BUSY', 'Another device kept changing the copy in Google Drive. Sync again in a moment.');
    }

    if (opts.autoConsume !== false && typeof location !== 'undefined' && typeof history !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try { consumeReturn(location, sessionStorage, history); } catch (e) { /* ignore */ }
    }

    return {
      SCOPE, FILE_NAME, NONCE_KEY, available, validClientId, redirectUri, authUrl, parseFragment, consumeReturn, takeReturn,
      setToken, connected, disconnect, silentTried, markSilent, useFetch,
      seal, unseal, findFile, removeAll, syncWith, expiresAt: () => (connected() ? tokenExp : 0)
    };
  }

  const SyncCore = {
    SCOPE, TOMB_DAYS, BULK_MIN, canon, hash, sameValue: (x, y) => canon(x) === canon(y),
    cleanState, mergeState, sameState, emptyLedger, cleanLedger, diffLocal, syncLedger, changesFor, create
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SyncCore;
  root.SyncCore = SyncCore;
})(typeof globalThis !== 'undefined' ? globalThis : this);
