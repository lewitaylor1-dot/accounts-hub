const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, grace INTEGER);
CREATE TABLE accounts(id TEXT PRIMARY KEY, user_id INTEGER, email TEXT, label TEXT);
CREATE TABLE settings(user_id INTEGER, discord_url TEXT);
CREATE TABLE purchases(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, domain TEXT, order_id TEXT, order_date TEXT, first_seen TEXT, total REAL, currency TEXT, items TEXT, promo TEXT, voucher TEXT, kind TEXT, cancelled INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0, delivery_date TEXT);
CREATE TABLE sns_deliveries(account_id TEXT, domain TEXT, lock TEXT, arrive TEXT, asins TEXT);
CREATE TABLE rebuy_watch(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, asin TEXT, domain TEXT, target REAL, bought TEXT);`);
const meta = new Map(); let sent = [];
const f = require('/home/claude/amazon-hub/feed.js')({ db, now: () => new Date().toISOString(), metaGet: k => meta.get(k), metaSet: (k, v) => meta.set(k, v), discordPost: async (u, b) => { sent.push(b); return { ok: true }; }, shortN: a => a.label || a.email });
db.exec("INSERT INTO users(id) VALUES(1); INSERT INTO accounts(id,user_id,email,label) VALUES('a1',1,'test1@example.com','A1'); INSERT INTO settings(user_id,discord_url) VALUES(1,'https://discord.test/x')");
const d = new Date().toISOString().slice(0, 10), later = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10);
db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,'a1','uk','o1',?,?,10,'GBP',?,'sns',?)").run(d, d, JSON.stringify([{ asin: 'B000PRICE1', qty: 1, unitPrice: 10, soldBy: 'Amazon.co.uk' }]), later);
const read = p => f.fromProfile(1, [{ asin: 'B000PRICE1', domain: 'uk', status: 'ok', amazon: true, price: p, inStock: true, promos: [] }]);
const n = () => db.prepare("SELECT COUNT(*) n FROM feed_alerts WHERE type='price'").get().n;
const seq = [[10, 0], [9.00, 1], [8.99, 1], [8.95, 1], [8.81, 2], [8.80, 2]]; let ok = true;
for (const [p, want] of seq) { read(p); const got = n(); console.log('£' + p.toFixed(2), 'price alerts so far:', got, got === want ? '' : '<-- expected ' + want); if (got !== want) ok = false; }
console.log(ok ? 'PASS' : 'FAIL');
