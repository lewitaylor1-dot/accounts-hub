// Monitors page: the shop pages to add to the price monitor, from watchlist.json. Works for the owner and for a "Monitors" VA login (which can open this page only).
(function () {
  'use strict';
  const S = { data: null, tab: 'todo', problemKey: null, busy: false };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const gbp = n => n == null ? '–' : '£' + Number(n).toFixed(2);
  const day = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
  const STATE = { add: 'To add', change: 'Change price', remove: 'To remove', added: 'Added', problem: 'Problem' };
  const TABS = [['todo', 'To do', ['add', 'change', 'remove']], ['added', 'Added', ['added']], ['problem', 'Problem', ['problem']]];
  let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 2600); };
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || ('Error ' + r.status)); e.status = r.status; throw e; } return j;
  }
  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); toast(what + ' copied'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(what + ' copied'); } catch (x) { toast('Copy failed: ' + text); } ta.remove(); }
  }
  function card(r) {
    const va = S.data.va; const amz = 'https://www.amazon.co.uk/dp/' + encodeURIComponent(r.asin);
    const alert = r.state === 'change' && r.alertSet != null ? '<span class="old">' + gbp(r.alertSet) + '</span>' + gbp(r.alertPrice) : gbp(r.alertPrice);
    const k = esc(r.key); const b = [];
    b.push('<button type="button" data-copy="' + esc(r.url) + '" data-what="Link">Copy link</button>');
    if (r.state === 'add') b.push('<button type="button" class="pri" data-act="added" data-key="' + k + '">Mark as added</button>');
    if (r.state === 'change') b.push('<button type="button" class="pri" data-act="updated" data-key="' + k + '">Mark as updated</button>');
    if (r.state === 'remove') b.push('<button type="button" class="pri" data-act="removed" data-key="' + k + '">Mark as removed</button>');
    if (r.state !== 'problem') b.push('<button type="button" class="ghost" data-problem="' + k + '">Problem</button>');
    if (r.state === 'problem' && /Teach this shop|robot check/.test(r.note || '')) b.push('<a class="btn pri" href="' + esc(String(r.url).split('#')[0] + '#hubaio-teach') + '" target="_blank" rel="noopener" title="Opens the page with HubAIO\'s Teach panel already open">Teach this shop</a>');
    if (r.state === 'problem' && !va) b.push('<button type="button" class="ghost" data-act="reopen" data-key="' + k + '">Fixed: back to Added</button>');
    const how = r.state === 'add' && va ? 'Open the shop link in your HubAIO Chrome, press <b>Log lead (not bought)</b>, check it\'s the right product and set <b>Buy if one costs £ or less</b> to the alert price below. It ticks itself here once saved.' : r.state === 'change' ? 'Change the alert in the monitor to <b>' + gbp(r.alertPrice) + '</b> (was ' + gbp(r.alertSet) + ').' : r.state === 'remove' ? 'Take this page off the monitor: it is no longer being watched.' : r.state === 'add' ? 'Add this page to the monitor with the alert below.' : '';
    return '<article class="card" aria-label="' + esc(r.title) + '"><div class="top"><div><div class="title">' + esc(r.title) + '</div>' +
      '<a href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">' + esc(r.retailer || 'Shop page') + '</a>' + (r.src === 'hub' ? '<div class="note" style="margin-top:2px">Close deal found by the hub' + (r.why ? ': ' + esc(r.why) : '') + '</div>' : '') + '</div><span class="chip ' + r.state + '">' + STATE[r.state] + '</span></div>' +
      (how ? '<div class="note" style="color:var(--ink)">' + how + '</div>' : '') +
      '<div class="grid"><div><span class="k">Price now</span>' + gbp(r.pagePrice) + '</div>' +
      '<div><span class="k">Alert at or below</span><span class="alert">' + alert + '</span> <button type="button" class="ghost" style="min-height:28px;padding:2px 8px;font-size:12px" data-copy="' + esc(r.alertPrice != null ? Number(r.alertPrice).toFixed(2) : '') + '" data-what="Alert price" aria-label="Copy alert price">Copy</button></div>' +
      '<div><span class="k">Amazon when added</span>' + gbp(r.amazonAtAdd) + '</div>' +
      '<div><span class="k">Amazon</span><a href="' + amz + '" target="_blank" rel="noopener noreferrer">' + esc(r.asin) + '</a></div>' +
      '<div><span class="k">Date added</span>' + day(r.addedAt) + '</div>' +
      (r.by ? '<div><span class="k">Last marked</span>' + esc(r.by) + ', ' + day(r.at) + '</div>' : '') + '</div>' +
      (r.note ? '<div class="note">Problem: ' + esc(r.note) + '</div>' : '') +
      '<div class="acts">' + b.join('') + '</div>' +
      (S.problemKey === r.key ? '<label class="sr" for="pn">What is the problem?</label><textarea id="pn" placeholder="e.g. wrong product, page gone, out of stock, shop blocks the monitor"></textarea><div class="acts"><button type="button" class="pri" data-act="problem" data-key="' + k + '">Save problem</button><button type="button" class="ghost" data-cancel>Cancel</button></div>' : '') +
      '</article>';
  }
  function render() {
    const D = S.data; if (!D) return;
    $('who').innerHTML = (!D.va ? '<a href="/">← Hub</a>' : D.vaRole === 'both' ? '<a href="/">← Deals found</a>' : '') + '<span>' + esc(D.me === 'you' ? 'Signed in' : D.me) + '</span><button type="button" class="ghost" data-logout>Sign out</button>';
    const tabs = '<div class="tabs" role="tablist">' + TABS.map(([id, label]) => '<button type="button" role="tab" aria-selected="' + (S.tab === id) + '" data-tab="' + id + '">' + label + ' (' + (D.counts[id] || 0) + ')</button>').join('') + '</div>';
    const meta = '<p class="meta"><b>Pages are added to HubAIO automatically</b>: the hub saves each one with its alert price, and HubAIO watches price and stock from then on. You only need the Problem tab, mostly to teach a shop once.</p><p class="meta">From the watchlist, checked every 30 minutes' + (D.importedAt ? ' · last read ' + new Date(D.importedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ' · not read yet') + (D.error ? ' · <span class="err">' + esc(D.error) + '</span>' : '') + '</p>';
    const want = TABS.find(t => t[0] === S.tab)[2]; const list = D.rows.filter(r => want.includes(r.state));
    const body = list.length ? list.map(card).join('') : '<p class="empty">' + (S.tab === 'todo' ? 'Nothing to do: new pages are added automatically.' : 'Nothing here.') + '</p>';
    const log = !D.va && D.log && D.log.length ? '<details><summary>Recent changes (who and when)</summary><ul>' + D.log.map(l => '<li>' + esc(day(l.at)) + ' · ' + esc(l.by) + ' · ' + esc({ added: 'added', updated: 'updated the alert', removed: 'removed', problem: 'flagged a problem', reopen: 'reopened' }[l.action] || l.action) + ' · ' + esc((D.rows.find(r => r.key === l.key) || {}).title || l.key.split('|')[0]) + (l.alert != null ? ' · alert ' + gbp(l.alert) : '') + (l.note ? ' · "' + esc(l.note) + '"' : '') + '</li>').join('') + '</ul></details>' : '';
    const conn = D.va ? '<details class="card" style="margin-bottom:14px"' + (D.rows.some(r => r.by === D.me) ? '' : ' open') + '><summary style="cursor:pointer;font-weight:600">Set up HubAIO (one time)</summary><ol style="margin:10px 0 0;padding-left:20px;line-height:1.7">' +
      '<li><a href="/downloads/HubAIO.zip" download>Download HubAIO</a> and unzip it.</li><li>In Chrome open <b>chrome://extensions</b>, turn on <b>Developer mode</b>, press <b>Load unpacked</b> and pick the unzipped folder.</li>' +
      '<li><button type="button" id="mkCode">Get my HubAIO code</button> <span id="codeBox"></span></li><li>Click the HubAIO icon, then <b>Settings</b>, paste the code and save.</li></ol>' +
      '<p class="note">This code only lets HubAIO save pages from this list. Restocks and price drops on them are then posted to Discord by the hub.</p></details>' : '';
    const hookBox = D.va ? '' : '<details class="card" style="margin-bottom:14px"' + (D.monHook ? '' : ' open') + '><summary style="cursor:pointer;font-weight:600">Discord channel for Monitors alerts ' + (D.monHook ? '<span style="color:#62C99C">· set</span>' : '<span class="err">· not set: alerts go to your OA channel</span>') + '</summary>' +
      '<p class="note">Items from this list that hit their alert price (and are in stock) post here only, so they don\'t get lost among re-buys.</p><label class="sr" for="mhUrl">Webhook link</label><input id="mhUrl" type="url" autocomplete="off" placeholder="' + (D.monHook ? 'Paste a new link to replace it' : 'https://discord.com/api/webhooks/…') + '" style="width:100%">' +
      '<div class="acts"><button type="button" class="pri" id="mhSave">Save</button>' + (D.monHook ? '<button type="button" class="ghost" id="mhTest">Send a test</button><button type="button" class="ghost" id="mhOff">Stop using it</button>' : '') + '</div><p class="note" id="mhMsg"></p></details>';
    const C = D.cfg || { maxDrop: 10, skipGated: true }; const SK = D.skipped || [];
    const skipBox = '<details class="card" style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:600">Not monitored (' + SK.length + ')' + (D.va ? '' : ' · settings') + '</summary>' +
      (D.va ? '' : '<div class="acts" style="flex-wrap:wrap;align-items:center"><label for="mdPct">Only monitor if the price needs to drop by no more than</label> <input id="mdPct" type="number" min="1" max="60" step="1" value="' + esc(String(C.maxDrop)) + '" style="width:70px">%' +
        ' <label style="margin-left:10px"><input type="checkbox" id="sgOn"' + (C.skipGated ? ' checked' : '') + '> Skip items you\'re gated on</label> <button type="button" class="pri" id="cfgSave">Save</button> <span class="note" id="cfgMsg"></span></div>') +
      (SK.length ? '<ul style="margin:8px 0 0;padding-left:18px;line-height:1.6">' + SK.slice(0, 200).map(x => '<li>' + esc(x.title || x.asin) + ' · ' + esc(x.retailer || '') + (x.pagePrice != null ? ' · £' + (+x.pagePrice).toFixed(2) + ' → alert £' + (+x.alertPrice).toFixed(2) : '') + ' · <span class="note">' + esc(x.skip) + '</span></li>').join('') + '</ul>' : '<p class="note">Nothing skipped right now.</p>') + '</details>';
    $('main').innerHTML = conn + hookBox + skipBox + tabs + meta + body + log;
  }
  async function load() {
    try { S.data = await api('GET', '/api/monitors'); render(); }
    catch (e) { if (e.status === 401) { $('main').innerHTML = '<p>You are signed out. <a href="/">Sign in</a></p>'; return; } $('main').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
  }
  document.addEventListener('click', async e => {
    let t;
    if ((t = e.target.closest('[data-tab]'))) { S.tab = t.dataset.tab; S.problemKey = null; render(); return; }
    if ((t = e.target.closest('[data-copy]'))) { copy(t.dataset.copy, t.dataset.what || 'Text'); return; }
    if ((t = e.target.closest('[data-problem]'))) { S.problemKey = t.dataset.problem; render(); const n = $('pn'); if (n) n.focus(); return; }
    if (e.target.closest('[data-cancel]')) { S.problemKey = null; render(); return; }
    if (e.target.closest('#mkCode')) { try { const r = await api('POST', '/api/monitors/connect'); const code = 'HUBAIO1:' + btoa(JSON.stringify({ u: location.origin, t: r.token, k: r.key })); $('codeBox').innerHTML = '<code style="word-break:break-all;display:block;margin:6px 0;font-size:12px">' + esc(code) + '</code>'; copy(code, 'Code'); } catch (x) { toast(x.message); } return; }
    if (e.target.closest('#mhSave') || e.target.closest('#mhOff')) { const off = !!e.target.closest('#mhOff'); const v = off ? '' : $('mhUrl').value.trim(); if (!off && !v) { $('mhMsg').textContent = 'Paste the webhook link first.'; return; }
      try { await api('PUT', '/api/monitors/hook', { url: v }); await load(); const m = $('mhMsg'); if (m) m.textContent = off ? 'Monitors alerts go to your OA channel again.' : 'Saved. Use "Send a test" to check it.'; } catch (x) { $('mhMsg').textContent = x.message; } return; }
    if (e.target.closest('#cfgSave')) { try { const r = await api('PUT', '/api/monitors/settings', { maxDrop: $('mdPct').value, skipGated: $('sgOn').checked }); await load(); const m = $('cfgMsg'); if (m) m.textContent = 'Saved: up to ' + r.maxDrop + '% drop' + (r.skipGated ? ', gated items skipped' : '') + '.'; } catch (x) { $('cfgMsg').textContent = x.message; } return; }
    if (e.target.closest('#mhTest')) { try { const r = await api('POST', '/api/monitors/hook'); $('mhMsg').textContent = r.ok ? 'Test sent: check the channel.' : (r.error || 'Discord refused it'); } catch (x) { $('mhMsg').textContent = x.message; } return; }
    if (e.target.closest('[data-logout]')) { try { await api('POST', '/api/logout'); } catch (x) { } location.href = '/'; return; }
    if ((t = e.target.closest('[data-act]')) && !S.busy) {
      const body = { key: t.dataset.key, action: t.dataset.act }; if (body.action === 'problem') body.note = ($('pn') || {}).value || '';
      S.busy = true; t.disabled = true;
      try { S.data = await api('POST', '/api/monitors/mark', body); S.problemKey = null; toast({ added: 'Marked as added', updated: 'Marked as updated', removed: 'Marked as removed', problem: 'Problem saved', reopen: 'Back to To add' }[body.action]); render(); }
      catch (x) { toast(x.message); t.disabled = false; }
      S.busy = false;
    }
  });
  load(); setInterval(() => { if (!document.hidden && !S.problemKey) load(); }, 60000);
})();
