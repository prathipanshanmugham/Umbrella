/* =====================================================================
   Who may see and change what. Two locks work together:
   1. the page's own sharing level (Contributor or Editor), enforced by the database: money, pay and cost prices sit in
      locked collections that only Editors can read;
   2. the role given here, which decides the pages and buttons.
   ===================================================================== */
const mergeRole = (d, x) => ({ label: x.label || d.label, share: x.share || d.share, custom: !!x.custom, modules: { ...d.modules, ...(x.modules || {}) }, sections: { ...d.sections, ...(x.sections || {}) }, abilities: { ...d.abilities, ...(x.abilities || {}) } });
function roleDefs() {
  return memo('roledefs', () => { const saved = (S.settings.roles || {}).roles || {}; const out = {}; for (const k in DEFAULT_ROLE_DEFS) out[k] = mergeRole(DEFAULT_ROLE_DEFS[k], saved[k] || {}); for (const k in saved) if (!out[k] && saved[k] && saved[k].custom) out[k] = mergeRole(DEFAULT_ROLE_DEFS.staff, saved[k]); return out; });
}
const accessPeople = () => (S.settings.access || {}).people || {};
const accessOf = id => accessPeople()[id] || null;
/* who owns the page is kept with the roles, where only Editors can write */
const isOwnerId = id => !!id && ((S.settings.access || {}).ownerId === id || (ME.isOwner && id === ME.id));
const roleLabel = r => r === 'ceo' ? 'CEO' : r === 'waiting' ? 'Waiting for a role' : ((roleDefs()[r] || {}).label || 'Staff');
const roleNeedsEditor = r => r === 'ceo' || (() => { const d = roleDefs()[r]; if (!d) return false; return ['finance', 'recon', 'ceo'].some(m => (d.modules[m] || 'none') !== 'none') || d.abilities.costs || d.abilities.salaries; })();
const realRole = () => { if (MODE === 'preview' || ME.isOwner) return 'ceo'; const a = accessOf(ME.id); return a && a.status !== 'suspended' && (a.role === 'ceo' || roleDefs()[a.role]) ? a.role : 'waiting'; };
const myRole = () => { const r = realRole(); return (r === 'ceo' && ui.viewAs && (ui.viewAs === 'ceo' || roleDefs()[ui.viewAs])) ? ui.viewAs : r; };
const isSuspended = () => { const a = accessOf(ME.id); return MODE === 'live' && !ME.isOwner && !!a && a.status === 'suspended'; };
const isWaiting = () => MODE === 'live' && realRole() === 'waiting';
/* locked collections are readable only at Editor level */
const lockedOK = () => MODE === 'preview' || ME.canEdit;
function perms() {
  return memo('perms', () => { const r = myRole(); if (r === 'ceo') return null; if (r === 'waiting') return { modules: { ...ALL_NONE, learn: 'view' }, sections: SEC_OFF, abilities: AB({}) }; const def = roleDefs()[r]; const a = accessOf(ME.id); const ov = (!ui.viewAs && a && a.perms) || {}; return { modules: { ...def.modules, ...(ov.modules || {}) }, sections: { ...def.sections, ...(ov.sections || {}) }, abilities: { ...def.abilities, ...(ov.abilities || {}) } }; });
}
const LOCK_MODS = new Set(['finance', 'recon', 'ceo']);
function access(mod) { if (LOCK_MODS.has(mod) && !lockedOK()) return 'none'; const p = perms(); if (!p) return 'edit'; const a = p.modules[mod] || 'none'; return mod === 'dashboard' && a === 'none' ? 'view' : a; }
const canView = mod => access(mod) !== 'none';
const canEdit = mod => access(mod) === 'edit' && WRITE_OK;
const allow = ab => { if ((ab === 'costs' || ab === 'salaries') && !lockedOK()) return false; const p = perms(); return !p || !!p.abilities[ab]; };
const secOK = s => { const p = perms(); return !p || p.sections[s] !== false; };
const canManageTeam = () => realRole() === 'ceo' && !ui.viewAs && lockedOK() && WRITE_OK;
/* brands this person looks after */
const brandVertical = b => (b && (b.vertical || b.category)) || 'Other';
function myBrands() { return memo('mybrands:' + (ui.viewAs || ''), () => { const a = accessOf(ME.id); if (myRole() === 'ceo' || ui.viewAs || !a || !Array.isArray(a.brands) || !a.brands.length) return S.brands; return S.brands.filter(b => a.brands.includes(b.id)); }); }
const restricted = () => myBrands().length !== S.brands.length;
function brandScope() { return memo('bscope:' + ui.brand + ':' + (ui.viewAs || ''), () => { const mine = myBrands(); if (String(ui.brand).startsWith('v:')) { const v = ui.brand.slice(2); const ids = mine.filter(b => brandVertical(b) === v).map(b => b.id); return new Set(ids.length ? ids : mine.map(b => b.id)); } const ids = mine.map(b => b.id); return ui.brand !== 'all' && ids.includes(ui.brand) ? new Set([ui.brand]) : new Set(ids); }); }
const brandAll = () => brandScope().size === myBrands().length && (ui.brand === 'all' || myBrands().length !== 1 || !brandOf(ui.brand));
function inBrand(rec) { const b = rec.brandId || (rec.productId && (prodOf(rec.productId) || {}).brandId); return b ? brandScope().has(b) : brandAll() && !restricted(); }
const verticalsInUse = () => memo('verts:' + (ui.viewAs || ''), () => { const seen = new Map(); for (const b of myBrands()) { const v = brandVertical(b); if (!seen.has(v)) seen.set(v, []); seen.get(v).push(b); } return [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0])); });
const scopeLabel = () => ui.brand === 'all' ? (restricted() ? 'your brands' : 'all brands') : String(ui.brand).startsWith('v:') ? ui.brand.slice(2) : brandName(ui.brand);
