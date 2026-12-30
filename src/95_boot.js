/* =====================================================================
   Start
   ===================================================================== */
const TBL = {};
let sessionLogged = false, booted = false;
function afterSnapshot(key) {
  if (key === 'members') registerMe(); if (!allReady()) return;
  if (!sessionLogged && ME.id) { sessionLogged = true; if (!isWaiting()) addLog('session', 'dashboard', 'Opened the ERP', `${/Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Phone' : 'Computer'}, ${roleLabel(realRole())}`); setTimeout(purgeOld, 4000); if (MODE === 'live' && ME.isOwner && (S.settings.access || {}).ownerId !== ME.id) mergeSetting('access', { ownerId: ME.id }).catch(e => console.warn('owner', e)); } autoPostRecurring(); syncLows(); hotReopen();
}
/* the owner is the CEO; everybody else signs the visitors' book and waits for a role */
let registered = false;
async function registerMe() {
  if (registered || MODE !== 'live' || !ME.id || !S.ready.members) return; registered = true; const m = memberMap()[ME.id], T = TODAY(); if (m && m.seen === T && (m.name || !ME.name)) return; if (!WRITE_OK) return;
  try { if (m) await queueWrite('members/' + ME.id, 'update', { seen: T, ...(!m.name && ME.name ? { name: ME.name } : {}) }); else await queueWrite('members/' + ME.id, 'set', { seen: T, firstSeen: nowISO(), ...(ME.name ? { name: ME.name } : {}) }); } catch (e) { registered = false; console.warn('sign-in book', e); }
}
async function boot() {
  try { const hot = window.claude && window.claude.hot; if (hot && typeof hot.ready === 'function') hot.ready(hotRestore); else if (hot && hot.data) hotRestore(hot.data); } catch (e) { } render(); const C = window.claude, use = n => (C && typeof C.use === 'function') ? C.use(n).catch(() => null) : Promise.resolve(null);
  const [db, user, dl, smp] = await Promise.all([use('db'), use('user'), use('downloads'), use('sample')]); USER = user; DL = dl; SAMPLE = smp; if (db) { DB = db; MODE = 'live'; } else { DB = memDB(); MODE = 'preview'; }
  if (USER && MODE === 'live') { try { const me = await USER.me(); ME.id = me.id; ME.name = me.name || ''; ME.avatar = me.avatarUrl || ''; ME.isOwner = !!me.isOwner; ME.canEdit = !!me.canEdit || !!me.isOwner; } catch (e) { console.warn('who am I', e); } try { const w = await USER.can('data.write'); WRITE_KNOWN = w !== null; if (w === false) WRITE_OK = false; } catch (e) { } }
  if (MODE === 'preview') { Object.assign(ME, { id: 'local', name: ME.name || '', isOwner: true, canEdit: true }); WRITE_OK = true; } lastSide = lastTop = lastBar = lastView = ''; subscribeAll(); booted = true; bump(); mcpBoot(); aiBoot();
}
addEventListener('pagehide', () => { if (logBuf.length) flushLog(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (logBuf.length) flushLog(); } else if (booted) { if (boot.day && boot.day !== TODAY()) { touch(); autoPostRecurring(); } boot.day = TODAY(); schedule(); } }); boot.day = TODAY();
setInterval(() => { if (booted && boot.day !== TODAY()) { boot.day = TODAY(); touch(); lastView = ''; autoPostRecurring(); schedule(); } }, 60000);   // a page left open overnight moves on to the new day

/* when a new version of the page arrives, put everything back the way it was */
const HOT = { data: null };
function hotState() { const d = { view: ui.view, brand: ui.brand, period: ui.period, from: ui.from, to: ui.to, tab: ui.tab, filt: ui.filt, report: ui.report, chatCh: ui.chatCh, chatDraft: ui.chatDraft, chatOpen: ui.chatOpen, lesson: ui.lesson, cx: ui.cx, calc: ui.calc }; if (DRW.cfg && DRW.cfg.hot && $('#drForm')) { const vals = {}; $$('#drForm [name]').forEach(e => { if (/^pay\.|^bank\.|pin$|pass|secret|token/i.test(e.name)) return; vals[e.name] = /checkbox|radio/.test(e.type) ? e.checked : e.value; }); varSync(); d.drawer = { ...DRW.cfg.hot, vals, ...(VAR && VAR.on && !VAR.add ? { vr: { defs: VAR.defs, grid: VAR.grid } } : {}) }; } return d; }
try { const hot = window.claude && window.claude.hot; if (hot && typeof hot.snapshot === 'function') hot.snapshot(hotState); } catch (e) { }
function hotRestore(d) { if (!d || typeof d !== 'object') return; try { const v = OLD_PAGE[d.view] || d.view; if (PAGE[v]) ui.view = v; for (const k of ['brand', 'period', 'from', 'to', 'report', 'chatCh', 'lesson', 'cx']) if (typeof d[k] === 'string') ui[k] = d[k]; if (typeof d.chatOpen === 'boolean') ui.chatOpen = d.chatOpen; for (const k of ['tab', 'filt', 'chatDraft', 'calc']) if (isObj(d[k])) Object.assign(ui[k], d[k]); if (d.drawer && d.drawer.act) HOT.data = d.drawer; if (booted) { lastView = ''; bump(); if (allReady()) hotReopen(); } } catch (e) { } }
function hotReopen() { const h = HOT.data; if (!h) return; HOT.data = null; try { runAct(h.act); if (h.vr && VAR && !VAR.add && DRW.cfg) { VAR.on = true; VAR.defs = h.vr.defs; VAR.grid = h.vr.grid || {}; redrawDrawer(); } setTimeout(() => { const f = $('#drForm'); if (!f || !h.vals) return; for (const [n, v] of Object.entries(h.vals)) { const e = f.querySelector(`[name="${CSS.escape(n)}"]`); if (!e || e.type === 'hidden') continue; if (/checkbox|radio/.test(e.type)) { if (e.checked !== v && e.type === 'checkbox') e.checked = v; } else if (e.value !== v) e.value = v; } DRW.start = '—'; }, 160); } catch (e) { } }

/* copying the page as text: hand over every row of a table that shows only some */
const textOf = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.replace(/\s+/g, ' ').trim(); };
addEventListener('claude:export', e => { try { for (const [id, t] of Object.entries(TBL)) { if (!document.getElementById('tbl-' + id)) continue; const cols = t.cols.filter(c => c.k !== '__sel' && c.l); e.detail.setRows('#tbl-' + id, t.data.map(r => Object.fromEntries(cols.map(c => [c.l, textOf(c.render ? c.render(r) : esc(r[c.k] ?? ''))])))); } } catch (err) { } });
window.__erp = { S, ui, ME, V, EDIT, ACT, CH, IN, ON, DRW, CALCS, T: { PL, unitEcon, solvePrice, onePrice, chanArgs, optsOf, variantSku, combosOf, lowestFor }, get VAR() { return VAR; }, get PRD() { return PRD; }, pricing, minMarginOf, chanMargins, worstMargin, belowMin, siblings, groupDefs, offerCheck, prodLabel, listPrice, marginAt, REC, RC, IMP, CHAT, KIOSK, BK, LOGS, PACKS, HOME, PAGES, SPACES, LESSONS, HELP, TOUR, AIX, get mode() { return MODE; }, get db() { return DB; }, get ver() { return VER; }, touch, bump, render, canPage, canView, canEdit, allow, perms, realRole, myRole, todoItems, deadlines, pnl, brandBook, flow, flowIn, flowSum, stockOf, stockBook, costNow, costAt, orderTotal, orderDue, expectedNet, settledNet, platformDues, acctBalances, ledgerRows, gstSummary, gstBook, periodRange, dbBatch, dbWrite, saveDoc, patchDoc, queueWrite, deleteRecord, restoreDeletion, decideDeletion, setStatus, makeInvoice, readTable, parseDelimited, xlsxMake, xlsxRead, exportTable, impLoad, impGo, impBuild, rcLoad, rcMatch, rcApply, rcUndo, demoData, demoLoad, demoClear, backupDoc, backupNow, backupPick, restoreBackup, storageUse, allReady, identifyRef, scanOnce, recScanned, recFile, recFinish, recAiCheck, normalizeVerdict, extractFrames, packExpect, ledger: vendorLedger, salaryCalc, monthRegister, runPayroll, d2cMetrics, buyPlan, offerImpact, REPORTS, repData, learnProgress, lessonStats, chatSend, taskToggle, personName, schedule, SUBS, TODAY, addDays, flushLog, aiErr, mcpErrText };
boot();
})();
/* __END_IIFE__ */
