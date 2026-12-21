// Tracking through a throwaway hub: find, queue (runner wake-up), HubAIO picks it up with the account's sync token, result stored and capped
const { spawn, execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const H = fs.mkdtempSync('/tmp/claude-0/sec/trk'); execFileSync('cp', ['-r', '/home/claude/amazon-hub', H]); const A = path.join(H, 'amazon-hub'); const DATA = path.join(H, 'data');
fs.writeFileSync(path.join(A, 'config.json'), JSON.stringify({ port: 3995, dataDir: DATA }));
execFileSync('node', ['server.js', '--create-admin', 'boss', 'correct-horse-9'], { cwd: A });
const SEC = 'JBSWY3DPEHPK3PXP'; const sha = s => crypto.createHash('sha256').update(s).digest('hex'); const ASIN = 'B0F6LSBP6C';
{ const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(path.join(DATA, 'hub.db')); const t = new Date().toISOString();
  d.exec("UPDATE users SET totp_secret='" + SEC + "'"); const uid = d.prepare('SELECT id FROM users').get().id;
  for (const [id, label] of [['acc1', 'Alpha'], ['acc2', 'Bravo']]) d.prepare("INSERT INTO accounts(id,user_id,label,domains,updated_at) VALUES(?,?,?,?,?)").run(id, uid, label, '["uk"]', t);
  const items = q => JSON.stringify([{ asin: ASIN, title: 'Brabantia Pedal Bin', qty: q }, { asin: 'B0OTHER123', title: 'Other', qty: 2 }]);
  const ins = d.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,items,first_seen,updated_at) VALUES(?,?,?,?,?,?,?,?)");
  ins.run(uid, 'acc1', 'uk', '203-1111111-1111111', '2026-12-10', items(30), t, t); ins.run(uid, 'acc2', 'uk', '203-2222222-2222222', '2026-12-12', items(30), t, t); ins.run(uid, 'acc1', 'uk', '203-3333333-3333333', '2026-12-01', JSON.stringify([{ asin: 'B0NOTTHIS1', qty: 1 }]), t, t);
  d.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(uid, sha('hub_tok1'), 'acc1', t); d.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(uid, sha('hub_tok2'), 'acc2', t); d.close(); }
const b32 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0'); const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
const totp = () => { const m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = crypto.createHmac('sha1', b32(SEC)).update(m).digest(); const o = h[h.length - 1] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
const B = 'http://127.0.0.1:3995'; let ck = '';
const call = async (m, u, body, hdr = {}) => { const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: ck, ...hdr }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) { const v = /hub_s=([^;]*)/.exec(sc); if (v) ck = 'hub_s=' + v[1]; } let j = {}; try { j = await r.json(); } catch (e) { } return { s: r.status, j }; };
const tok = t => ({ Authorization: 'Bearer ' + t });
const srv = spawn('node', ['server.js'], { cwd: A, stdio: ['ignore', 'pipe', 'pipe'] }); srv.stdout.on('data', d => { if (/rror/.test(String(d))) console.log('     out:', String(d).slice(0, 500)); }); srv.stderr.on('data', d => { const t = String(d); if (!/Experimental|trace-warnings/.test(t)) console.log('     server:', t.slice(0, 500)); });
(async () => { try {
  await new Promise(r => setTimeout(r, 2500));
  let r = await call('POST', '/api/login', { username: 'boss', password: 'correct-horse-9', code: totp() }); chk(r.s === 200, 'signed in');
  r = await call('GET', '/api/tracking?q=' + encodeURIComponent('https://www.amazon.co.uk/Brabantia-Pedal/dp/' + ASIN + '/ref=sr_1')); chk(r.s === 200 && r.j.asin === ASIN && r.j.orders.length === 2 && r.j.orders[0].orderId === '203-2222222-2222222' && r.j.orders[0].qty === 30, 'product link → 2 orders, newest first, qty 30');
  chk(r.j.orders.every(o => o.tracking.state === 'none'), 'tracking: Not fetched');
  r = await call('GET', '/api/tracking?q=hello'); chk(r.s === 400, 'no ASIN in the text: refused');
  r = await call('POST', '/api/tracking/queue', { asin: ASIN, orders: Array.from({ length: 41 }, () => ({})) }); chk(r.s === 400 && /40/.test(r.j.error), 'more than 40: refused with a message');
  r = await call('POST', '/api/tracking/queue', { asin: ASIN, orders: [{ accountId: 'acc1', domain: 'uk', orderId: '203-1111111-1111111' }, { accountId: 'acc2', domain: 'uk', orderId: '203-2222222-2222222' }, { accountId: 'acc1', domain: 'uk', orderId: '999-not-mine' }] });
  chk(r.j.queued === 2, 'queued 2 (an order that isn\'t yours is ignored)');
  r = await call('POST', '/api/tracking/queue', { asin: ASIN, orders: [{ accountId: 'acc1', domain: 'uk', orderId: '203-1111111-1111111' }] }); chk(r.j.queued === 0 && r.j.already === 1, 'never queued twice while waiting');
  { const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(path.join(DATA, 'hub.db')); const n = d.prepare("SELECT COUNT(*) n FROM sync_requests WHERE mode='actions' AND done_at IS NULL").get().n; chk(n === 2, 'runner asked to open both profiles (sync_requests mode=actions)'); d.close(); }
  r = await call('GET', '/api/tracking?q=' + ASIN); chk(r.j.orders.every(o => o.tracking.state === 'waiting'), 'shows Waiting for the browser…');
  // HubAIO in Alpha's profile
  r = await call('GET', '/api/sell/actions?key=acc1', null, tok('hub_tok1')); const jobs = r.j.actions; chk(jobs.length === 1 && jobs[0].kind === 'tracking' && jobs[0].orderId === '203-1111111-1111111', 'Alpha\'s HubAIO gets only Alpha\'s tracking job');
  r = await call('GET', '/api/sell/actions?key=acc2', null, tok('hub_tok1')); chk(r.s === 403, 'Alpha\'s token can\'t ask for Bravo\'s jobs');
  r = await call('GET', '/api/sell/actions?key=acc1'); chk(r.s === 401, 'no sync token: refused');
  const bravoJob = (await call('GET', '/api/sell/actions?key=acc2', null, tok('hub_tok2'))).j.actions[0];
  r = await call('POST', '/api/sell/result?key=acc1', { id: bravoJob.id, status: 'done', data: { parcels: [] } }, tok('hub_tok1')); chk(r.s === 400, 'a result for a job not queued for this account: refused');
  const big = 'x'.repeat(9000);
  const parcels = [{ index: 1, items: [{ asin: ASIN, title: 'Brabantia ' + big, quantity: 12 }], carrier: 'Royal Mail', trackingId: 'AB123456789GB', status: 'Delivered', deliveredAt: { date: 'Tuesday, 16 December', time: '14:40', line: 'Delivered' }, events: Array.from({ length: 80 }, (_, i) => ({ date: '16 Dec', time: '1' + i, text: 'e' + i })), pageText: big, trackUrl: 'https://www.amazon.co.uk/progress-tracker/package?x=1' },
    { index: 2, items: [{ asin: ASIN, quantity: 12 }], carrier: '<img src=x onerror=alert(1)>', trackingId: '5070570350', deliveredAt: { date: '16 Dec', time: '15:00' }, pageText: 'second text', trackUrl: 'javascript:alert(1)' },
    { index: 3, items: [{ asin: ASIN, quantity: 6 }, { asin: 'B0OTHER123', quantity: 2 }], status: 'Arriving tomorrow' }];
  r = await call('POST', '/api/sell/result?key=acc1', { id: jobs[0].id, status: 'done', message: 'Read 3 of 3 parcels', data: { parcelCount: 3, parcels } }, tok('hub_tok1')); chk(r.s === 200, 'Alpha\'s result accepted');
  r = await call('POST', '/api/sell/result?key=acc2', { id: bravoJob.id, status: 'signed_out', message: 'This profile is not logged in to Amazon' }, tok('hub_tok2'));
  r = await call('GET', '/api/tracking?q=' + ASIN); const a1 = r.j.orders.find(o => o.accountId === 'acc1').tracking, b1 = r.j.orders.find(o => o.accountId === 'acc2').tracking;
  chk(a1.state === 'done' && a1.parcels === 3 && a1.inParcels === 30 && a1.ordered === 30 && a1.match && a1.delivered === 24, 'Alpha: 3 parcels · 30/30 units · 24 delivered');
  chk(b1.state === 'failed' && /not logged in/.test(b1.reason), 'Bravo: Failed: ' + b1.reason);
  r = await call('GET', '/api/tracking/order?account=acc1&domain=uk&order=203-1111111-1111111'); const P = r.j.parcels;
  chk(P[0].items[0].title.length === 300 && P[0].events.length === 60 && P[0].pageText.length === 6000 && P[1].pageText === null, 'capped: title 300, events 60, page text one parcel (6 KB)');
  chk(P[1].trackUrl === null && P[1].carrier === '<img src=x onerror=alert(1)>', 'non-Amazon link dropped; carrier kept as text (escaped on the page)');
  r = await call('GET', '/api/tracking/order?account=acc2&domain=uk&order=203-1111111-1111111'); chk(r.s === 404, 'order lookup scoped to the right account');
  // refetch replaces
  await call('POST', '/api/tracking/queue', { asin: ASIN, orders: [{ accountId: 'acc1', domain: 'uk', orderId: '203-1111111-1111111' }] }); const j2 = (await call('GET', '/api/sell/actions?key=acc1', null, tok('hub_tok1'))).j.actions[0];
  await call('POST', '/api/sell/result?key=acc1', { id: j2.id, status: 'done', data: { parcelCount: 2, parcels: parcels.slice(0, 2) } }, tok('hub_tok1'));
  r = await call('GET', '/api/tracking?q=' + ASIN); const a2 = r.j.orders.find(o => o.accountId === 'acc1').tracking; chk(a2.parcels === 2 && a2.inParcels === 24 && !a2.match, 'fetching again replaces: now 24/30 (red)');
  // selling pages don't show tracking jobs
  { const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(path.join(DATA, 'hub.db')); d.exec('CREATE TABLE IF NOT EXISTS feed_state(asin TEXT, domain TEXT, price REAL)'); d.close(); } // made by the price feed on a real hub
  r = await call('GET', '/api/sell'); { const s = JSON.stringify(r.j); const i = s.indexOf('"tracking"'); if (i >= 0) console.log('     context:', s.slice(Math.max(0, i - 150), i + 60)); } chk(r.s === 200 && !JSON.stringify(r.j).includes('"tracking"'), 'Sub canceller lists don\'t include tracking jobs');
} catch (e) { chk(false, 'error ' + e.stack); }
srv.kill(); console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(0); })();
