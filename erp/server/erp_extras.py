"""Nightly copies, questions from the public website, and Claude through the company's own API key."""
import base64
import datetime
import gzip
import json
import os
import re
import secrets
import shutil
import sqlite3
import threading
import time
import urllib.error
import urllib.request

from erp_store import Bad, dumps, now_iso

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))


def today(shift=0):
    return (datetime.datetime.now(IST) + datetime.timedelta(days=shift)).strftime('%Y-%m-%d')


# ---------------------------------------------------------------- copies of the database
def make_copy(file, folder, label='erp', keep=30):
    """A checked, compressed copy of the database without the signed-in devices. Works while the ERP is in use."""
    os.makedirs(folder, mode=0o750, exist_ok=True)
    stamp = datetime.datetime.now(IST).strftime('%Y-%m-%d' if label == 'erp' else '%Y-%m-%d-%H%M%S')
    raw, out = os.path.join(folder, '.copy-%s.db' % secrets.token_hex(4)), os.path.join(folder, '%s-%s.db.gz' % (label, stamp))
    src = sqlite3.connect(file, timeout=30)
    dst = sqlite3.connect(raw)
    try:
        src.backup(dst)
        dst.execute('PRAGMA secure_delete=ON')
        dst.execute('DELETE FROM sessions')
        dst.execute('DELETE FROM links')
        if dst.execute("SELECT 1 FROM sqlite_master WHERE name='connections'").fetchone():
            dst.execute("UPDATE connections SET secret='{}', cur='{}'")        # keys of shops and banks never go into a copy
        dst.commit()
        dst.execute('VACUUM')        # what was deleted or changed must not live on in unused corners of the file
        if dst.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise RuntimeError('the copy of the database is damaged')
        dst.close()
        with open(raw, 'rb') as a, open(out + '.part', 'wb') as b:
            os.fchmod(b.fileno(), 0o600)
            with gzip.GzipFile(fileobj=b, mode='wb', compresslevel=6, filename='') as z:
                shutil.copyfileobj(a, z, 1024 * 1024)
            b.flush()
            os.fsync(b.fileno())
        os.replace(out + '.part', out)
    finally:
        src.close()
        dst.close()
        for x in (raw, raw + '-wal', raw + '-shm', raw + '-journal', out + '.part'):
            if os.path.exists(x):
                os.unlink(x)
    for old in sorted(f for f in os.listdir(folder) if re.match(re.escape(label) + r'-[\d\-]+\.db\.gz$', f))[:-keep]:
        os.unlink(os.path.join(folder, old))
    return out


def copies(folder):
    try:
        l = [f for f in os.listdir(folder) if f.endswith('.db.gz')]
    except OSError:
        return []
    return sorted(({'name': f, 'size': os.path.getsize(os.path.join(folder, f)), 'at': int(os.path.getmtime(os.path.join(folder, f)))} for f in l), key=lambda x: -x['at'])


# ---------------------------------------------------------------- questions from the website
class Limit:
    """At most so many in a window, per key."""

    def __init__(self):
        self.lock, self.seen = threading.Lock(), {}

    def take(self, key, most, window):
        now = time.time()
        with self.lock:
            if len(self.seen) > 5000:
                self.seen = {k: v for k, v in self.seen.items() if v[-1] > now - 86400}
            l = [t for t in self.seen.get(key, ()) if t > now - window]
            if len(l) >= most:
                return False
            self.seen[key] = l + [now]
            return True


TOPIC = {'career': 'Other', 'bulk': 'Bulk / wholesale', 'wholesale': 'Bulk / wholesale', 'order': 'Where is my order', 'return': 'Return or refund', 'warranty': 'Warranty', 'size': 'Size or fit', 'care': 'Product question', 'product': 'Product question'}


def text_field(d, k, most, lines=False):
    v = str(d.get(k) or '')
    v = re.sub(r'[\x00-\x08\x0b-\x1f\x7f]' if lines else r'[\x00-\x1f\x7f]+', ' ', v.replace('\r\n', '\n'))
    return v.strip()[:most]


WEB_STYLES = ('serif', 'sans', 'caps', 'ital', 'tech')


def public_brands(store):
    """What the public website may show: only brands switched on for it, and only these ten fields."""
    out = []
    for b in store.rows('open/v1/brands').values():
        w = b.get('web')
        if not isinstance(w, dict) or not w.get('show') or b.get('demo') or not str(b.get('name') or '').strip():
            continue
        t = lambda v, n: re.sub(r'[\x00-\x1f]+', ' ', str(v or '')).strip()[:n]
        c = lambda v: v.lower() if isinstance(v, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', v) else ''
        url = t(w.get('url') or b.get('website'), 200)
        if url and not re.match(r'^https?://', url, re.I):
            url = 'https://' + url
        out.append((w.get('order') if isinstance(w.get('order'), (int, float)) else 999, t(b.get('name'), 60),
                    {'name': t(b.get('name'), 60), 'section': t(w.get('section'), 40), 'sectionNote': t(w.get('sectionNote'), 120), 'tag': t(b.get('tagline'), 80), 'story': t(w.get('story'), 600),
                     'bg': c(w.get('bg')), 'fg': c(w.get('fg')), 'ac': c(w.get('ac')), 'style': w.get('style') if w.get('style') in WEB_STYLES else 'serif',
                     'url': url if re.match(r'^https://[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#][^\s"<>]*)?$', url, re.I) else ''}))
    out.sort(key=lambda x: (x[0], x[1].lower()))
    return {'brands': [x[2] for x in out[:500]], 'track': bool(tracking(store))}


# ---- "Where is my order?" on the public website
def tracking(store):
    """The address of the website when buyers may follow their orders there, otherwise nothing."""
    t = (store.rows('settings').get('docs') or {}).get('track')
    return t if isinstance(t, str) and re.match(r'^https?://', t) else ''


PLACE = {'new': 0, 'making': 0, 'packed': 1, 'transit': 2, 'delivered': 3, 'returned': 3, 'rto': 2, 'cancelled': 0}


def track(store, limit, d, ip):
    """Shows one order to the person who knows its number and the phone number or email it was ordered with. Nothing about money or the address."""
    if not tracking(store):
        raise Bad('off', 'Following an order here is not possible at the moment.')
    clean = lambda v: re.sub(r'[^A-Z0-9]', '', str(v or '').upper())
    no, who = clean(text_field(d, 'order', 60)), text_field(d, 'contact', 120).lower()
    phone = re.sub(r'\D', '', who)[-10:] if '@' not in who else ''
    if len(no) < 3 or not re.search(r'\d{2}', no):
        raise Bad('order', 'Type the order number, as it stands in our message to you.')
    if '@' in who and not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$', who) or '@' not in who and len(phone) < 10:
        raise Bad('contact', 'Type the full phone number, or the email, that you ordered with.')
    if not limit.take(('track', ip), 20, 3600) or not limit.take(('track', '*'), 5000, 86400) or not limit.take(('trackno', no), 12, 3600):
        raise Bad('wait', 'Too many tries. Please try again in an hour.')
    digits = max(re.findall(r'\d+', no), key=len)
    with store.lock:
        docs = store.db.execute("SELECT id, data FROM docs WHERE col='open/v1/orders' AND data LIKE ?", ('%' + digits + '%',)).fetchall()
    found, buyers = [], None
    for i, text in docs:
        x = json.loads(text)
        for oid, o in (x.get('rows') or {}).items() if x.get('_s') else ((i, x),):
            if not o or clean(o.get('no')) != no or o.get('status') not in PLACE or o.get('bulk') or o.get('demo'):
                continue
            if buyers is None:
                buyers = store.rows('open/v1/customers')
            c = buyers.get(o.get('customerId') or '') or {}
            if phone and phone in [re.sub(r'\D', '', str(v or ''))[-10:] for v in (o.get('phone'), c.get('phone'))] or '@' in who and who in [str(v or '').strip().lower() for v in (o.get('email'), c.get('email'))]:
                found.append((str(o.get('date') or ''), o))
    if not found:
        raise Bad('none', 'We found no order with this number and this phone number or email. Look at our message to you, or write to us below.')
    o = max(found, key=lambda x: x[0])[1]
    products, brands, st = store.rows('open/v1/products'), store.rows('open/v1/brands'), o['status']
    day = lambda k: o.get(k) if re.match(r'^\d{4}-\d\d-\d\d$', str(o.get(k) or '')) else ''
    at, items = PLACE[st], []
    for l in (o.get('lines') or [])[:20]:
        p = products.get(l.get('productId')) or {}
        name = str(p.get('name') or 'Item')
        if p.get('variant') and str(p['variant']) not in name:
            name += ', ' + str(p['variant'])
        items.append({'n': name[:120], 'q': l.get('pieces') or 1 if l.get('mode') == 'size' else l.get('qty') or 1})
    dates = (day('date'), day('packedOn'), day('shippedOn'), day('deliveredOn'))
    return {'ok': 1, 'no': str(o.get('no')), 'brand': str((brands.get(o.get('brandId')) or {}).get('name') or ''), 'status': st, 'at': at,
            'steps': [dates[i] if i <= at else '' for i in range(4)], 'ended': day('cancelledOn') if st == 'cancelled' else day('returnedOn') if st in ('returned', 'rto') else '',
            'by': (day('dueDate') or day('shipBy')) if st in ('new', 'making', 'packed') else '', 'items': items,
            'courier': str(o.get('courier') or '')[:40] if at >= 2 else '', 'awb': str(o.get('awb') or '')[:40] if at >= 2 else '', 'say': str(o.get('trackSt') or '')[:60] if st == 'transit' else ''}


def enquiry(store, limit, d, ip):
    """The form on the public website becomes a question in the help desk (Customers → Help desk)."""
    if text_field(d, 'website', 200):       # a hidden box that only robots fill in
        return {'ok': 1}
    name, phone, email = text_field(d, 'name', 80), text_field(d, 'phone', 30), text_field(d, 'email', 120)
    topic, brand, text = text_field(d, 'topic', 60) or 'Question', text_field(d, 'brand', 60), text_field(d, 'message', 3000, True)
    if len(text) < 3:
        raise Bad('message', 'Write a line or two first.')
    if email and not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]{2,}$', email):
        raise Bad('email', 'That email address does not look right.')
    digits = re.sub(r'\D', '', phone)
    if phone and not 7 <= len(digits) <= 15:
        raise Bad('phone', 'That phone number does not look right.')
    if not email and not phone:
        raise Bad('contact', 'Add a phone number or an email, so we can answer.')
    if not limit.take(('site', ip), 5, 3600) or not limit.take(('site', '*'), 200, 86400):
        raise Bad('wait', 'Too many messages at the moment. Please try again later.')
    with store.lock:        # two messages at the same moment get two numbers
        kind = next((v for k, v in TOPIC.items() if k in topic.lower()), 'Other')
        first = re.sub(r'\s+', ' ', text)
        rows = store.rows('open/v1/tickets')
        top = max([int(m.group(1)) for m in (re.match(r'^Q-(\d+)$', str(r.get('no') or '')) for r in rows.values()) if m] or [0])
        brand_id = next((i for i, b in store.rows('open/v1/brands').items() if str(b.get('name', '')).lower() == brand.lower()), None) if brand else None
        t, month = now_iso(), today()[:7]
        rec = {'no': 'Q-%04d' % (top + 1), 'date': today(), 'status': 'open', 'kind': kind, 'channel': 'website', 'dueOn': today(1), 'assignee': None,
               'subject': (topic + ': ' + first)[:90].rstrip(), 'customerName': name or 'Website visitor', 'phone': phone, 'email': email, 'brandId': brand_id,
               'text': text + ('\n\nEmail: ' + email if email else ''), 'from': 'website', 'createdAt': t, 'createdBy': None, 'updatedAt': t, 'updatedBy': None}
        if brand and not brand_id:
            rec['text'] += '\n\nBrand: ' + brand
        rid = 'w' + secrets.token_hex(6)

        def write(w):
            best = None
            for i, size, data in store.db.execute("SELECT id, length(data), data FROM docs WHERE col='open/v1/tickets' AND data IS NOT NULL").fetchall():
                d_ = json.loads(data)
                if d_.get('_s') and d_.get('p') == month and size < 110000 and len(d_.get('rows') or {}) < 200:
                    best = i
            if best:
                w('update', 'open/v1/tickets/' + best, {'rows': {rid: rec}})
            else:
                w('set', 'open/v1/tickets/%s-%s' % (month, secrets.token_hex(3)), {'_s': 1, 'p': month, 'rows': {rid: rec}})
        store.own_write(write)
        return {'ok': 1, 'no': rec['no']}


# ---------------------------------------------------------------- Claude, with the company's own key
class AI:
    MODELS = {'low': ('claude-haiku-5-5',) * 3, 'mid': ('claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-sonnet-5-6'), 'high': ('claude-sonnet-5-6', 'claude-opus-5-6', 'claude-opus-5-6')}

    def __init__(self, store, folder, env):
        self.st, self.file = store, os.path.join(folder, 'ai.key')
        self.url = env.get('ERP_AI_URL') or 'https://api.anthropic.com/v1/messages'
        self.gate = threading.BoundedSemaphore(4)

    def key(self):
        try:
            with open(self.file) as f:
                return f.read().strip()
        except OSError:
            return ''

    def set_key(self, key):
        key = str(key or '').strip()
        if not key:
            if os.path.exists(self.file):
                os.unlink(self.file)
            return
        if not re.match(r'^sk-ant-[A-Za-z0-9_\-]{20,300}$', key):
            raise Bad('key', 'That does not look like a Claude API key. It starts with sk-ant-.')
        with open(os.open(self.file + '.part', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f:
            f.write(key)
        os.replace(self.file + '.part', self.file)

    def strength(self):
        s = self.st.kv('ai_strength')
        return s if s in self.MODELS else 'mid'

    def limit(self):
        try:
            return max(0, int(self.st.kv('ai_limit') or 300))
        except ValueError:
            return 300

    def used(self):
        try:
            u = json.loads(self.st.kv('ai_used') or '{}')
        except ValueError:
            u = {}
        return u if u.get('d') == today() else {'d': today(), 'n': 0, 'in': 0, 'out': 0}

    def ask(self, who, body):
        key = self.key()
        if not key:
            raise Bad('not_granted', 'no key')
        with self.st.lock:
            u = self.used()
            if u['n'] >= self.limit():
                raise Bad('day_limit', 'The limit for today is reached.')
            u['n'] += 1
            self.st.kv('ai_used', dumps(u))
        inp = body.get('input')
        turns = [{'role': 'user', 'content': inp}] if isinstance(inp, str) else [{'role': 'assistant' if t.get('role') == 'assistant' else 'user', 'content': str(t.get('content') or '')} for t in inp or [] if isinstance(t, dict)]
        if not turns or not all(t['content'] for t in turns):
            raise Bad('invalid_argument', 'nothing to ask')
        if sum(len(t['content']) for t in turns) > 260000:
            raise Bad('prompt_too_large', '')
        pics = []
        for p in (body.get('images') or [])[:8]:
            if not isinstance(p, dict) or p.get('type') not in ('image/jpeg', 'image/png', 'image/webp'):
                raise Bad('image_rejected', '')
            try:
                raw = base64.b64decode(p.get('data') or '', validate=True)
            except (ValueError, TypeError):
                raise Bad('image_rejected', '')
            if not raw or len(raw) > 5 * 1024 * 1024:
                raise Bad('image_rejected', '')
            pics.append({'type': 'image', 'source': {'type': 'base64', 'media_type': p['type'], 'data': p['data']}})
        if pics:
            turns[-1]['content'] = pics + [{'type': 'text', 'text': turns[-1]['content']}]
        tier = {'quick': 0, 'complex': 2}.get(body.get('tier'), 1)
        # these models think before they answer, and that counts towards max_tokens: enough room, and little thinking for quick questions
        req = {'model': self.MODELS[self.strength()][tier], 'max_tokens': 16000, 'output_config': {'effort': 'medium' if tier else 'low'}, 'messages': turns}
        r = urllib.request.Request(self.url, data=json.dumps(req).encode(), method='POST', headers={'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'user-agent': 'umbrella-erp'})
        if not self.gate.acquire(timeout=20):
            raise Bad('rate_limited', '')
        try:
            with urllib.request.urlopen(r, timeout=100) as f:
                a = json.loads(f.read(4 * 1024 * 1024))
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read(20000)).get('error') or {}
            except ValueError:
                err = {}
            msg = str(err.get('message') or '')[:200]
            if e.code in (401, 403):
                raise Bad('bad_key', msg)
            if e.code == 402 or (e.code == 400 and 'credit' in msg.lower()):
                raise Bad('no_credit', msg)
            if e.code == 400 and 'image' in msg.lower():
                raise Bad('image_rejected', msg)
            raise Bad({413: 'prompt_too_large', 429: 'rate_limited', 529: 'rate_limited'}.get(e.code, 'unavailable'), msg)
        except (urllib.error.URLError, OSError, ValueError) as e:
            raise Bad('unavailable', str(e)[:200])
        finally:
            self.gate.release()
        use = a.get('usage') or {}
        with self.st.lock:
            u = self.used()
            u['in'] += int(use.get('input_tokens') or 0)
            u['out'] += int(use.get('output_tokens') or 0)
            self.st.kv('ai_used', dumps(u))
        if a.get('stop_reason') == 'refusal':
            raise Bad('refused', '')
        text = ''.join(b.get('text') or '' for b in a.get('content') or [] if b.get('type') == 'text')
        if not text.strip():
            raise Bad('empty_completion', '')
        return {'text': text, 'truncated': a.get('stop_reason') == 'max_tokens'}
