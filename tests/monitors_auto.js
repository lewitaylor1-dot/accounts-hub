// Monitors list -> HubAIO watches by themselves (no one opens the page), shop needing teaching -> Problem, read fine later -> Added again
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT PRIMARY KEY, discord_url TEXT, sheet_secret TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); INSERT INTO settings(user_id) VALUES(1)');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let T = Date.parse('2026-12-23T10:00:00Z'); const now = () => new Date(T).toISOString();
const meta = {}; const retailerOf = u => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return { domain: h, name: h.split('.')[0] }; } catch (e) { return null; } };
const OA = require('/home/claude/amazon-hub/oa.js')({ db, now, metaGet: k => meta[k], metaSet: (k, v) => { meta[k] = v; }, discordPost: async () => ({ ok: true }), retailerOf });
const MON = require('/home/claude/amazon-hub/monitors.js')({ db, now, addWatch: (u, b) => OA.captureLead(u, b) });
const WL = { items: [
  { asin: 'B000000001', title: 'Thing One 500ml', target_cost: 10, shops: [{ retailer: 'Ryman', url: 'https://www.ryman.co.uk/thing-one', cost_now: 12.5, delivery_per_unit: 0, status: 'watching' }] },
  { asin: 'B000000002', title: 'Thing Two', target_cost: 20, shops: [{ retailer: 'Toolstation', url: 'https://www.toolstation.com/thing-two', cost_now: 24, delivery_per_unit: 2, status: 'watching' }] },
  { asin: 'B000000003', title: 'Thing Three', target_cost: 5, status: 'stopped', shops: [{ retailer: 'Ryman', url: 'https://www.ryman.co.uk/thing-three', cost_now: 6, delivery_per_unit: 0 }] }] };
MON.setCfg(1, { maxDrop: 60 }); // these tests are about adding, not the drop limit
MON.importFile(1, WL);
let v = MON.view(1); const L = () => db.prepare('SELECT * FROM oa_leads WHERE user_id=1 ORDER BY url').all();
chk(L().length === 2, 'two watching items saved as HubAIO watches, the stopped one not (' + L().length + ')');
chk(v.rows.filter(r => r.state === 'added').length === 2 && v.counts.todo === 0, 'both show Added, nothing left To add');
const two = L().find(l => /thing-two/.test(l.url)); chk(two.buy_cog === 18 && two.unbought === 1 && two.paused === 0, 'target = alert price (£20 − £2 delivery = £18), watch on');
chk(v.log.some(x => x.by === 'Hub (auto)' && x.action === 'added'), 'log says it was added automatically');
// a read that can't find the button -> Problem with a teach note
T += 3600e3; db.prepare("UPDATE oa_leads SET checked_at=?, reason='No Add to basket button found: teach this retailer', buyable='unknown' WHERE url LIKE '%thing-one'").run(now());
v = MON.view(1); let one = v.rows.find(r => r.asin === 'B000000001');
chk(one.state === 'problem' && /Teach this shop/.test(one.note) && /ryman/i.test(one.note), 'shop not taught -> Problem: ' + (one.note || '').slice(0, 70));
chk(v.rows.find(r => r.asin === 'B000000002').state === 'added', 'other shop unaffected');
// a second Ryman item waiting on teaching: teaching the shop on ANY page frees both
WL.items.push({ asin: 'B000000004', title: 'Thing Four', target_cost: 8, status: 'watching', shops: [{ retailer: 'Ryman', url: 'https://www.ryman.co.uk/thing-four', cost_now: 9 }] }); MON.importFile(1, WL);
T += 60e3; db.prepare("UPDATE oa_leads SET checked_at=?, reason='No Add to basket button found: teach this retailer' WHERE url LIKE '%thing-four'").run(now());
v = MON.view(1); chk(v.rows.filter(r => r.state === 'problem' && /ryman/i.test(r.note || '')).length === 2, 'two Ryman items waiting on teaching');
T += 60e3; chk(MON.taught(1, 'www.ryman.co.uk') === 2, 'one teach frees every Ryman item');
v = MON.view(1); chk(v.rows.filter(r => /thing-(one|four)/.test(r.url) && r.state === 'added').length === 2, 'both back to Added straight away (old failed read ignored)');
T += 60e3; db.prepare("UPDATE oa_leads SET checked_at=?, reason='No Add to basket button found: teach this retailer' WHERE url LIKE '%thing-four'").run(now());
chk(MON.view(1).rows.find(r => r.asin === 'B000000004').state === 'problem', 'if the re-read still fails, it goes back to Problem');
// taught, next read fine -> back to Added by itself
T += 3600e3; db.prepare("UPDATE oa_leads SET checked_at=?, reason='Add to basket available, in stock', buyable='yes', price=12 WHERE url LIKE '%thing-one'").run(now());
v = MON.view(1); one = v.rows.find(r => r.asin === 'B000000001'); chk(one.state === 'added' && !one.note, 'read fine after teaching -> Added again');
// robot check -> Problem; a VA's own problem is never cleared automatically
T += 3600e3; db.prepare("UPDATE oa_leads SET checked_at=?, reason='Page showed a robot check' WHERE url LIKE '%thing-two'").run(now());
v = MON.view(1); chk(/robot check/.test(v.rows.find(r => r.asin === 'B000000002').note || ''), 'robot check -> Problem');
MON.mark(1, { key: v.rows.find(r => r.asin === 'B000000001').key, action: 'problem', note: 'Wrong size on page' }, 'jasmin');
T += 3600e3; db.prepare("UPDATE oa_leads SET checked_at=? WHERE url LIKE '%thing-one'").run(now());
chk(MON.view(1).rows.find(r => r.asin === 'B000000001').state === 'problem', 'a problem the VA raised stays until someone reopens it');
MON.mark(1, { key: MON.view(1).rows.find(r => r.asin === 'B000000001').key, action: 'reopen' }, 'you');
chk(MON.view(1).rows.find(r => r.asin === 'B000000001').state === 'added', '"Fixed" puts it straight back to Added (watch already saved)');
// alert price moves in the file -> HubAIO target follows; item leaves -> watch paused
const t2 = WL.items.find(i => i.asin === 'B000000002'); t2.target_cost = 22; WL.items = WL.items.filter(i => i.asin !== 'B000000001'); MON.importFile(1, WL); v = MON.view(1);
chk(L().find(l => /thing-two/.test(l.url)).buy_cog === 20, 'alert price change -> HubAIO target £20');
chk(L().find(l => /thing-one/.test(l.url)).paused === 1 || v.rows.every(r => r.asin !== 'B000000001'), 'item gone from the file -> no longer watched');
// a bought item is never touched
db.prepare("UPDATE oa_leads SET last_buy_id=99, unbought=0 WHERE url LIKE '%thing-two'").run(); t2.target_cost = 30; MON.importFile(1, WL);
chk(L().find(l => /thing-two/.test(l.url)).buy_cog === 20, 'a lead you bought keeps its own COG');
console.log(ok ? 'ALL OK' : 'SOME FAILED');
