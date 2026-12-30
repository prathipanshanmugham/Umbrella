"""Every kind of paper, looked at page by page."""
import sys, base64, io
from live import *
import pypdfium2
OUT = SHOTS
def pdf_wait(q, n=1, ms=20000): q.p.wait_for_function(f"window.__saved.length >= {n}", timeout=ms); q.wait(150); return q.p.evaluate("window.__saved.splice(0)")
def main(br):
    w = World(br); o = w.open('owner'); o.act('demoload', 100); o.p.wait_for_function("document.querySelector('#toast').textContent.includes('Practice data is in')", timeout=60000); o.wait(700); w.s.evaluate("() => put('settings/company', { name: 'Umbrella Fashion Company', legalName: 'Umbrella Fashion Company LLP', gstin: '33AAAAA0000A1ZX', state: 'Tamil Nadu', address: '12 Mill Road, Erode 638001', phone: '98765 43210', invoicePrefix: 'UF', upi: 'umbrella@upi' })"); o.wait(300)
    G = lambda js: o.E(js); wo = G("X.S.orders.find(x => x.channel === 'website' && x.status === 'delivered').id"); jobs = [('invoice', f"X.ACT.invoice('{wo}')"), ('quote', "X.ACT.slip(X.S.orders.find(x => x.status === 'quote').id)"), ('slip', "X.ACT.slip(X.S.orders.find(x => x.status === 'new').id)"), ('picklist', "X.ACT.picklist()"), ('po', "X.ACT.popdf('demo-po4')"), ('labels', None), ('ceo', "X.ACT.ceopdf()"), ('daily', "X.ACT.dailypdf(X.addDays(X.TODAY(), -1))"), ('pnl', "X.ACT.pnlpdf()"), ('report', "(X.ui.report = 'sales_platform', X.ACT.reppdf())"), ('letter', "X.ACT.letter('offer', 'demo-e1')"), ('payslip', None), ('slips30', "(X.S.orders.slice(0, 30).forEach(o => X.ui.sel.oms = (X.ui.sel.oms instanceof Set ? X.ui.sel.oms : new Set()).add(o.id)), X.ACT.bulkslips())"), ('salesreport', "(X.ui.report = 'orders', X.ui.period = 'fy', X.bump(), X.ACT.reppdf())")]
    imgs = []
    for name, js in jobs:
        try:
            if name == 'labels': o.p.evaluate("window.__erp.EDIT.labels(['demo-p1', 'demo-p2', 'demo-p6'])"); o.wait(350); o.p.click('#drSaveBtn')
            elif name == 'payslip': o.p.evaluate("window.__erp.runPayroll(window.__erp.addDays(window.__erp.TODAY(), -30).slice(0, 7))"); o.wait(900); o.p.evaluate("window.__erp.ACT.payslip(window.__erp.S.payroll[0].id)")
            else: o.p.evaluate("() => { const X = window.__erp; " + js + "; }")
            f = pdf_wait(o, ms=90000)[0]; b = base64.b64decode(f['b64']); d = pypdfium2.PdfDocument(b); open(f'{FILES}{name}.pdf', 'wb').write(b)
            for k in range(min(3, len(d))): d[k].render(scale=1.3).to_pil().convert('RGB').save(OUT + f'pdf-{name}-{k}.png')
            im = d[0].render(scale=1).to_pil(); ink = sum(1 for p in im.convert('L').resize((100, 140)).tobytes() if p < 200); ok(f'{name}: {f["name"]}, {len(d)} page(s), {len(b) // 1024} KB', f['name'].endswith('.pdf') and ink > 60, ink)
        except Exception as e: ok(name, False, [str(e)[:300], o.toast(), o.errs()[:3]])
        o.E("(X.DRW.cfg && (X.DRW.cfg.onSave = null, X.ACT.drclose()), 1)"); o.wait(240)
    print('   errors:', o.errs())
run(main)
