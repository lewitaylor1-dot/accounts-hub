// Stock journey: every ASIN you've bought in the last 60 days, and where its units are now.
//   Ordered (on the way) → Arrived (waiting to be logged for prep) → Logged for prep → At Amazon (inbound) → Live (available) → Sold (last 30 days)
// The first three come from the Amazon orders HubAIO reads; the last three from your Seller API (when connected).
// Anything sitting too long at one step is flagged as stuck, so money tied up in stock is easy to spot.
'use strict';
const { fixItems } = require('./qty');

module.exports = function makeJourney({ db, sp }) {
  const ukToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  const daysSince = d => d ? Math.floor((Date.parse(ukToday()) - Date.parse(String(d).slice(0, 10))) / 864e5) : null;
  function build(userId) {
    const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10); const today = ukToday();
    const eur = (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86;
    let stock = null; try { stock = sp().stockMap(userId); } catch (e) { stock = null; }
    const by = new Map();
    const rows = db.prepare(`SELECT p.id, p.account_id, p.order_id, p.order_date, p.first_seen, p.delivery_date, p.delivered, p.status, p.status_at, p.items, p.total, p.currency, p.promo, p.shipping, p.domain, a.label, a.email
      FROM purchases p JOIN accounts a ON a.id=p.account_id WHERE p.user_id=? AND COALESCE(p.cancelled,0)=0 AND COALESCE(p.returned,0)=0 AND COALESCE(p.order_date, substr(p.first_seen,1,10)) >= ? AND p.status <> 'ignored' AND p.status <> 'removed'`).all(userId, since);
    for (const p of rows) {
      const it = fixItems(p); if (!it.length) continue;
      const allPriced = it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * i.qty); const sum = base.reduce((a, b) => a + b, 0) || 1; const fx = p.currency === 'EUR' ? eur : 1;
      const arrived = !!p.delivered || (p.delivery_date && p.delivery_date < today);
      const stage = p.status === 'added' ? 'prep' : arrived ? 'arrived' : 'ordered';
      it.forEach((i, n) => { if (!/^[A-Z0-9]{10}$/.test(i.asin || '')) return;
        const e = by.get(i.asin) || { asin: i.asin, title: '', bought: 0, ordered: 0, arrived: 0, prep: 0, spend: 0, firstBought: null, lastBought: null, arrivedOld: 0, prepOld: 0, accounts: new Set(), arrivedSince: null, prepSince: null };
        if (!e.title && i.title) e.title = i.title; const q = i.qty; e.bought += q; e[stage] += q; e.accounts.add(p.email || p.label);
        if (p.total != null && i.qtySrc !== 'check') e.spend += p.total * base[n] / sum * fx;
        const d = p.order_date || String(p.first_seen).slice(0, 10); if (!e.firstBought || d < e.firstBought) e.firstBought = d; if (!e.lastBought || d > e.lastBought) e.lastBought = d;
        if (stage === 'arrived') { const since2 = p.delivery_date || d; if (daysSince(since2) >= 3) e.arrivedOld += q; if (!e.arrivedSince || since2 < e.arrivedSince) e.arrivedSince = since2; }
        if (stage === 'prep') { const since3 = String(p.status_at || d).slice(0, 10); if (daysSince(since3) >= 14) e.prepOld += q; if (!e.prepSince || since3 < e.prepSince) e.prepSince = since3; }
        by.set(i.asin, e); });
    }
    const items = [...by.values()].map(e => {
      const s = stock && stock.items[e.asin] || null; const inbound = s ? s.inbound : null, live = s ? s.available : null, sold30 = s ? s.sold30 : null;
      const stuck = [];
      if (e.arrivedOld) stuck.push({ step: 'arrived', text: e.arrivedOld + ' delivered ' + daysSince(e.arrivedSince) + '+ days ago, not logged for prep yet' });
      if (s && e.prepOld && !inbound && !live) stuck.push({ step: 'prep', text: e.prepOld + ' logged for prep ' + daysSince(e.prepSince) + '+ days ago, not at Amazon yet' });
      if (s && live > 0 && !sold30 && daysSince(e.firstBought) > 30) stuck.push({ step: 'live', text: live + ' live with no sales in 30 days' });
      return { asin: e.asin, title: e.title, bought: e.bought, ordered: e.ordered, arrived: e.arrived, prep: e.prep, inbound, live, sold30, spend: Math.round(e.spend * 100) / 100, unitCost: e.bought && e.spend ? Math.round(e.spend / e.bought * 100) / 100 : null,
        lastBought: e.lastBought, accounts: [...e.accounts].filter(Boolean), stuck };
    }).sort((a, b) => b.stuck.length - a.stuck.length || String(b.lastBought).localeCompare(String(a.lastBought)));
    const stuckItems = items.filter(i => i.stuck.length);
    const tied = stuckItems.reduce((t, i) => t + (i.unitCost || 0) * i.stuck.reduce((n, s) => n + (+s.text.split(' ')[0] || 0), 0), 0);
    return { items, seller: !!stock, sellerAt: stock ? stock.at : null, totals: { asins: items.length, units: items.reduce((t, i) => t + i.bought, 0), ordered: items.reduce((t, i) => t + i.ordered, 0), arrived: items.reduce((t, i) => t + i.arrived, 0), prep: items.reduce((t, i) => t + i.prep, 0), stuck: stuckItems.length, tied: Math.round(tied * 100) / 100 } };
  }
  let cache = new Map();
  function summary(userId) { const c = cache.get(userId); if (c && Date.now() - c.at < 5 * 60e3) return c.v; const j = build(userId); const v = { stuck: j.totals.stuck, tied: j.totals.tied }; cache.set(userId, { at: Date.now(), v }); return v; }
  return { build, summary };
};
