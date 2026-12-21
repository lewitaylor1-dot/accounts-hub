// Monitors: which shop pages the VA should add to the price monitor, from watchlist.json in the oa-leads repo (read only, every 30 minutes with leads.json).
// One row per product and shop (key = asin|shop url). The VA's progress is kept here, in the hub: state, alert price set, Amazon price then, who, when, note.
'use strict';
module.exports = ({ db, now }) => {
  db.exec(`CREATE TABLE IF NOT EXISTS mon_items(user_id INTEGER NOT NULL, key TEXT NOT NULL, asin TEXT, title TEXT, retailer TEXT, url TEXT, page_price REAL, alert_price REAL, amazon_now REAL, file_status TEXT, in_file INTEGER DEFAULT 1, seen_at TEXT, PRIMARY KEY(user_id, key));
    CREATE TABLE IF NOT EXISTS mon_state(user_id INTEGER NOT NULL, key TEXT NOT NULL, state TEXT NOT NULL, alert_set REAL, amazon_at_add REAL, added_at TEXT, by_name TEXT, at TEXT, note TEXT, PRIMARY KEY(user_id, key));
    CREATE TABLE IF NOT EXISTS mon_log(id INTEGER PRIMARY KEY, user_id INTEGER, key TEXT, action TEXT, alert REAL, by_name TEXT, at TEXT, note TEXT);`);
  for (const q of ["ALTER TABLE mon_items ADD COLUMN src TEXT DEFAULT 'file'", 'ALTER TABLE mon_items ADD COLUMN why TEXT']) { try { db.exec(q); } catch (e) { } }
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
    syncOA(uid); return seen.size;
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
    const live = it.in_file && it.file_status === 'watching';
    if (!st || st.state === 'removed') return live ? 'add' : null; // never added (or removed) and gone/stopped: not on the list. Removed and back: to add again
    if (st.state === 'problem') return it.in_file ? 'problem' : null;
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
      if ((state === 'added' || state === 'change' || state === 'add') && it.alert_price != null && Math.abs((l.buy_cog ?? -1) - it.alert_price) >= 0.005) { db.prepare('UPDATE oa_leads SET buy_cog=? WHERE id=?').run(it.alert_price, l.id); if (state !== 'add') log(it.key, 'updated', it.alert_price, 'HubAIO target set to the alert price'); n++; }
      if ((state === 'added' || state === 'change') && st && Math.abs((st.alert_set ?? -1) - it.alert_price) >= 0.005) db.prepare("UPDATE mon_state SET state='added', alert_set=?, at=? WHERE user_id=? AND key=?").run(it.alert_price, t, uid, it.key);
      if (state === 'remove' && !l.paused) { db.prepare('UPDATE oa_leads SET paused=1 WHERE id=?').run(l.id); db.prepare("UPDATE mon_state SET state='removed', by_name=?, at=? WHERE user_id=? AND key=?").run('HubAIO (auto)', t, uid, it.key); log(it.key, 'removed', it.alert_price, 'HubAIO watch paused'); n++; }
    }
    return n;
  }
  // the VA saved a watch page in HubAIO: remember who, so the row says so
  function linked(uid, url, by) { const it = db.prepare('SELECT key FROM mon_items WHERE user_id=? AND url=? AND in_file=1').get(uid, String(url || '')); if (!it) return false; syncOA(uid); db.prepare("UPDATE mon_state SET by_name=? WHERE user_id=? AND key=? AND state='added'").run(txt(by, 40), uid, it.key); return true; }
  const onList = (uid, url) => !!db.prepare("SELECT 1 FROM mon_items WHERE user_id=? AND url=? AND in_file=1 AND file_status='watching'").get(uid, String(url || ''));
  function view(uid) {
    expireNear(uid); syncOA(uid);
    const R = rows(uid); const c = s => R.filter(r => s.includes(r.state)).length;
    let src = {}; try { src = db.prepare('SELECT wl_at, wl_error FROM deal_rules WHERE user_id=?').get(uid) || {}; } catch (e) { }
    return { rows: R, counts: { todo: c(['add', 'change', 'remove']), added: c(['added']), problem: c(['problem']) }, importedAt: src.wl_at || null, error: src.wl_error || null,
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
    else if (action === 'reopen') db.prepare('DELETE FROM mon_state WHERE user_id=? AND key=?').run(uid, key); // back to "To add"
    db.prepare('INSERT INTO mon_log(user_id,key,action,alert,by_name,at,note) VALUES(?,?,?,?,?,?,?)').run(uid, key, action, it.alert_price, who, t, note || null);
    return view(uid);
  }
  return { importFile, addNear, view, mark, syncOA, linked, onList, _stateOf: stateOf };
};
