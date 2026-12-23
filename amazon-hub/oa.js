// OA: retail buys captured with HubAIO, past leads re-checked in the Discount profile, and re-buy alerts
// that only fire when the item can actually be bought (delivery) at a COG no higher than your last buy.
'use strict';

const METHODS = { // what each way of getting a lower COG means for a re-buy
  portal: { label: 'Portal code', repeat: true },
  giftcard: { label: 'Discounted gift card', repeat: true },
  code: { label: 'Discount code', repeat: true },
  newsletter: { label: 'Newsletter sign-up code', repeat: false },
  newaccount: { label: 'New account discount', repeat: false },
  sale: { label: 'Sale / clearance price', repeat: false },
  promo: { label: 'Multibuy promotion', repeat: false } // the retailer's own offer (3 for 2, BOGOF…): it may have ended, so a re-buy check never assumes it
};
const r2 = v => Math.round(v * 100) / 100;

module.exports = function makeOA({ db, now, metaGet, metaSet, discordPost, retailerOf }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS oa_buys(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, url TEXT NOT NULL, domain TEXT NOT NULL, retailer TEXT, title TEXT, variant TEXT, asin TEXT, qty INTEGER, unit_price REAL, total_paid REAL, unit_cog REAL, methods TEXT, cashback REAL, order_no TEXT, amz_price REAL, fees REAL, max_qty INTEGER, notes TEXT);
CREATE TABLE IF NOT EXISTS oa_leads(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, url TEXT NOT NULL, domain TEXT NOT NULL, retailer TEXT, title TEXT, variant TEXT, asin TEXT, last_buy_id INTEGER, buy_price REAL, buy_cog REAL, methods TEXT, fees REAL, amz_price REAL, amz_at TEXT, price REAL, buyable TEXT, reason TEXT, max_qty INTEGER, checked_at TEXT, est_cog REAL, profit REAL, roi REAL, profitable INTEGER, pending_confirm TEXT, alerted_at TEXT, alerted_price REAL, paused INTEGER DEFAULT 0, UNIQUE(user_id, url));
CREATE TABLE IF NOT EXISTS oa_rules(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, domain TEXT NOT NULL, rules TEXT NOT NULL, basket_test INTEGER DEFAULT 0, updated_at TEXT NOT NULL, PRIMARY KEY(user_id, domain));`);
  for (const sql of ['ALTER TABLE oa_buys ADD COLUMN sheet_at TEXT', 'ALTER TABLE oa_leads ADD COLUMN unbought INTEGER DEFAULT 0', 'ALTER TABLE oa_leads ADD COLUMN lead_why TEXT', 'ALTER TABLE oa_leads ADD COLUMN lead_notes TEXT', 'ALTER TABLE oa_leads ADD COLUMN lead_at TEXT', 'ALTER TABLE oa_buys ADD COLUMN cashback_pct REAL', 'ALTER TABLE settings ADD COLUMN oa_hook TEXT', 'ALTER TABLE settings ADD COLUMN mon_hook TEXT', 'ALTER TABLE settings ADD COLUMN oa_hook_main INTEGER DEFAULT 1', 'ALTER TABLE settings ADD COLUMN oa_hook_alerts INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN oa_hooks TEXT', 'ALTER TABLE settings ADD COLUMN oa_main INTEGER DEFAULT 1', 'ALTER TABLE settings ADD COLUMN oa_post_buys INTEGER DEFAULT 0']) { try { db.exec(sql); } catch (e) { /* already there */ } }

  const num = (v, max = 1e6) => { if (v == null || v === '') return null; const n = +v; return Number.isFinite(n) && n >= 0 && n <= max ? r2(n) : null; }; // nothing sent stays nothing, never £0
  const str = (v, n) => (v == null ? '' : String(v)).trim().slice(0, n);
  function cleanMethods(list) {
    return (Array.isArray(list) ? list : []).slice(0, 6).map(m => ({ type: METHODS[m && m.type] ? m.type : 'code', portal: str(m && m.portal, 30), code: str(m && m.code, 40), value: num(m && m.value, 10000), unit: m && m.unit === '£' ? '£' : '%' })).filter(m => m.value != null || m.code || m.type === 'sale');
  }
  function boughtAt(v) { // an older buy added later: its own date (not in the future, at most 3 years back), else now
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null; if (!d) return now();
    const t = Date.parse(d + 'T12:00:00Z'); if (!Number.isFinite(t) || t > Date.now() + 864e5 || t < Date.now() - 3 * 365 * 864e5) return now();
    return d === now().slice(0, 10) ? now() : new Date(t).toISOString();
  }
  // today's COG if you buy again: only methods you can repeat are applied to today's price
  // a multibuy offer's wording -> its kind and what one item costs under it at a given shelf price
  function multibuy(text) {
    const t = String(text || '').toLowerCase().replace(/\s+/g, ' '); let m;
    if ((m = /(\d+) for £ ?(\d+(?:\.\d{1,2})?)/.exec(t))) { const n = +m[1], a = +m[2]; return n > 1 ? { kind: 'nfor', each: p => Math.min(p, a / n) } : null; }
    if ((m = /\b(\d+) for (\d+)\b/.exec(t))) { const a = +m[1], b = +m[2]; return a > b && b > 0 ? { kind: a + 'for' + b, each: p => p * b / a } : null; }
    if (/bogof|buy (one|1),? get (one|1) free/.test(t)) return { kind: 'bogof', each: p => p / 2 };
    if (/buy (one|1),? get (one|1) (half price|50% off)/.test(t)) return { kind: 'b1g1half', each: p => p * 0.75 };
    if (/buy (two|2),? get (the )?(3rd|third) free/.test(t)) return { kind: '3for2', each: p => p * 2 / 3 };
    if (/buy (two|2),? get (the )?(3rd|third) half price/.test(t)) return { kind: 'b2g3half', each: p => p * 2.5 / 3 };
    // "Save £50 when you buy 3", "£50 off 3", "£30 off 2 items", "£50 off any 3": each quantity tier is its own kind, so £30-off-2 is never used for a £50-off-3 buy
    if ((m = /save £ ?(\d+(?:\.\d{1,2})?) (?:when you buy|on|off) (?:any )?(\d+)\b/.exec(t)) || (m = /£ ?(\d+(?:\.\d{1,2})?) off (?:when you buy |any |on )?(\d+)\b(?! ?%)/.exec(t))) { const a = +m[1], n = +m[2]; return n > 1 ? { kind: 'saveon' + n, each: p => Math.max(0, (p * n - a) / n) } : null; }
    if ((m = /(\d+)% off when you buy (\d+)/.exec(t))) { const a = +m[1]; return { kind: 'pctoff', each: p => p * (1 - a / 100) }; }
    return null;
  }
  // £-off codes are off the whole order, so on a re-buy they're spread over the units you bought (e.g. £7.50 off an order of 3 = £2.50 a unit)
  const leadQty = l => { try { return (l.last_buy_id && (db.prepare('SELECT qty FROM oa_buys WHERE id=?').get(l.last_buy_id) || {}).qty) || 1; } catch (e) { return 1; } };
  function reapply(price, methods, deliveryPerUnit = 0, pagePromos = null, qty = 1) {
    let p = price; const used = [], lost = [];
    // a multibuy (3 for 2…) counts on a re-buy only while the shop's page still shows the same kind of offer; then it's worked out from today's price
    const onPage = (pagePromos || []).map(x => ({ text: x, mb: multibuy(x) })).filter(x => x.mb);
    for (const m of methods.filter(x => x.type === 'promo')) {
      const mb = multibuy(m.code); const live = mb && onPage.find(x => x.mb.kind === mb.kind);
      if (live) { p = r2(live.mb.each(p)); used.push(live.text + ' (still on the page)'); } else lost.push((m.code || 'Multibuy') + (mb ? ' (not on the page now)' : ''));
    }
    for (const m of methods.filter(x => x.type !== 'promo')) {
      const M = METHODS[m.type] || METHODS.code;
      const again = m.again === true || M.repeat; // the price-hit check passes again:true to see if a one-off code would get there
      if (!again) { if (m.type !== 'sale') lost.push(M.label + (m.code ? ' ' + m.code : '')); continue; }
      if (m.value == null) continue;
      p = m.unit === '£' ? Math.max(0, p - m.value / Math.max(1, qty)) : p * (1 - m.value / 100);
      used.push((m.unit === '£' ? '£' + m.value + ' off' : m.value + '% off') + ' ' + (m.type === 'portal' && m.portal ? m.portal : M.label.toLowerCase()) + (m.code ? ' (' + m.code + ')' : ''));
    }
    return { cog: r2(p + deliveryPerUnit), used, lost };
  }

  // ---------- capture (HubAIO on the retailer page, or the hub form) ----------
  function capture(userId, b) {
    const r = retailerOf(b.url); if (!r) return { ok: false, error: 'That page address isn\'t a shop web address' };
    const qty = Math.max(1, Math.min(9999, Math.trunc(+b.qty) || 1));
    const unit = num(b.unitPrice); const total = num(b.totalPaid) ?? (unit != null ? r2(unit * qty) : null);
    if (total == null) return { ok: false, error: 'Enter what you paid' };
    const methods = cleanMethods(b.methods); const asin = /^[A-Z0-9]{10}$/i.test(b.asin || '') ? String(b.asin).toUpperCase() : null;
    const unitCog = r2(total / qty);
    const t = boughtAt(b.boughtAt);
    const id = db.prepare('INSERT INTO oa_buys(user_id,created_at,url,domain,retailer,title,variant,asin,qty,unit_price,total_paid,unit_cog,methods,cashback_pct,amz_price,max_qty,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(userId, t, str(b.url, 1000), r.domain, str(b.retailer, 60) || r.name, str(b.title, 300), str(b.variant, 120), asin, qty, unit, total, unitCog, JSON.stringify(methods), num(b.cashbackPct, 100), num(b.amzPrice), b.maxQty ? Math.trunc(+b.maxQty) : null, str(b.notes, 300)).lastInsertRowid;
    // the lead: one per product page, always pointing at the latest buy (an older buy added later leaves a newer one in charge)
    const prev = db.prepare('SELECT b.created_at FROM oa_leads l JOIN oa_buys b ON b.id=l.last_buy_id WHERE l.user_id=? AND l.url=?').get(userId, str(b.url, 1000));
    if (!prev || prev.created_at <= t) db.prepare(`INSERT INTO oa_leads(user_id,url,domain,retailer,title,variant,asin,last_buy_id,buy_price,buy_cog,methods,amz_price,amz_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id,url) DO UPDATE SET retailer=excluded.retailer,title=excluded.title,variant=excluded.variant,asin=COALESCE(excluded.asin,asin),last_buy_id=excluded.last_buy_id,unbought=0,buy_price=excluded.buy_price,buy_cog=excluded.buy_cog,methods=excluded.methods,amz_price=COALESCE(excluded.amz_price,amz_price),amz_at=COALESCE(excluded.amz_at,amz_at),paused=0,pending_confirm=NULL`)
      .run(userId, str(b.url, 1000), r.domain, str(b.retailer, 60) || r.name, str(b.title, 300), str(b.variant, 120), asin, id, unit ?? unitCog, unitCog, JSON.stringify(methods), num(b.amzPrice), b.amzPrice ? t : null);
    if (b.rules && typeof b.rules === 'object') saveRules(userId, r.domain, b.rules, b.basketTest);
    postBuy(userId, id).catch(e => console.error('oa buy discord', e.message)); // the OA buys channel, if you set one
    return { ok: true, id, retailer: str(b.retailer, 60) || r.name, domain: r.domain };
  }
  // a lead you looked at but didn't buy: watched like a past lead, with your target cost per unit as the price to beat
  const LEAD_WHY = { price: 'Price too high', stock: 'Out of stock', promo: 'Waiting for a promotion', funds: 'No budget right now', gated: 'Check gating / IP first', limit: 'Order limit / max qty', other: 'Other' };
  function captureLead(userId, b) {
    const r = retailerOf(b.url); if (!r) return { ok: false, error: 'That page address isn\'t a shop web address' };
    const target = num(b.target); if (target == null || target <= 0) return { ok: false, error: 'Enter the most you\'d pay for one' };
    const asin = /^[A-Z0-9]{10}$/i.test(b.asin || '') ? String(b.asin).toUpperCase() : null; const url = str(b.url, 1000); const t = now();
    const why = LEAD_WHY[b.why] ? b.why : 'other'; const notes = str(b.notes, 300) || null;
    const ex = db.prepare('SELECT id, last_buy_id FROM oa_leads WHERE user_id=? AND url=?').get(userId, url);
    if (ex && ex.last_buy_id) { // already bought once: keep it as a past lead (its COG stays the bar), just add the notes
      db.prepare('UPDATE oa_leads SET lead_why=?, lead_notes=COALESCE(?, lead_notes), asin=COALESCE(?, asin), paused=0 WHERE id=?').run(why, notes, asin, ex.id);
      if (b.rules && typeof b.rules === 'object') saveRules(userId, r.domain, b.rules, b.basketTest);
      return { ok: true, id: ex.id, already: true, retailer: str(b.retailer, 60) || r.name, domain: r.domain };
    }
    db.prepare(`INSERT INTO oa_leads(user_id,url,domain,retailer,title,variant,asin,last_buy_id,buy_price,buy_cog,methods,amz_price,amz_at,unbought,lead_why,lead_notes,lead_at,max_qty) VALUES(?,?,?,?,?,?,?,NULL,?,?,'[]',?,?,1,?,?,?,?)
      ON CONFLICT(user_id,url) DO UPDATE SET retailer=excluded.retailer,title=excluded.title,variant=excluded.variant,asin=COALESCE(excluded.asin,asin),buy_price=excluded.buy_price,buy_cog=excluded.buy_cog,amz_price=COALESCE(excluded.amz_price,amz_price),amz_at=COALESCE(excluded.amz_at,amz_at),unbought=1,lead_why=excluded.lead_why,lead_notes=excluded.lead_notes,lead_at=excluded.lead_at,paused=0,alerted_at=NULL,alerted_price=NULL`)
      .run(userId, url, r.domain, str(b.retailer, 60) || r.name, str(b.title, 300), str(b.variant, 120), asin, num(b.price), target, num(b.amzPrice), b.amzPrice ? t : null, why, notes, t, b.maxQty ? Math.trunc(+b.maxQty) || null : null);
    if (b.rules && typeof b.rules === 'object') saveRules(userId, r.domain, b.rules, b.basketTest);
    const row = db.prepare('SELECT id FROM oa_leads WHERE user_id=? AND url=?').get(userId, url);
    return { ok: true, id: row && row.id, retailer: str(b.retailer, 60) || r.name, domain: r.domain };
  }
  function saveRules(userId, domain, rules, basketTest) {
    const cur = getRules(userId, domain);
    const clean = { ...cur.rules };
    for (const k of ['buttonSel', 'buttonText', 'stockSel', 'stockInText', 'stockOutText', 'priceSel', 'promoSel']) if (rules[k] !== undefined) clean[k] = str(rules[k], 300) || undefined;
    db.prepare('INSERT INTO oa_rules(user_id,domain,rules,basket_test,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,domain) DO UPDATE SET rules=excluded.rules, basket_test=CASE WHEN ? IS NULL THEN basket_test ELSE excluded.basket_test END, updated_at=excluded.updated_at')
      .run(userId, domain, JSON.stringify(clean), basketTest ? 1 : 0, now(), basketTest === undefined ? null : 1);
  }
  function getRules(userId, domain) { const r = db.prepare('SELECT * FROM oa_rules WHERE user_id=? AND domain=?').get(userId, domain); return { rules: r ? JSON.parse(r.rules) : {}, basketTest: !!(r && r.basket_test), updatedAt: r ? r.updated_at : null }; }

  // ---------- re-checks in the Discount profile ----------
  function due(userId, only) { // leads handed to the Discount profile with each portal run (or just the ones you pressed Check now on)
    const ids = Array.isArray(only) ? new Set(only.map(Number)) : null;
    return db.prepare('SELECT id, url, domain, variant, asin FROM oa_leads WHERE user_id=? AND paused=0 ORDER BY COALESCE(checked_at, \'\') LIMIT 200').all(userId).filter(l => !ids || ids.has(l.id)).map(l => ({ ...l, ...getRules(userId, l.domain) }));
  }
  async function check(userId, b) {
    const l = db.prepare('SELECT * FROM oa_leads WHERE id=? AND user_id=?').get(Math.trunc(+b.id), userId); if (!l) return { ok: false, error: 'Unknown lead' };
    const t = now(); const price = num(b.price); const buyable = ['yes', 'no', 'unknown'].includes(b.buyable) ? b.buyable : 'unknown';
    const amz = num(b.amzPrice) ?? l.amz_price; const methods = JSON.parse(l.methods || '[]');
    let est = null, ok = false, used = [], lost = [];
    const q = leadQty(l);
    if (price != null) { const x = reapply(price, methods, 0, Array.isArray(b.promos) ? b.promos.map(v => str(v, 60)).slice(0, 8) : null, q); est = x.cog; used = x.used; lost = x.lost; }
    // worth re-buying = today's COG (repeatable methods only) is no higher than the COG you bought at, and below Amazon's price when known
    if (est != null && l.buy_cog != null) ok = est <= l.buy_cog + 0.004 && (amz == null || est < amz);
    // price hit: not a re-buy on repeatable discounts alone, but it would be if you can get the other code(s) again (a newsletter or new-account code on another email…)
    let codeCheck = null;
    if (!ok && price != null && l.buy_cog != null && (l.buy_price == null || price < l.buy_price - 0.004) && methods.some(m => m.type !== 'promo' && m.type !== 'sale' && m.value != null)) {
      const y = reapply(price, methods.map(m => m.type === 'promo' || m.type === 'sale' ? m : { ...m, again: true }), 0, Array.isArray(b.promos) ? b.promos.map(v => str(v, 60)).slice(0, 8) : null, q);
      if (y.cog <= l.buy_cog + 0.004 && (amz == null || y.cog < amz)) { codeCheck = { est: y.cog, used: y.used, need: lost.filter(t => !/sale/i.test(t)) }; ok = true; est = y.cog; used = y.used; lost = y.lost; }
    }
    const diff = est != null && l.buy_cog != null ? r2(est - l.buy_cog) : null;
    const wasBuyable = l.buyable === 'yes';
    db.prepare('UPDATE oa_leads SET price=?, buyable=?, reason=?, max_qty=COALESCE(?,max_qty), checked_at=?, est_cog=?, profit=?, profitable=?, amz_price=?, amz_at=CASE WHEN ? IS NOT NULL THEN ? ELSE amz_at END WHERE id=?')
      .run(price, buyable, str(b.reason, 160), b.maxQty ? Math.trunc(+b.maxQty) : null, t, est, diff, ok ? 1 : 0, amz, num(b.amzPrice), t, l.id);
    // back in stock: it was out of stock last check and is buyable for delivery now: always worth a look, whatever the price (the alert shows today's COG against yours)
    const pend = String(l.pending_confirm || '');
    const backNow = buyable === 'yes' && (b.confirm ? pend.includes('back|') : !!(l.checked_at && l.buyable === 'no'));
    // price drop: only when today's COG is lower than at the last check (or than your buy, the first time) and no higher than your COG. An unchanged price never alerts.
    const prevEst = l.checked_at && l.est_cog != null ? l.est_cog : l.buy_cog;
    const dropNow = ok && (b.confirm ? pend.includes('drop|') : est != null && prevEst != null && est < prevEst - 0.004);
    if (!((dropNow || backNow) && buyable === 'yes')) { db.prepare('UPDATE oa_leads SET pending_confirm=NULL WHERE id=?').run(l.id); return { ok: true, alert: false }; }
    // looks like a re-buy: ask HubAIO to read the page again a minute later and only alert if it still holds
    if (!b.confirm) { db.prepare('UPDATE oa_leads SET pending_confirm=? WHERE id=?').run((backNow ? 'back|' : '') + (dropNow ? 'drop|' : '') + t, l.id); return { ok: true, confirm: true }; }
    const again = !backNow && l.alerted_at && Date.now() - new Date(l.alerted_at).getTime() < 24 * 3600e3 && l.alerted_price != null && price >= l.alerted_price - 0.004; // the same drop seen twice in a day
    db.prepare('UPDATE oa_leads SET pending_confirm=NULL WHERE id=?').run(l.id);
    if (again) return { ok: true, alert: false, reason: 'already alerted at this price' };
    db.prepare('UPDATE oa_leads SET alerted_at=?, alerted_price=? WHERE id=?').run(t, price, l.id);
    const back = backNow; // it was out of stock before this run
    notify(userId, { ...l, price, est, diff: est != null && l.buy_cog != null ? r2(est - l.buy_cog) : null, amz, used, lost, codeCheck: ok ? codeCheck : null, cheaper: ok, maxQty: b.maxQty || l.max_qty }, back).catch(e => console.error('oa discord', e.message));
    return { ok: true, alert: true };
  }
  async function notify(userId, x, back) {
    // a page from the Monitors list goes to its own channel (if set), so these don't get lost among re-buys
    let mon = null; try { mon = db.prepare('SELECT alert_price, amazon_now FROM mon_items WHERE user_id=? AND url=? AND in_file=1').get(userId, x.url) || null; } catch (e) { }
    const monHook = mon ? ((db.prepare('SELECT mon_hook FROM settings WHERE user_id=?').get(userId) || {}).mon_hook || null) : null;
    const hooks = monHook ? [monHook] : oaHooks(userId); if (!hooks.length) return;
    const m = v => '£' + (+v).toFixed(2);
    const L = !!x.unbought; // a lead you never bought: target price, not what you paid
    const msg = { username: 'Accounts Hub', embeds: [{ title: (x.codeCheck ? 'PRICE HIT · CHECK A CODE · ' : mon ? (back ? 'MONITOR · BACK IN STOCK · ' : 'MONITOR · AT YOUR PRICE · ') : back ? 'BACK IN STOCK · ' : L ? 'LEAD AT YOUR PRICE · ' : 'RE-BUY · ') + x.retailer, url: x.url, color: x.codeCheck || !x.cheaper ? 0xE8B65A : 0x62C99C,
      description: '**' + (x.title || 'Product').slice(0, 150) + '**' + (x.variant ? ' · ' + x.variant : '') + '\n' +
        (x.price != null ? 'Price now **' + m(x.price) + '**' : 'Price not read') + (L ? '' : x.buy_price != null ? ' (you paid ' + m(x.buy_price) + ')' : '') + ' · buyable for delivery' + (x.maxQty ? ' · max ' + x.maxQty + ' per order' : '') + '\n' +
        (x.est != null ? 'COG **' + m(x.est) + '**' : 'Price not read') + (x.used.length ? ' with ' + x.used.join(' + ') : '') + '\n' +
        (x.buy_cog != null ? (L ? 'Your target ' + m(x.buy_cog) + (x.diff == null ? '' : x.diff < 0 ? ' · **' + m(-x.diff) + ' under target**' : x.diff > 0 ? ' · ' + m(x.diff) + ' over target' : ' · at target') : 'Last COG ' + m(x.buy_cog) + (x.diff == null ? '' : x.diff < 0 ? ' · **' + m(-x.diff) + ' cheaper**' : x.diff > 0 ? ' · **' + m(x.diff) + ' more than last time**' : ' · same COG')) : '') + (L && x.lead_why ? '\nNot bought: ' + (LEAD_WHY[x.lead_why] || x.lead_why) + (x.lead_notes ? ' · ' + String(x.lead_notes).slice(0, 120) : '') : '') + (x.amz != null ? ' · selling price ' + m(x.amz) : '') + (x.codeCheck ? '\n🔑 Only works if you can get ' + (x.codeCheck.need.join(' + ') || 'the same code') + ' again: check before buying.' : x.lost.length ? '\n⚠️ Not re-applied (one-off): ' + x.lost.join(', ') : ''),
      fields: x.asin ? [{ name: 'ASIN', value: '`' + x.asin + '`', inline: true }].concat(mon ? [{ name: 'Links', value: '[Amazon](https://www.amazon.co.uk/dp/' + x.asin + ') · [SAS](https://sas.selleramp.com/sas/lookup?SasLookup%5Bsearch_term%5D=' + x.asin + (x.est != null ? '&sas_cost_price=' + (+x.est).toFixed(2) : '') + ') · [Keepa](https://keepa.com/#!product/2-' + x.asin + ')', inline: true }] : []) : [] }] };
    for (const h of hooks) { const r = await discordPost(h, msg); if (r.ok) await discordPost(h, { username: 'Accounts Hub', content: x.url }); }
  }
  // OA alert webhooks: as many channels as you like. Re-buy / back-in-stock alerts go to every one, plus the main channel unless you turned that off.
  function setMonHook(userId, url) { url = String(url || '').trim(); if (url && !/^https:\/\/(ptb\.|canary\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(url)) return { ok: false, error: 'That isn\'t a Discord webhook link (https://discord.com/api/webhooks/…)' };
    db.prepare('UPDATE settings SET mon_hook=? WHERE user_id=?').run(url || null, userId); return { ok: true, set: !!url }; }
  const monHookSet = userId => { try { return !!(db.prepare('SELECT mon_hook FROM settings WHERE user_id=?').get(userId) || {}).mon_hook; } catch (e) { return false; } };
  async function testMonHook(userId) { const h = (db.prepare('SELECT mon_hook FROM settings WHERE user_id=?').get(userId) || {}).mon_hook; if (!h) return { ok: false, error: 'Save a webhook first' };
    const r = await discordPost(h, { username: 'Accounts Hub', embeds: [{ title: 'MONITOR · test', description: 'Monitors alerts will post here: an item from the Monitors list at or under its alert price and in stock.', color: 0x62C99C }] }); return { ok: !!(r && r.ok), error: r && !r.ok ? (r.error || 'Discord refused it') : undefined }; }
  function extraHooks(userId) { const s = db.prepare('SELECT oa_hooks FROM settings WHERE user_id=?').get(userId) || {}; try { return JSON.parse(s.oa_hooks || '[]').filter(Boolean); } catch (e) { return []; } }
  function oaHooks(userId) {
    const s = db.prepare('SELECT discord_url, oa_main FROM settings WHERE user_id=?').get(userId) || {}; const extra = extraHooks(userId);
    const out = []; if (s.discord_url && (s.oa_main !== 0 || !extra.length)) out.push(s.discord_url); for (const h of extra) if (!out.includes(h)) out.push(h); return out;
  }
  // every OA buy you log, posted to its own channel
  async function postBuy(userId, id) { // optional: each new OA buy posted to your OA alert webhooks
    const st = db.prepare('SELECT oa_post_buys FROM settings WHERE user_id=?').get(userId) || {}; const hooks = extraHooks(userId); if (st.oa_post_buys !== 1 || !hooks.length) return;
    const b = db.prepare('SELECT * FROM oa_buys WHERE id=? AND user_id=?').get(id, userId); if (!b) return;
    const m = v => '£' + (+v).toFixed(2); let methods = []; try { methods = JSON.parse(b.methods || '[]'); } catch (e) { }
    const how = methods.map(x => { const M = METHODS[x.type] || METHODS.code; return (x.type === 'portal' && x.portal ? x.portal : M.label) + (x.value != null ? ' ' + (x.unit === '£' ? '£' + x.value : x.value + '%') : '') + (x.code ? ' (' + x.code + ')' : ''); });
    const older = Date.now() - Date.parse(b.created_at) > 36 * 3600e3;
    const fields = []; if (b.asin) fields.push({ name: 'ASIN', value: '`' + b.asin + '`', inline: true }); fields.push({ name: 'Qty', value: String(b.qty), inline: true }); fields.push({ name: 'COG / unit', value: m(b.unit_cog), inline: true });
    if (b.amz_price != null) fields.push({ name: 'Amazon price', value: m(b.amz_price), inline: true });
    const msg = { username: 'Accounts Hub', embeds: [{ title: '🛒 OA BUY · ' + (b.retailer || b.domain), url: b.url, color: 0xD2B071,
      description: '**' + (b.title || 'Product').slice(0, 200) + '**' + (b.variant ? ' · ' + b.variant : '') + '\n' + b.qty + ' × ' + (b.unit_price != null ? m(b.unit_price) : m(b.unit_cog)) + ' · paid **' + m(b.total_paid) + '**' +
        (how.length ? '\nDiscount: ' + how.join(' + ') : '') + (b.cashback_pct ? '\nCashback ' + b.cashback_pct + '% (not counted in COG)' : '') + (b.notes ? '\n' + b.notes.slice(0, 200) : '') + (older ? '\nBought ' + b.created_at.slice(0, 10) + ' (added later)' : ''),
      fields, timestamp: new Date().toISOString() }] };
    for (const h of hooks) await discordPost(h, msg);
  }
  async function testHook(userId) {
    const hooks = extraHooks(userId); if (!hooks.length) return { ok: false, error: 'Add an OA alert webhook first' }; const bad = [];
    for (const [n, h] of hooks.entries()) { const r = await discordPost(h, { username: 'Accounts Hub', embeds: [{ title: 'RE-BUY · Test', color: 0x62C99C, description: 'OA re-buy and back-in-stock alerts will arrive in this channel (webhook ' + (n + 1) + ' of ' + hooks.length + ').' }] }); if (!r.ok) bad.push(n + 1); }
    return bad.length ? { ok: false, error: 'Discord didn\'t accept webhook ' + bad.join(', ') } : { ok: true, n: hooks.length };
  }


  // ---------- hub views and edits ----------
  function view(userId) {
    const buys = db.prepare('SELECT * FROM oa_buys WHERE user_id=? ORDER BY id DESC LIMIT 500').all(userId).map(b => ({ ...b, methods: JSON.parse(b.methods || '[]') }));
    const leads = db.prepare('SELECT * FROM oa_leads WHERE user_id=? ORDER BY profitable DESC, checked_at DESC').all(userId).map(l => ({ ...l, methods: JSON.parse(l.methods || '[]'), reapplied: l.price != null ? reapply(l.price, JSON.parse(l.methods || '[]'), 0, null, leadQty(l)) : null }));
    const rules = db.prepare('SELECT domain, rules, basket_test, updated_at FROM oa_rules WHERE user_id=?').all(userId).map(r => ({ domain: r.domain, rules: JSON.parse(r.rules), basketTest: !!r.basket_test, updatedAt: r.updated_at }));
    return { buys, leads, rules, methods: METHODS };
  }
  function editLead(userId, b) {
    const id = Math.trunc(+b.id);
    if (b.paused !== undefined) db.prepare('UPDATE oa_leads SET paused=? WHERE id=? AND user_id=?').run(b.paused ? 1 : 0, id, userId);
    if (b.amzPrice !== undefined) db.prepare('UPDATE oa_leads SET amz_price=?, amz_at=? WHERE id=? AND user_id=?').run(num(b.amzPrice), now(), id, userId);
    if (b.remove) db.prepare('DELETE FROM oa_leads WHERE id=? AND user_id=?').run(id, userId);
  }
  function deleteBuy(userId, id) { db.prepare('DELETE FROM oa_buys WHERE id=? AND user_id=?').run(Math.trunc(+id), userId); }
  function setBasketTest(userId, domain, on) { saveRules(userId, String(domain), {}, !!on); }
  return { setMonHook, monHookSet, testMonHook, saveRules, methodLabels: () => Object.fromEntries(Object.entries(METHODS).map(([k, v]) => [k, v.label])), oaHooks, testHook, capture, captureLead, getRules, saveRules, due, check, view, editLead, deleteBuy, setBasketTest, reapply, METHODS };
};
