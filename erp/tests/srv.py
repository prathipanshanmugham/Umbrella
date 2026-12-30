"""The real server (server/server.py) for the tests: starts it on a free port with an empty folder, makes logins, opens pages."""
import http.client, json, os, pathlib, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.parse
from f import *
SERVER = ROOT / 'server' / 'server.py'
PASS = 'three green umbrellas'
PY = os.environ.get('ERP_PYTHON') or sys.executable      # to try the server on another version of Python
def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p
class Srv:
    def __init__(self, folder=None, **env):
        self.port = int(env.pop('port', 0) or free_port()); self.dir = folder or tempfile.mkdtemp(prefix='erp-test-'); self.origin = f'http://localhost:{self.port}'
        self.env = {**os.environ, 'ERP_PORT': str(self.port), 'ERP_DATA': self.dir, 'ERP_ORIGIN': self.origin, 'ERP_SITES': 'https://www.shop.test', 'ERP_MIN_FREE_GB': '0.05', 'PYTHONDONTWRITEBYTECODE': '1', **{k: str(v) for k, v in env.items()}}; self.p = None; self.log = open(os.path.join(self.dir, 'server.log'), 'a'); self.start()
    def start(self):
        self.p = subprocess.Popen([PY, str(SERVER), 'serve'], env=self.env, stdout=self.log, stderr=self.log)
        for _ in range(100):
            try: c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=5); c.request('GET', '/health'); r = c.getresponse(); r.read(); c.close(); return
            except OSError: time.sleep(0.05)
        raise RuntimeError('server did not start: ' + open(self.log.name).read()[-2000:])
    def stop(self, hard=False):
        if self.p: self.p.send_signal(signal.SIGKILL if hard else signal.SIGTERM); self.p.wait(15); self.p = None
    def done(self): self.stop(); shutil.rmtree(self.dir, ignore_errors=True)
    def cmd(self, *a): r = subprocess.run([PY, str(SERVER), *a], env=self.env, capture_output=True, text=True); return r.stdout + r.stderr
    def logs(self): self.log.flush(); return open(self.log.name).read()
    def setup(self, name='Prathipan', login='owner@test.in'):
        code = self.cmd('setup-link').split('/setup#')[1].split()[0]; o = Api(self); r = o.post('/api/setup', {'code': code, 'name': name, 'login': login, 'password': PASS}); assert r[0] == 200, r; o.uid = o.get('/api/me')[1]['uid']; return o
    def person(self, owner, name, login, role=None, brands=None, perms=None):
        r = owner.post('/api/users', {'op': 'create', 'name': name, 'login': login}); assert r[0] == 200, r; uid = r[1]['id']; code = r[1]['link'].split('#')[1]; a = Api(self); r = a.post('/api/join', {'code': code, 'password': PASS}); assert r[0] == 200, r; a.uid = uid
        if role: owner.role(uid, role, name=name, brands=brands or [], perms=perms or {})
        return a
class Api:
    """One signed-in device, without a browser."""
    def __init__(self, srv): self.s = srv; self.cookie = ''; self.uid = ''
    def raw(self, method, path, body=None, headers=None):
        c = http.client.HTTPConnection('127.0.0.1', self.s.port, timeout=30); h = {'Host': f'localhost:{self.s.port}', **({'Cookie': self.cookie} if self.cookie else {}), **(headers or {})}; c.request(method, path, body, h); r = c.getresponse(); data = r.read(); sc = r.getheader('Set-Cookie')
        if sc: self.cookie = sc.split(';')[0] if 'Max-Age=0' not in sc else ''
        hs = {k.lower(): v for k, v in r.getheaders()}; c.close(); return r.status, data, hs
    def post(self, path, body, headers=None):
        st, data, _ = self.raw('POST', path, json.dumps(body), {'Content-Type': 'application/json', 'X-ERP': '1', **(headers or {})})
        try: return st, json.loads(data)
        except ValueError: return st, data
    def get(self, path): st, data, _ = self.raw('GET', path); return st, json.loads(data) if data[:1] in b'{[' else data
    def ops(self, *ops): st, d = self.post('/api/rpc', {'ops': list(ops)}); assert st == 200, (st, d); return d['r']
    def op(self, op, path=None, **kw): r = self.ops({'op': op, **({'path': path} if path else {}), **kw})[0]; return r['ok'] if 'ok' in r else 'ERR ' + r['err']['code']
    def set(self, path, data): return self.op('set', path, data=data)
    def upd(self, path, data): return self.op('update', path, data=data)
    def doc(self, path): d = self.op('get', path); return d['data'] if isinstance(d, dict) else d
    def list(self, path, **kw): r = self.op('list', path, **kw); return {x['id']: x['data'] for x in r} if isinstance(r, list) else r
    def role(self, uid, role, **kw):
        rec = {'role': role, 'status': 'active', 'brands': [], 'perms': {}, **kw}; r = self.op('update', 'settings/access', data={'people': {uid: rec}})
        if r == 'ERR invalid_argument': r = self.set('settings/access', {'ownerId': self.uid, 'people': {uid: rec}})
        assert isinstance(r, dict), r; return r
def until(p, js, ms=20000, every=60):
    """wait_for_function without eval, because the real server's security header forbids eval"""
    end = time.time() + ms / 1000
    while time.time() < end:
        try:
            r = p.evaluate('() => { try { return (' + js + ') || false; } catch (e) { return false; } }')
            if r: return r
        except Exception as e:
            if 'context was destroyed' not in str(e) and 'navigat' not in str(e).lower(): raise
        p.wait_for_timeout(every)
    raise TimeoutError('waited for: ' + js[:200])
LIVE = "window.__erp && window.__erp.mode === 'live' && window.__erp.allReady()"
class Page(F):
    """A signed-in person in a real browser on the real server. Everything outside the server is cut off."""
    def __init__(self, br, srv, api=None, phone=False, w=0, hash='', wait=True, dark=False, ctx=None):
        self.srv, self.own = srv, ctx is None; self.log = []; self.sent = []
        self.ctx = ctx or br.new_context(viewport={'width': w or (390 if phone else 1360), 'height': 844 if phone else 860}, device_scale_factor=2 if phone else 1, is_mobile=phone, has_touch=phone, color_scheme='dark' if dark else 'light', accept_downloads=True, locale='en-IN', timezone_id='Asia/Kolkata', permissions=['clipboard-read', 'clipboard-write', 'camera', 'microphone'])
        if ctx is None: self.ctx.route('**/*', lambda r: r.continue_() if f'localhost:{srv.port}' in r.request.url or r.request.url.startswith(('blob:', 'data:')) else r.abort())
        if api: self.ctx.add_cookies([{'name': 'erp', 'value': api.cookie.split('=', 1)[1], 'url': srv.origin}])
        self.p = self.ctx.new_page(); self.p.on('pageerror', lambda e: self.log.append('PAGEERROR ' + str(e)[:400])); self.p.on('console', lambda m: self.log.append(m.type + ' ' + m.text[:400]) if m.type in ('error', 'warning') else None); self.p.on('response', lambda r: self.sent.append(r) if '/api/' in r.url else None)
        self.p.add_init_script("window.__csp = []; addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI + ' ' + (e.sample || '')));")
        self.p.goto(srv.origin + '/' + hash)
        if wait: self.ready()
    def ready(self, ms=250): until(self.p, LIVE); self.wait(ms); return self
    def until(self, js, ms=20000): return until(self.p, js.replace('X.', 'window.__erp.'), ms)
    def csp(self): return [x for x in self.p.evaluate('window.__csp') if 'fonts.g' not in x]
    def errs(self): e = [x for x in super().errs() if 'ERR_' not in x and 'status of 4' not in x]; return e
    def close(self): self.ctx.close() if self.own else self.p.close()
