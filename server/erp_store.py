"""Records of the ERP: who may read and write them, versions, and the list of changes.

The page keeps its records in documents (JSON objects) under paths such as
    open/v1/orders/2026-12-ab12cd      everybody with a role
    locked/v1/expenses/2026-12-ff00aa  only roles that see money, cost prices or salaries
    settings/company, members/<person>, logs/<person>/days/<day>
Every write gets the next number (v). A page that was offline asks for "everything after v".
"""
import datetime
import json
import re
import sqlite3
import threading
import time

LEVEL = {'none': 0, 'interact': 1, 'admin': 2, 'owner': 3}
SEGMENT = re.compile(r'^[A-Za-z0-9_\-.~:@+]{1,200}$')
MAX_DOC = 256 * 1024
MAX_DEPTH = 32
PATCH_IN_EVENT = 24 * 1024
SALARY = ('hrpay', 'payitems', 'payroll')          # one person's pay: only for roles that may see salaries
TOMB_DAYS = 45


class Bad(Exception):
    """An answer the page understands: {code, message}."""

    def __init__(self, code, message=''):
        super().__init__(message)
        self.code, self.message = code, message


class Who:
    """The person behind a request, with what the role allows at this moment."""
    __slots__ = ('uid', 'name', 'level', 'manage', 'salaries')

    def __init__(self, uid, name, level, manage=False, salaries=False):
        self.uid, self.name, self.level, self.manage, self.salaries = uid, name, level, manage, salaries

    def key(self):
        return (self.level, self.manage, self.salaries)


def now_iso(t=None):
    return datetime.datetime.fromtimestamp(time.time() if t is None else t, datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z'


def dumps(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def _no_nan(x):
    raise ValueError('not a number')


def loads(text):
    return json.loads(text, parse_constant=_no_nan)


def merge(a, b):
    """Same as in the page: objects are joined, everything else is replaced, null is kept as null."""
    out = dict(a)
    for k, v in b.items():
        cur = out.get(k)
        out[k] = merge(cur, v) if isinstance(v, dict) and isinstance(cur, dict) else v
    return out


def depth(o, limit=MAX_DEPTH + 1):
    if limit <= 0:
        return 1
    if isinstance(o, dict):
        kids = o.values()
    elif isinstance(o, list):
        kids = o
    else:
        return 0
    best = 0
    for k in kids:
        if isinstance(k, (dict, list)):
            best = max(best, depth(k, limit - 1))
    return 1 + best


def split(path, even):
    if not isinstance(path, str) or len(path) > 1000:
        raise Bad('invalid_argument', 'bad path')
    s = path.split('/')
    if (len(s) % 2 == 0) != even or len(s) > 16 or not all(SEGMENT.match(x) and x not in ('.', '..') for x in s):
        raise Bad('invalid_argument', 'bad path ' + path[:120])
    return s


def allowed(who, s, write):
    """s = the path in pieces; for a collection, without the document."""
    top, lv = s[0], LEVEL.get(who.level, 0)
    second = s[1] if len(s) > 1 else ''
    if lv < 1:      # signed in, but without a role: only what the waiting screen needs
        if top == 'members':
            return second == who.uid or (not second and not write)
        return top == 'settings' and not write and second in ('', 'access', 'roles', 'company')
    if top == 'open':
        return True
    if top == 'locked':
        if lv < 2:
            return False
        if len(s) > 2 and s[2] in SALARY and not who.salaries:
            return s[2] == 'payroll' and not write      # sees the monthly total, never one person
        return True
    if top == 'settings':
        if not write:
            return True
        return who.manage if second in ('access', 'roles', '') else lv >= 2
    if top == 'members':
        return not write or second == who.uid or lv >= 2
    if top == 'logs':
        if second == who.uid:
            return True
        return who.manage if write else lv >= 2
    return False


def masked(who, s):
    return s[0] == 'locked' and len(s) > 2 and s[2] in ('payroll', 'lockedbin') and not who.salaries


PAY_SUMS = ('gross', 'incentives', 'reimbursed', 'deductions', 'pfEmp', 'pfEr', 'eps', 'pfOther', 'esiEmp', 'esiEr', 'pt', 'tds', 'net', 'ctc')


def mask(s, data):
    """What somebody without the right to see salaries gets instead."""
    if not isinstance(data, dict) or not isinstance(data.get('rows'), dict):
        return {'_s': 1, 'p': 'all', 'rows': {}}
    if s[2] == 'lockedbin':
        return dict(data, rows={k: v for k, v in data['rows'].items() if not (isinstance(v, dict) and v.get('col') in SALARY)})
    # payslips joined per month, payment day and account: totals stay right, no person can be seen
    out = {}
    for row in data['rows'].values():
        if not isinstance(row, dict):
            continue
        key = 'sum~%s~%s~%s' % (row.get('month') or '', row.get('paidOn') or '', row.get('accountId') or '')
        t = out.get(key)
        if t is None:
            t = out[key] = {k: row.get(k) for k in ('month', 'paidOn', 'accountId', 'createdAt', 'demo') if k in row}
            t['employeeId'] = None
            t['people'] = []
        t['people'].append(row.get('employeeId'))
        for k in PAY_SUMS:
            v = row.get(k)
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                t[k] = round((t.get(k) or 0) + v, 2)
    return {'_s': 1, 'p': data.get('p') or 'all', 'rows': {re.sub(r'[^A-Za-z0-9_\-.~]', '', k): v for k, v in out.items()}}


SCHEMA = """
CREATE TABLE IF NOT EXISTS docs(path TEXT PRIMARY KEY, col TEXT NOT NULL, id TEXT NOT NULL, v INTEGER NOT NULL, data TEXT, at INTEGER NOT NULL, by TEXT);
CREATE INDEX IF NOT EXISTS docs_col ON docs(col, id);
CREATE INDEX IF NOT EXISTS docs_v ON docs(v);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, login TEXT UNIQUE, name TEXT NOT NULL, pass TEXT, owner INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created INTEGER, last INTEGER);
CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, uid TEXT NOT NULL, created INTEGER, seen INTEGER, ends INTEGER, keep INTEGER, device TEXT, ip TEXT);
CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid);
CREATE TABLE IF NOT EXISTS links(h TEXT PRIMARY KEY, uid TEXT, kind TEXT NOT NULL, ends INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, name TEXT, type TEXT, size INTEGER, by TEXT, at INTEGER, kind TEXT, ref TEXT, file TEXT, state TEXT);
CREATE TABLE IF NOT EXISTS audit(at INTEGER, uid TEXT, what TEXT, ip TEXT);
"""


class Store:
    def __init__(self, file):
        self.lock = threading.RLock()
        self.db = sqlite3.connect(file, check_same_thread=False, isolation_level=None, timeout=20)
        self.db.execute('PRAGMA journal_mode=WAL')
        self.db.execute('PRAGMA synchronous=FULL')
        self.db.execute('PRAGMA busy_timeout=20000')
        self.db.executescript(SCHEMA)
        self.leases = {}
        self.on_change = lambda changes: None
        self.on_access = lambda: None
        self.reload()

    def reload(self):
        with self.lock:
            top = self.db.execute('SELECT max(v) FROM docs').fetchone()[0] or 0
            self.floor = int(self.kv('floor') or 0)
            self.v = max(top, self.floor)

    def close(self):
        with self.lock:
            try:
                self.db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
            except sqlite3.Error:
                pass
            self.db.close()

    # ---- small values
    def kv(self, k, v=None):
        with self.lock:
            if v is None:
                r = self.db.execute('SELECT v FROM kv WHERE k=?', (k,)).fetchone()
                return r[0] if r else None
            self.db.execute('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', (k, str(v)))
            return v

    # ---- reading for the server itself
    def read(self, path):
        with self.lock:
            r = self.db.execute('SELECT data FROM docs WHERE path=?', (path,)).fetchone()
        return loads(r[0]) if r and r[0] is not None else None

    def rows(self, kind):
        """All records of a kind, for example rows('open/v1/videos') -> {id: record}."""
        with self.lock:
            got = self.db.execute('SELECT id, data FROM docs WHERE col=? AND data IS NOT NULL', (kind,)).fetchall()
        out = {}
        for i, text in got:
            d = loads(text)
            if d.get('_s'):
                out.update({k: v for k, v in (d.get('rows') or {}).items() if v})
            else:
                out[i] = d
        return out

    # ---- requests of a page: a list of steps, each answered on its own
    def run(self, who, ops):
        out, changes, access = [], [], False
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:
                for op in ops:
                    try:
                        if not isinstance(op, dict):
                            raise Bad('invalid_argument', 'bad step')
                        out.append('{"ok":' + self._one(who, op, changes) + '}')
                    except Bad as e:
                        out.append(dumps({'err': {'code': e.code, 'message': e.message}}))
                self.db.execute('COMMIT')
            except BaseException:
                self.db.execute('ROLLBACK')
                self.reload()
                raise
            access = any(c['p'] in ('settings/access', 'settings/roles') for c in changes)
            if access:
                self.on_access()
            if changes:
                self.on_change(changes)
        return '[' + ','.join(out) + ']'

    def _one(self, who, op, changes):
        kind = op.get('op')
        if kind == 'list':
            return self._list(who, op)
        if kind == 'since':
            return dumps(self.since(who, op.get('v')))
        path = op.get('path')
        s = split(path, True)
        if kind == 'get':
            r = self.db.execute('SELECT v, data FROM docs WHERE path=?', (path,)).fetchone()
            if not r or r[1] is None or not allowed(who, s, False):
                return 'null'
            return '{"v":%d,"data":%s}' % (r[0], dumps(mask(s, loads(r[1]))) if masked(who, s) else r[1])
        if kind not in ('set', 'update', 'delete', 'acquire'):
            raise Bad('invalid_argument', 'unknown step')
        if not allowed(who, s, True):
            raise Bad('invalid_argument', 'not allowed')
        if kind == 'acquire':
            return self._acquire(who, path, op, changes)
        return self._write(who.uid, kind, path, s, op.get('data'), changes)

    def _write(self, uid, kind, path, s, data, changes):
        cur = self.db.execute('SELECT v, data FROM docs WHERE path=?', (path,)).fetchone()
        have = cur is not None and cur[1] is not None
        t = int(time.time())
        if kind == 'delete':
            if not have:
                return '{"v":%d,"x":1}' % self.v
            self.v += 1
            self.db.execute('UPDATE docs SET v=?, data=NULL, at=?, by=? WHERE path=?', (self.v, t, uid, path))
            changes.append({'p': path, 'v': self.v, 'x': 1})
            return '{"v":%d,"x":1}' % self.v
        if not isinstance(data, dict):
            raise Bad('invalid_argument', 'a document must be an object')
        if kind == 'update':
            if not have:
                raise Bad('invalid_argument', 'no such document')
            new = merge(loads(cur[1]), data)
        else:
            new = data
        if depth(new) > MAX_DEPTH:
            raise Bad('invalid_argument', 'too deep')
        try:
            text = dumps(new)
            size = len(text.encode('utf-8'))
        except UnicodeEncodeError:      # half of an emoji: keep the rest
            text = dumps(new).encode('utf-8', 'replace').decode('utf-8')
            size = len(text.encode('utf-8'))
        except ValueError:
            raise Bad('invalid_argument', 'not a number')
        if size > MAX_DOC:
            raise Bad('invalid_argument', 'over 256 KiB')
        prev = cur[0] if have else 0
        self.v += 1
        self.db.execute('INSERT INTO docs(path,col,id,v,data,at,by) VALUES(?,?,?,?,?,?,?) ON CONFLICT(path) DO UPDATE SET v=excluded.v, data=excluded.data, at=excluded.at, by=excluded.by',
                        (path, '/'.join(s[:-1]), s[-1], self.v, text, t, uid))
        ch = {'p': path, 'v': self.v}
        if kind == 'update' and len(text) and len(dumps(data)) <= PATCH_IN_EVENT:      # small changes travel with the news; big ones are fetched
            ch['b'], ch['d'] = prev, data
        changes.append(ch)
        return '{"v":%d,"b":%d}' % (self.v, prev)

    def _list(self, who, op):
        col = op.get('path')
        s = split(col, False)
        one_by_one = who.level == 'none'
        if not allowed(who, s, False):
            return '[]'
        got = self.db.execute('SELECT id, v, data FROM docs WHERE col=? AND data IS NOT NULL ORDER BY id', (col,)).fetchall()
        if one_by_one:
            got = [r for r in got if allowed(who, s + [r[0]], False)]
        if masked(who, s):
            got = [(i, v, dumps(mask(s, loads(d)))) for i, v, d in got]
        want, order, limit = op.get('w') or [], op.get('o'), op.get('l') or 0
        if want or order:
            full = [(i, v, d, loads(d)) for i, v, d in got]
            for f, how, val in want:
                full = [r for r in full if compare(r[3].get(f), how, val)]
            if order:
                full.sort(key=lambda r: sort_key(r[3].get(order[0])), reverse=order[1] == 'desc')
            got = [r[:3] for r in full]
        if isinstance(limit, int) and limit > 0:
            got = got[:limit]
        return '[' + ','.join('{"id":%s,"v":%d,"data":%s}' % (dumps(i), v, d) for i, v, d in got) + ']'

    def _acquire(self, who, path, op, changes):
        holder, now = str(op.get('holder') or who.uid)[:200], time.time()
        ttl = op.get('ttlMs')
        ttl = min(600000, max(1000, ttl if isinstance(ttl, (int, float)) else 30000)) / 1000.0
        cur = self.leases.get(path)
        if cur and cur[0] != holder and cur[1] > now:
            return dumps({'acquired': False, 'expiresAt': now_iso(cur[1])})
        if len(self.leases) > 500:
            self.leases = {k: x for k, x in self.leases.items() if x[1] > now}
        self.leases[path] = (holder, now + ttl)
        return dumps({'acquired': True, 'holder': holder, 'expiresAt': now_iso(now + ttl), 'version': self.v})

    # ---- what changed after v (for a page that was asleep or offline)
    def since(self, who, v):
        with self.lock:
            if not isinstance(v, int) or v < self.floor or v > self.v:
                return {'v': self.v, 'all': 1}
            got = self.db.execute('SELECT path, v, data IS NULL FROM docs WHERE v>? ORDER BY v LIMIT 5001', (v,)).fetchall()
            if len(got) > 5000:
                return {'v': self.v, 'all': 1}
            return {'v': self.v, 'c': [dict(p=p, v=n, **({'x': 1} if gone else {})) for p, n, gone in got if allowed(who, p.split('/'), False)]}

    def event_for(self, who, ch):
        """The same change as this person may see it, or None."""
        s = ch['p'].split('/')
        if not allowed(who, s, False):
            return None
        if 'd' in ch and masked(who, s):
            return {'p': ch['p'], 'v': ch['v']}
        return {k: ch[k] for k in ('p', 'v', 'b', 'd', 'x') if k in ch}

    # ---- the server's own writes (website enquiries)
    def own_write(self, fn, by='website'):
        """fn(write) runs inside one transaction; write(kind, path, data)."""
        changes = []
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:
                res = fn(lambda kind, path, data: self._write(by, kind, path, split(path, True), data, changes))
                self.db.execute('COMMIT')
            except BaseException:
                self.db.execute('ROLLBACK')
                self.reload()
                raise
            if changes:
                self.on_change(changes)
        return res

    def tidy(self):
        """Once a day: forget deleted documents after some weeks, old sessions, used links, old audit lines."""
        now = int(time.time())
        with self.lock:
            cut = now - TOMB_DAYS * 86400
            top = self.db.execute('SELECT max(v) FROM docs WHERE data IS NULL AND at<?', (cut,)).fetchone()[0]
            if top:
                self.floor = max(self.floor, top)
                self.kv('floor', self.floor)
                self.db.execute('DELETE FROM docs WHERE data IS NULL AND at<?', (cut,))
            self.db.execute('DELETE FROM sessions WHERE ends<?', (now,))
            self.db.execute('DELETE FROM links WHERE ends<?', (now - 86400,))
            self.db.execute('DELETE FROM audit WHERE at<?', (now - 400 * 86400,))
            self.db.execute('PRAGMA optimize')

    def size(self):
        with self.lock:
            n, b = self.db.execute('SELECT count(*), coalesce(sum(length(data)),0) FROM docs WHERE data IS NOT NULL').fetchone()
        return n, b


def sort_key(x):
    if x is None:
        return (0, 0)
    if isinstance(x, bool):
        return (1, int(x))
    if isinstance(x, (int, float)):
        return (2, x)
    return (3, str(x))


def compare(a, how, b):
    if how == '==':
        return a == b
    if how == '!=':
        return a != b
    if how == 'in':
        return isinstance(b, list) and a in b
    if how == 'array-contains':
        return isinstance(a, list) and b in a
    if a is None or b is None or sort_key(a)[0] != sort_key(b)[0]:
        return False
    x, y = sort_key(a), sort_key(b)
    return {'<': x < y, '<=': x <= y, '>': x > y, '>=': x >= y}.get(how, False)
