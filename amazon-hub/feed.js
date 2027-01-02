// Scraper feed: your scraper pushes one update per ASIN (15,000+ an hour is fine). The hub drops every ASIN nobody is
// subscribed to in microseconds, compares the rest with the last push, and alerts each user's Discord the moment
// a subscribed item drops in price, gains a promotion, or changes its per-customer limit.
'use strict';
const crypto = require('node:crypto');

module.exports = function makeFeed({ db, now, metaGet, metaSet, discordPost, shortN }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS sub_asins(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, asin TEXT NOT NULL, seen_at TEXT NOT NULL, PRIMARY KEY(account_id, domain, asin));
CREATE TABLE IF NOT EXISTS amz_state(user_id INTEGER NOT NULL, asin TEXT NOT NULL, domain TEXT NOT NULL, amazon INTEGER, price REAL, promo TEXT, max_qty INTEGER, in_stock INTEGER, seen_at TEXT NOT NULL, PRIMARY KEY(user_id, asin, domain));
CREATE TABLE IF NOT EXISTS rebuy_watch(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, asin TEXT NOT NULL, domain TEXT NOT NULL, target REAL, title TEXT, account_id TEXT, bought TEXT, added_at TEXT NOT NULL, UNIQUE(user_id, asin, domain));
CREATE TABLE IF NOT EXISTS feed_state(asin TEXT NOT NULL, domain TEXT NOT NULL, price REAL, promo TEXT, max_qty INTEGER, in_stock INTEGER, seen_at TEXT NOT NULL, PRIMARY KEY(asin, domain));
CREATE TABLE IF NOT EXISTS feed_alerts(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL, type TEXT NOT NULL, asin TEXT NOT NULL, domain TEXT NOT NULL, dkey TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS feed_alerts_user ON feed_alerts(user_id, at);
CREATE INDEX IF NOT EXISTS feed_alerts_dkey ON feed_alerts(user_id, dkey);
CREATE TABLE IF NOT EXISTS feed_clears(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, asin TEXT NOT NULL, domain TEXT NOT NULL, price REAL NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user_id, asin, domain));`);
  for (const q of ['ALTER TABLE feed_alerts ADD COLUMN done_at TEXT', 'ALTER TABLE feed_alerts ADD COLUMN lock_until TEXT', 'ALTER TABLE feed_alerts ADD COLUMN expired INTEGER DEFAULT 0', 'ALTER TABLE feed_clears ADD COLUMN lock TEXT', 'ALTER TABLE feed_alerts ADD COLUMN reminded_at TEXT', 'ALTER TABLE feed_alerts ADD COLUMN reminds INTEGER DEFAULT 0']) { try { db.exec(q); } catch (e) { /* already there */ } }
  db.exec('CREATE TABLE IF NOT EXISTS sns_deliveries(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, lock TEXT NOT NULL, arrive TEXT, asins TEXT NOT NULL, found INTEGER, partial INTEGER, seen_at TEXT NOT NULL, PRIMARY KEY(account_id, domain, lock))');
  try { db.exec('ALTER TABLE settings ADD COLUMN edit_grace INTEGER DEFAULT 2'); } catch (e) { }
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const graceOf = userId => { const g = (db.prepare('SELECT edit_grace FROM settings WHERE user_id=?').get(userId) || {}).edit_grace; return g == null ? 2 : Math.max(0, Math.min(7, g)); };
  const ukDay = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value])); return p.year + '-' + p.month + '-' + p.day; };

  const TLD = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
  const REGION = { uk: '🇬🇧 UK', de: '🇩🇪 DE', fr: '🇫🇷 FR', it: '🇮🇹 IT', es: '🇪🇸 ES' }; const regionTag = d => d && d !== 'uk' && REGION[d] ? ' · ' + REGION[d] : ''; // EU alerts say which store
  const CCY = { uk: 'GBP', de: 'EUR', fr: 'EUR', it: 'EUR', es: 'EUR' };
  const SYM = { GBP: '£', EUR: '€' };

  // ---------- settings ----------
  const cfg = () => ({ live: metaGet('feed_live') === '1', key: metaGet('feed_key') || '', minDrop: +(metaGet('feed_min_drop') ?? 1) || 0, minPence: +(metaGet('feed_min_pence') ?? 0) || 0, remindMin: +(metaGet('feed_remind_min') ?? 10), priceOnly: metaGet('feed_price_only') === 'all' ? 'all' : 'promo' }); // price drops: only orders bought on a promotion (default), or all
  try { if (!metaGet('feed_promo_only_v1')) { if (metaGet('feed_price_only') !== 'all') db.prepare("UPDATE feed_alerts SET done_at=?, expired=2 WHERE type='price' AND done_at IS NULL AND json_extract(data,'$.how') IN ('plain','voucher')").run(now()); metaSet('feed_promo_only_v1', '1'); } } catch (e) { }
  const PROMO_HOW = new Set(['promo', 'both', 'unknown']); // unknown: bought before HubAIO recorded promos, so it might have been one
  const closeNonPromo = () => db.prepare("UPDATE feed_alerts SET done_at=?, expired=2 WHERE type='price' AND done_at IS NULL AND json_extract(data,'$.how') IN ('plain','voucher')").run(now()).changes;
  function newKey() { const k = 'feed_' + crypto.randomBytes(18).toString('base64url'); metaSet('feed_key', k); return k; }
  const keyOk = k => { const c = cfg().key; if (!c || !k) return false; const a = Buffer.from(String(k)), b = Buffer.from(c); return a.length === b.length && crypto.timingSafeEqual(a, b); };

  // ---------- stats (memory; resets with the server) ----------
  // only tracking Amazon as the seller: price rises and Amazon stopping / starting to sell still update the readings
  // (and close older alerts) but never alert
  const AMZ_ID = { uk: 'A3P5ROKL5A1OLE', de: 'A3JWKAKR8XB7XF', fr: 'A1X6FK5RDHNB96', it: 'A11IL2PNWYJU7H', es: 'A1AT7YVPFBWXBL' }; // Discord links open Amazon's own offer
  // a fall worth an alert: at least your % AND at least your pence, against what that account paid per unit
  // a repeat drop on the same item only alerts when it's a real further fall: at least 2% or 10p below the last alert, whichever is bigger (no more 1p re-alerts)
  const stepNeed = p => Math.max(0.10, (p || 0) * 0.02);
  const dropOk = (base, price) => { if (base == null || price == null) return false; const { minDrop, minPence } = cfg(); const fall = base - price; return fall > 0.004 && fall >= base * (minDrop || 0) / 100 - 0.0001 && fall * 100 >= (minPence || 0) - 0.0001; };
  const SILENT = new Set(['priceup', 'amazonout', 'amazonback', 'promoend']); // a promotion ending only closes its open alert
  // new promotions only go to Subscribe & Save orders bought without a promotion (multi-buy); vouchers don't count as one.
  // On an item's first reading the order must be known to have had no promotion.
  // a new promotion is worth knowing about on any Subscribe & Save order that wasn't itself bought on a promotion (voucher or plain S&S).
  // ("Promotion Applied" on the order can't tell: it holds the S&S discount and vouchers too, so how the order was bought decides.)
  const promoOk = x => !!x.sns && !['promo', 'both'].includes(x.how || 'unknown');
  db.prepare("UPDATE feed_alerts SET done_at=?, expired=2 WHERE done_at IS NULL AND type IN ('priceup','amazonout','amazonback','promoend')").run(now());
  // one-off tidy: an unread limit was once stored as 0, which made every first real reading look like "max qty up from 0"
  for (const tb of ['amz_state', 'feed_state']) db.prepare(`UPDATE ${tb} SET max_qty=NULL WHERE max_qty=0`).run();
  // max qty only alerts when it goes up to 30 (Amazon's ceiling); open alerts for smaller rises are closed
  for (const r of db.prepare("SELECT id, data FROM feed_alerts WHERE done_at IS NULL AND type='limit'").all()) { const d = JSON.parse(r.data); if (!(d.was >= 1) || !(d.maxQty >= 30)) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); }
  const st = { since: now(), received: 0, matched: 0, alerts: 0, rejected: 0, lastAt: null, lastMatchAt: null, hour: [] };
  function tick(kind, n = 1) { st[kind] += n; const h = new Date().toISOString().slice(0, 13); let b = st.hour[st.hour.length - 1]; if (!b || b.h !== h) { b = { h, received: 0, matched: 0, alerts: 0 }; st.hour.push(b); if (st.hour.length > 24) st.hour.shift(); } if (b[kind] != null) b[kind] += n; }

  // how an order was bought: on a promotion (3 for 2, Save x on 2…), with a voucher/coupon, both, or at the plain price
  // how an order was bought. Amazon.co.uk shows the Subscribe & Save discount, vouchers and real promotions all as one
  // "Promotion Applied" line, so the order page can't tell them apart. What decides it is what Amazon's own page was showing for
  // that item around the day the order was placed (the Discount profile's readings, kept per day in amz_log):
  //   a promotion (3 for 2, Save x on 2…) → promo · only a voucher → voucher · neither → just the S&S discount (plain).
  // With no reading for that item, the size decides: up to 20.5% off is the normal S&S discount (plain), more is unknown.
  db.exec('CREATE TABLE IF NOT EXISTS amz_log(user_id INTEGER NOT NULL, asin TEXT NOT NULL, domain TEXT NOT NULL, day TEXT NOT NULL, promo TEXT, voucher TEXT, PRIMARY KEY(user_id, asin, domain, day))');
  const logQ = db.prepare('SELECT day, promo, voucher FROM amz_log WHERE user_id=? AND asin=? AND domain=? AND day BETWEEN ? AND ?');
  const phrases = s0 => String(s0 || '').split(' · ').map(t => t.trim().toLowerCase()).filter(Boolean);
  const logRange = db.prepare('SELECT promo FROM amz_log WHERE user_id=? AND asin=? AND domain=? AND day BETWEEN ? AND ? AND promo IS NOT NULL');
  // the account ordered while this same promotion was already live on Amazon (seen from 14 days before the order to the day after): it was bought on it,
  // so the promotion is nothing new to that account; only a price drop is worth telling you about
  const boughtOnIt = (x, asin, domain, text) => { if (!x.bought || !x.userId) return false; const want = phrases(text); if (!want.length) return false;
    return logRange.all(x.userId, asin, domain, addDays(x.bought, -14), addDays(x.bought, 1)).some(r => phrases(r.promo).some(t => want.includes(t))); };
  const firstAfter = db.prepare('SELECT day, promo FROM amz_log WHERE user_id=? AND asin=? AND domain=? AND day>=? ORDER BY day LIMIT 1');
  // the Discount profile only starts watching an item once you've ordered it: if its first look came after the order (within 10 days), the order had more off than
  // Subscribe & Save alone, and that first look already showed this promotion, it was bought on it
  const seenOnFirstLook = (x, asin, domain, want) => { if (!x.bought || !x.userId || ['plain', 'voucher'].includes(x.how)) return false; const f = firstAfter.get(x.userId, asin, domain, addDays(x.bought, -14));
    return !!f && f.day > x.bought && f.day <= addDays(x.bought, 10) && phrases(f.promo).some(t => !want || want.includes(t)); };
  const boughtOnAny = (x, asin, domain) => ['promo', 'both'].includes(x.how) || (!!x.bought && !!x.userId && logRange.all(x.userId, asin, domain, addDays(x.bought, -14), addDays(x.bought, 1)).length > 0) || seenOnFirstLook(x, asin, domain, null);
  const promoFor = (x, asin, domain, text) => promoOk(x) && !boughtOnIt(x, asin, domain, text) && !seenOnFirstLook(x, asin, domain, phrases(text));
  // REPLEN: bought on a promotion, the delivery's still open, it's been 7+ days (you can re-subscribe), and a promotion is live again
  // the 7 days count from the account's LAST order of the item (any order, not only the subscription one), on the UK calendar
  // each user picks how many days to wait (default 7) and which of the morning / afternoon / evening reminders they want (Alerts › Replen settings)
  for (const q of ['ALTER TABLE settings ADD COLUMN replen_days INTEGER', 'ALTER TABLE settings ADD COLUMN replen_slots TEXT']) { try { db.exec(q); } catch (e) { } }
  const RC = new Map(); const SLOT_H = { morning: 9, afternoon: 14, evening: 19 };
  function replenCfg(uid) { const c = RC.get(uid); if (c && Date.now() - c.t < 60e3) return c.v;
    let r = {}; try { r = db.prepare('SELECT replen_days, replen_slots FROM settings WHERE user_id=?').get(uid) || {}; } catch (e) { }
    const days = Number.isInteger(r.replen_days) && r.replen_days >= 1 && r.replen_days <= 60 ? r.replen_days : 7;
    const slots = r.replen_slots == null ? [9, 14, 19] : String(r.replen_slots).split(',').map(x => SLOT_H[x]).filter(x => x != null).sort((a, b) => a - b);
    const v = { days, slots }; RC.set(uid, { t: Date.now(), v }); return v; }
  function setReplenCfg(uid, b) { const days = Math.round(+b.days); if (!(days >= 1 && days <= 60)) throw new Error('Days must be 1 to 60');
    const slots = ['morning', 'afternoon', 'evening'].filter(k => b[k]); db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(uid);
    db.prepare('UPDATE settings SET replen_days=?, replen_slots=? WHERE user_id=?').run(days, slots.join(','), uid); RC.delete(uid); return getReplenCfg(uid); }
  function getReplenCfg(uid) { const c = replenCfg(uid); return { days: c.days, morning: c.slots.includes(9), afternoon: c.slots.includes(14), evening: c.slots.includes(19) }; }
  const replenFor = (x, asin, domain) => { const last = x.lastBuy || x.bought; return !!x.sns && !x.past && (!x.recent || !!x.arrive) && !!last && last <= addDays(ukDay(), -replenCfg(x.userId).days) && boughtOnAny(x, asin, domain); };
  const howBought = (p, asin, userId) => {
    if (p.promo == null && p.voucher == null) return 'unknown'; // read before HubAIO recorded discounts
    const off = (+p.promo || 0) + (+p.voucher || 0); if (off < 0.005) return 'plain';
    const day = p.order_date || String(p.first_seen || '').slice(0, 10);
    if (userId && asin && day) {
      const from = new Date(Date.parse(day + 'T12:00:00Z') - 4 * 864e5).toISOString().slice(0, 10);
      const L0 = logQ.all(userId, asin, p.domain, from, addDays(day, 1)); const L = L0.some(x => x.day === day) ? L0.filter(x => x.day === day) : L0; // the order day's own readings win
      if (L.length) { const pr = L.some(x => x.promo), vo = L.some(x => x.voucher); return pr && vo ? 'both' : pr ? 'promo' : vo ? 'voucher' : 'plain'; }
    }
    const share = p.total != null && p.total + off > 0 ? off / (p.total + off) : null;
    if (+p.voucher > 0.004 && !(+p.promo > 0.004)) return 'voucher'; // labelled as a voucher on the order itself
    // no record of what Amazon showed: up to 20.5% off is the plain S&S discount; anything bigger could be a promotion or a big voucher,
    // so it's left as unknown, which gets both alerts (a new promotion, and a price drop) rather than a guess that could miss one
    return share != null && share <= 0.205 ? 'plain' : 'unknown';
  };
  const HOW = { promo: { t: 'PROMO PRICE DROP', s: 'Promo price drop', why: 'Purchased on promo and the price has since reduced' }, voucher: { t: 'VOUCHER PRICE DROP', s: 'Voucher price drop', why: 'Purchased on voucher and the price has since reduced' },
    both: { t: 'PROMO + VOUCHER PRICE DROP', s: 'Promo + voucher price drop', why: 'Purchased on promo and voucher and the price has since reduced' }, plain: { t: 'PRICE DROP', s: 'Price drop', why: 'Purchased at full price and the price has since reduced' }, unknown: { t: 'PRICE DROP', s: 'Price drop', why: 'The price has reduced since you bought it' }, mixed: { t: 'PRICE DROP', s: 'Price drop', why: 'Accounts bought it different ways: see each account below' } };
  const TAG = { promo: 'on promo', voucher: 'on voucher', both: 'on promo + voucher', plain: 'full price' };
  // ---------- who watches what: asin|domain -> [{ userId, accountId, name, paid, currency, promoPaid }] ----------
  let watch = new Map(), builtAt = 0, dirty = true;
  // Amazon only: an order a third-party seller sold isn't watched (the watch reads Amazon's own offer; a marketplace seller's price, promo or stock isn't yours to act on)
  const thirdParty = s => { s = String(s || '').trim(); return !!s && !(/^amazon\b/i.test(s) && !/marketplace/i.test(s)); };
  let skipped3p = new Map();
  function build() {
    const sk = new Map(); const skip = (userId, asin, dom) => { const k = userId + '|' + asin + '|' + dom; sk.set(k, 1); };
    const w = new Map(); const add = (asin, dom, x) => { const k = asin + '|' + dom; const l = w.get(k) || []; if (!l.some(y => y.accountId === x.accountId && !!y.past === !!x.past)) l.push(x); w.set(k, l); };
    const accts = new Map(db.prepare('SELECT id, user_id, email, label FROM accounts').all().map(a => [a.id, a]));
    // what you paid: the latest Subscribe & Save order of each item, per account (order total shared across its items, so promos count)
    const paid = new Map(); const lastBuy = new Map(); // account|store|ASIN -> the day of its newest order of any kind
    const since = new Date(Date.now() - 150 * 864e5).toISOString().slice(0, 10);
    for (const p of db.prepare("SELECT account_id, domain, order_date, first_seen, total, currency, items, promo, voucher, kind FROM purchases WHERE cancelled=0 AND COALESCE(order_date, substr(first_seen,1,10)) >= ? ORDER BY COALESCE(order_date, substr(first_seen,1,10))").all(since)) {
      let items = []; try { items = JSON.parse(p.items || '[]'); } catch { }
      const allPriced = items.every(i => i.unitPrice != null); const base = items.map(i => (allPriced ? i.unitPrice : 1) * (i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1;
      items.forEach((i, n) => {
        if (!i.asin) return; { const lk = p.account_id + '|' + p.domain + '|' + String(i.asin).toUpperCase(); const dy = p.order_date || String(p.first_seen || '').slice(0, 10); if (dy && (!lastBuy.get(lk) || dy > lastBuy.get(lk))) lastBuy.set(lk, dy); }
        const q = i.qty || 1; const line = p.total != null ? p.total * base[n] / sum : i.unitPrice != null ? i.unitPrice * q : null;
        const pk = p.account_id + '|' + p.domain + '|' + i.asin; if (p.kind !== 'sns' && (paid.get(pk) || {}).sns) return; // an item's Subscribe & Save order wins over a later one-off buy
        paid.set(pk, { seller: String(i.soldBy || '').trim(), day: p.order_date || String(p.first_seen || '').slice(0, 10), list: i.unitPrice ?? null, first: i.firstPrice ?? i.unitPrice ?? null, unit: line == null ? null : Math.round(line / q * 100) / 100, currency: p.currency || CCY[p.domain], promo: p.promo, sns: p.kind === 'sns', how: howBought(p, i.asin, (accts.get(p.account_id) || {}).user_id) });
      });
    }
    // only the items in each account's upcoming Subscribe & Save delivery that can still be edited (last day to edit is today or later)
    const subs = new Map(); for (const r of db.prepare('SELECT account_id, domain, asin FROM sub_asins').all()) { const k = r.account_id + '|' + r.domain; (subs.get(k) || subs.set(k, new Set()).get(k)).add(r.asin); }
    const today = ukDay();
    // placed, not cancelled, not delivered Subscribe & Save orders, by account|store|ASIN -> their delivery days
    const placedMap = new Map(); for (const p of db.prepare("SELECT account_id, domain, delivery_date, items FROM purchases WHERE cancelled=0 AND delivered=0 AND kind='sns' AND delivery_date >= ?").all(addDays(today, -3))) { let it = []; try { it = JSON.parse(p.items || '[]'); } catch { } for (const i of it) if (i.asin) { const k = p.account_id + '|' + p.domain + '|' + String(i.asin).toUpperCase(); (placedMap.get(k) || placedMap.set(k, []).get(k)).push(p.delivery_date); } }
    const placed = (acc, dom, asin, arrive) => { const L = placedMap.get(acc + '|' + dom + '|' + String(asin).toUpperCase()); if (!L) return false; if (!arrive) return true; const t = Date.parse(arrive); return L.some(d => Math.abs(Date.parse(d) - t) <= 3 * 864e5); };
    // a delivery stays watched until its last day to edit plus your grace days (orders can still be changed after it locks)
    for (const u of db.prepare('SELECT * FROM sns_deliveries WHERE lock >= ? ORDER BY lock').all(addDays(today, -7))) {
      const a = accts.get(u.account_id); if (!a) continue; const until = addDays(u.lock, graceOf(a.user_id)); if (until < today) continue; const sub = subs.get(u.account_id + '|' + u.domain);
      let list = []; try { list = JSON.parse(u.asins); } catch { }
      if (sub && sub.size) { const both = list.filter(x => sub.has(x)); if (both.length) list = both; } // drops anything that isn't one of your subscriptions
      for (const asin of list) {
        if (!placed(u.account_id, u.domain, asin, u.arrive)) continue; // Amazon hasn't placed the order for this delivery yet: nothing to edit, and it's charged at the price on the day it's placed
        const pd = paid.get(u.account_id + '|' + u.domain + '|' + asin) || {};
        if (thirdParty(pd.seller)) { skip(a.user_id, asin, u.domain); continue; }
        add(asin, u.domain, { userId: a.user_id, accountId: a.id, name: shortN(a), lock: u.lock, until, arrive: u.arrive, paid: pd.unit ?? null, list: pd.list ?? null, first: pd.first ?? null, bought: pd.day || null, lastBuy: lastBuy.get(u.account_id + '|' + u.domain + '|' + String(asin).toUpperCase()) || null, currency: pd.currency || CCY[u.domain], promoPaid: pd.promo ?? null, how: pd.how || 'unknown', sns: true });
      }
    }
    // and every Subscribe & Save order not yet delivered (placed in the last 60 days), so the Discount profile's checks cover it too
    const since30 = addDays(today, -30);
    for (const p of db.prepare("SELECT account_id, domain, order_date, first_seen, items, promo, delivery_date FROM purchases WHERE cancelled=0 AND delivered=0 AND kind='sns' AND COALESCE(order_date, substr(first_seen,1,10)) >= ? AND (delivery_date IS NULL OR delivery_date > ?)").all(addDays(today, -60), addDays(today, 1))) { // only orders arriving in 2+ days: one arriving today or tomorrow is already dispatched, and one whose delivery day has passed has arrived: not watched, even if its account hasn't synced since // upcoming Subscribe & Save orders only: delivered and one-off orders can't be edited
      const a = accts.get(p.account_id); if (!a) continue; let items = []; try { items = JSON.parse(p.items || '[]'); } catch { }
      for (const i of items) { if (!i.asin || !/^[A-Z0-9]{10}$/.test(i.asin)) continue; const k = i.asin + '|' + p.domain; if ((w.get(k) || []).some(y => y.accountId === a.id)) continue;
        const pd = paid.get(p.account_id + '|' + p.domain + '|' + i.asin) || {};
        if (thirdParty(i.soldBy) || thirdParty(pd.seller)) { skip(a.user_id, i.asin, p.domain); continue; }
        add(i.asin, p.domain, { userId: a.user_id, accountId: a.id, name: shortN(a), lock: null, until: null, arrive: p.delivery_date || null, recent: true, paid: pd.unit ?? null, list: pd.list ?? null, first: pd.first ?? null, bought: pd.day || null, lastBuy: lastBuy.get(p.account_id + '|' + p.domain + '|' + i.asin) || null, currency: pd.currency || CCY[p.domain], promoPaid: pd.promo ?? null, how: pd.how || 'unknown', sns: !!pd.sns }); }
    }
    // your Re-buy watch: one-off buys you ticked ★ — watched until you remove them, BUY AGAIN when Amazon is back at your price
    for (const rw of db.prepare('SELECT * FROM rebuy_watch').all()) { const a = rw.account_id != null ? (accts.get(Number(rw.account_id)) || accts.get(rw.account_id)) : null;
      add(rw.asin, rw.domain, { userId: rw.user_id, accountId: a ? a.id : 'rw' + rw.id, name: a ? shortN(a) : 'Re-buy watch', lock: null, until: null, arrive: null, recent: true, past: true, paid: rw.target, list: rw.target, first: rw.target, bought: rw.bought || null, currency: CCY[rw.domain], promoPaid: null, how: 'plain', sns: true, rw: rw.id }); }
    for (const k of sk.keys()) { const [uid, asin, dom] = k.split('|'); if (w.has(asin + '|' + dom) && w.get(asin + '|' + dom).some(x => String(x.userId) === uid)) sk.delete(k); } // still watched for another account that bought it from Amazon
    skipped3p = new Map(); for (const k of sk.keys()) { const uid = k.split('|')[0]; skipped3p.set(uid, (skipped3p.get(uid) || 0) + 1); }
    watch = w; builtAt = Date.now(); dirty = false;
    try { if (!metaGet('feed_price_above_v1')) { // one-off: close open price-drop alerts where the price is still at or above what every account paid
      for (const r of db.prepare("SELECT id, data FROM feed_alerts WHERE done_at IS NULL AND type='price'").all()) { let d = {}; try { d = JSON.parse(r.data); } catch (e) { }
        const per = d.per || []; if (per.length && d.price != null && per.every(x => (x.list ?? x.paid) != null && d.price >= (x.list ?? x.paid) - 0.004)) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); }
      metaSet('feed_price_above_v1', '1'); } } catch (e) { console.error('feed price tidy', e.message); }
    try { if (!metaGet('feed_promo_bought_v1')) { // one-off: close open "new promotion" alerts on orders that were bought on that promotion
      for (const r of db.prepare("SELECT id, user_id, asin, domain, data FROM feed_alerts WHERE done_at IS NULL AND type='promo'").all()) { let d = {}; try { d = JSON.parse(r.data); } catch (e) { }
        const ids = new Set(d.accountIds || []); const l = (w.get(r.asin + '|' + r.domain) || []).filter(x => x.userId === r.user_id && (!ids.size || ids.has(x.accountId)));
        if (l.length && !l.some(x => promoFor(x, r.asin, r.domain, d.promo))) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); }
      metaSet('feed_promo_bought_v1', '1'); } } catch (e) { console.error('feed promo tidy', e.message); }
  }
  // what the Discount profile checks each run: one user's watched items, items with a delivery that can still be changed first
  const rotate = new Map();
  // shard = [i, n]: with n Discount profiles running the watch, each takes its own share of the ASINs (the same ones every lap), so a lap is n times shorter
  const shardOf = asin => { let h = 0; for (const ch of String(asin)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  function amazonWatch(userId, max = 100, shard = [0, 1]) {
    const [si, sn] = shard; if (sn > 1) { const mine = x => shardOf(x.asin) % sn === si; const all = amazonWatchAll(userId, max * sn, 60 * sn, userId + '|' + si + '/' + sn); return all.filter(mine); }
    return amazonWatchAll(userId, max, 60, userId);
  }
  function amazonWatchAll(userId, max, turnN, rkey) {
    ensure(); const out = [];
    for (const [k, l] of watch) { const mine = l.filter(x => x.userId === userId); if (!mine.length) continue; const [asin, domain] = k.split('|'); out.push({ asin, domain, pending: mine.some(x => !x.recent) }); }
    // open deliveries every lap; everything else you've bought on S&S (for BUY AGAIN) a batch of 60 per lap, in turn, so the lap stays quick
    const pend = out.filter(x => x.pending).sort((a, b) => a.asin.localeCompare(b.asin)); const rest = out.filter(x => !x.pending).sort((a, b) => a.asin.localeCompare(b.asin));
    const off = (rotate.get(rkey) || 0) % Math.max(1, rest.length); rotate.set(rkey, off + turnN);
    const turn = rest.length <= turnN ? rest : rest.slice(off, off + turnN).concat(off + turnN > rest.length ? rest.slice(0, off + turnN - rest.length) : []);
    return pend.slice(0, max).concat(turn).slice(0, Math.max(max, pend.length + turnN)).map(({ asin, domain }) => ({ asin, domain }));
  }
  // ---------- fast-read test: a third Discount profile reads every item without opening the page; compared with the loops' full-page readings ----------
  function testWatch(userId) { return amazonWatchAll(userId, 300, 120, userId + '|test').filter(x => (x.domain || 'uk') === 'uk'); } // its own rotation, so it never shifts the loops'
  function fastEnsure() { db.exec(`CREATE TABLE IF NOT EXISTS fr_stats(user_id INTEGER, field TEXT, n INTEGER DEFAULT 0, ok INTEGER DEFAULT 0, PRIMARY KEY(user_id, field));
    CREATE TABLE IF NOT EXISTS fr_diff(id INTEGER PRIMARY KEY, user_id INTEGER, at TEXT, asin TEXT, field TEXT, full TEXT, fast TEXT);
    CREATE TABLE IF NOT EXISTS fr_meta(user_id INTEGER PRIMARY KEY, reads INTEGER DEFAULT 0, compared INTEGER DEFAULT 0, ms INTEGER DEFAULT 0, aod INTEGER DEFAULT 0, started TEXT)`); }
  function compareFast(userId, list) {
    fastEnsure(); const out = { compared: 0 };
    const bump = db.prepare('INSERT INTO fr_stats(user_id,field,n,ok) VALUES(?,?,1,?) ON CONFLICT(user_id,field) DO UPDATE SET n=n+1, ok=ok+excluded.ok');
    const diff = db.prepare('INSERT INTO fr_diff(user_id,at,asin,field,full,fast) VALUES(?,?,?,?,?,?)');
    db.prepare('INSERT INTO fr_meta(user_id,started) VALUES(?,?) ON CONFLICT(user_id) DO NOTHING').run(userId, now());
    for (const r of (Array.isArray(list) ? list : []).slice(0, 50)) {
      const asin = String(r && r.asin || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin) || !r || r.status !== 'ok') continue;
      db.prepare('UPDATE fr_meta SET reads=reads+1, ms=ms+?, aod=aod+? WHERE user_id=?').run(Math.max(0, Math.min(60000, +r.ms || 0)), r.needsAod ? 1 : 0, userId);
      if (r.needsAod) continue; // Amazon only under "Other sellers": the test doesn't read that panel, so nothing to compare
      const prev = db.prepare("SELECT * FROM amz_state WHERE user_id=? AND asin=? AND domain='uk'").get(userId, asin);
      if (!prev || !prev.seen_at || Date.now() - Date.parse(prev.seen_at) > 10 * 60e3) continue; // only against a full-page reading from the last 10 minutes
      const am = r.amazon === true ? 1 : 0; const sp = am ? splitPromo(Array.isArray(r.promos) ? r.promos.map(x => String(x).slice(0, 160)) : [], null, asin, 'uk') : { promoText: '' };
      const f = { seller: [prev.amazon ? 'Amazon' : 'not Amazon', am ? 'Amazon' : 'not Amazon'] };
      if (am && prev.amazon) {
        f.stock = [prev.in_stock ? 'in stock' : 'out of stock', r.inStock ? 'in stock' : 'out of stock'];
        const pr = Number.isFinite(+r.price) && +r.price > 0 ? Math.round(+r.price * 100) / 100 : null; if (pr != null && prev.price != null) f.price = ['£' + (+prev.price).toFixed(2), '£' + pr.toFixed(2)]; else if (pr == null) f.price = ['£' + (prev.price != null ? (+prev.price).toFixed(2) : '?'), 'not found'];
        f.promo = [prev.promo || '(none)', sp.promoText || '(none)'];
        const mq = r.maxQty != null && Number.isFinite(+r.maxQty) ? String(Math.trunc(+r.maxQty)) : 'not found'; if (prev.max_qty != null || mq !== 'not found') f.limit = [prev.max_qty != null ? String(prev.max_qty) : 'not found', mq];
      }
      out.compared++; db.prepare('UPDATE fr_meta SET compared=compared+1 WHERE user_id=?').run(userId);
      for (const [k, [a, b]] of Object.entries(f)) { const ok = a === b ? 1 : 0; bump.run(userId, k, ok); if (!ok) diff.run(userId, now(), asin, k, a.slice(0, 160), b.slice(0, 160)); }
    }
    db.prepare('DELETE FROM fr_diff WHERE user_id=? AND id NOT IN (SELECT id FROM fr_diff WHERE user_id=? ORDER BY id DESC LIMIT 200)').run(userId, userId);
    return out;
  }
  function fastView(userId) {
    fastEnsure(); const m = db.prepare('SELECT * FROM fr_meta WHERE user_id=?').get(userId); if (!m) return null;
    const st = Object.fromEntries(db.prepare('SELECT field, n, ok FROM fr_stats WHERE user_id=?').all(userId).map(r => [r.field, { n: r.n, pct: r.n ? Math.round(r.ok / r.n * 1000) / 10 : null }]));
    return { started: m.started, reads: m.reads, compared: m.compared, aod: m.aod, avgMs: m.reads ? Math.round(m.ms / m.reads) : null, fields: st,
      diffs: db.prepare('SELECT at, asin, field, full, fast FROM fr_diff WHERE user_id=? ORDER BY id DESC LIMIT 15').all(userId) };
  }
  function fastReset(userId) { fastEnsure(); for (const t of ['fr_stats', 'fr_diff', 'fr_meta']) db.prepare('DELETE FROM ' + t + ' WHERE user_id=?').run(userId); }
  // the Discount profile's readings of Amazon's own offer: any change is flagged (any price drop or rise, a promotion appearing,
  // changing or ending, the per-customer limit changing, Amazon going out of stock or coming back). Only Amazon's own offer counts.
  function fromProfile(userId, list) {
    ensure(); let alerts = 0, read = 0;
    for (const r of (Array.isArray(list) ? list : []).slice(0, 50)) {
      const asin = String(r && r.asin || '').toUpperCase(); const domain = ['uk', 'de', 'fr', 'it', 'es'].includes(r && r.domain) ? r.domain : 'uk';
      if (!/^[A-Z0-9]{10}$/.test(asin) || !r || r.status !== 'ok') continue; read++;
      const whoAll = (watch.get(asin + '|' + domain) || []).filter(x => x.userId === userId); const who = whoAll.filter(x => !x.past); // past = bought before, nothing left to edit: only BUY AGAIN 
      const promosRaw = Array.isArray(r.promos) ? r.promos.map(x => String(x).slice(0, 160)) : [];
      const sp = r.amazon ? splitPromo(promosRaw, null, asin, domain) : { promoText: '', voucherText: '' };
      const cur = { amazon: r.amazon === true ? 1 : 0, price: r.amazon && Number.isFinite(+r.price) && +r.price > 0 ? Math.round(+r.price * 100) / 100 : null, promo: sp.promoText || '', max_qty: r.amazon && r.maxQty != null && Number.isFinite(+r.maxQty) && +r.maxQty >= 1 ? Math.trunc(+r.maxQty) : null, in_stock: r.amazon ? (r.inStock ? 1 : 0) : 0 };
      const prev = db.prepare('SELECT * FROM amz_state WHERE user_id=? AND asin=? AND domain=?').get(userId, asin, domain);
      db.prepare(`INSERT INTO amz_state(user_id,asin,domain,amazon,price,promo,max_qty,in_stock,seen_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,asin,domain) DO UPDATE SET amazon=excluded.amazon, price=COALESCE(excluded.price, price), promo=excluded.promo, max_qty=COALESCE(excluded.max_qty, max_qty), in_stock=excluded.in_stock, seen_at=excluded.seen_at`)
        .run(userId, asin, domain, cur.amazon, cur.price, cur.promo, cur.max_qty, cur.in_stock, now());
      if (r.amazon) { const day = ukDay(); const old = db.prepare('SELECT promo, voucher FROM amz_log WHERE user_id=? AND asin=? AND domain=? AND day=?').get(userId, asin, domain, day) || {};
        const add = (a, b) => [...new Set([...(a ? a.split(' · ') : []), ...(b ? b.split(' · ') : [])])].join(' · ').slice(0, 300) || null;
        db.prepare('INSERT INTO amz_log(user_id,asin,domain,day,promo,voucher) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,asin,domain,day) DO UPDATE SET promo=excluded.promo, voucher=excluded.voucher').run(userId, asin, domain, day, add(old.promo, sp.promoText), add(old.voucher, sp.voucherText));
        db.prepare('DELETE FROM amz_log WHERE day < ?').run(new Date(Date.now() - 200 * 864e5).toISOString().slice(0, 10)); }
      if (!whoAll.length) continue;
      const found = [];
      const sellable = cur.amazon && cur.in_stock;
      const stale = prev && prev.seen_at && Date.now() - Date.parse(prev.seen_at) > 24 * 3600e3; // the watch was off for a while: changes in the gap aren't news
      if (prev && !stale) {
        const wasSellable = prev.amazon && prev.in_stock;
        if (wasSellable && !sellable) found.push({ type: 'amazonout', accounts: who, data: { why: r.amazon ? 'out of stock' : 'not sold by Amazon (' + String(r.seller || 'another seller').slice(0, 60) + ')' }, dval: 'out' });
        if (!wasSellable && sellable) found.push({ type: 'amazonback', accounts: who, data: { price: cur.price }, dval: 'back' });
        if (sellable && cur.price != null && prev.price != null && Math.abs(cur.price - prev.price) > 0.004) {
          // a drop only counts for accounts that would now pay less than they did (it can fall from yesterday's price and still be above what you paid)
          const { minDrop } = cfg(); const base = x => x.list ?? x.paid; void minDrop; const below = who.filter(x => base(x) == null || dropOk(base(x), cur.price));
          if (cur.price < prev.price) { if (below.length) found.push({ type: 'price', accounts: below, data: { price: cur.price, was: prev.price }, dval: cur.price.toFixed(2) }); }
          else found.push({ type: 'priceup', accounts: who, data: { price: cur.price, was: prev.price }, dval: cur.price.toFixed(2) });
        }
        if (sellable && cur.promo && cur.promo !== (prev.promo || '') && who.some(x => promoFor(x, asin, domain, cur.promo))) found.push({ type: 'promo', accounts: who.filter(x => promoFor(x, asin, domain, cur.promo)), data: { promo: cur.promo, price: cur.price, was: prev.promo || null }, dval: cur.promo.slice(0, 60) });
        if (prev.promo && !cur.promo && cur.amazon) found.push({ type: 'promoend', accounts: who, data: { was: prev.promo, price: cur.price }, dval: prev.promo.slice(0, 60) });
        if (sellable && cur.max_qty >= 30 && prev.max_qty >= 1 && prev.max_qty < 30) found.push({ type: 'limit', accounts: who, data: { maxQty: cur.max_qty, was: prev.max_qty }, dval: String(cur.max_qty) });
      }
      // BUY AGAIN: anything you've bought on Subscribe & Save (open, delivered or a one-off sub order) now cheaper than you paid
      if (sellable && cur.price != null) { const b0 = x => x.list ?? x.paid; // back at (or under) the price you bought at: you were happy at that price, so it's worth buying again
        const cheaper = whoAll.filter(x => x.past && b0(x) != null && cur.price <= b0(x) + 0.004);
        if (cheaper.length) { const low = Math.min(...cheaper.map(b0)); const top = Math.max(...cheaper.map(b0));
          found.push({ type: 'rebuy', accounts: cheaper, data: { price: cur.price, low, top, below: dropOk(top, cur.price), newDip: !prev || prev.price == null || prev.price > top + 0.004, last: cheaper.map(x => x.bought).filter(Boolean).sort().pop() || null }, dval: cur.price.toFixed(2) }); } }
      if (sellable && cur.promo) { const rp = who.filter(x => replenFor(x, asin, domain)); if (rp.length) found.push({ type: 'replen', accounts: rp, data: { promo: cur.promo, price: cur.price }, dval: cur.promo.slice(0, 60) }); }
      if (!prev || stale) if (sellable) { // first reading, or the first after a gap of over a day: a price below what you paid, or a promotion, is worth knowing now
        const base = x => x.list ?? x.paid; const below = who.filter(x => base(x) != null && dropOk(base(x), cur.price));
        if (below.length) found.push({ type: 'price', accounts: below, data: { price: cur.price, was: null }, dval: cur.price.toFixed(2) });
        { const np = who.filter(x => promoFor(x, asin, domain, cur.promo)); if (cur.promo && np.length) found.push({ type: 'promo', accounts: np, data: { promo: cur.promo, price: cur.price }, dval: cur.promo.slice(0, 60) }); } // first sight: only accounts known to have bought it with no promotion
      }
      if (found.length) { supersede(userId, asin, domain, found, cur); const send = found.filter(a => !SILENT.has(a.type)); if (send.length) alerts += handle({ asin, domain, price: cur.price }, null, send, true); }
    }
    const fw = freshWording.splice(0); if (fw.length) postWording(fw).catch(() => {});
    return { ok: true, read, alerts };
  }
  // a newer reading replaces what an open alert said: those stop repeating and show as replaced (expired = 2)
  function supersede(userId, asin, domain, found, cur) {
    const close = (types, extra = () => true) => { for (const r of db.prepare(`SELECT id, type, data FROM feed_alerts WHERE user_id=? AND asin=? AND domain=? AND done_at IS NULL AND type IN (${types.map(() => '?').join(',')})`).all(userId, asin, domain, ...types))
      if (extra(JSON.parse(r.data))) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); };
    const has = t => found.some(a => a.type === t);
    if (has('amazonout')) close(['price', 'promo', 'limit', 'amazonback']);
    if (has('amazonback')) close(['amazonout']);
    if (has('promoend') || has('promo')) close(['promo']);
    if (has('price') || has('priceup')) close(['price'], d => cur.price == null || d.price == null || cur.price !== d.price);
    if (has('limit')) close(['limit']);
  }
  // open price drops, promotions and max-qty changes keep repeating on Discord until you tick them off
  const REPEAT = new Set(['price', 'promo', 'limit']);
  // replens don't repeat every few minutes: a gentle reminder each morning, afternoon and evening (UK time) until you tick Actioned
  const REPLEN_SLOTS = [9, 14, 19];
  function lastReplenSlot(t = Date.now(), SL = REPLEN_SLOTS) { // the most recent of the chosen 09:00 / 14:00 / 19:00 in London, as a UTC timestamp (none chosen: never)
    if (!SL.length) return -Infinity; const REPLEN_SLOTS_ = SL; // none picked: every open replen counts as already reminded
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(t)).map(x => [x.type, x.value]));
    const h = +p.hour % 24, wall = Date.UTC(+p.year, +p.month - 1, +p.day, h, +p.minute); const off = wall - Math.floor(t / 60e3) * 60e3; // London's lead on UTC
    const slot = [...REPLEN_SLOTS_].reverse().find(x => x <= h); const day = Date.UTC(+p.year, +p.month - 1, +p.day);
    return (slot != null ? day + slot * 3600e3 : day - 24 * 3600e3 + REPLEN_SLOTS_[REPLEN_SLOTS_.length - 1] * 3600e3) - off;
  }
  async function remind() {
    const mins = cfg().remindMin; if (!(mins > 0)) return 0; expire();
    const cut = new Date(Date.now() - mins * 60e3).toISOString(); let n = 0;
    const rows = db.prepare(`SELECT id, user_id, at, type, asin, domain, data, reminds, reminded_at FROM feed_alerts WHERE done_at IS NULL AND type IN ('price','promo','limit','replen') AND COALESCE(reminded_at, at) < ? AND at > ? ORDER BY id`).all(cut, new Date(Date.now() - 30 * 864e5).toISOString()); // repeats carry on until you tick ✓ Actioned or the last day to edit passes (alerts are kept 30 days)
    const rows2 = db.prepare(`SELECT id, user_id, at, type, asin, domain, data, reminds, reminded_at FROM feed_alerts WHERE done_at IS NULL AND type='replen' AND at > ? ORDER BY id`).all(new Date(Date.now() - 30 * 864e5).toISOString()); for (const r of rows2) if (!rows.some(x => x.id === r.id)) rows.push(r); rows.sort((a, b) => a.id - b.id);
    const latest = new Map(); for (const r of rows) latest.set(r.user_id + '|' + r.type + '|' + r.asin + '|' + r.domain, r); // only the newest open alert per item and kind
    for (const r of rows) if (r.type === 'replen' && latest.get(r.user_id + '|replen|' + r.asin + '|' + r.domain) !== r) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); // one open replen per item: an older one gives way to the newer
    ensure();
    const slotAtFor = new Map(); const slotAtOf = uid => { if (!slotAtFor.has(uid)) slotAtFor.set(uid, lastReplenSlot(Date.now(), replenCfg(uid).slots)); return slotAtFor.get(uid); };
    for (const r of latest.values()) {
      let back = false; // a paused replen whose promotion is live again: pinged straight away, then back on the morning / afternoon / evening reminders
      // only repeat what's still true: the price still below what they paid, the promotion still live, the order still open
      { let d0 = {}; try { d0 = JSON.parse(r.data); } catch (e) { }
        const st = db.prepare('SELECT price, promo, max_qty, seen_at FROM amz_state WHERE user_id=? AND asin=? AND domain=?').get(r.user_id, r.asin, r.domain) || db.prepare('SELECT price, promo, max_qty, seen_at FROM feed_state WHERE asin=? AND domain=?').get(r.asin, r.domain);
        const ids = new Set(d0.accountIds || []); const live = (watch.get(r.asin + '|' + r.domain) || []).filter(x => x.userId === r.user_id && (!ids.size || ids.has(x.accountId)));
        const has = t => phrases(st && st.promo).some(p => phrases(t).includes(p));
        const still = r.type === 'price' ? live.filter(x => st && st.price != null && ((x.list ?? x.paid) == null || dropOk(x.list ?? x.paid, st.price)))
          : r.type === 'promo' ? (has(d0.promo) ? live.filter(x => promoFor(x, r.asin, r.domain, d0.promo)) : [])
          : r.type === 'replen' ? live.filter(x => replenFor(x, r.asin, r.domain))
          : (st && st.max_qty >= 30 ? live : []);
        if (r.type === 'replen' && still.length) { // a replen stays open until you tick Actioned (or the delivery can't be changed): while the promotion is off it waits quietly
          if (!has(d0.promo)) { if (!d0.paused) { d0.paused = now(); db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify(d0), r.id); } continue; }
          if (d0.paused) { back = true; delete d0.paused; d0.backAt = now(); db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify(d0), r.id); r.data = JSON.stringify(d0); }
          else if (Date.parse(r.reminded_at || r.at) >= slotAtOf(r.user_id)) continue; // already reminded (or first alerted) since this slot (or no reminder times picked)
        }
        if (!still.length) { db.prepare('UPDATE feed_alerts SET done_at=?, expired=3 WHERE id=?').run(now(), r.id); continue; } // no longer true: closed instead of repeated
        if (still.length < live.length || (d0.accounts || []).length !== still.length) { d0.accounts = still.map(x => x.name); d0.accountIds = still.map(x => x.accountId); db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify(d0), r.id); r.data = JSON.stringify(d0); } }
      const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(r.user_id) || {};
      db.prepare('UPDATE feed_alerts SET reminded_at=?, reminds=COALESCE(reminds,0)+1 WHERE id=?').run(now(), r.id);
      if (!s.discord_url) continue;
      const d = JSON.parse(r.data); const c = d.currency || CCY[r.domain]; const k = (r.reminds || 0) + 1;
      const line = r.type === 'price' ? '*' + (HOW[d.how] || HOW.plain).why + '*\n' + (HOW[d.how] || HOW.plain).s + ' · now **' + money(d.price, c) + '**' + (d.was != null ? ' (was ' + money(d.was, c) + ')' : '')
        : r.type === 'promo' || r.type === 'replen' ? '**' + d.promo + '**' + (d.price != null ? ' · price ' + money(d.price, c) : '')
        : r.type === 'limit' ? 'Max qty now **' + (d.maxQty >= 30 ? '30+ (limit lifted)' : d.maxQty) + '** (was ' + d.was + ')' : 'Amazon is selling it again' + (d.price != null ? ' at ' + money(d.price, c) : '');
      const ago = Math.round((Date.now() - new Date(r.at).getTime()) / 60e3);
      try {
        const slotName = back ? 'Back' : r.type === 'replen' ? ({ 9: 'Morning', 14: 'Afternoon', 19: 'Evening' })[new Date(slotAtOf(r.user_id)).toLocaleString('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }) * 1] || 'Reminder' : '';
        const res = await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: (back ? '🔔 PROMO BACK · ' : r.type === 'replen' ? '🔁 ' + slotName.toUpperCase() + ' REMINDER · ' : '🔁 STILL OPEN · ') + (r.type === 'price' ? (HOW[d.how] || HOW.plain).t : TITLE[r.type]) + regionTag(r.domain), url: 'https://www.amazon.' + TLD[r.domain] + '/dp/' + r.asin + '?smid=' + (AMZ_ID[r.domain] || AMZ_ID.uk) + '&psc=1', color: COLOR[r.type],
          description: line + '\n\nFirst alerted ' + (ago < 90 ? ago + ' min' : Math.round(ago / 60) + ' h') + ' ago · reminder ' + k + '\n**Accounts:** ' + (d.accounts || []).join(', ') + (r.type === 'replen' ? '\n\nTry subscribing again. If Amazon says it\'s too soon (168 hours), you\'ll be reminded again this ' + (back ? 'at the next 9am / 2pm / 7pm' : slotName === 'Morning' ? 'afternoon' : slotName === 'Afternoon' ? 'evening' : 'tomorrow morning') + '. Tick **✓ Actioned** in hub › Price alerts once it\'s replenned.' : '\n\nTick **✓ Actioned** in hub › Alerts to stop these.'),
          fields: [{ name: 'ASIN', value: '`' + r.asin + '`', inline: true }, { name: 'Store', value: 'amazon.' + TLD[r.domain], inline: true }] }] }, r.type === 'replen'); // replen reminders are already spaced out: straight to Discord, not held for the digest
        if (res.ok) await discordPost(s.discord_url, { username: 'Accounts Hub', content: r.asin }, r.type === 'replen');
        n++;
      } catch (e) { console.error('feed remind', e.message); }
    }
    return n;
  }
  const ensure = () => { if (dirty || Date.now() - builtAt > 60e3) build(); };
  const coverage = userId => { const today = ukDay();
    const live = db.prepare("SELECT COUNT(*) n FROM sync s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND s.live_subs > 0").get(userId).n;
    const read = db.prepare("SELECT COUNT(DISTINCT u.account_id || u.domain) n FROM sns_deliveries u JOIN accounts a ON a.id=u.account_id WHERE a.user_id=? AND u.lock >= ? AND u.asins <> '[]'").get(userId, today).n;
    return { live, read }; };
  const watchedFor = userId => { ensure(); let n = 0; for (const l of watch.values()) if (l.some(x => x.userId === userId)) n++; return n; };

  // called by saveSync when HubAIO reports a store's subscriptions
  function saveUpcoming(accountId, dom, up) { // up = { lock, arrive, asins } or null when nothing can be edited
    if (up && up.lock) db.prepare('INSERT INTO sns_deliveries(account_id,domain,lock,arrive,asins,found,partial,seen_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(account_id,domain,lock) DO UPDATE SET arrive=excluded.arrive, asins=CASE WHEN excluded.asins <> \'[]\' THEN excluded.asins ELSE asins END, found=excluded.found, partial=excluded.partial, seen_at=excluded.seen_at')
      .run(accountId, dom, up.lock, up.arrive || null, JSON.stringify((up.asins || []).filter(x => /^[A-Z0-9]{10}$/.test(x))), up.found ? 1 : 0, up.partial ? 1 : 0, now());
    db.prepare('DELETE FROM sns_deliveries WHERE lock < ?').run(addDays(ukDay(), -21));
    dirty = true;
  }
  function saveSubs(accountId, dom, asins) {
    const t = now(); db.prepare('DELETE FROM sub_asins WHERE account_id=? AND domain=?').run(accountId, dom);
    const ins = db.prepare('INSERT OR IGNORE INTO sub_asins(account_id,domain,asin,seen_at) VALUES(?,?,?,?)');
    for (const x of asins) if (/^[A-Z0-9]{10}$/.test(x)) ins.run(accountId, dom, x, t);
    dirty = true;
  }

  // ---------- reading whatever shape the scraper sends ----------
  const pick = (o, names) => { for (const n of names) for (const k of Object.keys(o)) if (k.toLowerCase().replace(/[^a-z]/g, '') === n) return o[k]; return undefined; };
  const num = v => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const s = String(v).replace(/[^\d.,-]/g, ''); if (!s) return null; const n = +(/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')); return isFinite(n) ? n : null; };
  function domOf(v) {
    const s = String(v || '').toLowerCase();
    if (/\b(uk|gb|co\.uk|united kingdom|en-gb|a1f83g8c2aro7p)\b/.test(s) || s === '' ) return 'uk';
    if (/\b(de|germany|deutschland|a1pa6795ukmfr9)\b|\.de\b/.test(s)) return 'de';
    if (/\b(fr|france|a13v1ib3viyzzh)\b|\.fr\b/.test(s)) return 'fr';
    if (/\b(it|italy|italia|apj6jra9ng5v4)\b|\.it\b/.test(s)) return 'it';
    if (/\b(es|spain|españa|espana|a1rkkupihcs9hs)\b|\.es\b/.test(s)) return 'es';
    return null;
  }
  function promoOf(v) {
    if (v == null || v === false || v === '' || v === 0) return '';
    if (v === true) return 'Promotion';
    if (Array.isArray(v)) return v.map(promoOf).filter(Boolean).join(' · ').slice(0, 200);
    if (typeof v === 'object') return String(pick(v, ['text', 'title', 'name', 'description', 'label', 'value']) ?? JSON.stringify(v)).slice(0, 200);
    return String(v).trim().slice(0, 200);
  }
  // a promotion (e.g. "Save 10% on 2", a lightning deal) vs a voucher/coupon you clip or a code: only promotions get the revise-payment button
  const VOUCHER_RE = /coupon|voucher|\bcode\b|clip|apply .*(?:saving|discount)/i;
  // ---- which wording counts as a promotion ----
  // Built in: "3 for 2", "Any 2 for £10", "Save £2 on 1 when you buy 2", "BOGOF". Anything else that isn't a voucher is
  // "new wording": noted once, posted to Discord, and you decide on the Alerts page (promotion / not a promotion).
  const PROMO_MIN_PCT = 20; // a "Save x% on …" offer only counts as a promotion from this size up
  const PROMO_RE = [/\b\d+\s*for\s*(?:\d+|[£€]\s?\d)/i, /\bany\s+\d+\s+for\b/i, /\bsave\b.{0,30}\bon\s+\d+\s+when\s+you\s+buy\s+\d+/i, /\bbogof\b|\bbuy\s+one,?\s+get\s+one\b|\bbuy\s+1,?\s+get\s+1\b/i, /\b\d+\s+for\s+the\s+price\s+of\s+\d+\b/i,
    /\bsave\s+(?:\d{1,3}\s?%|[£€]\s?\d+(?:\.\d{2})?)\s+(?:on|when you buy)\s+(?:any\s+)?\d+\b/i, // "Save 50% on 2", "Save £3 on 2", "Save 20% when you buy 3"
    /\b(?:buy|spend)\s+\d+[^.]{0,25}\b(?:save|get)\s+(?:\d{1,3}\s?%|[£€]\s?\d|one\b|1\b)/i, // "Buy 2, save 25%", "Buy 3 get one free"
    /\b\d+(?:st|nd|rd|th)\s+(?:item|one)\s+(?:\d{1,3}\s?%\s+off|half\s+price|free)\b/i]; // "2nd item half price"
  db.exec('CREATE TABLE IF NOT EXISTS feed_wording(template TEXT PRIMARY KEY, example TEXT, asin TEXT, status TEXT NOT NULL, seen INTEGER DEFAULT 1, first_at TEXT NOT NULL, last_at TEXT NOT NULL, decided_at TEXT)'); try { db.exec('ALTER TABLE feed_wording ADD COLUMN domain TEXT'); } catch (e) { /* already there */ }
  const templateOf = t => String(t || '').toLowerCase().replace(/[£€$]\s?\d+(?:[.,]\d+)?/g, '£#').replace(/\d+(?:[.,]\d+)?\s?%/g, '#%').replace(/\d+(?:[.,]\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 120);
  let wordCache = null; const wording = () => wordCache || (wordCache = Object.fromEntries(db.prepare('SELECT template, status FROM feed_wording').all().map(r => [r.template, r.status])));
  const touched = new Map(); const freshWording = []; // new wording seen in this batch: posted to Discord after it's processed
  // "Save 15% on 1 when you buy 3 qualifying items": a third-party seller's promotion, not Amazon's, so it never alerts
  // (Amazon's own "Get 3 for the price of 2 qualifying items" still counts)
  const SELLER_PROMO_RE = /\bsave\b[^·|]{0,30}\bwhen\s+you\s+buy\s+\d+\s+qualifying\s+items?\b/i;
  function promoKind(text, asin, domain) {
    if (VOUCHER_RE.test(text)) return 'voucher';
    if (SELLER_PROMO_RE.test(text)) return 'seller';
    { const pc = /\bsave\s+(\d{1,3})\s?%/i.exec(text); if (pc && +pc[1] < PROMO_MIN_PCT) return 'ignore'; } // small multi-buy discounts ("Save 5% on any 4") aren't worth revising an order for
    if (PROMO_RE.some(re => re.test(text))) return 'promo';
    const tpl = templateOf(text); if (!tpl) return 'ignore'; const st = wording()[tpl];
    if (st === 'promo') return 'promo'; if (st === 'ignore') return 'ignore';
    const t = now();
    if (!st) { db.prepare("INSERT OR IGNORE INTO feed_wording(template,example,asin,status,first_at,last_at,domain) VALUES(?,?,?,'new',?,?,?)").run(tpl, String(text).slice(0, 200), asin || null, t, t, domain || null); wordCache = null; freshWording.push({ tpl, text: String(text).slice(0, 200), asin, domain }); }
    else if (Date.now() - (touched.get(tpl) || 0) > 3600e3) { touched.set(tpl, Date.now()); db.prepare('UPDATE feed_wording SET seen=seen+1, last_at=? WHERE template=?').run(t, tpl); } // at most hourly: the feed is busy
    return 'ignore';
  }
  { // one-off tidy: take seller promotions out of what's stored, and close alerts that were only about them
    const strip = v => String(v || '').split(' · ').filter(x => x && !SELLER_PROMO_RE.test(x)).join(' · ');
    for (const tb of ['amz_state', 'feed_state']) for (const r of db.prepare(`SELECT rowid, promo FROM ${tb} WHERE promo LIKE '%when you buy%qualifying item%'`).all()) db.prepare(`UPDATE ${tb} SET promo=? WHERE rowid=?`).run(strip(r.promo), r.rowid);
    for (const r of db.prepare("SELECT id, type, data FROM feed_alerts WHERE done_at IS NULL AND type IN ('promo','promoend') AND data LIKE '%when you buy%qualifying item%'").all()) {
      const d = JSON.parse(r.data); const k = r.type === 'promo' ? 'promo' : 'was'; const left = strip(d[k]);
      if (!left) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id);
      else { d[k] = left; if (d.was && r.type === 'promo') d.was = strip(d.was) || null; db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify(d), r.id); }
    }
  }
  function wordingList() { return db.prepare("SELECT * FROM feed_wording ORDER BY (status='new') DESC, last_at DESC LIMIT 100").all(); }
  try { if (!metaGet('feed_small_promo_v1')) { // one-off: close open alerts that only came from small "Save 5% on any 4" offers
      for (const r of db.prepare("SELECT id, data FROM feed_alerts WHERE done_at IS NULL AND type='promo'").all()) { let d = {}; try { d = JSON.parse(r.data); } catch (e) {}
        const parts = String(d.promo || '').split(' · ').filter(Boolean); if (parts.length && parts.every(t => { const m = /\bsave\s+(\d{1,3})\s?%/i.exec(t); return m && +m[1] < PROMO_MIN_PCT; })) db.prepare('UPDATE feed_alerts SET done_at=?, expired=2 WHERE id=?').run(now(), r.id); }
      metaSet('feed_small_promo_v1', '1'); } } catch (e) { }
  function decideWording(tpl, verdict) { if (!['promo', 'ignore', 'new'].includes(verdict)) return false; const r = db.prepare('UPDATE feed_wording SET status=?, decided_at=? WHERE template=?').run(verdict, now(), String(tpl || '')); wordCache = null; return r.changes > 0; }
  function splitPromo(promoRaw, couponRaw, asin, domain) { // only promotion wording counts; vouchers and unknown wording are set aside
    const parts = []; const add = (v, isCoupon) => { const t = promoOf(v); if (!t) return; for (const x of t.split(' · ')) parts.push({ t: x, k: isCoupon ? 'voucher' : promoKind(x, asin, domain) }); };
    add(promoRaw, false); add(couponRaw, true);
    return { promoText: parts.filter(x => x.k === 'promo').map(x => x.t).join(' · ').slice(0, 200), voucherText: parts.filter(x => x.k !== 'promo').map(x => x.t).join(' · ').slice(0, 200) };
  }
  const joinPromo = (p, v) => (p || '') + ' ¦ ' + (v || ''); // stored together; compared separately
  const partsOf = s0 => { const t = String(s0 || ''); if (!t.includes(' ¦ ')) return [t, '']; const [p, v] = t.split(' ¦ '); return [p, v]; };
  function fromText(t) { // a Discord-style message: find the ASIN and the price in the text
    const asin = (/\b(B0[A-Z0-9]{8})\b/.exec(t) || /\/dp\/([A-Z0-9]{10})/.exec(t) || [])[1]; if (!asin) return null;
    const pr = /(?:price|now|new)[^£€\d]{0,20}([£€])\s?(\d+(?:[.,]\d{2})?)/i.exec(t) || /([£€])\s?(\d+(?:[.,]\d{2})?)/.exec(t);
    const lim = /(?:limit|max(?:imum)?(?: qty| quantity)?)[^\d]{0,15}(\d{1,3})/i.exec(t);
    const pm = /(\b\d+\s*for\s*(?:\d+|[£€]\s?\d)|\bany\s+\d+\s+for\b|\bsave\b.{0,30}\bon\s+\d+\s+when\s+you\s+buy\s+\d+|\bbogof\b|buy one,? get one|coupon|voucher|promo(?:tion)?|save \d+%|\d+% off)[^\n]{0,80}/i.exec(t);
    const dm = /amazon\.(co\.uk|de|fr|it|es)/i.exec(t); const pmT = pm ? pm[0].trim().slice(0, 120) : ''; const pmV = pmT && promoKind(pmT, asin) !== 'promo';
    return { asin, domain: dm ? ({ 'co.uk': 'uk', de: 'de', fr: 'fr', it: 'it', es: 'es' })[dm[1].toLowerCase()] : (pr && pr[1] === '€' ? null : 'uk'), price: pr ? num(pr[2]) : null, maxQty: lim ? +lim[1] : null, amazon: /sold by amazon|ships from and sold by amazon|seller:?\s*amazon\b/i.test(t) ? true : null, promo: pm ? joinPromo(pmV ? '' : pmT, pmV ? pmT : '') : undefined, promoText: pm ? (pmV ? '' : pmT) : undefined, voucherText: pm ? (pmV ? pmT : '') : undefined };
  }
  // Is the offer sold by Amazon itself? Amazon's own seller IDs per store, or a seller name that is Amazon (not "Fulfilled by Amazon")
  const AMZ_IDS = new Set(['A3P5ROKL5A1OLE', 'A3JWKAKR8XB7XF', 'A1X6FK5RDHNB96', 'A11IL2PNWYJU7H', 'A1AT7YVPFBWXBL', 'ATVPDKIKX0DER']);
  function amazonSeller(o) {
    const flag = pick(o, ['isamazon', 'soldbyamazon', 'amazonseller', 'sellerisamazon', 'amazon']);
    if (flag !== undefined && flag !== null && flag !== '') return flag === true || /^(true|yes|1)$/i.test(String(flag));
    const v = pick(o, ['seller', 'sellername', 'soldby', 'merchant', 'merchantname', 'sellerid', 'merchantid', 'buyboxseller', 'buyboxsellerid', 'buyboxsellername']);
    if (v == null || v === '') return null; // not sent: unknown
    const t = String(typeof v === 'object' ? (pick(v, ['name', 'id', 'sellerid']) ?? '') : v).trim();
    if (AMZ_IDS.has(t.toUpperCase())) return true;
    return /^amazon(\.(co\.uk|de|fr|it|es|com)|\s*(eu|uk|services|retail)?)?(\s*s\.?\s*[aà]\.?\s*r\.?\s*l\.?|\s*sarl)?$/i.test(t);
  }
  function normalise(o) {
    if (!o || typeof o !== 'object') return null;
    if (typeof o.content === 'string' || Array.isArray(o.embeds)) { // Discord webhook format
      const t = [o.content || '', ...(o.embeds || []).flatMap(e => [e.title, e.description, e.url, ...(e.fields || []).flatMap(f => [f.name, f.value])])].filter(Boolean).join('\n');
      return fromText(t);
    }
    const asin = String(pick(o, ['asin', 'productasin', 'id']) || '').trim().toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) return null;
    const dm = pick(o, ['marketplace', 'market', 'domain', 'region', 'country', 'locale', 'site', 'store', 'marketplaceid']);
    const pv = pick(o, ['price', 'currentprice', 'newprice', 'buyboxprice', 'buybox', 'amount', 'sellprice', 'saleprice']);
    const promoRaw = pick(o, ['promo', 'promotion', 'promotions', 'deal', 'discount', 'offer']); const couponRaw = pick(o, ['coupon', 'coupons', 'voucher', 'vouchers']);
    const pv2 = promoRaw === undefined && couponRaw === undefined ? null : splitPromo(promoRaw, couponRaw, asin, domOf(dm) || 'uk');
    const lim = pick(o, ['maxqty', 'maxquantity', 'limit', 'qtylimit', 'quantitylimit', 'maxorderquantity', 'purchaselimit', 'perCustomerLimit'.toLowerCase(), 'maxorderqty']);
    const stock = pick(o, ['instock', 'available', 'availability', 'stock']);
    return { asin, domain: domOf(dm) || 'uk', price: num(typeof pv === 'object' && pv ? pick(pv, ['amount', 'value', 'price']) : pv),
      promo: pv2 ? joinPromo(pv2.promoText, pv2.voucherText) : undefined, promoText: pv2 ? pv2.promoText : undefined, voucherText: pv2 ? pv2.voucherText : undefined, maxQty: lim == null || lim === '' ? null : Math.trunc(num(lim)) || null,
      amazon: amazonSeller(o), inStock: stock == null ? null : typeof stock === 'string' ? !/out|unavail|no/i.test(stock) : !!stock };
  }
  const listOf = body => Array.isArray(body) ? body : body && typeof body === 'object' ? (pick(body, ['items', 'data', 'products', 'results', 'updates', 'asins']) && Array.isArray(pick(body, ['items', 'data', 'products', 'results', 'updates', 'asins'])) ? pick(body, ['items', 'data', 'products', 'results', 'updates', 'asins']) : [body]) : [];

  // ---------- one update ----------
  const money = (v, c) => (SYM[c] || '') + (+v).toFixed(2);
  function judge(it, test) {
    const k = it.asin + '|' + it.domain; const who = (watch.get(k) || []).filter(x => !x.past); if (!who.length) return []; // the scraper feed: open orders only (BUY AGAIN comes from the Discount profile)
    const prev = test ? (test.prev || null) : db.prepare('SELECT * FROM feed_state WHERE asin=? AND domain=?').get(it.asin, it.domain);
    const out = []; const { minDrop } = cfg();
    if (it.price != null) { // like for like: today's price against the item price when you bought (before S&S / promo discounts), so items bought on a promotion still alert
      const base = x => x.list ?? x.paid; const known = who.filter(x => base(x) != null);
      const fell = prev && prev.price != null ? it.price < prev.price - 0.004 : known.some(x => it.price < base(x) - 0.004);
      if (fell) {
        const below = who.filter(x => base(x) == null ? !!prev : dropOk(base(x), it.price)); void minDrop;
        if (below.length) out.push({ type: 'price', accounts: below, data: { price: it.price, was: prev ? prev.price : null }, dval: it.price.toFixed(2) });
      }
    }
    if (it.promo !== undefined) { // only promotions alert; voucher / coupon text is set aside so it can't look like a promotion
      const [oldP, oldV] = partsOf(prev && prev.promo);
      const curP = it.promoText ?? partsOf(it.promo)[0], curV = it.voucherText ?? partsOf(it.promo)[1];
      for (const [type, cur, old] of [['promo', curP, oldP]]) { // vouchers / coupons are never alerted
        if (!cur || (prev && old === cur)) continue;
        const without = who.filter(x => promoFor(x, it.asin, it.domain, cur)); // first sight of an item: only accounts known to have paid with no promotion, so going live doesn't flood you
        if (without.length) out.push({ type, accounts: without, data: { promo: cur, price: it.price }, dval: cur.slice(0, 60) });
      }
    }
    // per-customer limit: only Amazon's own offer counts, and only a rise is worth an alert
    if (it.amazon === true && it.maxQty >= 30 && prev && prev.max_qty >= 1 && prev.max_qty < 30) out.push({ type: 'limit', accounts: who, data: { maxQty: it.maxQty, was: prev.max_qty }, dval: String(it.maxQty) });
    if (!test) db.prepare(`INSERT INTO feed_state(asin,domain,price,promo,max_qty,in_stock,seen_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(asin,domain) DO UPDATE SET
      price=COALESCE(excluded.price,price), promo=CASE WHEN ? THEN excluded.promo ELSE promo END, max_qty=COALESCE(excluded.max_qty,max_qty), in_stock=COALESCE(excluded.in_stock,in_stock), seen_at=excluded.seen_at`)
      .run(it.asin, it.domain, it.price, it.promo ?? null, it.amazon === true ? it.maxQty : null, it.inStock == null ? null : it.inStock ? 1 : 0, now(), it.promo !== undefined ? 1 : 0);
    return out;
  }
  const TITLE = { rebuy: 'BUY AGAIN · PRICE DROP', price: 'PRICE DROP', promo: 'NEW PROMOTION', replen: 'REPLEN ALERT · PROMO LIVE', limit: 'MAX QTY CHANGE', priceup: 'PRICE UP', promoend: 'PROMOTION ENDED', amazonout: 'AMAZON NOT SELLING', amazonback: 'AMAZON BACK IN STOCK' };
  const COLOR = { rebuy: 0x3FB37F, price: 0x62C99C, promo: 0xD2B071, replen: 0x6FA8F2, limit: 0xE8B65A, priceup: 0xF27D6D, promoend: 0xF27D6D, amazonout: 0xF27D6D, amazonback: 0x62C99C };
  function message(a, it, test) {
    const c = a.accounts[0].currency || CCY[it.domain]; const d = a.data; const names = [...new Set(a.accounts.map(x => x.name))];
    let line, accts = names.join(', ');
    if (a.type === 'price') {
      line = d.further != null ? '**Further price drop ' + money(d.further, c) + '** · now ' + money(d.price, c) : '**Price drop ' + money(d.drop != null ? d.drop : 0, c) + '** · now ' + money(d.price, c);
      line = '*' + (HOW[d.how] || HOW.plain).why + '*\n' + line;
      accts = (d.per || []).map(x => { const b0 = x.list ?? x.paid; const os = (x.orders || []).filter(o => o.was != null); if (os.length > 1) { const lo = Math.min(...os.map(o => o.was)), hi = Math.max(...os.map(o => o.was)); return x.name + ' · ' + os.length + ' orders in this delivery' + (TAG[x.how] ? ' (' + TAG[x.how] + ')' : '') + (x.est != null && x.paid != null && Math.abs(x.est - d.price) > 0.009 ? ' · ≈ ' + money(x.est, c) + ' with your discount' : '') + '\n' + os.map(o => '\u2003↳ order ' + o.id + ' · qty ' + o.qty + ' · bought at ' + money(o.was, c) + (o.was > d.price + 0.004 ? '' : ' (no drop)')).join('\n'); } return (b0 == null ? x.name : x.name + ' · bought at ' + money(b0, c)) + (TAG[x.how] ? ' (' + TAG[x.how] + ')' : '') + (b0 == null ? '' : (x.est != null && x.paid != null && Math.abs(x.est - d.price) > 0.009 ? ' · ≈ ' + money(x.est, c) + ' with your discount' : '')); }).join('\n') || accts;
    } else if (a.type === 'priceup') line = '**Price up** to ' + money(d.price, c) + (d.was != null ? ' (was ' + money(d.was, c) + ')' : '') + ' · sold by Amazon';
    else if (a.type === 'promoend') line = '**Promotion ended:** ' + d.was + (d.price != null ? '\nNow ' + money(d.price, c) : '');
    else if (a.type === 'amazonout') line = '**Amazon not selling it now:** ' + d.why;
    else if (a.type === 'amazonback') line = '**Amazon is selling it again**' + (d.price != null ? ' at ' + money(d.price, c) : '');
    else if (a.type === 'rebuy') { line = (d.below ? '**Cheaper than you paid:** now ' + money(d.price, c) : '**Back at your buy price:** now ' + money(d.price, c)) + (d.last ? ' · last bought ' + d.last : '') + '\nYou bought this on Subscribe & Save at this price or more, and Amazon is selling it there again: buy again if you still want it';
      accts = a.accounts.map(x => x.name + ' · paid ' + money(x.list ?? x.paid, c) + (x.bought ? ' on ' + x.bought : '') + (x.recent ? '' : ' (delivery still open)')).join('\n') || accts; }
    else if (a.type === 'replen') line = '**' + d.promo + '**' + (d.price != null ? ' · price ' + money(d.price, c) : '') + '\nBought on a promotion over ' + replenCfg(a.user_id || a.userId).days + ' days ago and the delivery\'s still open: you can subscribe again and buy more on this promotion';
    else line = a.type === 'promo' ? '**' + d.promo + '**' + (d.price != null ? ' · price ' + money(d.price, c) : '') + '\nRevise payment on the pending orders: hub › Alerts' : 'Max qty ' + (d.maxQty > d.was ? 'up' : 'down') + ' to **' + (d.maxQty >= 30 ? '30+ (limit lifted)' : d.maxQty) + '** (was ' + d.was + ') · sold by Amazon';
    return { username: 'Accounts Hub', embeds: [{ title: (test ? '[TEST] ' : '') + 'ALERT · ' + (a.type === 'rebuy' ? (d.below ? 'BUY AGAIN · CHEAPER THAN YOU PAID' : 'BUY AGAIN · BACK AT YOUR PRICE') : a.type === 'price' ? (d.cleared != null ? 'FURTHER ' : '') + (HOW[d.how] || HOW.plain).t : TITLE[a.type]) + regionTag(it.domain), url: 'https://www.amazon.' + TLD[it.domain] + '/dp/' + it.asin + '?smid=' + (AMZ_ID[it.domain] || AMZ_ID.uk) + '&psc=1', color: COLOR[a.type],
      description: line + (a.type === 'price' && d.autoEdit ? '\n\n🤖 **Auto-edit:** ' + [d.autoEdit.queued.length ? 'switching the seller now on ' + d.autoEdit.queued.join(', ') : '', d.autoEdit.byHand.length ? 'EDIT BY HAND on ' + d.autoEdit.byHand.join(', ') + ' (couldn\'t match the subscription)' : '', d.autoEdit.late.length ? 'too late to edit on ' + d.autoEdit.late.join(', ') : ''].filter(Boolean).join(' · ') : '') + '\n\n**' + (a.type === 'rebuy' ? 'BOUGHT BEFORE BY' : a.accounts.every(x => x.recent) ? 'ACCOUNTS THAT BOUGHT IT RECENTLY' : 'ACCOUNTS THAT REQUIRE EDITING') + '**\n' + accts,
      footer: REPEAT.has(a.type) && !test ? { text: 'Repeats every ' + cfg().remindMin + ' min until you tick ✓ Actioned in hub › Alerts' } : undefined, fields: [{ name: a.type === 'price' ? 'PRICE DROP ASIN' : 'ASIN', value: '`' + it.asin + '`', inline: true }, { name: 'Store', value: 'amazon.' + TLD[it.domain], inline: true }] }] };
  }
  async function deliver(userId, a, it, test) {
    const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {};
    if (!s.discord_url) return;
    const r = await discordPost(s.discord_url, message({ ...a, userId }, it, test));
    if (r.ok) await discordPost(s.discord_url, { username: 'Accounts Hub', content: it.asin }); // phone: long-press > Copy Text
  }
  function handle(it, test, pre, openOnly) {
    const found = pre || judge(it, test); if (!found.length) return 0;
    let sent = 0;
    for (const a of found) {
      const byUser = new Map(); a.accounts.forEach(x => { const l = byUser.get(x.userId) || []; l.push(x); byUser.set(x.userId, l); });
      for (const [uid, all] of byUser) {
        const accts = a.type === 'price' && !test && cfg().priceOnly === 'promo' ? all.filter(x => PROMO_HOW.has(x.how || 'unknown')) : all; // bought without a promotion: a lower price doesn't help you
        if (!accts.length) continue;
        const one = { ...a, accounts: accts }; const lockUntil = accts.map(x => x.until || x.lock).filter(Boolean).sort().pop() || null; // last day anything here can still be changed
        if (a.type === 'price') {
          const cl = !test && db.prepare('SELECT * FROM feed_clears WHERE user_id=? AND asin=? AND domain=?').get(uid, it.asin, it.domain);
          // you ticked this item off: only a further reduction below that price alerts again, until a newer order of it comes in
          const fresh = cl && cl.lock && accts.some(x => (x.until || x.lock) === cl.lock) ? cl : null; // a tick only covers the delivery it was made on
          if (fresh && it.price > fresh.price - stepNeed(fresh.price) + 0.0001) continue;
          const per = accts.map(x => { const b0 = x.list ?? x.paid; const share = x.list && x.paid ? x.paid / x.list : null;
            return { name: x.name, accountId: x.accountId, how: x.how || 'unknown', list: x.list, paid: x.paid, pct: b0 ? Math.round((1 - it.price / b0) * 1000) / 10 : null, est: share ? Math.round(it.price * share * 100) / 100 : null,
              orders: ordersFor(x.accountId, it.domain, it.asin, x).map(o => ({ id: o.orderId, qty: o.qty, was: o.was })) }; }); // every open order of the item in that delivery, not only the newest
          const best = per.filter(x => x.pct != null).sort((p1, p2) => p2.pct - p1.pct)[0];
          const bases = accts.map(x => x.list ?? x.paid).filter(v => v != null); const top = bases.length ? Math.max(...bases) : a.data.was;
          one.data = { ...a.data, pct: best ? best.pct : a.data.was ? Math.round((1 - it.price / a.data.was) * 1000) / 10 : null, drop: top ? Math.round((top - it.price) * 100) / 100 : null, further: fresh ? Math.round((fresh.price - it.price) * 100) / 100 : null, per, cleared: fresh ? fresh.price : null, how: (() => { const hs = [...new Set(per.map(y => y.how))]; return hs.length === 1 ? hs[0] : 'mixed'; })() };
        }
        const dkey = a.type + '|' + it.asin + '|' + it.domain + '|' + (a.type === 'promo' || a.type === 'replen' ? phrases(a.data.promo).sort().join(' · ').slice(0, 80) : a.dval) + '|' + (lockUntil || '');
        if (!test) {
          if (a.type === 'rebuy') { const lastR = db.prepare("SELECT at, data FROM feed_alerts WHERE user_id=? AND type='rebuy' AND asin=? AND domain=? AND at > ? ORDER BY id DESC LIMIT 1").get(uid, it.asin, it.domain, new Date(Date.now() - 30 * 864e5).toISOString());
            if (lastR) { let ld = {}; try { ld = JSON.parse(lastR.data); } catch (e) { } const further = ld.price != null && a.data.price <= ld.price - stepNeed(ld.price) + 0.0001; const backAgain = a.data.newDip && Date.now() - Date.parse(lastR.at || 0) > 24 * 3600e3;
              if (!further && !backAgain) continue; } } // once each time it comes back down to your price, and again only if it drops further
          if (a.type === 'price' && one.data && one.data.price != null) { // the last drop alert for this item and delivery: a few pence lower isn't worth another
            const lastP = db.prepare("SELECT data FROM feed_alerts WHERE user_id=? AND type='price' AND asin=? AND domain=? AND COALESCE(lock_until,'')=? ORDER BY id DESC LIMIT 1").get(uid, it.asin, it.domain, lockUntil || '');
            if (lastP) { let ld = {}; try { ld = JSON.parse(lastP.data); } catch (e) { } if (ld.price != null && one.data.price > ld.price - stepNeed(ld.price) + 0.0001) continue; } }
          if ((a.type === 'promo' || a.type === 'replen') && db.prepare('SELECT 1 FROM feed_alerts WHERE user_id=? AND dkey=?').get(uid, dkey)) continue; // the same promotion is told once per delivery, even if it drops off a reading and comes back
          if (openOnly ? db.prepare('SELECT 1 FROM feed_alerts WHERE user_id=? AND dkey=? AND done_at IS NULL').get(uid, dkey) // Amazon watch: skip only while the same alert is still open
            : db.prepare('SELECT 1 FROM feed_alerts WHERE user_id=? AND dkey=? AND at > ?').get(uid, dkey, new Date(Date.now() - 24 * 3600e3).toISOString())) continue; // same change already sent today
          const ins = db.prepare('INSERT INTO feed_alerts(user_id,at,type,asin,domain,dkey,data,lock_until) VALUES(?,?,?,?,?,?,?,?)').run(uid, now(), a.type, it.asin, it.domain, dkey, JSON.stringify({ ...one.data, deliveries: accts.map(x => ({ accountId: x.accountId, lock: x.lock, until: x.until || x.lock, arrive: x.arrive, bought: x.lastBuy || x.bought || null })), accounts: [...new Set(accts.map(x => x.name))], accountIds: [...new Set(accts.map(x => x.accountId))], currency: accts[0].currency }), lockUntil);
          if (a.type === 'price') { try { const ae = queueAutoEdit(uid, Number(ins.lastInsertRowid), it.asin, it.domain, accts, it.price); if (ae) { one.data = { ...one.data, autoEdit: ae }; const row = db.prepare('SELECT data FROM feed_alerts WHERE id=?').get(Number(ins.lastInsertRowid)); db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify({ ...JSON.parse(row.data), autoEdit: ae }), Number(ins.lastInsertRowid)); } } catch (e) { console.error('auto-edit', e.message); } }
        }
        sent++; deliver(uid, one, it, test).catch(e => console.error('feed discord', e.message));
      }
    }
    return sent;
  }

  // ---------- the endpoint ----------
  async function postWording(list) { // new promotion wording: tell the hub owner once, to decide on the Alerts page
    for (const u of db.prepare("SELECT s.discord_url FROM users u JOIN settings s ON s.user_id=u.id WHERE u.is_admin=1 AND s.discord_url IS NOT NULL AND s.discord_url<>''").all())
      await discordPost(u.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🆕 New promotion wording seen', color: 0xD2B071,
        description: list.slice(0, 10).map(x => '“' + x.text + '”' + (x.asin ? ' · `' + x.asin + '`' : '') + (x.domain && REGION[x.domain] ? ' · **' + REGION[x.domain] + '** (amazon.' + TLD[x.domain] + ')' : '')).join('\n') + '\n\nIs it a promotion? Decide in the hub › Alerts › New promotion wording. Until then it doesn\'t alert.' }] });
  }
  function receive(body, key) {
    if (!keyOk(key)) { st.rejected++; return { code: 401, body: { ok: false, error: 'Feed key not recognised' } }; }
    const list = listOf(body).slice(0, 5000);
    st.lastAt = now(); try { metaSet('feed_last_raw', JSON.stringify(Array.isArray(body) ? body.slice(0, 2) : body).slice(0, 2000)); } catch { }
    tick('received', list.length);
    if (!cfg().live) return { code: 200, body: { ok: true, paused: true, received: list.length } };
    ensure(); let matched = 0, alerts = 0, unreadable = 0;
    for (const raw of list) { const it = normalise(raw); if (!it) { unreadable++; continue; } if (!watch.has(it.asin + '|' + it.domain)) continue; matched++; alerts += handle(it); }
    if (matched) { tick('matched', matched); st.lastMatchAt = now(); } if (alerts) tick('alerts', alerts);
    const fw = freshWording.splice(0); if (fw.length) postWording(fw).catch(() => {});
    return { code: 200, body: { ok: true, received: list.length, matched, alerts, unreadable } };
  }

  // a test the admin can run from the hub: one of their own subscribed items "drops" 15%, alert goes to their Discord marked [TEST]
  function test(userId) {
    ensure(); let pick1 = null;
    for (const [k, l] of watch) { const me = l.filter(x => x.userId === userId); if (me.length) { pick1 = { k, me, paid: me.find(x => x.paid != null) }; if (pick1.paid) break; } }
    if (!pick1) return { ok: false, error: 'None of your accounts has a subscribed item the hub knows about yet. Sync an account with live Subscribe & Save first.' };
    const [asin, domain] = pick1.k.split('|'); const base = pick1.paid ? pick1.paid.paid : 10;
    const it = { asin, domain, price: Math.round(base * 0.85 * 100) / 100, promo: undefined, maxQty: null };
    const sent = handle(it, { prev: { price: base, promo: null, max_qty: null } });
    return { ok: true, asin, domain, price: it.price, sent };
  }

  function status() {
    const c = cfg(); ensure(); const h = st.hour.slice(-1)[0] || {};
    return { live: c.live, key: c.key, priceOnly: c.priceOnly, minDrop: c.minDrop, minPence: c.minPence, remindMin: c.remindMin, watched: watch.size, lastAt: st.lastAt, lastMatchAt: st.lastMatchAt, since: st.since, total: { received: st.received, matched: st.matched, alerts: st.alerts, rejected: st.rejected }, thisHour: { received: h.received || 0, matched: h.matched || 0, alerts: h.alerts || 0 }, lastRaw: metaGet('feed_last_raw') || '' };
  }
  function setCfg(b) { if (b.priceOnly === 'promo' || b.priceOnly === 'all') { metaSet('feed_price_only', b.priceOnly); if (b.priceOnly === 'promo') closeNonPromo(); } if (b.live !== undefined) metaSet('feed_live', b.live ? '1' : '0'); if (b.remindMin !== undefined && isFinite(+b.remindMin) && +b.remindMin >= 0 && +b.remindMin <= 240) metaSet('feed_remind_min', String(Math.round(+b.remindMin))); if (b.minDrop !== undefined && isFinite(+b.minDrop) && +b.minDrop >= 0 && +b.minDrop <= 90) metaSet('feed_min_drop', String(+b.minDrop)); if (b.minPence !== undefined && isFinite(+b.minPence) && +b.minPence >= 0 && +b.minPence <= 5000) metaSet('feed_min_pence', String(Math.round(+b.minPence))); }
  // once the last day to edit an alert's delivery has passed nothing can be changed, so open alerts for it close themselves
  function expire() { db.prepare("UPDATE feed_alerts SET done_at=?, expired=1 WHERE done_at IS NULL AND lock_until IS NOT NULL AND lock_until < ?").run(now(), ukDay()); }
  function alertsFor(userId) { expire();
    db.prepare('DELETE FROM feed_alerts WHERE at < ?').run(new Date(Date.now() - 30 * 864e5).toISOString());
    const rows = db.prepare('SELECT id, at, type, asin, domain, data, done_at, expired, lock_until, reminds FROM feed_alerts WHERE user_id=? ORDER BY id DESC LIMIT 300').all(userId);
    for (const r of rows) if (r.type === 'price' && !r.done_at) { // open price drops from before orders were listed: fill in each account's open orders of the item
      let d = {}; try { d = JSON.parse(r.data); } catch (e) { continue; } if (!(d.per || []).length || d.per.every(p => p.orders)) continue;
      const dv = Object.fromEntries((d.deliveries || []).map(z => [z.accountId, z]));
      for (const p of d.per) if (!p.orders) p.orders = ordersFor(p.accountId, r.domain, r.asin, { arrive: (dv[p.accountId] || {}).arrive }).map(o => ({ id: o.orderId, qty: o.qty, was: o.was }));
      r.data = JSON.stringify(d); db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(r.data, r.id); }
    return rows.map(r => ({ ...r, doneAt: r.done_at, expired: r.expired === 1, superseded: r.expired === 2, untrue: r.expired === 3, lockUntil: r.lock_until, data: JSON.parse(r.data) }));
  }
  const openCount = userId => (expire(), db.prepare('SELECT COUNT(*) n FROM feed_alerts WHERE user_id=? AND done_at IS NULL').get(userId).n);
  function doneAll(userId) { let n = 0; for (const r of db.prepare('SELECT id FROM feed_alerts WHERE user_id=? AND done_at IS NULL ORDER BY id DESC').all(userId)) { const still = db.prepare('SELECT 1 FROM feed_alerts WHERE id=? AND done_at IS NULL').get(r.id); if (still && done(userId, r.id, false)) n++; } return n; }
  // ---------- Auto-edit: after a price drop, switch the seller on that delivery's subscription in each account that has Auto-edit on ----------
  for (const q of ['ALTER TABLE accounts ADD COLUMN auto_edit INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN auto_edit_pause INTEGER DEFAULT 0']) { try { db.exec(q); } catch (e) { } }
  function confirmedFor(batch, orderId) { if (!orderId) return null; try { const r = db.prepare("SELECT status, data, run_after, done_at FROM sell_actions WHERE kind='order_check' AND batch=? AND order_id=? ORDER BY id DESC LIMIT 1").get('check|' + String(batch || '').replace(/^auto\|/, ''), orderId); if (!r) return null; let d = {}; try { d = JSON.parse(r.data || '{}'); } catch (e) { } return { status: r.done_at ? r.status : 'waiting', total: d.total ?? null, due: r.run_after }; } catch (e) { return null; } }
  function autoEditView(uid) {
    const st = db.prepare('SELECT auto_edit_pause FROM settings WHERE user_id=?').get(uid) || {};
    const recent = db.prepare("SELECT s.*, a.label, a.email FROM sell_actions s JOIN accounts a ON a.id=s.account_id WHERE s.user_id=? AND s.kind='sns_seller' AND s.opt='reprice' AND s.created_at>? ORDER BY s.id DESC LIMIT 40").all(uid, new Date(Date.now() - 7 * 864e5).toISOString())
      .map(x => ({ conf: (() => { try { return confirmedFor(x.batch, JSON.parse(x.info || '{}').orderId); } catch (e) { return null; } })(), info: (() => { try { return x.info ? JSON.parse(x.info) : null; } catch (e) { return null; } })(), accountId: x.account_id, sid: x.sid, asin: x.asin, domain: x.domain, account: shortN(x) || x.label, at: x.created_at, status: x.done_at ? x.status : x.picked_at ? 'working' : 'queued', message: x.message || '' }));
    return { paused: !!st.auto_edit_pause, accounts: db.prepare('SELECT id, label, email, auto_edit FROM accounts WHERE user_id=? ORDER BY sort, label').all(uid).map(a => ({ id: a.id, name: shortN(a) || a.label, on: !!a.auto_edit })), recent };
  }
  function autoEditSet(uid, b) {
    if (b.paused !== undefined) { db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(uid); db.prepare('UPDATE settings SET auto_edit_pause=? WHERE user_id=?').run(b.paused ? 1 : 0, uid); }
    if (b.accountId) { const r = db.prepare('UPDATE accounts SET auto_edit=? WHERE id=? AND user_id=?').run(b.on ? 1 : 0, String(b.accountId), uid); if (!r.changes) throw new Error('Unknown account'); }
    if (b.all !== undefined) db.prepare('UPDATE accounts SET auto_edit=? WHERE user_id=?').run(b.all ? 1 : 0, uid);
    return autoEditView(uid);
  }
  // the subscription(s) behind this item's delivery in one account: the upcoming delivery HubAIO read (same item, same lock/arrival day), else the only live subscription of it
  function subsFor(accountId, domain, asin, x) {
    const today = ukDay(); let rows = [];
    try { rows = db.prepare("SELECT sid, lock, arrive FROM sns_items WHERE account_id=? AND domain=? AND asin=? AND sid NOT LIKE 'asin-%' AND (lock IS NULL OR lock>=?)").all(accountId, domain, asin, today); } catch (e) { }
    const same = rows.filter(r => (x.arrive && r.arrive === x.arrive) || (x.lock && r.lock === x.lock));
    if (same.length) return same.map(r => r.sid);
    if (rows.length === 1) return [rows[0].sid];
    if (rows.length > 1) return null; // several upcoming deliveries of it and none lines up: don't guess
    try { const s = db.prepare('SELECT sid FROM sns_subs WHERE account_id=? AND domain=? AND asin=?').all(accountId, domain, asin); if (s.length === 1) return [s[0].sid]; } catch (e) { }
    return null;
  }
  // the orders behind one account's delivery of this item, oldest first, with what each cost per unit and its COG (the order total shared across its items by price, after promotions; EU stays in euros)
  function ordersFor(accountId, domain, asin, x) {
    const rows = db.prepare("SELECT order_id, items, total, delivery_date, kind FROM purchases WHERE account_id=? AND domain=? AND cancelled=0 AND COALESCE(delivered,0)=0 AND items LIKE ? ORDER BY order_date, id").all(accountId, domain, '%' + asin + '%');
    const out = [];
    for (const p of rows) { if (x.arrive && p.delivery_date && p.delivery_date !== x.arrive) continue; let it = []; try { it = JSON.parse(p.items || '[]'); } catch (e) { }
      const allP = it.length && it.every(i => i.unitPrice != null); const base = it.map(i => (allP ? +i.unitPrice : 1) * (+i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1;
      it.forEach((i, n) => { if (i.asin !== asin) return; const q = +i.qty || 1; const share = p.total != null ? p.total * base[n] / sum : null; // this item's part of the order total (all of it for a one-item order)
        out.push({ orderId: p.order_id, kind: p.kind || null, qty: q, was: i.unitPrice != null ? +i.unitPrice : null, total: p.total != null ? +p.total : null, share, cog: share != null ? Math.round(share / q * 100) / 100 : null }); }); }
    return out;
  }
  function queueAutoEdit(uid, alertId, asin, domain, accts, priceNow) {
    try { db.exec('ALTER TABLE sell_actions ADD COLUMN info TEXT'); } catch (e) { }
    const st = db.prepare('SELECT auto_edit_pause FROM settings WHERE user_id=?').get(uid) || {}; if (st.auto_edit_pause) return null;
    const on = new Set(db.prepare('SELECT id FROM accounts WHERE user_id=? AND auto_edit=1').all(uid).map(r => r.id)); if (!on.size) return null;
    const out = { queued: [], byHand: [], late: [] }; const t = now(); const today = ukDay(); const seen = new Set();
    for (const x of accts) {
      if (!on.has(x.accountId) || seen.has(x.accountId)) continue; seen.add(x.accountId);
      const lock = x.until || x.lock; if (lock && lock < today) { out.late.push(x.name); continue; }
      const ords = ordersFor(x.accountId, domain, asin, x).filter(o => !o.kind || o.kind === 'sns'); // one-off orders have no subscription
      const sids = subsFor(x.accountId, domain, asin, x) || [];
      // an order number isn't a subscription id. Fewer ids known than open orders (Amazon's delivery page often leaves them out): HubAIO also reads Your Subscriptions and switches every one of this item
      const find = 'find-' + asin; const lookUp = !sids.length || sids.length < ords.length; if (lookUp) sids.push(find);
      let n = 0; let oi = 0; // orders and subscriptions paired oldest first
      for (const sid of sids) {
        if (db.prepare("SELECT 1 FROM sell_actions WHERE account_id=? AND sid=? AND kind='sns_seller' AND done_at IS NULL AND created_at>?").get(x.accountId, sid, new Date(Date.now() - 6 * 3600e3).toISOString())) continue; // already waiting or under way: it runs at the latest price anyway. Once done, a further drop switches it again
        // new total: only this item's share of the order changes, by the price drop (the same S&S/promo discount applies to the lower price). COG = total ÷ quantity
        const o = ords[oi++] || null; const f = o && o.was && priceNow != null ? priceNow / o.was : null;
        const newShare = o && o.share != null && f != null ? o.share * f : null;
        const brief = z => ({ orderId: z.orderId, qty: z.qty, total: z.total, share: z.share, cog: z.cog });
        const info = o ? { ...brief(o), ...(sid === find ? { more: ords.slice(oi).map(brief), expect: ords.length } : {}) } : null; void newShare; // the order as it stands: the new total is read from Amazon 10 minutes after the switch
        db.prepare("INSERT INTO sell_actions(user_id,account_id,domain,kind,asin,sid,lock,arrive,batch,created_at,opt,info) VALUES(?,?,?,'sns_seller',?,?,?,?,?,?,'reprice',?)").run(uid, x.accountId, domain, asin, sid, x.lock || null, x.arrive || null, 'auto|' + alertId, t, info ? JSON.stringify(info) : null); n++;
      }
      if (n) { out.queued.push(x.name); if (!db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL").get(x.accountId)) db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,'actions')").run(uid, x.accountId, t); }
    }
    return out.queued.length || out.byHand.length || out.late.length ? out : null;
  }
  function autoEditAlert(uid, id) { // "Auto-edit now" on an alert that's already in: its accounts go through auto-edit as if the drop had just come in
    const r = db.prepare("SELECT * FROM feed_alerts WHERE id=? AND user_id=? AND type='price'").get(id, uid); if (!r) return { error: 'Alert not found' };
    if (r.done_at) return { error: 'This alert is already actioned' };
    if ((db.prepare('SELECT auto_edit_pause FROM settings WHERE user_id=?').get(uid) || {}).auto_edit_pause) return { error: 'Auto-edit is paused (Settings › Auto-edit)' };
    let d = {}; try { d = JSON.parse(r.data); } catch (e) { }
    const dv = Object.fromEntries((d.deliveries || []).map(z => [z.accountId, z]));
    const accts = (d.per || []).map(p => ({ accountId: p.accountId, name: p.name, lock: (dv[p.accountId] || {}).lock, until: (dv[p.accountId] || {}).until, arrive: (dv[p.accountId] || {}).arrive }));
    const on = new Set(db.prepare('SELECT id FROM accounts WHERE user_id=? AND auto_edit=1').all(uid).map(x => x.id));
    const off = accts.filter(x => !on.has(x.accountId)).map(x => x.name);
    if (!accts.some(x => on.has(x.accountId))) return { error: 'None of this alert\'s accounts has Auto-edit switched on (Settings › Accounts)', off };
    const st = db.prepare('SELECT price FROM amz_state WHERE user_id=? AND asin=? AND domain=? AND amazon=1').get(uid, r.asin, r.domain);
    const ae = queueAutoEdit(uid, r.id, r.asin, r.domain, accts, st && st.price != null ? st.price : d.price);
    if (ae) { d.autoEdit = ae; db.prepare('UPDATE feed_alerts SET data=? WHERE id=?').run(JSON.stringify(d), r.id); }
    return { ok: true, ...(ae || { queued: [], byHand: [], late: [] }), off };
  }
  function done(userId, id, undo) { // ticking a price drop clears every open drop on that item and remembers the price you acted on
    const r = db.prepare('SELECT * FROM feed_alerts WHERE id=? AND user_id=?').get(id, userId); if (!r) return false;
    if (undo) { db.prepare('UPDATE feed_alerts SET done_at=NULL WHERE id=?').run(id); if (r.type === 'price') db.prepare('DELETE FROM feed_clears WHERE user_id=? AND asin=? AND domain=?').run(userId, r.asin, r.domain); return true; }
    const t = now();
    if (r.type === 'price') {
      const low = db.prepare("SELECT data FROM feed_alerts WHERE user_id=? AND asin=? AND domain=? AND type='price' AND done_at IS NULL").all(userId, r.asin, r.domain).map(x => JSON.parse(x.data).price).filter(v => v != null);
      db.prepare("UPDATE feed_alerts SET done_at=? WHERE user_id=? AND asin=? AND domain=? AND type='price' AND done_at IS NULL").run(t, userId, r.asin, r.domain);
      db.prepare('INSERT INTO feed_clears(user_id,asin,domain,price,at,lock) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,asin,domain) DO UPDATE SET price=excluded.price, at=excluded.at, lock=excluded.lock').run(userId, r.asin, r.domain, low.length ? Math.min(...low) : JSON.parse(r.data).price, t, r.lock_until);
    } else db.prepare('UPDATE feed_alerts SET done_at=? WHERE id=?').run(t, id);
    return true;
  }
  const watchlist = () => { ensure(); return [...watch.keys()].map(k => { const [asin, domain] = k.split('|'); return { asin, domain }; }); };
  // every Amazon promotion the Discount profile has read (amz_log keeps one row per item per UK day), newest first: what, on which item, first and last day seen, live now or ended
  function promoLog(userId, days = 60) {
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const rows = db.prepare('SELECT asin, domain, day, promo FROM amz_log WHERE user_id=? AND day >= ? AND promo IS NOT NULL ORDER BY day').all(userId, since);
    const g = new Map();
    for (const r of rows) for (const t of String(r.promo).split(' · ').map(x => x.trim()).filter(Boolean)) { const k = r.asin + '|' + r.domain + '|' + t.toLowerCase(); const e = g.get(k) || { asin: r.asin, domain: r.domain, promo: t, first: r.day, last: r.day, days: 0 }; e.last = r.day; e.days++; g.set(k, e); }
    if (!g.size) return [];
    const st = new Map(db.prepare('SELECT asin, domain, amazon, price, promo, in_stock, seen_at FROM amz_state WHERE user_id=?').all(userId).map(r => [r.asin + '|' + r.domain, r]));
    const titles = new Map();
    try { for (const r of db.prepare('SELECT asin, domain, title FROM rebuy_watch WHERE user_id=? AND title IS NOT NULL').all(userId)) titles.set(r.asin + '|' + r.domain, r.title); } catch (e) { }
    try { for (const p of db.prepare('SELECT domain, items FROM purchases WHERE user_id=? AND COALESCE(order_date, substr(first_seen,1,10)) >= ?').all(userId, new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10))) { let it = []; try { it = JSON.parse(p.items || '[]'); } catch (e) { } for (const i of it) if (i.asin && i.title && !titles.has(i.asin + '|' + p.domain)) titles.set(i.asin + '|' + p.domain, String(i.title).slice(0, 140)); } } catch (e) { }
    const today = ukDay();
    return [...g.values()].map(e => { const s0 = st.get(e.asin + '|' + e.domain) || {}; const now0 = String(s0.promo || '').split(' · ').map(x => x.trim().toLowerCase());
      const live = e.last === today && s0.amazon === 1 && now0.includes(e.promo.toLowerCase());
      return { ...e, title: titles.get(e.asin + '|' + e.domain) || '', live, price: s0.amazon === 1 ? s0.price : null, inStock: s0.in_stock === 1, seenAt: s0.seen_at || null }; })
      .sort((a, b) => (b.live - a.live) || b.first.localeCompare(a.first) || b.last.localeCompare(a.last)).slice(0, 400);
  }
  const watchStatus = userId => { try { const r = db.prepare('SELECT COUNT(*) n, MAX(seen_at) last FROM amz_state WHERE user_id=?').get(userId); const h = db.prepare('SELECT COUNT(*) n FROM amz_state WHERE user_id=? AND seen_at > ?').get(userId, new Date(Date.now() - 3600e3).toISOString()); ensure(); return { items: r.n, lastAt: r.last, lastHour: h.n, skipped3p: skipped3p.get(String(userId)) || 0 }; } catch (e) { return { items: 0 }; } };
  return { getReplenCfg, setReplenCfg, autoEditAlert, autoEditView, autoEditSet, queueAutoEdit, promoLog, doneAll, remind, watchStatus, amazonWatch, testWatch, compareFast, fastView, fastReset, fromProfile, wordingList, decideWording, takeFreshWording: () => freshWording.splice(0), coverage, saveUpcoming, openCount, done, keyOk, watchlist, receive, saveSubs, newKey, status, setCfg, test, alertsFor, watchedFor, markDirty: () => { dirty = true; },
    rebuyList: uid => db.prepare('SELECT r.*, (SELECT price FROM amz_state s WHERE s.user_id=r.user_id AND s.asin=r.asin AND s.domain=r.domain) AS now_price, (SELECT seen_at FROM amz_state s WHERE s.user_id=r.user_id AND s.asin=r.asin AND s.domain=r.domain) AS seen_at FROM rebuy_watch r WHERE r.user_id=? ORDER BY r.added_at DESC').all(uid),
    rebuyAdd: (uid, b) => { const asin = String(b.asin || '').toUpperCase(); const dom = ['uk', 'de', 'fr', 'it', 'es'].includes(b.domain) ? b.domain : 'uk'; if (!/^[A-Z0-9]{10}$/.test(asin)) throw new Error('Not an ASIN');
      const t = b.target != null && isFinite(+b.target) && +b.target > 0 ? Math.round(+b.target * 100) / 100 : null;
      db.prepare('INSERT INTO rebuy_watch(user_id,asin,domain,target,title,account_id,bought,added_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,asin,domain) DO UPDATE SET target=COALESCE(excluded.target,target), title=COALESCE(excluded.title,title), account_id=COALESCE(excluded.account_id,account_id), bought=COALESCE(excluded.bought,bought)').run(uid, asin, dom, t, b.title ? String(b.title).slice(0, 300) : null, b.accountId != null ? String(b.accountId) : null, b.bought || null, now()); dirty = true; return true; },
    rebuySet: (uid, id, target) => { const t = isFinite(+target) && +target > 0 ? Math.round(+target * 100) / 100 : null; db.prepare('UPDATE rebuy_watch SET target=? WHERE id=? AND user_id=?').run(t, id, uid); dirty = true; return true; },
    rebuyDel: (uid, id) => { db.prepare('DELETE FROM rebuy_watch WHERE id=? AND user_id=?').run(id, uid); dirty = true; return true; }, _normalise: normalise, _listOf: listOf };
};
