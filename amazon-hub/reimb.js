// Reimbursements: money Amazon owes you, found automatically from your own Amazon reports (SP-API), checked against your sourcing cost.
// Amazon has no API for opening a claim, so the hub does everything up to that point: finds the gap, values it at your cost, counts down
// the claim window, writes the claim text, and closes the item itself when Amazon pays.
//   - reimbursements report (GET_FBA_REIMBURSEMENTS_DATA): what Amazon has paid, and at what per-unit amount
//   - inventory ledger (GET_LEDGER_DETAIL_VIEW_DATA): units lost / damaged / found in Amazon's warehouses
//   - your shipments (already in the hub): units sent vs units Amazon received
'use strict';
const { fixItems } = require('./qty');
module.exports = ({ db, now, report, cogMap, eurOf, discordPost, ukId }) => {
  for (const q of [
    'CREATE TABLE IF NOT EXISTS rb_reimb(user_id INTEGER NOT NULL, rid TEXT NOT NULL, sku TEXT NOT NULL, approval TEXT, case_id TEXT, order_id TEXT, reason TEXT, fnsku TEXT, asin TEXT, title TEXT, unit REAL, total REAL, qty_cash INTEGER, qty_inv INTEGER, currency TEXT, PRIMARY KEY(user_id, rid, sku))',
    'CREATE TABLE IF NOT EXISTS rb_ledger(user_id INTEGER NOT NULL, k TEXT NOT NULL, day TEXT, fnsku TEXT, asin TEXT, sku TEXT, title TEXT, qty INTEGER, reason TEXT, ref TEXT, fc TEXT, PRIMARY KEY(user_id, k))',
    'CREATE TABLE IF NOT EXISTS rb_state(user_id INTEGER PRIMARY KEY, reimb_at TEXT, ledger_at TEXT, err TEXT, busy INTEGER DEFAULT 0, week_at TEXT)',
    'CREATE TABLE IF NOT EXISTS rb_close(user_id INTEGER NOT NULL, k TEXT NOT NULL, state TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user_id, k))',
  ]) { try { db.exec(q); } catch (e) { } }
  const st = uid => db.prepare('SELECT * FROM rb_state WHERE user_id=?').get(uid) || {};
  const setSt = (uid, o) => { db.prepare('INSERT INTO rb_state(user_id) VALUES(?) ON CONFLICT(user_id) DO NOTHING').run(uid); for (const [k, v] of Object.entries(o)) db.prepare('UPDATE rb_state SET ' + k + '=? WHERE user_id=?').run(v, uid); };
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const int = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };
  const iso = d => new Date(d).toISOString();
  const day = v => { const t = Date.parse(v); return Number.isFinite(t) ? iso(t).slice(0, 10) : String(v || '').slice(0, 10); };
  const daysSince = d => d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : null;
  const WINDOW = 60; // Amazon UK: most claims within 60 days (customer returns differ)
  const LOST = new Set(['M']), FOUND = new Set(['F']), DAMAGED = new Set(['E', '6', '7', 'H', 'K', 'U', 'Q']);

  // ---- pull Amazon's reports (daily) ----
  async function sync(uid, force) {
    const s = st(uid); if (s.busy && !force) return { ok: false, busy: true };
    setSt(uid, { busy: 1, err: null });
    try {
      if (force || !s.reimb_at || Date.now() - Date.parse(s.reimb_at) > 20 * 3600e3) {
        const from = iso(Date.now() - (s.reimb_at ? 90 : 540) * 864e5); // first time: 18 months; then the last 90 days
        const rows = await report(uid, 'GET_FBA_REIMBURSEMENTS_DATA', [ukId], { dataStartTime: from });
        const ins = db.prepare('INSERT OR REPLACE INTO rb_reimb(user_id,rid,sku,approval,case_id,order_id,reason,fnsku,asin,title,unit,total,qty_cash,qty_inv,currency) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        for (const r of rows) { const rid = r['reimbursement-id']; if (!rid) continue;
          ins.run(uid, rid, r.sku || '', day(r['approval-date']), r['case-id'] || null, r['amazon-order-id'] || null, r.reason || '', r.fnsku || null, (r.asin || '').toUpperCase() || null, (r['product-name'] || '').slice(0, 200), num(r['amount-per-unit']), num(r['amount-total']), int(r['quantity-reimbursed-cash']), int(r['quantity-reimbursed-inventory']), r['currency-unit'] || 'GBP'); }
        setSt(uid, { reimb_at: now() });
      }
      if (force || !s.ledger_at || Date.now() - Date.parse(s.ledger_at) > 20 * 3600e3) {
        const rows = await report(uid, 'GET_LEDGER_DETAIL_VIEW_DATA', [ukId], { dataStartTime: iso(Date.now() - 120 * 864e5) });
        const ins = db.prepare('INSERT OR REPLACE INTO rb_ledger(user_id,k,day,fnsku,asin,sku,title,qty,reason,ref,fc) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
        for (const r of rows) { if (!/adjust/i.test(r['event type'] || '')) continue; const reason = String(r.reason || '').trim(); if (!LOST.has(reason) && !FOUND.has(reason) && !DAMAGED.has(reason)) continue;
          const d = day(r.date || r['date and time']); const k = [d, r.fnsku, r['reference id'], reason, r.quantity, r['fulfillment center']].join('|');
          ins.run(uid, k, d, r.fnsku || null, (r.asin || '').toUpperCase() || null, r.msku || null, (r.title || '').slice(0, 200), int(r.quantity), reason, r['reference id'] || null, r['fulfillment center'] || null); }
        db.prepare('DELETE FROM rb_ledger WHERE user_id=? AND day < ?').run(uid, iso(Date.now() - 400 * 864e5).slice(0, 10));
        setSt(uid, { ledger_at: now() });
      }
      setSt(uid, { busy: 0 }); return { ok: true };
    } catch (e) { setSt(uid, { busy: 0, err: String(e.message || e).slice(0, 300) }); return { ok: false, error: e.message }; }
  }

  // your cost per unit for an ASIN (and a SKU if known): ex VAT when you're VAT registered, as Amazon's "manufacturing cost" is
  function costs(uid) {
    const vat = (db.prepare('SELECT vat_reg FROM settings WHERE user_id=?').get(uid) || {}).vat_reg; const exVat = vat == null || !!vat;
    const bySku = new Map(), byAsin = new Map();
    let sent = new Map(); try { for (const r of db.prepare("SELECT i.sku, SUM(i.shipped) n FROM sp_inbound_items i JOIN sp_inbound s ON s.user_id=i.user_id AND s.shipment_id=i.shipment_id WHERE i.user_id=? AND s.status NOT IN ('WORKING','CANCELLED','DELETED') GROUP BY i.sku").all(uid)) sent.set(r.sku, r.n || 0); } catch (e) { }
    try { for (const e of cogMap(db, uid, eurOf(uid)).values()) { if (!e.qty) continue; const q = Math.max(e.qty, sent.get(e.sku) || 0); // an order read as 1 unit that you shipped in as 6 is 6 units
      const u = e.gbp / q / (exVat ? 1.2 : 1); bySku.set(e.sku, u);
      const a = byAsin.get(e.asin) || { g: 0, q: 0 }; a.g += e.gbp / (exVat ? 1.2 : 1); a.q += q; byAsin.set(e.asin, a); } } catch (e) { }
    return { exVat, of: (sku, asin) => bySku.get(sku) ?? (byAsin.get(asin) ? byAsin.get(asin).g / byAsin.get(asin).q : null) };
  }
  const r2 = x => x == null ? null : Math.round(x * 100) / 100;

  function view(uid) {
    const s = st(uid); const C = costs(uid); const closed = new Map(db.prepare('SELECT k, state FROM rb_close WHERE user_id=?').all(uid).map(r => [r.k, r.state]));
    const R = db.prepare('SELECT * FROM rb_reimb WHERE user_id=? ORDER BY approval DESC').all(uid);
    const paid90 = R.filter(r => daysSince(r.approval) <= 90).reduce((a, r) => a + (r.total || 0), 0);
    const paidRows = R.slice(0, 60).map(r => ({ approval: r.approval, reason: r.reason, asin: r.asin, sku: r.sku, title: r.title, qty: (r.qty_cash || 0) + (r.qty_inv || 0), cash: r.qty_cash, unit: r.unit, total: r.total, caseId: r.case_id, orderId: r.order_id }));
    const claims = [];
    // 1) paid below your cost (cash reimbursements in the last 60 days)
    for (const r of R) { if (!(r.qty_cash > 0) || r.unit == null || daysSince(r.approval) > WINDOW) continue; const c = C.of(r.sku, r.asin); if (c == null || r.unit >= c - 0.05) continue;
      claims.push({ k: 'under|' + r.rid + '|' + r.sku, kind: 'underpaid', asin: r.asin, sku: r.sku, title: r.title, qty: r.qty_cash, paid: r.unit, cost: r2(c), owed: r2((c - r.unit) * r.qty_cash), since: r.approval, ref: r.rid,
        text: 'Reimbursement ' + r.rid + (r.case_id ? ' (case ' + r.case_id + ')' : '') + ' for ' + r.qty_cash + ' x ' + (r.asin || r.sku) + ' (SKU ' + r.sku + ', ' + r.reason + ') was paid at £' + r.unit.toFixed(2) + ' per unit. My sourcing cost is £' + c.toFixed(2) + ' per unit' + (C.exVat ? ' (excluding VAT)' : '') + '; invoice attached. Please adjust the reimbursement by £' + ((c - r.unit) * r.qty_cash).toFixed(2) + ' in line with the FBA reimbursement policy (manufacturing cost).' }); }
    // reimbursed units per ASIN (to net off against lost/short units)
    const reimbBy = (asin, reasonRe, sinceDay) => R.filter(r => r.asin === asin && reasonRe.test(r.reason || '') && (!sinceDay || r.approval >= sinceDay)).reduce((a, r) => a + (r.qty_cash || 0) + (r.qty_inv || 0), 0);
    // 2) shipments: units sent but not received, once Amazon has closed the shipment (or it's been receiving 30+ days)
    try {
      const S = db.prepare("SELECT i.shipment_id, i.sku, i.shipped, i.received, s.status, s.name, s.name_day, s.first_seen, (SELECT MIN(at) FROM sp_inbound_events e WHERE e.user_id=s.user_id AND e.shipment_id=s.shipment_id AND e.status IN ('CLOSED')) AS closed_at, (SELECT MIN(at) FROM sp_inbound_events e WHERE e.user_id=s.user_id AND e.shipment_id=s.shipment_id AND e.status='RECEIVING') AS recv_at FROM sp_inbound_items i JOIN sp_inbound s ON s.user_id=i.user_id AND s.shipment_id=i.shipment_id WHERE i.user_id=? AND i.shipped > COALESCE(i.received, 0) AND i.received IS NOT NULL").all(uid);
      const asinOf = sku => (db.prepare('SELECT asin FROM sp_prices WHERE user_id=? AND sku=?').get(uid, sku) || {}).asin || (() => { try { return (db.prepare('SELECT asin FROM sp_listings WHERE user_id=? AND sku=? AND asin IS NOT NULL').get(uid, sku) || {}).asin; } catch (e) { return null; } })() || (String(sku).match(/B0[A-Z0-9]{8}|\b\d{9}[\dX]\b/) || [null])[0];
      for (const x of S) { const made = x.name_day || (String(x.name || '').match(/\((\d\d)\/(\d\d)\/(\d{4})/) || []).slice(1).reverse().join('-') || x.first_seen; // closed before the hub watched it: count from when it was created + 14 days (the earliest it could have closed)
        const from = x.closed_at || x.recv_at || (made ? new Date(Date.parse(String(made).slice(0, 10)) + 14 * 864e5).toISOString() : null); const age = daysSince(from); const done = x.status === 'CLOSED' || (x.recv_at && daysSince(x.recv_at) >= 30); if (!done) continue;
        const gap = x.shipped - x.received; const asin = asinOf(x.sku); const back = asin ? Math.min(gap, reimbBy(asin, /inbound/i, from && from.slice(0, 10))) : 0; const left = gap - back; if (left <= 0) continue;
        const c = C.of(x.sku, asin); claims.push({ k: 'ship|' + x.shipment_id + '|' + x.sku, kind: 'shipment', asin, sku: x.sku, title: x.name, qty: left, need: x.shipped, before: made ? String(made).slice(0, 10) : from, cost: r2(c), owed: c != null ? r2(c * left) : null, since: from, ref: x.shipment_id, left: WINDOW - age,
          text: 'Shipment ' + x.shipment_id + ': I sent ' + x.shipped + ' x SKU ' + x.sku + (asin ? ' (' + asin + ')' : '') + ' and ' + x.received + ' were received, so ' + left + ' unit' + (left === 1 ? ' is' : 's are') + ' missing. Please investigate and reimburse. Proof of delivery and invoice attached.' }); }
    } catch (e) { }
    // 3) lost / damaged in Amazon's warehouses, not found and not reimbursed (Amazon usually pays these itself within ~30 days; anything older is yours to claim)
    const L = db.prepare('SELECT * FROM rb_ledger WHERE user_id=?').all(uid); const by = new Map();
    for (const e of L) { if (!e.asin) continue; const o = by.get(e.asin) || { asin: e.asin, sku: e.sku, title: e.title, lost: 0, found: 0, dmg: 0, first: null, last: null }; const q = Math.abs(e.qty || 0);
      if (LOST.has(e.reason)) { o.lost += q; o.first = !o.first || e.day < o.first ? e.day : o.first; o.last = !o.last || e.day > o.last ? e.day : o.last; } else if (FOUND.has(e.reason)) o.found += q; else if (DAMAGED.has(e.reason) && (e.qty || 0) < 0) { o.dmg += q; o.first = !o.first || e.day < o.first ? e.day : o.first; o.last = !o.last || e.day > o.last ? e.day : o.last; }
      by.set(e.asin, o); }
    for (const o of by.values()) { const gone = o.lost - o.found + o.dmg; if (gone <= 0 || !o.first) continue; const paidU = reimbBy(o.asin, /warehouse|damaged|lost/i, o.first); const left = gone - paidU; if (left <= 0) continue;
      const age = daysSince(o.last); if (age < 30) continue; // give Amazon's own automatic reimbursement its 30 days first
      const c = C.of(o.sku, o.asin); claims.push({ k: 'wh|' + o.asin + '|' + o.first, kind: 'warehouse', asin: o.asin, sku: o.sku, title: o.title, qty: left, before: o.first, cost: r2(c), owed: c != null ? r2(c * left) : null, since: o.last, ref: 'ledger ' + o.first + ' to ' + o.last, left: WINDOW - age,
        text: (o.asin) + (o.sku ? ' (SKU ' + o.sku + ')' : '') + ': my inventory ledger shows ' + o.lost + ' lost' + (o.dmg ? ' and ' + o.dmg + ' damaged' : '') + (o.found ? ', ' + o.found + ' found' : '') + ' in your fulfilment centres between ' + o.first + ' and ' + o.last + ', and only ' + paidU + ' reimbursed. Please reimburse the remaining ' + left + ' unit' + (left === 1 ? '' : 's') + (c != null ? ' at my sourcing cost of £' + c.toFixed(2) + ' per unit' : '') + '.' }); }
    // the purchase orders (and their invoice PDFs) behind each claim: orders of that item placed on or before the date it went in / was lost,
    // the SKU's own purchase day first (YYMMDD-ASIN), then the most recent before it, until the units are covered
    let acc = {}; try { acc = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(uid).map(a => [a.id, a])); } catch (e) { }
    let pdfQ = null; try { pdfQ = db.prepare('SELECT id FROM inv_files WHERE user_id=? AND account_id=? AND order_id=? ORDER BY idx'); } catch (e) { }
    const ordersOf = asin => { try { return ordersOf0(asin); } catch (e) { return []; } }; const ordersOf0 = asin => db.prepare("SELECT id, account_id, order_id, order_date, items, total, currency, inv_state, promo, shipping FROM purchases WHERE user_id=? AND cancelled=0 AND COALESCE(returned,0)=0 AND items LIKE ? ORDER BY order_date DESC").all(uid, '%' + asin + '%');
    const OC = new Map(); const ords = asin => OC.get(asin) || (OC.set(asin, ordersOf(asin)), OC.get(asin));
    function linkInvoices(c) {
      if (!c.asin) { c.inv = { need: c.need || c.qty, units: 0, orders: [], ready: false, why: 'No ASIN for this SKU, so its orders can\'t be matched' }; return; }
      const skuDay = (String(c.sku || '').match(/^(\d{2})(\d{2})(\d{2})-/) || []).slice(1); const day = skuDay.length ? '20' + skuDay.join('-') : null;
      const before = String(c.before || c.since || '').slice(0, 10) || '9999-12-31'; const need = c.need || c.qty;
      const cand = ords(c.asin).map(p => { const it = fixItems(p).find(i => i.asin === c.asin); return it ? { p, qty: it.qty || 1 } : null; }).filter(x => x && x.p.order_date && x.p.order_date <= before)
        .sort((a, b) => ((b.p.order_date === day) - (a.p.order_date === day)) || (a.p.order_date < b.p.order_date ? 1 : -1));
      const out = []; let units = 0;
      for (const x of cand) { if (units >= need) break; units += x.qty; const a = acc[x.p.account_id] || {}; const files = pdfQ ? pdfQ.all(uid, x.p.account_id, x.p.order_id).map(r => r.id) : [];
        out.push({ orderId: x.p.order_id, date: x.p.order_date, account: a.label || '', email: a.email || '', qty: x.qty, files, state: files.length ? 'got' : (x.p.inv_state || 'missing') }); }
      const missing = out.filter(o => !o.files.length).length;
      c.inv = { need, units, orders: out, ready: units >= need && !missing, missing, why: !out.length ? 'No purchase of this item found on or before ' + before : units < need ? 'Orders found cover ' + units + ' of ' + need + ' units' : missing ? missing + ' invoice' + (missing === 1 ? '' : 's') + ' not collected yet' : '' };
    }
    const topPaid = new Map(); for (const r of R) if (r.asin && r.unit > 0) topPaid.set(r.asin, Math.max(topPaid.get(r.asin) || 0, r.unit));
    for (const c of claims) { c.state = closed.get(c.k) || 'open'; if (c.since && c.left == null) c.left = WINDOW - daysSince(c.since);
      const tp = c.asin ? topPaid.get(c.asin) : null; if (c.cost != null && tp && c.cost > tp * 2.5) c.check = 'Your COG (£' + c.cost.toFixed(2) + ') is over 2.5× the most Amazon has paid for this item (£' + tp.toFixed(2) + '). Check the order quantity before claiming.';
      if (c.kind === 'underpaid' && c.check) c.hold = true; if (c.left != null && c.left < 0) c.state = 'late'; if (c.state !== 'late') linkInvoices(c); }
    const open = claims.filter(c => c.state === 'open').sort((a, b) => (a.left ?? 99) - (b.left ?? 99));
    return { at: { reimb: s.reimb_at || null, ledger: s.ledger_at || null }, busy: !!s.busy, err: s.err || null, exVat: C.exVat,
      totals: { late: claims.filter(c => c.state === 'late').length, check: open.filter(c => c.check).length, paid90: r2(paid90), openOwed: r2(open.reduce((a, c) => a + (c.owed || 0), 0)), open: open.length, dueSoon: open.filter(c => c.left != null && c.left <= 7).length },
      claims: open, late: claims.filter(c => c.state === 'late'), done: claims.filter(c => c.state !== 'open' && c.state !== 'late').slice(0, 100), paid: paidRows };
  }
  function close(uid, k, state) { if (!['claimed', 'ignored', 'open'].includes(state)) throw new Error('Unknown state');
    if (state === 'open') db.prepare('DELETE FROM rb_close WHERE user_id=? AND k=?').run(uid, k); else db.prepare('INSERT OR REPLACE INTO rb_close(user_id,k,state,at) VALUES(?,?,?,?)').run(uid, String(k).slice(0, 200), state, now()); return { ok: true }; }
  // a claim marked "claimed" closes itself when Amazon's report shows it paid (it drops out of the list because the gap is covered)
  async function weekly(uid, hook) { const s = st(uid); if (!hook || (s.week_at && Date.now() - Date.parse(s.week_at) < 6.5 * 864e5)) return; const v = view(uid); if (!v.claims.length) { setSt(uid, { week_at: now() }); return; }
    const lines = v.claims.slice(0, 10).map(c => '• ' + (c.kind === 'shipment' ? 'Shipment short' : c.kind === 'underpaid' ? 'Paid below cost' : 'Lost/damaged') + ' · ' + (c.asin || c.sku) + ' · ' + c.qty + ' unit' + (c.qty === 1 ? '' : 's') + (c.owed != null ? ' · £' + c.owed.toFixed(2) : '') + (c.left != null ? ' · ' + Math.max(0, c.left) + ' days left' : ''));
    const r = await discordPost(hook, { username: 'Accounts Hub', embeds: [{ title: 'Reimbursements: £' + (v.totals.openOwed || 0).toFixed(2) + ' to claim (' + v.totals.open + ')', description: lines.join('\n').slice(0, 3800) + (v.claims.length > 10 ? '\n…and ' + (v.claims.length - 10) + ' more in the hub' : ''), color: 0xF5A623, footer: { text: 'Paid in the last 90 days: £' + (v.totals.paid90 || 0).toFixed(2) } }] }).catch(() => null);
    if (r && r.ok) setSt(uid, { week_at: now() }); }
  return { sync, view, close, weekly };
};
