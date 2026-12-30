"""Barcodes on labels as a camera sees them: dark table around it, tilted, blurred, far away, bad light. Without the phone's own reader (as on an iPhone)."""
import base64, io, random
from h import *
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
LABEL = Image.open(FILES + 'label.png').convert('RGB')
def shot_(bg, w, angle=0, blur=0, light=1, noise=0, size=(1280, 720), at=None):
    rnd = random.Random(5); im = Image.new('RGB', size, bg); d = ImageDraw.Draw(im)
    for _ in range(60): x, y = rnd.randrange(size[0]), rnd.randrange(size[1]); d.rectangle([x, y, x + rnd.randrange(10, 160), y + rnd.randrange(4, 60)], fill=tuple(max(0, min(255, c + rnd.randrange(-50, 50))) for c in bg))
    l = LABEL.resize((w, round(w * LABEL.height / LABEL.width)), Image.BICUBIC).convert('RGBA').rotate(angle, expand=True, resample=Image.BICUBIC); x, y = at or ((size[0] - l.width) // 2, (size[1] - l.height) // 2 + 60); im.paste(l, (x, y), l)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    if light != 1: im = ImageEnhance.Brightness(im).enhance(light)
    if noise: import numpy as np; a = np.asarray(im).astype(int) + np.random.default_rng(3).normal(0, noise, (size[1], size[0], 3)); im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
    b = io.BytesIO(); im.save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()
CASES = [('on a white table', dict(bg=(245, 243, 240), w=820), 1), ('on a grey table', dict(bg=(138, 127, 118), w=820), 1), ('on a dark table', dict(bg=(40, 36, 34), w=820), 1), ('slightly tilted', dict(bg=(120, 90, 60), w=820, angle=4), 1), ('tilted more', dict(bg=(120, 90, 60), w=860, angle=-9), 1), ('blurred by a moving hand', dict(bg=(90, 90, 95), w=900, blur=1.0), 1), ('further away', dict(bg=(90, 90, 95), w=720), 1), ('dark godown', dict(bg=(60, 55, 50), w=820, light=.45, noise=6), 1), ('phone held upright', dict(bg=(110, 100, 90), w=690, size=(720, 1280)), 1), ('no barcode in sight', dict(bg=(110, 100, 90), w=300, at=(1270, 700)), 0)]
def main(br):
    q = P(br, init="delete window.BarcodeDetector;"); q.p.evaluate("(async () => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js'; document.head.appendChild(s); await new Promise(r => { s.onload = r; }); })()")
    for name, o, want in CASES:
        r = q.p.evaluate("""async d => { const im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const v = document.createElement('canvas'); v.width = im.width; v.height = im.height; v.getContext('2d').drawImage(im, 0, 0); const t = performance.now(), got = []; for (let i = 0; i < 6 && !got.length; i++) { const x = window.__erp.scanOnce(v, v.width, v.height); if (x) got.push([x, i]); } return [got[0] || null, Math.round(performance.now() - t)]; }""", shot_(**o)); ok(name + (f' (look {r[0][1] + 1}, {r[1]} ms)' if r[0] else ''), (r[0] and r[0][0] == '408-1234567-1234567') if want else not r[0], r)
run(main)
