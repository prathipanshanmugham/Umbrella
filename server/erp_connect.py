"""Connections: the server fetches orders, payments, parcel news and mailed files by itself and lays them in an inbox.

It only fetches. The ERP page takes each item out of the inbox and matches it like a file somebody dropped there.
Keys and passwords stay on this server: they are never sent to a page, and never go into the nightly copies.
"""
import base64
import datetime
import email
import email.header
import email.policy
import gzip
import hashlib
import hmac
import imaplib
import ipaddress
import json
import re
import secrets
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import quote, urlencode, urlsplit

from erp_extras import IST, today
from erp_store import Bad, dumps

SCHEMA = '''
CREATE TABLE IF NOT EXISTS connections(id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, cfg TEXT NOT NULL, secret TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  every INTEGER NOT NULL, next INTEGER NOT NULL DEFAULT 0, ran INTEGER, good INTEGER, err TEXT, fails INTEGER NOT NULL DEFAULT 0, cur TEXT NOT NULL DEFAULT '{}', got INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS inbox(id INTEGER PRIMARY KEY AUTOINCREMENT, conn TEXT, kind TEXT NOT NULL, name TEXT NOT NULL, sig TEXT UNIQUE NOT NULL, at INTEGER NOT NULL, size INTEGER NOT NULL,
  body BLOB, state TEXT NOT NULL DEFAULT 'new', note TEXT, who TEXT);
'''
MOST = 20 * 1024 * 1024
EXT = re.compile(r'\.(xlsx|xls|csv|txt|tsv|zip|json)$', re.I)
# kind: (what it is, minutes between two looks, fields that may be shown again, secret fields)
KINDS = {
    'woo': ('WooCommerce shop', 10, ('url', 'prefix', 'brandId', 'from', 'stock'), ('key', 'secret')),
    'razorpay': ('Razorpay', 360, ('from',), ('key', 'secret')),
    'shiprocket': ('Shiprocket', 120, ('email',), ('password',)),
    'mail': ('Mailbox', 15, ('host', 'user', 'folder', 'senders'), ('password',)),
    'drop': ('Address for other programs', 0, (), ('token',)),
}


class Say(Exception):
    """A problem a person can do something about, in one plain sentence."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise Say('It answered with another address: %s. Use that one.' % urlsplit(newurl).netloc[:80])


def clean(v, n=200):
    return re.sub(r'[\x00-\x1f\x7f]+', ' ', str(v if v is not None else '')).strip()[:n]


def files_of(raw, kind, name=''):
    """[(name, content)] of what another program sent: a form with files, or the bare file."""
    out = []
    if kind.lower().startswith('multipart/form-data'):
        msg = email.message_from_bytes(b'Content-Type: ' + kind.encode('latin-1', 'replace') + b'\r\nMIME-Version: 1.0\r\n\r\n' + raw, policy=email.policy.HTTP)
        for part in msg.iter_parts() if msg.is_multipart() else ():
            n = part.get_filename()
            if n and EXT.search(n):
                out.append((clean(re.split(r'[\\/]', n)[-1], 120), part.get_payload(decode=True) or b''))
    elif EXT.search(name or ''):
        out.append((clean(re.split(r'[\\/]', name)[-1], 120), raw))
    return [x for x in out if x[1]][:20]


class Connect:
    def __init__(self, store, env, log=lambda *a: None):
        self.st, self.log = store, log
        self.any = env.get('ERP_CONNECT_ANY') == '1'       # tests only: plain http and local addresses
        self.razorpay = (env.get('ERP_RAZORPAY_URL') or 'https://api.razorpay.com').rstrip('/')
        self.shiprocket = (env.get('ERP_SHIPROCKET_URL') or 'https://apiv2.shiprocket.in').rstrip('/')
        self.busy, self.gate, self.stop = set(), threading.Lock(), False
        with store.lock:
            store.db.executescript(SCHEMA)
        self.on_new = lambda: None

    # ---------------------------------------------------------------- the list, as people see it
    def q(self, sql, args=()):
        with self.st.lock:
            return self.st.db.execute(sql, args).fetchall()

    def row(self, cid):
        r = self.q('SELECT id,kind,name,cfg,secret,active,every,cur,fails FROM connections WHERE id=?', (str(cid),))
        if not r:
            raise Bad('not_found', 'This connection is gone.')
        k = dict(zip(('id', 'kind', 'name', 'cfg', 'secret', 'active', 'every', 'cur', 'fails'), r[0]))
        k['cfg'], k['secret'], k['cur'] = json.loads(k['cfg']), json.loads(k['secret'] or '{}'), json.loads(k['cur'] or '{}')
        return k

    def list(self, origin):
        out = []
        for i, kind, name, cfg, sec, active, every, ran, good, err, got in self.q('SELECT id,kind,name,cfg,secret,active,every,ran,good,err,got FROM connections ORDER BY name'):
            s = json.loads(sec or '{}')
            x = {'id': i, 'kind': kind, 'name': name, 'cfg': json.loads(cfg), 'active': bool(active), 'every': every, 'ran': ran, 'good': good, 'err': err, 'got': got, 'busy': i in self.busy,
                 'has': all(s.get(k) for k in KINDS[kind][3])}
            if kind == 'drop' and s.get('token'):
                x['address'] = '%s/api/in/%s' % (origin, s['token'])
            out.append(x)
        return out

    def save(self, d):
        kind = d.get('kind')
        if kind not in KINDS:
            raise Bad('kind', 'I do not know this kind of connection.')
        what, every, shown, hidden = KINDS[kind]
        old = self.row(d['id']) if d.get('id') else None
        if old and old['kind'] != kind:
            raise Bad('kind', 'The kind cannot be changed.')
        cfg = {k: clean((d.get('cfg') or {}).get(k), 400) for k in shown}
        sec = {k: clean((d.get('secret') or {}).get(k), 400) or (old or {'secret': {}})['secret'].get(k, '') for k in hidden}
        if kind == 'woo':
            u = cfg['url'] if re.match(r'^https?://', cfg['url'], re.I) else 'https://' + cfg['url']
            p = urlsplit(u)
            if not p.hostname or '.' not in p.hostname and not self.any:
                raise Bad('url', 'Write the address of the shop, like nichi.in.')
            if p.scheme != 'https' and not self.any:
                raise Bad('url', 'The shop needs https. Without it the key could be read on the way.')
            cfg['url'] = '%s://%s%s' % (p.scheme, p.netloc, re.sub(r'/(wp-json|wp-admin).*$', '', p.path).rstrip('/'))
            cfg['prefix'] = re.sub(r'[^A-Za-z0-9-]', '', cfg['prefix'])[:8].upper()
            cfg['stock'] = '1' if (d.get('cfg') or {}).get('stock') in (True, '1', 1) else ''
        if kind == 'mail':
            cfg['host'], cfg['folder'] = cfg['host'].lower(), cfg['folder'] or 'INBOX'
            if not re.match(r'^[a-z0-9.-]+(:\d+)?$', cfg['host']):
                raise Bad('host', 'Write the mail server, like imap.gmail.com.')
        if kind == 'drop' and not sec['token']:
            sec['token'] = secrets.token_urlsafe(24)
        if cfg.get('from') and not re.match(r'^\d{4}-\d\d-\d\d$', cfg['from']):
            raise Bad('from', 'The start date looks wrong.')
        for k in hidden:
            if not sec[k]:
                raise Bad(k, 'The key or password is missing.')
        if kind in ('shiprocket', 'mail') and not (cfg.get('email') or cfg.get('user')):
            raise Bad('user', 'The login is missing.')
        cid, name = old['id'] if old else secrets.token_hex(5), clean(d.get('name'), 60) or what
        moved = bool(old) and (old['cfg'].get('url') != cfg.get('url') or old['cfg'].get('from') != cfg.get('from') or old['cfg'].get('user') != cfg.get('user') or old['cfg'].get('folder') != cfg.get('folder'))
        with self.st.lock:
            if old:
                self.st.db.execute('UPDATE connections SET name=?,cfg=?,secret=?,active=?,next=0,fails=0,err=NULL,cur=? WHERE id=?', (name, dumps(cfg), dumps(sec), 1 if d.get('active', True) else 0, '{}' if moved else dumps(old['cur']), cid))
            else:
                if len(self.q('SELECT id FROM connections')) >= 40:
                    raise Bad('many', 'That is more connections than this server looks after.')
                self.st.db.execute('INSERT INTO connections(id,kind,name,cfg,secret,active,every) VALUES(?,?,?,?,?,1,?)', (cid, kind, name, dumps(cfg), dumps(sec), every))
        return cid

    def drop(self, cid):
        with self.st.lock:
            self.st.db.execute('DELETE FROM connections WHERE id=?', (str(cid),))
            self.st.db.execute("DELETE FROM inbox WHERE conn=? AND state='new'", (str(cid),))

    # ---------------------------------------------------------------- the inbox
    def put(self, conn, kind, name, raw, sig=None, who=None):
        """One item. The same content twice is one item: the second time nothing happens."""
        if len(raw) > MOST:
            raise Say('The file “%s” is bigger than 20 MB.' % name[:60])
        sig = '%s:%s' % (conn or 'person', sig or hashlib.sha256(raw).hexdigest())
        with self.st.lock:
            n = self.st.db.execute('INSERT OR IGNORE INTO inbox(conn,kind,name,sig,at,size,body,who) VALUES(?,?,?,?,?,?,?,?)', (conn, kind, clean(name, 120) or 'file', sig, int(time.time()), len(raw), gzip.compress(raw, 6), who)).rowcount
            if n and conn:
                self.st.db.execute('UPDATE connections SET got=got+1 WHERE id=?', (conn,))
        if n:
            self.on_new()
        return n

    def waiting(self):
        return [dict(zip(('id', 'conn', 'kind', 'name', 'at', 'size', 'state', 'note', 'cname', 'brandId', 'prefix'), (*r[:8], r[8], (json.loads(r[9]) if r[9] else {}).get('brandId', ''), (json.loads(r[9]) if r[9] else {}).get('prefix', ''))))
                for r in self.q("SELECT i.id,i.conn,i.kind,i.name,i.at,i.size,i.state,i.note,c.name,c.cfg FROM inbox i LEFT JOIN connections c ON c.id=i.conn WHERE i.state IN ('new','ask') ORDER BY i.id LIMIT 60")]

    def body(self, i):
        r = self.q('SELECT body FROM inbox WHERE id=?', (int(i),))
        if not r or r[0][0] is None:
            raise Bad('not_found', 'This file is no longer here.')
        return gzip.decompress(r[0][0])

    def done(self, i, state, note):
        if state not in ('done', 'ask', 'bad'):
            raise Bad('invalid_argument', '')
        with self.st.lock:
            self.st.db.execute('UPDATE inbox SET state=?,note=? WHERE id=?', (state, clean(note, 300), int(i)))

    def tidy(self):
        old = int(time.time()) - 30 * 86400
        with self.st.lock:
            self.st.db.execute("UPDATE inbox SET body=NULL WHERE state IN ('done','bad') AND at<?", (old,))
            self.st.db.execute("DELETE FROM inbox WHERE at<? AND state IN ('done','bad')", (old - 335 * 86400,))

    def by_token(self, token):
        for i, sec in self.q("SELECT id,secret FROM connections WHERE kind='drop' AND active=1"):
            t = json.loads(sec or '{}').get('token') or ''
            if t and hmac.compare_digest(t, str(token)):
                return i
        return None

    # ---------------------------------------------------------------- talking to others
    def safe(self, url):
        """Only the open internet: nobody can point the server at itself or at machines beside it."""
        p = urlsplit(url)
        if self.any:
            return
        if p.scheme != 'https':
            raise Say('Only https addresses are possible.')
        try:
            ips = {x[4][0] for x in socket.getaddrinfo(p.hostname, p.port or 443, type=socket.SOCK_STREAM)}
        except (OSError, UnicodeError):
            raise Say('The address %s does not exist.' % (p.hostname or ''))
        if not ips or any(not ipaddress.ip_address(i.split('%')[0]).is_global for i in ips):
            raise Say('This address is not on the open internet.')

    def ask(self, url, headers=None, data=None, method=None, timeout=40):
        self.safe(url)
        req = urllib.request.Request(url, data=None if data is None else json.dumps(data).encode(), method=method, headers={'Accept': 'application/json', 'User-Agent': 'UmbrellaERP/13', **({'Content-Type': 'application/json'} if data is not None else {}), **(headers or {})})
        try:
            with urllib.request.build_opener(NoRedirect).open(req, timeout=timeout) as r:
                raw = r.read(MOST + 1)
        except urllib.error.HTTPError as e:
            body = e.read(4000).decode('utf-8', 'replace')
            try:
                m = json.loads(body)
                why = clean(m.get('message') or (m.get('error') or {}).get('description') if isinstance(m.get('error'), dict) or m.get('message') else m.get('error'), 160)
            except (ValueError, AttributeError):
                why = ''
            e.why = why
            raise
        except urllib.error.URLError as e:
            if isinstance(e.reason, Say):
                raise e.reason
            raise Say('No answer from %s. Is it online?' % urlsplit(url).netloc if not isinstance(e.reason, ssl.SSLError) else 'The certificate of %s is not valid.' % urlsplit(url).netloc)
        except (socket.timeout, TimeoutError, ConnectionError):
            raise Say('%s took too long to answer.' % urlsplit(url).netloc)
        if len(raw) > MOST:
            raise Say('The answer was bigger than 20 MB.')
        try:
            return json.loads(raw.decode('utf-8', 'replace') or 'null')
        except ValueError:
            raise Say('%s did not answer in the expected way. Is the address right?' % urlsplit(url).netloc)

    @staticmethod
    def basic(a, b):
        return {'Authorization': 'Basic ' + base64.b64encode(('%s:%s' % (a, b)).encode()).decode()}

    # ---- a WooCommerce shop: new and changed orders
    def woo_ask(self, c, path, params=None, data=None, method=None):
        base, s = c['cfg']['url'] + '/wp-json/wc/v3/' + path, c['secret']
        inline = c['cur'].get('inline')         # some web hosts throw the login header away; then the key goes into the (encrypted) address
        for way in ((True,) if inline else (False, True)):
            q = dict(params or {}, **({'consumer_key': s['key'], 'consumer_secret': s['secret']} if way else {}))
            try:
                r = self.ask(base + ('?' + urlencode(q) if q else ''), {} if way else self.basic(s['key'], s['secret']), data, method)
                if way and not inline:
                    c['cur']['inline'] = 1
                return r
            except urllib.error.HTTPError as e:
                if e.code == 401 and not way:
                    continue
                raise Say({401: 'The shop does not accept the key. Make a new one under WooCommerce → Settings → Advanced → REST API.', 403: 'The key may not do this. It needs the right “Read”%s.' % (' and “Write”' if data is not None else ''), 404: 'I found no WooCommerce at this address. In WordPress, Settings → Permalinks must not be “Plain”.'}.get(e.code, 'The shop answered with an error (%d). %s' % (e.code, e.why)))

    def run_woo(self, c):
        cur, cfg, pre = c['cur'], c['cfg'], c['cfg'].get('prefix') or ''
        since = cur.get('since') or (cfg.get('from') or today(-30)) + 'T00:00:00'
        got, page, top, seen, fresh = [], 1, since, cur.get('recent') or {}, {}
        ask = since if not cur.get('since') else (datetime.datetime.fromisoformat(since[:19]) - datetime.timedelta(seconds=3)).isoformat()
        while page <= 30:
            r = self.woo_ask(c, 'orders', {'modified_after': ask, 'dates_are_gmt': 'true', 'per_page': 100, 'page': page, 'orderby': 'id', 'order': 'asc'})
            if not isinstance(r, list):
                raise Say('The shop did not answer in the expected way.')
            for o in r:
                m = str(o.get('date_modified_gmt') or '')
                fresh[str(o.get('id'))] = m
                if seen.get(str(o.get('id'))) == m:
                    continue
                top = max(top, m)
                b, s = o.get('billing') or {}, o.get('shipping') or {}
                meta = {str(x.get('key')).lower(): x.get('value') for x in (o.get('meta_data') or []) if isinstance(x, dict)}
                track = meta.get('_wc_shipment_tracking_items')
                t = track[0] if isinstance(track, list) and track and isinstance(track[0], dict) else {}
                gst = next((clean(v, 20) for k, v in meta.items() if 'gst' in k and isinstance(v, str) and re.fullmatch(r'\s*\d{2}[A-Za-z0-9]{13}\s*', v)), '')
                got.append({'no': (pre + '-' if pre else '') + str(o.get('number') or o.get('id')), 'date': str(o.get('date_created') or '')[:10], 'status': o.get('status'), 'pay': o.get('payment_method'), 'paid': bool(o.get('date_paid')), 'total': o.get('total'),
                            'ship': float(o.get('shipping_total') or 0) + float(o.get('shipping_tax') or 0), 'name': clean('%s %s' % (s.get('first_name') or b.get('first_name') or '', s.get('last_name') or b.get('last_name') or ''), 90), 'phone': clean(b.get('phone') or s.get('phone'), 30),
                            'address': clean(', '.join(x for x in (s.get('address_1') or b.get('address_1'), s.get('address_2') or b.get('address_2')) if x), 240), 'city': clean(s.get('city') or b.get('city'), 60), 'state': clean(s.get('state') or b.get('state'), 40), 'pin': clean(s.get('postcode') or b.get('postcode'), 12),
                            'country': clean(s.get('country') or b.get('country'), 4), 'gstin': gst, 'awb': clean(t.get('tracking_number'), 40), 'courier': clean(t.get('tracking_provider') or t.get('custom_tracking_provider'), 40),
                            'lines': [{'sku': clean(l.get('sku'), 60), 'name': clean(l.get('name'), 160), 'qty': l.get('quantity'), 'total': round(float(l.get('total') or 0) + float(l.get('total_tax') or 0), 2)} for l in (o.get('line_items') or [])]})
            if len(r) < 100:
                break
            page += 1
        if got:
            self.put(c['id'], 'woo', '%s, %d orders' % (c['name'], len(got)), dumps({'orders': got}).encode())
        edge = (datetime.datetime.fromisoformat(top[:19]) - datetime.timedelta(seconds=5)).isoformat()
        cur.update(since=top, recent={k: v for k, v in {**seen, **fresh}.items() if v >= edge})
        return len(got)

    def push_stock(self, cid, items):
        """Writes the free stock of our products into the shop. items: {SKU: pieces}"""
        c = self.row(cid)
        if c['kind'] != 'woo' or not c['cfg'].get('stock'):
            raise Bad('denied', 'Sending stock is switched off for this shop.')
        want, last = {str(k).strip().upper(): max(0, int(v)) for k, v in list(items.items())[:5000]}, c['cur'].get('sent') or {}
        want = {k: v for k, v in want.items() if last.get(k) != v}      # only what changed since the last time
        if not want:
            return {'sent': 0, 'unknown': []}
        ids, page = c['cur'].get('ids') or {}, 1
        if not all(k in ids for k in want) and time.time() - c['cur'].get('idsAt', 0) > 3600:
            ids = {}
            while page <= 40:
                r = self.woo_ask(c, 'products', {'per_page': 100, 'page': page, 'status': 'any', '_fields': 'id,sku,type'})
                for p in r:
                    if p.get('sku') and p.get('type') != 'variable':
                        ids[str(p['sku']).strip().upper()] = [p['id'], 0]
                    if p.get('type') == 'variable':
                        for v in self.woo_ask(c, 'products/%d/variations' % int(p['id']), {'per_page': 100, '_fields': 'id,sku'}):
                            if v.get('sku'):
                                ids[str(v['sku']).strip().upper()] = [v['id'], p['id']]
                if len(r) < 100:
                    break
                page += 1
            c['cur'].update(ids=ids, idsAt=int(time.time()))
        groups = {}
        for k, n in want.items():
            if k in ids:
                groups.setdefault(ids[k][1], []).append({'id': ids[k][0], 'manage_stock': True, 'stock_quantity': n})
        sent = 0
        for parent, l in groups.items():
            for i in range(0, len(l), 100):
                self.woo_ask(c, 'products/%d/variations/batch' % parent if parent else 'products/batch', None, {'update': l[i:i + 100]}, 'POST')
                sent += len(l[i:i + 100])
        c['cur']['sent'] = dict(last, **want)       # unknown ones too: they are asked for again when their stock changes
        self.keep(cid, dict(self.row(cid)['cur'], **{k: c['cur'][k] for k in ('ids', 'idsAt', 'sent', 'inline') if k in c['cur']}))
        return {'sent': sent, 'unknown': [k for k in want if k not in ids][:50]}

    # ---- Razorpay: what was paid out, day by day
    def run_razorpay(self, c):
        cur, s, n = c['cur'], c['secret'], 0
        day = datetime.date.fromisoformat(cur.get('day') or c['cfg'].get('from') or today(-30))
        last = datetime.date.fromisoformat(today(-1))
        for _ in range(45):
            if day > last:
                break
            items, skip = [], 0
            while skip < 20000:
                try:
                    r = self.ask('%s/v1/settlements/recon/combined?%s' % (self.razorpay, urlencode({'year': day.year, 'month': '%02d' % day.month, 'day': '%02d' % day.day, 'count': 1000, 'skip': skip})), self.basic(s['key'], s['secret']))
                except urllib.error.HTTPError as e:
                    raise Say('Razorpay does not accept the key.' if e.code == 401 else 'Razorpay answered with an error (%d). %s' % (e.code, e.why))
                l = (r or {}).get('items') or []
                items += l
                if len(l) < 1000:
                    break
                skip += 1000
            if items:
                n += self.put(c['id'], 'file', 'Razorpay %s.json' % day.isoformat(), dumps({'entity': 'collection', 'items': items}).encode(), 'day' + day.isoformat())
            day += datetime.timedelta(days=1)
            cur['day'] = day.isoformat()
        return n

    # ---- Shiprocket: where the parcels are
    def run_shiprocket(self, c):
        cur, n = c['cur'], 0

        def token():
            try:
                r = self.ask(self.shiprocket + '/v1/external/auth/login', data={'email': c['cfg']['email'], 'password': c['secret']['password']})
            except urllib.error.HTTPError as e:
                raise Say('Shiprocket does not accept this login. It needs an API user: Settings → API → Configure.' if e.code in (400, 401, 403, 422) else 'Shiprocket answered with an error (%d).' % e.code)
            cur.update(token=(r or {}).get('token') or '', tokenAt=int(time.time()))
        if not cur.get('token') or time.time() - cur.get('tokenAt', 0) > 8 * 86400:
            token()
        way = [(i, o) for i, o in self.st.rows('open/v1/orders').items() if o.get('status') == 'transit' and re.fullmatch(r'[A-Za-z0-9-]{6,30}', str(o.get('awb') or '')) and str(o.get('shippedOn') or o.get('date') or '') >= today(-60)]
        way.sort(key=lambda x: str(x[1].get('shippedOn') or ''))
        news, seen, again = [], cur.get('seen') or {}, False
        for i, o in way[:250]:
            awb = str(o['awb'])
            try:
                r = self.ask('%s/v1/external/courier/track/awb/%s' % (self.shiprocket, quote(awb, safe='')), {'Authorization': 'Bearer ' + cur['token']})
            except urllib.error.HTTPError as e:
                if e.code == 401 and not again:
                    again = True
                    token()
                    continue
                if e.code in (404, 422, 500):       # not one of theirs
                    continue
                raise Say('Shiprocket answered with an error (%d). %s' % (e.code, e.why))
            t = (r or {}).get('tracking_data') if isinstance(r, dict) else None
            tr = (t or {}).get('shipment_track') or []
            x = tr[0] if tr and isinstance(tr[0], dict) else {}
            status = clean(x.get('current_status'), 60)
            if status and seen.get(awb) != status:
                seen[awb] = status
                news.append({'awb': awb, 'status': status, 'delivered': clean(x.get('delivered_date'), 30), 'courier': clean(x.get('courier_name'), 40), 'at': today()})
            time.sleep(0 if self.any else 0.15)
        keep = {str(o['awb']) for _, o in way}
        cur['seen'] = {k: v for k, v in seen.items() if k in keep}
        if news:
            n = self.put(c['id'], 'track', 'Parcel news, %d' % len(news), dumps({'track': news}).encode())
        return n

    # ---- a mailbox: files that marketplaces and banks send
    def run_mail(self, c):
        cfg, cur, n = c['cfg'], c['cur'], 0
        host, _, port = cfg['host'].partition(':')
        try:
            if self.any:
                m = imaplib.IMAP4(host, int(port or 143))
            else:
                self.safe('https://%s:%s/' % (host, port or 993))
                m = imaplib.IMAP4_SSL(host, int(port or 993), ssl_context=ssl.create_default_context(), **({'timeout': 40} if sys.version_info >= (3, 9) else {}))
        except (OSError, imaplib.IMAP4.error):
            raise Say('No answer from the mail server %s.' % host)
        try:
            try:
                m.login(cfg['user'], c['secret']['password'])
            except imaplib.IMAP4.error:
                raise Say('The mail server does not accept this login. Gmail needs an app password. Microsoft 365 does not allow this kind of login at all.')
            ok, _ = m.select('"%s"' % cfg['folder'].replace('\\', '').replace('"', ''), readonly=True)
            if ok != 'OK':
                raise Say('The folder “%s” does not exist in this mailbox.' % cfg['folder'])
            valid = (m.response('UIDVALIDITY')[1] or [b''])[0]
            valid = valid.decode() if isinstance(valid, bytes) else str(valid or '')
            if cur.get('valid') != valid:
                cur.update(valid=valid, uid=0)
            since = (datetime.datetime.now(IST) - datetime.timedelta(days=30)).strftime('%d-') + ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')[(datetime.datetime.now(IST) - datetime.timedelta(days=30)).month - 1] + (datetime.datetime.now(IST) - datetime.timedelta(days=30)).strftime('-%Y')
            ok, d = m.uid('SEARCH', None, 'UID %d:* SINCE %s' % (int(cur.get('uid') or 0) + 1, since))
            uids = sorted(int(u) for u in (d[0] or b'').split() if int(u) > int(cur.get('uid') or 0))[:200]
            froms = [x for x in re.split(r'[\s,;]+', cfg.get('senders', '').lower()) if x]
            for u in uids:
                ok, d = m.uid('FETCH', str(u), '(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)] RFC822.SIZE)')
                head = next((x[1] for x in d if isinstance(x, tuple)), b'')
                h = email.message_from_bytes(head, policy=email.policy.default)
                who = str(h.get('From') or '').lower()
                size = re.search(rb'RFC822\.SIZE (\d+)', b' '.join(x if isinstance(x, bytes) else x[0] for x in d if x))
                if (not froms or any(f in who for f in froms)) and (not size or int(size.group(1)) < MOST * 2):
                    ok, d = m.uid('FETCH', str(u), '(BODY.PEEK[])')
                    raw = next((x[1] for x in d if isinstance(x, tuple)), b'')
                    msg = email.message_from_bytes(raw, policy=email.policy.default)
                    for part in msg.walk():
                        name = part.get_filename()
                        if not name or not EXT.search(name):
                            continue
                        data = part.get_payload(decode=True)
                        if data and len(data) <= MOST:
                            n += self.put(c['id'], 'file', name, data)
                cur['uid'] = u
        finally:
            try:
                m.logout()
            except (OSError, imaplib.IMAP4.error):
                pass
        return n

    # ---------------------------------------------------------------- running
    def keep(self, cid, cur):
        with self.st.lock:
            self.st.db.execute('UPDATE connections SET cur=? WHERE id=?', (dumps(cur), cid))

    def run(self, cid):
        """One look. Returns how many new things came; raises Say with a plain sentence."""
        with self.gate:
            if cid in self.busy:
                return 0
            self.busy.add(cid)
        c, now, err, n = self.row(cid), int(time.time()), None, 0
        try:
            if c['kind'] == 'drop':
                return 0
            n = getattr(self, 'run_' + c['kind'])(c)
            return n
        except Say as e:
            err = str(e)
            raise
        except Exception as e:      # a surprise must not stop the other connections
            what = '%s: %s' % (type(e).__name__, e)
            for v in c['secret'].values():
                what = what.replace(v, '***') if v else what
            self.log('connection %s: %s' % (c['kind'], what))
            err = 'Something went wrong while talking to them. The server tries again by itself.'
            raise Say(err)
        finally:
            fails = c['fails'] + 1 if err else 0
            wait = min(6 * 60, c['every'] * (2 ** min(fails, 5))) if err else c['every']
            with self.st.lock:
                live = self.q('SELECT cur FROM connections WHERE id=?', (cid,))       # stock that was sent meanwhile stays noted
                if live:
                    c['cur'].update({k: v for k, v in json.loads(live[0][0] or '{}').items() if k in ('ids', 'idsAt', 'sent')})
                self.st.db.execute('UPDATE connections SET ran=?,good=CASE WHEN ? IS NULL THEN ? ELSE good END,err=?,fails=?,next=?,cur=? WHERE id=?', (now, err, now, err, fails, int(time.time()) + wait * 60, dumps(c['cur']), cid))
            self.busy.discard(cid)

    def loop(self):
        while not self.stop:
            try:
                for (cid,) in self.q("SELECT id FROM connections WHERE active=1 AND kind<>'drop' AND next<=? ORDER BY next LIMIT 10", (int(time.time()),)):
                    try:
                        self.run(cid)
                    except (Say, Bad):
                        pass
            except Exception as e:
                self.log('connections: %s: %s' % (type(e).__name__, e))
            time.sleep(20)
