// Mailbox reading: once per mailbox, look back 120 days with no 800-email cap, so older order confirmations and invoices are found
const fs = require('fs'); const D = '/tmp/claude-0/mdeep'; fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
const imap = require('/home/claude/amazon-hub/imap.js');
const DAY = 864e5; const MSGS = []; let uid = 0;
const mk = (daysAgo, from, subject, body) => { const date = new Date(Date.now() - daysAgo * DAY); MSGS.push({ uid: ++uid, date, raw: Buffer.from('From: ' + from + '\r\nTo: testemail1@example.com\r\nSubject: ' + subject + '\r\nDate: ' + date.toUTCString() + '\r\nMessage-ID: <m' + uid + '@x>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n' + body + '\r\n') }); };
// an order 45 days ago: confirmation then dispatch; plus 900 newsletters in the last 20 days (more than the old 800 cap)
mk(45, 'Very <orders@very.co.uk>', 'Thank you for your order', 'Thanks for your order. Order number 87654321. Order total £249.99');
mk(44, 'Very <orders@very.co.uk>', 'Great news your order is on its way!', 'Your order 87654321 is on its way');
for (let i = 0; i < 900; i++) mk(20 - i / 50, 'Shop News <news@promo.example.com>', 'Big sale this weekend ' + i, 'Sale now on');
mk(1, 'AWD-IT <sales@awd-it.co.uk>', 'AWD-IT Order Confirmation #123456', 'Thank you for your order. Order total £1,299.00');
let searched = [];
imap.Imap = class { constructor(o) { this.o = o; } async connect() { } async login() { } async logout() { }
  async examine() { return { uidValidity: '7', exists: MSGS.length }; }
  async searchSince(d) { searched.push(d); return MSGS.filter(m => m.date >= new Date(d.toISOString().slice(0, 10))).map(m => m.uid); }
  async headers(uids) { return uids.map(u => { const m = MSGS[u - 1]; const head = m.raw.toString().split('\r\n\r\n')[0] + '\r\n\r\n'; return { uid: u, size: m.raw.length, head: Buffer.from(head) }; }); }
  async body(u) { return MSGS[u - 1].raw; } };
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(D + '/hub.db');
db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); CREATE TABLE settings(user_id INTEGER PRIMARY KEY, discord_url TEXT, prep_url TEXT, ebay_url TEXT, codes_off INTEGER); INSERT INTO settings(user_id) VALUES(1)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const sent = []; const mail = require('/home/claude/amazon-hub/mail.js')({ db, now: () => new Date().toISOString(), dataDir: D, discordPost: async (u, b) => { sent.push(b); return { ok: true }; }, retailerOf: () => null, metaGet: () => null, metaSet: () => { } });
(async () => {
  await mail.save(1, { email: 'testemail1@example.com', provider: 'other', host: 'imap.example.com', pass: 'not-a-real-password' });
  // simulate a mailbox added before this update: its first read only took the newest 800 of the last 30 days
  await new Promise(r => setTimeout(r, 1500)); db.exec('DELETE FROM mail_msgs; DELETE FROM mail_orders'); db.exec("UPDATE mailboxes SET deep_at=NULL, last_uid=" + (MSGS.length - 800) + ", uid_validity='7'");
  const mb = db.prepare('SELECT id FROM mailboxes').get().id;
  let inv = mail.invoices(1); chk(inv.deepDone === false, 'before: older emails not read yet');
  const r = await mail.checkOne(mb); chk(r && r.ok !== false, 'read ok ' + JSON.stringify(r).slice(0, 80));
  const days = (Date.now() - searched[searched.length - 1]) / DAY; chk(days > 119 && days < 122, 'looked back 120 days (' + days.toFixed(0) + ')');
  const ords = db.prepare('SELECT retailer, order_ref, total, placed_at FROM mail_orders').all();
  const very = ords.find(o => /very/i.test(o.retailer || ''));
  chk(very && very.total === 249.99 && very.placed_at, 'the 45-day-old Very confirmation was found, with its £249.99 total');
  inv = mail.invoices(1); chk(inv.deepDone === true, 'after: marked done');
  chk(inv.receipts.some(x => /very/i.test(x.retailer || '') && x.amount === 249.99), 'Very now shows as a receipt');
  chk(!db.prepare("SELECT 1 FROM mail_msgs WHERE subject LIKE 'Big sale%'").get(), 'newsletters only had their headers read, never stored');
const before = searched.length; await mail.checkOne(mb); const d2 = (Date.now() - searched[searched.length - 1]) / DAY; chk(searched.length > before && d2 < 4, 'next read is the normal short one (' + d2.toFixed(0) + ' days)');
  chk(!sent.length, 'no Discord posts for old emails');
  // missing invoices list
  db.prepare("INSERT INTO mail_orders(user_id,key,retailer,order_ref,status,updated_at) VALUES(1,'k-miele','Miele','M-1','dispatched',?)").run(new Date(Date.now() - 5 * DAY).toISOString());
  db.prepare("INSERT INTO mail_orders(user_id,key,retailer,order_ref,status,updated_at) VALUES(1,'k-amz','Amazon','202-1','dispatched',?)").run(new Date(Date.now() - 5 * DAY).toISOString());
  inv = mail.invoices(1); chk(inv.missing.some(x => x.retailer === 'Miele' && !x.placed) && !inv.missing.some(x => /amazon/i.test(x.retailer)) && !inv.missing.some(x => /very/i.test(x.retailer || '')), 'No invoice yet: Miele listed, Amazon and Very (has a receipt) not');
  console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('FAIL crashed', e.stack); process.exit(1); });
