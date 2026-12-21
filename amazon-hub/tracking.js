// Tracking: for one product (ASIN), every order of it across your accounts, and, for the orders you tick,
// the parcels read from Amazon by HubAIO (carrier, tracking number, update history, delivery time).
// A read is a 'tracking' job in the existing sell_actions queue: handed to that account's profile through
// /api/sell/actions and reported back through /api/sell/result (same sync token, same runner wake-up).
'use strict';
module.exports = ({ db, now }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS tracking(user_id INTEGER NOT NULL, account_id TEXT NOT NULL, domain TEXT NOT NULL, order_id TEXT NOT NULL,
    fetched_at TEXT NOT NULL, parcel_total INTEGER, parcels TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(user_id, account_id, domain, order_id))`);
  const MAX_PER_CLICK = 40, MAX_PARCELS = 150, MAX_EVENTS = 60, MAX_ITEMS = 30, NO_REPLY_MS = 25 * 60e3;
  const ASIN_RE = /\b(B0[A-Z0-9]{8})\b/;
  function asinFrom(q) {
    const s = String(q || '').trim().toUpperCase();
    const m = /\/(?:DP|GP\/PRODUCT|GP\/AW\/D)\/([A-Z0-9]{10})/.exec(s) || ASIN_RE.exec(s) || /^([A-Z0-9]{10})$/.exec(s);
    return m ? m[1] : null;
  }
  const str = (v, n) => v == null ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, n) || null;
  const key = (a, d, o) => a + '|' + d + '|' + o;
  const qtyOf = (items, asin) => (items || []).filter(i => String(i.asin || '').toUpperCase() === asin).reduce((s, i) => s + (Math.max(1, +i.qty || 1)), 0);

  // what the page shows for one order's tracking: from the stored result and the latest job
  function summary(row, job, asin, ordered) {
    const out = { state: 'none' };
    if (job && !job.done_at) {
      const since = Date.parse(job.created_at) || Date.now();
      out.state = Date.now() - since > NO_REPLY_MS ? 'noreply' : 'waiting';
      out.queuedAt = job.created_at;
    } else if (job && job.done_at && job.status !== 'done' && (!row || row.fetched_at < job.done_at)) {
      out.state = 'failed'; out.reason = job.message || job.status;
    }
    if (row && (out.state === 'none' || out.state === 'failed' && row.fetched_at >= (job && job.done_at || ''))) {
      let ps = []; try { ps = JSON.parse(row.parcels || '[]'); } catch (e) { }
      const mine = p => (p.items || []).filter(i => i.asin === asin).reduce((s, i) => s + (i.quantity || 0), 0);
      const inParcels = ps.reduce((s, p) => s + mine(p), 0);
      const delivered = ps.filter(p => p.deliveredAt).reduce((s, p) => s + mine(p), 0);
      const lastDel = ps.map(p => p.deliveredAt).filter(Boolean).map(d => [d.date, d.time].filter(Boolean).join(' ')).filter(Boolean).pop() || null;
      Object.assign(out, { state: 'done', fetchedAt: row.fetched_at, parcels: ps.length, parcelTotal: row.parcel_total ?? ps.length, errors: ps.filter(p => p.error).length,
        inParcels, delivered, ordered, match: inParcels === ordered, lastDelivered: lastDel });
    }
    return out;
  }

  // ---- the page: orders containing this ASIN, newest first ----
  function find(userId, q, filter) {
    const asin = asinFrom(q); if (!asin) throw new Error('Enter an ASIN (B0…) or an Amazon product link');
    const rows = db.prepare("SELECT p.id, p.account_id, p.domain, p.order_id, p.order_date, p.items, p.delivered, p.cancelled, p.delivery_date FROM purchases p JOIN accounts a ON a.id=p.account_id AND a.user_id=p.user_id WHERE p.user_id=? AND p.items LIKE ? ORDER BY p.order_date DESC, p.id DESC LIMIT 1000").all(userId, '%' + asin + '%');
    const trk = new Map(db.prepare('SELECT * FROM tracking WHERE user_id=?').all(userId).map(r => [key(r.account_id, r.domain, r.order_id), r]));
    const jobs = new Map(); for (const j of db.prepare("SELECT * FROM sell_actions WHERE user_id=? AND kind='tracking' ORDER BY id").all(userId)) jobs.set(key(j.account_id, j.domain, j.order_id), j);
    let orders = [];
    for (const r of rows) {
      let items = []; try { items = JSON.parse(r.items || '[]'); } catch (e) { } const qty = qtyOf(items, asin); if (!qty) continue;
      if (filter === 'undelivered' && (r.delivered || r.cancelled)) continue;
      if (filter === 'delivered' && !r.delivered) continue;
      const k = key(r.account_id, r.domain, r.order_id);
      orders.push({ id: r.id, accountId: r.account_id, domain: r.domain, orderId: r.order_id, date: r.order_date, qty, orderUnits: items.reduce((s, i) => s + Math.max(1, +i.qty || 1), 0), delivered: !!r.delivered, cancelled: !!r.cancelled, deliveryDate: r.delivery_date, tracking: summary(trk.get(k), jobs.get(k), asin, qty) });
    }
    return { asin, orders, withTracking: orders.filter(o => o.tracking.state === 'done').length };
  }

  // ---- "Get tracking for N selected": one job per order, never twice while one is waiting ----
  function queue(userId, list, asin) {
    asin = asinFrom(asin); if (!asin) throw new Error('Search for an ASIN first');
    list = [].concat(list || []); if (list.length > MAX_PER_CLICK) throw new Error('Up to ' + MAX_PER_CLICK + ' orders at a time: you picked ' + list.length);
    let queued = 0, already = 0; const accs = new Set(); const t = now();
    for (const o of list) {
      const p = db.prepare('SELECT account_id, domain, order_id FROM purchases WHERE user_id=? AND account_id=? AND domain=? AND order_id=?').get(userId, String(o.accountId || ''), String(o.domain || ''), String(o.orderId || ''));
      if (!p) continue; // not your order
      if (db.prepare("SELECT 1 FROM sell_actions WHERE user_id=? AND account_id=? AND domain=? AND order_id=? AND kind='tracking' AND done_at IS NULL").get(userId, p.account_id, p.domain, p.order_id)) { already++; continue; }
      db.prepare("INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,batch,created_at) VALUES(?,?,?,'tracking',?,?,?,?)").run(userId, p.account_id, p.domain, asin, p.order_id, 'track|' + t, t);
      queued++; accs.add(p.account_id);
    }
    for (const acc of accs) if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc))
      db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(userId, acc, t); // the runner opens that profile, as for cancels
    return { queued, already };
  }

  // ---- result from HubAIO (already checked: sync token, account belongs to the user, job queued for this account) ----
  function clean(d) {
    const parcels = [].concat((d && d.parcels) || []).slice(0, MAX_PARCELS).map((p, i) => ({
      index: Math.max(1, Math.trunc(+p.index) || i + 1),
      statusHeading: str(p.statusHeading, 200), statusDetail: str(p.statusDetail, 300),
      items: [].concat(p.items || []).slice(0, MAX_ITEMS).map(it => ({ asin: /^[A-Z0-9]{10}$/.test(String(it.asin || '').toUpperCase()) ? String(it.asin).toUpperCase() : null, title: str(it.title, 300), quantity: Math.min(9999, Math.max(1, Math.trunc(+it.quantity) || 1)) })),
      trackUrl: /^https:\/\/www\.amazon\.(co\.uk|de|fr|it|es)\//.test(String(p.trackUrl || '')) ? String(p.trackUrl).slice(0, 600) : null,
      carrier: str(p.carrier, 80), trackingId: str(p.trackingId, 80), status: str(p.status, 200),
      deliveredAt: p.deliveredAt && (p.deliveredAt.date || p.deliveredAt.time || p.deliveredAt.line) ? { date: str(p.deliveredAt.date, 60), time: str(p.deliveredAt.time, 20), line: str(p.deliveredAt.line, 200) } : null,
      events: [].concat(p.events || []).slice(0, MAX_EVENTS).map(e => ({ date: str(e.date, 60), time: str(e.time, 20), text: str(e.text, 300) })),
      error: str(p.error, 200), pageText: typeof p.pageText === 'string' ? p.pageText : null
    }));
    let kept = false; for (const p of parcels) { if (p.pageText && !kept) { p.pageText = p.pageText.slice(0, 6000); kept = true; } else p.pageText = null; } // raw page text for one parcel only
    return { parcels, parcelCount: Math.max(parcels.length, Math.min(9999, Math.trunc(+(d && d.parcelCount)) || 0)) };
  }
  function result(userId, accountId, a, b) {
    const ok = b.status === 'done' && b.data && Array.isArray(b.data.parcels);
    const st = ok ? 'done' : (['signed_out', 'blocked', 'not_found', 'error'].includes(b.status) ? b.status : 'error');
    if (ok) { const c = clean(b.data);
      db.prepare('INSERT INTO tracking(user_id,account_id,domain,order_id,fetched_at,parcel_total,parcels) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,account_id,domain,order_id) DO UPDATE SET fetched_at=excluded.fetched_at, parcel_total=excluded.parcel_total, parcels=excluded.parcels')
        .run(userId, accountId, a.domain, a.order_id, now(), c.parcelCount, JSON.stringify(c.parcels)); }
    db.prepare('UPDATE sell_actions SET done_at=?, status=?, message=? WHERE id=?').run(now(), st, String(b.message || (ok ? 'Read' : 'Failed')).slice(0, 200), a.id);
    return { ok: true };
  }

  // ---- the pop-up: one order's parcels ----
  function order(userId, accountId, domain, orderId) {
    const p = db.prepare('SELECT order_date, items FROM purchases WHERE user_id=? AND account_id=? AND domain=? AND order_id=?').get(userId, accountId, domain, orderId); if (!p) throw new Error('Order not found');
    const r = db.prepare('SELECT * FROM tracking WHERE user_id=? AND account_id=? AND domain=? AND order_id=?').get(userId, accountId, domain, orderId);
    let items = []; try { items = JSON.parse(p.items || '[]'); } catch (e) { }
    let parcels = []; try { parcels = r ? JSON.parse(r.parcels || '[]') : []; } catch (e) { }
    return { accountId, domain, orderId, date: p.order_date, items: items.map(i => ({ asin: i.asin, title: i.title, qty: Math.max(1, +i.qty || 1) })), fetchedAt: r ? r.fetched_at : null, parcelTotal: r ? r.parcel_total : null, parcels };
  }
  return { asinFrom, find, queue, result, order, clean, MAX_PER_CLICK };
};
