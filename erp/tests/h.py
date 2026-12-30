"""Shared test helpers: opens the built page in headless Chromium, with the libraries served from disk."""
import json, pathlib, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; FILES = str(ROOT / 'tests/files') + '/'; SHOTS = str(ROOT / 'tests/shots') + '/'
for d in (FILES, SHOTS): pathlib.Path(d).mkdir(exist_ok=True)
URL = 'https://erp.test/index.html'
LIB = str(ROOT / 'tests/node_modules') + '/'   # from `npm install` in this folder; without it the page loads them from the web as usual
CDN = {'zxing': LIB + '@zxing/library/umd/index.min.js', 'html2canvas': LIB + 'html2canvas/dist/html2canvas.min.js', 'jspdf': LIB + 'jspdf/dist/jspdf.umd.min.js'}
def lib(r, f): return r.fulfill(body=open(f).read(), content_type='application/javascript') if pathlib.Path(f).exists() else r.continue_()
fails = []
def ok(name, cond, info=''):
    if cond: print('  ok  ', name)
    else: fails.append(name); print('  FAIL', name, str(info)[:600])
class P:
    """one browser page plus everything it complained about"""
    def __init__(self, br, w=1360, h=860, phone=False, dark=False, init='', url=URL, storage=None):
        self.ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if phone else 1, is_mobile=phone, has_touch=phone, color_scheme='dark' if dark else 'light', accept_downloads=True, locale='en-IN', timezone_id='Asia/Kolkata', permissions=['clipboard-read', 'clipboard-write'], storage_state=storage)
        self.p = self.ctx.new_page(); self.log = []
        self.p.on('pageerror', lambda e: self.log.append('PAGEERROR ' + str(e)[:400])); self.p.on('console', lambda m: self.log.append(m.type + ' ' + m.text[:400]) if m.type in ('error', 'warning') else None)
        self.ctx.route('**/*', self.route); 
        if init: self.p.add_init_script(init)
        self.p.goto(url); self.p.wait_for_function("window.__erp && window.__erp.allReady && window.__erp.allReady()", timeout=20000); self.wait(120)
    def route(self, r):
        u = r.request.url
        if u.startswith('https://erp.test/'): return r.fulfill(body=(ROOT / 'dist/index.html').read_text(), content_type='text/html')
        for k, f in CDN.items():
            if k in u: return lib(r, f)
        return r.abort()
    def wait(self, ms=120): self.p.wait_for_timeout(ms)
    def E(self, js):  return self.p.evaluate('(() => { const X = window.__erp; return (' + js + '); })()')
    def X(self, js, ms=140): r = self.p.evaluate('(async () => { const X = window.__erp; ' + js + ' })()'); self.wait(ms); return r
    def act(self, a, ms=220):
        k, *rest = a.split(':'); self.p.evaluate('([k, a]) => { window.__erp.ACT[k](...a); }', [k, rest]); self.wait(ms)
    def errs(self): 
        e = [x for x in self.log if 'net::ERR' not in x and 'Failed to load resource' not in x and 'favicon' not in x]; self.log.clear(); return e
    def shot(self, name, full=False): self.p.screenshot(path=str(ROOT / 'tests/shots' / (name + '.png')), full_page=full)
    def close(self): self.ctx.close()
def run(fn):
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        try: fn(br)
        finally: br.close()
    print(f'{"PASS" if not fails else str(len(fails)) + " FAILED: " + ", ".join(fails)}'); raise SystemExit(1 if fails else 0)
