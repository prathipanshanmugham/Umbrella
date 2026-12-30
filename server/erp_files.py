"""Packing videos and photos on the server's own disk.

A file arrives in pieces of a few MB, so a bad connection only repeats one piece.
Packing videos older than the owner's limit are deleted at night, except those marked "keep" and those of open claims.
The disk is shared with other businesses on this server: when little space is left, uploads stop.
"""
import os
import re
import secrets
import shutil
import threading
import time

from erp_store import Bad

MB, GB = 1024 * 1024, 1024 ** 3
PIECE = 8 * MB
TYPES = {'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf'}
OPEN_CLAIM = ('to_file', 'filed', 'approved')
DEFAULT_DAYS = 90


class Files:
    def __init__(self, store, folder, max_mb=300, min_free_gb=4.0):
        self.st, self.dir, self.tmp = store, os.path.join(folder, 'files'), os.path.join(folder, 'files', 'part')
        self.max, self.min_free = int(max_mb) * MB, float(min_free_gb) * GB
        self.locks, self.lock = {}, threading.Lock()
        os.makedirs(self.tmp, mode=0o750, exist_ok=True)

    def free(self):
        d = shutil.disk_usage(self.dir)
        return d.free, d.total

    def room(self, need=0):
        """Keep at least the set amount and never the last twentieth of the disk."""
        free, total = self.free()
        return free - need > max(min(self.min_free, total * 0.5), total * 0.05)

    def days(self):
        try:
            return max(0, int(self.st.kv('keep_days') or DEFAULT_DAYS))
        except ValueError:
            return DEFAULT_DAYS

    def begin(self, who, name, kind, size, what='', ref=''):
        kind = str(kind or '').split(';')[0].strip().lower()
        if kind not in TYPES:
            raise Bad('type', 'Only videos, photos and PDF files can be kept here.')
        if not isinstance(size, int) or size <= 0:
            raise Bad('size', 'This file is empty.')
        if size > self.max:
            raise Bad('size', 'This file is over %d MB.' % (self.max // MB))
        if not self.room(size):
            raise Bad('full', 'The server has little space left.')
        with self.st.lock:
            n = self.st.db.execute("SELECT count(*) FROM files WHERE by=? AND state='part' AND at>?", (who.uid, int(time.time()) - 3600)).fetchone()[0]
            if n > 40:
                raise Bad('busy', 'Too many unfinished uploads. Wait a little.')
            fid = secrets.token_urlsafe(15).replace('-', 'x').replace('_', 'y')
            name = re.sub(r'[^\w .()\-]+', '_', str(name or 'file'))[:120].strip(' .') or 'file'
            self.st.db.execute("INSERT INTO files(id,name,type,size,by,at,kind,ref,file,state) VALUES(?,?,?,?,?,?,?,?,?,'part')", (fid, name, kind, size, who.uid, int(time.time()), str(what)[:20], str(ref)[:80], ''))
        open(os.path.join(self.tmp, fid), 'wb').close()
        return {'id': fid, 'piece': PIECE // 2}

    def _row(self, fid):
        if not re.match(r'^[A-Za-z0-9]{10,40}$', str(fid or '')):
            return None
        with self.st.lock:
            r = self.st.db.execute('SELECT id,name,type,size,by,at,kind,ref,file,state FROM files WHERE id=?', (fid,)).fetchone()
        return dict(zip(('id', 'name', 'type', 'size', 'by', 'at', 'kind', 'ref', 'file', 'state'), r)) if r else None

    def piece(self, who, fid, at, stream, length):
        """Adds bytes at position `at`; answers how much has arrived, so the page knows where to go on."""
        r = self._row(fid)
        if not r or r['state'] != 'part' or r['by'] != who.uid:
            raise Bad('missing', 'This upload is not known. Start again.')
        path = os.path.join(self.tmp, fid)
        with self.lock:
            lk = self.locks.setdefault(fid, threading.Lock())
        with lk:
            have = os.path.getsize(path) if os.path.exists(path) else 0
            full = not self.room(length)
            if full or at != have or at + length > r['size']:       # read it anyway: an answer in the middle of a request gets lost behind nginx
                left = length
                while left > 0:
                    b = stream.read(min(65536, left))
                    if not b:
                        break
                    left -= len(b)
                if full:
                    raise Bad('full', 'The server has little space left.')
                return {'at': have, 'again': 1}
            got = 0
            with open(path, 'ab') as f:
                try:
                    while got < length:
                        b = stream.read(min(65536, length - got))
                        if not b:
                            break
                        f.write(b)
                        got += len(b)
                finally:
                    f.flush()
            return {'at': have + got}

    def where(self, who, fid):
        r = self._row(fid)
        if not r or r['by'] != who.uid:
            raise Bad('missing', 'This upload is not known. Start again.')
        path = os.path.join(self.tmp, fid)
        return {'at': r['size'] if r['state'] == 'ok' else os.path.getsize(path) if os.path.exists(path) else 0}

    def finish(self, who, fid):
        r = self._row(fid)
        if not r or r['by'] != who.uid:
            raise Bad('missing', 'This upload is not known. Start again.')
        if r['state'] == 'ok':
            return {'id': fid, 'url': '/files/' + fid, 'name': r['name'], 'size': r['size']}
        path = os.path.join(self.tmp, fid)
        if r['state'] != 'part' or not os.path.exists(path) or os.path.getsize(path) != r['size']:
            raise Bad('again', 'The file did not arrive completely.')
        with open(path, 'rb') as f:
            if not looks_like(r['type'], f.read(32)):
                os.unlink(path)
                with self.st.lock:
                    self.st.db.execute('DELETE FROM files WHERE id=?', (fid,))
                raise Bad('type', 'This file is not what its name says.')
        t = time.gmtime()
        rel = '%04d/%02d/%s.%s' % (t.tm_year, t.tm_mon, fid, TYPES[r['type']])
        dest = os.path.join(self.dir, rel)
        os.makedirs(os.path.dirname(dest), mode=0o750, exist_ok=True)
        with open(path, 'rb') as f:
            os.fsync(f.fileno())
        os.replace(path, dest)
        with self.st.lock:
            self.st.db.execute("UPDATE files SET state='ok', file=?, at=? WHERE id=?", (rel, int(time.time()), fid))
        with self.lock:
            self.locks.pop(fid, None)
        return {'id': fid, 'url': '/files/' + fid, 'name': r['name'], 'size': r['size']}

    def find(self, fid):
        """(record, path) of a finished file; path is None when it was deleted because of its age."""
        r = self._row(fid)
        if not r or r['state'] == 'part':
            return None, None
        path = os.path.join(self.dir, r['file']) if r['file'] else None
        return r, (path if r['state'] == 'ok' and path and os.path.exists(path) else None)

    def forget(self, fid):
        r, path = self.find(fid)
        if r and path:
            os.unlink(path)
        if r:
            with self.st.lock:
                self.st.db.execute("UPDATE files SET state='gone', at=? WHERE id=?", (int(time.time()), fid))

    def use(self):
        with self.st.lock:
            n, b = self.st.db.execute("SELECT count(*), coalesce(sum(size),0) FROM files WHERE state='ok'").fetchone()
        return n, b

    def tidy(self):
        """Runs at night. Returns how many files were deleted because of their age."""
        now, gone = int(time.time()), 0
        with self.st.lock:
            parts = self.st.db.execute("SELECT id FROM files WHERE state='part' AND at<?", (now - 86400,)).fetchall()
        for (fid,) in parts:
            try:
                os.unlink(os.path.join(self.tmp, fid))
            except OSError:
                pass
            with self.st.lock:
                self.st.db.execute('DELETE FROM files WHERE id=?', (fid,))
        days = self.days()
        if not days:
            return 0
        with self.st.lock:
            old = [r[0] for r in self.st.db.execute("SELECT id FROM files WHERE state='ok' AND kind IN ('pack','unbox') AND at<?", (now - days * 86400,))]
        if not old:
            return 0
        keep = self.needed()
        for fid in old:
            if fid not in keep:
                self.forget(fid)
                gone += 1
        return gone

    def needed(self):
        """Files marked "keep", and those that prove a claim which is still open."""
        vids, rets = self.st.rows('open/v1/videos'), self.st.rows('open/v1/returns')
        busy_r = {i for i, r in rets.items() if r.get('claimStatus') in OPEN_CLAIM}
        busy_o = {r.get('orderId') for r in rets.values() if r.get('claimStatus') in OPEN_CLAIM and r.get('orderId')}
        busy_v = {r.get('videoId') for r in rets.values() if r.get('claimStatus') in OPEN_CLAIM and r.get('videoId')}
        return {v.get('fileId') for i, v in vids.items() if v.get('fileId') and (v.get('keep') or i in busy_v or v.get('returnId') in busy_r or v.get('orderId') in busy_o)}


def looks_like(kind, head):
    if kind in ('video/mp4', 'video/quicktime', 'image/heic', 'image/heif'):
        return head[4:8] in (b'ftyp', b'moov', b'mdat', b'wide', b'free', b'skip')
    return {'video/webm': head[:4] == b'\x1a\x45\xdf\xa3', 'image/jpeg': head[:3] == b'\xff\xd8\xff', 'image/png': head[:8] == b'\x89PNG\r\n\x1a\n',
            'image/webp': head[:4] == b'RIFF' and head[8:12] == b'WEBP', 'application/pdf': head[:4] == b'%PDF'}.get(kind, False)
