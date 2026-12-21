const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,'https://discord.com/api/webhooks/1/x',NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let RANKS = {}; const calls = [];
const S = { catalog: async (uid, q) => { calls.push(q); return (q.asins || []).map(a => ({ asin: a, rank: RANKS[a], rankCat: 'Toys & Games' })); } };
const posts = []; const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => S, discordPost: async (u, b) => { posts.push(b); return { ok: true }; } });
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET min_drops=2, min_roi=15 WHERE user_id=1");
// 1. estimate from rank: default curve, then fitted from deals with Keepa sales
const e1 = D.estSales(1000, 'Toys & Games'), e2 = D.estSales(100000, 'Toys & Games');
chk(e1 > 100 && e2 >= 1 && e2 < 10, 'default estimate: rank 1,000 ≈ ' + e1 + '/mo, rank 100,000 ≈ ' + e2 + '/mo');
const ins = db.prepare("INSERT INTO deal_items(user_id,url,title,asin,rank,rank_cat,sales,status,seen_at) VALUES(1,?,'t','B0FIT00000',?, 'Toys & Games', ?, 'no', 't')");
let ui = 0; for (let r = 500; r < 200000; r *= 1.2) ins.run('https://fit.test/' + (ui++), Math.round(r), Math.max(1, Math.round(50000 * Math.pow(r, -0.8))));
D.fitCurves(); const e3 = D.estSales(10000, 'Toys & Games'); chk(Math.abs(e3 - Math.round(50000 * Math.pow(10000, -0.8))) <= 2, 'fitted from your Keepa data: rank 10,000 ≈ ' + e3 + '/mo (curve learnt per category)');
// 2. deal with no Keepa data goes out on the rank estimate
const t = new Date().toISOString();
db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,fees,offers,rank,rank_cat,status,seen_at,ai_check,shop_age) VALUES(1,'https://s.test/a','Toy',10,'B0EST00001','Toy','barcode',95,6,60,22,6,4,3000,'Toys & Games','new',?,'same','2000-01-01T00:00:00Z')").run(t);
const id = Number(db.prepare('SELECT max(id) i FROM deal_items').get().i);
(async () => {
  await D.maybeAlertPub(1, id); const row = db.prepare('SELECT alerted_at, est_sales FROM deal_items WHERE id=?').get(id);
  chk(row.alerted_at && row.est_sales > 2, 'no Keepa data: sent on the rank estimate (≈' + row.est_sales + '/mo ≥ 2)');
  const f = posts[0].embeds[0].fields; const fv = n => (f.find(x => x.name === n) || {}).value || '';
  chk(/from rank/.test(fv('📊 Sales')) && /No price history/.test(fv('⚠️ Check')), 'post says the sales are estimated from rank and price history wasn\'t checked');
  // slow seller under the rule
  db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,fees,offers,rank,rank_cat,status,seen_at,ai_check,shop_age) VALUES(1,'https://s.test/b','Toy2',10,'B0EST00002','Toy2','barcode',95,6,60,22,6,4,2000000,'Toys & Games','new',?,'same','2000-01-01T00:00:00Z')").run(t);
  const id2 = Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); await D.maybeAlertPub(1, id2); chk(!db.prepare('SELECT alerted_at FROM deal_items WHERE id=?').get(id2).alerted_at, 'rank 2,000,000 (≈0/mo): not sent');
  // 2b. 10-drop rule with the £10+ profit exception (3 drops then)
  db.exec("UPDATE deal_rules SET min_drops=10, hp_profit=10, hp_drops=3 WHERE user_id=1");
  const mk = (a, profit, d30) => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,fees,offers,rank,rank_cat,status,seen_at,ai_check,shop_age,drops30) VALUES(1,?,?,10,?,?,'barcode',95,?,60,22,6,4,3000,'Toys & Games','new',?,'same','2010-01-01',?)").run('https://s.test/' + a, a, a, a, profit, t, d30); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
  const sent = async id => { await D.maybeAlertPub(1, id); return !!db.prepare('SELECT alerted_at FROM deal_items WHERE id=?').get(id).alerted_at; };
  chk(!(await sent(mk('B0DRP00001', 6, 7))), '£6 profit, 7 drops: not sent (needs 10)');
  chk(await sent(mk('B0DRP00002', 6, 12)), '£6 profit, 12 drops: sent');
  chk(await sent(mk('B0DRP00003', 12, 4)), '£12 profit, 4 drops: sent (big-profit exception)');
  chk(!(await sent(mk('B0DRP00004', 12, 1))), '£12 profit, 1 drop: not sent (under 3)');
  db.exec("UPDATE deal_rules SET min_drops=2, hp_profit=10, hp_drops=3 WHERE user_id=1");
  // 3. the hub's own drops
  const h = db.prepare('INSERT INTO rank_hist(asin, at, rank, cat) VALUES(?,?,?,?)'); const day = 864e5;
  [9000, 7000, 8500, 6000, 7900, 5000, 7000].forEach((r, i) => h.run('B0EST00002', new Date(Date.now() - (6 - i) * day).toISOString(), r, 'Toys & Games'));
  const o = D.ownDrops('B0EST00002'); chk(o.drops === 3 && o.days >= 5.9, 'hub\'s own drops: 3 rank improvements over 6 days');
  const sv = D.salesView({ asin: 'B0EST00002', rank: 2000000, rank_cat: 'Toys & Games' }, { drops_days: 30 }); chk(sv.src === 'hub' && sv.drops === 15, 'own drops (3+ days of history) come before the rank estimate: ' + sv.text);
  // 4. tracker records ranks 20 at a time
  for (let i = 0; i < 45; i++) { const a = 'B0TRK' + String(i).padStart(5, '0'); RANKS[a] = 1000 + i; db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,profit,status,seen_at) VALUES(1,?,'t',5,?,3,'new',?)").run('https://trk.test/' + a, a, t); }
  db.exec("DELETE FROM rank_hist WHERE asin LIKE 'B0TRK%'"); db.exec("UPDATE rank_hist SET at='2026-01-01T00:00:00Z' WHERE 1=0");
  const before = calls.length; db.exec("DELETE FROM rank_hist"); const n = await D.rankTrack(1);
  chk(n >= 45 && calls.slice(before).every(q => q.asins && q.asins.length <= 20), 'tracker recorded ' + n + ' ranks, 20 products per Amazon lookup');
  chk(await D.rankTrack(1) === 0, 'not again within 2 hours');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
