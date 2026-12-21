const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async () => ({ ok: true }) });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET keepa_key='k', keepa_tokens=300 WHERE user_id=1");
D.finderView(1); db.exec("UPDATE deal_finder SET enabled=1 WHERE user_id=1");
if (!db.prepare('SELECT 1 FROM deal_finder_shops WHERE user_id=1 AND enabled=1').get()) db.exec("INSERT INTO deal_finder_shops(user_id,name,tpl,enabled) VALUES(1,'Argos','https://www.argos.co.uk/search/{q}/',1)");
let q = 0; global.fetch = async (u) => { if (/keepa\.com\/query/.test(u)) { q++; return { ok: false, status: 429, json: async () => ({ tokensLeft: -12, refillIn: 240000 }) }; } return { ok: false, status: 404, json: async () => ({}) }; };
const fe = () => db.prepare('SELECT last_error, last_at FROM deal_finder WHERE user_id=1').get();
(async () => {
  await D.finderRun(1, true); chk(q === 1 && /Out of Keepa tokens \(more in ~4 min\)/.test(fe().last_error) && !fe().last_at, '429 → "out of tokens, more in ~4 min", run not counted · ' + fe().last_error);
  await D.finderRun(1, true); chk(q === 1 && /Waiting for Keepa tokens/.test(fe().last_error), 'next try waits for the refill instead of asking Keepa again');
  db.exec("UPDATE deal_rules SET keepa_tokens=300, keepa_refill_at=NULL WHERE user_id=1");
  for (let i = 0; i < 160; i++) db.prepare("INSERT INTO deal_sources(user_id,name,url,finder_id,added_at,enabled) VALUES(1,'Keepa · x','https://x.test/' + ?,1,'t',1)").run(i);
  await D.finderRun(1, true); chk(q === 1 && /160 shop searches/.test(fe().last_error), '160 shop searches still queued: no new Keepa products (saves tokens)');
  db.exec("DELETE FROM deal_sources WHERE finder_id IS NOT NULL");
  db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,profit,roi,status,seen_at) VALUES(1,'https://s.test/1','A',10,'B0DUE00001',6,40,'new',?)").run(new Date().toISOString());
  await D.finderRun(1, true); chk(q === 1 && /1 profitable deal still need/.test(fe().last_error), 'a profitable deal waiting for its Keepa check comes first: finder waits');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
