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
  db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,?,'uk',?,?,?,10,'GBP',?,'sns',?)").run(acc, 'o-' + acc, d, d, JSON.stringify([{ asin: 'B000AUTOED', qty: 1, unitPrice: 10, soldBy: 'Amazon.co.uk' }]), arrive);
  db.prepare("INSERT INTO sns_deliveries VALUES(?,?,?,?,?)").run(acc, 'uk', lock, arrive, JSON.stringify(['B000AUTOED']));
}
db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES('a1','uk','SNST0_AAAA','B000AUTOED',1,?,?,?)").run(lock, arrive, d); // a1: matching subscription

db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES('a2','uk','SNST0_OTHER','B000AUTOED',1,'2099-01-01','2099-01-05',?)").run(d); // a2 rows exist but neither matches -> one row -> used
const read = p => f.fromProfile(1, [{ asin: 'B000AUTOED', domain: 'uk', status: 'ok', amazon: true, price: p, inStock: true, promos: [] }]);
(async () => {
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
  read(10); read(9); await new Promise(r => setTimeout(r, 50)); // last night: the drop came in with Auto-edit off everywhere
  const al = db.prepare("SELECT id FROM feed_alerts WHERE type='price'").get(); const n0 = db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n;
  chk(al && n0 === 0, 'alert came in, nothing switched (Auto-edit was off)');
  let r = f.autoEditAlert(1, al.id); chk(!!r.error && /switched on/.test(r.error), 'Auto-edit now with every account off: ' + r.error);
  f.autoEditSet(1, { accountId: 'a1', on: true }); f.autoEditSet(1, { accountId: 'a2', on: true }); // this morning: switched on for two
  r = f.autoEditAlert(1, al.id); console.log('   ', JSON.stringify(r));
  const acts = db.prepare("SELECT account_id, sid, opt, batch FROM sell_actions WHERE kind='sns_seller'").all();
  chk(acts.length === 2 && acts.every(a => a.batch === 'auto|' + al.id && a.opt === 'reprice'), 'queued for the 2 switched-on accounts on that alert: ' + acts.map(a => a.account_id + ':' + a.sid).join(', '));
  chk(r.off.length === 1, 'the account left off is named: ' + r.off.join(','));
  const sync = db.prepare("SELECT account_id FROM sync_requests WHERE mode='actions'").all().map(x => x.account_id); chk(sync.length === 2, 'their profiles are asked to open: ' + sync.join(','));
  r = f.autoEditAlert(1, al.id); chk(db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n === 2, 'pressing it twice doesn\'t queue twice');
  const dd = JSON.parse(db.prepare('SELECT data FROM feed_alerts WHERE id=?').get(al.id).data); chk(!!dd.autoEdit, 'the alert shows the auto-edit');
  f.done(1, al.id); r = f.autoEditAlert(1, al.id); chk(/already actioned/.test(r.error || ''), 'an actioned alert is refused');
  console.log(ok ? 'PASS' : 'FAIL');
})();
