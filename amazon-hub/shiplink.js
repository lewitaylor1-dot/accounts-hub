// Ties each finalised Prep run to the FBA shipment(s) its units went to, SKU by SKU, so STK gets the right cost on the
// right batch. It never guesses: a SKU is linked only when exactly one shipment can be it. When two or more could be
// (similar orders, same quantities), the hub asks you to pick on the STK COG page.
//
// What counts as "can be it":
//  - the shipment contains that SKU, with units not already linked to another run
//  - it is dated on or after the run's earliest order date (shipment date: from its Send to Amazon name, STK, or when
//    the hub first saw it), and it isn't cancelled or deleted
//  - for a run with several SKUs, the shipments that share several of the run's SKUs come first (a run's units usually
//    go out together); a shipment that shares more of another unfinished run's SKUs is that run's, not this one's
// A SKU split across shipments is linked only when those shipments add up to exactly the run's quantity.
'use strict';

module.exports = function makeShipLink({ db, now }) {
  db.exec(`CREATE TABLE IF NOT EXISTS sp_inbound(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id TEXT NOT NULL, name TEXT, status TEXT, fc TEXT, name_day TEXT, stk_day TEXT, first_seen TEXT NOT NULL, items_at TEXT, PRIMARY KEY(user_id, shipment_id));
CREATE TABLE IF NOT EXISTS sp_inbound_items(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id TEXT NOT NULL, sku TEXT NOT NULL, fnsku TEXT, shipped INTEGER, received INTEGER, PRIMARY KEY(user_id, shipment_id, sku));
CREATE TABLE IF NOT EXISTS cog_runs(user_id INTEGER NOT NULL, sku TEXT NOT NULL, run_at TEXT NOT NULL, asin TEXT, qty INTEGER, cost REAL, day TEXT, title TEXT, PRIMARY KEY(user_id, sku, run_at));`);
  db.exec(`CREATE TABLE IF NOT EXISTS cog_links(user_id INTEGER NOT NULL, sku TEXT NOT NULL, run_at TEXT NOT NULL, shipment_id TEXT NOT NULL, qty INTEGER NOT NULL, how TEXT, at TEXT NOT NULL, PRIMARY KEY(user_id, sku, run_at, shipment_id));`);
  const DEAD = /CANCELLED|DELETED|ERROR/;
  const up = s => String(s || '').toUpperCase();

  function load(uid) {
    const runs = new Map(); // run_at -> { runAt, skus: Map(SKU -> { sku, qty, cost, day }) , day }
    for (const r of db.prepare('SELECT * FROM cog_runs WHERE user_id=? AND run_at>? ORDER BY run_at').all(uid, new Date(Date.now() - 200 * 864e5).toISOString())) {
      const g = runs.get(r.run_at) || { runAt: r.run_at, skus: new Map(), day: null }; runs.set(r.run_at, g);
      g.skus.set(up(r.sku), { sku: r.sku, qty: r.qty || 0, cost: r.cost, day: r.day, title: r.title || '' });
      if (r.day && (!g.day || r.day < g.day)) g.day = r.day;
    }
    const ships = new Map(); // id -> { id, name, status, day, items: Map(SKU -> qty) }
    for (const s of db.prepare('SELECT * FROM sp_inbound WHERE user_id=?').all(uid)) ships.set(s.shipment_id, { id: s.shipment_id, name: s.name || '', status: s.status || '', day: s.name_day || s.stk_day || String(s.first_seen || '').slice(0, 10), items: new Map() });
    for (const it of db.prepare('SELECT * FROM sp_inbound_items WHERE user_id=?').all(uid)) { const s = ships.get(it.shipment_id); if (s) s.items.set(up(it.sku), Math.max(+it.shipped || 0, +it.received || 0)); }
    const links = db.prepare('SELECT * FROM cog_links WHERE user_id=?').all(uid);
    return { runs, ships, links };
  }

  // remaining units of a SKU in a shipment, and how many of a run's SKU are still to be linked
  function state(D) {
    const used = new Map(); const done = new Map();
    for (const l of D.links) { const k = l.shipment_id + '|' + up(l.sku); used.set(k, (used.get(k) || 0) + l.qty); const r = l.run_at + '|' + up(l.sku); done.set(r, (done.get(r) || 0) + l.qty); }
    const cap = (shipId, sku) => { const s = D.ships.get(shipId); return s ? Math.max(0, (s.items.get(sku) || 0) - (used.get(shipId + '|' + sku) || 0)) : 0; };
    const need = (run, sku) => Math.max(0, (run.skus.get(sku).qty || 0) - (done.get(run.runAt + '|' + sku) || 0));
    return { cap, need };
  }

  // the shipments that could hold this run's units of this SKU
  function candidates(D, S, run, sku) {
    const out = [];
    for (const s of D.ships.values()) {
      if (DEAD.test(s.status) || !s.items.has(sku) || S.cap(s.id, sku) <= 0) continue;
      if (run.day && s.day && s.day < run.day) continue; // can't go out before it was bought
      out.push(s);
    }
    return out;
  }
  const whole = (run, s) => { let n = 0; for (const k of run.skus.keys()) if (s.items.has(k)) n++; return n; }; // how many of the run's SKUs the shipment holds
  const overlap = (D, S, run, s) => { let n = 0; for (const k of run.skus.keys()) if (s.items.has(k) && S.need(run, k) > 0 && S.cap(s.id, k) > 0) n++; return n; };

  // link what can be linked for certain; returns { linked, choices: [{ runAt, sku, need, options:[{id,name,day,cap}] }] }
  function link(uid) {
    const D = load(uid); let linked = 0; const choices = [];
    const ins = db.prepare("INSERT INTO cog_links(user_id,sku,run_at,shipment_id,qty,how,at) VALUES(?,?,?,?,?,'auto',?) ON CONFLICT(user_id,sku,run_at,shipment_id) DO NOTHING");
    const runs = [...D.runs.values()];
    for (let pass = 0; pass < 3; pass++) { // a link can settle another (it uses up a shipment's units), so go round again
      let changed = false; choices.length = 0;
      for (const run of runs) {
        const S = state(D);
        for (const [sku, row] of run.skus) {
          const need = S.need(run, sku); if (!need) continue;
          const all = candidates(D, S, run, sku); if (!all.length) continue; // not shipped yet
          // only shipments created on or after the day you finalised the run are linked automatically (that's when its
          // units go out). Anything older, e.g. a run finalised after the stock had already been sent, is yours to pick.
          const runDay = String(run.runAt).slice(0, 10);
          let cands = all.filter(s => s.day && s.day >= runDay);
          if (!cands.length) { choices.push({ runAt: run.runAt, sku: row.sku, need, options: all.map(s => ({ id: s.id, name: s.name, day: s.day, status: s.status, cap: S.cap(s.id, sku) })) }); continue; }
          if (run.skus.size > 1) { // the run's own shipments first: those sharing several of its SKUs
            const best = Math.max(...cands.map(s => overlap(D, S, run, s)));
            if (best >= 2) cands = cands.filter(s => overlap(D, S, run, s) === best || overlap(D, S, run, s) >= 2);
          }
          // other unfinished runs that could also have units of this SKU in a shipment. They only compete for it when the
          // shipment hasn't enough of the SKU for all of them (e.g. 12 in the box = 6 from each of two runs: no contest)
          const rivals = s => runs.filter(o => o !== run && o.skus.has(sku) && S.need(o, sku) > 0 && (!o.day || !s.day || s.day >= o.day));
          const short = (s, os) => S.cap(s.id, sku) < need + os.reduce((n, o) => n + S.need(o, sku), 0);
          // a shipment that clearly belongs to a competing run (it shares more of that run's SKUs) is not this one's
          cands = cands.filter(s => { const os = rivals(s); const mine = whole(run, s); return !(short(s, os) && os.some(o => whole(o, s) > mine)); });
          // a competing run with equal evidence: a real tie, so ask
          const contested = s => { const os = rivals(s); return short(s, os) && os.some(o => whole(o, s) >= whole(run, s)); };
          let pick = null;
          if (cands.length === 1 && !contested(cands[0])) pick = [[cands[0], Math.min(need, S.cap(cands[0].id, sku))]];
          else if (cands.length > 1 && cands.reduce((n, s) => n + S.cap(s.id, sku), 0) === need && !cands.some(contested) && run.skus.size > 1 && cands.every(s => overlap(D, S, run, s) >= 2)) pick = cands.map(s => [s, S.cap(s.id, sku)]); // one run split by Amazon across warehouses
          if (pick) { for (const [s, q] of pick) { if (q > 0) { ins.run(uid, row.sku, run.runAt, s.id, q, now()); D.links.push({ user_id: uid, sku: row.sku, run_at: run.runAt, shipment_id: s.id, qty: q }); linked++; changed = true; } } }
          else choices.push({ runAt: run.runAt, sku: row.sku, need, options: all.map(s => ({ id: s.id, name: s.name, day: s.day, status: s.status, cap: S.cap(s.id, sku) })) });
        }
      }
      if (!changed) break;
    }
    return { linked, choices };
  }

  // you pick (or type) the shipment: link that run's SKU to it
  function choose(uid, b) {
    const runAt = String(b.runAt || ''), sku = String(b.sku || '').trim(), ship = String(b.shipment || '').trim().toUpperCase();
    if (!/^FBA[A-Z0-9]{6,20}$/.test(ship)) throw new Error('That doesn\'t look like an FBA shipment ID (FBA15…)');
    const run = db.prepare('SELECT * FROM cog_runs WHERE user_id=? AND run_at=? AND sku=?').get(uid, runAt, sku); if (!run) throw new Error('Prep run not found');
    const done = db.prepare('SELECT COALESCE(SUM(qty),0) n FROM cog_links WHERE user_id=? AND run_at=? AND sku=?').get(uid, runAt, sku).n;
    const left = Math.max(0, (run.qty || 0) - done); if (!left) throw new Error('All ' + run.qty + ' of this SKU are already linked');
    let qty = Math.trunc(+b.qty) || left; qty = Math.min(qty, left);
    const inShip = db.prepare('SELECT shipped, received FROM sp_inbound_items WHERE user_id=? AND shipment_id=? AND sku=?').get(uid, ship, sku);
    if (inShip) { const usedQ = db.prepare('SELECT COALESCE(SUM(qty),0) n FROM cog_links WHERE user_id=? AND shipment_id=? AND sku=?').get(uid, ship, sku).n; const cap = Math.max(+inShip.shipped || 0, +inShip.received || 0) - usedQ; if (cap <= 0) throw new Error('Every unit of this SKU in ' + ship + ' is already linked to a run'); qty = Math.min(qty, cap); }
    db.prepare("INSERT INTO cog_links(user_id,sku,run_at,shipment_id,qty,how,at) VALUES(?,?,?,?,?,'you',?) ON CONFLICT(user_id,sku,run_at,shipment_id) DO UPDATE SET qty=qty+excluded.qty, how='you', at=excluded.at").run(uid, sku, runAt, ship, qty, now());
    link(uid); // your pick may settle others
    return { ok: true, linked: qty };
  }
  function unlink(uid, b) { const n = db.prepare('DELETE FROM cog_links WHERE user_id=? AND run_at=? AND sku=? AND shipment_id=?').run(uid, String(b.runAt || ''), String(b.sku || ''), String(b.shipment || '')).changes; return { ok: true, removed: Number(n) }; }

  // for the STK COG page: every run, SKU by SKU, with its links and anything waiting for you to pick
  function view(uid) {
    const { choices } = link(uid);
    const D = load(uid); const S = state(D);
    const costs = new Map(); for (const r of db.prepare('SELECT sku, cost FROM cog_runs WHERE user_id=? AND cost IS NOT NULL').all(uid)) { const k = up(r.sku); (costs.get(k) || costs.set(k, new Set()).get(k)).add((Math.round(r.cost * 100) / 100).toFixed(2)); }
    const oneCost = k => (costs.get(k) || new Set()).size <= 1; // every run of this SKU cost the same: STK fills it without a link, so nothing to pick
    const ch = new Map(choices.filter(c => !oneCost(up(c.sku))).map(c => [c.runAt + '|' + up(c.sku), c.options]));
    const byRun = [...D.runs.values()].sort((a, b) => b.runAt.localeCompare(a.runAt)).map(run => ({ runAt: run.runAt, day: run.day,
      skus: [...run.skus.entries()].map(([k, r]) => ({ sku: r.sku, title: r.title, qty: r.qty, cost: r.cost, need: S.need(run, k),
        links: D.links.filter(l => l.run_at === run.runAt && up(l.sku) === k).map(l => { const s = D.ships.get(l.shipment_id) || {}; return { shipment: l.shipment_id, qty: l.qty, how: l.how || 'auto', name: s.name || '', status: s.status || '', day: s.day || null }; }),
        oneCost: oneCost(k), choose: ch.get(run.runAt + '|' + k) || null })) }));
    return { runs: byRun, waiting: ch.size };
  }

  // what STK fill uses: SKU|SHIPMENT -> [{ qty, cost }]
  function fillMap(uid) {
    const cost = new Map(db.prepare('SELECT sku, run_at, cost, day FROM cog_runs WHERE user_id=?').all(uid).map(r => [r.run_at + '|' + up(r.sku), r]));
    const m = new Map();
    for (const l of db.prepare('SELECT * FROM cog_links WHERE user_id=?').all(uid)) { const r = cost.get(l.run_at + '|' + up(l.sku)); if (!r || r.cost == null) continue; const k = up(l.sku) + '|' + up(l.shipment_id); (m.get(k) || m.set(k, []).get(k)).push({ qty: l.qty, cost: r.cost, day: r.day, runAt: l.run_at }); }
    const runSkus = new Set(db.prepare('SELECT DISTINCT sku FROM cog_runs WHERE user_id=?').all(uid).map(r => up(r.sku)));
    const runs = new Map(); // SKU -> every Prep run it went through, with that run's cost: for the one-cost rule and the by-date rule
    for (const r of db.prepare('SELECT sku, run_at, cost, qty, day FROM cog_runs WHERE user_id=? AND cost IS NOT NULL ORDER BY run_at').all(uid)) { const k = up(r.sku); (runs.get(k) || runs.set(k, []).get(k)).push({ runAt: r.run_at, cost: r.cost, qty: r.qty, day: r.day }); }
    const shipDays = new Map(); try { for (const r of db.prepare('SELECT shipment_id, name_day, stk_day, first_seen FROM sp_inbound WHERE user_id=?').all(uid)) shipDays.set(up(r.shipment_id), r.stk_day || r.name_day || String(r.first_seen || '').slice(0, 10) || null); } catch (e) { }
    return { links: m, runSkus, runs, shipDays };
  }
  // STK knows each shipment's date: keep it, it helps the next link
  function stkDays(uid, pairs) { const st = db.prepare('UPDATE sp_inbound SET stk_day=? WHERE user_id=? AND shipment_id=? AND stk_day IS NULL'); for (const [id, day] of pairs) if (id && day) st.run(day, uid, id); }

  // STK's own rows describe each shipment's contents too: use them for shipments the Amazon sync hasn't read (e.g. before
  // the API role is set up). Amazon's own item list wins whenever the hub has it.
  function ingestStk(uid, rows) {
    const byShip = new Map(); for (const r of rows) { const s = byShip.get(r.ship) || { day: r.day, items: new Map() }; byShip.set(r.ship, s); s.items.set(r.sku, (s.items.get(r.sku) || 0) + r.qty); if (r.day && (!s.day || r.day < s.day)) s.day = r.day; }
    const t = now(); let n = 0;
    for (const [id, s] of byShip) {
      const cur = db.prepare('SELECT items_at, stk_day FROM sp_inbound WHERE user_id=? AND shipment_id=?').get(uid, id);
      if (!cur) db.prepare("INSERT INTO sp_inbound(user_id,shipment_id,name,status,stk_day,first_seen) VALUES(?,?,?,?,?,?)").run(uid, id, '', 'FROM_STK', s.day, t);
      else if (!cur.stk_day && s.day) db.prepare('UPDATE sp_inbound SET stk_day=? WHERE user_id=? AND shipment_id=?').run(s.day, uid, id);
      if (cur && cur.items_at) continue; // Amazon's list already in
      const ins = db.prepare('INSERT INTO sp_inbound_items(user_id,shipment_id,sku,fnsku,shipped,received) VALUES(?,?,?,NULL,?,NULL) ON CONFLICT(user_id,shipment_id,sku) DO UPDATE SET shipped=excluded.shipped');
      for (const [sku, q] of s.items) { ins.run(uid, id, sku, q); n++; }
    }
    return n;
  }
  return { link, choose, unlink, view, fillMap, stkDays, ingestStk };
};
