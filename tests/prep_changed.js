// Prep run: a Keep/Cancel goes back to undecided, with a "changed" note, when the order's COG or quantity changes after you chose
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1);
CREATE TABLE settings(user_id INT PRIMARY KEY, eur_gbp REAL); INSERT INTO settings(user_id) VALUES(1);
CREATE TABLE accounts(id TEXT PRIMARY KEY, user_id INT, label TEXT, email TEXT); INSERT INTO accounts VALUES('a1',1,'Stag','x@test.com');
CREATE TABLE purchases(id INTEGER PRIMARY KEY, user_id INT, account_id TEXT, domain TEXT, order_id TEXT, order_date TEXT, first_seen TEXT, delivery_date TEXT, delivered INT DEFAULT 0, items TEXT, total REAL, currency TEXT, promo REAL, shipping REAL, kind TEXT, status TEXT DEFAULT 'ordered', cancelled INT DEFAULT 0, updated_at TEXT, returned INT DEFAULT 0);
CREATE TABLE sp_prices(user_id INTEGER, mkt TEXT, asin TEXT, price REAL, sku TEXT, buybox REAL, buybox_at TEXT, dg TEXT, ptc TEXT, max_qty INTEGER, batteries TEXT); CREATE TABLE sp_uploads(user_id INTEGER, mkt TEXT, asin TEXT, preview INTEGER, status TEXT, at TEXT); CREATE TABLE sp_listings(user_id INTEGER, mkt TEXT, sku TEXT, asin TEXT, status TEXT, qty INTEGER, price REAL); CREATE TABLE sp_inventory(user_id INTEGER, mkt TEXT, sku TEXT, asin TEXT, fulfillable INTEGER, inbound INTEGER, reserved INTEGER); CREATE TABLE sell_actions(id INTEGER PRIMARY KEY, user_id INT, account_id TEXT, domain TEXT, kind TEXT, asin TEXT, order_id TEXT, sid TEXT, qty INT, lock TEXT, arrive TEXT, batch TEXT, created_at TEXT, picked_at TEXT, done_at TEXT, status TEXT, message TEXT, run_after TEXT, opt TEXT);`);
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const today = new Date().toISOString().slice(0, 10), soon = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const items = (q, u) => JSON.stringify([{ asin: 'B000000001', title: 'Thing', qty: q, unitPrice: u }]);
db.prepare('INSERT INTO purchases(id,user_id,account_id,domain,order_id,order_date,first_seen,delivery_date,items,total,currency,kind,updated_at) VALUES(1,1,?,?,?,?,?,?,?,?,?,?,?)').run('a1', 'uk', '204-1', today, today, soon, items(9, 5), 45, 'GBP', 'sns', new Date().toISOString());
const P = require('/home/claude/amazon-hub/prep.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), shortN: a => a.label, cogQueue: () => {} });
const line = () => P.view(1).lines.find(l => l.asin === 'B000000001');
chk(line() && line().qty === 9 && line().unit === 5, 'line shows 9 x £5');
P.decide(1, ['1|B000000001'], 'keep'); chk(line().decision === 'keep' && !line().changed, 'marked Keep');
db.prepare('UPDATE purchases SET items=?, total=? WHERE id=1').run(items(30, 5), 150); // Re-read: quantity now 30
let l = line(); chk(l.decision === null && l.changed && l.changed.was === 'keep' && l.changed.fromQty === 9 && l.changed.toQty === 30, 'qty 9 -> 30: Keep cleared, flagged as changed');
P.decide(1, ['1|B000000001'], 'keep'); chk(line().decision === 'keep' && !line().changed, 'choose Keep again: sticks, note gone');
db.prepare('UPDATE purchases SET items=?, total=? WHERE id=1').run(items(30, 5.02), 150.6); chk(line().decision === 'keep', '2p price wobble: not flagged');
db.prepare('UPDATE purchases SET items=?, total=? WHERE id=1').run(items(30, 6), 180); l = line(); chk(l.decision === null && l.changed && l.changed.fromUnit === 5 && l.changed.toUnit === 6, 'COG £5 -> £6: flagged');
P.decide(1, ['1|B000000001'], 'cancel'); db.prepare("INSERT INTO sell_actions(id,user_id,account_id,kind,asin,order_id,created_at,picked_at) VALUES(9,1,'a1','cancel_items','B000000001','204-1',?,?)").run(new Date().toISOString(), new Date().toISOString());
db.prepare('UPDATE prep_lines SET action_id=9').run(); db.prepare('UPDATE purchases SET items=?, total=? WHERE id=1').run(items(30, 7), 210);
chk(line().decision === 'cancel', 'a cancel already being worked on is left alone');
console.log(ok ? 'ALL OK' : 'SOME FAILED');
