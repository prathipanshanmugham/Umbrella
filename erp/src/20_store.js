/* =====================================================================
   STORAGE. The database likes few, middling documents, so records are packed:
   one document holds up to 200 records of one kind (orders of one month, for example).
   Saving one record sends only the fields that changed, so two people can edit
   the same order at the same time without wiping each other's work.
   ===================================================================== */

/* ---------- in-memory database for the practice copy (same calls as the real one) ---------- */
function memDB() {
  const docs = new Map(), subs = new Set(), leases = new Map(); let pend = false;
  const snapDoc = (id, d) => ({ id, exists: d !== undefined, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } });
  const inCol = path => { const pre = path + '/'; const out = []; for (const [p, d] of docs) if (p.startsWith(pre) && !p.slice(pre.length).includes('/')) out.push({ id: p.slice(pre.length), d }); return out; };
  const cmp = (a, op, b) => op === '==' ? a === b : op === '!=' ? a !== b : op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : op === 'in' ? b.includes(a) : op === 'array-contains' ? (a || []).includes(b) : true;
  const runQ = q => { let a = inCol(q.path); for (const [f, op, v] of q.w) a = a.filter(x => cmp(x.d[f], op, v)); if (q.o) { const [f, dir] = q.o; a.sort((x, y) => ((x.d[f] > y.d[f]) ? 1 : (x.d[f] < y.d[f]) ? -1 : 0) * (dir === 'desc' ? -1 : 1)); } else a.sort((x, y) => x.id < y.id ? -1 : 1); return q.l ? a.slice(0, q.l) : a; };
  const deliver = s => { if (s.kind === 'doc') s.next(snapDoc(s.path.split('/').pop(), docs.get(s.path))); else { const ds = runQ(s.q).map(x => snapDoc(x.id, x.d)); s.next({ docs: ds, size: ds.length, empty: !ds.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }); } };
  const dirty = new Set(); const notify = path => { dirty.add(path.slice(0, path.lastIndexOf('/'))); dirty.add(path); if (pend) return; pend = true; setTimeout(() => { pend = false; const d = new Set(dirty); dirty.clear(); subs.forEach(s => { if (d.has(s.kind === 'doc' ? s.path : s.q.path)) deliver(s); }); }, 0); };
  const clone = o => JSON.parse(JSON.stringify(o)); const isO = x => x && typeof x === 'object' && !Array.isArray(x); const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isO(b[k]) && isO(a[k]) ? merge(a[k], b[k]) : b[k]; return o; };
  function docRef(path) {
    return { id: path.split('/').pop(), path, get: async () => snapDoc(path.split('/').pop(), docs.get(path)), set: async d => { docs.set(path, Object.freeze(clone(d))); notify(path); }, update: async d => { const c = docs.get(path); if (!c) throw { code: 'invalid_argument', message: 'missing' }; docs.set(path, Object.freeze(merge(c, clone(d)))); notify(path); }, delete: async () => { docs.delete(path); notify(path); },
      acquire: async o => { const l = leases.get(path); if (l && l.h !== o.holder && l.t > Date.now()) return { acquired: false, expiresAt: new Date(l.t).toISOString() }; const t = Date.now() + Math.max(1000, o.ttlMs || 30000); leases.set(path, { h: o.holder, t }); return { acquired: true, expiresAt: new Date(t).toISOString() }; },
      onSnapshot(next) { const s = { kind: 'doc', path, next }; subs.add(s); setTimeout(() => deliver(s)); return () => subs.delete(s); }, collection: p => colRef(path + '/' + p) };
  }
  const query = (path, q) => ({ where: (f, op, v) => query(path, { ...q, w: [...q.w, [f, op, v]] }), orderBy: (f, dir = 'asc') => query(path, { ...q, o: [f, dir] }), limit: n => query(path, { ...q, l: n }), get: async () => { const ds = runQ({ ...q, path }).map(x => snapDoc(x.id, x.d)); return { docs: ds, size: ds.length, empty: !ds.length }; }, onSnapshot(next) { const s = { kind: 'col', q: { ...q, path }, next }; subs.add(s); setTimeout(() => deliver(s)); return () => subs.delete(s); } });
  const colRef = path => Object.assign(query(path, { w: [], o: null, l: 0 }), { path, doc: id => docRef(path + '/' + (id || rid())) });
  return { doc: docRef, collection: colRef, _docs: docs };
}

/* ---------- where things live ---------- */
const colPath = c => (isLocked(c) ? 'locked/v1/' : 'open/v1/') + c;
const PACK_ROWS = 200, PACK_BYTES = 110000;
/* kinds that grow every day get a document per month, so a busy month never rewrites an old one */
const BY_MONTH = { orders: 'date', moves: 'date', returns: 'date', attendance: 'date', messages: 'at', videos: 'at', expenses: 'date', updates: 'date', invoices: 'date', tickets: 'date', bin: 'requestedAt', lockedbin: 'requestedAt', reviews: 'date', acctx: 'date', bank: 'date' };
const packKey = (c, row) => { const f = BY_MONTH[c]; const v = f && String((row && row[f]) || TODAY()).slice(0, 7); return f ? (/^\d{4}-\d{2}$/.test(v) ? v : monthKey()) : 'all'; };
const PACKS = {};   // col → Map(docId → {p, n, data, rows})
const HOME = {};    // col → { recordId: docId }
COLS.forEach(c => { PACKS[c] = new Map(); HOME[c] = Object.create(null); });
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const same = (a, b) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function unpack(c, sn) {
  const next = new Map(), home = Object.create(null), out = [];
  for (const d of sn.docs) {
    const data = d.data(); if (!data) continue; const old = PACKS[c].get(d.id);
    let pk = old && old.data === data ? old : null;
    if (!pk) { if (data._s) { const rows = []; const src = data.rows || {}; for (const id in src) if (src[id]) rows.push(Object.assign({}, src[id], { id })); pk = { p: data.p || 'all', n: Object.keys(src).length, data, rows }; } else pk = { p: null, n: 1, data, rows: [Object.assign({}, data, { id: d.id })], single: true }; }
    next.set(d.id, pk); for (const r of pk.rows) { if (home[r.id]) continue; home[r.id] = d.id; out.push(r); }
  }
  for (const [id, pk] of PACKS[c]) if (pk.fresh && !next.has(id)) next.set(id, pk);   // created here a moment ago, not echoed back yet
  PACKS[c] = next; HOME[c] = home; S[c] = out;
}

/* ---------- one write at a time per document; edits that arrive meanwhile are joined into the next one ---------- */
const WQ = new Map();
let WRITE_KNOWN = false, pendingWrites = 0;
const deepMerge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? deepMerge(o[k], b[k]) : b[k]; return o; };
async function tryWrite(fn) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { const c = e && e.code; if ((c === 'unavailable' && i < 2) || (c === 'resource_exhausted' && i < 5)) { await sleep((c === 'resource_exhausted' ? 900 * (i + 1) : 400 * (i + 1)) + Math.random() * 400); continue; } throw e; } } }
function queueWrite(path, op, data) {   // op: set | update | delete
  if (!DB) return Promise.reject({ code: 'unavailable' }); let q = WQ.get(path); if (!q) WQ.set(path, q = { busy: false, next: null });
  return new Promise((res, rej) => {
    const n = q.next; if (!n) q.next = { op, data, w: [[res, rej]] };
    else { if (op === 'update' && n.op !== 'delete') n.data = deepMerge(n.data, data); else { n.op = op; n.data = data; } n.w.push([res, rej]); }
    if (!q.busy) drain(path, q);
  });
}
async function drain(path, q) {
  q.busy = true; pendingWrites++; markSaving();
  while (q.next) { const j = q.next; q.next = null; const ref = DB.doc(path); try { await tryWrite(() => j.op === 'set' ? ref.set(j.data) : j.op === 'update' ? ref.update(j.data) : ref.delete()); j.w.forEach(w => w[0]()); }
    catch (e) { let err = e; if (j.op === 'update' && e && e.code === 'invalid_argument' && /^(open|locked)\/v1\//.test(path)) { try { if (await rebuildPack(ref, path, j.data)) err = null; } catch (e2) { err = e2; } } j.w.forEach(w => err ? w[1](err) : w[0]()); } }
  q.busy = false; pendingWrites--; markSaving(); if (q.next) drain(path, q); else WQ.delete(path);
}
/* the document vanished (its last record was deleted elsewhere): write it again from what we know */
async function rebuildPack(ref, path, patch) { const sn = await ref.get(); if (sn.exists) return false; const [, , c, id] = path.split('/'); const pk = PACKS[c] && PACKS[c].get(id); await ref.set(clean(deepMerge({ _s: 1, p: (pk && pk.p) || 'all', rows: (pk && pk.data.rows) || {} }, patch))); return true; }
/* only the fields that differ; a field that went away is set to null */
function rowPatch(a, b) { const out = {}; for (const k in b) { if (k === 'id' || same(a[k], b[k])) continue; if (isObj(a[k]) && isObj(b[k])) { const d = rowPatch(a[k], b[k]); if (Object.keys(d).length) out[k] = d; } else out[k] = b[k] === undefined ? null : b[k]; } for (const k in a) if (k !== 'id' && !(k in b) && a[k] !== null && a[k] !== undefined) out[k] = null; return out; }

const clean = o => JSON.parse(JSON.stringify(o));
const newId = () => rid();
const base = rec => { if (!rec) return {}; const { id, ...rest } = rec; return rest; };

/* [{op:'set'|'patch'|'delete', col, id, data}] → grouped into as few document writes as possible */
async function dbBatch(list, onProg) {
  lockGuard(list);
  const jobs = new Map(); const room = {}; const put = (path, op, data) => { const j = jobs.get(path); if (!j) jobs.set(path, { op, data }); else if (j.op === 'set') j.data = deepMerge(j.data, data); else j.data = deepMerge(j.data, data); };
  for (const x of list) {
    const c = x.col, id = x.id; const cur = byId(c)[id]; const at = HOME[c][id]; const pk = at && PACKS[c].get(at); const path = at && colPath(c) + '/' + at;
    if (x.op === 'delete') { if (!at) continue; if (pk && pk.single) { jobs.set(path, { op: 'delete' }); continue; } put(path, 'update', { rows: { [id]: null } }); continue; }
    const data = clean(x.data || {}); delete data.id;
    if (at && pk && !pk.lost) { if (pk.single) { put(path, 'update', x.op === 'patch' ? data : rowPatch(cur || {}, data)); continue; } const patch = x.op === 'patch' ? data : cur ? rowPatch(cur, data) : data; if (Object.keys(patch).length) put(path, 'update', { rows: { [id]: patch } }); continue; }
    if (x.op === 'patch' && !cur) continue;   // someone deleted it meanwhile
    const p = packKey(c, data), size = JSON.stringify(data).length + 40; const rk = c + '|' + p; let r = room[rk];
    if (!r) { let best = null; for (const [did, k] of PACKS[c]) { if (k.single || k.p !== p || k.n >= PACK_ROWS || k.full) continue; const b = JSON.stringify(k.data).length + (k.extra || 0); if (b < PACK_BYTES && (!best || k.n > best.k.n)) best = { did, k, b }; } r = room[rk] = best ? { did: best.did, n: best.k.n, b: best.b, k: best.k } : null; }
    if (!r || r.n >= PACK_ROWS || r.b + size > PACK_BYTES * 1.25) { const did = p + '-' + rid().slice(0, 6); const k = { p, n: 0, data: { _s: 1, p, rows: {} }, rows: [], fresh: true }; PACKS[c].set(did, k); r = room[rk] = { did, n: 0, b: 60, k }; jobs.set(colPath(c) + '/' + did, { op: 'set', data: { _s: 1, p, rows: {} } }); }
    r.n++; r.b += size; r.k.n = r.n; r.k.extra = (r.k.extra || 0) + size; HOME[c][id] = r.did; put(colPath(c) + '/' + r.did, jobs.has(colPath(c) + '/' + r.did) ? jobs.get(colPath(c) + '/' + r.did).op : 'update', { rows: { [id]: data } });
  }
  let done = 0; const all = [...jobs.entries()]; const run = async ([path, j]) => { try { await queueWrite(path, j.op, j.data); } catch (e) { if (j.op === 'set') { const [, , c, did] = path.split('/'); PACKS[c].delete(did); for (const id in HOME[c]) if (HOME[c][id] === did) delete HOME[c][id]; } throw e; } done++; if (onProg) onProg(done, all.length); };
  let i = 0; const workers = Array.from({ length: Math.min(4, all.length) }, async () => { while (i < all.length) await run(all[i++]); }); await Promise.all(workers); return all.length;
}
/* single writes: 'col/id' for records, or a plain path for settings, members and logs */
function dbWrite(op, path, data) {
  const [c, ...rest] = path.split('/'); if (!COLS.includes(c)) return queueWrite(path, op, data ? clean(data) : data);
  return dbBatch([{ op: op === 'update' ? 'patch' : op, col: c, id: rest.join('/'), data }]);
}

/* ---------- messages when something does not save ---------- */
const ERRMSG = {
  quota_exceeded: 'Storage is full. Go to Settings → Backup & storage and free up space, then try again.',
  invalid_argument: 'You can’t change this. Ask the owner to share the page with you as Contributor, or as Editor for money, pay and settings.',
  resource_exhausted: 'Too many changes at once. Wait a few seconds and try again.',
  revoked: 'Your access to this page changed. Reload to continue.',
  unavailable: 'The database didn’t answer. Check your internet and try again.',
};
function handleErr(e) { console.warn(e); const code = e && e.code; if (code === 'invalid_argument' && !WRITE_KNOWN && MODE === 'live' && !ME.canEdit) { WRITE_OK = false; schedule(); } toast(ERRMSG[code] || (e && e.userMsg) || 'That didn’t save. Try again in a moment.', 'bad'); }

/* ---------- what changed, in words, for History ---------- */
const META = new Set(['minAuto', 'optNames', 'id', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'demo', 'postedThrough', 'pinHash', 'shifts', 'log']);
const FL = { name: 'Name', sku: 'SKU', brandId: 'Brand', productId: 'Product', supplierId: 'Supplier', customerId: 'Customer', sellingPrice: 'Selling price', minMargin: 'Minimum margin', minPrice: 'Never sell below', groupName: 'Product name', groupSku: 'Style code', sizeChart: 'Size chart', groupId: 'Group', opts: 'Size and colour', mrp: 'MRP', packagingCost: 'Packaging', gstRate: 'GST rate', gstRule: 'GST rule', hsn: 'HSN', weight: 'Weight', status: 'Status', qty: 'Quantity', price: 'Price', amount: 'Amount', gst: 'GST', date: 'Date', channel: 'Channel', platform: 'Channel', category: 'Category', variant: 'Variant', openingStock: 'Starting stock', reorderLevel: 'Warn me at', location: 'Shelf', title: 'Title', bullets: 'Bullets', description: 'Description', keywords: 'Keywords', images: 'Pictures', listings: 'Listings', code: 'Code', color: 'Colour', tagline: 'Tagline', managerId: 'Brand lead', budget: 'Budget', spend: 'Spend', revenue: 'Revenue', rating: 'Rating', response: 'Reply', role: 'Role', brands: 'Brands', perms: 'Personal access', assignedTo: 'Assigned to', assignee: 'Assigned to', frequency: 'Repeats', autoPost: 'Posts by itself', active: 'Active', lines: 'Items', no: 'Number', vendor: 'Paid to', note: 'Note', notes: 'Notes', phone: 'Phone', email: 'Email', city: 'City', state: 'State', tags: 'Tags', stockUnit: 'Sold per', buyUnit: 'Bought per', buyQty: 'Units per buy unit', dueDate: 'Due date', customerName: 'Customer', condition: 'Condition', claimStatus: 'Claim', fileBy: 'File by', claimAmount: 'Claimed', recovered: 'Recovered', openingBalance: 'Starting balance', openingDate: 'Starting date', stmtBalance: 'Statement balance', stmtDate: 'Statement date', accountId: 'Account', employeeId: 'Person', designation: 'Job title', dept: 'Department', joinDate: 'Joined', exitDate: 'Last day', docs: 'Joining checklist', offboard: 'Leaving checklist', in: 'In', out: 'Out', paidOn: 'Paid on', payments: 'Payments', shippedOn: 'Shipped on', deliveredOn: 'Delivered on', awb: 'Tracking number', courier: 'Courier', warehouseId: 'Place', settle: 'Settlement', actBy: 'Act by', bundle: 'What is in the set', recipe: 'Materials' };
const label = k => FL[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
function fmtVal(k, v) {
  if (v === null || v === undefined || v === '') return '—'; if (k === 'brandId') return brandName(v); if (k === 'productId') return (prodOf(v) || {}).sku || 'product'; if (k === 'supplierId') return (supOf(v) || {}).name || 'supplier'; if (k === 'customerId') return (custOf(v) || {}).name || 'customer'; if (['assignedTo', 'managerId', 'memberId', 'assignee'].includes(k)) return personName(v); if (k === 'platform' || k === 'channel') return PL(v).name; if (k === 'role') return roleLabel(v); if (k === 'accountId' || k === 'toAccountId') return (acctOf(v) || {}).name || 'account'; if (k === 'employeeId') return (empOf(v) || {}).name || 'person'; if (k === 'warehouseId') return whName(v); if (k === 'status') return ST_LABEL[v] || v;
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'; if (Array.isArray(v)) return v.length + ' item' + (v.length === 1 ? '' : 's'); if (typeof v === 'object') return 'changed'; const s = String(v).replace(/\s+/g, ' '); return s.length > 40 ? s.slice(0, 38) + '…' : s;
}
function diffText(prev, next) {
  if (!prev) return ''; const ch = []; const empty = x => x === undefined || x === null || x === '' || (Array.isArray(x) && !x.length) || (isObj(x) && !Object.keys(x).length);
  for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) { if (META.has(k)) continue; const a = prev[k], b = next[k]; if ((empty(a) && empty(b)) || same(a, b)) continue; ch.push(isObj(a) && isObj(b) ? `${label(k)} changed` : `${label(k)}: ${fmtVal(k, a)} → ${fmtVal(k, b)}`); }
  return ch.slice(0, 8).join('; ') + (ch.length > 8 ? `; +${ch.length - 8} more` : '');
}

/* ---------- save one record: only your own changes are sent ---------- */
let PRACTICE = false;   // on while practice files run, so that “Clear it” finds what they made
const stamp = (prev, demo) => ({ createdAt: (prev && prev.createdAt) || nowISO(), createdBy: (prev && prev.createdBy) || ME.id || null, updatedAt: nowISO(), updatedBy: ME.id || null, ...((prev && prev.demo) || demo || PRACTICE ? { demo: true } : {}) });
async function saveDoc(col, id, body, log) {
  const isNew = !id; id = id || newId(); const cur = byId(col)[id]; const opened = DRW.cfg && DRW.cfg.key === col + '/' + id && DRW.baseRec; const prev = opened || cur;
  const next = clean({ ...body, ...stamp(prev) }); delete next.id;
  if (!prev || !cur) { await dbBatch([{ op: 'set', col, id, data: next }]); if (log) addLog(isNew ? 'create' : 'update', log[0], log[1]); return id; }
  const patch = rowPatch(base(prev), next); delete patch.updatedAt; delete patch.updatedBy; if (!Object.keys(patch).length) return id;
  const d = diffText(base(prev), next); await dbBatch([{ op: 'patch', col, id, data: { ...patch, updatedAt: next.updatedAt, updatedBy: next.updatedBy } }]); if (log) addLog('update', log[0], log[1], d); return id;
}
const patchDoc = (col, id, data) => dbBatch([{ op: 'patch', col, id, data: { ...data, updatedAt: nowISO(), updatedBy: ME.id || null } }]);
/* change part of a settings document without touching what others just changed */
const mergeSetting = (k, data) => S.settings[k] ? queueWrite('settings/' + k, 'update', clean({ ...data, updatedAt: nowISO(), updatedBy: ME.id || null })) : saveSetting(k, data);
const saveSetting = (k, data) => queueWrite('settings/' + k, 'set', clean({ ...data, updatedAt: nowISO(), updatedBy: ME.id || null }));

/* ---------- deletes: straight away for people allowed to, otherwise as a request ---------- */
Object.defineProperty(S, 'deletions', { get() { return memo('dels', () => S.bin.concat(S.lockedbin)); } });
const binOf = col => isLocked(col) ? 'lockedbin' : 'bin';
const pendingDel = () => memo('pendel', () => { const m = {}; S.deletions.forEach(r => { if (r.status === 'pending') m[r.col + '/' + r.docId] = r; }); return m; });
/* records that make no sense without the one being deleted: they go and come back together */
function tiedTo(col, id) {
  const pick = (c, f) => S[c].filter(f).map(r => ({ col: c, id: r.id, data: base(r) })); if (col === 'pos') return pick('moves', m => m.poId === id); if (col === 'orders') return pick('returns', r => r.orderId === id); if (col === 'jobs') return pick('moves', m => m.jobId === id); if (col === 'counts') return pick('moves', m => m.countId === id);
  if (col === 'moves') { const m = byId('moves')[id]; return m && m.transferId ? pick('moves', x => x.transferId === m.transferId && x.id !== id) : []; } return [];
}
async function removeWithTies(r) { const ties = tiedTo(r.col, r.docId); await dbBatch([...ties.map(t => ({ op: 'delete', col: t.col, id: t.id })), { op: 'delete', col: r.col, id: r.docId }]); }
async function deleteRecord(col, id, mod, lbl, reason) {
  const rec = byId(col)[id]; if (!rec) return false; const direct = allow('approveDelete');
  if (!direct && pendingDel()[col + '/' + id]) { toast('A request to delete this is already waiting.'); return false; }
  const req = clean({ col, docId: id, module: mod, label: lbl, snapshot: base(rec), also: direct ? tiedTo(col, id) : [], reason: reason || '', requestedBy: ME.id, requestedAt: nowISO(), status: direct ? 'approved' : 'pending', ...(direct ? { direct: true, decidedBy: ME.id, decidedAt: nowISO() } : {}) });
  await dbBatch([{ op: 'set', col: binOf(col), id: newId(), data: req }]);   // the copy is safe before the record goes
  if (direct) { await removeWithTies(req); addLog('delete', mod, lbl, reason ? 'Reason: ' + reason : 'Moved to the bin'); return 'deleted'; }
  addLog('request', mod, 'Asked to delete ' + lbl, reason ? 'Reason: ' + reason : ''); return 'requested';
}
async function decideDeletion(reqId, approve) {
  const r = S.deletions.find(x => x.id === reqId); if (!r || r.status !== 'pending' || !allow('approveDelete')) return; const live = byId(r.col)[r.docId];
  await patchDoc(binOf(r.col), reqId, { status: approve ? 'approved' : 'rejected', decidedBy: ME.id, decidedAt: nowISO(), ...(approve && live ? { snapshot: base(live), also: tiedTo(r.col, r.docId) } : {}) }); if (approve && live) await removeWithTies(r);
  addLog(approve ? 'approve' : 'reject', r.module, `${approve ? 'Approved' : 'Rejected'} deleting ${r.label}`, `Asked by ${personName(r.requestedBy)}${r.reason ? ' · ' + r.reason : ''}`); toast(approve ? 'Deleted. It’s in the bin if you need it back.' : 'Request rejected. The record stays.');
}
async function restoreDeletion(reqId) {
  const r = S.deletions.find(x => x.id === reqId); if (!r || r.status !== 'approved' || !allow('approveDelete')) return;
  const back = [{ col: r.col, id: r.docId, data: r.snapshot }, ...(r.also || [])].filter(x => !byId(x.col)[x.id]); await dbBatch(back.map(x => ({ op: 'set', col: x.col, id: x.id, data: { ...x.data, updatedAt: nowISO(), updatedBy: ME.id } })));
  await patchDoc(binOf(r.col), reqId, { status: 'restored', restoredBy: ME.id, restoredAt: nowISO() }); addLog('restore', r.module, 'Restored ' + r.label, back.length > 1 ? `with ${back.length - 1} linked entries` : ''); toast('Restored');
}

/* ---------- history: each person writes only their own diary, one document a day ---------- */
let logBuf = [], logT = null; const MYLOG = { key: '', n: 0, ready: false };
function addLog(a, m, s, d) { if (!ME.id || !DB) return; const e = { t: nowISO(), u: ME.id, a, m, s: String(s || '').slice(0, 200) }; if (d) e.d = String(d).slice(0, 500); logBuf.push(e); LOGS.mine.push(e); clearTimeout(logT); logT = setTimeout(flushLog, 900); }
async function flushLog() {
  if (!logBuf.length || !DB || !ME.id) return; const take = logBuf.splice(0); const day = TODAY(); const col = 'logs/' + ME.id + '/days/';
  try {
    if (!MYLOG.key.startsWith(day)) { let n = 1; for (; n < 40; n++) { const sn = await DB.doc(col + day + '~' + n).get(); const cnt = sn.exists ? Object.keys((sn.data() || {}).e || {}).length : 0; if (!sn.exists || cnt < 500) { Object.assign(MYLOG, { key: day + '~' + n, n: cnt, ready: sn.exists }); break; } } }
    if (MYLOG.n >= 500) { const k = +MYLOG.key.split('~')[1] + 1; Object.assign(MYLOG, { key: day + '~' + k, n: 0, ready: false }); }
    const e = Object.fromEntries(take.map(x => [x.t.replace(/[^0-9]/g, '') + rid().slice(0, 4), x])); MYLOG.n += take.length; const path = col + MYLOG.key;
    if (MYLOG.ready) await queueWrite(path, 'update', { e }); else { MYLOG.ready = true; await queueWrite(path, 'set', { date: day, uid: ME.id, e }); }
  } catch (err) { console.warn('history write failed', err); }
}
/* the diaries are read only when somebody opens History */
const LOGS = { mine: [], all: [], at: 0, busy: false, from: '' };
const RETENTION = [['quarter', 'This quarter only', 1], ['two', 'This and last quarter', 2], ['year', 'Last four quarters', 4]];
const keepQuarters = () => (RETENTION.find(r => r[0] === audit().retention) || RETENTION[2])[2];
const logCutoff = () => addMonths(qStart(TODAY()), -3 * (keepQuarters() - 1));
const nextClear = () => addMonths(qStart(TODAY()), 3);
async function loadLogs(from) {
  if (!DB || LOGS.busy) return; LOGS.busy = true; schedule(); await flushLog(); const ids = new Set([ME.id, ...S.members.map(m => m.id), ...Object.keys(accessPeople())].filter(Boolean)); const out = [];
  await Promise.all([...ids].map(async id => { try { const sn = await DB.collection('logs/' + id + '/days').where('date', '>=', from).limit(400).get(); for (const d of sn.docs) { const x = d.data(); for (const e of (x.e ? Object.values(x.e) : x.entries || [])) if (e && e.t) out.push(e); } } catch (e) { console.warn('history', e); } }));
  LOGS.all = out.sort((a, b) => a.t < b.t ? 1 : -1); LOGS.from = from; LOGS.at = Date.now(); LOGS.mine = []; LOGS.busy = false; bump();
}
const allLogs = () => LOGS.mine.slice().reverse().concat(LOGS.all);
let purged = false;
async function purgeOld() {   // once per visit: old diary pages and emptied bins
  if (purged || !ME.id || MODE !== 'live' || !WRITE_OK) return; purged = true; const cut = logCutoff();
  try { const sn = await DB.collection('logs/' + ME.id + '/days').where('date', '<', cut).limit(200).get(); for (const d of sn.docs) await queueWrite('logs/' + ME.id + '/days/' + d.id, 'delete'); } catch (e) { console.warn('history clean-up', e); }
  for (const c of COLS) { if (isLocked(c) && !lockedOK()) continue; for (const [id, pk] of PACKS[c]) if (!pk.single && !pk.fresh && !pk.rows.length && pk.n > 0 && (pk.p !== 'all' ? pk.p < monthKey() : pk.n > 40)) { try { await queueWrite(colPath(c) + '/' + id, 'delete'); } catch (e) { } } }   // packs with nothing left in them
  if (allow('approveDelete')) { const old = S.deletions.filter(r => r.status !== 'pending' && String(r.decidedAt || r.restoredAt || r.requestedAt || '').slice(0, 10) < cut); if (old.length) { try { await dbBatch(old.map(r => ({ op: 'delete', col: binOf(r.col), id: r.id }))); addLog('purge', 'logs', `Emptied ${old.length} old item${old.length === 1 ? '' : 's'} from the bin`); } catch (e) { } } }
}
/* running numbers that must never repeat (invoices): a short lock, then a fresh look, then the write.
   The platform has no unlock, so when the work is done the lock is renewed for one second only */
const TAB = rid(), LOCAL_LOCK = {};
function withLock(name, fn) {
  const run = async () => {
    const ref = DB.doc('open/v1/locks/' + name), holder = (ME.id || 'x') + ':' + TAB;
    for (let i = 0; i < 16; i++) {
      let r; try { r = await ref.acquire({ holder, ttlMs: 8000 }); } catch (e) { if (e && e.code === 'resource_exhausted' && i < 6) { await sleep(900 + i * 500); continue; } r = { acquired: true }; }
      if (r.acquired) { try { return await fn(); } finally { ref.acquire({ holder, ttlMs: 1000 }).catch(() => {}); } }
      const left = r.expiresAt ? Date.parse(r.expiresAt) - Date.now() : 600; await sleep(clamp(left, 250, 1200) + Math.random() * 300);
    }
    throw { userMsg: 'Someone else is doing the same thing right now. Try again in a few seconds.' };
  };
  const p = (LOCAL_LOCK[name] || Promise.resolve()).catch(() => {}).then(run); LOCAL_LOCK[name] = p; return p;   // two clicks in one tab wait for each other
}
/* the records as the database has them this second, not as the last update told us */
async function freshRows(c) { try { const sn = await DB.collection(colPath(c)).get(); const out = []; for (const d of sn.docs) { const x = d.data(); if (!x) continue; if (x._s) { for (const id in (x.rows || {})) if (x.rows[id]) out.push({ ...x.rows[id], id }); } else out.push({ ...x, id: d.id }); } const seen = new Set(out.map(r => r.id)); return out.concat(S[c].filter(r => !seen.has(r.id))); } catch (e) { return S[c]; } }

/* ---------- live updates ---------- */
const subFns = {};
function subscribeAll() {
  const on = (key, mk, apply) => { subFns[key] = () => mk().onSnapshot(sn => { apply(sn); S.loaded[key] = true; if (!sn.metadata || !sn.metadata.fromCache) S.ready[key] = true; bump(); afterSnapshot(key); }, err => subErr(key, err)); subFns[key](); };
  on('settings', () => DB.collection('settings'), sn => { const m = {}; sn.docs.forEach(d => { m[d.id] = d.data(); }); SETTINGS_KEYS.forEach(k => { S.settings[k] = m[k] || null; }); });
  on('members', () => DB.collection('members'), sn => { S.members = sn.docs.map(d => Object.assign({}, d.data(), { id: d.id })); });
  for (const c of COLS) { if (isLocked(c) && !lockedOK()) { S.loaded[c] = S.ready[c] = true; continue; } on(c, () => DB.collection(colPath(c)), sn => { const before = (c === 'messages' || c === 'tasks') && S.ready[c] ? new Set(S[c].map(x => x.id)) : null; unpack(c, sn); if (before) setTimeout(() => (c === 'messages' ? chatIncoming : tasksIncoming)(before), 0); }); }
}
const SUBS = ['settings', 'members', ...COLS];
const allReady = () => SUBS.every(k => S.ready[k]);
function subErr(key, err) { console.warn('subscription', key, err); const c = err && err.code; if (c === 'unavailable') { setTimeout(() => subFns[key] && subFns[key](), 2500 + Math.random() * 2500); return; } if (c === 'revoked') { WRITE_OK = false; toast(ERRMSG.revoked, 'bad'); } S.loaded[key] = S.ready[key] = true; schedule(); }
/* how full the database is (inside Claude the limit is 100 MB and 25,000 documents; on the own server the page itself gets slow long before the disk is full) */
function storageUse() { return memo('storage', () => { let bytes = 0, docs = 0, rows = 0; const by = {}; for (const c of COLS) { let b = 0; for (const pk of PACKS[c].values()) { b += JSON.stringify(pk.data).length; docs++; } by[c] = { bytes: b, rows: S[c].length }; bytes += b; rows += S[c].length; } return { bytes, docs, rows, by, pct: HOSTED ? bytes / 300e6 : Math.max(bytes / 100e6, docs / 25000) }; }); }
