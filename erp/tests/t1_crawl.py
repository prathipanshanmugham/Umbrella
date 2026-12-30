"""Every page in preview mode: empty, then with practice data; desktop, phone and dark."""
import sys
from h import *
def crawl(q, tag, shots=False):
    pages = q.E("X.PAGES.map(p => p.k)"); bad = 0
    for k in pages:
        q.act('go:' + k, 130); t = q.E("document.querySelector('#view').innerText"); e = q.errs(); v = q.E("X.ui.view")
        if e or 'hit a problem' in t or v != k or len(t.strip()) < 20: bad += 1; print('  FAIL', tag, k, v, e[:3], t[:160].replace('\n', ' | '))
        over = q.E("document.documentElement.scrollWidth - innerWidth")
        if over > 1: bad += 1; print('  FAIL overflow', tag, k, over)
        import re
        m = re.search(r'(undefined|NaN|\[object|Infinity|null )', t)
        if m: bad += 1; i = m.start(); print('  FAIL text', tag, k, repr(t[max(0, i - 60):i + 60]))
        if shots: q.shot(f'{tag}-{k}')
    ok(f'{tag}: {len(pages)} pages', bad == 0, bad)
def main(br):
    q = P(br); print('mode', q.E('X.mode'), 'errs', q.errs()); crawl(q, 'empty', '-s' in sys.argv)
    q.act('demoload', 1500); print('demo errs', q.errs()[:6], q.E("Object.fromEntries(X.SUBS.filter(k => Array.isArray(X.S[k]) && X.S[k].length).map(k => [k, X.S[k].length]))")); crawl(q, 'demo', '-s' in sys.argv); q.close()
    if '-p' in sys.argv:
        q = P(br, 390, 844, phone=True); crawl(q, 'phone-empty'); q.act('demoload', 1500); crawl(q, 'phone', '-s' in sys.argv); q.close(); q = P(br, dark=True); q.act('demoload', 1500); q.act('theme:dark'); crawl(q, 'dark', '-s' in sys.argv); q.close()
run(main)
