// Monitors: watchlist.json import (the hub's 30-minute GitHub read), states, VA ticks, HubAIO auto-sync
const { DatabaseSync } = require('node:sqlite'); const fs = require('fs');
const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1)');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let WL = JSON.parse(fs.readFileSync('/home/claude/oa-leads/watchlist.json', 'utf8')); let wsha = 'w1';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64');
global.fetch = async (u, o) => { u = String(u);
  if (u.endsWith('/contents/leads.json')) return { ok: true, status: 200, json: async () => ({ sha: 'l1', content: b64({ leads: [] }) }) };
  if (u.endsWith('/contents/watchlist.json')) return { ok: true, status: 200, json: async () => ({ sha: wsha, content: b64(WL) }) };
  if (u.endsWith('/contents/owned.json') && o && o.method === 'PUT') return { ok: true, status: 200, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({}), text: async () => '', headers: { get: () => null } }; };
const now = () => new Date().toISOString();
const MON = require('/home/claude/amazon-hub/monitors.js')({ db, now });
MON.setCfg(1, { maxDrop: 60 }); // these tests are about the list, not the drop limit
const D = require('/home/claude/amazon-hub/deals.js')({ db, now, sp: () => ({}), discordPost: async () => ({ ok: true }), onWatchlist: (u, j) => MON.importFile(u, j) });
D.rules(1); db.exec("UPDATE deal_rules SET gh_repo='lewitaylor1-dot/oa-leads', gh_token='test-token-not-real', owned_day='" + new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()) + "' WHERE user_id=1");
const byAsin = (v, a) => v.rows.filter(r => r.asin === a);
(async () => {
  await D.ghTick(); let v = MON.view(1);
  // 1. nine items, To add, alert prices = target_cost - delivery
  const want = WL.items.flatMap(i => i.shops.map(s => ({ asin: i.asin, alert: Math.round((i.target_cost - (s.delivery_per_unit || 0)) * 100) / 100, price: Math.round((s.cost_now - (s.delivery_per_unit || 0)) * 100) / 100 })));
  chk(v.rows.length === 9 && v.counts.todo === 9 && v.rows.every(r => r.state === 'add'), 'nine rows, all To add (' + v.rows.length + ')');
  chk(want.every(w => { const r = byAsin(v, w.asin)[0]; return r && r.alertPrice === w.alert && r.pagePrice === w.price; }), 'alert and page prices match watchlist.json');
  chk(byAsin(v, 'B094QZTVFF')[0].alertPrice === 56.92 && byAsin(v, 'B008S1IOSS')[0].alertPrice === 6.6, 'e.g. Seagate 1TB alert £56.92, Logitech H540 £6.60');
  chk(v.importedAt && !v.error, 'import time recorded, no error');
  // 2. mark added: survives a refresh and the next imports
  const k = byAsin(v, 'B008S1IOCY')[0].key;
  MON.mark(1, { key: k, action: 'added' }, 'jasmin'); v = MON.view(1); let r = v.rows.find(x => x.key === k);
  chk(r.state === 'added' && r.alertSet === 9.35 && r.amazonAtAdd === 17.95 && r.by === 'jasmin' && r.addedAt, 'marked added: alert set, Amazon price then, who and when saved');
  await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'added', 'still added after the next 30-minute read (same file)');
  wsha = 'w2'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'added', 'still added after a new commit of the same items');
  const MON2 = require('/home/claude/amazon-hub/monitors.js')({ db, now }); chk(MON2.view(1).rows.find(x => x.key === k).state === 'added', 'still added after a hub restart (stored in the hub\'s database)');
  // 3. target_cost changes -> Change price; Mark as updated clears it
  WL.items.find(i => i.asin === 'B008S1IOCY').target_cost = 9.10; wsha = 'w3'; await D.ghTick(); r = MON.view(1).rows.find(x => x.key === k);
  chk(r.state === 'change' && r.alertSet === 9.35 && r.alertPrice === 9.1, 'target_cost moved: Change price, old £9.35 and new £9.10');
  WL.items.find(i => i.asin === 'B008S1IOCY').target_cost = 9.105; wsha = 'w3b'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'change', 'still Change price');
  MON.mark(1, { key: k, action: 'updated' }, 'jasmin'); r = MON.view(1).rows.find(x => x.key === k); chk(r.state === 'added' && Math.abs(r.alertSet - r.alertPrice) < 0.005, 'Mark as updated: back to Added with the new alert');
  WL.items.find(i => i.asin === 'B008S1IOCY').target_cost = r.alertPrice + 0.004; wsha = 'w3c'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'added', 'a move under 1p is not a change');
  try { MON.mark(1, { key: k, action: 'updated' }, 'jasmin'); chk(false, 'wrong action refused'); } catch (e) { chk(/refresh/.test(e.message), 'an action that no longer fits is refused: ' + e.message); }
  // 4. status not watching -> To remove -> Removed -> back -> To add
  WL.items.find(i => i.asin === 'B008S1IOCY').status = 'stopped'; wsha = 'w4'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'remove', 'status not watching: To remove');
  MON.mark(1, { key: k, action: 'removed' }, 'jasmin'); chk(!MON.view(1).rows.find(x => x.key === k), 'Removed: off the lists');
  WL.items.find(i => i.asin === 'B008S1IOCY').status = 'watching'; wsha = 'w5'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k).state === 'add', 'removed item back in the file: To add again');
  // gone from the file
  const k2 = byAsin(MON.view(1), 'B094QZLJQ6')[0].key; MON.mark(1, { key: k2, action: 'added' }, 'jasmin');
  const gone = WL.items.find(i => i.asin === 'B094QZLJQ6'); const neverAdded = WL.items.find(i => i.asin === 'B003K1FXTO');
  WL.items = WL.items.filter(i => i !== gone && i !== neverAdded); wsha = 'w6'; await D.ghTick(); v = MON.view(1);
  chk(v.rows.find(x => x.key === k2).state === 'remove', 'added item gone from the file: To remove');
  chk(!byAsin(v, 'B003K1FXTO').length, 'item gone before it was added: dropped from the list');
  // problem: note required; owner can reopen
  const k3 = byAsin(v, 'B01BGBJ8Y0')[0].key;
  try { MON.mark(1, { key: k3, action: 'problem', note: '  ' }, 'jasmin'); chk(false, 'problem without note refused'); } catch (e) { chk(/problem/i.test(e.message), 'Problem needs a note'); }
  MON.mark(1, { key: k3, action: 'problem', note: 'Shop blocks the monitor' }, 'jasmin'); v = MON.view(1); r = v.rows.find(x => x.key === k3);
  chk(r.state === 'problem' && r.note === 'Shop blocks the monitor' && v.counts.problem === 1, 'Problem saved with its note');
  MON.mark(1, { key: k3, action: 'reopen' }, 'Lewis'); chk(MON.view(1).rows.find(x => x.key === k3).state === 'add', 'reopened: To add');
  chk(MON.view(1).log.some(l => l.by === 'jasmin' && l.action === 'problem'), 'history: who did what');
  // HubAIO as the monitor: a saved watch page ticks itself, follows the alert price, is paused when the watch ends
  db.exec("CREATE TABLE IF NOT EXISTS oa_leads(id INTEGER PRIMARY KEY, user_id INTEGER, url TEXT, buy_cog REAL, paused INTEGER DEFAULT 0, unbought INTEGER DEFAULT 0)");
  const it4 = WL.items.find(i => i.asin === 'B0C9JRN5T4'); const k4 = 'B0C9JRN5T4|' + it4.shops[0].url;
  db.prepare('INSERT INTO oa_leads(user_id,url,buy_cog,unbought) VALUES(1,?,?,1)').run(it4.shops[0].url, 13.0);
  MON.linked(1, it4.shops[0].url, 'jasmin'); r = MON.view(1).rows.find(x => x.key === k4);
  chk(r.state === 'added' && r.by === 'jasmin', 'saved in HubAIO: Added automatically, by the VA');
  chk(db.prepare('SELECT buy_cog FROM oa_leads WHERE url=?').get(it4.shops[0].url).buy_cog === 13.24, 'HubAIO target set to the alert price (13.24)');
  it4.target_cost = 12.5; wsha = 'w7'; await D.ghTick(); r = MON.view(1).rows.find(x => x.key === k4);
  chk(r.state === 'added' && db.prepare('SELECT buy_cog FROM oa_leads WHERE url=?').get(it4.shops[0].url).buy_cog === 12.5, 'alert price moved: HubAIO target follows, no manual Change price');
  it4.status = 'stopped'; wsha = 'w8'; await D.ghTick(); chk(!MON.view(1).rows.find(x => x.key === k4) && db.prepare('SELECT paused FROM oa_leads WHERE url=?').get(it4.shops[0].url).paused === 1, 'watch ended: HubAIO watch paused, row removed');
  it4.status = 'watching'; wsha = 'w9'; await D.ghTick(); chk(MON.view(1).rows.find(x => x.key === k4).state === 'added' && db.prepare('SELECT paused FROM oa_leads WHERE url=?').get(it4.shops[0].url).paused === 0, 'back on the watchlist: HubAIO watch resumed');
  db.prepare('INSERT INTO oa_leads(user_id,url,buy_cog,unbought) VALUES(1,?,?,0)').run('https://bought.example/x', 5);
  chk(MON.onList(1, it4.shops[0].url) && !MON.onList(1, 'https://www.ryman.co.uk/not-on-list'), 'only list pages count as on the list');
  console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
})();
