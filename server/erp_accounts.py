"""Logins: passwords, devices that are signed in, one-time links, and what each role may reach."""
import hashlib
import hmac
import re
import secrets
import threading
import time

from erp_store import Bad, Who, loads

DAY = 86400
SHORT, LONG = 14 * 3600, 60 * DAY          # signed in for a working day, or "keep me signed in"
LINK_DAYS = 7
COMMON = set('''password password1 passw0rd 12345678 123456789 1234567890 11111111 00000000 87654321 qwertyuiop qwerty123 abcd1234 abc12345 iloveyou welcome1
umbrella umbrella1 umbrella123 fashion1 fashion123 admin123 admin1234 india123 chennai1 erode123 coimbatore tamilnadu letmein1 changeme 1q2w3e4r sunshine football'''.split())

# what decides whether a role reaches the locked records: the default roles of the page (src/05_const.js), then changes made in Settings
ROLE = {
    'manager': {'finance': 'edit', 'recon': 'edit', 'ceo': 'view', 'costs': True, 'salaries': False},
    'accounts': {'finance': 'edit', 'recon': 'edit', 'ceo': 'none', 'costs': True, 'salaries': True},
    'staff': {'finance': 'none', 'recon': 'none', 'ceo': 'none', 'costs': False, 'salaries': False},
    'listing': {'finance': 'none', 'recon': 'none', 'ceo': 'none', 'costs': False, 'salaries': False},
}


def obj(x):
    return x if isinstance(x, dict) else {}


def rights(role, saved, personal):
    """(level, sees salaries) of a role after the changes in Settings and the person's own rules; None if the role does not exist."""
    if role == 'ceo':
        return 'admin', True
    s = obj(obj(saved).get(role))
    if role in ROLE:
        r = dict(ROLE[role])
    elif s and s.get('custom'):
        r = dict(ROLE['staff'])
    else:
        return None
    for src in (s, obj(personal)):
        for k in ('finance', 'recon', 'ceo'):
            v = obj(src.get('modules')).get(k)
            if v is not None:
                r[k] = v
        for k in ('costs', 'salaries'):
            v = obj(src.get('abilities')).get(k)
            if v is not None:
                r[k] = bool(v)
    admin = any(r[k] in ('view', 'edit') for k in ('finance', 'recon', 'ceo')) or r['costs'] or r['salaries']
    return ('admin' if admin else 'interact'), bool(r['salaries'])


def sha(x):
    return hashlib.sha256(x.encode('utf-8')).hexdigest()


BUSY = threading.BoundedSemaphore(3)       # checking a password takes 16 MB and 0.1 s on purpose


def pass_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    with BUSY:
        h = hashlib.scrypt(password.encode('utf-8', 'replace'), salt=bytes.fromhex(salt), n=2 ** 14, r=8, p=3, maxmem=64 * 1024 * 1024, dklen=32)
    return 's1$%s$%s' % (salt, h.hex())


def pass_ok(password, stored):
    try:
        _, salt, _h = stored.split('$')
    except (AttributeError, ValueError):
        pass_hash(password, '00' * 16)      # same time for unknown names
        return False
    return hmac.compare_digest(pass_hash(password, salt), stored)


def norm_login(x):
    """Email in small letters, or the last ten digits of a phone number."""
    x = str(x or '').strip().lower()
    if re.match(r'^[+\d][\d\s\-()]{8,}$', x):
        d = re.sub(r'\D', '', x)
        return d[-10:] if len(d) >= 10 else d
    return x


def check_login(x):
    x = norm_login(x)
    if not re.match(r'^[a-z0-9][a-z0-9._+\-@]{2,79}$', x):
        raise Bad('login', 'Use an email address, a phone number, or a short name without spaces (3 letters or more).')
    return x


def check_pass(p, login='', name=''):
    p = str(p or '')
    if len(p) < 8:
        raise Bad('password', 'Use 8 characters or more.')
    if len(p) > 200:
        raise Bad('password', 'That is too long.')
    low = p.lower()
    if low in COMMON or low == (login or '-') or low.replace(' ', '') == (name or '-').lower().replace(' ', '') or len(set(low)) < 4:
        raise Bad('password', 'That one is too easy to guess. Try three words you will remember.')
    return p


def check_name(n):
    n = re.sub(r'\s+', ' ', str(n or '')).strip()[:80]
    if len(n) < 2:
        raise Bad('name', 'Type the name.')
    return n


class Tries:
    """Slows down guessing: few wrong tries per person and device, more per address, none lock out the rest of the team."""

    def __init__(self):
        self.lock, self.bad = threading.Lock(), {}

    def _list(self, key, now, window):
        l = [t for t in self.bad.get(key, ()) if t > now - window]
        if l:
            self.bad[key] = l
        else:
            self.bad.pop(key, None)
        return l

    def check(self, ip, login, known=False):
        now = time.time()
        with self.lock:
            for key, most, window in ((('p', ip, login), 6, 900), (('i', ip), 40, 900)) + (() if known else ((('l', login), 60, 3600),)):
                l = self._list(key, now, window)
                if len(l) >= most:
                    wait = int(l[-most] + window - now) + 1
                    raise Bad('wait', 'Too many wrong tries. Wait %d minute%s and try again.' % ((wait + 59) // 60, '' if wait <= 60 else 's'))

    def wrong(self, ip, login):
        now = time.time()
        with self.lock:
            for key in (('p', ip, login), ('i', ip), ('l', login)):
                self.bad.setdefault(key, []).append(now)
            if len(self.bad) > 20000:
                self.bad = {k: v for k, v in self.bad.items() if v[-1] > now - 3600}

    def right(self, ip, login):
        with self.lock:
            self.bad.pop(('p', ip, login), None)


class Accounts:
    def __init__(self, store):
        self.st, self.tries, self.memo = store, Tries(), None

    # ---- what a person may reach right now
    def forget(self):
        self.memo = None

    def _roles(self):
        m = self.memo
        if m is None:
            a, r = self.st.read('settings/access') or {}, self.st.read('settings/roles') or {}
            m = self.memo = (obj(a.get('people')), obj(r.get('roles')))
        return m

    def who(self, uid):
        """None when the login does not exist or is switched off."""
        with self.st.lock:
            u = self.st.db.execute('SELECT name, owner, active, login FROM users WHERE id=?', (uid,)).fetchone()
        if not u or not u[2] or not u[3]:
            return None
        if u[1]:
            return Who(uid, u[0], 'owner', True, True)
        people, saved = self._roles()
        a = obj(people.get(uid))
        got = rights(a.get('role'), saved, a.get('perms')) if a.get('role') and a.get('status') != 'suspended' else None
        if not got:
            return Who(uid, u[0], 'none')
        return Who(uid, u[0], got[0], a.get('role') == 'ceo', got[1])

    def names(self):
        with self.st.lock:
            return [{'id': i, 'name': n, 'off': 0 if a and l else 1} for i, n, a, l in self.st.db.execute('SELECT id, name, active, login FROM users')]

    # ---- signed-in devices
    def start(self, uid, keep, device, ip):
        token, now = secrets.token_urlsafe(32), int(time.time())
        ends = now + (LONG if keep else SHORT)
        with self.st.lock:
            self.st.db.execute('INSERT INTO sessions(h,uid,created,seen,ends,keep,device,ip) VALUES(?,?,?,?,?,?,?,?)', (sha(token), uid, now, now, ends, 1 if keep else 0, device[:200], ip))
            self.st.db.execute('UPDATE users SET last=? WHERE id=?', (now, uid))
            # at most 25 devices per person: the oldest go
            self.st.db.execute('DELETE FROM sessions WHERE uid=? AND h NOT IN (SELECT h FROM sessions WHERE uid=? ORDER BY seen DESC LIMIT 25)', (uid, uid))
        return token, ends

    def session(self, token):
        """The user id behind a cookie, or None. A device in use stays signed in."""
        if not token or len(token) > 100:
            return None
        h, now = sha(token), int(time.time())
        with self.st.lock:
            r = self.st.db.execute('SELECT uid, seen, ends, keep FROM sessions WHERE h=?', (h,)).fetchone()
            if not r or r[2] < now:
                return None
            if now - r[1] > 600:
                self.st.db.execute('UPDATE sessions SET seen=?, ends=? WHERE h=?', (now, now + (LONG if r[3] else SHORT), h))
        return r[0]

    def alive(self, h):
        """Is this session (its fingerprint) still open?"""
        with self.st.lock:
            r = self.st.db.execute('SELECT ends FROM sessions WHERE h=?', (h,)).fetchone()
        return bool(r) and r[0] > int(time.time())

    def end(self, token):
        with self.st.lock:
            self.st.db.execute('DELETE FROM sessions WHERE h=?', (sha(token or ''),))

    def end_all(self, uid, but=None):
        with self.st.lock:
            self.st.db.execute('DELETE FROM sessions WHERE uid=? AND h<>?', (uid, sha(but) if but else ''))

    # ---- signing in
    def login(self, login, password, keep, device, ip):
        login = norm_login(login)
        with self.st.lock:
            u = self.st.db.execute('SELECT id, pass, active FROM users WHERE login=?', (login,)).fetchone()
            known = bool(u) and bool(self.st.db.execute("SELECT 1 FROM audit WHERE uid=? AND ip=? AND what='signed in' AND at>? LIMIT 1", (u[0], ip, int(time.time()) - 60 * DAY)).fetchone())
        self.tries.check(ip, login, known)      # guessing from many addresses does not lock out somebody at a place where they signed in before
        if not pass_ok(str(password or '')[:300], u[1] if u and u[1] else None) or not u[2]:
            self.tries.wrong(ip, login)
            self.note(u[0] if u else None, 'wrong password' if u else 'unknown name', ip)       # never what was typed: people type passwords into the wrong box
            raise Bad('wrong', 'That login and password do not match.')
        self.tries.right(ip, login)
        self.note(u[0], 'signed in', ip)
        return u[0], self.start(u[0], keep, device, ip)

    def note(self, uid, what, ip=''):
        with self.st.lock:
            self.st.db.execute('INSERT INTO audit(at,uid,what,ip) VALUES(?,?,?,?)', (int(time.time()), uid, what, ip))

    # ---- one-time links: the first owner, new people, forgotten passwords
    def link(self, uid, kind='join', days=LINK_DAYS):
        code, ends = secrets.token_urlsafe(18), int(time.time() + days * DAY)
        with self.st.lock:
            self.st.db.execute('DELETE FROM links WHERE kind=? AND uid IS ?', (kind, uid))
            self.st.db.execute('INSERT INTO links(h,uid,kind,ends) VALUES(?,?,?,?)', (sha(code), uid, kind, ends))
        return code, ends

    def look(self, code, kind='join'):
        with self.st.lock:
            r = self.st.db.execute('SELECT uid FROM links WHERE h=? AND kind=? AND ends>?', (sha(str(code or '')[:100]), kind, int(time.time()))).fetchone()
            if not r:
                raise Bad('link', 'This link has been used or is too old. Ask for a new one.')
            if kind == 'setup':
                return None
            u = self.st.db.execute('SELECT id, name, login, owner FROM users WHERE id=? AND active=1 AND login IS NOT NULL', (r[0],)).fetchone()
        if not u:
            raise Bad('link', 'This login no longer exists.')
        return {'id': u[0], 'name': u[1], 'login': u[2]}

    def use(self, code, password, device, ip, keep=True):
        u = self.look(code)
        p = pass_hash(check_pass(password, u['login'], u['name']))
        with self.st.lock:
            if not self.st.db.execute('DELETE FROM links WHERE h=?', (sha(code),)).rowcount:
                raise Bad('link', 'This link has been used or is too old. Ask for a new one.')
            self.st.db.execute('UPDATE users SET pass=? WHERE id=?', (p, u['id']))
        self.end_all(u['id'])
        self.note(u['id'], 'chose a password', ip)
        return u['id'], self.start(u['id'], keep, device, ip)

    def has_owner(self):
        with self.st.lock:
            return bool(self.st.db.execute('SELECT 1 FROM users WHERE owner=1').fetchone())

    def setup(self, code, name, login, password, device, ip):
        self.tries.check(ip, '#setup')
        try:
            self.look(code, 'setup')
        except Bad:
            self.tries.wrong(ip, '#setup')
            raise Bad('link', 'This setup code is not right, or it is older than two days. Run “umbrella-erp setup-link” on the server for a new one.')
        name, login = check_name(name), check_login(login)
        p = pass_hash(check_pass(password, login, name))
        with self.st.lock:
            if self.has_owner():
                raise Bad('link', 'The ERP is set up already. Sign in instead.')
            uid = self._insert(name, login, p, 1)
            self.st.db.execute("DELETE FROM links WHERE kind='setup'")
        self.note(uid, 'set up the ERP', ip)
        return uid, self.start(uid, True, device, ip)

    def _insert(self, name, login, p, owner=0, uid=None):
        uid = uid or 'u' + secrets.token_hex(8)
        with self.st.lock:
            if self.st.db.execute('SELECT 1 FROM users WHERE login=?', (login,)).fetchone():
                raise Bad('login', 'Somebody already signs in with that.')
            old = self.st.db.execute('SELECT login FROM users WHERE id=?', (uid,)).fetchone()
            if old and old[0]:
                raise Bad('login', 'This person has a login already.')
            if old:
                self.st.db.execute('UPDATE users SET login=?, name=?, pass=?, active=1 WHERE id=?', (login, name, p, uid))
            else:
                self.st.db.execute('INSERT INTO users(id,login,name,pass,owner,active,created) VALUES(?,?,?,?,?,1,?)', (uid, login, name, p, owner, int(time.time())))
        return uid

    # ---- looking after the team (owner and people with the CEO role)
    def people(self):
        now = int(time.time())
        with self.st.lock:
            got = self.st.db.execute('''SELECT u.id, u.login, u.name, u.owner, u.active, u.last, u.pass IS NOT NULL,
                (SELECT count(*) FROM sessions s WHERE s.uid=u.id AND s.ends>?), (SELECT max(ends) FROM links l WHERE l.uid=u.id AND l.kind='join' AND l.ends>?)
                FROM users u WHERE u.login IS NOT NULL ORDER BY u.name''', (now, now)).fetchall()
        return [{'id': r[0], 'login': r[1], 'name': r[2], 'owner': bool(r[3]), 'active': bool(r[4]), 'last': r[5], 'ready': bool(r[6]), 'devices': r[7], 'link': r[8]} for r in got]

    def _target(self, me, uid):
        with self.st.lock:
            r = self.st.db.execute('SELECT id, owner, name, login FROM users WHERE id=? AND login IS NOT NULL', (str(uid or ''),)).fetchone()
        if not r:
            raise Bad('missing', 'This login no longer exists.')
        if r[1] and uid != me.uid:
            raise Bad('denied', 'Only the owner can change the owner’s login.')
        return r

    def create(self, me, login, name, uid=None):
        """uid is given for somebody known from the ERP inside Claude, so their old records stay theirs."""
        if uid is not None and not re.match(r'^[A-Za-z0-9_]{6,64}$', str(uid)):
            raise Bad('invalid_argument', 'bad id')
        uid = self._insert(check_name(name), check_login(login), None, 0, uid)
        self.note(me.uid, 'made a login for ' + uid)
        return uid

    def update(self, me, uid, login=None, name=None, active=None):
        r = self._target(me, uid)
        with self.st.lock:
            if name is not None:
                self.st.db.execute('UPDATE users SET name=? WHERE id=?', (check_name(name), uid))
            if login is not None and norm_login(login) != r[3]:
                login = check_login(login)
                if self.st.db.execute('SELECT 1 FROM users WHERE login=? AND id<>?', (login, uid)).fetchone():
                    raise Bad('login', 'Somebody already signs in with that.')
                self.st.db.execute('UPDATE users SET login=? WHERE id=?', (login, uid))
            if active is not None and not r[1]:
                self.st.db.execute('UPDATE users SET active=? WHERE id=?', (1 if active else 0, uid))
                if not active:
                    self.end_all(uid)
        self.note(me.uid, 'changed the login of ' + uid + ('' if active is None else ', on' if active else ', off'))

    def remove(self, me, uid):
        r = self._target(me, uid)
        if r[1] or uid == me.uid:
            raise Bad('denied', 'You cannot remove your own login.')
        with self.st.lock:      # the name stays, because history mentions it
            self.st.db.execute('UPDATE users SET login=NULL, pass=NULL, active=0 WHERE id=?', (uid,))
            self.st.db.execute('DELETE FROM links WHERE uid=?', (uid,))
        self.end_all(uid)
        self.note(me.uid, 'removed the login of ' + uid)

    def change_pass(self, me, old, new, token, ip):
        with self.st.lock:
            u = self.st.db.execute('SELECT login, name, pass FROM users WHERE id=?', (me.uid,)).fetchone()
        self.tries.check(ip, u[0], True)
        if not pass_ok(str(old or '')[:300], u[2]):
            self.tries.wrong(ip, u[0])
            raise Bad('wrong', 'Your old password is not right.')
        p = pass_hash(check_pass(new, u[0], u[1]))
        with self.st.lock:
            self.st.db.execute('UPDATE users SET pass=? WHERE id=?', (p, me.uid))
        self.end_all(me.uid, token)
        self.note(me.uid, 'changed the password', ip)

    def devices(self, uid, token):
        mine = sha(token or '')
        with self.st.lock:
            got = self.st.db.execute('SELECT h, created, seen, device FROM sessions WHERE uid=? AND ends>? ORDER BY seen DESC', (uid, int(time.time()))).fetchall()
        return [{'since': c, 'seen': s, 'device': d, 'this': h == mine} for h, c, s, d in got]
