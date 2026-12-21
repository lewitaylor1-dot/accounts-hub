const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,'https://discord.test/x','sec')");
db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY, is_admin INT)'); db.exec('INSERT INTO users VALUES(1,1)');
const posts = []; const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async (u, b) => { posts.push(b); return { ok: true }; } });
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const T = D.taste;
const v = T.view(1);
chk(v.ready && v.n > 800 && v.bought > 120, 'seeded from Jasmin\'s sheet on first start: ' + v.n + ' leads, ' + v.bought + ' bought');
chk(v.likes.brands.some(b => b.v === 'worx') && v.likes.brands.some(b => b.v === 'logitech'), 'likes Worx and Logitech: ' + v.likes.brands.slice(0, 6).map(b => b.v + ' ' + b.b + '/' + b.n).join(', '));
chk(['ninja','ryobi','hp','msi','philips','tonies'].every(b => v.likes.brands.some(x => x.v === b)) && !v.dislikes.brands.length, 'Ninja, Ryobi, HP, MSI, Philips, tonies counted as brands you buy, none held against');
chk(!v.holds.some(h => h.k === 'brand'), 'no brand is ever held');
const nj = T.score(1, { shop: 'ninjakitchen', brand: 'ninja', roi: 30, cost: 120, sellers: 5, target: 170, a90: 168 }); chk(nj.score >= 55 && !nj.hold && nj.why.some(w => /Ninja/.test(w)), 'a Ninja lead at its usual price scores ' + nj.score + ' · ' + nj.why.join('; '));
chk(v.holds.some(h => h.k === 'spike'), 'learnt hold: ' + v.holds.map(h => h.v + ' (' + h.b + '/' + h.n + ')').join(', '));
chk(v.why.length && /price/.test(v.why[0][0]), 'his top reason for passing: ' + v.why.slice(0, 3).map(w => w[0] + ' ' + w[1]).join(', '));
const good = T.score(1, { shop: 'worx', brand: 'worx', roi: 32, cost: 45, sellers: 4, target: 90, a90: 92 });
const bad = T.score(1, { shop: 'boots', brand: 'tonies', roi: 22, cost: 13, sellers: 2, target: 26, a90: 15 });
chk(good.score >= 70 && !good.hold, 'Worx at its 90-day price scores ' + good.score + ' · ' + good.why.join('; '));
chk(/90-day/.test(bad.hold || ''), 'tonies 75% over its 90-day avg is held for the price (score ' + bad.score + '): ' + bad.hold);
const fd = T.fromDeal({ url: 'https://www.currys.co.uk/products/x', amz_title: 'Logitech MX Keys', roi: 30, price: 50, offers: 5, bb: 80, bb90: 82 });
chk(fd.shop === 'currys' && fd.brand === 'logitech', 'a hub deal reads as shop currys, brand logitech');
const pr = T.prompt(1, { shop_name: 'Currys', amz_title: 'Logitech MX Keys', price: 50, bb: 80, bb90: 82, roi: 30, profit: 15, offers: 5, sales: 300 });
chk(/BOUGHT/.test(pr) && /HIS COMMENT/.test(pr) && (pr.match(/\n- /g) || []).length >= 25, 'Claude gets his real buys and passes with comments (' + (pr.match(/\n- /g) || []).length + ' examples)');
// a deal going through the rules
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET ai_key='k', ai_auto=1 WHERE user_id=1");
let ai = 0; global.fetch = async (url, opt) => { if (String(url).includes('anthropic')) { ai++; const p = JSON.parse(opt.body).messages[0].content; const pass = /Ninja Grill/.test(p);
  return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ verdict: pass ? 'pass' : 'buy', why: pass ? 'Ninja rarely sells for you and 12 sellers' : 'Like your Worx buys' }) }] }) }; } return { ok: false, status: 404, json: async () => ({}) }; };
const t = new Date().toISOString(); let n = 0;
const add = o => { n++; db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,bb90,fees,offers,status,seen_at,ai_check) VALUES(1,?,?,?,?,?,'barcode',95,?,?,?,?,5,?,'new',?,'same')")
  .run(o.url, o.t, o.price, 'B0TEST000' + n, o.t, o.profit, o.roi, o.bb, o.bb90, o.offers, t); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const W = add({ url: 'https://www.worx.com/uk/a', t: 'WORX WX550 Cordless Saw', price: 45, bb: 80, bb90: 82, profit: 14, roi: 31, offers: 4 });
const S = add({ url: 'https://www.boots.com/b', t: 'tonies Squirtle Audio Character', price: 12.74, bb: 26.39, bb90: 14.99, profit: 5, roi: 40, offers: 1 });
const N = add({ url: 'https://www.argos.co.uk/c', t: 'Ninja Grill AG301UK', price: 120, bb: 170, bb90: 168, profit: 26, roi: 22, offers: 12 });
(async () => {
  for (const id of [W, S, N]) await D.maybeAlertPub(1, id); await new Promise(r => setTimeout(r, 50));
  const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
  const w = row(W), s = row(S), x = row(N);
  chk(w.alerted_at && w.taste >= 65 && !w.ai_taste, 'Worx deal sent · taste ' + w.taste + ' (no Claude taste call: off to save cost)');
  const emb = posts.find(p => /WORX/.test(p.embeds[0].title)); chk(emb && emb.embeds[0].fields.some(f => /Your taste/.test(f.name) && /\/100/.test(f.value)), 'DEAL FOUND post shows Your taste');
  chk(!s.alerted_at && /Learnt from your buys/.test(s.hold || ''), 'tonies held for the VA: ' + s.hold);
  chk(x.alerted_at && !x.ai_taste, 'Ninja (a brand you buy) sent without a Claude taste call');
  chk(ai === 0, 'Claude not asked for taste at all (' + ai + ')');
  // weekly re-read through the sheet script
  db.exec("UPDATE settings SET taste_url='https://script.google.com/macros/s/x/exec' WHERE user_id=1");
  const csv = require('fs').readFileSync('/home/claude/amazon-hub/seed/va-leads.csv', 'utf8'); const table = T.parseCsv(csv); table.push(['12/15/26', 'worx', 'https://www.worx.com/uk/new', 'B0NEWWORX1', 'WORX Hedge Trimmer', 'yes', '3', '50+/mo', '35%', '', '£40', '£70', '', '£70', '£71', '', '', 'Good', 'Y', '']);
  global.fetch = async (url, opt) => { const b = JSON.parse(opt.body); return { ok: true, status: 200, json: async () => b.action === 'read' && b.secret === 'sec' ? { ok: true, values: table } : { ok: false, error: 'no' } }; };
  const r = await D.tasteRead(1, true); chk(r && r.leads === v.n + 1 && T.view(1).bought === v.bought + 1, 'weekly read through the VA sheet script: ' + (r && r.leads) + ' leads, the new Y counted'); chk(T.view(1).likes.brands.some(b => b.v === 'ninja'), 'your brands kept after a re-read');
  const again = await D.tasteRead(); chk(again === null, 'not read again within the week');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
