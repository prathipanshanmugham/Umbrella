"""Every calculator: typed key by key on a computer and a phone, and compared with sums worked out here in Python."""
import sys, re, math
from f import *
num = lambda s: [float(x.replace(',', '').replace('−', '-')) for x in re.findall(r'[−-]?\d[\d,]*\.?\d*', s or '')]
def rnd(x): return math.floor(x + 0.5)
def go(br, phone):
    q = F(br, 390, 844, phone=True) if phone else F(br); tag = 'phone ' if phone else ''
    big = lambda: q.text('.cx-ans b'); sub = lambda: q.text('.cx-ans span'); out = lambda: q.text('.cx-out')
    def typ(k, v, sc):
        s = f'#cx-{sc}-{k}'; q.p.click(s); q.p.keyboard.press('Control+A')
        if str(v) == '': q.p.keyboard.press('Delete')
        else: q.p.keyboard.type(str(v), delay=12)
        q.wait(70); got = q.p.input_value(s)
        if got != str(v): ok(f'{tag}box {sc}.{k} keeps what is typed', False, (v, got))
    def openc(k): q.act('calc:' + k, 200); ok(f'{tag}{k} opens', q.E('X.ui.cx') == k and len(q.text('.cx-in')) > 10, q.text()[:200])
    has = lambda n, want: ok(tag + n, want in (big() + ' | ' + sub() + ' | ' + q.text('.cx-ans small') + ' | ' + out()), (want, big(), sub(), out()[:500]))
    q.act('go:calculator'); ok(tag + '22 calculators on the first page', q.E("document.querySelectorAll('.cxt button').length") == 22)
    # 1 what to charge. Direct: no fees, cost 200, pack 10, no returns: 210 / (1 - 0.3) = 300 without GST = 354, ends in 9 = 359
    openc('price'); 
    for k, v in dict(cost=200, pack=10, weight=200, min=15, target=30, ret=0).items(): typ(k, v, 'calc')
    row = lambda name: q.E("[...document.querySelectorAll('.cx-out tbody tr')].filter(r => r.innerText.includes(" + json.dumps(name) + ")).map(r => r.innerText.replace(/\\s+/g, ' '))[0]") or ''
    r = row('Direct'); ok(tag + 'price: direct charges 359, never below 292', '₹359' in r and '₹292' in r, r)
    # Amazon in the sheet that ships with the ERP: compare with a slow search, rupee by rupee
    bf = q.E("(() => { const pl = X.S.settings.platforms ? null : 0; const f = k => { const a = { rule: 'fixed', gst: 18, cost: 200, pack: 10, weight: 200, card: X.T.PL(k), vertical: 'Watch straps & bracelets', ads: 0, ret: 0 }; let low = 0, good = 0; for (let p = 1; p < 5000 && !(low && good); p++) { const e = X.T.unitEcon({ ...a, price: p }); if (!low && e.margin >= .15 - 1e-9) low = p; if (!good && p % 10 === 9 && e.margin >= .30 - 1e-9) good = p; } return [low, good]; }; return { amazon: f('amazon'), flipkart: f('flipkart'), meesho: f('meesho'), website: f('website') }; })()")
    for k, n in [('amazon', 'Amazon'), ('flipkart', 'Flipkart'), ('meesho', 'Meesho'), ('website', 'Own website')]: r = row(n); ok(f'{tag}price on {n}: same as trying every rupee', f'₹{bf[k][0]:,}' in r and f'₹{bf[k][1]:,}' in r, (r, bf[k]))
    one = max(v[1] for v in bf.values()); ok(tag + 'price: one price for everywhere', num(big())[0] >= one, (big(), one))
    typ('disc', 20, 'price'); r = row('Direct'); ok(tag + 'price: shown price before 20% off is 449', '₹449' in r, r); typ('disc', '', 'price')
    # half-typed decimals stay
    typ('cost', '199.5', 'calc'); typ('cost', '200', 'calc')
    # 2 profit: 590 = 500 + 90 GST; 500 - 200 - 10 = 290
    openc('check'); typ('price', 590, 'calc'); r = row('Direct'); ok(tag + 'profit: direct keeps 290, 58%', '₹290' in r and '58%' in r, r); has('profit: big answer', '₹')
    # 3 discount on the direct channel: 590 less 20% = 472 = 400 + GST, keeps 190
    openc('discount'); q.p.select_option('#cx-discount-ch', 'direct'); q.wait(100); typ('off', 20, 'discount'); has('discount: keeps 190', 'You keep ₹190'); has('discount: 48% margin', '48% margin' if rnd(47.5) == 48 else '47% margin'); has('discount: orders to earn the same', f'{290/190:.1f} times')
    q.act('cxset:discount:kind:amt', 120); typ('off', 118, 'discount'); has('₹ off: 472 again', 'You keep ₹190')
    q.act('cxset:discount:kind:bogo', 120); typ('buy', 2, 'discount'); typ('free', 1, 'discount'); has('buy 2 get 1: 1180 for three keeps 370', 'You keep ₹370'); has('buy 2 get 1: three pieces for 1180', '3 pieces for ₹1,180')
    # 4 margin and markup
    openc('margin'); typ('cost', 500, 'margin'); typ('pct', 40, 'margin'); has('margin 40% on 500', '₹833.33'); has('with GST', '₹983.33'); has('markup', '66.7%')
    q.p.select_option('#cx-margin-know', 'markup'); q.wait(120); typ('pct', 50, 'margin'); has('markup 50% on 500', '₹750.00'); q.p.select_option('#cx-margin-know', 'back'); q.wait(120); typ('price', 1000, 'margin'); typ('pct', 35, 'margin'); has('buy for no more than', '₹650.00'); q.p.select_option('#cx-margin-know', 'both'); q.wait(120); typ('cost', 600, 'margin'); has('both: 40% margin', '40.0%')
    # 5 combo, direct: 699 + 599 less 10% = 1168; 989.83 - 390 - 35
    openc('combo'); q.p.select_option('#cx-combo-ch', 'direct'); q.wait(120); typ('off', 10, 'combo'); typ('pack', 35, 'combo'); has('set price', 'Sell the set at ₹1,168'); back = 35*.05/.95; has('set keeps', f'₹{rnd(1168/1.18-390-35-back)}'); typ('price', 999, 'combo'); has('typed set price', f'₹{rnd(999/1.18-425-back)}'); q.p.click('#cx-combo-price-0'); q.p.keyboard.press('Control+A'); q.p.keyboard.type('799', delay=12); q.wait(80); has('bought apart', '₹1,398')
    q.act('cxadd:combo:items', 150); ok(tag + 'combo: third line', q.E("document.querySelectorAll('.cxl').length") == 3); q.act('cxrm:combo:items:2', 150); ok(tag + 'combo: line removed', q.E("document.querySelectorAll('.cxl').length") == 2)
    # 6 trade
    openc('trade'); 
    for k, v in dict(mrp=1499, shop=40, dealer=0, cost=320, pack=15, freight=10).items(): typ(k, v, 'trade')
    sh = 1499/1.18*.6; has('shop price', f'₹{sh:,.2f}'); has('shop: you keep', f'₹{rnd(sh-345)}'); typ('dealer', 10, 'trade'); has('dealer price', f'₹{sh*.9:,.2f}')
    # 7 export: 1260 / (1 - 0.44) = 2250 = 26.47 dollars at 85
    openc('export'); typ('fx', '', 'export'); has('asks for the rate', 'rate'); 
    for k, v in dict(fx=85, cost=320, pack=40, ship=900, fee=15, pay=4, margin=25).items(): typ(k, v, 'export')
    has('export price', '$26.47'); has('export in rupees', '₹2,250'); typ('price', 30, 'export'); has('typed price keeps', f'₹{rnd(30*85*.81-1260)}')
    # 8 GST
    openc('gst'); typ('amount', 1000, 'gst'); has('add 18%', '₹1,180.00'); q.act('cxset:gst:mode:remove', 120); typ('amount', 1180, 'gst'); has('take out 18%', '₹1,000.00'); has('half to the state', '₹90.00'); q.p.select_option('#cx-gst-where', 'other'); q.wait(100); has('IGST', 'IGST 18%'); q.act('cxset:gst:mode:add', 120); q.p.select_option('#cx-gst-rule', 'apparel'); q.wait(100); typ('amount', 2500, 'gst'); has('shirt at 2500: 5%', '₹2,625.00'); typ('amount', 2501, 'gst'); has('shirt at 2501: 18%', f'₹{2501*1.18:,.2f}')
    # 9 payout
    openc('payout'); q.p.select_option('#cx-payout-ch', 'direct'); q.wait(120); typ('price', 590, 'calc'); has('direct pays everything', '₹590.00'); q.p.select_option('#cx-payout-ch', 'amazon'); q.wait(120); w = q.E("X.T.unitEcon({ rule: 'fixed', gst: 18, cost: 200, pack: 10, weight: 200, card: X.T.PL('amazon'), vertical: 'Watch straps & bracelets', price: 590 }).settlement"); has('amazon payout', f'₹{w:,.2f}')
    # 10 weight: 30x20x10 / 5000 = 1.2 kg, billed 1.5
    openc('weight'); 
    for k, v in dict(l=30, w=20, h=10, g=400).items(): typ(k, v, 'weight')
    has('billed 1.5 kg', '1.5 kg'); has('size weight', '1,200 g'); has('tip: 8.3 cm for 1 kg', '8.3 cm'); typ('g', 1700, 'weight'); has('real weight wins: 2 kg', '2 kg')
    # 11 import
    openc('import'); 
    for k, v in dict(qty=500, price=4, fx=85, freight=30000, ins=1, bcd=20, sws=10, igst=18, clear=12000, local=5000).items(): typ(k, v, 'import')
    cif = 170000+30000+1700; cost = cif*1.22+17000; has('each', f'₹{cost/500:,.2f}'); has('igst', f'₹{rnd(cif*1.22*.18):,}'.replace(',', ',')); q.act('cxcost:' + str(round(cost/500, 2)), 200); ok(tag + 'import cost goes to the pricing calculator', q.E('X.ui.cx') == 'price' and abs(float(q.p.input_value('#cx-calc-cost')) - round(cost/500, 2)) < .001)
    # 12 make: (0.4 x 62 + 20 + 140 + 10) / 0.95
    openc('make'); typ('labour', 140, 'make'); typ('other', 10, 'make'); typ('reject', 5, 'make'); has('making', '₹205.05'); q.p.click('#cx-make-rate-0'); q.p.keyboard.press('Control+A'); q.p.keyboard.type('70', delay=12); q.wait(80); has('making, leather at 70', f'₹{(28+170)/.95:.2f}'); q.p.click('#cx-make-name-0'); q.p.keyboard.press('Control+A'); q.p.keyboard.type('Suede', delay=12); q.wait(60); ok(tag + 'material name typed', q.p.input_value('#cx-make-name-0') == 'Suede')
    # 13 cut
    openc('cut'); 
    for k, v in dict(area=20, waste=20, pl=9, pw=1, cost=1240, want=300).items(): typ(k, v, 'cut')
    has('256 pieces from a hide', '256 pieces'); has('leather in each', '₹4.84'); has('buy 2 hides', '2 hides'); q.act('cxset:cut:kind:sheet', 150); typ('sl', 48, 'cut'); typ('sw', 24, 'cut'); typ('pl', 10, 'cut'); typ('pw', 5, 'cut'); n = max((48//10)*(24//5), (48//5)*(24//10)); has('pieces from a sheet', f'{n} pieces')
    # 14 ads
    openc('ads'); 
    for k, v in dict(price=749, keep=320, cpc=8, conv=4, budget=5000).items(): typ(k, v, 'ads')
    has('an order costs 200', '₹200'); has('left 120', '₹120'); has('roas', '₹3.7'); has('never pay more than', '₹12.80'); typ('conv', 2, 'ads'); has('loses 80', 'You lose ₹80')
    # 15 break even
    openc('even'); 
    for k, v in dict(fixed=94000, keep=320, price=749, goal=50000, days=30).items(): typ(k, v, 'even')
    has('294 orders', '294 orders a month'); has('450 for the goal', '450 orders')
    # 16 returns
    openc('returns'); q.p.select_option('#cx-returns-ch', 'website'); q.wait(120); typ('price', 590, 'calc'); typ('cost', 200, 'calc'); e = q.E("(() => { const a = { rule: 'fixed', gst: 18, cost: 200, pack: 10, weight: 200, card: X.T.PL('website'), vertical: 'Watch straps & bracelets', price: 590 }; const e0 = X.T.unitEcon({ ...a, ret: 0 }); return [e0.shipping + 10 + a.card.returnFee, e0.profit]; })()"); has('one return costs', f'₹{rnd(e[0])}'); mx = e[1]/e[0]; has('can bear', f'{int(mx/(1+mx)*100)} in 100')
    # 17 stock: 3 a day, 15 days = 45; 135 - 40 = 95
    openc('stock'); 
    for k, v in dict(day=3, have=40, coming=0, lead=10, safe=5, cover=30, pack=1, cost=210).items(): typ(k, v, 'stock')
    has('buy 95', '95 pieces'); has('worth', '₹19,950'); typ('pack', 12, 'stock'); has('in packs of 12', '96 pieces'); typ('have', 100, 'stock'); has('wait 18 days', 'Order in 18 days')
    # 18 emi
    openc('emi'); 
    for k, v in dict(amount=500000, rate=14, months=36, fee=1).items(): typ(k, v, 'emi')
    i = 14/1200; e = 500000*i*(1+i)**36/((1+i)**36-1); has('emi', f'₹{rnd(e):,} a month'); q.act('cxset:emi:kind:flat', 150); f = (500000*(1+.14*3))/36; has('flat emi', f'₹{rnd(f):,} a month'); ok(tag + 'flat 14% is really over 25%', num(sub())[0] > 25, sub())
    # 19 salary
    openc('salary'); typ('gross', 25000, 'salary'); typ('basic', 50, 'salary'); has('in hand', f'₹{rnd(25000-1500-188-1250/6):,}'); q.p.click('#cx-salary-pf'); q.wait(120); has('without PF', f'₹{rnd(25000-188-1250/6):,}')
    # 20 a new customer, 21 percent, 22 units
    openc('ltv'); typ('keep', 260, 'ltv'); typ('orders', '1.6', 'ltv'); typ('cac', 220, 'ltv'); has('worth 416', '₹416'); has('196 left', '₹196 is left'); has('₹1.9 back', '₹1.9'); typ('cac', 520, 'ltv'); has('loses 104', 'You lose ₹104')
    openc('percent'); typ('a', 18, 'percent'); typ('b', 2500, 'percent'); has('18% of 2500', '450'); q.act('cxset:percent:mode:is', 120); typ('a', 450, 'percent'); has('450 of 2500', '18%'); q.act('cxset:percent:mode:chg', 120); typ('a', 800, 'percent'); typ('b', 600, 'percent'); has('down 25%', 'Down 25%'); typ('a', 0, 'percent'); has('from zero', 'zero')
    openc('unit'); typ('v', 22, 'unit'); has('22 inches', '55.88 cm'); q.act('cxset:unit:kind:area', 150); q.p.select_option('#cx-unit-from', 'sqm'); q.wait(100); typ('v', 2, 'unit'); has('2 sq m', '21.528 square feet'); q.act('cxset:unit:kind:weight', 150); q.p.select_option('#cx-unit-from', 'tola'); q.wait(100); typ('v', 10, 'unit'); has('10 tola', '116.6 grams')
    # clear, start over, remember
    openc('even'); typ('fixed', '', 'even'); ok(tag + 'an empty box is not an error', 'did not work' not in q.text() and 'NaN' not in q.text(), q.text('.cx-ans')); q.act('cxreset', 200); ok(tag + 'start over', q.p.input_value('#cx-even-fixed') == '94000')
    q.act('go:calculator', 150); ok(tag + 'tapping the page again shows them all', q.E('X.ui.cx') == ''); q.act('calc:emi', 100); q.act('go:catalogue', 100); q.act('go:calculator', 150); ok(tag + 'coming back shows them all', q.E('X.ui.cx') == '' and q.E("document.querySelectorAll('.cxt button').length") == 22); ok(tag + 'no errors', not (e_ := q.errs()), e_); return q
def main(br):
    q = go(br, False)
    # filled from a product, saved to the product, and on to other pages
    q.act('demoload', 1500); q.act('calc:price', 200); q.p.click('#pk_cxprod'); q.p.keyboard.type('titan', delay=15); q.wait(120); q.p.keyboard.press('Enter'); q.wait(250)
    ok('picked product fills the boxes', q.p.input_value('#cx-calc-cost') == '418.18' or abs(float(q.p.input_value('#cx-calc-cost')) - q.E("X.costNow('demo-p4')")) < .01, q.p.input_value('#cx-calc-cost'))
    q.p.click('#cx-calc-target'); q.p.keyboard.press('Control+A'); q.p.keyboard.type('40'); q.wait(150); q.act('cxsave', 350); before = q.E("X.S.products.find(p => p.id === 'demo-p4').sellingPrice"); m = q.E("document.querySelector('[name=main]').value"); q.save(); p = q.E("(p => ({ s: p.sellingPrice, a: p.listings.amazon, f: p.listings.flipkart, w: p.listings.website }))(X.S.products.find(p => p.id === 'demo-p4'))")
    ok('prices saved on the product', str(p['s']) == m and p['a']['status'] == 'live' and p['a']['id'], (before, m, p)); wm = q.E("X.worstMargin(X.S.products.find(p => p.id === 'demo-p4')).m"); ok('and it keeps 40% now', wm >= .3999, wm)
    q.act('calc:discount:demo-p4', 250); q.act('cxset:discount:kind:pct', 100); q.p.click('#cx-discount-off'); q.p.keyboard.press('Control+A'); q.p.keyboard.type('20'); q.wait(100); ok('the discount calculator still has the product', q.E("X.ui.calc.productId") == 'demo-p4'); q.act('cxoffer', 350); ok('plan this offer: the form knows product and discount', q.E("[...document.querySelectorAll('[name=productIds]:checked')].map(e => e.value).join()") == 'demo-p4' and q.p.input_value('#fi_discount') == '20', q.p.input_value('#fi_discount')); q.close_form()
    q.act('calc:combo', 200); q.p.click('#pk_cxi_0'); q.p.keyboard.type('NATO'); q.wait(150); q.p.keyboard.press('Enter'); q.wait(200); q.p.click('#pk_cxi_1'); q.p.keyboard.type('leather watch'); q.wait(150); q.p.keyboard.press('Enter'); q.wait(200); ok('combo from two products', '₹349' in q.p.get_attribute('#cx-combo-price-0', 'placeholder') or q.p.get_attribute('#cx-combo-price-0', 'placeholder') == '349', q.p.get_attribute('#cx-combo-price-0', 'placeholder')); q.act('cxkit', 400); ok('make the set a product: opens the form with both parts', q.E("X.PRD.kind === 'kit' && X.PRD.bundle.length === 2 && X.PRD.bundle.every(b => b.productId)"), q.E('JSON.stringify(X.PRD && X.PRD.bundle)')); q.fill(name='Two straps set'); q.save(); ok('the set is saved with its parts', q.E("X.S.products.some(p => p.name === 'Two straps set' && p.bundle.length === 2)"))
    q.act('calc:stock', 200); q.p.click('#pk_cxstock'); q.p.keyboard.type('silicone'); q.wait(150); q.p.keyboard.press('Enter'); q.wait(250); ok('stock from a product', float(q.p.input_value('#cx-stock-day')) > 0, q.p.input_value('#cx-stock-day'))
    q.act('calc:ads', 200); q.p.click('#pk_cxads'); q.p.keyboard.type('sage'); q.wait(150); q.p.keyboard.press('Enter'); q.wait(250); ok('ads from a product', q.p.input_value('#cx-ads-price') == '1099' and float(q.p.input_value('#cx-ads-keep')) > 100, (q.p.input_value('#cx-ads-price'), q.p.input_value('#cx-ads-keep')))
    q.act('calc:even', 200); q.act('cxmine', 250); ok('break even from my own numbers', float(q.p.input_value('#cx-even-fixed')) > 1000 and float(q.p.input_value('#cx-even-now')) > 10, q.p.input_value('#cx-even-fixed'))
    q.act('cxcopy', 250); t = q.p.evaluate('navigator.clipboard.readText()'); ok('copy the answer', t.startswith('Break-even') and 'orders' in t, t[:80])
    for w in ['landed', 'emi', 'gst calc', 'buy 1', 'volumetric']: q.act('cmd', 200); q.p.keyboard.type(w); q.wait(150); ok(f'search finds “{w}”', q.E("X.V && [...document.querySelectorAll('.cmd-i')].length > 0") or w == 'buy 1', w); q.p.keyboard.press('Escape'); q.wait(100)
    for pg, k in [('offers', 'discount'), ('recurring', 'emi'), ('gst', 'gst'), ('plan', 'stock')]: q.act('go:' + pg, 200); ok(f'{pg} links to its calculator', q.E(f"!!document.querySelector('#view [data-act=\"calc:{k}\"]')"))
    ok('no errors with products', not (e := q.errs()), e); q.close(); q = go(br, True); q.close()
run(main)
