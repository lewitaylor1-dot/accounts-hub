// Shipments + stock alerts module on a throwaway DB
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
db.exec(`CREATE TABLE settings(user_id INTEGER, discord_url TEXT); INSERT INTO settings VALUES(1,'https://discord.com/api/webhooks/x/y');
CREATE TABLE sp_creds(user_id INTEGER, refresh_enc TEXT, sales_at TEXT, inv_at TEXT); INSERT INTO sp_creds VALUES(1,'x',NULL,NULL);
CREATE TABLE sp_listings(user_id INTEGER, mkt TEXT DEFAULT 'uk', sku TEXT, asin TEXT, title TEXT, price REAL, status TEXT);
CREATE TABLE sp_prices(user_id INTEGER, mkt TEXT, asin TEXT, buybox REAL, buybox_at TEXT);
CREATE TABLE deal_rules(user_id INTEGER, vat_reg INTEGER); INSERT INTO deal_rules VALUES(1,1);
CREATE TABLE sp_inventory(user_id INTEGER, mkt TEXT, sku TEXT, asin TEXT, title TEXT, available INTEGER, inbound INTEGER, reserved INTEGER);
CREATE TABLE sp_sales(user_id INTEGER, mkt TEXT, asin TEXT, units30 INTEGER);
CREATE TABLE sp_lastsale(user_id INTEGER, mkt TEXT, asin TEXT, last_at TEXT, units14 INTEGER);
CREATE TABLE sp_inbound(user_id INTEGER, shipment_id TEXT, name TEXT, status TEXT, fc TEXT, name_day TEXT, first_seen TEXT);
CREATE TABLE sp_inbound_items(user_id INTEGER, shipment_id TEXT, sku TEXT, fnsku TEXT, shipped INTEGER, received INTEGER);
CREATE TABLE sp_inbound_events(user_id INTEGER NOT NULL, shipment_id TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, posted_at TEXT, PRIMARY KEY(user_id, shipment_id, status));`);
const posts = []; const now = () => new Date().toISOString();
const bbCalls = []; const COGS = new Map([['P1', { asin: 'B0PRICE001', cogGbp: 10 }], ['P2', { asin: 'B0PRICE002', cogGbp: 10 }], ['P3', { asin: 'B0PRICE003', cogGbp: 30 }], ['P4', { asin: 'B0PRICE004', cogGbp: 10 }]]);
const sw = require('/home/claude/amazon-hub/stockwatch.js')({ db, now, discordPost: async (u, b) => posts.push(b), buyBox: async (u, m, a) => { bbCalls.push(a); return { prices: {} }; }, cogOf: () => COGS });
const D = n => new Date(Date.now() - n * 864e5).toISOString();
(async () => {
  db.exec(`INSERT INTO sp_inventory VALUES(1,'uk','S1','B000000001','Slow bin',5,0,0),(1,'uk','S2','B000000002','Fast kettle',8,4,0),(1,'uk','S3','B000000003','Gone',0,0,0)`);
  { const v0 = sw.stockView(1); chk(!v0.salesReady && v0.alerts === 0, 'no sales data yet: nothing flagged'); chk(await sw.alertStock(1, true) === 0 && posts.length === 0, 'no sales data yet: no Discord alert'); }
  db.exec("INSERT INTO sp_sales VALUES(1,'uk','B000000003',4)");
  db.prepare('INSERT INTO sp_lastsale VALUES(1,?,?,?,?)').run('uk', 'B000000001', D(20), 0); db.prepare('INSERT INTO sp_lastsale VALUES(1,?,?,?,?)').run('uk', 'B000000002', D(1), 6);
  let v = sw.stockView(1); const r1 = v.rows.find(r => r.asin === 'B000000001'), r2 = v.rows.find(r => r.asin === 'B000000002');
  chk(r1.alert && r1.sinceSale === 20 && r1.available === 5, 'no sale in 20 days: flagged with qty');
  chk(!r2.alert && r2.sold14 === 6, 'selling item not flagged'); chk(v.rows[0].asin === 'B000000001', 'alerts first');
  db.exec(`INSERT INTO sp_inventory VALUES(1,'uk','S5','B000000005','Sold but no date',6,0,0)`); db.exec("INSERT INTO sp_sales VALUES(1,'uk','B000000005',9)"); db.exec("UPDATE sp_stockwatch SET first_stock_at='2026-01-01T00:00:00Z' WHERE asin='B000000005'"); sw.stockView(1); db.exec("UPDATE sp_stockwatch SET first_stock_at='2026-01-01T00:00:00Z' WHERE asin='B000000005'");
  chk(!sw.stockView(1).rows.find(r => r.asin === 'B000000005').alert, 'sold in 30 days but no date yet: not flagged');
  sw.seenHost(1, 'hub.example.co.uk'); let n = await sw.alertStock(1, true); chk(n === 1 && posts.length === 1 && /B000000001/.test(posts[0].embeds[0].description) && /hub\.example\.co\.uk\/#stockwatch/.test(posts[0].embeds[0].url), 'Discord alert with link to Stock health');
  n = await sw.alertStock(1, true); chk(n === 0 && posts.length === 1, 'not posted twice');
  v = sw.snooze(1, { mkt: 'uk', asin: 'B000000001', days: 7 }); const s1 = v.rows.find(r => r.asin === 'B000000001'); chk(!s1.alert && s1.snoozedUntil, 're-alert in 7 days: off the alert list');
  try { sw.snooze(1, { asin: 'B000000001', days: 0 }); chk(false, 'bad days refused'); } catch (e) { chk(true, 'bad days refused'); }
  db.prepare("UPDATE sp_stockwatch SET snooze_until=? WHERE asin='B000000001'").run(D(1)); v = sw.stockView(1); chk(v.rows.find(r => r.asin === 'B000000001').alert, 're-alert date passed with no sale: flagged again');
  n = await sw.alertStock(1, true); chk(n === 1 && posts.length === 2, 'posted again after the re-alert date');
  db.prepare("UPDATE sp_lastsale SET last_at=? WHERE asin='B000000001'").run(now()); v = sw.stockView(1); chk(!v.rows.find(r => r.asin === 'B000000001').alert, 'a sale clears the alert');
  db.exec(`INSERT INTO sp_inventory VALUES(1,'uk','S4','B000000004','New stock',3,0,0)`); v = sw.stockView(1); chk(!v.rows.find(r => r.asin === 'B000000004').alert, 'newly arrived stock gets 14 days grace');
  // shipments
  db.exec(`INSERT INTO sp_listings(user_id,sku,asin,title) VALUES(1,'S1','B000000001','Slow bin'); INSERT INTO sp_inbound VALUES(1,'FBA1','Run 12','WORKING','LBA4','2026-12-18','2026-12-18T10:00:00Z'); INSERT INTO sp_inbound_items VALUES(1,'FBA1','S1','X1',10,NULL)`);
  db.prepare('INSERT INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(1,?,?,?)').run('FBAOLD', 'CLOSED', D(30));
  await sw.postShipEvents(1); chk(posts.length === 2, 'first run: old events recorded, nothing posted');
  db.prepare('INSERT INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(1,?,?,?)').run('FBA1', 'WORKING', D(0.5));
  await sw.postShipEvents(1); chk(posts.length === 3 && /New shipment/.test(posts[2].embeds[0].title) && /B000000001/.test(posts[2].embeds[0].description), 'new shipment posted with contents');
  db.prepare('INSERT INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(1,?,?,?)').run('FBA1', 'SHIPPED', D(0.3)); db.prepare('INSERT INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(1,?,?,?)').run('FBA1', 'CHECKED_IN', D(0.1));
  await sw.postShipEvents(1); chk(posts.length === 4 && /Arrived at Amazon/.test(posts[3].embeds[0].title), 'shipped is quiet, arrival posted');
  db.exec("UPDATE sp_inbound_items SET received=8; UPDATE sp_inbound SET status='CLOSED'"); db.prepare('INSERT INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(1,?,?,?)').run('FBA1', 'CLOSED', now());
  await sw.postShipEvents(1); chk(posts.length === 5 && /Fully received/.test(posts[4].embeds[0].title) && /2 short/.test(posts[4].embeds[0].description), 'fully received with shortfall');
  const sh = sw.shipments(1).find(s => s.id === 'FBA1'); chk(sh.shippedAt && sh.arrivedAt && sh.closedAt && sh.unitsShipped === 10 && sh.unitsReceived === 8 && sh.items[0].asin === 'B000000001' && sh.items[0].title === 'Slow bin', 'shipment dates and contents');
  // prices, cash tied up and advice
  const D60 = D(60), L = (sku, asin, price, status) => db.prepare("INSERT INTO sp_listings(user_id,mkt,sku,asin,title,price,status) VALUES(1,'uk',?,?,?,?,?)").run(sku, asin, asin, price, status);
  for (const [i, a] of ['B0PRICE001', 'B0PRICE002', 'B0PRICE003', 'B0PRICE004', 'B0PRICE005'].entries()) { db.prepare("INSERT INTO sp_inventory VALUES(1,'uk',?,?,?,?,0,0)").run('P' + (i + 1), a, 'Item ' + a, 10 + i); db.prepare("INSERT INTO sp_lastsale VALUES(1,'uk',?,?,0)").run(a, D(40)); db.prepare("INSERT INTO sp_stockwatch(user_id,mkt,asin,first_stock_at) VALUES(1,'uk',?,?)").run(a, D60); }
  L('P1', 'B0PRICE001', 39.99, 'Active'); db.exec("INSERT INTO sp_prices VALUES(1,'uk','B0PRICE001',20,'" + now() + "')"); // 2x the Buy Box
  L('P2', 'B0PRICE002', 22.5, 'Active'); db.exec("INSERT INTO sp_prices VALUES(1,'uk','B0PRICE002',20,'" + now() + "')"); // a bit over
  L('P3', 'B0PRICE003', 20, 'Active'); db.exec("INSERT INTO sp_prices VALUES(1,'uk','B0PRICE003',20,'" + now() + "')"); // at Buy Box, under cost
  L('P4', 'B0PRICE004', 40, 'Active'); db.exec("INSERT INTO sp_prices VALUES(1,'uk','B0PRICE004',40," + "NULL)"); // at Buy Box, still profitable
  L('P5', 'B0PRICE005', null, 'Inactive');
  const V = sw.stockView(1); const g = a => V.rows.find(r => r.asin === a);
  chk(g('B0PRICE001').myPrice === 39.99 && g('B0PRICE001').buybox === 20 && g('B0PRICE001').rec.kind === 'fix' && /pricing error/.test(g('B0PRICE001').rec.text), 'price double the Buy Box: flagged as a pricing error');
  chk(g('B0PRICE002').rec.kind === 'match' && /Match the Buy Box £20.00/.test(g('B0PRICE002').rec.text) && /profit/.test(g('B0PRICE002').rec.text), 'a bit over: match the Buy Box, with profit at that price');
  chk(g('B0PRICE003').rec.kind === 'hold' && /breakeven/.test(g('B0PRICE003').rec.text), 'at the Buy Box but under cost: hold / sell elsewhere');
  chk(g('B0PRICE004').rec.kind === 'cut' && /£38.00/.test(g('B0PRICE004').rec.text), 'at the Buy Box and profitable: try 5% lower');
  chk(g('B0PRICE005').rec.kind === 'fix' && /isn't active/.test(g('B0PRICE005').rec.text), 'inactive listing: fix it');
  chk(g('B0PRICE001').cash === 100 && g('B0PRICE003').cash === 360 && V.cashTied >= 460, 'cash tied up = cost x units (' + V.cashTied + ')');
  await new Promise(r => setTimeout(r, 20)); chk(bbCalls.some(a => a.includes('B0PRICE004') && !a.includes('B0PRICE001')), 'Buy Box refreshed only where it is missing or older than 6 hours');
  const n0 = posts.length; db.exec("UPDATE sw_state SET alert_day=NULL"); await sw.alertStock(1, true); const ds = posts[n0] && posts[n0].embeds[0];
  chk(ds && /Buy Box £20.00/.test(ds.description) && /tied up/.test(ds.title) && ds.description.length <= 4096, 'Discord alert has prices, cash and advice, under Discord\'s size limit');
  console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
})();
