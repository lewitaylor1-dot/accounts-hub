// Amazon invoices: HubAIO collects each dispatched order's VAT invoice PDF during its normal syncs, and the hub
// joins them into one PDF per account per period (default every 14 days), e.g. "Graver – 11-10 to 24-10.pdf".
// Saved in the hub, optionally copied to Google Drive through the sheet script, with a Discord note when ready.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { fixItems } = require('./qty');

const DAY = 864e5;
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const toD = s => new Date(s + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(toD(s).getTime() + n * DAY));
const dm = s => s.slice(8, 10) + '-' + s.slice(5, 7);
const ukToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());

module.exports = function makeInvoices({ db, now, discordPost, dataDir }) {
  for (const sql of ['ALTER TABLE purchases ADD COLUMN inv_state TEXT', 'ALTER TABLE purchases ADD COLUMN inv_checked_at TEXT', 'ALTER TABLE purchases ADD COLUMN inv_tries INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN inv_cfg TEXT']) { try { db.exec(sql); } catch (e) { /* already there */ } }
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_files(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, account_id TEXT NOT NULL, domain TEXT NOT NULL, order_id TEXT NOT NULL, idx INTEGER NOT NULL, file TEXT NOT NULL, bytes INTEGER, fetched_at TEXT NOT NULL, UNIQUE(account_id, order_id, idx));
CREATE TABLE IF NOT EXISTS inv_bundles(user_id INTEGER NOT NULL, account_id TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, file TEXT NOT NULL, name TEXT NOT NULL, invoices INTEGER, missing INTEGER, built_at TEXT NOT NULL, drive_at TEXT, drive_err TEXT, PRIMARY KEY(user_id, account_id, start));`);
  const DIR = path.join(dataDir, 'invoices');
  let PDF = null; const pdfLib = () => PDF || (PDF = require('./lib/pdf-lib.min.js'));

  // ---------- settings ----------
  function cfgOf(userId) {
    const s = db.prepare('SELECT inv_cfg FROM settings WHERE user_id=?').get(userId) || {};
    let c = {}; try { c = JSON.parse(s.inv_cfg || '{}'); } catch (e) {}
    if (!isDay(c.anchor)) { // first use: periods start on the Monday two weeks ago, collecting from then
      const t = toD(ukToday()); const back = (t.getUTCDay() + 6) % 7 + 14; c.anchor = iso(new Date(t.getTime() - back * DAY));
      c = { on: true, auto: false, every: 14, from: c.anchor, drive: false, ...c };
      db.prepare('UPDATE settings SET inv_cfg=? WHERE user_id=?').run(JSON.stringify(c), userId);
    }
    return { on: c.on !== false, auto: c.auto === true, remind: c.remind !== false, every: Math.min(62, Math.max(7, Math.trunc(+c.every) || 14)), anchor: c.anchor, from: isDay(c.from) ? c.from : c.anchor, drive: !!c.drive };
  }
  function setCfg(userId, b) {
    const c = cfgOf(userId);
    if (b.on !== undefined) c.on = !!b.on;
    if (b.every !== undefined) c.every = Math.min(62, Math.max(7, Math.trunc(+b.every) || 14));
    if (b.anchor !== undefined) { if (!isDay(b.anchor)) throw new Error('Pick the date the first period starts'); c.anchor = b.anchor; }
    if (b.from !== undefined) { if (!isDay(b.from)) throw new Error('Pick the date to collect invoices from'); c.from = b.from; }
    if (b.drive !== undefined) c.drive = !!b.drive;
    if (b.auto !== undefined) c.auto = !!b.auto;
    if (b.remind !== undefined) c.remind = !!b.remind;
    db.prepare('UPDATE settings SET inv_cfg=? WHERE user_id=?').run(JSON.stringify(c), userId);
    return c;
  }
  function periodOf(c, day) { const k = Math.floor((toD(day) - toD(c.anchor)) / DAY / c.every); const start = addDays(c.anchor, k * c.every); return { start, end: addDays(start, c.every - 1) }; }

  // ---------- collecting (HubAIO, during normal syncs) ----------
  function want(userId, accountId, domain) { // orders on this store still without an invoice
    const c = cfgOf(userId); if (!c.on || !c.auto) return []; // off by default: invoices come from your monthly Amazon data export
    const yday = addDays(ukToday(), -1); const retry = new Date(Date.now() - 20 * 3600e3).toISOString();
    return db.prepare(`SELECT order_id FROM purchases WHERE user_id=? AND account_id=? AND domain=? AND cancelled=0 AND inv_state IS NULL AND order_date>=? AND order_date<=?
      AND (inv_checked_at IS NULL OR inv_checked_at<?) ORDER BY order_date DESC LIMIT 300`).all(userId, accountId, domain, c.from, yday, retry).map(r => r.order_id);
  }
  function receive(userId, accountId, b) {
    const p = db.prepare('SELECT id, order_date FROM purchases WHERE user_id=? AND account_id=? AND order_id=?').get(userId, accountId, String(b.orderId || ''));
    if (!p) return { ok: false, error: 'Unknown order' };
    const files = (Array.isArray(b.files) ? b.files : []).slice(0, 12).map(x => Buffer.from(String(x || ''), 'base64')).filter(x => x.length > 100 && x.length < 15e6 && x.subarray(0, 5).toString('latin1') === '%PDF-');
    const t = now();
    if (!files.length) { // not dispatched yet (no invoice), or Amazon didn't answer: try again on a later sync
      const old = Date.now() - toD(p.order_date).getTime() > 45 * DAY;
      db.prepare('UPDATE purchases SET inv_checked_at=?, inv_tries=COALESCE(inv_tries,0)+1, inv_state=? WHERE id=?').run(t, old && b.status === 'ok' ? 'none' : null, p.id);
      return { ok: true, saved: 0 };
    }
    const dir = path.join(DIR, accountId); fs.mkdirSync(dir, { recursive: true });
    files.forEach((buf, i) => {
      const file = path.join(dir, String(b.orderId).replace(/[^\w-]/g, '') + '-' + (i + 1) + '.pdf'); fs.writeFileSync(file, buf);
      db.prepare('INSERT INTO inv_files(user_id,account_id,domain,order_id,idx,file,bytes,fetched_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(account_id,order_id,idx) DO UPDATE SET file=excluded.file, bytes=excluded.bytes, fetched_at=excluded.fetched_at')
        .run(userId, accountId, String(b.domain || ''), String(b.orderId), i + 1, path.relative(DIR, file), buf.length, t);
    });
    db.prepare("UPDATE purchases SET inv_state='got', inv_checked_at=? WHERE id=?").run(t, p.id);
    return { ok: true, saved: files.length };
  }

  // ---------- one PDF per account per period ----------
  function periodFiles(userId, accountId, start, end) {
    return db.prepare(`SELECT f.file FROM inv_files f JOIN purchases p ON p.account_id=f.account_id AND p.order_id=f.order_id
      WHERE f.user_id=? AND f.account_id=? AND p.order_date BETWEEN ? AND ? AND p.cancelled=0 ORDER BY p.order_date, p.order_id, f.idx`).all(userId, accountId, start, end).map(r => path.join(DIR, r.file));
  }
  const missingIn = (userId, accountId, start, end) => db.prepare("SELECT COUNT(*) n FROM purchases WHERE user_id=? AND account_id=? AND order_date BETWEEN ? AND ? AND cancelled=0 AND (inv_state IS NULL OR inv_state='none')").get(userId, accountId, start, end).n;
  async function build(userId, accountId, start, end) {
    const a = db.prepare('SELECT label FROM accounts WHERE id=? AND user_id=?').get(accountId, userId); if (!a) throw new Error('Account not found');
    const files = periodFiles(userId, accountId, start, end); if (!files.length) throw new Error('No invoices collected for that period yet');
    const { PDFDocument } = pdfLib(); const out = await PDFDocument.create(); let bad = 0;
    for (const f of files) {
      try { const src = await PDFDocument.load(fs.readFileSync(f), { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach(pg => out.addPage(pg)); }
      catch (e) { bad++; }
    }
    out.setTitle(a.label + ' invoices ' + dm(start) + ' to ' + dm(end)); out.setProducer('Accounts Hub');
    const name = (a.label.replace(/[\\/:*?"<>|]/g, '') + ' – ' + dm(start) + ' to ' + dm(end) + '.pdf');
    const dir = path.join(DIR, 'bundles', accountId); fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, start + '_' + end + '.pdf'); fs.writeFileSync(file, await out.save());
    const missing = missingIn(userId, accountId, start, end);
    const prev = db.prepare('SELECT built_at FROM inv_bundles WHERE user_id=? AND account_id=? AND start=?').get(userId, accountId, start);
    db.prepare(`INSERT INTO inv_bundles(user_id,account_id,start,end,file,name,invoices,missing,built_at) VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id,account_id,start) DO UPDATE SET end=excluded.end, file=excluded.file, name=excluded.name, invoices=excluded.invoices, missing=excluded.missing, built_at=excluded.built_at, drive_at=NULL, drive_err=NULL`)
      .run(userId, accountId, start, end, path.relative(DIR, file), name, files.length - bad, missing, now());
    return { name, file, invoices: files.length - bad, missing, unreadable: bad, first: !prev };
  }
  function bundleFile(userId, accountId, start) {
    const b = db.prepare('SELECT * FROM inv_bundles WHERE user_id=? AND account_id=? AND start=?').get(userId, accountId, start); if (!b) return null;
    const f = path.join(DIR, b.file); return fs.existsSync(f) ? { path: f, name: b.name } : null;
  }
  async function toDrive(userId, accountId, label, b) {
    const st = db.prepare('SELECT sheet_url, sheet_secret FROM settings WHERE user_id=?').get(userId) || {};
    if (!st.sheet_url) throw new Error('Connect your sheet first (Sheet setup)');
    const r = await fetch(st.sheet_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret: st.sheet_secret, action: 'invoice', folder: label, name: b.name, data: fs.readFileSync(b.file).toString('base64') }), redirect: 'follow' });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (!(j && j.ok)) throw new Error((j && j.error) || 'the sheet script needs updating: copy it again from Sheet setup and deploy a new version');
  }
  // hourly: periods that ended 3+ days ago get their PDF (and a rebuild when late invoices arrive, for 60 days)
  async function tick() {
    for (const s of db.prepare('SELECT user_id, discord_url FROM settings').all()) {
      const c = cfgOf(s.user_id); if (!c.on) continue;
      const today = ukToday(); const made = [];
      for (const a of db.prepare('SELECT id, label FROM accounts WHERE user_id=?').all(s.user_id)) {
        for (let k = 1; k <= Math.ceil(60 / c.every); k++) {
          const per = periodOf(c, addDays(today, -k * c.every)); if (addDays(per.end, 3) > today || per.end < c.from) continue;
          const have = periodFiles(s.user_id, a.id, per.start, per.end).length; if (!have) continue;
          const b = db.prepare('SELECT invoices, missing FROM inv_bundles WHERE user_id=? AND account_id=? AND start=?').get(s.user_id, a.id, per.start);
          if (b && b.invoices >= have) continue;
          try {
            const r = await build(s.user_id, a.id, per.start, per.end); if (r.first) made.push(r);
            if (c.drive) { try { await toDrive(s.user_id, a.id, a.label, r); db.prepare('UPDATE inv_bundles SET drive_at=? WHERE user_id=? AND account_id=? AND start=?').run(now(), s.user_id, a.id, per.start); }
              catch (e) { db.prepare('UPDATE inv_bundles SET drive_err=? WHERE user_id=? AND account_id=? AND start=?').run(String(e.message).slice(0, 200), s.user_id, a.id, per.start); } }
          } catch (e) { console.error('invoices', a.label, e.message); }
        }
      }
      if (made.length && s.discord_url) await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🧾 Invoices ready (' + made.length + ')', color: 0xD2B071,
        description: made.map(r => '**' + r.name.replace(/\.pdf$/, '') + '** · ' + r.invoices + ' invoice' + (r.invoices === 1 ? '' : 's') + (r.missing ? ' · ' + r.missing + ' order' + (r.missing === 1 ? '' : 's') + ' without one yet' : '')).join('\n').slice(0, 3800) + '\n\nDownload them from the hub › Invoices.' }] }).catch(() => {});
    }
  }

  // ---------- hub page ----------
  function view(userId) {
    const c = cfgOf(userId); const today = ukToday(); const cur = periodOf(c, today);
    const pers = []; for (let k = 0; k < 7; k++) { const p = periodOf(c, addDays(cur.start, -k * c.every)); if (p.end < c.from && k) break; pers.push(p); }
    const accts = db.prepare('SELECT id, label, email FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId);
    const stat = db.prepare(`SELECT account_id a, COUNT(*) orders, SUM(inv_state='got') got, SUM(inv_state='none') none FROM purchases WHERE user_id=? AND cancelled=0 AND order_date BETWEEN ? AND ? GROUP BY account_id`);
    const rows = pers.map(p => {
      const s = Object.fromEntries(stat.all(userId, p.start, p.end).map(r => [r.a, r]));
      return { ...p, current: p.start === cur.start, readyOn: addDays(p.end, 3), accounts: accts.map(a => {
        const x = s[a.id] || { orders: 0, got: 0, none: 0 }; const b = db.prepare('SELECT name, invoices, missing, built_at, drive_at, drive_err FROM inv_bundles WHERE user_id=? AND account_id=? AND start=?').get(userId, a.id, p.start) || null;
        return { id: a.id, label: a.label, email: a.email || '', orders: x.orders, got: x.got || 0, none: x.none || 0, waiting: x.orders - (x.got || 0) - (x.none || 0), files: periodFiles(userId, a.id, p.start, p.end).length, bundle: b };
      }) };
    });
    const tot = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(bytes),0) b FROM inv_files WHERE user_id=?').get(userId);
    return { cfg: c, periods: rows, stored: { files: tot.n, mb: Math.round(tot.b / 1048576 * 10) / 10 } };
  }
  // ---------- every order, every account: is its invoice in the hub? ----------
  const LATE_DAYS = 7; // dispatched orders get their invoice within a day or two; older than this without one = behind
  function coverage(userId) {
    const c = cfgOf(userId); const late = addDays(ukToday(), -LATE_DAYS);
    const accts = db.prepare('SELECT id, label, email FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId);
    const q = db.prepare(`SELECT COUNT(*) orders, SUM(inv_state='got') got, SUM(inv_state='none') none, MIN(order_date) first, MAX(CASE WHEN inv_state='got' THEN order_date END) lastGot,
      SUM(CASE WHEN inv_state IS NULL AND order_date<? THEN 1 ELSE 0 END) behind, MIN(CASE WHEN inv_state IS NULL THEN order_date END) oldestMissing
      FROM purchases WHERE user_id=? AND account_id=? AND cancelled=0 AND order_date>=?`);
    const rows = accts.map(a => { const x = q.get(late, userId, a.id, c.from) || {}; const orders = x.orders || 0, got = x.got || 0, none = x.none || 0;
      return { id: a.id, label: a.label, email: a.email || '', orders, got, none, missing: orders - got - none, behind: x.behind || 0, first: x.first || null, lastGot: x.lastGot || null, oldestMissing: x.oldestMissing || null, pct: orders ? Math.round((got + none) / orders * 1000) / 10 : 100 }; });
    const t = rows.reduce((o, r) => ({ orders: o.orders + r.orders, got: o.got + r.got, none: o.none + r.none, missing: o.missing + r.missing, behind: o.behind + r.behind }), { orders: 0, got: 0, none: 0, missing: 0, behind: 0 });
    return { auto: c.auto, from: c.from, lateDays: LATE_DAYS, accounts: rows, totals: t, stored: db.prepare('SELECT COUNT(*) n, COALESCE(SUM(bytes),0) b FROM inv_files WHERE user_id=?').get(userId) };
  }
  // search your purchases by ASIN, title or order number: date, account, qty, £ and the invoice PDF(s)
  function search(userId, qRaw, eurGbp) {
    const q = String(qRaw || '').trim().slice(0, 80); if (q.length < 2) return { q, rows: [] };
    const like = '%' + q.replace(/[%_]/g, '') + '%'; const ql = q.toLowerCase(); const asinQ = /^[A-Z0-9]{10}$/i.test(q) ? q.toUpperCase() : null;
    const accts = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(userId).map(a => [a.id, a]));
    const files = db.prepare('SELECT id, idx FROM inv_files WHERE user_id=? AND account_id=? AND order_id=? ORDER BY idx');
    const P = db.prepare(`SELECT id, account_id, domain, order_id, order_date, items, total, currency, cancelled, returned, inv_state, promo, shipping FROM purchases WHERE user_id=? AND (items LIKE ? OR order_id LIKE ?) ORDER BY order_date DESC, id DESC LIMIT 400`).all(userId, like, like);
    const rows = [];
    for (const p of P) {
      const it = fixItems(p); if (!it.length) continue; const priced = it.every(i => i.unitPrice != null); const base = it.map(i => (priced ? i.unitPrice : 1) * (i.qty || 1)); const sum = base.reduce((a, b) => a + b, 0) || 1;
      const fx = p.currency === 'EUR' ? (eurGbp || 0.86) : 1; const byOrder = String(p.order_id).toLowerCase().includes(ql); const a = accts[p.account_id] || {};
      const f = files.all(userId, p.account_id, p.order_id).map(x => x.id);
      it.forEach((i, n) => { if (!byOrder && !(asinQ ? i.asin === asinQ : (String(i.title || '').toLowerCase().includes(ql) || String(i.asin || '').toLowerCase().includes(ql)))) return;
        const line = p.total != null ? p.total * base[n] / sum : (i.unitPrice != null ? i.unitPrice * (i.qty || 1) : null);
        rows.push({ date: p.order_date, account: a.label || '', email: a.email || '', orderId: p.order_id, domain: p.domain, asin: i.asin || '', title: i.title || '', qty: i.qty || 1, qtyCheck: i.qtySrc === 'check',
          total: line == null ? null : Math.round(line * fx * 100) / 100, unit: line == null ? null : Math.round(line * fx / (i.qty || 1) * 100) / 100, orderTotal: p.total == null ? null : Math.round(p.total * fx * 100) / 100,
          cancelled: !!p.cancelled, returned: !!p.returned, invoice: f.length ? 'got' : (p.inv_state || 'missing'), files: f }); });
      if (rows.length >= 300) break;
    }
    return { q, rows, totals: { qty: rows.filter(r => !r.cancelled).reduce((a, r) => a + r.qty, 0), total: Math.round(rows.filter(r => !r.cancelled).reduce((a, r) => a + (r.total || 0), 0) * 100) / 100 } };
  }
  function fileOf(userId, id) { const r = db.prepare('SELECT f.file, f.order_id, f.idx, a.label FROM inv_files f LEFT JOIN accounts a ON a.id=f.account_id WHERE f.user_id=? AND f.id=?').get(userId, Math.trunc(+id) || 0); if (!r) return null;
    const full = path.join(DIR, r.file); if (!full.startsWith(DIR) || !fs.existsSync(full)) return null; return { path: full, name: r.order_id + (r.idx > 1 ? '-' + r.idx : '') + '.pdf' }; }
  // once a day: Discord when any account has dispatched orders older than a week with no invoice (a profile not syncing, signed out…)
  let lateDay = '';
  async function lateTick() {
    const d = ukToday(); if (d === lateDay) return; lateDay = d;
    for (const s of db.prepare('SELECT user_id, discord_url FROM settings').all()) {
      const c = cfgOf(s.user_id); if (!c.on || !c.auto || !s.discord_url) continue;
      const v = coverage(s.user_id); const bad = v.accounts.filter(a => a.behind > 0); if (!bad.length) continue;
      await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🧾 Invoices behind on ' + bad.length + ' account' + (bad.length === 1 ? '' : 's'), color: 0xE8A317,
        description: bad.map(a => '**' + (a.email || a.label) + '** · ' + a.behind + ' order' + (a.behind === 1 ? '' : 's') + ' over ' + LATE_DAYS + ' days old without an invoice (oldest ' + a.oldestMissing + ')').join('\n').slice(0, 3600) + '\n\nHubAIO collects them on that account\'s next sync. If it stays behind, open that profile: it may be signed out.' }] }).catch(() => null);
    }
  }
  // ---------- the monthly Amazon data download, sorted in your browser on the Invoices page ----------
  db.exec(`CREATE TABLE IF NOT EXISTS inv_sorted(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, account_id TEXT NOT NULL, number TEXT NOT NULL, kind TEXT, order_id TEXT, order_date TEXT, file TEXT, sorted_at TEXT NOT NULL, PRIMARY KEY(user_id, account_id, number));
CREATE TABLE IF NOT EXISTS inv_sort_runs(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, account_id TEXT NOT NULL, at TEXT NOT NULL, found INTEGER, dupes INTEGER, included INTEGER, files INTEGER, range TEXT);`);
  function match(userId, orderIds) { // which account an export belongs to: the one whose orders it contains
    const ids = [...new Set((Array.isArray(orderIds) ? orderIds : []).map(String).filter(x => /^\d{3}-\d{7}-\d{7}$/.test(x)))].slice(0, 5000);
    const accts = db.prepare('SELECT id, label, email FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId);
    const q = db.prepare('SELECT COUNT(*) n FROM purchases WHERE user_id=? AND account_id=? AND order_id=?');
    return accts.map(a => ({ id: a.id, label: a.label, email: a.email || '', matches: ids.reduce((n, o) => n + q.get(userId, a.id, o).n, 0) })).sort((x, y) => y.matches - x.matches);
  }
  function known(userId, accountId) { return db.prepare('SELECT number FROM inv_sorted WHERE user_id=? AND account_id=?').all(userId, accountId).map(r => r.number); }
  function record(userId, b) {
    const a = db.prepare('SELECT id FROM accounts WHERE id=? AND user_id=?').get(String(b.accountId || ''), userId); if (!a) return { ok: false, error: 'Account not found' };
    const t = now(); const ins = db.prepare('INSERT OR IGNORE INTO inv_sorted(user_id,account_id,number,kind,order_id,order_date,file,sorted_at) VALUES(?,?,?,?,?,?,?,?)'); let n = 0;
    for (const x of (Array.isArray(b.invoices) ? b.invoices : []).slice(0, 20000)) if (x && /^[A-Z0-9-]{6,30}$/.test(x.number || '')) n += Number(ins.run(userId, a.id, x.number, x.kind === 'credit' ? 'credit' : 'invoice', String(x.orderId || '').slice(0, 20), String(x.orderDate || '').slice(0, 10), String(x.file || '').slice(0, 200), t).changes || 0);
    db.prepare('INSERT INTO inv_sort_runs(user_id,account_id,at,found,dupes,included,files,range) VALUES(?,?,?,?,?,?,?,?)').run(userId, a.id, t, Math.trunc(+b.found) || 0, Math.trunc(+b.dupes) || 0, Math.trunc(+b.included) || 0, Math.trunc(+b.files) || 0, String(b.range || '').slice(0, 40));
    return { ok: true, saved: n };
  }
  function sortView(userId) {
    const accts = db.prepare('SELECT id, label, email FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId);
    const last = db.prepare('SELECT * FROM inv_sort_runs WHERE user_id=? AND account_id=? ORDER BY id DESC LIMIT 1'); const cnt = db.prepare('SELECT COUNT(*) n, MAX(order_date) upto FROM inv_sorted WHERE user_id=? AND account_id=?');
    return accts.map(a => { const r = last.get(userId, a.id); const c = cnt.get(userId, a.id); return { id: a.id, label: a.label, email: a.email || '', lastAt: r ? r.at : null, lastIncluded: r ? r.included : 0, lastRange: r ? r.range : '', total: c.n, upto: c.upto }; });
  }
  // last day of each month, 18:00 UK: Discord reminder to request each account's data
  async function remindTick() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    const lastDay = new Date(Date.UTC(+p.year, +p.month, 0)).getUTCDate(); if (+p.day !== lastDay || +p.hour < 18) return;
    const key = p.year + '-' + p.month;
    for (const s of db.prepare("SELECT user_id, discord_url FROM settings WHERE discord_url IS NOT NULL AND discord_url<>''").all()) {
      const c = cfgOf(s.user_id); if (!c.remind) continue;
      if (db.prepare('SELECT 1 FROM discord_sent WHERE user_id=? AND skey=?').get(s.user_id, 'invremind|' + key)) continue;
      const accts = db.prepare('SELECT label, email FROM accounts WHERE user_id=? ORDER BY sort, label').all(s.user_id);
      const r = await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🧾 Month end: request your Amazon invoices', color: 0xD2B071,
        description: 'For each account, open **Request your data**, tick **Your Orders**, and confirm by email. When Amazon\'s download arrives (usually within a few days), drop it on the hub\'s **Invoices** page.\n\nhttps://www.amazon.co.uk/hz/privacy-central/data-requests/preview.html\n\n' + accts.map(a => '• ' + (a.email || a.label)).join('\n').slice(0, 2500) }] });
      if (r.ok) db.prepare('INSERT OR IGNORE INTO discord_sent(user_id,skey,sent_at) VALUES(?,?,?)').run(s.user_id, 'invremind|' + key, now());
    }
  }
  return { cfgOf, setCfg, want, receive, build, bundleFile, toDrive, tick, view, coverage, search, fileOf, lateTick, periodOf, match, known, record, sortView, remindTick };
};
