// HubAIO Multilogin runner — runs on the VPS next to the hub.
// Opens each Multilogin profile that has work waiting in the hub (a scheduled sync, a Sync press or
// "Check for codes now"), lets HubAIO inside it do the run, then closes it. One profile at a time.
//   node runner.js setup   first-time setup (asks for the hub address, runner key and your Multilogin login once)
//   node runner.js test    opens the first linked profile for 90 seconds, then closes it
//   node runner.js sync <name>   opens that one profile on this computer and syncs it now (a real test), whatever the runner is set to
// The Discount profile (portal offers + OA re-checks) is opened at the check times set in the hub (OA > Portal offers > Times).
// Which profile belongs to which account is set in the hub (menu > Multilogin runner), not here.
//   node runner.js         the normal loop (the scheduled task runs this)
// No packages needed: Node 22+ only. Your Multilogin password is never stored.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), readline = require('readline');
const DIR = __dirname, CFG = path.join(DIR, 'runner.json'), LOG = path.join(DIR, 'runner.log');
const MLX = process.env.MLX_API || 'https://api.multilogin.com', LAUNCH = process.env.MLX_LAUNCH || 'https://launcher.mlx.yt:45001/api';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const stamp = () => new Date().toLocaleString('en-GB');
function log(m) { const line = '[' + stamp() + '] ' + m; console.log(line); try { fs.appendFileSync(LOG, line + '\n'); const st = fs.statSync(LOG); if (st.size > 2e6) fs.writeFileSync(LOG, fs.readFileSync(LOG, 'utf8').slice(-1e6)); } catch (e) {} }
const loadCfg = () => { try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { return null; } };
const saveCfg = c => fs.writeFileSync(CFG, JSON.stringify(c, null, 2));

async function http(url, { method = 'GET', token, body, timeout = 60000 } = {}) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { method, signal: ac.signal, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) {}
    return { ok: r.ok, status: r.status, j, text };
  } finally { clearTimeout(t); }
}
const mlxErr = r => (r.j && r.j.status && (r.j.status.message || r.j.status.error_code)) || (r.text || '').slice(0, 200) || ('HTTP ' + r.status);

// ---------- hub ----------
const hub = (c, p, body) => http(c.hub.replace(/\/$/, '') + p, { method: body ? 'POST' : 'GET', token: c.runnerKey, body });
async function hubAccounts(c) { const r = await hub(c, '/api/runner/accounts'); if (!r.ok) throw new Error('Hub: ' + ((r.j && r.j.error) || 'HTTP ' + r.status)); return r.j.accounts; }
async function heartbeat(c, note) { try { await hub(c, '/api/runner/heartbeat', { note }); } catch (e) {} }

// ---------- Multilogin ----------
async function startProfile(m) {
  // a normal start (no automation flag, so the browser looks like any other); older launchers need the flag
  for (const q of ['', '?automation_type=selenium']) {
    let r;
    try { r = await http(LAUNCH + '/v2/profile/f/' + m.folderId + '/p/' + m.profileId + '/start' + q, { token: CUR.mlxToken, timeout: 120000 }); }
    catch (e) { // nothing answering on this computer: the Multilogin app (its agent) isn't running here
      const why = (e && e.cause && (e.cause.code || e.cause.message)) || (e && e.name === 'AbortError' ? 'timed out' : e && e.message) || 'no answer';
      return { ok: false, error: "can't reach Multilogin on this computer (" + why + "). Open the Multilogin app on " + require('os').hostname() + ' and sign in, then try again' };
    }
    if (r.ok) return { ok: true };
    const msg = mlxErr(r);
    if (/already|running|in use|launched/i.test(msg)) return { ok: true, alreadyOpen: true };
    if (r.status === 401) return { ok: false, error: 'Multilogin token expired or wrong. Run setup again (install-runner.bat).' };
    if (q) return { ok: false, error: msg };
  }
}
async function stopProfile(m) { try { await http(LAUNCH + '/v1/profile/stop/p/' + m.profileId, { token: CUR.mlxToken, timeout: 60000 }); } catch (e) {} }

async function mlxProfiles(c) {
  const out = [];
  for (let off = 0; off < 1000; off += 100) {
    const r = await http(MLX + '/profile/search', { method: 'POST', token: c.mlxToken, body: { is_removed: false, limit: 100, offset: off, search_text: '', storage_type: 'all', order_by: 'created_at', sort: 'asc' } });
    if (r.status === 401) throw new Error('Multilogin token expired or wrong. Run install-runner.bat again and get a new token.');
    const list = (r.j && r.j.data && r.j.data.profiles) || []; if (!r.ok) throw new Error('Multilogin: ' + mlxErr(r));
    out.push(...list.map(p => ({ id: p.id, folderId: p.folder_id, name: p.name }))); if (list.length < 100) break;
  }
  return out;
}
async function pushProfiles(c) { const list = await mlxProfiles(c); const r = await hub(c, '/api/runner/profiles', { profiles: list }); if (!r.ok) throw new Error('Hub: ' + ((r.j && r.j.error) || 'HTTP ' + r.status)); return list; }
const linked = list => list.filter(a => a.mlx && a.mlx.id).map(a => ({ accountId: a.id, account: a.email || a.label, profileId: a.mlx.id, folderId: a.mlx.folderId, name: a.mlx.name }));

// ---------- one profile ----------
async function serve(c, m, acct) {
  const reqId = acct.request && acct.request.id; const mode = acct.request && acct.request.mode; const what = mode === 'portal' ? 'portal offers and OA checks' : mode === 'actions' ? 'Selling review cancels' : mode === 'codes' ? 'code check' : mode === 'open' ? 'open a page you clicked in the hub' : mode === 'signin' ? 'sign-in' : 'sync';
  const keepOpen = mode === 'open' || mode === 'signin'; // you're about to use it: leave it open
  if (keepOpen) { const cl = await hub(c, '/api/runner/claim', { id: reqId, host: require('os').hostname() }).catch(() => null); if (!cl || !cl.ok || !cl.j || !cl.j.ok) return { acct, ok: true, note: 'taken by another computer', skip: true }; }
  log('Opening ' + (m.name || m.profileId) + ' for ' + (acct.email || acct.label) + ' (' + what + ')');
  const s = await startProfile(m);
  if (keepOpen) await hub(c, '/api/runner/state', s.ok ? { id: reqId, state: 'started' } : { id: reqId, state: 'failed', error: "couldn't start the Multilogin profile on " + require('os').hostname() + ': ' + s.error }).catch(() => null);
  if (!s.ok) { log('  Could not open it: ' + s.error); return { acct, ok: false, note: 'could not open (' + s.error + ')' }; }
  log('  ' + (s.alreadyOpen ? 'Profile was already open' : 'Profile started') + ', waiting for HubAIO in it');
  const t0 = Date.now(); const limit = (keepOpen ? 4 : (mode === 'portal' ? 45 : (c.maxMinutes || 25))) * 60e3; let picked = false, result = null, ok = false; const maxMin = mode === 'portal' ? 45 : (c.maxMinutes || 25);
  const expires = keepOpen && acct.request.createdAt ? new Date(acct.request.createdAt).getTime() + 10 * 60e3 : Infinity;
  while (Date.now() - t0 < limit) {
    await sleep(keepOpen ? 4000 : 15000); // a clicked link: check often, you're waiting for it
    let r; try { const x = await hub(c, '/api/runner/req?id=' + reqId); r = x.ok ? x.j : null; } catch (e) { r = null; }
    if (r && r.missing) { result = 'request no longer exists'; break; }
    if (r && r.pickedAt) picked = true;
    if (r && r.doneAt) { result = r.result || 'done'; ok = !/^failed|stopped/i.test(r.result || ''); break; }
    if (!picked && Date.now() > expires) { result = 'the click expired before HubAIO in this profile picked it up (is HubAIO 2.3+ connected in this profile?)'; break; }
    if (!picked && Date.now() - t0 > (keepOpen ? 2 : 5) * 60e3) { result = 'HubAIO never picked it up: is HubAIO installed and connected in this profile?'; break; }
  }
  if (!result) result = picked ? 'still running after ' + maxMin + ' min' : 'no answer';
  log('  ' + (ok ? 'Done: ' : 'Problem: ') + result);
  if (!keepOpen) await sleep(10000); // let HubAIO finish sending
  if (keepOpen) log('  Left open for you'); else if (!s.alreadyOpen) { await stopProfile(m); log('  Closed the profile'); } else log('  It was already open, so it was left open');
  return { acct, ok, note: result };
}

// ---------- the loop ----------
let CUR = null; const FAILS = new Map(); const BUSY = new Set(); const RESULTS = []; let BG = null; // profiles being served right now · finished jobs to report · the background job running
async function loop() {
  let c = loadCfg(); if (!c || !c.runnerKey || !c.mlxToken) { log('Not set up yet. Run install-runner.bat first.'); process.exit(1); }
  CUR = c; log('Runner started on ' + require('os').hostname() + ' (' + ({ links: 'opens pages you click in the hub', background: 'background syncs and code checks only' }[c.role] || 'everything') + ')' + (c.role === 'links' ? '' : '. Scheduled rounds at ' + (c.times || []).join(', ')) + '. Profiles are linked to accounts in the hub.');
  let lastPush = 0;
  const done = new Set(); // "date|time" rounds already queued
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  for (const t of c.times || []) { const [h, mi] = t.split(':').map(Number); const d = new Date(); d.setHours(h, mi, 0, 0); if (d < new Date()) done.add(today() + '|' + t); } // don't fire old rounds on start-up
  let lastBeat = 0;
  for (;;) {
    try {
      c = loadCfg() || c; CUR = c;
      if (Date.now() - lastPush > 30 * 60e3) { try { const n = (await pushProfiles(c)).length; if (!lastPush) log('Sent ' + n + ' Multilogin profile(s) to the hub'); } catch (e) { log('Could not list Multilogin profiles: ' + e.message); } lastPush = Date.now(); }
      let list = await hubAccounts(c); const map = linked(list);
      // a scheduled round: ask every mapped account for a full sync
      for (const t of (c.role === 'links' ? [] : c.times || [])) {
        const [h, mi] = t.split(':').map(Number); const d = new Date(); d.setHours(h, mi, 0, 0);
        const k = today() + '|' + t;
        if (new Date() >= d && !done.has(k)) { done.add(k); const accts = map.filter(m => m.accountId !== 'portal'); log('Scheduled round ' + t + ': asking ' + accts.length + ' linked account(s) to sync'); for (const m of accts) await hub(c, '/api/runner/request', { accountId: m.accountId }); list = await hubAccounts(c); }
      }
      const results = RESULTS.splice(0);
      const isLinkReq = m => { const a = list.find(x => x.id === m.accountId); return a && a.request && (a.request.mode === 'open' || a.request.mode === 'signin'); };
      for (const m of [...map.filter(isLinkReq), ...map.filter(m => !isLinkReq(m))]) { // clicked links first
        const a = list.find(x => x.id === m.accountId); if (!a || !a.request || a.request.doneAt || a.request.pickedAt) continue;
        if (BUSY.has(m.accountId)) continue; // already on it
        const isLink = a.request.mode === 'open' || a.request.mode === 'signin';
        const age = Date.now() - new Date(a.request.createdAt).getTime();
        if (isLink && age > 9 * 60e3) continue; // a click from more than ~10 minutes ago has expired: don't open a profile for it
        if (isLink && a.request.claimedBy) continue; // another computer's runner is starting it
        if (isLink && !a.request.clickHere && age < 45e3) continue; // clicked on another computer: its own runner gets the first go
        if ((c.role === 'links' && !isLink) || (c.role === 'background' && isLink)) continue; // the other computer does this job
        if (a.extSeen && Date.now() - new Date(a.extSeen).getTime() < 3 * 60e3 && (!isLink || age < 40e3)) continue; // that profile is already open and checking in (a click it hasn't taken within 40 s: it was probably closed, so start it)
        if (!isLink && BG) continue; // one background job at a time; clicked links never wait behind it
        const fl = FAILS.get(m.accountId); if (!isLink && fl && Date.now() < fl.until) continue; // it failed recently: wait before opening it again (stops a broken profile popping up every few minutes)
        BUSY.add(m.accountId);
        const job = serve(c, m, a).catch(e => ({ acct: a, ok: false, note: e.message })).then(r => { BUSY.delete(m.accountId); if (!isLink) BG = null; if (!r.skip) RESULTS.push(r);
          if (!isLink) { if (r.ok) FAILS.delete(m.accountId); else { const n = ((FAILS.get(m.accountId) || {}).n || 0) + 1; const mins = Math.min(30 * 2 ** (n - 1), 360); FAILS.set(m.accountId, { n, until: Date.now() + mins * 60e3 }); log('  ' + (m.name || m.profileId) + ' failed ' + n + ' time(s) in a row: not opening it again for ' + mins + ' min (fix the profile, then restart the runner to try straight away)'); } } });
        if (!isLink) BG = job;
        await sleep(isLink ? 1000 : 5000);
      }
      if (results.length || Date.now() - lastBeat > 10 * 60e3) {
        const note = results.length ? 'Last round ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + ': ' + results.filter(r => r.ok).length + ' of ' + results.length + ' ok' + (results.some(r => !r.ok) ? ' · ' + results.filter(r => !r.ok).map(r => (r.acct.email || r.acct.label) + ': ' + r.note).join(' · ') : '') : null;
        if (note) c.lastNote = note; await heartbeat(c, require('os').hostname() + ' (' + ({ links: 'opens clicked pages', background: 'background syncs' }[c.role] || 'everything') + '): ' + (c.lastNote || 'waiting for work')); lastBeat = Date.now();
      }
    } catch (e) { log('Error: ' + e.message); await heartbeat(c, 'Error: ' + e.message); }
    await sleep(10000); // quick enough that a link clicked in the hub opens its profile within about 15 seconds
  }
}

// ---------- setup ----------
function ask(q, hidden) {
  if (hidden && process.stdin.isTTY) return new Promise(res => { // typed characters show as *
    process.stdout.write(q); let v = ''; const inp = process.stdin; inp.setRawMode(true); inp.resume(); inp.setEncoding('utf8');
    const on = ch => {
      if (ch === '\r' || ch === '\n') { inp.setRawMode(false); inp.pause(); inp.removeListener('data', on); process.stdout.write('\n'); res(v); }
      else if (ch === '\u0003') process.exit(1);
      else if (ch === '\b' || ch === '\u007f') { if (v) { v = v.slice(0, -1); process.stdout.write('\b \b'); } }
      else { v += ch; process.stdout.write('*'.repeat(ch.length)); }
    };
    inp.on('data', on);
  });
  return new Promise(res => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, a => { rl.close(); res(a.trim()); }); });
}
async function setup() {
  const prev = loadCfg() || {};
  console.log('\n=== HubAIO Multilogin runner setup ===\n');
  const defHub = prev.hub || process.env.HUB_URL || 'http://127.0.0.1:3080';
  const hubUrl = (await ask('Hub address [' + defHub + ']: ') || defHub).replace(/\/$/, '');
  console.log('\n1) In the hub: menu (your name) > Multilogin runner > New runner key. Copy it.');
  const runnerKey = await ask('Paste the runner key' + (prev.runnerKey ? ' [Enter keeps the current one]' : '') + ': ') || prev.runnerKey;
  const c = { hub: hubUrl, runnerKey, times: prev.times || ['09:20', '17:40'], maxMinutes: prev.maxMinutes || 25 };
  CUR = c;
  let accts; try { accts = await hubAccounts(c); } catch (e) { console.log('\n' + e.message); process.exit(1); }
  console.log('Hub OK: ' + accts.length + ' account(s).\n');
  console.log('2) Your Multilogin login. Used once to get an automation token; the password is not saved.');
  let mlxToken = prev.mlxToken;
  if (!mlxToken || (await ask('Get a new Multilogin token? (y/N): ')).toLowerCase() === 'y') {
    const email = await ask('Multilogin email: '); const pw = await ask('Multilogin password: ', true);
    const si = await http(MLX + '/user/signin', { method: 'POST', body: { email, password: crypto.createHash('md5').update(pw).digest('hex') } });
    const tok = si.j && si.j.data && si.j.data.token; if (!tok) { console.log('\nMultilogin sign-in failed: ' + mlxErr(si)); process.exit(1); }
    mlxToken = null;
    for (const exp of ['no_exp', '1y', '6m', '3m', '1m', '30d', '7d', '24h', '1d']) {
      const r = await http(MLX + '/workspace/automation_token?expiration_period=' + exp, { token: tok });
      const t = r.j && r.j.data && r.j.data.token; if (t) { mlxToken = t; console.log('Automation token created (expiry: ' + exp + ').'); break; }
    }
    if (!mlxToken) { console.log('\nCould not create an automation token. Automation needs Multilogin Pro 10 or higher, signed in as the workspace owner.'); process.exit(1); }
  }
  c.mlxToken = mlxToken; CUR = c;
  let profiles; try { profiles = await pushProfiles(c); } catch (e) { console.log('\n' + e.message); process.exit(1); }
  console.log('\n3) Sent your ' + profiles.length + ' Multilogin profile(s) to the hub.');
  console.log('   Link each one to its account in the hub: menu > Multilogin runner. New profiles show up there by themselves.');
  console.log('\n4) What should this computer do?');
  console.log('   1  Everything (one computer does it all)');
  console.log('   2  Only open pages I click in the hub (your own desktop: profiles open here, where you work)');
  console.log('   3  Only background syncs and code checks (an always-on VPS: nothing pops up on your desktop)');
  const curRole = { all: '1', links: '2', background: '3' }[prev.role || 'all'];
  const rr = (await ask('   Choose 1, 2 or 3 [' + curRole + ']: ')) || curRole;
  c.role = { '1': 'all', '2': 'links', '3': 'background' }[rr] || 'all';
  if (c.role !== 'links') {
    const t = await ask('\n5) Times for the scheduled rounds, 24h, comma separated [' + c.times.join(', ') + ']: ');
    if (t) c.times = t.split(',').map(x => x.trim()).filter(x => /^\d{1,2}:\d{2}$/.test(x));
  }
  saveCfg(c);
  console.log('\nSaved.');
  await heartbeat(c, 'Set up · ' + profiles.length + ' Multilogin profile(s) found · rounds at ' + c.times.join(', '));
}
async function test() {
  const c = loadCfg(); CUR = c; if (!c) { console.log('Run setup first.'); process.exit(1); }
  const map = linked(await hubAccounts(c)); if (!map.length) { console.log('No profiles are linked yet. In the hub: menu > Multilogin runner, link a profile to its account, then run the test again.'); return; }
  const m = map[0]; console.log('Opening ' + m.name + '...');
  const s = await startProfile(m); if (!s.ok) { console.log('Failed: ' + s.error); process.exit(1); }
  console.log(s.alreadyOpen ? 'It was already open.' : 'Opened. Closing it again in 90 seconds...'); await sleep(90000);
  if (!s.alreadyOpen) await stopProfile(m); console.log('Test finished. If a browser window opened and closed, the runner works.');
}

// "node runner.js sync <name>": opens that one Multilogin profile here and syncs it now, whatever this computer's runner is set to (a real test)
async function syncNow(name) {
  const c = loadCfg(); CUR = c; if (!c || !c.runnerKey || !c.mlxToken) { console.log('Run setup first.'); process.exit(1); }
  const all = await hubAccounts(c); const map = linked(all).map(x => ({ ...x, label: (all.find(a => a.id === x.accountId) || {}).label || '' })); const q = String(name || '').toLowerCase();
  const keys = x => [x.name, x.account, x.label].map(v => String(v || '').toLowerCase());
  const m = q && (map.find(x => keys(x).includes(q)) || map.find(x => keys(x).some(v => v.includes(q))));
  if (!m) { console.log((q ? 'No linked profile matches "' + name + '". ' : '') + 'Linked profiles:\n  ' + map.map(x => (x.label || x.account) + '  ·  profile ' + x.name).join('\n  ')); process.exit(1); }
  const t0 = Date.now(); log('Sync test: opening ' + m.name + ' (' + m.account + ') on this computer');
  const s = await startProfile(m); if (!s.ok) { log('  Could not open it: ' + s.error); process.exit(1); }
  log('  ' + (s.alreadyOpen ? 'It was already open' : 'Profile started') + ': waiting for HubAIO in it to check in with the hub');
  let a = null; for (let i = 0; i < 36; i++) { await sleep(5000); a = (await hubAccounts(c)).find(x => x.id === m.accountId); if (a && a.extSeen && new Date(a.extSeen).getTime() > t0 - 5000) break; a = null; }
  if (!a) { log('  HubAIO in that profile never checked in (3 min): the profile has no connection, or HubAIO is not connected in it. Leaving it open so you can look.'); process.exit(1); }
  log('  HubAIO checked in (version ' + (a.extVersion || '?') + '): asking it to sync');
  await hub(c, '/api/runner/request', { accountId: m.accountId });
  a = (await hubAccounts(c)).find(x => x.id === m.accountId);
  const r = await serve(c, m, a);
  if (!s.alreadyOpen) { await stopProfile(m); log('  Closed the profile'); }
  log('Sync test ' + (r.ok ? 'PASSED' : 'FAILED') + ' in ' + Math.round((Date.now() - t0) / 1000) + 's: ' + r.note);
  process.exit(r.ok ? 0 : 1);
}

const cmd = process.argv[2];
(cmd === 'setup' ? setup() : cmd === 'test' ? test() : cmd === 'sync' ? syncNow(process.argv.slice(3).join(' ')) : loop()).catch(e => { log('Fatal: ' + (e && e.message || e)); process.exit(1); });
