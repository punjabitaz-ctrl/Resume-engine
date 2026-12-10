'use strict';
// A stand-in for the few Google Drive calls the app makes. Holds files in memory.
function fakeDrive() {
  const files = new Map();
  let next = 1;
  const calls = [];
  const drive = {
    files, calls, before: null,
    fetch: async (url, o) => {
      o = o || {};
      const u = new URL(url);
      const method = o.method || 'GET';
      calls.push(`${method} ${u.pathname}`);
      if (drive.before) await drive.before(method, u);
      const auth = (o.headers && o.headers.Authorization) || '';
      const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, text: async () => (body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)) });
      if (!/^Bearer \S{20,}$/.test(auth)) return reply(401, { error: 'no token' });
      if (drive.expired) return reply(401, { error: 'expired' });
      const p = u.pathname;
      if (method === 'GET' && p === '/drive/v3/files') {
        if (u.searchParams.get('spaces') !== 'appDataFolder') return reply(400, {});
        const name = /name='([^']+)'/.exec(u.searchParams.get('q') || '')[1];
        const list = [...files.values()].filter((f) => f.name === name).map((f) => ({ id: f.id, version: String(f.version), size: String(String(f.content).length) }));
        return reply(200, { files: list });
      }
      let m = /^\/drive\/v3\/files\/([^/]+)$/.exec(p);
      if (m) {
        const f = files.get(m[1]);
        if (!f) return reply(404, { error: 'not found' });
        if (method === 'DELETE') { files.delete(m[1]); return reply(204); }
        if (u.searchParams.get('alt') === 'media') return reply(200, f.content);
        return reply(200, { version: String(f.version) });
      }
      if (method === 'POST' && p === '/upload/drive/v3/files') {
        const body = String(o.body);
        const parts = body.split(/\r\n--[a-z]+[a-f0-9]+(?:--)?/);
        const meta = JSON.parse(/\r\n\r\n(\{.*\})/.exec(body)[1]);
        const content = /Content-Type: application\/json\r\n\r\n([\s\S]*)\r\n--[a-z]+[a-f0-9]+--$/.exec(body)[1];
        if (!parts.length || !meta.parents || meta.parents[0] !== 'appDataFolder') return reply(400, {});
        const id = `file${String(next++).padStart(6, '0')}`;
        files.set(id, { id, name: meta.name, content, version: 1 });
        return reply(200, { id, version: '1' });
      }
      m = /^\/upload\/drive\/v3\/files\/([^/]+)$/.exec(p);
      if (m && method === 'PATCH') {
        const f = files.get(m[1]);
        if (!f) return reply(404, {});
        f.content = String(o.body); f.version++;
        return reply(200, { id: f.id, version: String(f.version) });
      }
      return reply(400, { error: `unexpected ${method} ${p}` });
    }
  };
  return drive;
}
module.exports = { fakeDrive };
