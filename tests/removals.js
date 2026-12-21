const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); CREATE TABLE settings(user_id INTEGER PRIMARY KEY, discord_url TEXT, sheet_url TEXT, sheet_secret TEXT); INSERT INTO settings(user_id) VALUES(1)");
const posts = []; let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const SP = require('/home/claude/amazon-hub/spapi.js')({ db, now: () => new Date().toISOString(), dataDir: '/tmp/claude-0/rt', discordPost: async (u, b) => { posts.push({ u, b }); return { ok: true }; }, cogMap: () => ({}), eurOf: x => x });
const r0 = SP.saveCreds(1, { sellerId: 'A1TESTSELLER01', clientId: 'amzn1.application-oa2-client.abc123', clientSecret: 'test-secret', refreshToken: 'Atzr|test', mkts: ['uk'] }); chk(r0.ok, 'test seller account saved');
db.exec("INSERT INTO sp_listings(user_id,mkt,sku,asin,title) VALUES(1,'uk','GARN-400','B000GARN01','Garnier Micellar Water 400ml')");
const day = n => new Date(Date.now() - n * 864e5).toISOString();
let tsv = ['request-date\torder-id\tshipment-date\tsku\tfnsku\tdisposition\tshipped-quantity\tcarrier\ttracking-number\tremoval-order-type',
  day(5) + '\tRMV-001\t' + day(2) + '\tGARN-400\tX00GARN01\tSellable\t6\tROYAL_MAIL\tTT123456789GB\tReturn',
  day(5) + '\tRMV-001\t' + day(2) + '\tOLD-SKU-9\tX00OLD009\tUnsellable\t2\tROYAL_MAIL\tTT123456789GB\tReturn',
  day(40) + '\tRMV-OLD\t' + day(30) + '\tGARN-400\tX00GARN01\tSellable\t1\tDPD\tDPD999\tReturn',
  day(3) + '\tRMV-LIQ\t' + day(1) + '\tGARN-400\tX00GARN01\tSellable\t4\tUPS\t1Z999\tLiquidations'].join('\n');
const sheetCalls = []; let HEAD = ['Return Date', 'Removal ID', 'Product Title', 'ASIN', 'EAN', 'SKU', 'Total Qty', 'Bundle?', 'Units per Bundle', 'DG?', 'Gated?', 'Condition', 'Comments', 'List Price (£)', 'Sales Channel'];
global.fetch = async (url, opt = {}) => {
  const u = String(url);
  if (u.startsWith('https://script.google.com/')) { const b = JSON.parse(opt.body); if (b.action === 'test') return { ok: true, status: 200, text: async () => JSON.stringify(b.tab === 'Returns' ? { ok: true, sheet: 'Lewis - Prep Sheet', tab: 'Returns', header: HEAD } : { ok: false, error: 'No tab called "' + b.tab + '"' }) }; sheetCalls.push(b); if (b.keys[0].startsWith('removal-test')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, added: 1, startRow: 2 }) }; return { ok: true, status: 200, text: async () => JSON.stringify(b.tab === 'Returns' ? { ok: true, added: b.rows.length } : { ok: false, error: 'No tab called "' + b.tab + '"' }) }; }
  if (u.includes('/catalog/2022-04-01/items/B000GARN01')) return { ok: true, status: 200, json: async () => ({ identifiers: [{ identifiers: [{ identifierType: 'EAN', identifier: '3600542024225' }] }] }), text: async () => '', headers: new Map() }; const J = o => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o), headers: new Map() });
  if (u.includes('api.amazon.com/auth')) return J({ access_token: 'tok', expires_in: 3600 });
  if (u.endsWith('/reports/2021-06-30/reports') && opt.method === 'POST') { const b = JSON.parse(opt.body); chk(b.reportType === 'GET_FBA_FULFILLMENT_REMOVAL_SHIPMENT_DETAIL_DATA', 'asks Amazon for the Removal Shipment Detail report'); return J({ reportId: 'r1' }); }
  if (u.includes('/reports/2021-06-30/reports/r1')) return J({ processingStatus: 'DONE', reportDocumentId: 'd1' });
  if (u.includes('/reports/2021-06-30/documents/d1')) return J({ url: 'https://doc.test/d1' });
  if (u === 'https://doc.test/d1') return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(tsv), headers: { get: () => 'text/plain;charset=UTF-8' } };
  return { ok: false, status: 404, json: async () => ({}), text: async () => '', headers: new Map() };
};
(async () => {
  const r1 = await SP.syncRemovals(1); chk(r1.ok && r1.posted === 0, 'no Returns channel set → recorded, nothing posted');
  db.exec("UPDATE settings SET returns_url='https://discord.com/api/webhooks/1/x'");
  const n = await SP.postRemovals(1);
  const titles = posts.map(p => p.b.embeds[0].title); chk(n === 1 && posts.length === 1, 'one post per parcel (2 SKUs in the same box → 1 post): ' + titles.join(' | '));
  const e = posts[0].b.embeds[0]; const f = Object.fromEntries(e.fields.map(x => [x.name, x.value]));
  chk(/8 units/.test(e.title) && f.Tracking === '`TT123456789GB`' && f.Carrier === 'ROYAL MAIL' && f['Removal order'] === '`RMV-001`', 'parcel post: 8 units, ROYAL MAIL, tracking TT123456789GB, order RMV-001');
  chk(/6 ×\*\* Garnier Micellar Water 400ml/.test(e.description) && /B000GARN01/.test(e.description) && /✅ Sellable/.test(e.description) && /OLD-SKU-9/.test(e.description) && /❌ Unsellable/.test(e.description), 'items: title + ASIN from your listings, SKU, FNSKU, sellable / unsellable');
  chk(!posts.some(p => /RMV-OLD|RMV-LIQ/.test(JSON.stringify(p.b))), 'a parcel shipped 30 days ago (first run) and a liquidation are not posted');
  await SP.syncRemovals(1); chk(posts.length === 1, 'next check: nothing posted twice');
  tsv += '\n' + day(1) + '\tRMV-002\t' + day(0) + '\tGARN-400\tX00GARN01\tSellable\t3\tEVRI\tH01ABC\tReturn';
  await SP.syncRemovals(1); chk(posts.length === 2 && /RMV-002/.test(JSON.stringify(posts[1].b)) && /EVRI/.test(JSON.stringify(posts[1].b)), 'a new removal parcel → posted');
  // the prep sheet's Returns tab
  chk(sheetCalls.length === 0, 'no sheet linked → nothing written');
  db.exec("UPDATE settings SET sheet_url='https://script.google.com/macros/s/abc/exec', sheet_secret='s3cret'");
  const w = await SP.sheetRemovals(1); const b = sheetCalls[0] || {};
  chk(w === 3 && b.tab === 'Returns' && b.keyCol === 2 && JSON.stringify(b.cols) === '[1,2,3,4,5,6,7]', 'linked sheet → 3 rows to the Returns tab, columns A–G only, next row found by Removal ID');
  const g = b.rows.find(r => r[5] === 'GARN-400' && r[1] === 'RMV-001');
  chk(g && /^=DATE\(\d{4},\d+,\d+\)$/.test(g[0]) && g[2] === 'Garnier Micellar Water 400ml' && g[3] === 'B000GARN01' && g[4] === '3600542024225' && g[6] === 6, 'row: date, RMV-001, title, ASIN, EAN 3600542024225, SKU, qty 6');
  chk(!b.rows.some(r => r[1] === 'RMV-OLD' || r[1] === 'RMV-LIQ'), 'old (first run) and liquidation parcels not written');
  chk(b.keys.every(k => /^removal\|/.test(k)), 'each row has its own key, so the sheet never gets it twice');
  await SP.sheetRemovals(1); chk(sheetCalls.length === 1, 'next run: nothing re-sent');
  db.exec("UPDATE settings SET returns_tab='Retrns'"); tsv += '\n' + day(0) + '\tRMV-003\t' + day(0) + '\tGARN-400\tX00GARN01\tSellable\t1\tEVRI\tH02\tReturn';
  await SP.syncRemovals(1); chk(/No tab called/.test(db.prepare('SELECT returns_sheet_error e FROM settings').get().e || ''), 'wrong tab name → error kept and shown in settings, row tried again next time');
  console.log(ok ? 'PASS' : 'FAIL');
})();
