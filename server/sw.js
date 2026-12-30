/* The part of the ERP that stays awake on the phone. It only shows messages: it never stores pages, so nobody sees an old version. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function whatIsNew() {
  const sub = await self.registration.pushManager.getSubscription().catch(() => null); const r = await fetch('/api/notices', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'x-erp': '1' }, body: JSON.stringify({ endpoint: (sub && sub.endpoint) || self.testEndpoint || '' }) }); if (!r.ok) throw new Error(r.status); return (await r.json()).list || [];
}
self.addEventListener('push', e => e.waitUntil((async () => {
  let l = null; try { l = await whatIsNew(); } catch (x) { /* signed out, or no line */ }
  const open = (await self.clients.matchAll({ type: 'window' })).filter(c => c.visibilityState === 'visible'); if (open.length) { open.forEach(c => c.postMessage({ erp: 'news' })); return; }      // the ERP is in front of them: it shows everything itself
  if (!l || !l.length) l = [{ t: 'Umbrella ERP', b: 'There is something new.', u: '/', g: 'new' }];
  for (const n of l) await self.registration.showNotification(n.t + (n.n > 1 && n.g.startsWith('chat:') ? ` (${n.n})` : ''), { body: n.b, tag: n.g, renotify: true, icon: '/icon-192.png?v=2', data: { u: n.u } });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close(); const u = String((e.notification.data || {}).u || '/'), tag = e.notification.tag || ''; e.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window' })) if ('focus' in c) { await c.focus().catch(() => { }); c.postMessage({ erp: 'open', u, tag }); return; }
    await self.clients.openWindow(u.startsWith('/') && !u.startsWith('//') ? u : '/');
  })());
});
/* the browser changed the address of this phone by itself: tell the server */
self.addEventListener('pushsubscriptionchange', e => e.waitUntil((async () => { const old = e.oldSubscription, now = e.newSubscription || (old && await self.registration.pushManager.subscribe(old.options).catch(() => null)); if (now) await fetch('/api/push', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', 'x-erp': '1' }, body: JSON.stringify({ op: 'moved', from: old && old.endpoint, endpoint: now.endpoint }) }).catch(() => { }); })()));
