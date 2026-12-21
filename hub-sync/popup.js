const $ = id => document.getElementById(id);
const send = m => new Promise(r => chrome.runtime.sendMessage(m, r));
const TLD = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
async function paint() {
  const s = await send({ type: 'status' }); const st = s.state || {}; const c = s.cfg;
  if (!c.token || !c.key) { $('who').textContent = 'Not connected yet. Open Settings and paste the connection code from the hub (Accounts › open the account › Connect HubAIO).'; $('run').disabled = true; }
  else $('who').textContent = st.account ? (st.account.email || st.account.label) : 'Connected account shows after the first run';
  const r = st.results || {}; const busy = s.running ? (st.runningDomains || Object.keys(TLD)) : [];
  const doms = [...new Set([...((st.account && st.account.domains) || []), ...Object.keys(r)])].filter(d => TLD[d]);
  $('results').innerHTML = doms.map(d => { const x = r[d]; const b = s.running && busy.includes(d);
    return '<div class="res-row"><span class="dom">.' + TLD[d] + '</span><div class="row">' + (b ? '<span class="dim">Running…</span>' : x && (x.status === 'signed_out' || x.status === 'blocked') ? '<button class="chip crit chip-btn" data-signin="' + d + '">' + (x.status === 'blocked' ? 'Robot check ↗' : 'Sign in ↗') + '</button>' : x ? '<span class="chip ' + (x.status === 'ok' ? (x.newOrders ? 'warn' : 'ok') : 'crit') + '">' + (x.status === 'ok' ? x.newOrders + ' new · ' + (x.liveSubs ?? '?') + ' subs' : x.status.replace('_', ' ')) + '</span>' : '<span class="dim">Not run</span>') + '<button class="small-run" data-run="' + d + '"' + (s.running ? ' disabled' : '') + '>Run</button></div></div>'; }).join('');
  const nx = s.schedule && s.schedule.next ? ' · next ' + new Date(s.schedule.next).toTimeString().slice(0, 5) : '';
  $('when').textContent = (s.running ? 'Running now…' : st.finishedAt ? 'Last run ' + new Date(st.finishedAt).toLocaleString('en-GB') : 'No runs yet') + nx;
  $('run').disabled = !c.token || !c.key || s.running;
}
document.addEventListener('click', async e => { const si = e.target.closest('[data-signin]'); if (si) { await send({ type: 'signIn', domain: si.dataset.signin }); window.close(); return; } const b = e.target.closest('[data-run]'); if (!b) return; const r = await send({ type: 'runNow', domains: [b.dataset.run] }); $('msg').textContent = r.ok ? 'Running .' + TLD[b.dataset.run] + ' only.' : r.error; setTimeout(paint, 500); });
$('run').onclick = async () => { const r = await send({ type: 'runNow' }); $('msg').textContent = r.ok ? 'Running all stores in the background.' : r.error; setTimeout(paint, 600); };
$('oaLead').onclick = async () => { const r = await send({ type: 'oaOpen', lead: true }); if (r && r.ok) window.close(); else $('msg').textContent = (r && r.error) || 'Couldn\'t open here'; };
$('oaAdd').onclick = async () => { const r = await send({ type: 'oaOpen' }); if (r && r.ok) window.close(); else $('msg').textContent = (r && r.error) || 'Couldn\'t open here'; };
$('opts').onclick = () => chrome.runtime.openOptionsPage();
$('hub').onclick = async () => { const s = await send({ type: 'status' }); chrome.tabs.create({ url: s.cfg.hubUrl }); };
chrome.storage.onChanged.addListener(paint);
paint();
