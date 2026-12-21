const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,'https://discord.com/api/webhooks/9/main',NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const posts = []; const calls = []; let PLAN = {};
const discordPost = async (url, body) => { posts.push({ url, body }); return { ok: true, msg: /wait=true/.test(url) ? { id: String(1000 + posts.length), channel_id: '77' } : null }; };
global.fetch = async (u, o = {}) => {
  if (/anthropic/.test(u)) { const b = JSON.parse(o.body); const txt = b.messages[0].content[0].text; const key = Object.keys(PLAN).find(k => txt.includes(k)); const step = PLAN[key] || {}; calls.push({ model: b.model, key, imgs: b.messages[0].content.filter(x => x.type === 'image').map(x => x.source.url) });
    const v = b.model.includes('haiku') ? step.h : step.s; return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ verdict: v, why: 'because ' + v, variant_word: null }) }], usage: { input_tokens: 2000, output_tokens: 100 } }) }; }
  return { ok: true, status: 200, json: async () => ({}), text: async () => '', headers: { get: () => null } }; };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET ai_key='k', ai_auto=1, ai_budget=3");
const add = (title, asin = null) => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,asin,amz_title,bb,fees,profit,roi,conf,match,status,seen_at,shop_age,image,amz_image) VALUES(1,?,?,50,?,?,90,15,20,40,60,'name','new',?,'2015-01-01','https://shop.test/a.jpg','https://m.media-amazon.com/images/I/abc._AC_SL1500_.jpg')").run('https://shop.test/' + Math.random(), title, asin || ('B0' + title.replace(/\W/g, '').slice(0, 8).toUpperCase().padEnd(8, 'X')), title + ' Amazon', new Date().toISOString()); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
const go = async id => { await D.maybeAlertPub(1, id); await new Promise(r => setTimeout(r, 40)); };
(async () => {
  PLAN = { 'Alpha': { h: 'same' }, 'Bravo': { h: 'unsure', s: 'same' }, 'Charlie': { h: 'unsure', s: 'unsure' }, 'Delta': { h: 'different' } };
  const a = add('Alpha kettle'); await go(a); chk(row(a).ai_check === 'same' && row(a).alerted_at && calls.length === 1 && calls[0].model === 'claude-haiku-5-5', 'held → Haiku says same → DEAL FOUND straight away, one cheap call');
  const b = add('Bravo toaster'); await go(b); chk(row(b).ai_check === 'same' && row(b).alerted_at && calls.slice(-2).map(c => c.model).join() === 'claude-haiku-5-5,claude-sonnet-5-5', 'Haiku unsure → Sonnet closer look says same → alerted');
  chk(calls[calls.length - 1].imgs.some(u => /_SL600_/.test(u)), 'closer look uses bigger Amazon photo');
  const c = add('Charlie blender'); await go(c); const pc = posts.filter(p => /main/.test(p.url)).pop();
  chk(row(c).ai_check === 'unsure2' && row(c).alerted_at && /Claude unsure/.test(JSON.stringify(pc.body)), 'still unsure after the closer look → DEAL FOUND with ⚠️ Claude unsure');
  const d = add('Delta mixer'); await go(d); chk(row(d).status === 'wrong' && !row(d).alerted_at, 'Haiku says different → marked wrong match, not alerted');
  const n0 = calls.length; const a2 = add('Alpha kettle', row(a).asin); await go(a2); chk(calls.length === n0 && row(a2).ai_check === 'same' && /checked before/.test(row(a2).ai_why), 'same product from another monitor → verdict reused, no new call');
  const sp = db.prepare('SELECT usd, n FROM ai_spend').get(); chk(sp.n === 6 && Math.abs(sp.usd - (4 * 0.0025 + 2 * 0.0075)) < 1e-9, 'spend tracked: ' + sp.n + ' calls, $' + sp.usd.toFixed(4));
  const kinds = Object.fromEntries(db.prepare('SELECT kind, n FROM ai_spend_kind').all().map(k => [k.kind, k.n])); chk(kinds.check === 4 && kinds.second === 2, 'spend split by what it was for: ' + JSON.stringify(kinds));
  // a Haiku "unsure" with no room left for the closer look isn't paid for again until tomorrow
  const nu = calls.length; db.exec("UPDATE deal_rules SET ai_budget=" + (sp.usd + 0.001)); PLAN['India'] = { h: 'unsure', s: 'same' };
  const i1 = add('India heater'); await go(i1); const afterFirst = calls.length; chk(row(i1).ai_check === 'unsure' && afterFirst === nu + 1, 'Haiku unsure, no room for Sonnet: stays unsure');
  db.exec("UPDATE deal_rules SET ai_budget=5"); await go(i1); await go(i1); chk(calls.length === afterFirst, 'not checked again the same day (was paid for over and over)');
  db.prepare('UPDATE deal_items SET ai_at=? WHERE id=?').run(new Date(Date.now() - 25 * 3600e3).toISOString(), i1); await go(i1); chk(calls.length > afterFirst && row(i1).ai_check === 'same', 'a day later: one more look');
  db.exec("UPDATE deal_rules SET ai_budget=0.02, check_hook='https://discord.com/api/webhooks/1/abc'"); PLAN['Echo'] = { h: 'same' }; const n1 = calls.length;
  const e = add('Echo grill'); await go(e); chk(calls.length === n1 && row(e).hold && row(e).check_msg, 'over the $ limit: no Claude call, held lead posted to the Discord check channel');
  // scheduled Claude run on the plan: no API calls at all
  db.exec("UPDATE deal_rules SET ai_budget=0"); const n2 = calls.length; posts.length = 0;
  const f = add('Foxtrot fan'), g = add('Golf iron'), h = add('Hotel lamp'); for (const x of [f, g, h]) await go(x);
  chk(calls.length === n2 && [f, g, h].every(x => row(x).hold && !row(x).ai_check), '$0 limit: no API calls, leads held');
  const B = D.reviewBatch(1, 8); chk(B.items.length === 4 && B.items.every(x => x.amz_title && 'specs' in x) && B.left >= 3, 'review page batch: ' + B.items.map(x => x.id).join(',') + ' · ' + B.left + ' waiting');
  chk(D.reviewBatch(1, 8).items.length === 0, 'same leads not handed out again for 3 hours');
  const res = await D.reviewIn(1, [{ id: f, verdict: 'same', why: 'photos and model match' }, { id: g, verdict: 'different', why: '2-pack vs single' }, { id: h, verdict: 'unsure', why: 'colour not shown' }, { id: 99999, verdict: 'same' }]);
  await new Promise(r => setTimeout(r, 60));
  chk(res.done === 3 && row(f).alerted_at && row(g).status === 'wrong' && row(h).ai_check === 'unsure2' && row(h).alerted_at, 'verdicts in: same → DEAL FOUND, different → wrong, unsure → DEAL FOUND with warning');
  chk(calls.length === n2, 'still no API calls');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
