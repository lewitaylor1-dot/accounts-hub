// Deal finder: shops' sale pages read by the Discount profile, each product matched to Amazon (barcode first, name second),
// priced against the Buy Box and Amazon's fees, and the keepers posted to Discord as DEAL FOUND. You mark each one
// Bought / Not for me / Wrong match, which steers what it alerts on next.
module.exports = ({ db, now, sp, discordPost, secure, onWatchlist, onNearMiss }) => {
  const SECU = secure || { seal: s => s, open: s => s, sealed: () => true, publicUrl: async () => true }; // tests run without encryption
  const T = require('./taste.js')({ db, now }); /* your sourcing taste, learnt from leads you've judged */
  // Amazon's fee estimate already includes VAT (confirmed 16 Dec), so nothing is added on top
  const FEE_VAT = 0; const FEE_DST = 0.02; /* Amazon UK's 2% digital services fee on top of referral + FBA fees: SP-API's estimate leaves it out, SellerAmp counts it (checked against SellerAmp on 8 deals, 21 Dec 2026) */ const REF = 0.153 * (1 + FEE_VAT) * (1 + FEE_DST); // referral share of the sale price, VAT included (for the max buy / breakeven sums)
  async function feesV(uid, list) { const f = await sp().fees(uid, 'uk', list); const out = {}; for (const [k, v] of Object.entries(f || {})) out[k] = v == null ? v : Math.round(v * (1 + FEE_VAT) * (1 + FEE_DST) * 100) / 100; return out; }
  try { const admin = db.prepare('SELECT id FROM users WHERE is_admin=1 ORDER BY id LIMIT 1').get(); const f = require('path').join(__dirname, 'seed', 'va-leads.csv'); /* first start: learn from Jasmin's Deals To Review sheet (Dec 2026 copy) */
    if (admin && require('fs').existsSync(f) && !db.prepare('SELECT 1 FROM taste_leads WHERE user_id=? LIMIT 1').get(admin.id)) T.importCsv(admin.id, require('fs').readFileSync(f, 'utf8'), 'Jasmin\'s sheet, 15 Dec 2026');
    if (admin && !db.prepare('SELECT 1 FROM taste_brands WHERE user_id=? LIMIT 1').get(admin.id)) T.include(admin.id, ['Ninja', 'Ryobi', 'HP', 'MSI', 'Philips', 'Tonies']); /* brands you told it you buy (15 Dec) */ } catch (e) { console.error('taste seed', e.message); }
  db.exec(`
CREATE TABLE IF NOT EXISTS deal_sources(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, enabled INTEGER DEFAULT 1, max INTEGER DEFAULT 40, read_max INTEGER DEFAULT 12,
  last_at TEXT, last_status TEXT, last_message TEXT, last_tiles INTEGER, added_at TEXT NOT NULL, UNIQUE(user_id, url));
CREATE TABLE IF NOT EXISTS deal_items(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, source_id INTEGER, url TEXT NOT NULL, title TEXT, tile_price REAL, was REAL, price REAL, buyable TEXT, ean TEXT,
  asin TEXT, amz_title TEXT, match TEXT, rank INTEGER, rank_cat TEXT, bb REAL, fees REAL, profit REAL, roi REAL, status TEXT DEFAULT 'new', verdict TEXT, alerted_at TEXT, alerted_price REAL,
  seen_at TEXT, read_at TEXT, matched_at TEXT, error TEXT, UNIQUE(user_id, url));
CREATE TABLE IF NOT EXISTS deal_rules(user_id INTEGER PRIMARY KEY, min_profit REAL DEFAULT 1, min_roi REAL DEFAULT 20, max_rank INTEGER, every_h INTEGER DEFAULT 6, live INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS deal_hooks(user_id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, last_at TEXT, received INTEGER DEFAULT 0, last_raw TEXT);
CREATE TABLE IF NOT EXISTS deal_discord(user_id INTEGER PRIMARY KEY, token TEXT, bot_name TEXT, checked_at TEXT, error TEXT);
CREATE TABLE IF NOT EXISTS deal_channels(user_id INTEGER NOT NULL, channel_id TEXT NOT NULL, name TEXT, last_id TEXT, last_at TEXT, taken INTEGER DEFAULT 0, error TEXT, PRIMARY KEY(user_id, channel_id));
CREATE TABLE IF NOT EXISTS deal_skip(user_id INTEGER NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(user_id, kind, value));`);

  for (const q of ['ALTER TABLE deal_items ADD COLUMN hold TEXT', 'ALTER TABLE deal_items ADD COLUMN ai_why TEXT', 'ALTER TABLE deal_items ADD COLUMN ok_by TEXT']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN ai_check TEXT', 'ALTER TABLE deal_items ADD COLUMN ai_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN ai_auto INTEGER DEFAULT 1']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN sales INTEGER', 'ALTER TABLE deal_items ADD COLUMN sales_at TEXT', 'ALTER TABLE deal_items ADD COLUMN offers INTEGER', 'ALTER TABLE deal_items ADD COLUMN fba_offers INTEGER',
    'ALTER TABLE deal_rules ADD COLUMN alt_roi REAL DEFAULT 15', 'ALTER TABLE deal_rules ADD COLUMN keepa_key TEXT', 'ALTER TABLE deal_rules ADD COLUMN webhook TEXT', 'ALTER TABLE deal_items ADD COLUMN image TEXT', 'ALTER TABLE deal_items ADD COLUMN msg_id TEXT', 'ALTER TABLE deal_items ADD COLUMN msg_channel TEXT', 'ALTER TABLE deal_items ADD COLUMN reason TEXT', 'ALTER TABLE deal_items ADD COLUMN shop_name TEXT', 'ALTER TABLE deal_rules ADD COLUMN max_amz_pct INTEGER DEFAULT 50', 'ALTER TABLE deal_rules ADD COLUMN spike_pct INTEGER DEFAULT 15', 'ALTER TABLE deal_rules ADD COLUMN keepa_tokens INTEGER', 'ALTER TABLE deal_rules ADD COLUMN keepa_error TEXT', 'ALTER TABLE deal_items ADD COLUMN bb90 REAL', 'ALTER TABLE deal_items ADD COLUMN amz_pct INTEGER', 'ALTER TABLE deal_items ADD COLUMN drops30 INTEGER', 'ALTER TABLE deal_items ADD COLUMN keepa_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN alt_sales INTEGER DEFAULT 500', 'ALTER TABLE deal_rules ADD COLUMN alt_sellers INTEGER DEFAULT 5', 'ALTER TABLE deal_items ADD COLUMN drops90 INTEGER', 'ALTER TABLE deal_rules ADD COLUMN min_drops INTEGER', 'ALTER TABLE deal_rules ADD COLUMN drops_days INTEGER DEFAULT 30', 'ALTER TABLE deal_items ADD COLUMN conf INTEGER', 'ALTER TABLE deal_items ADD COLUMN conf_why TEXT', 'ALTER TABLE deal_items ADD COLUMN wrong_why TEXT', 'ALTER TABLE deal_items ADD COLUMN wrong_fix TEXT', 'ALTER TABLE deal_items ADD COLUMN wrong_ai TEXT', 'ALTER TABLE deal_items ADD COLUMN wrong_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN ai_key TEXT', 'ALTER TABLE deal_rules ADD COLUMN ai_error TEXT', 'CREATE TABLE IF NOT EXISTS deal_learn(user_id INTEGER, kind TEXT, value TEXT, made_at TEXT, PRIMARY KEY(user_id, kind, value))', 'ALTER TABLE deal_sources ADD COLUMN finder_id INTEGER', 'CREATE TABLE IF NOT EXISTS deal_finder(user_id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 0, every_h INTEGER DEFAULT 24, cats TEXT, min_sales INTEGER DEFAULT 300, max_sellers INTEGER DEFAULT 8, min_bb REAL DEFAULT 8, max_bb REAL DEFAULT 80, min_drops INTEGER, per_run INTEGER DEFAULT 25, last_at TEXT, last_n INTEGER, last_error TEXT)', 'CREATE TABLE IF NOT EXISTS deal_finder_items(id INTEGER PRIMARY KEY, user_id INTEGER, asin TEXT, title TEXT, ean TEXT, bb REAL, fee REAL, max_cost REAL, sales INTEGER, offers INTEGER, made_at TEXT, UNIQUE(user_id, asin))', 'ALTER TABLE deal_rules ADD COLUMN gh_repo TEXT', 'ALTER TABLE deal_rules ADD COLUMN gh_token TEXT', 'ALTER TABLE deal_rules ADD COLUMN gh_sha TEXT', 'ALTER TABLE deal_rules ADD COLUMN gh_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN gh_n INTEGER', 'ALTER TABLE deal_rules ADD COLUMN gh_error TEXT', 'ALTER TABLE deal_rules ADD COLUMN owned_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN owned_day TEXT', 'ALTER TABLE deal_rules ADD COLUMN owned_n INTEGER', 'ALTER TABLE deal_rules ADD COLUMN owned_error TEXT', 'CREATE TABLE IF NOT EXISTS deal_finder_shops(id INTEGER PRIMARY KEY, user_id INTEGER, name TEXT, tpl TEXT, enabled INTEGER DEFAULT 1, UNIQUE(user_id, tpl))']) { try { db.exec(q); } catch (e) { /* already there */ } }
  try { db.exec('CREATE TABLE IF NOT EXISTS rank_hist(asin TEXT NOT NULL, at TEXT NOT NULL, rank INTEGER NOT NULL, cat TEXT); CREATE INDEX IF NOT EXISTS rank_hist_a ON rank_hist(asin, at)'); } catch (e) { }
  try { db.exec('CREATE TABLE IF NOT EXISTS argos_ean(cat TEXT PRIMARY KEY, ean TEXT, title TEXT, source TEXT, at TEXT); CREATE TABLE IF NOT EXISTS serp_usage(month TEXT PRIMARY KEY, n INTEGER)'); } catch (e) { }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN shop_url TEXT', 'ALTER TABLE deal_items ADD COLUMN ean_source TEXT', 'ALTER TABLE deal_items ADD COLUMN ean_conf TEXT', "ALTER TABLE deal_rules ADD COLUMN argos_route TEXT DEFAULT 'serpapi_only'", 'ALTER TABLE deal_rules ADD COLUMN serp_key TEXT', 'ALTER TABLE deal_rules ADD COLUMN serp_budget INTEGER DEFAULT 200', 'ALTER TABLE deal_rules ADD COLUMN bd_key TEXT', 'ALTER TABLE deal_rules ADD COLUMN bd_test TEXT', 'ALTER TABLE deal_rules ADD COLUMN vat_reg INTEGER DEFAULT 1', 'ALTER TABLE deal_rules ADD COLUMN check_hook TEXT', 'ALTER TABLE deal_rules ADD COLUMN check_daily INTEGER', 'ALTER TABLE deal_items ADD COLUMN check_msg TEXT', 'ALTER TABLE deal_items ADD COLUMN check_ch TEXT', 'ALTER TABLE deal_items ADD COLUMN check_at TEXT', 'ALTER TABLE deal_items ADD COLUMN check_done TEXT', 'ALTER TABLE deal_items ADD COLUMN review_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN review_last TEXT', 'ALTER TABLE deal_items ADD COLUMN no_by TEXT', 'ALTER TABLE deal_items ADD COLUMN no_at TEXT']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_rules ADD COLUMN ai_real_sales INTEGER DEFAULT 1', 'ALTER TABLE deal_rules ADD COLUMN near_miss INTEGER DEFAULT 1', 'ALTER TABLE deal_rules ADD COLUMN near_loss REAL DEFAULT 3']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_rules ADD COLUMN wl_at TEXT', 'ALTER TABLE deal_rules ADD COLUMN wl_sha TEXT', 'ALTER TABLE deal_rules ADD COLUMN wl_error TEXT']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_rules ADD COLUMN hp_profit REAL DEFAULT 10', 'ALTER TABLE deal_rules ADD COLUMN hp_drops INTEGER DEFAULT 3']) { try { db.exec(q); } catch (e) { } } // big-profit exception to the BSR drops rule
  for (const q of ['ALTER TABLE deal_items ADD COLUMN cand_bb REAL', 'ALTER TABLE deal_items ADD COLUMN est_sales INTEGER', 'ALTER TABLE deal_items ADD COLUMN own_drops INTEGER', 'ALTER TABLE deal_items ADD COLUMN own_days REAL']) { try { db.exec(q); } catch (e) { } }
  try { db.exec('CREATE TABLE IF NOT EXISTS deal_once(k TEXT PRIMARY KEY, at TEXT)'); if (db.prepare("SELECT 1 FROM deal_once WHERE k='fees_vat'").get() && !db.prepare("SELECT 1 FROM deal_once WHERE k='fees_vat_undo'").get()) { /* one-off: 13.5.50 added VAT to fees that already included it; open deals put back */
    db.exec("UPDATE deal_items SET fees=ROUND(fees/1.2,2), profit=ROUND(bb-ROUND(fees/1.2,2)-price,2), roi=CASE WHEN price>0 THEN ROUND((bb-ROUND(fees/1.2,2)-price)/price*100,1) ELSE roi END WHERE status='new' AND alerted_at IS NULL AND fees IS NOT NULL AND bb IS NOT NULL AND price IS NOT NULL"); }
    if (!db.prepare("SELECT 1 FROM deal_once WHERE k='fees_vat_undo'").get()) db.prepare("INSERT INTO deal_once(k, at) VALUES('fees_vat_undo', ?)").run(now()); } catch (e) { console.error('fees vat undo', e.message); }
  try { db.exec('CREATE TABLE IF NOT EXISTS deal_once(k TEXT PRIMARY KEY, at TEXT)'); if (!db.prepare("SELECT 1 FROM deal_once WHERE k='held_before_1215'").get()) { /* one-off (16 Dec): held deals from before 15 Dec set aside, so the list starts from 15/12. Set aside, not deleted */
    const n = db.prepare("UPDATE deal_items SET status='no', reason='cleared: held before 15 Dec' WHERE status='new' AND hold IS NOT NULL AND alerted_at IS NULL AND seen_at < '2026-12-15'").run().changes; db.prepare("INSERT INTO deal_once(k, at) VALUES('held_before_1215', ?)").run(now()); console.log('held before 15 Dec set aside:', n); } } catch (e) { console.error('held clear', e.message); }
  try { db.exec('CREATE TABLE IF NOT EXISTS deal_shop_age(host TEXT PRIMARY KEY, created TEXT, at TEXT)'); } catch (e) { }
  try { db.exec('ALTER TABLE deal_rules ADD COLUMN share_hook TEXT'); } catch (e) { } try { db.exec('ALTER TABLE deal_rules ADD COLUMN keepa_refill_at TEXT'); } catch (e) { }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN amz_brand TEXT', 'ALTER TABLE deal_items ADD COLUMN page_status TEXT', 'ALTER TABLE deal_items ADD COLUMN page_mpn TEXT', 'ALTER TABLE deal_items ADD COLUMN page_brand TEXT', 'ALTER TABLE deal_items ADD COLUMN shop_age TEXT']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN amz_image TEXT', 'ALTER TABLE deal_items ADD COLUMN amz_specs TEXT', 'ALTER TABLE deal_items ADD COLUMN pick_at TEXT']) { try { db.exec(q); } catch (e) { } }
  for (const q of ['ALTER TABLE deal_items ADD COLUMN taste INTEGER', 'ALTER TABLE deal_items ADD COLUMN taste_why TEXT', 'ALTER TABLE deal_items ADD COLUMN ai_taste TEXT', 'ALTER TABLE deal_items ADD COLUMN ai_taste_why TEXT', 'ALTER TABLE deal_finder ADD COLUMN taste_turn INTEGER DEFAULT 0']) { try { db.exec(q); } catch (e) { } }
  // one-off: drops taken from monitor webhooks before labelled prices were read (an eBay average or the monitor's own profit could be taken as the price) are cleared; new drops come in right
  try { db.exec('CREATE TABLE IF NOT EXISTS deal_meta(k TEXT PRIMARY KEY)'); if (!db.prepare("SELECT 1 FROM deal_meta WHERE k='hook_prices_v2'").get()) { db.exec("DELETE FROM deal_items WHERE status='new' AND source_id IN (SELECT id FROM deal_sources WHERE url LIKE 'hook:%')"); db.exec("INSERT INTO deal_meta VALUES('hook_prices_v2')"); } } catch (e) { }
  try { if (!db.prepare("SELECT 1 FROM deal_meta WHERE k='name_kind_v1'").get()) { db.exec("INSERT INTO deal_meta VALUES('name_kind_v1')"); setTimeout(() => { try {
    for (const r of db.prepare("SELECT id, title, amz_title FROM deal_items WHERE match='name' AND status='new'").all()) if (!sameKind(r.title, r.amz_title)) db.prepare("UPDATE deal_items SET asin=NULL, match='none', profit=NULL, roi=NULL, bb=NULL, fees=NULL WHERE id=?").run(r.id);
  } catch (e) { } }, 0); } } catch (e) { }
  try { if (!db.prepare("SELECT 1 FROM deal_meta WHERE k='conf_v1'").get()) { db.exec("INSERT INTO deal_meta VALUES('conf_v1')"); setTimeout(() => { try {
    for (const r of db.prepare("SELECT * FROM deal_items WHERE asin IS NOT NULL AND conf IS NULL").all()) { const cf = confidence(r, r.amz_title, r.match, r.bb); db.prepare('UPDATE deal_items SET conf=?, conf_why=? WHERE id=?').run(cf.conf, cf.why, r.id); }
  } catch (e) { } }, 0); } } catch (e) { }
  // first picks, aimed at your categories (health & beauty, toys, pets) and not the shops your Discord monitors already cover
  const STARTERS = [
    ['Boots · Sale', 'https://www.boots.com/sale'],
    ['Superdrug · Offers', 'https://www.superdrug.com/offers'],
    ['LOOKFANTASTIC · Offers', 'https://www.lookfantastic.com/c/health-beauty/offers/'],
    ['The Entertainer · Sale', 'https://www.thetoyshop.com/sale'],
    ['Smyths · Offers', 'https://www.smythstoys.com/uk/en-gb/offers'],
    ['Pets at Home · Offers', 'https://www.petsathome.com/offers'],
  ];
  const seed = uid => { if (db.prepare('SELECT 1 FROM deal_sources WHERE user_id=? LIMIT 1').get(uid)) return; const t = now();
    for (const [n, u] of STARTERS) db.prepare('INSERT OR IGNORE INTO deal_sources(user_id,name,url,added_at) VALUES(?,?,?,?)').run(uid, n, u, t);
    db.prepare('INSERT OR IGNORE INTO deal_rules(user_id) VALUES(?)').run(uid); };
  // keys and webhook addresses are stored encrypted (hub.key in the data folder); anything still plain text is sealed the first time it's read
  const SECRET_COLS = ['keepa_key', 'ai_key', 'serp_key', 'bd_key', 'gh_token', 'webhook', 'share_hook', 'check_hook'];
  const rules = uid => { seed(uid); const r = db.prepare('SELECT * FROM deal_rules WHERE user_id=?').get(uid); if (!r) return r;
    for (const c of SECRET_COLS) { const v = r[c]; if (v == null || v === '') continue;
      if (!SECU.sealed(v)) { try { db.prepare('UPDATE deal_rules SET ' + c + '=? WHERE user_id=?').run(SECU.seal(v), uid); } catch (e) { } }
      else r[c] = SECU.open(v); }
    return r; };
  // VAT-registered sums, the way SellerAmp does them: VAT owed on the sale (1/6 of the Buy Box) comes off, VAT on the shop price is reclaimed, Amazon's fees are reclaimable so they count ex VAT. ROI is profit ÷ the price you pay.
  const VR = 1.2; const vatReg = uid => { try { return (rules(uid).vat_reg ?? 1) !== 0; } catch (e) { return true; } };
  const pf = (v, sale, fee, cost) => v ? sale / VR - fee - cost / VR : sale - fee - cost;
  const maxBuyOf = (v, sale, fee, roi) => v ? (sale / VR - fee) / (roi + 1 / VR) : (sale - fee) / (1 + roi);
  const breakevenOf = (v, cost, fixed) => v ? (fixed + cost / VR) / (1 / VR - REF) : (cost + fixed) / (1 - REF);
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const r2 = x => x == null ? null : Math.round(x * 100) / 100;

  // the sale pages due a look (handed to the Discount profile with its portal run)
  // no clothing or footwear anywhere in deals or the Keepa finder: Amazon's category says so, or the title is plainly a garment or shoe
  const APPAREL_CAT = /fashion|clothing|shoes|footwear|apparel|sportswear/i;
  const APPAREL_T = /\b(?:(?<!potty |toilet |baby |toddler )trainers?(?! (?:cups?|seats?|pants|wheels|bikes?|steps?))|sneakers?|shoes?(?! (?:racks?|polish|cleaners?|horns?|storage|cabinets?|organisers?|organizers?|laces|deodori[sz]ers?|sprays?|bags?|trees?|brushes?|stretchers?))|football boots|hiking boots|walking boots|ankle boots|chelsea boots|hoodies?|sweatshirts?|t-?shirts?|tee shirts?|polo shirts?|joggers|jogging bottoms|tracksuits?|jeans|leggings|sports bras?|underwear|boxer shorts|knickers|slippers|sandals|flip ?flops|crocs|jumpers?(?! (?:cables?|leads?|packs?|starters?))|cardigans?|blouses?|chinos|swimsuits?|bikinis?|pyjamas|dressing gowns?|beanie hats?|baseball caps?)\b/i;
  // ---- never worth checking: too big or heavy for FBA, large appliances/furniture/garden furniture, Christmas decorations (TVs and soundbars always allowed) ----
  const ALWAYS_OK = /\b(tvs?|televisions?|smart tv|oled|qled|soundbars?|sound bar)\b/i;
  const BIG_WORDS = [
    ['Large appliance', /\b(washing machine|washer[ -]dryer|tumble dryer|dishwasher|fridge|freezer|american[- ]style fridge|range cooker|built[- ]in oven|single oven|double oven|induction hob|gas hob|ceramic hob|cooker hood|chimney hood|wine cooler)\b/i],
    ['Furniture', /\b(sofa|sofa bed|armchair|recliner chair|mattress|bed frame|divan|ottoman bed|wardrobe|chest of drawers|dining table|dining set|sideboard|bookcase)\b/i],
    ['Garden furniture', /\b(garden furniture|patio set|rattan|bistro set|sun lounger|gazebo|parasol|garden shed|storage shed|greenhouse|trampoline|hot tub|swim spa|bbq grill station|garden sofa|corner sofa set|pergola)\b/i],
    ['Christmas décor', /\b(christmas tree|xmas tree|artificial tree|pre[- ]lit tree|christmas decorations?|xmas decorations?|baubles?|tinsel|christmas wreath|wreath|garland|christmas lights|fairy lights|nativity|tree topper|christmas inflatable|light[- ]up reindeer)\b/i],
  ];
  const BIG_CAT = /large appliances|furniture|garden furniture|seasonal d[eé]cor|christmas d[eé]cor/i;
  function unfit(cat, title, specs) {
    const t = String(title || ''); if (ALWAYS_OK.test(t) && !/\b(stand|cabinet|unit|bracket|mount)\b/i.test(t)) return null;
    const sp0 = specs || {}; if (sp0.pkgKg > 31.5) return 'too big for FBA: ' + sp0.pkgKg + ' kg'; if (sp0.pkgCm > 175) return 'too big for FBA: ' + sp0.pkgCm + ' cm long';
    for (const [lab, re] of BIG_WORDS) if (re.test(t)) return lab.toLowerCase();
    if (cat && BIG_CAT.test(String(cat))) return String(cat).toLowerCase();
    return null;
  }
  // clear private label: no real brand, or a made-up marketplace brand with only the brand selling it (brands you buy are always allowed)
  function privateLabel(uid, brand, offers) {
    const b = String(brand || '').trim(); if (!b) return null; /* brand not known (older deals): no call */ if (/^(generic|unbranded|no brand)$/i.test(b)) return 'private label (no brand)';
    try { const m = T.model(uid); const k = T.brandOf(b); if (m && m.mine && (m.mine.told.includes(k) || m.mine.listed.includes(k))) return null; if (m && m.likes.brands.some(x => x.v === k)) return null; } catch (e) { }
    const one = b.replace(/\s+/g, ''); const KNOWN = /^(LEGO|ASUS|ACER|MSI|JBL|AEG|SMEG|BRITA|OXO|VTECH|WORX|DEWALT|NERF|CASIO|BOSE|SONOS|DYSON|BEKO|NIKON|CANON|GARMIN|ANKER|TOMMEE|NUK|MAM|CORSAIR|RAZER|HYPERX|SAMSUNG|PHILIPS|BOSCH|BRAUN|TEFAL|RYOBI|MAKITA|STANLEY|NINJA|SHARK|LOGITECH|TONIES|PLAYMOBIL|HASBRO|MATTEL|NESCAFE|TASSIMO|NESPRESSO|LAVAZZA|CLARINS|NIVEA|LOREAL|GILLETTE|ORAL-?B|DUREX|HUGGIES|PAMPERS)$/i;
    const odd = /^[A-Z]{4,12}$/.test(one) && !KNOWN.test(one); /* a brand Amazon shows in capitals that isn't a known one: typical of marketplace private label */
    if (odd && offers != null && offers <= 2) return 'private label (' + b + ', ' + offers + ' seller' + (offers === 1 ? '' : 's') + ')';
    return null;
  }
  const apparel = (cat, ...titles) => (cat && APPAREL_CAT.test(String(cat))) || titles.some(t => t && APPAREL_T.test(String(t)));
  { // one-off on start: open deals and finder picks that are clothing or footwear are set aside (and their shop searches stopped)
    try { for (const r of db.prepare("SELECT id, rank_cat, amz_title, title FROM deal_items WHERE status='new'").all()) if (apparel(r.rank_cat, r.amz_title, r.title)) db.prepare("UPDATE deal_items SET status='no', reason='clothing' WHERE id=?").run(r.id); } catch (e) { }
    try { for (const r of db.prepare('SELECT id, title FROM deal_finder_items').all()) if (apparel(null, r.title)) { db.prepare('UPDATE deal_sources SET enabled=0 WHERE finder_id=?').run(r.id); db.prepare('DELETE FROM deal_finder_items WHERE id=?').run(r.id); } } catch (e) { }
  }
  setTimeout(() => { try { for (const it of db.prepare("SELECT * FROM deal_items WHERE status='new' AND alerted_at IS NULL AND profit IS NOT NULL AND asin IS NOT NULL").all()) { const h = gateOf(it, rules(it.user_id)); if (h !== (it.hold || null)) db.prepare('UPDATE deal_items SET hold=? WHERE id=?').run(h, it.id); } } catch (e) { } }, 2000); // existing unsent matches: held back under the strict rules too
  function due(uid) {
    const R = rules(uid); if (!R.live) return [];
    const cut = new Date(Date.now() - (R.every_h || 6) * 3600e3 + 10 * 60e3).toISOString();
    const pages = db.prepare("SELECT id, url, max FROM deal_sources WHERE user_id=? AND enabled=1 AND finder_id IS NULL AND url NOT LIKE 'hook:%' AND (last_at IS NULL OR last_at < ?) ORDER BY COALESCE(last_at, '')").all(uid, cut);
    // Keepa finder: shop searches for Amazon best-sellers, a batch per portal run so runs stay short
    for (const f of db.prepare("SELECT id, url FROM deal_sources WHERE user_id=? AND enabled=1 AND finder_id IS NOT NULL AND last_at IS NULL ORDER BY id LIMIT 30").all(uid)) pages.push({ id: f.id, url: f.url, max: 24 });
    return pages;
  }
  // ---- your own monitor's Discord-style webhook (Slashd and the like): each drop it posts becomes a deal to match ----
  const crypto = require('crypto');
  function hookKey(uid) { seed(uid); let h = db.prepare('SELECT * FROM deal_hooks WHERE user_id=?').get(uid); if (!h) { db.prepare('INSERT INTO deal_hooks(user_id,key) VALUES(?,?)').run(uid, crypto.randomBytes(18).toString('base64url')); h = db.prepare('SELECT * FROM deal_hooks WHERE user_id=?').get(uid); } return h; }
  const hookUser = key => (db.prepare('SELECT user_id FROM deal_hooks WHERE key=?').get(String(key || '')) || {}).user_id || null;
  function hookIn(uid, body) {
    const t = now(); db.prepare('UPDATE deal_hooks SET last_at=?, received=received+1, last_raw=? WHERE user_id=?').run(t, JSON.stringify(body).slice(0, 4000), uid);
    const name = String(body.username || 'Monitor').slice(0, 40); const surl = 'hook:' + norm(name).replace(/ /g, '-');
    db.prepare('INSERT OR IGNORE INTO deal_sources(user_id,name,url,added_at) VALUES(?,?,?,?)').run(uid, name + ' · webhook', surl, t);
    const src = db.prepare('SELECT * FROM deal_sources WHERE user_id=? AND url=?').get(uid, surl); db.prepare("UPDATE deal_sources SET last_at=?, last_status='ok' WHERE id=?").run(t, src.id);
    const ids = [];
    const embeds = [].concat(body.embeds || []); if (!embeds.length && body.content) { const lines = String(body.content).split('\n').filter(Boolean); embeds.push({ title: (lines[0] || '').replace(/https?:\/\/\S+/g, '').trim(), description: body.content }); }
    for (const e of embeds) {
      const text = [e.title, e.description, ...(e.fields || []).map(f => f.name + ' ' + f.value), e.footer && e.footer.text, e.author && e.author.name].filter(Boolean).join('\n');
      const link = e.url || ((/\((https?:\/\/[^)\s]+)\)/.exec(text) || [])[1]) || ((/https?:\/\/\S+/.exec(text) || [])[0]); if (!link || /discord(app)?\.(com|gg)/.test(link)) continue; // a Slashd-style redirect link is kept: the browser follows it to the shop
      // prices: a labelled field wins ("Now" / "Was"); a monitor's own extras (eBay sold average, its profit, ROI, savings) are never read as prices
      const amt = v => { const m = /£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/.exec(String(v || '')); return m ? +m[1].replace(/,/g, '') : null; };
      const F = (e.fields || []).map(f => ({ n: String(f.name || '').toLowerCase().replace(/[^a-z ]/g, '').trim(), v: String(f.value || '') }));
      const NOW = /^(now|price|current|now price|sale|sale price|deal price|new price|our price|buy price|cost)\b/, WAS = /^(was|rrp|old|old price|previous|before|list price|original)\b/;
      const EXTRA = /(profit|roi|ebay|sold|average|avg|fee|saving|save|cashback|margin|drop|discount|buy box|amazon)/;
      const fNow = F.find(f => NOW.test(f.n) && !EXTRA.test(f.n)), fWas = F.find(f => WAS.test(f.n));
      const plain = [e.title, e.description, ...F.filter(f => !EXTRA.test(f.n)).map(f => f.v)].filter(Boolean).join('\n');
      const ps = [...plain.matchAll(/£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/g)].map(m => +m[1].replace(/,/g, '')).filter(x => x > 0);
      const arrow = /£\s?([\d,]+(?:\.\d{1,2})?)\s*(?:→|->|➜|to)\s*£\s?([\d,]+(?:\.\d{1,2})?)/.exec(plain);
      let price = fNow ? amt(fNow.v) : arrow ? +arrow[2].replace(/,/g, '') : ps.length ? Math.min(...ps) : null;
      let was = fWas ? amt(fWas.v) : arrow ? +arrow[1].replace(/,/g, '') : (ps.length > 1 ? Math.max(...ps) : null);
      if (price == null) continue; if (was != null && was <= price) was = null;
      const title = String(e.title || '').replace(/[*_`]/g, '').trim().slice(0, 300); if (!title) continue;
      const ex = db.prepare('SELECT * FROM deal_items WHERE user_id=? AND url=?').get(uid, link.slice(0, 600));
      if (ex && ['no', 'wrong'].includes(ex.status) && !(ex.price != null && price < ex.price - 0.004)) continue;
      const img = (e.thumbnail && e.thumbnail.url) || (e.image && e.image.url) || null;
      const shopName = String((e.author && e.author.name) || (/\bin:\s*([^\n]+)/i.exec(e.description || '') || [])[1] || '').replace(/[*_`]/g, '').trim().slice(0, 60) || null; // the shop, not the monitor
      const stockF = F.find(f => /^stock|availability/.test(f.n)); const stock = stockF ? (/out of stock|sold out|unavailable/i.test(stockF.v) ? 'no' : /in stock|available/i.test(stockF.v) ? 'yes' : null) : null;
      if (!ex) db.prepare('INSERT INTO deal_items(user_id,source_id,url,title,tile_price,was,price,seen_at,image) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, src.id, link.slice(0, 600), title, price, was && was > price ? was : null, price, t, img);
      else db.prepare('UPDATE deal_items SET tile_price=?, was=?, price=?, seen_at=?, image=COALESCE(?, image), read_at=CASE WHEN ABS(COALESCE(price,0)-?)>0.01 THEN NULL ELSE read_at END WHERE id=?').run(price, was && was > price ? was : null, price, t, img, price, ex.id);
      db.prepare('UPDATE deal_items SET shop_name=COALESCE(?, shop_name), buyable=COALESCE(?, buyable) WHERE user_id=? AND url=?').run(shopName, stock, uid, link.slice(0, 600));
      ids.push((db.prepare('SELECT id FROM deal_items WHERE user_id=? AND url=?').get(uid, link.slice(0, 600)) || {}).id);
    }
    (async () => { for (const id of ids) { try { await match(uid, id); } catch (e) { db.prepare('UPDATE deal_items SET error=? WHERE id=?').run(String(e.message || e).slice(0, 160), id); } } })(); // matched in the background
    return ids.length;
  }

  // a sale page's tiles: store them, and say which product pages are worth opening (new, price moved, or not looked at for 3 days)
  function tiles(uid, b) {
    const src = db.prepare('SELECT * FROM deal_sources WHERE id=? AND user_id=?').get(Math.trunc(+b.sourceId), uid); if (!src) return { read: [] };
    const t = now(); const list = (b.tiles || []).slice(0, 120);
    db.prepare('UPDATE deal_sources SET last_at=?, last_status=?, last_message=?, last_tiles=? WHERE id=?').run(t, b.status || (list.length ? 'ok' : 'empty'), b.message || null, list.length, src.id);
    const skipBrand = new Set(db.prepare("SELECT value FROM deal_skip WHERE user_id=? AND kind='word'").all(uid).map(r => r.value));
    const read = [];
    if (src.finder_id) { // a Keepa finder search: only tiles that look like the Amazon product and are cheap enough are opened (two at most), then the search is done
      db.prepare('UPDATE deal_sources SET enabled=0 WHERE id=?').run(src.id);
      const F = db.prepare('SELECT * FROM deal_finder_items WHERE id=?').get(src.finder_id); if (!F) return { read };
      const fw = norm(F.title).split(' ').filter(w => w.length > 2); const shopName = src.name.replace(/^(Finder|Storefront) · /, '').replace(/ · .*$/, '');
      const cand = list.filter(x => x.url && x.title && sameKind(x.title, F.title) && (x.price == null || !F.max_cost || x.price <= F.max_cost * 1.05))
        .map(x => { const tt = ' ' + norm(x.title) + ' '; return { x, s: fw.length ? fw.filter(w => tt.includes(' ' + w + ' ')).length / fw.length : 0 }; }).filter(c => c.s >= 0.45).sort((a, b) => b.s - a.s).slice(0, 2);
      for (const { x } of cand) { const url = String(x.url).slice(0, 600); const ex = db.prepare('SELECT * FROM deal_items WHERE user_id=? AND url=?').get(uid, url);
        if (ex && ['no', 'wrong'].includes(ex.status)) continue;
        if (!ex) db.prepare('INSERT INTO deal_items(user_id,source_id,url,title,tile_price,was,seen_at,image,shop_name) VALUES(?,?,?,?,?,?,?,?,?)').run(uid, src.id, url, String(x.title).slice(0, 300), x.price ?? null, x.was ?? null, t, x.img ? String(x.img).slice(0, 600) : null, shopName + (src.sf_note ? ' · from storefront: ' + src.sf_note : ' · Keepa finder'));
        else db.prepare('UPDATE deal_items SET tile_price=?, seen_at=? WHERE id=?').run(x.price ?? null, t, ex.id);
        read.push(url); }
      return { read };
    }
    for (const x of list) {
      if (!x.url || !x.title) continue; const url = String(x.url).slice(0, 600);
      if ([...skipBrand].some(w => norm(x.title).includes(w))) continue; // "Not for me" on this brand before
      const ex = db.prepare('SELECT * FROM deal_items WHERE user_id=? AND url=?').get(uid, url);
      if (!ex) db.prepare('INSERT INTO deal_items(user_id,source_id,url,title,tile_price,was,seen_at,image) VALUES(?,?,?,?,?,?,?,?)').run(uid, src.id, url, String(x.title).slice(0, 300), x.price ?? null, x.was ?? null, t, x.img ? String(x.img).slice(0, 600) : null);
      else db.prepare('UPDATE deal_items SET tile_price=?, was=?, seen_at=?, source_id=? WHERE id=?').run(x.price ?? null, x.was ?? null, t, src.id, ex.id);
      const moved = ex && ex.tile_price != null && x.price != null && Math.abs(ex.tile_price - x.price) > Math.max(0.05, ex.tile_price * 0.01);
      const stale = !ex || !ex.read_at || Date.now() - Date.parse(ex.read_at) > 3 * 864e5;
      if ((ex && ['no', 'wrong'].includes(ex.status) && !moved)) continue;
      if (!ex || moved || stale) read.push(url);
      if (read.length >= (src.read_max || 12)) break;
    }
    return { read };
  }

  // one product page read: match it to Amazon and price it
  async function item(uid, b) {
    const it = db.prepare('SELECT * FROM deal_items WHERE user_id=? AND url=?').get(uid, String(b.url || '')); if (!it) return { ok: false };
    const t = now();
    if (b.error) { db.prepare('UPDATE deal_items SET read_at=?, error=? WHERE id=?').run(t, String(b.error).slice(0, 160), it.id); return { ok: true }; }
    const ean = String(b.gtin || '').replace(/\D/g, '') || null; const price = b.price != null && +b.price > 0 ? +b.price : it.tile_price;
    if (ean && !it.ean) { for (const k of cacheKeys(it, b.finalUrl || it.shop_url || it.url)) db.prepare('INSERT INTO argos_ean(cat, ean, title, source, at) VALUES(?,?,?,?,?) ON CONFLICT(cat) DO UPDATE SET ean=excluded.ean, source=excluded.source, at=excluded.at').run(k, ean, String(it.title).slice(0, 200), 'hubaio', now()); db.prepare("UPDATE deal_items SET ean_source='hubaio', ean_conf='high' WHERE id=?").run(it.id); }
    db.prepare('UPDATE deal_items SET read_at=?, price=?, buyable=?, ean=COALESCE(?, ean), title=COALESCE(?, title), error=NULL WHERE id=?').run(t, price, b.buyable || null, ean, b.title ? String(b.title).slice(0, 300) : null, it.id);
    try { await match(uid, it.id); } catch (e) { db.prepare('UPDATE deal_items SET error=? WHERE id=?').run(String(e.message || e).slice(0, 160), it.id); }
    return { ok: true };
  }

  // ---- Keepa (your API key): monthly sales, sellers, 90-day Buy Box, how often Amazon itself is in stock, rank drops ----
  async function keepa(uid, asin) {
    const R = rules(uid); if (!R.keepa_key) return null;
    if (R.keepa_tokens != null && R.keepa_tokens < 5 && R.keepa_refill_at && Date.now() < Date.parse(R.keepa_refill_at)) return null; // out of tokens: don't ask (it pushes the balance further down); the catch-up checks it once they refill
    const r = await fetch('https://api.keepa.com/product?key=' + encodeURIComponent(R.keepa_key) + '&domain=2&asin=' + asin + '&stats=90&buybox=1&history=0');
    const j = await r.json().catch(() => null);
    if (j && j.tokensLeft != null && j.tokensLeft < 5) db.prepare('UPDATE deal_rules SET keepa_refill_at=? WHERE user_id=?').run(new Date(Date.now() + Math.max(60e3, j.refillIn || 0, j.refillRate > 0 ? (5 - j.tokensLeft) / j.refillRate * 60e3 : 0)).toISOString(), uid);
    if (r.status === 429 && !(j && j.tokensLeft != null)) db.prepare('UPDATE deal_rules SET keepa_refill_at=? WHERE user_id=?').run(new Date(Date.now() + 5 * 60e3).toISOString(), uid);
    if (j && j.tokensLeft != null) db.prepare('UPDATE deal_rules SET keepa_tokens=?, keepa_error=? WHERE user_id=?').run(j.tokensLeft, r.ok ? null : ((j.error && j.error.message) || 'Keepa ' + r.status), uid);
    if (!r.ok || !j || !j.products || !j.products[0]) return null;
    const p = j.products[0], st = p.stats || {}; const at = (a, i) => a && a[i] != null && a[i] >= 0 ? a[i] : null; const gbp = v => v == null ? null : Math.round(v) / 100;
    const oos = at(st.outOfStockPercentage90, 0); const amzPct = p.availabilityAmazon === -1 && oos == null ? 0 : oos == null ? null : 100 - oos;
    return { sales: p.monthlySold > 0 ? p.monthlySold : null, offers: at(st.current, 11), bb90: gbp(at(st.avg90, 18)), amzPct, drops30: st.salesRankDrops30 >= 0 ? st.salesRankDrops30 : null, drops90: st.salesRankDrops90 >= 0 ? st.salesRankDrops90 : null, rank: at(st.current, 3) };
  }
  async function keepaTest(key) { const r = await fetch('https://api.keepa.com/token?key=' + encodeURIComponent(key)); const j = await r.json().catch(() => null); if (!r.ok || !j || j.tokensLeft == null) throw new Error('Keepa didn\'t accept that API key'); return j.tokensLeft; }
  // ---- a name match has to agree on the things that make it a different product: size, strength, pack, set ----
  const sizes = t => { const out = new Set(); const T = String(t || '').toLowerCase().replace(/,/g, '.');
    for (const m of T.matchAll(/(\d+(?:\.\d+)?)\s*(ml|millilitres?|l|litres?|ltr|cl|g|grams?|kg|oz|fl\.?\s?oz)\b/g)) { let n = +m[1]; let u = m[2].replace(/\s|\./g, '');
      if (/^(l|litre|litres|ltr)$/.test(u)) { n *= 1000; u = 'ml'; } else if (u === 'cl') { n *= 10; u = 'ml'; } else if (/^millilitre/.test(u)) u = 'ml'; else if (u === 'kg') { n *= 1000; u = 'g'; } else if (/^gram/.test(u)) u = 'g'; else if (/oz/.test(u)) u = 'oz';
      out.add(Math.round(n * 10) / 10 + u); }
    return out; };
  const packOf = t => { const m = /\b(?:pack of|x\s?)(\d{1,3})\b|\b(\d{1,3})\s?(?:x\b|pack\b|pk\b|count\b|ct\b|capsules|tablets|sachets|pods|wipes)/i.exec(String(t || '')); return m ? +(m[1] || m[2]) : null; };
  const strength = t => { const T = String(t || '').toLowerCase(); return /eau de parfum|\bedp\b/.test(T) ? 'edp' : /eau de toilette|\bedt\b/.test(T) ? 'edt' : /eau de cologne|\bedc\b|\bcologne\b/.test(T) ? 'edc' : /\bextrait\b|\bparfum\b(?! ?\w*ed)/.test(T) ? 'parfum' : /\bbody mist\b|\bbody spray\b/.test(T) ? 'mist' : null; };
  const isSet = t => /\b(gift set|giftset|set of|\bset\b|duo|trio|bundle|collection|coffret)\b/i.test(String(t || ''));
  function sameKind(shopT, amzT) {
    const a = sizes(shopT), b = sizes(amzT); if (a.size && b.size && ![...a].some(x => b.has(x))) return false; // 50ml isn't 100ml
    if (a.size && !b.size && /\b(ml|g)\b/i.test(String(amzT))) return false;
    const sa = strength(shopT), sb = strength(amzT); if (sa && sb && sa !== sb) return false; // EDT isn't EDP
    const pa = packOf(shopT), pb = packOf(amzT); if (pa && pb && pa !== pb) return false; // a 3-pack isn't a single
    if (pb && pb > 1 && !pa) return false; // Amazon multipack vs a shop listing that doesn't say pack
    if (isSet(shopT) !== isSet(amzT)) return false; // a gift set isn't the bottle on its own
    return true;
  }
  // ---- the retailer's own page: its product data (barcode, model number, brand, photo), read once per drop. Many shops publish it for Google; some block it, then the title is used ----
  function pageFactsFrom(html) {
    const out = {}; const blocks = []; const re = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi; let m;
    while ((m = re.exec(html))) { try { blocks.push(JSON.parse(m[1].trim())); } catch (e) { } }
    const flat = []; const walk = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); flat.push(x); if (x['@graph']) walk(x['@graph']); if (x.hasVariant) walk(x.hasVariant); };
    blocks.forEach(walk);
    const p = flat.find(x => /product/i.test([].concat(x['@type'] || []).join(' ')));
    if (p) {
      const g = String(p.gtin13 || p.gtin || p.gtin12 || p.gtin14 || p.gtin8 || (p.offers && [].concat(p.offers)[0] && ([].concat(p.offers)[0].gtin13 || [].concat(p.offers)[0].gtin)) || '').replace(/\D/g, '');
      if (g.length >= 8 && g.length <= 14 && !/^0+$/.test(g)) out.ean = g.length === 14 && g.startsWith('0') ? g.slice(1) : g;
      if (p.mpn) out.mpn = String(p.mpn).slice(0, 40);
      const b = p.brand && (typeof p.brand === 'string' ? p.brand : p.brand.name); if (b) out.brand = String(b).slice(0, 60);
      const im = [].concat(p.image || [])[0]; const imu = im && (typeof im === 'string' ? im : im.url || im.contentUrl); if (imu && /^https:\/\//.test(imu)) out.image = imu;
      if (p.size) out.size = String(typeof p.size === 'object' ? p.size.name || '' : p.size).slice(0, 40);
      { const offs = [].concat(p.offers || []).flatMap(o => o && o.offers ? [].concat(o.offers) : [o]).filter(Boolean); const o = offs.find(x => x.price != null || x.lowPrice != null); // today's price and stock from the shop's own product data
        if (o) { const pr = parseFloat(String(o.price ?? o.lowPrice).replace(/[^0-9.]/g, '')); if (pr > 0) out.price = pr; if (o.priceCurrency) out.currency = o.priceCurrency; if (o.availability) out.stock = /InStock|LimitedAvailability|InStoreOnly|OnlineOnly|PreOrder/i.test(o.availability) ? 'in_stock' : /OutOfStock|SoldOut|Discontinued/i.test(o.availability) ? 'out_of_stock' : null; } }
    }
    if (!out.ean) { const mm = /itemprop=["']gtin1?3?["'][^>]*content=["'](\d{8,14})["']|"(?:gtin1?[2-4]?|ean1?3?|ean_code|barcode|upc)"\s*:\s*"?(\d{8,14})\b/i.exec(html); if (mm) out.ean = mm[1] || mm[2]; } /* also the page's own data (Argos, Currys etc. carry "ean" in their product JSON) */
    if (!out.image) { const og = /<meta[^>]+property=["']og:image["'][^>]+content=["'](https:[^"']+)["']/i.exec(html); if (og) out.image = og[1]; }
    return out;
  }
  // a live price check for a shop the price client doesn't cover: the shop's own product data, one normal request (never for shops that refuse automated requests)
  async function pageCheck(url) {
    if (REFUSING.test(hostName(url))) return { ok: false, error_code: 'not_checked', error: 'Shop refuses automated requests' };
    const f = await pageFacts(url);
    if (f.price) return { ok: true, retailer: hostName(url), price: String(f.price), currency: f.currency || 'GBP', stock_status: f.stock || null, ean: f.ean || null, status_code: 200, fetched_at: now() };
    const code = /\((\d{3})\)/.exec(f.status || ''); return { ok: false, retailer: hostName(url), status_code: code ? +code[1] : null, error_code: /blocked/.test(f.status) ? 'blocked' : 'no_price', error: 'Shop page: ' + f.status, fetched_at: now() };
  }
  async function pageFacts(url) {
    if (REFUSING.test(hostName(url))) return { status: 'not read (shop refuses automated requests)' };
    if (!(await SECU.publicUrl(url))) return { status: 'not read (not a public web address)' };
    try {
      const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 9000);
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AccountsHub/1.0; product check)', 'Accept': 'text/html', 'Accept-Language': 'en-GB' }, signal: ac.signal, redirect: 'manual' }).finally(() => clearTimeout(tm));
      if (r.status >= 300 && r.status < 400) return { status: 'not read (redirected)' };
      if (!r.ok) return { status: 'blocked (' + r.status + ')' };
      const html = (await r.text()).slice(0, 2e6); const f = pageFactsFrom(html);
      return { status: Object.keys(f).length ? 'read' : 'no product data', ...f };
    } catch (e) { return { status: 'not reachable' }; }
  }
  // ---- how old the shop's website is (scam shops are usually months old). Asked once per domain, kept 90 days ----
  async function shopAge(url) {
    let h; try { h = new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return null; }
    const dom = h.split('.').slice(/\.(co|org|me|ltd|plc|net|ac|gov)\.uk$/.test(h) ? -3 : -2).join('.');
    const c = db.prepare('SELECT created, at FROM deal_shop_age WHERE host=?').get(dom); if (c && Date.now() - Date.parse(c.at) < 90 * 864e5) return c.created ? { dom, created: c.created } : null;
    let created = null;
    try { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 7000); const r = await fetch('https://rdap.org/domain/' + dom, { signal: ac.signal, headers: { Accept: 'application/rdap+json' } }).finally(() => clearTimeout(tm));
      if (r.ok) { const j = await r.json(); const ev = (j.events || []).find(e => /registration/i.test(e.eventAction)); if (ev && !isNaN(Date.parse(ev.eventDate))) created = new Date(ev.eventDate).toISOString(); } } catch (e) { }
    db.prepare('INSERT INTO deal_shop_age(host, created, at) VALUES(?,?,?) ON CONFLICT(host) DO UPDATE SET created=excluded.created, at=excluded.at').run(dom, created, now());
    return created ? { dom, created } : null;
  }
  const ageText = iso => { const y = (Date.now() - Date.parse(iso)) / (365.25 * 864e5); return y >= 1 ? y.toFixed(1).replace(/\.0$/, '') + ' years old' : Math.max(1, Math.round(y * 12)) + ' months old'; };
  // ---- sales without Keepa tokens ----
  // 1) estimated monthly sales from Amazon's sales rank: sales ≈ a × rank^-b per category, fitted from deals where Keepa did give monthly sales (refitted daily), with a rough default until there's data
  let curves = null, curvesAt = 0;
  function fitCurves() {
    const rows = db.prepare("SELECT rank, rank_cat, sales FROM deal_items WHERE rank > 0 AND sales > 0 AND rank_cat IS NOT NULL ORDER BY id DESC LIMIT 20000").all();
    const fit = pts => { if (pts.length < 25) return null; const X = pts.map(p => Math.log(p[0])), Y = pts.map(p => Math.log(p[1])); const n = X.length, mx = X.reduce((a, b) => a + b) / n, my = Y.reduce((a, b) => a + b) / n;
      let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (X[i] - mx) * (Y[i] - my); sxx += (X[i] - mx) ** 2; } const b = sxx ? -sxy / sxx : 0; if (!(b > 0.3 && b < 2)) return null; return { a: Math.exp(my + b * mx), b, n }; };
    const by = {}; for (const r of rows) (by[r.rank_cat] = by[r.rank_cat] || []).push([r.rank, r.sales]);
    const c = { _all: fit(rows.map(r => [r.rank, r.sales])) }; for (const [k, v] of Object.entries(by)) { const f = fit(v); if (f) c[k] = f; }
    curves = c; curvesAt = Date.now(); return c;
  }
  function estSales(rank, cat) {
    if (!(rank > 0)) return null; if (!curves || Date.now() - curvesAt > 864e5) fitCurves();
    const f = (cat && curves[cat]) || curves._all || { a: 120000, b: 0.95 }; /* default: rank 1,000 ≈ 170/mo, 10,000 ≈ 19/mo, 100,000 ≈ 2/mo */
    return Math.max(0, Math.round(f.a * Math.pow(rank, -f.b)));
  }
  // 2) the hub's own drops: every product worth watching has its rank recorded every 2 hours; each time the rank improves it's a sale (how Keepa counts drops)
  function ownDrops(asin, days = 30) {
    const h = db.prepare('SELECT at, rank FROM rank_hist WHERE asin=? AND at >= ? ORDER BY at').all(asin, new Date(Date.now() - days * 864e5).toISOString()); if (h.length < 2) return null;
    let d = 0; for (let i = 1; i < h.length; i++) if (h[i].rank < h[i - 1].rank * 0.97) d++; // a clear improvement, not noise
    return { drops: d, days: (Date.parse(h[h.length - 1].at) - Date.parse(h[0].at)) / 864e5 };
  }
  let tracking = false;
  async function rankTrack(uid) {
    if (tracking) return 0; tracking = true; let n = 0;
    try {
      const last = (db.prepare("SELECT MAX(at) m FROM rank_hist").get() || {}).m; if (last && Date.now() - Date.parse(last) < 2 * 3600e3) return 0;
      const R = rules(uid); const since = new Date(Date.now() - 21 * 864e5).toISOString();
      const asins = db.prepare("SELECT asin FROM deal_items WHERE user_id=? AND asin IS NOT NULL AND status IN ('new') AND profit >= ? AND seen_at >= ? GROUP BY asin ORDER BY MAX(seen_at) DESC LIMIT 3000").all(uid, (R.min_profit ?? 1) - 0.004, since).map(r => r.asin);
      const ins = db.prepare('INSERT INTO rank_hist(asin, at, rank, cat) VALUES(?,?,?,?)'); const t = now();
      for (let i = 0; i < asins.length; i += 20) {
        const list = await sp().catalog(uid, { asins: asins.slice(i, i + 20) }).catch(() => []);
        for (const x of list) if (x.rank > 0) { ins.run(x.asin, t, x.rank, x.rankCat || null); n++; }
        await new Promise(r => setTimeout(r, 600)); // Amazon allows about 2 lookups a second
      }
      db.prepare('DELETE FROM rank_hist WHERE at < ?').run(new Date(Date.now() - 95 * 864e5).toISOString());
    } finally { tracking = false; }
    return n;
  }
  // the sales picture for one deal, best source first: Keepa drops → the hub's own drops (3+ days of history) → estimate from rank
  function salesView(it, R) {
    const kd = R.drops_days === 90 ? it.drops90 : it.drops30;
    if (kd != null) return { drops: kd, src: 'keepa', text: kd + ' drops in ' + (R.drops_days === 90 ? 90 : 30) + 'd (Keepa)' };
    const o = ownDrops(it.asin, R.drops_days === 90 ? 90 : 30);
    if (o && o.days >= 3) { const per = Math.round(o.drops * (R.drops_days === 90 ? 90 : 30) / o.days); return { drops: per, src: 'hub', text: o.drops + ' drops in ' + o.days.toFixed(1).replace(/\.0$/, '') + ' days (hub) ≈ ' + per + '/' + (R.drops_days === 90 ? 90 : 30) + 'd' }; }
    const e = estSales(it.rank, it.rank_cat); if (e != null) return { drops: e, src: 'rank', text: '≈' + e + '/mo, estimated from rank #' + Number(it.rank).toLocaleString('en-GB') };
    return null;
  }
  // would this pass the BSR drops rule? Checked BEFORE any paid Claude call, so Claude is only paid for leads that could actually alert.
  // No sales data at all = no (it couldn't alert anyway). strict: the drops must be real (Keepa, or the hub's own rank readings), not an estimate
  // from the sales rank, which can say 40 a month for something Keepa shows 0 drops on. Used for the match check, which runs after Keepa.
  function dropsOk(R, row, profit, strict) {
    if (!R.min_drops) return true;
    const need = R.hp_profit != null && profit != null && profit >= R.hp_profit - 0.004 ? Math.min(R.min_drops, R.hp_drops ?? 0) : R.min_drops; if (!need) return true;
    let sv = null; try { sv = salesView({ ...row, asin: row.asin || '' }, R); } catch (e) { return false; }
    if (!sv) return false; if (strict && sv.src === 'rank' && R.ai_real_sales !== 0) return false; return sv.drops >= need;
  }
  // ---- Argos EANs without touching argos.co.uk (route: "serpapi_only" by default, or "disabled") ----
  // order, cheapest first: the EAN in the alert → the permanent cache (Argos catalogue number → EAN, never expires) → SerpApi Google Shopping (Argos as seller, GTIN if given; monthly budget) → SP-API keyword search, which is low confidence and always goes to REVIEW
  const REFUSING = /(^|\.)(argos\.co\.uk|currys\.co\.uk|boots\.com|superdrug\.com)$/i; // these shops refuse automated requests: the server never fetches their pages
  const hostName = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const isArgos = it => /argos/i.test(String(it.shop_name || '')) || /(^|\.)argos\.co\.uk$/i.test(hostName(it.shop_url || it.url));
  const argosCat = u => (/argos\.co\.uk\/(?:product|p)\/(\d{6,8})\b/i.exec(String(u || '')) || [])[1] || null;
  // a monitor's short link (Slashd etc.): ask that link where it goes without following it, so the shop's own address is known and the shop isn't contacted
  async function resolveLink(it) {
    if (it.shop_url) return it.shop_url; const h = hostName(it.url); if (!h || /(^|\.)(argos\.co\.uk|currys\.co\.uk|boots\.com|superdrug\.com|johnlewis\.com)$/i.test(h)) return it.url;
    if (!/slashd\.app|bit\.ly|tinyurl|t\.co|shorturl|rebrand\.ly|go\./i.test(h)) return it.url;
    let u = it.url;
    for (let i = 0; i < 4; i++) { try { if (!(await SECU.publicUrl(u))) break; /* never this machine or the local network */ const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 8000); const r = await fetch(u, { method: 'GET', redirect: 'manual', signal: ac.signal, headers: { 'User-Agent': 'AccountsHub/1.0 (link check)' } }).finally(() => clearTimeout(tm));
      const loc = r.headers.get('location'); if (!loc || r.status < 300 || r.status >= 400) break; u = new URL(loc, u).toString(); if (REFUSING.test(hostName(u)) || !/slashd|bit\.ly|tinyurl|t\.co|shorturl|rebrand|go\./i.test(hostName(u))) break; } catch (e) { break; } }
    if (u !== it.url) db.prepare('UPDATE deal_items SET shop_url=? WHERE id=?').run(u.slice(0, 600), it.id);
    return u;
  }
  const monthKey = () => new Date().toISOString().slice(0, 7);
  function serpUsed() { return (db.prepare('SELECT n FROM serp_usage WHERE month=?').get(monthKey()) || {}).n || 0; }
  function serpKey(R) { return R.serp_key || process.env.SERPAPI_KEY || null; }
  // Google Shopping (SerpApi) for one product: the listing from the same shop if Google has it, otherwise one whose title clearly is the same product; its GTIN if Google gives one
  async function serpShop(uid, R, title, model, shop) {
    const key = serpKey(R); if (!key) return { skipped: 'no SerpApi key' };
    const budget = R.serp_budget ?? 200; if (serpUsed() >= budget) { console.log('SerpApi: monthly budget of ' + budget + ' reached, step skipped'); return { skipped: 'budget reached (' + budget + ')' }; }
    const q = (model && !norm(title).includes(norm(model)) ? model + ' ' : '') + String(title).slice(0, 120);
    db.prepare('INSERT INTO serp_usage(month, n) VALUES(?, 1) ON CONFLICT(month) DO UPDATE SET n=n+1').run(monthKey());
    try {
      const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 20000);
      const r = await fetch('https://serpapi.com/search.json?engine=google_shopping&gl=uk&hl=en&google_domain=google.co.uk&q=' + encodeURIComponent(q) + '&api_key=' + encodeURIComponent(key), { signal: ac.signal }).finally(() => clearTimeout(tm));
      const j = await r.json().catch(() => null); if (!r.ok || !j || j.error) return { error: (j && j.error) || 'SerpApi ' + r.status };
      const list = [...(j.shopping_results || []), ...(j.inline_shopping_results || [])];
      const gtinOf = o => { if (!o) return null; for (const [k, v] of Object.entries(o)) { if (/gtin|ean|barcode|upc/i.test(k) && /^\d{8,14}$/.test(String(v).replace(/\D/g, ''))) return String(v).replace(/\D/g, ''); } return null; };
      const sk = norm(shop || '').split(' ').filter(w => w.length > 2)[0] || null;
      const same = sk ? list.find(x => norm(String(x.source || x.seller || '')).includes(sk)) : null;
      const words = norm(title).split(' ').filter(w => w.length > 2); const ov = x => { const tt = ' ' + norm(x.title || '') + ' '; return words.length ? words.filter(w => tt.includes(' ' + w + ' ')).length / words.length : 0; };
      const mc = modelCodes(title); const close = list.filter(x => gtinOf(x) && (ov(x) >= 0.7 || (mc.size && codesMeet(mc, modelCodes(x.title || ''))))).sort((a, b) => ov(b) - ov(a))[0] || null;
      const pick = same && gtinOf(same) ? same : close || same;
      return { found: !!pick, gtin: gtinOf(pick), title: pick ? pick.title : null, seller: pick ? (pick.source || pick.seller || null) : null };
    } catch (e) { return { error: 'SerpApi: ' + (e.name === 'AbortError' ? 'timed out' : e.message) }; }
  }
  // the barcode for any drop that hasn't got one (any shop): permanent cache (shop product address or title → EAN) → Google Shopping, only if it looks profitable → else a title match.
  // For shops that refuse automated requests (Argos, Currys, Boots, Superdrug) a title-only match is low confidence and always goes to REVIEW.
  const cacheKeys = (it, shopUrl) => { const cat = argosCat(shopUrl); let u = null; try { const x = new URL(shopUrl); u = 'u:' + x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, ''); } catch (e) { } return [cat, u, 't:' + norm(it.title).slice(0, 120)].filter(Boolean); };
  async function shopEan(uid, it) {
    const R = rules(uid); const route = R.argos_route || 'serpapi_only'; const refuses = REFUSING.test(hostName(it.shop_url || it.url)) || isArgos(it); const lowConf = refuses ? 'low' : 'title';
    if (it.ean) { if (!it.ean_source) db.prepare("UPDATE deal_items SET ean_source='alert', ean_conf='high' WHERE id=?").run(it.id); return 'high'; }
    const shopUrl = await resolveLink(it); const keys = cacheKeys(it, shopUrl);
    const c = db.prepare('SELECT ean, source FROM argos_ean WHERE cat IN (' + keys.map(() => '?').join(',') + ') AND ean IS NOT NULL').get(...keys);
    if (c && c.ean) { it.ean = c.ean; db.prepare("UPDATE deal_items SET ean=?, ean_source='cache', ean_conf='high' WHERE id=?").run(c.ean, it.id); return 'high'; }
    const save = (ean, source) => { for (const k of keys) db.prepare('INSERT INTO argos_ean(cat, ean, title, source, at) VALUES(?,?,?,?,?) ON CONFLICT(cat) DO UPDATE SET ean=excluded.ean, source=excluded.source, at=excluded.at').run(k, ean, String(it.title).slice(0, 200), source, now()); };
    it._eanSave = save;
    if (route !== 'serpapi_only' || !(await argosPromising(uid, it, R))) { db.prepare("UPDATE deal_items SET ean_source='spapi', ean_conf=? WHERE id=?").run(lowConf, it.id); return 'low'; } // not worth a paid search
    const model = [...modelCodes(it.title + ' ' + (it.page_mpn || ''))][0] || null; const sh = await serpShop(uid, R, it.title, model, it.shop_name || hostName(shopUrl));
    if (sh.gtin) { it.ean = sh.gtin.length === 14 && sh.gtin.startsWith('0') ? sh.gtin.slice(1) : sh.gtin; save(it.ean, 'serpapi'); db.prepare("UPDATE deal_items SET ean=?, ean_source='serpapi', ean_conf='high' WHERE id=?").run(it.ean, it.id); return 'high'; }
    db.prepare('UPDATE deal_items SET ean_source=?, ean_conf=? WHERE id=?').run(sh.found ? 'serpapi-title' : 'spapi', lowConf, it.id); return 'low';
  }
  const argosEan = shopEan;
  // only spend a SerpApi search on a drop that already looks like a deal: an Amazon listing that resembles it (free keyword search, no brand/model/pack/size clash) would meet your profit and ROI after Amazon's fees
  async function argosPromising(uid, it, R) {
    try {
      const S = sp(); const list = (await S.catalog(uid, { keywords: it.title, size: 5, rich: true }).catch(() => [])).filter(x => sameKind(it.title, x.title) && !specCheck(it.title, x).clash && !unfit(x.rankCat, x.title, x.specs));
      if (!list.length) return false;
      const bb = await S.buyBox(uid, 'uk', list.map(x => x.asin)).catch(() => ({ prices: {} })); const priced = list.filter(x => (bb.prices || {})[x.asin] > it.price); if (!priced.length) return false;
      const fz = await feesV(uid, priced.map(x => ({ asin: x.asin, price: bb.prices[x.asin] }))).catch(() => ({}));
      const best = Math.max(...priced.map(x => { const b = bb.prices[x.asin]; const pr = pf(vatReg(uid), b, fz[x.asin] ?? (REF * b + 3), it.price); return pr / it.price * 100 >= (R.min_roi ?? 20) - 0.05 && pr >= (R.min_profit ?? 1) - 0.004 ? pr : -1; }));
      if (best > 0) db.prepare('UPDATE deal_items SET cand_bb=? WHERE id=?').run(Math.max(...priced.map(x => bb.prices[x.asin])), it.id);
      return best > 0;
    } catch (e) { return false; }
  }
  function argosView(uid) {
    const R = rules(uid); const since = new Date(Date.now() - 7 * 864e5).toISOString();
    let bt = null; try { bt = R.bd_test ? JSON.parse(R.bd_test) : null; } catch (e) { }
    return { bdSet: !!R.bd_key, bdTest: bt, route: R.argos_route || 'serpapi_only', keySet: !!serpKey(R), budget: R.serp_budget ?? 200, used: serpUsed(), cache: (db.prepare("SELECT COUNT(DISTINCT ean) n FROM argos_ean").get() || {}).n || 0,
      sources: db.prepare("SELECT ean_source s, COUNT(*) n FROM deal_items WHERE user_id=? AND seen_at >= ? AND ean_source IS NOT NULL GROUP BY ean_source ORDER BY n DESC").all(uid, since).map(r => [r.s, r.n]) };
  }
  // ---- Bright Data barcode test: for recent drops the hub was unsure of, find the Google Shopping product page and see whether it lists a GTIN ----
  // Bright Data's own API (api.brightdata.com) does the fetching; the hub never opens a shop page. One run = up to 20 drops, about 2 records each.
  const BD = 'https://api.brightdata.com/datasets/v3'; const BD_SET = 'gd_ltppk50q18kdw67omz';
  const gtinOk = g => { g = String(g || '').replace(/\D/g, ''); if (![8, 12, 13, 14].includes(g.length)) return false; const d = g.split('').map(Number); const c = d.pop(); const sum = d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0); return (10 - sum % 10) % 10 === c; };
  function gtinIn(o, depth = 0) { // any field called gtin/ean/barcode/upc (or a {name, value} pair named that) holding a valid barcode
    if (!o || typeof o !== 'object' || depth > 6) return null; const lab = /gtin|\bean\b|ean[-_ ]?13|barcode|\bupc\b/i;
    const vals = Object.values(o); const named = vals.some(v => typeof v === 'string' && lab.test(v) && v.length < 40);
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') { const g = gtinIn(v, depth + 1); if (g) return g; continue; }
      const dg = String(v ?? '').replace(/[\s-]/g, ''); if (!/^\d{8,14}$/.test(dg) || !gtinOk(dg)) continue;
      if (lab.test(k) || named) return dg.length === 14 && dg.startsWith('0') ? dg.slice(1) : dg;
    }
    return null;
  }
  async function bdCall(key, qs, input, extra) {
    const head = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
    const go = async (u, opt = {}) => { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 120000); try { return await fetch(u, { ...opt, headers: head, signal: ac.signal }); } finally { clearTimeout(tm); } };
    const post = inp => go(BD + '/scrape?dataset_id=' + BD_SET + '&notify=false&include_errors=true' + qs, { method: 'POST', body: JSON.stringify({ input: inp, ...(extra || {}) }) });
    const read = async x => { const t = await x.text().catch(() => ''); try { return { j: JSON.parse(t), t }; } catch (e) { return { j: null, t }; } };
    let r = await post(input); let { j, t } = await read(r);
    if (r.status === 400 && /country/i.test(t) && input.some(x => x.country)) { r = await post(input.map(({ country, ...x }) => x)); ({ j, t } = await read(r)); } // country not accepted: try without it
    if (r.status === 401 || r.status === 403) throw new Error('Bright Data refused the key (' + r.status + ')');
    if (r.status === 202 || (j && j.snapshot_id && !Array.isArray(j))) { // still running: wait for the snapshot, up to 4 minutes
      const id = j && j.snapshot_id; if (!id) throw new Error('Bright Data: no results');
      for (let i = 0; i < 24; i++) { await new Promise(z => setTimeout(z, 10000)); const p = await go(BD + '/progress/' + id).then(x => x.json()).catch(() => ({}));
        if (p.status === 'failed') throw new Error('Bright Data job failed'); if (p.status === 'ready') { j = await go(BD + '/snapshot/' + id + '?format=json').then(x => x.json()).catch(() => null); break; } }
    }
    if (!r.ok && r.status !== 202) throw new Error('Bright Data ' + r.status + ': ' + String((j && (j.error || j.message || j.errors && JSON.stringify(j.errors))) || t || 'no detail').replace(/\s+/g, ' ').slice(0, 160));
    return Array.isArray(j) ? j : [];
  }
  let bdRunning = false;
  async function bdTest(uid, limit = 20) {
    const R = rules(uid); if (!R.bd_key) throw new Error('Save your Bright Data key first'); if (bdRunning) throw new Error('A test is already running');
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const rows = db.prepare("SELECT id, title, price, shop_name, shop_url, url FROM deal_items WHERE user_id=? AND seen_at >= ? AND (ean IS NULL OR ean='') AND ean_source IN ('serpapi-title','spapi') AND title IS NOT NULL ORDER BY (ean_source='serpapi-title') DESC, cand_bb DESC, seen_at DESC LIMIT ?").all(uid, since, limit * 3);
    const seen = new Set(); const pick = rows.filter(x => { const k = norm(x.title).slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
    if (!pick.length) throw new Error('No unsure drops from the last 7 days to test');
    const st = { running: true, at: now(), total: pick.length, done: 0, pages: 0, found: 0, matched: 0, records: 0, error: null, items: [] };
    const save = () => db.prepare('UPDATE deal_rules SET bd_test=? WHERE user_id=?').run(JSON.stringify(st), uid); save(); bdRunning = true;
    (async () => {
      try {
        for (const it of pick) {
          const row = { id: it.id, title: String(it.title).slice(0, 90), page: false, gtin: null, asin: null };
          try {
            const words = norm(it.title).split(' ').filter(w => w.length > 2); const ov = t => { const tt = ' ' + norm(t) + ' '; return words.length ? words.filter(w => tt.includes(' ' + w + ' ')).length / words.length : 0; };
            const found = await bdCall(R.bd_key, '&type=discover_new&discover_by=keyword', [{ keyword: String(it.title).slice(0, 120), country: 'GB' }], { limit_per_input: 3 }); st.records += found.length;
            row.gtin = found.map(gtinIn).find(Boolean) || null;
            const best = found.filter(x => x && x.url && !x.error).map(x => ({ x, w: ov(x.title || '') })).sort((a, b) => b.w - a.w)[0];
            if (!row.gtin && best && best.w >= 0.6) { row.page = true; st.pages++; const pg = await bdCall(R.bd_key, '', [{ url: best.x.url, country: 'GB' }]); st.records += pg.length; row.gtin = pg.map(gtinIn).find(Boolean) || null; }
            if (row.gtin) { st.found++; const S = sp(); const c = await S.catalog(uid, { ean: row.gtin }).catch(() => []);
              if (c.length) { row.asin = c[0].asin; st.matched++; }
              const keys = cacheKeys(it, it.shop_url || it.url); for (const k of keys) db.prepare('INSERT INTO argos_ean(cat, ean, title, source, at) VALUES(?,?,?,?,?) ON CONFLICT(cat) DO UPDATE SET ean=excluded.ean, source=excluded.source, at=excluded.at').run(k, row.gtin, String(it.title).slice(0, 200), 'brightdata', now()); }
          } catch (e) { row.error = e.message; if (/refused the key/.test(e.message) || st.items.slice(-2).filter(x => x.error === e.message).length === 2) { st.error = e.message; st.done++; st.items.push(row); break; } }
          st.done++; st.items.push(row); save();
        }
      } catch (e) { st.error = e.message; }
      st.running = false; bdRunning = false; save();
      console.log('Bright Data test: ' + st.found + '/' + st.done + ' barcodes, ' + st.matched + ' matched on Amazon, ' + st.records + ' records');
    })();
    return argosView(uid);
  }
  // ---- model numbers and specs: the part of a title that decides whether it's the same product ----
  const UNIT = /^\d+(?:\.\d+)?(?:ml|l|ltr|cl|g|kg|mg|mm|cm|m|w|kw|v|mah|wh|gb|tb|mb|hz|pcs|pc|pk|pack|x|oz|in|inch|ft|k|p|s|th|nd|rd|st|cc|lb|lbs|mp|mins?|hrs?)$/;
  function modelCodes(t) { // WX550, AG301UK, HX3826/33, MX-KEYS-S: letters AND digits, not a size or a count
    const out = new Set();
    // model numbers written with spaces: "POF 1200 AE", "GSR 18V-55", "PSB 1800": capital letters (as written) + a number, optionally a short suffix
    const NOTM = /^(PACK|SET|SIZE|USB|LED|HD|UHD|TV|QLED|OLED|UK|EU|XL|XXL|MAX|PRO|MINI|PLUS|GEN|NO|VOL|PART|AGE|AGED|WITH|AND|FOR|THE|OF|IN|BOX|CASE|ML|KG|MM|CM|LTR|PCS|PC|PK|W|V|X|AA|AAA|SPF|IP|RRP)$/;
    for (const m of String(t || '').matchAll(/\b([A-Z]{2,5})[ -](\d{2,5}[A-Z]{0,2})(?:[ -]([A-Z]{1,3}|\d{1,3}[A-Z]?)\b(?![ -]?(?:ml|g|kg|cm|mm|w|v|pack|pcs)\b))?\b/g)) {
      if (NOTM.test(m[1])) continue; const sfx = m[3] && !NOTM.test(m[3]) ? m[3] : ''; const k = (m[1] + m[2] + sfx).replace(/[-]/g, ''); if (k.length >= 4 && k.length <= 16 && !UNIT.test((m[2]).toLowerCase())) out.add(k); }
    for (const raw of String(t || '').toUpperCase().split(/[\s,()\[\]|]+/)) { const w = raw.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, ''); const k = w.replace(/[-/.]/g, '');
      if (k.length < 4 || k.length > 16 || !/[A-Z]/.test(k) || !/\d/.test(k) || UNIT.test(k.toLowerCase()) || /^(X\d+|\d+X\d*)$/.test(k) || /^(19|20)\d\d[A-Z]?$/.test(k)) continue; out.add(k); }
    return out;
  }
  const codesMeet = (a, b) => [...a].some(x => [...b].some(y => x === y || (x.length >= 5 && y.length >= 5 && (x.startsWith(y) || y.startsWith(x))))); // AG301UK ~ AG301
  // the shop title against one Amazon candidate (its title, brand and Amazon's own spec fields): a bonus for what agrees, a reason when something conflicts
  function specCheck(shopT, c) {
    const specs = c.specs || {}; const amzText = c.title + ' ' + Object.values(specs).join(' '); const why = []; let bonus = 0, clash = null;
    const sc = modelCodes(shopT), ac = modelCodes(amzText);
    if (sc.size && ac.size) { const hitC = [...sc].find(x => codesMeet(new Set([x]), ac)); if (hitC) { bonus += 0.35; why.push('Model ' + hitC + ' matches'); } else clash = 'Model number differs (' + [...sc][0] + ' vs ' + [...ac][0] + ')'; }
    const b = norm(c.brand).split(' ')[0]; const st = ' ' + norm(shopT) + ' ';
    if (b && b.length > 2) { if (st.includes(' ' + b + ' ') || norm(shopT).replace(/ /g, '').includes(norm(c.brand).replace(/ /g, ''))) { bonus += 0.05; why.push('Brand matches'); } else clash = clash || 'Brand differs (' + c.brand + ')'; }
    const pk = +(specs.pack || specs.items || 0) || 0; const sp0 = packOf(shopT);
    if (pk > 1 && !sp0 && !/\b(pack|set|bundle|multipack)\b/i.test(shopT)) clash = clash || 'Amazon listing is a ' + pk + '-pack';
    if (pk > 1 && sp0 && sp0 !== pk) clash = clash || 'Pack size differs (' + sp0 + ' vs ' + pk + ')';
    const sz = [specs.size, specs.volume, specs.weight, specs.capacity].filter(Boolean).join(' '); if (sz) { const a = sizes(shopT), z = sizes(sz); if (a.size && z.size) { if ([...a].some(x => z.has(x))) { bonus += 0.1; why.push('Size matches'); } else clash = clash || 'Size differs (Amazon: ' + sz + ')'; } }
    return { bonus, clash, why };
  }
  // ---- how sure the hub is that the shop's product IS the Amazon listing: a % plus the reasons, from rules (not a person checking) ----
  function confidence(it, amzT, how, bb) {
    const A = String(amzT || ''), T = String(it.title || ''); const why = [];
    const words = norm(T).split(' ').filter(w => w.length > 2), aw = norm(A).split(' ').filter(w => w.length > 2);
    const tt = ' ' + norm(A) + ' ', st = ' ' + norm(T) + ' ';
    const fwd = words.length ? words.filter(w => tt.includes(' ' + w + ' ')).length / words.length : 0; // shop words found on Amazon
    const back = aw.length ? aw.filter(w => st.includes(' ' + w + ' ')).length / aw.length : 0; // Amazon words found in the shop title
    let c;
    if (how === 'barcode') { c = 95; why.push('Same barcode'); }
    else { c = Math.round(35 + fwd * 45); why.push(Math.round(fwd * 100) + '% of the name matches'); }
    if (how !== 'barcode' && back >= 0.6) { c += 5; why.push('Amazon title fits the shop\'s'); }
    const brand = words[0]; if (how !== 'barcode' && brand && tt.includes(' ' + brand + ' ')) { c += 4; why.push('Brand matches'); }
    const a = sizes(T), b = sizes(A); if (a.size && b.size) { if ([...a].some(x => b.has(x))) { c += 6; why.push('Size matches'); } else { c -= 30; why.push('Size differs'); } } else if (a.size || b.size) { c -= 6; why.push('Size only on one side'); }
    const sa = strength(T), sb = strength(A); if (sa && sb) { if (sa === sb) c += 3; else { c -= 30; why.push('EDT/EDP differs'); } }
    const pa = packOf(T), pb = packOf(A); if (pa && pb) { if (pa === pb) { c += 4; why.push('Pack size matches'); } else { c -= 30; why.push('Pack size differs'); } } else if (pb && pb > 1 && !pa) { c -= 15; why.push('Amazon is a ' + pb + '-pack'); }
    if (isSet(T) !== isSet(A)) { c -= 25; why.push('Set vs single'); }
    if (how !== 'barcode') { const mc = modelCodes(T), ma = modelCodes(A); if (mc.size && ma.size) { if (codesMeet(mc, ma)) { const longest = Math.max(...[...mc].filter(x => [...ma].some(y => x === y || x.startsWith(y) || y.startsWith(x))).map(x => x.length)); c += longest >= 6 ? 20 : 12; why.push('Model number matches'); } /* a full model number like POF1200AE is strong evidence */ else { c -= 30; why.push('Model number differs'); } } }
    const ref = it.was || it.price; // a Buy Box far above the shop's normal price usually means a multipack or a different item
    if (bb && ref) { const x = bb / ref; if (x > 2.5) { c -= 20; why.push('Amazon price ' + x.toFixed(1) + '× the shop\'s'); } else if (x > 1.8) { c -= 8; why.push('Amazon price well above the shop\'s'); } }
    c = Math.max(5, Math.min(99, c));
    return { conf: c, why: why.join(' · ') };
  }
  // ---- lessons from your Wrong match marks: variant words (colour, flavour, scent…) that must agree from then on ----
  const VARIANT = new Set('black white red blue green pink purple yellow orange grey gray silver gold rose brown beige navy cream clear nude coral teal lilac mint ivory bronze copper charcoal khaki burgundy multicolour multicolor strawberry vanilla chocolate caramel banana cherry lemon lime mango peach raspberry blueberry apple orange coconut mint menthol original unscented fragrance free sensitive lavender rose jasmine citrus cucumber aloe oud amber musk sandalwood fresh cool extra regular light dark medium fair deep matte gloss shimmer waterproof refill travel mini tester sample small large xl xxl kids junior baby adult men mens women womens ladies boys girls unisex left right single double king super spf15 spf30 spf50 decaf salted unsalted'.split(' '));
  const learned = uid => db.prepare("SELECT kind, value FROM deal_learn WHERE user_id=?").all(uid);
  function learnedOk(L, shopT, amzT) { const a = ' ' + norm(shopT) + ' ', b = ' ' + norm(amzT) + ' ';
    for (const l of L) if (l.kind === 'variant' && a.includes(' ' + l.value + ' ') !== b.includes(' ' + l.value + ' ')) return false; return true; }
  const shopPenalty = (uid, url) => { let h = ''; try { h = new URL(url).hostname; } catch (e) { return 0; } const n = (db.prepare("SELECT COUNT(*) AS n FROM deal_items WHERE user_id=? AND status='wrong' AND match='name' AND url LIKE ?").get(uid, '%' + h + '%') || {}).n || 0; return Math.min(20, n * 5); };
  // what went wrong, worked out from the two titles and prices
  function diagnose(it) {
    const T = String(it.title || ''), A = String(it.amz_title || ''); const out = []; const vw = [];
    const a = sizes(T), b = sizes(A); if (a.size && b.size && ![...a].some(x => b.has(x))) out.push(['size', 'Different size: shop is ' + [...a].join('/') + ', Amazon is ' + [...b].join('/')]);
    else if (a.size && !b.size) out.push(['size', 'Shop says ' + [...a].join('/') + ' but Amazon\'s title gives no size']);
    const sa = strength(T), sb = strength(A); if (sa && sb && sa !== sb) out.push(['strength', 'Different strength: shop is ' + sa.toUpperCase() + ', Amazon is ' + sb.toUpperCase()]);
    const pa = packOf(T), pb = packOf(A); if (pb && pb > 1 && pa !== pb) out.push(['pack', 'Amazon is a ' + pb + '-pack, shop is ' + (pa ? 'a ' + pa + '-pack' : 'a single')]);
    else if (pa && pa > 1 && pa !== pb) out.push(['pack', 'Shop is a ' + pa + '-pack, Amazon is ' + (pb ? 'a ' + pb + '-pack' : 'a single')]);
    if (isSet(T) !== isSet(A)) out.push(['set', isSet(A) ? 'Amazon is a gift set/bundle, shop is the item on its own' : 'Shop is a gift set/bundle, Amazon is the item on its own']);
    const sw = norm(T).split(' ').filter(w => w.length > 1), aw = norm(A).split(' ').filter(w => w.length > 1);
    const onlyS = [...new Set(sw.filter(w => !aw.includes(w)))], onlyA = [...new Set(aw.filter(w => !sw.includes(w)))];
    for (const w of [...onlyS, ...onlyA]) if (VARIANT.has(w)) vw.push(w);
    if (vw.length) out.push(['variant', 'Different variant: "' + vw.slice(0, 4).join('", "') + '" is only on one side']);
    const ref = it.was || it.price; if (it.bb && ref && it.bb / ref > 1.8) out.push(['price', 'Amazon price is ' + (it.bb / ref).toFixed(1) + '× the shop\'s normal price, which usually means a multipack or bigger size']);
    const fwd = sw.length ? sw.filter(w => aw.includes(w)).length / sw.length : 0;
    if (!out.length && it.match === 'barcode') out.push(['barcode', 'Matched on the barcode, and the titles agree. The shop page may carry the wrong barcode, or Amazon\'s listing has the barcode of another item']);
    if (!out.length && fwd < 0.75) out.push(['different', 'Only ' + Math.round(fwd * 100) + '% of the shop\'s name is in Amazon\'s title: a different product from the same brand']);
    if (!out.length) out.push(['model', 'No size, pack or variant difference in the titles, so it is likely a different model or version' + (onlyS.length || onlyA.length ? ' (shop only: ' + (onlyS.slice(0, 4).join(', ') || '–') + ' · Amazon only: ' + (onlyA.slice(0, 4).join(', ') || '–') + ')' : '')]);
    return { kinds: out.map(x => x[0]), why: out.map(x => x[1]).join('. '), variants: vw };
  }
  // learn from it straight away, then re-check the other open deals against what was learned
  function learnFrom(uid, it, d) {
    const did = ['This shop item and ASIN won\'t be paired again'];
    const plain = !d.kinds.some(k => ['size', 'strength', 'pack', 'set'].includes(k)); // only learn a variant word when it's the real difference
    const newWords = (plain ? [...new Set(d.variants)].slice(0, 2) : []).filter(w => !db.prepare("SELECT 1 FROM deal_learn WHERE user_id=? AND kind='variant' AND value=?").get(uid, w));
    for (const w of newWords) db.prepare("INSERT OR IGNORE INTO deal_learn VALUES(?,?,?,?)").run(uid, 'variant', w, now());
    if (newWords.length) did.push('Learned: "' + newWords.join('", "') + '" must be on both sides for a name match');
    if (it.match === 'name') did.push('Name matches from this shop now score lower (' + shopPenalty(uid, it.url) + ' points off)');
    if (d.kinds.some(k => ['size', 'strength', 'pack', 'set'].includes(k)) && it.match === 'name') did.push('The size/pack check missed this: paste it to Claude in chat so that rule gets tightened');
    const L = learned(uid); let cleared = 0;
    for (const r of db.prepare("SELECT id, title, amz_title FROM deal_items WHERE user_id=? AND match='name' AND status='new' AND id<>?").all(uid, it.id))
      if (!learnedOk(L, r.title, r.amz_title)) { db.prepare("UPDATE deal_items SET asin=NULL, match='none', profit=NULL, roi=NULL, bb=NULL, fees=NULL WHERE id=?").run(r.id); cleared++; }
    if (cleared) did.push('Cleared ' + cleared + ' other open deal' + (cleared > 1 ? 's' : '') + ' with the same problem');
    return did.join('. ');
  }
  // optional: Claude writes its own review of the wrong match (needs your Anthropic API key; a fraction of a penny each)
  async function aiReview(uid, id) {
    const R = rules(uid); if (!R.ai_key || !aiRoom(uid)) return; const it = db.prepare('SELECT * FROM deal_items WHERE id=?').get(id); if (!it) return; // paid: only within your Claude API limit
    const prompt = 'An Amazon UK online-arbitrage tool matched a retailer product to an Amazon listing, and the seller marked the match as WRONG.\n\nRetailer title: ' + it.title + '\nRetailer price: £' + it.price + (it.was ? ' (was £' + it.was + ')' : '') + '\nAmazon title: ' + it.amz_title + '\nAmazon ASIN: ' + it.asin + '\nAmazon Buy Box: ' + (it.bb != null ? '£' + it.bb : 'unknown') + '\nMatched by: ' + it.match + '\n\nExplain in at most 2 short sentences, in plain UK English, why these are different products, then give one practical tip to avoid this kind of mismatch. If the difference is a variant word (colour, flavour, scent, shade, age range, etc.) give that single word in lower case.\nReply ONLY with JSON: {"why": "...", "tip": "...", "variant_word": "word or null"}';
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': R.ai_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 300, messages: [{ role: 'user', content: prompt }] }) });
      const j = await r.json().catch(() => null); if (!r.ok) { db.prepare('UPDATE deal_rules SET ai_error=? WHERE user_id=?').run('Claude: ' + ((j && j.error && j.error.message) || r.status), uid); return; }
      const txt = ((j.content || []).find(c => c.type === 'text') || {}).text || ''; const m = /\{[\s\S]*\}/.exec(txt); const o = m ? JSON.parse(m[0]) : null; if (!o) return;
      let add = ''; const vw = o.variant_word && String(o.variant_word).toLowerCase().trim();
      if (vw && /^[a-z0-9]{3,20}$/.test(vw) && !db.prepare("SELECT 1 FROM deal_learn WHERE user_id=? AND kind='variant' AND value=?").get(uid, vw)) { db.prepare("INSERT OR IGNORE INTO deal_learn VALUES(?,?,?,?)").run(uid, 'variant', vw, now()); add = '. Claude taught it "' + vw + '" as a variant word'; }
      db.prepare('UPDATE deal_items SET wrong_ai=?, wrong_fix=COALESCE(wrong_fix, \'\') || ? WHERE id=?').run(String(o.why || '').slice(0, 400) + (o.tip ? ' Tip: ' + String(o.tip).slice(0, 300) : ''), add, id);
      db.prepare('UPDATE deal_rules SET ai_error=NULL WHERE user_id=?').run(uid);
    } catch (e) { db.prepare('UPDATE deal_rules SET ai_error=? WHERE user_id=?').run('Claude: ' + e.message, uid); }
  }
  async function aiSet(uid, key) { rules(uid); key = String(key || '').trim();
    if (!key) { db.prepare('UPDATE deal_rules SET ai_key=NULL, ai_error=NULL WHERE user_id=?').run(uid); return true; }
    const r = await fetch('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }); if (!r.ok) throw new Error('Anthropic didn\'t accept that API key');
    db.prepare('UPDATE deal_rules SET ai_key=?, ai_error=NULL WHERE user_id=?').run(key, uid); return true; }
  // self-review: before a profitable match can alert, Claude compares the two titles (needs your Claude key; a fraction of a penny each).
  // Different → marked Wrong and learned from, exactly like pressing Wrong match (it can be put back). Same → confidence goes up. Unsure → left for you.
  // when the title alone doesn't settle it: Claude sees the shop's photo and each Amazon candidate's photo, title and specs, and picks the identical product (or none).
  // Only for drops that could make money (a candidate's Buy Box at least 25% over the shop price), at most 400 a day.
  // Amazon photos asked for at 300px (about 150 tokens each instead of ~1,300): still enough to see colour, pack count and packaging
  const smallImg = u => /^https:\/\/(m\.media-amazon\.com|images-[a-z]+\.ssl-images-amazon\.com)\/images\/I\//.test(u || '') ? u.replace(/(\/images\/I\/[^./]+)(\.[^/]*)?\.(jpe?g|png|webp)$/i, '$1._SL300_.$3') : u;
  const imgPart = (u, big) => /^https:\/\/[^\s"'<>]+$/i.test(u || '') ? { type: 'image', source: { type: 'url', url: big ? String(u).replace(/\._[A-Z]{2}[^/]*?_\.(jpe?g|png|webp)/i, '._SL600_.$1') : smallImg(u) } } : null;
  // Claude spend: worked out from the tokens each reply reports (estimated list prices per million tokens), with a daily limit (default $3)
  try { db.exec('CREATE TABLE IF NOT EXISTS ai_spend(user_id INTEGER, day TEXT, usd REAL, n INTEGER, PRIMARY KEY(user_id, day))'); db.exec('ALTER TABLE deal_rules ADD COLUMN ai_budget REAL DEFAULT 0'); } catch (e) { }
  const AI_PRICE = { 'claude-haiku-5-5': [1, 5], 'claude-sonnet-5-5': [3, 15] };
  const aiSpent = uid => (db.prepare('SELECT usd FROM ai_spend WHERE user_id=? AND day=?').get(uid, new Date().toISOString().slice(0, 10)) || {}).usd || 0;
  const R0ai = uid => rules(uid).ai_budget ?? 0;
  const aiRoom = uid => { const R = rules(uid); return aiSpent(uid) < (R.ai_budget ?? 0); }; // $0 = no paid API checks (the scheduled Claude run on your plan does them)
  try { db.exec('CREATE TABLE IF NOT EXISTS ai_spend_kind(user_id INTEGER NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, usd REAL DEFAULT 0, n INTEGER DEFAULT 0, PRIMARY KEY(user_id, day, kind))'); } catch (e) { }
  async function claudeCall(uid, R, body, kind) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': R.ai_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null); const u = j && j.usage; const pr = AI_PRICE[body.model] || [3, 15];
    if (u) try { const usd0 = ((u.input_tokens || 0) * pr[0] + (u.output_tokens || 0) * pr[1]) / 1e6; db.prepare('INSERT INTO ai_spend_kind(user_id, day, kind, usd, n) VALUES(?,?,?,?,1) ON CONFLICT(user_id, day, kind) DO UPDATE SET usd=usd+excluded.usd, n=n+1').run(uid, new Date().toISOString().slice(0, 10), kind || 'other', usd0); } catch (e) { } // what the money went on
    if (u) { const usd = ((u.input_tokens || 0) * pr[0] + (u.output_tokens || 0) * pr[1]) / 1e6; db.prepare('INSERT INTO ai_spend(user_id, day, usd, n) VALUES(?,?,?,1) ON CONFLICT(user_id, day) DO UPDATE SET usd=usd+excluded.usd, n=n+1').run(uid, new Date().toISOString().slice(0, 10), usd); }
    return { r, j };
  }
  async function aiPick(uid, it, cands) {
    const R = rules(uid); if (!R.ai_key || R.ai_auto === 0 || !cands.length) return null;
    if (!aiRoom(uid)) return null; // today's Claude spend limit reached
    const bbR = await sp().buyBox(uid, 'uk', cands.map(c => c.asin)).catch(() => ({ prices: {} })); const priced = cands.filter(c => (bbR.prices || {})[c.asin] != null && bbR.prices[c.asin] > it.price); if (!priced.length) return null;
    const fz = await feesV(uid, priced.map(c => ({ asin: c.asin, price: bbR.prices[c.asin] }))).catch(() => ({}));
    const live = priced.filter(c => { const b = bbR.prices[c.asin]; const fee = fz[c.asin] ?? (REF * b + 3.6); const pr = pf(vatReg(uid), b, fee, it.price); return pr >= (R.min_profit ?? 1) - 0.004 && pr / it.price * 100 >= (R.min_roi ?? 20) - 0.05 && dropsOk(R, { asin: c.asin, rank: c.rank, rank_cat: c.rankCat }, pr); }); /* only if it would meet your profit and ROI rules */
    if (!live.length) return null;
    db.prepare('UPDATE deal_items SET pick_at=? WHERE id=?').run(now(), it.id);
    const content = [{ type: 'text', text: 'You match a UK shop product to its Amazon UK listing for an online-arbitrage seller. A wrong match costs him money, so pick a listing ONLY if it is the identical product: same brand, model/line, variant (colour, flavour, scent, shade), size/volume/weight and pack count. Use the photos as well as the text: packaging, pack count shown, colour and model markings. If none is certain, pick 0.\n\nSHOP: ' + it.title + (it.page_brand ? ' | brand ' + it.page_brand : '') + (it.page_mpn ? ' | model ' + it.page_mpn : '') + ' · £' + it.price + (it.image ? ' (photo below)' : ' (no photo)') }];
    const ph = [];
    const s0 = imgPart(it.image); if (s0) { content.push(s0); ph.push(1); }
    live.forEach((c, i) => { content.push({ type: 'text', text: '\nAMAZON ' + (i + 1) + ': ' + c.title + (c.brand ? ' | brand ' + c.brand : '') + (Object.keys(c.specs || {}).length ? ' | specs ' + Object.entries(c.specs).map(([k, v]) => k + ': ' + v).join(', ') : '') + (c.image ? ' (photo below)' : '') }); const ip = imgPart(c.image); if (ip) content.push(ip); });
    content.push({ type: 'text', text: '\nReply ONLY with JSON: {"pick": <number 1-' + live.length + ' or 0>, "confidence": <0-100>, "why": "one short sentence: what in the photo/specs confirms it, or what differs"}' });
    const ask = parts => claudeCall(uid, R, { model: 'claude-haiku-5-5', max_tokens: 250, messages: [{ role: 'user', content: parts }] }, 'pick'); // Haiku: a third of Sonnet's price; unsure matches still get Sonnet's second look in aiCheck
    try {
      let { r, j } = await ask(content);
      if (!r.ok && r.status === 400 && /image|file|download|url/i.test(JSON.stringify(j || ''))) ({ r, j } = await ask(content.filter(x => x.type === 'text'))); // a photo the API couldn't fetch: decide on text and specs
      if (!r.ok) { db.prepare('UPDATE deal_rules SET ai_error=? WHERE user_id=?').run('Claude: ' + ((j && j.error && j.error.message) || r.status), uid); return null; }
      const txt = ((j.content || []).find(c => c.type === 'text') || {}).text || ''; const m = /\{[\s\S]*\}/.exec(txt); const o = m ? JSON.parse(m[0]) : null;
      if (!o || !(o.pick >= 1 && o.pick <= live.length) || !(o.confidence >= 85)) return null;
      return { c: live[o.pick - 1], conf: Math.round(o.confidence), why: String(o.why || '').replace(/\s+/g, ' ').slice(0, 200) };
    } catch (e) { return null; }
  }
  async function aiCheck(uid, id) {
    const R = rules(uid); if (!R.ai_key || R.ai_auto === 0) return null;
    const it = db.prepare('SELECT * FROM deal_items WHERE id=? AND user_id=?').get(id, uid); if (!it || !it.asin || it.status !== 'new' || (it.ai_check && it.ai_check !== 'unsure')) return null;
    const ratio = it.bb && it.price ? it.bb / it.price : null;
    const prompt = 'You are the strict checker for an Amazon UK online-arbitrage seller. A wrong match costs him money, so be sceptical: only answer "same" when you are certain, from the text in front of you, that a buyer would receive the IDENTICAL product.\n\n' +
      'Compare each of these between the two titles and say for each whether it matches, differs, or is not stated on one side: brand; product line/model; size/volume/weight (ml, g, l, kg, oz); pack count / quantity / multipack; strength or concentration (EDT/EDP/parfum, SPF, mg, %); variant (colour, shade, flavour, scent, fragrance, age range, model number); gift set or bundle vs the item alone; refill vs full product; edition/year.\n\n' +
      'Rules: ANY attribute that differs = "different". If an attribute that matters for this kind of product (size, pack count, variant, strength) is stated on one side but not the other, you cannot be certain = "unsure". A much higher Amazon price than the shop price is a warning sign of a multipack, bundle or different item: if the ratio is above 2 and the titles do not explain it, answer "unsure". Generic words in common do not make it the same product. Only if every attribute that applies is stated on both sides and matches, answer "same".\n\n' +
      'Shop title: ' + it.title + '\nShop price: £' + it.price + (it.was ? ' (was £' + it.was + ')' : '') + '\nAmazon title: ' + it.amz_title + '\nAmazon Buy Box: ' + (it.bb != null ? '£' + it.bb : 'unknown') + (ratio ? ' (' + ratio.toFixed(2) + '× the shop price)' : '') + '\nMatched by: ' + (it.match === 'barcode' ? 'barcode (still check the titles: barcodes get attached to multipacks and bundles)' : 'name only (no barcode)') +
      '\n\nReply ONLY with JSON: {"verdict": "same" | "different" | "unsure", "why": "one short plain-English sentence naming the attribute that decided it", "variant_word": "the single differing variant word in lower case, or null"}';
    let o = null; let second = false;
    // the same product (same Amazon listing, same shop title) already checked in the last 30 days: reuse that verdict, no new check
    const prior = db.prepare("SELECT ai_check, ai_why FROM deal_items WHERE user_id=? AND asin=? AND id<>? AND ai_check IN ('same','different','unsure2') AND ai_at >= ? AND lower(title)=lower(?) ORDER BY ai_at DESC LIMIT 1").get(uid, it.asin, id, new Date(Date.now() - 30 * 864e5).toISOString(), it.title);
    if (prior) { o = { verdict: prior.ai_check === 'unsure2' ? 'unsure' : prior.ai_check, why: String(prior.ai_why || '').replace(/ \(checked before\)$/, '') + ' (checked before)' }; second = prior.ai_check === 'unsure2'; }
    else {
      if (!aiRoom(uid)) return null; // today's Claude spend limit reached: it waits for tomorrow (or goes to your Discord check channel)
      const specs = it.amz_specs ? (() => { try { return '\n\nAmazon spec fields: ' + Object.entries(JSON.parse(it.amz_specs)).map(([k, v]) => k + ': ' + v).join(', '); } catch (e) { return ''; } })() : '';
      const pics = big => [imgPart(it.image, big), imgPart(it.amz_image, big)].filter(Boolean);
      const run = async (model, text, big) => { const ph = pics(big); const parts = [{ type: 'text', text: text + specs + (it.ean ? '\nBarcode on the matched listing: ' + it.ean : '') + (ph.length ? '\n\nPhotos follow (shop first, then Amazon): use them too: packaging, pack count, colour and model markings.' : '') }, ...ph];
        const kind = /sonnet/.test(model) ? 'second' : 'check'; let { r, j } = await claudeCall(uid, R, { model, max_tokens: 300, messages: [{ role: 'user', content: parts }] }, kind);
        if (!r.ok && r.status === 400 && /image|file|download|url/i.test(JSON.stringify(j || ''))) ({ r, j } = await claudeCall(uid, R, { model, max_tokens: 300, messages: [{ role: 'user', content: parts.filter(x => x.type === 'text') }] }, kind)); // a photo the API couldn't fetch: decide on text and specs
        if (!r.ok) throw new Error((j && j.error && j.error.message) || String(r.status));
        const txt = ((j.content || []).find(c => c.type === 'text') || {}).text || ''; const m = /\{[\s\S]*\}/.exec(txt); return m ? JSON.parse(m[0]) : null; };
      try {
        o = await run('claude-haiku-5-5', prompt, false); // quick first look
        if (o && o.verdict === 'unsure' && aiRoom(uid)) { // a closer second look: stronger model, bigger photos
          const o2 = await run('claude-sonnet-5-5', prompt + '\n\nA quicker first check was unsure because: ' + String(o.why || 'not stated') + '. Look again closely at both photos (labels, packaging, pack count, colour, model markings) and the spec fields before deciding. If you still cannot be certain, answer "unsure".', true);
          if (o2 && ['same', 'different', 'unsure'].includes(o2.verdict)) o = o2; second = true; }
        db.prepare('UPDATE deal_rules SET ai_error=NULL WHERE user_id=?').run(uid);
      } catch (e) { db.prepare('UPDATE deal_rules SET ai_error=? WHERE user_id=?').run('Claude: ' + String(e.message || e).slice(0, 120), uid); return null; }
    }
    return applyVerdict(uid, it, o, second);
  }
  // Claude's verdict on a held lead (from an API check, or a scheduled Claude run on your plan): same → sent, different → wrong match, still unsure → sent with a warning
  function applyVerdict(uid, it, o, second) { const id = it.id;
    if (!o || !['same', 'different', 'unsure'].includes(o.verdict)) return null;
    const why = String(o.why || '').replace(/\s+/g, ' ').slice(0, 300);
    const stored = o.verdict === 'unsure' && second ? 'unsure2' : o.verdict; // unsure2 = still unsure after the closer look: alerted with a warning
    db.prepare('UPDATE deal_items SET ai_check=?, ai_at=?, ai_why=? WHERE id=?').run(stored, now(), why, id);
    if (stored === 'same' || stored === 'unsure2') db.prepare('UPDATE deal_items SET hold=NULL WHERE id=?').run(id); // checked: off the held list (it's alerted if it meets your other rules)
    if (o.verdict === 'same') { const c = Math.min(97, Math.max(it.conf ?? 0, (it.conf ?? 60) + 15)); db.prepare('UPDATE deal_items SET conf=?, conf_why=? WHERE id=?').run(c, (it.conf_why ? it.conf_why + ' · ' : '') + 'Claude checked: same product', id); }
    else if (o.verdict === 'unsure') db.prepare('UPDATE deal_items SET conf=?, conf_why=? WHERE id=?').run(Math.min(it.conf ?? 64, 64), (it.conf_why ? it.conf_why + ' · ' : '') + 'Claude unsure: ' + why, id);
    else { // different: the same as pressing Wrong match
      db.prepare("INSERT OR IGNORE INTO deal_skip VALUES(?,?,?)").run(uid, 'pair', it.url + '|' + it.asin);
      const d = diagnose(it); const fix = learnFrom(uid, it, d);
      let add = ''; const vw = o.variant_word && String(o.variant_word).toLowerCase().trim();
      if (vw && /^[a-z0-9]{3,20}$/.test(vw) && !db.prepare("SELECT 1 FROM deal_learn WHERE user_id=? AND kind='variant' AND value=?").get(uid, vw)) { db.prepare("INSERT OR IGNORE INTO deal_learn VALUES(?,?,?,?)").run(uid, 'variant', vw, now()); add = '. Claude taught it "' + vw + '" as a variant word'; }
      db.prepare("UPDATE deal_items SET status='wrong', reason='claude', wrong_why=?, wrong_fix=?, wrong_ai=?, wrong_at=? WHERE id=?").run(d.why, fix + add, 'Self-review: ' + why, now(), id);
    }
    return o.verdict;
  }
  // ---- scheduled Claude run (on your Claude plan, no API bill): reads held leads from the review page and sends verdicts back ----
  function reviewBatch(uid, n) {
    n = Math.max(1, Math.min(12, +n || 8)); const since = new Date(Date.now() - 2 * 864e5).toISOString(); const R = rules(uid);
    const rows = db.prepare("SELECT d.id, d.title, d.price, d.was, d.url, d.image, d.asin, d.amz_title, d.amz_image, d.amz_specs, d.amz_brand, d.ean, d.bb, d.profit, d.roi, d.match, d.conf, d.hold, d.ai_check, d.ai_why, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.user_id=? AND d.status='new' AND d.hold IS NOT NULL AND d.alerted_at IS NULL AND d.asin IS NOT NULL AND (d.ai_check IS NULL OR d.ai_check='unsure') AND d.seen_at >= ? AND d.profit >= ? AND (d.review_at IS NULL OR d.review_at < ?) ORDER BY d.profit DESC LIMIT ?").all(uid, since, (R.min_profit ?? 1) - 0.004, new Date(Date.now() - 3 * 3600e3).toISOString(), n);
    const st = db.prepare('UPDATE deal_items SET review_at=? WHERE id=?'); for (const r of rows) st.run(now(), r.id);
    const left = (db.prepare("SELECT COUNT(*) n FROM deal_items WHERE user_id=? AND status='new' AND hold IS NOT NULL AND alerted_at IS NULL AND asin IS NOT NULL AND (ai_check IS NULL OR ai_check='unsure') AND seen_at >= ? AND profit >= ?").get(uid, since, (R.min_profit ?? 1) - 0.004) || {}).n || 0;
    return { left, items: rows.map(r => { let specs = null; try { specs = r.amz_specs ? JSON.parse(r.amz_specs) : null; } catch (e) { } return { ...r, amz_specs: undefined, specs }; }) };
  }
  async function reviewIn(uid, list) {
    let done = 0; const out = { same: 0, different: 0, unsure: 0 };
    for (const v of [].concat(list || []).slice(0, 50)) {
      const it = v && db.prepare('SELECT * FROM deal_items WHERE id=? AND user_id=?').get(+v.id, uid); if (!it || it.status !== 'new' || it.alerted_at || (it.ai_check && it.ai_check !== 'unsure')) continue;
      const vd = String(v.verdict || '').toLowerCase(); if (!['same', 'different', 'unsure'].includes(vd)) continue;
      applyVerdict(uid, it, { verdict: vd, why: String(v.why || '').slice(0, 300), variant_word: v.variant_word || null }, true); out[vd]++; done++;
      await maybeAlert(uid, it.id).catch(() => { });
    }
    db.prepare('UPDATE deal_rules SET review_last=? WHERE user_id=?').run(now() + ' · ' + done + ' checked (' + out.same + ' same, ' + out.different + ' wrong, ' + out.unsure + ' unsure)', uid);
    return { done, ...out };
  }
  // put back a match marked Wrong (by you, your VA or the self-review): the pairing is allowed again and it goes back on the list
  function unwrong(uid, id) {
    const it = db.prepare("SELECT * FROM deal_items WHERE id=? AND user_id=? AND status='wrong'").get(id, uid); if (!it) return false;
    if (it.asin) db.prepare("DELETE FROM deal_skip WHERE user_id=? AND kind='pair' AND value=?").run(uid, it.url + '|' + it.asin);
    db.prepare("UPDATE deal_items SET status='new', reason=NULL, wrong_why=NULL, wrong_fix=NULL, wrong_ai=NULL, wrong_at=NULL, ai_check='same' WHERE id=?").run(id); // a person said it's right: the self-review won't reject it again
    return true;
  }
  // Claude, shown your real buys and passes, says whether you'd buy this one. "pass" holds it for your VA with Claude's reason; it's asked once per deal.
  async function aiTaste(uid, id) {
    const R = rules(uid); if (!R.ai_key || R.ai_auto === 0 || !aiRoom(uid)) return null;
    const it = db.prepare('SELECT d.*, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.id=? AND d.user_id=?').get(id, uid); if (!it || it.ai_taste) return it && it.ai_taste;
    const pr = T.prompt(uid, it); if (!pr) return null;
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': R.ai_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 200, messages: [{ role: 'user', content: pr }] }) });
      const j = await r.json().catch(() => null); if (!r.ok) { db.prepare('UPDATE deal_rules SET ai_error=? WHERE user_id=?').run('Claude: ' + ((j && j.error && j.error.message) || r.status), uid); return null; }
      const txt = ((j.content || []).find(c => c.type === 'text') || {}).text || ''; const m = /\{[\s\S]*\}/.exec(txt); const o = m ? JSON.parse(m[0]) : null;
      if (!o || !['buy', 'maybe', 'pass'].includes(o.verdict)) return null;
      db.prepare('UPDATE deal_items SET ai_taste=?, ai_taste_why=? WHERE id=?').run(o.verdict, String(o.why || '').replace(/\s+/g, ' ').slice(0, 240), id); return o.verdict;
    } catch (e) { return null; }
  }
  function aiAuto(uid, on) { rules(uid); db.prepare('UPDATE deal_rules SET ai_auto=? WHERE user_id=?').run(on ? 1 : 0, uid); return true; }
  const light = c => c == null ? '' : c >= 85 ? '🟢' : c >= 65 ? '🟡' : '🔴';
  async function match(uid, id) {
    const it = db.prepare('SELECT * FROM deal_items WHERE id=? AND user_id=?').get(id, uid); if (!it || it.price == null) return;
    { const bb0 = blockedBy(uid, it.title, null); if (bb0) { db.prepare("UPDATE deal_items SET status='no', reason='blocked brand', matched_at=? WHERE id=?").run(now(), id); return; } } // a brand you blocked: nothing looked up
    const S = sp();
    let hit = null, how = null;
    // 1) a barcode in the alert: exact match
    if (it.ean && !it.ean_source) db.prepare("UPDATE deal_items SET ean_source='alert', ean_conf='high' WHERE id=?").run(id);
    if (it.ean) { const c = await S.catalog(uid, { ean: it.ean, rich: true }); if (c.length) { hit = c[0]; how = 'barcode'; } }
    // 2) title and photo
    let pickWhy = null, pickConf = null, unsure = false;
    if (!hit && it.status !== 'wrong') {
      const words = norm(it.title).split(' ').filter(w => w.length > 2);
      const score = x => { const tt = ' ' + norm(x.title) + ' '; return words.length ? words.filter(w => tt.includes(' ' + w + ' ')).length / words.length : 0; };
      const seen = new Map(); const add = list => { for (const x of list || []) if (!seen.has(x.asin)) seen.set(x.asin, x); };
      add(await S.catalog(uid, { keywords: it.title, size: 10, rich: true }));
      const codes = [...modelCodes(it.title)]; if (codes.length) { try { add(await S.catalog(uid, { keywords: (String(it.title).split(/\s+/)[0] || '') + ' ' + codes.slice(0, 2).join(' '), size: 5, rich: true })); } catch (e) { } }
      const L = learned(uid);
      const shopText = it.title;
      const ranked = [...seen.values()].filter(x => sameKind(it.title, x.title) && learnedOk(L, it.title, x.title) && !unfit(x.rankCat, x.title, x.specs)).map(x => { const k = specCheck(shopText, x); const w = score(x); return { x, w, k, s: w + k.bonus }; }).filter(o => !o.k.clash).sort((a, b) => b.s - a.s);
      const unfitWhy = !ranked.length ? [...seen.values()].map(x => unfit(x.rankCat, x.title, x.specs)).find(Boolean) : null;
      if (unfitWhy) { db.prepare("UPDATE deal_items SET status='no', reason=?, match='none', matched_at=? WHERE id=?").run(unfitWhy, now(), id); return; } // every candidate is something you don't want checked
      const best = ranked[0], next = ranked[1];
      const model = best && best.k.why.some(w => /^Model/.test(w));
      const close = best && next && next.s >= best.s - 0.05 && !model; // two near-identical candidates (colours, sizes): let the photo decide
      if (best && !close && (best.w >= 0.6 || (model && best.w >= 0.35))) { hit = best.x; how = 'name'; if (best.w < 0.8 && !model) unsure = true; } // matched, but not strongly
      if (!hit && ranked.length) { const p = await aiPick(uid, it, ranked.slice(0, 5).map(o => o.x)).catch(() => null); if (p) { hit = p.c; how = 'photo'; pickWhy = p.why; pickConf = p.conf; } }
      if (!hit) unsure = true;
    }
    // 3) unsure: look the barcode up on Google Shopping (SerpApi, sites that show EANs; only if it looks profitable, within your monthly budget), then match by barcode
    if (unsure && !it.ean && it.status !== 'wrong') { await shopEan(uid, it).catch(() => null); if (it.ean) { const c = await S.catalog(uid, { ean: it.ean, rich: true }).catch(() => []); if (c.length) { hit = c[0]; how = 'barcode'; } } }
    const wrong = hit && db.prepare("SELECT 1 FROM deal_skip WHERE user_id=? AND kind='pair' AND value=?").get(uid, it.url + '|' + hit.asin);
    if (!hit || wrong) { db.prepare("UPDATE deal_items SET asin=NULL, match='none', matched_at=? WHERE id=?").run(now(), id); return; }
    { const bad = (blockedBy(uid, it.title, hit.brand) ? 'blocked brand' : null) || unfit(hit.rankCat, hit.title, hit.specs) || unfit(null, it.title, null) || (/^(generic|unbranded|no brand)$/i.test(String(hit.brand || '').trim()) ? 'private label (no brand)' : null);
      if (bad) { db.prepare("UPDATE deal_items SET asin=?, amz_title=?, rank_cat=?, match=?, status='no', reason=?, matched_at=?, amz_brand=? WHERE id=?").run(hit.asin, String(hit.title || '').slice(0, 300), hit.rankCat ?? null, how, bad, now(), hit.brand || null, id); return; } } // not worth checking (size, appliance, furniture, garden, Christmas décor, no-brand listing)
    if (apparel(hit.rankCat, hit.title, it.title)) { db.prepare("UPDATE deal_items SET asin=?, amz_title=?, rank_cat=?, match=?, status='no', reason='clothing', matched_at=? WHERE id=?").run(hit.asin, String(hit.title || '').slice(0, 300), hit.rankCat ?? null, how, now(), id); return; } // clothing / footwear: never a deal
    const bbR = await S.buyBox(uid, 'uk', [hit.asin]); const bb = bbR.prices[hit.asin];
    let fee = null; if (bb) { const f = await feesV(uid, [{ asin: hit.asin, price: bb }]); fee = f[hit.asin] ?? null; }
    const profit = bb != null && fee != null ? r2(pf(vatReg(uid), bb, fee, it.price)) : null; const roi = profit != null && it.price > 0 ? Math.round(profit / it.price * 1000) / 10 : null;
    const cf = confidence(it, hit.title, how, bb); if (how === 'photo') { cf.conf = Math.max(cf.conf, Math.min(95, pickConf || 85)); cf.why = 'Claude matched it by photo and specs' + (pickWhy ? ': ' + pickWhy : '') + ' · ' + cf.why; }
    if (how === 'name' || how === 'photo') { const pen = shopPenalty(uid, it.url); if (pen) { cf.conf = Math.max(5, cf.conf - pen); cf.why += ' · Shop has had wrong matches (−' + pen + ')'; } }
    db.prepare('UPDATE deal_items SET asin=?, amz_title=?, match=?, rank=?, rank_cat=?, bb=?, fees=?, profit=?, roi=?, conf=?, conf_why=?, matched_at=?, amz_image=?, amz_specs=?, amz_brand=? WHERE id=?').run(hit.asin, String(hit.title || '').slice(0, 300), how, hit.rank ?? null, hit.rankCat ?? null, bb ?? null, fee, profit, roi, cf.conf, cf.why, now(), hit.image || null, hit.specs && Object.keys(hit.specs).length ? JSON.stringify(hit.specs) : null, hit.brand || null, id);
    if (how === 'photo' && (pickConf || 0) >= 90) db.prepare("UPDATE deal_items SET ai_check='same', ai_at=?, ai_why=? WHERE id=?").run(now(), pickWhy, id); /* Claude (Haiku) picked it with 90+ confidence: no second check; a less sure pick still gets the normal check below */
    const R0 = rules(uid);
    if (R0.keepa_key && profit != null && profit >= (R0.min_profit ?? 1) - 0.004 && roi != null && roi >= (R0.alt_roi ?? 15) - 0.05) { /* Keepa tokens only for deals that meet your profit and ROI */ try { const k = await keepa(uid, hit.asin); if (k) db.prepare('UPDATE deal_items SET sales=?, sales_at=?, offers=COALESCE(?, offers), bb90=?, amz_pct=?, drops30=?, drops90=?, rank=COALESCE(?, rank), keepa_at=? WHERE id=?').run(k.sales ?? 0, now(), k.offers, k.bb90, k.amzPct, k.drops30, k.drops90, k.rank, now(), id); } catch (e) { } }
    // just under your normal ROI: worth it only if it sells 500+ a month with few sellers, so count the sellers now (sales come from the Amazon page)
    if (!(db.prepare('SELECT offers FROM deal_items WHERE id=?').get(id) || {}).offers && roi != null && roi >= (R0.alt_roi ?? 15) - 0.05 && profit >= (R0.min_profit ?? 1) - 0.004) { try { const oc = await S.offerCount(uid, hit.asin); /* seller count from Amazon for every deal that meets your rules (free, no Keepa) */ db.prepare('UPDATE deal_items SET offers=?, fba_offers=? WHERE id=?').run(oc.total, oc.fba, id); } catch (e) { } }
    if (profit != null && profit >= (R0.min_profit ?? 1) - 0.004 && dropsOk(R0, db.prepare('SELECT * FROM deal_items WHERE id=?').get(id) || {}, profit, true)) { try { await aiCheck(uid, id); } catch (e) { } } // only matches that could alert are checked (profit AND drops)
    await maybeAlert(uid, id);
  }

  // the DEAL FOUND post (also used by the test button)
  function dealEmbed(it, alt, spike, test) {
    const sas = 'https://sas.selleramp.com/sas/lookup?search_term=' + it.asin + '&sas_cost_price=' + it.price.toFixed(2);
    const gb = v => v == null ? '–' : '£' + v.toFixed(2); const drop = it.was ? '-' + Math.round((1 - it.price / it.was) * 100) + '%' : '–';
    // layout B (tiles, chosen 16 Dec): 3×3 grid of the numbers, then match, your taste, warnings and links
    const F = (name, value, inline = true) => ({ name, value: String(value), inline }); const BL = F('\u200b', '\u200b');
    const mr = (it._minRoi ?? 20) / 100; const vt = it._vat ?? true; const fixed = it.bb && it.fees != null ? Math.max(0, it.fees - REF * it.bb) : null;
    const salesTxt = it.sales ? it.sales.toLocaleString('en-GB') + '+/mo' : it._sales && it._sales.src === 'rank' ? '≈' + it._sales.drops + '/mo' : it._sales && it._sales.src === 'hub' ? '≈' + it._sales.drops + '/30d' : '–';
    const fields = [
      F('🛒 Buy', '**' + gb(it.price) + '**' + (it.was ? '\n~~' + gb(it.was) + '~~ ' + drop : '')),
      F('💷 Profit', '**' + gb(it.profit) + '**'),
      F('📈 ROI', '**' + it.roi + '%**' + (alt ? '\n(15% rule)' : '')),
      F('🎯 Sell (Buy Box)', gb(it.bb) + (spike ? '\n⚠ ' + spike + '% over 90d avg' : '')),
      F('🧾 Fees', gb(it.fees) + (vt && it.bb ? '\n+ VAT on sale ' + gb(r2(it.bb - it.bb / VR)) : '')),
      F('🔝 Max buy', it.bb && it.fees != null ? '£' + maxBuyOf(vt, it.bb, it.fees, mr).toFixed(2) + '\n(' + Math.round(mr * 100) + '% ROI)' : '–'),
      F('📊 Sales', salesTxt + (it._sales && it._sales.src === 'rank' ? '\n(from rank)' : '')),
      F('🏷 Rank', it.rank ? Number(it.rank).toLocaleString('en-GB') + (it.rank_cat ? '\n' + String(it.rank_cat).slice(0, 24) : '') : '–'),
      F('⚔️ Sellers', (it.offers != null ? it.offers : '–') + (it.amz_pct != null ? '\nAmazon ' + it.amz_pct + '% on BB' : '')),
    ];
    const extra = [];
    if (it.bb90 && it.fees != null && it.bb) { const f90 = Math.max(0, it.fees - REF * (it.bb - it.bb90)); const p90 = r2(pf(vt, it.bb90, f90, it.price)); extra.push(F('📉 90d avg', gb(it.bb90) + '\n' + (p90 >= 0 ? '✅ £' + p90.toFixed(2) : '❌ -£' + Math.abs(p90).toFixed(2)))); }
    if (it.drops30 != null || it.drops90 != null) extra.push(F('🔁 Drops', (it.drops30 ?? '–') + ' (30d)\n' + (it.drops90 ?? '–') + ' (90d)'));
    else if (it._sales && it._sales.src === 'hub') extra.push(F('🔁 Drops (hub)', it._sales.text.replace(/ \(hub\).*/, '')));
    if (fixed != null) extra.push(F('⚖️ Breakeven', '£' + breakevenOf(vt, it.price, fixed).toFixed(2)));
    if (extra.length) { while (extra.length % 3) extra.push(BL); fields.push(...extra); }
    fields.push(F('🔍 Match', (it.conf != null ? light(it.conf) + ' ' : '') + (it.match === 'barcode' ? 'Barcode' : it.match === 'photo' ? 'Photo + specs' : 'Name match') + (it.conf != null ? ' (' + it.conf + '%)' : '') + (it.page_status === 'read' ? ' · shop page read' : ''), false));
    if (it.taste != null) fields.push(F('🎯 Your taste', '**' + it.taste + '/100**' + (it.taste_why ? ' · ' + it.taste_why.split(' | ').join(' · ') : ''), false));
    const warn = [];
    if (it.ai_check === 'same' && it.match === 'name' && (it.conf ?? 0) < 60) warn.push('Low name score: Claude confirmed it from the photos and specs');
    if (it.ai_check === 'unsure2') warn.push('**Claude unsure it\'s the same product**' + (it.ai_why ? ': ' + String(it.ai_why).slice(0, 180) : '') + ' · check the match before buying');
    if (!it.bb90 && !test) warn.push('No price history (Keepa): check the Keepa link before buying');
    if (spike) warn.push('Buy Box ' + spike + '% over its 90-day average');
    if (it.offers == null) warn.push('Seller count unknown');
    if (it.amz_pct != null && it.amz_pct >= 50) warn.push('Amazon holds the Buy Box ' + it.amz_pct + '% of the time');
    if (it.shop_age && it.shop_age !== 'unknown' && Date.now() - Date.parse(it.shop_age) < 365 * 864e5) warn.push('Shop website only ' + ageText(it.shop_age));
    if (it.buyable === 'no') warn.push('Shows out of stock at the shop');
    if (isArgos(it) || REFUSING.test(hostName(it.shop_url || it.url))) warn.push((it.shop_name || 'Shop') + ': [check price and stock](' + (it.shop_url || it.url) + ') before buying' + (it.ean_source ? ' · barcode from ' + ({ alert: 'the alert', page: 'the shop page', cache: 'cache', serpapi: 'Google Shopping', hubaio: 'your browser', 'serpapi-title': 'none (title match)', spapi: 'none (keyword match)' }[it.ean_source] || it.ean_source) : ''));
    if (warn.length) fields.push(F('⚠️ Check', warn.map(w => '• ' + w).join('\n'), false));
    const q = encodeURIComponent(String(it.amz_title || it.title).slice(0, 80));
    fields.push(F('🔗 Links', '[' + (it.shop_name || (it.shop ? it.shop.replace(/ · .*$/, '') : host(it.url))) + '](' + it.url + ') · [Amazon](https://www.amazon.co.uk/dp/' + it.asin + ') · [SaS](' + sas + ') · [Keepa](https://keepa.com/#!product/2-' + it.asin + ')\nCheaper elsewhere? [Google Shopping](https://www.google.co.uk/search?tbm=shop&q=' + encodeURIComponent(it.ean || String(it.amz_title || it.title).slice(0, 80)) + ') · [idealo](https://www.idealo.co.uk/mscat.html?q=' + q + ') · [PriceSpy](https://pricespy.co.uk/search?search=' + q + ')', false));
    return { username: 'Hub-OA', embeds: [{ author: { name: (test ? '[TEST] ' : '') + '💰 DEAL FOUND · ' + (it.shop_name || (it.shop ? it.shop.replace(/ · .*$/, '') : host(it.url))) }, title: String(it.title || '').slice(0, 250), url: it.url, color: 0x3FB37F,
      description: 'ASIN `' + it.asin + '`' + (it.shop_age && it.shop_age !== 'unknown' && Date.now() - Date.parse(it.shop_age) >= 365 * 864e5 ? ' · shop ' + ageText(it.shop_age) : ''),
      ...(it.image ? { thumbnail: { url: it.image } } : {}), fields,
      footer: { text: (test ? 'TEST · ' : '') + (it.conf_why ? 'Match: ' + it.conf_why + '\n' : '') + 'Codes & cashback not included · mark it in hub › Deals found' }, timestamp: new Date().toISOString() }] };
  }
  async function testAlert(uid) {
    const R = rules(uid); const hookUrl = R.webhook || (db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(uid) || {}).discord_url; if (!hookUrl) throw new Error('No Discord webhook set: add the Hub-OA one first');
    const it = { shop_name: 'Argos', title: 'SteelSeries Rival 3 Gen 2 Wireless Gaming Mouse - Aqua', url: 'https://www.argos.co.uk/', image: 'https://media.4rgos.it/i/Argos/0124585_R_Z001A?w=400&h=400', asin: 'B0EXAMPLE1',
      price: 39.99, was: 54.99, bb: 59.99, fees: 11.20, profit: 8.80, roi: 22.0, sales: 900, offers: 4, rank: 2140, drops30: 34, drops90: 101, conf: 95, conf_why: 'Same barcode', match: 'barcode', buyable: 'yes', bb90: 49.99 };
    const r = await discordPost(hookUrl, dealEmbed(it, false, 20, true)); if (r && r.ok === false) throw new Error(r.error || 'Discord didn\'t take it'); return true;
  }
  // ---- the strict gate: a deal only goes out when it's clearly the same product ----
  // barcode: 90%+ and Claude hasn't doubted it. Name only: 85%+ AND Claude confirmed "same". A price gap that looks too good: Claude must confirm, barcode or not.
  // You pressing Right on a held deal (ok_by='you') passes it.
  function gateOf(it, R) {
    if (it.ok_by === 'you') return null;
    const conf = it.conf ?? 0; const ratio = it.bb && it.price ? it.bb / it.price : null; const tooGood = (ratio && ratio > 2.5) || (it.roi != null && it.roi > 200);
    const ai = it.ai_check; const hasAi = !!R.ai_key && R.ai_auto !== 0;
    if (ai === 'unsure2') return null; // still unsure after Claude's closer look: alerted, with a warning on the post
    if (ai === 'unsure') return 'Claude isn\'t sure it\'s the same product' + (it.ai_why ? ': ' + it.ai_why : '');
    if (it.match === 'barcode') {
      if (conf < 90 && ai !== 'same') return 'Barcode match but only ' + conf + '% confident' + (it.conf_why ? ' (' + it.conf_why.split(' · ').filter(x => /differs|only on one|pack|set|price/i.test(x)).join(', ') + ')' : '');
      if (tooGood && ai !== 'same') return 'Price gap looks too good (' + (ratio ? ratio.toFixed(1) + '× the shop price' : 'ROI ' + Math.round(it.roi) + '%') + '): ' + (hasAi ? 'waiting for Claude to confirm' : 'check it yourself');
      return null;
    }
    if (ai === 'same') return null; // Claude compared titles, photos and specs and is sure: no manual check
    if (conf < 85) return 'Name match only ' + conf + '% confident';
    if (ai !== 'same') return hasAi ? 'Name match: Claude hasn\'t confirmed it' + (ai ? '' : ' yet') : 'Name match: needs your check (add a Claude key for self-review)';
    return null;
  }
  function approve(uid, id) { // you checked a held deal: it's right, send it
    const it = db.prepare('SELECT * FROM deal_items WHERE id=? AND user_id=?').get(id, uid); if (!it) return false;
    db.prepare("UPDATE deal_items SET ok_by='you', hold=NULL, ai_check=COALESCE(ai_check,'same') WHERE id=?").run(id); maybeAlert(uid, id).catch(() => { }); return true;
  }
  const aiBusy = new Set();
  // CLOSE, SO WATCH IT: sells (confirmed drops, not a rank estimate) but the shop price is a little too high. It goes on the Monitors list with the price
  // that would make it a buy (your minimum profit AND ROI, real fees, VAT), so your VA can add it to the monitor. No paid Claude check: she checks the product when adding it.
  function nearMiss(uid, it, R) {
    try {
      if (!onNearMiss || R.near_miss === 0 || !it.asin || !it.url || !it.bb || it.fees == null || it.price == null) return false;
      if (it.profit < -(R.near_loss ?? 3) - 0.004) return false; // too far off
      if (it.status === 'no' || it.status === 'wrong' || (it.conf != null && it.conf < 60)) return false; // not clearly the same product
      const sv = salesView(it, R); if (!sv || sv.src === 'rank' || sv.drops < (R.min_drops || 10)) return false; // must really sell
      const v = vatReg(uid); const roi = (R.min_roi ?? 15) / 100; const minP = R.min_profit ?? 1;
      const byRoi = maxBuyOf(v, it.bb, it.fees, roi); const byProfit = v ? (it.bb / VR - it.fees - minP) * VR : it.bb - it.fees - minP;
      const alert = Math.floor(Math.min(byRoi, byProfit) * 100) / 100; if (!(alert > 0.5) || alert >= it.price) return false;
      onNearMiss(uid, { asin: it.asin, title: it.amz_title || it.title, url: it.url, retailer: it.shop || null, price: it.price, alert, amazon: it.bb, drops: sv.drops, profit: it.profit, roi: it.roi });
      return true;
    } catch (e) { return false; }
  }
  async function maybeAlert(uid, id) {
    const it = db.prepare('SELECT d.*, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.id=? AND d.user_id=?').get(id, uid); const R = rules(uid);
    if (!it || it.profit == null || it.status === 'no' || it.status === 'wrong' || it.buyable === 'no') return;
    if (apparel(it.rank_cat, it.amz_title, it.title)) return;
    if (blockedBy(uid, it.title, it.amz_brand)) return; // blocked brand
    if (it.profit < (R.min_profit ?? 1) - 0.004) { nearMiss(uid, it, R); return; } // close but not profitable: to Monitors if it sells
    if (R.max_rank && it.rank && it.rank > R.max_rank) return;
    const sv = salesView(it, R); it._sales = sv; if (sv && sv.src !== 'keepa') { db.prepare('UPDATE deal_items SET est_sales=? WHERE id=?').run(sv.drops, id); }
    const needDrops = !R.min_drops ? 0 : (R.hp_profit != null && it.profit >= R.hp_profit - 0.004 ? Math.min(R.min_drops, R.hp_drops ?? 0) : R.min_drops); // £10+ profit: fewer drops are fine
    if (needDrops && (!sv || sv.drops < needDrops)) return; // BSR drops rule: Keepa's count if there is one, else the hub's own drops, else an estimate from Amazon's sales rank
    const full = it.roi >= (R.min_roi ?? 20) - 0.05;
    const alt = !full && it.roi >= (R.alt_roi ?? 15) - 0.05 && (it.sales ?? (sv && sv.src === 'rank' ? sv.drops : null)) != null && (it.sales ?? sv.drops) >= (R.alt_sales ?? 500) && it.offers != null && it.offers <= (R.alt_sellers ?? 5); // your 15% rule: sells 500+ a month, few sellers
    if (!full && !alt) { nearMiss(uid, it, R); return; } // profitable but under your ROI: to Monitors if it sells
    const spike = it.bb90 && it.bb && it.bb > it.bb90 * 1.15 ? Math.round((it.bb / it.bb90 - 1) * 100) : null;
    if (!it.shop_age && !it.alerted_at && it.ok_by !== 'you') { const ag = await shopAge(it.url).catch(() => null); it.shop_age = ag ? ag.created : 'unknown'; db.prepare('UPDATE deal_items SET shop_age=? WHERE id=?').run(it.shop_age, id); }
    const young = it.shop_age && it.shop_age !== 'unknown' && Date.now() - Date.parse(it.shop_age) < 183 * 864e5;
    if (it.offers == null && !it.alerted_at) { try { const oc = await sp().offerCount(uid, it.asin); if (oc && oc.total != null) { it.offers = oc.total; db.prepare('UPDATE deal_items SET offers=?, fba_offers=? WHERE id=?').run(oc.total, oc.fba, id); } } catch (e) { } }
    { const pl = privateLabel(uid, it.amz_brand, it.offers); if (pl && it.ok_by !== 'you') { db.prepare("UPDATE deal_items SET status='no', reason=? WHERE id=?").run(pl, id); return; } }
    let hold = gateOf(it, R) || (young && it.ok_by !== 'you' ? 'Shop\'s website is only ' + ageText(it.shop_age) + ': check it\'s a real shop before buying' : null); // strict: anything not clearly the same product is held back for you to check, never sent
    if (!hold && it.ok_by !== 'you' && !it.alerted_at) { // same product: now, is it the kind of lead you buy?
      const ts = T.score(uid, T.fromDeal(it));
      if (ts) { it.taste = ts.score; it.taste_why = ts.why.join(' | ') || null; db.prepare('UPDATE deal_items SET taste=?, taste_why=? WHERE id=?').run(it.taste, it.taste_why, id); if (ts.hold) hold = ts.hold; }
      if (false && !hold && ts) { const v = await aiTaste(uid, id).catch(() => null); /* Claude's "would you buy it" check is off to save cost: the taste score and holds still apply */ const cur = db.prepare('SELECT ai_taste, ai_taste_why FROM deal_items WHERE id=?').get(id) || {}; it.ai_taste = cur.ai_taste; it.ai_taste_why = cur.ai_taste_why;
        if (v === 'pass') hold = 'Claude, judging by your past buys, thinks you\'d pass' + (cur.ai_taste_why ? ': ' + cur.ai_taste_why : ''); }
    }
    if (hold && R.ai_key && R.ai_auto !== 0 && (!it.ai_check || (it.ai_check === 'unsure' && (!it.ai_at || Date.now() - Date.parse(it.ai_at) > 864e5))) && !aiBusy.has(id) && aiRoom(uid) && dropsOk(R, it, it.profit, true)) { aiBusy.add(id); try { const v = await aiCheck(uid, id); if (v) return await maybeAlert(uid, id); } catch (e) { } finally { aiBusy.delete(id); } } // held: Claude checks it straight away
    if (hold) { if (it.hold !== hold) db.prepare('UPDATE deal_items SET hold=? WHERE id=?').run(hold, id); if (R.check_hook && !it.check_msg && !it.check_at && it.asin) { it.hold = hold; await checkPost(uid, R, it).catch(e => console.error('deal check post', e.message)); } return; } // held: straight to your check channel
    if (it.hold) db.prepare('UPDATE deal_items SET hold=NULL WHERE id=?').run(id);
    if (it.alerted_at && it.alerted_price != null && !(it.price < it.alerted_price - 0.004)) return; // told already: only a lower price is news
    db.prepare('UPDATE deal_items SET alerted_at=?, alerted_price=? WHERE id=?').run(now(), it.price, id);
    const hookUrl = R.webhook || (db.prepare('SELECT discord_url FROM settings WHERE user_id=?').get(uid) || {}).discord_url; if (!hookUrl) return; // your Hub-OA channel (or the main one)
    it._minRoi = R.min_roi ?? 20; it._vat = (R.vat_reg ?? 1) !== 0; const body = dealEmbed(it, alt, spike);
    try {
      const sent = await discordPost(hookUrl + (hookUrl.includes('?') ? '&' : '?') + 'wait=true', body);
      const msg = sent && sent.msg; if (msg && msg.id) db.prepare('UPDATE deal_items SET msg_id=?, msg_channel=? WHERE id=?').run(msg.id, msg.channel_id, id); // kept, in case Discord reactions are switched on later
    } catch (e) { console.error('deal alert', e.message); }
    if (R.share_hook) { try { await discordPost(R.share_hook, shareBody(body, it)); } catch (e) { console.error('shared deal', e.message); } } // the channel you share: same post, without your taste notes
  }
  // the shared copy: labelled DEAL FOUND or KEEPA LEAD, your taste score and hub notes left out
  function shareBody(body, it) {
    const src = it.source_id ? db.prepare('SELECT finder_id, url FROM deal_sources WHERE id=?').get(it.source_id) : null;
    const keepa = !!(src && (src.finder_id || /^keepa:|finder/i.test(src.url || '')));
    const e = JSON.parse(JSON.stringify(body.embeds[0]));
    e.author = { name: (keepa ? '🔎 KEEPA LEAD' : '💰 DEAL FOUND') + ' · ' + String(e.author && e.author.name || '').replace(/^(\[TEST\] )?💰 DEAL FOUND · /, '') };
    e.fields = (e.fields || []).filter(f => !/Your taste/.test(f.name));
    e.footer = { text: (it.conf_why ? 'Match: ' + it.conf_why + '\n' : '') + 'Codes & cashback not included · check before buying' };
    return { username: keepa ? 'Keepa Leads' : 'Deal Found', embeds: [e] };
  }
  function shareSet(uid, u) { rules(uid); u = String(u || '').trim(); if (u && !/^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/.test(u)) throw new Error('That is not a Discord webhook address'); db.prepare('UPDATE deal_rules SET share_hook=? WHERE user_id=?').run(u || null, uid);
    if (u) discordPost(u, { username: 'Deal Found', content: '✅ Connected: DEAL FOUND posts and Keepa leads will be shared here.' }).catch(() => { }); return true; }

  function view(uid) {
    const R0 = rules(uid); const R = { ...R0, keepa_key: undefined, keepa: !!R0.keepa_key, ai_key: undefined, ai: !!R0.ai_key, gh_token: undefined, gh: !!R0.gh_token, webhook: undefined, webhookSet: !!R0.webhook, share_hook: undefined, shareSet: !!R0.share_hook, check_hook: undefined, checkSet: !!R0.check_hook, serp_key: undefined, bd_key: undefined, bd_test: undefined };
    const sources = db.prepare('SELECT s.*, (SELECT COUNT(*) FROM deal_items d WHERE d.source_id=s.id) AS items, (SELECT COUNT(*) FROM deal_items d WHERE d.source_id=s.id AND d.asin IS NOT NULL) AS matched FROM deal_sources s WHERE s.user_id=? AND s.finder_id IS NULL ORDER BY s.id').all(uid);
    // only real deals: ones that passed your rules (and were sent to Discord) or you've bought. Matches that lose money are just counted
    const deals = db.prepare("SELECT d.*, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.user_id=? AND d.profit IS NOT NULL AND (d.alerted_at IS NOT NULL OR d.status='bought') AND d.status IN ('new','bought') ORDER BY d.alerted_at DESC LIMIT 200").all(uid);
    const below = (db.prepare("SELECT COUNT(*) AS n FROM deal_items WHERE user_id=? AND profit IS NOT NULL AND alerted_at IS NULL AND status='new' AND hold IS NULL").get(uid) || {}).n || 0;
    const held = db.prepare("SELECT d.id, d.title, d.amz_title, d.asin, d.url, d.price, d.bb, d.profit, d.roi, d.conf, d.conf_why, d.match, d.hold, d.ai_check, d.ai_why, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.user_id=? AND d.status='new' AND d.hold IS NOT NULL AND d.alerted_at IS NULL AND d.asin IS NOT NULL AND (d.ai_check IS NULL OR d.ai_check='unsure') AND d.profit >= ? AND d.seen_at >= ? ORDER BY d.profit DESC LIMIT 60").all(uid, (R0.min_profit ?? 1) - 0.004, new Date(Date.now() - 2 * 864e5).toISOString()); // held = still waiting for a match check: last 2 days (older price drops are stale), worth your minimum profit
    const heldTotal = (db.prepare("SELECT COUNT(*) n FROM deal_items WHERE user_id=? AND status='new' AND hold IS NOT NULL AND alerted_at IS NULL AND asin IS NOT NULL AND (ai_check IS NULL OR ai_check='unsure') AND profit >= ? AND seen_at >= ?").get(uid, (R0.min_profit ?? 1) - 0.004, new Date(Date.now() - 2 * 864e5).toISOString()) || {}).n || 0; /* the real number: the list shows the 60 most profitable; older than a week the price has moved, so they drop off */
    const selfChk = db.prepare("SELECT SUM(ai_check='same') same, SUM(ai_check='different') diff, SUM(ai_check IN ('unsure','unsure2')) unsure FROM deal_items WHERE user_id=? AND ai_at > ?").get(uid, new Date(Date.now() - 7 * 864e5).toISOString());
    const counts = db.prepare("SELECT COUNT(*) AS seen, SUM(read_at IS NOT NULL) AS read, SUM(asin IS NOT NULL) AS matched, SUM(alerted_at IS NOT NULL) AS alerted, SUM(status IN ('bought','pass')) AS correct, SUM(status='wrong') AS wrong FROM deal_items WHERE user_id=?").get(uid);
    const wrong = db.prepare("SELECT id, title, amz_title, asin, url, price, bb, match, reason, wrong_why, wrong_fix, wrong_ai, wrong_at FROM deal_items WHERE user_id=? AND status='wrong' AND wrong_at IS NOT NULL ORDER BY wrong_at DESC LIMIT 40").all(uid);
    const lessons = db.prepare("SELECT value FROM deal_learn WHERE user_id=? AND kind='variant' ORDER BY made_at DESC").all(uid).map(r => r.value);
    const h = hookKey(uid); let taste = null; try { taste = T.view(uid); } catch (e) { } const skipped = db.prepare("SELECT reason, COUNT(*) n FROM deal_items WHERE user_id=? AND status='no' AND seen_at >= ? AND (reason LIKE 'too big%' OR reason IN ('large appliance','furniture','garden furniture','christmas décor','clothing') OR reason LIKE 'private label%' OR reason LIKE 'large appliances%' OR reason LIKE '%furniture%' OR reason LIKE '%d_cor%') GROUP BY CASE WHEN reason LIKE 'too big%' THEN 'too big for FBA' WHEN reason LIKE 'private label%' THEN 'private label' ELSE reason END ORDER BY n DESC").all(uid, new Date(Date.now() - 7 * 864e5).toISOString()).map(r => [/^too big/.test(r.reason) ? 'too big for FBA' : /^private label/.test(r.reason) ? 'private label' : r.reason, r.n]);
    let argos = null; try { argos = argosView(uid); } catch (e) { } let check = null; try { check = checkView(uid); } catch (e) { } return { blocked: [...blockedSet(uid)].sort(), blockSuggest: brandSuggest(uid), aiSpendBy: (() => { try { return db.prepare('SELECT kind, ROUND(usd, 2) AS usd, n FROM ai_spend_kind WHERE user_id=? AND day=? ORDER BY usd DESC').all(uid, new Date().toISOString().slice(0, 10)); } catch (e) { return []; } })(), aiSpend: { usd: Math.round(aiSpent(uid) * 100) / 100, budget: R0ai(uid) }, check, argos, taste, held, heldTotal, skipped, selfChk, finder: finderView(uid), rules: R, sources, deals, below, counts, wrong, lessons, discord: discordView(uid), hook: { key: h.key, lastAt: h.last_at, received: h.received } };
  }
  function mark(uid, id, status, reason) {
    const it = db.prepare('SELECT * FROM deal_items WHERE id=? AND user_id=?').get(id, uid); if (!it || !['new', 'bought', 'no', 'wrong', 'pass'].includes(status)) return false;
    db.prepare('UPDATE deal_items SET status=?, reason=COALESCE(?, reason) WHERE id=?').run(status, reason ? String(reason).slice(0, 40) : null, id);
    if (status === 'no') db.prepare("UPDATE deal_items SET no_by='you', no_at=? WHERE id=?").run(now(), id); // you passed on it (for brand suggestions)
    if (status === 'wrong' && it.asin) { db.prepare("INSERT OR IGNORE INTO deal_skip VALUES(?,?,?)").run(uid, 'pair', it.url + '|' + it.asin); // that pairing is never used again
      const d = diagnose(it); const fix = learnFrom(uid, it, d);
      db.prepare('UPDATE deal_items SET wrong_why=?, wrong_fix=?, wrong_at=? WHERE id=?').run(d.why, fix, now(), id);
      aiReview(uid, id); return { review: d.why, fix }; }
    return true;
  }
  // ---- blocked brands: never matched, checked, alerted or posted ----
  const blockedSet = uid => new Set(db.prepare("SELECT value FROM deal_skip WHERE user_id=? AND kind='brand'").all(uid).map(r => r.value));
  function blockedBy(uid, shopTitle, amzBrand, B) { B = B || blockedSet(uid); if (!B.size) return null; const t = ' ' + norm(shopTitle) + ' '; const ab = norm(amzBrand);
    for (const b of B) { if (ab && ab === b) return b; if (t.startsWith(' ' + b + ' ')) return b; } return null; } // shop title starts with it, or Amazon's brand is it
  // brands you keep passing on (3+ "not for me" in 30 days, never bought, not gated, not a brand you buy): suggested for blocking, you decide
  function brandSuggest(uid) {
    const since = new Date(Date.now() - 30 * 864e5).toISOString(); const B = blockedSet(uid);
    const skip = new Set(db.prepare("SELECT value FROM deal_skip WHERE user_id=? AND kind='brand_ok'").all(uid).map(r => r.value));
    let liked = new Set(); try { liked = new Set(db.prepare('SELECT brand FROM taste_brands WHERE user_id=?').all(uid).map(r => norm(r.brand))); } catch (e) { }
    const brandOf = r => norm(r.amz_brand || String(r.title || '').split(/\s+/)[0] || '');
    const cnt = {}, bought = new Set();
    for (const r of db.prepare("SELECT title, amz_brand, status, reason FROM deal_items WHERE user_id=? AND ((status='no' AND no_by='you' AND no_at >= ?) OR status='bought')").all(uid, since)) {
      const b = brandOf(r); if (!b || b.length < 2) continue;
      if (r.status === 'bought') { bought.add(b); continue; }
      if (/gated/i.test(r.reason || '')) continue; // gated is fine: you can get ungated
      cnt[b] = (cnt[b] || 0) + 1;
    }
    return Object.entries(cnt).filter(([b, n]) => n >= 3 && !B.has(b) && !skip.has(b) && !bought.has(b) && !liked.has(b)).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([brand, n]) => ({ brand, n }));
  }
  function brandBlock(uid, b) {
    for (const w of [].concat(b.keep || []).map(x => norm(x))) db.prepare("INSERT OR IGNORE INTO deal_skip VALUES(?,?,?)").run(uid, 'brand_ok', w); // "not this one": never suggested again
    const add = [].concat(b.add || []).map(x => norm(x)).filter(x => x.length >= 2).slice(0, 50); const del = [].concat(b.remove || []).map(x => norm(x));
    for (const w of add) db.prepare("INSERT OR IGNORE INTO deal_skip VALUES(?,?,?)").run(uid, 'brand', w);
    for (const w of del) db.prepare("DELETE FROM deal_skip WHERE user_id=? AND kind='brand' AND value=?").run(uid, w);
    let hidden = 0; if (add.length) { const B = new Set(add); // what's already waiting from those brands goes too
      for (const r of db.prepare("SELECT id, title, amz_brand FROM deal_items WHERE user_id=? AND status='new'").all(uid)) if (blockedBy(uid, r.title, r.amz_brand, B)) { db.prepare("UPDATE deal_items SET status='no', reason='blocked brand', hold=NULL WHERE id=?").run(r.id); hidden++; } }
    return { brands: [...blockedSet(uid)].sort(), hidden, suggest: brandSuggest(uid) };
  }
  function skipWord(uid, w) { w = norm(w); if (w.length < 3) return false; db.prepare("INSERT OR IGNORE INTO deal_skip VALUES(?,?,?)").run(uid, 'word', w); return true; }
  function setRules(uid, b) { rules(uid); const n = (v, lo, hi) => v === '' || v == null ? null : (isFinite(+v) && +v >= lo && +v <= hi ? +v : undefined);
    if (b.aiBudget != null && b.aiBudget !== '') { const v = +b.aiBudget; if (!(v >= 0 && v <= 500)) throw new Error('Claude daily limit must be $0 to $500'); db.prepare('UPDATE deal_rules SET ai_budget=? WHERE user_id=?').run(v, uid); }
    if (b.vatReg != null) db.prepare('UPDATE deal_rules SET vat_reg=? WHERE user_id=?').run(b.vatReg ? 1 : 0, uid);
    const mp = n(b.minProfit, 0, 1000), mr = n(b.minRoi, 0, 1000), rk = n(b.maxRank, 1, 5e6), eh = n(b.everyH, 1, 48);
    if (mp !== undefined && mp !== null) db.prepare('UPDATE deal_rules SET min_profit=? WHERE user_id=?').run(mp, uid);
    if (mr !== undefined && mr !== null) db.prepare('UPDATE deal_rules SET min_roi=? WHERE user_id=?').run(mr, uid);
    if (rk !== undefined) db.prepare('UPDATE deal_rules SET max_rank=? WHERE user_id=?').run(rk == null ? null : Math.round(rk), uid);
    if (eh !== undefined && eh !== null) db.prepare('UPDATE deal_rules SET every_h=? WHERE user_id=?').run(Math.round(eh), uid);
    const md = n(b.minDrops, 0, 10000); if (md !== undefined) db.prepare('UPDATE deal_rules SET min_drops=? WHERE user_id=?').run(md ? Math.round(md) : null, uid);
    const hp = n(b.hpProfit, 0, 10000); if (hp !== undefined) db.prepare('UPDATE deal_rules SET hp_profit=? WHERE user_id=?').run(hp || null, uid);
    const hd = n(b.hpDrops, 0, 10000); if (hd !== undefined) db.prepare('UPDATE deal_rules SET hp_drops=? WHERE user_id=?').run(Math.round(hd || 0), uid);
    if (b.dropsDays == 30 || b.dropsDays == 90) db.prepare('UPDATE deal_rules SET drops_days=? WHERE user_id=?').run(+b.dropsDays, uid);
    const ma = n(b.maxAmzPct, 0, 100), sp2 = n(b.spikePct, 0, 500);
    if (ma !== undefined) db.prepare('UPDATE deal_rules SET max_amz_pct=? WHERE user_id=?').run(ma, uid);
    if (sp2 !== undefined) db.prepare('UPDATE deal_rules SET spike_pct=? WHERE user_id=?').run(sp2, uid);
    const ar = n(b.altRoi, 0, 1000), as = n(b.altSales, 0, 1e7), asl = n(b.altSellers, 0, 1000);
    if (ar !== undefined && ar !== null) db.prepare('UPDATE deal_rules SET alt_roi=? WHERE user_id=?').run(ar, uid);
    if (as !== undefined && as !== null) db.prepare('UPDATE deal_rules SET alt_sales=? WHERE user_id=?').run(Math.round(as), uid);
    if (asl !== undefined && asl !== null) db.prepare('UPDATE deal_rules SET alt_sellers=? WHERE user_id=?').run(Math.round(asl), uid);
    if (b.live !== undefined) db.prepare('UPDATE deal_rules SET live=? WHERE user_id=?').run(b.live ? 1 : 0, uid); return true; }
  function source(uid, b) {
    seed(uid);
    if (b.remove) { db.prepare('DELETE FROM deal_sources WHERE id=? AND user_id=?').run(Math.trunc(+b.id), uid); return true; }
    if (b.id) { if (b.enabled !== undefined) db.prepare('UPDATE deal_sources SET enabled=? WHERE id=? AND user_id=?').run(b.enabled ? 1 : 0, Math.trunc(+b.id), uid);
      if (b.scanNow) db.prepare('UPDATE deal_sources SET last_at=NULL WHERE id=? AND user_id=?').run(Math.trunc(+b.id), uid); return true; }
    let u; try { u = new URL(String(b.url || '')); } catch (e) { throw new Error('That isn\'t a web address'); } if (!/^https?:$/.test(u.protocol)) throw new Error('That isn\'t a web address');
    db.prepare('INSERT OR IGNORE INTO deal_sources(user_id,name,url,added_at) VALUES(?,?,?,?)').run(uid, String(b.name || host(u.href)).slice(0, 80), u.href.slice(0, 600), now()); return true;
  }
  // ---- reading your monitor channels with your own Discord bot: one light request per channel a minute, no browser ----
  const DAPI = 'https://discord.com/api/v10';
  const dget = async (token, path) => { const r = await fetch(DAPI + path, { headers: { Authorization: 'Bot ' + token, 'User-Agent': 'AccountsHub (deal finder, 1.0)' } }); const j = await r.json().catch(() => null); return { ok: r.ok, status: r.status, j, retry: +(r.headers.get('retry-after') || 0) }; };
  async function discordSet(uid, b) {
    seed(uid); const cur = db.prepare('SELECT * FROM deal_discord WHERE user_id=?').get(uid);
    if (b.token !== undefined) { const tok = String(b.token || '').trim(); if (tok) { const me = await dget(tok, '/users/@me'); if (!me.ok) throw new Error(me.status === 401 ? 'Discord didn\'t accept that bot token' : 'Discord said ' + me.status);
        db.prepare('INSERT INTO deal_discord(user_id,token,bot_name) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET token=excluded.token, bot_name=excluded.bot_name, error=NULL').run(uid, SECU.seal(tok), me.j.username); }
      else db.prepare('DELETE FROM deal_discord WHERE user_id=?').run(uid); }
    if (b.channel) { const id = (/(\d{15,22})\/?$/.exec(String(b.channel).trim()) || [])[1]; if (!id) throw new Error('Paste the channel link (right-click the channel › Copy Link) or its ID');
      const d0 = db.prepare('SELECT token FROM deal_discord WHERE user_id=?').get(uid) || cur; const d = d0 && { token: SECU.open(d0.token) }; if (!d || !d.token) throw new Error('Add the bot token first');
      const ch = await dget(d.token, '/channels/' + id); if (!ch.ok) throw new Error(ch.status === 403 || ch.status === 404 ? 'The bot can\'t see that channel: invite it to the server and give it View Channel + Read Message History there' : 'Discord said ' + ch.status);
      const last = await dget(d.token, '/channels/' + id + '/messages?limit=1'); // start from now: older drops aren't fetched
      db.prepare('INSERT INTO deal_channels(user_id,channel_id,name,last_id,last_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,channel_id) DO UPDATE SET name=excluded.name, error=NULL').run(uid, id, '#' + (ch.j.name || id), last.ok && last.j && last.j[0] ? last.j[0].id : null, now()); }
    if (b.removeChannel) db.prepare('DELETE FROM deal_channels WHERE user_id=? AND channel_id=?').run(uid, String(b.removeChannel));
    return true;
  }
  const RX = { '✅': 'bought', '❌': 'no', '🔀': 'wrong' };
  async function react(uid, ch, mid) { const d0 = db.prepare('SELECT token FROM deal_discord WHERE user_id=?').get(uid); const d = d0 && { token: SECU.open(d0.token) }; if (!d || !d.token) return;
    for (const em of Object.keys(RX)) { try { await fetch(DAPI + '/channels/' + ch + '/messages/' + mid + '/reactions/' + encodeURIComponent(em) + '/@me', { method: 'PUT', headers: { Authorization: 'Bot ' + d.token, 'User-Agent': 'AccountsHub (deal finder, 1.0)' } }); } catch (e) { } await new Promise(x => setTimeout(x, 350)); } }
  async function readReactions(uid, token) { // your tap on a DEAL FOUND post = the same as the button in the hub
    const rows = db.prepare("SELECT id, msg_id, msg_channel, title FROM deal_items WHERE user_id=? AND msg_id IS NOT NULL AND status='new' AND alerted_at > ? ORDER BY alerted_at DESC LIMIT 25").all(uid, new Date(Date.now() - 4 * 864e5).toISOString());
    for (const r of rows) { const m = await dget(token, '/channels/' + r.msg_channel + '/messages/' + r.msg_id); if (!m.ok || !m.j) { await new Promise(x => setTimeout(x, 300)); continue; }
      const hit = (m.j.reactions || []).find(x => RX[x.emoji && x.emoji.name] && (x.count > (x.me ? 1 : 0)));
      if (hit) mark(uid, r.id, RX[hit.emoji.name]); await new Promise(x => setTimeout(x, 300)); } }
  // ---- held leads to check in Discord: the best held ones (profit first) go to your check channel; tap ✅ right (sends DEAL FOUND), ❌ not for me, 🔀 wrong match ----
  const HOOK_RX = /^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/;
  function checkSet(uid, b) { rules(uid);
    if (b.url !== undefined) { const u = String(b.url || '').trim(); if (u && !HOOK_RX.test(u)) throw new Error('That is not a Discord webhook address'); db.prepare('UPDATE deal_rules SET check_hook=? WHERE user_id=?').run(u || null, uid);
      if (u) discordPost(u, { username: 'Deal Check', content: '✅ Connected: each held lead is posted here as soon as it is held. React **✅** = right match (posts it as DEAL FOUND) · **❌** = not for me · **🔀** = wrong match. Your HubLeads bot needs View Channel, Read Message History and Add Reactions in this channel.' }).catch(() => { }); }
    if (b.daily !== undefined) { const n = b.daily === '' || b.daily == null ? null : Math.round(+b.daily); if (n != null && !(n >= 0 && n <= 100000)) throw new Error('Posts a day must be a number, or blank for no limit'); db.prepare('UPDATE deal_rules SET check_daily=? WHERE user_id=?').run(n, uid); }
    return checkView(uid); }
  const dayStart = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.toISOString(); };
  function checkView(uid) { const R = rules(uid); return { set: !!R.check_hook, daily: R.check_daily ?? null,
    today: (db.prepare('SELECT COUNT(*) n FROM deal_items WHERE user_id=? AND check_at >= ?').get(uid, dayStart()) || {}).n || 0,
    waiting: (db.prepare('SELECT COUNT(*) n FROM deal_items WHERE user_id=? AND check_msg IS NOT NULL AND check_done IS NULL').get(uid) || {}).n || 0,
    done: Object.fromEntries(db.prepare('SELECT check_done k, COUNT(*) n FROM deal_items WHERE user_id=? AND check_done IS NOT NULL AND check_at >= ? GROUP BY check_done').all(uid, new Date(Date.now() - 7 * 864e5).toISOString()).map(r => [r.k, r.n])) }; }
  function checkBody(it, R) {
    const gb = v => v == null ? '–' : '£' + Number(v).toFixed(2); const amz = 'https://www.amazon.co.uk/dp/' + it.asin;
    const e = { title: '🔎 CHECK · ' + String(it.shop || it.shop_name || hostName(it.url) || 'Shop').slice(0, 40), url: it.url, color: 0xE0A43A,
      description: '**Shop:** ' + String(it.title || '').slice(0, 200) + '\n**Amazon:** [' + String(it.amz_title || it.asin).slice(0, 200) + '](' + amz + ')\n**Held because:** ' + String(it.hold || 'needs a check').slice(0, 300),
      fields: [{ name: '🛒 Buy', value: gb(it.price), inline: true }, { name: '💷 Profit', value: '**' + gb(it.profit) + '**', inline: true }, { name: '📈 ROI', value: (it.roi != null ? it.roi + '%' : '–'), inline: true },
        { name: '🎯 Buy Box', value: gb(it.bb), inline: true }, { name: '🔍 Match', value: (it.match === 'barcode' ? 'Barcode' : it.match === 'photo' ? 'Photo' : 'Name') + (it.conf != null ? ' ' + it.conf + '%' : ''), inline: true }, { name: '🏷 Rank', value: it.rank ? Number(it.rank).toLocaleString('en-GB') : '–', inline: true },
        { name: '🔗 Links', value: '[Shop](' + it.url + ') · [Amazon](' + amz + ') · [SaS](https://sas.selleramp.com/sas/lookup?search_term=' + it.asin + '&sas_cost_price=' + Number(it.price).toFixed(2) + ') · [Keepa](https://keepa.com/#!product/2-' + it.asin + ')', inline: false }],
      footer: { text: 'React ✅ right match → DEAL FOUND · ❌ not for me · 🔀 wrong match' } };
    if (it.image) e.thumbnail = { url: it.image }; if (it.amz_image) e.image = { url: it.amz_image };
    return { username: 'Deal Check', embeds: [e] };
  }
  async function checkEdit(R, it, label) { if (!R.check_hook || !it.check_msg) return; try {
      const body = checkBody(it, R); body.embeds[0].title = label + ' · ' + body.embeds[0].title.replace(/^🔎 CHECK · /, ''); body.embeds[0].color = 0x5C5F66; delete body.embeds[0].footer; delete body.username;
      await fetch(R.check_hook.split('?')[0] + '/messages/' + it.check_msg, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { } }
    async function checkTick(uid, token) {
    const R = rules(uid); if (!R.check_hook) return;
    // 1) your reactions on posts already in the channel
    const rows = db.prepare("SELECT d.*, s.name AS shop FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.user_id=? AND d.check_msg IS NOT NULL AND d.check_done IS NULL AND d.check_at > ? ORDER BY d.check_at DESC LIMIT 30").all(uid, new Date(Date.now() - 4 * 864e5).toISOString());
    for (const it of rows) {
      if (it.status !== 'new' || it.ok_by === 'you' || it.alerted_at) { const lab = it.alerted_at ? '✅ Sent as DEAL FOUND' : it.status === 'wrong' ? '🔀 Wrong match' : '❌ Passed'; db.prepare('UPDATE deal_items SET check_done=? WHERE id=?').run('hub', it.id); await checkEdit(R, it, lab + ' (in the hub)'); continue; } // settled in the hub
      const m = await dget(token, '/channels/' + it.check_ch + '/messages/' + it.check_msg); await new Promise(x => setTimeout(x, 300));
      if (m.status === 404) { db.prepare("UPDATE deal_items SET check_done='deleted' WHERE id=?").run(it.id); continue; } if (!m.ok || !m.j) continue;
      const hit = (m.j.reactions || []).find(x => RX[x.emoji && x.emoji.name] && (x.count > (x.me ? 1 : 0))); if (!hit) continue;
      const v = RX[hit.emoji.name];
      if (v === 'bought') { db.prepare("UPDATE deal_items SET check_done='right' WHERE id=?").run(it.id); approve(uid, it.id); await checkEdit(R, it, '✅ Right match · sent as DEAL FOUND'); }
      else if (v === 'no') { db.prepare("UPDATE deal_items SET check_done='no' WHERE id=?").run(it.id); mark(uid, it.id, 'no', 'checked in Discord'); await checkEdit(R, it, '❌ Not for me'); }
      else { db.prepare("UPDATE deal_items SET check_done='wrong' WHERE id=?").run(it.id); mark(uid, it.id, 'wrong', 'wrong match (Discord)'); await checkEdit(R, it, '🔀 Wrong match'); }
    }
  }
  // a held lead goes to the check channel the moment it's held (up to your daily number)
  async function checkPost(uid, R, it) {
    if (R.check_daily != null && R.check_daily - checkView(uid).today <= 0) return false; // no limit unless you set one
    if (it.profit == null || it.profit < (R.min_profit ?? 1) - 0.004) return false;
    db.prepare('UPDATE deal_items SET check_at=? WHERE id=?').run(now(), it.id); // claimed: never posted twice
    if (!it.shop && it.source_id) it.shop = (db.prepare('SELECT name FROM deal_sources WHERE id=?').get(it.source_id) || {}).name;
    const sent = await discordPost(R.check_hook + (R.check_hook.includes('?') ? '&' : '?') + 'wait=true', checkBody(it, R)); const msg = sent && sent.msg;
    if (msg && msg.id) { db.prepare('UPDATE deal_items SET check_msg=?, check_ch=? WHERE id=?').run(msg.id, msg.channel_id, it.id); react(uid, msg.channel_id, msg.id).catch(() => { }); return true; }
    db.prepare("UPDATE deal_items SET check_done='not posted' WHERE id=?").run(it.id); return false;
  }
  let polling = false;
  async function discordTick() {
    if (polling) return; polling = true;
    try {
      for (const d of db.prepare('SELECT * FROM deal_discord WHERE token IS NOT NULL').all()) {
        if (!SECU.sealed(d.token)) db.prepare('UPDATE deal_discord SET token=? WHERE user_id=?').run(SECU.seal(d.token), d.user_id); d.token = SECU.open(d.token); if (!d.token) continue;
        if (!rules(d.user_id).live) continue;
        for (const c of db.prepare('SELECT * FROM deal_channels WHERE user_id=?').all(d.user_id)) {
          const r = await dget(d.token, '/channels/' + c.channel_id + '/messages?limit=50' + (c.last_id ? '&after=' + c.last_id : ''));
          if (r.status === 429) { await new Promise(x => setTimeout(x, Math.min(10, r.retry || 2) * 1000)); continue; }
          if (!r.ok) { db.prepare('UPDATE deal_channels SET error=?, last_at=? WHERE user_id=? AND channel_id=?').run(r.status === 401 ? 'Bot token no longer valid' : r.status === 403 ? 'Bot lost access to this channel' : 'Discord ' + r.status, now(), d.user_id, c.channel_id); continue; }
          const msgs = (r.j || []).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)); let taken = 0;
          for (const m of msgs) { try { taken += hookIn(d.user_id, { username: (m.author && m.author.username) || 'Discord', content: m.content || '', embeds: m.embeds || [] }); } catch (e) { } }
          db.prepare('UPDATE deal_channels SET last_id=COALESCE(?, last_id), last_at=?, taken=taken+?, error=NULL WHERE user_id=? AND channel_id=?').run(msgs.length ? msgs[msgs.length - 1].id : null, now(), taken, d.user_id, c.channel_id);
          await new Promise(x => setTimeout(x, 400));
        }
        try { await checkTick(d.user_id, d.token); } catch (e) { console.error('deal check', e.message); }
        db.prepare('UPDATE deal_discord SET checked_at=? WHERE user_id=?').run(now(), d.user_id);
      }
    } catch (e) { console.error('deal discord', e.message); } finally { polling = false; }
  }
  const discordView = uid => { const d = db.prepare('SELECT bot_name, checked_at, error FROM deal_discord WHERE user_id=?').get(uid); return { bot: d ? d.bot_name : null, checkedAt: d && d.checked_at, error: d && d.error, channels: db.prepare('SELECT channel_id, name, last_at, taken, error FROM deal_channels WHERE user_id=?').all(uid) }; };
  // items in the 15% band waiting for Amazon's "bought in past month": read by the Amazon watch (one product page each)
  const salesQueue = uid => db.prepare("SELECT DISTINCT asin FROM deal_items d, deal_rules r WHERE d.user_id=? AND r.user_id=d.user_id AND d.asin IS NOT NULL AND d.status='new' AND d.roi >= COALESCE(r.alt_roi,15) - 0.05 AND d.roi < COALESCE(r.min_roi,20) - 0.05 AND d.profit >= COALESCE(r.min_profit,1) - 0.004 AND d.offers IS NOT NULL AND d.offers <= COALESCE(r.alt_sellers,5) AND d.keepa_at IS NULL AND (d.sales_at IS NULL OR d.sales_at < ?) LIMIT 20").all(uid, new Date(Date.now() - 3 * 864e5).toISOString()).map(r => ({ asin: r.asin, domain: 'uk', salesOnly: true })); // only 'bought in past month' is read: no other-sellers hop
  async function salesIn(uid, list) { for (const x of [].concat(list || [])) { if (!x || !x.asin || x.status !== 'ok' || (x.domain && x.domain !== 'uk')) continue;
    const ids = db.prepare("SELECT id FROM deal_items WHERE user_id=? AND asin=? AND status='new'").all(uid, x.asin).map(r => r.id); if (!ids.length) continue;
    for (const id of ids) { db.prepare('UPDATE deal_items SET sales=?, sales_at=? WHERE id=?').run(x.bought ?? 0, now(), id); await maybeAlert(uid, id); } } }
  function webhookSet(uid, u) { rules(uid); u = String(u || '').trim(); if (u && !/^https:\/\/(canary\.|ptb\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/.test(u)) throw new Error('That is not a Discord webhook address'); db.prepare('UPDATE deal_rules SET webhook=? WHERE user_id=?').run(u || null, uid); return true; }
  async function keepaSet(uid, key) { rules(uid); key = String(key || '').trim();
    if (!key) { db.prepare('UPDATE deal_rules SET keepa_key=NULL, keepa_tokens=NULL, keepa_error=NULL WHERE user_id=?').run(uid); return true; }
    const left = await keepaTest(key); db.prepare('UPDATE deal_rules SET keepa_key=?, keepa_tokens=?, keepa_error=NULL WHERE user_id=?').run(key, left, uid); return left; }
  // ---- overnight leads from Claude's nightly web search: likely (65%+) ones go through the same matching, pricing and alerts ----
  function importLeads(uid, leads) {
    const ok = (Array.isArray(leads) ? leads : []).filter(l => l && /^https?:\/\//.test(String(l.url || '')) && l.title && +(l.unit ?? l.price) > 0 && (l.conf == null || +l.conf >= 65)).slice(0, 150);
    if (!ok.length) return 0;
    const embeds = ok.map(l => ({ title: String(l.title).slice(0, 250), url: String(l.url), author: { name: String(l.retailer || '').slice(0, 50) + ' · Overnight' }, fields: [{ name: 'Now', value: '£' + (+(l.unit ?? l.price)).toFixed(2) }] }));
    let n = 0; for (let i = 0; i < embeds.length; i += 25) n += hookIn(uid, { username: 'Overnight leads', embeds: embeds.slice(i, i + 25) });
    return n;
  }
  // ---- overnight leads collected from your private GitHub repo (Claude's nightly search saves leads.json there) ----
  const ghH = token => ({ Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'AccountsHub', 'X-GitHub-Api-Version': '2022-11-28' });
  // the Keepa finder's picks, saved for the overnight search to source across the whole web (needs a token with write access)
  const ukDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()); // YYYY-MM-DD, UK date
  // write one file in the repo (only the file named: leads.json, seen.json, candidates.json and README.md belong to other writers)
  async function ghPut(R, path, body, message) {
    const url = 'https://api.github.com/repos/' + R.gh_repo + '/contents/' + path;
    const cur = await fetch(url, { headers: ghH(R.gh_token) }); const cj = cur.ok ? await cur.json().catch(() => null) : null;
    const r = await fetch(url, { method: 'PUT', headers: { ...ghH(R.gh_token), 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: Buffer.from(body).toString('base64'), ...(cj && cj.sha ? { sha: cj.sha } : {}) }) });
    if (!r.ok) { const j = await r.json().catch(() => null); throw new Error(r.status === 403 || r.status === 404 ? 'GitHub token can\'t write to the repo: it needs Contents read & write' : 'GitHub ' + r.status + (j && j.message ? ': ' + j.message : '')); }
  }
  // owned.json: what you already hold or have coming, per ASIN, so the overnight search can tell a restock from a new lead. Numbers only: no titles, accounts or emails
  function ownedList(uid) {
    const M = new Map(); const add = (a, k, n) => { if (!a || !(n > 0)) return; const o = M.get(a) || { asin: a, in_hand: 0, pending: 0 }; o[k] += n; M.set(a, o); };
    // FBA stock: fulfillable + inbound (working, shipped, receiving). UK is its own pool; the EU marketplaces can report one shared pan-EU pool, so the largest EU figure is used, not the sum
    let inv = []; try { inv = db.prepare('SELECT mkt, asin, SUM(COALESCE(available,0) + COALESCE(inbound,0)) AS n FROM sp_inventory WHERE user_id=? AND asin IS NOT NULL GROUP BY mkt, asin').all(uid); } catch (e) { }
    const eu = new Map(); for (const r of inv) { if (r.mkt === 'uk') add(r.asin, 'in_hand', r.n); else eu.set(r.asin, Math.max(eu.get(r.asin) || 0, r.n)); }
    for (const [a, n] of eu) add(a, 'in_hand', n);
    // Amazon orders on every account that aren't cancelled, returned or delivered yet (orders over 60 days old are left out: those are almost always delivered but never marked)
    let ords = []; try { ords = db.prepare("SELECT items FROM purchases WHERE user_id=? AND COALESCE(cancelled,0)=0 AND COALESCE(returned,0)=0 AND COALESCE(delivered,0)=0 AND COALESCE(order_date, substr(first_seen,1,10)) >= ?").all(uid, new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10)); } catch (e) { }
    for (const o of ords) { let L = []; try { L = JSON.parse(o.items || '[]'); } catch (e) { } for (const i of L) if (i && /^[A-Z0-9]{10}$/.test(String(i.asin || ''))) add(String(i.asin), 'pending', Math.max(1, Math.round(+i.qty || 1))); }
    return [...M.values()].filter(o => o.in_hand + o.pending > 0).sort((a, b) => a.asin < b.asin ? -1 : 1);
  }
  async function ghPutOwned(uid) {
    const R = rules(uid); if (!R.gh_token || !R.gh_repo) return null;
    try { const items = ownedList(uid); const day = ukDay();
      await ghPut(R, 'owned.json', JSON.stringify({ date: day, items }), 'Owned stock ' + day);
      db.prepare('UPDATE deal_rules SET owned_at=?, owned_day=?, owned_n=?, owned_error=NULL WHERE user_id=?').run(now(), day, items.length, uid); return items.length;
    } catch (e) { db.prepare('UPDATE deal_rules SET owned_error=? WHERE user_id=?').run(String(e.message || e).slice(0, 160), uid); return null; }
  }
  async function ghPutCandidates(uid) {
    const R = rules(uid); if (!R.gh_token || !R.gh_repo) return 'no-github';
    const list = db.prepare("SELECT asin, title, ean, bb, fee, max_cost, sales, offers FROM deal_finder_items WHERE user_id=? AND made_at > ? ORDER BY sales DESC").all(uid, new Date(Date.now() - 2 * 864e5).toISOString());
    const body = JSON.stringify({ date: now().slice(0, 10), note: 'Amazon UK best-sellers picked by Keepa. bb = Buy Box, fee = Amazon fees, max_cost = most to pay per unit for your minimum ROI.', items: list }, null, 1);
    await ghPut(R, 'candidates.json', body, 'Keepa candidates ' + now().slice(0, 10));
    await ghPutOwned(uid); // owned.json goes with every candidates.json
    return list.length;
  }
  async function ghGet(repo, token, file) {
    const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + (file || 'leads.json'), { headers: ghH(token) });
    if (r.status === 404) return { missing: true }; const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new Error(r.status === 401 ? 'GitHub didn\'t accept the token' : 'GitHub ' + r.status + (j && j.message ? ': ' + j.message : ''));
    return { sha: j.sha, body: Buffer.from(String(j.content || ''), 'base64').toString('utf8') };
  }
  async function ghSet(uid, b) { rules(uid); const repo = String(b.repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''); const token = String(b.token || '').trim();
    if (!token) { db.prepare('UPDATE deal_rules SET gh_token=NULL, gh_error=NULL WHERE user_id=?').run(uid); return true; }
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Repository should look like your-name/oa-leads');
    await ghGet(repo, token); // throws if the token can't read it (a missing leads.json is fine: the first night makes it)
    db.prepare('UPDATE deal_rules SET gh_repo=?, gh_token=?, gh_error=NULL WHERE user_id=?').run(repo, token, uid); return true; }
  async function ghTick() {
    for (const R of db.prepare('SELECT user_id, gh_repo, gh_token, gh_sha, owned_day FROM deal_rules WHERE gh_token IS NOT NULL AND gh_repo IS NOT NULL').all()) {
      R.gh_token = SECU.open(R.gh_token); if (!R.gh_token) continue;
      if (R.owned_day !== ukDay()) await ghPutOwned(R.user_id); // once a UK day
      try { const g = await ghGet(R.gh_repo, R.gh_token); db.prepare('UPDATE deal_rules SET gh_at=?, gh_error=NULL WHERE user_id=?').run(now(), R.user_id);
        if (!(g.missing || g.sha === R.gh_sha)) { // leads.json changed
        const j = JSON.parse(g.body); const leads = Array.isArray(j) ? j : Array.isArray(j.leads) ? j.leads : [];
        const n = importLeads(R.user_id, leads); db.prepare('UPDATE deal_rules SET gh_sha=?, gh_n=? WHERE user_id=?').run(g.sha, n, R.user_id); }
      } catch (e) { db.prepare('UPDATE deal_rules SET gh_at=?, gh_error=? WHERE user_id=?').run(now(), String(e.message || e).slice(0, 160), R.user_id); }
      // watchlist.json: the shop pages the VA adds to the price monitor (Monitors page). Read only.
      if (onWatchlist) try { const w = await ghGet(R.gh_repo, R.gh_token, 'watchlist.json'); const cur = (db.prepare('SELECT wl_sha FROM deal_rules WHERE user_id=?').get(R.user_id) || {}).wl_sha;
        if (w.missing) onWatchlist(R.user_id, { items: [] }); else if (w.sha !== cur) onWatchlist(R.user_id, JSON.parse(w.body));
        db.prepare('UPDATE deal_rules SET wl_at=?, wl_sha=?, wl_error=NULL WHERE user_id=?').run(now(), w.missing ? null : w.sha, R.user_id);
      } catch (e) { db.prepare('UPDATE deal_rules SET wl_at=?, wl_error=? WHERE user_id=?').run(now(), String(e.message || e).slice(0, 160), R.user_id); }
    }
  }
  // (shop-list searches are kept to the 20 best sellers per run so portal runs stay short; every pick goes to GitHub for the web-wide overnight search)
  // ---- Keepa finder: start from Amazon items that already sell, then look for them in your shops ----
  const FINDER_SHOPS = [['Boots', 'https://www.boots.com/sitesearch?searchTerm={q}'], ['Superdrug', 'https://www.superdrug.com/search?text={q}'], ['LOOKFANTASTIC', 'https://www.lookfantastic.com/elysium.search?search={q}'], ['Argos', 'https://www.argos.co.uk/search/{q}/'], ['The Entertainer', 'https://www.thetoyshop.com/search?text={q}'], ['Smyths', 'https://www.smythstoys.com/uk/en-gb/search?text={q}'], ['Pets at Home', 'https://www.petsathome.com/search?q={q}']];
  const FINDER_CATS = [['117332031', 'Beauty'], ['65801031', 'Health & Personal Care'], ['468292', 'Toys & Games'], ['340840031', 'Pet Supplies'], ['59624031', 'Baby'], ['340834031', 'Grocery'], ['3147411', 'Home & Kitchen']];
  function finder(uid) { let f = db.prepare('SELECT * FROM deal_finder WHERE user_id=?').get(uid);
    if (!f) { db.prepare("INSERT INTO deal_finder(user_id, cats) VALUES(?, ?)").run(uid, JSON.stringify(['117332031', '65801031', '468292', '340840031'])); for (const [n, u] of FINDER_SHOPS) db.prepare('INSERT OR IGNORE INTO deal_finder_shops(user_id,name,tpl) VALUES(?,?,?)').run(uid, n, u); f = db.prepare('SELECT * FROM deal_finder WHERE user_id=?').get(uid); }
    return f; }
  function finderView(uid) { const f = finder(uid);
    const q = db.prepare("SELECT COUNT(*) AS n, SUM(last_at IS NULL AND enabled=1) AS waiting FROM deal_sources WHERE user_id=? AND finder_id IS NOT NULL").get(uid);
    return { ...f, cats: JSON.parse(f.cats || '[]'), allCats: FINDER_CATS, shops: db.prepare('SELECT id, name, tpl, enabled FROM deal_finder_shops WHERE user_id=? ORDER BY id').all(uid), searches: q.n || 0, waiting: q.waiting || 0,
      products: (db.prepare('SELECT COUNT(*) AS n FROM deal_finder_items WHERE user_id=?').get(uid) || {}).n || 0 }; }
  function finderSet(uid, b) { finder(uid); const n = (v, lo, hi) => v === '' || v == null ? null : (isFinite(+v) && +v >= lo && +v <= hi ? +v : undefined);
    const set = (col, v) => { if (v !== undefined) db.prepare('UPDATE deal_finder SET ' + col + '=? WHERE user_id=?').run(v, uid); };
    if (b.enabled != null) set('enabled', b.enabled ? 1 : 0);
    for (const [k, col, hi] of [['minSales', 'min_sales', 1e6], ['maxSellers', 'max_sellers', 500], ['minBb', 'min_bb', 5000], ['maxBb', 'max_bb', 5000], ['minDrops', 'min_drops', 5000]]) if (k in b) set(col, n(b[k], 0, hi));
    const pr = n(b.perRun, 5, 100); if (pr) set('per_run', Math.round(pr)); const eh = n(b.everyH, 6, 168); if (eh) set('every_h', Math.round(eh));
    if (Array.isArray(b.cats)) set('cats', JSON.stringify(b.cats.filter(c => FINDER_CATS.some(x => x[0] === String(c))).map(String)));
    if (b.shop && b.shop.id) { const sid = Math.trunc(+b.shop.id); if (b.shop.remove) db.prepare('DELETE FROM deal_finder_shops WHERE id=? AND user_id=?').run(sid, uid); else if (b.shop.enabled != null) db.prepare('UPDATE deal_finder_shops SET enabled=? WHERE id=? AND user_id=?').run(b.shop.enabled ? 1 : 0, sid, uid); }
    if (b.shop && !b.shop.id) { const tpl = String(b.shop.tpl || '').trim(); if (!/^https:\/\/[^\s]+\{q\}/.test(tpl)) throw new Error('The search address must start with https:// and contain {q} where the search words go');
      db.prepare('INSERT OR IGNORE INTO deal_finder_shops(user_id,name,tpl) VALUES(?,?,?)').run(uid, String(b.shop.name || host(tpl)).slice(0, 40), tpl.slice(0, 400)); }
    return true; }
  const searchWords = t => { const T = String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[,|–-].*$/, m => m.length > 40 ? '' : m); return norm(T).split(' ').filter(w => w.length > 1).slice(0, 8).join(' '); };
  let finderBusy = false;
  const st0Offers = p => { const c = p.stats && p.stats.current; return c && c[11] >= 0 ? c[11] : null; }; // Keepa: count of new offers
  async function finderRun(uid, force) {
    const f = finder(uid); const R = rules(uid);
    if (!force && (!f.enabled || (f.last_at && Date.now() - Date.parse(f.last_at) < (f.every_h || 24) * 3600e3))) return null;
    if (!R.keepa_key) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Connect Keepa first (Connections)', uid); return null; }
    const shops = db.prepare('SELECT * FROM deal_finder_shops WHERE user_id=? AND enabled=1').all(uid); if (!shops.length) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Tick at least one shop to search', uid); return null; }
    // don't spend Keepa tokens while the last batch is still waiting to be searched in the shops, or while tokens are low (deal checks need them too)
    const waiting = (db.prepare("SELECT COUNT(*) n FROM deal_sources WHERE user_id=? AND enabled=1 AND finder_id IS NOT NULL AND last_at IS NULL").get(uid) || {}).n || 0;
    if (waiting > 150) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Waiting: ' + waiting + ' shop searches from earlier runs still to do, so no new Keepa products yet (saves tokens). It carries on by itself once the portal runs catch up.', uid); return null; }
    const need = 10 + 3 * (f.per_run || 25) + 60; /* a run, plus 60 kept back for checking deals that come in meanwhile */
    const dueChecks = (db.prepare("SELECT COUNT(*) n FROM deal_items WHERE user_id=? AND status='new' AND asin IS NOT NULL AND profit >= ? AND roi >= ? AND drops30 IS NULL AND drops90 IS NULL AND alerted_at IS NULL AND seen_at >= ? AND (keepa_at IS NULL OR keepa_at < ?)").get(uid, (R.min_profit ?? 1) - 0.004, (R.min_roi ?? 20) - 0.05, new Date(Date.now() - 3 * 864e5).toISOString(), new Date(Date.now() - 6 * 3600e3).toISOString()) || {}).n || 0;
    if (dueChecks > 0) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Waiting: ' + dueChecks + ' profitable deal' + (dueChecks === 1 ? '' : 's') + ' still need a Keepa check first (deals come before new finder products)', uid); return null; }
    if (R.keepa_tokens != null && R.keepa_tokens < need && !(R.keepa_refill_at && Date.now() > Date.parse(R.keepa_refill_at))) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Waiting for Keepa tokens (' + R.keepa_tokens + ' left, a run needs about ' + need + '): it runs by itself when they refill', uid); return null; }
    if (finderBusy) return null; finderBusy = true;
    try {
      const sel = { perPage: Math.max(50, f.per_run * 3), page: 0, sort: [['current_SALES', 'asc']], singleVariation: true, isAdultProduct: false };
      const cats = JSON.parse(f.cats || '[]'); const tm = T.model(uid); const liked = tm ? tm.likes.brands.map(b => b.v) : [];
      const turn = liked.length >= 3 && !f.taste_turn; db.prepare('UPDATE deal_finder SET taste_turn=? WHERE user_id=?').run(turn ? 1 : 0, uid);
      if (turn) sel.brand = liked; /* every other run: the brands you actually buy, any category */ else if (cats.length) sel.rootCategory = cats.map(Number);
      if (f.min_sales) sel.monthlySold_gte = f.min_sales; if (f.max_sellers != null) sel.current_COUNT_NEW_lte = f.max_sellers;
      if (f.min_bb) sel.current_BUY_BOX_SHIPPING_gte = Math.round(f.min_bb * 100); if (f.max_bb) sel.current_BUY_BOX_SHIPPING_lte = Math.round(f.max_bb * 100);
      if (f.min_drops) sel.salesRankDrops30_gte = f.min_drops;
      const r = await fetch('https://api.keepa.com/query?key=' + encodeURIComponent(R.keepa_key) + '&domain=2&selection=' + encodeURIComponent(JSON.stringify(sel)));
      const j = await r.json().catch(() => null); if (j && j.tokensLeft != null) db.prepare('UPDATE deal_rules SET keepa_tokens=? WHERE user_id=?').run(j.tokensLeft, uid);
      if (r.status === 429 || (j && j.tokensLeft != null && j.tokensLeft < 0)) { const mins = j && j.refillIn ? Math.max(1, Math.ceil(j.refillIn / 60000)) : null; db.prepare('UPDATE deal_rules SET keepa_tokens=?, keepa_refill_at=? WHERE user_id=?').run(j && j.tokensLeft != null ? j.tokensLeft : 0, new Date(Date.now() + (j && j.refillIn ? j.refillIn : 5 * 60e3)).toISOString(), uid);
        db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run('Out of Keepa tokens' + (mins ? ' (more in ~' + mins + ' min)' : '') + ': it runs by itself once they refill', uid); return null; }
      if (!r.ok || !j || !Array.isArray(j.asinList)) throw new Error('Keepa finder: ' + ((j && j.error && j.error.message) || r.status));
      db.prepare('UPDATE deal_finder SET last_at=?, last_error=NULL WHERE user_id=?').run(now(), uid); /* a run only counts once Keepa answered */
      const fresh = j.asinList.filter(a => !db.prepare("SELECT 1 FROM deal_finder_items WHERE user_id=? AND asin=? AND made_at > ?").get(uid, a, new Date(Date.now() - 14 * 864e5).toISOString())).slice(0, f.per_run);
      let made = 0;
      if (fresh.length) {
        const pr = await fetch('https://api.keepa.com/product?key=' + encodeURIComponent(R.keepa_key) + '&domain=2&asin=' + fresh.join(',') + '&stats=1&buybox=1&history=0');
        const pj = await pr.json().catch(() => null); if (pj && pj.tokensLeft != null) db.prepare('UPDATE deal_rules SET keepa_tokens=? WHERE user_id=?').run(pj.tokensLeft, uid);
        if (pr.status === 429) { db.prepare('UPDATE deal_rules SET keepa_refill_at=? WHERE user_id=?').run(new Date(Date.now() + (pj && pj.refillIn ? pj.refillIn : 5 * 60e3)).toISOString(), uid); throw new Error('Out of Keepa tokens part-way: the rest carries on once they refill'); }
        if (!pr.ok || !pj || !pj.products) throw new Error('Keepa products: ' + ((pj && pj.error && pj.error.message) || pr.status));
        const S = sp(); const roi = (R.min_roi ?? 20) / 100;
        for (const p of pj.products) {
          if (apparel((p.categoryTree || []).map(c => c && c.name).join(' '), p.title)) continue; // no clothing or footwear
          { const dims = [p.packageLength, p.packageWidth, p.packageHeight].filter(x => x > 0); if (unfit((p.categoryTree || []).map(c => c && c.name).join(' '), p.title, { pkgKg: p.packageWeight > 0 ? p.packageWeight / 1000 : null, pkgCm: dims.length ? Math.max(...dims) / 10 : null })) continue; if (privateLabel(uid, p.brand, st0Offers(p)) || blockedBy(uid, p.title, p.brand)) continue; }
          const st = p.stats || {}; const bbRaw = st.buyBoxPrice > 0 ? st.buyBoxPrice : (st.current && st.current[18] > 0 ? st.current[18] : null); const bb = bbRaw ? bbRaw / 100 : null; if (!bb || !p.title) continue;
          let fee = null; try { const fr = await feesV(uid, [{ asin: p.asin, price: bb }]); fee = fr[p.asin] ?? null; } catch (e) { }
          const maxCost = fee != null ? r2(maxBuyOf(vatReg(uid), bb, fee, roi)) : null; if (maxCost != null && maxCost <= 0.5) continue;
          db.prepare('INSERT INTO deal_finder_items(user_id,asin,title,ean,bb,fee,max_cost,sales,offers,made_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,asin) DO UPDATE SET title=excluded.title, bb=excluded.bb, fee=excluded.fee, max_cost=excluded.max_cost, made_at=excluded.made_at')
            .run(uid, p.asin, String(p.title).slice(0, 300), (p.eanList || [])[0] || null, bb, fee, maxCost, p.monthlySold > 0 ? p.monthlySold : null, st.current && st.current[11] >= 0 ? st.current[11] : null, now());
          const F = db.prepare('SELECT id FROM deal_finder_items WHERE user_id=? AND asin=?').get(uid, p.asin); const q = encodeURIComponent(searchWords((p.brand && !norm(p.title).startsWith(norm(p.brand)) ? p.brand + ' ' : '') + p.title));
          if (made < 20) for (const sh of shops) db.prepare('INSERT OR IGNORE INTO deal_sources(user_id,name,url,added_at,finder_id,read_max) VALUES(?,?,?,?,?,2)').run(uid, 'Finder · ' + sh.name + ' · ' + String(p.title).slice(0, 40), sh.tpl.replace('{q}', q), now(), F.id);
          made++;
        }
      }
      // tidy: finished searches that found nothing, after 3 days
      db.prepare("DELETE FROM deal_sources WHERE user_id=? AND finder_id IS NOT NULL AND enabled=0 AND last_at < ? AND id NOT IN (SELECT DISTINCT source_id FROM deal_items WHERE source_id IS NOT NULL)").run(uid, new Date(Date.now() - 3 * 864e5).toISOString());
      db.prepare('UPDATE deal_finder SET last_n=? WHERE user_id=?').run(made, uid);
      try { await ghPutCandidates(uid); } catch (e) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run(String(e.message || e).slice(0, 200), uid); }
      return made;
    } catch (e) { db.prepare('UPDATE deal_finder SET last_error=? WHERE user_id=?').run(String(e.message || e).slice(0, 200), uid); return null; }
    finally { finderBusy = false; }
  }
  async function finderTick() { for (const r of db.prepare('SELECT user_id FROM deal_finder WHERE enabled=1').all()) await finderRun(r.user_id, false); }

  // ---- Seller storefronts (SourceMogul): other OA sellers' custom SKUs → store, cost, qty → that store searched for the product ----
  db.exec(`CREATE TABLE IF NOT EXISTS sf_sellers(user_id INTEGER NOT NULL, seller_id TEXT NOT NULL, name TEXT, enabled INTEGER DEFAULT 1, last_at TEXT, last_status TEXT, last_message TEXT, rows INTEGER, decoded INTEGER, looks INTEGER DEFAULT 0, added_at TEXT, PRIMARY KEY(user_id, seller_id));
CREATE TABLE IF NOT EXISTS sf_items(user_id INTEGER NOT NULL, seller_id TEXT NOT NULL, asin TEXT NOT NULL, sku TEXT NOT NULL, title TEXT, price REAL, code TEXT, cost REAL, target REAL, qty INTEGER, first_at TEXT, last_at TEXT, lead_at TEXT, lead_note TEXT, PRIMARY KEY(user_id, seller_id, asin, sku));
CREATE TABLE IF NOT EXISTS sf_codes(user_id INTEGER NOT NULL, seller_id TEXT NOT NULL, code TEXT NOT NULL, shop TEXT NOT NULL, hits INTEGER DEFAULT 0, PRIMARY KEY(user_id, seller_id, code, shop));`);
  for (const q of ['ALTER TABLE sf_sellers ADD COLUMN source TEXT', 'ALTER TABLE sf_sellers ADD COLUMN on_winners INTEGER', 'CREATE TABLE IF NOT EXISTS sf_disc(user_id INTEGER PRIMARY KEY, at TEXT, winners INTEGER, added INTEGER, note TEXT)', 'ALTER TABLE deal_sources ADD COLUMN sf_seller TEXT', 'ALTER TABLE deal_sources ADD COLUMN sf_code TEXT', 'ALTER TABLE deal_sources ADD COLUMN sf_note TEXT', 'ALTER TABLE deal_sources ADD COLUMN sf_cost REAL', 'ALTER TABLE deal_items ADD COLUMN sf_learned INTEGER']) { try { db.exec(q); } catch (e) { } }
  const SF_SEED = [['OARA Distribution', 'A1LCV5GDHOYN88'], ['Sharp Branding', 'ACTW0RXR04RUQ'], ['DG DISTRIBUTION UK', 'A37BJJNFPBLE9H'], ['Financiary', 'A2BCR5LY2XPZBG'], ['Novah Sells Wholesale', 'A280CP9VROT71D'], ["Milo's Plaza", 'A25XQZIM3HG1TG'], ['Hampton Trading LTD', 'A1ZY0CZDC2R0R5'], ['ExpressDispatchCo (VAT Reg)', 'A3H1MTVBM3ITQC'], ['GNS-LTD', 'AE5WVCG5TJ4SS'], ['EASYRETAIL LTD', 'A3VBCMOCAY90XW'], ['ERSH LTD (VAT Registered)', 'A251IOY95XC9K2'], ['ThinkingEssentials', 'A3JHNV1HDRYPOL'], ['GJ RETAIL LTD', 'A38ND8DXYENURT'], ['SEC Wholesale (VAT Registered)', 'ADGSUYV3ZT3OF'], ['BANANA SUPPLIES', 'A1QXRIVF86DIQX'], ['PRB Ltd (VAT Reg)', 'A16E9EEXA6BX0M'], ['CS DISTRIBUTION (VAT REG)', 'A2X75KAFKSIRA'], ['Somerset Supply', 'AAH46IDCJRCK'], ['Ruggesis', 'A17JN8J4M8PH0Y'], ['SFBT LTD (VAT Reg)', 'A1IUYO4R0VFRP1'], ['CPRW Sales', 'A2LQLQF8NR12R3'], ['DCN Selling Limited', 'A841SGQ47P65'], ['M A Holt Retail', 'A2FML7AP2RA7NF'], ['Krispy Kiosk (VAT Invoice Provided)', 'A8RVN78AV55UQ'], ['GAM Solutions', 'ADPTGYORUPY6L'], ['JPC Retail Limited', 'A1G3S4ES45ATL0'], ['Seller Soph (VAT Registered)', 'A1JPABMOSNTW70'], ['Fokybay', 'A3PKHEZF9EV5HO'], ['JSGN LTD', 'A2XDMI5CN9AOPB'], ['Salahway', 'A3VZBF976O8DK2'], ['JCC Trade', 'AEMTJYC092XFK'], ['HOT UK DISCOUNTS', 'A24N2SKC5Q35I7'], ['Prestige Products Trading', 'A1MKXB4AVK5YUW'], ['Artikl', 'A1X557FAI02MTE'], ['Swordsearcher', 'A3PK3N69OQCMFF'], ['GAYAMZ2', 'A2CFF9UIHYFW0D'], ['Dhrun Limited', 'A1488U8Z3EJ6AX'], ['A13 Tradings', 'AZWHBCMONO9JB'], ['Bonkers Bargains Ltd', 'AX6OYJT5JILGI'], ['Prabby Sales', 'A1OQHHTSLNSOLC'], ['Clocked In', 'A2HIGR5JQGLZMM'], ['Perrie Products', 'A2376BBTRV1D6E'], ['DMAB LTD (VAT Registered)', 'A2PHK483YW3B2S']];
  try { if (!db.prepare("SELECT 1 FROM deal_meta WHERE k='sf_seed_v1'").get()) { db.exec("INSERT INTO deal_meta VALUES('sf_seed_v1')");
    const admin = db.prepare('SELECT id FROM users WHERE is_admin=1 ORDER BY id LIMIT 1').get();
    if (admin) for (const [n, id] of SF_SEED) db.prepare('INSERT OR IGNORE INTO sf_sellers(user_id,seller_id,name,added_at) VALUES(?,?,?,?)').run(admin.id, id, n, now()); } } catch (e) { }
  // store codes that are the same everywhere; short codes (BD, STCS…) are learnt per seller from where the product turns up at their price
  const SF_SHOPS = [[/^(BOOTS?|BOOTSUK)$/, 'Boots'], [/^SUPERDRUG$/, 'Superdrug'], [/^ARGOS$/, 'Argos'], [/^(LOOKFANTASTIC|LOOK ?FANTASTIC)$/, 'LOOKFANTASTIC'], [/^(THE ?)?ENTERTAINER$/, 'The Entertainer'], [/^SMYTHS?$/, 'Smyths'],
    [/^PETS ?AT ?HOME$/, 'Pets at Home'], [/^COSTCO$/, 'Costco'], [/^CURRYS$/, 'Currys'], [/^HOUSE ?(OF ?)?FRASER$/, 'House of Fraser'], [/^(M&S|MARKS ?(AND|&) ?SPENCER)$/, 'M&S'], [/^TESCO$/, 'Tesco'], [/^ASDA$/, 'Asda'],
    [/^SAINSBURY'?S?$/, "Sainsbury's"], [/^(B&M|BANDM)$/, 'B&M'], [/^HOME ?BARGAINS$/, 'Home Bargains'], [/^(HOLLAND ?(&|AND)? ?BARRETT)$/, 'Holland & Barrett'], [/^LAPTOPS ?DIRECT$/, 'Laptops Direct'], [/^VERY$/, 'Very'],
    [/^JOHN ?LEWIS$/, 'John Lewis'], [/^SELFRIDGES$/, 'Selfridges'], [/^(THE ?)?RANGE$/, 'The Range'], [/^WILKO$/, 'Wilko'], [/^SAVERS$/, 'Savers'], [/^NOTINO$/, 'Notino'], [/^FRAGRANCE ?DIRECT$/, 'Fragrance Direct'], [/^SHARKCLEAN$/, 'Shark'], [/^DUNELM$/, 'Dunelm']];
  const SF_A2A = /^(A2A\w*|AMAZON|AMZ|AMZN|AMAZONUK|AZ)$/, SF_WHOLESALE = /WHOLESALE|DISTRIB|^UNIWS$|^ZAPPIES|^MAINLINE$|\bLTD$|TRADE/;
  const SF_JUNK = /^(SKU\d*|NEW|USED|LIKENEW|GOOD|VERYGOOD|FBA|FBM|OA|RA|ITEM|LISTING|COPY|V\d+|HY\d)$/i;
  function sfDecode(sku, asin) { // "BOOTS_28.07_77.95_10_9491" → Boots, cost 28.07, target 77.95, qty 10 · "B07RY2VG7Q-7.42" → cost 7.42
    let s = String(sku || '').trim().replace(/^amzn\.gr\./i, '').replace(/-[A-Za-z0-9]{5,7}-[A-Z]{2}$/, '');
    if (!s || /^RETURN/i.test(s)) return { kind: 'skip' };
    const toks = s.split(/[_\-|\/\s]+/).filter(Boolean); const words = [], nums = []; let seenNum = false;
    for (const t of toks) {
      if (/^B0[A-Z0-9]{8}$/i.test(t) || (asin && t.toUpperCase() === asin)) continue;
      if (!seenNum && !words.length && /^0\d$/.test(t)) { words.push('O' + t.slice(1)); continue; } // "02_…" is the O2 shop, not a price
      if (/^\d+(\.\d{1,2})?$/.test(t)) { if (/^20[2-3]\d$/.test(t) || /^\d{5,}$/.test(t)) continue; nums.push(+t); seenNum = true; continue; }
      if (!seenNum && /^[A-Za-z][A-Za-z0-9&'.]*$/.test(t) && !SF_JUNK.test(t)) words.push(t.toUpperCase());
    }
    let code = words.join(' ').replace(/\.$/, '') || null; if (code && (code.length > 24 || /[A-Z]\d|\d[A-Z]/.test(code.replace(/^A2A\w*$|^O2$/, '')) && !/^A2A/.test(code))) code = null; /* random strings aren't store codes */ const cost = nums.length ? nums[0] : null;
    const target = nums.length > 1 && nums[1] > (cost || 0) ? nums[1] : null; const q = nums.length > 2 && Number.isInteger(nums[2]) && nums[2] > 0 && nums[2] < 100000 ? nums[2] : null;
    if (!code && cost == null) return { kind: 'skip' };
    let kind = 'unknown', shop = null;
    if (code) { const hit = SF_SHOPS.find(([re]) => re.test(code)); if (hit) { kind = 'shop'; shop = hit[1]; } else if (SF_A2A.test(code)) kind = 'a2a'; else if (SF_WHOLESALE.test(code)) kind = 'wholesale'; }
    return { kind, code, shop, cost, target, qty: q };
  }
  function sfDue(uid) { // sellers to look up on this portal run: not looked at for a day, a few per run (SourceMogul limits fast lookups)
    const day = new Date(Date.now() - 22 * 3600e3).toISOString(), cool = new Date(Date.now() - 45 * 60e3).toISOString();
    if (db.prepare("SELECT 1 FROM sf_sellers WHERE user_id=? AND last_status IN ('too_many','signed_out') AND last_at > ?").get(uid, cool)) return []; // told to slow down, or signed out: wait
    return db.prepare('SELECT seller_id AS sellerId, name FROM sf_sellers WHERE user_id=? AND enabled=1 AND (last_at IS NULL OR last_at < ?) ORDER BY COALESCE(last_at, \'\'), COALESCE(on_winners, 0) DESC LIMIT 6').all(uid, day);
  }
  async function storefront(uid, b) { // HubAIO read one seller's storefront on SourceMogul
    const sid = String(b.sellerId || '').trim().toUpperCase(); const sel = db.prepare('SELECT * FROM sf_sellers WHERE user_id=? AND seller_id=?').get(uid, sid); if (!sel) return { ok: false };
    const t = now(); const st = ['ok', 'too_many', 'signed_out', 'error', 'empty'].includes(b.status) ? b.status : 'error';
    if (st !== 'ok') { db.prepare('UPDATE sf_sellers SET last_at=?, last_status=?, last_message=? WHERE user_id=? AND seller_id=?').run(st === 'too_many' || st === 'signed_out' ? t : (sel.last_at || null), st, String(b.message || '').slice(0, 200), uid, sid); return { ok: true }; }
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 3000); let dec = 0, fresh = 0;
    const first = !sel.looks;
    for (const r of rows) {
      const asin = String(r.asin || '').trim().toUpperCase(); const sku = String(r.sku || '').trim().slice(0, 120); if (!/^[A-Z0-9]{10}$/.test(asin) || !sku) continue;
      const d = sfDecode(sku, asin); if (d.kind !== 'skip' && d.code) dec++;
      const price = r.price == null ? null : (typeof r.price === 'number' ? r.price : parseFloat(String(r.price).replace(/[^0-9.]/g, '')) || null);
      const ex = db.prepare('SELECT 1 FROM sf_items WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').get(uid, sid, asin, sku);
      if (ex) db.prepare('UPDATE sf_items SET price=?, title=COALESCE(?, title), last_at=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(price, r.title ? String(r.title).slice(0, 300) : null, t, uid, sid, asin, sku);
      else { fresh++; db.prepare('INSERT INTO sf_items(user_id,seller_id,asin,sku,title,price,code,cost,target,qty,first_at,last_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(uid, sid, asin, sku, r.title ? String(r.title).slice(0, 300) : null, price, d.kind === 'skip' ? null : d.code, d.kind === 'skip' ? null : d.cost, d.kind === 'skip' ? null : d.target, d.kind === 'skip' ? null : d.qty, t, t); }
    }
    const looks = (sel.looks || 0) + 1; const pct = rows.length ? dec / rows.length : 0;
    // a storefront whose SKUs don't say where things were bought is no use: switched off by itself after two looks
    const off = looks >= 2 && rows.length >= 20 && pct < 0.1;
    db.prepare('UPDATE sf_sellers SET name=COALESCE(?, name), last_at=?, last_status=?, last_message=?, rows=?, decoded=?, looks=?, enabled=? WHERE user_id=? AND seller_id=?').run(b.name ? String(b.name).slice(0, 120) : null, t, rows.length ? 'ok' : 'empty',
      (fresh ? fresh + ' new' : 'no new items') + (first ? ' (first look)' : '') + (off ? ' · switched off: its SKUs don\'t name a store' : ''), rows.length, dec, looks, off ? 0 : sel.enabled, uid, sid);
    await sfLeads(uid).catch(e => console.error('storefront leads', e.message));
    return { ok: true, fresh };
  }
  // turn decoded SKUs into shop searches: the seller's store if known, otherwise every shop you search (and the store is learnt from where it turns up)
  async function sfLeads(uid) {
    const R = rules(uid); const roi = (R.min_roi ?? 20) / 100; const S = sp(); finder(uid);
    const shops = db.prepare('SELECT * FROM deal_finder_shops WHERE user_id=? AND enabled=1').all(uid); if (!shops.length) return 0;
    const byName = n => shops.find(x => norm(x.name) === norm(n));
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    const made0 = (db.prepare("SELECT COUNT(*) n FROM sf_items WHERE user_id=? AND lead_at >= ?").get(uid, today.toISOString()) || {}).n || 0;
    let budget = Math.max(0, 60 - made0); if (!budget) return 0; // at most 60 new leads a day: the Discount profile reads them a batch per run
    // newest first, the ones they bought most of first; their price must leave room over what they paid
    const W = new Set(winners(uid, 100));
    const cand = db.prepare("SELECT * FROM sf_items WHERE user_id=? AND lead_at IS NULL AND cost IS NOT NULL AND cost > 0.3 AND price IS NOT NULL AND price >= cost * 1.3 ORDER BY first_at DESC, COALESCE(qty,0) DESC LIMIT 600").all(uid).sort((a, b) => (W.has(b.asin) ? 1 : 0) - (W.has(a.asin) ? 1 : 0)); // your proven products first
    let made = 0;
    for (const it of cand) {
      if (budget <= 0) break;
      const d = sfDecode(it.sku, it.asin); if (d.kind === 'skip') { db.prepare('UPDATE sf_items SET lead_at=?, lead_note=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(now(), 'skipped', uid, it.seller_id, it.asin, it.sku); continue; }
      const sel = db.prepare('SELECT name FROM sf_sellers WHERE user_id=? AND seller_id=?').get(uid, it.seller_id) || {};
      let targets = [], note;
      if (d.kind === 'a2a' || d.kind === 'wholesale') { note = d.kind === 'a2a' ? 'Amazon-to-Amazon (' + d.code + ')' : 'Wholesale / trade (' + d.code + ')'; }
      else {
        let shopName = d.shop; if (!shopName && d.code) { const lc = db.prepare('SELECT shop FROM sf_codes WHERE user_id=? AND seller_id=? AND code=? AND hits >= 2 ORDER BY hits DESC LIMIT 1').get(uid, it.seller_id, d.code); if (lc) shopName = lc.shop; }
        if (shopName) { const sh = byName(shopName); if (sh) targets = [sh]; else note = shopName + ' (not one of your shops)'; }
        else targets = shops; // unknown store: look everywhere, and learn it
      }
      if (!targets.length) { db.prepare('UPDATE sf_items SET lead_at=?, lead_note=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(now(), note || 'no shop', uid, it.seller_id, it.asin, it.sku); continue; }
      if (apparel(null, it.title)) { db.prepare('UPDATE sf_items SET lead_at=?, lead_note=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(now(), 'clothing', uid, it.seller_id, it.asin, it.sku); continue; }
      let fee = null; try { const fr = await feesV(uid, [{ asin: it.asin, price: it.price }]); fee = fr[it.asin] ?? null; } catch (e) { }
      const maxCost = fee != null ? r2(maxBuyOf(vatReg(uid), it.price, fee, roi)) : r2(it.cost * 1.15);
      if (maxCost != null && maxCost <= 0.5) { db.prepare('UPDATE sf_items SET lead_at=?, lead_note=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(now(), 'no margin at today\'s price', uid, it.seller_id, it.asin, it.sku); continue; }
      db.prepare('INSERT INTO deal_finder_items(user_id,asin,title,ean,bb,fee,max_cost,sales,offers,made_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,asin) DO UPDATE SET title=COALESCE(excluded.title,title), bb=excluded.bb, fee=COALESCE(excluded.fee,fee), max_cost=excluded.max_cost, made_at=excluded.made_at')
        .run(uid, it.asin, String(it.title || it.asin).slice(0, 300), null, it.price, fee, Math.max(maxCost || 0, r2(it.cost * 1.1)), null, null, now());
      const F = db.prepare('SELECT id FROM deal_finder_items WHERE user_id=? AND asin=?').get(uid, it.asin); const q = encodeURIComponent(searchWords(it.title || ''));
      if (!q) continue;
      const sfNote = (sel.name || it.seller_id) + ' paid £' + it.cost.toFixed(2) + (d.code ? ' at ' + (d.shop || d.code) : '') + (it.qty ? ' · ' + it.qty + ' units' : '');
      for (const sh of targets) db.prepare('INSERT OR IGNORE INTO deal_sources(user_id,name,url,added_at,finder_id,read_max,sf_seller,sf_code,sf_note,sf_cost) VALUES(?,?,?,?,?,2,?,?,?,?)')
        .run(uid, 'Storefront · ' + sh.name + ' · ' + String(it.title || '').slice(0, 40), sh.tpl.replace('{q}', q), now(), F.id, it.seller_id, d.code, sfNote, it.cost);
      db.prepare('UPDATE sf_items SET lead_at=?, lead_note=? WHERE user_id=? AND seller_id=? AND asin=? AND sku=?').run(now(), targets.length === 1 ? 'searching ' + targets[0].name : 'searching all shops (store code ' + (d.code || 'none') + ')', uid, it.seller_id, it.asin, it.sku);
      budget--; made++;
    }
    return made;
  }
  // your winners: the ASINs that sell best for you (Amazon's last-30-day units), then the ones you keep re-buying
  function winners(uid, n = 100) {
    const out = new Map();
    try { for (const r of db.prepare('SELECT asin, SUM(units30) u FROM sp_sales WHERE user_id=? GROUP BY asin HAVING u >= 3 ORDER BY u DESC LIMIT ?').all(uid, n)) out.set(r.asin, r.u); } catch (e) { }
    if (out.size < n) try { const rep = {}; for (const p of db.prepare("SELECT items, order_date AS date FROM purchases WHERE user_id=? AND cancelled=0 AND order_date >= ?").all(uid, new Date(Date.now() - 180 * 864e5).toISOString())) for (const i of JSON.parse(p.items || '[]')) if (i.asin) (rep[i.asin] = rep[i.asin] || new Set()).add(String(p.date).slice(0, 10));
      for (const [a, d] of Object.entries(rep).filter(([, d]) => d.size >= 3).sort((x, y) => y[1].size - x[1].size)) { if (out.size >= n) break; if (!out.has(a)) out.set(a, 0); } } catch (e) { }
    return [...out.keys()];
  }
  // once a week: who else sells your winners → their seller IDs join the storefront lookups (the ones whose SKUs name no store switch themselves off)
  async function sfDiscover(uid) {
    const S = sp(); if (!S || !S.offerSellers) return null; const c = (() => { try { return db.prepare('SELECT seller_id FROM sp_creds WHERE user_id=?').get(uid); } catch (e) { return null; } })(); if (!c) return null;
    const W = winners(uid, 100); if (!W.length) { db.prepare('INSERT OR REPLACE INTO sf_disc(user_id,at,winners,added,note) VALUES(?,?,?,?,?)').run(uid, now(), 0, 0, 'No sales data yet'); return null; }
    const seen = new Map(); let err = null;
    for (const a of W) { try { for (const o of await S.offerSellers(uid, a)) seen.set(o.sellerId, (seen.get(o.sellerId) || 0) + 1); } catch (e) { err = e.message; if (/role/.test(err)) break; } await new Promise(r => setTimeout(r, 2200)); } // Amazon allows about one offers call every 2 seconds
    const mine = String(c.seller_id || '').toUpperCase(); const AMAZON = new Set(['A3P5ROKL5A1OLE', 'A1F83G8C2ARO7P']);
    const cap = Math.max(0, 200 - ((db.prepare("SELECT COUNT(*) n FROM sf_sellers WHERE user_id=? AND source='winners'").get(uid) || {}).n || 0)); let added = 0;
    for (const [sid, n] of [...seen.entries()].sort((a, b) => b[1] - a[1])) {
      if (sid.toUpperCase() === mine || AMAZON.has(sid)) continue;
      const ex = db.prepare('SELECT 1 FROM sf_sellers WHERE user_id=? AND seller_id=?').get(uid, sid);
      if (ex) { db.prepare('UPDATE sf_sellers SET on_winners=? WHERE user_id=? AND seller_id=?').run(n, uid, sid); continue; }
      if (added >= cap) continue;
      db.prepare("INSERT INTO sf_sellers(user_id,seller_id,name,added_at,source,on_winners) VALUES(?,?,?,?,'winners',?)").run(uid, sid, null, now(), n); added++;
    }
    db.prepare('INSERT OR REPLACE INTO sf_disc(user_id,at,winners,added,note) VALUES(?,?,?,?,?)').run(uid, now(), W.length, added, err ? String(err).slice(0, 150) : null);
    return { winners: W.length, sellers: seen.size, added };
  }
  function sfLearn() { // a storefront lead found at a shop near the seller's cost price: that's where their code points
    const rows = db.prepare(`SELECT d.id, d.user_id, d.price, d.asin, s.sf_seller, s.sf_code, s.sf_cost, s.name FROM deal_items d JOIN deal_sources s ON s.id=d.source_id JOIN deal_finder_items f ON f.id=s.finder_id
      WHERE s.sf_code IS NOT NULL AND d.sf_learned IS NULL AND d.asin IS NOT NULL AND d.asin=f.asin AND d.price IS NOT NULL AND s.sf_cost IS NOT NULL LIMIT 200`).all();
    for (const r of rows) {
      db.prepare('UPDATE deal_items SET sf_learned=1 WHERE id=?').run(r.id);
      if (r.price < r.sf_cost * 0.6 || r.price > r.sf_cost * 1.5) continue;
      const shop = r.name.replace(/^Storefront · /, '').replace(/ · .*$/, '');
      if (SF_SHOPS.some(([re]) => re.test(r.sf_code))) continue;
      db.prepare('INSERT INTO sf_codes(user_id,seller_id,code,shop,hits) VALUES(?,?,?,?,1) ON CONFLICT(user_id,seller_id,code,shop) DO UPDATE SET hits=hits+1').run(r.user_id, r.sf_seller, r.sf_code, shop);
    }
  }
  function sfView(uid) {
    const sellers = db.prepare('SELECT seller_id AS id, name, enabled, last_at AS lastAt, last_status AS status, last_message AS message, rows, decoded, source, on_winners AS onWinners FROM sf_sellers WHERE user_id=? ORDER BY name').all(uid);
    const codes = db.prepare('SELECT seller_id AS seller, code, shop, hits FROM sf_codes WHERE user_id=? AND hits >= 2 ORDER BY hits DESC LIMIT 60').all(uid);
    const leads = (db.prepare("SELECT COUNT(*) n FROM sf_items WHERE user_id=? AND lead_at IS NOT NULL AND lead_note LIKE 'searching%'").get(uid) || {}).n || 0;
    const items = (db.prepare('SELECT COUNT(*) n FROM sf_items WHERE user_id=?').get(uid) || {}).n || 0;
    const disc = db.prepare('SELECT at, winners, added, note FROM sf_disc WHERE user_id=?').get(uid) || null;
    return { sellers, codes, leads, items, disc };
  }
  // ---- automatic second look, every 10 minutes, no buttons ----
  // 1) Keepa catch-up: a profitable deal that couldn't be checked (tokens ran out, Keepa busy) is checked again once there are tokens, then goes through the rules.
  // 2) Claude review: a deal held back as a doubtful match gets Claude's check. "Same" raises its confidence: 85%+ goes out as DEAL FOUND,
  //    still below stays held on Deals found for your VA, with Claude's note. "Different" is marked Wrong match (and learnt from).
  // once a week: re-read your VA's leads sheet (through the HubSync script on it) so new Y/N and comments keep teaching it
  async function tasteRead(uid, force) {
    const users = uid ? [{ user_id: uid }] : db.prepare("SELECT user_id FROM settings WHERE taste_url IS NOT NULL AND taste_url <> ''").all(); let last = null;
    for (const { user_id } of users) {
      const st = db.prepare('SELECT taste_url, taste_tab, taste_read_at, sheet_secret FROM settings WHERE user_id=?').get(user_id) || {}; if (!st.taste_url) continue;
      if (!force && st.taste_read_at && Date.now() - Date.parse(st.taste_read_at) < 7 * 864e5) continue;
      db.prepare('UPDATE settings SET taste_read_at=? WHERE user_id=?').run(now(), user_id);
      try {
        if (!st.sheet_secret) throw new Error('Set up the sheet connection first (Sheet setup), then paste the same script into the VA sheet');
        const r = await fetch(st.taste_url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret: st.sheet_secret, action: 'read', tab: st.taste_tab || 'Deals To Review' }), redirect: 'follow' });
        const j = await r.json().catch(() => null); if (!j || !j.ok || !Array.isArray(j.values)) throw new Error((j && j.error) || (j ? 'The sheet script is an older copy: paste the script from the hub again and redeploy' : 'The VA sheet web app didn\'t answer (' + r.status + ')'));
        last = T.importTable(user_id, j.values, 'va-sheet', 'sheet');
        db.prepare('UPDATE settings SET taste_error=NULL WHERE user_id=?').run(user_id);
      } catch (e) { db.prepare('UPDATE settings SET taste_error=? WHERE user_id=?').run(String(e.message || e).slice(0, 200), user_id); if (uid) throw e; }
    }
    return last;
  }
  let reviewing = false;
  async function reviewTick() {
    if (reviewing) return; reviewing = true;
    try { try { sfLearn(); } catch (e) { } try { await tasteRead(); } catch (e) { }
      try { for (const { user_id } of db.prepare('SELECT user_id FROM deal_rules').all()) { await rankTrack(user_id); /* the hub's own drops: ranks every 2 hours */
        const waiting = db.prepare("SELECT id FROM deal_items WHERE user_id=? AND status='new' AND asin IS NOT NULL AND alerted_at IS NULL AND hold IS NULL AND profit IS NOT NULL AND drops30 IS NULL AND drops90 IS NULL AND seen_at >= ? ORDER BY profit DESC LIMIT 40").all(user_id, new Date(Date.now() - 2 * 864e5).toISOString());
        for (const w of waiting) await maybeAlert(user_id, w.id).catch(() => { }); } } catch (e) { console.error('rank track', e.message); } /* deals that were waiting for Keepa go out on the hub's own drops or the rank estimate */
      try { for (const { user_id } of db.prepare('SELECT user_id FROM sf_sellers GROUP BY user_id').all()) { const d = db.prepare('SELECT at FROM sf_disc WHERE user_id=?').get(user_id); if (!d || Date.now() - Date.parse(d.at) > 7 * 864e5) await sfDiscover(user_id).catch(e => console.error('storefront discovery', e.message)); } } catch (e) { }
      const since = new Date(Date.now() - 3 * 864e5).toISOString(), stale = new Date(Date.now() - 6 * 3600e3).toISOString();
      for (const { user_id: uid } of db.prepare('SELECT user_id FROM deal_rules').all()) {
        let R = rules(uid);
        if (R.keepa_key) {
          const due = db.prepare("SELECT id, asin FROM deal_items WHERE user_id=? AND status='new' AND asin IS NOT NULL AND profit >= ? AND drops30 IS NULL AND drops90 IS NULL AND seen_at >= ? AND (keepa_at IS NULL OR keepa_at < ?) ORDER BY profit DESC LIMIT 15").all(uid, (R.min_profit ?? 1) - 0.004, since, stale);
          for (const it of due) {
            R = rules(uid); if (R.keepa_tokens != null && R.keepa_tokens < 15) break; // out of tokens: wait for them to refill
            let k = null; try { k = await keepa(uid, it.asin); } catch (e) { }
            if (k) db.prepare('UPDATE deal_items SET sales=?, sales_at=?, offers=COALESCE(?, offers), bb90=?, amz_pct=?, drops30=?, drops90=?, rank=COALESCE(?, rank), keepa_at=? WHERE id=?').run(k.sales ?? 0, now(), k.offers, k.bb90, k.amzPct, k.drops30, k.drops90, k.rank, now(), it.id);
            else { db.prepare('UPDATE deal_items SET keepa_at=? WHERE id=?').run(now(), it.id); if (rules(uid).keepa_error) break; } // tried: not again for 6 hours
            await maybeAlert(uid, it.id).catch(() => { });
          }
          // then close ones (up to £3 short, or under your ROI) for the Monitors list, only while Keepa tokens are plentiful: buyable leads always come first
          if (R.near_miss !== 0 && !(rules(uid).keepa_tokens != null && rules(uid).keepa_tokens < 60)) {
            const near = db.prepare("SELECT id, asin FROM deal_items WHERE user_id=? AND status='new' AND asin IS NOT NULL AND profit >= ? AND (profit < ? OR roi < ?) AND (conf IS NULL OR conf >= 60) AND drops30 IS NULL AND drops90 IS NULL AND seen_at >= ? AND keepa_at IS NULL ORDER BY profit DESC LIMIT 5").all(uid, -(R.near_loss ?? 3) - 0.004, (R.min_profit ?? 1) - 0.004, (R.min_roi ?? 15) - 0.05, since);
            for (const it of near) {
              if (rules(uid).keepa_tokens != null && rules(uid).keepa_tokens < 60) break;
              let k = null; try { k = await keepa(uid, it.asin); } catch (e) { }
              if (k) db.prepare('UPDATE deal_items SET sales=?, sales_at=?, offers=COALESCE(?, offers), bb90=?, amz_pct=?, drops30=?, drops90=?, rank=COALESCE(?, rank), keepa_at=? WHERE id=?').run(k.sales ?? 0, now(), k.offers, k.bb90, k.amzPct, k.drops30, k.drops90, k.rank, now(), it.id);
              else { db.prepare('UPDATE deal_items SET keepa_at=? WHERE id=?').run(now(), it.id); if (rules(uid).keepa_error) break; }
              await maybeAlert(uid, it.id).catch(() => { }); // fails the profit rule again, so it goes to nearMiss with real drops now
            }
          }
        }
        R = rules(uid);
        if (R.ai_key && R.ai_auto !== 0) {
          const room = aiRoom(uid) ? 10 : 0; /* held leads Claude hasn't checked yet (most profitable first, last 2 days), within your daily Claude spend limit */ /* at most 60 held-deal checks a day, most profitable first, last 2 days only: keeps Claude to about $1 a day with the photo checks */
          const held = room ? db.prepare("SELECT id FROM deal_items WHERE user_id=? AND status='new' AND hold IS NOT NULL AND (ai_check IS NULL OR (ai_check='unsure' AND (ai_at IS NULL OR ai_at < ?))) AND asin IS NOT NULL AND seen_at >= ? ORDER BY profit DESC LIMIT ?").all(uid, new Date(Date.now() - 864e5).toISOString(), new Date(Date.now() - 2 * 864e5).toISOString() > since ? new Date(Date.now() - 2 * 864e5).toISOString() : since, room * 20) : []; let paid = 0; // look further down the list: leads without confirmed sales are skipped, not paid for
          for (const it of held) { const row = db.prepare('SELECT * FROM deal_items WHERE id=?').get(it.id); if (!row || !dropsOk(R, row, row.profit, true)) continue; /* sales not confirmed: not paid for */ if (paid++ >= room) break; try { await aiCheck(uid, it.id); } catch (e) { } await maybeAlert(uid, it.id).catch(() => { }); if (rules(uid).ai_error) break; }
        }
      }
    } finally { reviewing = false; }
  }
  // look up what happened to a product (for "why did it miss this?"): by ASIN, barcode or words in the title
  function find(uid, q) { q = String(q || '').trim().slice(0, 80); if (q.length < 3) return [];
    const like = '%' + q.replace(/[%_]/g, '') + '%';
    return db.prepare("SELECT d.id, d.title, d.amz_title, d.asin, d.ean, d.url, d.price, d.bb, d.fees, d.profit, d.roi, d.match, d.conf, d.conf_why, d.status, d.reason, d.hold, d.ai_check, d.ai_why, d.page_status, d.rank, d.est_sales, d.offers, d.seen_at, d.matched_at, d.alerted_at, s.name AS source FROM deal_items d LEFT JOIN deal_sources s ON s.id=d.source_id WHERE d.user_id=? AND (d.asin=? OR d.ean=? OR d.title LIKE ? OR d.amz_title LIKE ?) ORDER BY d.seen_at DESC LIMIT 20").all(uid, q.toUpperCase(), q, like, like);
  }
  // a retailer price check came back (John Lewis / Powertoolmate): the deal takes the live price, stock and barcode, then goes through matching and your rules again
  async function priceResult(w, r) {
    const it = (w.deal_id && db.prepare('SELECT * FROM deal_items WHERE id=?').get(w.deal_id)) || db.prepare('SELECT * FROM deal_items WHERE url=? ORDER BY seen_at DESC LIMIT 1').get(w.url); if (!it) return;
    if (!r.ok) { db.prepare('UPDATE deal_items SET error=? WHERE id=?').run(('Price check: ' + (r.error || r.errorCode || 'failed')).slice(0, 160), it.id); return; }
    const stock = r.stock ? (/out|unavailable|sold|no.?stock|notify/i.test(r.stock) ? 'no' : /in.?stock|available|low|limited/i.test(r.stock) ? 'yes' : null) : null;
    const newEan = r.ean && !it.ean ? r.ean : null; const priceChanged = r.price != null && Math.abs(r.price - (it.price || 0)) > 0.004;
    db.prepare('UPDATE deal_items SET price=COALESCE(?, price), buyable=COALESCE(?, buyable), ean=COALESCE(ean, ?), read_at=?, error=NULL WHERE id=?').run(r.price, stock, newEan, now(), it.id);
    if (newEan && !it.asin) await match(it.user_id, it.id); // a barcode: exact Amazon match
    else if (it.asin && (priceChanged || stock)) await match(it.user_id, it.id); // re-priced with today's shop price (a lower price than the one alerted goes out again)
  }
  function argosSet(uid, b) { rules(uid);
    if (b.route != null) { if (!['disabled', 'serpapi_only'].includes(b.route)) throw new Error('Route must be disabled or serpapi_only'); db.prepare('UPDATE deal_rules SET argos_route=? WHERE user_id=?').run(b.route, uid); }
    if (b.budget != null) db.prepare('UPDATE deal_rules SET serp_budget=? WHERE user_id=?').run(Math.max(0, Math.min(100000, Math.round(+b.budget) || 0)), uid);
    if (b.key != null) db.prepare('UPDATE deal_rules SET serp_key=? WHERE user_id=?').run(String(b.key).trim() || null, uid);
    if (b.bdKey != null) db.prepare('UPDATE deal_rules SET bd_key=? WHERE user_id=?').run(String(b.bdKey).trim() || null, uid); return argosView(uid); }
  return { _nearMiss: nearMiss, _dropsOk: dropsOk, brandSuggest, brandBlock, blockedBy, reviewBatch, reviewIn, applyVerdict, checkSet, checkView, checkTick, checkBody, checkPost, bdTest, gtinIn, pageCheck, argosSet, argosView, argosEan, shopEan, resolveLink, priceResult, find, estSales, ownDrops, rankTrack, salesView, fitCurves, unfit, privateLabel, shareSet, shareBody, matchPub: match, modelCodes, specCheck, pageFactsFrom, shopAge, dealEmbed, taste: T, tasteRead, aiTaste, sfDiscover, winners, sfDue, storefront, sfLeads, sfView, sfDecode, reviewTick, approve, gateOf, maybeAlertPub: (uid, id) => maybeAlert(uid, id).catch(() => { }), aiCheck, unwrong, aiAuto, ghPutOwned, ghSet, ghTick, importLeads, finderView, finderSet, finderRun, finderTick, testAlert, aiSet, webhookSet, keepaSet, salesQueue, salesIn, discordSet, discordTick, discordView, due, tiles, item, view, mark, skipWord, setRules, source, rules, hookKey, hookUser, hookIn };
};
