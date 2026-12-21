// Replen alert settings: days to wait and which reminders, per user
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY, grace INTEGER);
CREATE TABLE accounts(id TEXT PRIMARY KEY, user_id INTEGER, email TEXT, label TEXT);
CREATE TABLE settings(user_id INTEGER, discord_url TEXT);
CREATE TABLE purchases(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, domain TEXT, order_id TEXT, order_date TEXT, first_seen TEXT, total REAL, currency TEXT, items TEXT, promo TEXT, voucher TEXT, kind TEXT, delivery_date TEXT, cancelled INTEGER DEFAULT 0, returned INTEGER DEFAULT 0, sns INTEGER);
CREATE TABLE sns_deliveries(account_id TEXT, domain TEXT, lock TEXT, arrive TEXT, asins TEXT);
CREATE TABLE rebuy_watch(id INTEGER PRIMARY KEY, user_id INTEGER, account_id TEXT, asin TEXT, domain TEXT, target REAL, bought TEXT);`);
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const meta = new Map(); let sent = [];
const f = require('/home/claude/amazon-hub/feed.js')({ db, now: () => new Date().toISOString(), metaGet: k => meta.get(k), metaSet: (k, v) => meta.set(k, v), discordPost: async (u, b) => { sent.push(b); return { ok: true }; }, shortN: x => x });
db.exec("INSERT INTO users(id) VALUES(1); INSERT INTO users(id) VALUES(2); INSERT INTO settings(user_id) VALUES(1); INSERT INTO settings(user_id) VALUES(2)");
let c = f.getReplenCfg(1); chk(c.days === 7 && c.morning && c.afternoon && c.evening, 'default: 7 days, all three reminders');
c = f.setReplenCfg(1, { days: 8, morning: true, afternoon: false, evening: true }); chk(c.days === 8 && c.morning && !c.afternoon && c.evening, 'saved: 8 days, morning + evening');
chk(f.getReplenCfg(2).days === 7, 'another user keeps their own (7 days)');
for (const bad of [0, 61, 'x', -3]) { try { f.setReplenCfg(1, { days: bad }); chk(false, 'bad days ' + bad); } catch (e) { chk(/1 to 60/.test(e.message), 'days ' + bad + ' refused'); } }
c = f.setReplenCfg(1, { days: '10', morning: false, afternoon: false, evening: false }); chk(c.days === 10 && !c.morning && !c.afternoon && !c.evening, 'all unticked allowed (one alert, no reminders)');
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
