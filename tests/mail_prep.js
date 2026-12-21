require('fs').mkdirSync('/tmp/claude-0/mt', { recursive: true }); require('fs').copyFileSync('/tmp/claude-0/hubt/data/hub.db', '/tmp/claude-0/mt/hub.db');
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('/tmp/claude-0/mt/hub.db');
const sent = []; const discordPost = async (url, body, direct) => { sent.push({ to: url.slice(-10), body, direct }); return { ok: true }; };
const mail = require('/home/claude/amazon-hub/mail.js')({ db, now: () => new Date().toISOString(), dataDir: '/tmp/claude-0/mt', discordPost, retailerOf: () => null, metaGet: () => null, metaSet: () => {} });
const u = db.prepare('SELECT user_id FROM accounts LIMIT 1').get().user_id;
db.prepare("UPDATE settings SET discord_url='https://discord.com/api/webhooks/1/MAINmain', prep_url='https://discord.com/api/webhooks/2/PREPprep', codes_off=0 WHERE user_id=?").run(u);
const cols = db.prepare("PRAGMA table_info(mail_orders)").all().map(c => c.name);
const ins = (o) => { const k = Object.keys(o).filter(x => cols.includes(x)); return db.prepare('INSERT INTO mail_orders(' + k.join(',') + ') VALUES(' + k.map(() => '?').join(',') + ')').run(...k.map(x => o[x])).lastInsertRowid; };
let kn = 0; const base = { get key() { return 'k' + (++kn) + Date.now(); }, user_id: u, status: 'out', retailer: 'Currys', order_ref: '7012345678', courier: 'DPD', track_no: '15501234567890', otp: '4821', to_email: 'testemail1@example.com', updated_at: new Date().toISOString(), created_at: new Date().toISOString() };
(async () => {
  const a = ins(base); await mail._alertOtp(u, a);
  const b = ins({ ...base, retailer: 'Argos', otp: '9930', personal: 1 }); await mail._alertOtp(u, b);
  for (const x of sent) console.log((x.to.includes('PREP') ? 'PREP' : 'MAIN').padEnd(5), x.body.embeds ? x.body.embeds[0].title + ' | ' + x.body.embeds[0].description.replace(/\n/g, ' / ') : 'text: ' + x.body.content);
  const prep = sent.filter(x => x.to.includes('PREP')); const leak = JSON.stringify(prep).includes('testemail1');
  console.log(prep.length === 2 && !leak && !JSON.stringify(prep).includes('9930') && sent.filter(x => x.to.includes('MAIN')).length === 4 ? 'PASS' : 'FAIL', '· email in prep messages:', leak);
})();
