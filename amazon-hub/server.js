// Amazon Accounts Hub — multi-user server. Zero npm dependencies (Node 22.13+ with built-in SQLite).
'use strict';
process.removeAllListeners('warning'); // hide the node:sqlite experimental notice
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dnsP = require('node:dns').promises;
// where a HubAIO copy checks in from: this server itself (the VPS) or somewhere else. The address is kept so two copies can be told apart.
let selfIps = { at: 0, set: new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']) };
try { for (const l of Object.values(require('node:os').networkInterfaces())) for (const x of l || []) selfIps.set.add(x.address); } catch (e) { } // the VPS's own addresses
async function refreshSelf(host) { if (Date.now() - selfIps.at < 600e3 || !host) return; selfIps.at = Date.now(); try { for (const r of await dnsP.lookup(host, { all: true })) selfIps.set.add(r.address); } catch (e) { } }
const msRedirect = req => (req.headers['x-forwarded-proto'] ? (String(req.headers['x-forwarded-proto']).split(',')[0].trim() === 'http' ? 'http' : 'https') : (CFG.secureCookies ? 'https' : 'http')) + '://' + (req.headers['x-forwarded-host'] || req.headers.host) + '/api/mail/ms/callback'; // Microsoft sends you back here
const whereOf = ip => !ip ? '' : selfIps.set.has(ip) ? 'vps' : 'away';
const { DatabaseSync } = require('node:sqlite');
const COG = require('./cog.js');
let PORTAL = null; const portal = () => PORTAL || (PORTAL = require('./portal.js')({ db, now, metaGet, metaSet, discordPost }));
setInterval(() => { try { if (DEALS || db.prepare("SELECT 1 FROM sqlite_master WHERE name='deal_discord'").get()) deals().discordTick(); } catch (e) { } }, 60e3);
setInterval(() => { try { if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='deal_finder'").get()) deals().finderTick().catch(e => console.error('keepa finder', e.message)); } catch (e) { } }, 30 * 60e3); // Keepa finder: checks every 30 min whether its nightly batch is due
setInterval(() => { try { if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='deal_rules'").get()) deals().reviewTick().catch(e => console.error('deal review', e.message)); } catch (e) { } }, 10 * 60e3); // Keepa catch-up + Claude second look on held deals
setInterval(() => { try { if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='deal_rules'").get()) deals().ghTick().catch(e => console.error('github leads', e.message)); } catch (e) { } }, 30 * 60e3); // overnight leads from your GitHub repo // your monitor channels, read once a minute
let SECU_ = null; const SECU = () => SECU_ || (SECU_ = require('./secure.js')({ dataDir: CFG.dataDir })); // encrypted keys, safe outbound addresses, backup encryption
let RB_ = null; const rb = () => RB_ || (sp(), RB_ = require('./reimb.js')({ db, now, discordPost, report: (u, t, m, x) => sp().report(u, t, m, x), cogMap: COG.cogMap, eurOf, ukId: sp().MKT.uk.id })); // Reimbursements
let SW_ = null; const sw = () => SW_ || (sp(), SW_ = require('./stockwatch.js')({ db, now, discordPost, buyBox: (u, m, a) => sp().buyBox(u, m, a), cogOf: u => COG.cogMap(db, u, eurOf(u)) })); // Shipments tab + stock alerts (from the SP-API sync)
setInterval(() => { if (SW_ || db.prepare('SELECT 1 FROM sqlite_master WHERE name=\'sp_creds\'').get()) sw().tick().catch(e => console.error('stockwatch', e.message)); }, 10 * 60e3).unref();
setInterval(async () => { try { if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='sp_creds'").get()) return; // Reimbursements: Amazon's reports once a day, a Discord summary once a week
  for (const r of db.prepare("SELECT c.user_id, s.discord_url FROM sp_creds c LEFT JOIN settings s ON s.user_id=c.user_id WHERE c.refresh_enc IS NOT NULL").all()) { await rb().sync(r.user_id).catch(e => console.error('reimb', e.message)); await rb().weekly(r.user_id, r.discord_url).catch(() => {}); }
} catch (e) { } }, 60 * 60e3).unref();
setInterval(async () => { try { if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='mon_items'").get()) return; for (const r of db.prepare('SELECT DISTINCT user_id FROM mon_items WHERE in_file=1').all()) await mon().gatePass(r.user_id).catch(e => console.error('monitors gating', e.message)); } catch (e) { } }, 10 * 60e3).unref(); // gated check for Monitors items, 20 ASINs a pass
let TRK_ = null; const tracking = () => TRK_ || (sell(), TRK_ = require('./tracking.js')({ db, now })); /* sell() first: it owns the sell_actions table */ // Tracking tab: parcels per order, read by HubAIO through the sell_actions queue
let DEALS = null; const deals = () => DEALS || (DEALS = require('./deals.js')({ db, now, sp, discordPost, secure: SECU(), onWatchlist: (u, j) => mon().importFile(u, j), onNearMiss: (u, n) => mon().addNear(u, n) }));
let OA = null; const oa = () => OA || (OA = require('./oa.js')({ db, now, metaGet, metaSet, discordPost, retailerOf: u => portal().retailerOf(u) }));
let INV = null; const inv = () => INV || (INV = require('./invoices.js')({ db, now, discordPost, dataDir: CFG.dataDir }));
let PREP = null; const prep = () => PREP || (PREP = require('./prep.js')({ db, now, sp, shortN, cogQueue }));
let SELL = null; const sell = () => SELL || (SELL = require('./sell.js')({ db, now, discordPost, shortN, cogQueue, autoDone: (uid, id) => feed().done(uid, id) }));
let SP = null; const sp = () => { if (!SP) { SP = require('./spapi.js')({ db, now, dataDir: CFG.dataDir, discordPost, cogMap: COG.cogMap, eurOf, endpoints: CFG.spEndpoints || {} }); SP.setOnInbound(uid => ship().link(uid)); } return SP; };
let SHIP = null; const ship = () => SHIP || (SHIP = require('./shiplink.js')({ db, now })); // Prep runs <-> FBA shipments, for STK
let MAIL = null; const mail = () => MAIL || (MAIL = require('./mail.js')({ db, now, dataDir: CFG.dataDir, discordPost, retailerOf: u => portal().retailerOf(u), metaGet, metaSet }));
let JOURNEY = null; const journey = () => JOURNEY || (JOURNEY = require('./journey.js')({ db, sp }));
let STATUS = null; const status = () => STATUS || (STATUS = require('./status.js')({ db, now, metaGet, metaSet, discordPost, mail, journey, publicDir: path.join(__dirname, 'public') }));
// the auto-updater on each computer checks in with a per-user key that's baked into the installer you download
const updKey = userId => { let k = metaGet('updkey_' + userId); if (!k) { k = crypto.randomBytes(18).toString('base64url'); metaSet('updkey_' + userId, k); metaSet('updkey:' + k, String(userId)); } return k; };
let FEED = null; const feed = () => FEED || (FEED = require('./feed.js')({ db, now, metaGet, metaSet, discordPost, shortN }));

const ROOT = __dirname;
const CFG = Object.assign({ port: 3080, host: '127.0.0.1', dataDir: path.join(ROOT, 'data'), secureCookies: true, backupsKeep: 14 },
  fs.existsSync(path.join(ROOT, 'config.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8').replace(/^\uFEFF/, '')) : {});
fs.mkdirSync(CFG.dataDir, { recursive: true });
const DB_FILE = path.join(CFG.dataDir, 'hub.db');
const db = new DatabaseSync(DB_FILE);
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE NOT NULL, pass TEXT NOT NULL, is_admin INTEGER DEFAULT 0, sync_token_hash TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, note TEXT, used_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, label TEXT NOT NULL, domains TEXT NOT NULL, email TEXT, card_brand TEXT, card_last4 TEXT, profile TEXT, notes TEXT, sort INTEGER DEFAULT 999, lock_override TEXT DEFAULT '{}', updated_at TEXT);
CREATE TABLE IF NOT EXISTS sync(account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, live_subs INTEGER, lock_date TEXT, next_delivery TEXT, currency TEXT, spend TEXT DEFAULT '{}', account_name TEXT, synced_at TEXT, PRIMARY KEY(account_id, domain));
CREATE TABLE IF NOT EXISTS settings(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, eur_gbp REAL DEFAULT 0.86, warn_days INTEGER DEFAULT 3, stale_days INTEGER DEFAULT 7);
CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domain TEXT NOT NULL, order_id TEXT NOT NULL, order_date TEXT, total REAL, currency TEXT, card_brand TEXT, card_last4 TEXT, items TEXT DEFAULT '[]', delivery TEXT, status TEXT DEFAULT 'todo', status_at TEXT, first_seen TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(account_id, domain, order_id));
CREATE INDEX IF NOT EXISTS purchases_user_date ON purchases(user_id, order_date);
CREATE TABLE IF NOT EXISTS discord_sent(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, skey TEXT NOT NULL, sent_at TEXT NOT NULL, PRIMARY KEY(user_id, skey));
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS cog_pending(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, sku TEXT NOT NULL, reason TEXT, added_at TEXT NOT NULL, notified_at TEXT, uploaded_at TEXT, PRIMARY KEY(user_id, sku));
CREATE TABLE IF NOT EXISTS sync_tokens(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, hash TEXT UNIQUE NOT NULL, account_id TEXT, created_at TEXT NOT NULL, last_used TEXT);
CREATE TABLE IF NOT EXISTS alert_acks(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, akey TEXT NOT NULL, acked_at TEXT NOT NULL, PRIMARY KEY(user_id, akey));
CREATE TABLE IF NOT EXISTS runner_keys(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sync_requests(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, domains TEXT, created_at TEXT NOT NULL, picked_at TEXT, done_at TEXT, result TEXT);
`);
try { db.exec('ALTER TABLE settings ADD COLUMN nav_pins TEXT'); } catch (e) { /* already there */ }
try { db.exec('ALTER TABLE settings ADD COLUMN cog_match INTEGER DEFAULT 1'); } catch (e) { /* already there */ }
const cogMatch = uid => { const r = db.prepare('SELECT cog_match FROM settings WHERE user_id=?').get(uid); return !r || r.cog_match == null ? true : !!r.cog_match; };
db.exec('CREATE TABLE IF NOT EXISTS cog_runs(user_id INTEGER NOT NULL, sku TEXT NOT NULL, run_at TEXT NOT NULL, asin TEXT, qty INTEGER, cost REAL, day TEXT, title TEXT, PRIMARY KEY(user_id, sku, run_at))'); // every Prep run finalise, per SKU: the same SKU can come round again in later runs
for (const sql of ['ALTER TABLE cog_pending ADD COLUMN asin TEXT', 'ALTER TABLE cog_pending ADD COLUMN qty INTEGER', 'ALTER TABLE cog_pending ADD COLUMN cost REAL', 'ALTER TABLE cog_pending ADD COLUMN day TEXT', 'ALTER TABLE cog_pending ADD COLUMN title TEXT']) { try { db.exec(sql); } catch (e) { /* already there */ } }
for (const sql of ['ALTER TABLE sync ADD COLUMN signed_in_email TEXT', 'ALTER TABLE sync ADD COLUMN orders_synced_at TEXT', 'ALTER TABLE sync ADD COLUMN subs_synced_at TEXT', 'ALTER TABLE sync ADD COLUMN status TEXT', 'ALTER TABLE sync ADD COLUMN status_msg TEXT', 'ALTER TABLE sync ADD COLUMN status_at TEXT', 'ALTER TABLE settings ADD COLUMN sheet_layout TEXT', 'ALTER TABLE settings ADD COLUMN sheet_url TEXT', 'ALTER TABLE settings ADD COLUMN sheet_tab TEXT', 'ALTER TABLE settings ADD COLUMN sheet_secret TEXT', 'ALTER TABLE purchases ADD COLUMN cancelled INTEGER DEFAULT 0', 'ALTER TABLE purchases ADD COLUMN cancelled_at TEXT', 'ALTER TABLE purchases ADD COLUMN kind TEXT', 'ALTER TABLE purchases ADD COLUMN addr_full TEXT', 'ALTER TABLE sync_requests ADD COLUMN mode TEXT', 'ALTER TABLE settings ADD COLUMN runner_hash TEXT', 'ALTER TABLE settings ADD COLUMN runner_seen TEXT', 'ALTER TABLE settings ADD COLUMN runner_note TEXT', 'ALTER TABLE settings ADD COLUMN runner_profiles TEXT', 'ALTER TABLE accounts ADD COLUMN mlx_profile TEXT', 'ALTER TABLE settings ADD COLUMN otp_min REAL', 'ALTER TABLE sync_requests ADD COLUMN progress TEXT', 'ALTER TABLE sync_requests ADD COLUMN stop INTEGER', 'ALTER TABLE purchases ADD COLUMN delivered_by TEXT', 'ALTER TABLE sync_requests ADD COLUMN open_url TEXT', 'ALTER TABLE sync_requests ADD COLUMN click_ip TEXT', 'ALTER TABLE sync_requests ADD COLUMN picked_ip TEXT', 'ALTER TABLE sync_requests ADD COLUMN runner_host TEXT', 'ALTER TABLE sync_requests ADD COLUMN runner_state TEXT', 'ALTER TABLE purchases ADD COLUMN delivery_date TEXT', 'ALTER TABLE settings ADD COLUMN sheet_tab_sns TEXT', 'ALTER TABLE purchases ADD COLUMN addr_name TEXT', 'ALTER TABLE purchases ADD COLUMN addr_line1 TEXT', 'ALTER TABLE purchases ADD COLUMN addr_postcode TEXT', 'ALTER TABLE settings ADD COLUMN discord_url TEXT', 'ALTER TABLE settings ADD COLUMN discord_red INTEGER DEFAULT 1', 'ALTER TABLE settings ADD COLUMN discord_summary INTEGER DEFAULT 1', 'ALTER TABLE settings ADD COLUMN discord_hour INTEGER DEFAULT 8', 'ALTER TABLE settings ADD COLUMN discord_last_summary TEXT', 'ALTER TABLE purchases ADD COLUMN otp TEXT', 'ALTER TABLE purchases ADD COLUMN otp_at TEXT', 'ALTER TABLE purchases ADD COLUMN delivered INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN discord_otp INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN flag_over REAL DEFAULT 200', 'ALTER TABLE accounts ADD COLUMN ext_seen TEXT', 'ALTER TABLE accounts ADD COLUMN ext_version TEXT', 'ALTER TABLE accounts ADD COLUMN ext_busy INTEGER DEFAULT 0', 'ALTER TABLE accounts ADD COLUMN ext_installs TEXT', 'ALTER TABLE sync ADD COLUMN install_id TEXT', 'ALTER TABLE purchases ADD COLUMN promo REAL', 'ALTER TABLE purchases ADD COLUMN voucher REAL', 'ALTER TABLE sync ADD COLUMN captured_at TEXT', 'ALTER TABLE sync ADD COLUMN payment_hold TEXT', 'ALTER TABLE purchases ADD COLUMN shipping REAL', 'ALTER TABLE purchases ADD COLUMN returned INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN flag_full_min REAL DEFAULT 10', 'ALTER TABLE settings ADD COLUMN sheet_last_ok TEXT', 'ALTER TABLE settings ADD COLUMN sheet_last_err TEXT', 'ALTER TABLE settings ADD COLUMN sheet_last_err_at TEXT', 'ALTER TABLE purchases ADD COLUMN pay_issue TEXT', 'ALTER TABLE settings ADD COLUMN otp_auto TEXT', 'ALTER TABLE sync ADD COLUMN ban_kind TEXT', 'ALTER TABLE sync ADD COLUMN ban_text TEXT', 'ALTER TABLE sync ADD COLUMN ban_at TEXT', 'ALTER TABLE settings ADD COLUMN codes_off INTEGER DEFAULT 0']) { try { db.exec(sql); } catch (e) { /* already there */ } }

const DOMAINS = { uk: 'GBP', de: 'EUR', fr: 'EUR', it: 'EUR', es: 'EUR' };
const now = () => new Date().toISOString();
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const rand = (n = 24) => crypto.randomBytes(n).toString('base64url');

// ---------- passwords (scrypt) ----------
// ---------- two-step sign-in (authenticator app codes, RFC 6238: 6 digits, 30 seconds) ----------
for (const q of ['ALTER TABLE users ADD COLUMN totp_secret TEXT', 'ALTER TABLE users ADD COLUMN totp_pending TEXT', 'ALTER TABLE users ADD COLUMN totp_recovery TEXT', 'ALTER TABLE users ADD COLUMN totp_last INTEGER']) { try { db.exec(q); } catch (e) { } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32enc = buf => { let bits = 0, val = 0, out = ''; for (const x of buf) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(val << (5 - bits)) & 31]; return out; };
const b32dec = str => { let bits = 0, val = 0; const out = []; for (const ch of String(str).replace(/[^A-Z2-7]/gi, '').toUpperCase()) { val = (val << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };
function totpAt(secret, step) { const k = b32dec(secret); const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step)); const h = crypto.createHmac('sha1', k).update(msg).digest(); const o = h[h.length - 1] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0'); }
function totpCheck(secret, code, lastStep) { code = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(code) || !secret) return null; const now0 = Math.floor(Date.now() / 30000);
  for (const d of [0, -1, 1]) { const st = now0 + d; if (lastStep && st <= lastStep) continue; if (crypto.timingSafeEqual(Buffer.from(totpAt(secret, st)), Buffer.from(code))) return st; } return null; } // each code works once
function hashPass(pw) { const salt = crypto.randomBytes(16); const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }); return 's1$' + salt.toString('hex') + '$' + h.toString('hex'); }
function checkPass(pw, stored) {
  const [v, s, h] = String(stored).split('$'); if (v !== 's1') return false;
  const got = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(h, 'hex'); return got.length === want.length && crypto.timingSafeEqual(got, want);
}
const DUMMY = hashPass(rand());
const validUser = u => /^[A-Za-z0-9._-]{3,32}$/.test(u || '');
const validPass = p => typeof p === 'string' && p.length >= 10 && p.length <= 200;

// ---------- rate limiting ----------
const hits = new Map();
function limited(key, max, windowMs) { // counts this attempt and says whether the limit is passed
  const t = Date.now(); const arr = (hits.get(key) || []).filter(x => t - x < windowMs); arr.push(t); hits.set(key, arr); return arr.length > max;
}
function overLimit(key, max, windowMs) { const t = Date.now(); return (hits.get(key) || []).filter(x => t - x < windowMs).length >= max; } // check only
function noteFail(key) { const a = hits.get(key) || []; a.push(Date.now()); hits.set(key, a); }
setInterval(() => { const t = Date.now(); for (const [k, a] of hits) if (!a.some(x => t - x < 3600e3)) hits.delete(k); }, 600e3).unref();

// ---------- sign-in alerts: every new sign-in (and a lock-out) is posted to your main Discord channel ----------
function signInAlert(u, req, title) {
  try { const owner = u.owner_id || u.id; const st = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(owner) || {}; if (!st.discord_url) return;
    const ua = String(req.headers['user-agent'] || ''); const dev = (/Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Linux/.test(ua) ? 'Linux' : 'unknown device') + ' · ' + (/Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'browser');
    discordPost(st.discord_url, { username: 'Accounts Hub', embeds: [{ title: title + ' · ' + u.username + (u.owner_id ? ' (VA)' : ''), description: 'From ' + clientIp(req) + ' · ' + dev + '\nNot you? Change your password and use **Sign out everywhere** in the hub.', color: /⚠️/.test(title) ? 0xF27D6D : 0x8A94A6, timestamp: new Date().toISOString() }] }).catch(() => { });
  } catch (e) { }
}
// ---------- sessions ----------
const SESSION_DAYS = 14; const IDLE_MS = 3 * 864e5; // a session lasts 14 days at most, and ends after 3 days without use
try { db.exec('ALTER TABLE sessions ADD COLUMN last_seen INTEGER'); } catch (e) { } try { db.exec('ALTER TABLE sessions ADD COLUMN ip TEXT'); db.exec('ALTER TABLE sessions ADD COLUMN ua TEXT'); db.exec('ALTER TABLE sessions ADD COLUMN created INTEGER'); } catch (e) { }
db.prepare('UPDATE sessions SET expires_at=? WHERE expires_at>?').run(Date.now() + SESSION_DAYS * 864e5, Date.now() + SESSION_DAYS * 864e5); // older 30-day sessions shortened
function newSession(userId, req) {
  const tok = rand(32); db.prepare('INSERT INTO sessions(token_hash, user_id, expires_at, last_seen, ip, ua, created) VALUES(?,?,?,?,?,?,?)').run(sha(tok), userId, Date.now() + SESSION_DAYS * 864e5, Date.now(), req ? clientIp(req) : null, req ? String(req.headers['user-agent'] || '').slice(0, 200) : null, Date.now()); return tok;
}
function cookie(res, tok, maxAge) {
  res.setHeader('Set-Cookie', `hub_s=${tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${CFG.secureCookies ? '; Secure' : ''}`);
}
// orders you've said don't get a delivery code (so "arriving today, no code found" leaves them alone), and errors from the hub's own pages
for (const q of ['ALTER TABLE purchases ADD COLUMN no_code INTEGER DEFAULT 0', 'CREATE TABLE IF NOT EXISTS client_errors(id INTEGER PRIMARY KEY, user_id INTEGER, at TEXT NOT NULL, msg TEXT, src TEXT, view TEXT, ver TEXT)']) { try { db.exec(q); } catch (e) { } }
// VA logins: a user with owner_id works on the owner's data, but only on the pages a VA is allowed (see VA_OK)
for (const q of ['ALTER TABLE users ADD COLUMN owner_id INTEGER', 'ALTER TABLE deal_items ADD COLUMN marked_by TEXT', 'ALTER TABLE users ADD COLUMN va_role TEXT', 'ALTER TABLE users ADD COLUMN disabled INTEGER DEFAULT 0']) { try { db.exec(q); } catch (e) { } }
function sessionUser(req) {
  const m = /(?:^|;\s*)hub_s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || ''); if (!m) return null;
  const th = sha(m[1]); const row = db.prepare('SELECT u.id, u.username, u.is_admin, u.owner_id, u.va_role, u.disabled, u.totp_secret IS NOT NULL AS has2fa, s.expires_at, s.last_seen FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?').get(th);
  if (!row || row.expires_at < Date.now() || row.disabled) return null; // a switched-off login is signed out everywhere
  if (row.last_seen && Date.now() - row.last_seen > IDLE_MS) { db.prepare('DELETE FROM sessions WHERE token_hash=?').run(th); return null; } // unused for 3 days: signed out
  if (!row.last_seen || Date.now() - row.last_seen > 600e3) db.prepare('UPDATE sessions SET last_seen=? WHERE token_hash=?').run(Date.now(), th);
  if (row.owner_id) { const o = db.prepare('SELECT id, username FROM users WHERE id=?').get(row.owner_id); if (!o) return null; return { id: o.id, username: o.username, is_admin: 0, va: true, vaRole: row.va_role === 'monitors' ? 'monitors' : row.va_role === 'both' ? 'both' : 'deals', vaId: row.id, vaName: row.username, expires_at: row.expires_at }; }
  return row;
}
// what a VA login can do: review Deals found (mark right/wrong/not for me, put a wrong one back). Nothing else: no settings, keys, accounts, orders or money pages
const VA_OK = new Set(['GET /api/me', 'GET /api/deals', 'POST /api/deals/mark', 'POST /api/deals/unwrong', 'POST /api/deals/approve']);
// a "Monitors" VA login: the Monitors page and nothing else (API and pages). Everything not on these two lists is refused for that login
const VA_MON_API = new Set(['GET /api/me', 'GET /api/monitors', 'POST /api/monitors/mark', 'POST /api/monitors/connect']);
const VA_MON_PAGES = new Set(['/monitors', '/monitors.js', '/styles.css', '/icon.svg', '/manifest.webmanifest', '/downloads/HubAIO.zip']);
const vaAllowed = (u, m, p) => u.vaRole === 'monitors' ? VA_MON_API.has(m + ' ' + p) : u.vaRole === 'both' ? VA_MON_API.has(m + ' ' + p) || VA_OK.has(m + ' ' + p) : VA_OK.has(m + ' ' + p);
// Jasmine's login (made before roles): Deals found and Monitors, as asked
try { db.prepare("UPDATE users SET va_role='both' WHERE owner_id IS NOT NULL AND va_role IS NULL AND lower(username) LIKE 'jasmin%'").run(); } catch (e) { }
let MON_ = null; const mon = () => MON_ || (MON_ = require('./monitors.js')({ db, now, addWatch: (u, b) => oa().captureLead(u, b), gateOf: (u, asin) => sp().restricted(u, asin) }));
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now()), 3600e3).unref();

// ---------- helpers ----------
function send(res, code, body, extra = {}) {
  if ((code === 401 || code === 404) && res._keyRoute && res._ip) noteFail('bad:' + res._ip); // a refused key or token (feeds, monitor webhooks, HubAIO, runner): 40 from one address in 15 minutes and it's blocked for a while
  const data = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra)); res.end(data);
}
const fail = (res, code, msg) => send(res, code, { error: msg });
function readJson(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Request too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('Body must be JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}
function readBody(req, limit = 1024 * 1024) { // the raw body (a Discord-style webhook may be JSON or multipart)
  return new Promise((resolve, reject) => { let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Request too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject); });
}
const clientIp = req => (req.socket.remoteAddress === '127.0.0.1' || req.socket.remoteAddress === '::1') && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress;
const HUB_VER = (() => { try { return (/HUB_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8')) || [])[1] || null; } catch (e) { return null; } })();
const str = (v, max) => (v == null ? '' : String(v)).trim().slice(0, max);
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function accountOut(a) {
  let mlx = null; try { mlx = a.mlx_profile ? JSON.parse(a.mlx_profile) : null; } catch (e) {}
  return { autoEdit: !!a.auto_edit, mlx, id: a.id, label: a.label, domains: JSON.parse(a.domains), email: a.email || '', card: { brand: a.card_brand || '', last4: a.card_last4 || '' }, profile: a.profile || '', notes: a.notes || '', order: a.sort, lockOverride: JSON.parse(a.lock_override || '{}'), updatedAt: a.updated_at, extSeen: a.ext_seen || null, extVersion: a.ext_version || '', extBusy: !!a.ext_busy, extInstalls: JSON.parse(a.ext_installs || '{}') };
}
function cleanAccount(b) {
  const label = str(b.label, 80); if (!label) throw Object.assign(new Error('Give the account a name'), { status: 400 });
  const domains = [...new Set((Array.isArray(b.domains) ? b.domains : []).filter(k => DOMAINS[k]))]; if (!domains.length) throw Object.assign(new Error('Pick at least one domain'), { status: 400 });
  const digits = String((b.card && b.card.last4) || '').replace(/\D/g, '').slice(-4); // never store more than the last 4
  const lo = {}; for (const k of domains) { const v = b.lockOverride && b.lockOverride[k]; if (isDay(v)) lo[k] = v; }
  return { label, domains: JSON.stringify(domains), email: str(b.email, 200), card_brand: str(b.card && b.card.brand, 20), card_last4: digits, profile: str(b.profile, 80), notes: str(b.notes, 1000), sort: Number.isFinite(+b.order) ? Math.trunc(+b.order) : 999, lock_override: JSON.stringify(lo) };
}
function cleanSpend(s) { const o = {}; if (s && typeof s === 'object') for (const [k, v] of Object.entries(s)) if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(+v)) o[k] = Math.round(+v * 100) / 100; return o; }

const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== null && o[k] !== '';
function cleanOrder(o, dom) {
  const orderId = str(o && o.orderId, 40); if (!/^[A-Z0-9-]{8,40}$/i.test(orderId)) return null;
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 60).map(i => ({
    asin: /^[A-Z0-9]{10}$/i.test(String(i && i.asin || '')) ? String(i.asin).toUpperCase() : '',
    title: str(i && i.title, 300), qty: Math.max(1, Math.trunc(+((i && i.qty) || 1)) || 1),
    unitPrice: Number.isFinite(+(i && i.unitPrice)) && i.unitPrice !== null && i.unitPrice !== '' ? Math.round(+i.unitPrice * 100) / 100 : null,
    soldBy: str(i && i.soldBy, 80),
    image: /^https:\/\/[a-z0-9.-]*(media-amazon|ssl-images-amazon)\.com\//i.test(String(i && i.image || '')) ? String(i.image).slice(0, 400) : ''
  }));
  const card = o.card || {};
  return { orderId, orderDate: isDay(o.date) ? o.date : null, total: Number.isFinite(+o.total) && o.total !== null && o.total !== '' ? Math.round(+o.total * 100) / 100 : null,
    currency: o.currency === 'EUR' || o.currency === 'GBP' ? o.currency : DOMAINS[dom], cardBrand: str(card.brand, 30), cardLast4: String(card.last4 || '').replace(/\D/g, '').slice(-4),
    delivery: str(o.delivery, 120), items, cancelled: o.cancelled === true || o.returned === true, returned: o.returned === true, kind: o.kind === 'sns' ? 'sns' : o.kind === 'oneoff' ? 'oneoff' : null, deliveryDate: isDay(o.deliveryDate) ? o.deliveryDate : null, otp: /^\d{4,8}$/.test(String(o.otp || '')) ? String(o.otp) : null, payIssue: str(o.payIssue, 160) || null, promo: Number.isFinite(+o.promo) && o.promo !== null && o.promo !== '' ? Math.round(Math.abs(+o.promo) * 100) / 100 : null, voucher: Number.isFinite(+o.voucher) && o.voucher !== null && o.voucher !== '' ? Math.round(Math.abs(+o.voucher) * 100) / 100 : null, shipping: Number.isFinite(+o.shipping) && o.shipping !== null && o.shipping !== '' ? Math.round(+o.shipping * 100) / 100 : null, delivered: o.delivered === true, address: o.address && typeof o.address === 'object' && o.address.line1 ? { name: str(o.address.name, 80), line1: str(o.address.line1, 120), postcode: str(o.address.postcode, 12), full: str(o.address.full, 300) } : null };
}
const WATCH_LOOPS = {}, WATCH_INFO = {}; const watchRoleEnsure = () => db.exec('CREATE TABLE IF NOT EXISTS watch_roles(user_id INTEGER, iid TEXT, role TEXT, at TEXT, PRIMARY KEY(user_id, iid)); CREATE TABLE IF NOT EXISTS watch_events(user_id INTEGER, iid TEXT, kind TEXT, at TEXT)'); // Discount profiles running the nonstop Amazon watch, by install id: last time each asked for its list
function tokenUser(raw) {
  const h = sha(raw);
  const u = db.prepare('SELECT id FROM users WHERE sync_token_hash=?').get(h); if (u) return u;
  const c = db.prepare('SELECT user_id, id, account_id FROM sync_tokens WHERE hash=?').get(h); if (!c) return null;
  db.prepare('UPDATE sync_tokens SET last_used=? WHERE id=?').run(now(), c.id); return { id: c.user_id, account: c.account_id || null };
}
// HubAIO versions: '2.11.0' > '2.9.9'
const verCmp = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
// another copy of HubAIO for the same account, newer than this one and active in the last 5 minutes: that copy does the work
function newerInstall(accountId, iid, v) {
  let m = {}; try { m = JSON.parse((db.prepare('SELECT ext_installs FROM accounts WHERE id=?').get(accountId) || {}).ext_installs || '{}'); } catch (e) {}
  return Object.entries(m).some(([k, x]) => k !== iid && x && x.v && verCmp(x.v, v) > 0 && Date.now() - new Date(x.seen).getTime() < 5 * 60e3);
}
const keyOk = (u, key) => !u.account || u.account === key; // a profile's connection code only works for its own account
const WRONG_KEY = 'This connection code belongs to a different account. In the hub, open this account and press Connect HubAIO for a new code.';
// Amazon closed this account or put it on hold: kept until a normal read of that store shows no such message
function saveBan(accountId, dom, b, readOk, prev) {
  if (b && (b.kind === 'closed' || b.kind === 'hold' || b.kind === 'security')) db.prepare('UPDATE sync SET ban_kind=?, ban_text=?, ban_at=CASE WHEN ban_kind IS ? THEN ban_at ELSE ? END WHERE account_id=? AND domain=?').run(b.kind, str(b.text, 220), b.kind, now(), accountId, dom);
  else if (readOk && prev.ban_kind) db.prepare('UPDATE sync SET ban_kind=NULL, ban_text=NULL, ban_at=NULL WHERE account_id=? AND domain=?').run(accountId, dom);
}
function saveSync(userId, accountId, p) {
  const acct = db.prepare('SELECT * FROM accounts WHERE id=? AND user_id=?').get(accountId, userId);
  if (!acct) return { ok: false, error: 'Unknown sync key for this user' };
  const dom = p.domain; if (!DOMAINS[dom]) return { ok: false, error: 'Unknown domain' };
  if (p.installId) { let m = {}; try { m = JSON.parse(acct.ext_installs || '{}'); } catch (e) {} const mine = m[String(p.installId).slice(0, 12)];
    if (mine && newerInstall(accountId, String(p.installId).slice(0, 12), mine.v)) return { ok: false, error: 'Ignored: a newer HubAIO (' + Object.values(m).map(x => x.v).sort((a, b) => verCmp(b, a))[0] + ') is connected for this account. Remove this older copy (' + mine.v + ') from this browser.' }; }
  const prev = db.prepare('SELECT * FROM sync WHERE account_id=? AND domain=?').get(accountId, dom) || {};
  const t = now();
  const cap = typeof p.capturedAt === 'string' && !isNaN(Date.parse(p.capturedAt)) ? new Date(p.capturedAt).toISOString() : t;
  if (prev.captured_at && cap < prev.captured_at) { // a late delivery of an older run: keep the newer figures, but never drop a delivery code
    for (const raw of (Array.isArray(p.orders) ? p.orders : []).slice(0, 200)) { const o = cleanOrder(raw, dom); if (o && o.otp && !o.delivered) db.prepare("UPDATE purchases SET otp=?, otp_at=COALESCE(otp_at, ?), delivered=CASE WHEN delivered_by='user' THEN delivered ELSE 0 END WHERE account_id=? AND domain=? AND order_id=? AND (otp IS NULL OR otp<>?)").run(o.otp, t, accountId, dom, o.orderId, o.otp); }
    return { ok: true, account: acct.label, domain: dom, newOrders: 0, stale: true };
  }
  db.prepare('UPDATE sync SET captured_at=? WHERE account_id=? AND domain=?').run(cap, accountId, dom);
  const status = ['ok', 'signed_out', 'blocked', 'error'].includes(p.status) ? p.status : 'ok';
  if (status !== 'ok') { // the profile couldn't read this store: record why, keep the last good figures
    db.prepare(`INSERT INTO sync(account_id,domain,currency,status,status_msg,status_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(account_id,domain) DO UPDATE SET status=excluded.status,status_msg=excluded.status_msg,status_at=excluded.status_at`)
      .run(accountId, dom, DOMAINS[dom], status, str(p.message, 450), t);
    db.prepare('UPDATE sync SET captured_at=? WHERE account_id=? AND domain=?').run(cap, accountId, dom);
    if (p.installId) db.prepare('UPDATE sync SET install_id=? WHERE account_id=? AND domain=?').run(str(p.installId, 12), accountId, dom);
    saveBan(accountId, dom, p.accountBan, false, prev);
    return { ok: true, account: acct.label, domain: dom, newOrders: 0, status };
  }
  const subsIn = has(p, 'liveSubs') || has(p, 'lockDate') || has(p, 'nextDelivery');
  const spend = Object.assign(JSON.parse(prev.spend || '{}'), cleanSpend(p.spend));
  const live = has(p, 'liveSubs') && Number.isFinite(+p.liveSubs) ? Math.max(0, Math.trunc(+p.liveSubs)) : (prev.live_subs ?? null);
  const email = str(p.signedInEmail, 200).toLowerCase();
  db.prepare(`INSERT INTO sync(account_id,domain,live_subs,lock_date,next_delivery,currency,spend,account_name,synced_at,signed_in_email,orders_synced_at,subs_synced_at,status_msg) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(account_id,domain) DO UPDATE SET live_subs=excluded.live_subs,lock_date=excluded.lock_date,next_delivery=excluded.next_delivery,currency=excluded.currency,spend=excluded.spend,account_name=excluded.account_name,synced_at=excluded.synced_at,signed_in_email=excluded.signed_in_email,orders_synced_at=excluded.orders_synced_at,subs_synced_at=excluded.subs_synced_at,status='ok',status_msg=excluded.status_msg,status_at=excluded.synced_at`)
    .run(accountId, dom, live, isDay(p.lockDate) ? p.lockDate : (prev.lock_date || null), isDay(p.nextDelivery) ? p.nextDelivery : (prev.next_delivery || null),
      p.currency === 'EUR' || p.currency === 'GBP' ? p.currency : DOMAINS[dom], JSON.stringify(spend), str(p.accountName, 80) || prev.account_name || '', t,
      email || prev.signed_in_email || null, Array.isArray(p.orders) ? t : (prev.orders_synced_at || null), subsIn ? t : (prev.subs_synced_at || null), str(p.warning, 200) || null);
  if (p.installId) db.prepare('UPDATE sync SET install_id=? WHERE account_id=? AND domain=?').run(str(p.installId, 12), accountId, dom);
  db.prepare('UPDATE sync SET captured_at=?, payment_hold=? WHERE account_id=? AND domain=?').run(cap, str(p.paymentHold, 220) || null, accountId, dom);
  saveBan(accountId, dom, p.accountBan, true, prev);
  let added = 0;
  if (Array.isArray(p.orders)) {
    const up = db.prepare(`INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,total,currency,card_brand,card_last4,items,delivery,first_seen,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(account_id,domain,order_id) DO UPDATE SET order_date=COALESCE(excluded.order_date,order_date),total=COALESCE(excluded.total,total),currency=excluded.currency,
      card_brand=CASE WHEN excluded.card_last4<>'' THEN excluded.card_brand ELSE card_brand END, card_last4=CASE WHEN excluded.card_last4<>'' THEN excluded.card_last4 ELSE card_last4 END,
      items=CASE WHEN excluded.items<>'[]' THEN excluded.items ELSE items END, delivery=CASE WHEN excluded.delivery<>'' THEN excluded.delivery ELSE delivery END, updated_at=excluded.updated_at`);
    const exists = db.prepare('SELECT 1 FROM purchases WHERE account_id=? AND domain=? AND order_id=?');
    for (const raw of p.orders.slice(0, 400)) {
      const o = cleanOrder(raw, dom); if (!o) continue;
      { // never let a later read lower a quantity already read for the same item (an older HubAIO read multi-unit orders as 1)
        const prev = db.prepare('SELECT items FROM purchases WHERE account_id=? AND domain=? AND order_id=?').get(accountId, dom, o.orderId);
        if (prev && o.items.length) { let old = []; try { old = JSON.parse(prev.items || '[]'); } catch (e) {} const om = new Map(old.map(i => [i.asin, i]));
          o.items = o.items.map(i => { const p0 = om.get(i.asin); return p0 ? { ...i, qty: Math.max(i.qty || 1, p0.qty || 1), unitPrice: i.unitPrice ?? p0.unitPrice ?? null, firstPrice: p0.firstPrice ?? p0.unitPrice ?? i.unitPrice ?? null, ...(p0.qtyManual ? { qtyManual: p0.qtyManual } : {}) } : i; }); } // firstPrice: the item price when you bought it, kept for good; unitPrice follows the order as Amazon re-prices it
        if (!prev) o.items = o.items.map(i => ({ ...i, firstPrice: i.unitPrice ?? null }));
      }
      if (!exists.get(accountId, dom, o.orderId)) added++;
      up.run(userId, accountId, dom, o.orderId, o.orderDate, o.total, o.currency, o.cardBrand, o.cardLast4, JSON.stringify(o.items), o.delivery, t, t);
      if (o.address) db.prepare('UPDATE purchases SET addr_name=?, addr_line1=?, addr_postcode=?, addr_full=COALESCE(NULLIF(?,\'\'),addr_full) WHERE account_id=? AND domain=? AND order_id=?').run(o.address.name, o.address.line1, o.address.postcode, o.address.full || '', accountId, dom, o.orderId);
      db.prepare('UPDATE purchases SET pay_issue=? WHERE account_id=? AND domain=? AND order_id=?').run(o.cancelled ? null : o.payIssue, accountId, dom, o.orderId);
      if (o.kind) db.prepare('UPDATE purchases SET kind=? WHERE account_id=? AND domain=? AND order_id=?').run(o.kind, accountId, dom, o.orderId);
      if (o.deliveryDate) db.prepare('UPDATE purchases SET delivery_date=? WHERE account_id=? AND domain=? AND order_id=?').run(o.deliveryDate, accountId, dom, o.orderId);
      if (o.promo != null) db.prepare('UPDATE purchases SET promo=?, shipping=?, voucher=? WHERE account_id=? AND domain=? AND order_id=?').run(o.promo, o.shipping, o.voucher, accountId, dom, o.orderId); // promo = promotions only (3 for 2 …); voucher = coupons/vouchers, read by HubAIO 2.18+
      if (o.otp) db.prepare("UPDATE purchases SET otp=?, otp_at=CASE WHEN otp IS ? THEN otp_at ELSE ? END, delivered=CASE WHEN ? THEN delivered WHEN delivered_by='user' AND otp IS ? THEN delivered ELSE 0 END WHERE account_id=? AND domain=? AND order_id=?").run(o.otp, o.otp, t, o.delivered ? 1 : 0, o.otp, accountId, dom, o.orderId);
      if (o.delivered) db.prepare("UPDATE purchases SET delivered=1, delivered_by='sync' WHERE account_id=? AND domain=? AND order_id=?").run(accountId, dom, o.orderId);
      if (o.returned) db.prepare('UPDATE purchases SET returned=1 WHERE account_id=? AND domain=? AND order_id=?').run(accountId, dom, o.orderId);
      if (o.cancelled) db.prepare('UPDATE purchases SET cancelled=1, cancelled_at=COALESCE(cancelled_at,?) WHERE account_id=? AND domain=? AND order_id=?').run(t, accountId, dom, o.orderId);
    }
  }
  if (p.upcoming && typeof p.upcoming === 'object' && isDay(p.upcoming.lock)) feed().saveUpcoming(accountId, dom, { lock: p.upcoming.lock, arrive: isDay(p.upcoming.arrive) ? p.upcoming.arrive : null, asins: Array.isArray(p.upcoming.asins) ? p.upcoming.asins.slice(0, 500).map(x => String(x).toUpperCase()) : [], found: !!p.upcoming.found, partial: !!p.upcoming.partial });
  else if (subsIn && has(p, 'liveSubs') && !p.lockDate) feed().saveUpcoming(accountId, dom, null);
  if (p.upcoming && typeof p.upcoming === 'object' && isDay(p.upcoming.lock) && Array.isArray(p.upcoming.subs)) sell().saveSubs(accountId, dom, { lock: p.upcoming.lock, arrive: isDay(p.upcoming.arrive) ? p.upcoming.arrive : null, subs: p.upcoming.subs });
  if (p.upcoming && typeof p.upcoming === 'object') { // how HubAIO read the upcoming delivery, shown under Accounts so a bad read is easy to spot
    const subs = Array.isArray(p.upcoming.subs) ? p.upcoming.subs : [];
    metaSet('upread|' + accountId + '|' + dom, JSON.stringify({ at: now(), v: str(p.extVersion || p.version || '', 20), via: str(p.upcoming.via || '', 20), tiles: Number.isFinite(+p.upcoming.tiles) ? +p.upcoming.tiles : null, asins: Array.isArray(p.upcoming.asins) ? p.upcoming.asins.length : 0, subs: subs.length, ids: subs.filter(x => x && x.sid && !String(x.sid).startsWith('asin-')).length, qty: subs.filter(x => x && +x.qty > 0).length, waited: Number.isFinite(+p.upcoming.waited) ? +p.upcoming.waited : null }));
  }
  if (Array.isArray(p.subAsins)) feed().saveSubs(accountId, dom, p.subAsins.slice(0, 2000).map(x => String(x).toUpperCase()));
  if (Array.isArray(p.subsList)) sell().saveAll(accountId, dom, p.subsList, p.subsListComplete === true && (!has(p, 'liveSubs') || p.subsList.length === +p.liveSubs));
  if (added) feed().markDirty();
  const doms = JSON.parse(acct.domains); if (!doms.includes(dom)) db.prepare('UPDATE accounts SET domains=? WHERE id=?').run(JSON.stringify([...doms, dom]), accountId);
  return { ok: true, account: acct.label, domain: dom, newOrders: added };
}

// one call to the user's sheet script (Apps Script web app): used by Send to sheet for Amazon orders and for OA buys
async function sheetCall(userId, cur, body) {
  let out;
    try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 45000);
    const r = await fetch(cur.sheet_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctl.signal });
    clearTimeout(tm); const text = await r.text();
    try { out = JSON.parse(text); } catch {
      const said = text.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
      const why = /accounts\.google\.com|ServiceLogin/.test(text) ? 'Google asked for a sign-in: in Apps Script, Deploy > Manage deployments > edit, set "Who has access" to Anyone, then Deploy.'
        : /function not found:?\s*doPost/i.test(said) ? 'The deployed version has no HubSync doPost. Paste the script from the hub into the sheet\'s Apps Script, then Deploy > Manage deployments > edit > Version: New version > Deploy.'
        : /\/dev(\?|$)/.test(cur.sheet_url) ? 'The web app address ends in /dev. Use the address ending in /exec from Deploy > Manage deployments.'
        : 'The sheet script didn\'t reply properly (HTTP ' + r.status + '). It said: "' + said.slice(0, 220) + '". Check it\'s deployed as a web app (Execute as: Me, Who has access: Anyone) and that you made a New version after pasting the script.';
      sheetMark(userId, why); return { ok: false, code: 502, why };
    }
  } catch (e) { const why = e.name === 'AbortError' ? 'The sheet took too long to reply. Try again.' : 'Couldn\'t reach your sheet script: ' + e.message; sheetMark(userId, why); return { ok: false, code: 502, why }; }
  if (!out.ok) { sheetMark(userId, out.error || 'The sheet script refused the request'); return { ok: false, code: 400, why: out.error || 'The sheet script refused the request' }; }
  sheetMark(userId, null); return { ok: true, out };
}
// OA buys as rows in the same column layout as Amazon orders (Sheet setup), e.g. the Master sheet: title, ASIN, SKU, date, retailer, qty, total, COG, link, code
function oaSheetRows(userId, buys) {
  const s = db.prepare('SELECT sheet_layout FROM settings WHERE user_id=?').get(userId) || {}; let L = null; try { L = s.sheet_layout ? JSON.parse(s.sheet_layout) : null; } catch (e) { }
  if (!L || !L.map || !Object.keys(L.map).length) return null;
  let skus = {}; try { skus = sp().skuMap(userId) || {}; } catch (e) { }
  const methods = oa().methodLabels(); const max = Math.max(...Object.values(L.map));
  return buys.map(b => {
    const day = String(b.created_at || '').slice(0, 10); const [y, mo, d] = day.split('-');
    const date = !y ? '' : L.dateFormat === 'iso' ? day : d + '/' + mo + '/' + y; const yymmdd = y ? y.slice(2) + mo + d : '';
    let ms = []; try { ms = JSON.parse(b.methods || '[]'); } catch (e) { }
    const how = ms.map(m => (m.type === 'portal' && m.portal ? m.portal : (methods[m.type] || m.type)) + (m.value != null ? ' ' + (m.unit === '£' ? '£' + m.value + ' off' : m.value + '%') : '') + (m.code ? ' ' + m.code : '')).join(' + ');
    const codes = ms.map(m => m.code).filter(Boolean).join(', ');
    const r2 = v => v == null || !isFinite(v) ? '' : Math.round(v * 100) / 100;
    const asin = b.asin || ''; const sku = asin ? ((skus[asin] && skus[asin].sku) || (yymmdd ? yymmdd + '-' + asin : '')) : '';
    const v = { title: b.title || '', asin, qty: b.qty || 1, cog: r2(b.unit_cog), lineTotal: r2(b.total_paid), orderTotal: r2(b.total_paid), date, delivery: '', address: '', retailer: L.retailer === 'domain' ? b.domain : (b.retailer || b.domain),
      store: b.domain, card: '', email: '', account: '', orderId: b.order_no || codes || how, promo: how, shipping: '', url: b.url || '', currency: 'GBP', listPrice: r2(b.unit_price), sku,
      deliverTo: '', addressFull: '', arriving: '', soldBy: b.retailer || '', itemsInOrder: 1, flags: '',
      invLink: asin ? '=HYPERLINK("https://sellercentral.amazon.co.uk/product-search/search?q=' + asin + '","' + asin + '")' : '',
      sasLink: asin ? '=HYPERLINK("https://sas.selleramp.com/sas/lookup?search_term=' + asin + '&asin=' + asin + (b.unit_cog != null ? '&sas_cost_price=' + (+b.unit_cog).toFixed(2) : '') + '&src=ext","SAS")' : '' };
    const row = new Array(max).fill(''); for (const [f, c] of Object.entries(L.map)) row[c - 1] = v[f] ?? ''; return row;
  });
}
async function oaToSheet(userId, ids) { // send OA buys to the sheet and mark them sent
  const cur = db.prepare('SELECT * FROM settings WHERE user_id=?').get(userId) || {};
  if (!cur.sheet_url || !cur.sheet_secret || !cur.sheet_tab) return { ok: false, why: 'Connect your Google Sheet first (Sheet setup): web app link and tab name.' };
  const buys = ids.map(id => db.prepare('SELECT * FROM oa_buys WHERE id=? AND user_id=?').get(id, userId)).filter(Boolean); if (!buys.length) return { ok: false, why: 'Nothing to send' };
  const rows = oaSheetRows(userId, buys); if (!rows) return { ok: false, why: 'Set your sheet columns first (Sheet setup).' };
  const L = JSON.parse(cur.sheet_layout); const cols = Object.values(L.map).map(c => +c).sort((x, y) => x - y);
  const keyCol = L.map.asin || L.map.orderId || cols[0]; // same column Amazon orders use to find the next empty row
  const body = { secret: cur.sheet_secret, tab: cur.sheet_tab, action: 'append', rows, keys: buys.map(b => 'oa|' + b.id), cols, keyCol };
  const sc = await sheetCall(userId, cur, body); if (!sc.ok) return { ok: false, why: sc.why };
  const t = now(); for (const b of buys) db.prepare('UPDATE oa_buys SET sheet_at=? WHERE id=?').run(t, b.id); return { ok: true, n: buys.length, out: sc.out };
}

function state(userId) {
  const accounts = db.prepare('SELECT * FROM accounts WHERE user_id=? ORDER BY sort, label').all(userId).map(accountOut);
  const sync = {};
  for (const r of db.prepare('SELECT s.* FROM sync s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=?').all(userId)) {
    (sync[r.account_id] ||= { domains: {} }).domains[r.domain] = { liveSubs: r.live_subs, lockDate: r.lock_date, nextDelivery: r.next_delivery, currency: r.currency, spend: JSON.parse(r.spend || '{}'), accountName: r.account_name, syncedAt: r.synced_at, signedInEmail: r.signed_in_email, ordersSyncedAt: r.orders_synced_at, subsSyncedAt: r.subs_synced_at, status: r.status || 'ok', statusMsg: r.status_msg || '', statusAt: r.status_at, installId: r.install_id || '', paymentHold: r.payment_hold || null, ban: r.ban_kind ? { kind: r.ban_kind, text: r.ban_text || '', at: r.ban_at } : null };
  }
  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const purchases = db.prepare(`SELECT * FROM purchases WHERE user_id=? AND (status='todo' OR (cancelled=1 AND status='added') OR (otp IS NOT NULL AND delivered=0 AND cancelled=0) OR pay_issue IS NOT NULL OR COALESCE(order_date, substr(first_seen,1,10))>=?) ORDER BY COALESCE(order_date, substr(first_seen,1,10)) DESC, id DESC LIMIT 1500`).all(userId, since)
    .map(r => ({ payIssue: r.pay_issue || null, id: r.id, accountId: r.account_id, domain: r.domain, orderId: r.order_id, date: r.order_date, total: r.total, currency: r.currency, card: { brand: r.card_brand || '', last4: r.card_last4 || '' }, items: JSON.parse(r.items || '[]'), delivery: r.delivery || '', cancelled: !!r.cancelled, returned: !!r.returned, cancelledAt: r.cancelled_at, kind: r.kind || 'oneoff', deliveryDate: r.delivery_date || null, otp: r.otp || null, otpAt: r.otp_at || null, noCode: !!r.no_code, promo: r.promo ?? null, shipping: r.shipping ?? null, delivered: !!r.delivered, deliveredBy: r.delivered_by || null, address: r.addr_line1 ? { name: r.addr_name || '', line1: r.addr_line1, postcode: r.addr_postcode || '', full: r.addr_full || '' } : null, status: r.status, statusAt: r.status_at, firstSeen: r.first_seen }));
  const requests = {};
  for (const r of db.prepare("SELECT * FROM sync_requests WHERE user_id=? AND created_at > ? AND (mode IS NULL OR mode='codes') ORDER BY id").all(userId, new Date(Date.now() - 6 * 3600e3).toISOString()))
    requests[r.account_id] = { progress: (() => { try { return JSON.parse(r.progress || '{}'); } catch (e) { return {}; } })(), stop: !!r.stop, id: r.id, mode: r.mode || null, domains: r.domains ? JSON.parse(r.domains) : null, createdAt: r.created_at, pickedAt: r.picked_at, doneAt: r.done_at, result: r.result };
  const since6 = (() => { const d = new Date(); d.setMonth(d.getMonth() - 5, 1); return d.toISOString().slice(0, 7) + '-01'; })();
  const cardSpend = db.prepare(`SELECT account_id acct, COALESCE(NULLIF(card_last4,''),'?') last4, MAX(card_brand) brand, domain dom, substr(order_date,1,7) month, currency, SUM(total) total, COUNT(*) orders
    FROM purchases WHERE user_id=? AND cancelled=0 AND total IS NOT NULL AND order_date >= ? GROUP BY account_id, last4, domain, month, currency`).all(userId, since6);
  db.prepare('DELETE FROM alert_acks WHERE user_id=? AND acked_at < ?').run(userId, new Date(Date.now() - 45 * 864e5).toISOString());
  const acks = Object.fromEntries(db.prepare('SELECT akey, acked_at FROM alert_acks WHERE user_id=?').all(userId).map(r => [r.akey, r.acked_at]));
  const s = db.prepare('SELECT * FROM settings WHERE user_id=?').get(userId) || {};
  const u = db.prepare('SELECT sync_token_hash FROM users WHERE id=?').get(userId);
  let layout = null; try { layout = s.sheet_layout ? JSON.parse(s.sheet_layout) : null; } catch (e) {}
  const cogP = db.prepare('SELECT COUNT(*) n, MIN(added_at) since FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL').get(userId);
  const cogLast = db.prepare('SELECT MAX(uploaded_at) t FROM cog_pending WHERE user_id=?').get(userId);
  const feedOpen = feed().openCount(userId);
  const autoEditBad = (() => { try { const today = new Date().toISOString().slice(0, 10);
    return db.prepare("SELECT s.*, a.label, a.email FROM sell_actions s JOIN accounts a ON a.id=s.account_id WHERE s.user_id=? AND s.kind='sns_seller' AND s.opt='reprice' AND s.done_at IS NOT NULL AND s.status NOT IN ('done','retried','not_found','by_hand') AND s.created_at>? AND (s.lock IS NULL OR s.lock>=?) AND NOT EXISTS (SELECT 1 FROM sell_actions s2 WHERE s2.account_id=s.account_id AND s2.sid=s.sid AND s2.kind='sns_seller' AND s2.id>s.id AND (s2.status='done' OR s2.done_at IS NULL))").all(userId, new Date(Date.now() - 4 * 864e5).toISOString(), today)
      .map(x => ({ id: x.id, account: shortN(x) || x.label, accountId: x.account_id, domain: x.domain, asin: x.asin, sid: x.sid, lock: x.lock, status: x.status, message: x.message || '' })); } catch (e) { return []; } })();
  const autoEditWait = (() => { try { return db.prepare("SELECT s.account_id, a.label, a.email, a.ext_seen, COUNT(*) n, MIN(s.lock) lock FROM sell_actions s JOIN accounts a ON a.id=s.account_id WHERE s.user_id=? AND s.kind='sns_seller' AND s.done_at IS NULL AND s.created_at<? AND s.created_at>? GROUP BY s.account_id").all(userId, new Date(Date.now() - 15 * 60e3).toISOString(), new Date(Date.now() - 4 * 864e5).toISOString())
    .map(x => ({ account: shortN(x) || x.label, accountId: x.account_id, n: x.n, lock: x.lock, seen: x.ext_seen })); } catch (e) { return []; } })();
  return { autoEditWait, autoEditBad, prepDue: (() => { try { return prep().due(userId); } catch (e) { return null; } })(), status: (() => { try { return status().summary(userId); } catch (e) { return null; } })(), journey: (() => { try { return journey().summary(userId); } catch (e) { return null; } })(),
    mail: (() => { try { const c = mail().counts(userId); const o = mail().overview(userId); return { ...c, owed: o.owed.total, owedN: o.owed.count, collect: o.pipeline.toCollect }; } catch (e) { return null; } })(), skus: (() => { try { return sp().skuMap(userId); } catch (e) { return {}; } })(), feedOpen, cog: { pending: cogP.n, since: cogP.since || null, lastUploaded: cogLast.t || null }, runner: (() => { let pr = {}; try { pr = JSON.parse(s.runner_profiles || '{}'); } catch (e) {} return { set: !!s.runner_hash, seen: s.runner_seen || null, note: s.runner_note || '', profiles: pr, portalMlx: portal().mlxOf(userId, pr.list || []) }; })(), accounts, sync, purchases, requests, acks, cardSpend, settings: { navPins: (() => { try { return JSON.parse(s.nav_pins || '[]'); } catch (e) { return []; } })(), codesOff: !!s.codes_off, editGrace: s.edit_grace ?? 2, otpAuto: otpAutoOf(s), otpMin: s.otp_min ?? 0, flagFullMin: s.flag_full_min ?? 10, flagOver: s.flag_over ?? 200, eurGbp: s.eur_gbp ?? 0.86, warnDays: s.warn_days ?? 3, staleDays: s.stale_days ?? 7 }, discord: { prepUrl: s.prep_url || '', returnsUrl: s.returns_url || '', ebayUrl: s.ebay_url || '', returnsSheetUrl: s.returns_sheet_url || '', returnsSheetError: s.returns_sheet_error || '', sheetLinked: !!(s.sheet_url && s.sheet_secret), prepKey: s.prep_key || '', digest: s.discord_digest === 1, url: s.discord_url || '', otp: s.discord_otp === 1, red: s.discord_red !== 0, summary: s.discord_summary !== 0, hour: s.discord_hour ?? 8, oaHooks: (() => { try { return JSON.parse(s.oa_hooks || '[]'); } catch (e) { return []; } })(), oaMain: s.oa_main !== 0, oaBuys: s.oa_post_buys === 1 }, sheet: { lastOk: s.sheet_last_ok || null, lastErr: s.sheet_last_err || '', lastErrAt: s.sheet_last_err_at || null, layout, url: s.sheet_url || '', tab: s.sheet_tab || '', tabSns: s.sheet_tab_sns || '', secret: s.sheet_secret || '' }, hasSyncToken: !!u.sync_token_hash };
}

// ---------- routes ----------
const RQ = new Map(); // requests per address per minute
setInterval(() => { const t = Date.now(); for (const [k, v] of RQ) if (t - v.t > 120e3) RQ.delete(k); }, 300e3).unref();
async function api(req, res, url) {
  const m = req.method; const p = url.pathname;
  { const ip = clientIp(req); res._ip = ip; res._keyRoute = !!req.headers.authorization || p.startsWith('/api/feed') || p.startsWith('/api/deals/hook/') || p.startsWith('/api/runner/'); const t = Date.now(); const c = RQ.get(ip); if (!c || t - c.t > 60e3) RQ.set(ip, { t, n: 1 }); else c.n++;
    if ((RQ.get(ip).n > 1200) || overLimit('bad:' + ip, 40, 900e3)) return send(res, 429, { error: 'Too many requests: wait a few minutes' }, { 'Retry-After': '300' }); } // floods and key guessing
  { const su = /hub_s=/.test(req.headers.cookie || '') ? sessionUser(req) : null; // a Monitors VA login is refused every API route but its own, the public ones included
    if (su && su.va && su.vaRole === 'monitors' && !VA_MON_API.has(m + ' ' + p) && p !== '/api/logout') return fail(res, 403, 'Not available on a VA login'); }
  { // a sourcing-only browser's code can add OA buys and monitors, and nothing else
    const bt = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const bu = bt && tokenUser(bt[1]);
    if (bu && (bu.account === 'sourcing' || /^vamon:\d+$/.test(bu.account || '')) && p === '/api/sync/config' && m === 'GET' && url.searchParams.get('key') === 'sourcing') { // HubAIO's "Connect" test: a sourcing code has no account to sync, so just say it's connected
      const va = /^vamon:/.test(bu.account) ? db.prepare('SELECT username, disabled FROM users WHERE id=? AND owner_id=?').get(+bu.account.slice(6), bu.id) : null;
      if (va && va.disabled) return send(res, 403, { error: 'This HubAIO code has been switched off' }, { 'Access-Control-Allow-Origin': '*' });
      return send(res, 200, { account: { label: va ? 'Monitors (' + va.username + ')' : 'Sourcing browser', email: '', domains: [] }, sourcing: true }, { 'Access-Control-Allow-Origin': '*' }); }
    if (bu && bu.account === 'review' && m !== 'OPTIONS') { // the review-only key for the hourly Claude match check: held leads in, same/different/unsure out, nothing else
      if (p === '/api/deals/review' && m === 'GET') return send(res, 200, deals().reviewBatch(bu.id, url.searchParams.get('n')));
      if (p === '/api/deals/review' && m === 'POST') { const b = await readJson(req); return send(res, 200, await deals().reviewIn(bu.id, b.items)); }
      return fail(res, 403, 'This is the review-only key: it can only see held leads and save match verdicts'); }
    if (bu && bu.account === 'sourcing' && !['/api/oa/capture', '/api/oa/rules'].includes(p) && m !== 'OPTIONS') return send(res, 403, { error: 'This is your sourcing browser: it only adds OA buys and monitors' }, { 'Access-Control-Allow-Origin': '*' });
    if (bu && /^vamon:\d+$/.test(bu.account || '') && m !== 'OPTIONS') { // a VA's HubAIO: saves watch pages from the Monitors list, nothing else
      const va = db.prepare('SELECT id, username, disabled FROM users WHERE id=? AND owner_id=?').get(+bu.account.slice(6), bu.id);
      if (!va || va.disabled) return send(res, 403, { error: 'This HubAIO code has been switched off' }, { 'Access-Control-Allow-Origin': '*' });
      if (!['/api/oa/capture', '/api/oa/rules'].includes(p)) return send(res, 403, { error: 'This HubAIO is set up for Monitors only: it can save watch pages and nothing else' }, { 'Access-Control-Allow-Origin': '*' });
      if (p === '/api/oa/capture') { let b = null; try { b = JSON.parse(String(await readBody(req, 512 * 1024)) || '{}'); } catch (e) { b = null; } req._body = b;
        if (!b || !b.lead) return send(res, 403, { error: 'This HubAIO is for Monitors: use "Log lead (not bought)", not OA buys' }, { 'Access-Control-Allow-Origin': '*' });
        if (!mon().onList(bu.id, b.url)) return send(res, 403, { error: 'This page isn\'t on the Monitors list. Open it from the list (Copy link) so the address matches.' }, { 'Access-Control-Allow-Origin': '*' });
        req._vaName = va.username; }
    }
  }
  // Same-origin guard for cookie-authenticated writes
  if (m !== 'GET' && !p.startsWith('/api/feed') && !p.startsWith('/api/deals/hook/') && !['/api/sell/result', '/api/invoices/upload', '/api/oa/capture', '/api/oa/check', '/api/deals/tiles', '/api/deals/item', '/api/deals/storefront', '/api/portal/results', '/api/amazon-watch/results', '/api/sync/token', '/api/sync/config', '/api/sync/pending', '/api/sync/done', '/api/sync/bye', '/api/sync/progress'].includes(p)) {
    const origin = req.headers.origin; const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (origin && !req.headers.authorization) { try { if (new URL(origin).host !== host) return fail(res, 403, 'Cross-site request refused'); } catch { return fail(res, 403, 'Bad origin'); } }
  }

  // Scraper feed: one push per ASIN, key in the X-Feed-Key header (or /api/feed/<key>). No cookie.
  if (p === '/api/feed' || p.startsWith('/api/feed/')) {
    const key = req.headers['x-feed-key'] || (p.startsWith('/api/feed/') && p !== '/api/feed/watchlist' ? decodeURIComponent(p.slice(10)) : '') || url.searchParams.get('key') || '';
    if (p === '/api/feed/watchlist' && m === 'GET') { if (!feed().keyOk(key)) return fail(res, 401, 'Feed key not recognised'); return send(res, 200, { asins: feed().watchlist() }); }
    if (m !== 'POST') return fail(res, 405, 'Use POST');
    let body; try { body = await readJson(req, 8 * 1024 * 1024); } catch (e) { return fail(res, 400, 'Body must be JSON'); }
    const r = feed().receive(body, key); return send(res, r.code, r.body);
  }
  // The Multilogin runner on the VPS: opens profiles that have work waiting. Runner key only, no cookie.
  if (p.startsWith('/api/runner/')) {
    const raw = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const st0 = raw ? (db.prepare('SELECT user_id FROM runner_keys WHERE hash=?').get(sha(raw)) || db.prepare('SELECT user_id FROM settings WHERE runner_hash=?').get(sha(raw))) : null; // each computer has its own key
    if (!st0) return fail(res, 401, 'Runner key not recognised. In the hub: menu > Multilogin runner > New runner key.');
    const uid = st0.user_id;
    if (p === '/api/runner/accounts' && m === 'GET') {
      const since = new Date(Date.now() - 6 * 3600e3).toISOString();
      const out = db.prepare('SELECT id, label, email, profile, domains, ext_seen, ext_version, ext_busy, mlx_profile FROM accounts WHERE user_id=? ORDER BY sort, label').all(uid).map(a => {
        const r = db.prepare('SELECT * FROM sync_requests WHERE account_id=? AND created_at > ? ORDER BY id DESC LIMIT 1').get(a.id, since);
        const last = db.prepare('SELECT MAX(orders_synced_at) t FROM sync WHERE account_id=?').get(a.id);
        let mlx = null; try { mlx = a.mlx_profile ? JSON.parse(a.mlx_profile) : null; } catch (e) {}
        return { mlx, id: a.id, label: a.label, email: a.email || '', profile: a.profile || '', extSeen: a.ext_seen || null, extVersion: a.ext_version || null, extBusy: !!a.ext_busy, lastSync: (last && last.t) || null,
          request: r ? { id: r.id, mode: r.mode || null, createdAt: r.created_at, pickedAt: r.picked_at, doneAt: r.done_at, result: r.result, clickHere: !!r.click_ip && r.click_ip === clientIp(req), claimedBy: r.runner_host || null } : null };
      });
      let profs = []; try { profs = JSON.parse((db.prepare('SELECT runner_profiles FROM settings WHERE user_id=?').get(uid) || {}).runner_profiles || '{}').list || []; } catch (e) {}
      const pe = portal().runnerEntry(uid, profs); if (pe) out.push(pe);
      return send(res, 200, { accounts: out });
    }
    if (p === '/api/runner/request' && m === 'POST') { // a scheduled round: ask one account for a full sync
      const b = await readJson(req); const id = str(b.accountId, 40);
      if (!db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(id, uid)) return fail(res, 404, 'Account not found');
      const open = db.prepare("SELECT * FROM sync_requests WHERE account_id=? AND done_at IS NULL AND picked_at IS NULL AND (mode IS NULL OR mode='codes')").get(id);
      if (open) db.prepare('UPDATE sync_requests SET domains=NULL, mode=NULL, created_at=? WHERE id=?').run(now(), open.id);
      else db.prepare('INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,?,?,NULL)').run(uid, id, null, now());
      return send(res, 200, { ok: true });
    }
    if (p === '/api/runner/profiles' && m === 'POST') { // the Multilogin profiles this runner can open, so they can be linked in the hub
      const b = await readJson(req);
      const list = (Array.isArray(b.profiles) ? b.profiles : []).slice(0, 500).map(x => ({ id: str(x && x.id, 64), folderId: str(x && x.folderId, 64), name: str(x && x.name, 120) })).filter(x => x.id && x.folderId);
      db.prepare('UPDATE settings SET runner_profiles=? WHERE user_id=?').run(JSON.stringify({ at: now(), list }), uid);
      return send(res, 200, { ok: true, count: list.length });
    }
    if (p === '/api/runner/req' && m === 'GET') { // the runner follows the exact request it is working on
      if (url.searchParams.get('id') === 'portal') return send(res, 200, portal().runnerReq(uid));
      const r = db.prepare('SELECT id, mode, created_at, picked_at, done_at, result FROM sync_requests WHERE id=? AND user_id=?').get(Math.trunc(+url.searchParams.get('id')), uid);
      return send(res, 200, r ? { id: r.id, mode: r.mode, createdAt: r.created_at, pickedAt: r.picked_at, doneAt: r.done_at, result: r.result } : { missing: true });
    }
    if (p === '/api/runner/claim' && m === 'POST') { // a runner is about to start the profile for a clicked link
      const b = await readJson(req); const id = Math.trunc(+b.id);
      const ch = db.prepare("UPDATE sync_requests SET runner_host=?, runner_state='starting' WHERE id=? AND user_id=? AND runner_host IS NULL AND picked_at IS NULL AND done_at IS NULL").run(str(b.host, 60) || 'runner', id, uid).changes;
      return send(res, 200, { ok: ch === 1 });
    }
    if (p === '/api/runner/state' && m === 'POST') { // started / couldn't start
      const b = await readJson(req); const id = Math.trunc(+b.id); const ok = b.state === 'started';
      if (ok) db.prepare("UPDATE sync_requests SET runner_state='started' WHERE id=? AND user_id=?").run(id, uid);
      else db.prepare("UPDATE sync_requests SET runner_state='failed', done_at=COALESCE(done_at, ?), result=COALESCE(result, ?) WHERE id=? AND user_id=? AND picked_at IS NULL").run(now(), 'failed: ' + str(b.error, 300), id, uid);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/runner/heartbeat' && m === 'POST') {
      const b = await readJson(req);
      db.prepare('UPDATE settings SET runner_seen=?, runner_note=? WHERE user_id=?').run(now(), str(b.note, 400), uid);
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, 'Not found');
  }
  // HubAIO pushes here with a personal sync token (no cookie). CORS open, token-only.
  if (p === '/api/sync/pending' || p === '/api/sync/done' || p === '/api/sync/bye' || p === '/api/sync/progress') { // the extension checks in for syncs requested from the hub
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); if (!t) return send(res, 401, { error: 'Missing sync token' }, cors);
    const u = tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (p === '/api/sync/progress') { // live counts from a run that the hub asked for; the answer says whether to stop
      const b = await readJson(req); const id = Math.trunc(+b.id);
      const r = db.prepare('SELECT * FROM sync_requests WHERE id=? AND user_id=?').get(id, u.id);
      if (!r || !keyOk(u, r.account_id)) return send(res, 200, { stop: false }, cors);
      let pr = {}; try { pr = JSON.parse(r.progress || '{}'); } catch (e) {}
      const dom = DOMAINS[b.domain] ? b.domain : null;
      if (dom) pr[dom] = { phase: str(b.phase, 20), checked: Math.max(0, Math.trunc(+b.checked) || 0), total: Math.max(0, Math.trunc(+b.total) || 0), found: Math.max(0, Math.trunc(+b.found) || 0), at: now() };
      db.prepare('UPDATE sync_requests SET progress=? WHERE id=?').run(JSON.stringify(pr), id);
      db.prepare('UPDATE accounts SET ext_seen=? WHERE id=?').run(now(), r.account_id);
      return send(res, 200, { stop: !!r.stop }, cors);
    }
    if (p === '/api/sync/bye') { // a profile disconnecting: forget it so the two-profiles warning clears
      const key = str(url.searchParams.get('key'), 40), iid = str(url.searchParams.get('i'), 12); if (!keyOk(u, key)) return send(res, 403, { error: WRONG_KEY }, cors);
      const row = db.prepare('SELECT ext_installs FROM accounts WHERE id=? AND user_id=?').get(key, u.id);
      if (row) { const m = JSON.parse(row.ext_installs || '{}'); delete m[iid]; db.prepare('UPDATE accounts SET ext_installs=? WHERE id=?').run(JSON.stringify(m), key); }
      return send(res, 200, { ok: true }, cors);
    }
    if (p === '/api/sync/pending') {
      const key = str(url.searchParams.get('key'), 40); const busy = url.searchParams.get('busy') === '1'; if (!keyOk(u, key)) return send(res, 403, { error: WRONG_KEY }, cors);
      if (key === 'portal') return send(res, 200, { request: busy ? null : portal().pending(u.id, str(url.searchParams.get('v'), 20)) }, cors); // the Discount profile
      db.prepare('UPDATE accounts SET ext_seen=?, ext_version=?, ext_busy=? WHERE id=? AND user_id=?').run(now(), str(url.searchParams.get('v'), 20) || null, busy ? 1 : 0, key, u.id);
      const iid = str(url.searchParams.get('i'), 12);
      if (iid) { const row = db.prepare('SELECT ext_installs FROM accounts WHERE id=? AND user_id=?').get(key, u.id);
        if (row) { const m = JSON.parse(row.ext_installs || '{}'); refreshSelf(String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0]).catch(() => {}); const ip = String(clientIp(req) || '').replace(/^::ffff:/, '');
          m[iid] = { ...(m[iid] || {}), seen: now(), v: str(url.searchParams.get('v'), 20), n: str(url.searchParams.get('n'), 40) || (m[iid] || {}).n || '', e: str(url.searchParams.get('e'), 8) || (m[iid] || {}).e || '', ip: ip.slice(0, 45), where: whereOf(ip) };
          for (const k of Object.keys(m)) if (Date.now() - new Date(m[k].seen).getTime() > 7 * 864e5) delete m[k];
          db.prepare('UPDATE accounts SET ext_installs=? WHERE id=?').run(JSON.stringify(m), key);
          const top = Object.values(m).filter(x => x && x.v && Date.now() - new Date(x.seen).getTime() < 5 * 60e3).map(x => x.v).sort((a, b) => verCmp(b, a))[0];
          if (top) db.prepare('UPDATE accounts SET ext_version=? WHERE id=?').run(top, key); } }
      if (iid && newerInstall(key, iid, str(url.searchParams.get('v'), 20))) return send(res, 200, { request: null, note: 'A newer HubAIO is connected for this account; this older copy stays idle. Remove it from this browser.' }, cors);
      const ver = String(url.searchParams.get('v') || '0').split('.').map(Number); const canOpen = ver[0] > 2 || (ver[0] === 2 && (ver[1] || 0) >= 3); // HubAIO 2.3+ opens clicked links
      const op = !canOpen ? null : db.prepare("SELECT * FROM sync_requests WHERE user_id=? AND account_id=? AND mode IN ('open','signin') AND done_at IS NULL AND picked_at IS NULL AND created_at > ? ORDER BY id LIMIT 1").get(u.id, key, new Date(Date.now() - 10 * 60e3).toISOString());
      if (op) { db.prepare('UPDATE sync_requests SET picked_at=? WHERE id=?').run(now(), op.id); const d = op.domains ? JSON.parse(op.domains)[0] : null; return send(res, 200, { request: { id: op.id, mode: op.mode, url: op.open_url, domain: d } }, cors); }
      if (busy) return send(res, 200, { request: null }, cors); // mid-run: just checking in, hand the request over once it's free
      const r = db.prepare("SELECT * FROM sync_requests WHERE user_id=? AND account_id=? AND done_at IS NULL AND (stop IS NULL OR stop=0) AND (mode IS NULL OR mode='codes' OR (mode='actions' AND ?)) AND created_at > ? AND (picked_at IS NULL OR picked_at < ?) ORDER BY id LIMIT 1").get(u.id, key, (ver[0] > 2 || (ver[0] === 2 && (ver[1] || 0) >= 9)) ? 1 : 0, new Date(Date.now() - 6 * 3600e3).toISOString(), new Date(Date.now() - 5 * 60e3).toISOString());
      if (!r && (ver[0] > 2 || (ver[0] === 2 && (ver[1] || 0) >= 9))) { // cancels/skips still waiting but their run request expired or got lost while HubAIO was busy: ask again, so nothing queued is stranded
        const waiting = db.prepare("SELECT 1 FROM sell_actions WHERE user_id=? AND account_id=? AND done_at IS NULL AND (run_after IS NULL OR run_after<=?) AND (picked_at IS NULL OR picked_at < ?) LIMIT 1").get(u.id, key, now(), new Date(Date.now() - 30 * 60e3).toISOString());
        if (waiting && !db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND mode='actions' AND done_at IS NULL AND created_at > ?").get(key, new Date(Date.now() - 6 * 3600e3).toISOString())) {
          const id = Number(db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode,picked_at) VALUES(?,?,NULL,?,'actions',?)").run(u.id, key, now(), now()).lastInsertRowid);
          return send(res, 200, { request: { id, domains: null, mode: 'actions' } }, cors); } }
      if (!r) return send(res, 200, { request: null }, cors);
      db.prepare('UPDATE sync_requests SET picked_at=? WHERE id=?').run(now(), r.id);
      return send(res, 200, { request: { id: r.id, domains: r.domains ? JSON.parse(r.domains) : null, mode: r.mode === 'codes' || r.mode === 'actions' ? r.mode : null } }, cors);
    }
    const b = await readJson(req);
    if (b.id === 'portal') { portal().done(u.id, str(b.result, 200)); return send(res, 200, { ok: true }, cors); }
    db.prepare('UPDATE sync_requests SET done_at=?, result=? WHERE id=? AND user_id=?').run(now(), str(b.result, 200), Math.trunc(+b.id), u.id);
    db.prepare('UPDATE accounts SET ext_busy=0, ext_seen=? WHERE user_id=? AND id=(SELECT account_id FROM sync_requests WHERE id=?)').run(now(), u.id, Math.trunc(+b.id));
    return send(res, 200, { ok: true }, cors);
  }
  if (p === '/api/sync/config') { // the extension asks which stores this account uses
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); if (!t) return send(res, 401, { error: 'Missing sync token' }, cors);
    const u = tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised. Copy a fresh one from the hub.' }, cors);
    if (!keyOk(u, str(url.searchParams.get('key'), 40))) return send(res, 403, { error: WRONG_KEY }, cors);
    if (url.searchParams.get('key') === 'portal') { const lo = portal().leadsOnly(u.id); if (lo) return send(res, 200, { ...portal().config(u.id), retailers: [], portals: [], leads: oa().due(u.id, lo.ids), dealPages: [], amazonWatch: [] }, cors); }
    if (url.searchParams.get('key') === 'portal') return send(res, 200, { ...portal().config(u.id), leads: oa().due(u.id), dealPages: (() => { try { return deals().due(u.id); } catch (e) { return []; } })(), storefronts: (() => { try { return deals().sfDue(u.id); } catch (e) { return []; } })(), amazonWatch: feed().amazonWatch(u.id) }, cors);
    const a = db.prepare('SELECT * FROM accounts WHERE id=? AND user_id=?').get(str(url.searchParams.get('key'), 40), u.id);
    if (!a) return send(res, 404, { error: 'Sync key not found. Copy it from the account card in the hub.' }, cors);
    const st = db.prepare('SELECT otp_min, eur_gbp, codes_off FROM settings WHERE user_id=?').get(u.id) || {};
    // upcoming S&S orders the hub knows about (placed up to 60 days ago, not delivered or cancelled): HubAIO re-reads them even when they're older than the 30-day orders list, so price changes and cancellations are seen
    const pending = {}; for (const r of db.prepare("SELECT domain, order_id, order_date FROM purchases WHERE account_id=? AND (kind='sns' OR kind IS NULL OR COALESCE(order_date, substr(first_seen,1,10)) >= date('now','-35 day')) AND delivered=0 AND cancelled=0 AND COALESCE(order_date, substr(first_seen,1,10)) >= ? ORDER BY COALESCE(updated_at, '') ASC, order_date DESC").all(a.id, new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10))) (pending[r.domain] ||= []).push({ orderId: r.order_id, date: r.order_date }); for (const k in pending) pending[k] = pending[k].slice(0, 80); // the orders read longest ago come first, so ones that dropped off Your Orders still get re-read
    return send(res, 200, { account: { label: a.label, email: a.email || '', domains: JSON.parse(a.domains) }, codesOff: !!st.codes_off, otpMin: st.otp_min || 0, eurGbp: st.eur_gbp || 0.86, pending }, cors);
  }
  if (p === '/api/sell/actions' || p === '/api/sell/result') { // HubAIO: the cancels you confirmed for this account, and how each went
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    const key = str(url.searchParams.get('key'), 40); if (!keyOk(u, key) || key === 'portal' || !db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(key, u.id)) return send(res, 403, { error: WRONG_KEY }, cors);
    if (p === '/api/sell/actions') return send(res, 200, { actions: sell().pendingFor(u.id, key) }, cors);
    const body = await readJson(req, 2 * 1024 * 1024); /* a 150-parcel tracking result is bigger than a cancel */ const job = db.prepare('SELECT * FROM sell_actions WHERE id=? AND user_id=? AND account_id=?').get(Math.trunc(+body.id), u.id, key);
    if (job && job.kind === 'tracking') return send(res, 200, tracking().result(u.id, key, job, body), cors); // only a job queued for this account
    const r = await sell().result(u.id, key, body); return send(res, r.ok ? 200 : 400, r, cors);
  }
  if (p === '/api/invoices/want' || p === '/api/invoices/upload') { // HubAIO: which orders still need their invoice, and the PDFs it fetched
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    const key = str(url.searchParams.get('key'), 40); if (!keyOk(u, key) || key === 'portal' || !db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(key, u.id)) return send(res, 403, { error: WRONG_KEY }, cors);
    if (p === '/api/invoices/want') return send(res, 200, { orders: inv().want(u.id, key, str(url.searchParams.get('domain'), 4)) }, cors);
    const b = await readJson(req, 40 * 1024 * 1024); const r = inv().receive(u.id, key, b); return send(res, r.ok ? 200 : 400, r, cors);
  }
  if (p.startsWith('/api/deals/hook/')) { // your monitor's Discord webhook pointed here (same JSON as Discord): each drop becomes a deal to match. No cookie: the key is the password
    const uid = deals().hookUser(decodeURIComponent(p.slice(16).split('/')[0])); if (!uid) return send(res, 404, { message: 'Unknown Webhook', code: 10015 });
    if (m === 'GET') return send(res, 200, { type: 1, id: 'hub', name: 'Accounts Hub deal finder', channel_id: 'hub', guild_id: 'hub', token: 'hidden' }); // what Discord answers when a tool checks a webhook
    if (m !== 'POST') return send(res, 405, { message: '405: Method Not Allowed', code: 0 });
    let b = {}; const raw = await readBody(req, 1024 * 1024); const ct = String(req.headers['content-type'] || '');
    try { if (/json/i.test(ct)) b = JSON.parse(raw.toString('utf8') || '{}'); else { const m2 = /name="payload_json"\r?\n(?:Content-Type:[^\r\n]*\r?\n)?\r?\n([\s\S]*?)\r?\n--/.exec(raw.toString('utf8')); b = m2 ? JSON.parse(m2[1]) : JSON.parse(raw.toString('utf8') || '{}'); } } catch (e) { return send(res, 400, { message: 'Cannot send an empty message', code: 50006 }); }
    try { deals().hookIn(uid, b); } catch (e) { console.error('deal hook', e.message); }
    if (url.searchParams.get('wait') === 'true') return send(res, 200, { id: String(Date.now()), type: 0, content: b.content || '', channel_id: 'hub', embeds: b.embeds || [] });
    res.writeHead(204); return res.end();
  }
  if (p === '/api/deals/storefront') { // HubAIO on the Discount profile: one seller's storefront read on SourceMogul (ASIN, SKU, price)
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (!keyOk(u, 'portal')) return send(res, 403, { error: WRONG_KEY }, cors);
    const b = await readJson(req, 2 * 1024 * 1024);
    try { return send(res, 200, await deals().storefront(u.id, b), cors); } catch (e) { console.error('storefront', e.message); return send(res, 200, { ok: false }, cors); }
  }
  if (p === '/api/deals/tiles' || p === '/api/deals/item') { // HubAIO on the Discount profile: a shop's sale page, then the product pages it was asked to open
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (!keyOk(u, 'portal')) return send(res, 403, { error: WRONG_KEY }, cors);
    const b = await readJson(req, 512 * 1024);
    if (p === '/api/deals/tiles') return send(res, 200, deals().tiles(u.id, b), cors);
    deals().item(u.id, b).catch(e => console.error('deal item', e.message)); return send(res, 200, { ok: true }, cors); // matched in the background: the browser carries on
  }
  if (p === '/api/oa/capture' || p === '/api/oa/check' || p === '/api/oa/rules') { // HubAIO: an OA buy captured on a retailer page / a past lead re-checked
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (p === '/api/oa/rules' && m !== 'POST') return send(res, 200, oa().getRules(u.id, str(url.searchParams.get('domain'), 80)), cors);
    if (p === '/api/oa/rules') { // Teach this shop from a past lead: save the shop's settings and re-check its leads now
      const b = await readJson(req); const r = portal().retailerOf(str(b.url, 1000)); if (!r) return send(res, 400, { ok: false, error: 'That page isn\'t a shop web address' }, cors);
      if (!b.rules || typeof b.rules !== 'object') return send(res, 400, { ok: false, error: 'Nothing taught yet' }, cors);
      oa().saveRules(u.id, r.domain, b.rules, b.basketTest);
      const ids = db.prepare('SELECT id FROM oa_leads WHERE user_id=? AND domain=? AND paused=0').all(u.id, r.domain).map(x => x.id); if (ids.length) portal().leadsNow(u.id, ids);
      let freed = 0; try { freed = mon().taught(u.id, r.domain); } catch (e) { }
      return send(res, 200, { ok: true, domain: r.domain, rechecking: ids.length, monitorsFreed: freed }, cors); }
    const b = req._body !== undefined ? req._body : await readJson(req, 512 * 1024); // (a VA's HubAIO body was read once already, for its checks)
    if (p === '/api/oa/capture') { const r = b && b.lead ? oa().captureLead(u.id, b) : oa().capture(u.id, b); if (r.ok) try { portal().addRetailer(u.id, b.url, null, 'oa'); } catch (e) { }
      if (r.ok && b && b.lead) try { mon().linked(u.id, b.url, req._vaName || 'Lewis (HubAIO)'); } catch (e) { } // a watch page from the Monitors list: ticked there automatically
      if (r.ok && !b.lead && r.id) { // the master sheet row: sent straight away if asked, and always returned so HubAIO can copy it
        try { const rows = oaSheetRows(u.id, [db.prepare('SELECT * FROM oa_buys WHERE id=?').get(r.id)]); if (rows) r.sheetTsv = rows.map(x => x.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n'); } catch (e) { }
        if (b.toSheet) { const s2 = await oaToSheet(u.id, [r.id]).catch(e => ({ ok: false, why: e.message })); r.sheet = s2.ok ? 'sent' : s2.why; } }
      return send(res, r.ok ? 200 : 400, r, cors); }
    if (!keyOk(u, 'portal')) return send(res, 403, { error: WRONG_KEY }, cors);
    const r = await oa().check(u.id, b); return send(res, r.ok ? 200 : 400, r, cors);
  }
  if (p === '/api/amazon-watch/results') { // Amazon's own offer on your items, read by HubAIO in the Discount profile
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (!keyOk(u, 'portal')) return send(res, 403, { error: WRONG_KEY }, cors);
    const iid0 = str(url.searchParams.get('i'), 12) || '';
    if (m === 'POST' && url.searchParams.get('ev') === 'blocked') { watchRoleEnsure(); db.prepare('INSERT INTO watch_events(user_id,iid,kind,at) VALUES(?,?,?,?)').run(u.id, iid0, 'blocked', now()); db.prepare("DELETE FROM watch_events WHERE at < ?").run(new Date(Date.now() - 14 * 864e5).toISOString()); return send(res, 200, { ok: true }, cors); }
    if (m === 'POST' && url.searchParams.get('test') === '1') { const body = await readJson(req, 512 * 1024); return send(res, 200, feed().compareFast(u.id, body), cors); } // the test profile: compared, never alerts
    if (m === 'GET') { // two or more Discount profiles running the watch split the ASINs between them (each seen in the last 15 minutes counts)
      const iid = iid0; const L = (WATCH_LOOPS[u.id] ||= {}); const prevAsk = (WATCH_INFO[u.id] ||= {})[iid];
      for (const k of Object.keys(L)) if (Date.now() - L[k] > 15 * 60e3) delete L[k];
      if (iid) { watchRoleEnsure(); let role = (db.prepare('SELECT role FROM watch_roles WHERE user_id=? AND iid=?').get(u.id, iid) || {}).role; // a profile that joins while two loops are already running becomes the fast-read test
        if (!role) { const live = Object.keys(L).filter(k => k !== iid && (db.prepare('SELECT role FROM watch_roles WHERE user_id=? AND iid=?').get(u.id, k) || {}).role !== 'test'); role = live.length >= 2 ? 'test' : 'loop'; db.prepare('INSERT INTO watch_roles(user_id,iid,role,at) VALUES(?,?,?,?)').run(u.id, iid, role, now()); }
        if (role === 'test') { const list = feed().testWatch(u.id); WATCH_INFO[u.id][iid] = { at: Date.now(), items: list.length, loop: 0, of: 0, test: true, lapMin: prevAsk ? Math.round((Date.now() - prevAsk.at) / 6e4) : null };
          return send(res, 200, { list, pace: [5000, 9000], test: true }, cors); }
        L[iid] = Date.now(); }
      const act = Object.keys(L).sort(); const n = iid && act.length > 1 ? act.length : 1; const i = n > 1 ? act.indexOf(iid) : 0;
      const sh = a => { let h = 0; for (const ch of String(a)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % n === i; };
      let extra = []; try { extra = deals().salesQueue(u.id).filter(x => n === 1 || sh(x.asin)); } catch (e) { }
      const list = extra.concat(feed().amazonWatch(u.id, 150, [i, n]));
      if (iid) WATCH_INFO[u.id][iid] = { at: Date.now(), items: list.length, loop: i + 1, of: n, lapMin: prevAsk ? Math.round((Date.now() - prevAsk.at) / 6e4) : null }; // each ask = a lap starting, so the gap between asks is the last lap's length
      return send(res, 200, { list, pace: [5000, 9000], loop: i + 1, of: n }, cors); } // the nonstop watch asks for its list each lap (deal-finder sales checks first)
    const body = await readJson(req, 512 * 1024); try { deals().salesIn(u.id, body).catch(() => { }); } catch (e) { }
    return send(res, 200, feed().fromProfile(u.id, body), cors);
  }
  if (p === '/api/portal/results') { // offers read by HubAIO in the Discount profile
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); const u = t && tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised' }, cors);
    if (!keyOk(u, 'portal')) return send(res, 403, { error: WRONG_KEY }, cors);
    const r = await portal().results(u.id, await readJson(req, 1024 * 1024)); return send(res, r.ok ? 200 : 400, r, cors);
  }
  if (p === '/api/sync/token') {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
    if (m === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (m !== 'POST') return send(res, 405, { error: 'POST only' }, cors);
    const t = /^Bearer\s+(\S+)$/.exec(req.headers.authorization || ''); if (!t) return send(res, 401, { error: 'Missing sync token' }, cors);
    const u = tokenUser(t[1]); if (!u) return send(res, 401, { error: 'Sync token not recognised. Copy a fresh one from the dashboard.' }, cors);
    if (limited('tok:' + u.id, 1500, 3600e3)) return send(res, 429, { error: 'Too many syncs, try again later' }, cors);
    const body = await readJson(req, 4 * 1024 * 1024); const list = Array.isArray(body) ? body : [body];
    const results = list.slice(0, 20).map(x => keyOk(u, str(x && x.key, 40)) ? saveSync(u.id, str(x && x.key, 40), x || {}) : { ok: false, error: WRONG_KEY });
    return send(res, results.every(r => r.ok) ? 200 : 207, { results }, cors);
  }

  if (p === '/api/register' && m === 'POST') {
    if (limited('reg:' + clientIp(req), 10, 3600e3)) return fail(res, 429, 'Too many attempts. Try again in an hour.');
    const b = await readJson(req); const username = str(b.username, 32); const code = str(b.invite, 64);
    if (!validUser(username)) return fail(res, 400, 'Username must be 3–32 characters: letters, numbers, dot, dash or underscore');
    if (!validPass(b.password)) return fail(res, 400, 'Password must be at least 10 characters');
    const inv = db.prepare('SELECT * FROM invites WHERE code=? AND used_by IS NULL').get(code); if (!inv) return fail(res, 400, 'That invite code is invalid or already used');
    if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) return fail(res, 409, 'That username is taken');
    const id = db.prepare('INSERT INTO users(username,pass,created_at) VALUES(?,?,?)').run(username, hashPass(b.password), now()).lastInsertRowid;
    db.prepare('UPDATE invites SET used_by=?, used_at=? WHERE code=?').run(id, now(), code);
    db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(id);
    cookie(res, newSession(id, req), SESSION_DAYS * 86400); return send(res, 200, { ok: true });
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await readJson(req); const username = str(b.username, 32);
    // only wrong passwords count towards the limit, so signing in on several devices never locks you out
    const ipK = 'li:' + clientIp(req), userK = 'lu:' + username.toLowerCase();
    if (overLimit(ipK, 20, 900e3) || overLimit(userK, 8, 900e3)) return fail(res, 429, 'Too many wrong passwords. Wait 15 minutes and try again.');
    const u = db.prepare('SELECT * FROM users WHERE username=?').get(username);
    const ok = checkPass(String(b.password || ''), u ? u.pass : DUMMY) && !!u;
    if (ok && u.disabled) return fail(res, 403, 'This login has been switched off. Ask the account owner.');
    if (!ok) { noteFail(ipK); noteFail(userK); if (u && overLimit(userK, 8, 900e3)) signInAlert(u, req, '⚠️ Sign-in locked: 8 wrong passwords in 15 minutes'); return fail(res, 401, 'Wrong username or password'); }
    if (u.totp_secret) { // two-step sign-in is on: the password was right, now the 6-digit code (or a recovery code)
      const code = String(b.code || '').trim(); if (!code) return send(res, 200, { need2fa: true });
      const st = totpCheck(u.totp_secret, code, u.totp_last);
      if (st) db.prepare('UPDATE users SET totp_last=? WHERE id=?').run(st, u.id);
      else { let rec = []; try { rec = JSON.parse(u.totp_recovery || '[]'); } catch (e) { } const hsh = sha(code.toUpperCase().replace(/[^A-Z0-9]/g, '')); const i = rec.indexOf(hsh);
        if (i < 0) { noteFail(ipK); noteFail(userK); return fail(res, 401, 'That code isn\'t right. Use the 6-digit code from your authenticator app (it changes every 30 seconds), or a recovery code.'); }
        rec.splice(i, 1); db.prepare('UPDATE users SET totp_recovery=? WHERE id=?').run(JSON.stringify(rec), u.id); }
    }
    hits.delete(userK);
    signInAlert(u, req, '🔐 New sign-in');
    cookie(res, newSession(u.id, req), SESSION_DAYS * 86400); return send(res, 200, { ok: true });
  }

  if (p === '/api/updater-script' && m === 'GET') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(path.join(__dirname, url.searchParams.get('setup') ? 'updater-setup.ps1' : 'update-hubaio.ps1'), 'utf8')); }
  if (p === '/api/prep.js' && m === 'GET') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(PREP_JS); }
  { const pm = /^\/api\/prep\/([A-Za-z0-9_-]{20,64})(\/check|\/status)?$/.exec(p); if (pm) { // the prep centre's link: start today's delivery-code check, nothing else
    const st = db.prepare('SELECT user_id, codes_off, prep_check_at FROM settings WHERE prep_key=?').get(pm[1]);
    if (!st) { if (!pm[2]) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#0c0e13;color:#eceae4;padding:40px 20px;text-align:center">This link has been turned off.</body>'); } return fail(res, 404, 'This link has been turned off'); }
    const today = ukNow().day;
    const runs = () => db.prepare("SELECT done_at FROM sync_requests WHERE user_id=? AND mode='codes' AND created_at > ?").all(st.user_id, new Date(Date.now() - 2 * 3600e3).toISOString());
    const status = () => { const r = runs(); const due = db.prepare("SELECT COUNT(*) n, SUM(CASE WHEN otp IS NOT NULL THEN 1 ELSE 0 END) c FROM purchases WHERE user_id=? AND cancelled=0 AND delivered=0 AND delivery_date=?").get(st.user_id, today);
      let shop = { n: 0, c: 0 }; try { shop = db.prepare("SELECT COUNT(*) n, SUM(CASE WHEN otp IS NOT NULL THEN 1 ELSE 0 END) c FROM mail_orders WHERE user_id=? AND status IN ('out','collect') AND COALESCE(personal,0)=0 AND COALESCE(done,0)=0").get(st.user_id); } catch (e) { }
      return { shopOut: shop.n || 0, shopCodes: shop.c || 0, running: r.filter(x => !x.done_at).length, done: r.filter(x => x.done_at).length, arriving: due.n || 0, withCode: due.c || 0, lastAt: (db.prepare('SELECT prep_check_at FROM settings WHERE user_id=?').get(st.user_id) || {}).prep_check_at || null }; };
    if (pm[2] === '/status' && m === 'GET') return send(res, 200, status());
    if (pm[2] === '/check' && m === 'POST') {
      if (st.codes_off) return fail(res, 400, 'Delivery codes are switched off on this account.');
      if (st.prep_check_at && Date.now() - Date.parse(st.prep_check_at) < 5 * 60e3) return send(res, 200, { ...status(), wait: true });
      let n = 0; for (const [acct, doms] of otpDue(st.user_id, true)) if (queueCodes(st.user_id, acct, [...doms])) n++;
      let mbs = 0; try { mbs = db.prepare('SELECT COUNT(*) n FROM mailboxes WHERE enabled=1 AND user_id=?').get(st.user_id).n; if (mbs) mail().checkUserNow(st.user_id).catch(() => {}); } catch (e) { } // shop orders: their codes come by email
      db.prepare('UPDATE settings SET prep_check_at=? WHERE user_id=?').run(now(), st.user_id);
      return send(res, 200, { ...status(), started: n, mailboxes: mbs });
    }
    if (!pm[2] && m === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' }); return res.end(PREP_PAGE); }
    return fail(res, 405, 'Not allowed');
  } }
  if (p === '/api/health') return send(res, 200, { ok: true, version: HUB_VER }); // the website check (and anything else) can ask whether the hub is up
  if (p === '/api/updater/ping' && (m === 'GET' || m === 'POST')) { const uid = +metaGet('updkey:' + str(url.searchParams.get('k'), 40)); if (!uid) return send(res, 403, { error: 'Unknown updater key' }); status().updaterPing(uid, Object.fromEntries(url.searchParams)); return send(res, 200, { ok: true, latest: status().LATEST }); }
  if (p === '/api/mail/ms/callback' && m === 'GET') { // back from Microsoft's sign-in page (the hub's own cookie is Strict, so this checks its one-time state + a Lax cookie instead)
    const redirect = msRedirect(req);
    const nonce = (/(?:^|;\s*)hub_ms=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '') || [])[1];
    let to = '/?ms=ok'; try { const r = await mail().msCallback(Object.fromEntries(url.searchParams), nonce, redirect); to += '&e=' + encodeURIComponent(r.email); } catch (e) { to = '/?ms=err&m=' + encodeURIComponent(String(e.message || e).slice(0, 220)); }
    res.writeHead(302, { Location: to + '#emails', 'Set-Cookie': 'hub_ms=; Path=/api/mail/ms; HttpOnly; SameSite=Lax; Max-Age=0' + (CFG.secureCookies ? '; Secure' : ''), 'Cache-Control': 'no-store' }); return res.end();
  }
  const user = sessionUser(req);
  if (p === '/api/logout' && m === 'POST') {
    const c = /(?:^|;\s*)hub_s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || ''); if (c) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(c[1]));
    cookie(res, '', 0); return send(res, 200, { ok: true });
  }
  if (!user) return fail(res, 401, 'Not signed in');
  if (user.va && !vaAllowed(user, m, p)) return fail(res, 403, 'Not available on a VA login');
  if (user.is_admin && !user.has2fa && !['/api/me', '/api/2fa', '/api/logout', '/api/sessions'].includes(p)) return send(res, 403, { error: 'Turn on two-step sign-in first (it is now required for the admin login)', need2fa: true }); // admin: no hub access until 2FA is on
  if (p === '/api/va' && !user.va) { // your VA logins
    if (m === 'GET') return send(res, 200, { list: db.prepare("SELECT id, username, created_at, COALESCE(va_role,'deals') AS role, COALESCE(disabled,0) AS disabled FROM users WHERE owner_id=? ORDER BY id").all(user.id) });
    if (m === 'POST') { const b = await readJson(req); const username = str(b.username, 32);
      if (!validUser(username)) return fail(res, 400, 'Username must be 3–32 characters: letters, numbers, dot, dash or underscore');
      if (!validPass(b.password)) return fail(res, 400, 'Password must be at least 10 characters');
      if (db.prepare('SELECT 1 FROM users WHERE username=?').get(username)) return fail(res, 409, 'That username is taken');
      if (db.prepare('SELECT COUNT(*) n FROM users WHERE owner_id=?').get(user.id).n >= 5) return fail(res, 400, 'Up to 5 VA logins');
      db.prepare('INSERT INTO users(username,pass,owner_id,created_at,va_role) VALUES(?,?,?,?,?)').run(username, hashPass(b.password), user.id, now(), ['deals', 'both'].includes(b.role) ? b.role : 'monitors'); return send(res, 200, { ok: true }); }
    if (m === 'PATCH') { const b = await readJson(req); const id = Math.trunc(+b.id); const v = db.prepare('SELECT id FROM users WHERE id=? AND owner_id=?').get(id, user.id); if (!v) return fail(res, 404, 'Not found');
      if (b.disabled != null) { db.prepare('UPDATE users SET disabled=? WHERE id=?').run(b.disabled ? 1 : 0, id); if (b.disabled) { db.prepare('DELETE FROM sessions WHERE user_id=?').run(id); db.prepare('DELETE FROM sync_tokens WHERE user_id=? AND account_id=?').run(user.id, 'vamon:' + id); } } // off: signed out straight away, HubAIO code too
      if (['deals', 'monitors', 'both'].includes(b.role)) { db.prepare('UPDATE users SET va_role=? WHERE id=?').run(b.role, id); db.prepare('DELETE FROM sessions WHERE user_id=?').run(id); }
      return send(res, 200, { ok: true }); }
    if (m === 'DELETE') { const id = Math.trunc(+url.searchParams.get('id')); const v = db.prepare('SELECT id FROM users WHERE id=? AND owner_id=?').get(id, user.id); if (!v) return fail(res, 404, 'Not found');
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(id); db.prepare('DELETE FROM sync_tokens WHERE user_id=? AND account_id=?').run(user.id, 'vamon:' + id); db.prepare('DELETE FROM users WHERE id=?').run(id); return send(res, 200, { ok: true }); }
  }

  if (p === '/api/monitors' && m === 'GET') return send(res, 200, { ...mon().view(user.id), me: user.va ? user.vaName : 'you', va: !!user.va, vaRole: user.va ? user.vaRole : null, monHook: user.va ? undefined : oa().monHookSet(user.id) });
  if (p === '/api/monitors/settings' && m === 'PUT') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); try { return send(res, 200, mon().setCfg(user.id, b || {})); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/monitors/hook' && (m === 'PUT' || m === 'POST')) { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); if (m === 'POST') return send(res, 200, await oa().testMonHook(user.id)); const r = oa().setMonHook(user.id, b.url); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  if (p === '/api/monitors/mark' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, { ...mon().mark(user.id, b, user.va ? user.vaName : 'Lewis'), me: user.va ? user.vaName : 'you', va: !!user.va }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/monitors/connect' && m === 'POST') { // a HubAIO code that can only save watch pages from this list (a VA's own; the owner gets one too, tied to no VA)
    if (!user.va) return fail(res, 400, 'Use your sourcing browser code (HubAIO connections in Settings): it can already save watch pages');
    const acct = 'vamon:' + user.vaId; const old = db.prepare('SELECT id FROM sync_tokens WHERE user_id=? AND account_id=? ORDER BY COALESCE(last_used, created_at) DESC').all(user.id, acct);
    for (const o of old.slice(1)) db.prepare('DELETE FROM sync_tokens WHERE id=?').run(o.id); // keep at most 2 (laptop + one more): the new one replaces the oldest
    const tok = 'hub_' + rand(24); db.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(user.id, sha(tok), acct, now()); // HubAIO only accepts codes whose token starts hub_
    return send(res, 200, { token: tok, key: 'sourcing' }); }
  if (p === '/api/monitors/import' && m === 'POST') { deals().ghTick().catch(() => { }); return send(res, 200, { ok: true }); }
  if (p === '/api/reimb' && m === 'GET') { if (user.va) return fail(res, 403, 'Not for VA logins'); return send(res, 200, rb().view(user.id)); }
  if (p === '/api/reimb/sync' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); rb().sync(user.id, true).catch(() => {}); return send(res, 200, { ok: true, started: true }); }
  if (p === '/api/reimb/close' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); try { return send(res, 200, rb().close(user.id, str(b.k, 200), str(b.state, 10))); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/shipments' && m === 'GET') { let st = {}; try { st = sp().inboundStatus(user.id); } catch (e) { } return send(res, 200, { status: st, shipments: sw().shipments(user.id) }); }
  if (p === '/api/stockwatch' && m === 'GET') { sw().seenHost(user.id, req.headers['x-forwarded-host'] || req.headers.host); return send(res, 200, sw().stockView(user.id)); }
  if (p === '/api/stockwatch/snooze' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, sw().snooze(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/stockwatch/days' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, sw().setDays(user.id, b.days)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/tracking' && m === 'GET') { try { return send(res, 200, tracking().find(user.id, url.searchParams.get('q'), url.searchParams.get('filter'))); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/tracking/queue' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, tracking().queue(user.id, b.orders, b.asin)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/tracking/order' && m === 'GET') { try { return send(res, 200, tracking().order(user.id, str(url.searchParams.get('account'), 40), str(url.searchParams.get('domain'), 4), str(url.searchParams.get('order'), 40))); } catch (e) { return fail(res, 404, e.message); } }
  if (p === '/api/sessions' && !user.va) {
    const mine = (/(?:^|;\s*)hub_s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '') || [])[1];
    if (m === 'GET') return send(res, 200, { list: db.prepare('SELECT token_hash, ip, ua, created, last_seen, expires_at FROM sessions WHERE user_id=? AND expires_at>? ORDER BY last_seen DESC').all(user.id, Date.now()).map(r => ({ ip: r.ip, ua: String(r.ua || '').slice(0, 120), created: r.created, lastSeen: r.last_seen, expires: r.expires_at, current: !!mine && r.token_hash === sha(mine) })) });
    if (m === 'POST') { const n = db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id).changes; db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE owner_id=?)').run(user.id); cookie(res, '', 0); return send(res, 200, { ok: true, ended: n }); } // everywhere, your VA logins too
  }
  if (p === '/api/2fa' && !user.va) {
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    if (m === 'GET') return send(res, 200, { on: !!u.totp_secret, recoveryLeft: u.totp_secret ? (JSON.parse(u.totp_recovery || '[]')).length : 0 });
    const b = await readJson(req);
    if (b.action === 'start') { const sec = b32enc(crypto.randomBytes(20)); db.prepare('UPDATE users SET totp_pending=? WHERE id=?').run(sec, user.id);
      return send(res, 200, { secret: sec.replace(/(.{4})/g, '$1 ').trim(), uri: 'otpauth://totp/' + encodeURIComponent('Accounts Hub:' + u.username) + '?secret=' + sec + '&issuer=' + encodeURIComponent('Accounts Hub') }); }
    if (b.action === 'confirm') { if (!u.totp_pending) return fail(res, 400, 'Start again'); const st = totpCheck(u.totp_pending, b.code); if (!st) return fail(res, 400, 'That code doesn\'t match. Check the time on your phone is set automatically, and type the newest code.');
      const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString('hex').toUpperCase().replace(/(.{5})/, '$1-'));
      db.prepare('UPDATE users SET totp_secret=totp_pending, totp_pending=NULL, totp_last=?, totp_recovery=? WHERE id=?').run(st, JSON.stringify(codes.map(c => sha(c.replace(/-/g, '')))), user.id);
      db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(user.id, sha((/(?:^|;\s*)hub_s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '') || [])[1] || '')); // other devices sign in again, with a code
      return send(res, 200, { ok: true, recovery: codes }); }
    if (b.action === 'off') { if (!checkPass(String(b.password || ''), u.pass)) return fail(res, 400, 'Wrong password');
      if (!totpCheck(u.totp_secret, b.code, u.totp_last)) return fail(res, 400, 'That code isn\'t right');
      db.prepare('UPDATE users SET totp_secret=NULL, totp_pending=NULL, totp_recovery=NULL, totp_last=NULL WHERE id=?').run(user.id); return send(res, 200, { ok: true }); }
    return fail(res, 400, 'Unknown action');
  }
  if (p === '/api/me' && m === 'GET') return send(res, 200, user.va ? { username: user.vaName, va: true, vaRole: user.vaRole, owner: user.username, isAdmin: false } : { username: user.username, isAdmin: !!user.is_admin, preview: CFG.preview === true, need2fa: !!(user.is_admin && !user.has2fa) });
  if (p === '/api/state' && m === 'GET') return send(res, 200, state(user.id));

  if (p === '/api/password' && m === 'POST') {
    const b = await readJson(req); const u = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
    if (!checkPass(String(b.current || ''), u.pass)) return fail(res, 400, 'Current password is wrong');
    if (!validPass(b.next)) return fail(res, 400, 'New password must be at least 10 characters');
    db.prepare('UPDATE users SET pass=? WHERE id=?').run(hashPass(b.next), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
    cookie(res, newSession(user.id, req), SESSION_DAYS * 86400); return send(res, 200, { ok: true });
  }

  if (p === '/api/accounts/name-install' && m === 'POST') { // your own name for one HubAIO copy (kept in the hub, shown wherever that copy is listed)
    const b = await readJson(req); const row = db.prepare('SELECT ext_installs FROM accounts WHERE id=? AND user_id=?').get(str(b.accountId, 40), user.id); if (!row) return fail(res, 404, 'Account not found');
    let m0 = {}; try { m0 = JSON.parse(row.ext_installs || '{}'); } catch (e) {} const k = str(b.iid, 12); if (!m0[k]) return fail(res, 404, 'That copy isn\'t connected to this account');
    m0[k].label = str(b.label, 40); db.prepare('UPDATE accounts SET ext_installs=? WHERE id=?').run(JSON.stringify(m0), str(b.accountId, 40)); return send(res, 200, { ok: true });
  }
  if (p === '/api/accounts/forget-install' && m === 'POST') { // clear a HubAIO copy you've removed: the two-profiles warning goes, and it comes back only if that copy checks in again
    const b = await readJson(req); const row = db.prepare('SELECT ext_installs FROM accounts WHERE id=? AND user_id=?').get(str(b.accountId, 40), user.id); if (!row) return fail(res, 404, 'Account not found');
    let m0 = {}; try { m0 = JSON.parse(row.ext_installs || '{}'); } catch (e) {} delete m0[str(b.iid, 12)];
    db.prepare('UPDATE accounts SET ext_installs=? WHERE id=?').run(JSON.stringify(m0), str(b.accountId, 40)); return send(res, 200, { ok: true });
  }
  if (p === '/api/accounts' && m === 'POST') {
    const a = cleanAccount(await readJson(req)); const id = 'acc-' + rand(5).replace(/[_-]/g, 'x').toLowerCase();
    db.prepare('INSERT INTO accounts(id,user_id,label,domains,email,card_brand,card_last4,profile,notes,sort,lock_override,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, user.id, a.label, a.domains, a.email, a.card_brand, a.card_last4, a.profile, a.notes, a.sort, a.lock_override, now());
    return send(res, 200, { id });
  }
  const am = /^\/api\/accounts\/([a-z0-9-]+)$/.exec(p);
  if (am) {
    const own = db.prepare('SELECT id FROM accounts WHERE id=? AND user_id=?').get(am[1], user.id); if (!own) return fail(res, 404, 'Account not found');
    if (m === 'PUT') {
      const a = cleanAccount(await readJson(req));
      db.prepare('UPDATE accounts SET label=?,domains=?,email=?,card_brand=?,card_last4=?,profile=?,notes=?,sort=?,lock_override=?,updated_at=? WHERE id=?')
        .run(a.label, a.domains, a.email, a.card_brand, a.card_last4, a.profile, a.notes, a.sort, a.lock_override, now(), am[1]);
      return send(res, 200, { ok: true });
    }
    if (m === 'DELETE') { db.prepare('DELETE FROM sync_tokens WHERE account_id=? AND user_id=?').run(am[1], user.id); db.prepare('DELETE FROM accounts WHERE id=?').run(am[1]); return send(res, 200, { ok: true }); }
  }
  if (p === '/api/connect-code' && m === 'POST') { // a fresh connection for one browser profile; other profiles keep working
    const b = await readJson(req); const acct = db.prepare('SELECT id FROM accounts WHERE id=? AND user_id=?').get(str(b.accountId, 40), user.id);
    if (!acct) return fail(res, 404, 'Account not found');
    const tok = 'hub_' + rand(24); db.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(user.id, sha(tok), acct.id, now());
    return send(res, 200, { token: tok, key: acct.id });
  }
  if (p === '/api/connections' && m === 'GET') {
    return send(res, 200, { connections: db.prepare('SELECT t.id, t.account_id, t.created_at, t.last_used, CASE WHEN t.account_id=\'portal\' THEN \'Discount profile (portals)\' WHEN t.account_id=\'sourcing\' THEN \'Sourcing browser\' WHEN t.account_id LIKE \'vamon:%\' THEN \'VA HubAIO (Monitors only)\' WHEN t.account_id=\'review\' THEN \'Claude review key (held leads only)\' ELSE a.label END label, a.email FROM sync_tokens t LEFT JOIN accounts a ON a.id=t.account_id WHERE t.user_id=? ORDER BY t.id DESC').all(user.id) });
  }
  if (p.startsWith('/api/connections/') && m === 'DELETE') {
    db.prepare('DELETE FROM sync_tokens WHERE id=? AND user_id=?').run(Math.trunc(+p.split('/').pop()), user.id); return send(res, 200, { ok: true });
  }
  if (p === '/api/sync-request' && m === 'DELETE') {
    const b = await readJson(req);
    db.prepare('DELETE FROM sync_requests WHERE user_id=? AND account_id=? AND done_at IS NULL').run(user.id, str(b.accountId, 40));
    return send(res, 200, { ok: true });
  }
  if (p === '/api/open-in-profile' && m === 'POST') { // open an Amazon page in that account's own browser profile (via its HubAIO)
    const b = await readJson(req); const id = str(b.accountId, 40); const u2 = str(b.url, 600);
    if (!db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(id, user.id)) return fail(res, 404, 'Account not found');
    if (!/^https:\/\/www\.amazon\.(co\.uk|de|fr|it|es)\//.test(u2)) return fail(res, 400, 'Only Amazon store pages can be opened this way');
    const dom = Object.keys(DOMAINS).find(k => u2.startsWith('https://www.amazon.' + ({ uk: 'co.uk' }[k] || k) + '/')) || null;
    const r = db.prepare('INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode,open_url,click_ip) VALUES(?,?,?,?,?,?,?)').run(user.id, id, dom ? JSON.stringify([dom]) : null, now(), b.signin ? 'signin' : 'open', u2, clientIp(req) || null);
    return send(res, 200, { id: Number(r.lastInsertRowid) });
  }
  if (p === '/api/open-in-profile' && m === 'GET') { // has the profile opened it yet?
    const r = db.prepare('SELECT account_id, picked_at, done_at, result, runner_host, runner_state FROM sync_requests WHERE id=? AND user_id=?').get(Math.trunc(+url.searchParams.get('id')), user.id);
    if (!r) return send(res, 200, { missing: true });
    const ac = db.prepare('SELECT mlx_profile FROM accounts WHERE id=?').get(r.account_id) || {};
    const st = db.prepare('SELECT runner_seen FROM settings WHERE user_id=?').get(user.id) || {};
    return send(res, 200, { picked: !!r.picked_at, done: !!r.done_at, result: r.result,       runnerHost: r.runner_host || null, runnerState: r.runner_state || null, linked: !!ac.mlx_profile, runnerOnline: !!(st.runner_seen && Date.now() - new Date(st.runner_seen).getTime() < 15 * 60e3),
      viaRunner: !!r.runner_host && r.runner_state !== 'failed', profileWasOpen: !r.runner_host && !!r.picked_at });
  }
  if (p === '/api/sync-request/stop' && m === 'POST') { // stop a code check / sync: waiting ones are dropped, running ones are told to stop
    const b = await readJson(req); const pick = Array.isArray(b.accountIds) && b.accountIds.length ? b.accountIds.map(x => str(x, 40)) : null;
    let n = 0;
    for (const r of db.prepare('SELECT * FROM sync_requests WHERE user_id=? AND done_at IS NULL').all(user.id)) {
      if (pick && !pick.includes(r.account_id)) continue;
      if (!r.picked_at) db.prepare("UPDATE sync_requests SET done_at=?, result='stopped' WHERE id=?").run(now(), r.id);
      else db.prepare('UPDATE sync_requests SET stop=1 WHERE id=?').run(r.id);
      n++;
    }
    return send(res, 200, { stopped: n });
  }
  if (p === '/api/sync-request' && m === 'POST') {
    const b = await readJson(req);
    const doms = Array.isArray(b.domains) ? b.domains.filter(d => DOMAINS[d]) : null;
    // all accounts, or just those that use the chosen store(s)
    const pickIds = Array.isArray(b.accountIds) && b.accountIds.length ? new Set(b.accountIds.map(x => str(x, 40))) : null;
    const ids = (b.all || pickIds) ? db.prepare('SELECT id, domains FROM accounts WHERE user_id=?').all(user.id).filter(r => (!pickIds || pickIds.has(r.id)) && (!doms || !doms.length || JSON.parse(r.domains).some(d => doms.includes(d)))).map(r => r.id) : [str(b.accountId, 40)];
    let made = 0;
    // a code check only opens accounts with an order arriving (today, or today and tomorrow) that has no code yet, and only on those orders' stores
    const due = b.mode === 'codes' ? otpDue(user.id, b.todayOnly === true) : null;
    if (due && !ids.some(id => due.has(id))) return send(res, 200, { requested: 0, none: true });
    for (const id of ids) {
      if (!db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(id, user.id)) continue;
      if (due && !due.has(id)) continue;
      const dueDoms = due ? [...due.get(id)].filter(d => !doms || !doms.length || doms.includes(d)) : null; if (dueDoms && !dueDoms.length) continue;
      const doms0 = doms; { const doms = dueDoms || doms0;
      const open = db.prepare("SELECT * FROM sync_requests WHERE account_id=? AND done_at IS NULL AND picked_at IS NULL AND (mode IS NULL OR mode='codes')").get(id);
      const mode = b.mode === 'codes' ? 'codes' : null; // codes: a quick check of Your Orders and tracking pages only
      if (mode === 'codes' && (db.prepare('SELECT codes_off FROM settings WHERE user_id=?').get(user.id) || {}).codes_off) return fail(res, 400, 'Delivery codes are switched off. Turn them on at the top of the Delivery codes page.');
      if (open) { // merge into the waiting request; a full sync already covers a codes check
        const merged = open.domains === null || !doms ? null : JSON.stringify([...new Set([...JSON.parse(open.domains), ...doms])]);
        db.prepare('UPDATE sync_requests SET domains=?, created_at=?, mode=?, progress=NULL, stop=NULL WHERE id=?').run(merged, now(), open.mode === 'codes' && mode === 'codes' ? 'codes' : null, open.id);
      } else db.prepare('INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,?,?,?)').run(user.id, id, doms && doms.length ? JSON.stringify(doms) : null, now(), mode);
      made++; }
    }
    if (!made) return fail(res, 404, 'Account not found');
    return send(res, 200, { requested: made });
  }
  if (p === '/api/purchases/nocode' && m === 'POST') { const b = await readJson(req); const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).slice(0, 200).map(Number).filter(Number.isInteger);
    const st = db.prepare('UPDATE purchases SET no_code=? WHERE id=? AND user_id=?'); for (const id of ids) st.run(b.on === false ? 0 : 1, id, user.id); return send(res, 200, { ok: true }); }
  if (p === '/api/client-error' && m === 'POST') { const b = await readJson(req); // a page of the hub broke in your browser: kept for System status (at most 30 an hour per user)
    if (db.prepare('SELECT COUNT(*) n FROM client_errors WHERE user_id=? AND at>?').get(user.id, new Date(Date.now() - 3600e3).toISOString()).n < 30)
      db.prepare('INSERT INTO client_errors(user_id,at,msg,src,view,ver) VALUES(?,?,?,?,?,?)').run(user.id, now(), str(b.msg, 300), str(b.src, 200), str(b.view, 40), str(b.ver, 20));
    db.prepare('DELETE FROM client_errors WHERE at<?').run(new Date(Date.now() - 14 * 864e5).toISOString()); return send(res, 200, { ok: true }); }
  if (p === '/api/purchases/delivered' && m === 'POST') {
    const b = await readJson(req); const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 500).map(Number).filter(Number.isInteger);
    const st = db.prepare("UPDATE purchases SET delivered=?, delivered_by='user' WHERE id=? AND user_id=?"); for (const id of ids) st.run(b.delivered === false ? 0 : 1, id, user.id);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/discord' && m === 'PUT') {
    const b = await readJson(req); const u2 = str(b.url, 300);
    if (u2 && !/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(u2)) return fail(res, 400, 'That isn\'t a Discord webhook link. In Discord: channel settings › Integrations › Webhooks › Copy Webhook URL.');
    let oaList = null; if (b.oaHooks !== undefined) { // OA alert webhooks: re-buy / back-in-stock alerts go to every one (checked before anything is saved)
      oaList = [...new Set((Array.isArray(b.oaHooks) ? b.oaHooks : String(b.oaHooks || '').split(/[\s,]+/)).map(x => str(x, 300)).filter(Boolean))].slice(0, 10);
      const bad = oaList.find(x => !/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(x));
      if (bad) return fail(res, 400, 'This isn\'t a Discord webhook link: ' + bad.slice(0, 60) + '. In Discord: channel settings › Integrations › Webhooks › Copy Webhook URL.');
    }
    const hour = Math.min(23, Math.max(0, Math.trunc(+b.hour || 0)));
    db.prepare('INSERT INTO settings(user_id,discord_url,discord_red,discord_summary,discord_hour,discord_otp) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET discord_otp=excluded.discord_otp,discord_url=excluded.discord_url,discord_red=excluded.discord_red,discord_summary=excluded.discord_summary,discord_hour=excluded.discord_hour')
      .run(user.id, u2, b.red ? 1 : 0, b.summary ? 1 : 0, hour, b.otp ? 1 : 0);
    if (b.digest !== undefined) { db.prepare('UPDATE settings SET discord_digest=? WHERE user_id=?').run(b.digest ? 1 : 0, user.id); DIGEST_AT = 0; }
    if (b.ebayUrl !== undefined) { // eBay sales channel: each sale (what, how many, SKU, order no.) for the prep centre to pack. No prices, no buyer details
      const eu = str(b.ebayUrl, 300); if (eu && !/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(eu)) return fail(res, 400, 'The eBay sales link isn\'t a Discord webhook link. In Discord: channel settings › Integrations › Webhooks › Copy Webhook URL.');
      try { mail(); } catch (e) { }
      const was = (db.prepare('SELECT ebay_url FROM settings WHERE user_id=?').get(user.id) || {}).ebay_url;
      db.prepare('UPDATE settings SET ebay_url=? WHERE user_id=?').run(eu || null, user.id);
      if (eu && eu !== was) discordPost(eu, { username: 'Accounts Hub', embeds: [{ title: 'eBay sales will be posted here', description: 'Each eBay sale is posted as it happens: the item, how many, its custom label (SKU), the order number, postage service and dispatch-by date. No prices or buyer details. Print the label from eBay Seller Hub.', color: 0xE53238 }] }, true).catch(() => { });
      if (eu && eu !== was) setTimeout(() => { discordPost(eu, { username: 'Accounts Hub', embeds: [{ title: '🛒 TEST · eBay sale · 2 × Example item (this is how a sale looks)', description: '**Custom label (SKU):** `251214-B000EXAMPL`\n**Order:** `00-00000-00000`\n**Item number:** 000000000000\n**Postage:** Royal Mail Tracked 48\n**Dispatch by:** tomorrow\n\n_Test only: nothing to pack._', color: 0xE53238, footer: { text: 'Sold on eBay · print the label from Seller Hub' } }] }, true).catch(() => { }); }, 1500); // a sample, so the prep centre sees the layout
      if (eu && eu !== was) setTimeout(() => { try { mail().postEbaySales(user.id).catch(() => { }); } catch (e) { } }, 3000);
    }
    if (b.returnsSheetUrl !== undefined) { // the prep sheet with the Returns tab, if it isn't the sheet already linked to the hub
      const su = str(b.returnsSheetUrl, 300); if (su && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(su)) return fail(res, 400, 'The prep sheet link should be the Web app URL from its HubSync script (https://script.google.com/macros/s/…/exec).');
      const was = (db.prepare('SELECT returns_sheet_url FROM settings WHERE user_id=?').get(user.id) || {}).returns_sheet_url;
      db.prepare('UPDATE settings SET returns_sheet_url=?, returns_sheet_error=NULL WHERE user_id=?').run(su || null, user.id);
      if (su && su !== was) { try { sp().syncRemovals(user.id).catch(e => console.error('sp removals', e.message)); } catch (e) { } }
    }
    if (b.returnsUrl !== undefined) { // your Returns channel: Amazon removal shipments as they're sent back
      const ru = str(b.returnsUrl, 300); if (ru && !/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(ru)) return fail(res, 400, 'The Returns link isn\'t a Discord webhook link. In Discord: channel settings › Integrations › Webhooks › Copy Webhook URL.');
      const was = (db.prepare('SELECT returns_url FROM settings WHERE user_id=?').get(user.id) || {}).returns_url;
      db.prepare('UPDATE settings SET returns_url=? WHERE user_id=?').run(ru || null, user.id);
      if (ru && ru !== was) { discordPost(ru, { username: 'Accounts Hub', embeds: [{ title: 'Removal shipments will be posted here', description: 'Each Amazon removal parcel sent back to you is posted here: what\'s in it (SKU, ASIN, sellable or not), the carrier and tracking number. Checked every 3 hours.', color: 0x5B8DEF }] }, true).catch(() => { });
        try { sp().syncRemovals(user.id).then(r => { if (r && r.ok === false) throw new Error(r.error); }).catch(e => { console.error('sp removals', e.message); discordPost(ru, { username: 'Accounts Hub', embeds: [{ title: '⚠️ Couldn\'t read your removal shipments yet', description: String(e.message || e).slice(0, 300) + '\n\nRemoval reports need your SP-API app to have the **Amazon Fulfillment** role (Seller Central › Apps and Services › Develop Apps › your app › Edit App). After adding it, re-authorise the app and save the Returns link again.', color: 0xE8A33D }] }, true).catch(() => { }); }); } catch (e) { } } // first check straight away
    }
    if (b.prepUrl !== undefined) { // the prep centre's own Discord channel: delivery codes only, no prices or account emails
      const pu = str(b.prepUrl, 300); if (pu && !/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(pu)) return fail(res, 400, 'The prep centre link isn\'t a Discord webhook link. Ask them for one: channel settings › Integrations › Webhooks › Copy Webhook URL.');
      db.prepare('UPDATE settings SET prep_url=? WHERE user_id=?').run(pu || null, user.id);
      if (pu && !(db.prepare('SELECT prep_key FROM settings WHERE user_id=?').get(user.id) || {}).prep_key || b.prepNewKey) db.prepare('UPDATE settings SET prep_key=? WHERE user_id=?').run(rand(24), user.id);
      if (b.prepLinkOff) db.prepare('UPDATE settings SET prep_key=NULL WHERE user_id=?').run(user.id); }
    if (oaList) { oa(); db.prepare('UPDATE settings SET oa_hooks=?, oa_main=?, oa_post_buys=? WHERE user_id=?').run(JSON.stringify(oaList), b.oaMain === false ? 0 : 1, b.oaBuys ? 1 : 0, user.id); }


    if (u2) { // don't flood a newly connected channel with everything that is already red
      for (const it of [...redItems(user.id), ...otpItems(user.id)]) db.prepare('INSERT OR IGNORE INTO discord_sent(user_id,skey,sent_at) VALUES(?,?,?)').run(user.id, it.key, now());
    }
    return send(res, 200, { ok: true });
  }
  if (p === '/api/discord/test-oa' && m === 'POST') { const r = await oa().testHook(user.id); return r.ok ? send(res, 200, { ok: true }) : fail(res, 400, r.error || 'Discord didn\'t accept it'); }
  if (p === '/api/discord/prep-link' && m === 'POST') {
    const st = db.prepare('SELECT prep_url, prep_key FROM settings WHERE user_id=?').get(user.id) || {};
    if (!st.prep_url || !st.prep_key) return fail(res, 400, 'Save the prep centre webhook link first');
    const host = req.headers['x-forwarded-host'] || req.headers.host; const link = (CFG.secureCookies ? 'https://' : 'http://') + host + '/api/prep/' + st.prep_key;
    const r = await discordPost(st.prep_url, { username: 'Accounts Hub', embeds: [{ title: '🔄 Code not here yet? Check for codes now', url: link, description: 'Waiting for a parcel and its delivery code hasn\'t come through? Open this link and press **Check for codes now**. Today\'s codes are looked up again (Amazon orders, and shop orders from the emails) and new ones are posted here within a few minutes.\n\n' + link + '\n\nPin this message so it\'s easy to find.', color: 0xD2B071 }] }, true);
    if (!r.ok) return fail(res, 400, r.error); return send(res, 200, { ok: true, link });
  }
  if (p === '/api/discord/test-prep' && m === 'POST') {
    const st = db.prepare('SELECT prep_url, prep_name FROM settings WHERE user_id=?').get(user.id) || {};
    if (!st.prep_url) return fail(res, 400, 'Save the prep centre webhook link first');
    const r = await discordPost(st.prep_url, { username: 'Accounts Hub', embeds: [{ title: 'Delivery codes will be posted here', description: 'Each Amazon delivery code is sent here as soon as it\'s found, with the item and the day it\'s arriving.', color: 0xD2B071 }] }, true);
    if (!r.ok) return fail(res, 400, r.error); return send(res, 200, { ok: true });
  }
  if (p === '/api/discord/test' && m === 'POST') {
    const st = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(user.id) || {};
    if (!st.discord_url) return fail(res, 400, 'Save a Discord webhook link first');
    const r = await discordPost(st.discord_url, { username: 'Accounts Hub', embeds: [{ title: 'Accounts Hub is connected', description: 'Red alerts and your morning summary will be posted here.', color: 0xD2B071 }] });
    if (!r.ok) return fail(res, 400, r.error); return send(res, 200, { ok: true });
  }
  if (p === '/api/discord/summary' && m === 'POST') {
    const st = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(user.id) || {};
    if (!st.discord_url) return fail(res, 400, 'Save a Discord webhook link first');
    const r = await discordPost(st.discord_url, summaryMessage(user.id)); if (!r.ok) return fail(res, 400, r.error); return send(res, 200, { ok: true });
  }
  if (p === '/api/alerts/ack' && (m === 'POST' || m === 'DELETE')) {
    const b = await readJson(req); const key = str(b.key, 300); if (!key) return fail(res, 400, 'Missing alert');
    if (m === 'POST') db.prepare('INSERT OR REPLACE INTO alert_acks(user_id,akey,acked_at) VALUES(?,?,?)').run(user.id, key, now());
    else db.prepare('DELETE FROM alert_acks WHERE user_id=? AND akey=?').run(user.id, key);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/mlx-link' && m === 'POST') { // link (or unlink) a Multilogin profile to an account
    const b = await readJson(req); const id = str(b.accountId, 40);
    if (id === 'portal') { // the Discount profile
      if (!b.profileId) { portal().setMlx(user.id, null); return send(res, 200, { ok: true }); }
      let list = []; try { list = JSON.parse((db.prepare('SELECT runner_profiles FROM settings WHERE user_id=?').get(user.id) || {}).runner_profiles || '{}').list || []; } catch (e) {}
      const pr = list.find(x => x.id === b.profileId); if (!pr) return fail(res, 404, 'That Multilogin profile isn\'t in the runner\'s list. Check the runner is running.');
      for (const o of db.prepare('SELECT id, mlx_profile FROM accounts WHERE user_id=? AND mlx_profile IS NOT NULL').all(user.id)) { try { if (JSON.parse(o.mlx_profile).id === pr.id) db.prepare('UPDATE accounts SET mlx_profile=NULL WHERE id=?').run(o.id); } catch (e) {} }
      portal().setMlx(user.id, pr); return send(res, 200, { ok: true });
    }
    if (!db.prepare('SELECT 1 FROM accounts WHERE id=? AND user_id=?').get(id, user.id)) return fail(res, 404, 'Account not found');
    if (!b.profileId) { db.prepare('UPDATE accounts SET mlx_profile=NULL WHERE id=?').run(id); return send(res, 200, { ok: true }); }
    const st = db.prepare('SELECT runner_profiles FROM settings WHERE user_id=?').get(user.id) || {};
    let list = []; try { list = JSON.parse(st.runner_profiles || '{}').list || []; } catch (e) {}
    const pr = list.find(x => x.id === b.profileId); if (!pr) return fail(res, 404, 'That Multilogin profile isn\'t in the runner\'s list. Check the runner is running.');
    for (const o of db.prepare('SELECT id, mlx_profile FROM accounts WHERE user_id=? AND mlx_profile IS NOT NULL').all(user.id)) { try { if (JSON.parse(o.mlx_profile).id === pr.id && o.id !== id) db.prepare('UPDATE accounts SET mlx_profile=NULL WHERE id=?').run(o.id); } catch (e) {} } // one profile, one account
    { const pm = portal().mlxOf(user.id, list); if (pm && pm.id === pr.id) portal().setMlx(user.id, null); }
    db.prepare('UPDATE accounts SET mlx_profile=? WHERE id=?').run(JSON.stringify(pr), id);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/search' && m === 'GET') { // one box for everything: ASIN, order number, tracking number, email, shop, SKU
    const q = str(url.searchParams.get('q'), 80).trim(); if (q.length < 3) return send(res, 200, { q, groups: [] });
    const like = '%' + q.replace(/[%_\\]/g, c => '\\' + c) + '%'; const L = " LIKE ? ESCAPE '\\'"; const groups = []; const acc = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(user.id).map(a => [a.id, a]));
    const amz = db.prepare('SELECT id, account_id, domain, order_id, order_date, delivery_date, delivered, cancelled, returned, total, currency, items, status, otp FROM purchases WHERE user_id=? AND (order_id' + L + ' OR items' + L + ' OR otp' + L + ' OR account_id IN (SELECT id FROM accounts WHERE user_id=? AND (email' + L + ' OR label' + L + '))) ORDER BY COALESCE(order_date, first_seen) DESC LIMIT 25').all(user.id, like, like, like, user.id, like, like);
    if (amz.length) groups.push({ kind: 'amazon', title: 'Amazon orders', go: 'purchases', rows: amz.map(p => { let it = []; try { it = JSON.parse(p.items || '[]'); } catch (e) { } const a = acc[p.account_id] || {};
      return { title: it.map(i => i.title || i.asin).filter(Boolean).slice(0, 2).join(' · ') || 'Order', sub: (a.email || a.label || '') + ' · .' + (p.domain === 'uk' ? 'co.uk' : p.domain) + ' · ' + p.order_id, date: p.order_date, total: p.total, currency: p.currency, state: p.cancelled ? 'Cancelled' : p.returned ? 'Returned' : p.delivered ? 'Delivered' : p.delivery_date ? 'Arriving ' + p.delivery_date : 'Ordered', extra: (p.status === 'todo' ? 'Not logged for prep yet' : p.status === 'added' ? 'Logged for prep' : '') + (p.otp && !p.delivered ? ' · code ' + p.otp : ''), link: 'https://www.amazon.' + (p.domain === 'uk' ? 'co.uk' : p.domain) + '/gp/your-account/order-details?orderID=' + p.order_id, acct: p.account_id }; }) });
    try { const mo = db.prepare('SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND (o.order_ref' + L + ' OR o.track_no' + L + ' OR o.retailer' + L + ' OR o.to_email' + L + ' OR o.otp' + L + ') ORDER BY o.updated_at DESC LIMIT 25').all(user.id, like, like, like, like, like);
      if (mo.length) groups.push({ kind: 'mail', title: 'Other shops (from email)', go: 'morders', rows: mo.map(o => ({ mailOrder: o.id, title: o.retailer || 'Order', sub: (o.to_email || '') + (o.order_ref ? ' · ' + o.order_ref : '') + (o.track_no ? ' · ' + (o.courier || 'tracking') + ' ' + o.track_no : ''), date: (o.placed_at || o.updated_at || '').slice(0, 10), total: o.total, currency: o.currency, state: ({ order: 'Placed', dispatched: 'Dispatched', out: 'Out for delivery', collect: 'Ready to collect', delivered: 'Delivered', cancelled: 'Cancelled', refund: 'Refunded', return: 'Return received' })[o.status] || o.status, extra: o.otp && !['delivered', 'cancelled', 'refund'].includes(o.status) ? 'code ' + o.otp : '', link: o.tracking || null, mailOrder: o.id })) }); } catch (e) { }
    const sn = db.prepare('SELECT s.account_id, s.domain, s.asin, s.qty, s.lock, s.arrive FROM sns_items s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=? AND (s.asin' + L + ' OR a.email' + L + ' OR a.label' + L + ') ORDER BY s.lock LIMIT 25').all(user.id, like, like, like);
    if (sn.length) groups.push({ kind: 'sns', title: 'Subscribe & Save (next deliveries)', go: 'sns', rows: sn.map(x => { const a = acc[x.account_id] || {}; return { title: x.asin + ' ×' + (x.qty || 1), sub: (a.email || a.label || '') + ' · .' + (x.domain === 'uk' ? 'co.uk' : x.domain), date: x.arrive, state: 'Edit by ' + (x.lock || '?'), extra: '' }; }) });
    try { const oa = db.prepare('SELECT * FROM oa_buys WHERE user_id=? AND (asin' + L + ' OR title' + L + ' OR retailer' + L + ' OR order_no' + L + ') ORDER BY created_at DESC LIMIT 15').all(user.id, like, like, like, like);
      if (oa.length) groups.push({ kind: 'oa', title: 'OA buys', go: 'oa', rows: oa.map(b => ({ title: b.title || b.asin || 'OA buy', sub: (b.retailer || b.domain) + (b.asin ? ' · ' + b.asin : '') + (b.order_no ? ' · ' + b.order_no : ''), date: String(b.created_at).slice(0, 10), total: b.total_paid, currency: 'GBP', state: b.qty ? '×' + b.qty : '', extra: b.unit_cog != null ? 'COG £' + (+b.unit_cog).toFixed(2) : '', link: b.url })) }); } catch (e) { }
    try { const li = db.prepare('SELECT sku, asin, title, price, status, qty FROM sp_listings WHERE user_id=? AND (sku' + L + ' OR asin' + L + ' OR title' + L + ') LIMIT 15').all(user.id, like, like, like);
      if (li.length) groups.push({ kind: 'listing', title: 'Your listings', go: 'listings', rows: li.map(x => ({ title: x.title || x.asin, sub: x.sku + ' · ' + x.asin, total: x.price, currency: 'GBP', state: x.status || '', extra: x.qty != null ? 'qty ' + x.qty : '' })) }); } catch (e) { }
    const ac = Object.values(acc).filter(a => (a.email || '').toLowerCase().includes(q.toLowerCase()) || (a.label || '').toLowerCase().includes(q.toLowerCase())).slice(0, 10);
    if (ac.length) groups.unshift({ kind: 'account', title: 'Accounts', go: 'accounts', rows: ac.map(a => ({ title: a.email || a.label, sub: a.email ? a.label : '', acctId: a.id })) });
    return send(res, 200, { q, groups });
  }
  if (p === '/api/status' && m === 'GET') { const S2 = status(); return send(res, 200, { checks: S2.checks(user.id), updaters: S2.updaters(user.id), latest: S2.LATEST }); }
  if (p === '/api/status/web' && m === 'POST') return send(res, 200, await status().checkWeb(true) || {});
  if (p === '/api/journey' && m === 'GET') return send(res, 200, journey().build(user.id));
  if (p === '/api/weekly/test' && m === 'POST') return send(res, 200, await status().weeklyTest(user.id));
  // Installers come as a zip of plain, readable scripts plus a launcher that only runs what's in the folder:
  // nothing is downloaded and run in one go (that pattern is what antivirus flags as malware).
  if (p === '/api/updater-installer' && m === 'GET') { // HubAIO auto-updater: run once on each computer; it then keeps every HubAIO copy on that computer up to date
    const host = req.headers['x-forwarded-host'] || req.headers.host; const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https'; const hubUrl = proto + '://' + host; const key = updKey(user.id);
    const bat = '@echo off\r\nrem Sets up the HubAIO auto-updater on this computer. Run it normally (not as administrator).\r\nrem It only runs updater-setup.ps1 from this folder; open that file in Notepad to see exactly what it does.\r\n' +
      'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0updater-setup.ps1" -Hub "' + hubUrl + '" -Key "' + key + '"\r\npause\r\n';
    const readme = 'HubAIO auto-update\r\n\r\n1. Unzip this whole folder anywhere (for example Downloads).\r\n2. Double-click "Set up auto-update.bat" (not as administrator).\r\n\r\nIt copies update-hubaio.ps1 to %LOCALAPPDATA%\\HubAIO-updater and adds a scheduled task\r\n"HubAIO auto-update" that runs it when you sign in and every 3 hours. Each run downloads\r\nHubAIO.zip from your hub and replaces any older HubAIO copy on this computer\r\n(the Multilogin folder and Chrome/Edge profiles). You can delete this folder afterwards.\r\n';
    const zip = zipStore([{ name: 'HubAIO-auto-update/Set up auto-update.bat', data: bat }, { name: 'HubAIO-auto-update/updater-setup.ps1', data: fs.readFileSync(path.join(__dirname, 'updater-setup.ps1')) }, { name: 'HubAIO-auto-update/update-hubaio.ps1', data: fs.readFileSync(path.join(__dirname, 'update-hubaio.ps1')) }, { name: 'HubAIO-auto-update/README.txt', data: readme }]);
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="HubAIO-auto-update.zip"', 'Cache-Control': 'no-store' }); return res.end(zip);
  }
  if (p === '/api/runner-installer' && m === 'GET') { // the Multilogin runner: install-runner.ps1 + runner.js in one zip
    const host = req.headers['x-forwarded-host'] || req.headers.host; const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
    const hubUrl = proto + '://' + host;
    const bat = '@echo off\r\nrem Installs the HubAIO Multilogin runner. Run it normally (not as administrator) with the Multilogin app open.\r\nrem It only runs install-runner.ps1 from this folder; open that file in Notepad to see exactly what it does.\r\nset HUB_URL=' + hubUrl + '\r\n' +
      'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-runner.ps1"\r\npause\r\n';
    const readme = 'HubAIO Multilogin runner\r\n\r\n1. Open Multilogin and sign in.\r\n2. Unzip this whole folder anywhere.\r\n3. Double-click "Install runner.bat" (not as administrator).\r\n\r\nIt copies runner\\runner.js next to your other runner files, asks for the hub address, the runner key\r\n(shown in the hub: Settings > Multilogin runner) and your Multilogin login, and starts the runner\r\nwhenever you sign in to Windows. You can delete this folder afterwards.\r\n';
    const zip = zipStore([{ name: 'HubAIO-runner/Install runner.bat', data: bat }, { name: 'HubAIO-runner/install-runner.ps1', data: (() => { for (const f of [path.join(__dirname, 'public', 'runner', 'install-runner.ps1'), path.join(__dirname, 'install-runner.ps1')]) { try { return fs.readFileSync(f); } catch (e) { } } throw new Error('install-runner.ps1 is missing from the hub folder: run install.bat again'); })() }, { name: 'HubAIO-runner/runner/runner.js', data: (() => { for (const f of [path.join(__dirname, 'public', 'runner', 'runner.js'), path.join(__dirname, 'runner', 'runner.js')]) { try { return fs.readFileSync(f); } catch (e) { } } throw new Error('runner.js is missing from the hub folder: run install.bat again'); })() }, { name: 'HubAIO-runner/README.txt', data: readme }]);
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="HubAIO-runner.zip"', 'Cache-Control': 'no-store' }); return res.end(zip);
  }
  if (p === '/api/runner-key' && m === 'POST') { // a new key for the Multilogin runner; the old one stops working
    const key = 'run_' + rand(24); db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(user.id);
    db.prepare('INSERT INTO runner_keys(hash,user_id,created_at) VALUES(?,?,?)').run(sha(key), user.id, now()); // adds a key: runners on other computers keep working
    db.prepare("UPDATE settings SET runner_hash=COALESCE(runner_hash, 'set') WHERE user_id=?").run(user.id);
    return send(res, 200, { key });
  }
  if (p === '/api/nav-pins' && m === 'PUT') { // extra pages you've chosen to show in the side panel
    const b = await readJson(req); const pins = (Array.isArray(b.pins) ? b.pins : []).map(x => String(x).slice(0, 30)).filter(x => /^[vm]:[a-z]+$/.test(x)).slice(0, 30);
    db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(user.id); db.prepare('UPDATE settings SET nav_pins=? WHERE user_id=?').run(JSON.stringify([...new Set(pins)]), user.id);
    return send(res, 200, { ok: true, pins: [...new Set(pins)] });
  }
  if (p === '/api/settings' && m === 'PUT') {
    const b = await readJson(req);
    // blank or nonsense values keep what was saved before, so an empty € rate can never turn every euro into £0
    const cur = db.prepare('SELECT * FROM settings WHERE user_id=?').get(user.id) || {};
    const pos = (v, keep, min = 0) => (v === '' || v == null || !Number.isFinite(+v) || +v < min) ? keep : +v;
    const rate = pos(b.eurGbp, cur.eur_gbp ?? 0.86, 0.01);
    if (rate > 5) return fail(res, 400, 'The € to £ rate looks wrong. It should be about 0.86.');
    db.prepare('INSERT INTO settings(user_id,eur_gbp,warn_days,stale_days,flag_over,flag_full_min) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET eur_gbp=excluded.eur_gbp,warn_days=excluded.warn_days,stale_days=excluded.stale_days,flag_over=excluded.flag_over,flag_full_min=excluded.flag_full_min')
      .run(user.id, rate, Math.trunc(pos(b.warnDays, cur.warn_days ?? 3)), Math.max(1, Math.trunc(pos(b.staleDays, cur.stale_days ?? 7, 1))), Math.round(pos(b.flagOver, cur.flag_over ?? 200) * 100) / 100, Math.round(pos(b.flagFullMin, cur.flag_full_min ?? 10) * 100) / 100);
    if (b.codesOff !== undefined) db.prepare('UPDATE settings SET codes_off=? WHERE user_id=?').run(b.codesOff ? 1 : 0, user.id);
    if (b.otpMin !== undefined) db.prepare('UPDATE settings SET otp_min=? WHERE user_id=?').run(Math.round(pos(b.otpMin, cur.otp_min ?? 0) * 100) / 100, user.id);
    if (b.editGrace !== undefined && b.editGrace !== '' && Number.isFinite(+b.editGrace)) { feed(); db.prepare('UPDATE settings SET edit_grace=? WHERE user_id=?').run(Math.max(0, Math.min(7, Math.trunc(+b.editGrace))), user.id); feed().markDirty(); }
    if (b.otpAuto && typeof b.otpAuto === 'object') {
      const times = [...new Set((Array.isArray(b.otpAuto.times) ? b.otpAuto.times : String(b.otpAuto.times || '').split(/[\s,;]+/)).map(t => String(t).trim()).filter(t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t)).map(t => t.padStart(5, '0')))].sort().slice(0, 12);
      db.prepare('UPDATE settings SET otp_auto=? WHERE user_id=?').run(JSON.stringify({ on: b.otpAuto.on !== false, times }), user.id);
    }
    return send(res, 200, { ok: true });
  }
  if (p === '/api/sync' && m === 'POST') { // paste import from the dashboard; account chosen explicitly
    const b = await readJson(req, 4 * 1024 * 1024); const list = Array.isArray(b.items) ? b.items : [];
    return send(res, 200, { results: list.slice(0, 50).map(x => saveSync(user.id, str(x.accountId, 40), x.payload || {})) });
  }
  if (p === '/api/purchases/status' && m === 'POST') {
    const b = await readJson(req); const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 2000).map(x => Math.trunc(+x)).filter(Number.isFinite);
    if (!['todo', 'added', 'ignored', 'removed'].includes(b.status)) return fail(res, 400, 'Unknown status');
    const st = db.prepare('UPDATE purchases SET status=?, status_at=? WHERE id=? AND user_id=?'); let n = 0; const t = now();
    for (const id of ids) n += Number(st.run(b.status, t, id, user.id).changes);
    return send(res, 200, { updated: n });
  }
  if (p === '/api/oa/sheet' && m === 'POST') { // OA buys → your sheet: copy the rows, send them, or mark them added
    const b = await readJson(req); const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 500).map(x => Math.trunc(+x)).filter(Number.isFinite);
    if (!ids.length) return fail(res, 400, 'Tick the buys first');
    if (b.action === 'mark') { const t = now(); for (const id of ids) db.prepare('UPDATE oa_buys SET sheet_at=? WHERE id=? AND user_id=?').run(b.undo ? null : t, id, user.id); return send(res, 200, { ok: true }); }
    if (b.action === 'copy') { const rows = oaSheetRows(user.id, ids.map(id => db.prepare('SELECT * FROM oa_buys WHERE id=? AND user_id=?').get(id, user.id)).filter(Boolean)); if (!rows) return fail(res, 400, 'Set your sheet columns first: Sheet setup.'); return send(res, 200, { ok: true, tsv: rows.map(x => x.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n') }); }
    if (limited('sheet:' + user.id, 60, 3600e3)) return fail(res, 429, 'Too many sheet requests. Try again in a few minutes.');
    const r = await oaToSheet(user.id, ids); if (!r.ok) return fail(res, 400, r.why); return send(res, 200, { ok: true, n: r.n });
  }
  if (p === '/api/sheet/settings' && m === 'PUT') {
    const b = await readJson(req);
    const cur = db.prepare('SELECT * FROM settings WHERE user_id=?').get(user.id) || {};
    let layout = cur.sheet_layout;
    if (b.layout && typeof b.layout === 'object') {
      const map = {}; const used = new Set();
      for (const [k, v] of Object.entries(b.layout.map || {})) { const c = Math.trunc(+v); if (/^[a-zA-Z]{2,12}$/.test(k) && c >= 1 && c <= 52) { if (used.has(c)) return fail(res, 400, 'Two fields are set to the same column. Give each field its own column.'); used.add(c); map[k] = c; } }
      if (!used.size) return fail(res, 400, 'Choose a column for at least one field');
      layout = JSON.stringify({ map, preset: str(b.layout.preset, 20), dateFormat: b.layout.dateFormat === 'iso' ? 'iso' : 'dmy', retailer: b.layout.retailer === 'domain' ? 'domain' : 'name', money: b.layout.money === 'gbp' ? 'gbp' : 'native' });
    }
    let urlv = cur.sheet_url || '';
    if (b.url !== undefined) { urlv = str(b.url, 300); if (urlv && !/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/.test(urlv)) return fail(res, 400, 'That link isn\'t an Apps Script web app link. It should start https://script.google.com/macros/s/ and end /exec'); }
    const tab = b.tab !== undefined ? str(b.tab, 100) : (cur.sheet_tab || '');
    const tabSns = b.tabSns !== undefined ? str(b.tabSns, 100) : (cur.sheet_tab_sns || '');
    const secret = cur.sheet_secret || ('hs_' + rand(18));
    db.prepare(`INSERT INTO settings(user_id,sheet_layout,sheet_url,sheet_tab,sheet_tab_sns,sheet_secret) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET sheet_layout=excluded.sheet_layout,sheet_url=excluded.sheet_url,sheet_tab=excluded.sheet_tab,sheet_tab_sns=excluded.sheet_tab_sns,sheet_secret=excluded.sheet_secret`)
      .run(user.id, layout || null, urlv, tab, tabSns, secret);
    return send(res, 200, { ok: true, secret });
  }
  if ((p === '/api/sheet/test' || p === '/api/sheet/send') && m === 'POST') {
    const cur = db.prepare('SELECT * FROM settings WHERE user_id=?').get(user.id) || {};
    if (!cur.sheet_url || !cur.sheet_secret) return fail(res, 400, 'Connect your Google Sheet first: Sheet setup, then paste the web app link.');
    if (!cur.sheet_tab) return fail(res, 400, 'Enter the tab name the rows should go into.');
    if (limited('sheet:' + user.id, 60, 3600e3)) return fail(res, 429, 'Too many sheet requests. Try again in a few minutes.');
    const b = await readJson(req, 4 * 1024 * 1024);
    const useTab = (b.kind === 'sns' && cur.sheet_tab_sns) ? cur.sheet_tab_sns : cur.sheet_tab;
    let body = { secret: cur.sheet_secret, tab: useTab, action: 'test' };
    if (p === '/api/sheet/send') {
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : []; const keys = Array.isArray(b.keys) ? b.keys.slice(0, 2000).map(k => str(k, 80)) : [];
      const cols = (Array.isArray(b.cols) ? b.cols : []).map(c => Math.trunc(+c)).filter(c => c >= 1 && c <= 52);
      if (!rows.length || rows.length !== keys.length || !cols.length) return fail(res, 400, 'Nothing to send');
      const clean = rows.map(r => (Array.isArray(r) ? r.slice(0, 52) : []).map(v => typeof v === 'number' && isFinite(v) ? v : str(v, 500)));
      body = { secret: cur.sheet_secret, tab: useTab, action: 'append', rows: clean, keys, cols, keyCol: cols.includes(Math.trunc(+b.keyCol)) ? Math.trunc(+b.keyCol) : cols[0] };
    }
    const sc = await sheetCall(user.id, cur, body); if (!sc.ok) return fail(res, sc.code, sc.why); const out = sc.out;
    if (p === '/api/sheet/send') {
      const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 2000).map(x => Math.trunc(+x)).filter(Number.isFinite);
      const st = db.prepare("UPDATE purchases SET status='added', status_at=? WHERE id=? AND user_id=?"); const t = now(); for (const id of ids) st.run(t, id, user.id);
      try { cogQueue(user.id, ids, 'Prep run'); } catch (e) { console.error('cog queue', e.message); }
    }
    return send(res, 200, out);
  }
  // ---- STK COG: SKUs waiting for their cost to go into STK, and filling STK's Update List ----
  if (p === '/api/listed' && m === 'GET') { // which of these ASINs are in your Amazon inventory (from the Seller API listings report)
    const asins = String(url.searchParams.get('asins') || '').toUpperCase().split(',').filter(a => /^[A-Z0-9]{10}$/.test(a)).slice(0, 200); const out = {};
    if (asins.length) try { for (const x of db.prepare('SELECT sku, asin, status, mkt, qty FROM sp_listings WHERE user_id=? AND asin IN (' + asins.map(() => '?').join(',') + ')').all(user.id, ...asins)) {
      const cur = out[x.asin]; const act = /active/i.test(x.status || '') && !/inactive/i.test(x.status || '');
      if (!cur || (act && !cur.active)) out[x.asin] = { sku: x.sku, status: x.status || '', mkt: x.mkt, active: act }; } } catch (e) { }
    let has = false; try { has = !!db.prepare('SELECT 1 FROM sp_listings WHERE user_id=? LIMIT 1').get(user.id); } catch (e) { } // no listings report yet: can't say what's missing
    return send(res, 200, { listed: out, connected: has });
  }
  if (p === '/api/cog' && m === 'GET') {
    const map = COG.cogMap(db, user.id, eurOf(user.id));
    const rows = db.prepare('SELECT * FROM cog_pending WHERE user_id=? AND (uploaded_at IS NULL OR uploaded_at > ?) ORDER BY added_at DESC, sku LIMIT 1000').all(user.id, new Date(Date.now() - 14 * 864e5).toISOString());
    const live = {}; try { for (const x of db.prepare("SELECT sku, asin, status FROM sp_listings WHERE user_id=? AND mkt='uk' AND asin IS NOT NULL").all(user.id)) { const cur = live[x.asin]; if (!cur || (/active/i.test(x.status || '') && !/active/i.test(cur.status || ''))) live[x.asin] = x; } } catch (e) { }
    return send(res, 200, { items: rows.map(r => { const e = map.get(r.sku) || {}; const a = r.asin || e.asin || r.sku.slice(-10); const L = live[a]; return { liveSku: L && String(L.sku).toUpperCase() !== r.sku.toUpperCase() ? L.sku : null, sku: r.sku, reason: r.reason, addedAt: r.added_at, uploadedAt: r.uploaded_at, asin: a, title: r.title || e.title || '', qty: r.qty ?? e.qty ?? 0, cog: r.cost ?? e.cogGbp ?? null, accounts: e.accounts ? e.accounts.size : 0 }; }) });
  }
  if (p === '/api/cog/fill' && m === 'POST') {
    const b = await readJson(req, 12 * 1024 * 1024);
    try { ship().ingestStk(user.id, COG.stkShipments(b.text)); ship().link(user.id); } catch (e) { console.error('stk shipments', e.message); } // STK's batches -> link runs first, then fill
    const F = ship().fillMap(user.id);
    const r = COG.fillUpdateList(b.text, COG.cogMap(db, user.id, eurOf(user.id)), { overwrite: b.overwrite === true, prepOnly: b.all !== true, links: F.links, runSkus: F.runSkus, runs: F.runs, shipDays: F.shipDays, match: cogMatch(user.id) });
    if (r.error) return fail(res, 400, r.error);
    delete r.report.shipDays; try { const v = ship().view(user.id); r.choose = v.waiting; } catch (e) { r.choose = 0; }
    return send(res, 200, r);
  }
  if (p === '/api/cog/runs' && m === 'GET') { let inb = null; try { inb = sp().inboundStatus(user.id); } catch (e) { inb = null; } return send(res, 200, { ...ship().view(user.id), inbound: inb, match: cogMatch(user.id) }); }
  if (p === '/api/cog/match' && m === 'POST') { const b = await readJson(req); db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(user.id); db.prepare('UPDATE settings SET cog_match=? WHERE user_id=?').run(b.on ? 1 : 0, user.id); return send(res, 200, { ok: true, match: cogMatch(user.id) }); }
  if (p === '/api/cog/inbound-sync' && m === 'POST') { const b = await readJson(req); const r = await sp().syncInbound(user.id, b.full === true); return r.ok ? send(res, 200, { ...r, ...ship().view(user.id) }) : fail(res, 400, r.error); }
  if (p === '/api/cog/shipment' && m === 'GET') { const id = str(url.searchParams.get('id'), 30).toUpperCase(); const sh = db.prepare('SELECT * FROM sp_inbound WHERE user_id=? AND shipment_id=?').get(user.id, id); if (!sh) return fail(res, 404, 'Shipment not known yet'); return send(res, 200, { shipment: sh, items: db.prepare('SELECT sku, shipped, received FROM sp_inbound_items WHERE user_id=? AND shipment_id=? ORDER BY sku').all(user.id, id) }); } // what the hub knows of one shipment
  if (p === '/api/cog/link' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, ship().choose(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/cog/unlink' && m === 'POST') { const b = await readJson(req); return send(res, 200, ship().unlink(user.id, b)); }
  if (p === '/api/cog/uploaded' && m === 'POST') {
    const b = await readJson(req); const t = now();
    const skus = Array.isArray(b.skus) ? b.skus.slice(0, 5000).map(x => str(x, 40)) : null;
    if (skus) { const st = db.prepare('UPDATE cog_pending SET uploaded_at=? WHERE user_id=? AND sku=? AND uploaded_at IS NULL'); for (const k of skus) st.run(t, user.id, k); }
    else db.prepare('UPDATE cog_pending SET uploaded_at=? WHERE user_id=? AND uploaded_at IS NULL').run(t, user.id);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/cog/add' && m === 'POST') { // add SKUs by hand (e.g. after keeping orders)
    const b = await readJson(req); const days = Math.min(60, Math.max(1, Math.trunc(+b.days || 7)));
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const ids = db.prepare("SELECT id FROM purchases WHERE user_id=? AND cancelled=0 AND COALESCE(order_date, substr(first_seen,1,10))>=?").all(user.id, since).map(r => r.id);
    return send(res, 200, { added: cogQueue(user.id, ids, b.reason ? str(b.reason, 40) : 'Added by hand', true) });
  }
  if (p === '/api/cog/list.csv' && m === 'GET') {
    const map = COG.cogMap(db, user.id, eurOf(user.id));
    const rows = db.prepare('SELECT sku, asin, qty, cost, day, title FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL ORDER BY sku').all(user.id).map(r => r.cost != null ? { sku: r.sku, asin: r.asin, title: r.title, qty: r.qty, cogGbp: r.cost, day: r.day } : map.get(r.sku) || { sku: r.sku, asin: r.sku.slice(-10) });
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="cog-for-stk-' + now().slice(0, 10) + '.csv"', 'Cache-Control': 'no-store' });
    return res.end('﻿' + COG.refCsv(rows));
  }
  if (p === '/api/deals' && m === 'GET') { const v = deals().view(user.id); try { v.storefronts = deals().sfView(user.id); } catch (e) { } if (!user.va) return send(res, 200, v); // a VA gets the deals and wrong matches only: no keys, webhook address, shops or rules to change
    return send(res, 200, { va: true, held: v.held, deals: v.deals, below: v.below, counts: v.counts, wrong: v.wrong, lessons: v.lessons, selfChk: v.selfChk, rules: { min_profit: v.rules.min_profit, min_roi: v.rules.min_roi } }); }
  if (p === '/api/deals/mark' && m === 'POST') { const b = await readJson(req); if (b.skipWord) deals().skipWord(user.id, b.skipWord); const r = deals().mark(user.id, Math.trunc(+b.id), b.status, b.reason); if (r) db.prepare('UPDATE deal_items SET marked_by=? WHERE id=? AND user_id=?').run(user.va ? user.vaName : 'you', Math.trunc(+b.id), user.id); return send(res, 200, { ok: !!r, review: r && r.review, fix: r && r.fix }); }
  if (p === '/api/deals/github' && m === 'POST') { const b = await readJson(req); try { await deals().ghSet(user.id, b); deals().ghTick().catch(() => {}); return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/import' && m === 'POST') { const b = await readJson(req); return send(res, 200, { ok: true, n: deals().importLeads(user.id, b.leads) }); }
  if (p === '/api/deals/finder' && m === 'POST') { const b = await readJson(req); try { deals().finderSet(user.id, b); if (b.runNow) { const n = await deals().finderRun(user.id, true); const f = deals().finderView(user.id); if (n == null) return fail(res, 400, f.last_error || 'The finder couldn\'t run'); return send(res, 200, { ok: true, made: n }); } return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/auto-edit' && m === 'GET') return send(res, 200, feed().autoEditView(user.id));
  if (p === '/api/auto-edit' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, feed().autoEditSet(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/approve' && m === 'POST') { const b = await readJson(req); const id = Math.trunc(+b.id); const ok = deals().approve(user.id, id); if (ok) db.prepare('UPDATE deal_items SET marked_by=? WHERE id=? AND user_id=?').run(user.va ? user.vaName : 'you', id, user.id); return ok ? send(res, 200, { ok: true }) : fail(res, 404, 'Not found'); }
  if (p === '/api/deals/unwrong' && m === 'POST') { const b = await readJson(req); const ok = deals().unwrong(user.id, Math.trunc(+b.id)); if (ok) { const id = Math.trunc(+b.id); setTimeout(() => deals().maybeAlertPub && deals().maybeAlertPub(user.id, id), 0); } return ok ? send(res, 200, { ok: true }) : fail(res, 404, 'Not found'); }
  if (p === '/api/deals/block' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); return send(res, 200, deals().brandBlock(user.id, b)); }
  if (p === '/api/deals/taste' && m === 'POST') { const b = await readJson(req, 8 * 1024 * 1024).catch(() => ({})); try { // learn from a leads sheet: a CSV you upload now, or the VA sheet's web app (re-read weekly)
      if (Array.isArray(b.brands)) { deals().taste.include(user.id, b.brands.map(x => String(x).slice(0, 40)).slice(0, 50)); return send(res, 200, { ok: true }); }
      if (b.csv) { const r = deals().taste.importCsv(user.id, String(b.csv).slice(0, 5e6), String(b.name || 'CSV').slice(0, 80)); return send(res, 200, { ok: true, leads: r.leads, bought: r.bought }); }
      if ('url' in b) { const u = String(b.url || '').trim(); if (u && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/.test(u)) return fail(res, 400, 'Paste the web app address ending in /exec (Deploy › Manage deployments)');
        db.prepare('UPDATE settings SET taste_url=?, taste_tab=?, taste_error=NULL, taste_read_at=NULL WHERE user_id=?').run(u || null, String(b.tab || 'Deals To Review').slice(0, 60), user.id);
        if (u) { const r = await deals().tasteRead(user.id, true); return send(res, 200, { ok: true, leads: r && r.leads, bought: r && r.bought }); } return send(res, 200, { ok: true }); }
      return fail(res, 400, 'Nothing to learn from'); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/ai-real-sales' && m === 'POST') { const b = await readJson(req); deals().rules(user.id); db.prepare('UPDATE deal_rules SET ai_real_sales=? WHERE user_id=?').run(b.on ? 1 : 0, user.id); return send(res, 200, { ok: true }); }
  if (p === '/api/deals/ai-auto' && m === 'POST') { const b = await readJson(req); deals().aiAuto(user.id, !!b.on); return send(res, 200, { ok: true }); }
  if (p === '/api/deals/ai' && m === 'POST') { const b = await readJson(req); try { await deals().aiSet(user.id, b.key); return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/rules' && m === 'PUT') { const b = await readJson(req); try { deals().setRules(user.id, b); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
  if (p === '/api/deals/test' && m === 'POST') { try { await deals().testAlert(user.id); return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/find' && m === 'GET') { if (user.va) return fail(res, 403, 'Not for VA logins'); return send(res, 200, { items: deals().find(user.id, url.searchParams.get('q')) }); }
  if (p === '/api/deals/bdtest' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); try { return send(res, 200, await deals().bdTest(user.id)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/argos' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); try { return send(res, 200, deals().argosSet(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/review-key' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); db.prepare("DELETE FROM sync_tokens WHERE user_id=? AND account_id='review'").run(user.id); /* one at a time: a new key replaces the old */ const tok = 'hub_' + rand(24); db.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(user.id, sha(tok), 'review', now()); return send(res, 200, { token: tok }); }
  if (p === '/api/deals/review-key' && m === 'DELETE') { if (user.va) return fail(res, 403, 'Not for VA logins'); db.prepare("DELETE FROM sync_tokens WHERE user_id=? AND account_id='review'").run(user.id); return send(res, 200, { ok: true }); }
  if (p === '/api/deals/review' && m === 'GET') { if (user.va) return fail(res, 403, 'Not for VA logins'); return send(res, 200, deals().reviewBatch(user.id, url.searchParams.get('n'))); }
  if (p === '/api/deals/review' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); return send(res, 200, await deals().reviewIn(user.id, b.items)); }
  if (p === '/api/deals/check' && m === 'POST') { if (user.va) return fail(res, 403, 'Not for VA logins'); const b = await readJson(req); try { return send(res, 200, deals().checkSet(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/share' && m === 'POST') { const b = await readJson(req); try { deals().shareSet(user.id, b.url); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
  if (p === '/api/deals/webhook' && m === 'POST') { const b = await readJson(req); try { deals().webhookSet(user.id, b.url); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
  if (p === '/api/deals/keepa' && m === 'POST') { const b = await readJson(req); try { const left = await deals().keepaSet(user.id, b.key); return send(res, 200, { ok: true, tokens: left }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/deals/discord' && m === 'POST') { const b = await readJson(req); try { await deals().discordSet(user.id, b); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
  if (p === '/api/deals/source' && m === 'POST') { const b = await readJson(req); try { deals().source(user.id, b); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
  if (p === '/api/rebuy/oa/skip' && m === 'POST') { const b = await readJson(req); mail().skipOA(user.id, Math.trunc(+b.id)); return send(res, 200, { ok: true }); }
  if (p === '/api/rebuy/oa' && m === 'GET') { // OA past leads + shop orders not logged as OA buys yet
    let v = { leads: [] }; try { oa(); v.leads = db.prepare('SELECT * FROM oa_leads WHERE user_id=? ORDER BY profitable DESC, checked_at DESC').all(user.id); } catch (e) { }
    let un = []; try { un = mail().unloggedOA(user.id, 14); } catch (e) { }
    return send(res, 200, { leads: (v.leads || []).map(l => ({ id: l.id, url: l.url, retailer: l.retailer, title: l.title, variant: l.variant, asin: l.asin, buyCog: l.buy_cog, unbought: !!l.unbought, estCog: l.est_cog, price: l.price, buyable: l.buyable, profitable: l.profitable, checkedAt: l.checked_at, paused: !!l.paused, alertedAt: l.alerted_at })), unlogged: un });
  }
  if (p === '/api/rebuy') { // the Re-buy watch: one-off buys to alert on when Amazon is back at your price
    if (m === 'GET') return send(res, 200, { list: feed().rebuyList(user.id) });
    if (m === 'POST') { const b = await readJson(req); try { feed().rebuyAdd(user.id, b); } catch (e) { return fail(res, 400, e.message); } return send(res, 200, { ok: true }); }
    if (m === 'PUT') { const b = await readJson(req); feed().rebuySet(user.id, Math.trunc(+b.id), b.target); return send(res, 200, { ok: true }); }
    if (m === 'DELETE') { feed().rebuyDel(user.id, Math.trunc(+url.searchParams.get('id'))); return send(res, 200, { ok: true }); }
  }
  if (p === '/api/feed-alerts/done-all' && m === 'POST') return send(res, 200, { ok: true, n: feed().doneAll(user.id) });
  if (p === '/api/feed-alerts/autoedit' && m === 'POST') { const b = await readJson(req); const r = feed().autoEditAlert(user.id, Math.trunc(+b.id)); return r.error ? fail(res, 400, r.error + (r.off && r.off.length ? '' : '')) : send(res, 200, r); }
  if (p === '/api/feed-alerts/done' && m === 'POST') { const b = await readJson(req); return feed().done(user.id, Math.trunc(+b.id), b.undo === true) ? send(res, 200, { ok: true }) : fail(res, 404, 'Alert not found'); }
  if (p === '/api/alerts-all' && m === 'GET') { // every kind of alert in one list, last 7 days, newest first
    const since = new Date(Date.now() - 7 * 864e5).toISOString(); const out = []; const AMZ = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
    const T = { rebuy: 'Buy again', price: 'Sub price drop', promo: 'New promotion', replen: 'Replen · promo live', limit: 'Max qty', priceup: 'Price up', promoend: 'Promotion ended', amazonout: 'Amazon not selling', amazonback: 'Amazon back in stock' };
    const titles = new Map(); try { for (const r of db.prepare("SELECT items FROM purchases WHERE user_id=? ORDER BY id DESC LIMIT 3000").all(user.id)) { let it = []; try { it = JSON.parse(r.items || '[]'); } catch (e) { } for (const i of it) if (i.asin && i.title && !titles.has(i.asin)) titles.set(i.asin, i.title); } } catch (e) { }
    try { for (const r of db.prepare('SELECT id, at, type, asin, domain, data, done_at FROM feed_alerts WHERE user_id=? AND at>? ORDER BY id DESC LIMIT 300').all(user.id, since)) { let d = {}; try { d = JSON.parse(r.data); } catch (e) { }
      const c = r.domain === 'uk' ? '£' : '€'; out.push({ kind: ['price', 'rebuy'].includes(r.type) ? 'price' : 'promo', type: r.type, domain: r.domain, data: r.type === 'replen' ? { deliveries: d.deliveries || [], accountIds: d.accountIds || [] } : undefined, at: r.at, open: !r.done_at, tag: T[r.type] || r.type, region: r.domain !== 'uk' ? r.domain.toUpperCase() : '', title: titles.get(r.asin) || r.asin, asin: r.asin,
        line: r.type === 'price' || r.type === 'rebuy' ? 'now ' + c + (+d.price || 0).toFixed(2) + (d.drop ? ' · down ' + c + (+d.drop).toFixed(2) : '') + (d.accounts ? ' · ' + d.accounts.slice(0, 3).join(', ') : '') : d.promo ? String(d.promo).slice(0, 90) : r.type === 'limit' ? 'max qty ' + d.maxQty : '', go: 'alerts', link: 'https://www.amazon.' + AMZ[r.domain] + '/dp/' + r.asin }); } } catch (e) { }
    try { for (const r of db.prepare('SELECT id, title, retailer, url, alerted_at, alerted_price, buy_price FROM oa_leads WHERE user_id=? AND alerted_at>? ORDER BY alerted_at DESC LIMIT 100').all(user.id, since))
      out.push({ kind: 'oa', at: r.alerted_at, open: true, tag: 'OA re-buy', title: r.title || r.url, line: (r.retailer ? r.retailer + ' · ' : '') + '£' + (+r.alerted_price || 0).toFixed(2) + (r.buy_price ? ' (you paid £' + (+r.buy_price).toFixed(2) + ')' : ''), go: 'oa', link: r.url }); } catch (e) { }
    try { for (const r of db.prepare("SELECT id, title, amz_title, asin, url, price, profit, roi, status, alerted_at FROM deal_items WHERE user_id=? AND alerted_at>? ORDER BY alerted_at DESC LIMIT 150").all(user.id, since))
      out.push({ kind: 'deal', at: r.alerted_at, open: r.status === 'new', tag: 'Deal', title: r.title || r.amz_title, asin: r.asin, line: '£' + (+r.price || 0).toFixed(2) + (r.profit != null ? ' · profit £' + (+r.profit).toFixed(2) : '') + (r.roi != null ? ' · ROI ' + Math.round(r.roi) + '%' : '') + (r.status !== 'new' ? ' · ' + r.status : ''), go: 'deals', link: r.url }); } catch (e) { }
    try { for (const r of db.prepare("SELECT batch, asin, domain, MIN(created_at) at, COUNT(*) n, SUM(status='done') ok, SUM(done_at IS NULL) waiting FROM sell_actions WHERE user_id=? AND kind='sns_seller' AND opt='reprice' AND created_at>? GROUP BY batch ORDER BY at DESC LIMIT 100").all(user.id, since))
      out.push({ kind: 'auto', at: r.at, open: r.waiting > 0 || r.ok < r.n - r.waiting, tag: 'Auto-edit', region: r.domain !== 'uk' ? r.domain.toUpperCase() : '', title: titles.get(r.asin) || r.asin, asin: r.asin, line: r.ok + ' of ' + r.n + ' switched' + (r.waiting ? ' · ' + r.waiting + ' waiting' : '') + (r.n - r.ok - r.waiting > 0 ? ' · ' + (r.n - r.ok - r.waiting) + ' to edit by hand' : ''), go: 'alerts' }); } catch (e) { }
    out.sort((a, b) => String(b.at).localeCompare(String(a.at))); return send(res, 200, { list: out.slice(0, 400) });
  }
  if (p === '/api/replen-settings') { if (m === 'GET') return send(res, 200, feed().getReplenCfg(user.id)); if (m === 'PUT') { const b = await readJson(req); try { return send(res, 200, feed().setReplenCfg(user.id, b)); } catch (e) { return fail(res, 400, e.message); } } }
  if (p === '/api/feed-alerts' && m === 'GET') { const f = feed(); const s0 = f.status(); return send(res, 200, { coverage: f.coverage(user.id), watch: f.watchStatus(user.id), remindMin: s0.remindMin, live: s0.live, lastAt: s0.lastAt, watched: f.watchedFor(user.id), alerts: f.alertsFor(user.id), promos: (() => { try { return f.promoLog(user.id); } catch (e) { return []; } })(), admin: !!user.is_admin, wording: user.is_admin ? f.wordingList() : [] }); }
  if (p === '/api/admin/feed/wording' && m === 'POST' && user.is_admin) { const b = await readJson(req); return feed().decideWording(b.template, b.verdict) ? send(res, 200, { ok: true }) : fail(res, 400, 'Unknown wording'); }
  if (p === '/api/admin/feed' && user.is_admin) {
    if (m === 'GET') { const s0 = feed().status(); if (!s0.key) { feed().newKey(); } return send(res, 200, { ...feed().status(), url: 'https://' + (req.headers['x-forwarded-host'] || req.headers.host) + '/api/feed' }); }
    if (m === 'PUT') { const b = await readJson(req); feed().setCfg(b); return send(res, 200, { ok: true }); }
  }
  if (p === '/api/admin/feed/key' && m === 'POST' && user.is_admin) return send(res, 200, { key: feed().newKey() });
  if (p === '/api/admin/feed/test' && m === 'POST' && user.is_admin) { const r = feed().test(user.id); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  // ---- OA buys and past leads ----
  if (p === '/api/oa' && m === 'GET') return send(res, 200, { ...oa().view(user.id), checkReq: portal().leadsReq(user.id), checkRunning: !!portal().leadsOnly(user.id), portalSeen: metaGet('portal_seen_' + user.id) || null });
  if (p === '/api/oa/check-now' && m === 'POST') { const b = await readJson(req); const ids = Array.isArray(b.ids) ? b.ids.map(x => Math.trunc(+x)).filter(Number.isFinite) : null; portal().leadsNow(user.id, ids); return send(res, 200, { ok: true }); }
  if (p === '/api/invoices' && m === 'GET') return send(res, 200, inv().view(user.id));
  if (p === '/api/invoices/coverage' && m === 'GET') return send(res, 200, inv().coverage(user.id));
  if (p === '/api/invoices/search' && m === 'GET') return send(res, 200, inv().search(user.id, url.searchParams.get('q'), eurOf(user.id)));
  if (p === '/api/invoices/pdf' && m === 'GET') { const f = inv().fileOf(user.id, url.searchParams.get('id')); if (!f) return fail(res, 404, 'Invoice not found');
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="' + f.name.replace(/[^\w.-]/g, '-') + '"', 'Cache-Control': 'no-store' }); return fs.createReadStream(f.path).pipe(res); }
  if (p === '/api/invoices/sorter' && m === 'GET') return send(res, 200, { accounts: inv().sortView(user.id), cfg: inv().cfgOf(user.id) });
  if (p === '/api/invoices/match' && m === 'POST') { const b = await readJson(req, 2 * 1024 * 1024); return send(res, 200, { accounts: inv().match(user.id, b.orderIds) }); }
  if (p === '/api/invoices/known' && m === 'GET') return send(res, 200, { numbers: inv().known(user.id, str(url.searchParams.get('account'), 40)) });
  if (p === '/api/invoices/record' && m === 'POST') { const r = inv().record(user.id, await readJson(req, 4 * 1024 * 1024)); return send(res, r.ok ? 200 : 400, r); }
  if (p === '/api/purchases/qty' && m === 'POST') { // set the units of one item in one order yourself; every COG in the hub then uses it
    const b = await readJson(req); const q = Math.trunc(+b.qty); const asin = String(b.asin || '').toUpperCase();
    if (!(q >= 1 && q <= 5000) || !/^[A-Z0-9]{10}$/.test(asin)) return fail(res, 400, 'Enter a quantity from 1 to 5000');
    const r = db.prepare('SELECT id, items FROM purchases WHERE id=? AND user_id=?').get(+b.purchaseId, user.id); if (!r) return fail(res, 404, 'Order not found');
    let it = []; try { it = JSON.parse(r.items || '[]'); } catch (e) {} let hit = false;
    it = it.map(i => i.asin === asin ? (hit = true, { ...i, qty: q, qtyManual: q }) : i); if (!hit) return fail(res, 404, 'That item isn\'t in this order');
    db.prepare('UPDATE purchases SET items=?, updated_at=? WHERE id=?').run(JSON.stringify(it), now(), r.id); return send(res, 200, { ok: true });
  }
  // ---------- mail: your mailboxes, orders placed, invoices, out for delivery ----------
  if (p === '/api/mail/ms/start' && m === 'POST') { const b = await readJson(req); try { const r = mail().msStart(user.id, b, msRedirect(req));
      res.setHeader('Set-Cookie', 'hub_ms=' + r.nonce + '; Path=/api/mail/ms; HttpOnly; SameSite=Lax; Max-Age=900' + (CFG.secureCookies ? '; Secure' : '')); return send(res, 200, { url: r.url }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/mail/ms/config' && m === 'POST') { if (!user.is_admin) return fail(res, 403, 'Only the hub owner can change this'); const b = await readJson(req); try { return send(res, 200, mail().msSetCfg(b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/mail/mailboxes' && m === 'GET') return send(res, 200, { ms: { configured: mail().msCfg().configured, clientId: user.is_admin ? mail().msCfg().clientId : '', admin: !!user.is_admin, redirect: msRedirect(req) }, mailboxes: mail().list(user.id), providers: Object.fromEntries(Object.entries(mail().PROVIDERS).map(([k, v]) => [k, { name: v.name, host: v.host, help: v.help }])) });
  if (p === '/api/mail/mailboxes' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, await mail().save(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/mail/mailbox' && m === 'POST') { const b = await readJson(req); const id = +b.id;
    if (b.action === 'enable' || b.action === 'pause') return send(res, 200, { ok: mail().setEnabled(user.id, id, b.action === 'enable') });
    if (b.action === 'rename') return send(res, 200, { ok: mail().rename(user.id, id, b.label) });
    if (b.action === 'personal' || b.action === 'business') return send(res, 200, { ok: mail().setMailboxPersonal(user.id, id, b.action === 'personal') });
    if (b.action === 'remove') return send(res, 200, { ok: mail().remove(user.id, id) });
    if (b.action === 'reread') return send(res, 200, await mail().reread(user.id, id));
    if (b.action === 'check') { if (!db.prepare('SELECT 1 FROM mailboxes WHERE id=? AND user_id=?').get(id, user.id)) return fail(res, 404, 'Mailbox not found'); return send(res, 200, await mail().checkOne(id)); }
    return fail(res, 400, 'Unknown action'); }
  if (p === '/api/mail/senders' && m === 'GET') return send(res, 200, { senders: mail().senders(user.id), autolog: mail().autolog(user.id) });
  if (p === '/api/mail/clean' && m === 'POST') { const b = await readJson(req);
    if (limited('clean:' + user.id, 120, 3600e3)) return fail(res, 429, 'That\'s a lot of clean-up in one hour. Try again a bit later.');
    try {
      if (b.action === 'scan') return send(res, 200, await mail().scanSenders(user.id, +b.mailboxId));
      if (b.action === 'unsub') return send(res, 200, await mail().unsubscribe(user.id, +b.mailboxId, b.email));
      if (b.action === 'trash') return send(res, 200, await mail().trashSender(user.id, +b.mailboxId, b.email));
      if (b.action === 'rule') return send(res, 200, mail().setRule(user.id, +b.mailboxId, b.email, !!b.on));
      if (b.action === 'restore') return send(res, 200, await mail().restore(user.id, +b.id));
    } catch (e) { return fail(res, 400, e.message); }
    return fail(res, 400, 'Unknown action'); }
  if (p === '/api/mail/business' && m === 'GET') return send(res, 200, mail().overview(user.id));
  if (p === '/api/mail/overview' && m === 'GET') { const M = mail(); return send(res, 200, { orders: M.orders(user.id, { days: url.searchParams.get('days') }), deliveries: M.deliveries(user.id), followUp: M.followUp(user.id), messages: M.messages(user.id, { kind: url.searchParams.get('kind') }), invoices: M.invoices(user.id), mailboxes: M.list(user.id), filters: M.filters(user.id) }); }
  if (p === '/api/mail/chase' && m === 'GET') { const d = mail().chaseDraft(user.id, url.searchParams.get('id')); return d ? send(res, 200, d) : fail(res, 404, 'Order not found'); }
  if (p === '/api/mail/chase' && m === 'POST') { const b = await readJson(req); try { if (b.contact !== undefined) return send(res, 200, mail().setContact(user.id, +b.id, b.contact)); return send(res, 200, { ok: mail().setChased(user.id, +b.id, !!b.undo) }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/mail/order-emails' && m === 'GET') return send(res, 200, { emails: mail().orderEmails(user.id, url.searchParams.get('id')) });
  if (p === '/api/mail/filter' && m === 'POST') { const b = await readJson(req); try { if (b.action === 'remove') return send(res, 200, { ok: mail().removeFilter(user.id, b.id) }); return send(res, 200, mail().addFilter(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/mail/order' && m === 'POST') { const b = await readJson(req); if (b.personal !== undefined) return send(res, 200, mail().setOrderPersonal(user.id, +b.id, b.personal == null ? null : !!b.personal, !!b.always)); if (b.status) return send(res, 200, { ok: mail().setStatus(user.id, +b.id, String(b.status)) }); return send(res, 200, { ok: mail().setDone(user.id, +b.id, !!b.done) }); }
  if (p === '/api/mail/file' && m === 'GET') {
    const f = mail().file(user.id, url.searchParams.get('id')); if (!f) return fail(res, 404, 'File not found');
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': (url.searchParams.get('view') ? 'inline' : 'attachment') + "; filename=\"" + f.name.replace(/[^\x20-\x7e]/g, '-').replace(/"/g, '') + "\"; filename*=UTF-8''" + encodeURIComponent(f.name), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    return fs.createReadStream(f.path).pipe(res);
  }
  if (p === '/api/sns/upcoming' && m === 'GET') return send(res, 200, sell().upcoming(user.id));
  if (p === '/api/sns/item' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, sell().snsItem(user.id, str(b.accountId, 40), str(b.sid, 120), String(b.mode || ''))); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/prep' && m === 'GET') return send(res, 200, prep().view(user.id));
  if (p === '/api/prep/opts' && m === 'POST') { try { return send(res, 200, prep().setOpts(user.id, await readJson(req))); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/prep/decide' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, prep().decide(user.id, b.keys, b.decision === 'keep' || b.decision === 'cancel' ? b.decision : null)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/prep/cancel' && m === 'POST') { const b = await readJson(req); return send(res, 200, prep().cancel(user.id, b.keys)); }
  if (p === '/api/prep/retry' && m === 'POST') { const b = await readJson(req); return send(res, 200, prep().retry(user.id, b.keys)); }
  if (p === '/api/prep/prices' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, await prep().prices(user.id, b.asins)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/prep/final' && m === 'POST') { const b = await readJson(req); return send(res, 200, { rows: prep().finalRows(user.id, b.keys) }); }
  if (p === '/api/prep/finalise' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, await prep().finalise(user.id, b.keys)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/prep/clear' && m === 'POST') { const b = await readJson(req); return send(res, 200, prep().clear(user.id, b.keys)); }
  if (p === '/api/prep/unclear' && m === 'POST') { const b = await readJson(req); return send(res, 200, prep().unclear(user.id, b.keys)); }
  if (p === '/api/sell' && m === 'GET') { const v = sell().view(user.id); try { v.stock = sp().stockMap(user.id); } catch (e) { v.stock = null; } return send(res, 200, v); }
  // Amazon Selling Partner API (each user's own seller app)
  if (p === '/api/sp' && m === 'GET') return send(res, 200, sp().view(user.id, url.searchParams.get('mkt')));
  if (p === '/api/sp/creds' && m === 'POST') { const r = sp().saveCreds(user.id, await readJson(req)); if (!r.ok) return fail(res, 400, r.error); const t = await sp().test(user.id).catch(e => ({ ok: false, error: e.message })); return send(res, 200, { ok: true, test: t }); }
  if (p === '/api/sp/creds' && m === 'DELETE') return send(res, 200, sp().forget(user.id));
  if (p === '/api/sp/test' && m === 'POST') { const t = await sp().test(user.id).catch(e => ({ ok: false, error: e.message })); return send(res, 200, t); }
  if (p === '/api/sp/sync' && m === 'POST') { const r = sp().sync(user.id, 'manual'); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  if (p === '/api/sp/price' && m === 'POST') { const r = sp().setPrice(user.id, await readJson(req)); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  if (p === '/api/sp/skip' && m === 'POST') { const b = await readJson(req); return send(res, 200, sp().skip(user.id, b.asin, !!b.undo)); }
  if (p === '/api/sp/buybox' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, await sp().buyBox(user.id, b.mkt, b.asins)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/sp/inspect' && m === 'POST') { try { return send(res, 200, await sp().inspect(user.id, await readJson(req))); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/sp/refix' && m === 'POST') { try { const r = await sp().refix(user.id, await readJson(req)); return send(res, 200, r); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/sp/offers' && m === 'POST') { const r = await sp().offers(user.id, await readJson(req)); return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  if (p === '/api/feed-alerts/orders' && m === 'GET') { // a promotion alert: the pending orders for that ASIN on the alert's accounts, to revise payment on
    const r = db.prepare("SELECT asin, domain, data FROM feed_alerts WHERE id=? AND user_id=? AND type='promo'").get(Math.trunc(+url.searchParams.get('id')), user.id); if (!r) return fail(res, 404, 'Alert not found');
    let d = {}; try { d = JSON.parse(r.data); } catch (e) {}
    const ids = new Set([...(d.per || []).map(x => x.accountId), ...(d.deliveries || []).map(x => x.accountId), ...(d.accountIds || [])].filter(Boolean));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
    const orders = sell().snsTools(user.id, r.asin).orders.filter(o => ids.has(o.accountId) && o.domain === r.domain && (!o.arrive || o.arrive >= today));
    return send(res, 200, { asin: r.asin, orders });
  }
  if (p === '/api/sns-tools' && m === 'GET') return send(res, 200, sell().snsTools(user.id, url.searchParams.get('asin')));
  if (p === '/api/sell/handdone' && m === 'POST') { const b = await readJson(req); const ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(Number).filter(Boolean).slice(0, 200); for (const i of ids) db.prepare("UPDATE sell_actions SET status='by_hand' WHERE id=? AND user_id=? AND kind='sns_seller'").run(i, user.id); return send(res, 200, { ok: true, n: ids.length }); } // you edited it yourself: clears it from Do today
  if (p === '/api/sell/plan' && m === 'POST') { const b = await readJson(req); const names = Object.fromEntries(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(user.id).map(a => [a.id, a.email || a.label])); return send(res, 200, { plan: sell().plan(user.id, str(b.asin, 10), b.snsMode === 'cancel' ? 'cancel' : 'skip', b.accountId ? str(b.accountId, 60) : null).map(x => ({ ...x, account: names[x.accountId] || x.accountId })) }); }
  if (p === '/api/sell/decide' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, sell().decide(user.id, str(b.asin, 10), b.decision, { snsMode: b.snsMode === 'cancel' ? 'cancel' : 'skip', expect: b.expect, accountId: b.accountId ? str(b.accountId, 60) : null })); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/subs' && m === 'GET') return send(res, 200, { accounts: sell().allSubs(user.id) });
  if (p === '/api/subs/cancel' && m === 'POST') { const b = await readJson(req); try { return send(res, 200, sell().cancelSubs(user.id, b)); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/sell/retry' && m === 'POST') { const b = await readJson(req); return send(res, 200, sell().retry(user.id, { asin: b.asin ? str(b.asin, 10) : null, accountId: b.accountId ? str(b.accountId, 60) : null })); }
  if (p === '/api/sell/undo' && m === 'POST') { const b = await readJson(req); return send(res, 200, sell().undo(user.id, str(b.asin, 10))); }
  if (p === '/api/invoices/settings' && m === 'PUT') { try { inv().setCfg(user.id, await readJson(req)); return send(res, 200, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/invoices/build' && m === 'POST') { // build (or rebuild) one account's PDF for a period now, even a period still running
    const b = await readJson(req); const a = db.prepare('SELECT id, label FROM accounts WHERE id=? AND user_id=?').get(str(b.accountId, 40), user.id); if (!a) return fail(res, 404, 'Account not found');
    const per = inv().periodOf(inv().cfgOf(user.id), /^\d{4}-\d{2}-\d{2}$/.test(b.start || '') ? b.start : now().slice(0, 10));
    try { const r = await inv().build(user.id, a.id, per.start, per.end); let drive = null; if (b.drive) { try { await inv().toDrive(user.id, a.id, a.label, r); drive = 'saved'; } catch (e) { drive = e.message; } } return send(res, 200, { ok: true, name: r.name, invoices: r.invoices, missing: r.missing, drive }); }
    catch (e) { return fail(res, 400, e.message); }
  }
  if (p === '/api/invoices/file' && m === 'GET') {
    const f = inv().bundleFile(user.id, str(url.searchParams.get('account'), 40), str(url.searchParams.get('start'), 10)); if (!f) return fail(res, 404, 'Not built yet');
    res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': "attachment; filename=\"" + f.name.replace(/[^\x20-\x7e]/g, '-') + "\"; filename*=UTF-8''" + encodeURIComponent(f.name), 'Cache-Control': 'no-store' });
    return fs.createReadStream(f.path).pipe(res);
  }
  if (p === '/api/oa/buy' && m === 'POST') { const b = await readJson(req); const r = oa().capture(user.id, b); if (r.ok) try { portal().addRetailer(user.id, b.url, null, 'oa'); } catch (e) { } return r.ok ? send(res, 200, r) : fail(res, 400, r.error); }
  if (p === '/api/oa/buy' && m === 'DELETE') { oa().deleteBuy(user.id, url.searchParams.get('id')); return send(res, 200, { ok: true }); }
  if (p === '/api/oa/lead' && m === 'POST') { oa().editLead(user.id, await readJson(req)); return send(res, 200, { ok: true }); }
  if (p === '/api/oa/basket' && m === 'POST') { const b = await readJson(req); oa().setBasketTest(user.id, str(b.domain, 80), !!b.on); return send(res, 200, { ok: true }); }
  // ---- discount portals (OA › Portal offers) ----
  if (p === '/api/portal' && m === 'GET') { const W = WATCH_INFO[user.id] || {}; watchRoleEnsure(); const R = Object.fromEntries(db.prepare('SELECT iid, role FROM watch_roles WHERE user_id=?').all(user.id).map(r => [r.iid, r.role])); const since = new Date(Date.now() - 864e5).toISOString(); const ev = db.prepare("SELECT iid, COUNT(*) n FROM watch_events WHERE user_id=? AND kind='blocked' AND at>=? GROUP BY iid").all(user.id, since); const blk = r => ev.filter(e => (R[e.iid] === 'test') === r).reduce((a, e) => a + e.n, 0); const T = Object.values(W).find(v => v.test && Date.now() - v.at < 60 * 60e3); const fastTest = feed().fastView(user.id) || (T ? {} : null); if (fastTest) Object.assign(fastTest, { live: !!T, lapMin: T ? T.lapMin : null, items: T ? T.items : null, loopLapMin: Object.values(W).filter(v => !v.test && v.lapMin && Date.now() - v.at < 60 * 60e3).map(v => v.lapMin), blocksTest: blk(true), blocksLoops: blk(false) }); const loops = Object.entries(W).filter(([k, v]) => !v.test && Date.now() - v.at < 60 * 60e3).map(([k, v]) => ({ profile: k, loop: v.loop, of: v.of, items: v.items, lapStarted: new Date(v.at).toISOString(), lastLapMin: v.lapMin })).sort((a, b) => a.loop - b.loop); return send(res, 200, { ...portal().view(user.id), watchLoops: loops, fastTest }); }
  if (p === '/api/portal/retailer' && m === 'POST') { const b = await readJson(req); if (b.remove) { portal().removeRetailer(user.id, str(b.domain, 80)); return send(res, 200, { ok: true }); } const r = portal().addRetailer(user.id, str(b.link || b.domain, 500), str(b.name, 60), 'manual'); return r ? send(res, 200, { ok: true, ...r }) : fail(res, 400, 'That isn\'t a shop web address'); }
  if (p === '/api/portal/check-now' && m === 'POST') { portal().checkNow(user.id); return send(res, 200, { ok: true }); }
  if (p === '/api/portal/times' && m === 'PUT') { const b = await readJson(req); portal().setTimes(user.id, b.times); return send(res, 200, { ok: true }); }
  if (p === '/api/portal/connect' && m === 'POST') { db.prepare("DELETE FROM sync_tokens WHERE user_id=? AND account_id='portal' AND id NOT IN (SELECT id FROM sync_tokens WHERE user_id=? AND account_id='portal' ORDER BY id DESC LIMIT 2)").run(user.id, user.id); /* up to two Discount profiles (they split the Amazon watch): a third replaces the oldest */ const tok = 'hub_' + rand(24); db.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(user.id, sha(tok), 'portal', now()); return send(res, 200, { token: tok, key: 'portal' }); }
  if (p === '/api/sourcing/connect' && m === 'POST') { // a sourcing-only browser: can add OA buys and monitors, nothing else (no syncs, no loops)
    // up to 3 sourcing browsers at once (laptop, PC, …), each with its own code: a 4th replaces the one used longest ago
    const srcs = db.prepare("SELECT id FROM sync_tokens WHERE user_id=? AND account_id='sourcing' ORDER BY COALESCE(last_used, created_at) DESC").all(user.id);
    for (const r of srcs.slice(2)) db.prepare('DELETE FROM sync_tokens WHERE id=?').run(r.id);
    const tok = 'hub_' + rand(24);
    db.prepare('INSERT INTO sync_tokens(user_id,hash,account_id,created_at) VALUES(?,?,?,?)').run(user.id, sha(tok), 'sourcing', now()); return send(res, 200, { token: tok, key: 'sourcing' });
  }
  if (p === '/api/sync-token' && m === 'POST') {
    const tok = 'hub_' + rand(24); db.prepare('UPDATE users SET sync_token_hash=? WHERE id=?').run(sha(tok), user.id); return send(res, 200, { token: tok });
  }

  // admin: invites and users
  if (p.startsWith('/api/admin/')) {
    if (!user.is_admin) return fail(res, 403, 'Admins only');
    if (p === '/api/admin/invites' && m === 'GET') return send(res, 200, { invites: db.prepare('SELECT i.code,i.note,i.created_at,i.used_at,u.username used_by FROM invites i LEFT JOIN users u ON u.id=i.used_by ORDER BY i.created_at DESC LIMIT 200').all() });
    if (p === '/api/admin/invites' && m === 'POST') {
      const b = await readJson(req); const code = rand(9).replace(/[_-]/g, 'z').toUpperCase().slice(0, 12).replace(/(.{4})(?=.)/g, '$1-');
      db.prepare('INSERT INTO invites(code,created_by,note,created_at) VALUES(?,?,?,?)').run(code, user.id, str(b.note, 80), now()); return send(res, 200, { code });
    }
    const im = /^\/api\/admin\/invites\/([A-Z0-9-]+)$/.exec(p);
    if (im && m === 'DELETE') { db.prepare('DELETE FROM invites WHERE code=? AND used_by IS NULL').run(im[1]); return send(res, 200, { ok: true }); }
    if (p === '/api/admin/backup' && m === 'GET') return send(res, 200, { drive: +metaGet('backup_drive_user') === user.id, driveLast: metaGet('backup_drive_last') || null, webhook: metaGet('backup_webhook') || '', dir: metaGet('backup_dir') || '', last: metaGet('backup_last') || '', lastOff: metaGet('backup_last_off') || '', lastErr: metaGet('backup_last_err') || '' });
    if (p === '/api/admin/backup/key' && m === 'POST') { // your backup key, to keep in your password manager: without it the off-server copies can't be opened
      const b = await readJson(req); const u = db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
      if (!u.totp_secret || !totpCheck(u.totp_secret, b.code, null)) return fail(res, 400, 'Enter the current 6-digit code from your authenticator app');
      return send(res, 200, { key: SECU().backupKey().toString('hex') }, { 'Cache-Control': 'no-store' }); }
    if (p === '/api/admin/backup' && m === 'PUT') {
      const b = await readJson(req); const w = str(b.webhook, 300); const d = str(b.dir, 300);
      if (w && !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/.test(w)) return fail(res, 400, 'That isn\'t a Discord webhook link');
      if (d && !(path.isAbsolute(d) && fs.existsSync(d) && fs.statSync(d).isDirectory())) return fail(res, 400, 'That folder doesn\'t exist on the server. Use a full path such as G:\\My Drive\\Hub backups');
      metaSet('backup_webhook', w); metaSet('backup_dir', d); if (b.drive !== undefined) metaSet('backup_drive_user', b.drive ? String(user.id) : ''); return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/update' && m === 'POST') { // install a hub update from the hub itself (the amazon-hub zip from Claude): unzip, copy over, update HubAIO on this server, restart
      const og = String(req.headers.origin || ''); if (og && og.replace(/^https?:\/\//, '') !== String(req.headers.host || '')) return fail(res, 403, 'Wrong origin');
      if (process.platform !== 'win32') return fail(res, 400, 'In-hub updates only work on the Windows VPS');
      const buf = await readBody(req, 120 * 1024 * 1024); if (buf.length < 1000 || buf[0] !== 0x50 || buf[1] !== 0x4B) return fail(res, 400, 'That isn\'t a zip file');
      const dir = path.join(CFG.dataDir, 'updates'); fs.mkdirSync(dir, { recursive: true }); const zf = path.join(dir, 'amazon-hub-' + Date.now() + '.zip'); fs.writeFileSync(zf, buf);
      for (const x of fs.readdirSync(dir).filter(x => /^amazon-hub-\d+\.zip$/.test(x)).sort().reverse().slice(3)) { try { fs.unlinkSync(path.join(dir, x)); } catch (e) { } }
      try { await backup(true); } catch (e) { } // a fresh backup first, just in case
      const out = await new Promise(resolve => require('node:child_process').execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'self-update.ps1'), '-Zip', zf, '-Dest', __dirname], { timeout: 180000, windowsHide: true }, (err, so, se) => resolve(String(so || '') + (err && !/OK /.test(String(so)) ? ' ' + (se || err.message) : ''))));
      const ok = /^OK (\S+) (\d+)/m.exec(out);
      if (!ok) return fail(res, 500, 'Update not installed: ' + (/FAIL (.*)/.exec(out) || [, out.trim().slice(0, 300)])[1]);
      console.log('Self-update to ' + ok[1] + ': restarting');
      send(res, 200, { ok: true, version: ok[1], hubaio: +ok[2] });
      setTimeout(() => process.exit(0), 1500); return; // the one-off task starts the hub again about 20 seconds later
    }
    if (p === '/api/admin/backup/run' && m === 'POST') { const r = await backup(true); return r.ok ? send(res, 200, r) : fail(res, 500, r.error); }
    if (p === '/api/admin/backup/download' && m === 'GET') {
      const f = latestBackup(); if (!f) return fail(res, 404, 'No backup yet');
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="' + path.basename(f) + '"', 'Cache-Control': 'no-store' });
      return fs.createReadStream(f).pipe(res);
    }
    if (p === '/api/admin/users' && m === 'GET') return send(res, 200, { users: db.prepare('SELECT u.id,u.username,u.is_admin,u.created_at,(SELECT COUNT(*) FROM accounts a WHERE a.user_id=u.id) accounts FROM users u ORDER BY u.created_at').all() });
    const um = /^\/api\/admin\/users\/(\d+)$/.exec(p);
    if (um && m === 'DELETE') {
      if (+um[1] === user.id) return fail(res, 400, "You can't delete your own account here");
      db.prepare('DELETE FROM users WHERE id=?').run(+um[1]); return send(res, 200, { ok: true });
    }
  }
  return fail(res, 404, 'Not found');
}

// ---------- static ----------
const MIME = { '.ps1': 'text/plain; charset=utf-8', '.bat': 'application/octet-stream', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const PUB = path.join(ROOT, 'public');
function serveStatic(res, pathname) {
  let f = path.normalize(path.join(PUB, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
  if (!f.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
  if (f.endsWith('index.html')) {
    const v = ['app.js', 'styles.css'].map(x => { try { return fs.statSync(path.join(PUB, x)).mtimeMs.toFixed(0); } catch { return '0'; } }).join('-');
    const html = fs.readFileSync(f, 'utf8').replace('/styles.css"', '/styles.css?v=' + v + '"').replace('/app.js"', '/app.js?v=' + v + '"');
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache, must-revalidate' }); return res.end(html);
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': /\.(html|js|css|webmanifest)$/.test(f) ? 'no-cache, must-revalidate' : 'public, max-age=3600' });
  fs.createReadStream(f).pipe(res);
}

const SEC = { ...(CFG.secureCookies ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}), 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://m.media-amazon.com https://images-eu.ssl-images-amazon.com https://images-na.ssl-images-amazon.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SEC)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  try {
    if (req.headers['x-forwarded-host']) try { status().seenHost(req.headers['x-forwarded-host']); } catch (e) { }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    { const su = /hub_s=/.test(req.headers.cookie || '') ? sessionUser(req) : null; // a Monitors VA login: only the Monitors page
      if (su && su.va && su.vaRole === 'monitors' && !VA_MON_PAGES.has(url.pathname)) {
        if (url.pathname === '/' || url.pathname === '/index.html') { res.writeHead(302, { Location: '/monitors', 'Cache-Control': 'no-store' }); return res.end(); }
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not available</title><body style="font-family:system-ui;background:#111;color:#eee;padding:24px"><h1 style="font-size:20px">Not available on this login</h1><p>This login can only open the Monitors page.</p><p><a style="color:#e0b354" href="/monitors">Go to Monitors</a></p>'); } }
    if (url.pathname === '/monitors') { const f = path.join(PUB, 'monitors.html'); res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache, must-revalidate' }); return res.end(fs.readFileSync(f, 'utf8').replace('/monitors.js"', '/monitors.js?v=' + (() => { try { return fs.statSync(path.join(PUB, 'monitors.js')).mtimeMs.toFixed(0); } catch (e) { return '0'; } })() + '"')); }
    if (url.pathname === '/review.html') res.setHeader('Content-Security-Policy', SEC['Content-Security-Policy'].replace("img-src 'self' data:", "img-src 'self' data: https:")); // the review page shows shop photos from any shop
    return serveStatic(res, url.pathname);
  } catch (e) {
    if (!res.headersSent) fail(res, e.status || 500, e.status ? e.message : 'Something went wrong on the server');
    if (!e.status) console.error(new Date().toISOString(), e);
  }
});

// ---------- backups: daily copy of the database, keep the last N ----------
const zlib = require('node:zlib');
const metaGet = k => (db.prepare('SELECT v FROM meta WHERE k=?').get(k) || {}).v;
const metaSet = (k, v) => db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v);
if (!metaGet('cog_links_v2')) { try { db.exec("DELETE FROM cog_links WHERE how='auto'"); } catch (e) { } metaSet('cog_links_v2', new Date().toISOString()); } // links made before the 'shipped after you finalised' rule: redo
if (!metaGet('cog_runs_v1')) { try { for (const u of db.prepare('SELECT id FROM users').all()) prep().requeueFinal(u.id); } catch (e) { console.error('cog runs', e.message); } metaSet('cog_runs_v1', new Date().toISOString()); metaSet('cog_requeue_v1', new Date().toISOString()); } // the finalised runs, one row per run
if (!metaGet('cog_requeue_v1')) { try { for (const u of db.prepare('SELECT id FROM users').all()) prep().requeueFinal(u.id); } catch (e) { console.error('cog requeue', e.message); } metaSet('cog_requeue_v1', new Date().toISOString()); } // Waiting for STK: show what each Prep run actually finalised
if (!metaGet('fix_delivered_v1')) { // HubAIO <2.2.3 read the tracking bar's "Delivered" step as delivered: un-mark orders still due
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  db.prepare("UPDATE purchases SET delivered=0 WHERE delivered=1 AND delivered_by IS NULL AND delivery_date >= ?").run(y);
  metaSet('fix_delivered_v1', new Date().toISOString());
}
const BK_DIR = path.join(CFG.dataDir, 'backups');
function latestBackup() { try { const f = fs.readdirSync(BK_DIR).filter(x => /^hub-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort().pop(); return f ? path.join(BK_DIR, f) : null; } catch { return null; } }
async function backup(force) {
  try {
    fs.mkdirSync(BK_DIR, { recursive: true });
    const f = path.join(BK_DIR, 'hub-' + new Date().toISOString().slice(0, 10) + '.db');
    const fresh = !fs.existsSync(f);
    if (fresh || force) { if (!fresh) fs.unlinkSync(f); db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`); metaSet('backup_last', now()); }
    fs.readdirSync(BK_DIR).filter(x => /^hub-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort().reverse().slice(CFG.backupsKeep).forEach(x => fs.unlinkSync(path.join(BK_DIR, x)));
    if (!(fresh || force)) return { ok: true, skipped: true };
    // off-server copies
    const errs = []; const gz = SECU().sealFile(zlib.gzipSync(fs.readFileSync(f))); const name = path.basename(f) + '.gz.enc'; // encrypted: only your backup key opens it
    const dir = metaGet('backup_dir');
    if (dir) { try { fs.writeFileSync(path.join(dir, name), gz); fs.readdirSync(dir).filter(x => /^hub-\d{4}-\d{2}-\d{2}\.db\.gz(\.enc)?$/.test(x)).sort().reverse().slice(30).forEach(x => fs.unlinkSync(path.join(dir, x))); } catch (e) { errs.push('folder: ' + e.message); } }
    const hook = metaGet('backup_webhook');
    if (hook) {
      if (gz.length > 9.5 * 1024 * 1024) errs.push('Discord: backup is over Discord\'s 10 MB limit, use the folder option');
      else { try { const fd = new FormData(); fd.append('payload_json', JSON.stringify({ username: 'Accounts Hub backups', content: 'Nightly backup · ' + name + ' · ' + Math.round(gz.length / 1024) + ' KB' })); fd.append('files[0]', new Blob([gz]), name); const r = await fetch(hook, { method: 'POST', body: fd }); if (!r.ok) errs.push('Discord: HTTP ' + r.status); } catch (e) { errs.push('Discord: ' + e.message); } }
    }
    const driveUser = +metaGet('backup_drive_user') || 0; let drove = false;
    if (driveUser) { // weekly, into Google Drive through that user's sheet script (no extra logins)
      const lastD = metaGet('backup_drive_last'); const due = force || !lastD || Date.now() - new Date(lastD).getTime() > 6.5 * 864e5;
      if (due) {
        const st = db.prepare('SELECT sheet_url, sheet_secret FROM settings WHERE user_id=?').get(driveUser) || {};
        if (!st.sheet_url) errs.push('Google Drive: connect your sheet first (Sheet setup)');
        else try {
          const r = await fetch(st.sheet_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret: st.sheet_secret, action: 'backup', name, data: gz.toString('base64') }), redirect: 'follow' });
          const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
          if (j && j.ok) { metaSet('backup_drive_last', now()); drove = true; } else errs.push('Google Drive: ' + ((j && j.error) || 'the sheet script needs updating: copy it again from Sheet setup and deploy a new version'));
        } catch (e) { errs.push('Google Drive: ' + e.message); }
      }
    }
    if (dir || hook || drove) { if (!errs.length) metaSet('backup_last_off', now()); metaSet('backup_last_err', errs.join(' · ')); }
    return errs.length ? { ok: false, error: errs.join(' · ') } : { ok: true, file: name };
  } catch (e) { console.error('backup failed', e.message); return { ok: false, error: e.message }; }
}

// ---------- Discord: instant red alerts + morning summary ----------
// ---- automatic delivery-code checks: several times a day, only for accounts with higher-value orders due today or tomorrow that have no code yet ----
const OTP_TIMES = ['07:30', '10:00', '12:30', '15:00', '17:30', '20:00'];
function otpAutoOf(s) { try { const j = JSON.parse(s.otp_auto || 'null'); if (j) return { on: j.on !== false, times: Array.isArray(j.times) && j.times.length ? j.times : OTP_TIMES }; } catch (e) { } return { on: true, times: OTP_TIMES }; }
const ukNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); return { day: p.year + '-' + p.month + '-' + p.day, hm: p.hour + ':' + p.minute }; };
function otpDue(userId, todayOnly) { // account -> stores with orders worth checking right now
  const st = db.prepare('SELECT otp_min, eur_gbp FROM settings WHERE user_id=?').get(userId) || {};
  const { day } = ukNow(); const t = new Date(day + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); const tomorrow = t.toISOString().slice(0, 10);
  const out = new Map();
  for (const p of db.prepare("SELECT account_id, domain, total, currency FROM purchases WHERE user_id=? AND cancelled=0 AND delivered=0 AND otp IS NULL AND delivery_date IN (?, ?)").all(userId, day, todayOnly ? day : tomorrow)) {
    const gbp = p.total == null ? null : p.currency === 'EUR' ? p.total * (st.eur_gbp || 0.86) : p.total;
    // no £ cut-off: codes come by category too (a £70 PSU had one), so every order arriving today or tomorrow is checked
    (out.get(p.account_id) || out.set(p.account_id, new Set()).get(p.account_id)).add(p.domain);
  }
  return out;
}
function queueCodes(userId, accountId, doms) { // merges into a waiting request, like the Start code check button
  const open = db.prepare("SELECT * FROM sync_requests WHERE account_id=? AND done_at IS NULL AND picked_at IS NULL AND (mode IS NULL OR mode='codes')").get(accountId);
  if (open) { if (open.mode === 'codes') db.prepare('UPDATE sync_requests SET domains=? WHERE id=?').run(open.domains === null ? null : JSON.stringify([...new Set([...JSON.parse(open.domains), ...doms])]), open.id); return false; }
  if (db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND done_at IS NULL AND picked_at > ?").get(accountId, new Date(Date.now() - 20 * 60e3).toISOString())) return false; // already running
  db.prepare("INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode,result) VALUES(?,?,?,?,'codes',NULL)").run(userId, accountId, JSON.stringify(doms), now()); return true;
}
function otpTick() {
  const { day, hm } = ukNow();
  for (const s of db.prepare('SELECT * FROM settings').all()) {
    const cfg = otpAutoOf(s); if (!cfg.on || s.codes_off) continue;
    const slot = cfg.times.filter(x => x <= hm).pop(); if (!slot) continue;
    const mk = 'otpauto|' + s.user_id + '|' + day + '|' + slot; if (metaGet(mk)) continue;
    const [h, m] = slot.split(':').map(Number); const [h2, m2] = hm.split(':').map(Number); if ((h2 * 60 + m2) - (h * 60 + m) > 45) { metaSet(mk, 'missed'); continue; } // server was off at that time
    let n = 0; for (const [acct, doms] of otpDue(s.user_id)) if (queueCodes(s.user_id, acct, [...doms])) n++;
    metaSet(mk, String(n));
  }
  db.prepare("DELETE FROM meta WHERE k LIKE 'otpauto|%' AND k NOT LIKE ?").run('%|' + day + '|%');
}
// Subscribe & Save price checks: several times a day, every account with an upcoming (undelivered) S&S order is asked
// for a sync, so HubAIO re-reads those orders and the hub sees Amazon's latest price and promotion on them
const SNS_CHECKS = ['08:00', '11:00', '14:00', '17:00', '20:00'];
function snsTick() {
  const { day, hm } = ukNow(); const slot = SNS_CHECKS.filter(x => x <= hm).pop(); if (!slot) return;
  const [h, m] = slot.split(':').map(Number); const [h2, m2] = hm.split(':').map(Number); const late = (h2 * 60 + m2) - (h * 60 + m) > 45;
  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  for (const s of db.prepare('SELECT user_id FROM settings').all()) {
    const mk = 'snscheck|' + s.user_id + '|' + day + '|' + slot; if (metaGet(mk)) continue;
    if (late) { metaSet(mk, 'missed'); continue; } // the hub was off at that time
    let n = 0;
    for (const r of db.prepare("SELECT DISTINCT account_id FROM purchases WHERE user_id=? AND kind='sns' AND delivered=0 AND cancelled=0 AND COALESCE(order_date, substr(first_seen,1,10)) >= ?").all(s.user_id, since)) {
      if (db.prepare("SELECT 1 FROM sync_requests WHERE account_id=? AND done_at IS NULL AND (mode IS NULL OR mode='codes')").get(r.account_id)) { db.prepare("UPDATE sync_requests SET mode=NULL, domains=NULL WHERE account_id=? AND done_at IS NULL AND picked_at IS NULL AND mode='codes'").run(r.account_id); continue; } // one already waiting or running
      db.prepare('INSERT INTO sync_requests(user_id,account_id,domains,created_at,mode) VALUES(?,?,NULL,?,NULL)').run(s.user_id, r.account_id, now()); n++;
    }
    metaSet(mk, String(n));
  }
  db.prepare("DELETE FROM meta WHERE k LIKE 'snscheck|%' AND k NOT LIKE ?").run('%|' + day + '|%');
}
const sheetMark = (userId, err) => err ? db.prepare('UPDATE settings SET sheet_last_err=?, sheet_last_err_at=? WHERE user_id=?').run(String(err).slice(0, 300), now(), userId) : db.prepare('UPDATE settings SET sheet_last_ok=? WHERE user_id=?').run(now(), userId);
const eurOf = userId => (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86;
// Queue the SKUs (YYMMDD-ASIN) of these orders for STK and tell Discord straight away, with the list attached
function cogQueue(userId, ids, reason, quiet, onlyAsin) {
  if (!ids.length) return 0;
  if (typeof ids[0] === 'object') { // the Prep run's finalised rows: exactly the SKU, quantity and cost that went into your Master Sheet
    const ins = db.prepare('INSERT INTO cog_pending(user_id,sku,reason,added_at,asin,qty,cost,day,title) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,sku) DO UPDATE SET reason=excluded.reason, added_at=excluded.added_at, asin=excluded.asin, qty=excluded.qty, cost=excluded.cost, day=excluded.day, title=excluded.title, uploaded_at=NULL, notified_at=NULL');
    const t = now(); let n = 0;
    const run = db.prepare('INSERT OR REPLACE INTO cog_runs(user_id,sku,run_at,asin,qty,cost,day,title) VALUES(?,?,?,?,?,?,?,?)');
    for (const r of ids) { if (!r.sku) continue; const cost = r.total != null && r.qty ? Math.round(r.total / r.qty * 100) / 100 : null; n += Number(ins.run(userId, String(r.sku).slice(0, 40), reason, t, r.asin || null, r.qty || null, cost, r.date || null, String(r.title || '').slice(0, 200)).changes || 0);
      if (cost != null) run.run(userId, String(r.sku).slice(0, 40), r.runAt || t, r.asin || null, r.qty || null, cost, r.date || null, String(r.title || '').slice(0, 200)); }
    try { ship().link(userId); } catch (e) { console.error('ship link', e.message); }
    if (n && !quiet) setTimeout(() => cogNotify(userId).catch(e => console.error('cog notify', e.message)), 3000).unref();
    return n;
  }
  const skus = new Set();
  const get = db.prepare('SELECT order_date, first_seen, items FROM purchases WHERE id=? AND user_id=? AND cancelled=0');
  for (const id of ids) { const p = get.get(id, userId); if (!p) continue; const day = p.order_date || String(p.first_seen || '').slice(0, 10); let it = []; try { it = JSON.parse(p.items || '[]'); } catch { } for (const i of it) if (i.asin && day && (!onlyAsin || i.asin === onlyAsin)) skus.add(COG.yymmdd(day) + '-' + i.asin); }
  const ins = db.prepare('INSERT INTO cog_pending(user_id,sku,reason,added_at) VALUES(?,?,?,?) ON CONFLICT(user_id,sku) DO NOTHING'); const t = now(); let n = 0;
  for (const k of skus) n += Number(ins.run(userId, k, reason, t).changes || 0);
  if (n && !quiet) setTimeout(() => cogNotify(userId).catch(e => console.error('cog notify', e.message)), 3000).unref();
  return n;
}
async function cogNotify(userId) {
  const st = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(userId) || {}; if (!st.discord_url) return;
  const fresh = db.prepare('SELECT sku, reason FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL AND notified_at IS NULL').all(userId); if (!fresh.length) return;
  const all = db.prepare('SELECT sku, asin, qty, cost, day, title FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL ORDER BY sku').all(userId);
  const map = COG.cogMap(db, userId, eurOf(userId)); const list = all.map(r => r.cost != null ? { sku: r.sku, asin: r.asin, title: r.title, qty: r.qty, cogGbp: r.cost, day: r.day } : map.get(r.sku) || { sku: r.sku, asin: r.sku.slice(-10) });
  const priced = list.filter(e => e.cogGbp != null);
  const desc = 'New from ' + [...new Set(fresh.map(f => f.reason || 'Prep run'))].join(', ') + ': **' + fresh.length + ' SKU' + (fresh.length === 1 ? '' : 's') + '**' + (all.length > fresh.length ? ' (' + all.length + ' waiting in total)' : '') + '\n\n' +
    priced.slice(0, 12).map(e => '`' + e.sku + '` ×' + e.qty + ' · £' + e.cogGbp.toFixed(2)).join('\n') + (priced.length > 12 ? '\n…and ' + (priced.length - 12) + ' more (see the file)' : '') +
    '\n\n**To upload:** in STK download the Update List, drop it on the hub\'s **STK COG** page, upload the filled file to STK, then press **Mark as uploaded**.';
  const r = await discordPostFile(st.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🧾 New COG file ready for upload to STK', description: desc.slice(0, 4000), color: 0xD2B071 }] }, 'cog-for-stk-' + now().slice(0, 10) + '.csv', COG.refCsv(list));
  if (r.ok) { const u = db.prepare('UPDATE cog_pending SET notified_at=? WHERE user_id=? AND sku=?'); const t = now(); fresh.forEach(f => u.run(t, userId, f.sku)); }
}
async function discordPostFile(url, body, name, text) {
  try {
    const fd = new FormData(); fd.append('payload_json', JSON.stringify(body)); fd.append('files[0]', new Blob([text], { type: 'text/csv' }), name);
    for (let i = 0; i < 3; i++) {
      const r = await fetch(url, { method: 'POST', body: fd });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise(z => setTimeout(z, Math.min(10000, (j.retry_after || 2) * 1000))); continue; }
      return r.ok ? { ok: true } : { ok: false, error: 'Discord replied HTTP ' + r.status };
    }
    return { ok: false, error: 'Discord is rate limiting' };
  } catch (e) { return { ok: false, error: e.message }; }
}
// Discord digest (optional, per user): new promotions, max-qty changes, promotions ending and "still open" reminders are kept and sent together at 12:00 and 18:00 UK.
// Price drops, re-buys, delivery codes, auto-edit reports and problems always go straight away.
for (const q of ['ALTER TABLE settings ADD COLUMN prep_url TEXT', 'ALTER TABLE settings ADD COLUMN prep_name TEXT', 'ALTER TABLE settings ADD COLUMN prep_key TEXT', 'ALTER TABLE settings ADD COLUMN prep_check_at TEXT']) { try { db.exec(q); } catch (e) { } } // prep centre: delivery codes only
for (const q of ['ALTER TABLE settings ADD COLUMN discord_digest INTEGER DEFAULT 0', 'ALTER TABLE settings ADD COLUMN digest_last TEXT', 'CREATE TABLE IF NOT EXISTS discord_digest(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, at TEXT NOT NULL, title TEXT, line TEXT, url TEXT)']) { try { db.exec(q); } catch (e) { } }
const DIGEST_RE = /NEW PROMOTION|REPLEN ALERT|MAX QTY CHANGE|PROMOTION ENDED|STILL OPEN/i;
let DIGEST_MAP = new Map(), DIGEST_AT = 0;
function digestUser(url) { if (Date.now() - DIGEST_AT > 60e3) { DIGEST_MAP = new Map(db.prepare('SELECT user_id, discord_url FROM settings WHERE discord_digest=1 AND discord_url IS NOT NULL').all().map(r => [r.discord_url, r.user_id])); DIGEST_AT = Date.now(); } return DIGEST_MAP.get(url) || null; }
async function digestTick() {
  const n = new Date(); const ukH = +n.toLocaleString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }); if (ukH !== 12 && ukH !== 18) return;
  const slot = n.toLocaleDateString('en-CA', { timeZone: 'Europe/London' }) + ' ' + ukH;
  for (const st of db.prepare('SELECT user_id, discord_url, digest_last FROM settings WHERE discord_digest=1 AND discord_url IS NOT NULL').all()) {
    if (st.digest_last === slot) continue; const rows = db.prepare('SELECT * FROM discord_digest WHERE user_id=? ORDER BY id').all(st.user_id);
    db.prepare('UPDATE settings SET digest_last=? WHERE user_id=?').run(slot, st.user_id); if (!rows.length) continue;
    const groups = {}; for (const r of rows) { const k = String(r.title || '').replace(/^.*?ALERT · |^🔁 STILL OPEN · /i, (m0) => /STILL OPEN/.test(m0) ? 'STILL OPEN · ' : '').replace(/ · (ES|IT|FR|DE)$/, '').slice(0, 40); (groups[k] ||= []).push(r); }
    const fields = Object.entries(groups).slice(0, 20).map(([k, l]) => ({ name: k + ' (' + l.length + ')', value: l.slice(0, 8).map(r => '• ' + (r.url ? '[' + String(r.line || 'open').slice(0, 70) + '](' + r.url + ')' : String(r.line || '').slice(0, 80))).join('\n').slice(0, 1000) + (l.length > 8 ? '\n…and ' + (l.length - 8) + ' more' : '') }));
    const r = await discordPost(st.discord_url, { username: 'Accounts Hub', embeds: [{ title: '📋 Digest · ' + rows.length + ' update' + (rows.length === 1 ? '' : 's') + ' since ' + (ukH === 12 ? 'last night' : 'midday'), color: 0x8A94A6, fields, footer: { text: 'Price drops, re-buys, codes and problems are sent straight away. Turn the digest off in hub › Discord alerts.' } }] }, true);
    if (r.ok) db.prepare('DELETE FROM discord_digest WHERE user_id=? AND id<=?').run(st.user_id, rows[rows.length - 1].id);
  }
}
async function discordPost(url, body, direct) {
  try { const e0 = body && body.embeds && body.embeds[0]; const uid = !direct && e0 && DIGEST_RE.test(e0.title || '') ? digestUser(url) : null;
    if (uid) { const first = String(e0.description || '').split('\n').find(l => l.trim()) || ''; db.prepare('INSERT INTO discord_digest(user_id,at,title,line,url) VALUES(?,?,?,?,?)').run(uid, now(), String(e0.title || '').slice(0, 120), first.replace(/[*_`]/g, '').slice(0, 160), e0.url || null); return { ok: true, digest: true }; } } catch (e) { }
  try {
    for (let i = 0; i < 3; i++) {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await new Promise(z => setTimeout(z, Math.min(10000, (j.retry_after || 2) * 1000))); continue; }
      if (!r.ok) return { ok: false, error: r.status === 404 ? 'Discord says that webhook no longer exists' : 'Discord replied HTTP ' + r.status };
      return { ok: true, msg: /[?&]wait=true/.test(url) ? await r.json().catch(() => null) : null }; // ?wait=true: Discord sends back the message (its id, for reactions)
    }
    return { ok: false, error: 'Discord is rate limiting, try again shortly' };
  } catch (e) { return { ok: false, error: 'Couldn\'t reach Discord: ' + e.message }; }
}
const TLDN = { uk: '.co.uk', de: '.de', fr: '.fr', it: '.it', es: '.es' };
const dayDiff = iso => { if (!iso) return null; const a = new Date(iso + 'T00:00:00'); const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((a - t) / 864e5); };
const fmtD = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
function storeView(userId) {
  const accts = db.prepare('SELECT * FROM accounts WHERE user_id=?').all(userId);
  const sync = db.prepare('SELECT s.* FROM sync s JOIN accounts a ON a.id=s.account_id WHERE a.user_id=?').all(userId);
  const todo = db.prepare("SELECT * FROM purchases WHERE user_id=? AND status='todo' AND cancelled=0").all(userId);
  const removed = db.prepare("SELECT * FROM purchases WHERE user_id=? AND status='added' AND cancelled=1").all(userId);
  const warn = (db.prepare('SELECT warn_days FROM settings WHERE user_id=?').get(userId) || {}).warn_days ?? 3;
  return { accts, sync, todo, removed, warn };
}
// Discord: every value you might paste somewhere (account, order number, ASIN, code) gets its own field,
// so a triple-click (desktop) or long-press (phone) picks up exactly that value and nothing else.
const F = (name, value, inline = true) => ({ name, value: '`' + String(value).replace(/`/g, '') + '`', inline });
function redItems(userId) {
  const v = storeView(userId); const out = [];
  const who = a => a.email || a.label;
  const payRows = db.prepare("SELECT account_id, domain, order_id, pay_issue, items FROM purchases WHERE user_id=? AND pay_issue IS NOT NULL AND cancelled=0 ORDER BY order_id").all(userId);
  for (const a of v.accts) {
    const lo = JSON.parse(a.lock_override || '{}');
    for (const k of JSON.parse(a.domains)) {
      const e = v.sync.find(x => x.account_id === a.id && x.domain === k) || {};
      const tag = shortN(a) + ' · amazon' + TLDN[k]; const acc = F('Account', who(a), false);
      if (e.status === 'signed_out' || e.status === 'blocked') out.push({ key: 'signin|' + a.id + '|' + k + '|' + (e.status_at || '').slice(0, 10), title: e.status === 'blocked' ? 'Robot check' : 'Signed out', text: tag + '\nSign in on amazon' + TLDN[k] + ' in this account\'s profile, then press I\'ve signed in on Today in the hub.', fields: [acc] });
      if (e.ban_kind === 'security') out.push({ key: 'ban|' + a.id + '|' + k + '|security', title: 'SECURITY HOLD · orders on hold', text: tag + '\nAmazon says: ' + (e.ban_text || '') + '\nOpen Amazon in this account\'s profile and complete Amazon\'s check. Orders stay on hold until then.', fields: [acc] });
      else if (e.ban_kind) { const card = a.card_last4 ? (a.card_brand || 'Card') + ' ····' + a.card_last4 : null; const also = card ? v.accts.filter(x => x.id !== a.id && x.card_last4 === a.card_last4).map(shortN) : [];
        out.push({ key: 'ban|' + a.id + '|' + k + '|' + e.ban_kind, title: (e.ban_kind === 'closed' ? 'ACCOUNT CLOSED' : 'ACCOUNT ON HOLD') + (card ? ' · cancel card ····' + a.card_last4 : ''),
          text: tag + '\nAmazon says: ' + (e.ban_text || '') + '\n' + (card ? (e.ban_kind === 'closed' ? 'Cancel ' + card + ' now.' : 'If Amazon doesn\'t reinstate it, cancel ' + card + '.') + (also.length ? '\n⚠️ The same card is on: ' + also.join(', ') : '') : 'No card saved for this account in the hub: cancel the card it uses.'),
          fields: [acc, ...(card ? [F('Card', card)] : [])] }); }
      const bad = payRows.filter(p => p.account_id === a.id && p.domain === k);
      if (bad.length || e.payment_hold) out.push({ key: 'pay|' + a.id + '|' + k + '|' + (bad.length ? bad.map(p => p.order_id).join(',') : (e.captured_at || '').slice(0, 10)), title: 'Payment problem' + (bad.length ? ': ' + bad.length + ' order' + (bad.length === 1 ? '' : 's') : ''),
        text: tag + (e.payment_hold ? '\nAmazon says: ' + e.payment_hold : '') + (bad.length ? '\nOrders with errors below.' : '\nHubAIO couldn\'t tell which orders: check Your Orders.'),
        fields: [acc, ...bad.slice(0, 20).map(p => F('Order with error', p.order_id))], copies: bad.slice(0, 10).map(p => p.order_id) });
      if (e.signed_in_email && a.email && e.signed_in_email.toLowerCase() !== a.email.toLowerCase()) out.push({ key: 'login|' + a.id + '|' + k + '|' + e.signed_in_email, title: 'Wrong login', text: tag + '\nThis profile is signed in as another account.', fields: [acc, F('Signed in as', e.signed_in_email, false)] });
      const lock = lo[k] || e.lock_date; const dl = dayDiff(lock);
      if (lock && dl != null && dl >= 0 && dl <= 1) out.push({ key: 'lock|' + a.id + '|' + k + '|' + lock, title: 'Last day to edit ' + (dl === 0 ? 'today' : 'tomorrow'), text: tag + '\n' + fmtD(lock) + (e.live_subs ? ' · ' + e.live_subs + ' live subs' : ''), fields: [acc] });
      for (const p of v.removed.filter(x => x.account_id === a.id && x.domain === k)) {
        const asins = [...new Set(JSON.parse(p.items || '[]').map(i => i.asin).filter(Boolean))];
        out.push({ key: 'cancel|' + p.id, title: (p.returned ? 'Returned' : 'Cancelled') + ' order', text: tag + '\nIt\'s in your sheet: delete the row, then tick it in the hub.', fields: [acc, F('Order', p.order_id), ...asins.slice(0, 10).map(x => F('ASIN', x))], copies: [p.order_id] });
      }
    }
  }
  return out;
}
function otpItems(userId) {
  const t = new Date(); t.setDate(t.getDate() - 1); const y = t.toISOString().slice(0, 10);
  return db.prepare("SELECT p.*, a.email, a.label FROM purchases p JOIN accounts a ON a.id=p.account_id WHERE p.user_id=? AND p.otp IS NOT NULL AND p.delivered=0 AND p.cancelled=0 AND (p.delivery_date IS NULL OR p.delivery_date>=?)").all(userId, y)
    .map(p => ({ key: 'otp|' + p.id + '|' + p.otp, title: 'Delivery code ' + p.otp, text: shortN(p) + ' · amazon' + TLDN[p.domain] + '\n' + ((JSON.parse(p.items || '[]')[0] || {}).title || 'Order').slice(0, 80) + (p.delivery_date ? '\nArriving ' + fmtD(p.delivery_date) : ''),
      fields: [F('Code', p.otp), F('Order', p.order_id), F('Account', p.email || p.label, false)], copies: [p.otp] }));
}
const PREP_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Delivery codes</title>
<style>body{margin:0;background:#0c0e13;color:#eceae4;font:16px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;display:flex;justify-content:center;padding:48px 18px}main{max-width:420px;width:100%;display:flex;flex-direction:column;gap:18px;text-align:center}
h1{margin:0;font-size:26px;font-weight:600}p{margin:0;color:#b9bdc7}button{font:600 17px system-ui;padding:16px;border-radius:12px;border:0;background:#d2b071;color:#1a1408;min-height:56px;cursor:pointer}button:disabled{opacity:.55}
.st{background:#12151c;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:14px;color:#eceae4}.dim{color:#8e94a2;font-size:14px}</style></head><body><main>
<h1>Delivery codes</h1><p>Waiting for a parcel and its code hasn't come through? Press the button and today's codes are looked up again: Amazon orders, and shop orders from the emails. New ones appear in your Discord channel within a few minutes.</p>
<button id="go" type="button">Check for codes now</button><div class="st" id="st" role="status" aria-live="polite">Loading…</div><p class="dim">This link only starts a code check. Once every 5 minutes at most.</p></main>
<script src="/api/prep.js"></script></body></html>`;
const PREP_JS = `const base=location.pathname.replace(/\\/$/,'');const st=document.getElementById('st'),go=document.getElementById('go');
const ago=t=>{if(!t)return'';const m=Math.round((Date.now()-new Date(t))/6e4);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};
function show(r,msg){st.textContent=(msg?msg+' ':'')+(r.running?'Checking now… ':'')+'Amazon: '+r.withCode+' of '+r.arriving+' deliveries today have a code. Shop orders out for delivery: '+r.shopOut+(r.shopOut?' ('+r.shopCodes+' with a code)':'')+'.'+(r.lastAt?' Last asked '+ago(r.lastAt)+'.':'')}
async function poll(){try{const r=await(await fetch(base+'/status')).json();if(r.error){st.textContent=r.error;return}show(r);setTimeout(poll,r.running?8000:30000)}catch(e){st.textContent='The hub isn\\'t answering right now.'}}
go.onclick=async()=>{go.disabled=true;try{const r=await(await fetch(base+'/check',{method:'POST'})).json();if(r.error){st.textContent=r.error}else show(r,r.wait?'A check was started less than 5 minutes ago.':(r.started||r.mailboxes)?'Started.':'Nothing to check: every delivery today already has a code.')}catch(e){st.textContent='The hub isn\\'t answering right now.'}setTimeout(()=>{go.disabled=false;poll()},4000)};poll();`;
function prepItems(userId, name) { // what the prep centre sees: the code, what's in the parcel and when, and the order number to match it (no prices, no emails)
  const t = new Date(); t.setDate(t.getDate() - 1); const y = t.toISOString().slice(0, 10);
  return db.prepare("SELECT * FROM purchases WHERE user_id=? AND otp IS NOT NULL AND delivered=0 AND cancelled=0 AND (delivery_date IS NULL OR delivery_date>=?)").all(userId, y).map(p => {
    let its = []; try { its = JSON.parse(p.items || '[]'); } catch (e) { }
    const lines = its.slice(0, 5).map(i => '• ' + (i.title || i.asin || 'Item').slice(0, 70) + (i.qty > 1 ? ' × ' + i.qty : '')).join('\n') || '• Order';
    return { key: 'prep|' + p.id + '|' + p.otp, title: 'Delivery code ' + p.otp, text: (p.delivery_date ? '**Arriving ' + fmtD(p.delivery_date) + '**\n' : '') + lines + (its.length > 5 ? '\n…and ' + (its.length - 5) + ' more' : ''),
      fields: [F('Code', p.otp), F('Amazon order', p.order_id + ' · amazon' + TLDN[p.domain])], copies: [p.otp] };
  });
}
// Discord's phone app copies a whole message with long-press > Copy Text, so each order number (or code) also goes out as its own one-line message
async function sendCopies(url, items) { for (const it of items) for (const v of it.copies || []) { await discordPost(url, { username: 'Accounts Hub', content: String(v) }); await new Promise(z => setTimeout(z, 350)); } }
const embedOf = (it, icon, color) => ({ title: icon + ' ' + it.title, description: it.text.slice(0, 1500), color, ...(it.fields && it.fields.length ? { fields: it.fields.slice(0, 25) } : {}) });
function zipStore(files) { // a plain .zip (stored, no compression): enough for a few small text files
  const crcT = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const d = new Date(); const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(); const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const parts = [], cen = []; let off = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'); const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8'); const c = crc(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt16LE(tm, 10); h.writeUInt16LE(dt, 12); h.writeUInt32LE(c, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(tm, 12); ch.writeUInt16LE(dt, 14); ch.writeUInt32LE(c, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(h, name, data); cen.push(ch, name); off += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(cen); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
function shortN(a) { const w = String(a.email || '').split('@')[0].split(/[^A-Za-z0-9]+/).find(x => /[A-Za-z]{2}/.test(x)); return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : (a.label || ''); }
// Morning briefing: everything you need to plan the day, without opening the hub
function summaryMessage(userId) {
  const v = storeView(userId); const T = new Date(); const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = iso(T); const tm = new Date(T); tm.setDate(T.getDate() + 1); const tomorrow = iso(tm);
  const A = Object.fromEntries(v.accts.map(a => [a.id, a])); const nm = id => A[id] ? shortN(A[id]) : '?';
  const all = db.prepare("SELECT * FROM purchases WHERE user_id=? AND cancelled=0 AND delivery_date IN (?, ?)").all(userId, today, tomorrow);
  const sec = [];
  // delivery codes today
  const codes = all.filter(p => p.otp && !p.delivered && p.delivery_date === today);
  const noCode = all.filter(p => !p.otp && !p.delivered && !p.no_code && p.delivery_date === today);
  if (noCode.length) sec.push('⚠️ **NO DELIVERY CODE FOUND (' + noCode.length + ' arriving today)**\n' + noCode.slice(0, 12).map(p => nm(p.account_id) + ' ' + TLDN[p.domain] + ' · ' + ((JSON.parse(p.items || '[]')[0] || {}).title || 'Order').slice(0, 45) + ' · ' + p.order_id).join('\n') + '\nCheck the order page, or tick "no code needed" on Today.');
  if (codes.length) sec.push('🔑 **Delivery codes today (' + codes.length + ')**\n' + codes.slice(0, 12).map(p => '`' + p.otp + '` · ' + nm(p.account_id) + ' ' + TLDN[p.domain] + ' · ' + ((JSON.parse(p.items || '[]')[0] || {}).title || 'Order').slice(0, 40)).join('\n'));
  // arriving today / tomorrow
  const arr = (d) => { const g = {}; all.filter(p => p.delivery_date === d && !p.delivered).forEach(p => { const k = nm(p.account_id); g[k] = (g[k] || 0) + 1; }); return Object.entries(g).sort((x, y) => y[1] - x[1]).map(([k, n]) => k + ' ' + n).join(' · '); };
  const at = arr(today), ato = arr(tomorrow);
  if (at || ato) sec.push('📦 **Arriving**\nToday: ' + (at || 'nothing') + '\nTomorrow: ' + (ato || 'nothing'));
  // S&S locks
  const locks = [];
  for (const a of v.accts) { const lo = JSON.parse(a.lock_override || '{}'); for (const k of JSON.parse(a.domains)) { const e = v.sync.find(x => x.account_id === a.id && x.domain === k) || {}; const l = lo[k] || e.lock_date; if (l === today || l === tomorrow) locks.push((l === today ? '**today** · ' : 'tomorrow · ') + shortN(a) + ' ' + TLDN[k] + (e.live_subs ? ' (' + e.live_subs + ' live)' : '')); } }
  if (locks.length) sec.push('🔒 **S&S last day to edit**\n' + locks.sort().join('\n'));
  // prep to send
  let pd = null; try { pd = prep().due(userId); } catch (e) { }
  if (pd && pd.orders) sec.push('🧾 **Prep run:** ' + pd.orders + ' order' + (pd.orders === 1 ? '' : 's') + ' arriving by tomorrow, not through a prep run yet (hub › Stock › Prep run)');
  const cogN = db.prepare('SELECT COUNT(*) n FROM cog_pending WHERE user_id=? AND uploaded_at IS NULL').get(userId).n;
  if (cogN) sec.push('🧾 **COG waiting for STK:** ' + cogN + ' SKU' + (cogN === 1 ? '' : 's') + ' (hub › Stock › STK COG)');
  const one = v.todo.filter(p => p.kind !== 'sns'); const late = one.filter(p => dayDiff(p.order_date) < 0).length;
  // problems
  const probs = [];
  for (const a of v.accts) for (const k of JSON.parse(a.domains)) {
    const e = v.sync.find(x => x.account_id === a.id && x.domain === k) || {};
    if (e.status === 'signed_out') probs.push(shortN(a) + ' ' + TLDN[k] + ' signed out'); else if (e.status === 'blocked') probs.push(shortN(a) + ' ' + TLDN[k] + ' robot check');
    if (e.ban_kind) probs.push(shortN(a) + ' ' + TLDN[k] + (e.ban_kind === 'closed' ? ' ACCOUNT CLOSED' : e.ban_kind === 'security' ? ' security hold (orders on hold)' : ' account on hold') + (a.card_last4 ? ' · cancel card ····' + a.card_last4 : ''));
    if (e.payment_hold) probs.push(shortN(a) + ' ' + TLDN[k] + ' payment problem');
    const last = e.orders_synced_at || e.synced_at; if (last && Date.now() - new Date(last).getTime() > 26 * 3600e3) probs.push(shortN(a) + ' ' + TLDN[k] + ' not synced for ' + Math.round((Date.now() - new Date(last).getTime()) / 36e5) + 'h');
  }
  const cancels = v.removed.length; if (cancels) probs.push(cancels + ' order' + (cancels === 1 ? '' : 's') + ' cancelled after going into your sheet');
  try { const st = status().summary(userId); if (st && st.problems) probs.push(st.problems + ' hub problem' + (st.problems === 1 ? '' : 's') + ' (hub › Settings › System status)'); } catch (e) { }
  if (probs.length) sec.push('⚠️ **Needs fixing**\n' + probs.slice(0, 15).join('\n') + (probs.length > 15 ? '\n…and ' + (probs.length - 15) + ' more' : ''));
  try { // other shops, from your mailboxes
    const mc = mail().counts(userId); const ov = mail().overview(userId); const shop = [];
    if (mc.out) shop.push('📬 ' + mc.out + ' shop parcel' + (mc.out === 1 ? '' : 's') + ' out for delivery or ready to collect');
    if (mc.followUp) shop.push('🔎 ' + mc.followUp + ' shop order' + (mc.followUp === 1 ? '' : 's') + ' to follow up');
    if (ov.owed && ov.owed.total) shop.push('💷 £' + ov.owed.total.toFixed(2) + ' owed back (' + ov.owed.count + ' not refunded yet)' + (ov.owed.toChase ? ' · ✉️ ' + ov.owed.toChase + ' to chase' : ''));
    if (shop.length) sec.push('**Other shops**\n' + shop.join('\n'));
  } catch (e) { }
  const host = metaGet('public_host'); if (host && sec.length) sec.push('[Open Today](https://' + host + '/#today)');
  const red = codes.length || locks.some(l => l.startsWith('**today')) || probs.length;
  const dayName = T.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return { username: 'Accounts Hub', embeds: [{ title: 'Morning briefing · ' + dayName, description: (sec.length ? sec.join('\n\n') : '✅ All clear: no codes, nothing locking, nothing to fix.').slice(0, 4000), color: red ? 0xF27D6D : sec.length ? 0xE8B65A : 0x62C99C }] };
}
async function discordTick() {
  for (const st of db.prepare("SELECT * FROM settings WHERE discord_url IS NOT NULL AND discord_url<>''").all()) {
    try {
      if (st.discord_red !== 0) {
        const fresh = redItems(st.user_id).filter(it => !db.prepare('SELECT 1 FROM discord_sent WHERE user_id=? AND skey=?').get(st.user_id, it.key));
        for (let i = 0; i < fresh.length; i += 4) {
          const chunk = fresh.slice(i, i + 4);
          const r = await discordPost(st.discord_url, { username: 'Accounts Hub', embeds: chunk.map(it => embedOf(it, '🔴', 0xF27D6D)) });
          if (r.ok) await sendCopies(st.discord_url, chunk);
          if (r.ok) chunk.forEach(it => db.prepare('INSERT OR IGNORE INTO discord_sent(user_id,skey,sent_at) VALUES(?,?,?)').run(st.user_id, it.key, now())); else break;
        }
      }
      if (st.discord_otp === 1) {
        const fresh = otpItems(st.user_id).filter(it => !db.prepare('SELECT 1 FROM discord_sent WHERE user_id=? AND skey=?').get(st.user_id, it.key));
        for (let i = 0; i < fresh.length; i += 4) {
          const chunk = fresh.slice(i, i + 4);
          const r = await discordPost(st.discord_url, { username: 'Accounts Hub', embeds: chunk.map(it => embedOf(it, '🔑', 0xD2B071)) });
          if (r.ok) await sendCopies(st.discord_url, chunk);
          if (r.ok) chunk.forEach(it => db.prepare('INSERT OR IGNORE INTO discord_sent(user_id,skey,sent_at) VALUES(?,?,?)').run(st.user_id, it.key, now())); else break;
        }
      }
      const n = new Date(); const today = n.toISOString().slice(0, 10);
      await cogNotify(st.user_id).catch(() => {});
      if (st.discord_summary !== 0 && n.getHours() === (st.discord_hour ?? 8) && st.discord_last_summary !== today) {
        const r = await discordPost(st.discord_url, summaryMessage(st.user_id));
        if (r.ok) db.prepare('UPDATE settings SET discord_last_summary=? WHERE user_id=?').run(today, st.user_id);
      }
    } catch (e) { console.error('discord', e.message); }
  }
  for (const st of db.prepare("SELECT user_id, prep_url, prep_name, codes_off FROM settings WHERE prep_url IS NOT NULL AND prep_url<>''").all()) { // the prep centre's channel
    if (st.codes_off) continue;
    try {
      const fresh = prepItems(st.user_id, st.prep_name).filter(it => !db.prepare('SELECT 1 FROM discord_sent WHERE user_id=? AND skey=?').get(st.user_id, it.key));
      for (let i = 0; i < fresh.length; i += 4) {
        const chunk = fresh.slice(i, i + 4);
        const r = await discordPost(st.prep_url, { username: 'Accounts Hub', embeds: chunk.map(it => embedOf(it, '🔑', 0xD2B071)) }, true);
        if (r.ok) for (const it of chunk) for (const v of it.copies) { await discordPost(st.prep_url, { username: 'Accounts Hub', content: String(v) }, true); await new Promise(z => setTimeout(z, 350)); }
        if (r.ok) chunk.forEach(it => db.prepare('INSERT OR IGNORE INTO discord_sent(user_id,skey,sent_at) VALUES(?,?,?)').run(st.user_id, it.key, now())); else break;
      }
    } catch (e) { console.error('prep codes', e.message); }
  }
  db.prepare('DELETE FROM discord_sent WHERE sent_at < ?').run(new Date(Date.now() - 60 * 864e5).toISOString());
}

// ---------- CLI: create the first admin / reset a password ----------
const args = process.argv.slice(2);
if (args[0] === '--reset-2fa') { // lost phone and recovery codes: on the server, turn two-step sign-in off for that user (the hub then asks to set it up again)
  const u = db.prepare('SELECT id FROM users WHERE username=?').get(args[1] || ''); if (!u) { console.error('Usage: node server.js --reset-2fa <username>'); process.exit(1); }
  db.prepare('UPDATE users SET totp_secret=NULL, totp_pending=NULL, totp_recovery=NULL, totp_last=NULL WHERE id=?').run(u.id); db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
  console.log('Two-step sign-in reset for ' + args[1] + ': sign in with your password and set it up again'); process.exit(0);
}
if (args[0] === '--create-admin' || args[0] === '--reset-password') {
  const username = args[1]; const password = args[2] || process.env.HUB_PASSWORD; // env var keeps the password out of the process list
  if (!validUser(username) || !validPass(password)) { console.error('Usage: node server.js ' + args[0] + ' <username> <password (10+ chars)>'); process.exit(1); }
  const u = db.prepare('SELECT id FROM users WHERE username=?').get(username);
  if (args[0] === '--create-admin') {
    if (u) db.prepare('UPDATE users SET pass=?, is_admin=1 WHERE id=?').run(hashPass(password), u.id);
    else { const id = db.prepare('INSERT INTO users(username,pass,is_admin,created_at) VALUES(?,?,1,?)').run(username, hashPass(password), now()).lastInsertRowid; db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(id); }
    console.log('Admin account ready: ' + username);
  } else {
    if (!u) { console.error('No user called ' + username); process.exit(1); }
    db.prepare('UPDATE users SET pass=? WHERE id=?').run(hashPass(password), u.id); db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
    console.log('Password reset for ' + username);
  }
  process.exit(0);
}

server.listen(CFG.port, CFG.host, () => { console.log(`Amazon Accounts Hub on http://${CFG.host}:${CFG.port}`); backup(); setInterval(backup, 3600e3).unref(); setInterval(discordTick, 5 * 60e3).unref(); setInterval(() => { try { if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='sell_actions'").get()) sell().dueTick(); } catch (e) { console.error('due jobs', e.message); } }, 60e3).unref(); setInterval(() => digestTick().catch(e => console.error('digest', e.message)), 5 * 60e3).unref(); setInterval(() => inv().tick().catch(e => console.error('invoices', e.message)), 3600e3).unref(); setInterval(() => { const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hourCycle: 'h23' }).format(new Date()); if (h >= 9) inv().lateTick().catch(e => console.error('invoices late', e.message)); }, 30 * 60e3).unref(); setTimeout(() => inv().tick().catch(e => console.error('invoices', e.message)), 90e3).unref(); setInterval(() => inv().remindTick().catch(e => console.error('invoice reminder', e.message)), 15 * 60e3).unref(); setInterval(() => { try { snsTick(); } catch (e) { console.error('sns checks', e.message); } }, 5 * 60e3).unref(); setInterval(() => { try { otpTick(); } catch (e) { console.error('otp auto', e.message); } }, 60e3).unref(); setTimeout(discordTick, 30e3).unref(); setInterval(() => sp().tick().catch(e => console.error('sp-api', e.message)), 60e3).unref(); setInterval(() => feed().remind().catch(e => console.error('feed remind', e.message)), 60e3).unref(); setInterval(() => mail().tick().catch(e => console.error('mail', e.message)), 60e3).unref(); setInterval(() => status().checkWeb().catch(() => {}), 10 * 60e3).unref(); setTimeout(() => status().checkWeb().catch(() => {}), 3.5 * 60e3).unref(); setInterval(() => status().weeklyTick().catch(e => console.error('weekly', e.message)), 60 * 60e3).unref(); setTimeout(() => status().weeklyTick().catch(() => {}), 60e3).unref(); setTimeout(() => mail().tick().catch(() => {}), 20e3).unref(); });
