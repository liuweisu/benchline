/* Benchline — browser-only stand-in for the Claude artifact platform.
 *
 * The app (app/index.html) talks to four capabilities through claude.use():
 *   db      shared documents with live snapshots
 *   user    who is viewing, and their role
 *   room    presence of other people
 *   assets  uploaded files
 *
 * On claude.ai those are real, shared between people. This file re-implements
 * just enough of them in one browser, on top of localStorage, so the app can be
 * demonstrated on GitHub Pages. Nothing here is part of the app itself: the app
 * file is byte-for-byte the one that runs on the platform.
 */
(() => {
  const KEY = 'benchline-demo-v2', ME = 'u_demo_you';
  const params = new URLSearchParams(location.search);
  const role = params.get('role') || localStorage.getItem(KEY + ':role') || 'owner';
  localStorage.setItem(KEY + ':role', role);

  /* ---------- store ---------- */
  let docs = {};
  try { docs = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch {} };
  const listeners = new Set();
  const fire = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });
  const id20 = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  const writable = () => role === 'owner' || role === 'editor';

  const allowed = path => {
    const top = path.split('/')[0];
    if (top === 'reviews') return role !== 'spectator';
    return writable();
  };
  const refuse = () => Promise.reject({ code: 'permission_denied', message: 'your role cannot write here' });

  const docRef = path => ({
    id: path.split('/').pop(),
    async set(data) { if (!allowed(path)) return refuse(); docs[path] = JSON.parse(JSON.stringify(data)); save(); fire(); },
    async update(data) {
      if (!allowed(path)) return refuse();
      const cur = docs[path] || {}, next = { ...cur };
      for (const [k, v] of Object.entries(data))      // nested objects merge, as the platform does
        next[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(cur[k] || {}), ...v } : v;
      docs[path] = next; save(); fire();
    },
    async delete() { if (!allowed(path)) return refuse(); delete docs[path]; save(); fire(); },
    async get() { return snapOf(path); },
  });
  const snapOf = path => ({ id: path.split('/').pop(), exists: path in docs, data: () => docs[path] });

  const query = (name, filters = [], order = null, max = 0) => ({
    where: (field, op, value) => query(name, [...filters, { field, op, value }], order, max),
    orderBy: (field, dir = 'asc') => query(name, filters, { field, dir }, max),
    limit: n => query(name, filters, order, n),
    doc: givenId => docRef(name + '/' + (givenId || id20())),
    onSnapshot(cb, onErr) {
      const run = () => {
        try {
          let rows = Object.entries(docs)
            .filter(([p]) => p.startsWith(name + '/') && p.split('/').length === 2)
            .map(([p, data]) => ({ id: p.split('/')[1], data: () => data, _d: data }));
          for (const f of filters) rows = rows.filter(r => f.op === '==' ? r._d?.[f.field] === f.value : true);
          if (order) rows.sort((a, b) => ((a._d?.[order.field] ?? 0) > (b._d?.[order.field] ?? 0) ? 1 : -1) * (order.dir === 'desc' ? -1 : 1));
          if (max) rows = rows.slice(0, max);
          cb({ docs: rows, metadata: { fromCache: false } });
        } catch (e) { onErr?.(e); }
      };
      listeners.add(run); run();
      return () => listeners.delete(run);
    },
  });

  const db = { doc: docRef, collection: name => query(name) };

  /* ---------- who is viewing ---------- */
  const avatar = (text, colour) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${colour}"/>` +
    `<text x="32" y="42" font-family="sans-serif" font-size="26" font-weight="700" fill="#111" text-anchor="middle">${text}</text></svg>`);
  const PEOPLE = {
    [ME]: { name: 'You (demo)', color: '#FFCD00' },
    u_demo_anna: { name: 'Anna de Vries', color: '#C6E3F7' },
    u_demo_sam: { name: 'Sam Okafor', color: '#CFEBD3' },
  };
  const profile = pid => ({
    id: pid, name: PEOPLE[pid]?.name || '', color: PEOPLE[pid]?.color || '#ddd',
    avatarUrl: avatar((PEOPLE[pid]?.name || '?').slice(0, 1), PEOPLE[pid]?.color || '#ddd'),
    email: null, isMe: pid === ME, guest: false, roles: null,
  });
  const user = {
    async me() { return { ...profile(ME), isOwner: role === 'owner', canEdit: writable() }; },
    async id() { return ME; },
    async isOwner() { return role === 'owner'; },
    async canEdit() { return writable(); },
    async can(what) { return what === 'data.write' ? role !== 'spectator' : writable(); },
    async profiles(ids) { return Object.fromEntries([].concat(ids).map(i => [i, profile(i)])); },
    async search(q) { return Object.keys(PEOPLE).filter(p => PEOPLE[p].name.toLowerCase().includes((q || '').toLowerCase())).map(profile); },
  };

  /* ---------- other people in the room (scripted, so the demo shows live editing) ---------- */
  let peerCb = null, peers = [];
  const room = {
    async presence() {},
    onPeers(cb) { peerCb = cb; cb({ peers }); },
  };
  setTimeout(() => {
    peers = [{ by: 'u_demo_anna', kind: 'viewer', sameTab: false, isMe: false, presence: { uid: 'u_demo_anna', entry: null, edit: null, who: { c: PEOPLE.u_demo_anna.color } } }];
    peerCb?.({ peers });
  }, 2500);

  /* ---------- uploads ---------- */
  const blobs = new Map();
  try { Object.entries(JSON.parse(localStorage.getItem(KEY + ':blobs') || '{}')).forEach(([k, v]) => blobs.set(k, v)); } catch {}
  window.__blobUrl = aid => blobs.get(aid) || '';
  const assets = writable() ? {
    async upload(file, opts) {
      const type = opts?.type || file.type;
      if (file.size > 32 * 1024 * 1024) throw { code: 'too_large', message: 'over 32 MB' };
      const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      const aid = id20() + id20().slice(0, 4);
      blobs.set(aid, url);
      try { localStorage.setItem(KEY + ':blobs', JSON.stringify(Object.fromEntries(blobs))); }
      catch { /* demo only: too big for localStorage, so it lasts until reload */ }
      return { id: aid, url, sizeBytes: file.size, contentType: type };
    },
    async delete(aid) { blobs.delete(aid); try { localStorage.setItem(KEY + ':blobs', JSON.stringify(Object.fromEntries(blobs))); } catch {} return { deleted: true }; },
    async list() { return { assets: [], usage: { files: blobs.size, bytes: 0, maxFiles: 1000, maxBytes: 1e8 } }; },
  } : null;

  window.claude = { use: async name => ({ db, user, room, assets })[name] ?? null };

  /* ---------- demo data, and the bar that explains the demo ---------- */
  const start = async () => {
    if (!Object.keys(docs).length) {
      try {
        const seed = await (await fetch('seed.json')).json();
        docs = seed; save(); fire();
      } catch (e) { console.warn('demo seed not loaded', e); }
    }
    const bar = document.createElement('div');
    bar.id = 'demo-bar';
    bar.innerHTML =
      '<b>Demo</b><span>Runs in your browser only — nothing is shared or sent anywhere.</span>' +
      '<label>View as <select id="demo-role">' +
      ['owner', 'editor', 'reviewer', 'spectator'].map(r => `<option value="${r}" ${r === role ? 'selected' : ''}>${r}</option>`).join('') +
      '</select></label><button id="demo-reset">Reset demo data</button>';
    document.body.append(bar);
    document.getElementById('demo-role').onchange = e => {
      localStorage.setItem(KEY + ':role', e.target.value);
      location.search = '?role=' + e.target.value;
    };
    document.getElementById('demo-reset').onclick = () => {
      localStorage.removeItem(KEY); localStorage.removeItem(KEY + ':blobs');
      location.hash = ''; location.reload();
    };
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start();
})();
