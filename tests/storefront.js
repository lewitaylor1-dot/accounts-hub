const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE settings(user_id INT, discord_url TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT, is_admin INTEGER)"); db.exec("INSERT INTO users VALUES(1,'lewis',1)");
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({ fees: async (uid, m, l) => Object.fromEntries(l.map(x => [x.asin, Math.round(x.price * 0.3 * 100) / 100])) }), discordPost: async () => ({ ok: true }) });
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const dec = s => JSON.stringify(D.sfDecode(s, 'B0DH6W8SWJ'));
const t1 = D.sfDecode('BOOTS_28.07_77.95_10_9491'); chk(t1.kind === 'shop' && t1.shop === 'Boots' && t1.cost === 28.07 && t1.target === 77.95 && t1.qty === 10, 'BOOTS_28.07_77.95_10_9491 → Boots, £28.07, 10 units');
const t2 = D.sfDecode('COSTCO_1099_1450.52_4_'); chk(t2.shop === 'Costco' && t2.cost === 1099 && t2.qty === 4, 'COSTCO_1099_1450.52_4_ → Costco £1,099 ×4');
const t3 = D.sfDecode('amzn.gr.LG_1241_1743.14_4_-JVJx1oValR-LN'); chk(t3.code === 'LG' && t3.cost === 1241 && t3.kind === 'unknown', 'Amazon-resale prefix and suffix stripped → code LG (unknown, to learn)');
const t4 = D.sfDecode('A2A_10.19_31.39_180_'); chk(t4.kind === 'a2a', 'A2A → Amazon-to-Amazon');
const t5 = D.sfDecode('ZAPPIES_LTD_21.9_49.49-Rr1yGb-'); chk(t5.kind === 'wholesale' && t5.code === 'ZAPPIES LTD', 'ZAPPIES_LTD → wholesale');
const t6 = D.sfDecode('B07RY2VG7Q-7.42', 'B07RY2VG7Q'); chk(t6.code === null && t6.cost === 7.42, 'ASIN-7.42 → cost only');
const t7 = D.sfDecode('B008E4O85C-HY2-2026-SKU1', 'B008E4O85C'); chk(t7.kind === 'skip', 'ASIN-HY2-2026-SKU1 → nothing to go on');
chk(D.sfDecode('RETURN_B09P3SBQ8W_LIKENEW').kind === 'skip', 'RETURN… skipped');
const t8 = D.sfDecode('H_J_42_99.99_30_'); chk(t8.code === 'H J' && t8.cost === 42 && t8.qty === 30, 'H_J_42_99.99_30_ → code "H J", £42 ×30');
const t9 = D.sfDecode('M&S_12_30_5_'); chk(t9.shop === 'M&S', 'M&S → M&S');
// seeded sellers
const n = db.prepare('SELECT COUNT(*) n FROM sf_sellers WHERE user_id=1').get().n; chk(n === 43, 'your 43 storefronts are on the list (' + n + ')');
// a lookup comes in
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); D.finderView(1);
const shops = db.prepare('SELECT name FROM deal_finder_shops WHERE user_id=1').all().map(x => x.name);
(async () => {
  const due = D.sfDue(1); chk(due.length === 6, '6 sellers per portal run (' + due.length + ')');
  const rows = [
    { asin: 'B000BOOTS1', sku: 'BOOTS_4.50_12.99_20_1234', price: '£ 12.99', title: 'Garnier Micellar Water 400ml' },
    { asin: 'B000UNKN01', sku: 'BD_3.00_9.99_50_', price: '£ 9.99', title: 'Mystery Shampoo 250ml' },
    { asin: 'B000A2A001', sku: 'A2A_10_20_5_', price: '£ 20.00', title: 'Lego Set' },
    { asin: 'B000NOMAR1', sku: 'BOOTS_9_10_5_', price: '£ 10.00', title: 'Tight margin item' },
    { asin: 'B000SKIP01', sku: 'B000SKIP01-HY2-2026-SKU1', price: '£ 5.00', title: 'No info' }];
  await D.storefront(1, { sellerId: due[0].sellerId, status: 'ok', name: 'SFBT LTD', rows });
  const items = db.prepare('SELECT asin, code, cost, qty, lead_note FROM sf_items').all(); const by = Object.fromEntries(items.map(i => [i.asin, i]));
  chk(items.length === 5, '5 items stored');
  chk(/searching Boots/.test(by.B000BOOTS1.lead_note || ''), 'BOOTS item → Boots searched for it');
  chk(/searching all shops/.test(by.B000UNKN01.lead_note || ''), 'unknown code BD → every shop searched (to learn BD)');
  chk(/Amazon-to-Amazon/.test(by.B000A2A001.lead_note || ''), 'A2A item → noted as Amazon-to-Amazon, no shop search');
  chk(by.B000NOMAR1.lead_note === null, 'price under cost × 1.3 → no lead');
  const src = db.prepare("SELECT name, url, sf_note FROM deal_sources WHERE sf_seller IS NOT NULL").all();
  chk(src.some(x => /^Storefront · Boots · Garnier/.test(x.name) && /boots\.com\/sitesearch\?searchTerm=garnier/i.test(x.url) && /SFBT LTD paid £4\.50 at Boots · 20 units/.test(x.sf_note)), 'Boots search queued with the note "SFBT LTD paid £4.50 at Boots · 20 units"');
  chk(src.filter(x => /Mystery/.test(x.name)).length === shops.length, 'BD item searched at all ' + shops.length + ' shops');
  // the hub's deal page picks the searches up
  const pages = D.due(1).filter(p => /boots\.com|superdrug/.test(p.url)); chk(pages.length >= 1, 'searches handed to the Discount profile');
  // learning BD: found at Superdrug near £3 twice
  const learn = (asin) => { const s = db.prepare("SELECT s.id, s.finder_id FROM deal_sources s WHERE s.sf_code='BD' AND s.name LIKE 'Storefront · Superdrug%'").get(); db.prepare("INSERT INTO deal_items(user_id,source_id,url,title,price,asin,seen_at) VALUES(1,?,?,?,?,?,?)").run(s.id, 'https://superdrug.test/' + Math.random(), 'Mystery Shampoo 250ml', 3.2, 'B000UNKN01', new Date().toISOString()); };
  learn(); learn(); await D.reviewTick();
  const code = db.prepare("SELECT shop, hits FROM sf_codes WHERE code='BD'").get(); chk(code && code.shop === 'Superdrug' && code.hits === 2, 'BD learnt as Superdrug after two finds at their price');
  await D.storefront(1, { sellerId: due[0].sellerId, status: 'ok', rows: [...rows, { asin: 'B000UNKN02', sku: 'BD_2.00_8.99_30_', price: '£ 8.99', title: 'Another BD item 100ml' }] });
  const nx = db.prepare("SELECT lead_note FROM sf_items WHERE asin='B000UNKN02'").get(); chk(/searching Superdrug/.test(nx.lead_note || ''), 'next BD item from that seller → straight to Superdrug');
  chk((db.prepare("SELECT last_message m FROM sf_sellers WHERE seller_id=?").get(due[0].sellerId).m || '').startsWith('1 new'), 'second look: only the new item counts as new');
  // too many attempts: everyone waits
  await D.storefront(1, { sellerId: due[1].sellerId, status: 'too_many', message: 'SourceMogul: Too Many Attempts' }); chk(D.sfDue(1).length === 0, 'SourceMogul says Too Many Attempts → no lookups for 45 minutes');
  // a storefront with no custom SKUs switches itself off after two looks
  db.exec("UPDATE sf_sellers SET last_status='ok' WHERE last_status='too_many'");
  const junk = Array.from({ length: 30 }, (_, i) => ({ asin: 'B00JUNK' + String(i).padStart(3, '0'), sku: 'B00JUNK' + String(i).padStart(3, '0') + '-SKU1', price: '£ 5', title: 'x' }));
  await D.storefront(1, { sellerId: due[2].sellerId, status: 'ok', rows: junk }); await D.storefront(1, { sellerId: due[2].sellerId, status: 'ok', rows: junk });
  chk(db.prepare('SELECT enabled FROM sf_sellers WHERE seller_id=?').get(due[2].sellerId).enabled === 0, 'storefront whose SKUs never name a store → switched off by itself');
  console.log(ok ? 'PASS' : 'FAIL');
})();
