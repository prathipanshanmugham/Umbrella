/* =====================================================================
   Messages on this phone or computer, also while the ERP is closed. Own server only: inside Claude a page cannot do that.
   ===================================================================== */
const PU = { on: false, want: {}, ready: false, busy: false };
const PU_KEEP = 'umbrella-push';
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* '' = can be switched on, otherwise what is in the way */
const pushStop = () => !HOSTED || !HOST.push ? 'server' : !HOST.push.can() ? (isApple() && !navigator.standalone ? 'home' : 'browser') : Notification.permission === 'denied' ? 'denied' : '';
const pushKinds = () => [['me', 'Messages and tasks for me', canView('chat')], ['all', 'Every message in the chats', canView('chat')], ['order', 'New orders', canView('oms')], ['ask', 'Questions from the website', canView('support')], ['morning', 'At 9 in the morning: what is waiting', true]].filter(x => x[2]);
const pushKept = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem(PU_KEEP) || 'null'); if (v) localStorage.setItem(PU_KEEP, JSON.stringify(v)); else localStorage.removeItem(PU_KEEP); } catch (e) { /* private window */ } return null; };
async function pushLoad() {
  if (pushStop()) return; try { const r = await HOST.push.state(); PU.on = r.on; PU.want = r.want || {}; const k = pushKept(); if (!r.on && k && k.uid === ME.id && Notification.permission === 'granted') { const x = await HOST.push.on(k.want); PU.on = x.on; PU.want = x.want || {}; } PU.ready = true; bump(); } catch (e) { console.warn('push', e); }
}
const PUSH_WHY = {
  server: 'This works when the ERP runs on your own server.', browser: 'This browser cannot show messages while the ERP is closed. Chrome, Edge, Firefox and Safari can.', denied: 'This browser blocks messages from the ERP. Tap the lock or the sliders next to the address, allow notifications, and load the page again.',
  home: 'On an iPhone or iPad the ERP must be on the home screen first: open it in Safari, tap Share, then “Add to Home Screen”. Open it from there and come back to this window.',
};
EDIT.push = () => {
  const stop = pushStop(), want = PU.on ? PU.want : { me: 1, morning: 1, order: canEdit('packing') || canEdit('oms') ? 1 : 0, ask: canEdit('support') ? 1 : 0 }; if (stop) { openDrawer({ title: 'Messages on this device', sub: 'Also while the ERP is closed', readOnly: true, html: `<div class="banner warn"><span>${esc(PUSH_WHY[stop])}</span></div>` }); return; }
  openDrawer({ title: 'Messages on this device', sub: 'Also while the ERP is closed', noFocus: true, savedMsg: null, saveLabel: PU.on ? 'Save' : 'Switch on', html: `${PU.on ? '' : '<p style="margin:0 0 16px">Your phone or computer rings when somebody writes to you or gives you a task. After “Switch on” the browser asks once: tap “Allow”.</p>'}<div class="form">${pushKinds().map(([k, l]) => `<div class="fld full"><label class="chk"><input type="checkbox" name="${k}" data-t="check"${want[k] ? ' checked' : ''}> ${esc(l)}</label></div>`).join('')}<div class="fld full"><label class="chk"><input type="checkbox" name="hush" data-t="check"${want.hush ? ' checked' : ''}> Do not show the words, only that there is something</label><div class="help">For a phone that others can see.</div></div></div><p class="help">Set this on each phone and computer you use. New orders, chats and website questions stay quiet between 10 at night and 7 in the morning. Messages to you do not.</p>`,
    footExtra: PU.on ? btn('Try it', 'pushtest', { ghost: true }) + btn('Switch off', 'pushoff', { ghost: true, cls: 'danger' }) : '',
    onSave: async v => { const w = {}; for (const k of ['me', 'all', 'order', 'ask', 'morning', 'hush']) if (v[k]) w[k] = 1; if (!Object.keys(w).some(k => k !== 'hush')) { toast('Choose at least one, or switch it off.', 'bad'); return false; } const was = PU.on; let r; try { r = await HOST.push.on(w); } catch (e) { toast(e && e.code === 'denied_here' ? PUSH_WHY.denied : e && e.code === 'closed_here' ? 'You closed the question. Tap “Switch on” again and allow it.' : srvErr(e), 'bad'); return false; } PU.on = r.on; PU.want = r.want; pushKept({ uid: ME.id, want: w }); bump(); toast(was ? 'Saved' : 'Switched on. A first message is on its way.'); if (!was) setTimeout(() => HOST.push.test().catch(() => { }), 1200); } });
};
/* somebody tapped a message */
function pushOpen(u, tag) { const h = String(u || '').split('#')[1] || 'dashboard', k = OLD_PAGE[h] || h; leaveForm(() => { closeSheet(); if (String(tag).startsWith('chat:') && canView('chat')) { ui.chatCh = tag.slice(5); ui.chatOpen = true; ACT.go('chat'); } else if (PAGE[k] && canPage(k)) ACT.go(k); }); }
if (HOSTED && navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}; if (d.erp === 'open') pushOpen(d.u, d.tag); });
