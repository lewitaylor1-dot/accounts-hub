// Monitors alerts go to their own Discord channel when one is set; other OA alerts keep using the OA channel
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:'); db.exec("CREATE TABLE settings(user_id INT PRIMARY KEY, discord_url TEXT, sheet_secret TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); INSERT INTO settings(user_id, discord_url) VALUES(1, 'https://discord.com/api/webhooks/1/main')");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const now = () => new Date().toISOString(); const posts = []; const meta = {};
const retailerOf = u => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return { domain: h, name: h.split('.')[0] }; } catch (e) { return null; } };
const OA = require('/home/claude/amazon-hub/oa.js')({ db, now, metaGet: k => meta[k], metaSet: (k, v) => { meta[k] = v; }, discordPost: async (u, b) => { posts.push({ u, b }); return { ok: true }; }, retailerOf });
const MON = require('/home/claude/amazon-hub/monitors.js')({ db, now, addWatch: (u, b) => OA.captureLead(u, b) });
MON.setCfg(1, { maxDrop: 60 });
MON.importFile(1, { items: [{ asin: 'B000000001', title: 'Thing One', target_cost: 10, status: 'watching', shops: [{ retailer: 'Ryman', url: 'https://www.ryman.co.uk/thing-one', cost_now: 12 }] }] });
OA.captureLead(1, { url: 'https://www.toolstation.com/other', title: 'Other lead', target: 20, why: 'price' });
const id = u => db.prepare('SELECT id FROM oa_leads WHERE url=?').get(u).id;
const hit = async (u, price) => { posts.length = 0; await OA.check(1, { id: id(u), price, buyable: 'yes', reason: 'in stock', promos: [] }); await OA.check(1, { id: id(u), price, buyable: 'yes', reason: 'in stock', promos: [], confirm: true }); return posts.filter(p => p.b.embeds); };
(async () => {
  chk(OA.setMonHook(1, 'https://example.com/x').ok === false, 'a non-Discord link is refused');
  let p = await hit('https://www.ryman.co.uk/thing-one', 9.5); chk(p.length && p.every(x => x.u.endsWith('/main')), 'no Monitors channel yet: goes to the OA channel');
  chk(OA.setMonHook(1, 'https://discord.com/api/webhooks/2/monitors').ok && OA.monHookSet(1), 'Monitors channel saved');
  db.prepare('UPDATE oa_leads SET alerted_at=NULL, alerted_price=NULL').run();
  p = await hit('https://www.ryman.co.uk/thing-one', 9.4); chk(p.length && p.every(x => x.u.endsWith('/monitors')), 'Monitors item -> only the Monitors channel');
  chk(p[0] && /^MONITOR · AT YOUR PRICE/.test(p[0].b.embeds[0].title) && /SAS/.test(JSON.stringify(p[0].b.embeds[0].fields)), 'titled MONITOR · AT YOUR PRICE, with Amazon/SAS/Keepa links: ' + (p[0] && p[0].b.embeds[0].title));
  p = await hit('https://www.toolstation.com/other', 19); chk(p.length && p.every(x => x.u.endsWith('/main')), 'a lead not on the Monitors list still goes to the OA channel');
  chk(OA.setMonHook(1, '').ok && !OA.monHookSet(1), 'can be switched off');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
