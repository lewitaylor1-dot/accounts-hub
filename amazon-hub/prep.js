// Prep run: the same five steps as the Amazon Listing menu in your sheet, done in the hub.
//   1 Review    every order line in the run, with COG, Buy Box, Amazon fees and estimated profit; Keep or Cancel per line
//   2 Cancel    the lines marked Cancel are queued for HubAIO, which cancels that item in that order and checks it
//   3 Needs adding   kept items not listed yet: one row per ASIN, price / DG / VAT code / SKU
//   4 List      creates the FBA offers on Amazon (Seller API), after a dry run with Amazon
//   5 Finalise  one row per ASIN written to your Master Sheet (Date ordered, Accounts, Title, ASIN, SKU, Retailer, Qty, Total)
// Your sheet's own tabs are never touched: the only thing written to the sheet is step 5's rows.
'use strict';
const { fixItems } = require('./qty');

module.exports = function makePrep({ db, now, sp, shortN, cogQueue }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS prep_lines(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, purchase_id INTEGER NOT NULL, asin TEXT NOT NULL, decision TEXT, decided_at TEXT, action_id INTEGER, final_at TEXT, final_sku TEXT, PRIMARY KEY(user_id, purchase_id, asin));
CREATE TABLE IF NOT EXISTS prep_fees(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT NOT NULL, asin TEXT NOT NULL, price REAL, fees REAL, at TEXT NOT NULL, PRIMARY KEY(user_id, mkt, asin));`);
  for (const sql of ['ALTER TABLE settings ADD COLUMN master_tab TEXT', 'ALTER TABLE settings ADD COLUMN vat_reg INTEGER DEFAULT 1', 'ALTER TABLE settings ADD COLUMN min_profit REAL DEFAULT 1', 'ALTER TABLE settings ADD COLUMN min_roi REAL DEFAULT 20']) { try { db.exec(sql); } catch (e) { /* already there */ } }
  const ukToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  const addDays = (s, n) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
  const yymmdd = d => String(d).slice(2, 4) + String(d).slice(5, 7) + String(d).slice(8, 10);
  const r2 = n => Math.round(n * 100) / 100;
  const RETAILER = { uk: 'Amazon.co.uk', de: 'Amazon.de', fr: 'Amazon.fr', it: 'Amazon.it', es: 'Amazon.es', nl: 'Amazon.nl' };
  const settings = uid => db.prepare('SELECT * FROM settings WHERE user_id=?').get(uid) || {};

  // every line in the run: orders from the last 35 days that aren't cancelled, ignored or finalised yet
  for (const q of ['ALTER TABLE prep_lines ADD COLUMN dec_unit REAL', 'ALTER TABLE prep_lines ADD COLUMN dec_qty INTEGER']) { try { db.exec(q); } catch (e) { } } // the COG and quantity you decided on
  const moved = (a, b) => a != null && b != null && Math.abs(a - b) > Math.max(0.05, Math.abs(b) * 0.02); // more than 5p or 2%
  function runLines(uid) {
    const today = ukToday(); const S = settings(uid); const eur = S.eur_gbp ?? 0.86;
    const dec = new Map(db.prepare('SELECT * FROM prep_lines WHERE user_id=?').all(uid).map(r => [r.purchase_id + '|' + r.asin, r]));
    const accts = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(uid).map(a => [a.id, a]));
    const act = db.prepare('SELECT status, done_at, picked_at, message FROM sell_actions WHERE id=? AND user_id=?');
    let SY = {}; try { for (const r of db.prepare('SELECT account_id, domain, orders_synced_at FROM sync').all()) SY[r.account_id + '|' + r.domain] = r.orders_synced_at; } catch (e) { } // when each account's orders were last read
    const rows = db.prepare(`SELECT id, account_id, domain, order_id, order_date, first_seen, delivery_date, delivered, items, total, currency, promo, shipping, kind, status, cancelled, updated_at FROM purchases
      WHERE user_id=? AND COALESCE(order_date, substr(first_seen,1,10))>=? AND status NOT IN ('ignored','removed') ORDER BY order_date DESC, id DESC`).all(uid, addDays(today, -35));
    const out = [];
    for (const p of rows) {
      const it = fixItems(p); if (!it.length) continue;
      const allPriced = it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * (+i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1;
      const fx = p.currency === 'EUR' ? eur : 1; const a = accts[p.account_id] || {};
      it.forEach((i, n) => {
        const asin = String(i.asin || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) return;
        const d = dec.get(p.id + '|' + asin); if (d && d.final_at) return;
        const x = d && d.action_id ? act.get(d.action_id, uid) : null;
        if (p.cancelled && !(d && d.decision === 'cancel')) return; // cancelled elsewhere: not part of the run
        const q = +i.qty || 1; const line = i.qtySrc === 'check' ? null : p.total != null ? p.total * base[n] / sum : (i.unitPrice != null ? i.unitPrice * q : null);
        const arrived = !!p.delivered || (p.delivery_date && p.delivery_date < today);
        out.push({ key: p.id + '|' + asin, pid: p.id, asin, title: i.title || '', accountId: p.account_id, account: shortN(a) || a.label || '', email: a.email || '', domain: p.domain, orderId: p.order_id,
          orderDate: p.order_date || String(p.first_seen || '').slice(0, 10), arrive: p.delivery_date || null, arrived, sns: p.kind === 'sns', qty: q, qtyCheck: i.qtySrc === 'check',
          total: line == null ? null : r2(line * fx), unit: line == null ? null : r2(line * fx / q), currency: p.currency || 'GBP', cancelled: !!p.cancelled,
          readAt: p.updated_at || null, acctReadAt: SY[p.account_id + '|' + p.domain] || null, decision: d ? d.decision : null, cancellable: !arrived && !p.cancelled, changed: null,
          action: x ? { status: x.done_at ? x.status : x.picked_at ? (Date.now() - Date.parse(x.picked_at) > 20 * 60e3 ? 'stalled' : 'working') : 'queued', message: x.message || '' } : null });
        { const L = out[out.length - 1]; // a Keep/Cancel you set, but the order's COG or quantity has changed since (e.g. after a Re-read): the decision is put back to undecided until you look again
          if (d && d.decision && !x) { const nowU = L.unit, nowQ = L.qty;
            if (d.dec_qty == null) db.prepare('UPDATE prep_lines SET dec_unit=?, dec_qty=? WHERE user_id=? AND purchase_id=? AND asin=?').run(nowU, nowQ, uid, p.id, asin); // decided before this was tracked: take today's figures as the ones you saw
            else if (d.dec_qty !== nowQ || moved(nowU, d.dec_unit)) { L.changed = { was: d.decision, fromUnit: d.dec_unit, toUnit: nowU, fromQty: d.dec_qty, toQty: nowQ }; L.decision = null; } } }
      });
    }
    return out;
  }

  function view(uid) {
    const S = settings(uid); const lines = runLines(uid); const asins = [...new Set(lines.map(l => l.asin))];
    const fees = Object.fromEntries(db.prepare("SELECT asin, price, fees, at FROM prep_fees WHERE user_id=? AND mkt='uk'").all(uid).map(r => [r.asin, r]));
    const bb = Object.fromEntries(db.prepare("SELECT asin, buybox, buybox_at, price, sku, dg, ptc, max_qty, batteries FROM sp_prices WHERE user_id=? AND mkt='uk'").all(uid).map(r => [r.asin, r]));
    const listed = {}; for (const r of db.prepare("SELECT asin, sku, status, price, qty FROM sp_listings WHERE user_id=? AND mkt='uk' AND asin IS NOT NULL").all(uid)) (listed[r.asin] ||= []).push(r);
    let stock = null; try { stock = sp().stockMap(uid); } catch (e) { stock = null; }
    let spReady = false; let dgOptions = {}, ptcOptions = {}; try { const v = sp().view(uid, 'uk'); spReady = !!v.set; dgOptions = v.dgOptions; ptcOptions = v.ptcOptions; } catch (e) { spReady = false; }
    const items = {};
    for (const a of asins) {
      const f = fees[a] || {}; const b = bb[a] || {}; const L = listed[a] || [];
      const active = L.find(x => /active/i.test(x.status || '')) || null;
      items[a] = { price: f.price ?? b.buybox ?? null, fees: f.fees ?? null, pricedAt: f.at || b.buybox_at || null,
        listed: L.length ? { sku: (active || L[0]).sku, status: (active || L[0]).status || '', active: !!active } : null,
        held: stock && stock.items[a] ? (stock.items[a].available || 0) + (stock.items[a].inbound || 0) : null,
        draft: { price: b.price ?? null, sku: b.sku || null, dg: b.dg || '', ptc: b.ptc || '', maxQty: b.max_qty || null, batteries: b.batteries || '' } };
    }
    return { lines, items, vatReg: S.vat_reg == null ? true : !!S.vat_reg, minProfit: S.min_profit ?? 1, minRoi: S.min_roi ?? 20, masterTab: S.master_tab || 'Master Sheet',
      sheet: !!(S.sheet_url && S.sheet_secret), spReady, dgOptions, ptcOptions, today: ukToday() };
  }

  function setOpts(uid, b) {
    db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(uid);
    if (b.vatReg !== undefined) db.prepare('UPDATE settings SET vat_reg=? WHERE user_id=?').run(b.vatReg ? 1 : 0, uid);
    if (b.masterTab !== undefined) { const t = String(b.masterTab || '').trim().slice(0, 80); if (!t) throw new Error('Enter the tab name'); db.prepare('UPDATE settings SET master_tab=? WHERE user_id=?').run(t, uid); }
    if (b.minProfit !== undefined) { const v = +b.minProfit; if (!(v >= 0 && v < 1000)) throw new Error('Minimum profit: a number of pounds'); db.prepare('UPDATE settings SET min_profit=? WHERE user_id=?').run(v, uid); }
    if (b.minRoi !== undefined) { const v = +b.minRoi; if (!(v >= 0 && v < 1000)) throw new Error('Minimum ROI: a percentage'); db.prepare('UPDATE settings SET min_roi=? WHERE user_id=?').run(v, uid); }
    return { ok: true };
  }

  const parseKeys = keys => (Array.isArray(keys) ? keys : []).slice(0, 2000).map(k => /^(\d+)\|([A-Z0-9]{10})$/.exec(String(k))).filter(Boolean).map(m => ({ pid: +m[1], asin: m[2] }));
  function decide(uid, keys, decision) {
    if (![null, 'keep', 'cancel'].includes(decision)) throw new Error('Keep or cancel');
    const own = db.prepare('SELECT 1 FROM purchases WHERE id=? AND user_id=?'); const t = now(); let n = 0;
    const cur = db.prepare('SELECT action_id FROM prep_lines WHERE user_id=? AND purchase_id=? AND asin=?'); let NOW = null; // the figures on screen right now, saved with the decision
    for (const k of parseKeys(keys)) {
      if (!own.get(k.pid, uid)) continue;
      const c = cur.get(uid, k.pid, k.asin); if (c && c.action_id && decision !== 'cancel') { // changed your mind before HubAIO started: take the cancel back
        const gone = db.prepare('DELETE FROM sell_actions WHERE id=? AND user_id=? AND picked_at IS NULL AND done_at IS NULL').run(c.action_id, uid).changes;
        const done = db.prepare("SELECT 1 FROM sell_actions WHERE id=? AND status IN ('done','requested')").get(c.action_id);
        if (!gone && done) continue; // already cancelled on Amazon: leave it
        db.prepare('UPDATE prep_lines SET action_id=NULL WHERE user_id=? AND purchase_id=? AND asin=?').run(uid, k.pid, k.asin);
      }
      const snap = (NOW ||= new Map(runLines(uid).map(l => [l.key, l]))).get(k.pid + '|' + k.asin) || {};
      db.prepare('INSERT INTO prep_lines(user_id,purchase_id,asin,decision,decided_at,dec_unit,dec_qty) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,purchase_id,asin) DO UPDATE SET decision=excluded.decision, decided_at=excluded.decided_at, dec_unit=excluded.dec_unit, dec_qty=excluded.dec_qty').run(uid, k.pid, k.asin, decision, t, decision ? snap.unit ?? null : null, decision ? snap.qty ?? null : null);
      n++;
    }
    return { ok: true, updated: n };
  }

  // step 2: one HubAIO job per line marked Cancel; HubAIO opens that order's Cancel items page and ticks only that ASIN
  function cancel(uid, keys) {
    const want = new Set(parseKeys(keys).map(k => k.pid + '|' + k.asin));
    const L = runLines(uid).filter(l => want.has(l.key) && l.decision === 'cancel' && !l.action && l.cancellable);
    if (!L.length) return { ok: true, queued: 0, accounts: 0 };
    const t = now(); const batch = 'prep|' + t;
    const ins = db.prepare('INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,qty,lock,arrive,batch,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const l of L) {
      const r = ins.run(uid, l.accountId, l.domain, 'cancel_items', l.asin, l.orderId, null, l.qty, null, l.arrive, batch, t);
      db.prepare('UPDATE prep_lines SET action_id=? WHERE user_id=? AND purchase_id=? AND asin=?').run(Number(r.lastInsertRowid), uid, l.pid, l.asin);
    }
    for (const acc of [...new Set(L.map(l => l.accountId))]) {
      if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc))
        db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(uid, acc, t);
    }
    return { ok: true, queued: L.length, accounts: new Set(L.map(l => l.accountId)).size };
  }

  // cancels that didn't go through (couldn't confirm, item not found, signed out, robot check, error): send them to HubAIO again.
  // Too late (already dispatched) isn't retried. The old attempt is kept as 'retried'; HubAIO checks first, so nothing is cancelled twice.
  const RETRYABLE = ['unconfirmed', 'not_found', 'signed_out', 'blocked', 'error'];
  function retry(uid, keys) {
    const want = keys && keys.length ? new Set(parseKeys(keys).map(k => k.pid + '|' + k.asin)) : null;
    const L = runLines(uid).filter(l => (!want || want.has(l.key)) && l.decision === 'cancel' && l.cancellable && l.action && RETRYABLE.includes(l.action.status));
    if (!L.length) return { ok: true, queued: 0, accounts: 0 };
    const t = now(); const batch = 'prep|retry|' + t;
    const ins = db.prepare('INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,qty,lock,arrive,batch,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const l of L) {
      const old = db.prepare('SELECT action_id FROM prep_lines WHERE user_id=? AND purchase_id=? AND asin=?').get(uid, l.pid, l.asin);
      const r = ins.run(uid, l.accountId, l.domain, 'cancel_items', l.asin, l.orderId, null, l.qty, null, l.arrive, batch, t);
      if (old && old.action_id) db.prepare("UPDATE sell_actions SET status='retried' WHERE id=? AND user_id=?").run(old.action_id, uid);
      db.prepare('UPDATE prep_lines SET action_id=? WHERE user_id=? AND purchase_id=? AND asin=?').run(Number(r.lastInsertRowid), uid, l.pid, l.asin);
    }
    for (const acc of [...new Set(L.map(l => l.accountId))]) {
      if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc))
        db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(uid, acc, t);
    }
    return { ok: true, queued: L.length, accounts: new Set(L.map(l => l.accountId)).size };
  }

  // Buy Box (Seller API pricing) and Amazon's own FBA fee estimate at that price, for the profit column
  async function prices(uid, asins) {
    asins = [...new Set((asins || []).map(a => String(a).toUpperCase()).filter(a => /^[A-Z0-9]{10}$/.test(a)))].slice(0, 200);
    if (!asins.length) return { ok: true, items: {} };
    const bb = await sp().buyBox(uid, 'uk', asins);
    const withPrice = asins.filter(a => bb.prices[a] > 0);
    const fees = withPrice.length ? await sp().fees(uid, 'uk', withPrice.map(a => ({ asin: a, price: bb.prices[a] }))) : {};
    const up = db.prepare('INSERT INTO prep_fees(user_id,mkt,asin,price,fees,at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET price=excluded.price, fees=excluded.fees, at=excluded.at');
    const items = {}; const t = now();
    for (const a of asins) { const p = bb.prices[a] ?? null; const f = fees[a] ?? null; up.run(uid, 'uk', a, p, f, t); items[a] = { price: p, fees: f, pricedAt: t }; }
    return { ok: true, items, feeErrors: Object.keys(fees).length < withPrice.length ? withPrice.length - Object.keys(fees).length : 0 };
  }

  // step 5: the rows for the Master Sheet, one per ASIN, from kept lines not finalised yet
  function finalRows(uid, keys) {
    const want = keys ? new Set(parseKeys(keys).map(k => k.pid + '|' + k.asin)) : null;
    const V = view(uid); const L = V.lines.filter(l => l.decision === 'keep' && (!want || want.has(l.key)));
    const recent = new Set(db.prepare("SELECT asin FROM sp_uploads WHERE user_id=? AND mkt='uk' AND preview=0 AND status='ACCEPTED' AND at>?").all(uid, new Date(Date.now() - 14 * 864e5).toISOString()).map(r => r.asin));
    const by = {}; for (const l of L) (by[l.asin] ||= []).push(l);
    return Object.entries(by).map(([asin, ls]) => {
      const it = V.items[asin] || {}; const first = ls.map(l => l.orderDate).filter(Boolean).sort()[0] || V.today;
      const listedAs = it.listed ? (recent.has(asin) && !it.listed.active ? 'NEW LISTING' : it.listed.active ? 'already selling' : 'listed, inactive') : 'not listed yet';
      const sku = it.listed ? it.listed.sku : (it.draft && it.draft.sku) || (yymmdd(ls.map(l => l.orderDate).filter(Boolean).sort().pop() || V.today) + '-' + asin);
      const total = ls.every(l => l.total != null) ? r2(ls.reduce((n, l) => n + l.total, 0)) : null;
      return { asin, listed: listedAs, orders: new Set(ls.map(l => l.pid)).size, date: first, accounts: [...new Set(ls.map(l => l.account).filter(Boolean))].join(', '),
        title: ls.find(l => l.title)?.title || '', sku, retailer: [...new Set(ls.map(l => RETAILER[l.domain] || l.domain))].join(', '), qty: ls.reduce((n, l) => n + l.qty, 0), total,
        keys: ls.map(l => l.key), pids: [...new Set(ls.map(l => l.pid))] };
    }).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  }

  async function finalise(uid, keys) {
    const S = settings(uid); if (!S.sheet_url || !S.sheet_secret) throw new Error('Connect your Google Sheet first (menu › Sheet setup)');
    const rows = finalRows(uid, keys); if (!rows.length) throw new Error('Nothing kept to finalise');
    const tab = S.master_tab || 'Master Sheet';
    const date = d => '=DATE(' + +d.slice(0, 4) + ',' + +d.slice(5, 7) + ',' + +d.slice(8, 10) + ')'; // a real date in the sheet, not text
    const sheetRows = rows.map(r => ['', '', date(r.date), r.accounts, r.title, r.asin, r.sku, r.retailer, r.qty, r.total == null ? '' : r.total]);
    const keysOut = rows.map(r => 'prep|' + r.asin + '|' + r.pids.slice().sort((x, y) => x - y).join('.')).map(k => k.slice(0, 80));
    const body = { secret: S.sheet_secret, tab, action: 'append', rows: sheetRows, keys: keysOut, cols: [3, 4, 5, 6, 7, 8, 9, 10], keyCol: 3 };
    let out;
    try {
      const r = await fetch(S.sheet_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: AbortSignal.timeout(45000) });
      const text = await r.text(); try { out = JSON.parse(text); } catch (e) { throw new Error('Your sheet script didn\'t reply properly (HTTP ' + r.status + '). Check Sheet setup: the test there should pass.'); }
    } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'The sheet took too long to reply. Try again.' : e.message); }
    if (!out.ok) throw new Error(out.error || 'The sheet script refused the rows');
    const t = now(); const st = db.prepare('UPDATE prep_lines SET final_at=?, final_sku=? WHERE user_id=? AND purchase_id=? AND asin=?');
    for (const r of rows) for (const k of parseKeys(r.keys)) st.run(t, r.sku, uid, k.pid, k.asin);
    try { cogQueue(uid, rows.map(r => ({ sku: r.sku, asin: r.asin, qty: r.qty, total: r.total, date: r.date, title: r.title, runAt: t })), 'Prep run (hub)'); } catch (e) { /* STK COG list is a nice-to-have */ } // the same SKU, qty and cost as the rows in your sheet
    return { ok: true, rows: rows.length, added: out.added ?? rows.length, skipped: out.skipped || 0, tab };
  }

  // older lines you've already dealt with some other way: out of the run, nothing else changes
  function clear(uid, keys) {
    const t = now(); let n = 0;
    for (const k of parseKeys(keys)) n += Number(db.prepare("INSERT INTO prep_lines(user_id,purchase_id,asin,decision,decided_at,final_at) VALUES(?,?,?,'skip',?,?) ON CONFLICT(user_id,purchase_id,asin) DO UPDATE SET final_at=excluded.final_at, decision=COALESCE(prep_lines.decision,'skip')").run(uid, k.pid, k.asin, t, t).changes || 0);
    return { ok: true, cleared: n };
  }

  // undo a clear: only lines that were cleared (never ones really finalised to the sheet)
  function unclear(uid, keys) {
    let n = 0;
    for (const k of parseKeys(keys)) n += Number(db.prepare("UPDATE prep_lines SET final_at=NULL, decision=CASE WHEN decision='skip' THEN NULL ELSE decision END WHERE user_id=? AND purchase_id=? AND asin=? AND final_sku IS NULL AND final_at IS NOT NULL").run(uid, k.pid, k.asin).changes);
    return { ok: true, restored: n };
  }

  // one-off repair: SKUs queued for STK by earlier Prep runs used every order of that ASIN on that day; requeue them as the rows that were actually finalised
  function requeueFinal(uid) {
    const eur = settings(uid).eur_gbp ?? 0.86; const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const L = db.prepare('SELECT purchase_id, asin, final_at, final_sku FROM prep_lines WHERE user_id=? AND final_at>? AND final_sku IS NOT NULL').all(uid, since);
    const groups = {}; for (const l of L) (groups[l.final_at + '|' + l.final_sku] ||= []).push(l);
    const getP = db.prepare('SELECT * FROM purchases WHERE id=? AND user_id=?'); let n = 0;
    for (const ls of Object.values(groups)) {
      let qty = 0, total = 0, priced = true, date = null, title = ''; const asin = ls[0].asin;
      for (const l of ls) { const p = getP.get(l.purchase_id, uid); if (!p) continue; const it = fixItems(p); const allPriced = it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * (+i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1; const fx = p.currency === 'EUR' ? eur : 1;
        it.forEach((i, k) => { if (String(i.asin || '').toUpperCase() !== l.asin) return; const q = +i.qty || 1; const line = i.qtySrc === 'check' ? null : p.total != null ? p.total * base[k] / sum : (i.unitPrice != null ? i.unitPrice * q : null);
          qty += q; if (line == null) priced = false; else total += line * fx; if (!title && i.title) title = i.title; const d = p.order_date || String(p.first_seen || '').slice(0, 10); if (!date || d < date) date = d; }); }
      if (!qty) continue;
      const at = Date.parse(ls[0].final_at);
      for (const r of db.prepare("SELECT sku, added_at FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL AND cost IS NULL AND substr(sku, -10)=?").all(uid, asin)) if (Math.abs(Date.parse(r.added_at) - at) < 15 * 60e3) db.prepare('DELETE FROM cog_pending WHERE user_id=? AND sku=?').run(uid, r.sku);
      n += cogQueue(uid, [{ sku: ls[0].final_sku, asin, qty, total: priced ? r2(total) : null, date, title, runAt: ls[0].final_at }], 'Prep run (hub)', true);
    }
    return n;
  }
  // what the Today tile and the morning Discord count: the Prep run's own lines (not finalised, not cleared, not being cancelled) arriving by tomorrow
  function due(uid) {
    const tomorrow = addDays(ukToday(), 1); const L = runLines(uid).filter(l => l.arrive && l.arrive <= tomorrow && l.decision !== 'cancel' && l.decision !== 'skip');
    return { orders: new Set(L.map(l => l.pid)).size, lines: L.length, total: r2(L.reduce((t, l) => t + (l.total || 0), 0)), old: L.filter(l => l.arrive < addDays(ukToday(), -3)).length };
  }
  return { view, due, setOpts, decide, cancel, retry, prices, finalRows, finalise, clear, unclear, requeueFinal };
};
