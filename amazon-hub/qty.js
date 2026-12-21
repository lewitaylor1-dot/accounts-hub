'use strict';
// Quantities you can trust, whatever HubAIO version read the order.
// Older HubAIO copies read multi-unit orders as 1 unit, which makes the COG per unit far too high. Every COG in the hub
// (Selling, Listings, the STK COG file) goes through here, so a wrong quantity is corrected the same way everywhere:
//   1. a quantity you set yourself always wins (qtyManual)
//   2. one-item orders: the order total (plus promotions taken off, less delivery) divided by Amazon's unit price gives the
//      units bought. When that comes out as a whole number above what was read, that number is used.
//   3. anything that still doesn't add up is marked 'check' so the hub can ask you instead of showing a wrong COG.
function fixItems(p) {
  let it = []; try { it = typeof p.items === 'string' ? JSON.parse(p.items || '[]') : (p.items || []); } catch (e) { it = []; }
  it = it.map(i => ({ ...i, qty: Math.max(1, Math.trunc(+i.qty || 1)), qtySrc: 'read' }));
  for (const i of it) if (+i.qtyManual > 0) { i.qty = Math.trunc(+i.qtyManual); i.qtySrc = 'you'; }
  const total = +p.total; if (!(total > 0) || !it.length) return it;
  const gross = total + (+p.promo > 0 ? +p.promo : 0) - (+p.shipping > 0 ? +p.shipping : 0); // the items' own value before promotions and delivery
  const open = it.filter(i => i.qtySrc !== 'you');
  if (it.length === 1 && open.length === 1) {
    const i = it[0]; const u = +i.unitPrice;
    if (u > 0) {
      const est = gross / u; const r = Math.round(est);
      if (r > i.qty && r <= 2000 && Math.abs(est - r) <= Math.max(0.06 * r, 0.25)) { i.qty = r; i.qtySrc = p.promo == null ? 'estimate' : 'total'; } // no promotion figure read: a promotion could make it higher
      else if (est > i.qty * 1.6) i.qtySrc = 'check'; // a promotion we couldn't see makes it not a whole number: ask
    }
    return it;
  }
  if (open.length && it.every(i => +i.unitPrice > 0)) {
    const sum = it.reduce((n, i) => n + i.unitPrice * i.qty, 0);
    if (gross > sum * 1.6) for (const i of open) if (i.qty === 1) i.qtySrc = 'check'; // several items and the total is far above what they add up to
  }
  return it;
}
module.exports = { fixItems };
