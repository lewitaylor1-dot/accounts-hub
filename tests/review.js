const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT)'); db.exec("INSERT INTO settings VALUES(1,'https://discord.test/x')");
const posts = []; const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async (u, b) => { posts.push(b); return { ok: true }; } });
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
D.gateOf({}, {}); db.prepare('SELECT 1').get(); // module ready
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET ai_key='test-key', ai_auto=1, ai_budget=3, keepa_key='test-keepa', keepa_tokens=100, min_drops=10, drops_days=30 WHERE user_id=1");
const t = new Date().toISOString(); let n = 0;
const add = (o) => { n++; db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,fees,status,seen_at,hold,drops30,drops90) VALUES(1,?,?,?,?,?,?,?,?,?,?,?,'new',?,?,?,?)")
  .run('https://shop.test/p' + n, o.title, 10, o.asin, o.title, o.match || 'name', o.conf, 5, 40, 20, 5, t, o.hold || null, o.drops30 ?? null, o.drops90 ?? null); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const A = add({ title: 'Alpha Serum 30ml', asin: 'B0000000A1', conf: 72, hold: 'Name match only 72% confident', drops30: 20 });
const B = add({ title: 'Bravo Cream 50ml', asin: 'B0000000B1', conf: 60, hold: 'Name match only 60% confident', drops30: 20 });
const C = add({ title: 'Charlie Gel 100ml', asin: 'B0000000C1', conf: 70, hold: 'Name match only 70% confident', drops30: 20 });
const K = add({ title: 'Delta Shampoo 250ml', asin: 'B0000000D1', match: 'barcode', conf: 95 }); // Keepa never checked
let keepaCalls = 0, aiCalls = 0;
global.fetch = async (url, opt) => {
  if (String(url).includes('api.keepa.com')) { keepaCalls++; return { ok: true, status: 200, json: async () => ({ tokensLeft: 90, products: [{ monthlySold: 300, stats: { salesRankDrops30: 15, salesRankDrops90: 40, current: [], avg90: [] } }] }) }; }
  if (String(url).includes('api.anthropic.com')) { aiCalls++; const body = JSON.parse(opt.body); const p = JSON.stringify(body.messages[0].content); const v = /Charlie/.test(p) ? 'different' : 'same';
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ verdict: v, why: v === 'same' ? 'Same brand, product and size' : 'Amazon listing is the 3-pack', variant_word: v === 'different' ? 'pack' : '' }) }] }) }; }
  return { ok: false, status: 404, json: async () => ({}) };
};
(async () => {
  await D.reviewTick();
  const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
  const a = row(A), b = row(B), c = row(C), k = row(K);
  chk(a.ai_check === 'same' && a.conf >= 85 && !a.hold && a.alerted_at, 'held 72% match · Claude says same → 87% → sent as DEAL FOUND');
  chk(b.ai_check === 'same' && !b.hold && b.alerted_at, 'held 60% match · Claude says same → sent as DEAL FOUND (no manual check)');
  chk(c.status === 'wrong' && /3-pack/.test(c.wrong_ai || ''), 'Claude says different → marked Wrong match with the reason');
  chk(k.drops30 === 15 && k.alerted_at, 'Keepa never checked → checked now (15 drops) → sent');
  chk(keepaCalls === 1, 'Keepa asked only for the deal missing its figures (' + keepaCalls + ')');
  const posted = posts.map(p => p.embeds && p.embeds[0] && p.embeds[0].title || ''); chk(posts.length === 3, 'three DEAL FOUND posts (' + posts.length + ')');
  const ai1 = aiCalls; await D.reviewTick(); chk(aiCalls === ai1 && keepaCalls === 1, 'second pass: nothing asked again');
  // out of Keepa tokens: waits
  const K2 = add({ title: 'Echo Wash 500ml', asin: 'B0000000E1', match: 'barcode', conf: 95 }); db.exec('UPDATE deal_rules SET keepa_tokens=3');
  await D.reviewTick(); chk(keepaCalls === 1 && row(K2).drops30 == null && !row(K2).keepa_at, 'Keepa out of tokens → waits, tries when they refill');
  db.exec('UPDATE deal_rules SET keepa_tokens=60'); await D.reviewTick(); chk(keepaCalls === 2 && row(K2).alerted_at, '...tokens back → checked and sent');
  console.log(ok ? 'PASS' : 'FAIL');
})();
