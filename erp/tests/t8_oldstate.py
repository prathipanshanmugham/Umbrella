"""What the old version left on the phone (last page, period, report, theme, lessons, read marks) must not trip the new one."""
import sys, json
from h import *
V = """approvals brands calculator catalogue ceo chat checkin claims connections customers d2c daily dashboard finance hr inventory learn locations logs marketing oms orders packing recon reports users """.split(); PR = """month lastmonth 30d quarter fy lastfy all custom""".split() + ['nonsense']; RP = """""".split() + ['nonsense']
def main(br):
    bad = []
    combos = [(v, 'all', '30d', 'brand', 'light') for v in V] + [('reports', 'v:Watches', p, 'brand', 'dark') for p in PR] + [('reports', 'gone_id', 'month', r, 'auto') for r in RP] + [('nonsense', 'gone_id', 'nonsense', 'nonsense', 'nonsense')]
    q = P(br); 
    for v, b, p, r, t in combos:
        q.p.evaluate("s => { localStorage.clear(); localStorage.setItem('uf-erp-ui', s); localStorage.setItem('uf-learn:local', JSON.stringify({ start: { steps: { 0: 1, 1: true } }, ceo: { done: true }, gone: 5 })); localStorage.setItem('uf-chat-read:local', JSON.stringify({ general: '2026-12-21T10:00:00Z', 'b:x': 1 })); }", json.dumps(dict(view=v, brand=b, period=p, report=r, theme=t)))
        q.p.goto(URL); q.p.reload(); q.p.wait_for_function("window.__erp && window.__erp.allReady && window.__erp.allReady()", timeout=20000); q.wait(80); e = q.errs(); txt = q.text() if hasattr(q, 'text') else q.E("document.querySelector('#view').innerText"); now = q.E("X.ui.view")
        if e or len(txt.strip()) < 20 or 'hit a problem' in txt: bad.append((v, b, p, r, t, now, e[:2], txt[:100]))
    ok(f'{len(combos)} old states open cleanly', not bad, bad[:5]); q.act('demoload', 1500); q.act('go:learn', 200); q.act('go:chat', 300); q.act('go:reports', 200); e = q.errs(); ok('lessons, chat and reports work with old marks', not e, e[:4]); q.close()
run(main)
