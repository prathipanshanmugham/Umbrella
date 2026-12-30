"""Many tabs in one browser (it opens only six connections to one address), and a role that changed while a page was asleep."""
from srv import *
import h as H
NEWS = lambda n: "window.__erp.S.brands.some(b => b.name === '%s')" % n
def brand(o, n): r = o.set('open/v1/brands/b', {'_s': 1, 'p': 'all', 'rows': {'b1': {'name': n, 'code': 'B1', 'status': 'Active'}}}); assert isinstance(r, dict), r
def main(br):
    s = Srv(); o = s.setup(); brand(o, 'One')
    try:
        first = Page(br, s, o); tabs = [first.p]
        for i in range(8): q = first.p.context.new_page(); tabs.append(q); q.goto(s.origin + '/', timeout=15000); until(q, LIVE, 15000)
        ok('nine tabs of the ERP open, none hangs', True); t = time.time(); brand(o, 'Two')
        for q in tabs: until(q, NEWS('Two'), 9000)
        ok('all of them have the news within seconds', time.time() - t < 9, time.time() - t); n = len(first.p.evaluate("navigator.locks.query().then(l => l.held.filter(x => x.name.startsWith('erp-live')))")); ok('three of them listen', n == 3, n)
        tabs[0].close(); tabs[1].close(); brand(o, 'Three')
        for q in tabs[2:]: until(q, NEWS('Three'), 9000)
        until(tabs[2], "1", 100); tabs[2].wait_for_timeout(5000); n = len(tabs[2].evaluate("navigator.locks.query().then(l => l.held.filter(x => x.name.startsWith('erp-live')))")); ok('when tabs close, others listen instead', n == 3, n)
        x = tabs[3]; x.evaluate("window.__same = 1"); page = pathlib.Path(s.dir) / 'page.html'; page.write_text((ROOT / 'dist/index.html').read_text().replace('</body>', '<!-- newer --></body>')); s.stop(); s.env['ERP_PAGE'] = str(page); s.start(); end = time.time() + 80
        while time.time() < end and any(q.evaluate("(window.__same2 = window.__same2 || performance.timeOrigin) && document.documentElement.outerHTML.includes('<!-- newer -->') ? 0 : 1") for q in tabs[2:]): tabs[2].wait_for_timeout(700)
        ok('every tab moves to a new version by itself', all(q.evaluate("document.documentElement.outerHTML.includes('<!-- newer -->')") for q in tabs[2:])); first.ctx.close()
        a = s.person(o, 'Selvi R', '9876543210', 'staff'); ph = Page(br, s, a, phone=True); ok('she starts without the money pages', not ph.E("X.canPage(X.PAGES.find(p => p.k === 'pnl'))")); ph.p.evaluate("window.__same = 1"); ph.ctx.set_offline(True); ph.wait(5000); ok('the page says that there is no connection', 'No connection' in ph.text('#netbar')); o.role(a.uid, 'manager', name='Selvi R'); ph.wait(500); ph.ctx.set_offline(False); end = time.time() + 45
        try:
            while time.time() < end and ph.p.evaluate("window.__same || 0"): ph.wait(300)
        except Exception: ph.wait(500)      # caught in the middle of loading again
        ph.ready(); ok('a role that changed while she was offline arrives when she is back', ph.E("[X.realRole(), !!X.canPage(X.PAGES.find(p => p.k === 'pnl'))]") == ['manager', True], ph.E("X.realRole()")); e = [x for x in ph.errs() if 'history write failed' not in x]; ok('no errors', not e, e); ph.close()
    finally: s.done()
run(main); sys.exit(1 if H.fails else 0)
