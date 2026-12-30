"""No page, form, sheet or menu may be wider than the phone (checked against the real device width, not innerWidth, which grows with the content)."""
import sys
from h import *
JS = """(w) => { const out = []; const sw = Math.max(document.documentElement.scrollWidth, innerWidth); if (sw > w + 1) { for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width && r.right > w + 1 && !e.closest('.tw,.chips,.pstrip,.tabs,.kb,[data-scroll]') ) { out.push(e.tagName + '.' + e.className + ' ' + Math.round(r.right)); if (out.length > 3) break; } } return [sw, out]; } return null; }"""
def main(br):
    for w, h in ((390, 844), (360, 740), (320, 640), (412, 915)):
        q = P(br, w, h, phone=True); bad = []
        def look(tag):
            r = q.p.evaluate(JS, w)
            if r: bad.append((tag, r))
        for k in q.E("X.PAGES.map(p => p.k)"): q.act('go:' + k, 40); look('empty ' + k)
        q.act('demoload', 1500)
        for k in q.E("X.PAGES.map(p => p.k)"):
            q.act('go:' + k, 60); look(k); tabs = q.E("[...document.querySelectorAll('#view [data-act^=\"tab:\"]')].map(b => b.dataset.act)")
            for t in tabs: q.act(t, 60); look(k + ' ' + t)
        if w in (390, 320):
            for k in q.E("Object.keys(X.EDIT)"):
                try: q.p.evaluate("k => { window.__erp.EDIT[k](); }", k)
                except Exception: continue
                q.wait(60); look('form ' + k); q.E("(X.DRW.cfg && (X.DRW.dirty = false), X.ACT.drclose && X.ACT.drclose(), 1)"); q.wait(30)
        ok(f'{w} px: nothing sticks out', not bad, bad[:6]); e = q.errs(); ok(f'{w} px: no errors', not e, e[:3]); q.close()
run(main)
