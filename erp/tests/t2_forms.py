"""Open every form: new and existing, every tab, on a computer and on a phone; every sheet; every help page."""
import sys, re
from h import *
BAD = re.compile(r'(undefined|NaN|\[object|Infinity|null )')
COL = dict(acctx='acctx', account='accounts', asset='assets', attendance='attendance', bill='bills', brand='brands', campaign='campaigns', case='cases', count='counts', customer='customers', employee='employees', expense='expenses', job='jobs', launch='launches', leave='leaves', location='warehouses', move='moves', offer='offers', order='orders', payitem='payitems', payout='payouts', po='pos', product='products', recon='recons', recurring='recurring', renewal='renewals', review='reviews', supplier='suppliers', task='tasks', ticket='tickets', trademark='trademarks', vendorpay='vendorpay', video='videos')
COL['return'] = 'returns'
def look(q, tag, shot=None):
    r = q.E("(() => { const d = document.querySelector('#dr'); if (!d || d.hidden || !X.DRW.cfg) return null; const b = d.querySelector('.dr-b'); return { t: d.innerText, over: b.scrollWidth - b.clientWidth, foot: d.querySelector('.dr-f').innerText, title: d.querySelector('h2').innerText }; })()")
    e = q.errs(); bad = []
    if e: bad.append(e[:3])
    if r is None: bad.append('no drawer')
    else:
        m = BAD.search(r['t']);
        if m: bad.append(repr(r['t'][max(0, m.start() - 50):m.start() + 40]))
        if r['over'] > 1: bad.append(f"overflow {r['over']}")
        if not r['title'].strip(): bad.append('no title')
    if bad: print('  FAIL', tag, bad)
    if shot: q.shot(shot)
    return not bad
def tabs(q, tag):
    ok_ = True; n = q.E("document.querySelectorAll('#dr [data-act^=\"drtab:\"]').length")
    for i in range(1, n): q.act(f'drtab:{i}', 60); ok_ &= look(q, f'{tag} tab {i}')
    return ok_
def forms(q, tag, shots=False):
    kinds = q.E("Object.keys(X.EDIT)"); bad = 0
    skip = {'group', 'variants', 'merge', 'raise', 'setmin', 'setcost', 'saveprices', 'bulkedit', 'bulkmove', 'labels', 'receive', 'jobfinish', 'payall', 'orderpay', 'ship', 'renewed', 'recpay', 'recorder', 'import', 'video', 'recon', 'bankline', 'matchrule', 'missorders', 'stockdiff', 'closemonth', 'connection'}
    for k in kinds:
        if k in skip: continue
        q.act('new:' + k, 160); s = f'{tag}-new-{k}' if shots else None; good = look(q, f'{tag} new {k}', s); good = tabs(q, f'{tag} new {k}') and good if q.E("!!X.DRW.cfg") else good; bad += not good; q.E("(X.DRW.start = '', X.DRW.cfg && (X.DRW.cfg.onSave = null), X.ACT.drclose(), 1)"); q.wait(60)
    for k, c in COL.items():
        ids = q.E(f"X.S['{c}'].slice(0, 1).concat(X.S['{c}'].slice(-1)).map(r => r.id)")
        for id in dict.fromkeys(ids): q.act(f'open:{k}:{id}', 160); s = f'{tag}-open-{k}' if shots else None; good = look(q, f'{tag} open {k} {id}', s); good = tabs(q, f'{tag} open {k}') and good if q.E("!!X.DRW.cfg") else good; bad += not good; q.E("(X.DRW.cfg && (X.DRW.cfg.onSave = null), X.ACT.drclose(), 1)"); q.wait(60)
    # the ones that need something
    q.X("await X.mxPractice(); const l = X.S.bank.filter(b => b.st === 'o'); await X.bankDecide(l[0].id, { make: { col: 'expense', category: 'Office & misc', vendor: 'Load van' }, how: 'hand' }, { has: 'LOAD VAN', dir: 'out', what: 'expense', category: 'Office & misc', vendor: 'Load van' });", 500)
    more = {**{'bank-' + w: "X.EDIT.bankline(X.S.bank.find(b => b.st === 'o' && b.amt %s 0).id); X.EXF.set({ what: '%s' })" % (s, w) for s, ws in (('<', ('expense', 'vendorpay', 'transfer', 'acctx', 'recurring', 'payroll', 'link', 'skip')), ('>', ('payouts', 'orders'))) for w in ws}, 'bankdone': "X.EDIT.bankline(X.S.bank.find(b => b.st === 'm').id)", 'bankbooked': "X.EDIT.bankline(X.S.bank.find(b => b.st === 'b').id)", 'matchrule': "X.EDIT.matchrule(X.S.rules[0].id)", 'closemonth': "X.EDIT.closemonth(X.addDays(X.TODAY().slice(0, 7) + '-01', -1).slice(0, 7))", **{'recon-' + k: "X.EDIT.recon(X.S.recons.find(r => r.kind === '%s').id)" % k for k in ('pay', 'bank', 'gst2b')}, 'group': "X.EDIT.group('demo-g1')", 'group1': "X.EDIT.group('demo-g1', { tab: 1 })", 'group2': "X.EDIT.group('demo-g2', { tab: 2 })", 'group3': "X.EDIT.group('demo-g2', { tab: 3 })", 'group4': "X.EDIT.group('demo-g2', { tab: 4 })", 'variants2': "X.EDIT.variants('demo-p6')", 'newvary': "X.EDIT.product(undefined, { vary: true })", 'merge': "X.EDIT.merge(['demo-p7', 'demo-p8'])", 'raise': "X.EDIT.raise(['demo-p11', 'demo-p4', 'demo-p6'], { aim: 'own', pct: 60 })", 'setmin': "X.EDIT.setmin(['demo-p1'])", 'setcost': "X.EDIT.setcost(['demo-p1', 'demo-p2'])", 'saveprices': "X.ACT.calc('price', 'demo-p6'); X.EDIT.saveprices()", 'variants': "X.EDIT.variants('demo-p3')", 'bulkedit': "X.EDIT.bulkedit(['demo-p1','demo-p2'])", 'bulkmove': "X.EDIT.bulkmove(['demo-p1','demo-p2'])", 'labels': "X.EDIT.labels(['demo-p1','demo-p2'])", 'receive': "X.EDIT.receive('demo-po4')", 'jobfinish': "X.EDIT.jobfinish('demo-j2')", 'orderpay': "X.EDIT.orderpay('demo-m2')", 'ship': "X.EDIT.ship(X.S.orders.find(o => o.status === 'packed').id)", 'renewed': "X.EDIT.renewed('demo-rn0')", 'recpay': "X.EDIT.recpay('demo-r4')", 'recorder': "X.EDIT.recorder('pack')", 'recorder2': "X.EDIT.recorder('pack', X.S.orders.find(o => o.status === 'new').id)", 'recorder3': "X.EDIT.recorder('unbox', '', 'demo-r5')", 'payall': "await X.runPayroll(X.TODAY().slice(0, 7)); await new Promise(r => setTimeout(r, 200)); X.EDIT.payall(X.TODAY().slice(0, 7))", 'import': "X.EDIT.import('orders')", 'import2': "X.EDIT.import('products')", 'import3': "X.EDIT.import('stock')", 'import4': "X.EDIT.import('customers')", 'import5': "X.EDIT.import('expenses')", 'startbrands': "X.EDIT.startbrands()", 'return2': "X.EDIT.return(undefined, { orderId: X.S.orders.find(o => o.status === 'delivered').id })", 'quote': "X.ACT.newquote()"}
    for k, js in more.items(): q.X(js + ';', 170); s = f'{tag}-x-{k}' if shots else None; bad += not look(q, f'{tag} {k}', s); q.E("(X.DRW.cfg && (X.DRW.cfg.onSave = null), X.ACT.drclose(), 1)"); q.wait(60)
    ok(f'{tag}: every form opens', bad == 0, bad)
def sheets(q, tag):
    bad = 0
    for k in ['menu', 'create', 'bell', 'account']:
        q.act(k, 260); t = q.E("(document.querySelector('.sheet-c') || {}).innerText || ''"); e = q.errs()
        if e or len(t) < 30 or BAD.search(t): bad += 1; print('  FAIL sheet', k, e, t[:100])
        q.shot(f'{tag}-sheet-{k}'); q.act('sheetclose', 240)
    for k in q.E("X.PAGES.map(p => p.k)"):
        q.act('go:' + k, 60); q.act('help', 60); t = q.E("(document.querySelector('.sheet-c') || {}).innerText || ''")
        if len(t) < 60 or BAD.search(t): bad += 1; print('  FAIL help', k, t[:80])
        q.act('sheetclose', 200)
    q.p.keyboard.press('/') if tag == 'desk' else q.act('cmd'); q.wait(150); q.p.keyboard.type('mesh', delay=20); q.wait(150); n = q.E("X.PAGES && document.querySelectorAll('#cmd .cmd-i').length"); q.shot(f'{tag}-cmd'); q.p.keyboard.press('Escape'); q.wait(80); ok(f'{tag}: search finds things', n >= 2, n); ok(f'{tag}: sheets and help', bad == 0 and not q.errs(), bad)
def main(br):
    q = P(br); q.act('demoload', 1500); q.errs(); forms(q, 'desk', '-s' in sys.argv); sheets(q, 'desk'); q.close()
    if '-p' in sys.argv: q = P(br, 390, 844, phone=True); q.act('demoload', 1500); q.errs(); forms(q, 'ph', '-s' in sys.argv); sheets(q, 'ph'); q.close()
run(main)
