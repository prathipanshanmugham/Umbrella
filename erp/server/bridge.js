/* Connects the ERP page to this server: records, logins, files and Claude.
   The page is the same one that runs inside Claude. There, Claude offers window.claude; here, this file does. */
(() => {
  'use strict';
  const HEAD = { 'content-type': 'application/json', 'x-erp': '1' };
  const sleep = ms => new Promise(r => setTimeout(r, ms)), bad = (code, message = '') => ({ code, message });
  const isO = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isO(b[k]) && isO(a[k]) ? merge(a[k], b[k]) : b[k]; return o; };
  const cut = p => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  const BUILD = new URL(document.currentScript.src).searchParams.get('v');
  let ME = null, left = false, uploads = 0, lastTouch = Date.now(), pageBusy = () => false;

  /* ---------- asking the server ---------- */
  function leave() { if (left) return; left = true; keepScreen(); location.replace('/login' + location.hash); }
  async function ask(url, body, o = {}) {
    for (let i = 0; ; i++) {
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), o.ms || 25000); let r = null, d = null;
      try { r = await fetch(url, body === undefined ? { signal: stop.signal } : { method: 'POST', headers: HEAD, body: typeof body === 'string' ? body : JSON.stringify(body), signal: stop.signal }); d = await r.json(); } catch (e) { d = null; } finally { clearTimeout(t); }
      if (r && r.status === 401) { leave(); await new Promise(() => { }); }
      if (r && r.ok && d) { net(true); return d; }
      if (r && d && d.err && d.err.code !== 'unavailable') throw d.err;
      if (!r || !d) net(false); if (i >= (o.tries ?? 2)) throw (d && d.err) || bad('unavailable', 'no answer'); await sleep([700, 2500, 5000][i] || 6000);
    }
  }
  /* steps of the same moment travel in one request */
  const box = []; let boxT = 0;
  const call = (op, a) => new Promise((res, rej) => { const m = JSON.stringify({ op, ...a }); box.push({ op, m, res, rej }); if (!boxT) boxT = setTimeout(send, 3); });
  function send() {
    boxT = 0; while (box.length) {
      const l = []; let size = 0, lists = 0; while (box.length && l.length < 300 && size < 1.5e6 && lists < 8) { const x = box.shift(); l.push(x); size += x.m.length; if (x.op === 'list') lists++; }
      ask('/api/rpc', '{"ops":[' + l.map(x => x.m).join(',') + ']}', { ms: 40000 }).then(d => l.forEach((x, i) => { const r = d.r[i]; if (r && r.err) x.rej(r.err); else x.res(r ? r.ok : null); })).catch(e => l.forEach(x => x.rej(e)));
    }
  }

  /* ---------- records that are on the screen, kept up to date ---------- */
  const MD = Object.freeze({ fromCache: false, hasPendingWrites: false }); const subs = new Set(); let pend = [], n = 0, lastV = 0;
  /* the server's documents, with this page's own unconfirmed writes on top */
  function view(s) {
    if (!pend.length) return s.docs; const m = new Map(s.docs);
    for (const w of pend) { if (w.col !== s.col || (s.id && s.id !== w.id)) continue; const cur = m.get(w.id); if (w.op === 'delete') m.delete(w.id); else if (w.op === 'set') m.set(w.id, { v: 'p' + w.n, data: w.data }); else if (cur) m.set(w.id, { v: cur.v + '+' + w.n, data: merge(cur.data, w.data) }); } return m;
  }
  function deliver(s) {
    if (s.over) return; const m = view(s), snap = new Map(); for (const id of [...m.keys()].sort()) { const d = m.get(id), old = s.snap.get(id); snap.set(id, old && old.v === d.v ? old : { v: d.v, s: Object.freeze({ id, exists: true, data: () => d.data, metadata: MD }) }); } s.snap = snap;
    if (s.id) { const o = snap.get(s.id); s.next(o ? o.s : { id: s.id, exists: false, data: () => undefined, metadata: MD }); return; } const docs = Object.freeze([...snap.values()].map(o => o.s)); s.next(Object.freeze({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: MD }));
  }
  const soon = s => { if (s.t || !s.ready) return; s.t = setTimeout(() => { s.t = 0; deliver(s); }, 0); };
  const at = (col, id) => [...subs].filter(s => s.col === col && (!s.id || s.id === id));
  /* one document as the server has it now; d = {v, data}, or null when it is gone */
  function hear(path, d, v) { const [col, id] = cut(path); if (d) pend = pend.filter(w => !(w.path === path && w.wait && d.v >= w.wait)); for (const s of at(col, id)) { const cur = s.docs.get(id); if (d) { if (!cur || d.v > cur.v) s.docs.set(id, d); } else { s.docs.delete(id); if (v) s.gone.set(id, v); } soon(s); } }
  const want = new Set(); let wantT = 0;
  function look(path) { want.add(path); if (!wantT) wantT = setTimeout(lookNow, 15 + Math.random() * 30); }
  async function lookNow() { wantT = 0; const l = [...want]; want.clear(); await Promise.all(l.map(async p => { const [col, id] = cut(p); if (!at(col, id).length) { pend = pend.filter(w => !(w.path === p && w.wait)); return; } try { hear(p, await call('get', { path: p })); } catch (e) { want.add(p); if (!wantT) wantT = setTimeout(lookNow, 4000); } })); }
  /* news from the server: {p: path, v: new number, b + d: small change on top of number b, x: deleted} */
  function news(l) {
    for (const c of l || []) {
      const [col, id] = cut(c.p); let miss = false;
      for (const s of at(col, id)) { const cur = s.docs.get(id); if (cur && cur.v >= c.v) continue; if (c.x) { s.docs.delete(id); s.gone.set(id, c.v); soon(s); } else if (c.d && cur && cur.v === c.b) { s.docs.set(id, { v: c.v, data: merge(cur.data, c.d) }); soon(s); } else miss = true; }
      if (miss) look(c.p); if (c.v > lastV) lastV = c.v;
    }
  }
  async function write(op, path, data) {
    const [col, id] = cut(path), w = { op, path, col, id, data: data && JSON.parse(JSON.stringify(data)), n: ++n }; pend.push(w); at(col, id).forEach(soon); const drop = () => { pend = pend.filter(x => x !== w); at(col, id).forEach(soon); };
    let r; try { r = await call(op, { path, data: w.data }); } catch (e) { drop(); throw e; }
    if (r.x) { drop(); hear(path, null, r.v); return; } let miss = false;
    for (const s of at(col, id)) { const cur = s.docs.get(id); if (cur && cur.v >= r.v) continue; if (op === 'set') s.docs.set(id, { v: r.v, data: w.data }); else if (cur && cur.v === r.b) s.docs.set(id, { v: r.v, data: merge(cur.data, w.data) }); else miss = true; }
    if (miss) { w.wait = r.v; look(path); } else drop();      // somebody else wrote in between: my change stays visible until the joined copy is here
  }
  async function load(s) { const l = s.id ? await call('get', { path: s.col + '/' + s.id }).then(d => d ? [{ id: s.id, ...d }] : []) : await call('list', { path: s.col }); if (s.over) return; for (const d of l) { const cur = s.docs.get(d.id); if ((s.gone.get(d.id) || 0) < d.v && (!cur || d.v > cur.v)) s.docs.set(d.id, { v: d.v, data: d.data }); } return l; }
  function subscribe(col, id, next, err) { const s = { col, id, next, err, docs: new Map(), gone: new Map(), snap: new Map(), ready: false, over: false, t: 0 }; subs.add(s); load(s).then(() => { s.ready = true; deliver(s); }).catch(e => { if (!s.over && err) { subs.delete(s); s.over = true; err(e); } }); return () => { s.over = true; subs.delete(s); }; }
  /* after a long sleep, or when the server got an old copy back: read everything again */
  function again() { const mark = lastV; for (const s of subs) if (s.ready) { const l = new Map(); s.gone.clear(); call(s.id ? 'get' : 'list', { path: s.id ? s.col + '/' + s.id : s.col }).then(r => { for (const d of s.id ? (r ? [{ id: s.id, ...r }] : []) : r) l.set(d.id, { v: d.v, data: d.data }); for (const [id, cur] of s.docs) if (cur.v > mark && cur.v > (l.get(id) || { v: 0 }).v) l.set(id, cur); s.docs = l; soon(s); }).catch(() => setTimeout(again, 5000)); } }

  const snapOf = (id, d) => ({ id, exists: !!d, data: () => d ? d.data : undefined, metadata: MD });
  const doc = path => { const [col, id] = cut(path); return Object.freeze({ id, path, get: async () => snapOf(id, await call('get', { path })), set: d => write('set', path, d), update: d => write('update', path, d), delete: () => write('delete', path), acquire: o => call('acquire', { path, ...o }), onSnapshot: (a, b) => subscribe(col, id, a, b), collection: c => collection(path + '/' + c) }); };
  const query = (path, q) => ({ where: (f, o, v) => query(path, { ...q, w: [...q.w, [f, o, v]] }), orderBy: (f, d = 'asc') => query(path, { ...q, o: [f, d] }), limit: l => query(path, { ...q, l }), get: async () => { const docs = (await call('list', { path, ...q })).map(x => snapOf(x.id, x)); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: MD }; }, onSnapshot: (a, b) => subscribe(path, null, a, b) });
  const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => (x % 36).toString(36)).join('');
  const collection = path => Object.freeze(Object.assign(query(path, { w: [], o: null, l: 0 }), { path, doc: id => doc(path + '/' + (id || newId())), add: async d => { const r = doc(path + '/' + newId()); await r.set(d); return r; } }));

  /* ---------- live news ---------- */
  let es = null, esT = 0, wait = 1000, beat = 0, sleepT = 0, pollT = 0, free = null, choosing = false, turn = 0;
  const same = x => x.level === ME.level && !!x.manage === !!ME.manage && !!x.salaries === !!ME.salaries, older = d => { if (d.build !== BUILD) freshPage(20000); else if (!same(d)) freshPage(6000); };      // a new version, or another role since this page was opened
  /* A browser opens only six connections to one address. Three tabs of the ERP listen; any further ones ask every few seconds, so that none hangs. */
  const H2 = (performance.getEntriesByType('navigation')[0] || {}).nextHopProtocol === 'h2';
  const seat = i => i > 2 ? false : new Promise(res => { navigator.locks.request('erp-live-' + i, { ifAvailable: true }, l => { if (!l) { res(false); return; } return new Promise(r => { free = r; res(true); }); }).catch(() => res(true)); }).then(ok => ok || seat(i + 1));
  async function listen() {
    clearTimeout(esT); if (es || left || !ME || choosing) return;
    if (!H2 && navigator.locks && !free) { choosing = true; const ok = await seat(0); choosing = false; if (!ok) { esT = setTimeout(() => { poll(); if (++turn % 8 === 0) ask('/api/me').then(x => { ME.people = x.people; older(x); }).catch(() => { }); listen(); }, 4000); return; } if (es || left || (document.hidden && pollT)) { hush(); return; } }
    beat = Date.now(); const e = es = new EventSource('/api/events?v=' + lastV);
    e.onmessage = m => { if (e !== es) return; beat = Date.now(); wait = 1000; net(true); let d; try { d = JSON.parse(m.data); } catch (x) { return; } if (d.t === 'hi') { if (d.all) { lastV = d.v; again(); } else news(d.c); lastV = Math.max(lastV, d.v); older(d); } else if (d.t === 'ch') news(d.c); else if (d.t === 'me') freshPage(ME.level === 'none' ? 0 : 6000); else if (d.t === 'inbox') dispatchEvent(new Event('erp-inbox')); else if (d.t === 'people') ask('/api/me').then(x => { ME.people = x.people; }).catch(() => { }); else if (d.t === 'out') { hush(); ask('/api/me').then(() => later()).catch(() => later()); } };
    e.onerror = () => { if (e !== es) return; hush(); later(); };
  }
  function hush() { if (es) { es.close(); es = null; } if (free) { free(); free = null; } }
  function later() { clearTimeout(esT); if (left) return; esT = setTimeout(async () => { try { await ask('/api/me', undefined, { tries: 0, ms: 12000 }); } catch (e) { later(); return; } listen(); }, wait + Math.random() * 400); wait = Math.min(15000, wait * 1.7); }
  setInterval(() => { if (es && Date.now() - beat > 55000) { hush(); listen(); } }, 9000);
  const poll = () => call('since', { v: lastV }).then(d => { if (d.all) { lastV = d.v; again(); } else { news(d.c); lastV = Math.max(lastV, d.v); } }).catch(() => { });
  function seen() { clearTimeout(sleepT); clearInterval(pollT); pollT = 0; if (document.hidden) sleepT = setTimeout(() => { hush(); clearTimeout(esT); pollT = setInterval(poll, 60000); }, 120000); else { wait = 1000; if (Date.now() - beat > 25000) hush(); listen(); } }
  document.addEventListener('visibilitychange', seen);
  addEventListener('online', () => { wait = 1000; hush(); listen(); }); addEventListener('pageshow', e => { if (e.persisted) { hush(); listen(); } });

  /* ---------- a line at the top when something is wrong with the connection ---------- */
  let offT = 0, bar = null; function line(text) { if (!text) { if (bar) { bar.remove(); bar = null; } return; } if (!bar) { bar = document.createElement('div'); bar.id = 'netbar'; bar.setAttribute('role', 'status'); bar.style.cssText = 'position:fixed;z-index:99;left:50%;top:calc(8px + env(safe-area-inset-top,0px));transform:translateX(-50%);width:max-content;max-width:calc(100vw - 24px);padding:9px 14px;border-radius:12px;background:var(--ink,#1D1817);color:var(--bg,#fff);font:500 13px/1.35 var(--f-body,system-ui);box-shadow:0 6px 24px rgba(0,0,0,.25);text-align:center'; (document.body || document.documentElement).appendChild(bar); } bar.textContent = text; }
  function net(ok) { if (ok) { clearTimeout(offT); offT = 0; if (bar && !clockOff) line(''); else if (clockOff) line(clockOff); return; } if (!offT) offT = setTimeout(() => line('No connection. Keep this page open, it goes on by itself.'), 3500); }
  let clockOff = ''; function clock(now) { const d = Math.round((Date.now() / 1000 - now) / 60); clockOff = Math.abs(d) > 10 ? `The clock of this device is ${Math.abs(d) > 90 ? Math.round(Math.abs(d) / 60) + ' hours' : Math.abs(d) + ' minutes'} ${d > 0 ? 'ahead' : 'behind'}. Please correct it, or dates will be wrong.` : ''; if (clockOff) line(clockOff); }

  /* ---------- a new version, or a new role: load the page again and put the half-typed form back ---------- */
  const snaps = []; let kept = null; try { const x = JSON.parse(sessionStorage.getItem('erp-screen') || 'null'); sessionStorage.removeItem('erp-screen'); if (x && Date.now() - x.at < 36e5) kept = x; } catch (e) { }
  function keepScreen() { try { sessionStorage.setItem('erp-screen', JSON.stringify({ at: Date.now(), uid: ME && ME.uid, d: Object.assign({}, ...snaps.map(f => f() || {})) })); } catch (e) { } }
  let freshT = 0; function freshPage(quiet) { if (freshT) clearInterval(freshT); const go = () => { if (left || pend.length || box.length || uploads || pageBusy()) return; if (document.hidden || Date.now() - lastTouch >= quiet) { clearInterval(freshT); left = true; keepScreen(); location.reload(); } }; freshT = setInterval(go, 1500); if (!quiet) setTimeout(go, 50); }
  for (const k of ['pointerdown', 'keydown', 'input']) addEventListener(k, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
  addEventListener('beforeunload', e => { if (!left && (pend.some(w => !w.wait) || uploads)) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- files ---------- */
  const piece = (url, blob, onProg) => new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('x-erp', '1'); x.setRequestHeader('content-type', 'application/octet-stream'); x.timeout = 180000; x.upload.onprogress = e => onProg(e.loaded); x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch (e) { } if (x.status === 401) { leave(); return; } if (x.status === 200 && d) res(d); else rej((d && d.err) || bad('unavailable')); }; x.onerror = x.ontimeout = () => rej(bad('unavailable')); x.send(blob); });
  async function upload(blob, o = {}, onProg = () => { }) {
    uploads++; try {
      const s = await ask('/api/files', { op: 'start', name: o.name || 'file', type: (blob.type || o.type || '').split(';')[0], size: blob.size, kind: o.kind || '', ref: o.ref || '' }); let pos = 0, miss = 0, size = 1048576;      // pieces grow on a good line and shrink on a bad one
      while (pos < blob.size) {
        const from = pos, t = Date.now(); try { pos = (await piece(`/api/files/${s.id}?at=${from}`, blob.slice(from, from + size), b => onProg(Math.min(1, (from + b) / blob.size)))).at; net(true); if (pos > from) miss = 0; else if (++miss > 7) throw bad('again'); if (Date.now() - t < 2500) size = Math.min(s.piece, size * 2); }
        catch (e) { if (e && e.code && e.code !== 'unavailable') throw e; if (++miss > 7) throw e; net(false); size = Math.max(131072, size >> 1); await sleep(Math.min(12000, 700 * 2 ** miss)); try { pos = (await ask('/api/files', { op: 'where', id: s.id }, { tries: 0 })).at; } catch (x) { if (x && x.code === 'missing') throw x; } }
      }
      onProg(1); return await ask('/api/files', { op: 'end', id: s.id }, { tries: 4 });
    } finally { uploads--; }
  }

  /* ---------- Claude, through the company's key on the server ---------- */
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = rej; r.readAsDataURL(blob); });
  async function picture(blob) { let bmp; try { bmp = await createImageBitmap(blob); } catch (e) { throw bad('image_rejected'); } const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); const j = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); if (!j) throw bad('image_rejected'); return { type: 'image/jpeg', data: await b64(j) }; }
  async function sample(input, o = {}) { const images = []; for (const p of o.images || []) images.push(await picture(p)); const r = await ask('/api/ai', { input, tier: o.modelTier, images }, { tries: 0, ms: 125000 }); if (o.onText) o.onText({ text: r.text, delta: r.text }); return r; }
  sample.json = async (input, o) => { const { text } = await sample(input, o); const m = text.match(/[[{][\s\S]*[\]}]/); try { return JSON.parse(m[0]); } catch (e) { throw bad('invalid_json'); } };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 8, maxInputBytes: 25 * 1048576, mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] } });

  /* ---------- saving a file on this device ---------- */
  async function save({ filename, data }) {
    const b = data instanceof Blob ? data : new Blob([data], { type: /\.json$/.test(filename) ? 'application/json' : /\.csv$/.test(filename) ? 'text/csv' : 'application/octet-stream' });
    if (navigator.standalone && navigator.canShare) { const f = new File([b], filename, { type: b.type }); if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e && e.name === 'AbortError') throw bad('declined'); } } }   // ERP on an iPhone's home screen
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  /* ---------- messages while the ERP is closed ---------- */
  const reg = async () => (await navigator.serviceWorker.getRegistration('/')) || null, subOf = async () => { const r = await reg(); return r ? r.pushManager.getSubscription() : null; }; const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
  const push = Object.freeze({
    can: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext,
    state: async () => { const s = await subOf(); return ask('/api/push', { op: 'state', endpoint: s ? s.endpoint : '' }); },
    on: async want => {
      const p = await Notification.requestPermission(); if (p !== 'granted') throw bad(p === 'denied' ? 'denied_here' : 'closed_here'); await navigator.serviceWorker.register('/sw.js', { scope: '/' }); const r = await navigator.serviceWorker.ready, { key } = await ask('/api/push', { op: 'state' }); let s = await r.pushManager.getSubscription(); const k = s && s.options && s.options.applicationServerKey;
      if (s && k && btoa(String.fromCharCode(...new Uint8Array(k))) !== btoa(String.fromCharCode(...keyBytes(key)))) { await s.unsubscribe(); s = null; } if (!s) try { s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }); } catch (e) { console.warn('push', e); throw bad('push', 'This browser could not be reached by its push service. Try again, or use another browser.'); } return ask('/api/push', { op: 'on', endpoint: s.endpoint, want });
    },
    off: async () => { const s = await subOf(); if (!s) return; try { await ask('/api/push', { op: 'off', endpoint: s.endpoint }, { tries: 1 }); } finally { await s.unsubscribe().catch(() => { }); } },
    test: async () => { const s = await subOf(); return s && ask('/api/push', { op: 'test', endpoint: s.endpoint }); },
  });

  /* ---------- what the page asks for ---------- */
  const start = (async () => { for (let i = 0; ; i++) { try { ME = await ask('/api/me', undefined, { tries: 0, ms: 15000 }); break; } catch (e) { await sleep(Math.min(8000, 1000 * (i + 1))); } } lastV = ME.v; clock(ME.now); listen(); if (document.hidden) seen(); return ME; })();
  const prof = id => { const p = ME.people.find(x => x.id === id); return { id, name: p ? p.name : '', avatarUrl: '', color: '', email: null, isMe: id === ME.uid, guest: false }; }; const admin = () => ME.level === 'owner' || ME.level === 'admin';
  const parts = {
    db: Object.freeze({ doc, collection }), downloads: Object.freeze({ save }), sample,
    user: Object.freeze({ id: async () => ME.uid, name: async () => ME.name, isOwner: async () => ME.level === 'owner', canEdit: async () => admin(), can: async k => k === 'data.write' ? true : admin(), me: async () => ({ ...prof(ME.uid), name: ME.name, isOwner: ME.level === 'owner', canEdit: admin() }), profiles: async ids => Object.fromEntries((typeof ids === 'string' ? [ids] : ids).map(i => [i, prof(i)])), search: async q => ME.people.filter(p => !p.off && p.name.toLowerCase().includes(String(q || '').toLowerCase())).slice(0, 8).map(p => prof(p.id)) }),
  };
  window.claude = Object.freeze({
    use: async k => { await start; return k === 'sample' && !ME.ai ? null : parts[k] || null; },
    hot: Object.freeze({ data: undefined, ready: cb => { if (kept) start.then(() => { if (kept && kept.uid === ME.uid) { const d = kept.d; kept = null; cb(d); } }); }, snapshot: cb => { snaps.push(cb); } }),
    hosted: Object.freeze({
      lib: '/lib/', get me() { return ME; }, upload, push, users: d => ask('/api/users', d, { tries: 0 }), host: d => ask('/api/host', d, { tries: d ? 0 : 2 }), password: (old, now) => ask('/api/password', { old, new: now }, { tries: 0 }), connect: d => ask('/api/connect', d, { tries: d && d.op === 'list' ? 1 : 0 }),
      logout: async all => { left = true; try { await Promise.race([push.off(), sleep(2500)]); } catch (e) { } try { await ask('/api/logout', { all: !!all }, { tries: 1 }); } catch (e) { } location.replace('/login'); }, busy: fn => { pageBusy = fn; }, refresh: () => freshPage(0), people: async () => { ME.people = (await ask('/api/me')).people; },
    }),
  });
})();
