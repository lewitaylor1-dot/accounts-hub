// Reads one Amazon VAT invoice or credit note (from the "Request your data" export), from pdf.js text items.
// pages = [[{ s: text, x, y }, ...], ...]  ->  { kind, number, original, date, orderId, orderDate, seller, total, items: [{ asin, qty }], units }
(function (root) {
  const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const isoOf = s => { const m = /^(\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(String(s || '').trim()); if (!m || !MON[m[2].toLowerCase()]) return null; return m[3] + '-' + String(MON[m[2].toLowerCase()]).padStart(2, '0') + '-' + m[1].padStart(2, '0'); };
  function parseInvoice(pages) {
    const all = []; pages.forEach((items, p) => items.forEach(it => { const s = String(it.s || '').trim(); if (s) all.push({ s, x: it.x, y: it.y, p }); }));
    const sameLine = (a, b) => a.p === b.p && Math.abs(a.y - b.y) <= 2.5;
    const valueOf = re => { const l = all.find(it => re.test(it.s)); if (!l) return null; const v = all.filter(it => sameLine(it, l) && it.x > l.x + 5).sort((a, b) => a.x - b.x)[0]; return v ? v.s : null; };
    const first = all.length ? all.reduce((a, b) => (b.p < a.p || (b.p === a.p && b.y > a.y) ? b : a)).s : '';
    const kind = /^credit note/i.test(first) || all.some(it => /^Credit note #$/i.test(it.s)) ? 'credit' : 'invoice';
    const number = kind === 'credit' ? valueOf(/^Credit note #$/i) : valueOf(/^Invoice #$/i);
    const original = kind === 'credit' ? (valueOf(/^Original invoice #$/i) || ((/credit note for invoice # ?([A-Z0-9-]+)/i.exec(all.map(i => i.s).join(' ')) || [])[1] || null)) : null;
    const date = isoOf(kind === 'credit' ? valueOf(/^Credit note date$/i) : (valueOf(/^Invoice date( \/ Delivery date)?$/i) || valueOf(/^Delivery date$/i)));
    const orderId = (valueOf(/^Order #$/i) || '').match(/\d{3}-\d{7}-\d{7}/)?.[0] || ((all.map(i => i.s).join(' ').match(/\b\d{3}-\d{7}-\d{7}\b/) || [])[0] || null);
    const orderDate = isoOf(valueOf(/^Order date$/i));
    const anyDate = (all.find(it => isoOf(it.s)) || {}).s;
    const totalS = valueOf(/^Total payable$/i); const total = totalS ? +String(totalS).replace(/[^\d.-]/g, '') : null;
    const sellerIt = all.find(it => /^Sold by .{2,}/i.test(it.s)); const seller = sellerIt ? sellerIt.s.replace(/^Sold by\s+/i, '').trim() : '';
    // items: walk the table in reading order across pages; each "ASIN: X" line takes the quantity from the Qty
    // column on the row(s) just before it (a long invoice can put the quantity on page 1 and its ASIN on page 2)
    const items = []; let qtyX = null; let pending = null;
    const pagesN = [...new Set(all.map(it => it.p))].sort((a, b) => a - b);
    for (const p of pagesN) {
      const L = all.filter(it => it.p === p); const hdr = L.find(it => /^Qty$/i.test(it.s)); if (hdr) qtyX = hdr.x;
      if (qtyX == null) continue;
      const top = hdr ? hdr.y : Infinity;
      const ev = L.filter(it => it.y < top - 1 && ((/^ASIN:?\s*[A-Z0-9]{10}$/i.test(it.s)) || (/^-?\d{1,5}$/.test(it.s) && Math.abs(it.x - qtyX) < 30))).sort((m, n) => n.y - m.y || m.x - n.x);
      for (const e of ev) {
        if (/^ASIN/i.test(e.s)) { items.push({ asin: e.s.replace(/^ASIN:?\s*/i, '').toUpperCase(), qty: pending }); pending = null; }
        else pending = Math.abs(+e.s);
      }
    }
    const units = items.reduce((n, i) => n + (i.qty || 0), 0);
    return { kind, number, original, date: date || null, anyDate: isoOf(anyDate), orderId, orderDate, seller, total, items, units };
  }
  const api = { parseInvoice, isoOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.INVPARSE = api;
})(typeof self !== 'undefined' ? self : this);
