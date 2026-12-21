const { fixItems } = require('./qty');
// STK COG: works out cost per unit (VAT included) for every SKU (YYMMDD-ASIN) from the orders in the hub,
// and fills STK's own "Update List" export so it can be uploaded straight back to STK.
'use strict';

const yymmdd = iso => iso ? iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10) : '';
const fromYymmdd = s => '20' + s.slice(0, 2) + '-' + s.slice(2, 4) + '-' + s.slice(4, 6);
const dmy = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
const r2 = v => Math.round(v * 100) / 100;

// One entry per SKU: quantity and spend added up across every account, cost per unit = spend / quantity.
// The order's real total (after promos and business discounts) is shared across its items, the same way the Prep run does it.
function cogMap(db, userId, eurGbp) {
  const rows = db.prepare("SELECT * FROM purchases WHERE user_id=? AND cancelled=0 AND returned=0").all(userId);
  const map = new Map();
  for (const p of rows) {
    const day = p.order_date || String(p.first_seen || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const items = fixItems(p); // quantities corrected however old the HubAIO that read them
    if (!items.length) continue;
    const allPriced = items.every(i => i.unitPrice != null);
    const base = items.map(i => (allPriced ? i.unitPrice : 1) * (i.qty || 1)); const sumBase = base.reduce((x, y) => x + y, 0) || 1;
    items.forEach((i, n) => {
      if (!i.asin) return; const q = i.qty || 1;
      const line = p.total != null ? p.total * base[n] / sumBase : (i.unitPrice != null ? i.unitPrice * q : null);
      if (line == null) return;
      const gbp = p.currency === 'EUR' ? line * (eurGbp || 0.86) : line;
      const sku = yymmdd(day) + '-' + i.asin;
      const e = map.get(sku) || { sku, asin: i.asin, day, title: i.title || '', qty: 0, gbp: 0, native: 0, currencies: new Set(), accounts: new Set() };
      e.qty += q; e.gbp += gbp; e.native += line; e.currencies.add(p.currency || 'GBP'); e.accounts.add(p.account_id);
      if (!e.title && i.title) e.title = i.title;
      map.set(sku, e);
    });
  }
  for (const e of map.values()) { e.cogGbp = r2(e.gbp / e.qty); e.cogNative = e.currencies.size === 1 ? r2(e.native / e.qty) : null; }
  return map;
}

// SKU -> { day, asin }. Accepts the new YYMMDD-ASIN and older SKUs that had extra parts in the middle.
function parseSku(sku) {
  const s = String(sku || '').trim().toUpperCase();
  const m = /^(\d{6})-(?:.*-)?([A-Z0-9]{10})$/.exec(s) || /^(\d{6})-?([A-Z0-9]{10})\b/.exec(s);
  if (!m) return null;
  const day = fromYymmdd(m[1]); if (isNaN(new Date(day + 'T00:00:00'))) return null;
  return { day, asin: m[2] };
}

// ---- CSV / TSV that keeps every untouched line exactly as it was ----
function splitLines(text) { // respects quoted line breaks in CSV
  const out = []; let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') q = !q;
    if (!q && (c === '\n' || c === '\r')) { out.push(cur); cur = ''; if (c === '\r' && text[i + 1] === '\n') i++; continue; }
    cur += c;
  }
  if (cur.length) out.push(cur);
  return out;
}
function parseLine(line, d) {
  if (d === '\t') return line.split('\t');
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === d) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
const joinLine = (cells, d) => d === '\t' ? cells.join('\t') : cells.map(v => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(d);

const unq = v => { v = String(v ?? '').trim(); return /^".*"$/s.test(v) ? v.slice(1, -1).replace(/""/g, '"').trim() : v; }; // STK's tab files put quotes round some values: "TC-0M9O-PRFB", ""
const norm = h => unq(h).toUpperCase();
const find = (hdr, re) => hdr.findIndex(h => re.test(norm(h)));

// Fill the STK Update List. Only empty cost cells are filled unless overwrite is on. Returns the new text and a report.
function fillUpdateList(text, map, opts = {}) {
  text = String(text || '').replace(/^﻿/, '');
  const nl = /\r\n/.test(text) ? '\r\n' : '\n';
  const lines = splitLines(text);
  let hi = -1, d = '\t', hdr = [];
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    for (const dl of ['\t', ',', ';']) { const c = parseLine(lines[i], dl); if (c.length > 3 && c.some(h => norm(h) === 'SKU') && c.some(h => /^UNIT_COST_VAT_INCLUSIVE/.test(norm(h)))) { hi = i; d = dl; hdr = c; break; } }
    if (hi >= 0) break;
  }
  if (hi < 0) return { error: 'That doesn\'t look like an STK Update List: there\'s no SKU and UNIT_COST_VAT_INCLUSIVE column. In STK, download the Update List for your COG and drop that file here, unchanged.' };
  const col = {
    sku: hdr.findIndex(h => norm(h) === 'SKU'), cost: find(hdr, /^UNIT_COST_VAT_INCLUSIVE/), net: find(hdr, /^UNIT_COST_NET_OF_VAT/),
    date: find(hdr, /^PURCHASE_DATE/), cur: find(hdr, /^ISO_CURRENCY_CODE/), uniq: find(hdr, /^UNIQUE_NUMBER/), asin: hdr.findIndex(h => norm(h) === 'ASIN'),
    status: find(hdr, /^COG STATUS/), qty: find(hdr, /^PURCHASED_QTY/), ship: find(hdr, /^SHIPMENTID/)
  };
  const pd = v => { v = String(v || '').trim(); let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(v); if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); return m ? m[0] : null; };
  const rep = { rows: 0, filled: 0, already: 0, notFound: [], notPrep: [], unlinked: [], older: [], mismatch: [], nearest: [], fixed: [], replaced: 0, oneCost: 0, byDate: 0, match: opts.match !== false, prepOnly: !!opts.prepOnly, byShipment: col.ship >= 0, shipDays: [], delimiter: d === '\t' ? 'tab' : d };
  const links = opts.links || new Map(); const runSkus = opts.runSkus || new Set(); const runsOf = opts.runs || new Map();
  const byAsin = new Map(); for (const e of map.values()) { const l = byAsin.get(e.asin) || []; l.push(e); byAsin.set(e.asin, l); }
  const out = lines.slice();
  for (let i = hi + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const c = parseLine(lines[i], d); while (c.length < hdr.length) c.push('');
    const sku = unq(c[col.sku]); if (!sku) continue;
    rep.rows++;
    const K = sku.toUpperCase(); const ship = col.ship >= 0 ? unq(c[col.ship]).toUpperCase() : '';
    const rowDay = col.date >= 0 ? pd(unq(c[col.date])) : null; if (ship && rowDay) rep.shipDays.push([ship, rowDay]);
    const status = col.status >= 0 ? unq(c[col.status]) : '';
    const hasCost = unq(c[col.cost]) !== '' || (col.net >= 0 && unq(c[col.net]) !== '');
    const replen = hasCost && /replen/i.test(status); // STK copied the SKU's previous cost onto this new batch
    const put = (k, v) => { c[k] = d === '\t' && /^"/.test(String(c[k] || '').trim()) ? '"' + v + '"' : v; }; // keep STK's own quoting
    const write = () => { out[i] = joinLine(c.slice(0, Math.max(hdr.length, parseLine(lines[i], d).length)), d); };
    // 1) a batch (SKU + FBA shipment) linked to Prep runs: exactly those runs' cost
    const L = ship ? links.get(K + '|' + ship) : null;
    if (L && L.length) {
      const units = L.reduce((n, x) => n + x.qty, 0); const rowQty = col.qty >= 0 ? Math.trunc(+unq(c[col.qty])) || 0 : 0;
      if (rowQty && units !== rowQty) { rep.mismatch.push({ sku, ship, rowQty, units }); continue; } // STK says the batch holds a different number of units than the runs linked to it: left for you
      if (hasCost && !replen && !opts.overwrite) { rep.already++; continue; }
      const cost = Math.round(L.reduce((n, x) => n + x.qty * x.cost, 0) / units * 100) / 100; const was = hasCost ? unq(c[col.cost]) : '';
      put(col.cost, cost.toFixed(2)); if (col.net >= 0 && unq(c[col.net])) put(col.net, ''); // one cost only: VAT included
      if (col.date >= 0 && !unq(c[col.date])) { const day = L.map(x => x.day).filter(Boolean).sort()[0]; if (day) put(col.date, dmy(day)); }
      write(); rep.filled++; if (replen) rep.replaced++;
      rep.fixed.push({ sku, ship, qty: units, cost, was: was || null, from: 'Prep run', how: 'linked' }); continue;
    }
    // 2) a SKU that went through a Prep run, but this batch isn't linked to a run
    if (rep.byShipment && runSkus.has(K)) {
      if (hasCost && !replen && !opts.overwrite) { rep.already++; continue; }
      // only runs whose orders were placed by this batch's date can be in it (an older batch of a reused SKU is never given a later run's cost)
      const bDay = rowDay || (opts.shipDays && ship ? opts.shipDays.get(ship) : null) || null; // STK's date for the batch, else the shipment's
      const R = (runsOf.get(K) || []).filter(x => !bDay || !x.day || x.day <= bDay);
      const costs = [...new Set(R.map(x => (Math.round(x.cost * 100) / 100).toFixed(2)))];
      let cost = null, how = null;
      if (costs.length === 1) { cost = +costs[0]; how = 'one cost'; } // every run that could be in it cost the same: no choice to make
      else if (costs.length > 1 && !rep.match) { const latest = R[R.length - 1]; cost = Math.round(latest.cost * 100) / 100; how = 'by date'; } // matching switched off: the latest run ordered by the batch's date
      if (cost == null) { (R.length ? rep.unlinked : rep.older).push(sku + (ship ? ' · ' + ship : '')); continue; }
      const was = hasCost ? unq(c[col.cost]) : '';
      put(col.cost, cost.toFixed(2)); if (col.net >= 0 && unq(c[col.net])) put(col.net, '');
      if (col.date >= 0 && !unq(c[col.date])) { const day = R.map(x => x.day).filter(Boolean).sort().pop(); if (day) put(col.date, dmy(day)); }
      write(); rep.filled++; if (replen) rep.replaced++; if (how === 'one cost') rep.oneCost++; else rep.byDate++;
      rep.fixed.push({ sku, ship, qty: col.qty >= 0 ? Math.trunc(+unq(c[col.qty])) || null : null, cost, was: was || null, from: 'Prep run', how, choices: costs.length }); continue;
    }
    if (hasCost && !opts.overwrite) { rep.already++; continue; }
    // 3) everything else: left blank unless you ticked "also fill from order history"
    if (opts.prepOnly) { rep.notPrep.push(sku); continue; }
    const ps = parseSku(sku);
    let e = map.get(K) || (ps && map.get(yymmdd(ps.day) + '-' + ps.asin));
    let near = false;
    if (!e && ps) { // no order on that exact day: take the closest order date for that ASIN within 7 days
      const t = new Date(ps.day + 'T00:00:00').getTime();
      const cand = (byAsin.get(ps.asin) || []).map(x => ({ x, gap: Math.abs(new Date(x.day + 'T00:00:00').getTime() - t) / 864e5 })).filter(z => z.gap <= 7).sort((a, b) => a.gap - b.gap);
      if (cand.length) { e = cand[0].x; near = true; }
    }
    if (!e) { rep.notFound.push(sku); continue; }
    const cur = col.cur >= 0 ? norm(c[col.cur]) : '';
    const cost = cur === 'EUR' && e.cogNative != null && [...e.currencies][0] === 'EUR' ? e.cogNative : e.cogGbp;
    put(col.cost, cost.toFixed(2));
    if (col.date >= 0 && !unq(c[col.date])) put(col.date, dmy(e.day));
    write(); rep.filled++; (near ? rep.nearest : rep.fixed).push({ sku, cost, qty: e.qty, from: e.sku });
  }
  return { text: out.join(nl) + (/\r?\n$/.test(text) ? nl : ''), report: rep };
}

// The shipments in an STK Update List: each row is one batch (SKU, FBA shipment ID, units, date)
function stkShipments(text) {
  text = String(text || '').replace(/^﻿/, ''); const lines = splitLines(text); let hi = -1, d = '\t', hdr = [];
  for (let i = 0; i < Math.min(lines.length, 15); i++) { for (const dl of ['\t', ',', ';']) { const c = parseLine(lines[i], dl); if (c.length > 3 && c.some(h => norm(h) === 'SKU')) { hi = i; d = dl; hdr = c; break; } } if (hi >= 0) break; }
  if (hi < 0) return [];
  const ci = re => hdr.findIndex(h => re.test(norm(h))); const cs = hdr.findIndex(h => norm(h) === 'SKU'), cq = ci(/^PURCHASED_QTY/), cship = ci(/^SHIPMENTID/), cd = ci(/^PURCHASE_DATE/);
  if (cship < 0 || cq < 0) return [];
  const pd = v => { const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(v); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : null; };
  const out = []; for (let i = hi + 1; i < lines.length; i++) { if (!lines[i].trim()) continue; const c = parseLine(lines[i], d); const ship = unq(c[cship]).toUpperCase(); const sku = unq(c[cs]); const qty = Math.trunc(+unq(c[cq])) || 0; if (/^FBA[A-Z0-9]{6,}$/.test(ship) && sku && qty > 0) out.push({ ship, sku, qty, day: cd >= 0 ? pd(unq(c[cd])) : null }); }
  return out;
}

// A reference list for Discord / download: what the hub will put into STK
function refCsv(entries) {
  const head = 'SKU,ASIN,Title,Quantity,COG inc VAT (GBP),Order date';
  return [head, ...entries.map(e => [e.sku, e.asin, '"' + String(e.title || '').replace(/"/g, '""').slice(0, 150) + '"', e.qty, (e.cogGbp ?? '').toString(), e.day ? dmy(e.day) : ''].join(','))].join('\n') + '\n';
}

module.exports = { stkShipments, cogMap, parseSku, fillUpdateList, refCsv, yymmdd, dmy };
