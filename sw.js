/* Resume Engine service worker (0.24.0): phone alerts only. It caches nothing and never touches a request, so the app always loads fresh
   from its own address. A push from the alert server carries no text: the worker shows the line that the app saved on this device for the
   alert that is due (IndexedDB "resume-engine-push"), or a general line if none is. A tap opens the app at its Alerts tab. It reads no
   other data and sends nothing. */
'use strict';
var DB = 'resume-engine-push', ST = 'kv', ID = /^[a-z0-9]{4,24}$/;
var BASE = new URL('./', self.location.href).href, ORIGIN = self.location.origin;
function open() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open(DB, 1);
    r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}
function get(k) {
  return open().then(function (d) { return new Promise(function (res) { var q = d.transaction(ST, 'readonly').objectStore(ST).get(k); q.onsuccess = function () { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = function () { d.close(); res(null); }; }); }).catch(function () { return null; });
}
function set(k, v) {
  return open().then(function (d) { return new Promise(function (res) { var t = d.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = t.onerror = t.onabort = function () { d.close(); res(); }; }); }).catch(function () {});
}
// The alert due now: the latest saved one whose time has come (in the last six hours) and that has not been shown. Older ones are marked
// shown too, so a phone that was off does not catch up with a burst.
function pickDue(box, shown, now) {
  var due = (Array.isArray(box) ? box : []).filter(function (e) { return e && typeof e.id === 'string' && ID.test(e.id) && typeof e.at === 'number' && e.at <= now + 60000 && e.at >= now - 6 * 3600000 && shown.indexOf(e.id) < 0; });
  due.sort(function (a, b) { return b.at - a.at; });
  return { e: due[0] || null, ids: due.map(function (x) { return x.id; }) };
}
self.addEventListener('install', function () { try { self.skipWaiting(); } catch (e) { /* ignore */ } });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients && self.clients.claim ? self.clients.claim() : Promise.resolve()); });
self.addEventListener('push', function (ev) {
  ev.waitUntil(Promise.all([get('outbox'), get('shown')]).then(function (r) {
    var shown = Array.isArray(r[1]) ? r[1] : [], p = pickDue(r[0], shown, Date.now()), e = p.e;
    var title = e && typeof e.title === 'string' ? e.title.slice(0, 80) : 'Resume Engine';
    var body = e && typeof e.body === 'string' ? e.body.slice(0, 180) : 'Something in your job search needs you. Open Resume Engine to see it.';
    return set('shown', shown.concat(p.ids).slice(-100)).then(function () {
      return self.registration.showNotification(title, { body: body, tag: 'resume-alerts', renotify: true, icon: BASE + 'icon-192.png', badge: BASE + 'icon-192.png', data: { id: e ? e.id : '' } });
    });
  }));
});
self.addEventListener('notificationclick', function (ev) {
  if (ev.notification) ev.notification.close();
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    var mine = cs.filter(function (c) { try { return new URL(c.url).origin === ORIGIN; } catch (x) { return false; } })[0];
    if (mine) { mine.postMessage({ type: 'resume-alerts' }); return mine.focus(); }
    return self.clients.openWindow(BASE + '#alerts');
  }));
});
