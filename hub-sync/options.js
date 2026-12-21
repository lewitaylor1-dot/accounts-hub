const $ = id => document.getElementById(id);
const send = m => new Promise(r => chrome.runtime.sendMessage(m, r));
const TLD = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function getCfg() { return (await chrome.storage.local.get('cfg')).cfg || {}; }
async function setCfg(p) { const c = await getCfg(); await chrome.storage.local.set({ cfg: { ...c, ...p } }); }
function msg(el, text, ok) { $(el).textContent = text; $(el).className = 'msg ' + (ok ? 'ok' : 'err'); }

async function load() {
  const s = await send({ type: 'status' }); const c = s.cfg;
  $('hubUrl').value = c.hubUrl; $('token').value = c.token; $('key').value = c.key; $('times').value = (c.times || []).join(', '); $((c.scheduleMode === 'custom') ? 'modeCustom' : 'modeAmpm').checked = true; $('times').disabled = c.scheduleMode !== 'custom'; $('enabled').checked = c.enabled !== false; $('runIn').value = c.runIn || 'tab';
  paint(s);
}
function storeRows(s, compact) {
  const st = s.state || {}; const r = st.results || {}; const busy = s.running ? (st.runningDomains || Object.keys(TLD)) : [];
  const doms = [...new Set([...((st.account && st.account.domains) || []), ...Object.keys(r)])].filter(d => TLD[d]);
  if (!doms.length) return '<div class="dim">Save and test your connection to see this account\'s stores.</div>';
  return doms.map(d => { const x = r[d]; const isBusy = s.running && busy.includes(d);
    const info = isBusy ? '<span class="dim">Running…</span>' : !x ? '<span class="dim">Not run yet</span>' : x.status === 'ok' ? '<span>' + x.orders + ' orders · <b>' + x.newOrders + ' new</b>' + (x.liveSubs != null ? ' · ' + x.liveSubs + ' live subs' : '') + (!compact && x.lockDate ? ' · edit by ' + x.lockDate : '') + '</span>' : '<span>' + esc(compact ? x.status.replace('_', ' ') : (x.message || x.status)) + '</span>';
    const chip = isBusy ? '' : !x ? '' : x.status === 'signed_out' ? '<button class="chip crit chip-btn" data-signin="' + d + '" title="Open the sign-in page for amazon.' + TLD[d] + '">Signed out · Sign in ↗</button>' : x.status === 'blocked' ? '<button class="chip crit chip-btn" data-signin="' + d + '" title="Open amazon.' + TLD[d] + ' to complete the check">Robot check · Open ↗</button>' : '<span class="chip ' + (x.status === 'ok' ? (x.sent ? 'ok' : 'warn') : 'crit') + '">' + (x.status === 'ok' ? (x.sent ? (compact ? 'OK' : 'Sent to hub') : 'Will resend') : x.status.replace('_', ' ')) + '</span>';
    return '<div class="res-row"><div class="row"><span class="dom">.' + TLD[d] + '</span>' + info + '</div><div class="row">' + chip + '<button class="small-run" data-run="' + d + '"' + (s.running ? ' disabled' : '') + '>Run</button></div></div>'; }).join('');
}
const tm = t => new Date(t).toTimeString().slice(0, 5);
function paint(s) {
  const st = s.state || {};
  const sc = s.schedule || {}; $('todayTxt').textContent = sc.today && sc.today.length ? 'Today: ' + sc.today.map(tm).join(' and ') + (sc.next ? ' · next run ' + tm(sc.next) : ' · both done for today') + '.' : '';
  $('lastRun').textContent = s.running ? 'Running now…' : st.finishedAt ? 'Last run ' + new Date(st.finishedAt).toLocaleString('en-GB') + (st.account ? ' · ' + (st.account.email || st.account.label) : '') : '';
  $('results').innerHTML = storeRows(s, false);
  $('runNow').disabled = s.running;
  $('log').textContent = (s.log || []).join('\n') || 'Nothing yet.';
}
document.addEventListener('click', async e => { const si = e.target.closest('[data-signin]'); if (si) { await send({ type: 'signIn', domain: si.dataset.signin }); msg('runMsg', 'Sign in on the tab that opened. .' + TLD[si.dataset.signin] + ' Once you are in, press "I\'ve signed in" in the hub.', true); return; } const b = e.target.closest('[data-run]'); if (!b) return; const r = await send({ type: 'runNow', domains: [b.dataset.run] }); msg('runMsg', r.ok ? 'Running .' + TLD[b.dataset.run] + ' only.' : r.error, r.ok); });
function parseCode(raw) {
  const m = /HUBAIO1:([A-Za-z0-9+/=_-]+)/.exec(String(raw || '').trim()); if (!m) return null;
  try { const j = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); if (/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(j.u) && /^hub_/.test(j.t) && j.k) return j; } catch (e) {}
  return null;
}
$('connect').onclick = async () => {
  const j = parseCode($('code').value);
  if (!j) return msg('codeMsg', 'That isn\'t a connection code. Copy it again from the hub: Accounts › open the account › Connect HubAIO.', false);
  await setCfg({ hubUrl: j.u.replace(/\/+$/, ''), token: j.t, key: j.k });
  $('hubUrl').value = j.u; $('token').value = j.t; $('key').value = j.k;
  msg('codeMsg', 'Connecting…', true);
  const r = await send({ type: 'test' });
  if (r.ok) { $('code').value = ''; msg('codeMsg', 'Connected: ' + (r.account.email || r.account.label) + ' · ' + r.account.domains.map(d => '.' + TLD[d]).join(' ') + '. The hub shows this profile as online within a minute.', true); send({ type: 'checkIn' }); paint(await send({ type: 'status' })); }
  else msg('codeMsg', r.error, false);
};
$('code').addEventListener('paste', () => setTimeout(() => { if (parseCode($('code').value)) $('connect').click(); }, 50));
$('save').onclick = async () => {
  const url = $('hubUrl').value.trim().replace(/\/+$/, '');
  if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) return msg('testMsg', 'The hub address must start with https:// (or be the test drive on this PC, http://localhost:3090)', false);
  await setCfg({ hubUrl: url, token: $('token').value.trim(), key: $('key').value.trim() });
  msg('testMsg', 'Testing…', true);
  const r = await send({ type: 'test' });
  if (r.ok) { paint(await send({ type: 'status' })); } if (r.ok) msg('testMsg', 'Connected: ' + (r.account.email || r.account.label) + ' · ' + r.account.domains.map(d => '.' + TLD[d]).join(' '), true);
  else msg('testMsg', r.error, false);
};
$('saveSched').onclick = async () => {
  const mode = $('modeCustom').checked ? 'custom' : 'ampm';
  const times = $('times').value.split(/[,\s]+/).map(t => t.trim()).filter(t => /^\d{1,2}:\d{2}$/.test(t));
  if (mode === 'custom' && !times.length) return msg('runMsg', 'Enter times like 08:00, 18:00', false);
  await setCfg({ scheduleMode: mode, times: times.length ? times : ['08:00', '18:00'], enabled: $('enabled').checked, runIn: $('runIn').value }); msg('runMsg', 'Saved', true); paint(await send({ type: 'status' }));
};
$('runNow').onclick = async () => { const r = await send({ type: 'runNow' }); msg('runMsg', r.ok ? 'Running all stores. Results appear below as each one finishes.' : r.error, r.ok); };
$('copyDiag').onclick = async () => { const d = await send({ type: 'diag' }); try { await navigator.clipboard.writeText(JSON.stringify(d, null, 1)); msg('toolMsg', 'Diagnostics copied', true); } catch (e) { msg('toolMsg', 'Copy blocked', false); } };
$('copyHub').onclick = async () => { const d = await send({ type: 'payloads' }); const lines = Object.values(d.payloads || {}).map(p => 'LEWIAIO1:' + JSON.stringify(p)).join('\n'); if (!lines) return msg('toolMsg', 'Nothing to copy yet', false); try { await navigator.clipboard.writeText(lines); msg('toolMsg', 'Copied. Paste into the hub with Ctrl+V.', true); } catch (e) { msg('toolMsg', 'Copy blocked', false); } };
$('resetCache').onclick = async () => { await send({ type: 'resetCache' }); msg('toolMsg', 'Order details will be re-read on the next run', true); };
chrome.storage.onChanged.addListener(async () => paint(await send({ type: 'status' })));
document.querySelectorAll('input[name=mode]').forEach(r => r.addEventListener('change', () => { $('times').disabled = !$('modeCustom').checked; }));
(async () => { $('pid').textContent = (await send({ type: 'installId' })).id || '?'; $('devName').value = (await getCfg()).deviceName || ''; })();
$('devSave').onclick = async () => { await setCfg({ deviceName: $('devName').value.trim().slice(0, 40) }); $('devMsg').textContent = 'Saved. The hub shows it within a minute.'; };
$('disconnect').onclick = async () => { await send({ type: 'bye' }); await setCfg({ token: '', key: '' }); $('token').value = ''; $('key').value = ''; const st = (await chrome.storage.local.get('state')).state || {}; st.results = {}; st.account = null; await chrome.storage.local.set({ state: st }); msg('codeMsg', 'Disconnected. This profile no longer syncs to the hub.', true); };
load();
