// Reimbursements: shipment shortfalls, lost/damaged not paid, and payouts below your cost become claims with amounts and deadlines
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE settings(user_id INT PRIMARY KEY, vat_reg INTEGER DEFAULT 1, discord_url TEXT); INSERT INTO settings(user_id) VALUES(1);
CREATE TABLE sp_inbound(user_id INTEGER, shipment_id TEXT, name TEXT, status TEXT, fc TEXT, name_day TEXT, stk_day TEXT, first_seen TEXT, items_at TEXT);
CREATE TABLE sp_inbound_items(user_id INTEGER, shipment_id TEXT, sku TEXT, fnsku TEXT, shipped INTEGER, received INTEGER);
CREATE TABLE sp_inbound_events(user_id INTEGER, shipment_id TEXT, status TEXT, at TEXT, posted_at TEXT);
CREATE TABLE sp_prices(user_id INTEGER, mkt TEXT, asin TEXT, price REAL, sku TEXT, buybox REAL, buybox_at TEXT);`);
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const cog = new Map([['261201-B000000001', { sku: '261201-B000000001', asin: 'B000000001', qty: 10, gbp: 120 }], ['261201-B000000002', { sku: '261201-B000000002', asin: 'B000000002', qty: 4, gbp: 48 }], ['261201-B000000003', { sku: '261201-B000000003', asin: 'B000000003', qty: 2, gbp: 30 }]]);
const reports = { GET_FBA_REIMBURSEMENTS_DATA: [
  { 'approval-date': ago(5), 'reimbursement-id': 'R1', 'case-id': '', 'amazon-order-id': '', reason: 'Lost_Warehouse', sku: '261201-B000000003', fnsku: 'X3', asin: 'B000000003', 'product-name': 'Thing three', 'currency-unit': 'GBP', 'amount-per-unit': '6.00', 'amount-total': '6.00', 'quantity-reimbursed-cash': '1', 'quantity-reimbursed-inventory': '0' },
  { 'approval-date': ago(20), 'reimbursement-id': 'R2', reason: 'Lost_Warehouse', sku: '261201-B000000002', asin: 'B000000002', 'amount-per-unit': '10.50', 'amount-total': '10.50', 'quantity-reimbursed-cash': '1', 'quantity-reimbursed-inventory': '0' }],
  GET_LEDGER_DETAIL_VIEW_DATA: [
  { date: ago(45), fnsku: 'X2', asin: 'B000000002', msku: '261201-B000000002', title: 'Thing two', 'event type': 'Adjustments', 'reference id': 'a1', quantity: '-3', 'fulfillment center': 'LBA4', reason: 'M' },
  { date: ago(40), fnsku: 'X2', asin: 'B000000002', msku: '261201-B000000002', 'event type': 'Adjustments', 'reference id': 'a2', quantity: '1', 'fulfillment center': 'LBA4', reason: 'F' },
  { date: ago(10), fnsku: 'X9', asin: 'B000000009', msku: 'X', 'event type': 'Adjustments', 'reference id': 'a3', quantity: '-2', 'fulfillment center': 'LBA4', reason: 'M' },
  { date: ago(50), fnsku: 'X2', asin: 'B000000002', 'event type': 'Receipts', quantity: '10' }] };
const RB = require('/home/claude/amazon-hub/reimb.js')({ db, now: () => new Date().toISOString(), report: async (u, t) => reports[t] || [], cogMap: () => cog, eurOf: () => 0.86, discordPost: async () => ({ ok: true }), ukId: 'A1F83G8C2ARO7P' });
db.exec(`INSERT INTO sp_inbound VALUES(1,'FBA1','Ship 1','CLOSED','LBA4',NULL,NULL,'${ago(30)}',NULL); INSERT INTO sp_inbound_items VALUES(1,'FBA1','261201-B000000001',NULL,10,8); INSERT INTO sp_inbound_events VALUES(1,'FBA1','CLOSED','${ago(12)}',NULL);
INSERT INTO sp_inbound VALUES(1,'FBA2','Ship 2','WORKING','LBA4',NULL,NULL,'${ago(2)}',NULL); INSERT INTO sp_inbound_items VALUES(1,'FBA2','261201-B000000001',NULL,5,NULL);
INSERT INTO sp_prices VALUES(1,'uk','B000000001',20,'261201-B000000001',NULL,NULL);`);
(async () => {
  const r = await RB.sync(1, true); chk(r.ok, 'reads both reports');
  const v = RB.view(1); const K = k => v.claims.find(c => c.kind === k);
  const sh = K('shipment'); chk(sh && sh.qty === 2 && sh.owed === 20 && sh.left === 48 && /FBA1/.test(sh.text), 'shipment 2 short x £10 ex-VAT cost = £20, 48 days left: ' + JSON.stringify(sh && [sh.qty, sh.owed, sh.left]));
  chk(!v.claims.some(c => c.ref === 'FBA2'), 'shipment still being built isn\'t claimed');
  const wh = K('warehouse'); chk(wh && wh.asin === 'B000000002' && wh.qty === 1 && wh.owed === 10, '3 lost − 1 found − 1 reimbursed = 1 to claim at £10: ' + JSON.stringify(wh && [wh.qty, wh.owed]));
  chk(!v.claims.some(c => c.asin === 'B000000009'), 'lost 10 days ago: left for Amazon\'s own 30-day reimbursement');
  const up = K('underpaid'); chk(up && up.asin === 'B000000003' && up.paid === 6 && up.cost === 12.5 && up.owed === 6.5, 'paid £6 vs £12.50 cost (ex VAT): £6.50 underpaid');
  chk(!v.claims.some(c => c.kind === 'underpaid' && c.asin === 'B000000002'), 'paid £10.50 vs £10 cost: not underpaid');
  chk(v.totals.openOwed === 36.5 && v.totals.paid90 === 16.5, 'totals: £36.50 to claim, £16.50 paid in 90 days');
  RB.close(1, sh.k, 'claimed'); const v2 = RB.view(1); chk(!v2.claims.some(c => c.k === sh.k) && v2.done.some(c => c.k === sh.k), 'marked claimed moves to Claimed');
  reports.GET_FBA_REIMBURSEMENTS_DATA.push({ 'approval-date': ago(1), 'reimbursement-id': 'R3', reason: 'Lost_Inbound', sku: '261201-B000000001', asin: 'B000000001', 'amount-per-unit': '10', 'amount-total': '20', 'quantity-reimbursed-cash': '2', 'quantity-reimbursed-inventory': '0' });
  await RB.sync(1, true); const v3 = RB.view(1); chk(!v3.claims.some(c => c.kind === 'shipment') && !v3.done.some(c => c.kind === 'shipment'), 'Amazon pays the shipment shortfall: it drops out completely');
  // an old shipment closed before the hub watched it: counted from its creation date, so it lands in Too late, not 60 days left
  db.exec(`INSERT INTO sp_inbound VALUES(1,'FBA9','FBA STA (09/07/2026 11:59)-LBA4','CLOSED','LBA4',NULL,NULL,'${ago(150)}',NULL); INSERT INTO sp_inbound_items VALUES(1,'FBA9','OLD-SKU',NULL,4,3);`);
  const v4 = RB.view(1); chk(!v4.claims.some(c => c.ref === 'FBA9') && v4.late.some(c => c.ref === 'FBA9'), 'old shipment with no close date: Too late, not 60 days left');
  // a COG far above what Amazon pays for the item is flagged for checking
  cog.set('261201-B000000004', { sku: '261201-B000000004', asin: 'B000000004', qty: 1, gbp: 30 }); reports.GET_FBA_REIMBURSEMENTS_DATA.push({ 'approval-date': ago(2), 'reimbursement-id': 'R4', reason: 'Lost_Warehouse', sku: '261201-B000000004', asin: 'B000000004', 'amount-per-unit': '3', 'amount-total': '3', 'quantity-reimbursed-cash': '1', 'quantity-reimbursed-inventory': '0' });
  await RB.sync(1, true); const c4 = RB.view(1).claims.find(c => c.asin === 'B000000004'); chk(c4 && c4.check && /2\.5/.test(c4.check), 'COG £25 vs Amazon paid £3: flagged to check the quantity');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
