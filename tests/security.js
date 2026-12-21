const fs = require('fs'); const path = require('path'); const zlib = require('zlib'); const { execFileSync } = require('child_process');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const dir = fs.mkdtempSync('/tmp/claude-0/sec/d'); const S = require('/home/claude/amazon-hub/secure.js')({ dataDir: dir });
(async () => {
  const sealed = S.seal('sk-ant-secret-123'); chk(sealed.startsWith('enc1:') && !sealed.includes('secret') && S.open(sealed) === 'sk-ant-secret-123', 'seal/open round trip, nothing readable in the stored value');
  chk(S.open('plain-old') === 'plain-old' && S.seal(sealed) === sealed && S.seal('') === '' && S.seal(null) === null, 'plain values pass through; never sealed twice; empty stays empty');
  chk(fs.statSync(path.join(dir, 'hub.key')).size === 64, 'key file in the data folder, not the database');
  const S2 = require('/home/claude/amazon-hub/secure.js')({ dataDir: fs.mkdtempSync('/tmp/claude-0/sec/e') }); chk(S2.open(sealed) === null, 'a different key cannot open it');
  for (const u of ['http://127.0.0.1/x', 'http://localhost:3080/api', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://[::1]/', 'http://172.20.1.1/', 'file:///etc/passwd', 'http://8.8.8.8:3080/', 'http://100.64.0.1/', 'http://[::ffff:127.0.0.1]/', 'http://0.0.0.0/'])
    chk(!(await S.publicUrl(u)), 'refused: ' + u);
  chk(await S.publicUrl('https://8.8.8.8/x'), 'allowed: a public address');
  // encrypted backup + the decrypt tool
  const db = Buffer.from('SQLite format 3\0 pretend database'); const enc = S.sealFile(zlib.gzipSync(db)); const f = path.join(dir, 'hub-2026-12-18.db.gz.enc'); fs.writeFileSync(f, enc);
  chk(!enc.includes(Buffer.from('pretend')), 'backup file is unreadable without the key');
  const out = execFileSync('node', ['/home/claude/amazon-hub/tools/decrypt-backup.js', f, S.backupKey().toString('hex')]).toString(); chk(/Done/.test(out) && fs.readFileSync(path.join(dir, 'hub-2026-12-18.db')).equals(db), 'decrypt tool restores the exact database');
  let bad = ''; try { execFileSync('node', ['/home/claude/amazon-hub/tools/decrypt-backup.js', f, 'ab'.repeat(32)]); } catch (e) { bad = e.stdout.toString(); } chk(/wrong key/.test(bad), 'wrong key refused');
  // deal keys sealed in the database, plain to the hub
  const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(':memory:'); d.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); d.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
  const D = require('/home/claude/amazon-hub/deals.js')({ db: d, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async () => ({ ok: true }), secure: S });
  d.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)"); d.exec("UPDATE deal_rules SET keepa_key='kp-123', ai_key='sk-ant-1', webhook='https://discord.com/api/webhooks/1/x', bd_key='bd-9'");
  const R = D.rules(1); const raw = d.prepare('SELECT keepa_key, ai_key, webhook, bd_key FROM deal_rules').get();
  chk(R.keepa_key === 'kp-123' && R.ai_key === 'sk-ant-1' && R.bd_key === 'bd-9', 'hub reads keys as normal');
  chk(Object.values(raw).every(v => String(v).startsWith('enc1:')) && !JSON.stringify(raw).includes('sk-ant'), 'database holds them encrypted after first read');
  chk(D.rules(1).ai_key === 'sk-ant-1', 'second read still fine');
  const resolved = await D.resolveLink({ id: 1, url: 'http://127.0.0.1:3080/api/state' }); chk(resolved === 'http://127.0.0.1:3080/api/state', 'monitor link to this machine: not fetched');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
