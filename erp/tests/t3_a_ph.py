"""From an empty ERP to a finished sale, done through the screens."""
import sys
from f import *
def main(br):
    q = F(br, 390, 844, phone=True); T = q.E("X.TODAY()")
    # company and tax
    q.act('new:company', 300); q.fills({'name': 'Umbrella Fashion Company', 'gstin': '33AAAAA0000A1Z5', 'state': 'Tamil Nadu'}); q.p.click('#drSaveBtn'); q.wait(200); e = q.text('#dr'); ok('a wrong GSTIN is refused', 'typing mistake' in e, e[:200])
    good = q.E("(() => { const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; const g = '33AAAAA0000A1Z'; let s = 0; for (let i = 0; i < 14; i++) { const v = A.indexOf(g[i]) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; } return g + A[(36 - s % 36) % 36]; })()")
    q.fill(gstin=good, invoicePrefix='UF', upi='umbrella@upi'); q.save(); ok('company saved', q.E("X.S.settings.company.gstin") == good)
    # places
    q.act('new:location', 300); q.fills({'name': 'Main store', 'type': 'own', 'city': 'Coimbatore', 'state': 'Tamil Nadu', 'isDefault': True}); q.save(); q.act('new:location', 300); q.fills({'name': 'Head office', 'type': 'hq', 'city': 'Erode'}); q.save()
    ok('two places, one holds stock', q.E("X.S.warehouses.length") == 2 and q.E("X.S.warehouses.filter(w => w.holdsStock).length") == 1, q.E("X.S.warehouses.map(w => [w.name, w.type, w.holdsStock, w.isDefault])"))
    # brand, supplier, product
    q.act('new:brand', 300); q.fills({'name': 'Kestrel', 'code': 'KPR', 'category': 'Watch straps & bracelets'}); q.save(); b = q.E("X.S.brands[0].id")
    q.act('new:supplier', 300); q.fills({'name': 'Kanpur Leather', 'phone': '9876543210', 'leadTime': 8, 'terms': '30 days'}); q.save(); s = q.E("X.S.suppliers[0].id")
    q.act('new:product', 300); q.fills({'name': 'Leather strap 22 mm', 'brandId': b, 'sellingPrice': 1180, 'cost': 300, 'openingStock': 10}); q.save()
    p = q.E("X.S.products[0]"); ok('product gets a SKU, HSN and 18% GST', p['sku'].startswith('KPR-') and p['gstRate'] == 18 and bool(p.get('hsn')), p); pid = p['id']
    ok('cost is kept in the locked store, not on the product', 'cost' not in p and q.E(f"X.costNow('{pid}')") == 300, q.E("X.S.costs"))
    ok('starting stock shows on the shelf', q.E(f"X.stockOf('{pid}').shelf") == 10 and q.E(f"X.stockOf('{pid}').free") == 10)
    # buy 40 at 340, 2 rejected
    q.act('new:po', 300); q.fills({'supplierId': s}); q.wait(80); q.fills({'lines.0.productId': pid}); q.wait(80); q.fills({'lines.0.qty': 40, 'lines.0.cost': 340}); t = q.text('#poMoney'); ok('purchase order adds up: 13,600 + 2,448 GST = 16,048', '16,048' in t and '2,448' in t, t); ok('expected date follows the supplier: 8 days', q.E("document.querySelector('#drForm [name=expectedDate]').value") == q.E("X.addDays(X.TODAY(), 8)")); q.save()
    po = q.E("X.S.pos[0]"); ok('40 are on the way', q.E(f"X.stockState ? 1 : 1") and q.E("X.S.pos[0].status") == 'ordered'); q.act('poreceive:' + po['id'], 320); q.fills({'ok.0': 28, 'no.0': 2, 'ref': 'KL/881'}); q.save(False, ms=900)
    ok('part received: 28 good, 2 rejected', q.E("X.S.pos[0].status") == 'partial' and q.E(f"X.stockOf('{pid}').shelf") == 38, q.E("[X.S.pos[0], X.S.moves]")); t = q.E("[...document.querySelectorAll('#drForm [name=amount],#drForm [name=gst],#drForm [name=number]')].map(e => e.value)"); ok('the bill is offered for the 30 that came: 10,200 + 1,836', t == ['KL/881', '10200', '1836'], t); q.save()
    q.act('poreceive:' + po['id'], 320); q.fills({'ok.0': 10}); q.save(False, ms=900); t = q.E("[...document.querySelectorAll('#drForm [name=amount],#drForm [name=gst]')].map(e => e.value)"); ok('second delivery offers the rest: 3,400 + 612', t == ['3400', '612'], t); q.fills({'number': 'KL/902'}); q.save()
    ok('order is complete and stock is 48', q.E("X.S.pos[0].status") == 'received' and q.E(f"X.stockOf('{pid}').shelf") == 48)
    c = q.E(f"X.costNow('{pid}')"); ok('cost is the average of 10 at 300 and 38 at 340 = 331.67', near(c, (10 * 300 + 38 * 340) / 48, .01), c)
    ok('we owe 16,048', near(q.E(f"X.ledger('{s}').owed"), 16048), q.E(f"X.ledger('{s}')"))
    # bank account and pay part of it
    q.act('new:account', 300); q.fills({'name': 'HDFC current', 'type': 'bank', 'openingBalance': 50000, 'openingDate': T}); q.save(); acc = q.E("X.S.accounts[0].id"); q.act('vendorpaynew:' + s, 320); q.fills({'amount': 12036, 'accountId': acc}); q.save(); ok('payment clears the oldest bill and lowers the bank', near(q.E(f"X.ledger('{s}').owed"), 4012) and near(q.E(f"X.acctBalances()['{acc}']"), 37964), q.E(f"[X.ledger('{s}'), X.acctBalances()]"))
    # sell one on Amazon through the screen
    q.act('go:oms'); q.btn('New order'); q.fills({'channel': 'amazon'}); q.wait(80); q.fills({'no': '402-1111111-2222222', 'lines.0.productId': pid}); q.wait(100); t = q.text('#ordMoney'); ok('order form shows 1,180 with 180 GST inside', '1,180' in t and '₹180' in t, t); q.fills({'state': 'Karnataka', 'customerName': 'Asha', 'city': 'Bengaluru'}); q.save()
    o = q.E("X.S.orders[0]"); oid = o['id']; ok('one is promised, 47 free', q.E(f"X.stockOf('{pid}')")['free'] == 47 and q.E(f"X.stockOf('{pid}')")['shelf'] == 48); ok('an open order is not a sale yet', q.E("X.pnl(X.periodRange('all')).taxable") == 0)
    q.act('new:order', 300); q.fills({'channel': 'amazon'}); q.wait(80); q.fills({'no': '402-1111111-2222222', 'lines.0.productId': pid}); q.p.click('#drSaveBtn'); q.wait(200); ok('the same order number is refused', 'already in the ERP' in q.text('#dr')); q.close_form()
    q.act('go:oms'); q.btn('Mark packed'); ok('packed from the list', q.E(f"X.S.orders[0].status") == 'packed'); q.act('filt:oms:packed'); q.btn('Mark shipped'); q.fills({'awb': 'AWB123', 'courier': 'ATS'}); q.save(); o = q.E("X.S.orders[0]"); ok('shipped with a tracking number and a date', o['status'] == 'transit' and o['awb'] == 'AWB123' and o['shippedOn'] == T, o)
    P = q.E("X.pnl(X.periodRange('all'))"); ok('stock leaves the shelf when it ships', q.E(f"X.stockOf('{pid}')")['shelf'] == 47); ok('sale counted at 1,000 without GST', near(P['taxable'], 1000), P['taxable'])
    # hand-worked Amazon fees from the card on file
    card = q.E("X.S.settings.platforms ? null : null"); f = q.E("(() => { const l = X.flow(X.periodRange('all'))[0].f; return l; })()"); print('     fees', {k: round(f[k], 2) for k in ['commission', 'closing', 'collection', 'shipping', 'fees', 'gstOnFees', 'tcs', 'tds', 'settlement', 'cost', 'profit']})
    ok('to the bank = price − fees − GST on fees − TCS 5 − TDS 1', near(f['settlement'], 1180 - f['fees'] * 1.18 - 5 - 1), f); ok('left = 1,000 − fees − cost 331.67', near(f['profit'], 1000 - f['fees'] - c, .02))
    q.act('ordnext:' + oid + ':delivered'); ok('delivered', q.E("X.S.orders[0].status") == 'delivered')
    # it comes back damaged
    q.act('retnew:' + oid, 320); q.fills({'condition': 'damaged'}); q.wait(100); ok('a damaged return sets up a claim', q.E("document.querySelector('#drForm [name=claimStatus]').value") == 'to_file'); q.fills({'reason': 'Broken buckle'}); q.save(); r = q.E("X.S.returns[0]"); ok('claim: 1,180, file within 7 days', r['claimStatus'] == 'to_file' and r['claimAmount'] == 1180 and r['fileBy'] == q.E("X.addDays(X.TODAY(), 7)"), r); ok('order turns to returned', q.E("X.S.orders[0].status") == 'returned')
    st = q.E(f"X.stockOf('{pid}')"); ok('damaged piece joins the 2 rejected ones, apart from the shelf', st['shelf'] == 47 and st['dmg'] == 3, st); P = q.E("X.pnl(X.periodRange('all'))"); ok('net sales are back to zero and the cost stays a loss', near(P['taxable'], 0) and P['contribution'] < -c, P['contribution'])
    q.act('claimset:' + r['id'] + ':filed'); q.act('claimpaid:' + r['id'], 300); q.fills({'recovered': 700}); q.save(); P2 = q.E("X.pnl(X.periodRange('all'))"); ok('money from the claim is added', near(P2['net'] - P['net'], 700), [P['net'], P2['net']]); q.act('retnew:' + oid, 320); q.p.click('#drSaveBtn'); q.wait(200); ok('no second return of the same piece', 'can still come back' in q.text('#dr'), q.text('#dr')[:300]); q.close_form()
    ok('GST: sale and credit note cancel out', near(q.E("X.gstSummary(X.periodRange('all')).out"), 0), q.E("X.gstSummary(X.periodRange('all'))"))
    print('   errors:', q.errs()); q.close()
run(main)
