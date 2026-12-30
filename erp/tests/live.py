"""Several people in the same ERP at once, on a stand-in for the artifact database."""
from f import *
RULES = [dict(path='members', read='interact', write='admin'), dict(path='members/{self}', read='interact', write='interact'), *[dict(path='settings/' + k, read='interact', write='admin') for k in ('roles', 'audit', 'hr', 'apikeys', 'docs')], dict(path='logs', read='admin', write='owner'), dict(path='logs/{self}', read='interact', write='interact'), dict(path='', read='interact', write='interact'), dict(path='settings', read='interact', write='admin'), dict(path='locked', read='admin', write='admin')]
HERE = ROOT / 'tests'
class World:
    def __init__(self, br, rules=RULES, seed=None):
        self.ctx = br.new_context(viewport={'width': 1360, 'height': 860}, accept_downloads=True, locale='en-IN', timezone_id='Asia/Kolkata', permissions=['clipboard-read', 'clipboard-write', 'camera', 'microphone']); self.ctx.route('**/*', self.route)
        self.s = self.ctx.new_page(); self.s.goto('https://erp.test/server.html'); self.s.evaluate('r => { SRV.rules = r; }', rules)
        for p, d in (seed or {}).items(): self.s.evaluate('([p, d]) => put(p, d)', [p, d])
    def route(self, r):
        u = r.request.url
        if 'server.html' in u: return r.fulfill(body=(HERE / 'mock_server.html').read_text(), content_type='text/html')
        if u.startswith('https://erp.test/'): return r.fulfill(body=(ROOT / 'dist/index.html').read_text(), content_type='text/html')
        for k, f in CDN.items():
            if k in u: return lib(r, f)
        return r.abort()
    def open(self, who, hash='', phone=False, off='', wait=True):
        q = L.__new__(L); q.ctx = self.ctx; q.w = self; q.p = self.ctx.new_page(); q.log = []
        if phone: q.p.set_viewport_size({'width': 390, 'height': 844})
        q.p.on('pageerror', lambda e: q.log.append('PAGEERROR ' + str(e)[:400])); q.p.on('console', lambda m: q.log.append(m.type + ' ' + m.text[:400]) if m.type in ('error', 'warning') else None); q.p.add_init_script((HERE / 'mock_client.js').read_text())
        q.p.goto(f'https://erp.test/index.html?u={who}&off={off}{hash}')
        if wait: q.p.wait_for_function("window.__erp && window.__erp.mode === 'live' && window.__erp.allReady()", timeout=20000); q.wait(250)
        return q
    def E(self, js): return self.s.evaluate('() => (' + js + ')')
    def docs(self, pre=''): return self.s.evaluate("p => Object.fromEntries([...SRV.docs].filter(([k]) => k.startsWith(p)).map(([k, d]) => [k, d.data]))", pre)
    def stats(self): return self.E('SRV.stats')
class L(F):
    def close(self): self.p.close()
