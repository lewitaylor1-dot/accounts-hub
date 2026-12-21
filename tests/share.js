const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,'https://discord.com/api/webhooks/1/main',NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const posts = []; const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async (u, b) => { posts.push({ u, b }); return { ok: true }; } });
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); db.exec("UPDATE deal_rules SET min_drops=NULL WHERE user_id=1");
let bad = false; try { D.shareSet(1, 'https://example.com/x'); } catch (e) { bad = true; } chk(bad, 'only a Discord webhook is accepted');
D.shareSet(1, 'https://discord.com/api/webhooks/2/shared'); chk(posts.some(p => /shared$/.test(p.u) && /Connected/.test(p.b.content)), 'saving it posts a "connected" note to the shared channel');
db.exec("INSERT INTO deal_sources(user_id,name,url,finder_id,added_at) VALUES(1,'Keepa · Argos','https://www.argos.co.uk/search/x',5,'t')"); const fs = Number(db.prepare('SELECT max(id) i FROM deal_sources').get().i);
const t = new Date().toISOString(); let n = 0;
const add = (src) => { n++; db.prepare("INSERT INTO deal_items(user_id,source_id,url,title,price,asin,amz_title,match,conf,profit,roi,bb,bb90,fees,offers,status,seen_at,ai_check,shop_age) VALUES(1,?,?,?,10,?,?,'barcode',95,8,80,25,25,5,3,'new',?,'same','2000-01-01T00:00:00Z')").run(src, 'https://shop.test/' + n, 'Thing ' + n, 'B0SHARE00' + n, 'Thing ' + n, t); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
(async () => {
  posts.length = 0; await D.maybeAlertPub(1, add(null)); await D.maybeAlertPub(1, add(fs));
  const main = posts.filter(p => /main/.test(p.u)), sh = posts.filter(p => /shared$/.test(p.u));
  chk(main.length === 2 && sh.length === 2, 'each deal goes to your channel and the shared one (' + main.length + ' + ' + sh.length + ')');
  chk(/DEAL FOUND/.test(sh[0].b.embeds[0].author.name) && /KEEPA LEAD/.test(sh[1].b.embeds[0].author.name), 'shared posts labelled DEAL FOUND / KEEPA LEAD');
  chk(sh.every(p => !p.b.embeds[0].fields.some(f => /Your taste/.test(f.name)) && !/DEAL FOUND · 💰/.test(p.b.embeds[0].author.name) && !/hub/i.test(p.b.embeds[0].footer.text)), 'your taste score and hub notes left out of the shared copy');
  D.shareSet(1, ''); posts.length = 0; await D.maybeAlertPub(1, add(null)); chk(posts.length === 1, 'stop sharing: only your channel');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
