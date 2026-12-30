/* =====================================================================
   The shell: nine places, one page for one job
   ===================================================================== */
const SPACES = [
  { k: 'home', l: 'Home', i: 'home', hint: 'What needs you today' }, { k: 'orders', l: 'Orders', i: 'truck', hint: 'Orders, packing, returns' }, { k: 'products', l: 'Products', i: 'grid', hint: 'Catalogue, listings, prices' },
  { k: 'stock', l: 'Stock', i: 'box', hint: 'What you have and what to buy' }, { k: 'brands', l: 'Brands', i: 'tag', hint: 'Brands, trademarks, ads' }, { k: 'customers', l: 'Customers', i: 'star', hint: 'Buyers, help desk, reviews' },
  { k: 'money', l: 'Money', i: 'rupee', hint: 'Profit, bills, payouts, tax' }, { k: 'team', l: 'Team', i: 'users', hint: 'Chat, tasks, people, pay' }, { k: 'settings', l: 'Settings', i: 'gear', hint: 'Company, fees, logins, backup' },
];
const SPACE = Object.fromEntries(SPACES.map(s => [s.k, s]));
/* f: b = brand filter, p = dates filter */
const PAGES = [
  { k: 'dashboard', sp: 'home', l: 'Today', i: 'home', mod: 'dashboard', f: 'bp', hint: 'What needs you, and how things are going' },
  { k: 'deadlines', sp: 'home', l: 'Deadlines', i: 'cal', mod: 'dashboard', hint: 'Tax dates, trademarks, bills, renewals and launches on one list' },
  { k: 'ceo', sp: 'home', l: 'CEO report', i: 'report', mod: 'ceo', f: 'bp', hint: 'The numbers, what moved, what needs a decision' },
  { k: 'daily', sp: 'home', l: 'Daily report', i: 'doc', mod: 'daily', hint: 'One day on one page, ready as a PDF' },
  { k: 'learn', sp: 'home', l: 'Learn', i: 'help', mod: 'learn', hint: 'Short lessons that point at the real buttons' },
  { k: 'oms', sp: 'orders', l: 'All orders', i: 'truck', mod: 'oms', f: 'bp', hint: 'Every order from every channel, from new to delivered' },
  { k: 'where', sp: 'orders', l: 'Orders map', i: 'pin', mod: 'oms', f: 'bp', hint: 'Every channel and every state on one screen' },
  { k: 'packing', sp: 'orders', l: 'Pack & record', i: 'video', mod: 'packing', f: 'p', hint: 'Scan the label, film the parcel, keep the proof' },
  { k: 'returns', sp: 'orders', l: 'Returns & claims', i: 'undo', mod: 'claims', f: 'bp', hint: 'Check what came back, then claim the money you are owed' },
  { k: 'custom', sp: 'orders', l: 'Made to order', i: 'cart', mod: 'oms', f: 'b', hint: 'Quotes, cut-to-size and personalised orders' },
  { k: 'cases', sp: 'orders', l: 'Marketplace cases', i: 'flag', mod: 'cases', f: 'b', hint: 'Blocked listings, disputes and policy warnings, each with a date' },
  { k: 'catalogue', sp: 'products', l: 'Products', i: 'grid', mod: 'catalogue', f: 'b', hint: 'Everything you sell, with sizes and colours' },
  { k: 'listings', sp: 'products', l: 'Listings', i: 'link', mod: 'catalogue', f: 'b', hint: 'Which product is live where, and how good the listing is' },
  { k: 'prices', sp: 'products', l: 'Prices & margins', i: 'tag', mod: 'catalogue', ab: 'costs', f: 'b', hint: 'What each product keeps after fees, and which ones keep too little' },
  { k: 'calculator', sp: 'products', l: 'Calculators', i: 'calc', mod: 'calculator', hint: 'Prices, discounts, GST, import cost, loans and more. Nothing here is saved to a product until you say so' },
  { k: 'launches', sp: 'products', l: 'New launches', i: 'rocket', mod: 'brands', f: 'b', hint: 'A checklist with dates for each new product or brand' },
  { k: 'stock', sp: 'stock', l: 'Stock now', i: 'box', mod: 'inventory', f: 'b', hint: 'On the shelf, promised to orders, free to sell' },
  { k: 'plan', sp: 'stock', l: 'What to buy', i: 'cart', mod: 'inventory', f: 'b', hint: 'Worked out from sales speed and delivery time' },
  { k: 'pos', sp: 'stock', l: 'Purchase orders', i: 'doc', mod: 'inventory', hint: 'What you ordered and what arrived' },
  { k: 'suppliers', sp: 'stock', l: 'Suppliers', i: 'users', mod: 'inventory', hint: 'Who you buy from, their terms and what you owe' },
  { k: 'bills', sp: 'stock', l: 'Supplier bills', i: 'invoice', mod: 'inventory', lock: 1, f: 'p', hint: 'Bills to pay and payments made' },
  { k: 'making', sp: 'stock', l: 'Make & assemble', i: 'tool', mod: 'making', f: 'b', hint: 'Turn materials into finished pieces, with a quality check' },
  { k: 'counts', sp: 'stock', l: 'Stock count', i: 'count', mod: 'inventory', hint: 'Count the shelf, fix the difference' },
  { k: 'places', sp: 'stock', l: 'Stock by place', i: 'pin', mod: 'inventory', f: 'b', hint: 'Your godown, FBA, 3PL and stores side by side' },
  { k: 'moves', sp: 'stock', l: 'Stock history', i: 'swap', mod: 'inventory', f: 'bp', hint: 'Every piece in and out, and who did it' },
  { k: 'brands', sp: 'brands', l: 'Brands', i: 'tag', mod: 'brands', f: 'p', hint: 'Each label you own, and how it is doing' },
  { k: 'trademarks', sp: 'brands', l: 'Trademarks & renewals', i: 'shield', mod: 'brands', hint: 'Every mark, domain and licence, with the date it needs you' },
  { k: 'marketing', sp: 'brands', l: 'Ads', i: 'mega', mod: 'marketing', f: 'bp', hint: 'What each campaign cost and what it brought back' },
  { k: 'offers', sp: 'brands', l: 'Offers & deals', i: 'gift', mod: 'marketing', f: 'b', hint: 'Coupons and deals, compared with the days before' },
  { k: 'customers', sp: 'customers', l: 'Customers', i: 'star', mod: 'customers', hint: 'People who bought from you, and what they bought' },
  { k: 'support', sp: 'customers', l: 'Help desk', i: 'life', mod: 'support', f: 'b', hint: 'Customer questions in one queue, with ready replies' },
  { k: 'reviews', sp: 'customers', l: 'Reviews', i: 'chat', mod: 'customers', f: 'b', hint: 'Every review, and who still needs an answer' },
  { k: 'd2c', sp: 'customers', l: 'Repeat buyers', i: 'heart', mod: 'd2c', f: 'bp', hint: 'Who comes back, and your own channel against marketplaces' },
  { k: 'pnl', sp: 'money', l: 'Profit & loss', i: 'chart', mod: 'finance', sec: 'pnl', f: 'bp', hint: 'Are we making money, and where does it go' },
  { k: 'sales', sp: 'money', l: 'Sales list', i: 'truck', mod: 'finance', sec: 'sales', f: 'bp', hint: 'Every sale with its fees and what was left' },
  { k: 'expenses', sp: 'money', l: 'Expenses', i: 'wallet', mod: 'finance', sec: 'expenses', f: 'bp', hint: 'Money spent running the company' },
  { k: 'recurring', sp: 'money', l: 'Repeating bills', i: 'repeat', mod: 'finance', sec: 'recurring', f: 'b', hint: 'Rent, software, EMIs: set once, never forgotten' },
  { k: 'payouts', sp: 'money', l: 'Marketplace payouts', i: 'bank', mod: 'finance', sec: 'payouts', f: 'b', hint: 'What each marketplace owes you and what it paid' },
  { k: 'recon', sp: 'money', l: 'Auto-match', i: 'swap', mod: 'recon', hint: 'Drop any file. Payments, bank, returns and GST are matched by themselves, you decide the rest' },
  { k: 'accounts', sp: 'money', l: 'Bank & cash', i: 'wallet', mod: 'finance', sec: 'accounts', f: 'p', hint: 'Balances, and every rupee in and out' },
  { k: 'gst', sp: 'money', l: 'GST & tax', i: 'invoice', mod: 'finance', sec: 'pnl', f: 'bp', hint: 'GST by state, rate and HSN, ready for your accountant' },
  { k: 'goals', sp: 'money', l: 'Goals & budgets', i: 'target', mod: 'finance', sec: 'pnl', ab: 'costs', lock: 1, f: 'b', hint: 'What each brand should sell and what each cost may take, against today' },
  { k: 'assets', sp: 'money', l: 'Equipment', i: 'asset', mod: 'finance', sec: 'assets', hint: 'Laptops, cameras and machines, and what they are worth' },
  { k: 'close', sp: 'money', l: 'Close the month', i: 'lock', mod: 'finance', sec: 'pnl', ab: 'costs', lock: 1, hint: 'A checklist that ticks itself, then nobody can change the month by accident' },
  { k: 'reports', sp: 'money', l: 'Reports', i: 'report', mod: 'reports', f: 'bp', hint: 'Tables you can copy or download' },
  { k: 'chat', sp: 'team', l: 'Chat', i: 'chat', mod: 'chat', hint: 'Talk to the team without leaving the ERP' },
  { k: 'tasks', sp: 'team', l: 'Tasks', i: 'check', mod: 'chat', hint: 'Who does what, by when' },
  { k: 'people', sp: 'team', l: 'People', i: 'users', mod: 'hr', hint: 'From candidate to last day' },
  { k: 'attendance', sp: 'team', l: 'Attendance', i: 'clock', mod: 'hr', hint: 'Who is in, who was late, and the month at a glance' },
  { k: 'leave', sp: 'team', l: 'Leave', i: 'cal', mod: 'checkin', hint: 'Ask for leave, approve it, see who is away' },
  { k: 'payroll', sp: 'team', l: 'Payroll', i: 'rupee', mod: 'hr', ab: 'salaries', hint: 'Monthly salaries, payslips and what goes to PF, ESI and PT' },
  { k: 'checkin', sp: 'team', l: 'Check in / out', i: 'clock', mod: 'checkin', hint: 'The screen for the door: tap your name, type your PIN' },
  { k: 'locations', sp: 'team', l: 'Places', i: 'pin', mod: 'locations', hint: 'Head office, godowns, stores and marketplace warehouses' },
  { k: 'company', sp: 'settings', l: 'Company', i: 'gear', mod: 'connections', hint: 'Name, GSTIN, bank line and tax dates used on every document' },
  { k: 'fees', sp: 'settings', l: 'Marketplaces & fees', i: 'rupee', mod: 'connections', hint: 'Where you sell and what each one charges' },
  { k: 'connections', sp: 'settings', l: 'Connections & AI', i: 'link', mod: 'connections', hint: 'Google Drive, Claude, and the marketplaces' },
  { k: 'users', sp: 'settings', l: 'Logins & roles', i: 'key', mod: 'users', hint: 'Who can open the ERP and what they can do' },
  { k: 'approvals', sp: 'settings', l: 'Approvals & bin', i: 'check', mod: 'approvals', hint: 'Delete requests, and deleted things you can bring back' },
  { k: 'logs', sp: 'settings', l: 'History', i: 'log', mod: 'logs', hint: 'Who changed what, and when' },
  { k: 'autopilot', sp: 'settings', l: 'Autopilot', i: 'spark', mod: 'connections', hint: 'What the ERP does by itself, each with a switch' },
  { k: 'backup', sp: 'settings', l: 'Backup & storage', i: 'save', mod: 'connections', hint: 'Keep your own copy, and bring one back' },
];
const PAGE = Object.fromEntries(PAGES.map(p => [p.k, p]));
const OLD_PAGE = { orders: 'custom', inventory: 'stock', claims: 'returns', finance: 'pnl', hr: 'people' };
const canPage = p => { if (typeof p === 'string') p = PAGE[p]; return !!p && canView(p.mod) && (!p.sec || secOK(p.sec)) && (!p.ab || allow(p.ab)) && (!p.lock || lockedOK()); };
const spacePages = k => PAGES.filter(p => p.sp === k && canPage(p));
const visibleSpaces = () => SPACES.filter(s => spacePages(s.k).length);
const curSpace = () => SPACE[(PAGE[ui.view] || PAGE.dashboard).sp];

/* what this device remembers */
try { const saved = JSON.parse(localStorage.getItem('uf-erp-ui') || '{}'); ['view', 'brand', 'period', 'report', 'theme', 'noRing'].forEach(k => { if (typeof saved[k] === 'string') ui[k] = saved[k]; }); } catch (e) { }
const persistUI = () => { try { localStorage.setItem('uf-erp-ui', JSON.stringify({ view: ui.view, brand: ui.brand, period: ui.period === 'custom' ? '30d' : ui.period, report: ui.report, theme: ui.theme, ...(ui.noRing ? { noRing: '1' } : {}) })); } catch (e) { } };
function applyTheme() { const t = THEMES.some(x => x[0] === ui.theme) ? ui.theme : 'light'; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = dark ? '#0E1014' : '#FAF8F6'; }); }
applyTheme();
const SHARE_HASH = /^#share(-no)?$/.exec(location.hash || '');
{ const h = SHARE_HASH ? 'recon' : (location.hash || '').slice(1); const k = OLD_PAGE[h] || h; if (/^chat:/.test(h)) { ui.view = 'chat'; ui.chatCh = decodeURIComponent(h.slice(5)); ui.chatOpen = true; } else if (PAGE[k]) ui.view = k; else ui.view = PAGE[OLD_PAGE[ui.view] || ui.view] ? (OLD_PAGE[ui.view] || ui.view) : 'dashboard'; }

/* ---------- people's names and pictures ---------- */
const PROF = {}; let profKey = '';
function refreshProfiles() {
  if (!USER) return; const ids = new Set(S.members.map(m => m.id).concat(Object.keys(accessPeople()))); S.brands.forEach(b => b.managerId && ids.add(b.managerId)); S.tasks.forEach(t => t.assignee && ids.add(t.assignee)); if (ui.view === 'logs') allLogs().slice(0, 400).forEach(e => ids.add(e.u)); if (ui.view === 'approvals') S.deletions.forEach(r => { ids.add(r.requestedBy); if (r.decidedBy) ids.add(r.decidedBy); });
  const list = [...ids].filter(Boolean).sort(); const key = list.join(); if (!list.length || key === profKey) return; profKey = key;
  USER.profiles(list).then(ps => { let ch = false; for (const id in ps) { const p = ps[id], o = PROF[id]; if (!o || o.name !== p.name || o.avatarUrl !== p.avatarUrl) { PROF[id] = p; ch = true; } } if (ch) schedule(); }).catch(() => { profKey = ''; });
}
function personName(id) { if (!id) return 'Someone'; const a = accessOf(id); if (a && a.name) return a.name; const m = memberMap()[id]; if (m && m.name) return m.name; if (id === ME.id) return ME.name || 'You'; const p = PROF[id]; if (p && p.name) return p.name; const e = S.employees.find(x => x.id === id || x.memberId === id); return (e && e.name) || 'Team member'; }
const initials = nm => String(nm || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
function personAv(id) { const p = PROF[id]; const av = id === ME.id ? ME.avatar : (p && p.avatarUrl); return av ? `<img class="av" src="${esc(av)}" alt="">` : `<span class="av ini">${esc(initials(id === ME.id ? ME.name || 'Me' : personName(id)))}</span>`; }
const personHTML = (id, you = true) => `<span class="person">${personAv(id)}<span>${esc(personName(id))}</span>${you && id === ME.id ? '<span class="you">You</span>' : ''}</span>`;
/* everyone who can be given work: people with a role, the owner, anyone who has opened the page */
const memberIds = () => { const ids = new Set(Object.keys(accessPeople()).filter(id => (accessOf(id) || {}).status !== 'suspended')); S.members.forEach(m => { if (isOwnerId(m.id) || accessOf(m.id)) ids.add(m.id); }); if (ME.id) ids.add(ME.id); return [...ids]; };
const memberOpts = () => memberIds().map(id => [id, personName(id)]).sort((a, b) => a[1].localeCompare(b[1]));

/* ---------- drawing ---------- */
let rq = false, lastSide = '', lastTop = '', lastBar = '', lastView = '';
function bump() { VER++; schedule(); }
function schedule() { if (rq) return; rq = true; let done = false; const go = () => { if (done) return; done = true; rq = false; render(); }; requestAnimationFrame(go); setTimeout(go, 150); }
const V = {}, EDIT = {};
/* draw the page around the box somebody is typing in. That box never leaves the page, so the caret, a half-typed "0." and
   Tamil keyboards keep working. Everything else is replaced. */
function graft(root, html, el) {
  const t = document.createElement('template'); t.innerHTML = html; const fresh = t.content.getElementById(el.id); if (!fresh || fresh.tagName !== el.tagName || fresh.type !== el.type) return false;
  const up = (x, top) => { const l = []; for (let n = x; n && n !== top; n = n.parentNode) l.push(n); return l.reverse(); }; const A = up(el, root), B = up(fresh, t.content); if (A.length !== B.length || A.some((n, i) => n.tagName !== B[i].tagName)) return false;
  A.forEach((n, i) => { const m = B[i], p = n.parentNode; for (const s of [...p.childNodes]) if (s !== n) s.remove(); let before = true; for (const s of [...m.parentNode.childNodes]) { if (s === m) { before = false; continue; } if (before) p.insertBefore(s, n); else p.appendChild(s); } if (n !== el) { for (const at of [...n.attributes]) if (!m.hasAttribute(at.name)) n.removeAttribute(at.name); for (const at of m.attributes) n.setAttribute(at.name, at.value); } });
  if (el.tagName === 'INPUT') { const v = fresh.getAttribute('value') || ''; const same_ = el.type === 'number' ? (v === '' ? el.value === '' : Number(v) === Number(el.value)) : el.type === 'checkbox' || el.type === 'radio' ? true : v === el.value; if (!same_ && document.activeElement === el) el.value = v; }
  return true;
}
function render() {
  try {
    renderSide(); renderTop(); renderBar(); const v = $('#view'); if (MODE === 'connecting') return; let html;
    if (!SUBS.every(k => S.loaded[k])) html = `<div class="loading"><div class="spin"></div>Loading your records…</div>`;
    else if (isSuspended()) html = `<div class="empty big"><h3>Your access is paused</h3><p>Ask ${esc(ownerName())} to switch it on again under Settings → Logins & roles.</p>${HOSTED ? btn('Sign out', 'logout') : ''}</div>`;
    else if (isWaiting()) html = `<div class="empty big">${MARK}<h3>Almost there</h3><p>You ${HOSTED ? 'are signed in' : 'have opened the ERP'}, but nobody has given you a role yet. ${esc(ownerName().replace(/^the /, 'The '))} can do it under <b>Settings → Logins & roles</b>. This page changes by itself when it is done.</p>${HOSTED ? btn('Sign out', 'logout') : ''}</div>`;
    else { if (!canPage(ui.view)) ui.view = canPage('dashboard') ? 'dashboard' : (PAGES.find(canPage) || PAGE.dashboard).k; html = banners() + V[ui.view](); }
    const keep = {}; $$('[data-keep]', v).forEach(e => { keep[e.dataset.keep] = [e.scrollLeft, e.scrollTop]; }); $$('.tw[id]', v).forEach(e => { if (e.scrollLeft) keep['#' + e.id] = [e.scrollLeft, 0]; });
    const ae = document.activeElement; const fid = ae && ae.id && v.contains(ae) ? ae.id : null; let sel = null; try { if (fid && typeof ae.selectionStart === 'number') sel = [ae.selectionStart, ae.selectionEnd]; } catch (e) { }
    if (html !== lastView || ui.view === 'chat') { if (fid && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ui.view !== 'chat' && graft(v, html, ae)) lastView = ''; else { v.innerHTML = html; lastView = html; } } v.dataset.sp = (PAGE[ui.view] || {}).sp || 'home';
    for (const k in keep) { const e = k[0] === '#' ? $(k) : $(`[data-keep="${k}"]`, v); if (e) { e.scrollLeft = keep[k][0]; e.scrollTop = keep[k][1]; } }
    if (fid) { const n = document.getElementById(fid); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) { } } }
    refreshProfiles(); if (ui.view === 'chat') chatAfterRender(); if (TOUR.on) setTimeout(tourRefresh, 40);
  } catch (e) { console.error(e); lastView = ''; $('#view').innerHTML = `<div class="banner warn"><span>This page hit a problem (${esc(e.message)}). Your data is safe. Pick another page, or reload.</span><span class="sp"></span><button class="btn sm" data-act="go:dashboard">Go to Today</button></div>`; }
}
const ownerName = () => { const o = S.members.find(m => isOwnerId(m.id)); return o ? personName(o.id) : 'the owner'; };
function markSaving() { const e = $('#saving'); if (!e) return; clearTimeout(markSaving.t); if (pendingWrites > 0) { markSaving.t = setTimeout(() => { e.hidden = pendingWrites <= 0; }, 350); } else e.hidden = true; }
const demoCount = () => memo('democ', () => COLS.reduce((t, k) => t + S[k].filter(x => x.demo).length, 0));
function banners() {
  const b = [];
  if (ui.viewAs) b.push(`<div class="banner acc"><span>You are looking at the ERP the way <b>${esc(roleLabel(ui.viewAs))}</b> sees it.</span><span class="sp"></span><button class="btn sm" data-act="viewas:">Back to my view</button></div>`);
  if (MODE === 'live' && !WRITE_OK) b.push(`<div class="banner warn"><span><b>Look only.</b> Changes won’t save. Ask ${esc(ownerName())} to share this page with you as a <b>Contributor</b>.</span></div>`);
  else if (MODE === 'live' && !HOSTED && !ME.canEdit && !ME.isOwner && roleNeedsEditor(realRole())) b.push(`<div class="banner warn"><span>Your role includes money or salaries, which only open when the page is shared with you as an <b>Editor</b>. Ask ${esc(ownerName())} to change it in the Share menu.</span></div>`);
  if (demoCount() && canManageTeam()) b.push(`<div class="banner acc slim"><span><b>Practice data is on.</b> <span class="wideonly">Click anything, nothing here is real.</span></span><span class="sp"></span><button class="btn sm" data-act="democlear">Clear it</button></div>`);
  else if (MODE === 'preview' && ui.view === 'dashboard') b.push(`<div class="banner slim"><span><b>Preview.</b> Nothing is saved in this copy. Open the ERP from Claude to work with real data.</span></div>`);
  return b.join('');
}

/* ---------- filters under the page title ---------- */
function filtersHTML(force) {
  const f = force || (PAGE[ui.view] || {}).f || ''; if (!f) return ''; const bs = myBrands(), vs = verticalsInUse(), r = periodRange(); let h = '';
  if (f.includes('b') && bs.length > 1) h += `<label class="fsel${ui.brand !== 'all' ? ' on' : ''}">${icon('tag')}<span class="sr">Brand</span><select id="f-brand" data-ch="brand"><option value="all">${restricted() ? 'My brands' : 'All brands'}</option>${vs.length > 1 ? vs.map(([v, l]) => `<optgroup label="${esc(v)}">${l.length > 1 ? `<option value="v:${esc(v)}"${ui.brand === 'v:' + v ? ' selected' : ''}>All ${esc(v.toLowerCase())}</option>` : ''}${l.map(b => `<option value="${esc(b.id)}"${ui.brand === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</optgroup>`).join('') : bs.map(b => `<option value="${esc(b.id)}"${ui.brand === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`;
  if (f.includes('p')) h += `<label class="fsel">${icon('cal')}<span class="sr">Dates</span><select id="f-period" data-ch="period">${PERIODS.map(([k, l]) => `<option value="${k}"${ui.period === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>${ui.period === 'custom' ? `<span class="fdates"><input class="inp" type="date" id="f-from" data-ch="from" value="${r[0]}" aria-label="From"><input class="inp" type="date" id="f-to" data-ch="to" value="${r[1]}" aria-label="To"></span>` : `<span class="frange">${esc(rangeLabel())}</span>`}`;
  return h ? `<div class="filters">${h}</div>` : '';
}

/* ---------- left menu (computers) ---------- */
const badge = n => n ? `<i class="dot">${n > 99 ? '99+' : n}</i>` : '';
function navBadges() {
  return memo('badges', () => { const b = {}; if (!SUBS.every(k => S.loaded[k])) return b; const put = (k, n) => { if (n && canPage(k)) b[k] = n; };
    put('oms', S.orders.filter(o => isLateOrder(o) && orderInScope(o)).length); put('returns', retToCheck().length + claimsDue(3).length); put('cases', S.cases.filter(c => c.status === 'open' && c.dueOn && c.dueOn <= addDays(TODAY(), 2)).length); put('stock', S.products.filter(p => inBrand(p) && (p.status || 'active') === 'active' && ['short', 'out'].includes(stockState(p).st)).length);
    put('reviews', S.reviews.filter(r => inBrand(r) && (r.status || 'new') === 'new').length); put('support', S.tickets.filter(t => t.status === 'open').length); put('recon', lockedOK() ? mxCount() + cnWaiting().length : 0); put('recurring', lockedOK() ? S.recurring.filter(r => inBrand(r) && !r.autoPost && overdueDates(r).length).length : 0); put('approvals', S.deletions.filter(r => r.status === 'pending' && (allow('approveDelete') || r.requestedBy === ME.id)).length);
    put('chat', chatUnreadTotal()); put('tasks', myOpenTasks().filter(t => t.due && t.due <= TODAY()).length); put('users', canManageTeam() ? waitingPeople().length : 0); put('leave', canEdit('hr') ? S.leaves.filter(l => l.status === 'pending').length : 0); put('trademarks', S.trademarks.filter(t => t.actBy && !['registered', 'dropped', 'refused'].includes(t.stage) && t.actBy <= addDays(TODAY(), 14)).length + S.renewals.filter(r => !r.done && r.dueOn && r.dueOn <= addDays(TODAY(), 7)).length); return b; });
}
const waitingPeople = () => S.members.filter(m => !isOwnerId(m.id) && !accessOf(m.id));
function renderSide() {
  const cur = curSpace(); const bs = navBadges(); const sp = MODE === 'connecting' || isWaiting() ? [] : visibleSpaces(); const cnt = k => spacePages(k).reduce((t, p) => t + (bs[p.k] || 0), 0);
  const html = `<a class="logo" data-act="go:dashboard" href="#dashboard" aria-label="Umbrella Fashion Company">${MARK}<span class="wm"><b>UMBRELLA</b><small>FASHION COMPANY</small></span></a>
  <nav class="snav" data-keep="snav" aria-label="Main">${sp.map(s => { const on = s.k === cur.k; return `<div class="sg${on ? ' on' : ''}" data-sp="${s.k}"><button class="sg-h" data-act="space:${s.k}" aria-expanded="${on}"><span class="sic">${icon(s.i)}</span><span>${esc(s.l)}</span>${!on ? badge(cnt(s.k)) : ''}</button>${on ? `<div class="sg-p">${spacePages(s.k).map(p => `<button data-act="go:${p.k}"${ui.view === p.k ? ' aria-current="page"' : ''}>${esc(p.l)}${badge(bs[p.k])}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</nav>
  <div class="sfoot">${MODE === 'connecting' ? '' : `<button class="me" data-act="account">${personAv(ME.id)}<span><b>${esc(ME.name || personName(ME.id) || 'Me')}</b><small>${esc(roleLabel(myRole()))}</small></span></button><button class="btn icon ghost" data-act="themecycle" title="Light or dark" aria-label="Light or dark">${icon(ui.theme === 'dark' ? 'moon' : 'sun')}</button>`}</div>`;
  if (html !== lastSide) { const el = $('#side'); const t = $('.snav', el); const y = t ? t.scrollTop : 0; el.innerHTML = html; lastSide = html; const n = $('.snav', el); if (n) n.scrollTop = y; }
}

/* ---------- top bar ---------- */
function renderTop() {
  if (MODE === 'connecting') { if (lastTop !== 'c') { $('#top').innerHTML = `<div class="tt">${MARK}<b>Umbrella Fashion ERP</b></div>`; lastTop = 'c'; } return; }
  const pg = PAGE[ui.view] || PAGE.dashboard, sp = curSpace(), pages = spacePages(sp.k), bs = navBadges(), n = isWaiting() ? 0 : todoCount();
  const html = `<div class="tbar" data-sp="${sp.k}"><button class="tt" data-act="menu" aria-label="All pages"><span class="tic">${icon(pg.i || sp.i)}</span><b${pg.l.length > 17 ? ' class="lg"' : ''}>${esc(pg.k === 'dashboard' ? 'Today' : pg.l)}</b></button><div class="crumb"><button data-act="space:${sp.k}">${esc(sp.l)}</button>${icon('right')}<b>${esc(pg.l)}</b></div>
  <button class="cmdbtn" data-act="cmd" aria-label="Search or do anything">${icon('search')}<span>Search or do anything</span><kbd>/</kbd></button><span id="saving" hidden>Saving…</span>
  <div class="tacts"><button class="btn pri new" data-act="create">${icon('plus')}<span>New</span></button>${HELP[ui.view] ? `<button class="btn icon ghost hlp" data-act="help" aria-label="How this page works">${icon('help')}</button>` : ''}<button class="btn icon ghost srch" data-act="cmd" aria-label="Search">${icon('search')}</button>${canView('chat') ? `<button class="btn icon ghost cbtn" data-act="go:chat" aria-label="Team chat" title="Team chat">${icon('chat')}${badge(bs.chat)}</button>` : ''}<button class="btn icon ghost" data-act="bell" aria-label="${n} things need you" title="Needs you">${icon('bell')}${badge(n)}</button></div></div>
  ${pages.length > 1 ? `<nav class="pstrip" data-keep="pstrip" data-sp="${sp.k}" aria-label="Pages in ${esc(sp.l)}">${pages.map(p => `<button data-act="go:${p.k}"${ui.view === p.k ? ' aria-current="page"' : ''}>${esc(p.l)}${badge(bs[p.k])}</button>`).join('')}</nav>` : ''}`;
  if (html !== lastTop) { const el = $('#top'); const o = $('.pstrip', el); const x = o && o.dataset.sp === sp.k ? o.scrollLeft : 0; el.innerHTML = html; lastTop = html; const s = $('.pstrip', el); if (s) { s.scrollLeft = x; const c = $('[aria-current]', s); if (c && s.scrollWidth > s.clientWidth) { const l = c.offsetLeft - s.offsetLeft; if (l < s.scrollLeft + 8 || l + c.offsetWidth > s.scrollLeft + s.clientWidth - 8) s.scrollLeft = Math.max(0, l - 24); } } }
}
/* ---------- bottom bar (phones) ---------- */
function renderBar() {
  const el = $('#bar'); if (MODE === 'connecting' || isWaiting()) { if (lastBar) { el.innerHTML = ''; lastBar = ''; } return; } const bs = navBadges(); const it = (act, i, l, on, n) => `<button data-act="${act}"${on ? ' aria-current="page"' : ''}>${icon(i)}<span>${l}</span>${badge(n)}</button>`; const sp = curSpace().k;
  const second = canPage('oms') ? it('space:orders', 'truck', 'Orders', sp === 'orders', bs.oms) : it('go:' + (canPage('catalogue') ? 'catalogue' : 'learn'), canPage('catalogue') ? 'grid' : 'help', canPage('catalogue') ? 'Products' : 'Learn', sp === 'products');
  const fourth = canView('chat') ? it('go:chat', 'chat', 'Chat', ui.view === 'chat', bs.chat) : it('bell', 'bell', 'Needs you', false, todoCount()); const others = visibleSpaces().filter(s => !['home', 'orders'].includes(s.k)).reduce((t, s) => t + spacePages(s.k).reduce((a, p) => a + (p.k === 'chat' ? 0 : bs[p.k] || 0), 0), 0);
  const html = it('go:dashboard', 'home', 'Today', ui.view === 'dashboard') + second + `<button class="plus" data-act="create" aria-label="Add something new">${icon('plus')}</button>` + fourth + it('menu', 'menu', 'Menu', !['home', 'orders'].includes(sp) && ui.view !== 'chat', others);
  if (html !== lastBar) { el.innerHTML = html; lastBar = html; }
}

/* ---------- sheets: menu, new, needs-you ---------- */
const SHEET = { open: '' };
function openSheet(kind, html, label) { SHEET.open = kind; const s = $('#sheet'); s.innerHTML = `<div class="scrim" data-act="sheetclose"></div><div class="sheet-c" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`; s.hidden = false; requestAnimationFrame(() => s.classList.add('open')); const f = $('.sheet-c button', s); if (f) f.focus({ preventScroll: true }); }
function closeSheet() { const s = $('#sheet'); if (s.hidden) return; SHEET.open = ''; s.classList.remove('open'); setTimeout(() => { if (!SHEET.open) { s.hidden = true; s.innerHTML = ''; } }, 180); }
const sheetHead = (t, extra = '') => `<div class="sheet-h"><h2>${esc(t)}</h2>${extra}<button class="btn icon ghost" data-act="sheetclose" aria-label="Close">${icon('x')}</button></div>`;
function menuSheet() {
  const bs = navBadges(); openSheet('menu', sheetHead('All pages') + `<div class="sheet-b"><button class="me wide" data-act="account">${personAv(ME.id)}<span><b>${esc(ME.name || personName(ME.id) || 'Me')}</b><small>${esc(roleLabel(myRole()))} · profile, look and view</small></span>${icon('right')}</button>${visibleSpaces().map(s => `<section class="ms" data-sp="${s.k}"><h3><span class="sic">${icon(s.i)}</span>${esc(s.l)}</h3><div>${spacePages(s.k).map(p => `<button data-act="go:${p.k}"${ui.view === p.k ? ' aria-current="page"' : ''}>${icon(p.i)}<span>${esc(p.l)}</span>${badge(bs[p.k])}</button>`).join('')}</div></section>`).join('')}</div>`, 'All pages');
}
function createItems() { return cmdCatalog().filter(x => x.g === 'Do' && x.top); }
function createSheet() { const it = createItems(); openSheet('create', sheetHead('What do you want to add?') + `<div class="sheet-b"><div class="tiles">${it.map(x => `<button data-act="${x.act}" data-sp="${x.sp || 'home'}"><span class="sic">${icon(x.i)}</span><b>${esc(x.l)}</b><small>${esc(x.s)}</small></button>`).join('')}</div><button class="btn ghost wide" data-act="cmd">${icon('search')}Something else…</button></div>`, 'Add something'); }
function bellSheet() { const it = todoItems(); openSheet('bell', sheetHead('Needs you', `<span class="muted">${num(it.length)}</span>`) + `<div class="sheet-b">${it.length ? `<div class="list todo">${it.slice(0, 40).map(todoRow).join('')}</div>` : empty('All clear', 'Nothing is waiting for you right now.')}</div>`, 'Needs you'); }

/* ---------- search or do anything ---------- */
const CMD = { open: false, q: '', idx: 0, items: [] };
function cmdCatalog() {
  return memo('cmdcat', () => {
    const items = PAGES.filter(canPage).map(p => ({ g: 'Go to', l: p.l, s: p.hint, act: 'go:' + p.k, i: p.i, kw: (SPACE[p.sp].l + ' ' + (PAGE_KW[p.k] || '')).toLowerCase() })); const E = canEdit;
    const act = (ok, l, a, s, i, sp, kw, top) => { if (ok) items.push({ g: 'Do', l, s, act: a, i, sp, kw: kw || '', top: !!top }); }; const fin = s => E('finance') && secOK(s);
    act(E('oms'), 'Order', 'new:order', 'From any channel', 'truck', 'orders', 'sale add sold amazon flipkart meesho custom quote', 1); act(E('packing'), 'Scan & pack', 'recnew:scan', 'Film the parcel', 'video', 'orders', 'record barcode camera label', 1); act(E('claims'), 'Return', 'new:return', 'Something came back', 'undo', 'orders', 'refund rto damaged claim', 1); act(E('oms'), 'Import orders', 'import:orders', 'Marketplace file', 'upload', 'orders', 'excel csv upload bulk paste', 1);
    act(E('catalogue'), 'Product', 'new:product', 'With its sizes and colours', 'grid', 'products', 'sku item variant size colour', 1); act(E('inventory'), 'Stock in / fix', 'new:move', 'Arrived, broken, given away', 'box', 'stock', 'received damaged adjust', 1); act(E('inventory'), 'Purchase order', 'new:po', 'Buy from a supplier', 'doc', 'stock', 'po restock buy', 1); act(E('making'), 'Work order', 'new:job', 'Make or assemble', 'tool', 'stock', 'job production make', 1);
    act(fin('expenses'), 'Expense', 'new:expense', 'Money you spent', 'wallet', 'money', 'cost paid bill', 1); act(E('inventory') && lockedOK(), 'Supplier bill', 'new:bill', 'An invoice to pay', 'invoice', 'stock', 'invoice vendor', 1); act(fin('payouts'), 'Payout received', 'new:payout', 'From a marketplace', 'bank', 'money', 'settlement', 0); act(E('support'), 'Customer question', 'new:ticket', 'Add to the help desk', 'life', 'customers', 'ticket complaint support', 1);
    act(E('chat'), 'Task', 'new:task', 'Ask someone to do it', 'check', 'team', 'follow up assign todo', 1); act(!!myEmployee(), 'Leave', 'new:leave', 'Ask for days off', 'cal', 'team', 'holiday absent', 1);
    act(E('customers'), 'Customer', 'new:customer', 'Name and phone', 'star', 'customers', 'buyer', 0); act(E('customers'), 'Review', 'new:review', 'Log one to answer', 'chat', 'customers', 'rating', 0); act(E('cases'), 'Marketplace case', 'new:case', 'Blocked listing, dispute', 'flag', 'orders', 'andon a-to-z ip appeal plan of action', 0); act(E('brands'), 'Brand', 'new:brand', 'A label you own', 'tag', 'brands', '', 0); act(E('brands'), 'Trademark', 'new:trademark', 'Track a filing', 'shield', 'brands', 'ip class', 0); act(E('brands'), 'Renewal', 'new:renewal', 'Domain, licence, DSC', 'cal', 'brands', 'domain expiry reminder', 0); act(E('brands'), 'Launch plan', 'new:launch', 'Checklist with dates', 'rocket', 'products', '', 0);
    act(E('marketing'), 'Ad campaign', 'new:campaign', 'Spend and results', 'mega', 'brands', 'ads', 0); act(E('marketing'), 'Offer or coupon', 'new:offer', '', 'gift', 'brands', 'deal discount', 0); act(E('inventory'), 'Supplier', 'new:supplier', '', 'users', 'stock', 'vendor', 0); act(E('inventory'), 'Move stock to another place', 'new:transfer', 'FBA, 3PL, shop', 'swap', 'stock', 'transfer', 0); act(E('inventory'), 'Start a stock count', 'new:count', '', 'count', 'stock', 'stocktake audit', 0); act(E('catalogue'), 'Import products', 'import:products', 'From Excel or Sheets', 'upload', 'products', 'csv bulk', 0); act(E('inventory'), 'Import stock numbers', 'import:stock', 'SKU and quantity', 'upload', 'stock', 'csv', 0); act(E('customers'), 'Import customers', 'import:customers', '', 'upload', 'customers', 'csv', 0); act(fin('expenses'), 'Import expenses', 'import:expenses', '', 'upload', 'money', 'csv', 0);
    act(fin('recurring'), 'Repeating bill', 'new:recurring', 'Rent, EMI, software', 'repeat', 'money', '', 0); act(fin('accounts'), 'Money in / out', 'new:acctx', 'Owner’s money, loan, tax paid', 'wallet', 'money', 'transfer deposit', 0); act(fin('accounts'), 'Bank or cash account', 'new:account', '', 'bank', 'money', '', 0); act(fin('assets'), 'Equipment', 'new:asset', 'Laptop, camera, machine', 'asset', 'money', 'asset', 0); act(canView('recon'), 'Auto-match', 'go:recon', 'Payment files, bank statement, GSTR-2B', 'swap', 'money', 'reconcile reconciliation settlement bank statement match upload file gstr 2b cod courier returns', 1);
    act(E('hr'), 'Person', 'new:employee', 'Candidate or team member', 'users', 'team', 'employee hire', 0); act(E('hr') && allow('salaries'), 'Bonus, incentive or advance', 'new:payitem', '', 'rupee', 'team', 'salary', 0); act(canManageTeam(), 'Login for someone', 'new:member', 'Give them a role', 'key', 'settings', 'user access', 0); act(E('locations'), 'Place', 'new:location', 'Office, godown, store', 'pin', 'team', 'warehouse location', 0); act(canManageTeam(), 'Back up now', 'backup', 'Download everything', 'save', 'settings', 'export copy', 0);
    if (canPage('calculator')) { act(true, 'Pricing calculator', 'calc:price', 'What to charge', 'calc', 'products', CALC.price.kw + ' calculate', 1); for (const c of CALCS) if (c.k !== 'price') items.push({ g: 'Calculate', l: c.l, s: c.d, act: 'calc:' + c.k, i: c.i, sp: 'products', kw: c.kw + ' calculator calculate' }); act(setOK(), 'Price rules', 'new:pricing', 'Minimum margin for the company', 'tag', 'products', 'minimum margin target price', 0); }
    act(true, 'How this page works', 'help', '', 'help', 'home', 'help', 0); act(true, 'Light or dark look', 'themecycle', '', 'sun', 'settings', 'theme', 0); act(true, 'My profile', 'account', '', 'users', 'team', 'me name pin', 0); return items;
  });
}
const PAGE_KW = { oms: 'oms ship late awb courier pipeline sales', packing: 'video camera unboxing scan', returns: 'claim refund rto damaged', custom: 'leather cut size quote whatsapp personalised engraving', cases: 'andon appeal ip atoz listing blocked', catalogue: 'sku product variant size colour', listings: 'asin title keywords content', calculator: 'margin fee profit price commission pricing calculator price checker', prices: 'minimum margin markup raise lowest price below profit', stock: 'inventory low out quantity', plan: 'reorder restock buying', bills: 'invoice vendor payment', making: 'production assembly bom recipe work order', counts: 'stocktake audit', places: 'warehouse fba 3pl transfer', trademarks: 'ip tm domain licence dsc renewal', marketing: 'ads roas acos campaign', support: 'ticket complaint whatsapp', d2c: 'cohort ltv repeat retention', pnl: 'profit loss income statement', recon: 'settlement reconcile payment short', accounts: 'bank cash balance upi', gst: 'gstr hsn igst cgst tax return', assets: 'depreciation laptop', payroll: 'salary pf esi payslip', checkin: 'attendance pin kiosk', locations: 'warehouse office store', company: 'gstin address bank logo', fees: 'commission marketplace platform channel', connections: 'drive ai api claude', users: 'role permission access login', approvals: 'delete bin restore trash', logs: 'audit history', backup: 'export restore storage archive', deadlines: 'calendar due tax gst reminder', ceo: 'board summary', tasks: 'follow up todo', leave: 'holiday off' };
function cmdRecords(q) {
  const out = [], ql = q.toLowerCase(); if (ql.length < 2) return out; const has = (...f) => f.some(x => String(x || '').toLowerCase().includes(ql)); const push = (ok, l, s, act, i) => { if (ok && out.length < 9) out.push({ g: 'Open', l, s, act, i }); };
  if (canView('oms')) for (const o of S.orders) if (has(o.no, o.awb, o.customerName, o.phone) && orderInScope(o)) push(1, o.no || 'Order', `${PL(o.channel).name} · ${ST_LABEL[o.status]} · ${fmtDs(o.date)}`, 'open:order:' + o.id, 'truck');
  if (canView('catalogue')) for (const p of S.products) if (inBrand(p) && has(p.name, p.sku, p.barcode)) push(1, p.name, (p.sku || '') + ' · ' + brandName(p.brandId), 'open:product:' + p.id, 'grid');
  if (canView('customers')) for (const c of S.customers) if (has(c.name, c.phone, c.email)) push(1, c.name, c.city || c.phone || 'Customer', 'open:customer:' + c.id, 'star'); if (canView('inventory')) { for (const s of S.suppliers) if (has(s.name)) push(1, s.name, 'Supplier', 'open:supplier:' + s.id, 'users'); for (const p of S.pos) if (has(p.number)) push(1, p.number, 'Purchase order', 'open:po:' + p.id, 'doc'); }
  if (canView('brands')) { for (const b of S.brands) if (has(b.name)) push(1, b.name, 'Brand', 'open:brand:' + b.id, 'tag'); for (const t of S.trademarks) if (has(t.mark, t.appNo)) push(1, t.mark, 'Trademark ' + (t.appNo || ''), 'open:trademark:' + t.id, 'shield'); } if (canView('hr')) for (const e of S.employees) if (has(e.name)) push(1, e.name, e.designation || 'Team member', 'open:employee:' + e.id, 'users'); return out;
}
function cmdFilter(q) {
  const all = cmdCatalog(); const ql = q.trim().toLowerCase(); if (!ql) return all.filter(x => x.top).slice(0, 8).concat(all.filter(x => x.g === 'Go to').slice(0, 7)); const words = ql.split(/\s+/);
  const score = x => { const hay = (x.l + ' ' + x.s + ' ' + x.kw).toLowerCase(); let sc = 0; for (const w of words) { const l = x.l.toLowerCase(); if (l.startsWith(w)) sc += 4; else if (l.includes(w)) sc += 3; else if (hay.includes(w)) sc += 1; else return 0; } return sc; };
  return cmdRecords(q).slice(0, 5).concat(all.map(x => [score(x), x]).filter(a => a[0] > 0).sort((a, b) => b[0] - a[0]).map(a => a[1]).slice(0, 12));
}
function renderCmd() {
  const box = $('#cmd'); if (!CMD.open) { box.hidden = true; box.innerHTML = ''; return; } CMD.items = cmdFilter(CMD.q); if (CMD.idx >= CMD.items.length) CMD.idx = 0; let last = ''; const first = box.innerHTML === '';
  const list = CMD.items.length ? CMD.items.map((x, i) => { const head = x.g !== last ? `<div class="cmd-g">${esc(x.g === 'Do' ? 'Add or do' : x.g)}</div>` : ''; last = x.g; return head + `<button class="cmd-i${i === CMD.idx ? ' on' : ''}" data-act="cmdgo:${i}" role="option" aria-selected="${i === CMD.idx}">${icon(x.i || 'spark')}<span class="grow"><b>${esc(x.l)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span></button>`; }).join('') : empty('No match', 'Try another word, like “order”, “stock”, “salary” or a product name.');
  if (first) { box.innerHTML = `<div class="cmd-scrim" data-act="cmdclose"></div><div class="cmd-card" role="dialog" aria-label="Search or do anything"><div class="cmd-in">${icon('search')}<input id="cmdq" class="inp" placeholder="Order number, product, or what you want to do" value="${esc(CMD.q)}" data-in="cmdq" autocomplete="off" spellcheck="false" enterkeyhint="go"><button class="btn icon ghost" data-act="cmdclose" aria-label="Close">${icon('x')}</button></div><div class="cmd-list" role="listbox"></div></div>`; box.hidden = false; }
  $('.cmd-list', box).innerHTML = list; if (first) $('#cmdq').focus(); const on = $('.cmd-i.on', box); if (on) on.scrollIntoView({ block: 'nearest' });
}
function openCmd() { closeSheet(); CMD.open = true; CMD.q = ''; CMD.idx = 0; renderCmd(); }
function closeCmd() { CMD.open = false; renderCmd(); }
function runAct(s) { const [a, ...args] = String(s).split(':'); if (ACT[a]) return ACT[a](...args); }
function cmdRun(i) { const x = CMD.items[i]; if (!x) return; closeCmd(); runAct(x.act); }
