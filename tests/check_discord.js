const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const posts = []; let mid = 100; const REACT = {}; const patches = []; const reacts = [];
const discordPost = async (url, body) => { posts.push({ url, body }); return { ok: true, msg: /wait=true/.test(url) ? { id: String(++mid), channel_id: '77' } : null }; };
global.fetch = async (u, o = {}) => { if (/\/reactions\//.test(u)) { reacts.push(u); return { ok: true, status: 204, json: async () => ({}) }; }
  if (o.method === 'PATCH') { patches.push({ u, b: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({}) }; }
  const m = /channels\/77\/messages\/(\d+)$/.exec(u); if (m) return { ok: true, status: 200, json: async () => ({ id: m[1], reactions: REACT[m[1]] || [{ emoji: { name: '✅' }, count: 1, me: true }] }), headers: { get: () => null } };
  return { ok: true, status: 200, json: async () => ({}), text: async () => '', headers: { get: () => null } }; };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("INSERT INTO deal_discord(user_id, token, bot_name) VALUES(1, 't', 'HubLeads')");
const add = (title, profit, conf, extra = '') => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,bb,fees,profit,roi,conf,match,status,seen_at,shop_age) VALUES(1,?,?,50,?,?,90,15,?,30,?,'name','new',?,'2015-01-01')").run('https://shop.test/' + title, title, 'B0' + title.slice(0, 8).toUpperCase().padEnd(8, 'X'), title + ' (Amazon)', profit, conf, new Date().toISOString()); const id = Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); return id; };
const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
(async () => {
  let e = null; try { D.checkSet(1, { url: 'https://evil.test/x' }); } catch (x) { e = x.message; } chk(/not a Discord webhook/.test(e), 'rejects a non-Discord address');
  D.checkSet(1, { url: 'https://discord.com/api/webhooks/1/abc', daily: 3 }); await new Promise(r => setTimeout(r, 5)); posts.length = 0;
  const ids = [add('Huge', 120, 40), add('Big', 60, 60), add('Mid', 20, 70), add('Small', 2, 80), add('Tiny', 0.5, 90)];
  for (const id of ids) { D.maybeAlertPub(1, id); await new Promise(r => setTimeout(r, 30)); }
  chk(row(ids[0]).hold && /Name match/.test(row(ids[0]).hold), 'held: ' + row(ids[0]).hold);
  await D.maybeAlertPub(1, ids[0]); await new Promise(r => setTimeout(r, 20));
  chk(posts.length === 3, 'posted the moment they were held, daily cap of 3 respected, never twice (' + posts.length + ' posted)');
  const titles = posts.map(p => p.body.embeds[0].description.split('\n')[0]); chk(/Huge/.test(titles[0]) && /Big/.test(titles[1]) && /Mid/.test(titles[2]), 'in the order they were held: ' + titles.map(t => t.replace('**Shop:** ', '')).join(', '));
  chk(posts.every(p => /wait=true/.test(p.url) && p.body.username === 'Deal Check' && /React ✅/.test(p.body.embeds[0].footer.text)), 'check posts carry reaction help');
  await new Promise(r => setTimeout(r, 1300)); chk(reacts.length === 9, 'bot adds ✅ ❌ 🔀 to each post');
  chk(row(ids[3]).check_msg == null, '4th held lead over the daily cap: not posted');
  const huge = row(ids[0]), big = row(ids[1]), mid2 = row(ids[2]);
  REACT[huge.check_msg] = [{ emoji: { name: '✅' }, count: 2, me: true }]; REACT[big.check_msg] = [{ emoji: { name: '🔀' }, count: 2, me: true }]; REACT[mid2.check_msg] = [{ emoji: { name: '✅' }, count: 1, me: true }, { emoji: { name: '❌' }, count: 2, me: true }];
  posts.length = 0; await D.checkTick(1, 't'); await new Promise(r => setTimeout(r, 30));
  chk(row(ids[0]).check_done === 'right' && row(ids[0]).ok_by === 'you' && row(ids[0]).hold == null, '✅ → approved, hold cleared');
  chk(row(ids[1]).check_done === 'wrong' && row(ids[1]).status === 'wrong', '🔀 → wrong match');
  chk(row(ids[2]).check_done === 'no' && row(ids[2]).status === 'no', '❌ → not for me');
  chk(patches.length === 3 && patches.some(p => /^✅ Right match/.test(p.b.embeds[0].title)) && patches.every(p => /webhooks\/1\/abc\/messages\/\d+$/.test(p.u)), 'posts edited to show the decision');
  chk(!posts.some(p => /wait=true/.test(p.url)), 'no new check posts: daily cap reached');
  const v = D.checkView(1); chk(v.today === 3 && v.waiting === 0 && v.done.right === 1, 'panel counts: ' + JSON.stringify(v));
  D.checkSet(1, { daily: 10 }); db.exec("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,bb,fees,profit,roi,conf,match,status,seen_at,shop_age) VALUES(1,'https://shop.test/low','Low',50,'B0LOWXXXXX','Low',90,15,0.5,30,40,'name','new','" + new Date().toISOString() + "','2015-01-01')");
  const lo = Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); posts.length = 0; await D.maybeAlertPub(1, lo); await new Promise(r => setTimeout(r, 20)); chk(!posts.length && row(lo).check_msg == null, 'under min profit: not posted');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
