// Discount portals: which retailers to watch, the offers HubAIO reads in the Discount profile, and what changed.
'use strict';
const crypto = require('node:crypto');

const NAMES = { currys: 'Currys', argos: 'Argos', thetoyshop: 'The Toy Shop', sharkninja: 'SharkNinja', ninjakitchen: 'Ninja', miele: 'Miele', johnlewis: 'John Lewis', boots: 'Boots', very: 'Very', ao: 'AO', superdrug: 'Superdrug', lookfantastic: 'Lookfantastic', smythstoys: 'Smyths Toys', theentertainer: 'The Entertainer', tesco: 'Tesco', asda: 'Asda', sainsburys: 'Sainsbury\'s', dunelm: 'Dunelm', richersounds: 'Richer Sounds', hughes: 'Hughes', game: 'GAME', hmv: 'HMV', notonthehighstreet: 'Not On The High Street', marksandspencer: 'M&S', matalan: 'Matalan', next: 'Next', costco: 'Costco', diy: 'B&Q', screwfix: 'Screwfix', toolstation: 'Toolstation', wickes: 'Wickes', homebase: 'Homebase', halfords: 'Halfords', petsathome: 'Pets at Home', zooplus: 'zooplus', debenhams: 'Debenhams', selfridges: 'Selfridges', jdsports: 'JD Sports', sportsdirect: 'Sports Direct', decathlon: 'Decathlon', ikea: 'IKEA', wayfair: 'Wayfair', lakeland: 'Lakeland', robertdyas: 'Robert Dyas', dyson: 'Dyson', philips: 'Philips', samsung: 'Samsung', lego: 'LEGO', hamleys: 'Hamleys', waterstones: 'Waterstones', whsmith: 'WHSmith', bmstores: 'B&M', homebargains: 'Home Bargains', theworks: 'The Works', cultbeauty: 'Cult Beauty', spacenk: 'Space NK', savers: 'Savers', ebuyer: 'Ebuyer', scan: 'Scan', laptopsdirect: 'Laptops Direct', appliancesdirect: 'Appliances Direct', hollandandbarrett: 'Holland & Barrett', myprotein: 'Myprotein', gymshark: 'Gymshark' };
const AFF = ['ued', 'url', 'u', 'murl', 'dest', 'destination', 'redirect', 'redirect_url', 'r', 'p', 'target', 'link', 'deeplink', 'to'];
function retailerOf(link) {
  let u = String(link || '').trim(); let x = null;
  for (let i = 0; i < 4; i++) {
    try { x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); } catch (e) { return null; }
    const inner = AFF.map(k => x.searchParams.get(k)).find(v => v && /^(https?:\/\/|www\.)/i.test(v)); if (!inner) break; u = inner;
  }
  if (!x || !/\.[a-z]{2,}$/i.test(x.hostname)) return null;
  const host = x.hostname.toLowerCase().replace(/^(www\d?|m|shop|store|uk|en-gb|gb)\./, '');
  const suffix = (/\.(co|org|me|ltd|plc|net|ac|gov)\.uk$|\.com\.au$|\.co\.nz$/.exec(host) || [''])[0] || host.slice(host.lastIndexOf('.'));
  const label = host.slice(0, host.length - suffix.length).split('.').pop(); if (!label) return null;
  return { domain: label + suffix, name: NAMES[label] || label.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) };
}

const PORTAL_NAMES = { blc: 'Blue Light Card', sb: 'Student Beans', paw: 'Perks at Work', coupert: 'Coupert', vc: 'VoucherCodes' };
const SEED = ['currys.co.uk', 'argos.co.uk', 'sharkninja.co.uk', 'miele.co.uk', 'thetoyshop.co.uk'];

module.exports = function makePortal({ db, now, metaGet, metaSet, discordPost }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS portal_retailers(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, domain TEXT NOT NULL, name TEXT NOT NULL, source TEXT, added_at TEXT NOT NULL, PRIMARY KEY(user_id, domain));
CREATE TABLE IF NOT EXISTS portal_offers(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, domain TEXT NOT NULL, portal TEXT NOT NULL, okey TEXT NOT NULL, title TEXT NOT NULL, type TEXT, code TEXT, partial TEXT, tags TEXT, ends TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, gone_at TEXT, UNIQUE(user_id, domain, portal, okey));
CREATE TABLE IF NOT EXISTS portal_status(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, domain TEXT NOT NULL, portal TEXT NOT NULL, status TEXT, message TEXT, checked_at TEXT NOT NULL, offers INTEGER, PRIMARY KEY(user_id, domain, portal));`);
  try { db.exec('ALTER TABLE settings ADD COLUMN portal_times TEXT'); } catch (e) { }
  // some portal cards run their text together ("Black FridayBlack Friday sale: … Expires soonGet DealSee detail…"): keep just the offer
  const tidy = t => String(t || '').split(/\s*(?:Expires soon|Expires in|Get Deal|Get Code|Show Code|See details?|Terms and conditions|Terms & conditions|Terms & Conditions)/)[0].replace(/^(.{4,40}?)(?=\1)/, '').trim() || String(t || '').trim();
  const okey = t => crypto.createHash('sha1').update(String(t).toLowerCase().replace(/[^a-z0-9£%]+/g, ' ').trim()).digest('hex').slice(0, 16);

  { // one-off: tidy titles already stored (same offer, same key, so nothing is re-sent as new)
    for (const r of db.prepare('SELECT id, user_id, domain, portal, title FROM portal_offers').all()) { const nt = tidy(r.title); if (nt === r.title) continue; const k = okey(nt);
      if (db.prepare('SELECT 1 FROM portal_offers WHERE user_id=? AND domain=? AND portal=? AND okey=? AND id<>?').get(r.user_id, r.domain, r.portal, k, r.id)) db.prepare('DELETE FROM portal_offers WHERE id=?').run(r.id);
      else db.prepare('UPDATE portal_offers SET title=?, okey=? WHERE id=?').run(nt, k, r.id); }
  }
  function retailers(userId) {
    if (!metaGet('portal_seeded_' + userId)) { const ins = db.prepare('INSERT OR IGNORE INTO portal_retailers(user_id,domain,name,source,added_at) VALUES(?,?,?,?,?)'); for (const d of SEED) ins.run(userId, d, retailerOf(d).name, 'starter', now()); metaSet('portal_seeded_' + userId, '1'); }
    return db.prepare('SELECT domain, name, source FROM portal_retailers WHERE user_id=? ORDER BY name COLLATE NOCASE').all(userId);
  }
  function addRetailer(userId, link, name, source) {
    const r = retailerOf(link); if (!r) return null;
    db.prepare('INSERT INTO portal_retailers(user_id,domain,name,source,added_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,domain) DO UPDATE SET name=CASE WHEN ? THEN excluded.name ELSE name END').run(userId, r.domain, String(name || r.name).slice(0, 60), source || 'manual', now(), name ? 1 : 0);
    return r;
  }
  function removeRetailer(userId, domain) { db.prepare('DELETE FROM portal_retailers WHERE user_id=? AND domain=?').run(userId, domain); db.prepare('DELETE FROM portal_offers WHERE user_id=? AND domain=?').run(userId, domain); db.prepare('DELETE FROM portal_status WHERE user_id=? AND domain=?').run(userId, domain); }

  // when the Discount profile should run: at your set times (default 07:00 and 15:00 UK), or straight away after "Check now"
  const timesOf = userId => { try { const t = JSON.parse((db.prepare('SELECT portal_times FROM settings WHERE user_id=?').get(userId) || {}).portal_times || 'null'); if (Array.isArray(t) && t.length) return t; } catch (e) { } return ['07:00', '15:00']; };
  const uk = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); return { day: p.year + '-' + p.month + '-' + p.day, hm: p.hour + ':' + p.minute }; };
  function due(userId) {
    const last = metaGet('portal_started_' + userId) || ''; const req = metaGet('portal_req_' + userId) || '';
    if (req && req > last) return 'requested from the hub';
    const { day, hm } = uk(); const slot = timesOf(userId).filter(t => t <= hm).pop();
    if (!slot) return null; const mark = day + ' ' + slot;
    if ((metaGet('portal_slot_' + userId) || '') >= mark) return null;
    return 'scheduled ' + slot;
  }
  // "Check now" on past leads: a quick run that only re-checks those leads (no portal pages, no deal pages)
  function leadsNow(userId, ids) { metaSet('oa_req_' + userId, JSON.stringify({ at: now(), ids: Array.isArray(ids) && ids.length ? ids.slice(0, 200) : 'all' })); }
  function leadsReq(userId) { try { return JSON.parse(metaGet('oa_req_' + userId) || 'null'); } catch (e) { return null; } }
  function leadsOnly(userId) { const a = metaGet('portal_leadsonly_' + userId) || ''; if (!a) return null; if (Date.now() - new Date(a).getTime() > 15 * 60e3) { metaSet('portal_leadsonly_' + userId, ''); return null; } const q = leadsReq(userId); return q && q.at === a ? q : { at: a, ids: 'all' }; }
  function pending(userId, version) { // HubAIO in the Discount profile checking in
    metaSet('portal_seen_' + userId, now()); metaSet('portal_ver_' + userId, String(version || ''));
    { const q = leadsReq(userId); const run0 = metaGet('portal_started_' + userId); const fullBusy = run0 && !metaGet('portal_done_' + userId + '_' + run0) && Date.now() - new Date(run0).getTime() < 40 * 60e3;
      if (q && q.at > (metaGet('oa_started_' + userId) || '') && !fullBusy && !leadsOnly(userId)) { metaSet('oa_started_' + userId, q.at); metaSet('portal_leadsonly_' + userId, q.at); return { id: 'portal', mode: 'portal', reason: 'past leads check now' }; } }
    if (leadsOnly(userId)) return null; // the quick leads check is still going
    const why = due(userId); if (!why) return null;
    const running = metaGet('portal_started_' + userId); if (running && !metaGet('portal_done_' + userId + '_' + running) && Date.now() - new Date(running).getTime() < 40 * 60e3) return null; // a run is still going
    const t = now(); metaSet('portal_started_' + userId, t); const { day, hm } = uk(); const slot = timesOf(userId).filter(x => x <= hm).pop(); if (slot) metaSet('portal_slot_' + userId, day + ' ' + slot);
    return { id: 'portal', mode: 'portal', reason: why };
  }
  function done(userId, result) { if (leadsOnly(userId)) { metaSet('portal_leadsonly_' + userId, ''); metaSet('oa_last_' + userId, JSON.stringify({ at: now(), result: String(result || '').slice(0, 200) })); return; } const s = metaGet('portal_started_' + userId); if (s) metaSet('portal_done_' + userId + '_' + s, '1'); metaSet('portal_last_' + userId, JSON.stringify({ at: now(), result: String(result || '').slice(0, 200) })); }
  // The Multilogin runner opens the Discount profile when a check is due, so it needn't stay open
  function mlxOf(userId, profiles) {
    const s = metaGet('portal_mlx_' + userId); if (s === 'none') return null;
    if (s) { try { return JSON.parse(s); } catch (e) {} }
    return (profiles || []).find(p => /discount/i.test(p.name || '')) || null; // a profile called "Discount profile" links itself
  }
  function setMlx(userId, pr) { metaSet('portal_mlx_' + userId, pr ? JSON.stringify(pr) : 'none'); }
  const isRunning = userId => { const s = metaGet('portal_started_' + userId); return !!(s && !metaGet('portal_done_' + userId + '_' + s) && Date.now() - new Date(s).getTime() < 40 * 60e3); };
  function runnerEntry(userId, profiles) {
    const mlx = mlxOf(userId, profiles); if (!mlx) return null; const why = due(userId);
    return { id: 'portal', label: 'Discount profile', email: '', mlx, extSeen: metaGet('portal_seen_' + userId) || null, request: why && !isRunning(userId) ? { id: 'portal', mode: 'portal', reason: why, createdAt: now() } : null };
  }
  function runnerReq(userId) { // the runner following a Discount profile run it opened
    if (due(userId) && !isRunning(userId)) return { id: 'portal', mode: 'portal', pickedAt: null, doneAt: null };
    const s = metaGet('portal_started_' + userId); let last = {}; try { last = JSON.parse(metaGet('portal_last_' + userId) || '{}'); } catch (e) {}
    const fin = s && metaGet('portal_done_' + userId + '_' + s);
    return { id: 'portal', mode: 'portal', pickedAt: s || null, doneAt: fin ? (last.at || now()) : null, result: fin ? last.result || 'done' : null };
  }
  function config(userId) { return { portal: true, account: { label: 'Discount profile', email: '', domains: [] }, retailers: retailers(userId), portals: Object.keys(PORTAL_NAMES) }; }

  // one portal x one retailer, as read by HubAIO
  async function results(userId, b) {
    const portal = PORTAL_NAMES[b.portal] ? b.portal : null; const domain = String(b.domain || '').toLowerCase().slice(0, 80);
    if (!portal || !db.prepare('SELECT 1 FROM portal_retailers WHERE user_id=? AND domain=?').get(userId, domain)) return { ok: false, error: 'Unknown portal or retailer' };
    const status = ['ok', 'signed_out', 'not_listed', 'error', 'captcha'].includes(b.status) ? b.status : 'error';
    const before = db.prepare('SELECT 1 FROM portal_status WHERE user_id=? AND domain=? AND portal=? AND status=\'ok\'').get(userId, domain, portal); // first good read sets the baseline: no alert flood
    const t = now(); const fresh = [];
    if (status === 'ok') {
      const list = (Array.isArray(b.offers) ? b.offers : []).slice(0, 80).map(o => ({ title: tidy(o.title).slice(0, 200), type: String(o.type || '').slice(0, 10), code: /^[A-Z0-9-]{3,20}$/i.test(o.code || '') ? o.code : null, partial: /^[A-Z0-9]{2,8}$/i.test(o.partial || '') ? o.partial : null, tags: (Array.isArray(o.tags) ? o.tags : []).map(x => String(x).slice(0, 24)).slice(0, 5), ends: /^\d{4}-\d{2}-\d{2}$/.test(o.ends || '') ? o.ends : null })).filter(o => o.title.length > 3);
      const keys = new Set();
      for (const o of list) {
        const k = okey(o.title); if (keys.has(k)) continue; keys.add(k);
        const ex = db.prepare('SELECT * FROM portal_offers WHERE user_id=? AND domain=? AND portal=? AND okey=?').get(userId, domain, portal, k);
        if (!ex) { db.prepare('INSERT INTO portal_offers(user_id,domain,portal,okey,title,type,code,partial,tags,ends,first_seen,last_seen) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(userId, domain, portal, k, o.title, o.type, o.code, o.partial, JSON.stringify(o.tags), o.ends, t, t); if (before) fresh.push(o); }
        else { db.prepare('UPDATE portal_offers SET title=?, type=?, code=COALESCE(?,code), partial=COALESCE(?,partial), tags=?, ends=?, last_seen=?, gone_at=NULL WHERE id=?').run(o.title, o.type, o.code, o.partial, JSON.stringify(o.tags), o.ends, t, ex.id); if (ex.gone_at && before) fresh.push(o); }
      }
      const gone = db.prepare('SELECT id, okey FROM portal_offers WHERE user_id=? AND domain=? AND portal=? AND gone_at IS NULL').all(userId, domain, portal).filter(r => !keys.has(r.okey));
      for (const g of gone) db.prepare('UPDATE portal_offers SET gone_at=? WHERE id=?').run(t, g.id);
      db.prepare('DELETE FROM portal_offers WHERE user_id=? AND gone_at IS NOT NULL AND gone_at < ?').run(userId, new Date(Date.now() - 30 * 864e5).toISOString());
    }
    db.prepare('INSERT INTO portal_status(user_id,domain,portal,status,message,checked_at,offers) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,domain,portal) DO UPDATE SET status=excluded.status, message=excluded.message, checked_at=excluded.checked_at, offers=CASE WHEN excluded.status=\'ok\' THEN excluded.offers ELSE offers END')
      .run(userId, domain, portal, status, String(b.message || '').slice(0, 200), t, status === 'ok' ? (b.offers || []).length : null);
    if (fresh.length) notify(userId, domain, portal, fresh).catch(e => console.error('portal discord', e.message));
    if (status === 'signed_out') signedOutAlert(userId, portal).catch(() => { });
    if (status === 'captcha') captchaAlert(userId, portal).catch(() => { });
    return { ok: true, fresh: fresh.length };
  }
  const name = (userId, domain) => (db.prepare('SELECT name FROM portal_retailers WHERE user_id=? AND domain=?').get(userId, domain) || {}).name || domain;
  async function notify(userId, domain, portal, list) {
    const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!s.discord_url) return;
    const lines = list.slice(0, 10).map(o => '• **' + o.title + '**' + (o.code ? ' · `' + o.code + '`' : o.partial ? ' · code ends …' + o.partial : '') + (o.ends ? ' · ends ' + o.ends.slice(8) + '/' + o.ends.slice(5, 7) : ''));
    const r = await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🏷️ NEW OFFER · ' + name(userId, domain) + ' · ' + PORTAL_NAMES[portal], description: lines.join('\n') + (list.length > 10 ? '\n…and ' + (list.length - 10) + ' more in the hub' : '') + '\n\nOA › Portal offers', color: 0x62C99C }] });
    if (r.ok) for (const o of list) if (o.code) await discordPost(s.discord_url, { username: 'Accounts Hub', content: o.code });
  }
  async function captchaAlert(userId, portal) { // a portal showed a robot check: once every 6 hours per portal at most
    const k = 'portal_cap_' + userId + '_' + portal; const last = +(metaGet(k) || 0); if (Date.now() - last < 6 * 3600e3) return; metaSet(k, String(Date.now()));
    const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!s.discord_url) return;
    await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🧩 ' + PORTAL_NAMES[portal] + ': robot check', description: PORTAL_NAMES[portal] + ' is asking the Discount profile to prove it\'s a person. Open Chrome on the VPS, go to ' + PORTAL_NAMES[portal] + ' and complete the check yourself. Its offers are skipped until then (the other portals carry on).', color: 0xE8B65A }] });
  }
  async function signedOutAlert(userId, portal) {
    const k = 'portal_out_' + userId + '_' + portal + '_' + new Date().toISOString().slice(0, 10); if (metaGet(k)) return; metaSet(k, '1');
    const s = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!s.discord_url) return;
    await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🔴 ' + PORTAL_NAMES[portal] + ' signed out', description: 'Open the Discount profile on the VPS and sign in to ' + PORTAL_NAMES[portal] + ' again. Its offers are skipped until then.', color: 0xF27D6D }] });
  }

  function view(userId) {
    const rs = retailers(userId);
    const offers = db.prepare('SELECT * FROM portal_offers WHERE user_id=? ORDER BY gone_at IS NOT NULL, first_seen DESC').all(userId);
    const status = db.prepare('SELECT * FROM portal_status WHERE user_id=?').all(userId);
    let last = null; try { last = JSON.parse(metaGet('portal_last_' + userId) || 'null'); } catch (e) { }
    return {
      seen: metaGet('portal_seen_' + userId) || null, version: metaGet('portal_ver_' + userId) || null, last, started: metaGet('portal_started_' + userId) || null, times: timesOf(userId), portals: PORTAL_NAMES,
      retailers: rs.map(r => ({ ...r, offers: offers.filter(o => o.domain === r.domain).map(o => ({ id: o.id, portal: o.portal, title: o.title, type: o.type, code: o.code, partial: o.partial, tags: JSON.parse(o.tags || '[]'), ends: o.ends, firstSeen: o.first_seen, gone: o.gone_at })), status: Object.fromEntries(status.filter(s => s.domain === r.domain).map(s => [s.portal, { status: s.status, message: s.message, at: s.checked_at, offers: s.offers }])) }))
    };
  }
  function checkNow(userId) { metaSet('portal_req_' + userId, now()); }
  function setTimes(userId, times) { const t = [...new Set((Array.isArray(times) ? times : String(times || '').split(/[\s,;]+/)).map(x => String(x).trim()).filter(x => /^([01]?\d|2[0-3]):[0-5]\d$/.test(x)).map(x => x.padStart(5, '0')))].sort().slice(0, 8); db.prepare('UPDATE settings SET portal_times=? WHERE user_id=?').run(JSON.stringify(t.length ? t : ['07:00', '15:00']), userId); }
  return { leadsNow, leadsReq, leadsOnly, mlxOf, setMlx, runnerEntry, runnerReq, retailerOf, retailers, addRetailer, removeRetailer, pending, done, config, results, view, checkNow, setTimes, PORTAL_NAMES };
};
