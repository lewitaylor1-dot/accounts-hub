// Monitors: which shop pages the VA should add to the price monitor, from watchlist.json in the oa-leads repo (read only, every 30 minutes with leads.json).
// One row per product and shop (key = asin|shop url). The VA's progress is kept here, in the hub: state, alert price set, Amazon price then, who, when, note.
'use strict';
module.exports = ({ db, now, addWatch, gateOf }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS mon_items(user_id INTEGER NOT NULL, key TEXT NOT NULL, asin TEXT, title TEXT, retailer TEXT, url TEXT, page_price REAL, alert_price REAL, amazon_now REAL, file_status TEXT, in_file INTEGER DEFAULT 1, seen_at TEXT, PRIMARY KEY(user_id, key));
    CREATE TABLE IF NOT EXISTS mon_state(user_id INTEGER NOT NULL, key TEXT NOT NULL, state TEXT NOT NULL, alert_set REAL, amazon_at_add REAL, added_at TEXT, by_name TEXT, at TEXT, note TEXT, PRIMARY KEY(user_id, key));
    CREATE TABLE IF NOT EXISTS mon_log(id INTEGER PRIMARY KEY, user_id INTEGER, key TEXT, action TEXT, alert REAL, by_name TEXT, at TEXT, note TEXT);`);
  for (const q of ["ALTER TABLE mon_items ADD COLUMN src TEXT DEFAULT 'file'", 'ALTER TABLE mon_items ADD COLUMN why TEXT']) { try { db.exec(q); } catch (e) { } }
  // not monitored: gated for you (Amazon's answer, re-asked weekly) or the price would have to fall too far to hit the alert
  for (const q of ['ALTER TABLE mon_items ADD COLUMN skip TEXT', 'CREATE TABLE IF NOT EXISTS mon_gate(user_id INTEGER NOT NULL, asin TEXT NOT NULL, gated INTEGER, why TEXT, at TEXT, PRIMARY KEY(user_id, asin))',
    'CREATE TABLE IF NOT EXISTS mon_cfg(user_id INTEGER PRIMARY KEY, max_drop REAL DEFAULT 10, skip_gated INTEGER DEFAULT 1)']) { try { db.exec(q); } catch (e) { } }
  const cfg = uid => { const c = db.prepare('SELECT max_drop, skip_gated FROM mon_cfg WHERE user_id=?').get(uid) || {}; return { maxDrop: c.max_drop ?? 10, skipGated: c.skip_gated !== 0 }; };
  function setCfg(uid, b) { const c = cfg(uid); const md = b.maxDrop == null || b.maxDrop === '' ? c.maxDrop : Number(b.maxDrop); if (!(md >= 1 && md <= 60)) throw new Error('Max price drop should be 1–60%');
    const sg = b.skipGated == null ? c.skipGated : !!b.skipGated;
    db.prepare('INSERT INTO mon_cfg(user_id,max_drop,skip_gated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET max_drop=excluded.max_drop, skip_gated=excluded.skip_gated').run(uid, md, sg ? 1 : 0); tick(uid); return cfg(uid); }
  function applySkip(uid) { const c = cfg(uid); const G = new Map(db.prepare('SELECT asin, gated, why FROM mon_gate WHERE user_id=?').all(uid).map(g => [g.asin, g]));
    for (const it of db.prepare('SELECT key, asin, page_price, alert_price, skip FROM mon_items WHERE user_id=? AND in_file=1').all(uid)) {
      const g = G.get(it.asin); let k = null;
      if (c.skipGated && g && g.gated) k = 'Gated for you' + (g.why ? ': ' + g.why : '');
      else if (it.page_price > 0 && it.alert_price > 0 && it.alert_price < it.page_price * (1 - c.maxDrop / 100)) k = 'Needs a ' + Math.round((1 - it.alert_price / it.page_price) * 100) + '% price drop (your limit is ' + c.maxDrop + '%)';
      if ((k || null) !== (it.skip || null)) db.prepare('UPDATE mon_items SET skip=? WHERE user_id=? AND key=?').run(k, uid, it.key); } }
  // ask Amazon about ASINs not asked yet (or a week ago): a few per pass, so it never floods SP-API
  async function gatePass(uid, max = 20) { if (!gateOf) return 0; let n = 0; const old = new Date(Date.parse(now()) - 7 * 864e5).toISOString();
    for (const r of db.prepare("SELECT DISTINCT i.asin FROM mon_items i LEFT JOIN mon_gate g ON g.user_id=i.user_id AND g.asin=i.asin WHERE i.user_id=? AND i.in_file=1 AND i.asin IS NOT NULL AND (g.at IS NULL OR g.at < ?) LIMIT ?").all(uid, old, max)) {
      let x = null; try { x = await gateOf(uid, r.asin); } catch (e) { x = null; } if (!x || x.error) continue;
      db.prepare('INSERT INTO mon_gate(user_id,asin,gated,why,at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,asin) DO UPDATE SET gated=excluded.gated, why=excluded.why, at=excluded.at').run(uid, r.asin, x.gated ? 1 : 0, x.why || null, now()); n++; }
    if (n) tick(uid); return n; }
  const r2 = n => n == null || !isFinite(+n) ? null : Math.round(+n * 100) / 100;
  const cleanUrl = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch (e) { return null; } };
  const txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);

  // the file's items -> rows. Prices on the page exclude delivery, so the alert is the target cost less delivery per unit
  function importFile(uid, j) {
    const items = j && Array.isArray(j.items) ? j.items : []; const seen = new Set(); const t = now();
    const up = db.prepare(`INSERT INTO mon_items(user_id,key,asin,title,retailer,url,page_price,alert_price,amazon_now,file_status,in_file,seen_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?)
      ON CONFLICT(user_id,key) DO UPDATE SET asin=excluded.asin, title=excluded.title, retailer=excluded.retailer, url=excluded.url, page_price=excluded.page_price, alert_price=excluded.alert_price, amazon_now=excluded.amazon_now, file_status=excluded.file_status, in_file=1, seen_at=excluded.seen_at, src='file', why=NULL`); // the watchlist file wins over a hub near-miss for the same page
    for (const it of items.slice(0, 500)) {
      const asin = String(it && it.asin || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) continue;
      for (const s of (Array.isArray(it.shops) ? it.shops : []).slice(0, 10)) {
        const url = cleanUrl(s && s.url); if (!url) continue; const key = asin + '|' + url; if (seen.has(key)) continue; seen.add(key);
        const del = +s.delivery_per_unit || 0;
        up.run(uid, key, asin, txt(it.title, 200), txt(s.retailer, 60), url, s.cost_now != null ? r2(+s.cost_now - del) : null, it.target_cost != null ? r2(+it.target_cost - del) : null, r2(it.amazon_now), txt(it.status || 'watching', 20), t);
      }
    }
    const gone = db.prepare("SELECT key FROM mon_items WHERE user_id=? AND in_file=1 AND COALESCE(src,'file')='file'").all(uid).filter(r => !seen.has(r.key));
    for (const r of gone) db.prepare('UPDATE mon_items SET in_file=0 WHERE user_id=? AND key=?').run(uid, r.key);
    tick(uid); return seen.size;
  }

  // a row's state: from the VA's last action plus what the file says now
  // the hub's own near-misses: sells, but the shop price is a little high. Refreshed each time the hub sees the deal again; gone after 14 days unseen
  function addNear(uid, n) {
    const url = cleanUrl(n && n.url); const asin = String(n && n.asin || '').toUpperCase(); if (!url || !/^[A-Z0-9]{10}$/.test(asin) || !(n.alert > 0)) return false;
    const key = asin + '|' + url; const ex = db.prepare('SELECT src FROM mon_items WHERE user_id=? AND key=?').get(uid, key); if (ex && (ex.src || 'file') === 'file') return false; // already on the watchlist
    let host = ''; try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { }
    const why = (n.profit != null ? (n.profit < 0 ? 'losing £' + Math.abs(n.profit).toFixed(2) : '£' + Number(n.profit).toFixed(2) + ' profit') : '') + (n.roi != null ? ' at ' + Math.round(n.roi) + '% ROI' : '') + (n.drops != null ? ' · ' + n.drops + ' drops/mo' : '');
    db.prepare(`INSERT INTO mon_items(user_id,key,asin,title,retailer,url,page_price,alert_price,amazon_now,file_status,in_file,seen_at,src,why) VALUES(?,?,?,?,?,?,?,?,?,'watching',1,?,'hub',?)
      ON CONFLICT(user_id,key) DO UPDATE SET title=excluded.title, page_price=excluded.page_price, alert_price=excluded.alert_price, amazon_now=excluded.amazon_now, file_status='watching', in_file=1, seen_at=excluded.seen_at, why=excluded.why`)
      .run(uid, key, asin, txt(n.title, 200), txt(n.retailer && !/webhook|bot|overnight/i.test(n.retailer) ? n.retailer : host, 60), url, r2(n.price), r2(n.alert), r2(n.amazon), now(), txt(why, 120));
    return true;
  }
  function expireNear(uid) { db.prepare("UPDATE mon_items SET in_file=0 WHERE user_id=? AND src='hub' AND in_file=1 AND seen_at < ?").run(uid, new Date(Date.now() - 14 * 864e5).toISOString()); }
  function stateOf(it, st) {
    const live = it.in_file && it.file_status === 'watching' && !it.skip;
    if (!st || st.state === 'removed') return live ? 'add' : null; // never added (or removed) and gone/stopped: not on the list. Removed and back: to add again
    if (st.state === 'problem') return it.in_file && !it.skip ? 'problem' : null;
    // added
    if (!live) return 'remove';
    if (it.alert_price != null && st.alert_set != null && Math.abs(it.alert_price - st.alert_set) >= 0.01 - 1e-9) return 'change';
    return 'added';
  }
  function rows(uid) {
    const S = new Map(db.prepare('SELECT * FROM mon_state WHERE user_id=?').all(uid).map(r => [r.key, r]));
    const out = [];
    for (const it of db.prepare('SELECT * FROM mon_items WHERE user_id=?').all(uid)) {
      const st = S.get(it.key); const state = stateOf(it, st); if (!state) continue;
      out.push({ src: it.src || 'file', why: it.why || null, key: it.key, asin: it.asin, title: it.title, retailer: it.retailer, url: it.url, pagePrice: it.page_price, alertPrice: it.alert_price, amazonNow: it.amazon_now, state,
        alertSet: st ? st.alert_set : null, amazonAtAdd: st ? st.amazon_at_add : null, addedAt: st ? st.added_at : null, by: st ? st.by_name : null, at: st ? st.at : null, note: st ? st.note : null });
    }
    const ord = { add: 0, change: 1, remove: 2, problem: 3, added: 4 };
    return out.sort((a, b) => ord[a.state] - ord[b.state] || String(a.title).localeCompare(String(b.title)));
  }
  // HubAIO is the monitor: a watch page saved in HubAIO (a lead you didn't buy) is the same URL in oa_leads. Keep the two in step automatically:
  // saved in HubAIO -> Added; the alert price moves -> HubAIO's target follows; the watch ends -> the HubAIO watch is paused. Only leads you never bought are touched.
  function syncOA(uid) {
    let L; try { L = new Map(db.prepare('SELECT id, url, buy_cog, paused, unbought FROM oa_leads WHERE user_id=?').all(uid).map(l => [l.url, l])); } catch (e) { return 0; } // no OA table yet
    const S = new Map(db.prepare('SELECT * FROM mon_state WHERE user_id=?').all(uid).map(r => [r.key, r])); const t = now(); let n = 0;
    const log = (key, action, alert, note) => db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, key, action, alert, 'HubAIO (auto)', t, note || null);
    for (const it of db.prepare('SELECT * FROM mon_items WHERE user_id=?').all(uid)) {
      const l = L.get(it.url); if (!l || !l.unbought) continue; const st = S.get(it.key); const state = stateOf(it, st);
      if (state === 'add') { if (l.paused) db.prepare('UPDATE oa_leads SET paused=0 WHERE id=?').run(l.id); /* back on the watchlist: watch it again */ db.prepare('INSERT INTO mon_state(user_id,key,state,alert_set,amazon_at_add,added_at,by_name,at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET state=excluded.state, alert_set=excluded.alert_set, amazon_at_add=excluded.amazon_at_add, added_at=excluded.added_at, by_name=excluded.by_name, at=excluded.at, note=NULL').run(uid, it.key, 'added', it.alert_price, it.amazon_now, t, st && st.by_name && st.state === 'linking' ? st.by_name : 'HubAIO', t); log(it.key, 'added', it.alert_price, 'saved in HubAIO'); n++; }
      if ((state === 'added' || state === 'change' || state === 'add' || state === 'problem') && it.alert_price != null && Math.abs((l.buy_cog ?? -1) - it.alert_price) >= 0.005) { db.prepare('UPDATE oa_leads SET buy_cog=? WHERE id=?').run(it.alert_price, l.id); if (state !== 'add') log(it.key, 'updated', it.alert_price, 'HubAIO target set to the alert price'); n++; }
      if ((state === 'added' || state === 'change') && st && Math.abs((st.alert_set ?? -1) - it.alert_price) >= 0.005) db.prepare("UPDATE mon_state SET state='added', alert_set=?, at=? WHERE user_id=? AND key=?").run(it.alert_price, t, uid, it.key);
      if (it.skip && state === null && !l.paused) { db.prepare('UPDATE oa_leads SET paused=1 WHERE id=?').run(l.id); log(it.key, 'removed', it.alert_price, 'Not monitored: ' + it.skip); n++; continue; }
      if (state === 'remove' && !l.paused) { db.prepare('UPDATE oa_leads SET paused=1 WHERE id=?').run(l.id); db.prepare("UPDATE mon_state SET state='removed', by_name=?, at=? WHERE user_id=? AND key=?").run('HubAIO (auto)', t, uid, it.key); log(it.key, 'removed', it.alert_price, it.skip ? 'Not monitored: ' + it.skip : 'HubAIO watch paused'); n++; }
    }
    return n;
  }
  // AUTO: every item on the list becomes a HubAIO watch by itself (no one opens the page): the hub saves the watch page with the alert price as the target,
  // the Discount profile's portal runs then read price + stock with that shop's taught rules, and syncOA ticks it Added. Nothing is ever bought or put in a basket by this.
  function autoAdd(uid) {
    if (!addWatch) return 0; let L; try { L = new Set(db.prepare('SELECT url FROM oa_leads WHERE user_id=?').all(uid).map(l => l.url)); } catch (e) { L = new Set(); }
    const S = new Map(db.prepare('SELECT * FROM mon_state WHERE user_id=?').all(uid).map(r => [r.key, r])); let n = 0;
    for (const it of db.prepare("SELECT * FROM mon_items WHERE user_id=? AND in_file=1 AND file_status='watching'").all(uid)) {
      if (stateOf(it, S.get(it.key)) !== 'add' || L.has(it.url) || !(it.alert_price > 0) || !cleanUrl(it.url)) continue;
      let r; try { r = addWatch(uid, { url: it.url, title: it.title, retailer: it.retailer, asin: it.asin, target: it.alert_price, price: it.page_price, amzPrice: it.amazon_now, why: 'price', notes: 'From the Monitors list (added automatically)' }); } catch (e) { r = { ok: false, error: e.message }; }
      if (r && r.ok) { n++; db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, it.key, 'added', it.alert_price, 'Hub (auto)', now(), 'Watch saved in HubAIO automatically'); }
      else problem(uid, it.key, 'Couldn\'t add it automatically: ' + txt(r && r.error || 'unknown reason', 120));
    }
    if (n) syncOA(uid); return n;
  }
  // what HubAIO's last read says about the shop: a page it can't read yet needs that shop taught once (then every item there works)
  const TEACH = /teach this (retailer|shop)|no add to basket button found|stock not clear|didn'?t show \(no price or add to basket/i, ROBOT = /robot|captcha|are you human|access denied|blocked/i;
  const AUTO = 'Hub (auto)';
  function problem(uid, key, note) { db.prepare('INSERT INTO mon_state(user_id,key,state,by_name,at,note) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET state=excluded.state, by_name=excluded.by_name, at=excluded.at, note=excluded.note').run(uid, key, 'problem', AUTO, now(), note); db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, key, 'problem', null, AUTO, now(), note); }
  function autoCheck(uid) {
    let L; try { L = new Map(db.prepare('SELECT url, domain, retailer, reason, checked_at, price FROM oa_leads WHERE user_id=? AND unbought=1').all(uid).map(l => [l.url, l])); } catch (e) { return 0; }
    const S = new Map(db.prepare('SELECT * FROM mon_state WHERE user_id=?').all(uid).map(r => [r.key, r])); let n = 0;
    for (const it of db.prepare('SELECT * FROM mon_items WHERE user_id=? AND in_file=1').all(uid)) {
      const l = L.get(it.url); const st = S.get(it.key); if (!l || !l.checked_at || !st) continue; const shop = it.retailer || l.retailer || l.domain;
      const bad = TEACH.test(l.reason || '') ? 'HubAIO can\'t read ' + shop + ' yet. Press "Teach this shop", then pick the price, the Add to basket button and the stock message and press Save. One teach fixes every ' + shop + ' item.'
        : ROBOT.test(l.reason || '') ? shop + ' showed a robot check, so HubAIO left it. Open the page yourself once; if it keeps happening, tell Lewis.' : null;
      if (st.state === 'added' && bad && l.checked_at > (st.at || '')) { problem(uid, it.key, bad); n++; } // only a read made after it was (re)added counts
      else if (st.state === 'problem' && st.by_name === AUTO && !bad && l.checked_at > st.at && /HubAIO can't read|robot check/.test(st.note || '')) { // read fine since: back to Added by itself
        db.prepare("UPDATE mon_state SET state='added', alert_set=COALESCE(alert_set, ?), added_at=COALESCE(added_at, ?), by_name=?, at=?, note=NULL WHERE user_id=? AND key=?").run(it.alert_price, now(), AUTO, now(), uid, it.key);
        db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, it.key, 'reopen', it.alert_price, AUTO, now(), 'Read fine now: back to Added'); n++; }
    }
    return n;
  }
  // a shop was just taught (on any one of its pages): every item at that shop waiting on teaching goes back to Added now, and is re-read with the new settings
  function taught(uid, domain) { let n = 0; const strip = h => String(h || '').replace(/^www\./, '').toLowerCase(); const d = strip(domain);
    for (const r of db.prepare("SELECT s.key, i.url FROM mon_state s JOIN mon_items i ON i.user_id=s.user_id AND i.key=s.key WHERE s.user_id=? AND s.state='problem' AND s.by_name=? AND s.note LIKE '%Teach this shop%'").all(uid, AUTO)) {
      let h = ''; try { h = strip(new URL(r.url).hostname); } catch (e) { } if (h !== d) continue;
      db.prepare("UPDATE mon_state SET state='added', by_name=?, at=?, note=NULL WHERE user_id=? AND key=?").run(AUTO, now(), uid, r.key);
      db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, r.key, 'reopen', null, AUTO, now(), 'Shop taught: re-checking with the new settings'); n++; }
    return n; }
  function tick(uid) { try { applySkip(uid); } catch (e) { } let a = 0, b = 0; try { a = autoAdd(uid); } catch (e) { } try { syncOA(uid); } catch (e) { } try { b = autoCheck(uid); } catch (e) { } return { added: a, changed: b }; }
  // the VA saved a watch page in HubAIO: remember who, so the row says so
  function linked(uid, url, by) { const it = db.prepare('SELECT key FROM mon_items WHERE user_id=? AND url=? AND in_file=1').get(uid, String(url || '')); if (!it) return false; syncOA(uid); db.prepare("UPDATE mon_state SET by_name=? WHERE user_id=? AND key=? AND state='added'").run(txt(by, 40), uid, it.key); return true; }
  const onList = (uid, url) => !!db.prepare("SELECT 1 FROM mon_items WHERE user_id=? AND url=? AND in_file=1 AND file_status='watching'").get(uid, String(url || ''));
  function view(uid) {
    expireNear(uid); tick(uid);
    const R = rows(uid); const c = s => R.filter(r => s.includes(r.state)).length;
    let src = {}; try { src = db.prepare('SELECT wl_at, wl_error FROM deal_rules WHERE user_id=?').get(uid) || {}; } catch (e) { }
    const skipped = db.prepare('SELECT key, asin, title, retailer, url, page_price AS pagePrice, alert_price AS alertPrice, skip FROM mon_items WHERE user_id=? AND in_file=1 AND skip IS NOT NULL ORDER BY skip, title').all(uid);
    return { rows: R, skipped, cfg: cfg(uid), counts: { todo: c(['add', 'change', 'remove']), added: c(['added']), problem: c(['problem']), skipped: skipped.length }, importedAt: src.wl_at || null, error: src.wl_error || null,
      log: db.prepare('SELECT key, action, alert, by_name AS by, at, note FROM mon_log WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid) };
  }
  // the VA (or Lewis) ticks a row
  const ACT = { added: ['add'], updated: ['change'], removed: ['remove'], problem: ['add', 'change', 'remove', 'added'], reopen: ['problem'] };
  function mark(uid, b, by) {
    const key = String(b && b.key || ''); const action = String(b && b.action || ''); if (!ACT[action]) throw new Error('Unknown action');
    const it = db.prepare('SELECT * FROM mon_items WHERE user_id=? AND key=?').get(uid, key); if (!it) throw new Error('Not on the list any more: refresh');
    const st = db.prepare('SELECT * FROM mon_state WHERE user_id=? AND key=?').get(uid, key); const cur = stateOf(it, st);
    if (!ACT[action].includes(cur)) throw new Error('This item is now "' + cur + '": refresh the page');
    const note = txt(b.note, 300).trim(); if (action === 'problem' && !note) throw new Error('Say what the problem is');
    const t = now(); const who = txt(by, 40);
    if (action === 'added') db.prepare('INSERT INTO mon_state(user_id,key,state,alert_set,amazon_at_add,added_at,by_name,at,note) VALUES(?,?,?,?,?,?,?,?,NULL) ON CONFLICT(user_id,key) DO UPDATE SET state=excluded.state, alert_set=excluded.alert_set, amazon_at_add=excluded.amazon_at_add, added_at=excluded.added_at, by_name=excluded.by_name, at=excluded.at, note=NULL').run(uid, key, 'added', it.alert_price, it.amazon_now, t, who, t);
    else if (action === 'updated') db.prepare("UPDATE mon_state SET state='added', alert_set=?, by_name=?, at=? WHERE user_id=? AND key=?").run(it.alert_price, who, t, uid, key);
    else if (action === 'removed') db.prepare("UPDATE mon_state SET state='removed', by_name=?, at=? WHERE user_id=? AND key=?").run(who, t, uid, key);
    else if (action === 'problem') db.prepare('INSERT INTO mon_state(user_id,key,state,by_name,at,note) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET state=excluded.state, by_name=excluded.by_name, at=excluded.at, note=excluded.note').run(uid, key, 'problem', who, t, note);
    else if (action === 'reopen') { db.prepare('DELETE FROM mon_state WHERE user_id=? AND key=?').run(uid, key); try { tick(uid); } catch (e) { } } // fixed: its HubAIO watch is (re)saved, so it goes straight back to Added
    db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, key, action, it.alert_price, who, t, note || null);
    return view(uid);
  }
  return { importFile, addNear, view, mark, syncOA, linked, onList, tick, taught, gatePass, setCfg, cfg, autoAdd, autoCheck, _stateOf: stateOf };
};
