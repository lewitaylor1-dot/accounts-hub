const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, grace INTEGER);
CREATE TABLE accounts(id TEXT PRIMARY KEY, user_id INTEGER, email TEXT, label TEXT, sort INTEGER);
CREATE TABLE settings(user_id INTEGER, discord_url TEXT);
CREATE TABLE purchases(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, domain TEXT, order_id TEXT, order_date TEXT, first_seen TEXT, total REAL, currency TEXT, items TEXT, promo TEXT, voucher TEXT, kind TEXT, cancelled INTEGER DEFAULT 0, delivered INTEGER DEFAULT 0, delivery_date TEXT, pay_issue TEXT, shipping REAL);
CREATE TABLE sns_deliveries(account_id TEXT, domain TEXT, lock TEXT, arrive TEXT, asins TEXT);
CREATE TABLE rebuy_watch(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, asin TEXT, domain TEXT, target REAL, bought TEXT);
CREATE TABLE sync_requests(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, domains TEXT, created_at TEXT, mode TEXT, done_at TEXT, picked_at TEXT, stop INTEGER);`);
const meta = new Map(); const posts = [];
const discordPost = async (u, b) => { posts.push(b); return { ok: true }; }; const shortN = a => (a.email || a.label || '').split('@')[0];
const f = require('/home/claude/amazon-hub/feed.js')({ db, now: () => new Date().toISOString(), metaGet: k => meta.get(k), metaSet: (k, v) => meta.set(k, v), discordPost, shortN });
const S = require('/home/claude/amazon-hub/sell.js')({ db, now: () => new Date().toISOString(), discordPost, shortN, cogQueue: () => { }, autoDone: (u, id) => f.done(u, id) });
db.exec("INSERT INTO users(id) VALUES(1); INSERT INTO accounts(id,user_id,email,label,sort) VALUES('a1',1,'testemail1@example.com','A1',1),('a2',1,'testemail2@example.com','A2',2),('a3',1,'testemail3@example.com','A3',3); INSERT INTO settings(user_id,discord_url) VALUES(1,'https://discord.test/x')");
const d = new Date().toISOString().slice(0, 10), lock = new Date(Date.now() + 4 * 864e5).toISOString().slice(0, 10), arrive = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
for (const acc of ['a1', 'a2', 'a3']) {
  const tot = acc === 'a2' ? 35 : 25, items = [{ asin: 'B000AUTOED', qty: 6, unitPrice: 4.99, soldBy: 'Amazon.co.uk' }].concat(acc === 'a2' ? [{ asin: 'B000OTHER1', qty: 1, unitPrice: 12.5, soldBy: 'Amazon.co.uk' }] : []);
  db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,?,'uk',?,?,?,?,'GBP',?,'sns',?)").run(acc, '405-000000' + acc.slice(1), d, d, tot, JSON.stringify(items), arrive);
  db.prepare("INSERT INTO sns_deliveries VALUES(?,?,?,?,?)").run(acc, 'uk', lock, arrive, JSON.stringify(['B000AUTOED']));
}
db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES('a1','uk','SNST0_AAAA','B000AUTOED',1,?,?,?)").run(lock, arrive, d); // a1: matching subscription

db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES('a2','uk','SNST0_OTHER','B000AUTOED',1,'2099-01-01','2099-01-05',?)").run(d); // a2 rows exist but neither matches -> one row -> used
f.autoEditSet(1, { accountId: 'a1', on: true }); f.autoEditSet(1, { accountId: 'a2', on: true }); // a3 stays off
const read = p => f.fromProfile(1, [{ asin: 'B000AUTOED', domain: 'uk', status: 'ok', amazon: true, price: p, inStock: true, promos: [] }]);
(async () => {
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
  read(4.99); read(4.39);
  await new Promise(r => setTimeout(r, 50));
  const acts = db.prepare("SELECT * FROM sell_actions WHERE kind='sns_seller'").all();
  chk(acts.length === 2, 'queued for the 2 accounts with Auto-edit on: ' + acts.map(a => a.account_id + ':' + a.sid + ':' + a.opt).join(', '));
  chk(acts.find(a => a.account_id === 'a1').sid === 'SNST0_AAAA', 'a1 matched its delivery subscription');
  chk(!acts.some(a => a.account_id === 'a3'), 'a3 (Auto-edit off) untouched');
  chk(db.prepare("SELECT COUNT(*) n FROM sync_requests WHERE mode='actions'").get().n === 2, 'HubAIO asked to run in both accounts');
  const alert = db.prepare("SELECT * FROM feed_alerts WHERE type='price'").get(); const ad = JSON.parse(alert.data);
  chk(ad.autoEdit && ad.autoEdit.queued.length === 2, 'alert records auto-edit: ' + JSON.stringify(ad.autoEdit));
  await new Promise(r => setTimeout(r, 50));
  chk(posts.some(p => p.embeds && /Auto-edit:/.test(p.embeds[0].description)), 'price-drop Discord message says auto-edit is switching');
  const job = S.pendingFor(1, 'a1'); chk(job[0].kind === 'sns_seller' && job[0].opt === 'reprice' && job[0].sid === 'SNST0_AAAA', 'HubAIO job: ' + JSON.stringify(job[0]));
  read(4.38); chk(db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n === 2, 'a 1p lower reading queues nothing more');
  for (const a of acts) await S.result(1, a.account_id, { id: a.id, status: 'done', message: 'Was Amazon only: switched to top-rated, saved, then back to Amazon only' });
  chk(posts.some(p => p.embeds && /Auto-edit · B000AUTOED: 2 of 2 subscriptions switched/.test(p.embeds[0].title)), 'Discord report: ' + (posts.filter(p=>p.embeds).pop().embeds[0].title));
  chk(!!db.prepare('SELECT done_at FROM feed_alerts WHERE id=?').get(alert.id).done_at, 'price-drop alert ticked off');
  f.autoEditSet(1, { paused: true }); read(3.5); chk(db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n === 2, 'paused: a further drop queues nothing');
  console.log(ok ? 'PASS' : 'FAIL');
})();
setTimeout(() => { const r = posts.filter(p => p.embeds && /Auto-edit · B000AUTOED/.test(p.embeds[0].title))[0]; console.log('---- report ----\n' + r.embeds[0].title + '\n' + r.embeds[0].description); }, 400);
