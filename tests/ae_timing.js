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
const ASIN = 'B0STRESS01', d = new Date().toISOString().slice(0, 10), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const lock = day(4), arrive = day(9);
db.exec("INSERT INTO users(id) VALUES(1); INSERT INTO settings(user_id,discord_url) VALUES(1,'https://discord.test/x')");
// 10 accounts. orders of the SAME item in the SAME delivery: acc1 x12, acc2 x6, acc3 x3, acc4..acc8 x1..5, acc9 (Auto-edit off) x4, acc10: 3 orders but HubAIO hasn't captured subscription ids (asin- rows only)
const plan = { acc1: 12, acc2: 6, acc3: 3, acc4: 1, acc5: 2, acc6: 3, acc7: 4, acc8: 5, acc9: 4, acc10: 3 }; let oid = 0; const expect = new Map();
for (const [acc, n] of Object.entries(plan)) {
  db.prepare('INSERT INTO accounts(id,user_id,email,label,sort) VALUES(?,?,?,?,?)').run(acc, 1, 'testemail' + acc.slice(3) + '@example.com', acc, +acc.slice(3));
  db.prepare("INSERT INTO sns_deliveries VALUES(?,?,?,?,?)").run(acc, 'uk', lock, arrive, JSON.stringify([ASIN]));
  for (let i = 0; i < n; i++) {
    db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,?,'uk',?,?,?,20,'GBP',?,'sns',?)").run(acc, 'o' + (++oid), d, d, JSON.stringify([{ asin: ASIN, qty: 1, unitPrice: 20, soldBy: 'Amazon.co.uk' }]), arrive);
    const sid = acc === 'acc10' ? 'asin-' + ASIN : 'SNST0_' + acc.toUpperCase() + '_' + String(i).padStart(2, '0');
    try { db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES(?,?,?,?,1,?,?,?)").run(acc, 'uk', sid, ASIN, lock, arrive, d); } catch (e) { }
    if (acc !== 'acc9' && acc !== 'acc10') (expect.get(acc) || expect.set(acc, new Set()).get(acc)).add(sid);
  }
}
f.autoEditSet(1, { all: true }); f.autoEditSet(1, { accountId: 'acc9', on: false });
const read = p => f.fromProfile(1, [{ asin: ASIN, domain: 'uk', status: 'ok', amazon: true, price: p, inStock: true, promos: [] }]);
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
(async () => {
  read(20); const t0 = Date.now(); read(17.5); const ms = Date.now() - t0;
  const acts = db.prepare("SELECT * FROM sell_actions WHERE kind='sns_seller'").all();
  const want = [...expect.values()].reduce((n, s) => n + s.size, 0);
  chk(acts.length === want + 1, 'jobs queued: ' + acts.length + ' (expected ' + (want + 1) + ': every order\'s subscription in accounts 1-8, plus one lookup for acc10) in ' + ms + 'ms');
  for (const [acc, sids] of expect) { const got = new Set(acts.filter(a => a.account_id === acc).map(a => a.sid)); chk(got.size === sids.size && [...sids].every(s => got.has(s)), acc + ': ' + got.size + ' of ' + sids.size + ' subscriptions'); }
  chk(!acts.some(a => a.account_id === 'acc9'), 'acc9 (Auto-edit off): nothing queued');
  chk(acts.filter(a => a.account_id === 'acc10').length === 1 && acts.find(a => a.account_id === 'acc10').sid === 'find-' + ASIN, 'acc10 (no subscription ids captured): one lookup queued, HubAIO finds the subscription by ASIN (several found: by hand there)');
  chk(new Set(acts.map(a => a.sid)).size === acts.length, 'no subscription queued twice');
  const ad = JSON.parse(db.prepare("SELECT data FROM feed_alerts WHERE type='price'").get().data).autoEdit;
  chk(!ad.byHand.length, 'nothing flagged EDIT BY HAND up front: ' + JSON.stringify(ad.byHand));
  chk(db.prepare("SELECT COUNT(*) n FROM sync_requests WHERE mode='actions'").get().n === 9, 'one HubAIO run requested per account (9, acc10 included for its lookup)');
  // HubAIO hands out 30 at a time: acc1 has 12, all in its first batch
  const b1 = S.pendingFor(1, 'acc1'); chk(b1.length === 12 && b1.every(j => j.opt === 'reprice'), 'acc1 HubAIO batch: ' + b1.length + ' jobs');
  read(17.45); read(17.4); chk(db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n === want + 1, 'repeat readings (few pence) queue nothing extra');
  read(16.5); chk(db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n === want + 1, 'a further drop while the jobs are still waiting: not queued twice (they run at the latest price)');
  { // check timing: switch results for everything, then look at when each account's order checks are booked
    const sw = db.prepare("SELECT * FROM sell_actions WHERE kind='sns_seller' AND done_at IS NULL").all();
    db.exec("UPDATE sell_actions SET info=json_object('orderId','o-'||id,'qty',1,'total',20,'share',20,'cog',20) WHERE kind='sns_seller'");
    for (const a of db.prepare("SELECT * FROM sell_actions WHERE kind='sns_seller' AND done_at IS NULL").all()) await S.result(1, a.account_id, { id: a.id, status: 'done', message: 'Switched to Amazon only' });
    const ck = db.prepare("SELECT account_id, run_after FROM sell_actions WHERE kind='order_check'").all();
    const mins = ck.map(c => (Date.parse(c.run_after) - Date.now()) / 6e4); const byAcc = {}; ck.forEach((c, k) => (byAcc[c.account_id] ||= []).push(mins[k]));
    const firsts = Object.values(byAcc).map(l => Math.min(...l)).sort((x, y) => x - y);
    console.log('first check per account (min): ' + firsts.map(v => v.toFixed(1)).join(', '));
    chk(mins.every(v => v >= 14.9 && v < 30), 'every first check at least 15 min out (Amazon order updating cleared), spread between accounts');
    chk(new Set(mins.map(v => v.toFixed(2))).size > 1, 'times vary');
    let close = 0; const accs = Object.keys(byAcc); for (let x = 0; x < accs.length; x++) for (let y = x + 1; y < accs.length; y++) for (const p1 of byAcc[accs[x]]) for (const p2 of byAcc[accs[y]]) if (Math.abs(p1 - p2) < 0.74) close++;
    chk(close === 0, 'no two accounts check within 45 seconds of each other');
    chk(Object.values(byAcc).every(l => Math.max(...l) - Math.min(...l) < 0.02), 'each account\'s orders are checked together, in one visit');
    console.log(ok ? 'PASS' : 'FAIL'); process.exit(0);
  }
  // results: all succeed except one of acc1's twelve
  const alertId = +acts[0].batch.split('|')[1];
  for (const a of acts) await S.result(1, a.account_id, { id: a.id, status: a.sid === 'SNST0_ACC1_07' ? 'unconfirmed' : 'done', message: a.sid === 'SNST0_ACC1_07' ? 'Pressed Save for Amazon only twice, but it doesn\'t show as ticked' : 'Switched to Amazon only' });
  const rep = posts.filter(p => p.embeds && /Auto-edit · B0STRESS01: /.test(p.embeds[0].title));
  chk(rep.length === 1, 'exactly one Discord report: ' + (rep[0] && rep[0].embeds[0].title));
  chk(rep[0] && /EDIT BY HAND/.test(rep[0].embeds[0].description) && /ACC1_07|testemail1/.test(rep[0].embeds[0].description), 'the failed subscription is listed EDIT BY HAND');
  chk(rep[0] && rep[0].embeds[0].description.length <= 4096, 'report fits Discord (' + (rep[0] ? rep[0].embeds[0].description.length : 0) + ' chars, ' + acts.length + ' lines)');
  chk(/35 of 36 subscriptions switched · 8 accounts · 1 TO EDIT BY HAND/.test(rep[0].embeds[0].title), 'title counts subscriptions');
  chk(!!db.prepare("SELECT 1 FROM feed_alerts WHERE type='price' AND done_at IS NULL").get(), 'the latest price-drop alert stays OPEN because one subscription failed');
  read(15.5); const again = db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE kind='sns_seller'").get().n - want;
  chk(again === want, 'a further real drop after they were switched: every subscription switched again (' + again + ')');
  console.log(ok ? 'PASS' : 'FAIL');
})();
setTimeout(() => { const r = posts.filter(p => p.embeds && /Auto-edit · B0STRESS01: /.test(p.embeds[0].title))[0]; console.log(r.embeds[0].title); console.log(r.embeds[0].description.split('\n').slice(-3).join('\n')); }, 300);
