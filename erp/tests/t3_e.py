"""Chat, tasks, Learn, tour, search, keyboard, unsaved typing, roles, delete requests, old links."""
import sys
from f import *
def main(br):
    q = F(br); q.act('demoload', 1500); T = q.E("X.TODAY()"); q.errs()
    # ---- chat
    q.act('go:chat', 300); no = q.E("X.S.orders.find(o => o.status === 'new').no"); q.p.click('#chatIn'); q.p.keyboard.type(f'Please pack #{no} first @Pri', delay=8); q.wait(120); ok('typing @ offers names', q.E("!document.querySelector('#chatMention').hidden") and 'Priya' in q.text('#chatMention'), q.text('#chatMention')); q.p.keyboard.press('Enter'); q.wait(80); q.p.keyboard.type('thanks <b>x</b>'); q.p.keyboard.press('Enter'); q.wait(350)
    m = q.E("X.S.messages.slice().sort((a, b) => a.at < b.at ? 1 : -1)[0]"); ok('message is sent once, with the person called', no in m['text'] and len(m['mentions']) == 1, m); ok('typed tags stay text', q.E("!document.querySelector('#chatMsgs b.x, #chatMsgs .mt > b:not(.mn)')") and '<b>x</b>' in q.text('#chatMsgs')); ok('the order number became a button', q.E(f"[...document.querySelectorAll('#msg-{m['id']} .rchip')].length") == 1); q.p.click(f"#msg-{m['id']} .rchip"); q.wait(350); ok('and opens the order', no in q.text('#dr h2'), q.text('#dr h2')); q.close_form(); ok('box is empty again', q.E("document.querySelector('#chatIn').value") == '')
    q.act('chatmenu:' + m['id'], 260); q.p.click('.rxs button >> nth=0'); q.wait(300); ok('reaction is kept', q.E(f"Object.keys(X.S.messages.find(x => x.id === '{m['id']}').reactions).length") == 1); q.act('chatmenu:' + m['id'], 260); q.btn('Make it a task', '.sheet-c', 400); ok('task form starts from the message', 'Please pack' in q.E("document.querySelector('#drForm [name=title]').value")); q.fills({'due': T, 'priority': 'high'}); q.save(); t = q.E("X.S.tasks.slice().sort((a, b) => a.createdAt < b.createdAt ? 1 : -1)[0]"); ok('task is given to the person called', t['assignee'] == m['mentions'][0] and t['msgId'] == m['id'], t); ok('the message shows its task', q.E(f"!!document.querySelector('#msg-{m['id']} [data-act^=\"open:task\"], #msg-{m['id']} [data-act^=\"taskdone\"]')"), q.p.evaluate(f"document.querySelector('#msg-{m['id']}').innerHTML")[:600])
    q.act('chatreply:' + m['id'], 300); q.p.fill('#chatIn', 'On it'); q.p.click('#chatSendBtn'); q.wait(300); r = q.E("X.S.messages.slice().sort((a, b) => a.at < b.at ? 1 : -1)[0]"); ok('reply quotes the first message', (r.get('reply') or {}).get('id') == m['id'], r); q.act('chatpin:' + m['id'], 250); ok('pinned to the top', '1 pinned' in q.text('#chatMsgs') or 'pinned' in q.text('#chatMsgs')); n = q.E("X.S.messages.length"); q.act('chatdel:' + r['id'], 250); ok('own message can be removed', q.E("X.S.messages.length") == n - 1)
    # ---- tasks: every week makes the next one
    q.act('new:task', 300); q.fills({'title': 'Clean the packing table', 'assignee': 'local', 'due': T, 'repeat': 'week'}); q.save(); tid = q.E("X.S.tasks.find(t => t.title === 'Clean the packing table').id"); q.act('go:tasks'); q.act('taskdone:' + tid, 400); tt = q.E("X.S.tasks.filter(t => t.title === 'Clean the packing table').map(t => [!!t.done, t.due])"); ok('done, and the next one waits a week later', sorted(tt) == sorted([[True, T], [False, q.E("X.addDays(X.TODAY(), 7)")]]), tt)
    # ---- search and keys
    q.act('go:dashboard'); q.p.keyboard.press('/'); q.wait(120); q.p.keyboard.type('expenses', delay=10); q.wait(150); q.p.keyboard.press('Enter'); q.wait(300); ok('search box goes to a page', q.E("X.ui.view") == 'expenses', q.E("X.ui.view")); q.p.keyboard.press('Control+k'); q.wait(120); q.p.keyboard.type(no, delay=5); q.wait(150); q.p.keyboard.press('Enter'); q.wait(400); ok('and opens an order by its number', no in q.text('#dr h2')); q.p.keyboard.press('Escape'); q.wait(300); ok('Escape closes', not q.E("!!X.DRW.cfg")); q.p.keyboard.press('n'); q.wait(300); ok('n opens “add”', q.E("!!document.querySelector('.sheet-c')")); q.p.keyboard.press('Escape'); q.wait(300); q.p.keyboard.press('?'); q.wait(300); ok('? explains the page', 'Expenses' in q.text('.sheet-c')); q.p.keyboard.press('Escape'); q.wait(300)
    # ---- unsaved typing
    q.act('new:expense', 350); q.fills({'amount': 500}); q.p.keyboard.press('Escape'); q.wait(120); ok('typing is not thrown away without asking', 'Close without saving' in q.text('#dr')); q.btn('Keep editing', '#drFoot'); ok('still there', q.E("document.querySelector('#drForm [name=amount]').value") == '500'); q.p.click('#side [data-act^="go:"], #side [data-act^="space:"]', force=True) if False else q.act('go:stock', 150); ok('also when leaving for another page', 'Close without saving' in q.text('#dr') and q.E("X.ui.view") == 'expenses'); q.btn('Discard', '#drFoot', 400); ok('then it moves on', q.E("X.ui.view") == 'stock' and not q.E("!!X.DRW.cfg"))
    # ---- learn and tour
    q.act('go:learn', 200); L = q.E("X.LESSONS.map(l => [l.k, l.t, l.steps.length])"); ok('16 lessons', len(L) == 16, L); bad = []
    for k, tl, n in L:
        q.act('lesson:' + k, 80); tx = q.text()
        if tl not in tx or any(w in tx for w in ('undefined', 'NaN', '[object')): bad.append(k)
        q.act(f'tour:{k}', 460)
        for i in range(n + 1):
            if not q.E("X.TOUR.on"): break
            b = q.E("(() => { const t = document.querySelector('#tour .tip'); if (!t) return null; const r = t.getBoundingClientRect(); return [t.innerText.slice(0, 80), r.left, r.top, r.right, r.bottom]; })()")
            if not b or 'undefined' in b[0]: bad.append([k, i, b])
            q.act('tournext', 420)
        q.act('tourend', 60) if q.E("X.TOUR.on") else None
        q.E("(X.DRW.cfg && (X.DRW.cfg.onSave = null, X.ACT.drclose()), document.querySelector('.sheet-c') && X.ACT.sheetclose(), 1)"); q.wait(120)
    ok('every lesson and its tour runs', not bad, bad[:6]); q.act('go:learn', 150); q.act('lesson:' + L[0][0], 100); q.act(f'lstep:{L[0][0]}:0', 150); ok('ticking a step is remembered', q.E(f"Object.values(X.learnProgress()['{L[0][0]}'].steps).filter(Boolean).length") >= 1)
    # ---- see it as each role
    for r in ('manager', 'accounts', 'staff', 'listing'):
        if not q.E(f"X.PAGES && !!document"): break
        q.act('viewas:' + r, 300); n = q.E("X.PAGES.filter(p => X.canPage(p.k)).length"); bad = []
        for v in q.E("X.PAGES.filter(p => X.canPage(p.k)).map(p => p.k)"):
            q.act('go:' + v, 70); tx = q.text()
            if any(w in tx for w in ('undefined', 'NaN', '[object')) or len(tx) < 20: bad.append(v)
        e = q.errs(); c = q.E("[X.allow('costs'), X.allow('salaries'), X.canPage('payroll'), X.canPage('pnl'), X.canPage('access') || X.canPage('team')]"); ok(f'as {r}: {n} pages, all fine', not bad and not e and 5 < n < 70, [bad, e]); print('      costs, salaries, payroll, profit, access:', c); q.shot('role-' + r)
        if r == 'staff':
            q.act('go:catalogue', 100); tx = q.text(); ok('staff never see cost or profit', not c[0] and not c[3] and 'Margin' not in tx, tx[:300]); q.act('open:product:demo-p1', 300); ok('not on the product either', 'Cost price' not in q.text('#dr')); q.close_form(); q.act('open:order:' + q.E("X.S.orders.find(o => o.status === 'delivered').id"), 300); ok('nor on an order', 'Left for you' not in q.text('#dr')); q.btn('Request delete', '#drFoot', 100) if q.E("[...document.querySelectorAll('#drFoot button')].some(b => /Request delete/.test(b.textContent))") else None; tx = q.text('#drFoot'); ok('staff can only ask to delete', 'approve deletions' in tx, tx); q.p.fill('#delReason', 'typed twice'); q.btn('Send request', '#drFoot', 400); d = q.E("X.S.bin.find(b => b.status === 'pending' && b.reason === 'typed twice')"); ok('the request waits, the order stays', d and q.E(f"!!X.S.orders.find(o => o.id === '{d['docId']}')"), d)
        q.act('viewas:', 200)
    q.act('delno:' + d['id'], 300); ok('CEO turns it down: the order stays', q.E(f"X.S.bin.find(b => b.id === '{d['id']}').status") == 'rejected' and q.E(f"!!X.S.orders.find(o => o.id === '{d['docId']}')")); p2 = q.E("X.S.bin.find(b => b.status === 'pending')"); 
    if p2: q.act('delyes:' + p2['id'], 400); ok('CEO approves another: gone, and can come back', not q.E(f"X.S['{p2['col']}'].some(o => o.id === '{p2['docId']}')")); q.act('restore:' + p2['id'], 400); ok('brought back', q.E(f"X.S['{p2['col']}'].some(o => o.id === '{p2['docId']}')"))
    # ---- links from the website footer and old bookmarks
    for h, v in (('checkin', 'checkin'), ('packing', 'packing'), ('oms', 'oms'), ('orders', 'custom'), ('inventory', 'stock'), ('claims', 'returns'), ('finance', 'pnl'), ('hr', 'people')):
        q.p.evaluate(f"location.hash = '#{h}'"); q.wait(150); g = q.E("X.ui.view"); ok(f'#{h} opens {v}', g == v, g)
    # ---- clear the practice data: nothing made up stays, my own records do
    q.act('new:brand', 300); q.fills({'name': 'My real brand', 'code': 'MRB'}); q.save(); q.act('democlear', 1500); left = q.E("Object.entries(X.S).filter(([k, v]) => Array.isArray(v) && k !== 'members').map(([k, v]) => [k, v.filter(x => x.demo).length, v.length]).filter(x => x[2])"); ok('practice data is gone, my brand stays', all(x[1] == 0 for x in left) and q.E("X.S.brands.length") == 1, left)
    print('   errors:', q.errs()); q.close()
run(main)
