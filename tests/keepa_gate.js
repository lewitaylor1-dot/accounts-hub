const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const S = { catalog: async (uid, q) => q.ean ? [{ asin: 'B0GATE0001', title: 'Thing', brand: 'Brand', specs: {} }] : [], buyBox: async (u, m, a) => ({ prices: Object.fromEntries(a.map(x => [x, 30])) }), fees: async (u, m, l) => Object.fromEntries(l.map(x => [x.asin, 8])) };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => S, discordPost: async () => ({ ok: true }) });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET keepa_key='k' WHERE user_id=1");
let kc = 0; global.fetch = async (u) => { if (/keepa/.test(u)) { kc++; return { ok: false, status: 429, json: async () => ({ tokensLeft: -49, refillIn: 120000, refillRate: 5 }) }; } return { ok: false, status: 404, json: async () => ({}), text: async () => '' }; };
const add = (ean, price) => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,ean,seen_at) VALUES(1,'https://s.test/'||?, 'Thing', ?, ?, ?)").run(ean, price, ean, new Date().toISOString()); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
(async () => {
  await D.matchPub(1, add('5000000000001', 10)); chk(kc === 1, 'first profitable deal asks Keepa (gets 429, −49 tokens)');
  await D.matchPub(1, add('5000000000002', 10)); chk(kc === 1, 'next deal does not ask Keepa while out of tokens (refill time not reached)');
  db.exec("UPDATE deal_rules SET keepa_tokens=200, keepa_refill_at=NULL WHERE user_id=1");
  await D.matchPub(1, add('5000000000003', 25)); chk(kc === 1, 'a deal under your profit/ROI rules never uses Keepa tokens');
  const v = db.prepare("SELECT fees, profit, roi FROM deal_items WHERE ean='5000000000001'").get(); chk(v.fees === 8.16 && v.profit === 8.51 && v.roi === 85.1, 'VAT registered: £30/1.2 − £8 fees +2% DST − £10/1.2 = £' + v.profit + ', ROI ' + v.roi + '%');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
