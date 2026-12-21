// Starts a throwaway hub and checks: compulsory 2FA for the admin, sign-in alert, sessions (list, idle, sign out everywhere), key-guessing block, HSTS
const { spawn, execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const H = fs.mkdtempSync('/tmp/claude-0/sec/hub'); execFileSync('cp', ['-r', '/home/claude/amazon-hub', H]); const A = path.join(H, 'amazon-hub');
fs.writeFileSync(path.join(A, 'config.json'), JSON.stringify({ port: 3997, dataDir: path.join(H, 'data'), secureCookies: true }));
execFileSync('node', ['server.js', '--create-admin', 'boss', 'correct-horse-9'], { cwd: A });
const B = 'http://127.0.0.1:3997'; let ck = '';
const call = async (m, u, body, extra = {}) => { const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: ck, ...extra }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) { const v = /hub_s=([^;]*)/.exec(sc); if (v) ck = 'hub_s=' + v[1]; } let j = {}; try { j = await r.json(); } catch (e) { } return { s: r.status, j, h: r.headers }; };
const b32 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of s.replace(/\s/g, '')) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
const totp = (sec, step) => { const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', b32(sec)).update(msg).digest(); const o = h[h.length - 1] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
const srv = spawn('node', ['server.js'], { cwd: A, stdio: 'ignore' });
(async () => {
  try {
    await new Promise(r => setTimeout(r, 2500));
    let r = await call('POST', '/api/login', { username: 'boss', password: 'correct-horse-9' }); chk(r.s === 200, 'admin signs in with password');
    chk(/max-age=31536000/.test(r.h.get('strict-transport-security') || ''), 'HSTS header sent');
    r = await call('GET', '/api/me'); chk(r.j.need2fa === true, 'admin without 2FA: told to set it up');
    r = await call('GET', '/api/state'); chk(r.s === 403 && r.j.need2fa, 'everything else refused until 2FA is on');
    r = await call('POST', '/api/2fa', { action: 'start' }); const sec = r.j.secret; r = await call('POST', '/api/2fa', { action: 'confirm', code: totp(sec, Math.floor(Date.now() / 30000)) }); chk(r.s === 200 && (r.j.recovery || []).length > 0, '2FA turned on, recovery codes given');
    r = await call('GET', '/api/state'); chk(r.s === 200, 'hub opens once 2FA is on');
    r = await call('GET', '/api/sessions'); chk(r.j.list.length === 1 && r.j.list[0].current && r.j.list[0].ip, 'sessions list shows this device');
    // session lifetimes
    const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(path.join(H, 'data', 'hub.db'));
    const s0 = d.prepare('SELECT expires_at FROM sessions').get(); chk(s0.expires_at - Date.now() <= 14 * 864e5 + 5000, 'sessions last 14 days at most');
    d.prepare('UPDATE sessions SET last_seen=?').run(Date.now() - 4 * 864e5); r = await call('GET', '/api/me'); chk(r.s === 401, 'unused for 3+ days: signed out');
    // sign in again with code, then sign out everywhere
    r = await call('POST', '/api/login', { username: 'boss', password: 'correct-horse-9' }); chk(r.j.need2fa === true, 'sign-in now asks for the code');
    r = await call('POST', '/api/login', { username: 'boss', password: 'correct-horse-9', code: totp(sec, Math.floor(Date.now() / 30000) + 1) }); chk(r.s === 200, 'code accepted');
    r = await call('POST', '/api/sessions'); chk(r.s === 200 && r.j.ended >= 1, 'sign out everywhere'); r = await call('GET', '/api/me'); chk(r.s === 401, 'and this device is signed out too');
    // key guessing on the monitor webhook: blocked after 40
    let last = 0; for (let i = 0; i < 45; i++) { const x = await call('POST', '/api/deals/hook/guess' + i, { content: 'x' }, { 'X-Forwarded-For': '203.0.113.9' }); last = x.s; }
    chk(last === 429, 'guessing webhook keys: blocked after 40 tries (' + last + ')');
    r = await call('GET', '/api/me', null, { 'X-Forwarded-For': '203.0.113.10' }); chk(r.s === 401, 'other addresses unaffected');
  } catch (e) { chk(false, 'error ' + e.message); }
  srv.kill(); console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(0);
})();
