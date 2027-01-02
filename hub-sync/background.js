try { importScripts('tools/accwarm-cats.js', 'accwarm-run.js'); } catch (e) { console.error('Acc Warmer', e); }
// HubAIO's background was restarted by Chrome: a run that was going is no longer going, so don't show it as running
chrome.storage.local.get('aw_run').then((o) => { const r = o.aw_run; if (r && r.active && !(typeof AW !== 'undefined' && AW.busy())) { r.active = false; r.stopped = 'Chrome restarted HubAIO mid-run. What it read is kept: press Start to go again.'; chrome.storage.local.set({ aw_run: r }); } }).catch(() => {});
// HubAIO — background loop.
// On a schedule (and shortly after the profile opens) it reads each Amazon store this account uses,
// in a minimised background window, and sends orders, Subscribe & Save and spend to the Accounts Hub.
// Read-only: it never clicks buy, edit, skip or cancel.
'use strict';
// Chrome reports "No SW" when an API call lands while it is swapping in a reloaded copy of the extension.
// Nothing is lost (the new copy carries on), so it is kept out of the extension's error list.
self.addEventListener('unhandledrejection', e => { if (/No SW|Extension context invalidated|message port closed/i.test(String(e.reason && (e.reason.message || e.reason)))) e.preventDefault(); });
const TLD = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
const CCY = { uk: 'GBP', de: 'EUR', fr: 'EUR', it: 'EUR', es: 'EUR' };
const DEFAULTS = { hubUrl: 'https://hub.taylorcrest.co.uk', token: '', key: '', times: ['07:00', '12:00', '17:00', '22:00'], enabled: true, maxDetails: 20, maxPages: 6, runIn: 'tab', scheduleMode: 'ampm', amWindow: ['08:00', '11:30'], pmWindow: ['14:00', '21:30'] };
const SNS_PATHS = ['/auto-deliveries/subscriptionList', '/auto-deliveries/viewsubscriptions'];
const EMAIL_PATHS = ['/ax/account/manage', '/gp/css/account/info/view.html'];

const sleep = ms => new Promise(r => setTimeout(r, ms));
const jitter = (a, b) => sleep(a + Math.random() * (b - a));
const now = () => new Date().toISOString();
const get = async (k, d) => (await chrome.storage.local.get(k))[k] ?? d;
const put = (k, v) => chrome.storage.local.set({ [k]: v });
async function cfg() { return Object.assign({}, DEFAULTS, await get('cfg', {})); }
async function log(line) { const l = await get('log', []); l.unshift(new Date().toLocaleString('en-GB') + '  ' + line); await put('log', l.slice(0, 150)); }

// ---------- schedule ----------
function setup() {
  Promise.resolve(chrome.alarms.create('tick', { periodInMinutes: 5, delayInMinutes: 1 })).catch(() => {});
  Promise.resolve(chrome.alarms.create('poll', { periodInMinutes: 0.5, delayInMinutes: 0.5 })).catch(() => {}); // every 30 s, so links from the hub open quickly
}
chrome.runtime.onInstalled.addListener(() => { setup(); setTimeout(() => pollHub().catch(() => {}), 3000); });
// Belt and braces: whenever the service worker wakes, make sure the alarms still exist
chrome.alarms.getAll(list => { const names = new Set((list || []).map(a => a.name)); const poll = (list || []).find(a => a.name === 'poll'); if (!names.has('poll') || !names.has('tick') || (poll && poll.periodInMinutes !== 0.5)) setup(); });
(async () => { // a fresh service worker never has a run going: clear a stale "running" flag and close a leftover run tab
  const st = await get('state', {}); if (st.running) { st.running = false; st.runningDomains = null; await put('state', st); }
  const sess = (await chrome.storage.session.get('workerTab')).workerTab; if (sess) { try { await chrome.tabs.remove(sess); } catch (e) {} await chrome.storage.session.remove('workerTab'); }
  await closeLeftovers();
  const wt = (await chrome.storage.session.get('watchTab')).watchTab; if (wt) { try { await chrome.tabs.remove(wt); } catch (e) {} await chrome.storage.session.remove('watchTab'); } // the Amazon watch's tab from before
})().catch(() => {}); // "No SW" while Chrome swaps in a reloaded extension is harmless
// Discount profile only: tabs piling up. Chrome's "continue where you left off" brings back every old working tab on each restart (as ordinary tabs HubAIO no longer
// knows), and pages sometimes open their own. In this profile, HubAIO closes any web tab that isn't its own working tab, isn't pinned, isn't the hub, and nobody has looked at
// for 2 hours, plus every leftover straight after Chrome starts. Pin a tab to keep it. Account profiles are never touched.
async function sweepTabs(atStart) {
  try { const c = await cfg(); if (c.key !== 'portal') return 0; const keep = await hubTabIds(); let hubHost = ''; try { hubHost = new URL(c.hub || c.hubUrl || '').host; } catch (e) { }
    let n = 0; const old = Date.now() - 2 * 3600e3;
    for (const t of await chrome.tabs.query({})) {
      const u = t.url || t.pendingUrl || ''; if (!/^https?:\/\//.test(u) || t.pinned || t.active || keep.includes(t.id) || t.audible) continue;
      try { if (hubHost && new URL(u).host === hubHost) continue; } catch (e) { }
      if (!atStart && t.lastAccessed && t.lastAccessed > old) continue;
      try { await chrome.tabs.remove(t.id); n++; } catch (e) { } }
    if (n) await log('Closed ' + n + ' leftover tab' + (n === 1 ? '' : 's') + (atStart ? ' after Chrome restarted' : ' nobody had looked at for 2 hours') + ' (pin a tab to keep it)');
    return n; } catch (e) { return 0; }
}
Promise.resolve(chrome.alarms.create('tabsweep', { periodInMinutes: 30, delayInMinutes: 5 })).catch(() => {});
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'tabsweep') sweepTabs(false).catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { setTimeout(() => sweepTabs(true).catch(() => {}), 20000); });
chrome.runtime.onStartup.addListener(() => { setup(); log('Profile opened: HubAIO ' + chrome.runtime.getManifest().version + ' checking in with the hub').catch(() => {}); setTimeout(() => pollHub().catch(() => {}), 3000); Promise.resolve(chrome.alarms.create('startup', { delayInMinutes: 2 })).catch(() => {}); });
// HubAIO's own files updated on disk (by the auto-updater): reload into the new version when nothing is running
async function selfUpdate() {
  try { const m = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json(); const cur = chrome.runtime.getManifest().version;
    if (m && m.version && m.version !== cur && !running && !(typeof AW !== 'undefined' && AW.busy())) { await log('HubAIO ' + m.version + ' is on disk (running ' + cur + '): restarting into it'); setTimeout(() => chrome.runtime.reload(), 1500); return true; } } catch (e) { }
  return false;
}
chrome.alarms.onAlarm.addListener(async a => {
  await unstick();
  if (a.name === 'tick' && await selfUpdate()) return;
  if (a.name === 'poll') { const t = Date.now(); if (t - (globalThis.__suAt || 0) > 55000) { globalThis.__suAt = t; if (await selfUpdate()) return; } return pollHub(); } // new files on disk: reload into them within a minute // signed-out stores are re-checked only when you press "I've signed in" in the hub
  const c = await cfg(); if (!c.enabled || !c.token || !c.key || c.key === 'portal' || c.key === 'sourcing') return; // the Discount profile only runs when the hub asks; a sourcing browser never runs
  const st = await get('state', {});
  const last = st.lastRunAt ? new Date(st.lastRunAt).getTime() : 0;
  const slot = await dueSlot(c);
  if (!slot || last >= slot) return;
  if (a.name === 'startup') { run('profile opened · catching up the ' + new Date(slot).toTimeString().slice(0, 5) + ' run'); return; }
  if (a.name === 'tick') run('scheduled ' + new Date(slot).toTimeString().slice(0, 5));
});
// Signed-out stores re-check themselves: while a store is flagged signed out, this profile asks Amazon every
// 10 minutes (no tab, just the orders page with this profile's own sign-in) whether it is signed in yet. As soon as
// it is, that store re-runs and the hub alert clears, whichever page or tab you signed in on.
// Revise-payment pages from the hub: each in its own tab, in a separate HubAIO window (never the tab you're using)
async function openInOwnWindow(url) {
  let wid = (await chrome.storage.session.get('reviseWin')).reviseWin;
  if (wid) { try { await chrome.windows.get(wid); } catch (e) { wid = null; } }
  if (wid) { await chrome.tabs.create({ windowId: wid, url, active: true }); await chrome.windows.update(wid, { focused: true, drawAttention: true }); }
  else { const w = await chrome.windows.create({ url, focused: true, type: 'normal' }); await chrome.storage.session.set({ reviseWin: w.id }); }
}
// Syncs forced from the hub: checked every minute while this profile is open (works even with automatic runs off)
const withTimeout = (ms, why) => p => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(why)), ms))]);
async function pollHub() {
  const c = await cfg(); if (!c.token || !c.key || c.key === 'sourcing') return; // a sourcing browser only sends what you add: no polling, no loops
  if (c.key === 'portal') { closePopups(); try { const s0 = await chrome.storage.session.get(['workerTab', 'watchTab']); const keep = [s0.workerTab, s0.watchTab, worker && worker.tabId].filter(Boolean); await closeLeftovers(keep); } catch (e) { } }
  if (c.key === 'portal' && c.amazonWatch !== false && !watching) watchLoop(); // keeps itself going; restarted here if Chrome stopped it
  let r; try { r = await withTimeout(20000, 'the hub did not answer within 20 s')(hub('/api/sync/pending?key=' + encodeURIComponent(c.key) + '&i=' + encodeURIComponent(await installId()) + '&v=' + encodeURIComponent(chrome.runtime.getManifest().version) + '&n=' + encodeURIComponent(await deviceLabel(c)) + '&e=' + encodeURIComponent(chrome.runtime.id.slice(0, 8)) + (running ? '&busy=1' : ''))); } catch (e) { // can't reach the hub: in a freshly opened Multilogin profile that's usually the proxy (407) not being ready: open Google to wake it, at most every 2 minutes
    if (running) return;
    try { const lf = (await chrome.storage.session.get('pollFailLog')).pollFailLog || 0; if (Date.now() - lf > 60e3) { await chrome.storage.session.set({ pollFailLog: Date.now() }); await log('Can\'t reach the hub: ' + String((e && e.message) || e).slice(0, 120)); } } catch (e3) { }
    try { const last = (await chrome.storage.session.get('googlePoll')).googlePoll || 0; if (Date.now() - last < 120e3) return; await chrome.storage.session.set({ googlePoll: Date.now(), googleWoke: Date.now() }); } catch (e2) { }
    const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 15000);
    try { await googleWake('could not reach the hub'); } finally { clearInterval(keep); }
    return pollHub();
  }
  if (r && r.request && (r.request.mode === 'open' || r.request.mode === 'signin')) { // a link clicked in the hub, for this account
    const q = r.request; let res = 'opened';
    try {
      if (q.mode === 'signin' && q.domain && TLD[q.domain]) await openSignIn(q.domain);
      else if (/\/cpe\/revisepayments/.test(q.url || '') && /^https:\/\/www\.amazon\./.test(q.url)) { await openInOwnWindow(q.url); }
      else if (/^https:\/\/www\.amazon\.(co\.uk|de|fr|it|es)\//.test(q.url || '')) { const t = await chrome.tabs.create({ url: q.url, active: true }); try { await chrome.windows.update(t.windowId, { focused: true, drawAttention: true }); } catch (e) {} }
      else res = 'failed: not an Amazon page';
      await log('Opened from the hub: ' + (q.url || '').replace(/^https:\/\/www\./, '').slice(0, 80));
    } catch (e) { res = 'failed: ' + e.message; }
    try { await hub('/api/sync/done', { method: 'POST', body: JSON.stringify({ id: q.id, result: res }) }); } catch (e) {}
    return;
  }
  if (r && r.request && r.request.mode === 'portal') {
    if (running) return;
    let conf = {}; try { conf = await hub('/api/sync/config?key=portal'); } catch (e) { return; }
    const res = await runPortal(r.request.reason || 'requested from hub', conf);
    try { await hub('/api/sync/done', { method: 'POST', body: JSON.stringify({ id: 'portal', result: res.ok ? res.checked + ' pages, ' + res.offers + ' offers' : 'problem: ' + res.error }) }); } catch (e) {}
    return;
  }
  if (r && r.request && r.request.mode === 'actions') {
    if (running) return;
    const res = await runActions(r.request.id);
    try { await hub('/api/sync/done', { method: 'POST', body: JSON.stringify({ id: r.request.id, result: res }) }); } catch (e) {}
    return;
  }
  if (!r || !r.request || running) return;
  const req = r.request; const doms = req.domains && req.domains.length ? req.domains : null;
  await log('Sync requested from the hub' + (doms ? ': ' + doms.map(d => '.' + TLD[d]).join(' ') : ''));
  const codes = req.mode === 'codes';
  const res = await run((codes ? 'delivery code check' : 'requested from hub') + (doms ? ': ' + doms.map(d => '.' + TLD[d]).join(' ') : ''), doms, { codes, reqId: req.id });
  if (!res.ok && /Already running/.test(res.error || '')) return; // the hub hands it out again in a few minutes
  const st = await get('state', {}); const summary = Object.entries(st.results || {}).filter(([d]) => !doms || doms.includes(d)).map(([d, x]) => '.' + TLD[d] + ' ' + (x.status === 'ok' ? 'ok' : x.status.replace('_', ' '))).join(', ');
  try { await hub('/api/sync/done', { method: 'POST', body: JSON.stringify({ id: req.id, result: res.stopped ? 'stopped' : res.ok ? (summary || 'done') : 'failed: ' + (res.error || '') }) }); } catch (e) {}
}
// Live progress for a run the hub asked for. The hub's answer says whether you pressed Stop.
let stopNow = false;
async function progress(c, dom, phase, checked, total, found) {
  if (!c.reqId) return;
  try { const r = await hub('/api/sync/progress', { method: 'POST', body: JSON.stringify({ id: c.reqId, domain: dom, phase, checked, total, found }) }); if (r && r.stop) stopNow = true; } catch (e) {}
}
// Twice a day at varying times: each profile picks a random morning and afternoon/evening time, new every day
const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function pick(win, day) { const a = hm(win[0]), z = hm(win[1]); const mins = a + Math.floor(Math.random() * Math.max(1, z - a)); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(mins / 60), mins % 60, Math.floor(Math.random() * 60)).getTime(); }
async function plan(c) {
  const n = new Date(); const key = dayKey(n); let p = await get('plan', null);
  const sig = (c.amWindow || []).join('-') + '|' + (c.pmWindow || []).join('-');
  if (!p || p.date !== key || p.sig !== sig) {
    const prev = p && p.date === dayKey(new Date(n.getTime() - 864e5)) ? p : null;
    p = { date: key, sig, slots: [pick(c.amWindow, n), pick(c.pmWindow, n)], yesterday: prev ? prev.slots : [] };
    await put('plan', p);
  }
  return p;
}
async function dueSlot(c) {
  const now = Date.now();
  if (c.scheduleMode !== 'custom') { const p = await plan(c); return Math.max(0, ...[...p.slots, ...(p.yesterday || [])].filter(t => t <= now)); }
  return lastSlot(c.times);
}
async function nextRun(c) {
  if (c.scheduleMode !== 'custom') { const p = await plan(c); const up = p.slots.filter(t => t > Date.now()); return { today: p.slots, next: up[0] || null }; }
  return { today: [], next: null };
}
function lastSlot(times) {
  const n = new Date(); let best = 0;
  for (const t of times || []) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t).trim()); if (!m) continue;
    for (const dayOff of [0, -1]) { const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + dayOff, +m[1], +m[2]); if (d <= n && d.getTime() > best) best = d.getTime(); }
  }
  return best;
}

// ---------- hub ----------
// what the hub shows for this copy: the name you gave it, or which browser and OS it is
async function deviceLabel(c) {
  if (c.deviceName) return String(c.deviceName).slice(0, 40);
  let os = ''; try { os = (await chrome.runtime.getPlatformInfo()).os; } catch (e) {}
  const brands = ((navigator.userAgentData && navigator.userAgentData.brands) || []).map(b => b.brand).join(' ');
  return (/Google Chrome/.test(brands) ? 'Chrome' : 'Multilogin / Chromium') + (os ? ' · ' + ({ win: 'Windows', mac: 'Mac', linux: 'Linux' }[os] || os) : '');
}
async function installId() { // a short random name for this browser profile, so the hub can tell profiles apart
  let id = await get('installId', null);
  if (!id) { id = 'P-' + Math.random().toString(36).slice(2, 6).toUpperCase(); await put('installId', id); }
  return id;
}
async function hub(path, opts = {}) {
  const c = await cfg(); const base = c.hubUrl.replace(/\/+$/, '');
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 30000);
  const r = await fetch(base + path, { ...opts, signal: ctl.signal, headers: { 'Authorization': 'Bearer ' + c.token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  let j = {}; try { j = await r.json(); } catch (e) {} finally { clearTimeout(to); }
  if (!r.ok && r.status !== 207) throw new Error(j.error || ('Hub replied ' + r.status));
  return j;
}

// ---------- worker tab ----------
// HubAIO's working tab starts on its own page (not a blank one), so a tab left behind is easy to recognise and is closed next time
const WORKER_URL = chrome.runtime.getURL('worker.html');
async function closeLeftovers(keep = []) {
  try { for (const t of await chrome.tabs.query({})) if (((t.url || t.pendingUrl || '') === WORKER_URL || (t.mutedInfo && t.mutedInfo.muted && t.mutedInfo.reason === 'extension' && t.mutedInfo.extensionId === chrome.runtime.id && !t.active) || ((t.url || '') === 'about:blank' && ['', 'about:blank'].includes(t.title || '') && t.mutedInfo && t.mutedInfo.muted && !t.active)) && !keep.includes(t.id)) await chrome.tabs.remove(t.id).catch(() => {}); } catch (e) {}
}
// pages HubAIO opens (shop searches, product pages) sometimes open their own pop-up tabs or windows (offers, cookie pages, chat):
// any tab opened BY a HubAIO working tab is closed straight away, and any left over are swept up on the next clean-up
async function hubTabIds() { const ids = []; try { const s = await chrome.storage.session.get(['workerTab', 'watchTab']); if (s.workerTab) ids.push(s.workerTab); if (s.watchTab) ids.push(s.watchTab); } catch (e) {} if (worker && worker.tabId) ids.push(worker.tabId); return ids; }
chrome.tabs.onCreated.addListener(async t => { try { if (t.openerTabId == null) return; const ids = await hubTabIds(); if (ids.includes(t.openerTabId)) { await sleepMs(300); await chrome.tabs.remove(t.id).catch(() => {}); } } catch (e) {} });
async function closePopups() { try { const ids = await hubTabIds(); for (const t of await chrome.tabs.query({})) if (t.openerTabId != null && ids.includes(t.openerTabId) && !ids.includes(t.id)) await chrome.tabs.remove(t.id).catch(() => {}); } catch (e) {} }
async function openWorker(mode) {
  const keepIds = []; try { const s = await chrome.storage.session.get(['workerTab', 'watchTab']); if (s.workerTab) keepIds.push(s.workerTab); if (s.watchTab) keepIds.push(s.watchTab); } catch (e) {}
  if (worker && worker.tabId) keepIds.push(worker.tabId); await closeLeftovers(keepIds);
  if (mode !== 'window') {
    const wins = await chrome.windows.getAll({ windowTypes: ['normal'] });
    const win = wins.find(w => w.focused) || wins[0];
    if (win) { const t = await chrome.tabs.create({ windowId: win.id, url: WORKER_URL, active: false, index: 9999 }); await sleepMs(700); try { await chrome.tabs.update(t.id, { muted: true, autoDiscardable: false }); } catch (e) {} return { tabId: t.id }; }
  }
  const w = await chrome.windows.create({ url: WORKER_URL, focused: false, state: 'minimized', type: 'normal' });
  const tabId = w.tabs[0].id; try { await chrome.tabs.update(tabId, { muted: true, autoDiscardable: false }); } catch (e) {}
  return { windowId: w.id, tabId };
}
function waitComplete(tabId, timeout = 45000, want = null) { // resolves when the tab has finished loading the page we asked for
  return new Promise(resolve => {
    let done = false; const fin = ok => { if (done) return; done = true; chrome.tabs.onUpdated.removeListener(on); clearTimeout(t); resolve(ok); };
    const on = (id, info, tab) => { if (id !== tabId || info.status !== 'complete') return; if (want && !(tab && tab.url && want.test(tab.url))) return; fin(true); };
    chrome.tabs.onUpdated.addListener(on); const t = setTimeout(() => fin(false), timeout);
  });
}
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
async function settle(tabId) { try { const t = await chrome.tabs.get(tabId); if (t.status !== 'complete') await waitComplete(tabId, 20000); } catch (e) {} } // only waits if a page is actually loading
async function inject(tabId) { // page-lib into the current page; retried because Amazon pages sometimes redirect just after loading
  for (let i = 0; i < 4; i++) {
    try { const tab = await chrome.tabs.get(tabId); if (tab.status === 'complete' && /^https:\/\/www\.amazon\./.test(tab.url || '')) { await chrome.scripting.executeScript({ target: { tabId }, files: ['page-lib.js'] }); return true; } }
    catch (e) { /* page changed underneath us: wait and try again */ }
    await sleepMs(1500);
  }
  try { await chrome.scripting.executeScript({ target: { tabId }, files: ['page-lib.js'] }); } // last try: let a real error surface
  catch (e) { throw new Error(/error page|Cannot access/.test(e.message) ? 'Amazon didn\'t load in this profile (no internet, or the page was blocked). It tries again next run.' : e.message); }
  return true;
}
// A profile that's just opened often can't reach anything for its first few seconds (the proxy connection isn't up yet:
// the page shows nothing until something else is loaded). Wake the connection first, and retry pages that came up as an error page.
let proxy407 = false; // the profile's proxy refused its login (HTTP 407): usually just not ready yet; if it never clears, the proxy's username/password or allowed IP is wrong
async function wake(url, googled = false) {
  proxy407 = false;
  for (let i = 0; i < 8; i++) {
    try { const r = await fetch(url, { cache: 'no-store', credentials: 'omit' }); proxy407 = r.status === 407; if (r.ok || (r.status < 500 && !proxy407)) { if (i) await log('Connection woke up after ' + i + ' tr' + (i === 1 ? 'y' : 'ies')); return true; } } catch (e) { }
    if (i === 0 && !googled) await googleWake(proxy407 ? 'proxy said 407' : 'connection not ready'); // the same nudge you give it: a Google search in a new tab
    else { try { await fetch('https://www.google.com/generate_204', { cache: 'no-store', credentials: 'omit' }); } catch (e) { } }
    await sleepMs(i < 3 ? 4000 : 8000);
  }
  await log(proxy407 ? 'Proxy still refusing the login (407) after about a minute: carrying on' : 'Connection still not up after about a minute: carrying on'); return false;
}
// Lewis's fix for a Multilogin profile that opens blank (proxy 407 / not ready): open a tab, search Google, let it load, close it, then load Amazon again
let waking = null; // one wake-up at a time: a second caller waits for the one already running
function googleWake(why) { if (!waking) waking = googleWake1(why).finally(() => { waking = null; }); return waking; }
async function googleWake1(why) { // exactly your manual fix: a new tab, search from it, let the results load
  let id = null, prev = null, how = '';
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 15000); // keeps HubAIO awake until this finishes (Chrome stops idle extensions after 30 s)
  try {
    try { [prev] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); } catch (e) { }
    const q = ['weather', 'news', 'bbc news', 'time', 'football scores', 'recipes', 'train times', 'tv guide'][Math.floor(Math.random() * 8)];
    // 1st choice, exactly as you do it: open a new tab and search from its search bar (the browser's own search, as if typed there)
    if (chrome.search && chrome.search.query) {
      try {
        const t = await chrome.tabs.create({ active: false }); id = t.id; await sleepMs(1200 + Math.random() * 800);
        const p = waitComplete(id, 25000, /\/search|[?&]q=/); await chrome.search.query({ text: q, tabId: id }); const ok = await p;
        how = ok ? 'searched from a new tab' : '';
        if (!ok) { await chrome.tabs.remove(id); id = null; } // the results never loaded: try Google's own page below
      } catch (e) { if (id != null) { try { await chrome.tabs.remove(id); } catch (e2) { } id = null; } }
    }
    if (!how) { const t = await chrome.tabs.create({ url: 'https://www.google.com/', active: false }); id = t.id; }
    for (let tryN = 0; tryN < 3 && !how; tryN++) {
      if (tryN) { await sleepMs(4000); const p = waitComplete(id, 20000); await chrome.tabs.reload(id); await p; } // Google itself didn't load: refresh it, as you would
      else await waitComplete(id, 20000);
      await sleepMs(800 + Math.random() * 700);
      let r = null;
      try {
        [r] = await chrome.scripting.executeScript({ target: { tabId: id }, args: [q], func: async q => { // type into the search box like a person, then press Enter
          const box = document.querySelector('textarea[name="q"], input[name="q"]'); if (!box) return 'no search box';
          box.focus(); box.value = '';
          for (const ch of q) { box.value += ch; box.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' })); await new Promise(r => setTimeout(r, 60 + Math.random() * 90)); }
          await new Promise(r => setTimeout(r, 300));
          const f = box.form; if (f) { if (f.requestSubmit) f.requestSubmit(); else f.submit(); } else location.href = '/search?q=' + encodeURIComponent(q);
          return 'typed';
        } });
      } catch (e) { r = { result: 'page did not load' }; }
      const res = r && r.result;
      if (res === 'typed') { const ok = await waitComplete(id, 20000, /google\.[^/]+\/search/); how = ok ? 'searched' : 'searched (results slow)'; }
      else if (res === 'no search box') { const p = waitComplete(id, 20000, /google\./); await chrome.tabs.update(id, { url: 'https://www.google.com/search?q=' + encodeURIComponent(q) }); await p; how = 'opened results (no search box: probably Google\'s cookie page)'; }
    }
    await sleepMs(1500);
    await log('Opened Google in a new tab and searched "' + q + '" to wake the connection (' + why + '): ' + (how || 'Google would not load either'));
  } catch (e) { } finally {
    clearInterval(keep);
    if (id != null) { try { await chrome.tabs.remove(id); } catch (e) { } }
    if (prev && prev.id != null) { try { await chrome.tabs.update(prev.id, { active: true }); } catch (e) { } }
  }
}
async function googleOnce() { // once each time the profile opens
  try { if ((await chrome.storage.session.get('googleWoke')).googleWoke) return; await chrome.storage.session.set({ googleWoke: Date.now() }); } catch (e) { }
  await googleWake('profile just opened');
}
const isErrorPage = async tabId => { try { await chrome.scripting.executeScript({ target: { tabId }, func: () => 1 }); return false; } catch (e) { return /error page|Cannot access/i.test(e.message || ''); } };
async function nav(tabId, url) {
  let bad = false;
  for (let attempt = 0; attempt < 3; attempt++) { // the page came up as "can't be reached": wake the connection, then load it again
    await nav1(tabId, url);
    bad = await isErrorPage(tabId); if (!bad) break;
    await log('Page didn\'t load (connection not ready): waking it and trying again'); await googleWake('Amazon page didn\'t load'); await wake(new URL(url).origin + '/robots.txt', true); await sleepMs(2000 * (attempt + 1));
  }
  if (bad && proxy407) throw new Error('This profile\'s proxy refused its login (HTTP 407). Check the proxy\'s username and password in Multilogin, or, if the proxy allows only listed IPs, add this computer\'s IP. It tries again next run.');
  await jitter(1500, 2600);
  await inject(tabId);
  return true;
}
async function nav1(tabId, url) {
  lastProgress = Date.now();
  let p = waitComplete(tabId, 45000, /^https:\/\/www\.amazon\./); await chrome.tabs.update(tabId, { url }); let ok = await p; lastProgress = Date.now();
  if (!ok) { // the page never finished: if the tab didn't even start loading Amazon, try once more, then say why
    let t = null; try { t = await chrome.tabs.get(tabId); } catch (e) {}
    const at = t ? (t.url || t.pendingUrl || '') : '';
    if (!/^https:\/\/www\.amazon\./.test(at)) {
      await log('Page didn\'t start loading (tab showed ' + (at.replace(/^chrome-extension:\/\/[^/]+\//, 'HubAIO ') || 'nothing') + '): trying again');
      p = waitComplete(tabId, 45000, /^https:\/\/www\.amazon\./); await chrome.tabs.update(tabId, { url, active: false }); ok = await p; lastProgress = Date.now();
      if (!ok) { try { t = await chrome.tabs.get(tabId); } catch (e) {} const at2 = t ? (t.url || t.pendingUrl || '') : '';
        if (!/^https:\/\/www\.amazon\./.test(at2)) throw new Error('Amazon never started loading in this profile (the tab stayed on ' + (at2.startsWith('chrome-extension:') ? 'HubAIO\'s start page' : at2 || 'a blank page') + '). Usually the profile\'s proxy or internet: check the proxy in Multilogin, then press Run.'); }
    }
  }
  return ok;
}
async function call(tabId, name, args = []) {
  for (let i = 0; i < 3; i++) {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: async (n, a) => globalThis.HUBLIB ? { v: await globalThis.HUBLIB[n](...a) } : { missing: true }, args: [name, args] });
      const x = r && r.result; if (x && x.missing) { await inject(tabId); continue; } // the page reloaded since page-lib went in
      return x && x.v;
    } catch (e) { if (i === 2) throw e; await sleepMs(1500); await inject(tabId); }
  }
}
// Amazon only loads the rest of the subscriptions list (and the delivery-days strip) while the window is really on screen.
// When a read comes back cut short from a hidden window, bring that window forward for the re-read, then put it back as it was.
async function onScreen(tabId, fn) {
  let win = null, prevTab = null, prevFocus = null;
  try { const me = await chrome.tabs.get(tabId); win = await chrome.windows.get(me.windowId); const [cur] = await chrome.tabs.query({ windowId: me.windowId, active: true }); if (cur && cur.id !== tabId) prevTab = cur.id; const f = (await chrome.windows.getAll({ windowTypes: ['normal'] })).find(w => w.focused); prevFocus = f && f.id !== win.id ? f.id : null;
    await chrome.windows.update(win.id, win.state === 'minimized' ? { state: 'normal', focused: true } : { focused: true }); await chrome.tabs.update(tabId, { active: true }); await sleepMs(1500); } catch (e) {}
  try { return await fn(); }
  finally { try { if (prevTab) await chrome.tabs.update(prevTab, { active: true }); if (win && win.state === 'minimized') await chrome.windows.update(win.id, { state: 'minimized' }); else if (prevFocus) await chrome.windows.update(prevFocus, { focused: true }); } catch (e) {} }
}
async function diag(tabId, domain, what) {
  try { const s = await call(tabId, 'snapshot'); const d = await get('diag', []); d.unshift({ at: now(), domain, what, ...s }); await put('diag', d.slice(0, 12)); } catch (e) {}
}

// ---------- one store ----------
async function readStore(tabId, dom, c) {
  const base = 'https://www.amazon.' + TLD[dom];
  const out = { key: c.key, domain: dom, status: 'ok', currency: CCY[dom], capturedAt: now(), extVersion: chrome.runtime.getManifest().version };

  await progress(c, dom, 'orders', 0, 0, 0);
  // 1. Your Orders, last 30 days
  const found = new Map(); let complete = false; let hashPaging = false;
  const old30 = d => d && (Date.now() - new Date(d + 'T00:00:00').getTime()) > 31 * 864e5;
  for (let p = 0; p < (hashPaging ? Math.max(c.maxPages, 15) : c.maxPages); p++) { // Business accounts order a lot: allow up to 15 pages (150 orders)
    // Business accounts: startIndex is ignored and later pages load in place from "#pagination/N/"
    await nav(tabId, hashPaging ? base + '/gp/css/order-history?pg=' + (p + 1) + '#pagination/' + (p + 1) + '/' : base + '/gp/css/order-history?orderFilter=last30' + (p ? '&startIndex=' + p * 10 : ''));
    let r = await call(tabId, 'orders');
    if (r && r.status === 'ok' && !r.orders.length && !r.empty && p === 0) { await sleep(3500); r = await call(tabId, 'orders'); }
    if (hashPaging && r && r.status === 'ok') for (let w = 0; w < 10 && (r.page !== p + 1 || !r.orders.length); w++) { await sleep(1000); r = await call(tabId, 'orders'); }
    if (hashPaging && r && r.status === 'ok' && r.page !== p + 1) { complete = true; break; } // page didn't load: keep what we have
    if (p === 0 && r && r.hashPaging) hashPaging = true;
    if (!r || r.status !== 'ok') {
      let why = r && r.status === 'signed_out' ? 'Sign-in page shown on Your Orders.' : r && r.status === 'blocked' ? 'Robot check shown.' : 'Could not read Your Orders.';
      if (r && r.status === 'signed_out') {
        try { const k = await call(tabId, 'signinKind');
          if (k === 'password') why = 'Amazon asked for this account\'s password again before showing Your Orders. You are still signed in; enter the password once on Your Orders in this profile.';
          else if (k === 'verify') why = 'Amazon wants a verification code (2-step) before showing Your Orders. Complete it on Your Orders in this profile.'; } catch (e) {}
      }
      try { const b = await call(tabId, 'accountBan'); if (b) { why = 'Amazon says: ' + b.text; out.accountBan = b; } } catch (e) {}
      try { const pi = await call(tabId, 'pageInfo'); if (pi) why += ' HubAIO saw ' + pi.host + pi.path + (pi.title ? ' ("' + pi.title + '")' : '') + ' in profile ' + (await installId()) + '.'; } catch (e) {}
      return { ...out, status: (r && r.status) || 'error', message: why };
    }
    if (p === 0 && !r.orders.length && !r.empty) { await diag(tabId, dom, 'orders list: no order cards recognised'); out.warning = 'Your Orders loaded but no orders were recognised. Send diagnostics so the reader can be adjusted.'; }
    if (p === 0) { try { const h = await call(tabId, 'paymentHold'); if (h) out.paymentHold = h; } catch (e) {} }
    if (p === 0) { try { const b = await call(tabId, 'accountBan'); if (b) out.accountBan = b; } catch (e) {} }
    for (const o of r.orders) if (!found.has(o.orderId) && !(hashPaging && old30(o.date))) found.set(o.orderId, o);
    if (!r.hasNext || !r.orders.length) { complete = true; break; }
    if (hashPaging && r.orders.every(o => old30(o.date))) { complete = true; break; } // Business lists 3 months; stop once past 30 days
    await jitter(2000, 4000);
  }

  // 1a. upcoming S&S orders the hub knows about but that are older than the 30-day list (S&S orders are placed weeks ahead): read them too, so price changes and cancellations reach the hub
  if (!c.codesOnly) for (const p of ((c.pending || {})[dom] || [])) if (p && p.orderId && !found.has(p.orderId)) found.set(p.orderId, { orderId: p.orderId, date: p.date || null, items: [], sns: true, fromHub: true });

  // 1b. Delivery one-time passwords. Amazon only issues a code for a delivery due today or tomorrow, and shows it
  // inside the order itself (order details page) or on its tracking page, so every such order is opened.
  const recent = d => !d || (Date.now() - new Date(d + 'T00:00:00').getTime()) < 45 * 864e5;
  const dueIn = o => o.deliveryDate ? Math.round((new Date(o.deliveryDate + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5) : 0;
  // every order due today or tomorrow is checked, whatever it cost: Amazon gives codes by category as well as value (a £70 PSU on .es had one). The hub's £ setting only puts the dearer orders first
  const gbp = o => o.total == null ? null : (o.currency === 'EUR' ? o.total * (c.eurGbp || 0.86) : o.total);
  const worth = o => !(c.otpMin > 0) || gbp(o) == null || gbp(o) >= c.otpMin;
  const awaiting = c.codesOff ? [] : [...found.values()].filter(o => !o.otp && !o.delivered && !o.cancelled && recent(o.date) && dueIn(o) <= 1 && dueIn(o) >= -3)
    .sort((a, b) => (worth(b) - worth(a)) || (dueIn(a) - dueIn(b)));
  out.codeChecks = awaiting.length;
  const dueAll = () => [...found.values()].filter(o => !o.cancelled && recent(o.date) && dueIn(o) <= 1 && dueIn(o) >= -3);
  const foundN = () => dueAll().filter(o => o.otp).length;
  let checkedN = 0; await progress(c, dom, 'codes', 0, awaiting.length, foundN());
  for (const o of awaiting.slice(0, 150)) { // every due order: a code you can't find costs a missed delivery
    if (stopNow) break;
    if (checkedN) await progress(c, dom, 'codes', checkedN, awaiting.length, foundN());
    checkedN++;
    await jitter(1500, 3000);
    await nav(tabId, base + '/gp/your-account/order-details?orderID=' + encodeURIComponent(o.orderId));
    let tr = await call(tabId, 'track');
    if (tr && tr.status === 'blocked') return { ...out, status: 'blocked', message: 'Robot check shown on an order page' };
    if (tr && tr.status === 'ok' && tr.otp) { o.otp = tr.otp; continue; }
    if (!o.trackUrl) continue;
    await jitter(1200, 2500);
    await nav(tabId, o.trackUrl);
    tr = await call(tabId, 'track');
    if (!tr || tr.status !== 'ok') { if (tr && tr.status === 'blocked') return { ...out, status: 'blocked', message: 'Robot check shown on a tracking page' }; continue; }
    if (tr.otp) o.otp = tr.otp; else if (tr.delivered) o.delivered = true;
    if (tr.hasKey && !tr.otp) await diag(tabId, dom, 'tracking: OTP wording found but no code read for ' + o.orderId);
  }
  await progress(c, dom, stopNow ? 'stopped' : 'done', stopNow ? checkedN - 1 : checkedN, awaiting.length, foundN());
  if (stopNow) out.warning = 'Code check stopped from the hub';
  for (const o of found.values()) delete o.trackUrl;

  // 2. Order details for orders not read before: card used, item prices, grand total
  const CK = (dom === 'uk' ? 'details6_' : 'details7_') + dom; // v7 (EU stores): re-read once for the euro total, not the £ the currency converter charged // v6: re-read once to keep vouchers apart from promotions // // v5: re-read every order once, older versions missed the quantity badge (30 read as 1) // v4 adds the promotion/delivery summary
  const cache = await get(CK, {}); for (const old of ['details_' + dom, 'details2_' + dom, 'details3_' + dom, 'details4_' + dom, 'details5_' + dom, ...(dom === 'uk' ? [] : ['details6_' + dom])]) chrome.storage.local.remove(old);
  // Subscribe & Save orders are re-priced by Amazon before they dispatch (price and promotion), so an order is read
  // again whenever the total on Your Orders no longer matches what its details page said last time
  const moved = id => { const o = found.get(id), d = cache[id]; if (!o || o.total == null || !d || o.delivered || o.cancelled) return false; const was = d.listTotal ?? d.total; return was == null || Math.abs(was - o.total) > 0.009; };
  // ...and on every scheduled sync until it arrives (anything last read over 3 hours ago; upcoming Subscribe & Save orders only, delivered orders are left alone)
  // only Subscribe & Save orders can be edited, so only they are re-read (a one-off order's price can't be changed)
  const subsK = new Set(((await get('subAsins', {}))[dom]) || []);
  const isSns = o => o.sns || ((o.items || []).length && subsK.size && o.items.every(i => !i.asin || subsK.has(i.asin)));
  const recheck = id => { const o = found.get(id), d = cache[id]; if (!o || !d || o.cancelled || !isSns(o)) return false; if (o.delivered) return false; const age = Date.now() - Date.parse(d.at || 0); const od = Date.parse(o.date || d.date || 0); return age > 3 * 3600e3 && (!od || Date.now() - od < 60 * 864e5); };
  const need = c.codesOnly || stopNow ? [] : [...found.keys()].filter(id => !cache[id] || (moved(id) && isSns(found.get(id))) || recheck(id) || (!(cache[id].card && cache[id].card.last4) && (cache[id].tries || 1) < 3)).sort((a, b) => ((cache[a] ? 1 : 0) - (cache[b] ? 1 : 0)) || (Date.parse((cache[a] || {}).at || 0) - Date.parse((cache[b] || {}).at || 0))).slice(0, Math.max(c.maxDetails || 20, c.reqId ? 60 : 30)); // orders never read go first, then the ones read longest ago (a Re-read from the hub takes up to 60)
  for (const id of need) {
    await nav(tabId, base + '/gp/your-account/order-details?orderID=' + encodeURIComponent(id));
    let d = await call(tabId, 'details');
    for (let w = 0; w < 3 && d && d.status === 'ok' && !(d.card && d.card.last4); w++) { await sleepMs(1500); d = await call(tabId, 'details'); } // wait for the payment box
    if (!d || d.status !== 'ok') { if (d && d.status === 'blocked') return { ...out, status: 'blocked', message: 'Robot check shown on an order page' }; if (!d || d.status === 'signed_out') break; await diag(tabId, dom, 'order details: ' + d.status + ' for ' + id); continue; } // one order page that won't read no longer stops the rest being re-read
    if (d.card.last4 || d.items.length || d.total != null) cache[id] = { tries: ((cache[id] && cache[id].tries) || 0) + 1, cancelled: !!d.cancelled, delivered: !!d.delivered, listTotal: (found.get(id) || {}).total ?? null, final: !!(found.get(id) || {}).delivered, card: d.card, total: d.total, currency: d.currency, items: d.items, date: d.date, address: d.address || null, summary: d.summary || null, at: now() };
    else await diag(tabId, dom, 'order details: nothing recognised for ' + id);
    await jitter(1800, 3500);
  }
  const ids = Object.keys(cache); if (ids.length > 400) ids.sort((a, b) => (cache[a].at < cache[b].at ? -1 : 1)).slice(0, ids.length - 400).forEach(k => delete cache[k]);
  await put(CK, cache);

  out.orders = [...found.values()].sort((a, b) => (b.fromHub ? 1 : 0) - (a.fromHub ? 1 : 0)).map(o => { // orders the hub asked about first: the hub keeps the first 400
    const d = cache[o.orderId]; if (!d) return o;
    // Which items are in the order comes from the order card on Your Orders (reliable).
    // The details page only fills in price and quantity for those items, so its "Buy it again" and
    // recommendation carousels can never add products. Details items are used alone only when the card had none.
    const listAsins = new Set(o.items.map(i => i.asin).filter(Boolean));
    const det = new Map(d.items.map(i => [i.asin, i]));
    const items = listAsins.size
      ? o.items.map(l => { const it = det.get(l.asin) || {}; return { asin: l.asin, title: (l.title && l.title.length >= (it.title || '').length) ? l.title : (it.title || l.title), image: l.image || it.image || '', qty: l.qty > 1 ? l.qty : (it.qty || l.qty || 1), unitPrice: it.unitPrice ?? null }; })
      : d.items.slice(0, 20);
    return { ...o, cancelled: !!(o.cancelled || d.cancelled), delivered: !!(o.delivered || (o.fromHub && d.delivered)), date: o.date || d.date, total: d.total ?? o.total, currency: d.currency || o.currency || CCY[dom], card: d.card, address: d.address || null, promo: d.summary && d.summary.found ? d.summary.promo : null, voucher: d.summary && d.summary.found ? (d.summary.voucher ?? null) : null, shipping: d.summary && d.summary.found ? d.summary.shipping : null, items };
  });

  // 3. Spend this month (only when the 30-day list was read to the end)
  if (complete) {
    const n0 = new Date(); const mk = n0.getFullYear() + '-' + String(n0.getMonth() + 1).padStart(2, '0'); // local month, not UTC
    out.spend = { [mk]: Math.round(out.orders.filter(o => !o.cancelled && (o.date || '').startsWith(mk)).reduce((s, o) => s + (o.total || 0), 0) * 100) / 100 };
  }

  if (c.codesOnly || stopNow) { // quick code check (or stopped from the hub): orders (with what's already known about them) and codes only
    const subs0 = await get('subAsins', {}); const set0 = new Set(subs0[dom] || []);
    out.orders = out.orders.map(o => { const asins = (o.items || []).map(i => i.asin).filter(Boolean); return { ...o, kind: o.sns ? 'sns' : (asins.length && set0.size && asins.every(a => set0.has(a)) ? 'sns' : 'oneoff') }; });
    delete out.spend; return out;
  }
  // 4. Subscribe & Save: lock date + next delivery, then live subscription count
  await jitter(2000, 4000);
  await nav(tabId, base + '/auto-deliveries');
  let dv = await call(tabId, 'deliveries');
  if (dv && dv.status === 'ok' && !dv.lockDate && dv.hidden && !quiet) { await log('.' + TLD[dom] + ': delivery dates not loaded in a hidden window, reading again on screen'); dv = await onScreen(tabId, async () => { await nav(tabId, base + '/auto-deliveries'); return call(tabId, 'deliveries'); }) || dv; }
  if (!out.paymentHold) { try { const h = await call(tabId, 'paymentHold'); if (h) out.paymentHold = h; } catch (e) {} }
  if (dv && dv.status === 'ok' && dv.lockDate) { // which items are in the delivery you can still edit
    try {
      // Amazon only fills in the subscription tiles while the page is on screen: show this tab for the read, then put back the tab that was showing
      let prevTab = null; if (!quiet) try { const me = await chrome.tabs.get(tabId); const [cur] = await chrome.tabs.query({ windowId: me.windowId, active: true }); if (cur && cur.id !== tabId) { prevTab = cur.id; await chrome.tabs.update(tabId, { active: true }); await sleepMs(800); } } catch (e) {}
      let up; try { up = await call(tabId, 'upcomingItems', [dv.lockDate, dv.nextDelivery || null]); } finally { if (prevTab) try { await chrome.tabs.update(prevTab, { active: true }); } catch (e) {} }
      if (up && up.status === 'ok' && up.found && up.partial && up.detailUrl) { await jitter(1500, 3000); await nav(tabId, up.detailUrl); const pa = await call(tabId, 'pageAsins'); if (pa && pa.status === 'ok' && pa.asins.length) up = { ...up, asins: [...new Set([...up.asins, ...pa.asins])], partial: false }; await nav(tabId, base + '/auto-deliveries'); }
      if (up && up.status === 'ok') { out.upcoming = { lock: dv.lockDate, arrive: dv.nextDelivery || null, asins: (up.asins || []).slice(0, 500), subs: (up.subs || []).slice(0, 500), found: !!up.found, partial: !!up.partial, via: up.via || null, tiles: up.tiles ?? null, waited: up.waited ?? null, shown: !!prevTab }; if (!up.found || !up.asins.length) await diag(tabId, dom, 'S&S upcoming delivery: items not recognised'); }
    } catch (e) { }
  }
  if (dv && dv.status === 'ok') { if (dv.lockDate) out.lockDate = dv.lockDate; if (dv.nextDelivery) out.nextDelivery = dv.nextDelivery; if (!dv.lockDate && !dv.nextDelivery) await diag(tabId, dom, 'S&S deliveries: no dates recognised'); else if (!dv.lockDate) out.warning = 'S&S: no delivery you can still edit was found'; }
  for (const path of SNS_PATHS) {
    await nav(tabId, base + path);
    // Amazon only loads more of the list while the page is on screen: show this tab for the count, then put back the tab that was showing
    let prevTab = null; if (!quiet) try { const me = await chrome.tabs.get(tabId); const [cur] = await chrome.tabs.query({ windowId: me.windowId, active: true }); if (cur && cur.id !== tabId) { prevTab = cur.id; await chrome.tabs.update(tabId, { active: true }); await sleepMs(800); } } catch (e) {}
    let s; try { s = await call(tabId, 'snsCount'); } finally { if (prevTab) try { await chrome.tabs.update(prevTab, { active: true }); } catch (e) {} }
    if (s && s.status === 'ok' && s.hidden && s.liveSubs >= 30 && s.liveSubs % 30 === 0 && !quiet) { // exactly 30, 60…: probably only the first batch(es) loaded
      await log('.' + TLD[dom] + ': ' + s.liveSubs + ' subscriptions read in a hidden window, counting again on screen');
      const s2 = await onScreen(tabId, async () => { await nav(tabId, base + path); return call(tabId, 'snsCount'); }); if (s2 && s2.status === 'ok' && s2.liveSubs != null && s2.liveSubs >= s.liveSubs) s = s2;
    }
    if (s && s.status === 'ok' && s.liveSubs != null && quiet && s.hidden && s.liveSubs >= 30 && s.liveSubs % 30 === 0 && !s.listComplete) { await log('.' + TLD[dom] + ': only the first ' + s.liveSubs + ' subscriptions loaded in the background; keeping the last full count (Run now from HubAIO counts them all)'); break; }
    if (s && s.status === 'ok' && s.liveSubs != null) { out.liveSubs = s.liveSubs; if (Array.isArray(s.list)) { out.subsList = s.list.slice(0, 1000); out.subsListComplete = !!s.listComplete; } else if (s.liveSubs === 0) { out.subsList = []; out.subsListComplete = true; } if (s.asins && s.asins.length) out.subAsins = s.asins.slice(0, 2000); else if (s.liveSubs === 0) out.subAsins = []; if (s.asins && s.asins.length) { const sa = await get('subAsins', {}); sa[dom] = s.asins; await put('subAsins', sa); } else if (s.liveSubs === 0) { const sa = await get('subAsins', {}); sa[dom] = []; await put('subAsins', sa); } break; }
    if (path === SNS_PATHS[SNS_PATHS.length - 1]) await diag(tabId, dom, 'S&S subscriptions: ' + ((s && s.note) || 'not read'));
  }

  // 5. Signed-in email, once a day (some stores ask for a password first; that is skipped quietly)
  const em = await get('emailAt', {});
  if (!em[dom] || Date.now() - new Date(em[dom]).getTime() > 20 * 3600e3) {
    for (const path of EMAIL_PATHS) {
      await nav(tabId, base + path); const e = await call(tabId, 'email');
      if (e && e.status === 'ok' && e.email) { out.signedInEmail = e.email; break; }
    }
    em[dom] = now(); await put('emailAt', em);
  }
  // Subscribe & Save vs one-off: Amazon's label first, then a match against this store's subscribed ASINs
  const subs = await get('subAsins', {}); const subSet = new Set(subs[dom] || []);
  out.orders = out.orders.map(o => {
    const d = cache[o.orderId] || {};
    const asins = (o.items || []).map(i => i.asin).filter(Boolean);
    const kind = o.sns ? 'sns' : (asins.length && subSet.size && asins.every(a => subSet.has(a)) ? 'sns' : 'oneoff');
    return { ...o, kind };
  });

  return out;
}

// ---------- the loop ----------
let running = false; const queued = new Set(); let worker = null; let runningSince = 0; let lastProgress = 0; let runGen = 0;
async function unstick() { // a run that never finished would otherwise block every sync until Chrome restarts
  if (!running || Date.now() - lastProgress < 8 * 60e3) return false; // no page has loaded for 8 minutes
  running = false; queued.clear(); runGen++;
  try { if (worker) { if (worker.windowId) await chrome.windows.remove(worker.windowId); else await chrome.tabs.remove(worker.tabId); } } catch (e) {}
  worker = null;
  const st = await get('state', {}); st.running = false; await put('state', st);
  await log('The last run stopped making progress for 8 minutes, so it was stopped. Syncing carries on as normal.');
  return true;
}
// ---------- Discount profile: read each discount portal's offers for each retailer and send them to the hub ----------
// Reads only. It never presses Get code / Copy code / Reveal, because several portals hand out a limited number of single-use codes.
const PORTALS = {
  blc: { name: 'Blue Light Card', host: /^https:\/\/www\.bluelightcard\.co\.uk\//, url: r => 'https://www.bluelightcard.co.uk/search?q=' + encodeURIComponent(r.name) },
  sb: { name: 'Student Beans', host: /^https:\/\/www\.studentbeans\.com\//, url: (r, slug) => slug ? 'https://www.studentbeans.com/student-discount/uk/' + slug : null },
  paw: { name: 'Perks at Work', host: /^https:\/\/www\.perksatwork\.com\//, url: () => 'https://www.perksatwork.com/' },
  coupert: { name: 'Coupert', host: /^https:\/\/www\.coupert\.com\//, url: r => 'https://www.coupert.com/store/' + r.domain },
  vc: { name: 'VoucherCodes', host: /^https:\/\/www\.vouchercodes\.co\.uk\//, url: r => 'https://www.vouchercodes.co.uk/' + r.domain }
};
async function pcall(tabId, name, args = []) {
  for (let i = 0; i < 3; i++) {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['portal-lib.js'] });
      const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: async (n, a) => ({ v: await globalThis.PORTALLIB[n](...a) }), args: [name, args] });
      return r && r.result && r.result.v;
    } catch (e) { if (i === 2) throw e; await sleepMs(1500); }
  }
}
async function pnav(tabId, url, host) {
  lastProgress = Date.now();
  const p = waitComplete(tabId, 45000, host); await chrome.tabs.update(tabId, { url }); await p; lastProgress = Date.now();
  await jitter(2500, 4000); // these pages build their offer lists after loading
}
// ---------- OA: Amazon's current price for an ASIN, and re-checking past leads on retailer pages ----------
async function ocall(tabId, name, args = []) {
  for (let i = 0; i < 3; i++) {
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['oa-lib.js'] });
      const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: async (n, a) => ({ v: await globalThis.OALIB[n](...a) }), args: [name, args] });
      return r && r.result && r.result.v;
    } catch (e) { if (i === 2) throw e; await sleepMs(1500); }
  }
}
// Amazon items you've bought or have on S&S: read Amazon's own offer (price, promotions, stock, per-customer limit) at a reading pace;
// the hub compares with last time and alerts on any change. Sent in small batches so a long run reports as it goes.
async function checkAmazon(tab, list) {
  let n = 0, batch = [];
  const send = async () => { if (!batch.length) return; try { await hub('/api/amazon-watch/results', { method: 'POST', body: JSON.stringify(batch) }); } catch (e) { await log('Hub not reachable: ' + e.message); } batch = []; };
  for (const w of list.slice(0, 300)) {
    if (stopNow) break;
    const base = 'https://www.amazon.' + (TLD[w.domain] || 'co.uk');
    let r = null;
    try {
      await nav(tab, base + '/dp/' + w.asin + '?psc=1');
      r = await call(tab, 'productInfo', [false]);
      if (r && r.status === 'blocked') { await log('Amazon showed a robot check on a product page; stopping the Amazon checks for this run'); break; }
      if (r && r.status === 'ok' && r.amazon === false && r.otherSellers) { await jitter(1500, 3000); await nav(tab, base + '/dp/' + w.asin + '?aod=1'); r = await call(tab, 'productInfo', [true]) || r; }
    } catch (e) { r = { status: 'error', message: String(e.message || e).slice(0, 120) }; }
    batch.push({ asin: w.asin, domain: w.domain, ...(r || { status: 'error' }) }); n++;
    if (batch.length >= 10) await send();
    await jitter(8000, 15000); // a person reading a product page
  }
  await send();
  return { n };
}
// Nonstop Amazon watch (Discount profile only): reads Amazon's own offer on each watched item in its own background tab, one after another,
// and sends every reading to the hub the moment it is read, so a promotion, price drop or max-qty change alerts within seconds of being seen.
// Runs alongside portal runs (those visit other sites). A robot check pauses it for 20 minutes.
let watching = false;
const basketMine = async () => (await chrome.storage.local.get('basketMine')).basketMine || {}; // ASINs HubAIO put in this profile's basket (the only ones it ever removes)
async function watchLoop() {
  if (watching) return; watching = true;
  const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  let w = null; let laps = 0; const B = { at: 0, every: 90000, price: new Map(), have: new Set(), full: false, fail: {}, added: 0 }; // basket price watch
  const tabOk = async () => { if (!w) { const old = (await chrome.storage.session.get('watchTab')).watchTab; if (old) { try { await chrome.tabs.get(old); w = { tabId: old }; } catch (e) { } } } // Chrome restarted HubAIO's background: carry on in the same tab
    if (w) { try { await chrome.tabs.get(w.tabId); return w.tabId; } catch (e) { w = null; } } w = await openWorker((await cfg()).runIn); await chrome.storage.session.set({ watchTab: w.tabId }); return w.tabId; };
  const close = async () => { if (!w) return; try { if (w.windowId) await chrome.windows.remove(w.windowId); else await chrome.tabs.remove(w.tabId); } catch (e) {} w = null; };
  try {
    await log('Amazon watch started');
    for (;;) {
      const c = await cfg(); if (!c.token || c.key !== 'portal' || c.amazonWatch === false) break;
      let r; try { r = await hub('/api/amazon-watch/results?i=' + encodeURIComponent(await installId())); } catch (e) { await sleepMs(60000); continue; }
      const list = (r && r.list) || []; const pace = Array.isArray(r && r.pace) ? r.pace : [5000, 9000];
      if (!list.length) { await close(); await sleepMs(5 * 60000); continue; }
      if (r && r.test) { // fast-read test profile: reads every item from the page's HTML, the hub compares with the loops' readings; sends no alerts, adds nothing to the basket
        let bl = false; const tab = await tabOk(); if (!/^https:\/\/www\.amazon\.co\.uk\//.test((await chrome.tabs.get(tab).catch(() => ({}))).url || '')) await nav(tab, 'https://www.amazon.co.uk/');
        if (laps === 0) await log('Fast-read test: this profile is the test. It reads ' + list.length + ' items without opening their pages; results show on the hub\'s Portal offers panel. No alerts come from it.');
        for (const it of list) {
          const cc = await cfg(); if (cc.key !== 'portal' || cc.amazonWatch === false) break;
          const res = await call(tab, 'productInfoFast', [it.asin]).catch(e => ({ status: 'error', message: String(e.message || e).slice(0, 120) }));
          if (res && res.status === 'blocked') { bl = true; break; }
          if (res && res.status === 'signed_out') { await log('Fast-read test: Amazon says this profile is signed out. Sign it in to Amazon; the test waits 20 minutes'); bl = true; break; }
          try { await hub('/api/amazon-watch/results?test=1', { method: 'POST', body: JSON.stringify([{ asin: it.asin, domain: 'uk', ...(res || { status: 'error' }) }]) }); } catch (e) { }
          await chrome.storage.session.set({ watchBeat: Date.now() }); await jitter(pace[0], pace[1]);
        }
        laps++; if (laps % 5 === 1) await log('Fast-read test: lap ' + laps + ' done (' + list.length + ' items, no alerts sent)');
        if (bl) { try { await hub('/api/amazon-watch/results?ev=blocked&i=' + encodeURIComponent(await installId()), { method: 'POST', body: '{}' }); } catch (e) { } await log('Fast-read test: Amazon showed a robot check (counted for the test); pausing 20 minutes'); await close(); await sleepMs(20 * 60000); }
        continue;
      }
      let blocked = false; const listSet = new Set(list.filter(x => (x.domain === 'uk' || !x.domain) && !x.salesOnly).map(x => x.asin)); const queue = list.slice();
      while (queue.length) { const it = queue.shift();
        const cc = await cfg(); if (cc.key !== 'portal' || cc.amazonWatch === false) break;
        if (cc.basketWatch !== false && w && Date.now() - B.at > B.every && /^https:\/\/www\.amazon\.co\.uk\//.test((await chrome.tabs.get(w.tabId).catch(() => ({}))).url || '')) { // one basket read shows every basketed item's price: anything that moved is checked right now, ahead of the loop
          const br = await call(w.tabId, 'basketRead').catch(() => null); B.at = Date.now();
          if (br && br.status === 'blocked') { blocked = true; queue.unshift(it); break; }
          if (br && br.status === 'ok') { B.have = new Set(br.items.map(x => x.asin)); B.full = !!br.full; const moved = [];
            for (const x of br.items) { const p = B.price.get(x.asin); B.price.set(x.asin, x);
              if (p && listSet.has(x.asin) && ((p.price != null && x.price != null && Math.abs(p.price - x.price) > 0.004) || p.avail !== x.avail)) moved.push({ x, p }); }
            for (const { x, p } of moved.reverse()) { const i = queue.findIndex(q => q.asin === x.asin); const item = i >= 0 ? queue.splice(i, 1)[0] : (list.find(q => q.asin === x.asin) || { asin: x.asin, domain: 'uk' }); if (item.asin === it.asin) continue; queue.unshift(item);
              await log('Basket: ' + x.asin + ' ' + (p.avail !== x.avail ? (x.avail ? 'back in stock' : 'unavailable') : '£' + p.price.toFixed(2) + ' → £' + x.price.toFixed(2)) + ', checking it now'); }
            if (moved.length) { queue.unshift(it); continue; } } }
        const base = 'https://www.amazon.' + (TLD[it.domain] || 'co.uk'); let res = null;
        for (let attempt = 0; attempt < 3; attempt++) { // a slow or half-loaded page is tried again (after 5 s, then 15 s) before it counts as a failed reading
          if (attempt) { await log('Amazon watch: ' + it.asin + ' didn\'t load (' + ((res && res.message) || 'nothing read') + '), trying again'); await sleepMs(attempt === 1 ? 5000 : 15000); }
          try {
            const tab = await tabOk();
            await nav(tab, base + '/dp/' + it.asin + '?smid=' + (AMZ_SELLER[it.domain] || AMZ_SELLER.uk) + '&psc=1'); // Amazon's own offer, the same link the alerts open
            res = await call(tab, 'productInfo', [false]);
            if (res && res.status === 'blocked') break;
            if (res && res.status === 'ok' && res.amazon === false && res.otherSellers && !it.salesOnly) { await jitter(1200, 2500); await nav(tab, base + '/dp/' + it.asin + '?aod=1'); const b0 = res.bought; res = await call(tab, 'productInfo', [true]) || res; if (res && res.bought == null) res.bought = b0; }
          } catch (e) { res = { status: 'error', message: String(e.message || e).slice(0, 120) }; }
          if (res && res.status !== 'error') break;
        }
        if (res && res.status === 'blocked') { blocked = true; break; }
        try { await hub('/api/amazon-watch/results', { method: 'POST', body: JSON.stringify([{ asin: it.asin, domain: it.domain, ...(res || { status: 'error' }) }]) }); } catch (e) { /* hub briefly unreachable: next lap catches it */ }
        if (cc.basketWatch !== false && res && res.status === 'ok' && res.amazon && res.inStock && res.from === 'buy box' && (it.domain || 'uk') === 'uk' && !it.salesOnly && B.at && !B.have.has(it.asin) && !B.full && (B.fail[it.asin] || 0) < 2) { // not in this profile's basket yet: add 1 of Amazon's offer (the page is already open on it)
          const a = await call(w.tabId, 'basketAdd').catch(() => null);
          if (a && a.status === 'ok') { B.have.add(it.asin); const m = await basketMine(); m[it.asin] = Date.now(); await chrome.storage.local.set({ basketMine: m }); B.added++; if (B.added <= 3 || B.added % 25 === 0) await log('Basket: added ' + it.asin + ' (' + B.added + ' added so far) so its price is read from the basket'); }
          else if (a && a.status === 'full') { B.full = true; await log('Basket: Amazon says this basket is full, so the rest stay on the loop only'); }
          else B.fail[it.asin] = (B.fail[it.asin] || 0) + 1;
          await jitter(1500, 3000); }
        await chrome.storage.session.set({ watchBeat: Date.now() });
        await jitter(pace[0], pace[1]);
      }
      if (!blocked && w && B.at) { const m = await basketMine(); let ch = false; for (const k of Object.keys(m)) if (!B.have.has(k)) { delete m[k]; ch = true; } // bought or removed by you: not ours any more
        const gone = Object.keys(m).filter(k => !listSet.has(k));
        if (gone.length) { try { await nav(w.tabId, 'https://www.amazon.co.uk/gp/cart/view.html'); const rr = await call(w.tabId, 'basketRemove', [gone]); for (const k of gone) delete m[k]; ch = true; B.at = 0; if (rr && rr.removed) await log('Basket: removed ' + rr.removed + ' item' + (rr.removed === 1 ? '' : 's') + ' no longer on the watch'); } catch (e) { } }
        if (ch) await chrome.storage.local.set({ basketMine: m }); }
      laps++; if (laps % 10 === 1) await log('Amazon watch: lap ' + laps + ' done (' + list.length + ' items' + (r && r.of > 1 ? ', loop ' + r.loop + ' of ' + r.of : '') + (B.at ? ', ' + B.have.size + ' in the basket, read every ' + Math.round(B.every / 1000) + ' s' : '') + ')');
      if (blocked) { try { await hub('/api/amazon-watch/results?ev=blocked&i=' + encodeURIComponent(await installId()), { method: 'POST', body: '{}' }); } catch (e) { } await log('Amazon showed a robot check; the Amazon watch pauses for 20 minutes'); await close(); await sleepMs(20 * 60000); }
    }
  } catch (e) { await log('Amazon watch stopped: ' + (e.message || e)); }
  finally { clearInterval(keep); await close(); watching = false; }
}
const AMZ_SELLER = { uk: 'A3P5ROKL5A1OLE', de: 'A3JWKAKR8XB7XF', fr: 'A1X6FK5RDHNB96', it: 'A11IL2PNWYJU7H', es: 'A1AT7YVPFBWXBL' };
// ---------- Seller storefronts on SourceMogul: look up each seller ID, read the ASIN / SKU / price table, send it to the hub ----------
// Reads only. Paced: SourceMogul says "Too Many Attempts" if lookups come quickly, so one seller every few minutes, and the run stops for the day's batch if it says so.
function sfLookupInPage(sid) {
  return (async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const inp = document.querySelector('input[placeholder^="e.g. A"]') || document.querySelector('form input[type="text"], form input:not([type])');
    if (!inp || /login|sign-?in/i.test(location.pathname)) return { status: 'signed_out', message: 'Not signed in to SourceMogul in this browser' };
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(inp, sid); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    const btn = [...(inp.form || document).querySelectorAll('button')].find((b) => /look ?up/i.test(b.innerText)) || (inp.form && inp.form.querySelector('button[type="submit"]'));
    if (!btn) return { status: 'error', message: 'Lookup button not found' };
    let changed = false; const mo = new MutationObserver(() => { changed = true; }); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); // only a result drawn after pressing Lookup counts
    btn.click();
    const t0 = Date.now();
    while (Date.now() - t0 < 240000) { // the site can be slow: up to 4 minutes
      await sleep(2000); if (!changed) continue; const txt = document.body.innerText;
      if (/too many attempts/i.test(txt)) return { status: 'too_many', message: 'SourceMogul: Too Many Attempts' };
      const done = /Done\.[^\n]*/.exec(txt);
      if (done && txt.includes(sid)) {
        await sleep(1500);
        const head = [...document.querySelectorAll('th')].map((th) => th.innerText.trim().toUpperCase()); const ci = (n) => head.indexOf(n);
        const rows = [...document.querySelectorAll('tbody tr')].map((tr) => { const td = [...tr.querySelectorAll('td')].map((x) => x.innerText.trim()); return { asin: td[ci('ASIN')], sku: td[ci('SKU')], price: td[ci('PRICE')], title: (td[ci('PRODUCT')] || '').slice(0, 300) }; }).filter((r) => r.asin && r.sku);
        const name = (/SELLER\s*\n\s*([^\n]+)/.exec(txt) || [])[1] || null;
        mo.disconnect(); return { status: rows.length ? 'ok' : 'empty', name, rows, message: done[0].slice(0, 150) };
      }
    }
    return { status: 'error', message: 'Lookup did not finish in 4 minutes' };
  })();
}
async function checkStorefronts(tab, list) {
  let n = 0;
  for (const s of list) {
    if (stopNow) break;
    let res;
    try {
      const w = waitComplete(tab, 60000); await chrome.tabs.update(tab, { url: 'https://www.sourcemogul.com/customer/seller-storefront' }); await w; lastProgress = Date.now(); await sleepMs(4000);
      const keep = setInterval(() => { lastProgress = Date.now(); }, 20000); // a slow lookup isn't a stuck run
      try { const [x] = await chrome.scripting.executeScript({ target: { tabId: tab }, func: sfLookupInPage, args: [s.sellerId] }); res = (x && x.result) || { status: 'error', message: 'nothing read' }; } finally { clearInterval(keep); }
    } catch (e) { res = { status: 'error', message: String(e.message || e).slice(0, 120) }; }
    try { await hub('/api/deals/storefront', { method: 'POST', body: JSON.stringify({ sellerId: s.sellerId, ...res }) }); } catch (e) { }
    n++; lastProgress = Date.now();
    await log('Storefronts: ' + (s.name || s.sellerId) + ' · ' + (res.status === 'ok' ? res.rows.length + ' listings' : res.status + (res.message ? ' (' + res.message + ')' : '')));
    if (res.status === 'too_many' || res.status === 'signed_out') break; // the hub waits before asking again
    if (n < list.length) { for (let i = 0; i < 18 && !stopNow; i++) { await sleepMs(10000); lastProgress = Date.now(); } } // 3 minutes between sellers
  }
  return n;
}
// ---------- Deal finder: shops' sale pages → product pages (name, barcode, price, stock) → the hub matches them to Amazon ----------
async function checkDeals(tab, pages) {
  let n = 0, read = 0;
  for (const pg of pages) {
    if (stopNow) break;
    try {
      let todo = pg.urls || []; // drops your monitor sent in: straight to their product pages for the barcode
      if (!pg.urls) { const w = waitComplete(tab, 45000); await chrome.tabs.update(tab, { url: pg.url }); await w; lastProgress = Date.now(); await jitter(3500, 5500);
        const t = await ocall(tab, 'tiles', [pg.max || 40]);
        const res = await hub('/api/deals/tiles', { method: 'POST', body: JSON.stringify({ sourceId: pg.id, tiles: (t && t.tiles) || [], status: t && t.n ? 'ok' : 'empty' }) });
        todo = (res && res.read) || []; } n++;
      for (const u of todo) { // only new items, or ones whose price changed: the hub says which
        if (stopNow) break;
        try { const w2 = waitComplete(tab, 45000); await chrome.tabs.update(tab, { url: u }); await w2; lastProgress = Date.now(); await jitter(3000, 4500);
          const r = await ocall(tab, 'read', [{}]); read++;
          await hub('/api/deals/item', { method: 'POST', body: JSON.stringify({ sourceId: pg.id, url: u, title: r && r.title, price: r && r.price, buyable: r && r.buyable, gtin: r && r.gtin, maxQty: r && r.maxQty, promos: (r && r.promos) || [] }) });
        } catch (e) { try { await hub('/api/deals/item', { method: 'POST', body: JSON.stringify({ sourceId: pg.id, url: u, error: String(e.message || e).slice(0, 120) }) }); } catch (x) { } }
        await jitter(2500, 5000);
      }
    } catch (e) { try { await hub('/api/deals/tiles', { method: 'POST', body: JSON.stringify({ sourceId: pg.id, tiles: [], status: 'error', message: String(e.message || e).slice(0, 120) }) }); } catch (x) { } }
    await jitter(3000, 6000);
  }
  return { n, read };
}
async function checkLeads(tab, leads) {
  let n = 0, alerts = 0;
  for (const l of leads) {
    if (stopNow) break;
    try {
      const look = async () => { const p = waitComplete(tab, 45000); await chrome.tabs.update(tab, { url: l.url }); await p; lastProgress = Date.now(); await jitter(3500, 5000); let r = await ocall(tab, 'read', [l.rules || {}]);
        if (r && r.buyable === 'unknown' && l.basketTest) { const bt = await ocall(tab, 'basketTest', [l.rules || {}]); if (bt) r = { ...r, buyable: bt.buyable, reason: bt.reason }; } return r; };
      let r = null; // Amazon's price isn't fetched: the hub uses the one you entered when you bought
      for (let attempt = 0; attempt < 3; attempt++) { // a page that didn't load is tried again (after 6 s, then 20 s)
        if (attempt) await sleepMs(attempt === 1 ? 6000 : 20000);
        try { r = await look(); } catch (e) { r = null; if (attempt === 2) throw e; }
        if (r) break;
      }
      const post = (x, confirm) => hub('/api/oa/check', { method: 'POST', body: JSON.stringify({ id: l.id, price: x.price, buyable: x.buyable, reason: x.reason, maxQty: x.maxQty, promos: x.promos || [], amzPrice: null, confirm: !!confirm }) });
      let res = await post(r || { buyable: 'unknown', reason: 'Page not read' }, false);
      if (res && res.confirm) { await sleepMs(60000); r = await look(); res = await post(r || { buyable: 'unknown' }, true); } // a minute later, still buyable and profitable?
      if (res && res.alert) alerts++; n++;
    } catch (e) { try { await hub('/api/oa/check', { method: 'POST', body: JSON.stringify({ id: l.id, buyable: 'unknown', reason: 'Page didn\'t load: ' + String(e.message || e).slice(0, 80) }) }); } catch (x) { } }
    await jitter(3000, 6000);
  }
  return { n, alerts };
}
async function runPortal(reason, conf) {
  if (running) return { ok: false, error: 'Already running' };
  running = true; stopNow = false; runningSince = lastProgress = Date.now(); const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  await log('Discount portals: run started (' + reason + ')'); worker = null; let checked = 0, offers = 0, problems = [];
  try {
    const c = await cfg(); worker = await openWorker(c.runIn); const tab = worker.tabId;
    const retailers = conf.retailers || []; const want = (conf.portals || Object.keys(PORTALS)).filter(k => PORTALS[k]);
    let slugs = null;
    for (const pk of want) {
      const P = PORTALS[pk];
      if (pk === 'sb') { try { await pnav(tab, 'https://www.studentbeans.com/student-discount/uk/brands', P.host); slugs = await pcall(tab, 'sbSlugs'); } catch (e) { slugs = {}; } }
      for (const r of retailers) {
        if (stopNow) break;
        let res;
        try {
          const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
          const slug = pk === 'sb' ? (r.sbSlug || (slugs && (slugs[norm(r.name)] || slugs[norm(r.domain.split('.')[0])]))) : null;
          const url = P.url(r, slug);
          if (!url) res = { status: 'not_listed' };
          else for (let attempt = 0; attempt < 3; attempt++) { // a page that didn't load or read is tried again (after 6 s, then 20 s)
            if (attempt) { await log('Discount portals: ' + P.name + ' · ' + r.name + ' didn\'t load (' + ((res && res.message) || 'nothing read') + '), trying again'); await sleepMs(attempt === 1 ? 6000 : 20000); }
            try {
              await pnav(tab, url, P.host);
              if (await pcall(tab, 'captcha')) { res = { status: 'captcha', message: 'Robot check: complete it in this Chrome' }; break; } // never retried or worked around: you complete it yourself
              if (pk === 'paw') { const w = waitComplete(tab, 30000, /perksatwork\.com\/panda\/result/); const ok = await pcall(tab, 'pawSearch', [r.name]); if (ok) { await w; await jitter(2500, 3500); } }
              if (pk === 'vc' || pk === 'coupert' || pk === 'blc') await pcall(tab, 'scrollAll');
              res = await pcall(tab, pk, [r]);
            } catch (e) { res = { status: 'error', message: String(e.message || e).slice(0, 160) }; }
            res = res || { status: 'error', message: 'Nothing read' };
            if (res.status !== 'error') break;
          }
        } catch (e) { res = { status: 'error', message: String(e.message || e).slice(0, 160) }; }
        res = res || { status: 'error', message: 'Nothing read' };
        if (res.status === 'signed_out') problems.push(P.name + ' signed out');
        if (res.status === 'captcha') problems.push(P.name + ' robot check');
        checked++; offers += (res.offers || []).length;
        try { await hub('/api/portal/results', { method: 'POST', body: JSON.stringify({ portal: pk, domain: r.domain, status: res.status, message: res.message || '', offers: (res.offers || []).slice(0, 80) }) }); } catch (e) { await log('Hub not reachable: ' + e.message); }
        if (res.status === 'signed_out' || res.status === 'captcha') break; // no point trying the other retailers on this portal (more pages would only bring more checks)
        await jitter(2000, 4500);
      }
      if (stopNow) break;
    }
    let leadRes = { n: 0, alerts: 0 }; if (!stopNow && (conf.leads || []).length) leadRes = await checkLeads(tab, conf.leads);
    if (!stopNow && (conf.storefronts || []).length) { try { const sn = await checkStorefronts(tab, conf.storefronts); await log('Storefronts: ' + sn + ' sellers looked up'); } catch (e) { await log('Storefronts: ' + (e.message || e)); } }
    let dealRes = { n: 0, read: 0 }; if (!stopNow && (conf.dealPages || []).length) { dealRes = await checkDeals(tab, conf.dealPages); await log('Deal finder: ' + dealRes.n + ' sale pages, ' + dealRes.read + ' products read'); }
    const amzRes = { n: 0 }; // Amazon items are watched nonstop by watchLoop, not in this run
    await log('Discount portals: ' + checked + ' pages read, ' + offers + ' offers' + (leadRes.n ? ' · ' + leadRes.n + ' past leads checked, ' + leadRes.alerts + ' re-buy alerts' : '') + (amzRes.n ? ' · ' + amzRes.n + ' Amazon items checked' : '') + (problems.length ? ' · ' + problems.join(', ') : ''));
  } catch (e) { await log('Discount portals failed: ' + (e.message || e)); problems.push(String(e.message || e)); }
  finally {
    clearInterval(keep);
    if (worker) { try { if (worker.windowId) await chrome.windows.remove(worker.windowId); else await chrome.tabs.remove(worker.tabId); } catch (e) {} worker = null; }
    running = false; badge();
  }
  return { ok: !problems.length, error: problems.join(', '), checked: checked, offers };
}

// Subscribe & Save seller choice on ONE subscription (found by its id, no searching): 'only' = Amazon only, 'all' = Amazon and top-rated sellers,
// 'reprice' (auto-edit after a price drop) = Amazon only; if it's already Amazon only, switch to top-rated, Save, then back to Amazon only and Save.
// Every Save is checked by opening the page again and reading which option is ticked.
async function findSubs(tab, base, a) { // subscription ids not known: every subscription to this ASIN on Your Subscriptions (the same list the S&S count reads)
  let best = [], full = false, bad = null;
  for (const path of SNS_PATHS) {
    try { await nav(tab, base + path); await settle(tab); const s = await call(tab, 'snsCount', [60000]);
      if (s && s.status && s.status !== 'ok') { bad = s.status; break; }
      const hits = [...new Map(((s && s.list) || []).filter(x => x.asin === a.asin).map(x => [x.sid, x])).values()];
      if (hits.length > best.length) best = hits;
      if (s && s.listComplete) full = true;
      if (best.length && best.length >= (a.expect || 1)) break;
    } catch (e) { if (/no tab with id|tab was closed/i.test(String((e && e.message) || e))) throw e; }
  }
  if (!best.length) return bad ? { status: bad } : { status: full ? 'not_found' : 'error', message: 'No subscription to ' + a.asin + ' found on Your Subscriptions' };
  const same = a.arrive ? best.filter(x => x.next === a.arrive) : []; // the ones in this delivery, if they account for every order; otherwise all of them
  return { sids: (same.length && same.length >= (a.expect || 1) ? same : best).map(x => x.sid), found: best.length };
}
async function setSellers(tab, base, a, did) { // one subscription by id, or (find-…) every subscription to the item. did: ids already switched in this run
  if (a.sid && !/^(asin-|find-)/.test(String(a.sid))) { const r = await setSeller(tab, base, a); if (r.status === 'done') did.add(a.sid); return r; }
  const f = await findSubs(tab, base, a); if (!f.sids) return { status: f.status, message: f.message || 'Couldn\'t open Your Subscriptions' };
  let ok = 0, flipped = false; const bad = []; let stop = null; const todo = f.sids.filter(x => !did.has(x)); // the rest were switched by id a moment ago and have their own line in the report
  for (const sid of todo) {
    if (stopNow) { bad.push('stopped'); break; }
    const r = await setSeller(tab, base, { ...a, sid }); lastProgress = Date.now();
    if (r.status === 'done') { ok++; did.add(sid); if (/back to Amazon only/.test(r.message || '')) flipped = true; } else bad.push(r.message || r.status);
    if (['signed_out', 'blocked'].includes(r.status)) { stop = r.status; break; }
    await jitter(1500, 3000);
  }
  const head = ok + ' of ' + todo.length + ' subscriptions switched';
  if (bad.length) return { status: stop || 'unconfirmed', message: (bad.find(m => /TOP-RATED/.test(m)) || bad[0]).slice(0, 130) + ' · ' + head };
  if (a.expect && f.sids.length < a.expect) return { status: 'unconfirmed', message: head + ', but ' + a.expect + ' orders are open: Your Subscriptions only showed ' + f.found };
  return { status: 'done', message: head + (flipped ? ' (top-rated, then back to Amazon only)' : '') };
}
async function setSeller(tab, base, a) {
  const url = base + '/auto-deliveries/subscriptions/edit?clientName=mydHub&enableMydExperience=1&subscriptionId=' + encodeURIComponent(a.sid || '') + '&editAction=changeItemCriteriaPreference&sourcePage=myd';
  const NAME = { existingSeller: 'Amazon only', bestOffer: 'Amazon and top-rated sellers' };
  const run = async (func, args = []) => { const [x] = await chrome.scripting.executeScript({ target: { tabId: tab }, func, args }); return x && x.result; };
  const tabGone = e => /no tab with id|tab was closed/i.test(String((e && e.message) || e)); // runActions does the job again in a fresh tab
  const look = () => run(() => { const t = (document.title || '') + ' ' + location.pathname;
    if (/\/ap\/signin|\/ax\/claim/.test(location.pathname)) return { found: false, why: 'signed_out' };
    if (/robot|captcha/i.test(t) || document.querySelector('form[action*="validateCaptcha"]')) return { found: false, why: 'blocked' };
    const f = document.querySelector('#seller-preference-form'); if (!f) return { found: false, why: 'not_found' };
    const c = f.querySelector('input[name="allowSwitching"]:checked'); return { found: true, cur: c ? c.value : null }; });
  const read = async () => { // the form can arrive well after the page: look for up to 15 s, then open the page once more before giving up
    let last = null;
    for (let open = 0; open < 2; open++) {
      try { await nav(tab, url); await settle(tab); } catch (e) { if (tabGone(e)) throw e; last = { found: false, why: 'error', message: String(e.message || e).slice(0, 120) }; continue; }
      for (let i = 0; i < 10; i++) {
        let x = null; try { x = await look(); } catch (e) { if (tabGone(e)) throw e; }
        if (x) last = x;
        if (x && (x.why === 'signed_out' || x.why === 'blocked' || (x.found && x.cur))) return x;
        await sleepMs(1500);
      }
      if (last && last.found) return last; // the form is there with nothing ticked
    }
    return last;
  };
  const save = async v => { // tick, wait for Save to be usable, press it, then let Amazon finish before the page is opened again
    let picked; try { picked = await run(v => { const f = document.querySelector('#seller-preference-form'); if (!f) return { ok: false, why: 'the seller choice went away' };
      const r = f.querySelector('input[name="allowSwitching"][value="' + v + '"]'); if (!r) return { ok: false, why: 'no "' + v + '" option' }; r.click(); return { ok: true }; }, [v]); }
    catch (e) { if (tabGone(e)) throw e; return { ok: false, why: 'the page changed' }; }
    if (!picked || !picked.ok) return picked || { ok: false, why: 'the page changed' };
    let pressed = null;
    for (let i = 0; i < 10; i++) {
      await sleepMs(600);
      try { pressed = await run(v => { const f = document.querySelector('#seller-preference-form'); if (!f) return { ok: false, why: 'the seller choice went away' };
        const r = f.querySelector('input[name="allowSwitching"][value="' + v + '"]'); if (!r || !r.checked) { if (r) r.click(); return { ok: false, why: 'the option didn\'t stay ticked' }; }
        const b = f.querySelector('#saveMerchantChanges input, #saveMerchantChanges button, input[aria-labelledby="saveMerchantChanges-announce"]'); if (!b) return { ok: false, why: 'no Save button' };
        if (b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('.a-button-disabled')) return { ok: false, why: 'Save stayed greyed out' };
        b.click(); return { ok: true }; }, [v]); }
      catch (e) { if (tabGone(e)) throw e; pressed = { ok: true }; } // the page moved on as Save was pressed: the check afterwards decides
      if (!pressed) pressed = { ok: true };
      if (pressed.ok) break;
    }
    if (pressed.ok) { await jitter(2500, 4000); for (let i = 0; i < 8; i++) { let x = null; try { x = await look(); } catch (e) { if (tabGone(e)) throw e; } if (x && !x.found) break; await sleepMs(1000); } await settle(tab); }
    return pressed;
  };
  const put = async (v, tries) => { // the page is already open on the form: save v and prove it by opening the page again
    let why = '', chk = null;
    for (let n = 1; n <= tries; n++) {
      if (n > 1) { await jitter(3000, 6000); chk = await read(); if (chk && chk.found && chk.cur === v) return { ok: true }; if (chk && ['signed_out', 'blocked'].includes(chk.why)) return { ok: false, why: chk.why, stop: chk.why }; if (!chk || !chk.found) { why = 'the page didn\'t open'; continue; } }
      const sv = await save(v); if (!sv.ok) { why = sv.why; continue; }
      chk = await read(); if (chk && chk.found && chk.cur === v) return { ok: true };
      if (chk && ['signed_out', 'blocked'].includes(chk.why)) return { ok: false, why: chk.why, stop: chk.why };
      why = 'Save was pressed but it doesn\'t show as ticked';
    }
    return { ok: false, why };
  };
  if (!a.sid || /^asin-/.test(a.sid)) return { status: 'not_found', message: 'No subscription id for this delivery yet: sync the account, or edit by hand' };
  const s0 = await read();
  if (!s0 || !s0.found) return { status: (s0 && s0.why) || 'error', message: s0 && s0.why === 'not_found' ? 'The seller choice isn\'t on this subscription\'s page (cancelled, or a different page layout)' : s0 && s0.why === 'blocked' ? 'Amazon showed a robot check' : s0 && s0.why === 'signed_out' ? 'Signed out of Amazon in this profile' : 'Couldn\'t read the page' };
  let plan;
  if (a.opt === 'all' || a.opt === 'only') { const want = a.opt === 'all' ? 'bestOffer' : 'existingSeller'; if (s0.cur === want) return { status: 'done', message: 'Already ' + NAME[want] }; plan = [want]; }
  else plan = s0.cur === 'existingSeller' ? ['bestOffer', 'existingSeller'] : ['existingSeller']; // reprice
  const first = await put(plan[0], 3);
  if (plan.length === 1) { if (!first.ok) return { status: first.stop || 'unconfirmed', message: 'Couldn\'t confirm ' + NAME[plan[0]] + ': ' + first.why }; }
  else { // never leave it on top-rated: even if the first save couldn't be confirmed, it may have gone through, so Amazon only is always put back
    let back = { ok: false, why: first.why, stop: first.stop };
    if (!first.stop) { const now = await read();
      if (now && ['signed_out', 'blocked'].includes(now.why)) back = { ok: false, why: now.why, stop: now.why };
      else if (!first.ok && now && now.found && now.cur === 'existingSeller') return { status: 'unconfirmed', message: 'Still on Amazon only, price not refreshed: ' + first.why };
      else back = await put('existingSeller', 4); }
    if (!back.ok) return { status: back.stop || 'unconfirmed', message: 'MAY BE LEFT ON TOP-RATED, set it to Amazon only by hand: ' + back.why };
    if (!first.ok) return { status: 'unconfirmed', message: 'On Amazon only, but the switch to top-rated wasn\'t confirmed: ' + first.why };
  }
  return { status: 'done', message: plan.length === 2 ? 'Was Amazon only: switched to top-rated, saved, then back to Amazon only' : 'Switched to ' + NAME[plan[0]] };
}

// Tracking tab: read one order's parcels. Read-only, one page at a time in the working tab (closed when the run ends).
const TRACK_MAX_PARCELS = 150;
const tTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' took too long')), ms))]);
async function trackCall(tab, name, args) { // the reader is in page-lib: retry "is it ready?" up to 8 times, 1.5 s apart
  for (let i = 0; i < 8; i++) { try { const x = await tTimeout(call(tab, name, args), 45000, 'Reading the page'); if (x) return x; } catch (e) { if (i === 7 || /took too long/.test(e.message)) throw e; } await sleepMs(1500); }
  return null;
}
async function trackingJob(tab, base, a) {
  const fail = (x, fallback) => ({ status: x && x.reason === 'not-logged-in' ? 'signed_out' : x && x.reason === 'blocked' ? 'blocked' : 'error', message: (x && x.error) || fallback });
  try { await tTimeout(nav(tab, base + '/your-orders/order-details?orderID=' + encodeURIComponent(a.orderId)), 60000, 'The order page'); }
  catch (e) { return { status: 'error', message: 'The order page didn\'t load: ' + String(e.message || e).slice(0, 120) }; }
  let o; try { o = await trackCall(tab, 'trackOrder', []); } catch (e) { return { status: 'error', message: String(e.message || e).slice(0, 160) }; }
  if (!o || !o.success) return fail(o, 'Couldn\'t read the order page');
  const all = o.parcels || []; const list = all.slice(0, TRACK_MAX_PARCELS); const out = []; let textKept = false;
  for (let i = 0; i < list.length && !stopNow; i++) {
    const p = { ...list[i] };
    if (!p.trackUrl || !/^https:\/\/www\.amazon\.(co\.uk|de|fr|it|es)\//.test(p.trackUrl)) { p.error = 'No tracking link on the order page for this parcel'; out.push(p); continue; }
    if (out.some(x => x.trackUrl)) await sleepMs(5000); // 5 s between parcel pages
    try {
      await tTimeout(nav(tab, p.trackUrl), 60000, 'The tracking page');
      const t = await trackCall(tab, 'trackPackage', [a.orderId]);
      if (t && !t.success && (t.reason === 'not-logged-in' || t.reason === 'blocked')) return fail(t, 'Stopped');
      if (t && t.success) { Object.assign(p, { carrier: t.carrier, trackingId: t.trackingId, status: t.status, deliveredAt: t.deliveredAt, events: (t.events || []).slice(0, 60) });
        if (!textKept && t.pageText) { p.pageText = String(t.pageText).slice(0, 6000); textKept = true; } } // raw text kept for one parcel: it's how a wrong field gets fixed
      else p.error = (t && t.error) || 'Couldn\'t read the tracking page';
    } catch (e) { p.error = String(e.message || e).slice(0, 160); }
    out.push(p); lastProgress = Date.now();
  }
  const read = out.filter(p => !p.error).length;
  return { status: 'done', message: 'Read ' + read + ' of ' + all.length + ' parcel' + (all.length === 1 ? '' : 's') + (all.length > TRACK_MAX_PARCELS ? ' (first ' + TRACK_MAX_PARCELS + ')' : ''), data: { parcelCount: all.length, parcels: out } };
}

// Selling review: cancels you confirmed in the hub, done in this account's profile, each one checked afterwards
async function runActions(reqId) {
  const c = await cfg(); let list = [];
  try { list = (await hub('/api/sell/actions?key=' + encodeURIComponent(c.key))).actions || []; } catch (e) { return 'failed: ' + e.message; }
  if (!list.length) return 'nothing to do';
  running = true; stopNow = false; badge(); const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000); const out = []; const did = new Set();
  try {
    worker = await openWorker(c.runIn); let tab = worker.tabId; try { await chrome.storage.session.set({ workerTab: tab }); } catch (e) {} // marked as in use, so no clean-up closes it
    const tabAlive = async () => { try { await chrome.tabs.get(tab); return; } catch (e) { } // the working tab was closed (by hand, or Chrome): carry on in a new one instead of failing every job after it
      await log('Selling review: the working tab was closed, opening a new one'); worker = await openWorker(c.runIn); tab = worker.tabId; try { await chrome.storage.session.set({ workerTab: tab }); } catch (e) {} };
    for (let round = 0; round < 20 && list.length && !stopNow; round++) { // the hub hands out 30 at a time: keep going until the queue is empty
    if (round) await log('Selling review: next batch of ' + list.length);
    for (const a of list) {
      if (stopNow) break;
      const base = 'https://www.amazon.' + TLD[a.domain]; let r = { status: 'error', message: 'unknown action' };
      for (let pass = 0; pass < 2; pass++) { // a job whose tab vanished mid-way is done again in a fresh tab (it checks first, so nothing is pressed twice)
      await tabAlive();
      try {
        if (a.kind === 'cancel_items') {
          await nav(tab, base + '/progress-tracker/package/preship/cancel-items?orderID=' + encodeURIComponent(a.orderId));
          r = await call(tab, 'cancelItems', [a.asin, a.qty || null]);
          if (r && (r.status === 'requested' || r.status === 'unconfirmed')) { // check: is the item still offered for cancelling?
            await jitter(3000, 5000); await nav(tab, base + '/progress-tracker/package/preship/cancel-items?orderID=' + encodeURIComponent(a.orderId));
            const again = await call(tab, 'cancelItems', ['__check__', 0]).catch(() => null); // reads the page only: no item has this ASIN
            const still = await chrome.scripting.executeScript({ target: { tabId: tab }, func: asin => [...document.querySelectorAll('form a[href*="/dp/"],form a[href*="/gp/product/"]')].some(x => (x.getAttribute('href') || '').toUpperCase().includes(asin)), args: [a.asin] }).then(x => x[0] && x[0].result).catch(() => null);
            if (still === false || (again && again.status === 'not_cancellable')) r.status = 'done';
          }
          if (r && (r.status === 'not_cancellable' || r.status === 'not_found')) { // no cancel offered: look at the order itself, it may already be cancelled
            await jitter(1500, 3000); await nav(tab, base + '/gp/your-account/order-details?orderID=' + encodeURIComponent(a.orderId));
            const d = await call(tab, 'details', [a.orderId]).catch(() => null);
            if (d && d.status === 'ok') {
              const has = (d.items || []).some(i => String(i.asin || '').toUpperCase() === a.asin && !i.cancelled);
              if (d.cancelled || ((d.items || []).length && !has)) r = { status: 'done', message: d.cancelled ? 'Already cancelled (the order shows as cancelled)' : 'Already cancelled (the item is no longer in the order)' };
              else if (d.delivered) r = { status: 'not_cancellable', message: 'Already delivered' };
              else r = { status: 'not_cancellable', message: 'Amazon doesn\'t offer a cancel for this item any more: probably dispatched' };
            }
          }
        } else if (a.kind === 'order_check') { // 10 minutes after an auto-edit: read the order for the total Amazon now shows
          await nav(tab, base + '/gp/your-account/order-details?orderID=' + encodeURIComponent(a.orderId));
          let d = await call(tab, 'details', [a.orderId]).catch(e => ({ status: 'error', message: String(e.message || e) }));
          for (let w = 0; w < 8 && d && d.status === 'ok' && d.total == null; w++) { await sleepMs(1500); d = await call(tab, 'details', [a.orderId]).catch(() => d); } // the order summary box (with the total) loads a moment after the page
          if (d && d.status === 'ok' && d.total == null) d = { status: 'error', message: 'the order page loaded but its total didn\'t show' };
          r = d && d.status === 'ok' ? { status: 'done', message: 'Read the order', data: { total: d.total, currency: d.currency, items: (d.items || []).map(i => ({ asin: i.asin, qty: i.qty, unitPrice: i.unitPrice })) } }
            : { status: d && ['blocked', 'signed_out'].includes(d.status) ? d.status : 'error', message: d && d.status === 'blocked' ? 'Amazon showed a robot check' : d && d.status === 'signed_out' ? 'Signed out of Amazon' : 'Couldn\'t read the order page' + (d && d.message ? ': ' + d.message : '') };
        } else if (a.kind === 'tracking') { // Tracking tab: the order's parcels, then each parcel's tracking page
          r = await trackingJob(tab, base, a);
          if (r.status === 'blocked') { await log('Tracking: Amazon showed a robot check, stopping this run (sort it in the profile, then ask again)'); stopNow = true; }
        } else if (a.kind === 'sns_seller') {
          r = await setSellers(tab, base, a, did);
        } else if (a.kind === 'sns_skip' || a.kind === 'sns_cancel') {
          const kind = a.kind === 'sns_cancel' ? 'cancel' : 'skip';
          const gone = async () => { const g = await call(tab, 'snsGone', [a.sid]).catch(() => null); return g || { gone: null }; };
          if (kind === 'cancel') { await nav(tab, base + '/gp/subscribe-and-save/manager/viewsubscriptions'); const g0 = await gone(); if (g0.gone === true) r = { status: 'done', message: 'Already cancelled (not in your subscriptions)' }; } // cancelled earlier, by hand or a previous run
          for (let attempt = 1; attempt <= 2 && !(r && r.status === 'done'); attempt++) { // a second try if the first didn't take
            await nav(tab, base + '/auto-deliveries/cancelSubscription?subscriptionId=' + encodeURIComponent(a.sid) + '&clientName=mydHub&enableMydExperience=1');
            r = await call(tab, 'snsAction', [kind]);
            if (!(r && r.status === 'clicked')) break; // no button: nothing to retry (the message says why)
            const pressed = r.button; let confirmed = false, g = { gone: null };
            for (let i = 0; i < 8; i++) { // up to ~20 s: press "are you sure?" whenever it appears, and stop as soon as the subscription has gone
              await jitter(2200, 2800); await settle(tab);
              try { const cf = await call(tab, 'snsConfirm', [kind]); if (cf && cf.clicked) confirmed = true; } catch (e) {}
              if (kind === 'cancel') { g = await gone(); if (g.gone === true) break; }
            }
            if (kind === 'cancel') {
              if (g.gone !== true) { await jitter(2000, 3000); await nav(tab, base + '/gp/subscribe-and-save/manager/viewsubscriptions'); g = await gone(); } // one last look from a fresh page
              r = g.gone === true ? { status: 'done', message: 'Cancelled' + (attempt > 1 ? ' on the 2nd try' : '') + ': no longer in your subscriptions' }
                : { status: 'unconfirmed', message: 'Pressed "' + pressed + '"' + (confirmed ? ' and confirmed' : '') + ', but it ' + (g.gone === false ? 'is still in your subscriptions' : 'couldn\'t be checked (' + (g.why || '?') + ')') + (attempt > 1 ? ' after 2 tries' : '') };
              if (g.gone === null) break; // can't see the list: don't press again blind
            } else { // skip: is it still in that delivery?
              await jitter(3000, 5000); await nav(tab, base + '/auto-deliveries');
              const u = await call(tab, 'upcomingItems', [a.lock, a.arrive]);
              r = u && u.status === 'ok' && u.found && !(u.subs || []).some(x => x.sid === a.sid) ? { status: 'done', message: 'Skipped' } : { status: 'unconfirmed', message: 'Pressed "' + pressed + '"' + (confirmed ? ' and confirmed' : '') + ', still showing in that delivery' };
              break; // a skip isn't pressed twice: a second press could skip the delivery after
            }
          }
        }
      } catch (e) { r = { status: 'error', message: String(e.message || e).slice(0, 160) }; }
      if (!(r && r.status === 'error' && /no tab with id|tab was closed/i.test(r.message || ''))) break;
      }
      out.push(r.status);
      try { await hub('/api/sell/result?key=' + encodeURIComponent(c.key), { method: 'POST', body: JSON.stringify({ id: a.id, status: r.status, qty: r.qty ?? null, message: r.message || '', data: r.data || null }) }); } catch (e) {}
      await log((a.kind === 'tracking' ? 'Tracking: order ' + a.orderId + ' · ' + (r.message || r.status) + ' · ' : '') + 'Selling review: ' + (a.kind === 'tracking' ? '(tracking)' : a.kind === 'cancel_items' ? 'cancel ' + a.asin + ' in order ' + a.orderId : a.kind === 'sns_seller' ? 'seller switch ' + a.asin : a.kind === 'order_check' ? 'order check ' + a.orderId : (a.kind === 'sns_skip' ? 'skip ' : 'cancel subscription ') + a.asin) + ' → ' + r.status + (r.message ? ' (' + r.message.slice(0, 80) + ')' : ''));
      await (a.kind === 'tracking' ? sleepMs(10000) : jitter(2500, 5000)); // tracking: 10 s between orders
    }
    try { list = (await hub('/api/sell/actions?key=' + encodeURIComponent(c.key))).actions || []; } catch (e) { list = []; }
    }
  } finally {
    clearInterval(keep);
    if (worker) { try { if (worker.windowId) await chrome.windows.remove(worker.windowId); else await chrome.tabs.remove(worker.tabId); } catch (e) {} worker = null; }
    try { await chrome.storage.session.remove('workerTab'); } catch (e) {}
    running = false; badge();
  }
  const done = out.filter(x => x === 'done' || x === 'requested').length;
  return done + ' of ' + out.length + ' done' + (out.length > done ? ' · ' + (out.length - done) + ' need a look' : '');
}
// Invoices: the hub lists this store's dispatched orders it has no invoice for; fetch each one's PDF(s) and send them
async function collectInvoices(tabId, dom, c) {
  // every missing invoice, not a fixed number: keep asking the hub until it has nothing left for this store (orders not
  // dispatched yet come back the next day). Stops only for a robot check, sign-out, a stop from the hub, or 45 minutes on one account
  let saved = 0; const until = Date.now() + 45 * 60e3; const tried = new Set();
  while (!stopNow && Date.now() < until) {
    const w = await hub('/api/invoices/want?key=' + encodeURIComponent(c.key) + '&domain=' + dom); const list = (w.orders || []).filter(id => !tried.has(id)); if (!list.length) break;
    for (const id of list) {
      if (stopNow || Date.now() >= until) break; tried.add(id);
      const r = await call(tabId, 'invoices', [id]); if (!r || r.status === 'signed_out') return saved;
      if (r.status === 'blocked') { await log('.' + TLD[dom] + ': Amazon showed a robot check while fetching invoices; stopped for now (' + saved + ' saved). Open this profile and clear it; the rest follow on the next sync'); return saved; }
      const x = await hub('/api/invoices/upload?key=' + encodeURIComponent(c.key), { method: 'POST', body: JSON.stringify({ orderId: id, domain: dom, status: r.status, files: r.files || [] }) });
      saved += x.saved || 0; if (saved && saved % 50 === 0) await log('.' + TLD[dom] + ': ' + saved + ' invoices saved so far…'); await jitter(1200, 2500);
    }
  }
  return saved;
}
let quiet = true; // scheduled / hub-requested syncs never bring a window or tab to the front
// a browser opened just for a sync (only blank, Amazon or HubAIO tabs in it): minimise it so it isn't on your screen
async function tuckAway() { try { const wins = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
  for (const w of wins) { if (w.state === 'minimized') continue; const own = (w.tabs || []).every(t => { const u = t.url || t.pendingUrl || ''; return !u || u === WORKER_URL || /^(chrome|edge|brave):\/\/(newtab|new-tab-page)|^about:blank|^chrome-search:|^https:\/\/(www\.)?(amazon\.(co\.uk|de|fr|it|es)|google\.[a-z.]+|multilogin\.com|app\.multilogin\.com)\//.test(u); });
    if (own) await chrome.windows.update(w.id, { state: 'minimized' }); } } catch (e) { } }
async function run(reason, only, opts = {}) {
  const c = await cfg(); quiet = !/^run now/i.test(reason || '');
  if (c.key === 'sourcing') return { ok: false, error: 'This is your sourcing browser: it only adds OA buys and monitors, it never syncs or checks' };
  if (c.key === 'portal') { let conf; try { conf = await hub('/api/sync/config?key=portal'); } catch (e) { return { ok: false, error: e.message }; } return runPortal(reason, conf); } // the Discount profile
  if (running) return { ok: false, error: 'Already running' };
  if (!c.token || !c.key) return { ok: false, error: 'Add the hub token and sync key in Options first' };
  running = true; stopNow = false; runningSince = lastProgress = Date.now(); const gen = ++runGen; const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  const st = await get('state', {}); st.running = true; st.runningDomains = only || null; st.reason = reason; st.results = only || opts.codes ? (st.results || {}) : {}; st.error = null; await put('state', st);
  await log('Run started (' + reason + ')');
  worker = null; if (quiet && /requested from hub|profile opened|delivery code check/.test(reason || '')) await tuckAway();
  try {
    await googleOnce();
    const conf = await hub('/api/sync/config?key=' + encodeURIComponent(c.key));
    const doms = (conf.account.domains || []).filter(d => TLD[d] && (!only || only.includes(d)));
    if (!doms.length) throw new Error('That store is not ticked for this account in the hub');
    c.otpMin = +conf.otpMin || 0; c.codesOff = !!conf.codesOff; c.eurGbp = +conf.eurGbp || 0.86; c.pending = conf.pending || {};
    st.account = conf.account; if (!only && !opts.codes) st.lastRunAt = now(); await put('state', st); // the slot only counts once the hub has answered
    // send anything a previous run could not deliver
    const outbox = await get('outbox', []); if (outbox.length) { try { await hub('/api/sync/token', { method: 'POST', body: JSON.stringify(outbox) }); await put('outbox', []); await log('Delivered ' + outbox.length + ' saved result(s)'); } catch (e) {} }
    await wake('https://www.amazon.' + (TLD[doms[0]] || 'co.uk') + '/robots.txt'); // a freshly opened profile: make sure its connection is up before the first page
    worker = await openWorker(c.runIn); const myTab = worker.tabId; try { await chrome.storage.session.set({ workerTab: myTab }); } catch (e) {}
    for (const dom of doms) {
      if (gen !== runGen) break; // the watchdog stopped this run; a newer one may be using its own tab
      let res;
      if (stopNow) break;
      try { res = await readStore(myTab, dom, opts.codes ? { ...c, codesOnly: true, reqId: opts.reqId, maxPages: Math.min(c.maxPages, 3) } : { ...c, reqId: opts.reqId }); }
      catch (e) { res = { key: c.key, domain: dom, status: 'error', message: String(e.message || e).slice(0, 180), capturedAt: now() }; }
      if (gen !== runGen) break;
      res.installId = await installId();
      let sent = false, newOrders = 0;
      try { const r = await hub('/api/sync/token', { method: 'POST', body: JSON.stringify(res) }); sent = true; newOrders = (r.results && r.results[0] && r.results[0].newOrders) || 0; }
      catch (e) { const ob = await get('outbox', []); ob.push(res); await put('outbox', ob.slice(-20)); await log('.' + TLD[dom] + ': hub not reachable, saved to send later (' + e.message + ')'); }
      const lp = await get('lastPayloads', {}); lp[dom] = res; await put('lastPayloads', lp);
      st.results[dom] = { status: res.status, message: res.message || '', orders: (res.orders || []).length, newOrders, liveSubs: res.liveSubs ?? null, lockDate: res.lockDate || null, sent, at: now() };
      await put('state', st);
      await log('.' + TLD[dom] + ': ' + (res.status === 'ok' ? (res.orders || []).length + ' orders (' + newOrders + ' new), ' + (res.liveSubs ?? '?') + ' live subs' + (res.lockDate ? ', edit by ' + res.lockDate : '') + (res.codeChecks ? ', ' + res.codeChecks + ' order(s) due today/tomorrow opened for codes' : '') : res.status + (res.message ? ' — ' + res.message : '')));
      if (res.status === 'ok' && !opts.codes && !stopNow && gen === runGen) { try { const n = await collectInvoices(myTab, dom, c); if (n) await log('.' + TLD[dom] + ': ' + n + ' invoice' + (n === 1 ? '' : 's') + ' saved to the hub'); } catch (e) { await log('.' + TLD[dom] + ': invoices skipped (' + e.message + ')'); } }
      if (res.status === 'blocked') { await log('Stopped this run after a robot check. Open the store in this profile and complete it.'); break; }
      if (!stopNow) await jitter(4000, 8000);
    }
    if (stopNow) await log('Stopped from the hub');
  } catch (e) { st.error = String(e.message || e); await log('Run failed: ' + st.error); }
  finally {
    clearInterval(keep);
    if (gen !== runGen) return { ok: false, error: 'Stopped after getting stuck' }; // the watchdog already cleaned up and a new run may be going
    if (worker) { try { if (worker.windowId) await chrome.windows.remove(worker.windowId); else await chrome.tabs.remove(worker.tabId); } catch (e) {} worker = null; }
    try { await chrome.storage.session.remove('workerTab'); } catch (e) {}
    running = false; st.running = false; st.runningDomains = null; st.finishedAt = now(); await put('state', st); await log('Run finished'); badge();
    if (queued.size) { const q = [...queued]; queued.clear(); setTimeout(() => run('after sign-in: ' + q.map(d => '.' + TLD[d]).join(' '), q), 3000); }
  }
  return { ok: !st.error, error: st.error, stopped: stopNow };
}

// ---------- sign-in confirmation: a banner on the Amazon page you're on, then the result once the hub is updated ----------
function pageBanner(kind, title, text, btn) { // runs inside the Amazon page
  let host = document.getElementById('__hubaio_banner');
  if (!host) { host = document.createElement('div'); host.id = '__hubaio_banner'; host.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647'; document.documentElement.appendChild(host); host.attachShadow({ mode: 'open' }); }
  const c = { work: ['#d2b071', '#1a1408'], ok: ['#62c99c', '#07140e'], bad: ['#f27d6d', '#1a0b08'] }[kind];
  const icon = kind === 'work' ? '<span class="spin"></span>' : kind === 'ok' ? '&#10003;' : '!';
  host.shadowRoot.innerHTML = '<style>.b{font:14px/1.45 -apple-system,Segoe UI,Arial,sans-serif;width:340px;background:#10141c;color:#eceae4;border:1px solid ' + c[0] + ';border-radius:14px;padding:14px 16px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:start}' +
    '.i{width:26px;height:26px;border-radius:50%;background:' + c[0] + ';color:' + c[1] + ';display:grid;place-items:center;font-weight:800}.t{font-weight:700;margin-bottom:2px}.x{background:none;border:0;color:#8e94a2;font-size:18px;cursor:pointer;line-height:1}' +
    '.d{color:#b9bcc4;font-size:13px}.l{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:' + c[0] + ';font-weight:700;margin-bottom:4px}a.btn{display:inline-block;margin-top:9px;background:' + c[0] + ';color:' + c[1] + ';text-decoration:none;font-weight:700;font-size:13px;border-radius:999px;padding:6px 13px}' +
    '.spin{width:12px;height:12px;border:2px solid ' + c[1] + ';border-right-color:transparent;border-radius:50%;animation:r .8s linear infinite}@keyframes r{to{transform:rotate(360deg)}}</style>' +
    '<div class="b"><div class="i">' + icon + '</div><div><div class="l">HubAIO</div><div class="t"></div><div class="d"></div>' + (btn ? '<a class="btn" href="' + btn[1] + '">' + btn[0] + '</a>' : '') + '</div><button class="x" title="Close">&times;</button></div>';
  host.shadowRoot.querySelector('.t').textContent = title; host.shadowRoot.querySelector('.d').textContent = text;
  host.shadowRoot.querySelector('.x').onclick = () => host.remove();
  clearTimeout(window.__hubaioBannerT); if (kind === 'ok') window.__hubaioBannerT = setTimeout(() => host.remove(), 12000);
}
async function banner(tabId, kind, title, text, btn) { try { await chrome.scripting.executeScript({ target: { tabId }, func: pageBanner, args: [kind, title, text, btn || null] }); } catch (e) {} }
async function confirmSignIn(tabId, dom) {
  const name = 'amazon.' + TLD[dom];
  await banner(tabId, 'work', 'You\'re signed in on ' + name, (running ? 'HubAIO will check Your Orders as soon as the current run finishes, ' : 'HubAIO is checking Your Orders ') + 'and updating the hub. Keep browsing as normal.');
  await log('.' + TLD[dom] + ': you are signed in. Checking and updating the hub.');
  for (let i = 0; running && i < 450; i++) await sleepMs(2000); // wait for any run in progress
  await run('signed in: .' + TLD[dom], [dom]);
  const r = ((await get('state', {})).results || {})[dom] || {};
  const orders = 'https://www.' + name + '/gp/css/order-history';
  if (r.status === 'ok') await banner(tabId, 'ok', 'All set: the hub is updated', name + ' synced (' + (r.orders ?? 0) + ' recent orders' + (r.liveSubs != null ? ', ' + r.liveSubs + ' live subs' : '') + '). The red task in the hub has cleared.');
  else if (r.status === 'signed_out') await banner(tabId, 'bad', 'Not cleared yet: Your Orders still wants a sign-in', (r.message || '').replace(/ HubAIO saw.*$/, '') + ' Open Your Orders, sign in there, and HubAIO checks again by itself.', ['Open Your Orders', orders]);
  else if (r.status === 'blocked') await banner(tabId, 'bad', 'Amazon showed a robot check', 'Open Your Orders, complete the check, and HubAIO tries again by itself.', ['Open Your Orders', orders]);
  else await banner(tabId, 'bad', 'Couldn\'t update the hub', r.message || 'Something went wrong. Press Run for this store in the HubAIO popup to try again.');
  await badge();
}
async function badge() { // a red ! on the HubAIO icon while any store in this profile needs signing in
  const res = (await get('state', {})).results || {};
  const bad = Object.entries(res).filter(([, x]) => x && (x.status === 'signed_out' || x.status === 'blocked')).map(([d]) => '.' + TLD[d]);
  try { await chrome.action.setBadgeText({ text: bad.length ? '!' : '' }); await chrome.action.setBadgeBackgroundColor({ color: '#F27D6D' }); await chrome.action.setTitle({ title: bad.length ? 'HubAIO · sign in needed on ' + bad.join(' ') : 'HubAIO' }); } catch (e) {}
}
badge().catch(() => {});

// ---------- sign in: open the store's sign-in page, then re-run that store once signed in ----------
async function openSignIn(dom) {
  const url = 'https://www.amazon.' + TLD[dom] + '/gp/css/order-history';
  const t = await chrome.tabs.create({ url, active: true });
  const pend = (await chrome.storage.session.get('signin')).signin || {}; pend[t.id] = { dom, at: Date.now() }; await chrome.storage.session.set({ signin: pend });
  await log('.' + TLD[dom] + ': opened the sign-in page. Once signed in, press "I\'ve signed in" in the hub.');
}
// "Teach" on a past lead in the hub opens the shop page with #hubaio-teach: the teach panel opens on it by itself
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete' || !tab.url || !/#hubaio-teach\b/.test(tab.url) || /amazon\./.test(tab.url)) return;
  try { const host = new URL(tab.url).hostname.replace(/^www\./, ''); let rules = { rules: {}, basketTest: false, updatedAt: null };
    try { rules = await hub('/api/oa/rules?domain=' + encodeURIComponent(host.replace(/^(m|shop|store|uk)\./, ''))); } catch (e) { }
    await sleepMs(1500); // let the shop finish drawing the price and button
    await chrome.scripting.executeScript({ target: { tabId }, files: ['oa-lib.js'] }); await chrome.scripting.executeScript({ target: { tabId }, func: st => globalThis.OALIB.panel(st), args: [{ retailer: host, rules: rules.rules || {}, rulesKnown: !!rules.updatedAt, basketTest: !!rules.basketTest, teach: true }] });
  } catch (e) { }
});
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== 'complete' || !tab.url) return;
  const pend = (await chrome.storage.session.get('signin')).signin || {}; const p = pend[tabId]; if (!p) return;
  if (Date.now() - p.at > 30 * 60e3) { delete pend[tabId]; await chrome.storage.session.set({ signin: pend }); return; }
  const u = new URL(tab.url);
  if (!u.hostname.endsWith('amazon.' + TLD[p.dom]) || /^\/ap\//.test(u.pathname)) return; // still on the sign-in pages
  try { // make sure the page really is signed in, not a sign-in form on another address
    await chrome.scripting.executeScript({ target: { tabId }, files: ['page-lib.js'] });
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: () => globalThis.HUBLIB.pageState() });
    if (!r || r.result !== 'ok') return;
  } catch (e) { return; }
  delete pend[tabId]; await chrome.storage.session.set({ signin: pend });
  await banner(tabId, 'ok', 'You\'re signed in on amazon.' + TLD[p.dom], 'Now press "I\'ve signed in" on this alert in the hub. HubAIO checks once and clears it.');
});
chrome.tabs.onRemoved.addListener(async tabId => { const pend = (await chrome.storage.session.get('signin')).signin || {}; if (pend[tabId]) { delete pend[tabId]; await chrome.storage.session.set({ signin: pend }); } });

// ---------- messages from the popup / options ----------
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    if (msg.type === 'awVersion') return reply({ v: chrome.runtime.getManifest().version, aw: typeof AW !== 'undefined' });
    if (msg.type === 'awStart') { if (typeof AW === 'undefined') return reply({ error: 'Acc Warmer didn\'t load in HubAIO. Reload HubAIO in chrome://extensions, then press Start again.' }); return reply(AW.begin(msg.cfg || {})); }
    if (msg.type === 'awDone' && _s && _s.tab) { // Acc Warmer finished all 3 lists: open the Google searches (the tab you watched stays open)
      const st = (await chrome.storage.local.get('aw_run')).aw_run;       if (st && !st.active && st.finishedAt && !st.googled && (st.google || []).length) { // all 3 lists done: the Google half, opened once
        st.googled = true; await chrome.storage.local.set({ aw_run: st });
        for (let i = 0; i < st.google.length; i++) await chrome.tabs.create({ url: st.google[i], active: i === 0 }).catch(() => {}); }
      return reply({ ok: true }); }
    if (msg.type === 'oaRules') { try { reply(await hub('/api/oa/rules', { method: 'POST', body: JSON.stringify(msg.payload) })); } catch (e) { reply({ ok: false, error: e.message }); } return; }
    if (msg.type === 'oaOpen') { // Add OA buy on the page you're looking at
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); if (!t || !/^https:\/\//.test(t.url || '') || /amazon\./.test(t.url)) return reply({ ok: false, error: 'Open the retailer\'s product or order page first' });
      const host = new URL(t.url).hostname.replace(/^www\./, ''); let rules = { rules: {}, basketTest: false, updatedAt: null };
      try { rules = await hub('/api/oa/rules?domain=' + encodeURIComponent(host.replace(/^(m|shop|store|uk)\./, ''))); } catch (e) { }
      try { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['oa-lib.js'] }); await chrome.scripting.executeScript({ target: { tabId: t.id }, func: st => globalThis.OALIB.panel(st), args: [{ retailer: host, rules: rules.rules || {}, rulesKnown: !!rules.updatedAt, basketTest: !!rules.basketTest, lead: !!msg.lead, toSheet: await get('oaToSheet', true) }] }); reply({ ok: true }); }
      catch (e) { reply({ ok: false, error: 'HubAIO can\'t open on this page: ' + e.message }); }
      return;
    }
    if (msg.type === 'oaCapture') { if (msg.payload && !msg.payload.lead && msg.payload.toSheet != null) await put('oaToSheet', !!msg.payload.toSheet); try { reply(await hub('/api/oa/capture', { method: 'POST', body: JSON.stringify(msg.payload) })); } catch (e) { reply({ ok: false, error: e.message }); } return; }
    if (msg.type === 'runNow') { const c = await cfg(); if (!c.token || !c.key) return reply({ ok: false, error: 'Add the hub token and sync key in Settings first' }); if (running) return reply({ ok: false, error: 'A run is already going. Wait for it to finish.' }); run(msg.domains ? 'run now: ' + msg.domains.map(d => '.' + TLD[d]).join(' ') : 'run now', msg.domains || null); reply({ ok: true }); }
    else if (msg.type === 'status') { const c = await cfg(); reply({ cfg: c, state: await get('state', {}), log: await get('log', []), running, schedule: await nextRun(c) }); }
    else if (msg.type === 'test') { try { const r = await hub('/api/sync/config?key=' + encodeURIComponent((await cfg()).key)); const st = await get('state', {}); st.account = r.account; await put('state', st); reply({ ok: true, account: r.account }); } catch (e) { reply({ ok: false, error: e.message }); } }
    else if (msg.type === 'signIn') { await openSignIn(msg.domain); reply({ ok: true }); }
    else if (msg.type === 'checkIn') { pollHub(); reply({ ok: true }); }
    else if (msg.type === 'installId') reply({ id: await installId() });
    else if (msg.type === 'bye') { try { const c = await cfg(); if (c.token && c.key) await hub('/api/sync/bye?key=' + encodeURIComponent(c.key) + '&i=' + encodeURIComponent(await installId()), { method: 'POST', body: '{}' }); } catch (e) {} reply({ ok: true }); }
    else if (msg.type === 'diag') reply({ diag: await get('diag', []), state: await get('state', {}), log: (await get('log', [])).slice(0, 60) });
    else if (msg.type === 'payloads') reply({ payloads: await get('lastPayloads', {}) });
    else if (msg.type === 'replan') { await chrome.storage.local.remove('plan'); const c = await cfg(); reply({ schedule: await nextRun(c) }); }
    else if (msg.type === 'resetCache') { for (const d of Object.keys(TLD)) await chrome.storage.local.remove(['details_' + d, 'details2_' + d, 'details3_' + d, 'details4_' + d]); await put('emailAt', {}); reply({ ok: true }); }
  })();
  return true;
});
