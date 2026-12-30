"""The page inside a sandboxed frame with a strict content policy, as claude.ai shows it."""
import sys, base64
from live import *
CSP = "default-src 'none'; script-src 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src https://fonts.gstatic.com data:; img-src data: blob:; media-src data: blob:; connect-src 'self'; worker-src blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"
def until(fr, top, js, ms=30000):
    for _ in range(ms // 100):
        if fr.evaluate("() => !!(" + js + ")"): return True
        top.wait_for_timeout(100)
    raise Exception('never true: ' + js)
def main(br):
    w = World(br); 
    def route(r):
        u = r.request.url
        if 'wrap.html' in u: return r.fulfill(body='<!doctype html><title>claude</title><style>html,body{margin:0;height:100%}iframe{width:100%;height:100%;border:0}</style><iframe id="f" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" src="https://erp.test/index.html?u=owner"></iframe>', content_type='text/html')
        if u.startswith('https://erp.test/index.html'): return r.fulfill(body=(ROOT / 'dist/index.html').read_text(), headers={'content-type': 'text/html', 'content-security-policy': CSP, 'permissions-policy': 'camera=(), microphone=(), geolocation=()'})
        return w.route(r)
    w.ctx.unroute('**/*'); w.ctx.route('**/*', route); q = L.__new__(L); q.ctx = w.ctx; q.w = w; top = w.ctx.new_page(); q.log = []; top.on('pageerror', lambda e: q.log.append('PAGEERROR ' + str(e)[:300])); top.on('console', lambda m: q.log.append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') else None); top.add_init_script((HERE / 'mock_client.js').read_text()); top.goto('https://erp.test/wrap.html'); top.wait_for_timeout(1500)
    fr = top.frame(url=lambda u: 'index.html' in u); q.p = fr; q.p.wait_for_timeout = top.wait_for_timeout; q.p.keyboard = top.keyboard; until(fr, top, "window.__erp && window.__erp.mode === 'live' && window.__erp.allReady()", 20000); ok('the ERP starts inside the frame', q.E("X.realRole()") == 'ceo'); fr.evaluate("() => { window.__erp.ACT.demoload(); }"); until(fr, top, "document.querySelector('#toast').textContent.includes('Practice data is in')", 60000); q.wait(500)
    f0 = [e for e in q.errs()]; print('     messages at the start:', f0[:6])
    fr.evaluate("() => { window.__erp.ACT.slip(window.__erp.S.orders.find(x => x.status === 'new').id); }"); until(fr, top, "window.__saved.length >= 1", 60000); s = fr.evaluate("window.__saved.splice(0)"); ok('PDF is made under the policy', s[0]['name'].endswith('.pdf') and s[0]['size'] > 20000, s[0]['name']); q.act('exportoms', 500); s = fr.evaluate("window.__saved.splice(0)"); ok('Excel too', s and s[0]['name'].endswith('.xlsx'))
    q.act('recnew:scan', 400); ok('the live camera is not offered where it is blocked', 'Live camera' not in q.text('#dr'), q.text('#dr')[:300]); fr.set_input_files('input[data-ch=reclabel]', FILES + 'label.png'); q.wait(2600); ok('the label photo is still read', '408-1234567' in q.text('#dr'), q.text('#dr')[:200]); q.E("(X.ACT.drclose(), 1)"); q.wait(300); q.act('drleave', 200) if q.E("!!X.DRW.cfg") else None
    bad = []
    for v in q.E("X.PAGES.map(p => p.k)"):
        q.act('go:' + v, 60)
    e = q.errs(); print('     messages:', e[:8]); ok('no page breaks the policy', not [x for x in e if 'Content Security' in x or 'PAGEERROR' in x], e[:5]); fr.evaluate("() => { try { window.__erp.ACT.copytest } catch (e) { } }")
run(main)
