#!/usr/bin/env python3
"""Umbrella Fashion ERP on the company's own server.

Needs only Python 3.8 or newer: no packages to install, one database file, one process behind nginx.
    python3 server.py serve            run it (the installer makes a service of this)
    python3 server.py setup-link       one-time link to make the owner's login
    python3 server.py reset [login]    one-time link to choose a new password
    python3 server.py backup | restore FILE | status | check
"""
import base64
import gzip
import hashlib
import json
import os
import queue
import re
import secrets
import shutil
import signal
import sqlite3
import sys
import threading
import time
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import erp_extras as extras                                      # noqa: E402
from erp_accounts import Accounts, norm_login, sha                # noqa: E402
from erp_connect import MOST, Connect, Say, files_of            # noqa: E402
from erp_files import PIECE, Files                                # noqa: E402
from erp_push import Push                                         # noqa: E402
from erp_store import Bad, Store, dumps, loads                    # noqa: E402

VERSION = '13.2'
JS, CSS_FONTS = 'text/javascript; charset=utf-8', 'https://fonts.googleapis.com'
LIBS = ('zxing.js', 'html2canvas.js', 'jspdf.js')
COMMON = [('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'same-origin'), ('X-Robots-Tag', 'noindex, nofollow'), ('Cross-Origin-Opener-Policy', 'same-origin')]


def log(*a):
    print(*a, file=sys.stderr, flush=True)


class Config:
    def __init__(self, env):
        self.host, self.port = env.get('ERP_HOST') or '127.0.0.1', int(env.get('ERP_PORT') or 8790)
        self.data = env.get('ERP_DATA') or '/var/lib/umbrella-erp'
        self.origin = (env.get('ERP_ORIGIN') or 'http://localhost:%d' % self.port).rstrip('/')
        self.sites = [x.strip().rstrip('/') for x in (env.get('ERP_SITES') or '').split(',') if x.strip()]
        self.page = env.get('ERP_PAGE') or os.path.join(HERE, '..', 'dist', 'index.html')
        self.max_mb, self.min_free = float(env.get('ERP_VIDEO_MAX_MB') or 300), float(env.get('ERP_MIN_FREE_GB') or 4)
        self.secure = self.origin.startswith('https://')
        self.cookie = '__Host-erp' if self.secure else 'erp'
        self.env = env
        self.db = os.path.join(self.data, 'erp.db')
        self.copies = os.path.join(self.data, 'backups')


class Asset:
    """A file kept in memory, with its compressed form and a fingerprint for the browser's cache."""

    def __init__(self, body, kind, headers=(), cache='no-cache'):
        self.body = body if isinstance(body, bytes) else body.encode('utf-8')
        self.kind, self.headers, self.cache = kind, list(headers), cache
        self.gz = gzip.compress(self.body, 9, mtime=0) if len(self.body) > 1000 and not kind.startswith('image/') else None
        self.etag = '"%s"' % hashlib.sha256(self.body + repr(self.headers).encode()).hexdigest()[:20]


def read_file(*path):
    with open(os.path.join(HERE, *path), 'rb') as f:
        return f.read()


class Hub:
    """Everybody who has the ERP open right now. News go out in the order in which they were written."""

    def __init__(self, app):
        self.app, self.lock, self.all, self.closing = app, threading.Lock(), [], False

    def join(self, who):
        c = {'who': who, 'q': queue.Queue(1000), 'dead': False}
        with self.lock:
            mine = [x for x in self.all if x['who'].uid == who.uid]
            for x in mine[:-11]:
                self._end(x)
            self.all.append(c)
        return c

    def leave(self, c):
        with self.lock:
            if c in self.all:
                self.all.remove(c)

    def _end(self, c):
        c['dead'] = True
        try:
            c['q'].put_nowait(None)
        except queue.Full:
            pass

    def _put(self, c, text):
        try:
            c['q'].put_nowait(text)
        except queue.Full:      # a sleeping phone: it asks for the difference when it wakes up
            self._end(c)

    def changes(self, changes):
        with self.lock:
            memo = {}
            for c in self.all:
                w = c['who']
                k = (w.key(), w.uid if any(x['p'].startswith(('logs/', 'members/')) for x in changes) else '')
                if k not in memo:
                    l = [e for e in (self.app.store.event_for(w, x) for x in changes) if e]
                    memo[k] = dumps({'t': 'ch', 'c': l}) if l else ''
                if memo[k]:
                    self._put(c, memo[k])

    def access(self):
        """Roles changed: tell the people whose reach is different now. (Asks the database before it takes its own lock.)"""
        with self.lock:
            ids = {c['who'].uid for c in self.all}
        now = {i: self.app.accounts.who(i) for i in ids}
        with self.lock:
            for c in list(self.all):
                if c['who'].uid not in now:
                    continue
                new = now[c['who'].uid]
                if new is None:
                    self._put(c, '{"t":"out"}')
                    self._end(c)
                elif new.key() != c['who'].key():
                    c['who'] = new
                    self._put(c, '{"t":"me"}')

    def tell(self, text):
        with self.lock:
            for c in self.all:
                self._put(c, text)

    def kick(self, uid):
        with self.lock:
            for c in list(self.all):
                if c['who'].uid == uid:
                    self._put(c, '{"t":"out"}')
                    self._end(c)

    def stop(self):
        self.closing = True
        with self.lock:
            for c in self.all:
                self._end(c)

    def online(self):
        with self.lock:
            return len({c['who'].uid for c in self.all})


class App:
    def __init__(self, cfg):
        self.cfg = cfg
        os.makedirs(cfg.data, mode=0o750, exist_ok=True)
        self.store = Store(cfg.db)
        os.chmod(cfg.db, 0o600)
        self.accounts = Accounts(self.store)
        self.files = Files(self.store, cfg.data, cfg.max_mb, cfg.min_free)
        self.ai = extras.AI(self.store, cfg.data, cfg.env)
        self.limit = extras.Limit()
        self.connect = Connect(self.store, cfg.env, log)
        self.push = Push(self.store, self.accounts, cfg.origin, cfg.env, log)
        self.hub = Hub(self)
        self.store.on_change = self.changed
        self.store.on_access = self.access_changed
        self.connect.on_new = lambda: self.hub.tell('{"t":"inbox"}')
        self.started = int(time.time())
        self.assets = self.load_assets()

    def changed(self, changes):
        self.hub.changes(changes)
        self.push.look(changes)

    def access_changed(self):
        self.accounts.forget()
        self.hub.access()

    # ---- the page and its helpers
    def load_assets(self):
        with open(self.cfg.page, encoding='utf-8') as f:
            page = f.read()
        bridge, door_js, door = read_file('bridge.js'), read_file('door.js'), read_file('door.html').decode()
        code = hashlib.sha256(page.encode() + bridge)
        for n in sorted(os.listdir(HERE)):
            if n.endswith('.py'):
                code.update(read_file(n))
        self.build = code.hexdigest()[:10]
        head = ('<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=2"><link rel="icon" type="image/svg+xml" sizes="any" href="/icon.svg?v=2"><link rel="apple-touch-icon" href="/icon-192.png?v=2">'
                '<meta name="theme-color" content="#FAF8F6"><meta name="apple-mobile-web-app-title" content="Umbrella ERP"><script src="/bridge.js?v=%s"></script>\n' % self.build)
        assert '<title>' in page
        page = page.replace('<title>', head + '<title>', 1)
        inline = ["'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for s in re.findall(r'<script>(.*?)</script>', page, re.S)]
        base = "default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        csp = base + "; script-src 'self' %s; img-src 'self' data: blob: https:; media-src 'self' blob:; frame-src 'self' blob:; worker-src 'self' blob:" % ' '.join(inline)
        door_csp = base + "; script-src 'self'; img-src 'self' data:"
        rights = ('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()')
        forever = 'public, max-age=31536000, immutable'
        manifest = {'name': 'Umbrella Fashion ERP', 'short_name': 'Umbrella ERP', 'start_url': '/', 'scope': '/', 'display': 'standalone', 'share_target': {'action': '/share', 'method': 'POST', 'enctype': 'multipart/form-data', 'params': {'files': [{'name': 'file', 'accept': ['text/csv', 'text/plain', 'application/zip', 'application/json', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.csv', '.xlsx', '.xls', '.zip', '.txt', '.json']}]}}, 'background_color': '#FAF8F6', 'theme_color': '#FAF8F6',
                    'icons': [{'src': '/icon-192.png?v=2', 'sizes': '192x192', 'type': 'image/png'}, {'src': '/icon-512.png?v=2', 'sizes': '512x512', 'type': 'image/png'}, {'src': '/icon-mask.png?v=2', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}]}
        out = {
            '/': Asset(page, 'text/html; charset=utf-8', [('Content-Security-Policy', csp), rights]),
            '/bridge.js': Asset(bridge, JS), '/door.js': Asset(door_js, JS),
            '/login': Asset(door.replace('@@V@@', self.build), 'text/html; charset=utf-8', [('Content-Security-Policy', door_csp), rights]),
            '/sw.js': Asset(read_file('sw.js'), JS),
            '/manifest.webmanifest': Asset(json.dumps(manifest), 'application/manifest+json'),
            '/robots.txt': Asset('User-agent: *\nDisallow: /\n', 'text/plain; charset=utf-8'),
        }
        out['/join'] = out['/setup'] = out['/login']
        for n in LIBS:
            out['/lib/' + n] = Asset(read_file('lib', n), JS, cache=forever)
        for n in ('icon-192.png', 'icon-512.png', 'icon-mask.png', 'icon.svg'):
            out['/' + n] = Asset(read_file('img', n), 'image/svg+xml' if n.endswith('.svg') else 'image/png', cache='public, max-age=604800')
        out['/favicon.ico'] = out['/icon-192.png']
        return out

    def me(self, who):
        with self.store.lock:
            r = self.store.db.execute('SELECT login FROM users WHERE id=?', (who.uid,)).fetchone()
        return {'uid': who.uid, 'name': who.name, 'login': r[0] if r else '', 'level': who.level, 'manage': who.manage, 'salaries': who.salaries, 'v': self.store.v, 'now': int(time.time()), 'build': self.build, 'version': VERSION,
                'people': self.accounts.names(), 'ai': bool(self.ai.key()) and who.level != 'none', 'video': {'days': self.files.days(), 'mb': int(self.cfg.max_mb)}, 'room': self.files.room(), 'origin': self.cfg.origin}

    def host(self, who):
        """What Settings shows about the server."""
        free, total = self.files.free()
        n, size = self.files.use()
        docs, text = self.store.size()
        out = {'version': VERSION, 'build': self.build, 'since': self.started, 'free': free, 'total': total, 'room': self.files.room(), 'files': n, 'filesize': size, 'days': self.files.days(), 'docs': docs, 'text': text, 'sites': self.cfg.sites,
               'online': self.hub.online(), 'copies': [{'at': c['at'], 'size': c['size']} for c in extras.copies(self.cfg.copies) if c['name'].startswith('erp-')][:30]}
        if who.manage:
            u = self.ai.used()
            out['ai'] = {'on': bool(self.ai.key()), 'end': self.ai.key()[-4:], 'strength': self.ai.strength(), 'limit': self.ai.limit(), 'n': u['n'], 'in': u['in'], 'out': u['out']}
        return out

    # ---- the night shift: a copy of the database, old videos, old sessions
    def night(self):
        try:
            self.store.tidy()
            gone = self.files.tidy()
            out = extras.make_copy(self.cfg.db, self.cfg.copies)
            self.store.kv('night', extras.today())
            log('night: copy', os.path.basename(out), '| old videos removed:', gone)
        except Exception as e:      # tomorrow is another night, but say it in the log
            log('night failed:', repr(e))
            return False
        return True

    def night_loop(self):
        time.sleep(20)
        while not self.hub.closing:
            hour = int(time.strftime('%H', time.gmtime(time.time() + 19800)))
            if self.store.kv('night') != extras.today() and (hour >= 2 or not extras.copies(self.cfg.copies)):
                if not self.night():
                    time.sleep(1800)
            time.sleep(120)


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def version_string(self):
        return 'erp'

    timeout = 130
    app = None

    # ---- small helpers
    def log_message(self, *a):
        pass

    def log_error(self, fmt, *a):
        if 'timed out' not in fmt:
            log('http:', fmt % a)

    def ip(self):
        return (self.headers.get('X-Real-IP') or self.client_address[0] or '')[:60]

    def device(self):
        ua = self.headers.get('User-Agent') or ''
        what = next((l for k, l in (('iPhone', 'iPhone'), ('iPad', 'iPad'), ('Android', 'Android phone'), ('Windows', 'Windows computer'), ('Macintosh', 'Mac'), ('Linux', 'Linux computer')) if k in ua), 'Device')
        app = next((l for k, l in (('Edg/', 'Edge'), ('OPR/', 'Opera'), ('SamsungBrowser', 'Samsung Internet'), ('Firefox', 'Firefox'), ('CriOS', 'Chrome'), ('Chrome', 'Chrome'), ('Safari', 'Safari')) if k in ua), 'browser')
        return '%s, %s' % (what, app)

    def token(self):
        for part in (self.headers.get('Cookie') or '').split(';'):
            k, _, v = part.strip().partition('=')
            if k == self.app.cfg.cookie:
                return v
        return ''

    def who(self):
        uid = self.app.accounts.session(self.token())
        return self.app.accounts.who(uid) if uid else None

    def need(self):
        w = self.who()
        if not w:
            raise Bad('signin', 'Please sign in.')
        return w

    def send(self, code, body=b'', kind='application/json; charset=utf-8', headers=(), gz=True):
        if isinstance(body, str):
            body = body.encode('utf-8', 'replace')
        self.send_response(code)
        hs = list(headers)
        if gz and len(body) > 1400 and 'gzip' in (self.headers.get('Accept-Encoding') or '') and not any(k == 'Content-Encoding' for k, _ in hs):
            body = gzip.compress(body, 5)
            hs.append(('Content-Encoding', 'gzip'))
        for k, v in COMMON + hs:
            self.send_header(k, v)
        if not any(k == 'Cache-Control' for k, _ in hs):
            self.send_header('Cache-Control', 'no-store')
        if self.close_connection:
            self.send_header('Connection', 'close')
        if code != 304:
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD' and code != 304:
            self.wfile.write(body)

    def answer(self, o, headers=()):
        self.send(200, dumps(o), headers=headers)

    def asset(self, a):
        hs = a.headers + [('Cache-Control', a.cache), ('ETag', a.etag), ('Vary', 'Accept-Encoding')]
        if a.etag in (self.headers.get('If-None-Match') or ''):
            return self.send(304, headers=hs)
        if a.gz and 'gzip' in (self.headers.get('Accept-Encoding') or ''):
            return self.send(200, a.gz, a.kind, hs + [('Content-Encoding', 'gzip')])
        self.send(200, a.body, a.kind, hs, gz=False)

    def go(self, where):
        self.send(303, b'', 'text/plain', [('Location', where)])

    def cookie(self, token, keep):
        c = '%s=%s; Path=/; HttpOnly; SameSite=Lax' % (self.app.cfg.cookie, token)
        if self.app.cfg.secure:
            c += '; Secure'
        if not token:
            c += '; Max-Age=0'
        elif keep:
            c += '; Max-Age=%d' % (180 * 86400)      # the server decides when a sign-in ends
        return ('Set-Cookie', c)

    def length(self, most):
        n = self.headers.get('Content-Length') or ''
        if self.headers.get('Transfer-Encoding') or not re.match(r'^[0-9]{1,12}$', n):
            raise Bad('length', 'How long is it?')
        if int(n) > most:
            raise Bad('big', 'That is too big.')
        return int(n)

    def body(self, most=256 * 1024):
        n = self.length(most)
        raw = self.rfile.read(n)
        self.unread = False
        if len(raw) != n:
            raise Bad('length', 'It did not arrive completely.')
        try:
            d = loads(raw.decode('utf-8'))
        except (ValueError, RecursionError):
            raise Bad('invalid_argument', 'This is not readable.')
        if not isinstance(d, dict):
            raise Bad('invalid_argument', 'This is not readable.')
        return d

    STATUS = {'signin': 401, 'denied': 403, 'missing': 404, 'length': 411, 'big': 413, 'wait': 429, 'full': 507, 'unavailable': 503}

    def handled(self, fn):
        """One place for mistakes: a clear answer, and no half-read request left on the line."""
        self.unread = self.command == 'POST'
        try:
            fn()
        except Bad as e:
            if self.unread:
                self.close_connection = True
            self.send(self.STATUS.get(e.code, 400), dumps({'err': {'code': e.code, 'message': e.message}}), headers=self.cors())
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except sqlite3.Error as e:
            log('database:', repr(e))
            self.close_connection = True
            full = 'full' in str(e).lower()
            self.send(507 if full else 503, dumps({'err': {'code': 'quota_exceeded' if full else 'unavailable', 'message': 'The database did not answer.'}}))
        except Exception as e:
            log('error:', self.command, urlsplit(self.path).path, repr(e))
            self.close_connection = True
            try:
                self.send(500, dumps({'err': {'code': 'unavailable', 'message': 'Something went wrong on the server.'}}))
            except OSError:
                pass

    # ---- reading
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        self.handled(self.get)

    def get(self):
        u, app = urlsplit(self.path), self.app
        p = u.path
        if self.command == 'HEAD' and p.startswith('/api/'):
            return self.send(200)
        if p == '/':
            if not self.who():
                return self.go('/setup' if not app.accounts.has_owner() else '/login')
            return self.asset(app.assets['/'])
        if p == '/bridge.js' and 'v=' + app.build in (u.query or ''):
            a = app.assets[p]
            return self.send(200, a.gz, a.kind, [('Cache-Control', 'public, max-age=31536000, immutable'), ('Content-Encoding', 'gzip')]) if 'gzip' in (self.headers.get('Accept-Encoding') or '') else self.asset(a)
        if p in app.assets:
            if p == '/login' and self.who():
                return self.go('/')
            return self.asset(app.assets[p])
        if p == '/health':
            return self.send(200, 'ok %s %s\n' % (VERSION, app.build), 'text/plain; charset=utf-8', self.site())
        if p == '/api/public/brands':
            return self.send(200, dumps(extras.public_brands(app.store)), headers=self.site() + [('Cache-Control', 'public, max-age=60')])
        if p == '/api/me':
            return self.answer(app.me(self.need()))
        if p == '/api/host':
            w = self.need()
            if w.level == 'none':
                raise Bad('denied', 'Your role does not include this.')
            return self.answer(app.host(w))
        if p == '/api/events':
            return self.events(self.need(), parse_qs(u.query))
        if re.match(r'^/api/inbox/\d{1,12}$', p):
            w = self.need()
            if w.level not in ('admin', 'owner'):
                raise Bad('denied', 'Your role does not include this.')
            return self.send(200, app.connect.body(p[11:]), 'application/octet-stream', [('Cache-Control', 'no-store'), ('Content-Security-Policy', "default-src 'none'; sandbox"), ('Content-Disposition', 'attachment')])
        if p.startswith('/files/'):
            return self.file(p[7:])
        self.send(404, 'Not found\n', 'text/plain; charset=utf-8')

    def events(self, who, q):
        app = self.app
        c = app.hub.join(who)       # first listen, then look back: nothing falls in between
        try:
            who = c['who'] = app.accounts.who(who.uid) or who
            v = q.get('v', [''])[0]
            hi = app.store.since(who, int(v) if re.match(r'^[0-9]{1,15}$', v) else -1)
            hi.update(t='hi', build=app.build, level=who.level, manage=who.manage, salaries=who.salaries)
            self.send_response(200)
            for k, x in COMMON + [('Content-Type', 'text/event-stream; charset=utf-8'), ('Cache-Control', 'no-store'), ('X-Accel-Buffering', 'no'), ('Connection', 'close')]:
                self.send_header(k, x)
            self.end_headers()
            self.close_connection = True
            self.wfile.write(b'retry: 3000\ndata: ' + dumps(hi).encode('utf-8', 'replace') + b'\n\n')
            self.wfile.flush()
            token, checked = self.token(), time.time()
            while True:
                try:
                    m = c['q'].get(timeout=20)
                except queue.Empty:
                    m = '{"t":"p"}'      # a sign of life, so a page notices a dead line
                if m is None:
                    break
                out = b'data: ' + m.encode('utf-8', 'replace') + b'\n\n'
                while True:         # several at once travel together
                    try:
                        m = c['q'].get_nowait()
                    except queue.Empty:
                        break
                    if m is None:
                        c['dead'] = True
                        break
                    out += b'data: ' + m.encode('utf-8', 'replace') + b'\n\n'
                self.wfile.write(out)
                self.wfile.flush()
                if c['dead']:
                    break
                if time.time() - checked > 120:
                    checked = time.time()
                    if app.accounts.session(token) != who.uid:
                        self.wfile.write(b'data: {"t":"out"}\n\n')
                        break
        except OSError:
            pass
        finally:
            app.hub.leave(c)

    def file(self, fid):
        w = self.who()
        if not w:
            return self.go('/login')
        r, path = self.app.files.find(fid) if w.level != 'none' else (None, None)
        if not r or not path:
            days = self.app.files.days()
            msg = 'This video is no longer kept. Videos are deleted after %d days, unless they are marked “Keep”.' % days if r else 'There is no such file.'
            return self.send(410 if r else 404, msg + '\n', 'text/plain; charset=utf-8')
        size = os.path.getsize(path)
        a, b, code = 0, size - 1, 200
        m = re.match(r'^bytes=(\d*)-(\d*)$', self.headers.get('Range') or '')
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                a, b = int(m.group(1)), min(int(m.group(2)), size - 1) if m.group(2) else size - 1
            else:
                a = max(0, size - int(m.group(2)))
            if a > b or a >= size:
                return self.send(416, b'', 'text/plain', [('Content-Range', 'bytes */%d' % size)])
            code = 206
        self.send_response(code)
        name = re.sub(r'[^\w .()\-]', '_', r['name'])
        hs = [('Content-Type', r['type']), ('Content-Length', str(b - a + 1)), ('Accept-Ranges', 'bytes'), ('Cache-Control', 'private, max-age=86400'),
              ('Content-Disposition', "inline; filename*=UTF-8''" + quote(name)), ('Content-Security-Policy', "default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'")]
        if code == 206:
            hs.append(('Content-Range', 'bytes %d-%d/%d' % (a, b, size)))
        for k, x in COMMON + hs:
            self.send_header(k, x)
        self.end_headers()
        if self.command == 'HEAD':
            return
        with open(path, 'rb') as f:
            f.seek(a)
            left = b - a + 1
            while left > 0:
                x = f.read(min(262144, left))
                if not x:
                    self.close_connection = True
                    break
                self.wfile.write(x)
                left -= len(x)

    # ---- writing
    def site(self):
        """Our public website may ask four things: is the ERP there (/health), which brands may I show (/api/public/brands), take this question (/api/public/enquiry), and where is this order (/api/public/track)."""
        o = (self.headers.get('Origin') or '').rstrip('/')
        return [('Access-Control-Allow-Origin', o), ('Vary', 'Origin')] if o in self.app.cfg.sites else []

    def cors(self):
        h = self.site() if urlsplit(self.path).path in ('/api/public/enquiry', '/api/public/track') else []
        return h + [('Access-Control-Allow-Headers', 'content-type'), ('Access-Control-Allow-Methods', 'POST'), ('Access-Control-Max-Age', '86400')] if h else []

    def do_OPTIONS(self):
        h = self.cors()
        self.send(204 if h else 403, b'', 'text/plain', h)

    def do_POST(self):
        self.handled(self.post)

    def post(self):
        u, app = urlsplit(self.path), self.app
        p = u.path
        if p == '/api/public/enquiry':
            if self.headers.get('Origin') and not self.cors():
                raise Bad('denied', 'Not from here.')
            return self.send(200, dumps(extras.enquiry(app.store, app.limit, self.body(20000), self.ip())), headers=self.cors())
        if p == '/api/public/track':
            if self.headers.get('Origin') and not self.cors():
                raise Bad('denied', 'Not from here.')
            return self.send(200, dumps(extras.track(app.store, app.limit, self.body(2000), self.ip())), headers=self.cors() + [('Cache-Control', 'no-store')])
        if p.startswith('/api/in/'):        # other programs hand in a file with the secret address of a connection
            cid = app.connect.by_token(p[8:]) if app.limit.take(('in', self.ip()), 240, 3600) else None
            if not cid:
                raise Bad('denied', 'This address is not valid.')
            return self.answer(self.hand_in(cid, None, u.query))
        if p == '/share':                   # a phone shares a file with the app. Browsers send no cookie with a form of another site
            w = self.who()
            if not w or w.level not in ('admin', 'owner'):
                self.close_connection = True
                return self.go('/login' if not w else '/#share-no')
            try:
                self.hand_in(None, w.uid, '')
            except (Bad, Say):
                self.close_connection = self.close_connection or self.unread
                return self.go('/#share-no')
            return self.go('/#share')
        # a request that only our own page can send: other sites cannot add this header, and the cookie does not travel with them
        o = self.headers.get('Origin')
        if self.headers.get('X-ERP') != '1' or (o and urlsplit(o).netloc != (self.headers.get('Host') or '')):
            raise Bad('denied', 'Not from here.')
        if p == '/api/rpc':
            who = self.need()
            ops = self.body(12 * 1024 * 1024).get('ops')
            if not isinstance(ops, list) or len(ops) > 500:
                raise Bad('invalid_argument', 'steps are missing')
            return self.send(200, '{"r":' + app.store.run(who, ops) + '}')
        if p == '/api/files':
            return self.files_step(self.need())
        if p.startswith('/api/files/'):
            who, n = self.need(), self.length(PIECE)
            at = parse_qs(u.query).get('at', [''])[0]
            if who.level == 'none' or not re.match(r'^[0-9]{1,12}$', at):
                raise Bad('denied', 'Your role does not include this.')
            res = app.files.piece(who, p[11:], int(at), self.rfile, n)
            self.unread = False
            return self.answer(res)
        fn = {'/api/push': self.p_push, '/api/notices': self.p_notices, '/api/login': self.p_login, '/api/logout': self.p_logout, '/api/setup': self.p_setup, '/api/join': self.p_join, '/api/password': self.p_password, '/api/connect': self.p_connect, '/api/users': self.p_users, '/api/host': self.p_host, '/api/ai': self.p_ai}.get(p)
        if not fn:
            self.close_connection = True
            return self.send(404, 'Not found\n', 'text/plain; charset=utf-8')
        fn()

    def p_login(self):
        d = self.body()
        uid, (token, _) = self.app.accounts.login(d.get('login'), d.get('password'), bool(d.get('keep')), self.device(), self.ip())
        self.answer({'ok': 1}, [self.cookie(token, bool(d.get('keep')))])

    def p_logout(self):
        d = self.body()
        w, t = self.who(), self.token()
        if w and d.get('all'):
            self.app.accounts.end_all(w.uid)
            self.app.hub.kick(w.uid)
        else:
            self.app.accounts.end(t)
        self.answer({'ok': 1}, [self.cookie('', False)])

    def p_setup(self):
        d = self.body()
        uid, (token, _) = self.app.accounts.setup(d.get('code'), d.get('name'), d.get('login'), d.get('password'), self.device(), self.ip())
        self.answer({'ok': 1}, [self.cookie(token, True)])

    def p_join(self):
        d, a = self.body(), self.app.accounts
        a.tries.check(self.ip(), '#join')
        try:
            if not d.get('password'):
                u = a.look(d.get('code'))
                return self.answer({'name': u['name'], 'login': u['login']})
            uid, (token, _) = a.use(d.get('code'), d.get('password'), self.device(), self.ip())
        except Bad as e:
            if e.code == 'link':
                a.tries.wrong(self.ip(), '#join')
            raise
        self.app.hub.kick(uid)
        self.answer({'ok': 1}, [self.cookie(token, True)])

    def p_password(self):
        w, d = self.need(), self.body()
        self.app.accounts.change_pass(w, d.get('old'), d.get('new'), self.token(), self.ip())
        self.answer({'ok': 1})

    def hand_in(self, cid, uid, query):
        """Files that come from outside: the bare content with ?name=, or a form with files in it."""
        raw = self.rfile.read(self.length(15 * 1024 * 1024))
        self.unread = False
        l = files_of(raw, self.headers.get('Content-Type') or '', parse_qs(query).get('name', [''])[0] or self.headers.get('X-File-Name') or '')
        if not l:
            raise Bad('file', 'Send an xlsx, xls, csv, txt, zip or json file, and its name.')
        return {'ok': 1, 'files': sum(self.app.connect.put(cid, 'file', name, data, None, uid) for name, data in l)}

    def p_connect(self):
        w, d, c = self.need(), self.body(3 * 1024 * 1024), self.app.connect
        op = d.get('op')
        if w.level not in ('admin', 'owner'):
            raise Bad('denied', 'Your role does not include this.')
        if op == 'list':
            return self.answer({'list': c.list(self.app.cfg.origin) if w.manage else [], 'waiting': c.waiting()})
        if op == 'done':
            c.done(d.get('id'), d.get('state'), d.get('note'))
            return self.answer({'ok': 1})
        if op == 'stock':
            if not isinstance(d.get('items'), dict):
                raise Bad('invalid_argument', '')
            try:
                return self.answer(c.push_stock(str(d.get('id') or ''), d['items']))
            except Say as e:
                raise Bad('say', str(e))
        if not w.manage:
            raise Bad('denied', 'Only the owner and people with the CEO role can do this.')
        if op == 'save':
            cid = c.save(d)
            self.app.accounts.note(w.uid, 'saved the connection ' + str(d.get('kind')), self.ip())
            return self.answer({'id': cid})
        if op == 'delete':
            c.drop(d.get('id'))
            self.app.accounts.note(w.uid, 'deleted a connection', self.ip())
            return self.answer({'ok': 1})
        if op == 'run':
            try:
                return self.answer({'n': c.run(str(d.get('id') or ''))})
            except Say as e:
                raise Bad('say', str(e))
        raise Bad('invalid_argument', '')

    def p_users(self):
        w, d, a = self.need(), self.body(), self.app.accounts
        op, uid = d.get('op'), str(d.get('id') or '')
        if op == 'devices':
            return self.answer({'devices': a.devices(w.uid, self.token())})
        if not w.manage:
            raise Bad('denied', 'Only the owner and people with the CEO role can do this.')

        def link(i):
            code, ends = a.link(i)
            return {'link': self.app.cfg.origin + '/join#' + code, 'ends': ends}
        if op == 'list':
            return self.answer({'people': a.people()})
        if op == 'create':
            uid = a.create(w, d.get('login'), d.get('name'), d.get('id'))
            self.app.hub.tell('{"t":"people"}')
            return self.answer(dict(link(uid), id=uid, login=norm_login(d.get('login'))))
        if op == 'link':
            a._target(w, uid)
            a.note(w.uid, 'made a sign-in link for ' + uid, self.ip())
            return self.answer(link(uid))
        if op == 'update':
            a.update(w, uid, d.get('login'), d.get('name'), d.get('active'))
            self.app.hub.tell('{"t":"people"}')
            self.app.hub.access()
            return self.answer({'ok': 1})
        if op == 'signout':
            a._target(w, uid)
            a.end_all(uid, self.token() if uid == w.uid else None)
            if uid != w.uid:
                self.app.hub.kick(uid)
            return self.answer({'ok': 1})
        if op == 'remove':
            a.remove(w, uid)
            self.app.hub.kick(uid)
            self.app.hub.tell('{"t":"people"}')
            return self.answer({'ok': 1})
        raise Bad('invalid_argument', 'unknown step')

    def p_host(self):
        w, d, app = self.need(), self.body(), self.app
        if not w.manage:
            raise Bad('denied', 'Only the owner and people with the CEO role can do this.')
        op = d.get('op')
        if op == 'days':
            n = d.get('days')
            if not isinstance(n, int) or not (n == 0 or 14 <= n <= 1100):
                raise Bad('days', 'Between 14 days and 3 years.')
            app.store.kv('keep_days', n)
        elif op == 'aikey':
            app.ai.set_key(d.get('key'))
            app.accounts.note(w.uid, 'changed the AI key', self.ip())
        elif op == 'ai':
            if d.get('strength') in app.ai.MODELS:
                app.store.kv('ai_strength', d['strength'])
            if isinstance(d.get('limit'), int) and 0 <= d['limit'] <= 20000:
                app.store.kv('ai_limit', d['limit'])
        elif op == 'copy':
            extras.make_copy(app.cfg.db, app.cfg.copies)
        else:
            raise Bad('invalid_argument', 'unknown step')
        self.answer(app.host(w))

    def files_step(self, who):
        d, f = self.body(), self.app.files
        if who.level == 'none':
            raise Bad('denied', 'Your role does not include this.')
        if d.get('op') == 'start':
            return self.answer(f.begin(who, d.get('name'), d.get('type'), d.get('size'), d.get('kind'), d.get('ref')))
        if d.get('op') == 'where':
            return self.answer(f.where(who, d.get('id')))
        if d.get('op') == 'end':
            return self.answer(f.finish(who, d.get('id')))
        raise Bad('invalid_argument', 'unknown step')

    def p_push(self):
        w = self.need()
        if w.level == 'none':
            raise Bad('denied', 'Your role does not include this.')
        self.answer(self.app.push.ask(w, sha(self.token()), self.body()))

    def p_notices(self):
        w = self.need()
        self.answer(self.app.push.news(w, self.body().get('endpoint')) if w.level != 'none' else {'list': []})

    def p_ai(self):
        w = self.need()
        d = self.body(12 * 1024 * 1024)
        if w.level == 'none':
            raise Bad('denied', 'Your role does not include this.')
        self.answer(self.app.ai.ask(w, d))


class Server(ThreadingHTTPServer):
    daemon_threads, allow_reuse_address, request_queue_size = True, True, 256

    def handle_error(self, request, client_address):
        e = sys.exc_info()[1]
        if not isinstance(e, (ConnectionError, TimeoutError)):
            log('connection:', repr(e))


def serve(cfg):
    app = App(cfg)
    Handler.app = app
    srv = Server((cfg.host, cfg.port), Handler)
    threading.Thread(target=app.night_loop, daemon=True).start()
    threading.Thread(target=app.connect.loop, daemon=True).start()
    threading.Thread(target=app.push.loop, daemon=True).start()

    def stop(*_):
        app.push.closing = True
        app.hub.stop()
        threading.Thread(target=srv.shutdown, daemon=True).start()
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    log('Umbrella ERP %s (%s) on %s:%d for %s' % (VERSION, app.build, cfg.host, cfg.port, cfg.origin))
    if not app.accounts.has_owner():
        log('Nobody has a login yet. Run: umbrella-erp setup-link')
    srv.serve_forever(poll_interval=0.3)
    srv.server_close()
    app.store.close()
    log('stopped')


# ---------------------------------------------------------------- commands on the server
def command(cfg, args):
    what = args[0] if args else 'serve'
    if what == 'serve':
        return serve(cfg)
    if what == 'check':
        app = App.__new__(App)
        app.cfg = cfg
        app.load_assets()
        print('ok', VERSION, app.build)
        return 0
    if what == 'restore':
        return restore(cfg, args[1])
    if not os.path.exists(cfg.db) and what != 'setup-link':
        print('There is no database in %s yet.' % cfg.data)
        return 1
    os.makedirs(cfg.data, mode=0o750, exist_ok=True)
    st = Store(cfg.db)
    acc = Accounts(st)
    if what == 'setup-link':
        if acc.has_owner():
            print('The owner has a login already. Open %s\nForgot the password? Run: umbrella-erp reset' % cfg.origin)
            return 0
        code, _ = acc.link(None, 'setup', 2)
        print('Open this link within two days, and make your own login:\n\n    %s/setup#%s\n' % (cfg.origin, code))
        return 0
    if what == 'reset':
        ppl = acc.people()
        want = norm_login(args[1]) if len(args) > 1 else ''
        hit = [p for p in ppl if (p['login'] == want if want else p['owner'])]
        if not hit:
            print('No login "%s". These exist:' % want)
            for p in ppl:
                print('   %-34s %s%s' % (p['login'], p['name'], ' (owner)' if p['owner'] else ''))
            return 1
        with st.lock:
            st.db.execute('UPDATE users SET active=1 WHERE id=? AND owner=1', (hit[0]['id'],))
        code, _ = acc.link(hit[0]['id'])
        print('%s can choose a new password here (works once, for 7 days):\n\n    %s/join#%s\n' % (hit[0]['name'], cfg.origin, code))
        return 0
    if what == 'backup':
        label = args[1] if len(args) > 1 and re.match(r'^[a-z\-]{2,20}$', args[1]) else 'erp'
        print(extras.make_copy(cfg.db, cfg.copies, label, 30 if label == 'erp' else 5))
        return 0
    if what == 'status':
        n, b = st.size()
        free = shutil.disk_usage(cfg.data)
        f = Files(st, cfg.data)
        c, ppl, (fn, fb) = extras.copies(cfg.copies), acc.people(), f.use()
        print('Address      %s\nLogins       %d (%d with a password)\nRecords      %d documents, %.1f MB\nVideos       %d files, %.2f GB, kept for %s\nDisk         %.1f GB free of %.0f GB\nLast copy    %s' % (
            cfg.origin, len(ppl), len([p for p in ppl if p['ready']]), n, b / 1e6, fn, fb / 1e9, '%d days' % f.days() if f.days() else 'ever', free.free / 1e9, free.total / 1e9,
            '%s (%.1f MB)' % (c[0]['name'], c[0]['size'] / 1e6) if c else 'none yet'))
        return 0
    print(__doc__)
    return 2


def restore(cfg, file):
    """Puts a nightly copy back. The service must be stopped (the umbrella-erp command does that)."""
    tmp = cfg.db + '.new'
    d, ok, n = None, False, 0
    try:
        packed = gzip.open(file, 'rb') if file.endswith('.gz') else open(file, 'rb')
        with packed as a, open(tmp, 'wb') as b:
            shutil.copyfileobj(a, b)
        os.chmod(tmp, 0o600)
        d = sqlite3.connect(tmp)
        ok = d.execute('PRAGMA quick_check').fetchone()[0] == 'ok' and d.execute("SELECT count(*) FROM sqlite_master WHERE name IN ('docs','users')").fetchone()[0] == 2
        if ok:      # pages that are still open must load everything again
            n = d.execute('SELECT count(*) FROM docs WHERE data IS NOT NULL').fetchone()[0]
            top = max(d.execute('SELECT coalesce(max(v),0) FROM docs').fetchone()[0], int((d.execute("SELECT v FROM kv WHERE k='floor'").fetchone() or ['0'])[0]))
            d.execute("INSERT INTO kv(k,v) VALUES('floor',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (str(top + 1000000),))
            d.commit()
    except (OSError, EOFError, zlib.error, sqlite3.DatabaseError) as e:
        print('It could not be read: %s' % e)
        ok = False
    finally:
        if d:
            d.close()
    if not ok:
        if os.path.exists(tmp):
            os.unlink(tmp)
        print('This file is not a copy of the ERP database. Nothing was changed.')
        return 1
    if os.path.exists(cfg.db):
        os.replace(cfg.db, cfg.db + '.before-restore')
    for x in ('-wal', '-shm'):
        if os.path.exists(cfg.db + x):
            os.unlink(cfg.db + x)
    os.replace(tmp, cfg.db)
    print('Restored %d documents.' % n)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(command(Config(os.environ), sys.argv[1:]) or 0)
    except BrokenPipeError:
        sys.exit(0)
