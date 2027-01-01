const { fixItems } = require('./qty');
// Selling review: one row per ASIN across every account, for everything still changeable: placed orders not yet
// delivered, and items in each account's next Subscribe & Save delivery. Keep (adds its SKUs to the STK COG list)
// or Cancel everywhere: the hub queues each cancel for HubAIO in that account's profile, which does it and checks it.
'use strict';

const SELLER = { only: 'Amazon.co.uk only', all: 'Amazon.co.uk and top-rated sellers', reprice: 'Amazon.co.uk only (price refresh)' };
module.exports = function makeSell({ db, now, discordPost, shortN, cogQueue, autoDone }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS sns_items(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, sid TEXT NOT NULL, asin TEXT NOT NULL, qty INTEGER, lock TEXT, arrive TEXT, seen_at TEXT NOT NULL, PRIMARY KEY(account_id, domain, sid));
CREATE TABLE IF NOT EXISTS sell_decisions(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, asin TEXT NOT NULL, decision TEXT NOT NULL, decided_at TEXT NOT NULL, PRIMARY KEY(user_id, asin));
CREATE TABLE IF NOT EXISTS sell_actions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, account_id TEXT NOT NULL, domain TEXT NOT NULL, kind TEXT NOT NULL, asin TEXT NOT NULL, order_id TEXT, sid TEXT, qty INTEGER, lock TEXT, arrive TEXT, batch TEXT, created_at TEXT NOT NULL, picked_at TEXT, done_at TEXT, status TEXT, message TEXT);`);
  try { db.exec('ALTER TABLE sell_actions ADD COLUMN opt TEXT'); } catch (e) { /* already there */ }
  for (const q of ['ALTER TABLE sell_actions ADD COLUMN info TEXT', 'ALTER TABLE sell_actions ADD COLUMN run_after TEXT', 'ALTER TABLE sell_actions ADD COLUMN data TEXT']) { try { db.exec(q); } catch (e) { } }
  // every live subscription on each account and store (the whole list, not just the next delivery), for the Sub canceller
  db.exec('CREATE TABLE IF NOT EXISTS sns_subs(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, sid TEXT NOT NULL, asin TEXT, title TEXT, qty INTEGER, every TEXT, next_day TEXT, seen_at TEXT NOT NULL, PRIMARY KEY(account_id, domain, sid))');
  const ukToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  const addDays = (s, n) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);

  // HubAIO: the subscriptions in the next delivery, with their ids (needed to skip or cancel them)
  function saveSubs(accountId, domain, up) {
    if (!up || !Array.isArray(up.subs)) return;
    const t = now(); db.prepare('DELETE FROM sns_items WHERE account_id=? AND domain=?').run(accountId, domain);
    const ins = db.prepare('INSERT OR REPLACE INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES(?,?,?,?,?,?,?,?)');
    const subs = up.subs.slice(0, 500).filter(x => x && /^[A-Z0-9]{10}$/.test(x.asin) && /^[^\s<>"']{4,120}$/.test(x.sid || ''));
    const seen = {}; for (const x of subs) seen[x.sid] = (seen[x.sid] || 0) + 1; // the same id on several items means it wasn't read properly: keep each item (with its qty) under its own key
    for (const x0 of subs) { const x = seen[x0.sid] > 1 ? { ...x0, sid: 'asin-' + x0.asin } : x0; ins.run(accountId, domain, x.sid, x.asin, Number.isFinite(+x.qty) && +x.qty > 0 ? Math.trunc(+x.qty) : null, up.lock || null, up.arrive || null, t); }
  }

  // every changeable line, per account
  function lines(userId) {
    const today = ukToday(); const out = [];
    const orders = db.prepare(`SELECT p.id, p.account_id, p.domain, p.order_id, p.order_date, p.delivery_date, p.items, p.kind, p.first_seen, p.total, p.currency, p.promo, p.shipping FROM purchases p JOIN accounts a ON a.id=p.account_id
      WHERE p.user_id=? AND p.cancelled=0 AND COALESCE(p.delivered,0)=0 AND p.order_date>=? AND (p.delivery_date IS NULL OR p.delivery_date>=?)`).all(userId, addDays(today, -35), today);
    const eur = (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86;
    for (const p of orders) { const it = fixItems(p); // quantities corrected however old the HubAIO that read them
      // true cost per unit = the order total shared across its items (by list price), not Amazon's displayed unit price: promotions and
      // business discounts come off the total. Same rule as the STK COG file. Euro orders are converted at your rate.
      const allPriced = it.length && it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * (+i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1;
      const fx = p.currency === 'EUR' ? eur : 1;
      const cog = n => { const q = +it[n].qty || 1; const line = p.total != null ? p.total * base[n] / sum : (it[n].unitPrice != null ? it[n].unitPrice * q : null); return line == null ? null : Math.round(line * fx / q * 100) / 100; };
      it.forEach((i, n) => { if (/^[A-Z0-9]{10}$/.test(i.asin || '')) out.push({ type: 'order', purchaseId: p.id, accountId: p.account_id, domain: p.domain, orderId: p.order_id, asin: i.asin, title: i.title || '', qty: +i.qty || 1, qtySrc: i.qtySrc, unitPrice: i.unitPrice ?? null, orderTotal: p.total, unit: i.qtySrc === 'check' ? null : cog(n), date: p.order_date, arrive: p.delivery_date, sns: p.kind === 'sns', since: p.first_seen }); }); }
    const subs = db.prepare(`SELECT s.* FROM sns_items s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND (s.arrive IS NULL OR s.arrive>=?) AND (s.lock IS NULL OR s.lock>=?)`).all(userId, today, today);
    for (const s of subs) {
      if (out.some(o => o.type === 'order' && o.accountId === s.account_id && o.asin === s.asin && o.arrive && o.arrive === s.arrive)) continue; // that delivery is already an order: cancel it there
      out.push({ type: 'sns', accountId: s.account_id, domain: s.domain, sid: s.sid, asin: s.asin, title: '', qty: s.qty || 1, unit: null, lock: s.lock, arrive: s.arrive, since: s.seen_at });
    }
    return out;
  }
  function view(userId) {
    const L = lines(userId); const dec = Object.fromEntries(db.prepare('SELECT asin, decision, decided_at FROM sell_decisions WHERE user_id=?').all(userId).map(r => [r.asin, r]));
    const acts = db.prepare("SELECT * FROM sell_actions WHERE user_id=? AND created_at>? AND kind<>'sns_seller' AND kind<>'tracking' AND COALESCE(status,'')<>'retried' AND COALESCE(batch,'') NOT LIKE 'subs|%' ORDER BY id").all(userId, new Date(Date.now() - 21 * 864e5).toISOString());
    const titles = {}; for (const r of db.prepare('SELECT items FROM purchases WHERE user_id=? ORDER BY id DESC LIMIT 3000').all(userId)) { try { for (const i of JSON.parse(r.items || '[]')) if (i.asin && i.title && !titles[i.asin]) titles[i.asin] = i.title; } catch (e) {} }
    const price = db.prepare("SELECT price FROM feed_state WHERE asin=? AND domain='uk'"); const accts = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(userId).map(a => [a.id, a]));
    const by = {};
    for (const l of L) (by[l.asin] ||= []).push(l);
    for (const a of acts) if (!by[a.asin] && a.done_at && Date.now() - new Date(a.done_at).getTime() < 3 * 864e5) by[a.asin] = []; // recently cancelled: keep the row a few days
    const rows = Object.entries(by).map(([asin, ls]) => {
      const d = dec[asin]; const fresh = ls.filter(l => !d || (l.since || '') > d.decided_at);
      const units = ls.reduce((n, l) => n + l.qty, 0); const priced = ls.filter(l => l.unit != null); const unit = priced.length ? Math.round(priced.reduce((n, l) => n + l.unit * l.qty, 0) / priced.reduce((n, l) => n + l.qty, 0) * 100) / 100 : null;
      const per = {}; for (const l of ls) { const k = l.accountId; (per[k] ||= { id: k, name: accts[k] ? (shortN(accts[k]) || accts[k].label) : k, orders: 0, sns: 0, qty: 0 }); per[k][l.type === 'order' ? 'orders' : 'sns']++; per[k].qty += l.qty; }
      const a = acts.filter(x => x.asin === asin); // every cancel for this item in the last 3 weeks (one account at a time can come before the item's decision)
      let pr = null; try { const x = price.get(asin); pr = x ? x.price : null; } catch (e) {}
      const next = ls.map(l => l.type === 'sns' ? l.lock : l.arrive).filter(Boolean).sort()[0] || null;
      return { asin, title: ls.find(l => l.title)?.title || titles[asin] || '', units, unit, total: unit != null ? Math.round(unit * units * 100) / 100 : null, amazon: pr, accounts: Object.values(per), lines: ls, next,
        status: !d || fresh.length ? 'review' : d.decision, decidedAt: d ? d.decided_at : null,
        actions: a.map(x => ({ id: x.id, account: accts[x.account_id] ? (shortN(accts[x.account_id]) || accts[x.account_id].label) : '', kind: x.kind, orderId: x.order_id, qty: x.qty, status: x.done_at ? x.status : x.picked_at ? (Date.now() - Date.parse(x.picked_at) > 20 * 60e3 ? 'stalled' : 'working') : 'queued', message: x.message || '' })) };
    }).sort((x, y) => (x.status === 'review' ? 0 : 1) - (y.status === 'review' ? 0 : 1) || String(x.next || '9').localeCompare(String(y.next || '9')));
    return { rows, failed: failedCount(userId).map(x => ({ id: x.account_id, name: accts[x.account_id] ? (shortN(accts[x.account_id]) || accts[x.account_id].label) : x.account_id, n: x.n })) };
  }
  // what a cancel would do, for the confirm screen (and then exactly that is queued)
  function plan(userId, asin, snsMode, accountId) {
    // lines already being cancelled (queued, working, or done) aren't offered again; ones that failed can be tried again
    const taken = new Set(db.prepare("SELECT account_id, order_id, sid FROM sell_actions WHERE user_id=? AND asin=? AND kind<>'tracking' AND created_at>? AND (done_at IS NULL OR status IN ('done','requested'))").all(userId, asin, new Date(Date.now() - 21 * 864e5).toISOString()).map(x => x.account_id + '|' + (x.order_id || x.sid)));
    return lines(userId).filter(l => l.asin === asin && (!accountId || l.accountId === accountId) && !taken.has(l.accountId + '|' + (l.type === 'order' ? l.orderId : l.sid))).map(l => l.type === 'order'
      ? { kind: 'cancel_items', accountId: l.accountId, domain: l.domain, orderId: l.orderId, asin, qty: l.qty, arrive: l.arrive }
      : { kind: snsMode === 'cancel' ? 'sns_cancel' : 'sns_skip', accountId: l.accountId, domain: l.domain, sid: l.sid, asin, qty: l.qty, lock: l.lock, arrive: l.arrive });
  }
  function decide(userId, asin, decision, opts = {}) {
    if (!/^[A-Z0-9]{10}$/.test(asin)) throw new Error('Bad ASIN');
    const t = now();
    if (decision === 'keep') {
      db.prepare('INSERT INTO sell_decisions(user_id,asin,decision,decided_at) VALUES(?,?,?,?) ON CONFLICT(user_id,asin) DO UPDATE SET decision=excluded.decision, decided_at=excluded.decided_at').run(userId, asin, 'keep', t);
      const ids = [...new Set(lines(userId).filter(l => l.asin === asin && l.type === 'order').map(l => l.purchaseId))];
      const n = cogQueue(userId, ids, 'Kept in Selling review', false, asin);
      return { ok: true, cog: n };
    }
    if (decision !== 'cancel') throw new Error('Keep or cancel');
    const p = plan(userId, asin, opts.snsMode, opts.accountId || null); if (!p.length) throw new Error('Nothing left to cancel for this item' + (opts.accountId ? ' on that account' : ''));
    if (opts.expect != null && +opts.expect !== p.length) throw new Error('Something changed since you opened this (a sync came in). Open Cancel again to see the current list.');
    const ins = db.prepare('INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,qty,lock,arrive,batch,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const a of p) ins.run(userId, a.accountId, a.domain, a.kind, asin, a.orderId || null, a.sid || null, a.qty, a.lock || null, a.arrive || null, asin + '|' + t, t);
    // one request per account so HubAIO (or the Multilogin runner) picks it up
    for (const acc of [...new Set(p.map(a => a.accountId))]) {
      if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc))
        db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(userId, acc, t);
    }
    // the item counts as decided once no account has anything left to cancel (one account at a time leaves it in To decide for the others)
    if (!plan(userId, asin, opts.snsMode).length) db.prepare('INSERT INTO sell_decisions(user_id,asin,decision,decided_at) VALUES(?,?,?,?) ON CONFLICT(user_id,asin) DO UPDATE SET decision=excluded.decision, decided_at=excluded.decided_at').run(userId, asin, 'cancel', t);
    return { ok: true, queued: p.length, accounts: new Set(p.map(a => a.accountId)).size };
  }
  function undo(userId, asin) { // only what hasn't started yet
    const n = db.prepare("DELETE FROM sell_actions WHERE user_id=? AND asin=? AND kind<>'tracking' AND picked_at IS NULL AND done_at IS NULL").run(userId, asin).changes;
    db.prepare('DELETE FROM sell_decisions WHERE user_id=? AND asin=?').run(userId, asin);
    return { ok: true, removed: Number(n) };
  }
  // ---- Sub canceller: every live subscription, per account and store ----
  function saveAll(accountId, domain, list, complete) {
    const t = now(); const ok = (Array.isArray(list) ? list : []).slice(0, 1000).filter(x => x && /^[A-Za-z0-9_-]{6,120}$/.test(String(x.sid || '')));
    if (complete) db.prepare('DELETE FROM sns_subs WHERE account_id=? AND domain=?').run(accountId, domain); // a full read replaces the list (a partial one only adds)
    const ins = db.prepare('INSERT OR REPLACE INTO sns_subs(account_id,domain,sid,asin,title,qty,every,next_day,seen_at) VALUES(?,?,?,?,?,?,?,?,?)');
    for (const x of ok) ins.run(accountId, domain, String(x.sid), /^[A-Z0-9]{10}$/.test(String(x.asin || '')) ? String(x.asin) : null, String(x.title || '').slice(0, 200), Number.isFinite(+x.qty) && +x.qty > 0 ? Math.trunc(+x.qty) : null, String(x.every || '').slice(0, 40) || null, /^\d{4}-\d{2}-\d{2}$/.test(String(x.next || '')) ? x.next : null, t);
    return ok.length;
  }
  function allSubs(userId) {
    const since = new Date(Date.now() - 21 * 864e5).toISOString();
    const act = new Map(db.prepare("SELECT account_id, sid, status, done_at, picked_at, message FROM sell_actions WHERE user_id=? AND kind='sns_cancel' AND sid IS NOT NULL AND created_at>? AND COALESCE(status,'')<>'retried' ORDER BY id").all(userId, since).map(x => [x.account_id + '|' + x.sid, x]));
    const accts = db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(userId);
    const out = [];
    for (const a of accts) for (const g of db.prepare('SELECT domain, COUNT(*) n, MAX(seen_at) at FROM sns_subs WHERE account_id=? GROUP BY domain').all(a.id)) {
      const subs = db.prepare('SELECT sid, asin, title, qty, every, next_day FROM sns_subs WHERE account_id=? AND domain=? ORDER BY next_day, title').all(a.id, g.domain).map(x => { const y = act.get(a.id + '|' + x.sid); return { ...x, action: y ? (y.done_at ? y.status : y.picked_at ? 'working' : 'queued') : null, message: y ? y.message || '' : '' }; });
      out.push({ accountId: a.id, name: shortN(a) || a.label, domain: g.domain, seenAt: g.at, subs, left: subs.filter(x => !x.action || !['queued', 'working', 'done', 'requested'].includes(x.action)).length });
    }
    return out.sort((x, y) => y.left - x.left || x.name.localeCompare(y.name));
  }
  function cancelSubs(userId, b) {
    const acc = db.prepare('SELECT id FROM accounts WHERE id=? AND user_id=?').get(String(b.accountId || ''), userId); if (!acc) throw new Error('Unknown account');
    const domain = String(b.domain || 'uk'); const want = Array.isArray(b.sids) ? new Set(b.sids.map(String)) : null;
    const cur = allSubs(userId).find(x => x.accountId === acc.id && x.domain === domain); if (!cur) throw new Error('No subscriptions read for that account yet: sync it first');
    const pick = cur.subs.filter(x => (!want || want.has(x.sid)) && (!x.action || !['queued', 'working', 'done', 'requested'].includes(x.action)));
    if (!pick.length) throw new Error('Nothing left to cancel there');
    const t = now(); const batch = 'subs|' + acc.id + '|' + t; const ins = db.prepare("INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,sid,qty,batch,created_at) VALUES(?,?,?,'sns_cancel',?,?,?,?,?)");
    for (const x of pick) ins.run(userId, acc.id, domain, x.asin || 'UNKNOWNASN', x.sid, x.qty, batch, t);
    if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc.id)) db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(userId, acc.id, t);
    return { ok: true, queued: pick.length };
  }
  // cancels that didn't work (finished, but not done): queue them again, all of them, one item's, or one account's.
  // The old attempt is kept as 'retried' so it stops showing as a failure; HubAIO first checks if it's already gone, so nothing is pressed twice
  function retry(userId, opts = {}) {
    const since = new Date(Date.now() - 21 * 864e5).toISOString();
    const rows = db.prepare("SELECT * FROM sell_actions WHERE user_id=? AND done_at IS NOT NULL AND status NOT IN ('done','requested','retried') AND kind<>'sns_seller' AND kind<>'tracking' AND created_at>?").all(userId, since)
      .filter(a => (!opts.asin || a.asin === opts.asin) && (!opts.accountId || a.account_id === opts.accountId));
    const t = now(); const ins = db.prepare('INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,qty,lock,arrive,batch,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const a of rows) {
      if (db.prepare('SELECT 1 FROM sell_actions WHERE user_id=? AND account_id=? AND asin=? AND COALESCE(order_id,sid)=? AND done_at IS NULL').get(userId, a.account_id, a.asin, a.order_id || a.sid)) continue; // already queued again
      ins.run(userId, a.account_id, a.domain, a.kind, a.asin, a.order_id, a.sid, a.qty, a.lock, a.arrive, (String(a.batch || '').startsWith('subs|') ? 'subs|' + a.account_id + '|retry|' + t : a.asin + '|retry|' + t), t);
      const nr = db.prepare("UPDATE sell_actions SET status='retried' WHERE id=?").run(a.id);
      try { db.prepare('UPDATE prep_lines SET action_id=(SELECT MAX(id) FROM sell_actions WHERE user_id=? AND account_id=? AND asin=? AND done_at IS NULL) WHERE user_id=? AND action_id=?').run(userId, a.account_id, a.asin, userId, a.id); } catch (e) { /* no prep run yet */ } // a prep run line follows its new attempt
    }
    for (const acc of [...new Set(rows.map(a => a.account_id))]) if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(acc)) db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(userId, acc, t);
    return { ok: true, queued: rows.length, accounts: new Set(rows.map(a => a.account_id)).size };
  }
  function failedCount(userId) { return db.prepare("SELECT account_id, COUNT(*) n FROM sell_actions WHERE user_id=? AND done_at IS NOT NULL AND status NOT IN ('done','requested','retried') AND kind<>'tracking' AND kind<>'sns_seller' AND created_at>? GROUP BY account_id").all(userId, new Date(Date.now() - 21 * 864e5).toISOString()); }
  // HubAIO in an account's profile
  function pendingFor(userId, accountId) {
    const t = now(); const list = db.prepare("SELECT * FROM sell_actions WHERE user_id=? AND account_id=? AND done_at IS NULL AND (run_after IS NULL OR run_after<=?) ORDER BY id LIMIT 30").all(userId, accountId, t); // jobs booked for later (the 10-minute order check) wait their turn // HubAIO only asks for more once it has reported the last lot, so anything picked up and not reported was cut short (an update, a closed profile): hand it straight back // one picked up but never reported is handed out again after 90 min (was 30: a long run could be repeated by another copy while still going)
    for (const a of list) db.prepare('UPDATE sell_actions SET picked_at=? WHERE id=?').run(t, a.id);
    return list.map(a => ({ id: a.id, kind: a.kind, domain: a.domain, asin: a.asin, orderId: a.order_id, sid: a.sid, qty: a.qty, lock: a.lock, arrive: a.arrive, opt: a.opt || null, expect: (() => { try { return JSON.parse(a.info || '{}').expect || null; } catch (e) { return null; } })() }));
  }
  async function result(userId, accountId, b) {
    const a = db.prepare('SELECT * FROM sell_actions WHERE id=? AND user_id=? AND account_id=?').get(Math.trunc(+b.id), userId, accountId); if (!a) return { ok: false, error: 'Unknown action' };
    const st = ['done', 'requested', 'unconfirmed', 'not_cancellable', 'not_found', 'not_subscribed', 'signed_out', 'blocked', 'error'].includes(b.status) ? b.status : 'error';
    if (a.done_at && (a.status === 'done' || a.status === 'requested') && !(st === 'done' || st === 'requested')) return { ok: true, kept: 'earlier success' }; // a second copy of HubAIO ran it again after it had worked: keep the success
    if (a.kind === 'sns_seller' && /unknown action/i.test(String(b.message || ''))) b.message = 'HubAIO in this profile is too old for seller switching: update it to 2.20.36 or later';
    if (a.kind === 'order_check' && !a.done_at) { const r0 = await orderChecked(userId, a, st, b); if (r0) return r0; }
    db.prepare('UPDATE sell_actions SET done_at=?, status=?, message=? WHERE id=?').run(now(), st, String(b.message || '').slice(0, 200), a.id);
    if (a.kind === 'sns_seller' && a.opt === 'reprice' && !a.done_at && st === 'done') { let inf = {}; try { inf = JSON.parse(a.info || '{}') || {}; } catch (e) { } const { more, expect, ...one } = inf; void expect; for (const o of [one, ...(more || [])]) bookCheck({ ...a, info: JSON.stringify(o) }); } // 10 minutes later: read the order itself for its new total
    if (a.done_at) return { ok: true }; // already reported (and summarised) once
    if (st === 'done' || st === 'requested') { // an order shows as cancelled on the next sync; a skipped/cancelled S&S item leaves the next delivery now
      if (a.kind === 'sns_skip' || a.kind === 'sns_cancel') db.prepare('DELETE FROM sns_items WHERE account_id=? AND sid=?').run(accountId, a.sid);
      if (a.kind === 'sns_cancel') db.prepare('DELETE FROM sns_subs WHERE account_id=? AND sid=?').run(accountId, a.sid);
    }
    // the whole cancel finished on every account: one Discord summary
    const left = db.prepare('SELECT COUNT(*) n FROM sell_actions WHERE batch=? AND done_at IS NULL').get(a.batch).n;
    if (!left) {
      const all = db.prepare('SELECT s.*, ac.label, ac.email FROM sell_actions s JOIN accounts ac ON ac.id=s.account_id WHERE s.batch=?').all(a.batch);
      const set = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {};
      if (set.discord_url) {
        const ok = all.filter(x => x.status === 'done' || x.status === 'requested'); const bad = all.filter(x => !(x.status === 'done' || x.status === 'requested'));
        const what = x => shortN(x) + ' · ' + (x.kind === 'sns_seller' ? 'subscription' : x.kind === 'cancel_items' ? 'order ' + x.order_id + ' ×' + x.qty : x.kind === 'sns_skip' ? 'S&S skipped' : 'S&S cancelled');
        const nOk = new Set(ok.map(x => x.account_id)).size; const subsBatch = String(a.batch || '').startsWith('subs|');
        if (String(a.batch || '').startsWith('check|')) { await checkReport(userId, a.batch); return { ok: true }; } // an order couldn't be read: still one Confirmed report
        if (String(a.batch || '').startsWith('auto|')) { // auto-edit after a price drop: one report, and the alert is ticked off when every account worked
          const alertId = +String(a.batch).split('|')[1];
          const subsIn = x => { const m = /(\d+) of (\d+) subscriptions switched/.exec(x.message || ''); return m ? [+m[1], +m[2]] : [x.status === 'done' ? 1 : 0, 1]; }; // one look-up job can cover several subscriptions
          const subOk = all.reduce((t, x) => t + subsIn(x)[0], 0), subAll = all.reduce((t, x) => t + subsIn(x)[1], 0);
          if (!bad.length && autoDone) { try { autoDone(userId, alertId); } catch (e) { } }
          await discordPost(set.discord_url, { username: 'Accounts Hub', embeds: [{ title: (bad.length ? '⚠️ ' : '✅ ') + 'Auto-edit · ' + a.asin + (a.domain !== 'uk' ? ' · ' + a.domain.toUpperCase() : '') + ': ' + subOk + ' of ' + subAll + ' subscription' + (subAll === 1 ? '' : 's') + ' switched · ' + new Set(all.map(x => x.account_id)).size + ' account' + (new Set(all.map(x => x.account_id)).size === 1 ? '' : 's') + (bad.length ? ' · ' + bad.length + ' TO EDIT BY HAND' : ''), color: bad.length ? 0xE8B65A : 0x62C99C,
            description: (() => { // anything to edit by hand comes first, so it's never cut off; successful lines fill the rest of Discord's 4,000 characters
              const hand = bad.length ? '**EDIT BY HAND:**\n' + bad.map(x => '✗ ' + shortN(x) + ' · [open this subscription](https://www.amazon.' + ({ uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' }[x.domain] || 'co.uk') + '/auto-deliveries/subscriptions/edit?subscriptionId=' + encodeURIComponent(x.sid || '') + '&editAction=changeItemCriteriaPreference&sourcePage=myd) (' + x.status.replace('_', ' ') + (x.message ? ': ' + x.message.slice(0, 100) : '') + ')').join('\n') + '\n\n' : '';
              const tail = (ok.some(x => x.info) ? '\n_New totals are read from each order 15–20 minutes after the switch (once Amazon\'s "order updating" has cleared) and sent as a "Confirmed" message._' : '') + (bad.length ? '' : '\n\nThe price-drop alert has been ticked off.');
              let body = ''; let shown = 0; for (const x of ok) { const l = '✓ ' + shortN(x) + orderLine(x) + '\n'; if ((hand + body + l + tail).length > 3850) break; body += l; shown++; }
              if (shown < ok.length) body += '…and ' + (ok.length - shown) + ' more switched (hub › Price alerts › Auto-edit)\n';
              return (hand + body.trimEnd() + tail).slice(0, 4000); })(),
            fields: [{ name: 'ASIN', value: '`' + a.asin + '`', inline: true }] }] }).catch(() => {});
          return { ok: true };
        }
        if (subsBatch) { const acc = all[0]; await discordPost(set.discord_url, { username: 'Accounts Hub', embeds: [{ title: (bad.length ? '⚠️ ' : '✅ ') + 'Sub canceller · ' + shortN(acc) + ': ' + ok.length + ' of ' + all.length + ' subscriptions cancelled', color: bad.length ? 0xE8B65A : 0x62C99C,
          description: bad.length ? ('**Not cancelled:**\n' + bad.slice(0, 25).map(x => '✗ `' + x.asin + '` ' + x.status.replace('_', ' ')).join('\n') + (bad.length > 25 ? '\n…and ' + (bad.length - 25) + ' more' : '') + '\n\nPress **Retry** in hub › Sub canceller.') : 'All done.' }] }).catch(() => {}); return { ok: true }; }
        const head = a.kind === 'sns_seller' ? 'Seller set to "' + SELLER[a.opt] + '" for ' + a.asin : 'Cancelled ' + a.asin;
        await discordPost(set.discord_url, { username: 'Accounts Hub', embeds: [{ title: (bad.length ? '⚠️ ' : '✅ ') + head + ' on ' + nOk + ' account' + (nOk === 1 ? '' : 's'), color: bad.length ? 0xE8B65A : 0x62C99C,
          description: (ok.map(x => '✓ ' + what(x)).join('\n') + (bad.length ? '\n\n**Needs a look:**\n' + bad.map(x => '✗ ' + what(x) + ' (' + x.status.replace('_', ' ') + (x.message ? ': ' + x.message.slice(0, 80) : '') + ')').join('\n') : '')).slice(0, 3800),
          fields: [{ name: 'ASIN', value: '`' + a.asin + '`', inline: true }] }] }).catch(() => {});
      }
    }
    return { ok: true };
  }
  // ---------- Subscribe & Save tools: seller preference, and orders to revise payment on ----------
  // one line per order in the auto-edit report: what it cost per unit, Amazon's price now, and the order's new COG (the same discount share applied to the new price)
  // one line per order in the auto-edit report: old order total → new total, then old COG → new COG (total ÷ quantity)
  // first report, one line per order: the order as it stands now (no assumed new price): order, qty, current total, switched, SAS with the current COG
  function orderLine(x) { let i = null; try { i = x.info ? JSON.parse(x.info) : null; } catch (e) { } const c = { uk: '£', de: '€', fr: '€', it: '€', es: '€' }[x.domain] || '£'; const m = v => v == null ? '?' : c + (+v).toFixed(2);
    const sw = /back to Amazon only/.test(x.message || '') ? ' · switched (flipped and back)' : ' · switched';
    if (!i || !i.orderId) return sw + sasLink(x.asin, null);
    const one = o => ' · order ' + o.orderId + ' · qty ' + (o.qty || 1) + (o.total != null ? ' · current total ' + m(o.total) : '');
    return one(i) + sw + sasLink(x.asin, x.domain === 'uk' ? i.cog : null) + (i.more || []).map(o => '\n\u2003' + one(o).slice(3) + sw).join(''); }
  const sasLink = (asin, cog) => ' · [SAS](https://sas.selleramp.com/sas/lookup?search_term=' + encodeURIComponent(asin) + (cog != null ? '&sas_cost_price=' + (+cog).toFixed(2) : '') + ')';
  // ---------- after an auto-edit: read each order once Amazon's "order updating" has cleared (15–20 minutes), again 10 and 20 minutes later if it hasn't moved ----------
  const WAITS = [17.5, 10, 10]; // first check 15–20 minutes after the switch, then about 25–30 and 35–40
  const LAST_MIN = 40;
  // never exactly 10 minutes: each check lands 7½–13 minutes after the last, and accounts in the same report are spread
  // at least 45 seconds apart in a random order each round, so they don't all open their orders at the same moment
  function checkDelay(a, attempt) {
    const batch = 'check|' + String(a.batch || '').replace(/^(auto|check)\|/, '').split('|')[0];
    const pend = db.prepare("SELECT account_id, run_after FROM sell_actions WHERE batch=? AND kind='order_check' AND done_at IS NULL AND opt=?").all(batch, String(attempt));
    const mine = pend.filter(r => r.account_id === a.account_id).map(r => Date.parse(r.run_after)).filter(Boolean);
    if (mine.length) return Math.max(60e3, Math.min(...mine) - Date.now()); // this account's other orders in the same round: one visit, all together
    const others = pend.filter(r => r.account_id !== a.account_id).map(r => Date.parse(r.run_after)).filter(Boolean);
    let at = Date.now() + WAITS[attempt - 1] * 60e3 + (Math.random() * 5 - 2.5) * 60e3; // 7½–12½ minutes, never exactly 10
    for (let k = 0; k < 30 && others.some(t => Math.abs(t - at) < 45e3); k++) at += (45 + Math.random() * 45) * 1e3; // another account checks then: move along 45–90 s
    return Math.max(5 * 60e3, at - Date.now());
  }
  function bookCheck(a, attempt = 1) { let i = null; try { i = a.info ? JSON.parse(a.info) : null; } catch (e) { } if (!i || !i.orderId) return;
    const batch = 'check|' + String(a.batch || '').replace(/^(auto|check)\|/, '').split('|')[0];
    db.prepare("INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,lock,arrive,batch,created_at,opt,info,run_after) VALUES(?,?,?,'order_check',?,?,?,?,?,?,?,?,?,?)")
      .run(a.user_id, a.account_id, a.domain, a.asin, i.orderId, a.sid, a.lock, a.arrive, batch, now(), String(attempt), JSON.stringify({ ...i, flipped: /back to Amazon only/.test(a.message || '') || i.flipped || false }), new Date(Date.now() + checkDelay(a, attempt)).toISOString()); }
  async function orderChecked(userId, a, st, b) { // returns a response when it handled the result itself
    let i = {}; try { i = JSON.parse(a.info || '{}'); } catch (e) { } const d = b.data || {}; const attempt = +a.opt || 1;
    if ((st !== 'done' || d.total == null) && !['signed_out', 'blocked'].includes(st) && attempt < WAITS.length) { // couldn't read the total this time: try again at the next check
      db.prepare("UPDATE sell_actions SET done_at=?, status='retried', message=? WHERE id=?").run(now(), 'Couldn\'t read the total at check ' + attempt + (b.message ? ': ' + String(b.message).slice(0, 120) : ''), a.id);
      bookCheck({ ...a, info: a.info, batch: a.batch }, attempt + 1); return { ok: true, again: true }; }
    if (st === 'done' && d.total == null) { st = 'error'; b = { ...b, message: 'The order page loaded but its total didn\'t show' }; } // recorded as a failed read, not "done"
    if (st !== 'done' || d.total == null) { db.prepare('UPDATE sell_actions SET done_at=?, status=?, message=? WHERE id=?').run(now(), st, String(b.message || '').slice(0, 200), a.id);
      const left = db.prepare('SELECT COUNT(*) n FROM sell_actions WHERE batch=? AND done_at IS NULL').get(a.batch).n; if (!left) await checkReport(userId, a.batch).catch(() => { }); return { ok: true }; }
    const changed = i.total == null || Math.abs(+d.total - i.total) > 0.004;
    if (!changed && attempt < WAITS.length) { db.prepare("UPDATE sell_actions SET done_at=?, status='retried', message=?, data=? WHERE id=?").run(now(), 'No change yet at check ' + attempt, JSON.stringify(d), a.id); bookCheck({ ...a, info: a.info, batch: a.batch }, attempt + 1); return { ok: true, again: true }; }
    const it = (d.items || []).find(x => String(x.asin || '').toUpperCase() === a.asin);
    if (changed) { // the hub now has Amazon's own figures for this order: COG everywhere (prep, STK) uses them
      const p = db.prepare('SELECT id, items FROM purchases WHERE user_id=? AND account_id=? AND order_id=?').get(userId, a.account_id, a.order_id);
      if (p) { let items = []; try { items = JSON.parse(p.items || '[]'); } catch (e) { } if (it && it.unitPrice != null) items = items.map(x => x.asin === a.asin ? { ...x, unitPrice: +it.unitPrice } : x);
        db.prepare('UPDATE purchases SET total=?, items=? WHERE id=?').run(+d.total, JSON.stringify(items), p.id); } }
    db.prepare('UPDATE sell_actions SET done_at=?, status=?, message=?, data=? WHERE id=?').run(now(), changed ? 'done' : 'unconfirmed', changed ? 'New total read from the order' : 'Total hasn\'t changed after ' + LAST_MIN + ' minutes', JSON.stringify({ total: +d.total, unit: it && it.unitPrice != null ? +it.unitPrice : null, attempt }), a.id);
    const left = db.prepare('SELECT COUNT(*) n FROM sell_actions WHERE batch=? AND done_at IS NULL').get(a.batch).n; if (!left) await checkReport(userId, a.batch).catch(() => { });
    return { ok: true };
  }
  async function checkReport(userId, batch) {
    const set = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!set.discord_url) return;
    const all = db.prepare("SELECT s.*, ac.label, ac.email FROM sell_actions s JOIN accounts ac ON ac.id=s.account_id WHERE s.batch=? AND s.status<>'retried' ORDER BY s.id").all(batch); if (!all.length) return;
    const a0 = all[0]; const c = { uk: '£', de: '€', fr: '€', it: '€', es: '€' }[a0.domain] || '£'; const m = v => v == null ? '?' : c + (+v).toFixed(2);
    const AMZ = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' }[a0.domain] || 'co.uk';
    const good = [], bad = []; let saved = 0;
    for (const x of all) { let i = {}, d = {}; try { i = JSON.parse(x.info || '{}'); d = JSON.parse(x.data || '{}'); } catch (e) { }
      const qty = i.qty || 1; const head = shortN(x) + ' · order ' + x.order_id + ' · qty ' + qty;
      if (x.status === 'done' && d.total != null) { const sv = i.total != null ? Math.round((i.total - d.total) * 100) / 100 : null; if (sv) saved += sv;
        const share = i.share != null && i.total != null ? i.share - (i.total - d.total) : d.total; const cog = Math.round(share / qty * 100 + 1e-6) / 100; // £21.99 ÷ 6 = £3.665 → £3.67
        good.push('✓ ' + head + '\n\u2003New total **' + m(d.total) + '**' + (sv != null && sv > 0 ? ' · amount reduced by **' + m(sv) + '**' : sv != null && sv < 0 ? ' · total went UP by ' + m(-sv) : '') + (i.total != null ? ' (was ' + m(i.total) + ')' : '') + '\n\u2003New COG **' + m(cog) + '** per unit · ' + (x.domain === 'uk' ? '[Open in SAS with COG ' + m(cog) + ' filled in](https://sas.selleramp.com/sas/lookup?search_term=' + encodeURIComponent(x.asin) + '&sas_cost_price=' + cog.toFixed(2) + ')' : sasLink(x.asin, null).slice(3))); }
      else bad.push('✗ ' + head + ' · ' + (x.status === 'unconfirmed' ? 'total still ' + m(d.total) + ' after ' + LAST_MIN + ' minutes' : 'couldn\'t read the order (' + String(x.status || '').replace('_', ' ') + (x.message ? ': ' + x.message.slice(0, 80) : '') + ')') + ' · [open order](https://www.amazon.' + AMZ + '/gp/your-account/order-details?orderID=' + encodeURIComponent(x.order_id) + ')'); }
    await discordPost(set.discord_url, { username: 'Accounts Hub', embeds: [{ title: (bad.length ? '⚠️ ' : '✅ ') + 'Confirmed · ' + a0.asin + (a0.domain !== 'uk' ? ' · ' + a0.domain.toUpperCase() : '') + ': ' + good.length + ' of ' + all.length + ' order' + (all.length === 1 ? '' : 's') + ' updated' + (saved > 0 ? ' · reduced by ' + m(saved) : ''), color: bad.length ? 0xE8B65A : 0x62C99C,
      description: ((bad.length ? '**CHECK BY HAND:**\n' + bad.join('\n') + '\n\n' : '') + good.join('\n') + '\n\n_Totals read from each order on Amazon._').slice(0, 4000), fields: [{ name: 'ASIN', value: '`' + a0.asin + '`', inline: true }] }] }).catch(() => { });
  }
  // jobs booked for later: when one is due, ask HubAIO in that account to run (it's otherwise only asked when a job is created)
  function dueTick() { const t = now();
    for (const r of db.prepare("SELECT DISTINCT user_id, account_id FROM sell_actions WHERE done_at IS NULL AND run_after IS NOT NULL AND run_after<=? AND picked_at IS NULL").all(t))
      if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(r.account_id)) db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(r.user_id, r.account_id, t); }
  function snsTools(userId, asin) {
    asin = String(asin || '').toUpperCase(); const ok = /^[A-Z0-9]{10}$/.test(asin);
    const accts = db.prepare('SELECT id, label, email, domains FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId);
    let subs = []; try { subs = ok ? db.prepare('SELECT s.account_id, s.domain, s.seen_at FROM sub_asins s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND s.asin=?').all(userId, asin) : []; } catch (e) {}
    const orders = []; if (ok) for (const p of db.prepare("SELECT account_id, domain, order_id, order_date, delivery_date, items, pay_issue, kind FROM purchases WHERE user_id=? AND cancelled=0 AND COALESCE(delivered,0)=0 AND order_date>=? AND items LIKE ? ORDER BY (pay_issue IS NULL), order_date DESC").all(userId, new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10), '%' + asin + '%')) {
      let it = []; try { it = JSON.parse(p.items || '[]'); } catch (e) {} const q = it.filter(i => i.asin === asin).reduce((n, i) => n + (+i.qty || 1), 0); if (!q) continue;
      orders.push({ accountId: p.account_id, domain: p.domain, orderId: p.order_id, date: p.order_date, arrive: p.delivery_date, qty: q, payIssue: p.pay_issue || null, sns: p.kind === 'sns' });
    }
    const recent = db.prepare("SELECT s.*, a.label, a.email FROM sell_actions s JOIN accounts a ON a.id=s.account_id WHERE s.user_id=? AND s.kind='sns_seller' AND s.created_at>? ORDER BY s.id DESC LIMIT 60").all(userId, new Date(Date.now() - 14 * 864e5).toISOString())
      .map(x => ({ asin: x.asin, account: x.email || x.label, opt: x.opt, status: x.done_at ? x.status : x.picked_at ? (Date.now() - Date.parse(x.picked_at) > 20 * 60e3 ? 'stalled' : 'working') : 'queued', message: x.message || '', at: x.created_at }));
    return { asin: ok ? asin : null, accounts: accts.map(a => ({ id: a.id, label: a.label, email: a.email || '', domains: JSON.parse(a.domains), subscribed: subs.filter(x => x.account_id === a.id).map(x => x.domain) })), orders, recent };
  }
  // ---------- Subscribe & Save page: each account's next delivery, item by item, with skip / cancel ----------
  function upcoming(userId) {
    const today = ukToday();
    const rows = db.prepare(`SELECT s.*, a.label, a.email FROM sns_items s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND (s.arrive IS NULL OR s.arrive>=?) AND (s.lock IS NULL OR s.lock>=?) ORDER BY s.lock, s.account_id`).all(userId, today, today);
    const info = {}; // title, last price per unit and true cost per unit (COG: the order total shared by price, after promotions) from your latest order of it
    const eur = (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86;
    const byOrder = {}; // asin|account -> each order of it (newest first), so a delivery can use the order it actually is
    for (const p of db.prepare('SELECT account_id, order_id, items, order_date, delivery_date, total, currency, promo, shipping FROM purchases WHERE user_id=? AND cancelled=0 ORDER BY order_date DESC LIMIT 4000').all(userId)) {
      const it = fixItems(p); const allPriced = it.length && it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * i.qty); const sum = base.reduce((x, y) => x + y, 0) || 1; const fx = p.currency === 'EUR' ? eur : 1;
      it.forEach((i, n) => { if (!i.asin) return; const cog = i.qtySrc === 'check' || p.total == null ? null : Math.round(p.total * base[n] / sum * fx / i.qty * 100) / 100;
        (byOrder[i.asin + '|' + p.account_id] ||= []).push({ dd: p.delivery_date || null, qty: i.qty, price: i.unitPrice ?? null, cog, orderId: p.order_id });
        for (const key of [i.asin, i.asin + '|' + p.account_id]) { const x = info[key] ||= {}; if (!x.title && i.title) x.title = i.title; if (x.price == null && i.unitPrice != null) { x.price = i.unitPrice; x.on = p.order_date; } if (x.cog == null && cog != null) x.cog = cog; } }); }
    let amz = {}; try { for (const r of db.prepare('SELECT asin, domain, price, amazon, promo FROM amz_state WHERE user_id=?').all(userId)) amz[r.asin + '|' + r.domain] = r; } catch (e) {}
    // the order that IS this delivery (same account, same item, arriving that day); otherwise your latest order of it
    const pick = (asin, acct, arrive, qty) => { const xa = info[asin + '|' + acct] || {}, x = info[asin] || {}; const same = arrive ? (byOrder[asin + '|' + acct] || []).filter(y => y.dd === arrive) : []; const o = same.find(y => qty && y.qty === qty) || (same.length === 1 ? same[0] : null); // two orders of it arriving that day: the one with this subscription's quantity
      return o ? { price: o.price ?? xa.price ?? x.price ?? null, cog: o.cog ?? xa.cog ?? x.cog ?? null, cogOther: false, orderId: o.orderId } : { price: xa.price ?? x.price ?? null, cog: xa.cog ?? x.cog ?? null, cogOther: xa.cog == null && x.cog != null, orderId: null }; };
    const acts = {}; for (const a of db.prepare("SELECT * FROM sell_actions WHERE user_id=? AND sid IS NOT NULL AND created_at>? ORDER BY id").all(userId, new Date(Date.now() - 14 * 864e5).toISOString())) acts[a.account_id + '|' + a.sid] = a;
    const groups = new Map();
    for (const r of rows) {
      const k = r.account_id + '|' + r.domain + '|' + (r.lock || '') + '|' + (r.arrive || ''); const g = groups.get(k) || { accountId: r.account_id, name: shortN(r) || r.label, domain: r.domain, lock: r.lock, arrive: r.arrive, items: [] }; groups.set(k, g);
      const a = acts[r.account_id + '|' + r.sid]; const am = amz[r.asin + '|' + r.domain]; const x = info[r.asin] || {};
      const xa = info[r.asin + '|' + r.account_id] || {};
      const pk = pick(r.asin, r.account_id, r.arrive, r.qty); g.items.push({ sid: r.sid, asin: r.asin, qty: r.qty || null, title: x.title || '', lastPrice: pk.price, cog: pk.cog, cogOther: pk.cogOther, orderId: pk.orderId, amazonNow: am && am.amazon ? am.price : null, promo: am && am.promo || '',
        action: a ? { id: a.id, kind: a.kind, status: a.done_at ? a.status : a.picked_at ? (Date.now() - Date.parse(a.picked_at) > 20 * 60e3 ? 'stalled' : 'working') : 'queued', message: a.message || '' } : null });
    }
    // the full ASIN list HubAIO read for each upcoming delivery (older HubAIO saved details only for items whose id it found): add any item not listed yet
    try { for (const u of db.prepare(`SELECT u.*, a.label, a.email FROM sns_deliveries u JOIN accounts a ON a.id=u.account_id WHERE a.user_id=? AND u.lock>=?`).all(userId, today)) {
      let list = []; try { list = JSON.parse(u.asins || '[]'); } catch (e) {} if (!list.length) continue;
      const k = u.account_id + '|' + u.domain + '|' + (u.lock || '') + '|' + (u.arrive || ''); const g = groups.get(k) || { accountId: u.account_id, name: shortN(u) || u.label, domain: u.domain, lock: u.lock, arrive: u.arrive, items: [] }; groups.set(k, g);
      for (const asin of list) { if (g.items.some(i => i.asin === asin)) continue; const x = info[asin] || {}, xa = info[asin + '|' + u.account_id] || {}; const am = amz[asin + '|' + u.domain];
        const pk = pick(asin, u.account_id, u.arrive); g.items.push({ sid: 'asin-' + asin, asin, qty: null, title: x.title || '', lastPrice: pk.price, cog: pk.cog, cogOther: pk.cogOther, orderId: pk.orderId, amazonNow: am && am.amazon ? am.price : null, promo: am && am.promo || '', noId: true, action: null }); }
    } } catch (e) { }
    for (const g of groups.values()) for (const i of g.items) if (String(i.sid).startsWith('asin-')) i.noId = true;
    // recently skipped / cancelled items leave sns_items: keep them listed for a few days so you can see they went through
    for (const a of Object.values(acts)) { if (!(a.kind === 'sns_skip' || a.kind === 'sns_cancel') || !a.done_at || Date.now() - new Date(a.done_at).getTime() > 3 * 864e5) continue;
      if ([...groups.values()].some(g => g.items.some(i => i.sid === a.sid && g.accountId === a.account_id))) continue;
      const k = a.account_id + '|' + a.domain + '|' + (a.lock || '') + '|' + (a.arrive || ''); if (a.lock && a.lock < today) continue;
      const acc = db.prepare('SELECT label, email FROM accounts WHERE id=?').get(a.account_id) || {}; const g = groups.get(k) || { accountId: a.account_id, name: shortN(acc) || acc.label, domain: a.domain, lock: a.lock, arrive: a.arrive, items: [] }; groups.set(k, g);
      g.items.push({ sid: a.sid, asin: a.asin, qty: a.qty || 1, title: (info[a.asin] || {}).title || '', lastPrice: (info[a.asin] || {}).price ?? null, amazonNow: null, promo: '', gone: true, action: { id: a.id, kind: a.kind, status: a.status, message: a.message || '' } });
    }
    for (const g of groups.values()) { try { const r = db.prepare('SELECT v FROM meta WHERE k=?').get('upread|' + g.accountId + '|' + g.domain); g.read = r ? JSON.parse(r.v) : null; } catch (e) { g.read = null; } }
    return { groups: [...groups.values()].sort((x, y) => String(x.lock || '9').localeCompare(String(y.lock || '9')) || String(x.name).localeCompare(String(y.name))) };
  }
  // skip this delivery / cancel the subscription for one item on one account (you confirm in the hub first; HubAIO does it in that profile)
  function snsItem(userId, accountId, sid, mode) {
    if (mode === 'undo') { const n = db.prepare('DELETE FROM sell_actions WHERE user_id=? AND account_id=? AND sid=? AND picked_at IS NULL AND done_at IS NULL').run(userId, accountId, sid).changes; return { ok: true, removed: Number(n) }; }
    if (mode !== 'skip' && mode !== 'cancel') throw new Error('Skip or cancel');
    if (String(sid).startsWith('asin-')) throw new Error('HubAIO couldn\'t read this item\'s subscription ID, so it can\'t be skipped from the hub yet. Use Open S&S, or update HubAIO to 2.15 and sync.');
    const r = db.prepare('SELECT s.* FROM sns_items s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND s.account_id=? AND s.sid=?').get(userId, accountId, sid); if (!r) throw new Error('That item is no longer in this delivery (a sync changed it). Refresh the page.');
    if (db.prepare('SELECT 1 FROM sell_actions WHERE user_id=? AND account_id=? AND sid=? AND done_at IS NULL').get(userId, accountId, sid)) throw new Error('Already queued for this item');
    const t = now();
    db.prepare('INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,order_id,sid,qty,lock,arrive,batch,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(userId, accountId, r.domain, mode === 'cancel' ? 'sns_cancel' : 'sns_skip', r.asin, null, sid, r.qty || 1, r.lock || null, r.arrive || null, 'sns|' + accountId + '|' + sid + '|' + t, t);
    if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(accountId)) db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(userId, accountId, t);
    return { ok: true };
  }
  return { dueTick, saveAll, allSubs, cancelSubs, retry, failedCount, saveSubs, lines, view, plan, decide, undo, pendingFor, result, snsTools, upcoming, snsItem };
};
