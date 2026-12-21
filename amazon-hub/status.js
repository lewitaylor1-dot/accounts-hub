// System status: one page that says whether everything the hub depends on is working, so problems show up
// before they cost an order (an old HubAIO copy, a mailbox that stopped reading, the website itself going down…).
// Also: the auto-updater check-ins, and the weekly Discord summary.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

module.exports = function makeStatus({ db, now, metaGet, metaSet, discordPost, mail, journey, publicDir }) {
  const LATEST = (() => { try { return (/EXT_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(publicDir, 'app.js'), 'utf8')) || [])[1] || null; } catch (e) { return null; } })();
  const verLt = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
  const ago = iso => { if (!iso) return 'never'; const m = Math.round((Date.now() - Date.parse(iso)) / 6e4); return m < 2 ? 'just now' : m < 90 ? m + ' min ago' : m < 48 * 60 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const hrs = iso => iso ? (Date.now() - Date.parse(iso)) / 3600e3 : Infinity;

  // ---------- the website, checked from the server itself every 10 minutes ----------
  function seenHost(host) { host = String(host || '').split(':')[0]; if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) && metaGet('public_host') !== host) metaSet('public_host', host); }
  const STARTED = Date.now();
  async function checkWeb(manual) {
    const host = metaGet('public_host'); if (!host) return;
    if (!manual && Date.now() - STARTED < 3 * 60e3) return; // just restarted: busy with its start-up backup, so it can't answer itself yet (a false alarm)
    const once = async () => { const t0 = Date.now(); const r = { at: now(), ok: false, err: '' };
      try { const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000); const x = await fetch('https://' + host + '/api/health', { signal: ctl.signal }); clearTimeout(to); r.ok = x.ok; r.ms = Date.now() - t0; if (!x.ok) r.err = 'answered ' + x.status; }
      catch (e) { const m = String(e.cause && e.cause.code || e.message || e); r.err = /abort/i.test(m) ? 'no answer within 20 seconds' : m.slice(0, 120); } return r; };
    let r = await once(); if (!r.ok) { await new Promise(z => setTimeout(z, 20000)); r = await once(); if (!r.ok) r.err += ' (twice, 20 seconds apart)'; } // only a problem if it fails twice
    metaSet('web_check', JSON.stringify(r)); return r;
  }

  // ---------- auto-updater check-ins (one per computer) ----------
  function updaterPing(userId, b) { const k = 'upd_' + userId; let m = {}; try { m = JSON.parse(metaGet(k) || '{}'); } catch (e) { } const name = String(b.m || '?').slice(0, 40);
    m[name] = { at: now(), v: String(b.v || '').slice(0, 20), updated: Math.max(0, Math.min(99, +b.n || 0)), folders: Math.max(0, Math.min(99, +b.f || 0)), err: String(b.e || '').slice(0, 160) };
    for (const k2 of Object.keys(m)) if (hrs(m[k2].at) > 24 * 30) delete m[k2]; metaSet(k, JSON.stringify(m)); }
  function updaters(userId) { try { return JSON.parse(metaGet('upd_' + userId) || '{}'); } catch (e) { return {}; } }

  // ---------- the checks ----------
  function checks(userId) {
    const out = []; const add = (area, state, title, detail, go) => out.push({ area, state, title, detail: detail || '', go: go || null });
    let w = null; try { w = JSON.parse(metaGet('web_check') || 'null'); } catch (e) { }
    if (!metaGet('public_host')) add('Website', 'info', 'Not checked yet', 'Checked every 10 minutes once the hub has been opened through its web address.');
    else if (!w) add('Website', 'info', 'First check running', metaGet('public_host'));
    else if (w.ok) add('Website', 'ok', 'https://' + metaGet('public_host') + ' is up', 'Checked ' + ago(w.at) + (w.ms ? ' · answered in ' + w.ms + ' ms' : ''));
    else add('Website', 'crit', 'The website didn\'t answer', 'Checked ' + ago(w.at) + ': ' + w.err + '. On the VPS run fix-caddy.ps1 (it restarts the AmazonHubCaddy service).');
    const bk = metaGet('backup_last'); add('Backups', hrs(bk) < 26 ? 'ok' : 'warn', hrs(bk) < 26 ? 'Backed up ' + ago(bk) : 'No backup in the last day', 'A copy of the hub\'s data is saved every hour, 14 days kept (C:\\AmazonHub\\data\\backups).');
    // HubAIO in each account's profile
    const accts = db.prepare('SELECT id, label, email, ext_version, ext_seen, ext_installs FROM accounts WHERE user_id=?').all(userId);
    const never = [], gone = [], old = [], dup = [];
    for (const a of accts) { const name = a.email || a.label; let ins = {}; try { ins = JSON.parse(a.ext_installs || '{}'); } catch (e) { }
      if (!a.ext_seen) { never.push(name); continue; } if (hrs(a.ext_seen) > 48) gone.push(name + ' (' + ago(a.ext_seen) + ')');
      if (LATEST && a.ext_version && verLt(a.ext_version, LATEST) && hrs(a.ext_seen) < 72) old.push(name + ' v' + a.ext_version);
      if (Object.values(ins).filter(x => x && hrs(x.seen) < 0.5).length > 1) dup.push(name); }
    add('HubAIO', old.length || dup.length ? 'warn' : gone.length ? 'warn' : 'ok', old.length ? plural(old.length, 'profile') + ' on an older HubAIO' : dup.length ? 'Two copies connected for ' + dup.length + ' account' + (dup.length === 1 ? '' : 's') : gone.length ? plural(gone.length, 'profile') + ' not seen for 2+ days' : 'All profiles on ' + (LATEST ? 'v' + LATEST : 'the latest version'),
      [old.length ? 'Older: ' + old.join(', ') : '', dup.length ? 'Two copies: ' + dup.join(', ') + ' (Today shows which)' : '', gone.length ? 'Not seen: ' + gone.join(', ') : '', never.length ? 'Never connected: ' + never.join(', ') : ''].filter(Boolean).join(' · ') || plural(accts.length, 'account') + ' checking in', 'accounts');
    // auto-updater
    const up = updaters(userId); const names = Object.keys(up);
    if (!names.length) add('Auto-update', 'warn', 'Not set up on any computer', 'Download the auto-updater (System status › Auto-update) and run it once on the PC, laptop and VPS: HubAIO then updates itself.');
    else { const late = names.filter(n => hrs(up[n].at) > 30); const errs = names.filter(n => up[n].err);
      add('Auto-update', errs.length ? 'warn' : late.length ? 'warn' : 'ok', errs.length ? 'Last update failed on ' + errs.join(', ') : late.length ? 'Not heard from ' + late.join(', ') + ' for a day' : 'Running on ' + names.join(', '), names.map(n => n + ': ' + ago(up[n].at) + (up[n].updated ? ', updated ' + up[n].updated + ' folder' + (up[n].updated === 1 ? '' : 's') : '') + (up[n].err ? ', error: ' + up[n].err : '')).join(' · ')); }
    // Multilogin runner
    const st = db.prepare('SELECT runner_hash, runner_seen, discord_url, sheet_url, sheet_last_err, sheet_last_err_at, sheet_last_ok FROM settings WHERE user_id=?').get(userId) || {};
    if (st.runner_hash) add('Multilogin runner', hrs(st.runner_seen) < 0.25 ? 'ok' : hrs(st.runner_seen) < 3 ? 'warn' : 'crit', hrs(st.runner_seen) < 0.25 ? 'Running' : 'Last seen ' + ago(st.runner_seen), 'Opens your Multilogin profiles for syncs. If it stopped, restart the PC it runs on, or run Install runner.bat again (Settings › Multilogin runner).');
    // mailboxes
    try { const mbs = mail().list(userId);
      if (mbs.length) { const bad = mbs.filter(m => m.enabled && m.error); const stale = mbs.filter(m => m.enabled && !m.error && hrs(m.checkedAt) > 0.5);
        add('Mailboxes', bad.length ? 'crit' : stale.length ? 'warn' : 'ok', bad.length ? plural(bad.length, 'mailbox') + ' can\'t be read' : stale.length ? plural(stale.length, 'mailbox') + ' not checked for 30+ min' : plural(mbs.filter(m => m.enabled).length, 'mailbox') + ' reading every 5 min',
          [...bad.map(m => m.label + ': ' + m.error), ...stale.map(m => m.label + ': last checked ' + ago(m.checkedAt))].join(' · '), 'emails'); }
      else add('Mailboxes', 'info', 'None added', 'Add your inboxes to track other shops\' orders, deliveries and invoices.', 'emails'); } catch (e) { }
    // Seller API
    const c = db.prepare('SELECT last_ok, last_err, last_sync FROM sp_creds WHERE user_id=?').get(userId);
    if (!c) add('Seller API', 'info', 'Not connected', 'Connect it on Listings to see stock, sales and the Stock journey\'s last steps.', 'listings');
    else add('Seller API', c.last_err && (!c.last_ok || c.last_sync > c.last_ok) ? 'crit' : hrs(c.last_ok) < 6 ? 'ok' : 'warn', c.last_err && (!c.last_ok || c.last_sync > c.last_ok) ? 'Last sync failed' : 'Last good sync ' + ago(c.last_ok), c.last_err && (!c.last_ok || c.last_sync > c.last_ok) ? String(c.last_err).slice(0, 200) : 'Stock every 15 min, sales hourly, listings every 2 h.', 'listings');
    // the hub's own pages: anything that broke in your browser in the last day
    try { const ce = db.prepare('SELECT msg, view, at, COUNT(*) n FROM client_errors WHERE user_id=? AND at>? GROUP BY msg ORDER BY MAX(at) DESC LIMIT 5').all(userId, new Date(Date.now() - 864e5).toISOString());
      add('Hub pages', ce.length ? 'crit' : 'ok', ce.length ? plural(ce.reduce((t, x) => t + x.n, 0), 'page error') + ' in the last day' : 'No page errors in the last day', ce.length ? ce.map(x => (x.view || '?') + ': ' + String(x.msg).slice(0, 90) + (x.n > 1 ? ' (×' + x.n + ')' : '') + ' · ' + ago(x.at)).join(' · ') + '. Send this to Claude to fix.' : 'Anything that breaks on a hub page in your browser shows here.'); } catch (e) { }
    // overnight leads (GitHub) and the Keepa finder
    try { const r = db.prepare('SELECT gh_repo, gh_at, gh_error FROM deal_rules WHERE user_id=?').get(userId);
      if (r && r.gh_repo) add('Overnight leads', r.gh_error ? 'crit' : hrs(r.gh_at) > 36 ? 'warn' : 'ok', r.gh_error ? 'GitHub sync failing' : hrs(r.gh_at) > 36 ? 'No GitHub sync for ' + ago(r.gh_at) : 'GitHub synced ' + ago(r.gh_at), r.gh_error ? r.gh_error : 'Leads from the overnight runs are picked up from ' + r.gh_repo + ' every 30 min.', 'deals'); } catch (e) { }
    // auto-edits that need doing by hand before the last day to edit
    try { const today = new Date().toISOString().slice(0, 10); const bad = db.prepare("SELECT COUNT(*) n FROM sell_actions s WHERE s.user_id=? AND s.kind='sns_seller' AND s.opt='reprice' AND s.done_at IS NOT NULL AND s.status NOT IN ('done','retried','not_found','by_hand') AND s.created_at>? AND (s.lock IS NULL OR s.lock>=?) AND NOT EXISTS (SELECT 1 FROM sell_actions s2 WHERE s2.account_id=s.account_id AND s2.sid=s.sid AND s2.kind='sns_seller' AND s2.id>s.id AND (s2.status='done' OR s2.done_at IS NULL))").get(userId, new Date(Date.now() - 4 * 864e5).toISOString(), today).n;
      const waiting = db.prepare("SELECT COUNT(*) n FROM sell_actions WHERE user_id=? AND kind='sns_seller' AND done_at IS NULL AND created_at<?").get(userId, new Date(Date.now() - 2 * 3600e3).toISOString()).n;
      if (bad || waiting) add('Auto-edit', bad ? 'crit' : 'warn', bad ? plural(bad, 'subscription') + ' to edit by hand' : plural(waiting, 'seller job') + ' waiting 2+ hours', bad ? 'Price alerts › Auto-edit shows which, with a link to each.' : 'That account\'s browser profile is probably closed: open it so HubAIO can do them.', 'alerts'); } catch (e) { }
    add('Discord', st.discord_url ? 'ok' : 'warn', st.discord_url ? 'Webhook set' : 'No Discord webhook', st.discord_url ? 'Alerts, delivery codes and the weekly summary go there.' : 'Add one (menu › Discord) to get alerts, codes and the weekly summary.');
    if (st.sheet_url) add('Prep sheet', st.sheet_last_err && (!st.sheet_last_ok || st.sheet_last_err_at > st.sheet_last_ok) ? 'warn' : 'ok', st.sheet_last_err && (!st.sheet_last_ok || st.sheet_last_err_at > st.sheet_last_ok) ? 'Last send failed' : 'Connected', st.sheet_last_err && (!st.sheet_last_ok || st.sheet_last_err_at > st.sheet_last_ok) ? String(st.sheet_last_err).slice(0, 200) : st.sheet_last_ok ? 'Last sent ' + ago(st.sheet_last_ok) : '');
    else add('Prep sheet', 'info', 'Not connected', 'Connect it from the Prep run page to send orders straight to your sheet.', 'prep');
    return out;
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : (w.endsWith('x') ? 'es' : 's')); }
  function summary(userId) { const c = checks(userId); return { problems: c.filter(x => x.state === 'crit').length, warnings: c.filter(x => x.state === 'warn').length }; }

  // ---------- weekly Discord summary: Monday morning ----------
  function isoWeek(d) { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-W' + Math.ceil(((t - y) / 864e5 + 1) / 7); }
  function weekFigures(userId) {
    const from = new Date(Date.now() - 7 * 864e5); const fromDay = from.toISOString().slice(0, 10);
    const eur = (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86; const g = (v, c) => (v || 0) * (c === 'EUR' ? eur : 1);
    const amz = db.prepare("SELECT order_id, total, currency FROM purchases WHERE user_id=? AND COALESCE(cancelled,0)=0 AND COALESCE(order_date, substr(first_seen,1,10)) >= ?").all(userId, fromDay);
    const ids = new Set(amz.map(p => p.order_id)); let spend = amz.reduce((t, p) => t + g(p.total, p.currency), 0), orders = amz.length;
    let ov = null; try { ov = mail().overview(userId); } catch (e) { }
    try { for (const o of db.prepare("SELECT order_ref, total, currency, status FROM mail_orders WHERE user_id=? AND COALESCE(placed_at, updated_at) >= ? AND status NOT IN ('cancelled','refund')").all(userId, from.toISOString())) { if (o.order_ref && ids.has(o.order_ref)) continue; spend += g(o.total, o.currency); orders++; } } catch (e) { }
    const shops = ov ? ov.retailers.slice(0, 3).map(r => r.retailer + ' £' + r.thisMonth.toFixed(0)).join(', ') : '';
    const wk = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10); const today = new Date().toISOString().slice(0, 10);
    const locks = db.prepare('SELECT a.email, a.label, s.domain, s.lock_date FROM sync s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND s.lock_date >= ? AND s.lock_date <= ? AND COALESCE(s.live_subs,0) > 0 ORDER BY s.lock_date').all(userId, today, wk);
    let j = null; try { j = journey().build(userId); } catch (e) { }
    const sys = checks(userId).filter(x => x.state === 'crit' || x.state === 'warn');
    return { spend: Math.round(spend * 100) / 100, orders, shops, owed: ov ? ov.owed : { total: 0, count: 0 }, onTheWay: ov ? ov.pipeline.onTheWay + ov.pipeline.outToday : 0, locks, stuck: j ? j.items.filter(i => i.stuck.length).slice(0, 5) : [], stuckN: j ? j.totals.stuck : 0, tied: j ? j.totals.tied : 0, sys };
  }
  function weeklyMessage(f) {
    const L = [];
    L.push('**Spent last 7 days:** £' + f.spend.toFixed(2) + ' across ' + f.orders + ' order' + (f.orders === 1 ? '' : 's') + (f.shops ? '\nTop shops this month: ' + f.shops : ''));
    if (f.owed.total) L.push('**Owed back:** £' + f.owed.total.toFixed(2) + ' (' + f.owed.count + ' cancellation' + (f.owed.count === 1 ? '' : 's') + '/return' + (f.owed.count === 1 ? '' : 's') + ' not refunded yet)');
    if (f.onTheWay) L.push('**On the way:** ' + f.onTheWay + ' parcel' + (f.onTheWay === 1 ? '' : 's') + ' from other shops');
    if (f.locks.length) L.push('**S&S last days this week:**\n' + f.locks.slice(0, 8).map(l => '• ' + (l.email || l.label) + ' .' + (l.domain === 'uk' ? 'co.uk' : l.domain) + ': ' + new Date(l.lock_date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })).join('\n') + (f.locks.length > 8 ? '\n• +' + (f.locks.length - 8) + ' more' : ''));
    if (f.stuckN) L.push('**Stuck stock:** ' + f.stuckN + ' item' + (f.stuckN === 1 ? '' : 's') + (f.tied ? ' (≈ £' + f.tied.toFixed(0) + ' tied up)' : '') + '\n' + f.stuck.map(i => '• ' + (i.title || i.asin).slice(0, 50) + ': ' + i.stuck[0].text).join('\n'));
    L.push(f.sys.length ? '**Needs fixing:**\n' + f.sys.slice(0, 6).map(x => '• ' + x.area + ': ' + x.title).join('\n') : '**System:** everything working ✓');
    return { username: 'Accounts Hub', embeds: [{ title: '📊 Your week', color: 0xD2B071, description: L.join('\n\n').slice(0, 3900), footer: { text: 'Every Monday morning · full detail in hub › Business overview' } }] };
  }
  async function weeklyTick(force) { // hourly: Monday 8–11am UK time, once per week per user
    const uk = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date()); const wd = uk.find(p => p.type === 'weekday').value, hr = +uk.find(p => p.type === 'hour').value;
    if (!force && !(wd === 'Mon' && hr >= 8 && hr < 11)) return 0; const week = isoWeek(new Date()); let n = 0;
    for (const u of db.prepare("SELECT u.id, s.discord_url FROM users u JOIN settings s ON s.user_id=u.id WHERE s.discord_url IS NOT NULL AND s.discord_url <> ''").all()) {
      if (!force && metaGet('weekly_' + u.id) === week) continue;
      try { const r = await discordPost(u.discord_url, weeklyMessage(weekFigures(u.id))); if (r && r.ok) { metaSet('weekly_' + u.id, week); n++; } } catch (e) { console.error('weekly', e.message); }
    }
    return n;
  }
  async function weeklyTest(userId) { const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!s.discord_url) return { ok: false, error: 'Add a Discord webhook first' }; const r = await discordPost(s.discord_url, weeklyMessage(weekFigures(userId))); return { ok: !!(r && r.ok), error: r && r.error }; }

  return { LATEST, seenHost, checkWeb, checks, summary, updaterPing, updaters, weeklyTick, weeklyTest, weekFigures };
};
