// Your sourcing taste, learnt from leads you've already judged (your VA's "Deals To Review" sheet: Purchased Y/N, Lead quality, Lead feedback).
// It learns which shops, brands, price bands, ROI and price-vs-90-day-average leads you actually buy, scores every new deal against that,
// turns the patterns you always pass on into hold rules, and gives Claude your real buys and passes (with your comments) to judge new deals the same way.
'use strict';
module.exports = function makeTaste({ db, now }) {
  db.exec(`CREATE TABLE IF NOT EXISTS taste_leads(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, src TEXT, at TEXT, shop TEXT, asin TEXT, title TEXT, brand TEXT, ungated TEXT,
      sellers REAL, spm REAL, roi REAL, cost REAL, target REAL, a30 REAL, a90 REAL, a180 REAL, code TEXT, va_note TEXT, quality TEXT, bought INTEGER, decided INTEGER, feedback TEXT);
    CREATE INDEX IF NOT EXISTS taste_leads_u ON taste_leads(user_id);
    CREATE TABLE IF NOT EXISTS taste_brands(user_id INTEGER NOT NULL, brand TEXT NOT NULL, kind TEXT NOT NULL, at TEXT, PRIMARY KEY(user_id, brand));
    CREATE TABLE IF NOT EXISTS taste_model(user_id INTEGER PRIMARY KEY, built_at TEXT, n INTEGER, json TEXT, src_at TEXT, src_note TEXT);`);
  for (const q of ['ALTER TABLE settings ADD COLUMN taste_url TEXT', "ALTER TABLE settings ADD COLUMN taste_tab TEXT DEFAULT 'Deals To Review'", 'ALTER TABLE settings ADD COLUMN taste_error TEXT', 'ALTER TABLE settings ADD COLUMN taste_read_at TEXT']) { try { db.exec(q); } catch (e) { } }

  // ---- reading the sheet ----
  function parseCsv(text) {
    const out = []; let row = [], f = '', q = false; const s = String(text || '').replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) { const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); out.push(row); row = []; f = ''; } else f += c; }
    if (f !== '' || row.length) { row.push(f); out.push(row); }
    return out;
  }
  const num = v => { if (v == null) return null; const m = /-?\d[\d,]*\.?\d*/.exec(String(v).split('/')[0]); if (!m) return null; const n = +m[0].replace(/,/g, ''); return isFinite(n) ? n : null; };
  const shopOf = (url, name) => { try { const h = new URL(/^https?:/i.test(url) ? url : 'https://' + url).hostname.replace(/^(www|uk|shop|store)\./, ''); return h.split('.')[0]; } catch (e) { return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '') || null; } };
  const brandOf = t => { const w = String(t || '').toLowerCase().replace(/[’'`-]/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/); return w[0] && w[0].length > 1 ? w[0] : null; };
  const isoDay = d => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(String(d || '').trim()); if (!m) return null; const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return y >= 2020 && y <= 2030 ? y + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0') : null; };
  // header names, so a moved column doesn't break it
  const COLS = { at: /^f$|date/i, shop: /^supplier|^retailer|^store/i, url: /product url|^url|link/i, asin: /^asin$/i, title: /title/i, ungated: /ungated/i, sellers: /seller/i, spm: /spm|sales/i, roi: /^roi/i,
    cost: /purchase price|^cost|buy price/i, target: /target/i, a30: /30d/i, a90: /90d/i, a180: /180d/i, code: /discount/i, va_note: /comment/i, quality: /lead quality|quality/i, bought: /purchased|bought/i, feedback: /feedback/i };
  function rowsFrom(table) {
    const hi = table.findIndex(r => r.some(c => /^asin$/i.test(String(c).trim())) && r.some(c => /purchas/i.test(c))); if (hi < 0) throw new Error('That doesn\'t look like the leads sheet: it needs ASIN and Purchased columns');
    const H = table[hi].map(c => String(c).trim()); const idx = {};
    for (const [k, re] of Object.entries(COLS)) { const i = H.findIndex((h, j) => h && re.test(h) && !Object.values(idx).includes(j)); if (i >= 0) idx[k] = i; }
    const g = (r, k) => idx[k] == null ? '' : String(r[idx[k]] ?? '').trim();
    const out = [];
    for (const r of table.slice(hi + 1)) {
      const asin = (/\b(B0[A-Z0-9]{8}|\d{9}[\dX])\b/i.exec(g(r, 'asin')) || [])[1]; const url = g(r, 'url'); if (!asin || !(url || g(r, 'title'))) continue;
      const b = g(r, 'bought'); const yes = /^(y|yes|purchased|bought)/i.test(b), no = /^(n|no)\b/i.test(b);
      out.push({ at: isoDay(g(r, 'at')), shop: shopOf(url, g(r, 'shop')) || g(r, 'shop').toLowerCase(), asin: asin.toUpperCase(), title: g(r, 'title').slice(0, 200), brand: brandOf(g(r, 'title')), ungated: g(r, 'ungated').toLowerCase().slice(0, 3),
        sellers: num(g(r, 'sellers')), spm: num(g(r, 'spm')), roi: num(g(r, 'roi')), cost: num(g(r, 'cost')), target: num(g(r, 'target')), a30: num(g(r, 'a30')), a90: num(g(r, 'a90')), a180: num(g(r, 'a180')),
        code: g(r, 'code').slice(0, 80), va_note: g(r, 'va_note').slice(0, 300), quality: g(r, 'quality').slice(0, 30), bought: yes ? 1 : 0, decided: yes || no || /good|poor|improv/i.test(g(r, 'quality')) ? 1 : 0, feedback: g(r, 'feedback').slice(0, 300) });
    }
    return out;
  }
  // a fresh copy of the sheet replaces the last one (so Y/N you add later are picked up), then the model is rebuilt
  function importTable(uid, table, src = 'va-sheet', note) {
    const rows = rowsFrom(table); if (rows.length < 20) throw new Error('Only ' + rows.length + ' leads found: it needs at least 20 to learn from');
    const ins = db.prepare('INSERT INTO taste_leads(user_id,src,at,shop,asin,title,brand,ungated,sellers,spm,roi,cost,target,a30,a90,a180,code,va_note,quality,bought,decided,feedback) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    db.exec('BEGIN'); try { db.prepare('DELETE FROM taste_leads WHERE user_id=? AND src=?').run(uid, src);
      for (const x of rows) ins.run(uid, src, x.at, x.shop, x.asin, x.title, x.brand, x.ungated, x.sellers, x.spm, x.roi, x.cost, x.target, x.a30, x.a90, x.a180, x.code, x.va_note, x.quality, x.bought, x.decided, x.feedback);
      db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    const m = build(uid); db.prepare('UPDATE taste_model SET src_at=?, src_note=? WHERE user_id=?').run(now(), note || null, uid);
    return { leads: rows.length, bought: rows.filter(x => x.bought).length, model: m };
  }
  const importCsv = (uid, text, note) => importTable(uid, parseCsv(text), 'va-sheet', note || 'CSV');

  // ---- the model: buy rate by feature, shrunk towards your overall rate so one-off buys don't count for much ----
  const BANDS = {
    roi: [[25, 'ROI under 25%'], [30, 'ROI 25–30%'], [40, 'ROI 30–40%'], [60, 'ROI 40–60%'], [1e9, 'ROI 60%+']],
    cost: [[10, 'costs under £10'], [20, 'costs £10–20'], [40, 'costs £20–40'], [80, 'costs £40–80'], [150, 'costs £80–150'], [1e9, 'costs £150+']],
    sellers: [[3, '1–2 sellers'], [6, '3–5 sellers'], [10, '6–9 sellers'], [15, '10–14 sellers'], [1e9, '15+ sellers']],
    spike: [[0.9, 'priced under its 90-day average'], [1.1, 'priced at its 90-day average'], [1.2, 'priced 10–20% over its 90-day average'], [1e9, 'priced 20%+ over its 90-day average']],
  };
  const bandOf = (k, v) => v == null || !isFinite(v) ? null : BANDS[k].find(([hi]) => v < hi)[1];
  const featsOf = x => ({ shop: x.shop || null, brand: x.brand || null, roi: bandOf('roi', x.roi), cost: bandOf('cost', x.cost), sellers: bandOf('sellers', x.sellers),
    spike: bandOf('spike', x.target && x.a90 ? x.target / x.a90 : null), gated: /^n/.test(x.ungated || '') ? 'not ungated' : null });
  const A = 8; // shrinkage: a feature needs about 8 leads before its own rate counts as much as your overall one
  function build(uid) {
    const L = db.prepare('SELECT * FROM taste_leads WHERE user_id=?').all(uid); if (!L.length) { db.prepare('DELETE FROM taste_model WHERE user_id=?').run(uid); return null; }
    // only leads you actually judged count: a blank Purchased cell means nobody marked it, not that you passed on it
    const J = L.filter(x => x.decided); const base = Math.max(0.02, J.filter(x => x.bought).length / Math.max(1, J.length));
    const F = {}; for (const x of J) for (const [k, v] of Object.entries(featsOf(x))) { if (!v) continue; const o = ((F[k] = F[k] || {})[v] = F[k][v] || [0, 0]); o[0]++; o[1] += x.bought; }
    // hold rules: a pattern seen often enough that you (almost) never buy
    const holds = [];
    for (const [k, vals] of Object.entries(F)) for (const [v, [n, b]] of Object.entries(vals)) {
      if (k !== 'spike') continue; /* only an inflated price holds a deal (your most common reason); brand, shop, cost, ROI and sellers only move the score */ /* brands, shops and gating only move the score: a brand you pass on once can be your best seller next month */
      if (n < 15) continue;
      if ((b + A * base) / (n + A) < base * 0.6) holds.push({ k, v, n, b });
    }
    // your reasons, in your own words, counted
    const why = {}; const RX = [['price inflated / about to drop', /inflat|tank|drop|spike|price (?:is|has)|average|avg|brick/i], ['too many sellers', /seller/i], ['low sales', /sales|slaes|spm|sell(?:s|ing) slow/i], ['ROI or profit too low', /roi|profit|margin/i], ['wrong match / pack size', /quantit|pack|match|variation|size|bundle|wrong/i], ['Amazon on the listing', /amazon/i], ['gated / restricted', /gated|restrict|hazmat|\bdg\b/i], ['shipping costs', /shipping|postage|delivery/i]];
    for (const x of L) if (x.feedback && !x.bought) for (const [lab, re] of RX) if (re.test(x.feedback)) why[lab] = (why[lab] || 0) + 1;
    const pick = (arr, n) => { const seen = new Set(), out = []; for (const x of arr) { if (out.length >= n) break; const k = x.brand || x.shop; if (seen.has(k)) continue; seen.add(k); out.push(x); } return out; };
    const recent = (a, b) => String(b.at || '').localeCompare(String(a.at || ''));
    const ex = x => ({ shop: x.shop, title: x.title.slice(0, 110), cost: x.cost, target: x.target, a90: x.a90, roi: x.roi, sellers: x.sellers, spm: x.spm, ungated: x.ungated, note: x.feedback || null });
    const mine = myBrands(uid);
    const m = { mine, base: +base.toFixed(4), n: L.length, bought: L.filter(x => x.bought).length, decided: L.filter(x => x.decided).length, F, holds,
      why: Object.entries(why).sort((a, b) => b[1] - a[1]),
      examples: { bought: pick(L.filter(x => x.bought).sort(recent), 16).map(ex), passed: pick(L.filter(x => !x.bought && x.feedback).sort(recent), 16).map(ex) },
      likes: { brands: mergeLikes(top(F.brand, base, true), mine), shops: top(F.shop, base, true) }, dislikes: { brands: [], shops: [] } };
    db.prepare('INSERT INTO taste_model(user_id,built_at,n,json) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET built_at=excluded.built_at, n=excluded.n, json=excluded.json').run(uid, now(), L.length, JSON.stringify(m));
    cache.delete(uid); return m;
  }
  // brands you sell or buy: the ones you told it, plus the brands across your own Amazon listings (your catalogue is proof you buy them)
  function myBrands(uid) {
    const told = db.prepare("SELECT brand FROM taste_brands WHERE user_id=? AND kind='include'").all(uid).map(r => r.brand);
    const cat = {}; try { for (const r of db.prepare("SELECT title FROM sp_listings WHERE user_id=? AND title IS NOT NULL").all(uid)) { const b = brandOf(r.title); if (b) cat[b] = (cat[b] || 0) + 1; } } catch (e) { }
    return { told, listed: Object.entries(cat).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([b]) => b) };
  }
  const mergeLikes = (fromSheet, mine) => { const out = [...fromSheet]; for (const b of [...mine.told, ...mine.listed]) if (!out.some(x => x.v === b)) out.push({ v: b, n: 0, b: 0, mine: true }); return out.slice(0, 40); };
  function include(uid, brands) { const ins = db.prepare("INSERT OR REPLACE INTO taste_brands(user_id,brand,kind,at) VALUES(?,?,'include',?)"); for (const b of brands) { const k = brandOf(b); if (k) ins.run(uid, k, now()); } return build(uid); }
  function top(vals, base, good) {
    return Object.entries(vals || {}).filter(([, [n, b]]) => good ? b >= 2 && (b + A * base) / (n + A) > base * 1.3 : n >= 6 && (b + A * base) / (n + A) < base * 0.7)
      .map(([v, [n, b]]) => ({ v, n, b })).sort((a, b) => good ? (b.b / b.n) - (a.b / a.n) || b.b - a.b : b.n - a.n).slice(0, 15);
  }
  const cache = new Map();
  function model(uid) { if (cache.has(uid)) return cache.get(uid); const r = db.prepare('SELECT json FROM taste_model WHERE user_id=?').get(uid); const m = r ? JSON.parse(r.json) : null; cache.set(uid, m); return m; }

  // ---- scoring a deal: 50 = like an average lead, 75 = twice as likely as usual to be one you'd buy, 25 = half as likely ----
  function score(uid, x) {
    const m = model(uid); if (!m) return null;
    const f = featsOf(x); let lift = 0; const why = [];
    const LAB = { shop: v => v, brand: v => v.charAt(0).toUpperCase() + v.slice(1), roi: v => v, cost: v => v, sellers: v => v, spike: v => v, gated: v => v };
    for (const [k, v] of Object.entries(f)) {
      if (!v || (k === 'shop' && f.brand && v.includes(f.brand))) continue; /* worx.com selling Worx: count it once */ const o = m.F[k] && m.F[k][v]; if (!o || o[0] < 3) continue;
      const p = (o[1] + A * m.base) / (o[0] + A); let l = Math.log2(p / m.base); if (k === 'brand') l = Math.max(0, l); lift += l;
      if (Math.abs(l) >= 0.35) why.push({ l, t: (l > 0 ? '+ ' : '− ') + LAB[k](v) + ' (you bought ' + o[1] + ' of ' + o[0] + ')' });
    }
    const mineB = m.mine && f.brand && (m.mine.told.includes(f.brand) || m.mine.listed.includes(f.brand)); if (mineB && !why.some(w => /^\+ /.test(w.t) && w.t.toLowerCase().includes(f.brand))) { lift += 0.6; why.push({ l: 0.6, t: '+ ' + LAB.brand(f.brand) + ' (a brand you buy)' }); }
    const s = Math.max(1, Math.min(99, Math.round(50 + 25 * lift)));
    const h = m.holds.find(r => f[r.k] === r.v);
    const hold = h ? 'Learnt from your buys: you\'ve bought ' + h.b + ' of ' + h.n + ' leads ' + (h.k === 'brand' ? 'from ' + LAB.brand(h.v) : h.k === 'shop' ? 'from ' + h.v : 'that were ' + h.v.replace(' its ', ' their ')) : null;
    return { score: s, why: why.sort((a, b) => Math.abs(b.l) - Math.abs(a.l)).slice(0, 3).map(w => w.t), hold };
  }
  // a hub deal in the same terms as a sheet lead (the Buy Box against Keepa's 90-day average stands in for her target price)
  const fromDeal = it => ({ shop: shopOf(it.url, it.shop_name), brand: brandOf(it.amz_title || it.title), roi: it.roi, cost: it.price, sellers: it.offers, target: it.bb, a90: it.bb90, ungated: null });

  // ---- Claude, shown your real buys and passes ----
  function prompt(uid, it) {
    const m = model(uid); if (!m) return null;
    const line = x => '- ' + x.shop + ': ' + x.title + ' | cost £' + (x.cost ?? '?') + ', sells £' + (x.target ?? '?') + (x.a90 ? ' (90-day avg £' + x.a90 + ')' : '') + ', ROI ' + (x.roi ?? '?') + '%, ' + (x.sellers ?? '?') + ' sellers, ' + (x.spm ?? '?') + ' sales/mo' + (x.note ? ' | HIS COMMENT: ' + x.note : '');
    return 'You review Amazon UK online-arbitrage leads for one seller and predict whether HE would buy this one. Judge it the way he has judged past leads; don\'t apply generic rules he doesn\'t use.\n\n' +
      'Of the ' + m.decided + ' leads he marked, he bought ' + m.bought + ' (' + Math.round(m.base * 100) + '%). Many more were never marked either way, so a brand or shop missing from his buys is not a sign he dislikes it.\n' +
      (m.likes.brands.length ? 'Brands he buys most: ' + m.likes.brands.map(b => b.v + ' ' + b.b + '/' + b.n).join(', ') + '.\n' : '') +
      (m.mine && (m.mine.told.length || m.mine.listed.length) ? 'Brands he buys and sells regularly (never count the brand against a lead): ' + [...new Set([...m.mine.told, ...m.mine.listed])].slice(0, 40).join(', ') + '.\n' : '') +
      (m.why.length ? 'His most common reasons for passing: ' + m.why.slice(0, 6).map(([k, n]) => k + ' (' + n + ')').join(', ') + '.\n' : '') +
      '\nLeads he BOUGHT:\n' + m.examples.bought.map(line).join('\n') + '\n\nLeads he PASSED on, with his comment:\n' + m.examples.passed.map(line).join('\n') +
      '\n\nNEW LEAD:\n- ' + (it.shop_name || shopOf(it.url)) + ': ' + (it.amz_title || it.title) + ' | cost £' + it.price + ', Buy Box £' + it.bb + (it.bb90 ? ' (90-day avg £' + it.bb90 + ')' : '') + ', ROI ' + it.roi + '%, profit £' + it.profit + ', ' + (it.offers ?? '?') + ' sellers, ' + (it.sales ?? '?') + ' sales/mo' + (it.amz_pct != null ? ', Amazon on the Buy Box ' + it.amz_pct + '% of the time' : '') +
      '\n\nReply ONLY with JSON: {"verdict": "buy" | "maybe" | "pass", "why": "one short sentence in plain English, the way he would put it"}';
  }

  function view(uid) {
    const m = model(uid); const r = db.prepare('SELECT built_at, src_at, src_note FROM taste_model WHERE user_id=?').get(uid) || {};
    const st = db.prepare('SELECT taste_url, taste_tab, taste_error, taste_read_at FROM settings WHERE user_id=?').get(uid) || {};
    if (!m) return { ready: false, url: !!st.taste_url, tab: st.taste_tab, error: st.taste_error };
    return { ready: true, n: m.n, bought: m.bought, decided: m.decided, base: m.base, builtAt: r.built_at, srcAt: r.src_at, likes: m.likes, dislikes: m.dislikes, why: m.why.slice(0, 6),
      holds: m.holds.map(h => ({ k: h.k, v: h.v, n: h.n, b: h.b })), url: !!st.taste_url, tab: st.taste_tab || 'Deals To Review', error: st.taste_error, readAt: st.taste_read_at };
  }
  return { include, myBrands, parseCsv, rowsFrom, importCsv, importTable, build, model, score, fromDeal, prompt, view, shopOf, brandOf };
};
