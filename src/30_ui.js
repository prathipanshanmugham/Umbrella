/* =====================================================================
   Screen parts: pills, tables, charts, the side form, exports
   ===================================================================== */
/* ---------- components ---------- */
const pill = (t, tone = 't-neu', nd) => `<span class="pill ${tone}${nd ? ' nd' : ''}">${esc(t)}</span>`;
function deltaHTML(d, inv) { if (d === undefined) return ''; if (d === null) return '<span class="delta flat">new</span>'; if (d && typeof d === 'object') return `<span class="delta ${d.same ? 'flat' : d.up !== !!inv ? 'up' : 'down'}" title="The period before: ${esc(inr(d.was))}">${d.same ? '' : d.up ? '▲' : '▼'} from ${esc(inrS(d.was))}</span>`; if (!Number.isFinite(d)) return '<span class="delta flat">new</span>'; const up = d > 0.0005, down = d < -0.0005; const good = inv ? down : up; const cls = !up && !down ? 'flat' : good ? 'up' : 'down'; return `<span class="delta ${cls}" title="Change vs the previous period of the same length">${up ? '▲' : down ? '▼' : ''}${d >= 4 ? (d + 1).toFixed(0) + '×' : (Math.abs(d) * 100).toFixed(Math.abs(d) < 0.1 ? 1 : 0) + '%'}</span>`; }
function kpis(items, cls = '') { return `<section class="kpis ${cls}">${items.map(k => `<div class="kpi"><div class="l" title="${esc(k.l)}">${esc(k.l)}</div><div class="v${k.tone ? ' ' + k.tone : ''}" title="${esc(k.title || '')}">${k.v}</div><div class="s">${deltaHTML(k.d, k.inv)}${k.s ? `<span>${k.s}</span>` : ''}</div></div>`).join('')}</section>`; }
/* the calculator that belongs to a page */
const PAGE_CALC = { marketing: 'ads', offers: 'discount', recurring: 'emi', payroll: 'salary', gst: 'gst', plan: 'stock', making: 'make', pnl: 'even', returns: 'returns', custom: 'cut', payouts: 'payout', pos: 'import', launches: 'price', fees: 'check', d2c: 'ltv', suppliers: 'import', assets: 'emi' };
const pageCalc = () => PAGE_CALC[ui.view] && canPage('calculator') ? PAGE_CALC[ui.view] : '';
/* page heading: title, one line saying what the page is for, the main button, then the brand / date filters if this page uses them */
const ph = (title, sub, acts = '') => { const pg = PAGE[ui.view] || {}; const h = HELP[ui.view]; return `<div class="ph${sub ? '' : ' hinted'}"><div class="ph-t"><h1>${esc(title)}</h1>${sub || pg.hint ? `<p>${sub || esc(pg.hint)}${h ? ` <button class="hq" data-act="help">How this works</button>` : ''}${pageCalc() ? ` <button class="hq" data-act="calc:${pageCalc()}">${esc(CALC[pageCalc()].l)}</button>` : ''}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>${filtersHTML()}`; };
const btn = (lbl, act, o = {}) => `<button class="btn${o.pri ? ' pri' : ''}${o.sm ? ' sm' : ''}${o.ghost ? ' ghost' : ''}${o.cls ? ' ' + o.cls : ''}" data-act="${act}"${o.dis ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}>${o.i ? icon(o.i) : ''}${esc(lbl)}</button>`;
const exportBtn = (act, lbl = 'Download', o = {}) => allow('export') ? btn(lbl, act, { i: 'dl', ...o }) : '';
const panel = (title, body, o = {}) => `<section class="panel"${o.id ? ` id="${o.id}"` : ''}>${title ? `<div class="panel-h"><h2 class="sec">${esc(title)}</h2>${o.right || (o.sub ? `<span class="sub">${o.sub}</span>` : '')}</div>` : ''}<div class="panel-b${o.flush ? ' flush' : ''}">${body}</div></section>`;
const empty = (title, body, action = '') => `<div class="empty"><h3>${esc(title)}</h3><p>${body}</p>${action}</div>`;
const tabsHTML = (group, items, active) => `<div class="tabs" role="tablist">${items.map(([k, l, n]) => `<button class="tab" role="tab" aria-selected="${k === active}" data-act="tab:${group}:${k}">${esc(l)}${n !== undefined && n !== '' ? ` <span class="muted">${n}</span>` : ''}</button>`).join('')}</div>`;
const chipsHTML = (group, items, active) => `<div class="chips" role="group">${items.map(([k, l, n]) => `<button class="chip" aria-pressed="${k === active}" data-act="filt:${group}:${k}">${esc(l)}${n !== undefined ? ` <span class="ct">${n}</span>` : ''}</button>`).join('')}</div>`;
const searchHTML = (key, phr) => `<div class="search">${icon('search')}<label class="sr" for="q-${key}">Search</label><input class="inp" id="q-${key}" data-in="q" data-key="${key}" value="${esc(ui.q[key] || '')}" placeholder="${esc(phr)}" autocomplete="off"></div>`;
const matchQ = (key, ...fields) => { const q = (ui.q[key] || '').trim().toLowerCase(); if (!q) return true; return fields.some(f => String(f ?? '').toLowerCase().includes(q)); };
const tabOf = (g, d) => ui.tab[g] || d;
const filtOf = (g, d) => ui.filt[g] || d;
const meter = (f, tone = '') => `<div class="meter ${tone}"><i style="width:${clamp(f * 100, 0, 100).toFixed(1)}%"></i></div>`;
const stars = n => { n = clamp(Math.round(N(n)), 0, 5); return `<span class="stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`; };
const brandTile = (b, lg) => `<span class="tile${lg ? ' lg' : ''}" style="--bc:var(--${(b && b.color) || 'c8'})">${esc(((b && b.code) || '—').slice(0, 4))}</span>`;
const prodTile = p => { const b = brandOf(p.brandId), u = picOf(p); return `<span class="tile" style="--bc:var(--${(b && b.color) || 'c8'})">${esc(((b && b.code) || 'SKU').slice(0, 3))}${u ? `<img class="pict" src="${esc(u)}" alt="" loading="lazy">` : ''}</span>`; };
const prodCell = p => p ? `<div class="cell-main">${prodTile(p)}<div><b>${esc(p.name)}</b><small class="mono">${esc(p.sku || '')}${showsVariant(p) ? ' · ' + esc(p.variant) : ''}</small></div></div>` : '<span class="muted">Deleted product</span>';
const platPill = key => { const p = PL(key); return `<span class="pill nd" style="background:var(--sunken);color:var(--ink-2)"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:var(--${p.color || 'c8'})"></span>${esc(p.name)}</span>`; };
const delPill = (col, id) => pendingDel()[col + '/' + id] ? ' ' + pill('Delete requested', 't-warn', 1) : '';
function table(id, cols, rows, o = {}) {
  cols = cols.filter(c => !c.cost || allow('costs')); const firstK = (cols.find(c => c.main) || cols[0]).k; let seen = 0; const mob = Object.fromEntries(cols.map(c => [c.k, c.k === firstK ? 'm0' : !c.l ? 'ma' : c.mob === false || (++seen > (o.mob || 5) && !c.mob) ? 'mx' : 'm1']));
  if (o.sel) { const key = o.sel.key, idOf = o.sel.idOf; const set = selSet(key); cols = [{ k: '__sel', l: '', nosort: 1, cls: 'selc', render: r => `<input type="checkbox" class="selbox" data-ch="selone" data-key="${esc(key)}" value="${esc(idOf(r))}" aria-label="Select"${set.has(idOf(r)) ? ' checked' : ''}>` }, ...cols]; }
  if (!rows.length) return o.empty || `<div class="empty"><p>Nothing matches these filters.</p></div>`;
  const st = ui.sort[id] || o.sort || null; let data = rows.slice();
  if (st) { const c = cols.find(c => c.k === st.k); if (c) { const f = c.sort || (r => r[c.k]); data.sort((a, b) => { const x = f(a), y = f(b); return ((x ?? '') > (y ?? '') ? 1 : (x ?? '') < (y ?? '') ? -1 : 0) * (st.dir === 'desc' ? -1 : 1); }); } }
  const lim = o.limit && !ui.q[id + ':all'] ? o.limit : 0; const shown = lim ? data.slice(0, lim) : data;
  const th = cols.map(c => { const on = st && st.k === c.k; const arrow = on ? (st.dir === 'asc' ? ' ↑' : ' ↓') : ''; const inner = c.k === '__sel' ? `<input type="checkbox" class="selbox" data-ch="selall" data-key="${esc(o.sel.key)}" aria-label="Select all shown"${shown.length && shown.every(r => selSet(o.sel.key).has(o.sel.idOf(r))) ? ' checked' : ''}>` : c.nosort ? esc(c.l) : `<button data-act="sort:${id}:${c.k}:${c.num ? 1 : 0}">${esc(c.l)}${arrow}</button>`; return `<th class="${c.num ? 'num' : ''}${mob[c.k] === 'mx' ? ' mx' : ''}${c.cls ? ' ' + c.cls : ''}"${on ? ` aria-sort="${st.dir === 'asc' ? 'ascending' : 'descending'}"` : ''}>${inner}</th>`; }).join('');
  if (o.sel) SEL_SHOWN[o.sel.key] = shown.map(o.sel.idOf);
  const blank = h => /^\s*(<span class="muted">)?\s*(—|–|-|0|nowhere)?\s*(<\/span>)?\s*$/.test(h); const withKids = o.kids ? shown.flatMap(r => [r, ...(o.kids(r) || [])]) : shown; const body = withKids.map(r => { const a = o.open && o.open(r); const cl = (a ? 'click' : '') + (r.kid ? ' kidr' : ''); return `<tr${cl ? ` class="${cl.trim()}"` : ''}${a ? ` data-act="${a}" tabindex="0"` : ''}>${cols.map(c => { const h = String(c.render ? c.render(r) : esc(r[c.k] ?? '')); return `<td class="${c.num ? 'num ' : ''}${mob[c.k] || 'msel'}${c.cls ? ' ' + c.cls : ''}${mob[c.k] === 'm1' && blank(h) ? ' mz' : ''}" data-l="${esc(c.l || '')}"${c.k === '__sel' ? ' data-stop="1"' : ''}>${h}</td>`; }).join('')}</tr>`; }).join('');
  const foot = o.foot ? `<tfoot><tr>${cols.map(c => `<td class="${c.num ? 'num ' : ''}${mob[c.k] || 'msel'}" data-l="${esc(c.l || '')}">${o.foot[c.k] ?? ''}</td>`).join('')}</tr></tfoot>` : '';
  const more = lim && data.length > lim ? `<div style="padding:10px 12px;border-top:1px solid var(--line-2)"><button class="btn sm ghost" data-act="showall:${id}">Show all ${data.length}</button></div>` : '';
  if (lim && data.length > lim) TBL[id] = { cols, data }; else delete TBL[id];
  return `<div class="tw${o.tight ? ' tight' : o.wide ? ' wide' : ' cards'}" id="tbl-${esc(id)}"><table class="t"><thead><tr>${th}</tr></thead><tbody>${body}</tbody>${foot}</table></div>${more}`;
}
const SEL_SHOWN = {};
function selSet(key) { if (!(ui.sel[key] instanceof Set)) ui.sel[key] = new Set(); return ui.sel[key]; }
function bulkBar(key, actions, lbl = 'selected') { const n = selSet(key).size; if (!n) return ''; return `<div class="bulkbar"><b>${num(n)} ${esc(lbl)}</b>${actions.map(([l, a, o]) => btn(l, a, { sm: true, ...(o || {}) })).join('')}<span class="sp"></span>${btn('Clear', 'selclear:' + key, { sm: true, ghost: true })}</div>`; }
function hbars(items, fmt = inrS) {
  if (!items.length) return '<p class="muted" style="margin:0">Nothing to show yet.</p>';
  const max = Math.max(...items.map(i => Math.abs(N(i.v))), 1); const total = sum(items, i => Math.max(0, N(i.v)));
  return `<div class="hb">${items.map(i => `<div class="hb-r" style="--bc:var(--${i.c || 'c1'})"><span class="lab" title="${esc(i.l)}"><i class="sw"></i>${esc(i.l)}</span><span class="bar"><i style="width:${(Math.max(0, N(i.v)) / max * 100).toFixed(1)}%"></i></span><span class="val">${fmt(i.v)}${i.noShare ? '' : `<small>${total ? pct(Math.max(0, N(i.v)) / total, 0) : ''}</small>`}</span></div>`).join('')}</div>`;
}
function niceStep(v) { if (!(v > 0)) return 1; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function trendChart(months, showProfit = true) {
  const W = 640, H = 236, L = 58, R = 10, T = 12, B = 28;
  const vals = months.flatMap(m => showProfit ? [m.rev, m.profit] : [m.rev]); let mx = Math.max(0, ...vals), mn = Math.min(0, ...vals);
  const step = niceStep((mx - mn) / 4 || 1); mx = Math.ceil(mx / step) * step || step; mn = Math.floor(mn / step) * step;
  const y = v => T + (mx - v) / (mx - mn) * (H - T - B); const bw = (W - L - R) / months.length;
  let g = '';
  for (let v = mn; v <= mx + step / 1000; v += step) g += `<line class="${Math.abs(v) < step / 1000 ? 'zl' : 'gl'}" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${esc(inrS(v))}</text>`;
  const bars = months.map((m, i) => { const x = L + i * bw + bw * .2, w = bw * .6, y0 = y(0), y1 = y(Math.max(0, m.rev)); return `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0, y0 - y1).toFixed(1)}" rx="3" style="fill:var(--c1);opacity:${i === months.length - 1 ? 1 : .72}"><title>${esc(monthLabel(m.k))}: ${esc(inr(m.rev))} sales</title></rect><text class="ax" x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(monthLabel(m.k))}${i === months.length - 1 ? ' *' : ''}</text>`; }).join('');
  const pts = months.map((m, i) => [L + i * bw + bw / 2, y(m.profit)]);
  const line = !showProfit ? '' : `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" style="stroke:var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>` + pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.5}" style="fill:var(--accent);stroke:var(--surface)" stroke-width="2"><title>${esc(monthLabel(months[i].k))}: ${esc(inr(months[i].profit))} profit</title></circle>`).join('');
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Net revenue by month${showProfit ? ' with net profit line' : ''}">${g}${bars}${line}</svg></div><div class="legend" style="margin-top:8px"><span style="--bc:var(--c1)"><i></i>Sales without GST</span>${showProfit ? '<span style="--bc:var(--accent)"><i></i>Profit after all costs</span>' : ''}<span class="muted">* month so far</span></div>`;
}

/* ---------- drawer & forms ---------- */
const DRW = { cfg: null, tab: 0, confirm: false, busy: false, lastFocus: null, baseRec: null, start: '' };
function openDrawer(cfg) {
  if (DRW.nextHot && !cfg.hot) cfg.hot = DRW.nextHot;
  cfg.key = cfg.delKey || cfg.key || ''; { const [c, i] = cfg.key.split('/'); DRW.baseRec = (COLS.includes(c) && byId(c)[i]) || null; }
  DRW.cfg = cfg; DRW.tab = cfg.tab || 0; DRW.confirm = false; DRW.busy = false; DRW.lastFocus = document.activeElement;
  const d = $('#dr'); d.className = 'dr' + (cfg.wide ? ' wide' : ''); d.innerHTML = ''; d.innerHTML = drawerHTML(); d.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('open')));
  setTimeout(() => { if (DRW.cfg !== cfg) return; const h = $('#drTitle'); const f = cfg.noFocus || TOUCH() ? null : $('.dr-b .drp:not([hidden]) .inp:not([disabled])', d); if (f && !(f.dataset.focus === 'pick' && f.value)) f.focus(); else if (h && !d.contains(document.activeElement)) h.focus({ preventScroll: true }); }, 80);   // on a phone the keyboard would cover the form
  if (cfg.onOpen) cfg.onOpen(d); DRW.start = formPrint(); document.body.classList.add('dr-on');
}
/* a picture of the form, to notice unsaved typing */
function formPrint() { const f = $('#drForm'); return f ? $$('[name]', f).map(e => e.name + '=' + (/checkbox|radio/.test(e.type) ? e.checked : e.value)).join('&') : ''; }
const formDirty = () => !!DRW.cfg && !!DRW.cfg.onSave && !DRW.cfg.readOnly && !DRW.cfg.rec && !DRW.busy && DRW.start !== formPrint();
/* the form drawn again after a tap: same scroll, same open folds, same box in focus */
function redrawDrawer() { if (!DRW.cfg) return; const d = $('#dr'), b0 = $('.dr-b', d), top = b0 ? b0.scrollTop : 0, act = d.contains(document.activeElement) ? document.activeElement.id : '', folds = $$('.moref', d).map(x => x.open); d.innerHTML = drawerHTML(); d.classList.add('open'); const now = $$('.moref', d); if (now.length === folds.length) now.forEach((x, i) => { if (folds[i]) x.open = true; }); if (DRW.cfg.onOpen) DRW.cfg.onOpen(d); const b = $('.dr-b', d); if (b) b.scrollTop = top; const e = act && document.getElementById(act); if (e && !e.disabled) e.focus({ preventScroll: true }); }
function drawerHTML() {
  const c = DRW.cfg; const tabs = c.tabs || [{ l: '', html: c.html }];
  return `<div class="scrim" data-act="drclose"></div><div class="panelx">
  <div class="dr-h"><div class="grow"><h2 id="drTitle" tabindex="-1">${esc(c.title)}</h2>${c.sub ? `<p>${c.sub}</p>` : ''}</div><button type="button" class="btn icon ghost" data-act="drclose" aria-label="Close">${icon('x')}</button></div>
  ${tabs.length > 1 ? `<div class="tabs" role="tablist">${tabs.map((t, i) => `<button type="button" class="tab" role="tab" aria-selected="${i === DRW.tab}" data-act="drtab:${i}">${esc(t.l)}</button>`).join('')}</div>` : ''}
  <form class="dr-b" id="drForm" novalidate><button type="submit" hidden></button>${typeof c.top === 'function' ? c.top() : (c.top || '')}${tabs.map((t, i) => `<div class="drp" data-tab="${i}"${i === DRW.tab ? '' : ' hidden'}>${typeof t.html === 'function' ? t.html() : t.html}</div>`).join('')}</form>
  <div class="dr-f" id="drFoot">${footHTML()}</div></div>`;
}
function chatFootBtn(cfg) { const h = cfg && cfg.hot && cfg.hot.act; const m = h && /^open:(order|po|product|job|ticket):([^:]+)/.exec(h); return m && canView('chat') && canEdit('chat') ? btn('Discuss in chat', 'chatabout:' + m[1] + ':' + m[2], { ghost: true, sm: true, i: 'chat' }) : ''; }
function footHTML() {
  const c = DRW.cfg; const ro = c.readOnly; const direct = c.directDelete || allow('approveDelete');
  if (DRW.leaving) return `<div class="confirm"><span><b>Close without saving?</b> What you typed will be lost.</span><button type="button" class="btn sm" data-act="drstay">Keep editing</button><button type="button" class="btn sm danger solid" data-act="drleave">Discard</button></div>`;
  if (DRW.confirm) return direct
    ? `<div class="confirm"><span>${esc(c.confirmText || 'Delete this? It goes to the bin (Settings → Approvals & bin), where you can bring it back.')}</span><button type="button" class="btn sm" data-act="drnoconfirm">Keep it</button><button type="button" class="btn sm danger solid" data-act="drdelete">Delete</button></div>`
    : `<div class="confirm"><span>Someone who can approve deletions will look at this first.</span><label class="sr" for="delReason">Reason</label><input class="inp" id="delReason" placeholder="Reason (helps the approver)" maxlength="160"><button type="button" class="btn sm" data-act="drnoconfirm">Cancel</button><button type="button" class="btn sm danger solid" data-act="drdelete">Send request</button></div>`;
  const pend = c.delKey && pendingDel()[c.delKey];
  const side = (c.onDelete && !ro ? (pend ? pill('Delete requested · waiting for approval', 't-warn', 1) : `<button type="button" class="btn ghost danger" data-act="drconfirm">${direct ? 'Delete' : 'Request delete'}</button>`) : '') + (c.footExtra || '') + chatFootBtn(c);
  return `${side ? `<div class="dr-x">${side}</div>` : ''}<span class="sp"></span><button type="button" class="btn" data-act="drclose">${c.onSave && !ro ? 'Cancel' : 'Close'}</button>${c.onSave && !ro ? `<button type="button" class="btn pri" id="drSaveBtn" data-act="drsave">${esc(c.saveLabel || 'Save')}</button>` : ''}`;
}
function closeDrawer() { if (REC.stream || REC.state !== 'idle') recTeardown(); const d = $('#dr'); d.classList.remove('open'); document.body.classList.remove('dr-on'); DRW.cfg = null; DRW.baseRec = null; DRW.leaving = false; setTimeout(() => { if (!DRW.cfg) { d.hidden = true; d.innerHTML = ''; } }, 220); try { DRW.lastFocus && DRW.lastFocus.focus && DRW.lastFocus.focus({ preventScroll: true }); } catch (e) { } }
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, p, v) { const ks = p.split('.'); let c = o; ks.slice(0, -1).forEach(k => { c[k] = c[k] && typeof c[k] === 'object' ? c[k] : {}; c = c[k]; }); c[ks[ks.length - 1]] = v; }
function fld(f, v) {
  const id = 'fi_' + f.n.replace(/[^a-z0-9]/gi, '_'); let val = (v === undefined || v === null) ? (f.d ?? '') : v; if (f.t === 'money' && typeof val === 'number' && !f.exact) val = r2(val);
  const dis = (f.ro || (DRW.cfg && DRW.cfg.readOnly)) ? ' disabled' : ''; const req = f.req ? ' data-req="1"' : ''; const t = f.t || 'text';
  let input; const qa = f.add && canEdit(f.add[1]) ? `<button type="button" class="addx" data-act="quickadd:${f.add[0]}:${f.n}">+ New</button>` : '';
  if (t === 'select') { const opts = (typeof f.o === 'function' ? f.o() : f.o) || []; input = `<select class="inp" id="${id}" name="${f.n}" data-t="${f.num ? 'num' : 'str'}"${req}${dis}${f.ch ? ` data-ch="${f.ch}"` : ''}>${f.blank !== undefined ? `<option value="">${esc(f.blank)}</option>` : ''}${opts.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}"${String(ov) === String(val) ? ' selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`; }
  else if (t === 'textarea') input = `<textarea class="inp" id="${id}" name="${f.n}" data-t="str" rows="${f.rows || 4}" placeholder="${esc(f.ph || '')}"${req}${dis}>${esc(val)}</textarea>`;
  else if (t === 'check') input = `<label class="chk"><input type="checkbox" id="${id}" name="${f.n}" data-t="check"${val === true ? ' checked' : ''}${dis}${f.ch ? ` data-ch="${f.ch}"` : ''}> ${esc(f.cl || '')}</label>`;
  else if (t === 'multi') { const opts = (typeof f.o === 'function' ? f.o() : f.o) || []; const arr = Array.isArray(val) ? val : []; input = `<div class="checks" id="${id}">${opts.length ? opts.map(([ov, ol]) => `<label class="chk"><input type="checkbox" name="${f.n}" data-t="multi" value="${esc(ov)}"${arr.includes(ov) ? ' checked' : ''}${dis}${f.ch ? ` data-ch="${f.ch}"` : ''}> ${esc(ol)}</label>`).join('') : `<span class="muted">${esc(f.none || 'Nothing to choose yet')}</span>`}</div>`; }
  else if (t === 'color') input = `<input class="inp colin" type="color" id="${id}" name="${f.n}" data-t="str" value="${/^#[0-9a-f]{6}$/i.test(val || '') ? esc(val) : f.d || '#2b2422'}"${f.live ? ` data-in="${f.live}"` : ''}${dis}>`;
  else if (t === 'swatch') input = `<div class="swatches" id="${id}">${SWATCHES.map(s => `<label style="--bc:var(--${s})"><input type="radio" name="${f.n}" data-t="str" value="${s}"${s === (val || 'c1') ? ' checked' : ''}${dis} aria-label="Colour ${s.slice(1)}"><i></i></label>`).join('')}</div>`;
  else if (t === 'money' || t === 'pct' || t === 'number') { const pre = t === 'money' ? '₹' : (f.pre || ''); const suf = t === 'pct' ? '%' : (f.suf || ''); input = `<div class="affix${pre ? ' hp' : ''}${suf ? ' hs' : ''}">${pre ? `<span class="pre">${pre}</span>` : ''}<input class="inp tnum" type="number" inputmode="decimal" id="${id}" name="${f.n}" data-t="num" value="${esc(val)}" step="${f.step || 'any'}"${f.min !== undefined ? ` min="${f.min}"` : ''} placeholder="${esc(f.ph || '')}"${req}${dis}${f.live ? ` data-in="${f.live}"` : ''}>${suf ? `<span class="suf">${suf}</span>` : ''}</div>`; }
  else input = `<input class="inp${f.mono ? ' mono' : ''}" type="${['date', 'email', 'tel', 'password'].includes(t) ? t : 'text'}" id="${id}" name="${f.n}" data-t="str" value="${esc(val)}" placeholder="${esc(f.ph || '')}"${f.max ? ` maxlength="${f.max}"` : ''}${req}${dis} autocomplete="${f.ac || 'off'}">`;
  if (f.att && !dis) { const b = attBtn(f); if (b) input = `<div class="attr">${input}${b}</div>`; }
  const star = f.req ? ' <span class="req">*</span>' : '';
  const lab = ['check', 'multi', 'swatch'].includes(t) ? `<span class="lab">${esc(f.l)}${star}</span>` : `<label for="${id}">${esc(f.l)}${star}</label>${qa}`;
  return `<div class="fld${f.full ? ' full' : ''}" data-fld="${esc(f.n)}">${f.l ? lab : ''}${input}${f.help ? `<div class="help">${f.help}</div>` : ''}<div class="err" hidden></div></div>`;
}
/* a box you type in to find a product, customer or order, instead of scrolling a long list */
const PICKS = {};
function pickField(f, v) {
  const id = 'pk_' + f.n.replace(/[^a-z0-9]/gi, '_'); PICKS[f.n] = f; const hit = v ? (f.o() || []).find(x => String(x[0]) === String(v)) : null; const dis = f.ro || (DRW.cfg && DRW.cfg.readOnly) ? ' disabled' : ''; const lbl = hit ? hit[1] : v ? (f.lost || 'Not in the list any more') : '';
  return `<div class="fld${f.full ? ' full' : ''} pick" data-fld="${esc(f.n)}"><label for="${id}">${esc(f.l)}${f.req ? ' <span class="req">*</span>' : ''}</label><div class="pickw"><input class="inp" id="${id}" type="text" data-in="pick" data-focus="pick" data-key="${esc(f.n)}" value="${esc(lbl)}" placeholder="${esc(f.ph || 'Type to search')}" autocomplete="off" spellcheck="false"${dis}><input type="hidden" name="${esc(f.n)}" data-t="str" value="${esc(v || '')}"${f.req ? ' data-req="1"' : ''}><div class="pickl" hidden></div></div>${f.help ? `<div class="help">${f.help}</div>` : ''}<div class="err" hidden></div></div>`;
}
function pickList(inp, all) {
  const f = PICKS[inp.dataset.key], box = inp.parentNode.querySelector('.pickl'); if (!f || !box) return; const q = all ? '' : inp.value.trim().toLowerCase(); const ws = q.split(/\s+/).filter(Boolean); const hits = (f.o() || []).filter(x => { const h = (x[1] + ' ' + (x[2] || '')).toLowerCase(); return ws.every(w => h.includes(w)); }).slice(0, 30);
  box.innerHTML = (hits.map(x => `<button type="button" data-act="pickgo:${esc(f.n)}:${esc(x[0])}"><b>${esc(x[1])}</b>${x[2] ? `<small>${esc(x[2])}</small>` : ''}</button>`).join('') || '<p>No match</p>') + (inp.parentNode.querySelector('[type=hidden]').value ? `<button type="button" class="clr" data-act="pickgo:${esc(f.n)}:">Clear</button>` : ''); box.hidden = false;
}
/* fields marked `more` wait behind one button, so a new record starts with only what is needed */
const form = (fields, vals = {}) => {
  const one = f => f.pick ? pickField(f, getPath(vals, f.n)) : f.raw ? `<div class="fld full">${f.raw}</div>` : fld(f, getPath(vals, f.n)); const list = fields.filter(f => !f.hide), main = list.filter(f => !f.more), more = list.filter(f => f.more); if (!more.length) return `<div class="form">${main.map(one).join('')}</div>`;
  const used = more.filter(f => { if (f.raw) return false; const v = getPath(vals, f.n); return !(v === undefined || v === null || v === '' || v === false || v === f.quiet || (Array.isArray(v) && !v.length)); });
  return `<div class="form">${main.map(one).join('')}</div><details class="moref"${used.length ? ' open' : ''}><summary>${icon('plus')}<span>More details</span><small>${esc(more.filter(f => !f.raw && f.l).slice(0, 4).map(f => f.l).join(', ').toLowerCase())}${more.length > 4 ? '…' : ''}</small></summary><div class="form">${more.map(one).join('')}</div></details>`;
};
function readForm(root) {
  const vals = {}; const errs = [];
  if (!root) return { vals, errs };
  root.querySelectorAll('[name]').forEach(el => {
    const t = el.dataset.t, n = el.name; if (!t) return;
    if (t === 'multi') { const cur = getPath(vals, n) || []; if (el.checked) cur.push(el.value); setPath(vals, n, cur); return; }
    if (el.type === 'radio') { if (el.checked) setPath(vals, n, el.value); return; }
    let v; if (t === 'check') v = el.checked; else if (t === 'num') v = el.value === '' ? null : Number(el.value); else v = el.value.trim();
    setPath(vals, n, v); if (el.dataset.req && (v === '' || v === null)) errs.push({ n, m: 'Required' });
  });
  return { vals, errs };
}
function showErrs(list) {
  const root = $('#drForm'); if (!root) return;
  root.querySelectorAll('.fld.bad').forEach(f => { f.classList.remove('bad'); const e = $('.err', f); if (e) e.hidden = true; });
  let firstTab = null, firstEl = null;
  for (const { n, m } of list) {
    const f = root.querySelector(`.fld[data-fld="${CSS.escape(n)}"]`);
    if (f) { const mf = f.closest('details'); if (mf) mf.open = true; f.classList.add('bad'); const e = $('.err', f); if (e) { e.textContent = m; e.hidden = false; } if (!firstEl) { firstEl = f; const p = f.closest('.drp'); firstTab = p ? +p.dataset.tab : null; } }
    else toast(m, 'bad');
  }
  if (firstTab !== null && firstTab !== DRW.tab) ACT.drtab(String(firstTab));
  if (firstEl) { const i = $('.inp,input', firstEl); if (i) i.focus(); else firstEl.scrollIntoView({ block: 'center' }); }
}
async function drSave() {
  const c = DRW.cfg; if (!c || !c.onSave || DRW.busy) return;
  const { vals, errs } = readForm($('#drForm')); const list = errs.slice(); if (c.validate) list.push(...(c.validate(vals) || []));
  if (list.length) return showErrs(list);
  DRW.busy = true; const b = $('#drSaveBtn'); if (b) { b.disabled = true; b.textContent = 'Saving…'; }
  try { const r = await c.onSave(vals); if (r !== false && DRW.cfg === c) { closeDrawer(); if (c.savedMsg !== null) toast(c.savedMsg || 'Saved'); } }
  catch (e) { handleErr(e); }
  finally { DRW.busy = false; const b2 = $('#drSaveBtn'); if (b2) { b2.disabled = false; b2.textContent = c.saveLabel || 'Save'; } }
}
let toastT;
function toastOK(msg) { toast(msg); }
function toast(msg, tone) { const t = $('#toast'); t.textContent = msg; t.className = tone === 'bad' ? 'bad' : ''; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, tone === 'bad' ? 6500 : 3200); }

const pTable = (heads, rows, tot) => `<table><thead><tr>${heads.map(h => `<th${h[1] ? ' class="n"' : ''}>${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${heads[i] && heads[i][1] ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`).join('')}${tot ? `<tr class="tot">${tot.map((c, i) => `<td${heads[i] && heads[i][1] ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>` : ''}</tbody></table>`;
const waNum = p => { const d = String(p || '').replace(/[^0-9]/g, '').replace(/^0+/, ''); return d.length === 10 ? '91' + d : d; };   // Indian numbers are often saved without 91
const waLink = (phone, text) => `https://wa.me/${waNum(phone)}?text=${encodeURIComponent(text)}`;

/* ---------- export / copy (logged) ---------- */
function toCSV(cols, rows) { /* tabs, so a paste lands in cells */ const q = v => { let s = String(v ?? ''); if (/^[=+@\t]/.test(s) && !/^[+]?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /["\t\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return [cols.map(c => q(c.l)).join('\t'), ...rows.map(r => cols.map(c => q(c.csv ? c.csv(r) : r[c.k])).join('\t'))].join('\n'); }
async function copyText(text, okMsg = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch (e) { openDrawer({ title: 'Copy this text', sub: 'Your browser blocked automatic copying. Select all and copy it yourself.', html: `<textarea class="inp mono" id="copyBox" rows="16" readonly>${esc(text)}</textarea>`, noFocus: true, onOpen: d => { const t = $('#copyBox', d); setTimeout(() => { t.focus(); t.select(); }, 100); } }); }
}

