const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let CANDS = {}; const S = { catalog: async (uid, q) => { if (q.ean) return CANDS['ean:' + q.ean] || []; const k = Object.keys(CANDS).find(k => !k.startsWith('ean:') && q.keywords && q.keywords.toLowerCase().includes(k)); return k ? CANDS[k] : []; },
  buyBox: async (u, m, a) => ({ prices: Object.fromEntries(a.map(x => [x, 90])) }), fees: async (u, m, l) => Object.fromEntries(l.map(x => [x.asin, 15])), offerCount: async () => ({ total: 4, fba: 3 }) };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => S, discordPost: async () => ({ ok: true }) });
const hosts = []; let serp = 0; let SERP = null;
global.fetch = async (u) => { const h = new URL(u).hostname; hosts.push(h);
  if (/slashd\.app/.test(h)) return { ok: false, status: 302, headers: { get: k => k === 'location' ? 'https://www.argos.co.uk/product/' + (u.match(/l\/(\d+)/) || [, '1'])[1] : null } };
  if (/serpapi\.com/.test(h)) { serp++; return { ok: true, status: 200, json: async () => SERP }; }
  return { ok: false, status: 404, json: async () => ({}), text: async () => '', headers: { get: () => null } }; };
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); D.argosSet(1, { key: 'k', budget: 3 });
const add = (url, title, ean, price = 50) => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,ean,shop_name,seen_at) VALUES(1,?,?,?,?,'Argos',?)").run(url, title, price, ean || null, new Date().toISOString()); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
(async () => {
  CANDS['ean:3165140451659'] = [{ asin: 'B001E4EJ5S', title: 'Bosch Router POF 1200 AE', brand: 'Bosch', specs: {} }];
  // 1. barcode in the alert
  const a = add('https://slashd.app/l/1', 'Bosch POF 1200 AE Router', '3165140451659'); await D.matchPub(1, a);
  chk(row(a).match === 'barcode' && row(a).ean_source === 'alert' && serp === 0, '1. barcode in the alert → exact match, no SerpApi');
  // 2. strong title match → no SerpApi
  CANDS['vortx'] = [{ asin: 'B0TOWER001', title: 'Tower T17174 Vortx 4.3L Air Fryer Black', brand: 'Tower', specs: {} }];
  const b = add('https://slashd.app/l/2', 'Tower T17174 Vortx 4.3L Air Fryer'); await D.matchPub(1, b);
  chk(row(b).asin === 'B0TOWER001' && row(b).match === 'name' && serp === 0, '2. clear title match → matched on title, no SerpApi');
  // 3. unsure (title only partly matches) → SerpApi EAN → barcode
  CANDS['air fryer digital'] = [{ asin: 'B0WRONG001', title: 'Salter Digital Air Fryer 5L Steel Grey Family Size', brand: 'Salter', specs: {} }];
  CANDS['ean:5054061000001'] = [{ asin: 'B0SALTER55', title: 'Salter EK5555 Digital Air Fryer 5L', brand: 'Salter', specs: {} }];
  SERP = { shopping_results: [{ source: 'Argos', title: 'Salter Digital Air Fryer 5L', gtin: '5054061000001' }] };
  const c = add('https://slashd.app/l/3', 'Salter EK5555 Air Fryer Digital 5 Litre Black Edition'); await D.matchPub(1, c);
  chk(serp === 1 && row(c).ean === '5054061000001' && row(c).match === 'barcode' && row(c).asin === 'B0SALTER55', '3. unsure on title → SerpApi found the EAN → exact barcode match (' + row(c).asin + ')');
  // 4. same product again → cache, no SerpApi
  const d = add('https://slashd.app/l/3?x', 'Salter EK5555 Air Fryer Digital 5 Litre Black Edition'); await D.matchPub(1, d);
  chk(serp === 1 && row(d).ean_source === 'cache' && row(d).match === 'barcode', '4. same product again → barcode from the cache, SerpApi count unchanged');
  // 5. unsure but can't make money → no paid search
  const e = add('https://slashd.app/l/5', 'Salter EK5555 Air Fryer Digital 5 Litre Black Edition Plus', null, 120); await D.matchPub(1, e);
  chk(serp === 1, '5. £120 against a £90 Buy Box: not worth a search, SerpApi not used');
  chk(!hosts.some(h => /argos\.co\.uk/.test(h)), 'Argos is never opened (hosts: ' + [...new Set(hosts)].join(', ') + ')');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
