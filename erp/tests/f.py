"""Form helpers on top of h.py: fill boxes by name, press Save, read records back."""
import json
from h import *
FILL = """(o) => { const out = []; for (const [n, v] of Object.entries(o)) { const els = [...document.querySelectorAll('#drForm [name="' + n + '"]')]; if (!els.length) { out.push('no field ' + n); continue; } const el = els[0]; const d = el.closest('details'); if (d) d.open = true;
  if (el.type === 'hidden') { window.__erp.ACT.pickgo(n, String(v)); continue; }
  if (el.dataset.t === 'multi') { els.forEach(e => { e.checked = v.includes(e.value); e.dispatchEvent(new Event('change', { bubbles: true })); }); continue; }
  if (el.type === 'radio') { const r = els.find(e => e.value === String(v)); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); continue; }
  if (el.type === 'checkbox') { el.checked = !!v; } else el.value = v === null ? '' : v; if (el.tagName === 'SELECT' && el.value !== String(v ?? '')) out.push('select ' + n + ' has no ' + v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } return out; }"""
class F(P):
    def fill(self, **kw): return self.fills(kw)
    def fills(self, o):
        r = self.p.evaluate(FILL, o); self.wait(40)
        if r: print('    fill:', r); fails.append('fill ' + str(r))
    def save(self, expect=True, ms=260):
        self.p.click('#drSaveBtn'); self.wait(ms); open_ = self.E("!!X.DRW.cfg")
        if expect and open_: ok('saved', False, self.E("[...document.querySelectorAll('#dr .err:not([hidden])')].map(e => e.closest('.fld').dataset.fld + ': ' + e.textContent).join('; ') + ' | toast: ' + document.querySelector('#toast').textContent")); self.E("(X.DRW.cfg.onSave = null, X.ACT.drclose(), 1)")
        return not open_
    def close_form(self): self.E("(X.DRW.cfg && (X.DRW.cfg.onSave = null), X.ACT.drclose(), 1)"); self.wait(260)
    def toast(self): return self.E("document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent")
    def text(self, sel='#view'): return self.p.evaluate("s => (document.querySelector(s) || {}).innerText || ''", sel)
    def click(self, sel, ms=220): self.p.click(sel); self.wait(ms)
    def btn(self, label, scope='#view', ms=240): self.p.locator(f'{scope} button:visible', has_text=label).first.click(); self.wait(ms)
near = lambda a, b, t=0.011: a is not None and abs(a - b) <= t
