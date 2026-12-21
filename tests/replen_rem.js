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
const old = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10), later = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10);
db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,'a1','uk','o1',?,?,10,'GBP',?,'sns',?)").run(old, old, JSON.stringify([{ asin: 'B000REPLEN', qty: 1, unitPrice: 10, soldBy: 'Amazon.co.uk' }]), later);
db.prepare("INSERT INTO sns_deliveries(account_id,domain,lock,arrive,asins) VALUES('a1','uk',?,?,?)").run(later, later, JSON.stringify(['B000REPLEN']));
const P = 'Save 20% on 1 when you buy 2';
db.prepare("INSERT INTO amz_log(user_id,asin,domain,day,promo) VALUES(1,'B000REPLEN','uk',?,?)").run(old, P);
const r = f.fromProfile(1, [{ asin: 'B000REPLEN', domain: 'uk', status: 'ok', amazon: true, price: 10, inStock: true, promos: [P] }]);
const al = db.prepare("SELECT id,type FROM feed_alerts").all(); console.log('alerts:', al.map(a => a.type).join(','));
const id = (al.find(a => a.type === 'replen') || {}).id; if (!id) { console.log('FAIL no replen'); process.exit(); }
const title = () => sent.map(b => (b.embeds && b.embeds[0] && b.embeds[0].title) || '').filter(t => /REMINDER|STILL OPEN/.test(t));
// first alerted 2 days ago, never reminded: one reminder now
db.prepare("UPDATE feed_alerts SET at=? WHERE type='replen'").run(new Date(Date.now() - 2 * 864e5).toISOString()); sent = []; await_(f.remind()).then(async () => {
  console.log('1st run:', title()); const a1 = title().length;
  db.prepare("UPDATE feed_alerts SET reminded_at=? WHERE type='replen'").run(new Date(Date.now() - 60e3).toISOString()); sent = []; await f.remind();
  console.log('a minute later (same slot):', title()); const a2 = title().length;
  const titles = () => sent.map(b => (b.embeds && b.embeds[0] && b.embeds[0].title) || '').filter(Boolean);
  // the promotion ends: no ping, the replen stays open and waits
  db.prepare("UPDATE amz_state SET promo='' WHERE asin='B000REPLEN'").run(); db.prepare("UPDATE feed_alerts SET reminded_at=? WHERE type='replen'").run(new Date(Date.now() - 9 * 3600e3).toISOString()); sent = []; await f.remind();
  const row = db.prepare("SELECT done_at, data FROM feed_alerts WHERE type='replen'").get(); const paused = !!JSON.parse(row.data).paused;
  console.log('promo ended:', titles(), '· still open:', !row.done_at, '· waiting:', paused); const a3 = titles().length;
  // the same promotion comes back (same delivery): pinged straight away, inside the same slot
  db.prepare("UPDATE amz_state SET promo=? WHERE asin='B000REPLEN'").run(P); db.prepare("UPDATE feed_alerts SET reminded_at=? WHERE type='replen'").run(new Date(Date.now() - 5 * 60e3).toISOString()); sent = []; await f.remind();
  console.log('promo back:', titles()); const a4 = titles().filter(t => /PROMO BACK/.test(t)).length;
  sent = []; await f.remind(); console.log('again, same slot:', titles()); const a5 = titles().length;
  const open = !db.prepare("SELECT done_at FROM feed_alerts WHERE type='replen'").get().done_at;
  console.log(a1 === 1 && a2 === 0 && a3 === 0 && !row.done_at && paused && a4 === 1 && a5 === 0 && open ? 'PASS' : 'FAIL');
});
function await_(p) { return Promise.resolve(p); }
