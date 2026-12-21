// Shipment contents: Amazon's by-shipment items call hands back a NextToken that repeats the same page; quantities must be counted once
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); CREATE TABLE settings(user_id INTEGER PRIMARY KEY, discord_url TEXT, sheet_url TEXT, sheet_secret TEXT); INSERT INTO settings(user_id) VALUES(1)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const SP = require('/home/claude/amazon-hub/spapi.js')({ db, now: () => new Date().toISOString(), dataDir: '/tmp/claude-0/rt', discordPost: async () => ({ ok: true }), cogMap: () => ({}), eurOf: x => x });
SP.saveCreds(1, { sellerId: 'A1TESTSELLER01', clientId: 'amzn1.application-oa2-client.abc123', clientSecret: 'test-secret', refreshToken: 'Atzr|test', mkts: ['uk'] });
const J = o => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o), headers: new Map() });
const PAGE1 = [{ ShipmentId: 'FBA15N4079PT', SellerSKU: 'MV-M7BI-1OZT', FulfillmentNetworkSKU: 'X001', QuantityShipped: 4, QuantityReceived: 0 }, { ShipmentId: 'FBA15N4079PT', SellerSKU: 'HO-WYFK-V4G5', FulfillmentNetworkSKU: 'X002', QuantityShipped: 3, QuantityReceived: 0 }];
const PAGE2 = [{ ShipmentId: 'FBA15N4079PT', SellerSKU: '261203-B00NA02FAA', FulfillmentNetworkSKU: 'X003', QuantityShipped: 2, QuantityReceived: 1 }];
let mode = 'repeat'; const urls = [];
global.fetch = async (url) => { const u = String(url); urls.push(u);
  if (u.includes('api.amazon.com/auth')) return J({ access_token: 'tok', expires_in: 3600 });
  if (u.includes('/fba/inbound/v0/shipments?')) return J({ payload: { ShipmentData: [{ ShipmentId: 'FBA15N4079PT', ShipmentName: 'FBA STA (18/12/2026 11:34)-LBA4', ShipmentStatus: 'DELIVERED', DestinationFulfillmentCenterId: 'LBA4' }] } });
  if (u.includes('/shipments/FBA15N4079PT/items')) return J({ payload: { ItemData: PAGE1, NextToken: mode === 'repeat' ? 'SAME' : 'P2' } });
  if (u.includes('/shipmentItems?') && u.includes('NextToken=P2')) return J({ payload: { ItemData: PAGE2 } });
  return { ok: false, status: 404, json: async () => ({}), text: async () => '', headers: new Map() }; };
(async () => {
  let r = await SP.syncInbound(1, true); chk(r.ok, 'sync ok ' + (r.error || ''));
  const q = () => Object.fromEntries(db.prepare('SELECT sku, shipped, received FROM sp_inbound_items WHERE shipment_id=?').all('FBA15N4079PT').map(x => [x.sku, x.shipped]));
  let m = q(); chk(m['MV-M7BI-1OZT'] === 4 && m['HO-WYFK-V4G5'] === 3, 'repeated page counted once: 4 and 3 (was 80 and 60)');
  chk(urls.filter(u => u.includes('/items')).length <= 2, 'stops after the repeat');
  mode = 'paged'; db.exec("UPDATE sp_inbound SET items_at=NULL"); urls.length = 0;
  r = await SP.syncInbound(1, true); m = q(); chk(m['MV-M7BI-1OZT'] === 4 && m['261203-B00NA02FAA'] === 2, 'a real second page is read through the shipmentItems call');
  console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
})();
