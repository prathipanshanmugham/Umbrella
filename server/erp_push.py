"""Messages on the phone, also while the ERP is closed (web push).

The push itself is empty: it only wakes the phone. The phone then asks this server, with its own login, what is new,
and shows that. So no name or text ever passes through the push services of Google, Apple or Mozilla.
"""
import base64
import calendar
import collections
import hashlib
import hmac
import json
import queue
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import quote, urlsplit

from erp_extras import today
from erp_store import Bad, loads

SCHEMA = '''
CREATE TABLE IF NOT EXISTS push_subs(id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, sess TEXT NOT NULL, endpoint TEXT UNIQUE NOT NULL, want TEXT NOT NULL, at INTEGER NOT NULL, cur INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, nxt INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, at INTEGER NOT NULL, go INTEGER NOT NULL, kind TEXT NOT NULL, t TEXT NOT NULL, b TEXT NOT NULL, hush TEXT NOT NULL DEFAULT '', u TEXT NOT NULL, tag TEXT NOT NULL, num INTEGER NOT NULL DEFAULT 1, held INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS notices_uid ON notices(uid, id);
'''
# what somebody can ask for on a device: messages and tasks for me, every message in the rooms, questions from the website, new orders, the morning line; hush: do not show the words
WANTS = ('me', 'all', 'ask', 'order', 'morning', 'hush')
SERVICES = re.compile(r'^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)$')
OPEN = ('new', 'making', 'packed')

# ---- the signature the push services ask for (VAPID, ES256): elliptic curve P-256 in plain Python
P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)


def _double(p):
    x, y, z = p
    if not y or not z:
        return (0, 1, 0)
    d = z * z % P
    g = y * y % P
    b = x * g % P
    a = 3 * (x - d) * (x + d) % P
    x3 = (a * a - 8 * b) % P
    return (x3, (a * (4 * b - x3) - 8 * g * g) % P, ((y + z) ** 2 - g - d) % P)


def _add(p, q):
    if not p[2]:
        return q
    if not q[2]:
        return p
    z1, z2 = p[2] * p[2] % P, q[2] * q[2] % P
    u1, u2 = p[0] * z2 % P, q[0] * z1 % P
    s1, s2 = p[1] * z2 * q[2] % P, q[1] * z1 * p[2] % P
    if u1 == u2:
        return _double(p) if s1 == s2 else (0, 1, 0)
    h, r = (u2 - u1) % P, (s2 - s1) % P
    h2 = h * h % P
    h3, v = h2 * h % P, u1 * h2 % P
    x3 = (r * r - h3 - 2 * v) % P
    return (x3, (r * (v - x3) - s1 * h3) % P, h * p[2] * q[2] % P)


def times(k, pt=G):
    """k times a point. The same number of steps for every k."""
    a, b = (0, 1, 0), (pt[0], pt[1], 1)
    for i in range(255, -1, -1):
        if k >> i & 1:
            a, b = _add(a, b), _double(b)
        else:
            a, b = _double(a), _add(a, b)
    i = pow(a[2], P - 2, P)
    return (a[0] * i * i % P, a[1] * i * i * i % P)


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b'=').decode()


def sign(d, text):
    """ECDSA with a number per message that follows from key and message (RFC 6979), as r and s, 32 bytes each."""
    h = hashlib.sha256(text).digest()
    z = int.from_bytes(h, 'big')
    x, h1 = d.to_bytes(32, 'big'), (z % N).to_bytes(32, 'big')
    k, v = b'\0' * 32, b'\1' * 32
    mac = lambda k, m: hmac.new(k, m, hashlib.sha256).digest()
    k = mac(k, v + b'\0' + x + h1)
    v = mac(k, v)
    k = mac(k, v + b'\1' + x + h1)
    v = mac(k, v)
    while True:
        v = mac(k, v)
        n = int.from_bytes(v, 'big')
        if 0 < n < N:
            r = times(n)[0] % N
            s = pow(n, N - 2, N) * (z + r * d) % N
            if r and s:
                return r.to_bytes(32, 'big') + s.to_bytes(32, 'big')
        k = mac(k, v + b'\0')
        v = mac(k, v)


class NoMoves(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):
        return None


class Push:
    def __init__(self, store, accounts, origin, env, log):
        self.st, self.acc, self.origin, self.log = store, accounts, origin, log
        self.any, self.fixed = env.get('ERP_PUSH_ANY') == '1', env.get('ERP_PUSH_HOUR')       # tests only
        self.box, self.wake, self.seen = queue.Queue(5000), threading.Event(), collections.OrderedDict()
        self.tokens, self.closing = {}, False
        self.open = urllib.request.build_opener(NoMoves)
        with store.lock:
            store.db.executescript(SCHEMA)
        k = store.kv('push_key')
        if not k:
            k = '%064x' % (secrets.randbelow(N - 1) + 1)
            store.kv('push_key', k)
        self.d = int(k, 16)
        x, y = times(self.d)
        self.public = b64(b'\4' + x.to_bytes(32, 'big') + y.to_bytes(32, 'big'))

    def hour(self):
        return int(self.fixed) if self.fixed else int(time.strftime('%H', time.gmtime(time.time() + 19800)))

    def q(self, sql, a=()):
        with self.st.lock:
            return self.st.db.execute(sql, a).fetchall()

    # ---- what a device asks
    def ask(self, who, sess, d):
        op, end = d.get('op'), str(d.get('endpoint') or '')[:1000]
        if op == 'off':
            self.q('DELETE FROM push_subs WHERE endpoint=? AND uid=?', (end, who.uid))
            return {'on': False}
        if op == 'on':
            u = urlsplit(end)
            if not self.any and (u.scheme != 'https' or not SERVICES.match(u.hostname or '') or u.port not in (None, 443)):
                raise Bad('push', 'This browser uses a push service that the ERP does not know.')
            w = d.get('want') if isinstance(d.get('want'), dict) else {}
            want = json.dumps({k: 1 for k in WANTS if w.get(k)})
            with self.st.lock:
                top = self.st.db.execute('SELECT coalesce(max(id),0) FROM notices').fetchone()[0]
                self.st.db.execute('DELETE FROM push_subs WHERE uid=? AND endpoint<>? AND id NOT IN (SELECT id FROM push_subs WHERE uid=? ORDER BY id DESC LIMIT 9)', (who.uid, end, who.uid))
                self.st.db.execute('INSERT INTO push_subs(uid,sess,endpoint,want,at,cur) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET cur=CASE WHEN uid=excluded.uid THEN cur ELSE excluded.cur END, uid=excluded.uid, sess=excluded.sess, want=excluded.want, fails=0, nxt=0',
                                   (who.uid, sess, end, want, int(time.time()), top))
        if op == 'moved' and (self.any or SERVICES.match(urlsplit(end).hostname or '')):
            self.q('UPDATE OR IGNORE push_subs SET endpoint=?, sess=?, fails=0, nxt=0 WHERE endpoint=? AND uid=?', (end, sess, str(d.get('from') or '')[:1000], who.uid))
        r = self.q('SELECT want, id FROM push_subs WHERE endpoint=? AND uid=?', (end, who.uid)) if end else []
        if op == 'test' and r:      # only this device rings
            self.put([who.uid], 'test:%d' % r[0][1], 'It works', 'This is how the ERP reaches you, also when it is closed.', '/', 'test')
        return {'key': self.public, 'on': bool(r), 'want': json.loads(r[0][0]) if r else {}}

    def news(self, who, end):
        """The phone woke up: what has it not shown yet?"""
        with self.st.lock:
            s = self.st.db.execute('SELECT id, cur, want FROM push_subs WHERE endpoint=? AND uid=?', (str(end or '')[:1000], who.uid)).fetchone()
            if not s:
                return {'list': []}
            l = self.st.db.execute('SELECT id, kind, t, b, hush, u, tag, num FROM notices WHERE uid=? AND id>? AND held=0 AND at>? ORDER BY id', (who.uid, s[1], int(time.time()) - 86400)).fetchall()
            if l:
                self.st.db.execute('UPDATE push_subs SET cur=? WHERE id=?', (l[-1][0], s[0]))
        want, by = json.loads(s[2]), collections.OrderedDict()
        for i, kind, t, b, hush, u, tag, num in l:
            if not self.wants(want, kind, s[0]):
                continue
            n, before = num, by.pop(tag, None)
            if before:      # several of one sort become one line
                n += before['n']
                if kind in ('order', 'ask'):
                    t, b, hush = '%d %s' % (n, 'new orders' if kind == 'order' else 'questions from the website'), 'Ready to pack.' if kind == 'order' else b, ''
            by[tag] = {'t': hush if want.get('hush') and hush else t, 'b': '' if want.get('hush') and hush else b, 'u': u, 'g': tag, 'n': n}
        return {'list': list(by.values())[-5:]}

    @staticmethod
    def wants(want, kind, sid):
        return kind == 'test:%d' % sid or bool(want.get(kind))

    # ---- somebody should hear of something
    def put(self, uids, kind, t, b, u, tag, hush='', night=True, num=1):
        now = int(time.time())
        hour, go = self.hour(), now
        if not night and (hour >= 22 or hour < 7):      # what can wait does not ring at night
            go = now + ((31 if hour >= 22 else 7) - hour) * 3600 - int(time.strftime('%M', time.gmtime(now + 19800))) * 60
        with self.st.lock:
            for uid in set(uids):
                self.st.db.execute('INSERT INTO notices(uid,at,go,kind,t,b,hush,u,tag,num,held) VALUES(?,?,?,?,?,?,?,?,?,?,?)', (uid, max(now, go), go, kind, t[:90], b[:220], hush[:90], u[:200], tag[:80], num, 1 if go > now else 0))
        self.wake.set()

    def subscribers(self, kind=None):
        return {r[0] for r in self.q('SELECT uid, want FROM push_subs') if not kind or json.loads(r[1]).get(kind)}

    # ---- every change in the books passes here. It only puts it aside, so saving stays fast
    def look(self, changes):
        for c in changes:
            p = c['p'].split('/')
            if len(p) == 4 and p[0] == 'open' and p[2] in ('messages', 'tasks', 'tickets', 'orders') and not c.get('x'):
                try:
                    self.box.put_nowait((p[2], c['p'], c.get('d')))
                    self.wake.set()
                except queue.Full:
                    return

    def fresh(self, kind, path, d):
        """The records in a change that are new, not only changed: [(id, record)]"""
        rows = d.get('rows') if isinstance(d, dict) and set(d) <= {'rows', '_s', 'p', 'v', 'n'} else None
        if rows is None:
            r = self.q('SELECT id, data FROM docs WHERE path=? AND data IS NOT NULL', (path,))
            x = loads(r[0][1]) if r else {}
            rows = (x.get('rows') or {}) if x.get('_s') else {r[0][0]: x} if r else {}
        out, now = [], time.time()
        for i, x in rows.items():
            if not isinstance(x, dict) or x.get('demo'):
                continue
            at = str(x.get('at') if kind == 'messages' else x.get('createdAt') or '')
            if not re.match(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d', at) or not ('text' in x if kind == 'messages' else 'title' in x if kind == 'tasks' else 'no' in x):
                continue
            try:
                t = calendar.timegm(time.strptime(at[:19], '%Y-%m-%dT%H:%M:%S'))
            except (ValueError, OverflowError):
                continue
            if abs(now - t) > 600 or (kind, i) in self.seen:
                continue
            self.seen[(kind, i)] = 1
            while len(self.seen) > 4000:
                self.seen.popitem(last=False)
            out.append((i, x))
        return out

    def people(self):
        """Employee id -> login id: tasks and mentions can point at either."""
        return {i: e.get('memberId') for i, e in self.st.rows('open/v1/employees').items() if e.get('memberId')}

    def think(self, kind, path, d):
        subs = self.subscribers()
        l = self.fresh(kind, path, d)
        if not subs or not l:
            return
        names, emp = {x['id']: x['name'] for x in self.acc.names()}, self.people() if kind in ('messages', 'tasks') else {}
        uid = lambda x: emp.get(x, x)
        name = lambda x: names.get(x) or 'Somebody'
        if kind == 'messages':
            rooms = None
            for i, m in l:
                ch, by, text = str(m.get('ch') or ''), m.get('by'), re.sub(r'\s+', ' ', str(m.get('text') or ''))
                link = '/#chat:' + quote(ch, safe='')
                if ch.startswith('dm:'):
                    to = {x for x in ch.split(':')[1:] if x != by}
                    self.put(to & subs, 'me', name(by), text, link, 'chat:' + ch, 'New message from ' + name(by))
                    continue
                if rooms is None:
                    rooms = {'general': 'General', 'announce': 'Announcements', **{'b:' + k: b.get('name') for k, b in self.st.rows('open/v1/brands').items()}, **{'l:' + k: b.get('name') for k, b in self.st.rows('open/v1/warehouses').items()}}
                me = {uid(x) for x in m.get('mentions') or []} - {by}
                if ch == 'announce':
                    me = subs - {by}
                t = '%s in %s' % ('Autopilot' if m.get('auto') else name(by), rooms.get(ch) or 'a chat')
                self.put(me & subs, 'me', t, text, link, 'chat:' + ch, 'New message in ' + (rooms.get(ch) or 'a chat'))
                if not m.get('auto'):
                    self.put(subs - me - {by}, 'all', t, text, link, 'chat:' + ch, 'New message in ' + (rooms.get(ch) or 'a chat'), night=False)
        elif kind == 'tasks':
            for i, t in l:
                to = uid(t.get('assignee'))
                if to in subs and to != t.get('by') and not t.get('done'):
                    self.put([to], 'me', 'Task from ' + (name(t.get('by')) if t.get('by') in names else 'the ERP'), str(t.get('title') or '') + (', by ' + day_word(t.get('due')) if t.get('due') else ''), '/#tasks', 'task:' + i, 'A new task for you')
        elif kind == 'tickets':
            for i, t in l:
                if t.get('from') == 'website':
                    self.put(subs, 'ask', 'Question from the website', '%s: %s' % (t.get('customerName') or 'A visitor', t.get('subject') or ''), '/#support', 'ask', 'A question from the website', night=False)
        elif kind == 'orders':
            new = [o for _, o in l if o.get('status') in ('new', 'making') and str(o.get('date') or '') >= today(-3)]
            if new:
                first = str(new[0].get('no') or '')
                who = {o.get('createdBy') for o in new if not o.get('auto')}        # whoever typed it knows it already
                self.put(subs - (who if len(who) == 1 else set()), 'order', 'New order ' + first if len(new) == 1 else '%d new orders' % len(new), 'Ready to pack.' if len(new) == 1 else '%s and others are ready to pack.' % first, '/#oms', 'order', '', night=False, num=len(new))

    # ---- nine in the morning
    def morning(self):
        subs = self.subscribers('morning')
        if not subs:
            return
        orders = [o for o in self.st.rows('open/v1/orders').values() if not o.get('demo') and not o.get('bulk')]
        wait = [o for o in orders if o.get('status') in OPEN]
        back = sum(1 for r in self.st.rows('open/v1/returns').values() if r.get('condition') == 'pending' and not r.get('demo'))
        tasks, emp = [t for t in self.st.rows('open/v1/tasks').values() if not t.get('done') and t.get('due') and str(t['due']) <= today()], self.people()
        for uid in subs:
            l = []
            if wait:
                old = min(str(o.get('date') or today()) for o in wait)
                l.append('%d %s to ship%s' % (len(wait), 'order' if len(wait) == 1 else 'orders', ', the oldest from ' + day_word(old) if old < today() else ''))
            if back:
                l.append('%d returned %s to open' % (back, 'parcel' if back == 1 else 'parcels'))
            n = sum(1 for t in tasks if emp.get(t.get('assignee'), t.get('assignee')) == uid)
            if n:
                l.append('%d %s for you' % (n, 'task' if n == 1 else 'tasks'))
            self.put([uid], 'morning', 'Good morning', (', '.join(l) + '.') if l else 'Nothing is waiting. Have a good day.', '/', 'morning')

    # ---- sending
    def token(self, host):
        """Good for twelve hours, one for each push service."""
        t = self.tokens.get(host)
        if not t or t[0] < time.time() + 3600:
            exp = int(time.time()) + 43200
            sub = self.origin if self.origin.startswith('https://') else 'https://www.umbrellafashioncompany.com'
            body = b64(b'{"typ":"JWT","alg":"ES256"}') + '.' + b64(json.dumps({'aud': host, 'exp': exp, 'sub': sub}).encode())
            t = self.tokens[host] = (exp, body + '.' + b64(sign(self.d, body.encode())))
        return t[1]

    def send(self, endpoint, urgent):
        u = urlsplit(endpoint)
        req = urllib.request.Request(endpoint, data=b'', method='POST', headers={'TTL': '43200', 'Urgency': 'high' if urgent else 'normal', 'Content-Length': '0',
                                                                                 'Authorization': 'vapid t=%s, k=%s' % (self.token('%s://%s' % (u.scheme, u.netloc)), self.public)})
        try:
            with self.open.open(req, timeout=12) as r:
                return r.status
        except urllib.error.HTTPError as e:
            return e.code
        except (OSError, ValueError):
            return 0

    def deliver(self):
        now = int(time.time())
        with self.st.lock:      # the night is over: what waited goes to the end of the line, behind everything already told
            for r in self.st.db.execute('SELECT id, uid, kind, t, b, hush, u, tag, num FROM notices WHERE held=1 AND go<=? ORDER BY id', (now,)).fetchall():
                self.st.db.execute('INSERT INTO notices(uid,at,go,kind,t,b,hush,u,tag,num,held) VALUES(?,?,?,?,?,?,?,?,?,?,0)', (r[1], now, now) + tuple(r[2:]))
                self.st.db.execute('DELETE FROM notices WHERE id=?', (r[0],))
        rows = self.q('SELECT s.id, s.uid, s.sess, s.endpoint, s.want, s.sent, s.fails, n.id, n.kind FROM push_subs s JOIN notices n ON n.uid=s.uid AND n.id>s.sent AND n.id>s.cur WHERE n.held=0 AND n.at>? AND s.nxt<=? ORDER BY s.id, n.id', (now - 43200, now))
        by = collections.OrderedDict()
        for sid, uid, sess, end, want, sent, fails, nid, kind in rows:
            x = by.setdefault(sid, {'uid': uid, 'sess': sess, 'end': end, 'fails': fails, 'top': nid, 'kinds': set()})
            x['top'] = nid
            if self.wants(json.loads(want), kind, sid):
                x['kinds'].add(kind.split(':')[0])
        for sid, x in by.items():
            who = self.acc.who(x['uid'])
            if not who or who.level == 'none' or not self.acc.alive(x['sess']):     # signed out, or no longer in the team
                self.q('DELETE FROM push_subs WHERE id=?', (sid,))
                continue
            if not x['kinds']:
                self.q('UPDATE push_subs SET sent=? WHERE id=?', (x['top'], sid))
                continue
            code = self.send(x['end'], bool(x['kinds'] & {'me', 'test'}))
            if 200 <= code < 300:
                self.q('UPDATE push_subs SET sent=?, fails=0, nxt=0 WHERE id=?', (x['top'], sid))
            elif code in (404, 410) or x['fails'] >= 9:
                self.q('DELETE FROM push_subs WHERE id=?', (sid,))
            else:
                self.log('push refused with', code, 'by', urlsplit(x['end']).hostname)
                self.q('UPDATE push_subs SET fails=fails+1, nxt=? WHERE id=?', (now + min(21600, 60 * 3 ** x['fails']), sid))

    def loop(self):
        tidy = 0
        while not self.closing:
            self.wake.wait(20)
            self.wake.clear()
            try:
                while True:
                    try:
                        x = self.box.get_nowait()
                    except queue.Empty:
                        break
                    try:
                        self.think(*x)
                    except Exception as e:      # one odd record must not stop the rest
                        self.log('push:', x[0], repr(e))
                hour, day = self.hour(), today()
                if hour >= 9 and self.st.kv('push_morning') != day:
                    self.st.kv('push_morning', day)
                    if hour < 12:
                        self.morning()
                self.deliver()
                if time.time() - tidy > 3600:
                    tidy = time.time()
                    self.q('DELETE FROM notices WHERE at<?', (int(tidy) - 3 * 86400,))
            except Exception as e:
                self.log('push:', repr(e))
                time.sleep(5)


def day_word(d):
    d = str(d or '')
    if d == today():
        return 'today'
    if d == today(1):
        return 'tomorrow'
    if d == today(-1):
        return 'yesterday'
    m = re.match(r'^\d{4}-(\d\d)-(\d\d)$', d)
    return '%d %s' % (int(m.group(2)), ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')[int(m.group(1)) - 1]) if m and 1 <= int(m.group(1)) <= 12 else d
