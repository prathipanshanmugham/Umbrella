/* =====================================================================
   THE MATHS. Nothing in here touches the screen or the database.
   An order stores only facts (what, how many, price, dates). Tax, fees, cost and
   profit are worked out fresh from dated rate cards, so fixing a rate fixes every report.
   ===================================================================== */

/* ---------- units ---------- */
const stockUnit = p => (p && p.stockUnit) || 'pcs';
const buyUnit = p => (p && p.buyUnit) || stockUnit(p);
const buyFactor = p => { const f = N(p && p.buyQty); return f > 0 ? f : 1; };   // 1 buy unit = this many selling units
const toStock = (p, q) => N(q) * buyFactor(p);
const isWhole = p => ['pcs', 'set', 'pair', 'dozen', 'box'].includes(stockUnit(p));
const roundQ = (p, q) => isWhole(p) ? Math.round(N(q)) : r2(q);
const listPrice = (p, key) => N(((p && p.listings || {})[key] || {}).price) || N(p && p.sellingPrice);
const verticalOf = p => { const b = p && brandOf(p.brandId); return (p && p.vertical) || (b && (b.vertical || b.category)) || 'Other'; };

/* ---------- GST ---------- */
/* price = what one piece sells for WITH GST. Clothes and footwear: the ₹2,500 limit is on the price without GST */
function gstRateFor(rule, rate, price) { if (rule === 'apparel' || rule === 'footwear') return N(price) / (1 + GST_SLAB.low / 100) <= GST_SLAB.limit + 0.004 ? GST_SLAB.low : GST_SLAB.high; return N(rate ?? 18); }
const gstExcl = (rule, rate, bare) => (rule === 'apparel' || rule === 'footwear') ? (N(bare) <= GST_SLAB.limit ? GST_SLAB.low : GST_SLAB.high) : N(rate ?? 18);
const gstOf = (p, price) => gstRateFor(p && p.gstRule, p && p.gstRate, price ?? N(p && p.sellingPrice));
const gstText = p => p && (p.gstRule === 'apparel' || p.gstRule === 'footwear') ? '5% / 18% by price' : N((p && p.gstRate) ?? 18) + '%';

/* ---------- marketplace fee cards ---------- */
const filled = v => v !== null && v !== undefined && v !== '';
/* older rates are kept with the last day they applied, so past orders keep their old fees */
function cardAt(pl, date) { const h = (pl.hist || []).filter(x => x && x.till && date <= x.till).sort((a, b) => a.till < b.till ? -1 : 1)[0]; return h ? { ...pl, ...h } : pl; }
/* a product can have its own rates on one marketplace */
function cardFor(p, key, date = TODAY()) {
  const pl = cardAt(PL(key), date); const o = p && p.listings && p.listings[key] && p.listings[key].fees; if (!o || !Object.keys(o).some(k => filled(o[k]))) return pl;
  const c = { ...pl, custom: true }; if (filled(o.commission)) { c.commission = N(o.commission); c.zeroBelow = 0; c.cats = {}; } if (filled(o.fixed)) c.closing = [[0, N(o.fixed)]];
  for (const k of ['shipBase', 'shipExtra', 'collection', 'returnFee']) if (filled(o[k])) c[k] = N(o[k]); return c;
}
const platFor = (p, key) => cardFor(p, key);
function commissionPct(card, price, vertical) { const c = card.cats && card.cats[vertical]; if (filled(c)) return N(c); if (N(card.zeroBelow) && N(price) < N(card.zeroBelow)) return 0; return N(card.commission); }
function closingFee(card, price) { for (const b of (card.closing || [])) { const upto = N(b[0]); if (!upto || N(price) <= upto) return N(b[1]); } return 0; }
function shipFee(card, grams) { const slabs = Math.max(0, Math.ceil(Math.max(1, N(grams)) / 500) - 1); return N(card.shipBase) + slabs * N(card.shipExtra); }
const feeGst = card => N(card.gstOnFees === undefined ? 18 : card.gstOnFees) / 100;

/* ---------- price checker: one piece, sold and kept ---------- */
function unitEcon({ price, rule = 'fixed', gst = 18, cost = 0, pack = 0, weight = 0, card, vertical = '', ads = 0, ret = 0 }) {
  price = N(price); const g = gstRateFor(rule, gst, price); const taxable = price / (1 + g / 100);
  const cPct = commissionPct(card, price, vertical); const commission = price * cPct / 100, closing = closingFee(card, price), collection = price * N(card.collection) / 100, shipping = shipFee(card, weight);
  const fees = commission + closing + collection + shipping; const gstOnFees = fees * feeGst(card);
  const tcs = taxable * N(card.tcs) / 100, tds = taxable * N(card.tds) / 100;
  /* out of every 100 parcels `ret` come back: their shipping, packing, ads and return fee are paid by the ones that stay */
  const r = clamp(N(ret), 0, 95) / 100; const returnsLoss = r / (1 - r) * (shipping + N(pack) + N(card.returnFee) + N(ads));
  const profit = taxable - N(cost) - fees - N(pack) - N(ads) - returnsLoss;
  return { price, g, taxable, outGST: price - taxable, cPct, commission, closing, collection, shipping, fees, gstOnFees, tcs, tds, settlement: price - fees - gstOnFees - tcs - tds, cost: N(cost), pack: N(pack), ads: N(ads), returnsLoss, profit, margin: ratio(profit, taxable) };
}
/* lowest whole-rupee price that reaches the target margin. Fees and GST only jump at a few prices; between two jumps profit
   rises in a straight line, so the answer comes from the line and is then checked against the real sum */
function solvePrice(args, target = 0) {
  const card = args.card || {}, hi = Math.max(2000, Math.ceil(Math.max(1, Math.floor(N(args.cost) + N(args.pack))) * 12 + 3000)); const gap = p => { const e = unitEcon({ ...args, price: p }); return e.profit - target * e.taxable; };
  const cuts = [1]; if (N(card.zeroBelow)) cuts.push(Math.ceil(N(card.zeroBelow))); for (const b of (card.closing || [])) if (N(b[0])) cuts.push(Math.floor(N(b[0])) + 1); if (args.rule === 'apparel' || args.rule === 'footwear') cuts.push(Math.floor((GST_SLAB.limit + 0.004) * (1 + GST_SLAB.low / 100)) + 1); const at = [...new Set(cuts)].filter(x => x >= 1 && x <= hi).sort((a, b) => a - b);
  for (let i = 0; i < at.length; i++) { const a = at[i], b = i + 1 < at.length ? at[i + 1] - 1 : hi, fa = gap(a); if (fa >= -0.001) return a; if (b <= a) continue; const slope = (gap(b) - fa) / (b - a); if (slope <= 0) continue; let p = Math.max(a, Math.ceil(a - fa / slope) - 1); while (p <= b && gap(p) < -0.001) p++; if (p <= b) return p; } return null;
}
/* a lower price that earns more, because it stays under a fee or GST step */
function betterPrice(args, price) {
  const now = unitEcon({ ...args, price }); let best = null; const from = Math.max(1, Math.floor(price * 0.82));
  for (let p = Math.floor(price) - 1; p >= from; p--) { const e = unitEcon({ ...args, price: p }); if (e.profit > now.profit + Math.max(2, now.taxable * 0.002) && (!best || e.profit > best.profit)) best = e; }
  if (!best) return null; const why = best.g !== now.g ? `GST drops from ${now.g}% to ${best.g}%` : best.cPct !== now.cPct ? `commission drops from ${now.cPct}% to ${best.cPct}%` : 'the fixed fee is lower'; return { price: best.price, gain: best.profit - now.profit, why, econ: best };
}

/* ---------- what an item is made of ---------- */
const kitOf = p => (p && Array.isArray(p.bundle) ? p.bundle.filter(x => x && x.productId && N(x.qty) > 0) : []);      // sold as a set: takes its parts from stock
const recipeOf = p => (p && Array.isArray(p.recipe) ? p.recipe.filter(x => x && x.productId && N(x.qty) > 0) : []);  // made from materials with a work order
const isKit = p => kitOf(p).length > 0;

/* ---------- cost prices: moving weighted average, worked out from what was bought ---------- */
function costFacts() {
  return memo('costfacts', () => { const p = {}, po = {}, mv = {}; for (const c of S.costs) { const i = c.id.indexOf(':'); const k = c.id.slice(0, i), id = c.id.slice(i + 1); if (k === 'p') p[id] = (c.pts || []).filter(x => x && filled(x.c)); else if (k === 'po') po[id] = c.lines || []; else if (k === 'mv') mv[id] = c.c; } return { p, po, mv }; });
}
const poLineCost = (po, i) => { const c = (costFacts().po[po.id] || [])[i]; return filled(c) ? N(c) : null; };   // per buy unit
function moveCost(m) {
  const f = costFacts(); if (filled(f.mv[m.id])) return N(f.mv[m.id]);
  if (m.poId) { const po = byId('pos')[m.poId]; if (po) { const i = m.poLine !== undefined && m.poLine !== null ? m.poLine : (po.lines || []).findIndex(l => l.productId === m.productId); const c = i >= 0 ? poLineCost(po, i) : null; if (c) return c / buyFactor(prodOf(m.productId)); } } return 0;
}
function costBook() {
  return memo('costbook', () => {
    const f = costFacts(); const ev = Object.create(null); const push = (pid, d, o, q, c, set) => { (ev[pid] = ev[pid] || []).push({ d: d || '', o, q, c, set }); };
    for (const pid in f.p) f.p[pid].forEach(x => push(pid, x.d || '', 0, 0, N(x.c), 1));
    for (const m of S.moves) { const sign = N(m.qty); if (m.type === 'purchase' || m.type === 'make_in') push(m.productId, m.date, 1, sign, m.type === 'purchase' ? moveCost(m) : (moveCost(m) || jobUnitCost(m)), 0); else if (sign && !['transfer_in', 'transfer_out'].includes(m.type)) push(m.productId, m.date, 2, sign, 0, 0); }
    for (const l of orderLines()) if (l.shipped) for (const [pid, q] of l.uses) push(pid, l.bookDate, 3, -q, 0, 0);
    for (const r of returnRows()) if (r.back) for (const [pid, q] of r.uses) push(pid, r.date, 2, q, 0, 0);
    const out = Object.create(null);
    for (const pid in ev) {
      const p = prodOf(pid); let on = N(p && p.openingStock), avg = null; const tl = []; const es = ev[pid].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.o - b.o);
      for (const e of es) {
        if (e.set) avg = e.c; else if (e.c > 0 && e.q > 0) { const had = Math.max(0, on); avg = avg === null || !had ? e.c : (had * avg + e.q * e.c) / (had + e.q); on += e.q; } else { on += e.q; continue; }
        const last = tl[tl.length - 1]; if (last && last.d === e.d) last.c = avg; else tl.push({ d: e.d, c: avg });
      }
      if (tl.length) out[pid] = tl;
    }
    return out;
  });
}
/* the newest price we know for a material, typed or bought */
const lastCosts = () => memo('lastcost', () => { const m = Object.create(null); const put = (pid, d, c) => { if (c > 0 && (!m[pid] || d >= m[pid].d)) m[pid] = { d, c }; }; const f = costFacts(); for (const pid in f.p) f.p[pid].forEach(x => put(pid, x.d || '', N(x.c))); for (const x of S.moves) if (x.type === 'purchase') put(x.productId, x.date, moveCost(x)); return m; });
function jobUnitCost(m) { const j = m.jobId && byId('jobs')[m.jobId]; if (!j || !N(m.qty)) return 0; return (sum(j.materials || [], x => N(x.qty) * N((lastCosts()[x.productId] || {}).c)) + N(j.labour)) / N(m.qty); }
/* cost of one selling unit on a date. Before the first known cost, the first known cost is used */
function costAt(pid, date, depth = 0) {
  const p = prodOf(pid); if (isKit(p) && depth < 3) return sum(kitOf(p), x => N(x.qty) * costAt(x.productId, date, depth + 1));
  const tl = costBook()[pid]; if (!tl) { const rc = recipeOf(p); return rc.length && depth < 3 ? sum(rc, x => N(x.qty) * costAt(x.productId, date, depth + 1)) + N(p.makeCost) : 0; }
  let c = tl[0].c; if (date) { for (const x of tl) { if (x.d <= date) c = x.c; else break; } } else c = tl[tl.length - 1].c; return c;
}
const costNow = pid => costAt(pid, null);

/* ---------- order arithmetic ---------- */
const sizeArea = l => N(l.length) * N(l.width) * (DIM_UNITS.find(d => d[0] === (l.dimUnit || 'in')) || DIM_UNITS[0])[2] * Math.max(1, N(l.pieces) || 1);
const billQty = l => l.mode === 'size' ? r2(sizeArea(l) * (l.billWaste ? 1 + N(l.waste) / 100 : 1)) : N(l.qty);            // what the customer pays for
const useQty = l => l.mode === 'size' ? r2(sizeArea(l) * (1 + N(l.waste) / 100)) : N(l.qty);                                // what leaves the shelf
/* the whole bill of an order: items − discount + shipping, with GST per line */
function orderMath(o) {
  const excl = o.gstIncluded === false; const ls = (o.lines || []).map((l, i) => { const p = prodOf(l.productId); const q = billQty(l); const each = N(l.price); const value = q * each; return { l, i, p, q, each, value }; });
  const items = sum(ls, x => x.value), disc = Math.min(N(o.discount), items), ship = N(o.shipping);
  for (const x of ls) {
    const sh = items ? x.value / items : 1 / Math.max(1, ls.length); const net = x.value - disc * sh; const per = x.q ? net / x.q : 0;   // the slab looks at the price actually charged for one piece
    x.g = o.country && o.country !== 'India' && taxSettings().lut !== false ? 0 : filled(x.l.gst) ? N(x.l.gst) : excl ? gstExcl(x.p && x.p.gstRule, x.p && x.p.gstRate, per) : gstOf(x.p, per);
    const all = net + ship * sh; x.taxable = excl ? all : all / (1 + x.g / 100); x.gst = excl ? all * x.g / 100 : all - x.taxable; x.gross = x.taxable + x.gst;
  }
  const total = sum(ls, x => x.gross); return { lines: ls, items, disc, ship, taxable: sum(ls, x => x.taxable), gst: sum(ls, x => x.gst), total: r2(total), excl };
}
const orderTotal = o => memoRec('ot', o, () => orderMath(o).total);
const orderPaid = o => sum(o.payments || [], p => p.amount);
/* only our own orders are paid to us directly; marketplaces pay through settlements */
const orderRefunded = o => sum((returnsOf(o.id)), r => r.refund);
const isCredit = k => k === 'direct' || k === 'wholesale';   // the buyer pays us; website money comes through the gateway or the courier
const orderDue = o => ['cancelled', 'quote'].includes(o.status) || !isCredit(o.channel) ? 0 : Math.max(0, r2(orderTotal(o) - returnedValue(o) - orderPaid(o) + orderRefunded(o)));
const recMemo = new WeakMap();
function memoRec(k, rec, fn) { let m = recMemo.get(rec); if (!m || m.v !== VER) { m = { v: VER }; recMemo.set(rec, m); } if (!(k in m)) m[k] = fn(); return m[k]; }
const returnsIdx = () => memo('retidx', () => { const m = Object.create(null); for (const r of S.returns) if (r.orderId) (m[r.orderId] = m[r.orderId] || []).push(r); return m; });
const returnsOf = oid => returnsIdx()[oid] || [];

/* every order line, ready for reports. Quotes are left out */
function orderLines() {
  return memo('lines', () => {
    const out = [];
    for (const o of S.orders) {
      if (o.status === 'quote' || !o.date) continue; const M = orderMath(o); const shipped = SHIPPED_ST.includes(o.status); const book = o.shippedOn || o.date; const wh = whOfRec(o); const cust = o.customerId ? custOf(o.customerId) : null;
      for (const x of M.lines) {
        const uq = useQty(x.l); const kit = kitOf(x.p); const uses = !x.p || o.noStock ? [] : kit.length ? kit.map(k => [k.productId, N(k.qty) * uq]) : (x.p.madeToOrder && !N(x.p.openingStock) && !hasMoves(x.l.productId)) ? [] : [[x.l.productId, uq]];
        out.push({ id: o.id + ':' + x.i, orderId: o.id, i: x.i, o, l: x.l, p: x.p, productId: x.l.productId, brandId: (x.p && x.p.brandId) || o.brandId || '', platform: o.channel || 'direct', date: o.date, bookDate: book, qty: x.q, uses, unitPrice: x.q ? x.gross / x.q : 0, gross: x.gross, taxable: x.taxable, g: x.g, gst: x.gst, share: M.total ? x.gross / M.total : 1 / M.lines.length, status: o.status, shipped, orderRef: o.no || '', customerId: o.customerId || null, customerName: o.customerName || (cust && cust.name) || '', warehouseId: wh, shipState: o.state || (cust && cust.state) || '', shipCountry: o.country || 'India', city: o.city || (cust && cust.city) || '' });
      }
    }
    return out;
  });
}
const hasMoves = pid => !!memo('movepids', () => { const s = Object.create(null); for (const m of S.moves) s[m.productId] = 1; return s; })[pid];
const lineIdx = () => memo('lineidx', () => { const m = Object.create(null); for (const l of orderLines()) m[l.id] = l; return m; });
const linesOf = oid => memo('linesby', () => { const m = Object.create(null); for (const l of orderLines()) (m[l.orderId] = m[l.orderId] || []).push(l); return m; })[oid] || [];

/* everything that came back. An order marked returned with nothing logged yet = parcel still on its way to us */
function returnRows() {
  return memo('retrows', () => {
    const out = []; const done = Object.create(null);
    for (const r of S.returns) {
      const line = r.orderId ? lineIdx()[r.orderId + ':' + (r.line || 0)] : null; const p = prodOf(r.productId || (line && line.productId)); const q = N(r.qty); if (!q) continue;
      const capped = line ? Math.min(q, Math.max(0, line.qty - (done[line.id] || 0))) : q; if (line) done[line.id] = (done[line.id] || 0) + q;
      const back = r.condition === 'good', dmg = r.condition === 'damaged' || r.condition === 'used'; const kit = kitOf(p); const f = line && line.qty ? capped / line.qty : 0;
      const uses = line ? line.uses.map(([pid, uq]) => [pid, uq * f]) : !p ? [] : kit.length ? kit.map(k => [k.productId, N(k.qty) * q]) : [[p.id, q]];
      if (line && !capped) continue;
      out.push({ id: r.id, r, line, date: r.date, productId: p ? p.id : r.productId, brandId: (p && p.brandId) || r.brandId || (line && line.brandId) || '', platform: (line && line.platform) || r.channel || 'direct', qty: line ? capped : q, f, kind: r.kind || 'customer', cond: r.condition || 'good', back, dmg, uses, wh: r.warehouseId || (line && line.warehouseId) || whOfRec(null) });
    }
    for (const l of orderLines()) {
      if (l.status !== 'returned' && l.status !== 'rto') continue; const left = r2(l.qty - (done[l.id] || 0)); if (left <= 0 || returnsOf(l.orderId).length) continue;
      out.push({ id: 'auto:' + l.id, r: null, line: l, date: l.o.returnedOn || l.o.deliveredOn || l.bookDate, productId: l.productId, brandId: l.brandId, platform: l.platform, qty: left, f: l.qty ? left / l.qty : 0, kind: l.status === 'rto' ? 'rto' : 'customer', cond: 'pending', back: false, dmg: false, uses: l.uses.map(([pid, q]) => [pid, q * (l.qty ? left / l.qty : 0)]), wh: l.warehouseId });
    }
    return out;
  });
}
const returnedValue = o => sum(returnsIn(o.id), x => x.line.gross * x.f);

/* ---------- money on one line ---------- */
/* shipping is charged per parcel on its total weight; a row that stands for a whole day of orders is charged per piece */
function parcelShip(o) { return memoRec('ship', o, () => shipFee(cardAt(PL(o.channel), o.date), sum(linesOf(o.id), l => N(l.p && l.p.weight) * (l.l.mode === 'size' ? 1 : l.qty)))); }
/* what the rate card says this line should cost */
function feesEst(l) {
  return memoRec('fe', l, () => {
    const o = l.o, card = cardFor(l.p, l.platform, l.date), pcs = l.l.mode === 'size' ? Math.max(1, N(l.l.pieces)) : l.qty;
    const commission = l.gross * commissionPct(card, l.unitPrice, verticalOf(l.p)) / 100, closing = closingFee(card, l.unitPrice) * pcs, collection = card.codOnly && o.pay !== 'cod' ? 0 : l.gross * N(card.collection) / 100;
    const shipping = o.bulk || card.custom ? shipFee(card, l.p && l.p.weight) * Math.max(1, pcs) : parcelShip(o) * l.share;
    return { card, fg: feeGst(card), commission, closing, collection, shipping, fees: commission + closing + collection + shipping, tcs: l.taxable * N(card.tcs) / 100, tds: l.taxable * N(card.tds) / 100 };
  });
}
function lineFin(l) {
  return memoRec('fin', l, () => {
    const E = feesEst(l), p = l.p, act = actualFees(l.o), actual = act !== null; const fees = actual ? act * l.share : E.fees, gstOnFees = fees * E.fg;
    const pack = N(p && p.packagingCost) * (l.l.mode === 'size' ? 1 : l.qty), cost = sum(l.uses.length ? l.uses : (p ? [[l.productId, l.qty]] : []), ([pid, q]) => q * costAt(pid, l.bookDate));
    return { units: l.qty, gross: l.gross, taxable: l.taxable, outGST: l.gst, commission: actual ? 0 : E.commission, closing: actual ? 0 : E.closing, collection: actual ? 0 : E.collection, shipping: actual ? 0 : E.shipping, fees, gstOnFees, tcs: E.tcs, tds: E.tds, pack, cost, settlement: l.gross - fees - gstOnFees - E.tcs - E.tds, profit: l.taxable - fees - pack - cost, actual, card: E.card };
  });
}
/* marketplaces give back commission and collection, keep the forward shipping, and charge a return fee */
function returnFee(x) { const l = x.line, E = feesEst(l), rto = x.kind === 'rto', mkt = !isD2Ckey(l.platform); const refund = (E.commission + E.collection + (rto ? E.closing : 0) + (rto && mkt ? E.shipping : 0)) * x.f; return (rto ? N(E.card.rtoFee) : N(E.card.returnFee)) * (l.o.bulk ? x.qty : 1) - refund; }
/* undoing part of a line when goods come back */
function returnFin(x) {
  const l = x.line; if (!l || !l.shipped) return { units: 0, gross: 0, taxable: 0, outGST: 0, fees: 0, gstOnFees: 0, tcs: 0, tds: 0, pack: 0, cost: 0, settlement: 0, profit: 0 };
  const F = lineFin(l), E = feesEst(l), f = x.f; const fees = F.actual ? 0 : returnFee(x);   // once the marketplace has settled, its real fees already include the return
  const taxable = -l.taxable * f, gross = -l.gross * f, tcs = -E.tcs * f, tds = -E.tds * f, cost = (x.back || x.cond === 'pending') ? -F.cost * f : 0;   // damaged, wrong or missing goods stay a cost
  return { units: -x.qty, gross, taxable, outGST: -l.gst * f, fees, gstOnFees: fees * E.fg, tcs, tds, pack: 0, cost, settlement: gross - fees * (1 + E.fg) - tcs - tds, profit: taxable - fees - cost };
}
/* what the marketplace really paid, added up over all its statements */
const settleParts = o => Object.values((o.settle && o.settle.parts) || {}).filter(Boolean);
const payParts = o => settleParts(o).filter(p => p.k !== 'ship');   // k 'ship' is the courier's bill for the parcel: a cost, not a payment
const settledNet = o => r2(sum(payParts(o), p => p.net));
const isSettled = o => payParts(o).length > 0;
/* how much too little they paid: as judged when the file was matched, or against the fee card */
const paidShort = o => { const ps = payParts(o); if (!ps.length) return 0; const l = ps.filter(p => filled(p.sh)).sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1)[0]; if (l) return N(l.sh); const e = expectedNet(o), n = settledNet(o); return e - n > Math.max(2, Math.abs(e) * 0.01) ? r2(e - n) : 0; };
const returnsIn = oid => memo('retby', () => { const m = Object.create(null); for (const x of returnRows()) if (x.line) (m[x.line.orderId] = m[x.line.orderId] || []).push(x); return m; })[oid] || [];
function actualFees(o) {   // real fees for the whole order without GST, or null while we have to estimate
  return memoRec('act', o, () => {
    if (filled(o.actualFees)) return N(o.actualFees); const parts = payParts(o), ship = settleParts(o).filter(p => p.k === 'ship'), shipped = -sum(ship, p => p.net); const card = cardAt(PL(o.channel), o.date), fg = feeGst(card); const rets = returnsIn(o.id), est = k => sum(linesOf(o.id), l => feesEst(l)[k]);
    if (!parts.length) return ship.length ? est('commission') + est('closing') + est('collection') + shipped / (1 + fg) : null;   // the courier has billed, the money is still on its way
    /* a gateway or a courier's cash says nothing about shipping: take the courier's own bill, or the fee card until it comes */
    const own = parts.some(p => p.k === 'pay'), extra = own ? (ship.length ? shipped : est('shipping') * (1 + fg)) : 0;
    const lastPaid = parts.reduce((m, p) => (p.date || '') > m ? p.date : m, ''); if (rets.length && !parts.some(p => N(p.net) < 0) && rets.some(x => x.date > lastPaid)) return null;   // the refund has not been taken back yet
    if (parts.every(p => filled(p.fees)) && sum(parts, p => p.fees) > 0) return sum(parts, p => p.fees) / (1 + fg);
    const keptTax = sum(linesOf(o.id), l => l.taxable) - sum(rets, x => x.line.taxable * x.f), kept = sum(linesOf(o.id), l => l.gross) - sum(rets, x => x.line.gross * x.f); const inc = kept - keptTax * (N(card.tcs) + N(card.tds)) / 100 - settledNet(o) + extra; return inc >= -0.5 ? Math.max(0, inc) / (1 + fg) : null;
  });
}
/* bank money to expect for an order as it stands today, from the rate card */
const expectedNet = o => memoRec('exp', o, () => r2(sum(linesOf(o.id), l => { const E = feesEst(l); return l.gross - E.fees * (1 + E.fg) - E.tcs - E.tds; }) + sum(returnsIn(o.id), x => { const E = feesEst(x.line); return -x.line.gross * x.f - returnFee(x) * (1 + E.fg) + (E.tcs + E.tds) * x.f; })));

/* ---------- the flow: sales on the day they ship, returns on the day they come back ---------- */
const FLOW_KEYS = ['units', 'gross', 'taxable', 'outGST', 'fees', 'gstOnFees', 'tcs', 'tds', 'pack', 'cost', 'settlement', 'profit'];
function flow(r) {
  return memo('flow:' + r.join(':'), () => {
    const out = []; for (const l of orderLines()) if (l.shipped && inRange(l.bookDate, r)) out.push({ kind: 'sale', line: l, date: l.bookDate, productId: l.productId, brandId: l.brandId, platform: l.platform, state: l.shipState, customerId: l.customerId, f: lineFin(l) });
    for (const x of returnRows()) if (inRange(x.date, r) && x.line && x.line.shipped) out.push({ kind: 'return', line: x.line, ret: x, date: x.date, productId: x.productId, brandId: x.brandId, platform: x.platform, state: x.line.shipState, customerId: x.line.customerId, f: returnFin(x) });
    return out;
  });
}
const flowIn = r => memo('flowin:' + r.join(':') + ':' + ui.brand + ':' + (ui.viewAs || ''), () => flow(r).filter(e => scopeHas(e.brandId)));
const scopeHas = b => b ? brandScope().has(b) : brandAll() && !restricted();
function flowSum(es) {
  const t = Object.fromEntries(FLOW_KEYS.map(k => [k, 0])); let sold = 0, ret = 0, soldTax = 0, retTax = 0, soldGross = 0, retGross = 0; const orders = new Set();
  for (const e of es) { for (const k of FLOW_KEYS) t[k] += N(e.f[k]); if (e.kind === 'sale') { sold += e.f.units; soldTax += e.f.taxable; soldGross += e.f.gross; orders.add(e.line.orderId); } else { ret -= e.f.units; retTax -= e.f.taxable; retGross -= e.f.gross; } }
  return { ...t, sold, returned: ret, retUnits: ret, soldTaxable: soldTax, retTaxable: retTax, soldGross, retGross, orders: orders.size, entries: orders.size, cogs: t.cost, returnRate: ratio(ret, sold), margin: ratio(t.profit, t.taxable) };
}
function flowBy(es, key) { const g = groupBy(es, key); return Object.entries(g).map(([k, l]) => ({ k, ...flowSum(l) })); }

/* ---------- ads: campaigns (what the ad platform reports) or ad bills (what was paid). Never both ---------- */
function campShare(c, r) { const a = c.startDate || '2000-01-01', b = c.endDate || TODAY(); const lo = a > r[0] ? a : r[0], hi = b < r[1] ? b : r[1]; if (lo > hi) return 0; return clamp((daysBetween(lo, hi) + 1) / Math.max(1, daysBetween(a, b) + 1), 0, 1); }
const campBrand = c => c.brandId || '';
const campsIn = r => S.campaigns.filter(c => scopeHas(campBrand(c)) && campShare(c, r) > 0);
function campStats(list, r) { const s = { budget: 0, spend: 0, rev: 0, imp: 0, clk: 0, ord: 0 }; for (const c of list) { const f = r ? campShare(c, r) : 1; s.budget += N(c.budget) * f; s.spend += N(c.spend) * f; s.rev += N(c.revenue) * f; s.imp += N(c.impressions) * f; s.clk += N(c.clicks) * f; s.ord += N(c.orders) * f; } return { ...s, roas: ratio(s.rev, s.spend), acos: ratio(s.spend, s.rev), ctr: ratio(s.clk, s.imp), cpc: ratio(s.spend, s.clk) }; }
const isAdBill = e => e.category === 'Advertising';
function adsCost(r) {
  return memo('ads:' + r.join(':'), () => {
    const byB = src => src.reduce((m, [b, v]) => { m[b || ''] = (m[b || ''] || 0) + v; return m; }, {}); const bills = byB(S.expenses.filter(e => isAdBill(e) && inRange(e.date, r)).map(e => [e.brandId, expCost(e)])); const camps = byB(S.campaigns.map(c => [campBrand(c), N(c.spend) * campShare(c, r)]).filter(x => x[1]));
    const tot = o => sum(Object.values(o), v => v); const src = tot(bills) >= tot(camps) ? 'bills' : 'campaigns'; const by = src === 'bills' ? bills : camps; return { src, by, total: tot(by), bills: tot(bills), camps: tot(camps) };
  });
}

/* ---------- running costs ---------- */
/* an EMI is part interest (a cost) and part loan repayment (not a cost) */
const expCost = e => Math.max(0, N(e.amount) - N(e.principal)) + (e.itc === false ? N(e.gst) : 0);   // GST that can't be claimed back is a cost too
const isSalaryExp = e => e.category === 'Salaries & wages';
function payrollCost(r) {   // months that have payslips use them; salary expenses typed by hand are then left out so nothing counts twice
  return memo('paycost:' + r.join(':'), () => { const by = {}; for (const p of S.payroll) { const d = lastDay(p.month); const dd = d > TODAY() && p.month === monthKey() ? TODAY() : d; if (inRange(dd, r)) by[p.month] = (by[p.month] || 0) + N(p.ctc) + N(p.incentives) - N(p.reimbursed); } return { months: new Set(Object.keys(by)), total: sum(Object.values(by), v => v) }; });
}
function expensesIn(r, all = false) { return S.expenses.filter(e => inRange(e.date, r) && (all || scopeHas(e.brandId || '') || (!e.brandId && brandAll()))); }
function overheads(r) {   // costs by brand ('' = shared) without ads
  return memo('over:' + r.join(':'), () => {
    const by = {}; const cats = {}; const pay = payrollCost(r); let skipped = 0; const payMonths = new Set(S.payroll.map(p => p.month)); const add = (b, c, v) => { by[b] = (by[b] || 0) + v; (cats[b] = cats[b] || {})[c] = (cats[b][c] || 0) + v; };
    for (const e of S.expenses) { if (!inRange(e.date, r) || isAdBill(e)) continue; if (isSalaryExp(e) && payMonths.has(monthKey(e.date))) { skipped += expCost(e); continue; } add(e.brandId || '', e.category || 'Other', expCost(e)); }
    if (pay.total) add('', 'Salaries (from payroll)', pay.total); return { by, cats, skipped, payroll: pay.total };
  });
}
const dispGain = (a, r) => a.status === 'disposed' && a.disposedOn && inRange(a.disposedOn, r) ? N(a.disposalValue) - (N(a.cost) - accDep(a, a.disposedOn)) : 0;
/* stock that was lost, broken, given away or missing at a count */
function stockLoss(r) {
  return memo('sloss:' + r.join(':'), () => { const by = {}; const add = (b, v) => { by[b || ''] = (by[b || ''] || 0) + v; }; for (const m of S.moves) { if (!inRange(m.date, r)) continue; const p = prodOf(m.productId); if (!p) continue; const c = costAt(m.productId, m.date); const q = N(m.qty); if (LOSS_TYPES[m.type] || m.type === 'count' || m.type === 'repair_back') add(p.brandId, -q * c); } return by; });   // found or repaired stock reduces the loss
}
const recoveriesBy = r => memo('recov:' + r.join(':'), () => { const by = {}; for (const x of S.returns) { if (!N(x.recovered) || !inRange(x.recoveredOn || x.date, r)) continue; const b = (prodOf(x.productId) || {}).brandId || x.brandId || ''; by[b] = (by[b] || 0) + N(x.recovered); } for (const c of S.cases) if (N(c.recovered) && inRange(c.closedOn || c.date, r)) by[c.brandId || ''] = (by[c.brandId || ''] || 0) + N(c.recovered); for (const x of S.recons) if (N(x.credits) && inRange(x.to || x.date, r)) by[''] = (by[''] || 0) + N(x.credits); return by; });   // credits in a payment file that belong to no order

/* ---------- profit per brand; shared costs split by each brand's share of sales ---------- */
function brandBook(r) {
  return memo('book:' + r.join(':'), () => {
    const F = flow(r); const g = groupBy(F, e => e.brandId || ''); const ads = adsCost(r), ov = overheads(r), loss = stockLoss(r), rec = recoveriesBy(r); const dep = {}, gain = {}; for (const a of S.assets) { const d = depIn(a, r); const b = a.brandId || ''; if (d) dep[b] = (dep[b] || 0) + d; const x = dispGain(a, r); if (x) gain[b] = (gain[b] || 0) + x; }
    const ids = [...new Set([...S.brands.map(b => b.id), ...[g, ads.by, ov.by, loss, rec, dep, gain].flatMap(o => Object.keys(o))].filter(Boolean))]; const base = Object.fromEntries(ids.map(b => [b, Math.max(0, flowSum(g[b] || []).taxable)])); const tot = sum(Object.values(base), v => v);
    const sharedAds = N(ads.by['']), sharedOv = N(ov.by['']), sharedDep = N(dep['']) - N(gain['']) ; const shared = sharedOv + sharedDep, rows = {};
    for (const b of ids) { const s = flowSum(g[b] || []); const sh = tot ? base[b] / tot : 0; const row = { b, ...s, ads: N(ads.by[b]) + sharedAds * sh, own: N(ov.by[b]), dep: N(dep[b]) - N(gain[b]), loss: N(loss[b]), rec: N(rec[b]), shared: shared * sh, share: sh }; row.net = row.profit + row.rec - row.loss - row.ads - row.own - row.dep - row.shared; row.netMargin = ratio(row.net, row.taxable); rows[b] = row; }
    const rest = flowSum(g[''] || []); const un = { ...rest, ads: tot ? 0 : sharedAds, own: 0, dep: 0, loss: N(loss['']), rec: N(rec['']), shared: tot ? 0 : shared }; un.net = un.profit + un.rec - un.loss - un.ads - un.shared; return { rows, unassigned: un, adsSrc: ads.src, shared, sharedAds };
  });
}
function pnl(r) {
  return memo('pnl:' + r.join(':') + ':' + ui.brand + ':' + (ui.viewAs || ''), () => {
    const B = brandBook(r), all = brandAll() && !restricted(); const rows = Object.values(B.rows).filter(x => brandScope().has(x.b) || (all && !brandOf(x.b))); if (all) rows.push(B.unassigned); const T = k => sum(rows, x => x[k]); const f = flowSum(flowIn(r)); const ov = overheads(r);
    const cats = {}; for (const b in ov.cats) { const take = b ? (brandScope().has(b) ? 1 : 0) : (all ? 1 : sum(rows, x => N(x.share))); if (!take) continue; for (const c in ov.cats[b]) cats[c] = (cats[c] || 0) + ov.cats[b][c] * take; }
    const gain = all ? sum(S.assets, a => dispGain(a, r)) : sum(S.assets.filter(a => a.brandId && brandScope().has(a.brandId)), a => dispGain(a, r)); const depOnly = all ? sum(S.assets, a => depIn(a, r)) : sum(S.assets.filter(a => a.brandId && brandScope().has(a.brandId)), a => depIn(a, r)) + sum(S.assets.filter(a => !a.brandId), a => depIn(a, r) - dispGain(a, r)) * sum(rows, x => N(x.share));
    const contribution = T('profit'), recoveries = T('rec'), losses = T('loss'), ads = T('ads'), running = sum(Object.values(cats), v => v), dep = depOnly, net = contribution + recoveries - losses - ads - running - dep + gain;
    return { ...f, contribution, recoveries, losses, ads, adsSrc: B.adsSrc, cats, expenses: running, dep, gain, net, netMargin: ratio(net, f.taxable), skippedSalaries: ov.skipped, payroll: all ? ov.payroll : 0 };
  });
}
const deltaOf = (a, b) => (b ? (a - b) / Math.abs(b) : (a ? null : 0));
/* the same for money that can fall below zero: a percentage of a loss says nothing, so show where it came from */
const changeOf = (a, b) => (b < 0 || (a < 0 && b > 0)) ? { up: a > b, same: Math.abs(a - b) < 0.5, was: b } : deltaOf(a, b);

/* ---------- open orders (not in profit yet) ---------- */
function openOrders() { return memo('openo:' + ui.brand + ':' + (ui.viewAs || ''), () => S.orders.filter(o => OPEN_ST.includes(o.status) && orderInScope(o))); }
const orderInScope = o => { const ls = o.lines || []; return !ls.length ? brandAll() : ls.some(l => scopeHas((prodOf(l.productId) || {}).brandId)); };
function ordersPlaced(r) { return memo('placed:' + r.join(':') + ':' + ui.brand + ':' + (ui.viewAs || ''), () => { const ls = orderLines().filter(l => l.status !== 'cancelled' && inRange(l.date, r) && scopeHas(l.brandId)); return { orders: new Set(ls.map(l => l.orderId)).size, units: sum(ls, l => l.qty), gross: sum(ls, l => l.gross), taxable: sum(ls, l => l.taxable) }; }); }
const slaDays = key => N(PL(key).slaDays) || 2;
const shipByOf = o => o.dueDate || o.shipBy || addDays(o.date, slaDays(o.channel));
const isLateOrder = o => OPEN_ST.includes(o.status) && shipByOf(o) < TODAY();

/* ---------- stock: on the shelf, promised to orders, free to sell ---------- */
const LOC_STOCK_DEFAULT = new Set(['own', 'shop', 'factory', 'service', 'fba', 'fbf', '3pl', 'maker']);
const holdsStock = w => !!w && (w.holdsStock !== undefined && w.holdsStock !== null ? !!w.holdsStock : LOC_STOCK_DEFAULT.has(w.type));
const locsActive = () => S.warehouses.filter(w => w.active !== false);
const stockLocs = () => locsActive().filter(holdsStock);
const defaultWh = () => memo('defwh', () => stockLocs().find(w => w.isDefault) || stockLocs()[0] || null);
const whOfRec = r => (r && r.warehouseId) || (defaultWh() || {}).id || '';
function stockBook() {
  return memo('stock', () => {
    const m = Object.create(null); const P = byId('products'); const at = (pid, wh) => { const a = m[pid] || (m[pid] = { shelf: 0, dmg: 0, held: 0, back: 0, by: {} }); const w = a.by[wh] || (a.by[wh] = { shelf: 0, dmg: 0, held: 0 }); return [a, w]; };
    const add = (pid, wh, k, q) => { if (!P[pid] || !q) return; const [a, w] = at(pid, wh || ''); a[k] += q; w[k] += q; };
    for (const p of S.products) add(p.id, p.openingWh || whOfRec(null), 'shelf', N(p.openingStock));
    for (const x of S.moves) { const wh = whOfRec(x); add(x.productId, wh, 'shelf', N(x.qty)); if (DMG_TYPES[x.type]) add(x.productId, wh, 'dmg', DMG_TYPES[x.type] * Math.abs(N(x.entered ?? x.qty))); }
    for (const l of orderLines()) { const out = l.shipped, held = OPEN_ST.includes(l.status); if (!out && !held) continue; for (const [pid, q] of l.uses) add(pid, l.warehouseId, out ? 'shelf' : 'held', out ? -q : q); }
    for (const x of returnRows()) { if (x.line && !x.line.shipped) continue; for (const [pid, q] of x.uses) { if (x.back) add(pid, x.wh, 'shelf', q); else if (x.dmg) add(pid, x.wh, 'dmg', q); else if (x.cond === 'pending' && P[pid]) at(pid, x.wh || '')[0].back += q; } }
    for (const j of S.jobs) if (['making', 'qc', 'planned'].includes(j.status) && !j.taken) for (const x of (j.materials || [])) add(x.productId, whOfRec(j), 'held', N(x.qty));
    for (const pid in m) { const a = m[pid]; for (const k of ['shelf', 'dmg', 'held', 'back']) a[k] = r2(a[k]); a.free = r2(a.shelf - a.held); for (const w in a.by) { const b = a.by[w]; b.shelf = r2(b.shelf); b.dmg = r2(b.dmg); b.held = r2(b.held); b.free = r2(b.shelf - b.held); } } return m;
  });
}
const SB0 = { shelf: 0, dmg: 0, held: 0, back: 0, free: 0, by: {} };
/* what other shops may sell: stock in a marketplace's own warehouse, with a maker or in repair cannot be sent from here */
const AWAY_PLACES = new Set(['fba', 'fbf', 'maker', 'service']);
function freeHere(p) { const ok = w => !AWAY_PLACES.has((byId('warehouses')[w] || {}).type); if (isKit(p)) { const ws = stockLocs(); return ws.length ? sum(ws.filter(w => ok(w.id)), w => kitCan(p, 'free', w.id)) : stockOf(p.id).free; } const b = stockOf(p.id).by || {}; return r2(sum(Object.keys(b).filter(ok), w => N(b[w].free))); }
/* how many complete sets the parts on the shelf can make */
const kitCan = (p, k = 'free', wh) => { let n = Infinity; for (const x of kitOf(p)) { const s = stockBook()[x.productId] || SB0; const v = wh ? (s.by[wh] || SB0)[k] : s[k]; n = Math.min(n, Math.floor(N(v) / N(x.qty) + 1e-9)); } return Number.isFinite(n) ? Math.max(0, n) : 0; };
function stockOf(pid) { const p = prodOf(pid); if (isKit(p)) { const n = kitCan(p, 'free'); return { ...SB0, shelf: kitCan(p, 'shelf'), free: n, kit: true }; } return stockBook()[pid] || SB0; }
const stockMap = () => memo('stockmap', () => { const o = Object.create(null); for (const p of S.products) o[p.id] = stockOf(p.id).free; return o; });
const damagedMap = () => memo('dmgmap', () => { const o = Object.create(null); for (const p of S.products) o[p.id] = stockOf(p.id).dmg; return o; });
const shelfIn = (pid, wh) => N(((stockOf(pid).by || {})[wh || whOfRec(null)] || {}).shelf);
const freeIn = (pid, wh) => { const p = prodOf(pid); return isKit(p) ? kitCan(p, 'free', wh || whOfRec(null)) : N(((stockOf(pid).by || {})[wh || whOfRec(null)] || {}).free); };
const stockInWh = shelfIn;
const incomingMap = () => memo('incoming', () => { const m = Object.create(null); for (const po of S.pos) if (['ordered', 'partial'].includes(po.status)) for (const l of (po.lines || [])) { const p = prodOf(l.productId); if (!p) continue; m[l.productId] = (m[l.productId] || 0) + Math.max(0, toStock(p, N(l.qty) - N(l.received))); } for (const j of S.jobs) if (['planned', 'making', 'qc'].includes(j.status)) m[j.productId] = (m[j.productId] || 0) + N(j.qty); return m; });
/* pieces used a day: orders taken in the last 30 days, sets counted as their parts. A young product divides by its own age */
const velocity = () => memo('velo', () => { const from = addDays(TODAY(), -29); const m = Object.create(null); for (const l of orderLines()) { if (l.status === 'cancelled' || l.date < from) continue; for (const [pid, q] of (l.uses.length ? l.uses : [[l.productId, l.qty]])) m[pid] = (m[pid] || 0) + q; } const first = Object.create(null); for (const l of orderLines()) for (const [pid] of l.uses) if (!first[pid] || l.date < first[pid]) first[pid] = l.date; const o = Object.create(null); for (const pid in m) o[pid] = { sold: r2(m[pid]), day: m[pid] / clamp(daysBetween(first[pid] || from, TODAY()) + 1, 7, 30) }; return o; });
function stockState(p) {
  return memoRec('sst', p, () => { const s = stockOf(p.id), v = velocity()[p.id] || { sold: 0, day: 0 }, ord = N(incomingMap()[p.id]), rl = N(p.reorderLevel ?? 5); const cover = v.day > 0 ? Math.max(0, s.free) / v.day : (s.free > 0 ? Infinity : 0); const lead = leadDaysOf(p); const track = !(p.madeToOrder && !s.shelf && !N(p.openingStock));
    const st = !track ? 'mto' : s.free < 0 ? 'short' : s.free <= 0 ? 'out' : (s.free <= rl || (v.day > 0 && cover < lead)) ? 'low' : (v.sold === 0 && s.free > 0 && String(p.createdAt || '').slice(0, 10) < addDays(TODAY(), -30)) ? 'idle' : 'ok'; return { ...s, on: s.free, ord, v: v.sold, day: v.day, rl, cover, lead, st, u: stockUnit(p) }; });
}
const STOCK_PILL = { ok: ['Good', 't-good'], low: ['Running low', 't-warn'], out: ['Out of stock', 't-bad'], short: ['Oversold', 't-bad'], idle: ['Not selling', 't-neu'], mto: ['Made to order', 't-acc'] };
const leadDaysOf = p => { const s = supOf(p.supplierId); return recipeOf(p).length ? Math.max(1, N(p.leadDays) || 3) : Math.max(1, N(s && s.leadTime) || N(p.leadDays) || 10); };
/* what to buy: enough for the supplier's delivery time plus `cover` days, less what we have and what is coming */
function buyPlan(cover = 30) {
  return memo('plan:' + cover + ':' + ui.brand + ':' + (ui.viewAs || ''), () => {
    const need = Object.create(null); const add = (pid, q) => { need[pid] = (need[pid] || 0) + q; }; const rows = [];
    for (const p of S.products) { if ((p.status || 'active') !== 'active' || isKit(p)) continue; const s = stockState(p); if (s.st === 'mto') continue; const want = s.day * (s.lead + cover); const target = Math.max(want, s.rl * 2); const have = s.free + s.ord; const trigger = s.free + s.ord <= Math.max(s.rl, s.day * s.lead); if (!trigger || target - have <= 0) continue; const rc = recipeOf(p); if (rc.length) for (const x of rc) add(x.productId, (target - have) * N(x.qty)); rows.push({ p, s, q: target - have, make: rc.length > 0 }); }
    for (const pid in need) { if (rows.some(x => x.p.id === pid)) { const x = rows.find(y => y.p.id === pid); x.q += need[pid]; continue; } const p = prodOf(pid); if (!p) continue; const s = stockState(p); const gap = need[pid] - s.free - s.ord; if (gap > 0) rows.push({ p, s, q: gap, make: recipeOf(p).length > 0, forMake: true }); }
    return rows.filter(x => scopeHas(x.p.brandId)).map(x => { const f = buyFactor(x.p); const buy = x.make ? Math.ceil(x.q) : Math.ceil(x.q / f - 1e-9); const cost = costNow(x.p.id) * buy * (x.make ? 1 : f); return { ...x, buy, unit: x.make ? stockUnit(x.p) : buyUnit(x.p), cost, days: x.s.day > 0 ? Math.max(0, x.s.free) / x.s.day : null }; }).sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9));
  });
}

/* ---------- assets & wear ---------- */
const assetCat = k => ASSET_CATS.find(c => c[0] === k) || ASSET_CATS[ASSET_CATS.length - 1];
function accDep(a, at) {
  const cost = N(a.cost), salv = Math.min(N(a.salvage), cost); if (!a.purchaseDate || at < a.purchaseDate) return 0;
  const end = (a.status === 'disposed' && a.disposedOn && a.disposedOn < at) ? a.disposedOn : at; const yrs = (daysBetween(a.purchaseDate, end) + 1) / 365;
  if (a.method === 'slm') { const life = N(a.life) || 5; return Math.min(cost - salv, (cost - salv) / life * yrs); }
  const r = clamp(N(a.rate), 0, 100) / 100; return cost - Math.max(salv, cost * Math.pow(1 - r, yrs));
}
const bookValue = (a, at = TODAY()) => (a.status === 'disposed' && a.disposedOn && a.disposedOn <= at) ? 0 : N(a.cost) - accDep(a, at);
const depIn = (a, r) => Math.max(0, accDep(a, r[1] > TODAY() ? TODAY() : r[1]) - accDep(a, addDays(r[0], -1)));

/* ---------- repeating bills ---------- */
const freqOf = k => FREQ.find(f => f[0] === k) || FREQ[0];
function dueDates(r, from, to, cap = 60) {
  const out = []; if (!r.startDate) return out; const end = r.endDate && r.endDate < to ? r.endDate : to;
  if (r.frequency === 'weekly') { let d = r.startDate; if (d < from) d = addDays(d, Math.floor(daysBetween(d, from) / 7) * 7); while (d <= end && out.length < cap) { if (d >= from) out.push(d); d = addDays(d, 7); } return out; }
  const step = freqOf(r.frequency)[2]; const s = parseD(r.startDate); const day = clamp(N(r.day) || s.getDate(), 1, 31);
  for (let i = 0; i < 900 && out.length < cap; i++) { const y = s.getFullYear(), m = s.getMonth() + i * step; const last = new Date(y, m + 1, 0).getDate(); const d = ymd(new Date(y, m, Math.min(day, last))); if (d > end) break; if (d >= from && d >= r.startDate) out.push(d); }
  return out;
}
const monthlyEquiv = r => { const f = freqOf(r.frequency); return f[2] ? N(r.amount) / f[2] : N(r.amount) * 52 / 12; };
const nextDue = r => { const after = r.postedThrough ? addDays(r.postedThrough, 1) : r.startDate; return dueDates(r, after || TODAY(), addDays(TODAY(), 800), 1)[0] || null; };
const pendingDates = r => r.active === false ? [] : dueDates(r, r.postedThrough ? addDays(r.postedThrough, 1) : r.startDate, TODAY(), 24);
const overdueDates = r => pendingDates(r).filter(d => d < TODAY());
const dueTodayDates = r => pendingDates(r).filter(d => d === TODAY());

/* ---------- suppliers: what we owe ---------- */
const poValue = po => sum((po.lines || []).map((l, i) => [l, i]), ([l, i]) => N(l.qty) * N(poLineCost(po, i)));
const poGstRate = l => N(l.gst ?? (prodOf(l.productId) ? gstOf(prodOf(l.productId), costNow(l.productId) * 1.05) : 18));
const poGST = po => sum((po.lines || []).map((l, i) => [l, i]), ([l, i]) => N(l.qty) * N(poLineCost(po, i)) * poGstRate(l) / 100);
const poReceivedPct = po => { const q = sum(po.lines || [], l => l.qty); return q ? clamp(sum(po.lines || [], l => l.received) / q, 0, 1) : 0; };
const poGoodValue = po => sum((po.lines || []).map((l, i) => [l, i]), ([l, i]) => Math.max(0, N(l.received) - N(l.rejected)) * N(poLineCost(po, i)) * (1 + poGstRate(l) / 100));
function vendorLedger(id) {   // bills, plus goods received that nobody has billed yet, less what was paid
  return memo('vl:' + id, () => { const bills = S.bills.filter(b => b.supplierId === id); const billed = sum(bills, b => N(b.amount) + N(b.gst)); const paid = sum(S.vendorpay.filter(v => v.supplierId === id), v => v.amount); const billedPo = new Set(bills.map(b => b.poId).filter(Boolean)); const unbilled = sum(S.pos.filter(p => p.supplierId === id && !billedPo.has(p.id)), poGoodValue); const sentBack = sum(S.moves.filter(m => m.type === 'supplier_return' && m.supplierId === id), m => Math.abs(N(m.qty)) * costAt(m.productId, m.date) * (1 + gstExcl((prodOf(m.productId) || {}).gstRule, (prodOf(m.productId) || {}).gstRate, costAt(m.productId, m.date)) / 100)); const owed = r2(billed + unbilled - sentBack - paid); return { billed, unbilled, sentBack, paid, owed, advance: owed < 0 ? -owed : 0 }; });
}
/* a payment to a supplier clears the bill it names; the rest clears the oldest bills first */
function billPaid() {
  return memo('billpaid', () => { const m = Object.create(null); const pool = {}; for (const v of S.vendorpay) { if (v.billId && byId('bills')[v.billId]) m[v.billId] = (m[v.billId] || 0) + N(v.amount); else pool[v.supplierId] = (pool[v.supplierId] || 0) + N(v.amount); } for (const b of S.bills.slice().sort((a, c) => (a.date || '') < (c.date || '') ? -1 : 1)) { const tot = N(b.amount) + N(b.gst); const left = Math.max(0, tot - (m[b.id] || 0)); const t = Math.min(left, N(pool[b.supplierId])); if (t > 0) { m[b.id] = (m[b.id] || 0) + t; pool[b.supplierId] -= t; } } return m; });
}
const billDue = b => Math.max(0, r2(N(b.amount) + N(b.gst) - N(billPaid()[b.id])));

/* ---------- bank & cash ---------- */
function ledgerRows() {   // every rupee that moved through an account we track
  return memo('ledger', () => {
    const out = []; const push = (date, acct, amt, lbl, sub, act, kind, k, x) => { if (acct && date) out.push({ date, acct, amt: r2(amt), lbl, sub: sub || '', act, kind, k, ...(x || {}) }); };   // k: its own name, so a bank line can point at it
    for (const t of S.acctx) { if (t.type === 'transfer') { push(t.date, t.accountId, -N(t.amount), 'Transfer out', (acctOf(t.toAccountId) || {}).name, 'open:acctx:' + t.id, 'transfer', `acctx:${t.id}:${t.accountId}`, { ref: t.ref, who: t.note }); push(t.date, t.toAccountId, N(t.amount), 'Transfer in', (acctOf(t.accountId) || {}).name, 'open:acctx:' + t.id, 'transfer', `acctx:${t.id}:${t.toAccountId}`, { ref: t.ref, who: t.note }); } else push(t.date, t.accountId, (t.type === 'in' ? 1 : -1) * N(t.amount), t.note || t.category || (t.type === 'in' ? 'Money in' : 'Money out'), t.category, 'open:acctx:' + t.id, t.type, `acctx:${t.id}:${t.accountId}`, { ref: t.ref, who: t.note }); }
    for (const p of S.payouts) push(p.date, p.accountId, N(p.amount), 'Payout from ' + PL(p.platform).name, p.ref, 'open:payout:' + p.id, 'payout', 'payouts:' + p.id, { ref: p.ref, plat: p.platform });
    for (const e of S.expenses) push(e.paidOn || e.date, e.accountId, -(N(e.amount) + N(e.gst)), e.category || 'Expense', e.vendor || e.note, 'open:expense:' + e.id, 'expense', 'expenses:' + e.id, { ref: e.ref, who: [e.vendor, e.note].filter(Boolean).join(' ') });
    for (const o of S.orders) for (const p of (o.payments || [])) push(p.date, p.accountId, N(p.amount), 'Order ' + (o.no || ''), p.ref || p.mode, 'open:order:' + o.id, 'order', `orders:${o.id}:${p.id || p.date + N(p.amount)}`, { ref: p.ref, who: o.customerName });
    for (const r of S.returns) if (N(r.refund)) push(r.refundOn || r.date, r.refundAcct, -N(r.refund), 'Refund ' + (r.orderNo || ''), '', 'open:return:' + r.id, 'refund', 'returns:' + r.id, { who: r.orderNo });
    for (const v of S.vendorpay) push(v.date, v.accountId, -N(v.amount), 'Paid ' + ((supOf(v.supplierId) || {}).name || 'supplier'), v.ref, 'open:vendorpay:' + v.id, 'supplier', 'vendorpay:' + v.id, { ref: v.ref, who: (supOf(v.supplierId) || {}).name });
    for (const p of S.payroll) if (p.paidOn) push(p.paidOn, p.accountId, -N(p.net), 'Salary ' + ((empOf(p.employeeId) || {}).name || ''), monthLabel(p.month), 'go:payroll', 'salary', 'payroll:' + p.id, { who: (empOf(p.employeeId) || {}).name });
    for (const a of S.assets) { if (a.accountId) push(a.purchaseDate, a.accountId, -(N(a.cost) + N(a.gst)), 'Bought ' + a.name, a.tag, 'open:asset:' + a.id, 'asset', 'assets:' + a.id, { ref: a.invoice, who: a.vendor }); if (a.status === 'disposed' && N(a.disposalValue) && a.disposalAcct) push(a.disposedOn, a.disposalAcct, N(a.disposalValue), 'Sold ' + a.name, a.tag, 'open:asset:' + a.id, 'asset', 'assets:' + a.id + ':sold', { who: a.name }); }
    return out;
  });
}
function acctBalances(upTo = '9999-12-31') {
  return memo('acctbal:' + upTo, () => { const m = {}, from = {}; for (const a of S.accounts) { m[a.id] = (!a.openingDate || a.openingDate <= upTo) ? N(a.openingBalance) : 0; from[a.id] = a.openingDate || '0000'; } for (const t of ledgerRows()) if (t.acct in m && t.date <= upTo && t.date >= from[t.acct]) m[t.acct] += t.amt; for (const k in m) m[k] = r2(m[k]); return m; });   // entries dated before the starting balance are already inside it
}

/* ---------- what each marketplace owes us ---------- */
function platformDues() {
  return memo('dues:' + ui.brand + ':' + (ui.viewAs || ''), () => {
    const out = {}; const T = TODAY(); const at = k => out[k] || (out[k] = { k, way: 0, wayN: 0, soon: 0, soonN: 0, due: 0, dueN: 0, paid: 0, settled: 0, received: 0, short: 0, shortN: 0, opening: brandAll() ? N(PL(k).openingBalance) : 0 });
    for (const o of S.orders) { if (isCredit(o.channel)) continue; if (!SHIPPED_ST.includes(o.status) || !orderInScope(o)) continue; const x = at(o.channel); if (isSettled(o)) { x.settled += settledNet(o); const s = paidShort(o); if (s) { x.short += s; x.shortN++; } continue; } const e = expectedNet(o); if (o.status === 'transit') { x.way += e; x.wayN++; } else { const d = addDays(o.deliveredOn || addDays(o.shippedOn || o.date, 5), N(PL(o.channel).payDays) || 7); if (d <= T) { x.due += e; x.dueN++; } else { x.soon += e; x.soonN++; } } }
    if (brandAll()) for (const p of S.payouts) at(p.platform).received += N(p.amount); if (brandAll()) for (const p of platforms()) if (N(p.openingBalance)) at(p.key); return Object.values(out);
  });
}

/* ---------- GST ---------- */
const homeState = wh => { const w = wh && whOf(wh); return (w && w.gstin && w.state) || company().state || 'Tamil Nadu'; };
/* one row per sale or credit note, with the place of supply */
function gstRows(r) {
  return memo('gst:' + r.join(':') + ':' + ui.brand + ':' + (ui.viewAs || ''), () => flowIn(r).map(e => { const l = e.line, st = l.shipCountry && l.shipCountry !== 'India' ? 'Outside India' : (l.shipState || homeState(l.warehouseId)); const from = homeState(l.warehouseId); const inter = st !== from; const tax = e.f.outGST; return { e, credit: e.kind === 'return', date: e.date, orderId: l.orderId, no: l.orderRef, platform: e.platform, rate: l.g, hsn: (l.p && l.p.hsn) || '', p: l.p, unit: stockUnit(l.p), units: e.f.units, taxable: e.f.taxable, gst: tax, igst: inter ? tax : 0, cgst: inter ? 0 : tax / 2, sgst: inter ? 0 : tax / 2, state: st, from, inter, guess: !l.shipState && l.shipCountry === 'India', gstin: (l.o.buyerGstin || '').toUpperCase(), name: l.customerName, total: e.f.gross }; }));
}
function gstSummary(r) {
  return memo('gsts:' + r.join(':') + ':' + ui.brand + ':' + (ui.viewAs || ''), () => {
    const G = gstRows(r); const T = (k, f = () => true) => sum(G.filter(f), x => x[k]); const f = flowSum(flowIn(r)); const itcFees = f.gstOnFees, itcExp = sum(expensesIn(r).filter(e => e.itc !== false), e => e.gst), itcBills = sum(S.bills.filter(b => inRange(b.date, r) && (brandAll() || scopeHas((supOf(b.supplierId) || {}).brandId))), b => b.gst), itcAssets = sum(S.assets.filter(a => inRange(a.purchaseDate, r) && scopeHas(a.brandId || '')), a => a.gst);
    const out = T('gst'), itc = itcFees + itcExp + itcBills + itcAssets; const net = out - itc; return { sales: T('gst', x => !x.credit), credits: -T('gst', x => x.credit), out, igst: T('igst'), cgst: T('cgst'), sgst: T('sgst'), taxable: T('taxable'), itcFees, itcExp, itcBills, itcAssets, itc, net, payable: Math.max(0, net), carry: Math.max(0, -net), tcs: f.tcs, tds: f.tds, cash: Math.max(0, net - f.tcs), guesses: new Set(G.filter(x => x.guess).map(x => x.orderId)).size, noHsn: new Set(G.filter(x => !x.hsn && x.p).map(x => x.p.id)).size };
  });
}
/* the last 2 digits add up in a set way: catches a mistyped GSTIN */
function gstinOK(g) { g = String(g || '').trim().toUpperCase(); if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false; const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let s = 0; for (let i = 0; i < 14; i++) { const v = A.indexOf(g[i]) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; } return A[(36 - s % 36) % 36] === g[14]; }
const stateOfGstin = g => { const c = String(g || '').slice(0, 2); return Object.keys(STATE_CODE).find(s => STATE_CODE[s] === c) || ''; };
function normState(s) { s = String(s || '').trim(); if (!s) return ''; const l = s.toLowerCase().replace(/[-_.]/g, ' ').replace(/\s+/g, ' '); if (STATE_ALIAS[l]) return STATE_ALIAS[l]; const hit = STATES.find(x => x.toLowerCase() === l || x.toLowerCase().replace(/&/g, 'and') === l || x.toLowerCase().replace(/\s/g, '') === l.replace(/\s/g, '')); if (hit) return hit; const c = s.toUpperCase(); const iso = { TN: 'Tamil Nadu', KA: 'Karnataka', KL: 'Kerala', AP: 'Andhra Pradesh', TS: 'Telangana', TG: 'Telangana', MH: 'Maharashtra', DL: 'Delhi', GJ: 'Gujarat', RJ: 'Rajasthan', UP: 'Uttar Pradesh', WB: 'West Bengal', MP: 'Madhya Pradesh', PB: 'Punjab', HR: 'Haryana', BR: 'Bihar', OR: 'Odisha', OD: 'Odisha', AS: 'Assam', JH: 'Jharkhand', CG: 'Chhattisgarh', UK: 'Uttarakhand', HP: 'Himachal Pradesh', JK: 'Jammu & Kashmir', GA: 'Goa', PY: 'Puducherry', CH: 'Chandigarh', CT: 'Chhattisgarh', AR: 'Arunachal Pradesh', MN: 'Manipur', ML: 'Meghalaya', MZ: 'Mizoram', NL: 'Nagaland', SK: 'Sikkim', TR: 'Tripura', LA: 'Ladakh', AN: 'Andaman & Nicobar', LD: 'Lakshadweep', DN: 'Dadra & Nagar Haveli and Daman & Diu', DD: 'Dadra & Nagar Haveli and Daman & Diu' }; return iso[c] || ''; }

/* ---------- people: attendance ---------- */
const isHoliday = d => hrSettings().holidays.some(h => h.date === d);
const isWeekOff = d => (hrSettings().weekOff || []).includes(parseD(d).getDay());
const workingDays = k => { let n = 0; for (let i = 1; i <= daysInMonth(k); i++) { const d = k + '-' + pad(i); if (!isWeekOff(d) && !isHoliday(d)) n++; } return n; };
const attIdx = () => memo('attidx', () => { const m = Object.create(null); for (const a of S.attendance) m[a.employeeId + ':' + a.date] = a; return m; });
function attFor(empId, k) { return S.attendance.filter(a => a.employeeId === empId && String(a.date || '').startsWith(k)); }
const hmMin = t => { const [h, m] = String(t || '').split(':').map(Number); return N(h) * 60 + N(m); };
/* a shift that ends after midnight still counts */
function minsBetween(a, b) { if (!a || !b) return 0; const d = hmMin(b) - hmMin(a); return d >= 0 ? d : d + 1440; }
const workedMins = a => !a ? 0 : (a.shifts && a.shifts.length) ? sum(a.shifts, s => s.out ? minsBetween(s.in, s.out) : 0) : (a.in && a.out ? minsBetween(a.in, a.out) : 0);
const stillIn = a => !!a && ((a.shifts && a.shifts.length) ? !a.shifts[a.shifts.length - 1].out : !!a.in && !a.out);
function attStatus(a) { if (a.status && a.status !== 'present') return a.status; if (!a.in) return a.status || 'absent'; if (!stillIn(a) && workedMins(a) / 60 < N(hrSettings().halfDayUnder)) return 'half'; return 'present'; }
function isLate(a) { const h = hrSettings(); if (!a.in || (a.status && !['present', 'half'].includes(a.status))) return false; return hmMin(a.in) - hmMin(h.dayStart) > N(h.lateAfter); }
const leaveOn = (eid, d) => S.leaves.find(l => l.employeeId === eid && l.status === 'approved' && l.from <= d && (l.to || l.from) >= d);
function monthRegister(empId, k) {
  return memo('reg:' + empId + ':' + k, () => {
    const e = empOf(empId) || {}, h = hrSettings(), T = TODAY(); let present = 0, half = 0, leave = 0, unpaid = 0, absent = 0, late = 0, offs = 0, hol = 0, days = 0, soFar = 0; const dim = daysInMonth(k);
    for (let i = 1; i <= dim; i++) {
      const d = k + '-' + pad(i); if ((e.joinDate && d < e.joinDate) || (e.exitDate && d > e.exitDate)) continue; days++; const a = attIdx()[empId + ':' + d];
      if (a && (a.in || (a.status && a.status !== 'present'))) { const st = attStatus(a); if (isLate(a)) late++; if (st === 'present' || st === 'wfh') { present++; soFar++; continue; } if (st === 'half') { half++; soFar += 0.5; continue; } if (st === 'leave') { leave++; continue; } if (st === 'unpaid') { unpaid++; continue; } if (st === 'holiday') { hol++; continue; } if (st === 'absent') { absent++; continue; } }
      if (isHoliday(d)) { hol++; continue; } if (isWeekOff(d)) { offs++; continue; }
      const lv = leaveOn(empId, d); if (lv) { if (lv.kind === 'unpaid') unpaid++; else leave++; continue; }
      if (h.attMode === 'exception') { present++; if (d <= T) soFar++; continue; }   // everyone counts as present unless marked otherwise
      if (d < T || (d === T && !a)) { if (d < T) absent++; }
    }
    const free = leaveLeft(empId, k); const paidLeave = Math.min(leave, Math.max(0, free)); const lop = leave - paidLeave + unpaid; const paidDays = present + half * 0.5 + paidLeave + offs + hol; return { present, soFar, half, leave, paidLeave, unpaid: lop, absent, late, offs, hol, paidDays, dim, days };   // soFar: worked up to today; present: the month's days still to come count as worked, for the payslip preview
  });
}
/* paid leave earned from 1 January (or joining) up to and including this month, less what was taken before it */
function leaveLeft(empId, k) {
  const e = empOf(empId) || {}, y = k.slice(0, 4); const per = N(hrSettings().paidLeavePerMonth); const start = e.joinDate && e.joinDate.slice(0, 4) === y ? +e.joinDate.slice(5, 7) : (e.joinDate && e.joinDate.slice(0, 4) > y ? 13 : 1); const m = +k.slice(5, 7); const earned = Math.max(0, m - start + 1) * per; let used = 0;
  for (const a of S.attendance) if (a.employeeId === empId && a.status === 'leave' && a.date.slice(0, 4) === y && a.date.slice(0, 7) < k) used++;
  for (const l of S.leaves) if (l.employeeId === empId && l.status === 'approved' && l.kind !== 'unpaid') for (const d of eachDay(l.from, l.to || l.from)) if (d.slice(0, 4) === y && d.slice(0, 7) < k && !isWeekOff(d) && !isHoliday(d) && !(attIdx()[empId + ':' + d] || {}).in && (attIdx()[empId + ':' + d] || {}).status !== 'leave') used++;
  return Math.max(0, earned - used);
}
function eachDay(a, b, cap = 400) { const out = []; let d = a; while (d && d <= b && out.length < cap) { out.push(d); d = addDays(d, 1); } return out; }

/* ---------- people: pay ---------- */
const payOf = e => (e && byId('hrpay')[e.id]) || {};
const fullGross = st => N(st.basic) + N(st.hra) + N(st.allowances);
const monthlyCTC = e => fullGross(payOf(e));
/* PF ceiling: ₹25,000 from 17 Sep 2026, ₹15,000 before (Notification S.O. 5109(E)) */
const pfCeilingFor = k => { const h = hrSettings(); if (N(h.pfCeiling)) return N(h.pfCeiling); if (k < '2026-09') return 15000; if (k === '2026-09') return Math.round(15000 * 16 / 30 + 25000 * 14 / 30); return 25000; };
/* Labour Codes (21 Nov 2025): if allowances are more than half of the pay, the extra is treated as wages */
const codeWages = (basic, gross) => Math.max(basic, gross * 0.5);
function ptFor(monthlyGross, k) { const h = hrSettings(); const half = monthlyGross * 6; let tax = 0; for (const [upto, amt] of (h.ptSlabs || [])) if (half <= N(upto)) { tax = N(amt); break; } if (h.ptMode === 'monthly') return Math.round(tax / 6); return ['08', '01'].includes(k.slice(5, 7)) ? tax : 0; }   // Tamil Nadu: taken from August and January salaries
function salaryCalc(e, k, reg, items = []) {
  const h = hrSettings(), st = payOf(e), dim = reg.dim || daysInMonth(k), f = clamp(N(reg.paidDays) / dim, 0, 1); const basic = N(st.basic) * f, hra = N(st.hra) * f, allow = N(st.allowances) * f, gross = basic + hra + allow, full = fullGross(st);
  const T = ks => sum(items.filter(x => ks.includes(x.type)), x => x.amount); const inc = T(['incentive', 'bonus', 'overtime', 'reimbursement']), reimbursed = T(['reimbursement']), ded = T(['advance', 'deduction']);
  const wages = codeWages(basic, gross); const pfBase = h.pfOn && st.pf !== false ? Math.min(wages, pfCeilingFor(k)) : 0; const pfEmp = Math.round(pfBase * N(h.pfRate) / 100), eps = Math.min(pfEmp, Math.round(pfBase * 8.33 / 100)), pfEr = Math.round(pfBase * N(h.pfRate) / 100), pfOther = Math.round(pfBase * 1 / 100);   // 0.5% insurance (EDLI) + 0.5% admin
  const esiOn = h.esiOn && st.esi !== false && full > 0 && codeWages(N(st.basic), full) <= N(h.esiLimit); const esiEmp = esiOn ? Math.ceil(gross * N(h.esiEmp) / 100) : 0, esiEr = esiOn ? Math.ceil(gross * N(h.esiEr) / 100) : 0; const pt = h.ptOn && st.pt !== false && gross > 0 ? ptFor(full, k) : 0; const net = Math.round(gross + inc - ded - pfEmp - esiEmp - pt - N(st.tds) * (gross > 0 ? 1 : 0));
  return { basic: Math.round(basic), hra: Math.round(hra), allowances: Math.round(allow), gross: Math.round(gross), incentives: inc, reimbursed, deductions: ded, pfBase: Math.round(pfBase), pfEmp, pfEr, eps, pfOther, esiEmp, esiEr, pt, tds: gross > 0 ? N(st.tds) : 0, net, ctc: Math.round(gross + pfEr + pfOther + esiEr), paidDays: reg.paidDays, dim };
}
const activeEmps = () => S.employees.filter(e => ['active', 'notice', 'onboarding'].includes(e.status));
function payableEmps(k) { return S.employees.filter(e => ['active', 'notice', 'exited', 'onboarding'].includes(e.status) && (!e.joinDate || e.joinDate <= lastDay(k)) && (!e.exitDate || e.exitDate >= k + '-01') && (e.status !== 'exited' || e.exitDate)).sort((a, b) => String(a.name).localeCompare(b.name)); }
function fullFinal(e) { const k = monthKey(e.exitDate || TODAY()); const due = sum(S.payroll.filter(p => p.employeeId === e.id && !p.paidOn), p => p.net); const run = S.payroll.some(p => p.employeeId === e.id && p.month === k); const last = run ? 0 : salaryCalc(e, k, monthRegister(e.id, k), S.payitems.filter(x => x.employeeId === e.id && x.month === k)).net; const left = Math.max(0, leaveLeft(e.id, k) - monthRegister(e.id, k).paidLeave); const enc = Math.round(left * N(payOf(e).basic) / 30); const adv = sum(S.payitems.filter(x => x.employeeId === e.id && x.type === 'advance' && x.month > k), x => x.amount); return { due, last, left, enc, adv, net: due + last + enc - adv }; }

/* ---------- offers: during vs the same number of days before ---------- */
function offerImpact(o) {
  const T = TODAY(); const end = o.endDate && o.endDate < T ? o.endDate : T; const started = o.startDate <= T; const len = started ? daysBetween(o.startDate, end) + 1 : 0; const before = [addDays(o.startDate, -Math.max(1, len)), addDays(o.startDate, -1)], during = [o.startDate, end];
  const m = l => l.status !== 'cancelled' && (!o.platform || l.platform === o.platform) && ((o.productIds || []).length ? o.productIds.includes(l.productId) : (!o.brandId || l.brandId === o.brandId)); const S2 = r => { const ls = started ? orderLines().filter(l => inRange(l.date, r) && m(l)) : []; return { units: sum(ls, l => l.qty), taxable: sum(ls, l => l.taxable), profit: sum(ls, l => lineFin(l).profit) }; };
  const a = S2(before), b = S2(during); return { before: a, during: b, len, unitsDelta: deltaOf(b.units, a.units), revDelta: deltaOf(b.taxable, a.taxable) };
}

/* ---------- listing quality ---------- */
function contentScore(p) {
  const t = String(p.title || '').trim(), b = String(p.bullets || '').split('\n').filter(x => x.trim()).length, d = String(p.description || '').trim(); const imgs = Math.max(N(p.images), String(p.imageUrls || '').split('\n').filter(x => x.trim()).length);
  const checks = [['Title of 60–180 characters', t.length >= 60 && t.length <= 180, 20], ['5 bullet points', b >= 5, 15], ['Description of 200+ characters', d.length >= 200, 15], ['5 or more pictures', imgs >= 5, 20], ['Search keywords', !!String(p.keywords || '').trim(), 10], ['HSN code', !!p.hsn, 8], ['Weight', N(p.weight) > 0, 6], ['Live on at least one marketplace', liveCount(p) > 0, 6]];
  return { score: sum(checks, c => c[1] ? c[2] : 0), checks };
}
const liveCount = p => Object.values((p && p.listings) || {}).filter(l => l && l.status === 'live').length;
