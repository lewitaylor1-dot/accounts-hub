const { fixItems } = require('./qty');
// Amazon Selling Partner API, per hub user: each user enters their own seller app details (Seller ID, LWA client
// ID + secret, refresh token) so everyone sees only their own listings. Secrets are encrypted on disk and never
// sent back to the browser. Reads: FBA inventory, the All Listings report and 30 days of sales. Writes: new FBA
// offers on existing ASINs (Listings Items API, offer-only), with a "check with Amazon" dry run first.
'use strict';
const crypto = require('crypto'); const fs = require('fs'); const path = require('path'); const zlib = require('zlib');

const MKT = {
  uk: { id: 'A1F83G8C2ARO7P', ccy: 'GBP', name: 'amazon.co.uk', channel: 'amazon.co.uk' },
  de: { id: 'A1PA6795UKMFR9', ccy: 'EUR', name: 'amazon.de', channel: 'amazon.de' },
  fr: { id: 'A13V1IB3VIYZZH', ccy: 'EUR', name: 'amazon.fr', channel: 'amazon.fr' },
  it: { id: 'APJ6JRA9NG5V4', ccy: 'EUR', name: 'amazon.it', channel: 'amazon.it' },
  es: { id: 'A1RKKUPIHCS9HS', ccy: 'EUR', name: 'amazon.es', channel: 'amazon.es' }
};
// supplier_declared_dg_hz_regulation values Amazon takes; 'not_applicable' = not dangerous goods
const DG = { not_applicable: 'No', ghs: 'Yes: GHS (chemical label)', transportation: 'Yes: transport regulated', storage: 'Yes: storage regulated', waste: 'Yes: waste regulated', other: 'Yes: other' };
// Amazon's European product tax codes (Seller Central › Settings › Tax settings lists the same set); blank = your account default
const PTC = { A_GEN_STANDARD: 'General: standard rate', A_GEN_NOTAX: 'General: outside the scope of VAT', A_BABY_BIBCLOTH: 'Baby: bibs', A_BABY_CARSEAT: 'Baby: car seats', A_BABY_NAPPIES: 'Baby: nappies', A_BOOKS_GEN: 'Books: printed books', A_BOOK_ADULT: 'Books: adult colouring/activity', A_BOOK_ATLAS: 'Books: atlas or chart book', A_BOOK_AUDIOBOOK: 'Books: audiobook (physical)', A_BOOK_GLOBE: 'Books: globe', A_BOOK_MAGAZINE: 'Books: magazine', A_BOOK_MAP: 'Books: map', A_CLTH_BABY: 'Clothing: baby', A_CLTH_CHILD: 'Clothing: children\'s', A_CLTH_PROTECTIVE: 'Clothing: sports/work protective', A_FOOD_GEN: 'Food: general', A_FOOD_ANIMALFOOD: 'Food: livestock feed', A_FOOD_ANIMALMED: 'Food: farm animal medicine', A_FOOD_ANIMALVITAMINS: 'Food: livestock vitamins', A_FOOD_CAKEDECOR: 'Food: edible cake decoration', A_FOOD_CANFRUIT: 'Food: canned fruit/veg', A_FOOD_CEREALBARS: 'Food: cereal bars', A_FOOD_CEREALCHOCBARS: 'Food: chocolate cereal bars', A_FOOD_CHOCEREAL: 'Food: chocolate cereal', A_FOOD_CNDY: 'Food: confectionery', A_FOOD_COFFEE: 'Food: coffee', A_FOOD_DAIRY: 'Food: milk and dairy', A_FOOD_DESSERT: 'Food: dessert', A_FOOD_DRIEDFRUIT: 'Food: dried fruit', A_FOOD_FLOUR: 'Food: flour', A_FOOD_MEATCHICKEN: 'Food: meat/chicken', A_FOOD_MISCBEVERAGE: 'Food: other drinks', A_FOOD_NAAN: 'Food: naan', A_FOOD_NCARBWTR: 'Food: still water', A_FOOD_OIL: 'Food: oils', A_FOOD_PASTANOODLE: 'Food: pasta and noodles', A_FOOD_PETFOOD: 'Food: pet food', A_FOOD_PLAINBISCUIT: 'Food: plain biscuits', A_FOOD_PLAINCRACKER: 'Food: plain crackers', A_FOOD_PLAINNUT: 'Food: plain nuts', A_FOOD_RICE: 'Food: rice', A_FOOD_SEASONINGS: 'Food: seasonings and spices', A_FOOD_SNACK: 'Food: snacks (no chocolate)', A_FOOD_SODAJUICE: 'Food: soft drinks/juice', A_FOOD_SODAJUICEUNSWEET: 'Food: unsweetened soft drinks/juice', A_FOOD_SPREAD: 'Food: spreads', A_FOOD_SWEETNER: 'Food: sugar and sweeteners', A_FOOD_TEA: 'Food: tea', A_FOOD_VEGETABLE: 'Food: fresh/frozen fruit and veg', A_HLTH_NUTRITIONBAR: 'Health: nutrition/energy bars', A_HLTH_NUTRITIONDRINK: 'Health: nutrition drinks', A_HLTH_PILLCAPSULETABLET: 'Health: pills, capsules, tablets', A_HLTH_SMOKINGCESSATION: 'Health: smoking cessation', A_HLTH_SMOKINGGUM: 'Health: smoking cessation gum', A_HLTH_VITAMINS: 'Health: vitamins and minerals', A_HPC_CONTACTLENSES: 'Health: contact lenses', A_HPC_CONTRACEPTIVE: 'Health: contraceptives', A_HPC_CORRECTIVEGLASSES: 'Health: corrective glasses', A_HPC_DIETARYSUPPL: 'Health: dietary supplements', A_HPC_INCONTINENCE: 'Health: incontinence products', A_HPC_MEDICINE: 'Health: other medicines', A_HPC_PPECLOTHING: 'Health: PPE clothing', A_HPC_PPEMASKS: 'Health: PPE masks', A_HPC_PPESANITISER: 'Health: sanitiser', A_HPC_SANITARYPRODUCTS: 'Health: sanitary products (single use)', A_HPC_SANITARYPRODUCTSWASHABLE: 'Health: sanitary products (washable)', A_HPC_THERMOMETER: 'Health: thermometer', A_HPC_WALKINGSTICK: 'Health: walking aids', A_HPC_WHEELCHAIR: 'Health: wheelchairs', A_OUTDOOR_FERTILIZER: 'Outdoor: fertiliser', A_OUTDOOR_FUEL: 'Outdoor: firewood and fuel', A_OUTDOOR_LAWNCONTROL: 'Outdoor: pest/lawn control', A_OUTDOOR_PLANTFOOD: 'Outdoor: plant food', A_OUTDOOR_PLANTS: 'Outdoor: plants and bulbs', A_OUTDOOR_SEEDS: 'Outdoor: seeds' };
const mktOfId = id => Object.keys(MKT).find(k => MKT[k].id === id) || null;
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = function makeSp({ db, now, dataDir, discordPost, cogMap, eurOf, endpoints = {} }) {
  const EP = endpoints.sp || process.env.SP_ENDPOINT || 'https://sellingpartnerapi-eu.amazon.com';
  const LWA = endpoints.lwa || process.env.LWA_URL || 'https://api.amazon.com/auth/o2/token';
  db.exec(`
CREATE TABLE IF NOT EXISTS sp_creds(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, seller_id TEXT, client_id TEXT, secret_enc TEXT, refresh_enc TEXT, mkts TEXT DEFAULT '["uk"]', sync_time TEXT DEFAULT '06:00', notify INTEGER DEFAULT 1, last_sync TEXT, last_ok TEXT, last_err TEXT, last_run_day TEXT, stores TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS sp_inventory(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT NOT NULL, sku TEXT NOT NULL, asin TEXT, fnsku TEXT, title TEXT, available INTEGER, inbound INTEGER, reserved INTEGER, unfulfillable INTEGER, total INTEGER, PRIMARY KEY(user_id, mkt, sku));
CREATE TABLE IF NOT EXISTS sp_listings(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT NOT NULL, sku TEXT NOT NULL, asin TEXT, title TEXT, price REAL, qty INTEGER, status TEXT, channel TEXT, opened TEXT, PRIMARY KEY(user_id, mkt, sku));
CREATE TABLE IF NOT EXISTS sp_sales(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT NOT NULL, asin TEXT NOT NULL, units30 INTEGER, PRIMARY KEY(user_id, mkt, asin));
CREATE TABLE IF NOT EXISTS sp_skip(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, asin TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(user_id, asin));
CREATE TABLE IF NOT EXISTS sp_prices(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT NOT NULL, asin TEXT NOT NULL, price REAL, sku TEXT, buybox REAL, buybox_at TEXT, PRIMARY KEY(user_id, mkt, asin));
CREATE TABLE IF NOT EXISTS sp_inbound(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id TEXT NOT NULL, name TEXT, status TEXT, fc TEXT, name_day TEXT, stk_day TEXT, first_seen TEXT NOT NULL, items_at TEXT, PRIMARY KEY(user_id, shipment_id));
CREATE TABLE IF NOT EXISTS sp_inbound_items(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, shipment_id TEXT NOT NULL, sku TEXT NOT NULL, fnsku TEXT, shipped INTEGER, received INTEGER, PRIMARY KEY(user_id, shipment_id, sku));
CREATE TABLE IF NOT EXISTS sp_uploads(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mkt TEXT, asin TEXT, sku TEXT, price REAL, status TEXT, issues TEXT, preview INTEGER, at TEXT NOT NULL);`);

  db.exec('CREATE TABLE IF NOT EXISTS sp_inbound_events(user_id INTEGER NOT NULL, shipment_id TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, posted_at TEXT, PRIMARY KEY(user_id, shipment_id, status))'); // when each shipment changed status (Shipments tab, Discord)
  db.exec('CREATE TABLE IF NOT EXISTS sp_lastsale(user_id INTEGER NOT NULL, mkt TEXT NOT NULL, asin TEXT NOT NULL, last_at TEXT, units14 INTEGER DEFAULT 0, PRIMARY KEY(user_id, mkt, asin))'); // last order date per product (stock alerts)
  const shipEvent = (uid, id, status, prevStatus) => { if (!status || status === prevStatus) return; db.prepare('INSERT OR IGNORE INTO sp_inbound_events(user_id,shipment_id,status,at) VALUES(?,?,?,?)').run(uid, id, String(status).toUpperCase(), now()); };
  for (const sql of ['ALTER TABLE sp_creds ADD COLUMN inb_at TEXT', 'ALTER TABLE sp_creds ADD COLUMN inb_err TEXT', 'ALTER TABLE sp_creds ADD COLUMN inb_ok TEXT']) { try { db.exec(sql); } catch (e) { /* already there */ } }
  for (const sql of ['ALTER TABLE sp_prices ADD COLUMN max_qty INTEGER', 'ALTER TABLE sp_prices ADD COLUMN batteries TEXT', 'ALTER TABLE sp_prices ADD COLUMN dg TEXT', 'ALTER TABLE sp_prices ADD COLUMN ptc TEXT', 'ALTER TABLE sp_creds ADD COLUMN inv_at TEXT', 'ALTER TABLE sp_creds ADD COLUMN list_at TEXT', 'ALTER TABLE sp_creds ADD COLUMN sales_at TEXT']) { try { db.exec(sql); } catch (e) { /* already there */ } }
  // How often each part refreshes. FBA stock is a live API call, so it runs often; the listings and orders
  // reports are built by Amazon (minutes each, and Amazon throttles report requests), so they run less often.
  const EVERY = { inv: 15 * 60e3, sales: 60 * 60e3, list: 2 * 3600e3 };
  // ---- secrets: AES-256-GCM with a key that lives only in the hub's data folder ----
  const KEY_FILE = path.join(dataDir, 'sp.key');
  let KEY = null;
  const key = () => { if (KEY) return KEY; try { KEY = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex'); } catch (e) { KEY = crypto.randomBytes(32); fs.writeFileSync(KEY_FILE, KEY.toString('hex'), { mode: 0o600 }); } return KEY; };
  const enc = s => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv); const ct = Buffer.concat([c.update(String(s), 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.'); };
  const dec = s => { if (!s) return ''; const [iv, tag, ct] = s.split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); };

  const creds = uid => db.prepare('SELECT * FROM sp_creds WHERE user_id=?').get(uid) || null;
  const mktsOf = c => { try { const m = JSON.parse(c.mkts || '["uk"]').filter(k => MKT[k]); return m.length ? m : ['uk']; } catch (e) { return ['uk']; } };
  const ready = c => !!(c && c.seller_id && c.client_id && c.secret_enc && c.refresh_enc);

  function saveCreds(uid, b) {
    const c = creds(uid) || {};
    const s = v => String(v == null ? '' : v).trim();
    const sellerId = s(b.sellerId).toUpperCase(), clientId = s(b.clientId) === '__keep__' || (!s(b.clientId) && c.client_id) ? c.client_id : s(b.clientId), secret = s(b.clientSecret), refresh = s(b.refreshToken);
    if (!/^[A-Z0-9]{8,20}$/.test(sellerId)) return { ok: false, error: 'Seller ID should look like A1B2C3D4E5F6G7 (Seller Central › Settings › Account info › Merchant token)' };
    if (!/^amzn1\.application-oa2-client\.[a-z0-9]+$/i.test(clientId)) return { ok: false, error: 'Client ID should start amzn1.application-oa2-client.' };
    if (!secret && !c.secret_enc) return { ok: false, error: 'Enter the client secret' };
    if (!refresh && !c.refresh_enc) return { ok: false, error: 'Enter the refresh token' };
    if (refresh && !/^Atzr\|/.test(refresh)) return { ok: false, error: 'The refresh token should start Atzr|' };
    TOK.delete(uid); // new details: sign in again with them
    const mkts = (Array.isArray(b.mkts) ? b.mkts : ['uk']).filter(k => MKT[k]); const time = /^\d{2}:\d{2}$/.test(b.syncTime || '') ? b.syncTime : (c.sync_time || '06:00');
    db.prepare(`INSERT INTO sp_creds(user_id, seller_id, client_id, secret_enc, refresh_enc, mkts, sync_time, notify, updated_at) VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET seller_id=excluded.seller_id, client_id=excluded.client_id, secret_enc=excluded.secret_enc, refresh_enc=excluded.refresh_enc, mkts=excluded.mkts, sync_time=excluded.sync_time, notify=excluded.notify, updated_at=excluded.updated_at`)
      .run(uid, sellerId, clientId, secret ? enc(secret) : c.secret_enc, refresh ? enc(refresh) : c.refresh_enc, JSON.stringify(mkts.length ? mkts : ['uk']), time, b.notify === false ? 0 : 1, now());
    TOK.delete(uid);
    return { ok: true };
  }
  function forget(uid) { // remove the app details and everything read with them
    for (const t of ['sp_creds', 'sp_inventory', 'sp_listings', 'sp_sales', 'sp_prices', 'sp_uploads', 'sp_skip']) db.prepare('DELETE FROM ' + t + ' WHERE user_id=?').run(uid);
    TOK.delete(uid); return { ok: true };
  }

  // ---- calls ----
  const TOK = new Map();
  async function token(uid) {
    const t = TOK.get(uid); if (t && t.exp > Date.now() + 60e3) return t.tok;
    const c = creds(uid); if (!ready(c)) throw new Error('Add your Amazon seller app details first (menu › Amazon Seller API)');
    const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: dec(c.refresh_enc), client_id: c.client_id, client_secret: dec(c.secret_enc) });
    let r; try { r = await fetch(LWA, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(30000) }); } catch (e) { throw new Error('Could not reach Amazon\'s sign-in service: ' + e.message); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error('Amazon refused the app details (' + (j.error_description || j.error || 'HTTP ' + r.status) + '). Check the client ID, secret and refresh token.');
    TOK.set(uid, { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }); return j.access_token;
  }
  async function call(uid, method, p, body) {
    for (let i = 0; ; i++) {
      const tok = await token(uid);
      let r; try { r = await fetch(EP + p, { method, headers: { 'x-amz-access-token': tok, 'Content-Type': 'application/json', 'User-Agent': 'AccountsHub/10.0 (Language=JavaScript)' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) }); }
      catch (e) { if (i < 3) { await sleep(3000 * (i + 1)); continue; } throw new Error('Could not reach the Selling Partner API: ' + e.message); }
      if ((r.status === 429 || r.status >= 500) && i < 6) { await sleep(Math.min(30000, 2000 * 2 ** i)); continue; }
      if (r.status === 403 && i === 0) { TOK.delete(uid); continue; } // token expired early
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, j, err: (j.errors && j.errors[0] && (j.errors[0].message || j.errors[0].code)) || (r.ok ? '' : 'HTTP ' + r.status) };
    }
  }
  // Can you sell this ASIN new in the UK? Amazon's own answer (Listings Restrictions API): APPROVAL_REQUIRED = gated, NOT_ELIGIBLE = can't sell
  async function restricted(uid, asin) {
    const c = creds(uid); if (!ready(c)) return null; asin = String(asin || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) return null;
    const r = await call(uid, 'GET', '/listings/2021-08-01/restrictions?asin=' + asin + '&sellerId=' + encodeURIComponent(c.seller_id) + '&marketplaceIds=' + MKT.uk.id + '&conditionType=new_new');
    if (!r.ok) return { error: r.err };
    const rs = (r.j.restrictions || []).flatMap(x => x.reasons || [{}]); if (!rs.length) return { gated: false };
    const code = (rs[0] && rs[0].reasonCode) || 'RESTRICTED'; return { gated: true, code, why: String((rs[0] && rs[0].message) || code).replace(/<[^>]*>/g, '').slice(0, 160) };
  }
  const must = (r, what) => { if (!r.ok) throw new Error(what + ': ' + r.err); return r.j; };

  async function test(uid) {
    const r = await call(uid, 'GET', '/sellers/v1/marketplaceParticipations');
    if (r.status === 403) return { ok: true, stores: ['your seller account (sign-in works; store list needs another role)'] }; // the sign-in itself worked: Amazon accepted the app details
    if (!r.ok) return { ok: false, error: r.err };
    const stores = (r.j.payload || []).filter(x => x.participation && x.participation.isParticipating).map(x => mktOfId(x.marketplace && x.marketplace.id)).filter(Boolean);
    db.prepare('UPDATE sp_creds SET stores=? WHERE user_id=?').run(JSON.stringify(stores), uid);
    return { ok: true, stores: stores.map(k => MKT[k].name) };
  }

  // ---- reports ----
  async function report(uid, type, mktIds, extra = {}) {
    const cr = must(await call(uid, 'POST', '/reports/2021-06-30/reports', { reportType: type, marketplaceIds: mktIds, ...extra }), 'Could not request the ' + type + ' report');
    const t0 = Date.now(); let doc = null;
    while (Date.now() - t0 < 30 * 60e3) {
      await sleep(Date.now() - t0 < 60e3 ? 10000 : 30000);
      const st = must(await call(uid, 'GET', '/reports/2021-06-30/reports/' + encodeURIComponent(cr.reportId)), 'Report status');
      if (st.processingStatus === 'DONE') { doc = st.reportDocumentId; break; }
      if (st.processingStatus === 'CANCELLED') return []; // Amazon cancels a report with nothing in it
      if (st.processingStatus === 'FATAL') throw new Error('Amazon could not build the ' + type + ' report');
    }
    if (!doc) throw new Error('The ' + type + ' report took more than 30 minutes');
    const d = must(await call(uid, 'GET', '/reports/2021-06-30/documents/' + encodeURIComponent(doc)), 'Report download');
    const r = await fetch(d.url, { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error('Report download HTTP ' + r.status);
    let buf = Buffer.from(await r.arrayBuffer()); if (d.compressionAlgorithm === 'GZIP') buf = zlib.gunzipSync(buf);
    const cs = (/charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [])[1] || 'utf-8';
    let text; try { text = new TextDecoder(cs.toLowerCase() === 'cp1252' ? 'windows-1252' : cs).decode(buf); } catch (e) { text = buf.toString('utf8'); }
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.length); if (!lines.length) return [];
    const head = lines[0].split('\t').map(h => h.trim().toLowerCase());
    return lines.slice(1).map(l => { const v = l.split('\t'); const o = {}; head.forEach((h, i) => { o[h] = (v[i] || '').trim(); }); return o; });
  }
  const num = v => { const n = parseFloat(String(v || '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
  const int = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };

  async function syncInventory(uid, mkt) {
    const rows = []; let next = null; let pages = 0;
    do {
      const q = '?details=true&granularityType=Marketplace&granularityId=' + MKT[mkt].id + '&marketplaceIds=' + MKT[mkt].id + (next ? '&nextToken=' + encodeURIComponent(next) : '');
      const j = must(await call(uid, 'GET', '/fba/inventory/v1/summaries' + q), 'FBA inventory');
      const pl = j.payload || j; (pl.inventorySummaries || []).forEach(x => rows.push(x));
      next = (j.pagination && j.pagination.nextToken) || (pl.pagination && pl.pagination.nextToken) || null;
      if (next) await sleep(600);
    } while (next && ++pages < 200);
    db.prepare('DELETE FROM sp_inventory WHERE user_id=? AND mkt=?').run(uid, mkt);
    const ins = db.prepare('INSERT OR REPLACE INTO sp_inventory(user_id,mkt,sku,asin,fnsku,title,available,inbound,reserved,unfulfillable,total) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    for (const x of rows) { if (!x.sellerSku) continue; const d = x.inventoryDetails || {};
      ins.run(uid, mkt, x.sellerSku, x.asin || null, x.fnSku || null, x.productName || '', int(d.fulfillableQuantity), int(d.inboundWorkingQuantity) + int(d.inboundShippedQuantity) + int(d.inboundReceivingQuantity), int(d.reservedQuantity && d.reservedQuantity.totalReservedQuantity), int(d.unfulfillableQuantity && d.unfulfillableQuantity.totalUnfulfillableQuantity), int(x.totalQuantity)); }
    return rows.length;
  }
  async function syncListings(uid, mkt) {
    const rows = await report(uid, 'GET_MERCHANT_LISTINGS_ALL_DATA', [MKT[mkt].id]);
    db.prepare('DELETE FROM sp_listings WHERE user_id=? AND mkt=?').run(uid, mkt);
    const ins = db.prepare('INSERT OR REPLACE INTO sp_listings(user_id,mkt,sku,asin,title,price,qty,status,channel,opened) VALUES(?,?,?,?,?,?,?,?,?,?)');
    for (const x of rows) { const sku = x['seller-sku']; if (!sku) continue; const asin = (x['asin1'] || x['product-id'] || '').toUpperCase();
      ins.run(uid, mkt, sku, /^[A-Z0-9]{10}$/.test(asin) ? asin : null, x['item-name'] || '', num(x['price']), x['quantity'] === '' ? null : int(x['quantity']), x['status'] || '', x['fulfillment-channel'] || '', x['open-date'] || ''); }
    return rows.length;
  }
  async function syncSales(uid, mkts) {
    const start = new Date(Date.now() - 30 * 864e5).toISOString();
    const rows = await report(uid, 'GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL', mkts.map(k => MKT[k].id), { dataStartTime: start });
    const agg = new Map(); const last = new Map(); const d14 = Date.now() - 14 * 864e5;
    for (const x of rows) {
      if (/cancel/i.test(x['order-status'] || '') || /cancel/i.test(x['item-status'] || '')) continue;
      const ch = String(x['sales-channel'] || '').toLowerCase(); const mkt = Object.keys(MKT).find(k => ch === MKT[k].channel) || null; if (!mkt) continue;
      const asin = String(x['asin'] || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) continue;
      const k = mkt + '|' + asin; agg.set(k, (agg.get(k) || 0) + int(x['quantity']));
      const pd = Date.parse(x['purchase-date'] || ''); if (pd) { const L = last.get(k) || { at: 0, u14: 0 }; if (pd > L.at) L.at = pd; if (pd >= d14) L.u14 += int(x['quantity']); last.set(k, L); }
    }
    db.prepare('UPDATE sp_lastsale SET units14=0 WHERE user_id=?').run(uid); // a product with no order in the report keeps its older last-sale date
    const ls = db.prepare('INSERT INTO sp_lastsale(user_id,mkt,asin,last_at,units14) VALUES(?,?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET last_at=MAX(COALESCE(sp_lastsale.last_at,\'\'), excluded.last_at), units14=excluded.units14');
    for (const [k, L] of last) { const [mkt, asin] = k.split('|'); ls.run(uid, mkt, asin, new Date(L.at).toISOString(), L.u14); }
    db.prepare('DELETE FROM sp_sales WHERE user_id=?').run(uid);
    const ins = db.prepare('INSERT OR REPLACE INTO sp_sales(user_id,mkt,asin,units30) VALUES(?,?,?,?)');
    for (const [k, n] of agg) { const [mkt, asin] = k.split('|'); ins.run(uid, mkt, asin, n); }
    return agg.size;
  }

  const RUN = new Map(); // uid -> { step, started }
  async function sync(uid, reason, parts) { // parts: which of inv / list / sales to refresh (default: all)
    if (RUN.has(uid)) return { ok: false, error: 'Already syncing' };
    const c = creds(uid); if (!ready(c)) return { ok: false, error: 'Add your Amazon seller app details first' };
    parts = parts || ['inv', 'list', 'sales'];
    const mkts = mktsOf(c); const st = { step: 'Starting', started: now(), reason, parts }; RUN.set(uid, st);
    const done = [], errs = []; const mark = col => db.prepare('UPDATE sp_creds SET ' + col + '=? WHERE user_id=?').run(now(), uid);
    const role = { inv: 'Amazon Fulfillment', list: 'Product Listing', sales: 'Inventory and Order Tracking' };
    const part = async (k, fn) => { // each part on its own: a role the app doesn't have yet only stops that part
      if (!parts.includes(k)) return;
      try { await fn(); } catch (e) { errs.push(/\b403\b|denied|Unauthorized/i.test(e.message) ? e.message.split(':')[0] + ': your app needs the ' + role[k] + ' role (developer profile › Roles, then re-authorise the app)' : e.message); }
      mark(k + '_at'); // a failed part waits its normal interval before trying again
    };
    await part('inv', async () => { for (const m of mkts) { st.step = 'FBA stock · ' + MKT[m].name; done.push(await syncInventory(uid, m) + ' FBA SKUs (' + MKT[m].name + ')'); } });
    await part('list', async () => { for (const m of mkts) { st.step = 'All Listings report · ' + MKT[m].name + ' (Amazon takes a few minutes)'; done.push(await syncListings(uid, m) + ' listings (' + MKT[m].name + ')'); } });
    await part('sales', async () => { st.step = '30 days of sales (Amazon takes a few minutes)'; done.push(await syncSales(uid, mkts) + ' ASINs sold'); });
    const err = errs.length ? errs.join(' · ') : null;
    RUN.delete(uid);
    const all = parts.length === 3;
    db.prepare('UPDATE sp_creds SET last_sync=?, last_ok=CASE WHEN ? THEN ? ELSE last_ok END, last_err=? WHERE user_id=?').run(now(), done.length && (all || !!creds(uid).last_ok) ? 1 : 0, now(), err ? String(err).slice(0, 600) : null, uid);
    return err ? { ok: false, error: err, done } : { ok: true, done };
  }
  function syncLater(uid, reason) { if (RUN.has(uid)) return { ok: false, error: 'Already syncing' }; sync(uid, reason).catch(e => console.error('sp sync', e.message)); return { ok: true }; }

  // ---- what's been bought but isn't listed yet ----
  const yymmdd = d => d.slice(2, 4) + d.slice(5, 7) + d.slice(8, 10);
  function needs(uid, mkt) {
    const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
    const listed = new Map(); for (const r of db.prepare('SELECT asin, mkt, sku, status FROM sp_listings WHERE user_id=? AND asin IS NOT NULL').all(uid)) { if (!listed.has(r.asin)) listed.set(r.asin, []); listed.get(r.asin).push(r); }
    const skip = new Set(db.prepare('SELECT asin FROM sp_skip WHERE user_id=?').all(uid).map(r => r.asin));
    const drafts = new Map(db.prepare('SELECT * FROM sp_prices WHERE user_id=? AND mkt=?').all(uid, mkt).map(r => [r.asin, r]));
    // every purchase of the ASIN, one part per order / OA buy: its units and what those units cost (that order's total shared across its
    // items by listed price, euro converted). Bought = all units, Total = all parts added up, COG/unit = Total ÷ Bought.
    const by = new Map(); const add = (asin, day, qty, cost, title, part, sell) => {
      if (!/^[A-Z0-9]{10}$/.test(asin || '') || !day || day < since) return;
      const e = by.get(asin) || { asin, title: '', qty: 0, total: 0, costed: 0, day: '', src: new Set(), sell: null, parts: [], nat: {} }; e.qty += qty; if (cost != null) { e.total += cost; e.costed += qty; const c = part.ccy || 'GBP'; const n = (e.nat[c] ||= { amt: 0, qty: 0 }); n.amt += part.natCost != null ? part.natCost : cost; n.qty += qty; }
      if (day > e.day) e.day = day; if (!e.title && title) e.title = title; e.src.add(part.src); if (sell != null) e.sell = sell; e.parts.push({ ...part, day, qty, cost: cost != null ? Math.round(cost * 100) / 100 : null, natCost: part.natCost != null ? Math.round(part.natCost * 100) / 100 : null }); by.set(asin, e);
    };
    const eur = eurOf(uid); const names = new Map(db.prepare('SELECT id, label, email FROM accounts WHERE user_id=?').all(uid).map(a => [a.id, a.email || a.label]));
    for (const p of db.prepare('SELECT id, account_id, domain, order_id, order_date, first_seen, total, currency, items, promo, shipping FROM purchases WHERE user_id=? AND cancelled=0 AND returned=0').all(uid)) {
      const day = p.order_date || String(p.first_seen || '').slice(0, 10); const it = fixItems(p); // quantities corrected however old the HubAIO that read them
      if (!it.length) continue;
      const allPriced = it.every(i => i.unitPrice != null); const base = it.map(i => (allPriced ? i.unitPrice : 1) * (+i.qty || 1)); const sum = base.reduce((x, y) => x + y, 0) || 1;
      const fx = p.currency === 'EUR' ? eur : 1;
      it.forEach((i, n) => { const q = +i.qty || 1; const line = i.qtySrc === 'check' ? null : p.total != null ? p.total * base[n] / sum : (i.unitPrice != null ? i.unitPrice * q : null);
        add(String(i.asin || '').toUpperCase(), day, q, line == null ? null : line * fx, i.title, { src: 'Amazon', ref: p.order_id, who: names.get(p.account_id) || '', mixed: it.length > 1, pid: p.id, qtySrc: i.qtySrc, unitPrice: i.unitPrice ?? null, ccy: p.currency === 'EUR' ? 'EUR' : 'GBP', natCost: line }); });
    }
    for (const b of db.prepare('SELECT asin, created_at, qty, unit_cog, total_paid, title, amz_price, retailer FROM oa_buys WHERE user_id=? AND asin IS NOT NULL').all(uid))
      add(String(b.asin).toUpperCase(), String(b.created_at).slice(0, 10), b.qty || 1, b.total_paid != null ? b.total_paid : (b.unit_cog != null ? b.unit_cog * (b.qty || 1) : null), b.title, { src: 'OA', ref: b.retailer || 'OA buy', who: '' }, b.amz_price);
    const out = [];
    for (const e of by.values()) {
      const here = (listed.get(e.asin) || []).filter(l => l.mkt === mkt); if (here.length || skip.has(e.asin)) continue;
      const d = drafts.get(e.asin) || {};
      out.push({ asin: e.asin, title: e.title, qty: e.qty, total: e.costed ? Math.round(e.total * 100) / 100 : null, cog: e.costed ? Math.round(e.total / e.costed * 100) / 100 : null, uncosted: e.qty - e.costed, ...(() => { const k = Object.keys(e.nat); if (k.length !== 1 || k[0] === 'GBP') return { ccy: k.length > 1 ? 'mixed' : 'GBP' }; const n = e.nat[k[0]]; return { ccy: k[0], totalNat: Math.round(n.amt * 100) / 100, cogNat: n.qty ? Math.round(n.amt / n.qty * 100) / 100 : null }; })(), parts: e.parts.sort((x, y) => y.day.localeCompare(x.day)).slice(0, 30), day: e.day, src: [...e.src].join(' + '),
        sku: d.sku || (yymmdd(e.day) + '-' + e.asin), price: d.price != null ? d.price : e.sell, buybox: d.buybox != null ? d.buybox : null, buyboxAt: d.buybox_at || null, maxQty: d.max_qty || null, batteries: d.batteries || '', dg: d.dg || '', ptc: d.ptc || '',
        elsewhere: (listed.get(e.asin) || []).map(l => MKT[l.mkt] ? MKT[l.mkt].name : l.mkt) });
    }
    return out.sort((a, b) => b.day.localeCompare(a.day) || a.asin.localeCompare(b.asin));
  }
  function setPrice(uid, b) {
    const mkt = MKT[b.mkt] ? b.mkt : 'uk'; const asin = String(b.asin || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) return { ok: false, error: 'Bad ASIN' };
    const price = b.price === '' || b.price == null ? null : Math.round(parseFloat(b.price) * 100) / 100; if (price != null && !(price > 0 && price < 100000)) return { ok: false, error: 'Enter a price above 0' };
    const sku = b.sku == null ? undefined : String(b.sku).trim().slice(0, 40); if (sku !== undefined && sku && !/^[\w.\-+ ]{1,40}$/.test(sku)) return { ok: false, error: 'SKU can use letters, numbers, - _ . + and spaces (40 max)' };
    const mq = b.maxQty === undefined ? undefined : (b.maxQty === '' || b.maxQty == null ? null : Math.trunc(+b.maxQty)); if (mq != null && !(mq >= 1 && mq <= 9999)) return { ok: false, error: 'Max order quantity is a whole number from 1' };
    const bat = b.batteries === undefined ? undefined : (['y', 'n'].includes(b.batteries) ? b.batteries : null);
    const dg = b.dg === undefined ? undefined : (DG[b.dg] ? b.dg : null);
    const ptc = b.ptc === undefined ? undefined : (PTC[b.ptc] ? b.ptc : null);
    db.prepare('INSERT INTO sp_prices(user_id,mkt,asin) VALUES(?,?,?) ON CONFLICT(user_id,mkt,asin) DO NOTHING').run(uid, mkt, asin);
    const set = (col, v) => db.prepare('UPDATE sp_prices SET ' + col + '=? WHERE user_id=? AND mkt=? AND asin=?').run(v, uid, mkt, asin);
    if ('price' in b) set('price', price); if (sku !== undefined) set('sku', sku || null); if (mq !== undefined) set('max_qty', mq); if (bat !== undefined) set('batteries', bat); if (dg !== undefined) set('dg', dg); if (ptc !== undefined) set('ptc', ptc);
    return { ok: true };
  }
  function skip(uid, asin, undo) { asin = String(asin || '').toUpperCase(); if (undo) db.prepare('DELETE FROM sp_skip WHERE user_id=? AND asin=?').run(uid, asin); else db.prepare('INSERT OR REPLACE INTO sp_skip(user_id,asin,at) VALUES(?,?,?)').run(uid, asin, now()); return { ok: true }; }

  // ---- Buy Box price (Product Pricing API, 20 ASINs a call, one call every 2 s) ----
  async function buyBox(uid, mkt, asins) {
    mkt = MKT[mkt] ? mkt : 'uk'; asins = [...new Set((asins || []).map(a => String(a).toUpperCase()).filter(a => /^[A-Z0-9]{10}$/.test(a)))].slice(0, 200);
    const out = {}; const up = db.prepare('INSERT INTO sp_prices(user_id,mkt,asin,buybox,buybox_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,mkt,asin) DO UPDATE SET buybox=excluded.buybox, buybox_at=excluded.buybox_at');
    for (let i = 0; i < asins.length; i += 20) {
      if (i) await sleep(2100);
      const pr = await call(uid, 'GET', '/products/pricing/v0/competitivePrice?MarketplaceId=' + MKT[mkt].id + '&ItemType=Asin&Asins=' + asins.slice(i, i + 20).join(','));
      if (!pr.ok) throw new Error('Buy Box prices: ' + (pr.status === 403 ? 'your app needs the Pricing role (developer profile › Roles, then re-authorise the app)' : pr.err)); const j = pr.j;
      for (const x of j.payload || []) {
        const cps = (x.Product && x.Product.CompetitivePricing && x.Product.CompetitivePricing.CompetitivePrices) || [];
        const bb = cps.find(c => String(c.CompetitivePriceId) === '1' && (!c.condition || /new/i.test(c.condition))) || cps.find(c => !c.condition || /new/i.test(c.condition));
        const amt = bb && bb.Price && ((bb.Price.LandedPrice && bb.Price.LandedPrice.Amount) ?? (bb.Price.ListingPrice && bb.Price.ListingPrice.Amount));
        out[x.ASIN] = amt != null ? +amt : null; up.run(uid, mkt, x.ASIN, out[x.ASIN], now());
      }
    }
    return { ok: true, prices: out };
  }

  // the catalogue: a barcode (EAN/UPC) or a product name to ASINs, with title, brand and best-seller rank
  async function catalog(uid, q, mkt = 'uk') {
    const M = MKT[mkt] || MKT.uk; const inc = '&includedData=summaries,salesRanks,identifiers' + (q.rich ? ',images,attributes' : ''); const size = Math.max(1, Math.min(20, q.size || 3));
    const ean = String(q.ean || '').replace(/\D/g, '');
    const asins = Array.isArray(q.asins) ? q.asins.filter(a => /^[A-Z0-9]{10}$/.test(a)).slice(0, 20) : [];
    const path = asins.length ? '/catalog/2022-04-01/items?marketplaceIds=' + M.id + '&identifiersType=ASIN&identifiers=' + asins.join(',') + '&includedData=summaries,salesRanks&pageSize=20' : ean.length >= 8 ? '/catalog/2022-04-01/items?marketplaceIds=' + M.id + '&identifiersType=' + (ean.length === 12 ? 'UPC' : 'EAN') + '&identifiers=' + ean + inc
      : '/catalog/2022-04-01/items?marketplaceIds=' + M.id + '&keywords=' + encodeURIComponent(String(q.keywords || '').replace(/[^\w\s&'-]/g, ' ').trim().slice(0, 120)) + '&pageSize=' + size + inc;
    const r = await call(uid, 'GET', path);
    if (!r.ok) throw new Error('Amazon catalogue: ' + (r.status === 403 ? 'your app needs the Product Listing role (developer profile › Roles, then re-authorise the app)' : r.err));
    return (r.j.items || []).map(it => { const sm = (it.summaries || [])[0] || {}; const rk = ((it.salesRanks || [])[0] || {}); const cls = (rk.classificationRanks || [])[0] || {}; const dsp = (rk.displayGroupRanks || [])[0] || {};
      const av = k => { const v = ((it.attributes || {})[k] || [])[0]; return v == null || v.value == null ? null : (v.unit ? v.value + ' ' + String(v.unit).replace(/milliliters?/, 'ml').replace(/grams?/, 'g').replace(/liters?/, 'l').replace(/kilograms?/, 'kg') : v.value); };
      const imgs = (((it.images || [])[0] || {}).images || []).filter(x => x.variant === 'MAIN').sort((a, b) => (b.width || 0) - (a.width || 0));
      const img = (imgs.find(x => (x.width || 0) <= 1000) || imgs[imgs.length - 1] || {}).link || null;
      const specs = {}; for (const [k, lab] of [['model_number', 'model'], ['part_number', 'part'], ['item_package_quantity', 'pack'], ['number_of_items', 'items'], ['unit_count', 'units'], ['size', 'size'], ['color', 'colour'], ['item_volume', 'volume'], ['item_weight', 'weight'], ['capacity', 'capacity']]) { const v = av(k); if (v != null && String(v).trim()) specs[lab] = String(v).slice(0, 60); }
      { const A0 = it.attributes || {}; const w = (A0.item_package_weight || [])[0]; if (w && w.value != null) { const u = String(w.unit || 'kilograms').toLowerCase(); const kg = /gram/.test(u) && !/kilo/.test(u) ? w.value / 1000 : /pound/.test(u) ? w.value * 0.4536 : /ounce/.test(u) ? w.value * 0.02835 : w.value; if (isFinite(kg)) specs.pkgKg = Math.round(kg * 10) / 10; }
        const dm = (A0.item_package_dimensions || [])[0]; if (dm) { const cm = v => !v || v.value == null ? null : (/milli/.test(String(v.unit)) ? v.value / 10 : /inch/.test(String(v.unit)) ? v.value * 2.54 : /meter/.test(String(v.unit)) && !/centi/.test(String(v.unit)) ? v.value * 100 : v.value); const L = [cm(dm.length), cm(dm.width), cm(dm.height)].filter(x => x != null && isFinite(x)); if (L.length) specs.pkgCm = Math.round(Math.max(...L)); } }
      return { asin: it.asin, title: sm.itemName || '', brand: sm.brand || sm.brandName || '', rank: dsp.rank ?? cls.rank ?? null, rankCat: dsp.title || cls.title || null, image: img, specs }; });
  }
  // how many sellers offer it new (all, and how many of them FBA)
  async function offerCount(uid, asin, mkt = 'uk') {
    const M = MKT[mkt] || MKT.uk; const r = await call(uid, 'GET', '/products/pricing/v0/items/' + asin + '/offers?MarketplaceId=' + M.id + '&ItemCondition=New');
    if (!r.ok) throw new Error('Seller count: ' + (r.status === 403 ? 'your app needs the Pricing role' : r.err));
    const sm = (r.j.payload && r.j.payload.Summary) || {}; const by = sm.NumberOfOffers || [];
    return { total: sm.TotalOfferCount ?? by.reduce((a, x) => a + (x.OfferCount || 0), 0), fba: by.filter(x => /amazon/i.test(x.fulfillmentChannel || '')).reduce((a, x) => a + (x.OfferCount || 0), 0) };
  }
  // who sells this ASIN (new condition): seller IDs from Amazon's offer listing, for finding other sellers' storefronts
  async function offerSellers(uid, asin, mkt = 'uk') {
    const M = MKT[mkt] || MKT.uk; const r = await call(uid, 'GET', '/products/pricing/v0/items/' + asin + '/offers?MarketplaceId=' + M.id + '&ItemCondition=New');
    if (!r.ok) throw new Error('Offers: ' + (r.status === 403 ? 'your app needs the Pricing role' : r.err));
    return ((r.j.payload && r.j.payload.Offers) || []).map(o => ({ sellerId: o.SellerId, fba: !!o.IsFulfilledByAmazon, price: o.ListingPrice && o.ListingPrice.Amount })).filter(o => o.sellerId);
  }
  // Amazon's own FBA fee estimate (referral + fulfilment) at a given price, 20 ASINs a call
  async function fees(uid, mkt, list) {
    mkt = MKT[mkt] ? mkt : 'uk'; const M = MKT[mkt]; const out = {};
    list = (list || []).filter(x => /^[A-Z0-9]{10}$/.test(x.asin) && x.price > 0).slice(0, 200);
    for (let i = 0; i < list.length; i += 20) {
      if (i) await sleep(2100);
      const body = list.slice(i, i + 20).map(x => ({ IdType: 'ASIN', IdValue: x.asin, FeesEstimateRequest: { MarketplaceId: M.id, IsAmazonFulfilled: true, Identifier: x.asin, PriceToEstimateFees: { ListingPrice: { CurrencyCode: M.ccy, Amount: x.price } } } }));
      const r = await call(uid, 'POST', '/products/fees/v0/feesEstimate', body);
      if (!r.ok) throw new Error('Amazon fees: ' + (r.status === 403 ? 'your app needs the Pricing role (developer profile › Roles, then re-authorise the app)' : r.err));
      for (const x of Array.isArray(r.j) ? r.j : (r.j.payload || [])) {
        const id = x.FeesEstimateIdentifier && (x.FeesEstimateIdentifier.IdValue || x.FeesEstimateIdentifier.SellerInputIdentifier);
        const amt = x.FeesEstimate && x.FeesEstimate.TotalFeesEstimate && x.FeesEstimate.TotalFeesEstimate.Amount;
        if (id && x.Status === 'Success' && amt != null) out[id] = Math.round(+amt * 100) / 100;
      }
    }
    return out;
  }

  // ---- create FBA offers on existing ASINs ----
  // what Amazon now holds for one SKU: status, issues, and whether the price and FBA parts took (an accepted submission is checked later by Amazon)
  async function inspect(uid, b) {
    const c = creds(uid); if (!ready(c)) return { ok: false, error: 'Add your Amazon seller app details first' };
    const mkt = MKT[b.mkt] ? b.mkt : 'uk'; const M = MKT[mkt]; const sku = String(b.sku || '').trim(); if (!sku) return { ok: false, error: 'No SKU' };
    const r = await call(uid, 'GET', '/listings/2021-08-01/items/' + encodeURIComponent(c.seller_id) + '/' + encodeURIComponent(sku) + '?marketplaceIds=' + M.id + '&includedData=summaries,attributes,issues,offers,fulfillmentAvailability');
    if (r.status === 404) return { ok: true, found: false, sku };
    if (!r.ok) return { ok: false, error: r.err };
    const j = r.j || {}; const a = j.attributes || {};
    const sum = (j.summaries || [])[0] || {};
    const sentPrice = (((a.purchasable_offer || [])[0] || {}).our_price || [])[0];
    return { ok: true, found: true, sku, asin: sum.asin || null, status: sum.status || [], conditionType: sum.conditionType || null,
      issues: (j.issues || []).map(x => ({ severity: x.severity, code: x.code, message: x.message, attributes: x.attributeNames || [] })),
      offers: (j.offers || []).map(o => ({ type: o.offerType, price: o.price && (o.price.amount ?? o.price.Amount), currency: o.price && (o.price.currencyCode || o.price.currency) })),
      fulfilment: (j.fulfillmentAvailability || []).map(f => ({ channel: f.fulfillmentChannelCode, qty: f.quantity ?? null })),
      has: { price: !!sentPrice, fba: !!(a.fulfillment_availability || []).find(f => /AMAZON/.test(f.fulfillment_channel_code || '')), taxCode: ((a.product_tax_code || [])[0] || {}).value || null, batteries: !!a.batteries_required, dg: !!a.supplier_declared_dg_hz_regulation } };
  }
  // send the offer part again for a SKU that exists but has no offer (patch: only these attributes change)
  async function refix(uid, b) {
    const c = creds(uid); if (!ready(c)) return { ok: false, error: 'Add your Amazon seller app details first' };
    const mkt = MKT[b.mkt] ? b.mkt : 'uk'; const M = MKT[mkt]; const sku = String(b.sku || '').trim(); const price = Math.round(parseFloat(b.price) * 100) / 100;
    if (!sku || !(price > 0)) return { ok: false, error: 'Needs the SKU and a price' };
    const patches = [
      { op: 'replace', path: '/attributes/purchasable_offer', value: [{ currency: M.ccy, audience: 'ALL', our_price: [{ schedule: [{ value_with_tax: price }] }], marketplace_id: M.id }] },
      { op: 'replace', path: '/attributes/fulfillment_availability', value: [{ fulfillment_channel_code: 'AMAZON_EU', marketplace_id: M.id }] },
      { op: 'replace', path: '/attributes/condition_type', value: [{ value: 'new_new', marketplace_id: M.id }] }];
    const r = await call(uid, 'PATCH', '/listings/2021-08-01/items/' + encodeURIComponent(c.seller_id) + '/' + encodeURIComponent(sku) + '?marketplaceIds=' + M.id + '&includedData=issues', { productType: 'PRODUCT', patches });
    const issues = ((r.j && r.j.issues) || []).map(x => (x.severity === 'WARNING' ? 'Warning: ' : '') + (x.message || x.code));
    if (!r.ok && !issues.length) issues.push(r.err);
    db.prepare('INSERT INTO sp_uploads(user_id,mkt,asin,sku,price,status,issues,preview,at) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, mkt, null, sku, price, r.ok ? (r.j.status || 'ACCEPTED') : 'ERROR', JSON.stringify(['Offer re-sent'].concat(issues)), 0, now());
    return { ok: r.ok, status: r.ok ? r.j.status : 'ERROR', issues };
  }
  async function offers(uid, b) {
    const c = creds(uid); if (!ready(c)) return { ok: false, error: 'Add your Amazon seller app details first' };
    const mkt = MKT[b.mkt] ? b.mkt : 'uk'; const M = MKT[mkt]; const preview = !!b.preview;
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200);
    const results = [];
    for (const it of items) {
      const asin = String(it.asin || '').toUpperCase(); const sku = String(it.sku || '').trim(); const price = Math.round(parseFloat(it.price) * 100) / 100;
      if (!/^[A-Z0-9]{10}$/.test(asin)) { results.push({ asin, sku, status: 'ERROR', issues: ['Bad ASIN'] }); continue; }
      if (!/^[\w.\-+ ]{1,40}$/.test(sku)) { results.push({ asin, sku, status: 'ERROR', issues: ['SKU missing or has characters Amazon won\'t take'] }); continue; }
      if (!(price > 0)) { results.push({ asin, sku, status: 'ERROR', issues: ['Enter a price'] }); continue; }
      const body = { productType: 'PRODUCT', requirements: 'LISTING_OFFER_ONLY', attributes: {
        condition_type: [{ value: 'new_new', marketplace_id: M.id }],
        merchant_suggested_asin: [{ value: asin, marketplace_id: M.id }],
        fulfillment_availability: [{ fulfillment_channel_code: 'AMAZON_EU', marketplace_id: M.id }],
        purchasable_offer: [{ currency: M.ccy, audience: 'ALL', our_price: [{ schedule: [{ value_with_tax: price }] }], marketplace_id: M.id }] } };
      const mq = Math.trunc(+it.maxQty); if (mq >= 1) body.attributes.max_order_quantity = [{ value: mq, marketplace_id: M.id }];
      if (!it.batteries) it.batteries = 'n'; if (!it.dg) it.dg = 'not_applicable'; // your defaults: No batteries, not dangerous goods (change them on the item when it's different)
      if (it.batteries === 'y' || it.batteries === 'n') body.attributes.batteries_required = [{ value: it.batteries === 'y', marketplace_id: M.id }];
      if (PTC[it.ptc]) body.attributes.product_tax_code = [{ value: it.ptc, marketplace_id: M.id }];
      if (DG[it.dg]) body.attributes.supplier_declared_dg_hz_regulation = [{ value: it.dg, marketplace_id: M.id }];
      const r = await call(uid, 'PUT', '/listings/2021-08-01/items/' + encodeURIComponent(c.seller_id) + '/' + encodeURIComponent(sku) + '?marketplaceIds=' + M.id + '&includedData=issues' + (preview ? '&mode=VALIDATION_PREVIEW' : ''), body);
      const issues = ((r.j && r.j.issues) || []).map(x => (x.severity === 'WARNING' ? 'Warning: ' : '') + (x.message || x.code));
      const status = r.ok ? (r.j.status || 'ACCEPTED') : 'ERROR'; if (!r.ok && !issues.length) issues.push(r.err);
      results.push({ asin, sku, price, status, issues });
      db.prepare('INSERT INTO sp_uploads(user_id,mkt,asin,sku,price,status,issues,preview,at) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, mkt, asin, sku, price, status, JSON.stringify(issues), preview ? 1 : 0, now());
      if (!preview && status === 'ACCEPTED') { // shows as listed straight away; the next report fills in Amazon's own details
        db.prepare('INSERT OR REPLACE INTO sp_listings(user_id,mkt,sku,asin,title,price,qty,status,channel,opened) VALUES(?,?,?,?,?,?,?,?,?,?)').run(uid, mkt, sku, asin, it.title || '', price, 0, 'Submitted', 'AMAZON_EU', now().slice(0, 10));
        db.prepare('DELETE FROM sp_prices WHERE user_id=? AND mkt=? AND asin=?').run(uid, mkt, asin);
      }
      await sleep(250); // Listings Items API: 5 a second
    }
    return { ok: true, preview, results };
  }

  async function notifyNeeds(uid) {
    const c = creds(uid); if (!c || !c.notify) return; const st = db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(uid) || {}; if (!st.discord_url) return;
    const n = needs(uid, mktsOf(c)[0]); if (!n.length) return;
    await discordPost(st.discord_url, { username: 'Accounts Hub', embeds: [{ title: '🏷️ ' + n.length + ' bought item' + (n.length === 1 ? '' : 's') + ' not listed yet', description: n.slice(0, 15).map(x => '`' + x.asin + '` ×' + x.qty + ' ' + String(x.title || '').slice(0, 60)).join('\n') + (n.length > 15 ? '\n…and ' + (n.length - 15) + ' more' : '') + '\n\nSet prices and create the offers on the hub\'s **Listings** page.', color: 0xD2B071 }] });
  }

  // ---- FBA inbound shipments (Fulfillment Inbound API v0): which shipment holds which SKUs and how many ----
  // Used to tie each Prep run to the shipment(s) its units went to, so STK gets the right cost on the right batch.
  const INB = new Set(); let onInbound = null;
  const nameDay = n => { n = String(n || ''); let m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(n); if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); m = /(\d{4})-(\d{2})-(\d{2})/.exec(n); return m ? m[0] : null; }; // Send to Amazon names shipments "FBA STA (21/11/2026 21:40)-XXX4"
  async function inbound2024(uid, M, after) {
    const B = '/inbound/fba/2024-03-20/inboundPlans'; const plans = []; let tok = null, pages = 0; const dbg = { listed: 0, inWindow: 0, planErr: null, shipments: 0, unconfirmed: 0, shipErr: null, itemErr: null, sampleKeys: null, sampleShipKeys: null };
    for (const st of ['SHIPPED', 'ACTIVE']) { tok = null; pages = 0; // Amazon lists only one status at a time (ACTIVE when none is given): shipped plans hold the real shipments
    do {
      const r = await call(uid, 'GET', B + '?pageSize=30&status=' + st + '&sortBy=CREATION_TIME&sortOrder=DESC' + (tok ? '&paginationToken=' + encodeURIComponent(tok) : ''));
      if (!r.ok) return { ok: false, status: r.status, error: r.err };
      const L = r.j.inboundPlans || []; dbg.listed += L.length; dbg['n_' + st] = (dbg['n_' + st] || 0) + L.length; if (!dbg.sampleKeys && L[0]) dbg.sampleKeys = Object.keys(L[0]).join(','); dbg.order = dbg.order || L.slice(0, 3).map(p => String(p.createdAt).slice(0, 10)).join('>'); for (const p of L) { if ((p.lastUpdatedAt || p.createdAt || '') < after) continue; plans.push(p); }
      tok = (r.j.pagination || {}).nextToken; await sleep(600); // read every page: Amazon's order isn't guaranteed
    } while (tok && ++pages < 40);
    }
    dbg.plans = plans.slice(0, 12).map(p => [String(p.name || '').slice(0, 40), p.status, String(p.createdAt || '').slice(0, 10)].join(' · '));
    const t = now(); let n = 0, items = 0;
    const up = db.prepare('INSERT INTO sp_inbound(user_id,shipment_id,name,status,fc,name_day,first_seen) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,shipment_id) DO UPDATE SET name=excluded.name, status=excluded.status, fc=excluded.fc, name_day=COALESCE(name_day, excluded.name_day)');
    for (const p of plans) {
      dbg.inWindow++; const rp = await call(uid, 'GET', B + '/' + encodeURIComponent(p.inboundPlanId)); await sleep(600); if (!rp.ok) { dbg.planErr = dbg.planErr || rp.status + ' ' + rp.err; continue; }
      if (!dbg.planKeys) dbg.planKeys = Object.keys(rp.j).join(',') + ' | shipments:' + JSON.stringify(rp.j.shipments || null).slice(0, 200);
      for (const sh of rp.j.shipments || []) {
        dbg.shipments++; const rs = await call(uid, 'GET', B + '/' + encodeURIComponent(p.inboundPlanId) + '/shipments/' + encodeURIComponent(sh.shipmentId)); await sleep(600); if (!rs.ok) { dbg.shipErr = dbg.shipErr || rs.status + ' ' + rs.err; continue; } if (!dbg.sampleShipKeys) dbg.sampleShipKeys = Object.keys(rs.j).join(',');
        const id = String(rs.j.shipmentConfirmationId || '').toUpperCase(); if (!/^FBA[A-Z0-9]{6,}$/.test(id)) { dbg.unconfirmed++; continue; } // not confirmed yet: no FBA15… ID to match STK by
        const day = String(p.createdAt || '').slice(0, 10) || null; const status = rs.j.status || sh.status || p.status || '';
        const prev = db.prepare('SELECT status, items_at FROM sp_inbound WHERE user_id=? AND shipment_id=?').get(uid, id);
        up.run(uid, id, String(rs.j.name || p.name || '').slice(0, 120), status, ((rs.j.destination || {}).warehouseId) || '', day, t); n++; shipEvent(uid, id, status, prev && prev.status);
        if (prev && prev.items_at && prev.status === status && Date.now() - new Date(prev.items_at).getTime() < 6 * 3600e3) continue;
        const got = new Map(); let it = null, ip = 0;
        do { const ri = await call(uid, 'GET', B + '/' + encodeURIComponent(p.inboundPlanId) + '/shipments/' + encodeURIComponent(sh.shipmentId) + '/items?pageSize=100' + (it ? '&paginationToken=' + encodeURIComponent(it) : '')); await sleep(600); if (!ri.ok) { dbg.itemErr = dbg.itemErr || ri.status + ' ' + ri.err; break; }
          for (const x of ri.j.items || []) { const k = String(x.msku || ''); if (k) got.set(k, (got.get(k) || 0) + (+x.quantity || 0)); } it = (ri.j.pagination || {}).nextToken; } while (it && ++ip < 20);
        db.prepare('DELETE FROM sp_inbound_items WHERE user_id=? AND shipment_id=?').run(uid, id);
        const ins = db.prepare('INSERT OR REPLACE INTO sp_inbound_items(user_id,shipment_id,sku,fnsku,shipped,received) VALUES(?,?,?,NULL,?,NULL)'); for (const [k, q] of got) ins.run(uid, id, k, q);
        db.prepare('UPDATE sp_inbound SET items_at=? WHERE user_id=? AND shipment_id=?').run(t, uid, id); items++;
      }
    }
    return { ok: true, shipments: n, refreshed: items, dbg };
  }
  try { db.exec('ALTER TABLE sp_creds ADD COLUMN inb_fix1 INTEGER'); } catch (e) { }
  for (const r of db.prepare('SELECT user_id FROM sp_creds WHERE inb_fix1 IS NULL').all()) { db.prepare('UPDATE sp_inbound SET items_at=NULL WHERE user_id=?').run(r.user_id); db.prepare('UPDATE sp_creds SET inb_fix1=1, inb_at=NULL WHERE user_id=?').run(r.user_id); } // 13.5.74: re-read all shipment contents (150 days)
  async function syncInbound(uid, full) {
    const c = creds(uid); if (!ready(c) || INB.has(uid)) return { ok: false, error: ready(c) ? 'Already checking' : 'Add your Amazon seller app details first' };
    INB.add(uid);
    try {
      const M = MKT[mktsOf(c)[0]] || MKT.uk; const t0 = new Date();
      const after = (!full && c.inb_at ? new Date(new Date(c.inb_at).getTime() - 2 * 864e5) : new Date(Date.now() - 150 * 864e5)).toISOString();
      const ST = 'WORKING,READY_TO_SHIP,SHIPPED,IN_TRANSIT,DELIVERED,CHECKED_IN,RECEIVING,CLOSED,CANCELLED,DELETED,ERROR';
      let q = '/fba/inbound/v0/shipments?MarketplaceId=' + M.id + '&QueryType=DATE_RANGE&ShipmentStatusList=' + ST + '&LastUpdatedAfter=' + encodeURIComponent(after) + '&LastUpdatedBefore=' + encodeURIComponent(t0.toISOString());
      const seen = []; let pages = 0; let v0denied = null;
      while (q && pages++ < 40) {
        const r = await call(uid, 'GET', q);
        if (!r.ok && r.status === 403 && pages === 1) { v0denied = r.err; break; } // try Amazon's newer inbound API instead
        if (!r.ok) throw new Error(r.status === 403 ? 'Amazon refused (403) · Amazon said: "' + String(r.err || '').slice(0, 160) + '". Reading shipments needs the "Amazon Fulfillment" role ticked on your app (Solution Provider Portal › Edit App), then Authorize again and put the new refresh token in the hub\'s Amazon settings.' : 'Shipments: ' + r.err + ' (HTTP ' + r.status + ')');
        const pl = r.j.payload || {}; for (const x of pl.ShipmentData || []) seen.push(x);
        q = pl.NextToken ? '/fba/inbound/v0/shipments?MarketplaceId=' + M.id + '&QueryType=NEXT_TOKEN&NextToken=' + encodeURIComponent(pl.NextToken) : null;
        await sleep(600);
      }
      if (v0denied != null) { // Fulfillment Inbound v2024-03-20: inbound plans -> shipments (FBA15… confirmation IDs) -> items
        const r2 = await inbound2024(uid, M, after);
        if (!r2.ok) throw new Error('Amazon refused both shipments APIs · v0: "' + String(v0denied).slice(0, 80) + '" · v2024: "' + String(r2.error).slice(0, 80) + '" (HTTP ' + r2.status + '). Reading shipments needs the "Amazon Fulfillment" role on your app and a refresh token issued after it was added. If both are done, Amazon can take a little while to apply a new role.');
        db.prepare('UPDATE sp_creds SET inb_at=?, inb_ok=?, inb_err=NULL WHERE user_id=?').run(t0.toISOString(), now(), uid);
        try { if (onInbound) onInbound(uid); } catch (e) { console.error('inbound link', e.message); }
        return { ok: true, shipments: r2.shipments, refreshed: r2.refreshed, api: '2024-03-20', dbg: r2.dbg, window: after };
      }
      const t = now(); const up = db.prepare('INSERT INTO sp_inbound(user_id,shipment_id,name,status,fc,name_day,first_seen) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,shipment_id) DO UPDATE SET name=excluded.name, status=excluded.status, fc=excluded.fc, name_day=COALESCE(excluded.name_day, name_day)');
      let items = 0;
      for (const x of seen) {
        const id = String(x.ShipmentId || ''); if (!id) continue;
        const prev = db.prepare('SELECT status, items_at FROM sp_inbound WHERE user_id=? AND shipment_id=?').get(uid, id);
        up.run(uid, id, String(x.ShipmentName || '').slice(0, 120), x.ShipmentStatus || '', x.DestinationFulfillmentCenterId || '', nameDay(x.ShipmentName), t); shipEvent(uid, id, x.ShipmentStatus, prev && prev.status);
        const stale = !prev || !prev.items_at || prev.status !== (x.ShipmentStatus || '') || (!/CLOSED|CANCELLED|DELETED/.test(x.ShipmentStatus || '') && Date.now() - new Date(prev.items_at).getTime() > 6 * 3600e3);
        if (!stale) continue;
        // one shipment's items: Amazon's by-shipment call returns every item, and can hand back a NextToken that just repeats the same page,
        // so a repeated page (or token) stops the loop; real further pages come from the shipmentItems NEXT_TOKEN call (13.5.74 fix: quantities were counted up to 20 times)
        let iq = '/fba/inbound/v0/shipments/' + encodeURIComponent(id) + '/items?MarketplaceId=' + M.id; const got = []; let ip = 0; const pagesSeen = new Set(), toks = new Set();
        while (iq && ip++ < 20) { const r = await call(uid, 'GET', iq); if (!r.ok) { if (ip > 1) break; throw new Error('Shipment ' + id + ' contents: ' + r.err); } const pl = r.j.payload || {}; const L = pl.ItemData || []; // a follow-up page Amazon won't give: keep what the first page listed
          const sig = JSON.stringify(L.map(it => [it.SellerSKU, it.FulfillmentNetworkSKU, it.QuantityShipped, it.QuantityReceived])); if (L.length && pagesSeen.has(sig)) break; pagesSeen.add(sig);
          for (const it of L) if (!it.ShipmentId || String(it.ShipmentId).toUpperCase() === id.toUpperCase()) got.push(it);
          const nt = pl.NextToken; if (!nt || toks.has(nt)) break; toks.add(nt);
          iq = '/fba/inbound/v0/shipmentItems?MarketplaceId=' + M.id + '&QueryType=NEXT_TOKEN&NextToken=' + encodeURIComponent(nt); await sleep(600); }
        db.prepare('DELETE FROM sp_inbound_items WHERE user_id=? AND shipment_id=?').run(uid, id);
        const ins = db.prepare('INSERT OR REPLACE INTO sp_inbound_items(user_id,shipment_id,sku,fnsku,shipped,received) VALUES(?,?,?,?,?,?)');
        const sum = new Map(); for (const it of got) { const k = String(it.SellerSKU || ''); if (!k) continue; const s0 = sum.get(k) || { fnsku: it.FulfillmentNetworkSKU || '', shipped: 0, received: 0 }; s0.shipped += +it.QuantityShipped || 0; s0.received += +it.QuantityReceived || 0; sum.set(k, s0); }
        for (const [k, v] of sum) ins.run(uid, id, k, v.fnsku, v.shipped, v.received);
        db.prepare('UPDATE sp_inbound SET items_at=? WHERE user_id=? AND shipment_id=?').run(t, uid, id); items++;
      }
      db.prepare('UPDATE sp_creds SET inb_at=?, inb_ok=?, inb_err=NULL WHERE user_id=?').run(t0.toISOString(), t, uid);
      try { if (onInbound) onInbound(uid); } catch (e) { console.error('inbound link', e.message); }
      return { ok: true, shipments: seen.length, refreshed: items };
    } catch (e) { db.prepare('UPDATE sp_creds SET inb_at=?, inb_err=? WHERE user_id=?').run(new Date().toISOString(), String(e.message).slice(0, 300), uid); return { ok: false, error: e.message }; }
    finally { INB.delete(uid); }
  }
  const inboundStatus = uid => { const c = creds(uid) || {}; return { set: ready(c), at: c.inb_ok || null, tried: c.inb_at || null, error: c.inb_err || null, shipments: (db.prepare('SELECT COUNT(*) n FROM sp_inbound WHERE user_id=?').get(uid) || {}).n || 0 }; };

  // ---- background refresh: stock every 15 min, sales hourly, listings every 2 h; Discord summary once a day ----
  const due = (at, ms) => !at || Date.now() - new Date(at).getTime() >= ms;
  // ---- removal orders coming back to you: Amazon's Removal Shipment Detail report → each parcel posted to your Returns channel ----
  db.exec('CREATE TABLE IF NOT EXISTS sp_removals(user_id INTEGER NOT NULL, order_id TEXT NOT NULL, sku TEXT NOT NULL, tracking TEXT NOT NULL, fnsku TEXT, carrier TEXT, shipment_date TEXT, request_date TEXT, qty INTEGER, disposition TEXT, rtype TEXT, first_at TEXT, posted_at TEXT, PRIMARY KEY(user_id, order_id, sku, tracking))');
  try { db.exec('ALTER TABLE sp_creds ADD COLUMN rem_at TEXT'); } catch (e) { }
  try { db.exec('ALTER TABLE settings ADD COLUMN returns_url TEXT'); } catch (e) { }
  for (const q of ['ALTER TABLE sp_removals ADD COLUMN sheet_at TEXT', 'ALTER TABLE settings ADD COLUMN returns_sheet_url TEXT', "ALTER TABLE settings ADD COLUMN returns_tab TEXT DEFAULT 'Returns'", 'ALTER TABLE settings ADD COLUMN returns_sheet_error TEXT']) { try { db.exec(q); } catch (e) { } }
  const REM = new Set();
  async function syncRemovals(uid, opts = {}) {
    if (REM.has(uid)) return { busy: true }; REM.add(uid);
    try {
      const c = creds(uid); if (!c || !ready(c)) return { ok: false, error: 'Amazon seller account not connected' };
      const mkt = mktsOf(c)[0] || 'uk'; const start = new Date(Date.now() - 45 * 864e5).toISOString();
      const rows = await report(uid, 'GET_FBA_FULFILLMENT_REMOVAL_SHIPMENT_DETAIL_DATA', [MKT[mkt].id], { dataStartTime: start });
      const firstEver = !db.prepare('SELECT 1 FROM sp_removals WHERE user_id=? LIMIT 1').get(uid); const t = now(); let fresh = 0;
      for (const x of rows) {
        const type = x['removal-order-type'] || ''; if (/liquidat|dispos/i.test(type)) continue; // only stock sent back to you
        const order = x['order-id'], sku = x['sku']; if (!order || !sku) continue; const tracking = x['tracking-number'] || '';
        const r = db.prepare('INSERT OR IGNORE INTO sp_removals(user_id,order_id,sku,tracking,fnsku,carrier,shipment_date,request_date,qty,disposition,rtype,first_at,posted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(uid, order, sku, tracking, x['fnsku'] || null, x['carrier'] || null, x['shipment-date'] || null, x['request-date'] || null, int(x['shipped-quantity']), x['disposition'] || null, type || null, t,
            // first time: parcels shipped more than 7 days ago are recorded, not posted (no flood of old ones)
            firstEver && x['shipment-date'] && Date.now() - new Date(x['shipment-date']).getTime() > 7 * 864e5 ? t : null);
        if (r.changes && firstEver && x['shipment-date'] && Date.now() - new Date(x['shipment-date']).getTime() > 7 * 864e5) db.prepare('UPDATE sp_removals SET sheet_at=? WHERE user_id=? AND order_id=? AND sku=? AND tracking=?').run(t, uid, order, sku, tracking);
        if (r.changes) fresh++;
      }
      db.prepare('UPDATE sp_creds SET rem_at=? WHERE user_id=?').run(t, uid);
      const posted = await postRemovals(uid); let sheet = 0; try { sheet = await sheetRemovals(uid); } catch (e) { console.error('removals sheet', e.message); }
      return { ok: true, rows: rows.length, fresh, posted, sheet };
    } finally { REM.delete(uid); }
  }
  // the same parcels into your prep sheet's Returns tab: Return Date, Removal ID, Product Title, ASIN, EAN, SKU, Total Qty (A–G).
  // The team's columns (Bundle, DG, Gated, Condition, Comments, List Price, Sales Channel) are never touched.
  async function sheetRemovals(uid) {
    const st = db.prepare('SELECT sheet_url, sheet_secret, returns_sheet_url, returns_tab FROM settings WHERE user_id=?').get(uid) || {};
    const url = st.returns_sheet_url || st.sheet_url; if (!url || !st.sheet_secret) return 0;
    const due = db.prepare('SELECT * FROM sp_removals WHERE user_id=? AND sheet_at IS NULL ORDER BY shipment_date, order_id, sku').all(uid); if (!due.length) return 0;
    const c = creds(uid); const mkt = (c && mktsOf(c)[0]) || 'uk';
    const info = sku => db.prepare('SELECT asin, title FROM sp_listings WHERE user_id=? AND sku=? LIMIT 1').get(uid, sku) || db.prepare('SELECT asin, title FROM sp_inventory WHERE user_id=? AND sku=? LIMIT 1').get(uid, sku) || {};
    const eans = {};
    const date = d => { const x = d ? new Date(d) : new Date(); const k = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(x); return '=DATE(' + +k.slice(0, 4) + ',' + +k.slice(5, 7) + ',' + +k.slice(8, 10) + ')'; };
    const rows = [], keys = [];
    for (const x of due) {
      const i = info(x.sku);
      if (i.asin && eans[i.asin] === undefined) { eans[i.asin] = ''; try { const r = await call(uid, 'GET', '/catalog/2022-04-01/items/' + i.asin + '?marketplaceIds=' + MKT[mkt].id + '&includedData=identifiers'); const ids = ((((r && r.j) || {}).identifiers || [])[0] || {}).identifiers || []; const id = (ids.find(v => v.identifierType === 'EAN') || ids.find(v => v.identifierType === 'UPC') || {}).identifier; if (id) eans[i.asin] = String(id); } catch (e) { } }
      rows.push([date(x.shipment_date || x.request_date), x.order_id, i.title || x.sku, i.asin || '', i.asin ? eans[i.asin] : '', x.sku, x.qty || 0]);
      keys.push('removal|' + x.order_id + '|' + x.sku + '|' + x.tracking);
    }
    const body = { secret: st.sheet_secret, tab: st.returns_tab || 'Returns', action: 'append', rows, keys, cols: [1, 2, 3, 4, 5, 6, 7], keyCol: 2 };
    let out;
    try { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: AbortSignal.timeout(45000) }); out = JSON.parse(await r.text()); }
    catch (e) { out = { ok: false, error: 'The sheet didn\'t reply properly' }; }
    if (!out.ok) { db.prepare('UPDATE settings SET returns_sheet_error=? WHERE user_id=?').run(String(out.error || 'refused').slice(0, 200), uid); return 0; }
    const t = now(); for (const x of due) db.prepare('UPDATE sp_removals SET sheet_at=? WHERE user_id=? AND order_id=? AND sku=? AND tracking=?').run(t, uid, x.order_id, x.sku, x.tracking);
    db.prepare('UPDATE settings SET returns_sheet_error=NULL WHERE user_id=?').run(uid);
    return out.added || 0;
  }
  async function postRemovals(uid) {
    const st = db.prepare('SELECT returns_url FROM settings WHERE user_id=?').get(uid) || {}; if (!st.returns_url) return 0;
    const due = db.prepare('SELECT * FROM sp_removals WHERE user_id=? AND posted_at IS NULL ORDER BY shipment_date, order_id').all(uid); if (!due.length) return 0;
    const c = creds(uid); const mkt = (c && mktsOf(c)[0]) || 'uk';
    const info = sku => db.prepare('SELECT asin, title FROM sp_listings WHERE user_id=? AND sku=? LIMIT 1').get(uid, sku) || db.prepare('SELECT asin, title FROM sp_inventory WHERE user_id=? AND sku=? LIMIT 1').get(uid, sku) || {};
    const parcels = new Map(); for (const r of due) { const k = r.order_id + '|' + r.tracking; if (!parcels.has(k)) parcels.set(k, []); parcels.get(k).push(r); }
    let n = 0;
    for (const [, items] of parcels) {
      const a = items[0]; const units = items.reduce((s, x) => s + (x.qty || 0), 0);
      const lines = items.map(x => { const i = info(x.sku); const sell = /unsellable/i.test(x.disposition || '') ? '❌ Unsellable' : /sellable/i.test(x.disposition || '') ? '✅ Sellable' : (x.disposition || '–');
        return '**' + (x.qty || 0) + ' ×** ' + String(i.title || x.sku).slice(0, 120) + '\n**SKU:** `' + x.sku + '`' + (i.asin ? '\n**ASIN:** [' + i.asin + '](https://www.' + MKT[mkt].name + '/dp/' + i.asin + ')' : '') + (x.fnsku ? '\n**FNSKU:** `' + x.fnsku + '`' : '') + '\n**Condition:** ' + sell; });
      const day = d => { try { return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }); } catch (e) { return d; } };
      const fields = [{ name: 'Removal order', value: '`' + a.order_id + '`', inline: false }, { name: 'Carrier', value: a.carrier ? String(a.carrier).replace(/_/g, ' ') : '–', inline: false }, { name: 'Tracking', value: a.tracking ? '`' + a.tracking + '`' : 'not given yet', inline: false }]; // each on its own line
      if (a.shipment_date) fields.push({ name: 'Shipped', value: day(a.shipment_date), inline: true }); if (a.request_date) fields.push({ name: 'Requested', value: day(a.request_date), inline: true });
      const r = await discordPost(st.returns_url, { username: 'Accounts Hub', embeds: [{ title: '📦 Removal on its way · ' + units + ' unit' + (units === 1 ? '' : 's'), description: lines.join('\n\n').slice(0, 3900), color: 0x5B8DEF, fields, footer: { text: 'Amazon removal shipment · ' + (a.rtype || 'Return') } }] }, true).catch(() => null);
      if (r && r.ok === false) break; // webhook not working: try again next time
      const tt = now(); for (const x of items) db.prepare('UPDATE sp_removals SET posted_at=? WHERE user_id=? AND order_id=? AND sku=? AND tracking=?').run(tt, uid, x.order_id, x.sku, x.tracking); n++;
      await sleep(1200);
    }
    return n;
  }
  async function tick() {
    const ukNow = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
    const ukDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
    for (const c of db.prepare('SELECT * FROM sp_creds').all()) {
      if (ready(c) && !INB.has(c.user_id) && due(c.inb_at, 30 * 60e3)) syncInbound(c.user_id).catch(e => console.error('sp inbound', e.message)); // shipments every 30 min
      if (ready(c) && due(c.rem_at, 3 * 3600e3) && (() => { const x = db.prepare('SELECT returns_url, returns_sheet_url, sheet_url FROM settings WHERE user_id=?').get(c.user_id) || {}; return x.returns_url || x.returns_sheet_url || x.sheet_url; })()) syncRemovals(c.user_id).catch(e => console.error('sp removals', e.message)); // removals every 3 hours, when a Returns channel is set
      if (!ready(c) || RUN.has(c.user_id)) continue;
      const parts = []; if (due(c.inv_at, EVERY.inv)) parts.push('inv'); if (due(c.list_at, EVERY.list)) parts.push('list'); if (due(c.sales_at, EVERY.sales)) parts.push('sales');
      const summary = c.notify && c.last_run_day !== ukDay && ukNow >= (c.sync_time || '06:00') && !!c.last_ok;
      if (!parts.length && !summary) continue;
      (async () => { // each user on their own, so one slow report never holds up anyone else
        if (parts.length) await sync(c.user_id, 'auto', parts);
        if (summary) { db.prepare('UPDATE sp_creds SET last_run_day=? WHERE user_id=?').run(ukDay, c.user_id); await notifyNeeds(c.user_id).catch(e => console.error('sp notify', e.message)); }
      })().catch(e => console.error('sp-api', e.message));
    }
  }

  // ---- what the Listings page shows ----
  function view(uid, mkt) {
    const c = creds(uid);
    const base = { set: ready(c), dgOptions: DG, ptcOptions: PTC, mkts: Object.keys(MKT).map(k => ({ key: k, name: MKT[k].name, ccy: MKT[k].ccy })) };
    if (!c) return { ...base, creds: null };
    const my = mktsOf(c); mkt = my.includes(mkt) ? mkt : my[0];
    const credsOut = { sellerId: c.seller_id, clientIdTail: (c.client_id || '').slice(-6), hasSecret: !!c.secret_enc, hasRefresh: !!c.refresh_enc, mkts: my, syncTime: c.sync_time, notify: !!c.notify, stores: (() => { try { return JSON.parse(c.stores || '[]'); } catch (e) { return []; } })() };
    const sales = new Map(db.prepare('SELECT asin, units30 FROM sp_sales WHERE user_id=? AND mkt=?').all(uid, mkt).map(r => [r.asin, r.units30]));
    const inv = db.prepare('SELECT * FROM sp_inventory WHERE user_id=? AND mkt=? ORDER BY available DESC, title').all(uid, mkt).map(r => ({ sku: r.sku, asin: r.asin, title: r.title, available: r.available, inbound: r.inbound, reserved: r.reserved, unfulfillable: r.unfulfillable, sold30: sales.get(r.asin) || 0 }));
    const lst = db.prepare('SELECT status, COUNT(*) n FROM sp_listings WHERE user_id=? AND mkt=? GROUP BY status').all(uid, mkt);
    const synced = !!c.last_ok;
    return { ...base, creds: credsOut, mkt, lastSync: c.last_sync, lastOk: c.last_ok, invAt: c.inv_at, listAt: c.list_at, salesAt: c.sales_at, lastErr: c.last_err, running: RUN.get(uid) || null, synced,
      listings: { active: lst.filter(r => /^active$/i.test(r.status)).reduce((s, r) => s + r.n, 0), all: lst.reduce((s, r) => s + r.n, 0) },
      inventory: inv, needs: synced ? needs(uid, mkt) : [], skipped: db.prepare('SELECT asin, at FROM sp_skip WHERE user_id=? ORDER BY at DESC LIMIT 50').all(uid),
      uploads: db.prepare('SELECT asin, sku, price, status, issues, preview, at, mkt FROM sp_uploads WHERE user_id=? ORDER BY id DESC LIMIT 40').all(uid).map(r => ({ ...r, issues: JSON.parse(r.issues || '[]') })) };
  }
  // the SKU each ASIN is (or will be) listed under, for the prep sheet: your live listing's SKU, else the one Listings will create
  function skuMap(uid) {
    const c = creds(uid); if (!c) return {}; const mkt = mktsOf(c)[0]; const out = {};
    const rank = st => /^active$/i.test(st || '') ? 0 : /submitted/i.test(st || '') ? 1 : 2;
    for (const r of db.prepare('SELECT asin, sku, status FROM sp_listings WHERE user_id=? AND mkt=? AND asin IS NOT NULL').all(uid, mkt)) {
      const cur = out[r.asin]; if (!cur || rank(r.status) < rank(cur.status)) out[r.asin] = { sku: r.sku, listed: true, status: r.status || '' };
    }
    if (c.last_ok) for (const n of needs(uid, mkt)) if (!out[n.asin]) out[n.asin] = { sku: n.sku, listed: false };
    return out;
  }
  // stock + sales per ASIN for the Selling review
  function stockMap(uid) {
    const c = creds(uid); if (!c || !c.last_ok) return null; const mkt = mktsOf(c)[0]; const out = {};
    for (const r of db.prepare('SELECT asin, SUM(available) a, SUM(inbound) i, SUM(reserved) r FROM sp_inventory WHERE user_id=? AND mkt=? AND asin IS NOT NULL GROUP BY asin').all(uid, mkt)) out[r.asin] = { available: r.a || 0, inbound: r.i || 0, reserved: r.r || 0, sold30: 0 };
    for (const r of db.prepare('SELECT asin, units30 FROM sp_sales WHERE user_id=? AND mkt=?').all(uid, mkt)) (out[r.asin] ||= { available: 0, inbound: 0, reserved: 0, sold30: 0 }).sold30 = r.units30;
    return { mkt, at: c.last_ok, items: out };
  }

  return { report, restricted, offerSellers, syncRemovals, postRemovals, sheetRemovals, catalog, offerCount, syncInbound, inboundStatus, setOnInbound: f => { onInbound = f; }, nameDay, fees, skuMap, inspect, refix, DG, saveCreds, forget, test, sync: syncLater, syncNow: sync, tick, view, needs, setPrice, skip, buyBox, offers, stockMap, MKT };
};
