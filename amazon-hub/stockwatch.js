// Shipments tab and stock alerts, both from data the SP-API sync already reads.
//  - Shipments: every FBA inbound shipment, what's in it, and when it was created, shipped, arrived at Amazon and closed
//    (status changes are recorded by spapi.js every 30 minutes). New shipments and arrivals are posted to your main Discord channel.
//  - Stock alerts: FBA stock with no sale in 14 days (and in stock for at least 14 days). Posted once to Discord; from the
//    Stock health page you can "re-alert me in N days if no sales". A sale clears the alert.
'use strict';
module.exports = ({ db, now, discordPost, buyBox, cogOf }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS sp_stockwatch(user_id INTEGER NOT NULL, mkt TEXT NOT NULL, asin TEXT NOT NULL, first_stock_at TEXT, alerted_at TEXT, snooze_until TEXT, snooze_set_at TEXT, snooze_days INTEGER, PRIMARY KEY(user_id, mkt, asin));
    CREATE TABLE IF NOT EXISTS sw_state(user_id INTEGER PRIMARY KEY, hub_url TEXT, alert_day TEXT, ship_baseline TEXT, no_sale_days INTEGER DEFAULT 14);`);
  try { db.exec('ALTER TABLE sw_state ADD COLUMN v2 INTEGER'); } catch (e) { }
  // 13.5.73: the first alert went out before the sales sync had filled in last-sale dates; start the alerts again from clean data
  for (const r of db.prepare('SELECT user_id FROM sw_state WHERE v2 IS NULL').all()) { db.prepare('UPDATE sp_stockwatch SET alerted_at=NULL WHERE user_id=?').run(r.user_id); db.prepare('UPDATE sw_state SET v2=1, alert_day=NULL WHERE user_id=?').run(r.user_id); }
  const DAY = 864e5; const ago = iso => iso ? (Date.now() - Date.parse(iso)) / DAY : null;
  const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  const ukHour = () => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }).format(new Date());
  const state = uid => { db.prepare('INSERT OR IGNORE INTO sw_state(user_id) VALUES(?)').run(uid); return db.prepare('SELECT * FROM sw_state WHERE user_id=?').get(uid); };
  const hook = uid => (db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(uid) || {}).discord_url || null;
  const link = (uid, view) => { const u = state(uid).hub_url; return u ? u + '/#' + view : null; };
  function seenHost(uid, host) { if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) db.prepare('UPDATE sw_state SET hub_url=? WHERE user_id=?').run((/^(localhost|127\.)/.test(host) ? 'http://' : 'https://') + host, uid); }

  // ---------- Shipments ----------
  const ARRIVED = ['DELIVERED', 'CHECKED_IN', 'RECEIVING']; const SHIPPED = ['SHIPPED', 'IN_TRANSIT'];
  function itemInfo(uid) { const m = new Map();
    for (const r of db.prepare('SELECT sku, asin, title FROM sp_listings WHERE user_id=?').all(uid)) m.set(String(r.sku).toUpperCase(), { asin: r.asin, title: r.title });
    for (const r of db.prepare('SELECT sku, asin, title FROM sp_inventory WHERE user_id=?').all(uid)) if (!m.has(String(r.sku).toUpperCase()) || !m.get(String(r.sku).toUpperCase()).title) m.set(String(r.sku).toUpperCase(), { asin: r.asin, title: r.title });
    return m; }
  function shipments(uid) {
    const ev = new Map(); for (const e of db.prepare('SELECT shipment_id, status, at FROM sp_inbound_events WHERE user_id=? ORDER BY at').all(uid)) { const L = ev.get(e.shipment_id) || []; L.push({ status: e.status, at: e.at }); ev.set(e.shipment_id, L); }
    const info = itemInfo(uid); const items = new Map();
    for (const it of db.prepare('SELECT shipment_id, sku, shipped, received FROM sp_inbound_items WHERE user_id=?').all(uid)) { const L = items.get(it.shipment_id) || []; const x = info.get(String(it.sku).toUpperCase()) || {}; L.push({ sku: it.sku, asin: x.asin || null, title: x.title || '', shipped: it.shipped || 0, received: it.received }); items.set(it.shipment_id, L); }
    return db.prepare('SELECT * FROM sp_inbound WHERE user_id=?').all(uid).map(s => {
      const E = ev.get(s.shipment_id) || []; const first = st => (E.find(e => st.includes(e.status)) || {}).at || null; const L = (items.get(s.shipment_id) || []).sort((a, b) => b.shipped - a.shipped);
      const hasRec = L.some(i => i.received != null);
      return { id: s.shipment_id, name: s.name || '', status: s.status || '', fc: s.fc || '', created: s.name_day || (E[0] || {}).at || s.first_seen, firstSeen: s.first_seen,
        shippedAt: first(SHIPPED), arrivedAt: first(ARRIVED), closedAt: first(['CLOSED']), events: E, items: L, skus: L.length,
        unitsShipped: L.reduce((n, i) => n + i.shipped, 0), unitsReceived: hasRec ? L.reduce((n, i) => n + (i.received || 0), 0) : null };
    }).sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));
  }
  // Discord: new shipment, arrived at Amazon, fully received. The first run only records what's there (no flood of old news).
  async function postShipEvents(uid) {
    const st = state(uid); const pending = db.prepare('SELECT * FROM sp_inbound_events WHERE user_id=? AND posted_at IS NULL ORDER BY at').all(uid); if (!pending.length) return 0;
    const mark = db.prepare('UPDATE sp_inbound_events SET posted_at=? WHERE user_id=? AND shipment_id=? AND status=?');
    if (!st.ship_baseline) { for (const e of pending) mark.run(now(), uid, e.shipment_id, e.status); db.prepare('UPDATE sw_state SET ship_baseline=? WHERE user_id=?').run(now(), uid); return 0; }
    const url = hook(uid); const S = new Map(shipments(uid).map(s => [s.id, s])); let n = 0;
    for (const e of pending) {
      const s = S.get(e.shipment_id); mark.run(now(), uid, e.shipment_id, e.status); if (!s || !url) continue;
      const prior = s.events.filter(x => x.at < e.at || (x.at === e.at && x.status !== e.status));
      let title = null, color = 0x8A94A6;
      if (prior.length === 0 && !['CANCELLED', 'DELETED', 'ERROR'].includes(e.status)) { title = '📦 New shipment · ' + (s.name || s.id); color = 0x5B8DEF; }
      else if (ARRIVED.includes(e.status) && !prior.some(x => ARRIVED.includes(x.status) || x.status === 'CLOSED')) { title = '🏭 Arrived at Amazon · ' + (s.name || s.id); color = 0xE0A43A; }
      else if (e.status === 'CLOSED') { title = '✅ Fully received · ' + (s.name || s.id); color = 0x3FA66B; }
      if (!title) continue;
      const short = s.unitsReceived != null && s.unitsReceived < s.unitsShipped ? ' · **' + (s.unitsShipped - s.unitsReceived) + ' short**' : '';
      const lines = s.items.slice(0, 12).map(i => '`' + (i.asin || i.sku) + '` ×' + i.shipped + (i.received != null && e.status !== 'WORKING' ? ' (received ' + i.received + ')' : '') + ' ' + String(i.title || '').slice(0, 50)).join('\n') + (s.items.length > 12 ? '\n…and ' + (s.items.length - 12) + ' more' : '');
      const L = link(uid, 'shipments');
      await discordPost(url, { username: 'Accounts Hub', embeds: [{ title, color, url: L || undefined, description: s.id + (s.fc ? ' → ' + s.fc : '') + ' · ' + s.skus + ' SKU' + (s.skus === 1 ? '' : 's') + ' · ' + s.unitsShipped + ' units' + (s.unitsReceived != null && e.status === 'CLOSED' ? ' · ' + s.unitsReceived + ' received' : '') + short + '\n\n' + lines, timestamp: new Date().toISOString() }] }).catch(() => { });
      n++;
    }
    return n;
  }

  // ---------- Stock health ----------
  // one row per product (ASIN) with FBA stock: available, inbound, last sale, units in 14 / 30 days, alert state
  function stockRows(uid) {
    const st = state(uid); const LIMIT = st.no_sale_days || 14; const agg = new Map();
    for (const r of db.prepare('SELECT mkt, asin, sku, title, available, inbound, reserved FROM sp_inventory WHERE user_id=? AND asin IS NOT NULL').all(uid)) {
      const k = r.mkt + '|' + r.asin; const a = agg.get(k) || { mkt: r.mkt, asin: r.asin, title: r.title || '', skus: [], available: 0, inbound: 0, reserved: 0 };
      a.skus.push(r.sku); a.available += r.available || 0; a.inbound += r.inbound || 0; a.reserved += r.reserved || 0; if (!a.title && r.title) a.title = r.title; agg.set(k, a); }
    const sales = new Map(db.prepare('SELECT mkt, asin, units30 FROM sp_sales WHERE user_id=?').all(uid).map(r => [r.mkt + '|' + r.asin, r.units30 || 0]));
    const last = new Map(db.prepare('SELECT mkt, asin, last_at, units14 FROM sp_lastsale WHERE user_id=?').all(uid).map(r => [r.mkt + '|' + r.asin, r]));
    const sw = new Map(db.prepare('SELECT * FROM sp_stockwatch WHERE user_id=?').all(uid).map(r => [r.mkt + '|' + r.asin, r]));
    const t = now(); const rows = [];
    const salesReady = !!db.prepare('SELECT 1 FROM sp_lastsale WHERE user_id=? AND last_at IS NOT NULL LIMIT 1').get(uid); // no alerts until the sales sync has filled in last-sale dates
    const firstRun = !sw.size; const base = firstRun ? new Date(Date.now() - 30 * DAY).toISOString() : t; // first time: stock already there counts as long-standing, so alerts work from day one
    for (const [k, a] of agg) {
      let w = sw.get(k);
      if (a.available > 0 && (!w || !w.first_stock_at)) { db.prepare('INSERT INTO sp_stockwatch(user_id,mkt,asin,first_stock_at) VALUES(?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET first_stock_at=excluded.first_stock_at').run(uid, a.mkt, a.asin, base); w = { ...(w || {}), first_stock_at: base }; }
      if (a.available <= 0 && w && w.first_stock_at) { db.prepare('UPDATE sp_stockwatch SET first_stock_at=NULL, alerted_at=NULL, snooze_until=NULL, snooze_set_at=NULL WHERE user_id=? AND mkt=? AND asin=?').run(uid, a.mkt, a.asin); w = null; } // sold out: start again next time
      const L = last.get(k) || {}; const lastAt = L.last_at || null;
      if (w && lastAt && ((w.alerted_at && lastAt > w.alerted_at) || (w.snooze_set_at && lastAt > w.snooze_set_at))) { db.prepare('UPDATE sp_stockwatch SET alerted_at=NULL, snooze_until=NULL, snooze_set_at=NULL WHERE user_id=? AND mkt=? AND asin=?').run(uid, a.mkt, a.asin); w = { ...w, alerted_at: null, snooze_until: null, snooze_set_at: null }; } // it sold: alert cleared
      const sinceSale = lastAt ? Math.floor(ago(lastAt)) : null; const inStockDays = w && w.first_stock_at ? Math.floor(ago(w.first_stock_at)) : null;
      const noSales = salesReady && !(sales.get(k) > 0 && !lastAt) && a.available > 0 && (sinceSale == null || sinceSale >= LIMIT) && inStockDays != null && inStockDays >= LIMIT; // in stock 14+ days (a restock gets 14 days' grace) and no sale in 14 days
      const snoozed = !!(w && w.snooze_until && w.snooze_until > t);
      if (!noSales && w && w.alerted_at && !w.snooze_until) { db.prepare('UPDATE sp_stockwatch SET alerted_at=NULL WHERE user_id=? AND mkt=? AND asin=?').run(uid, a.mkt, a.asin); w = { ...w, alerted_at: null }; } // selling again: a later slow patch alerts afresh
      if (w && w.snooze_until && w.snooze_until <= t && w.alerted_at) { db.prepare('UPDATE sp_stockwatch SET alerted_at=NULL, snooze_until=NULL WHERE user_id=? AND mkt=? AND asin=?').run(uid, a.mkt, a.asin); w = { ...w, alerted_at: null, snooze_until: null }; } // re-alert time reached, still no sale
      rows.push({ ...a, sold14: L.units14 || 0, sold30: sales.get(k) || 0, lastSale: lastAt, sinceSale, inStockDays, alert: noSales && !snoozed, snoozedUntil: snoozed ? w.snooze_until : null, snoozeDays: w && w.snooze_days || null, alertedAt: w && w.alerted_at || null });
    }
    priceUp(uid, rows);
    return rows.sort((x, y) => (y.alert - x.alert) || ((y.sinceSale ?? 999) - (x.sinceSale ?? 999)) || (y.available - x.available));
  }
  // ---- prices and cash: your list price, Amazon's Buy Box, cash tied up, and what to do about it ----
  const vatOn = uid => { try { const r = db.prepare('SELECT vat_reg FROM deal_rules WHERE user_id=?').get(uid); return !!(r && r.vat_reg); } catch (e) { return false; } };
  const estFees = p => 0.15 * p + 3.0; // estimate: 15% referral + a standard FBA fee
  const netAt = (uid, p, cog) => { const v = vatOn(uid); return p - (v ? p / 6 : 0) - estFees(p) - cog + (v ? cog / 6 : 0); };
  const breakEven = (uid, cog) => { const v = vatOn(uid); return (3.0 + cog * (v ? 5 / 6 : 1)) / ((v ? 5 / 6 : 1) - 0.15); };
  function priceUp(uid, rows) {
    const my = new Map(); for (const r of db.prepare('SELECT mkt, asin, price, status FROM sp_listings WHERE user_id=? AND asin IS NOT NULL').all(uid)) { const k = r.mkt + '|' + r.asin; const m = my.get(k) || { price: null, active: false }; if (r.price != null && (m.price == null || r.price < m.price)) m.price = r.price; if (!r.status || /active/i.test(r.status)) m.active = true; my.set(k, m); }
    const bb = new Map(db.prepare('SELECT mkt, asin, buybox, buybox_at FROM sp_prices WHERE user_id=?').all(uid).map(r => [r.mkt + '|' + r.asin, r]));
    let cog = new Map(); try { if (cogOf) for (const e of cogOf(uid).values()) if (e.asin && e.cogGbp != null && !cog.has(e.asin)) cog.set(e.asin, e.cogGbp); } catch (e) { }
    for (const r of rows) {
      const k = r.mkt + '|' + r.asin; const m = my.get(k) || {}; const b = bb.get(k) || {};
      r.myPrice = m.price ?? null; r.listed = !!m.active; r.buybox = b.buybox ?? null; r.buyboxAt = b.buybox_at || null; r.cog = cog.get(r.asin) ?? null;
      r.cash = r.cog != null ? Math.round(r.cog * r.available * 100) / 100 : null;
      r.rec = r.alert || r.snoozedUntil ? advise(uid, r) : null;
    }
  }
  // one plain recommendation per product, most urgent first
  function advise(uid, r) {
    const f = n => '£' + n.toFixed(2); const be = r.cog != null ? breakEven(uid, r.cog) : null;
    if (!r.listed || r.myPrice == null) return { kind: 'fix', text: 'Listing isn\'t active or has no price: check it in Seller Central' };
    if (r.buybox == null) return { kind: 'fix', text: 'No Buy Box price found: the listing may be suppressed or out-priced, check it' };
    if (r.myPrice > r.buybox * 1.3) return { kind: 'fix', text: 'Your price ' + f(r.myPrice) + ' is ' + Math.round((r.myPrice / r.buybox - 1) * 100) + '% over the Buy Box ' + f(r.buybox) + ': looks like a pricing error' };
    if (r.myPrice > r.buybox + 0.01) { const ok = be == null || r.buybox >= be; return { kind: ok ? 'match' : 'hold', text: ok ? 'Match the Buy Box ' + f(r.buybox) + ' (you\'re ' + f(r.myPrice - r.buybox) + ' above)' + (r.cog != null ? ': still ' + f(netAt(uid, r.buybox, r.cog)) + ' profit a unit (est.)' : '') : 'Buy Box ' + f(r.buybox) + ' is under your breakeven ' + f(be) + ' (est.): hold for the price to recover, or sell elsewhere if cash is needed' }; }
    // you have the Buy Box price and it still isn't selling
    if (be != null && r.buybox < be) return { kind: 'hold', text: 'You\'re at the Buy Box but it\'s under breakeven ' + f(be) + ' (est.): hold, or clear it elsewhere (eBay) if you need the cash' };
    const step = Math.max(be ?? 0, r.myPrice * 0.95);
    if ((r.sinceSale ?? 99) >= 30 && r.available >= 20) return { kind: 'cut', text: 'At the Buy Box, no sale in 30+ days with ' + r.available + ' units: demand has dropped. Lower to ' + f(step) + (be != null ? ' (breakeven ' + f(be) + ')' : '') + ', and consider a removal or eBay for part of the stock' };
    return { kind: 'cut', text: 'At the Buy Box but not selling: try ' + f(step) + ' (5% lower)' + (be != null ? ', breakeven ' + f(be) + ' (est.)' : '') + ', and check the listing hasn\'t lost its images or reviews' };
  }
  let bbBusy = false;
  async function refreshPrices(uid) { // Buy Box for flagged items, at most every 6 hours each
    if (!buyBox || bbBusy) return 0; bbBusy = true;
    try { const rows = stockRows(uid).filter(r => r.alert || r.snoozedUntil); const stale = rows.filter(r => !r.buyboxAt || Date.now() - Date.parse(r.buyboxAt) > 6 * 3600e3).map(r => r.asin).slice(0, 200);
      if (stale.length) await buyBox(uid, 'uk', stale); return stale.length; } catch (e) { return 0; } finally { bbBusy = false; }
  }
  function stockView(uid) {
    refreshPrices(uid).catch(() => { }); const st = state(uid); const rows = stockRows(uid); const c = db.prepare('SELECT sales_at, inv_at FROM sp_creds WHERE user_id=?').get(uid) || {};
    const al = rows.filter(r => r.alert); const cashTied = al.reduce((n, r) => n + (r.cash || 0), 0); const noCog = al.filter(r => r.cog == null).length;
    return { cashTied: Math.round(cashTied * 100) / 100, noCog, salesReady: !!db.prepare('SELECT 1 FROM sp_lastsale WHERE user_id=? AND last_at IS NOT NULL LIMIT 1').get(uid), noSaleDays: st.no_sale_days || 14, salesAt: c.sales_at || null, invAt: c.inv_at || null, rows, alerts: rows.filter(r => r.alert).length, snoozed: rows.filter(r => r.snoozedUntil).length }; }
  function snooze(uid, b) {
    const asin = String(b.asin || '').toUpperCase(); const mkt = String(b.mkt || 'uk'); if (!/^[A-Z0-9]{10}$/.test(asin)) throw new Error('Bad ASIN');
    const days = Math.round(+b.days); if (b.clear) { db.prepare('UPDATE sp_stockwatch SET snooze_until=NULL, snooze_set_at=NULL, snooze_days=NULL WHERE user_id=? AND mkt=? AND asin=?').run(uid, mkt, asin); return stockView(uid); }
    if (!(days >= 1 && days <= 365)) throw new Error('Re-alert in 1 to 365 days');
    const t = now(); const until = new Date(Date.now() + days * DAY).toISOString();
    db.prepare('INSERT INTO sp_stockwatch(user_id,mkt,asin,snooze_until,snooze_set_at,snooze_days,alerted_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET snooze_until=excluded.snooze_until, snooze_set_at=excluded.snooze_set_at, snooze_days=excluded.snooze_days, alerted_at=COALESCE(sp_stockwatch.alerted_at, excluded.alerted_at)').run(uid, mkt, asin, until, t, days, t);
    return stockView(uid);
  }
  function setDays(uid, d) { d = Math.round(+d); if (!(d >= 3 && d <= 90)) throw new Error('3 to 90 days'); state(uid); db.prepare('UPDATE sw_state SET no_sale_days=? WHERE user_id=?').run(d, uid); return stockView(uid); }
  // daily (from 9am UK): one Discord message listing products newly flagged, then each is quiet until a sale or its re-alert date
  async function alertStock(uid, force) {
    const st = state(uid); if (!force && (st.alert_day === ukDay() || ukHour() < 9)) return 0;
    const c = db.prepare('SELECT sales_at FROM sp_creds WHERE user_id=?').get(uid) || {}; if (!force && !(c.sales_at && Date.now() - Date.parse(c.sales_at) < 3 * 3600e3)) return 0; // only on fresh sales data
    const rows = stockRows(uid).filter(r => r.alert && !r.alertedAt); db.prepare('UPDATE sw_state SET alert_day=? WHERE user_id=?').run(ukDay(), uid);
    if (!rows.length) return 0; const url = hook(uid); if (!url) return 0;
    const t = now(); const set = db.prepare('INSERT INTO sp_stockwatch(user_id,mkt,asin,alerted_at) VALUES(?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET alerted_at=excluded.alerted_at'); for (const r of rows) set.run(uid, r.mkt, r.asin, t);
    const L = link(uid, 'stockwatch'); const days = st.no_sale_days || 14;
    await discordPost(url, { username: 'Accounts Hub', embeds: [{ title: '🧊 Stock alert · ' + rows.length + ' product' + (rows.length === 1 ? '' : 's') + ' with no sales in ' + days + ' days' + (rows.some(r => r.cash != null) ? ' · £' + rows.reduce((n, r) => n + (r.cash || 0), 0).toFixed(0) + ' tied up' : ''), color: 0x5BC0EB, url: L || undefined,
      description: swDesc(rows.sort((a, b) => (b.cash ?? -1) - (a.cash ?? -1) || b.available - a.available).map(r => '`' + r.asin + '` · [SAS](' + sasUrl(r) + ') · **' + r.available + ' in stock** · ' + (r.sinceSale != null ? 'last sale ' + r.sinceSale + ' days ago' : 'no sale in 30+ days') + (r.myPrice != null || r.buybox != null ? ' · you £' + (r.myPrice ?? 0).toFixed(2) + ' / Buy Box ' + (r.buybox != null ? '£' + r.buybox.toFixed(2) : '–') : '') + (r.cash != null ? ' · £' + r.cash.toFixed(0) + ' tied up' : '') + '\n' + String(r.title || '').slice(0, 70) + (r.rec ? '\n→ ' + r.rec.text.slice(0, 140) : ''))) + (L ? '\n\n[Open Stock health](' + L + ') to set "re-alert me in N days if no sales"' : ''), timestamp: new Date().toISOString() }] }).catch(() => { });
    return rows.length;
  }
  // SellerAmp link with COG and the Buy Box (or your price) filled in
  function sasUrl(r) { const sale = r.buybox ?? r.myPrice; return 'https://sas.selleramp.com/sas/lookup?SasLookup%5Bsearch_term%5D=' + encodeURIComponent(r.asin) + (r.cog != null ? '&sas_cost_price=' + (+r.cog).toFixed(2) : '') + (sale != null ? '&sas_sale_price=' + (+sale).toFixed(2) : ''); }
  // whole items only, up to 12, inside Discord's limit; then "…and N more"
  function swDesc(items) { const out = []; let len = 0; for (const t of items) { if (out.length >= 12 || len + t.length + 40 > 3700) break; out.push(t); len += t.length + 1; } return out.join('\n') + (items.length > out.length ? '\n…and ' + (items.length - out.length) + ' more' : ''); }
  async function tick() {
    let users = []; try { users = db.prepare('SELECT user_id FROM sp_creds WHERE refresh_enc IS NOT NULL').all(); } catch (e) { return; }
    for (const { user_id: uid } of users) { try { await postShipEvents(uid); await refreshPrices(uid); await alertStock(uid); } catch (e) { console.error('stockwatch', e.message); } }
  }
  return { shipments, postShipEvents, stockRows, stockView, snooze, setDays, alertStock, seenHost, tick };
};
