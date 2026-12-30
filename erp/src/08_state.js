/* =====================================================================
   State: everything loaded from the database sits in S; the screen in ui
   ===================================================================== */
/* the same page runs inside Claude and on the company's own server, where server/bridge.js announces itself (see 78_server.js) */
const HOST = (window.claude && window.claude.hosted) || null, HOSTED = !!HOST;
let DB = null, USER = null, DL = null, SAMPLE = null, MCP = null, MODE = 'connecting';
const ME = { id: null, name: '', avatar: '', isOwner: false, canEdit: false };
let WRITE_OK = true;
/* open = everyone who works in the ERP; locked = only people shared as Editor (salaries, bank, bills, cost prices) */
const OPEN_COLS = ['brands', 'trademarks', 'renewals', 'launches', 'products', 'orders', 'returns', 'moves', 'pos', 'suppliers', 'jobs', 'counts', 'customers', 'reviews', 'tickets', 'cases', 'campaigns', 'offers', 'employees', 'attendance', 'leaves', 'updates', 'videos', 'warehouses', 'messages', 'tasks', 'invoices', 'bin'];
const LOCKED_COLS = ['costs', 'bills', 'vendorpay', 'expenses', 'recurring', 'assets', 'payouts', 'recons', 'accounts', 'acctx', 'hrpay', 'payitems', 'payroll', 'bank', 'rules', 'lockedbin'];
const COLS = [...OPEN_COLS, ...LOCKED_COLS];
const isLocked = c => LOCKED_COLS.includes(c);
const SETTINGS_KEYS = ['company', 'platforms', 'pricing', 'roles', 'access', 'hr', 'docs', 'ai', 'audit', 'tax', 'auto', 'closing', 'goals'];
const S = { settings: Object.fromEntries(SETTINGS_KEYS.map(k => [k, null])), members: [], logDays: {}, loaded: {}, ready: {} };
COLS.forEach(k => { S[k] = []; });
const ui = {
  view: 'dashboard', brand: 'all', period: '30d', from: '', to: '', viewAs: null, theme: 'light', sel: {}, lastPage: {}, chatCh: 'general', chatDraft: {}, chatOpen: false, lesson: null,
  q: {}, filt: {}, sort: {}, tab: {}, report: 'sales_platform', roleEdit: 'manager', more: {}, openGroups: {},
  calc: { productId: '', price: 749, cost: 210, pack: 15, weight: 200, gst: 18, rule: 'fixed', cat: 'Watch straps & bracelets', ads: '', ret: '', min: '', target: '' },
};
let VER = 0; const memoC = new Map();
const memo = (k, fn) => { const c = memoC.get(k); if (c && c.v === VER) return c.r; const r = fn(); memoC.set(k, { v: VER, r }); return r; };
const touch = () => { VER++; };

/* ---------- lookups ---------- */
const byId = key => memo('byId:' + key, () => { const m = Object.create(null); for (const x of S[key]) m[x.id] = x; return m; });
const memberMap = () => byId('members');
const brandOf = id => byId('brands')[id];
const prodOf = id => byId('products')[id];
const custOf = id => byId('customers')[id];
const supOf = id => byId('suppliers')[id];
const empOf = id => byId('employees')[id];
const acctOf = id => byId('accounts')[id];
const orderOf = id => byId('orders')[id];
const whOf = id => byId('warehouses')[id];
const brandName = id => (brandOf(id) || {}).name || (id ? 'Removed brand' : 'No brand');
const prodName = id => (prodOf(id) || {}).name || (id ? 'Removed product' : '—');

/* ---------- settings with their defaults ---------- */
function platforms() {
  return memo('platforms', () => {
    const l = S.settings.platforms && S.settings.platforms.list; if (!Array.isArray(l) || !l.length) return DEFAULT_PLATFORMS;
    const known = Object.fromEntries(DEFAULT_PLATFORMS.map(p => [p.key, p]));
    const out = l.map(p => ({ ...(known[p.key] || DEFAULT_PLATFORMS.find(x => x.key === 'direct')), ...p }));
    for (const d of DEFAULT_PLATFORMS) if (!out.some(p => p.key === d.key)) out.push({ ...d, on: false });
    return out;
  });
}
const PL = key => platforms().find(p => p.key === key) || { key, name: key || 'No channel', code: '?', commission: 0, closing: [], shipBase: 0, shipExtra: 0, collection: 0, gstOnFees: 18, tcs: 0, tds: 0, returnFee: 0, rtoFee: 0, color: 'c8', on: false, slaDays: 2, payDays: 0, cats: {} };
const activePlatforms = () => platforms().filter(p => p.on !== false);
const isD2Ckey = k => D2C_KEYS.includes(k);
const company = () => Object.assign({ name: 'Umbrella Fashion Company', legalName: '', gstin: '', state: 'Tamil Nadu', address: '', phone: '', email: '', website: '', invoicePrefix: 'UF', bankLine: '', upi: '', signatory: '', terms: '' }, S.settings.company || {});
const taxSettings = () => Object.assign({ filing: 'monthly', showGst: true, showTds: false, showAdvance: true }, S.settings.tax || {});
const audit = () => Object.assign({ retention: 'year' }, S.settings.audit || {});
const PT_TN = [[21000, 0], [30000, 180], [45000, 425], [60000, 930], [75000, 1025], [1e12, 1250]];   // half-yearly income up to → half-yearly tax
const hrSettings = () => Object.assign({ dayStart: '09:30', dayEnd: '18:30', lateAfter: 15, halfDayUnder: 4.5, weekOff: [0], holidays: [], attMode: 'exception', paidLeavePerMonth: 1, showHolidays: true, pfOn: false, esiOn: false, ptOn: false, pfRate: 12, esiLimit: 21000, esiEmp: 0.75, esiEr: 3.25, ptSlabs: PT_TN, ptMode: 'half' }, S.settings.hr || {});
const docSettings = () => Object.assign({ driveRoot: '', videoFolder: '', months: {} }, S.settings.docs || {});

/* ---------- periods (Indian financial year, April–March) ---------- */
const PERIODS = [['today', 'Today'], ['7d', 'Last 7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['30d', 'Last 30 days'], ['quarter', 'This quarter'], ['fy', 'This financial year'], ['lastfy', 'Last financial year'], ['all', 'All time'], ['custom', 'Pick dates…']];
const qStart = d => { const x = parseD(d); const m = x.getMonth(); return ymd(new Date(x.getFullYear(), m - (m % 3), 1)); };   // Jan/Apr/Jul/Oct, the same months as FY quarters
const qLabel = d => { const s = parseD(qStart(d)); const q = Math.floor(((s.getMonth() - 3 + 12) % 12) / 3) + 1; const fy = s.getMonth() >= 3 ? s.getFullYear() : s.getFullYear() - 1; return `Q${q} FY ${fy}–${String(fy + 1).slice(2)}`; };
const fyStart = d => { const x = parseD(d); return (x.getMonth() >= 3 ? x.getFullYear() : x.getFullYear() - 1) + '-04-01'; };
const fyLabel = d => { const y = +fyStart(d).slice(0, 4); return 'FY ' + y + '–' + String(y + 1).slice(2); };
const fyShort = (d = TODAY()) => { const y = +fyStart(d).slice(0, 4); return String(y).slice(2) + String(y + 1).slice(2); };
const FAR = ['2000-01-01', '2999-12-31'];
function periodRange(key = ui.period) {
  const t = TODAY(); const d = parseD(t); const y = d.getFullYear(), m = d.getMonth(); const fy = +fyStart(t).slice(0, 4);
  switch (key) {
    case 'today': return [t, t];
    case '7d': return [addDays(t, -6), t];
    case 'month': return [ymd(new Date(y, m, 1)), t];
    case 'lastmonth': return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
    case '30d': return [addDays(t, -29), t];
    case 'quarter': return [qStart(t), t];
    case 'fy': return [fy + '-04-01', t];
    case 'lastfy': return [(fy - 1) + '-04-01', fy + '-03-31'];
    case 'custom': { const a = ui.from || addDays(t, -29), b = ui.to || t; return a <= b ? [a, b] : [b, a]; }
    default: return FAR;
  }
}
/* the days just before, same length; whole months compare with whole months */
function prevRange(key = ui.period) {
  if (key === 'all') return null; const [a, b] = periodRange(key);
  if (key === 'month') { const pa = addMonths(a, -1); const last = addDays(a, -1); const pb = addDays(pa, daysBetween(a, b)); return [pa, pb < last ? pb : last]; }
  if (key === 'lastmonth') return [addMonths(a, -1), addDays(a, -1)];
  if (key === 'fy' || key === 'lastfy') { const s = x => (+x.slice(0, 4) - 1) + (x.slice(4) === '-02-29' ? '-02-28' : x.slice(4)); return [s(a), s(b)]; }
  const len = daysBetween(a, b) + 1; return [addDays(a, -len), addDays(a, -1)];
}
const inRange = (d, r) => !!d && d >= r[0] && d <= r[1];
const lastDay = k => ymd(new Date(+k.slice(0, 4), +k.slice(5, 7), 0));
const monthRange = k => [k + '-01', lastDay(k)];
const monthKey = d => String(d || TODAY()).slice(0, 7);
const daysInMonth = k => +lastDay(k).slice(8);
function monthsIn(r) { const out = []; let k = r[0].slice(0, 7); const end = (r[1] > TODAY() ? TODAY() : r[1]).slice(0, 7); while (k <= end && out.length < 240) { out.push(k); k = addMonths(k + '-01', 1).slice(0, 7); } return out; }
const monthsBack = (n, end = TODAY()) => Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1).slice(0, 7));
function rangeLabel(r = periodRange(), key = ui.period) { if (r[0] <= FAR[0]) return 'All time'; const [a, b] = r; if (a === b) return fmtD(a); const sameY = a.slice(0, 4) === b.slice(0, 4); return (sameY ? fmtDs(a) : fmtD(a)) + ' – ' + fmtD(b); }
const r2 = n => Math.round((N(n) + Number.EPSILON) * 100) / 100;
