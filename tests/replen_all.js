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
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
db.exec("INSERT OR IGNORE INTO accounts(id,user_id,label) VALUES('a2',1,'Carpels'),('a3',1,'Stag')");
const ins = db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,?,'uk',?,?,?,30,'GBP',?,'sns',?)");
const it = JSON.stringify([{ asin: 'B0D22YFJ3G', qty: 6, unitPrice: 5.59, soldBy: 'Amazon.co.uk' }]);
ins.run('a1', 'o1', day(-8), day(-8), it, day(21));   // like Joshua: delivery read from the S&S page
db.prepare("INSERT INTO sns_deliveries(account_id,domain,lock,arrive,asins) VALUES('a1','uk',?,?,?)").run(day(15), day(21), JSON.stringify(['B0D22YFJ3G']));
ins.run('a2', 'o2', day(-8), day(-8), it, day(26));   // like Carpels: only known from Your Orders (a later delivery)
ins.run('a3', 'o3', day(-3), day(-3), it, day(26));   // bought 3 days ago: not a replen yet
const P = 'Save £2.76 on any 3';
for (const d of [day(-8), day(-3)]) db.prepare("INSERT INTO amz_log(user_id,asin,domain,day,promo) VALUES(1,'B0D22YFJ3G','uk',?,?)").run(d, P);
f.fromProfile(1, [{ asin: 'B0D22YFJ3G', domain: 'uk', status: 'ok', amazon: true, price: 5.59, inStock: true, promos: [P] }]);
setTimeout(() => { const r = db.prepare("SELECT data FROM feed_alerts WHERE type='replen'").all().map(x => JSON.parse(x.data));
  const names = r.flatMap(x => x.accounts); console.log('replen alert accounts:', names.join(', ') || 'none');
  console.log(names.length === 2 && names.some(n => /Carpels|a2/.test(n)) && !names.some(n => /Stag|a3/.test(n)) ? 'PASS' : 'FAIL'); }, 300);
