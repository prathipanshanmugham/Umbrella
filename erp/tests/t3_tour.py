import sys
from f import *
def main(br):
    for tag, kw in (('desk', {}), ('phone', dict(w=390, h=844, phone=True))):
        q = F(br, **kw); q.act('demoload', 1400); q.errs(); bad = []; shots = 0; off = 0
        for k, n in q.E("X.LESSONS.map(l => [l.k, l.steps.length])"):
            q.act('tour:' + k, 480)
            for i in range(n):
                if not q.E("X.TOUR.on"): bad.append([k, i, 'stopped']); break
                b = q.E("(() => { const t = document.querySelector('#tour .tip'), s = document.querySelector('#tour .spot'); if (!t) return null; const r = t.getBoundingClientRect(), z = s.getBoundingClientRect(); return [t.innerText.slice(0, 90), r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, !s.hidden && z.width > 0, !s.hidden && z.width > 0 && !(r.left > z.right || r.right < z.left || r.top > z.bottom || r.bottom < z.top)]; })()")
                if not b or 'undefined' in b[0]: bad.append([k, i, b])
                elif not b[1]: bad.append([k, i, 'off the screen', b[0][:40]])
                off += bool(b and b[3])
                if k in ('start', 'orders') and shots < 6: q.shot(f'tour-{tag}-{shots}'); shots += 1
                q.act('tournext', 440)
            if q.E("X.TOUR.on"): q.act('tourend', 60)
        ok(f'{tag}: every tour step has a card on the screen', not bad, bad); print('     cards over their target:', off, '| errors:', q.errs()); q.close()
run(main)
