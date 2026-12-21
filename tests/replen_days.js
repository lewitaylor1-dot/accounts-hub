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
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
f.setReplenCfg(1, { days: 25, morning: true, afternoon: true, evening: true });
{ const r = f.fromProfile(1, [{ asin: 'B000REPLEN', domain: 'uk', status: 'ok', amazon: true, price: 10, inStock: true, promos: [P] }]);
const al = db.prepare("SELECT id,type FROM feed_alerts").all(); chk(!al.some(a => a.type === 'replen'), 'order 20 days old, wait set to 25 days: no replen yet');
 }
db.exec('DELETE FROM feed_alerts'); try { db.exec('DELETE FROM amz_state'); } catch (e) { }
f.setReplenCfg(1, { days: 14, morning: false, afternoon: false, evening: false });
{ const r = f.fromProfile(1, [{ asin: 'B000REPLEN', domain: 'uk', status: 'ok', amazon: true, price: 10, inStock: true, promos: [P] }]);
const al = db.prepare("SELECT id,type FROM feed_alerts").all(); chk(al.some(a => a.type === 'replen'), 'wait set to 14 days: replen alerts');

  db.prepare("UPDATE feed_alerts SET at=? WHERE type='replen'").run(new Date(Date.now() - 2 * 864e5).toISOString()); sent = [];
  f.remind().then(() => { chk(!sent.some(b => /REMINDER/.test((b.embeds && b.embeds[0] && b.embeds[0].title) || '')), 'no reminder times ticked: no reminders');
    f.setReplenCfg(1, { days: 14, morning: true, afternoon: true, evening: true }); db.prepare("UPDATE feed_alerts SET reminded_at=NULL, at=? WHERE type='replen'").run(new Date(Date.now() - 2 * 864e5).toISOString()); sent = [];
    return f.remind(); }).then(() => { chk(sent.some(b => /REMINDER/.test((b.embeds && b.embeds[0] && b.embeds[0].title) || '')), 'times ticked again: reminders come back');
    const msgs = sent.map(b => JSON.stringify(b)).join(' ');  chk(/168 hours/.test(msgs), 'reminder still quotes Amazon\'s own 168-hour rule');
    console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1); }); }
