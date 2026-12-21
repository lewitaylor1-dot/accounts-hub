const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let CANDS = {}, BB = {}; const calls = [];
const S = { catalog: async (uid, q) => { calls.push(q); if (q.ean) return CANDS['ean:' + q.ean] || []; const k = Object.keys(CANDS).find(k => !k.startsWith('ean:') && q.keywords.toLowerCase().includes(k)); return k ? CANDS[k] : []; },
  buyBox: async (uid, m, asins) => ({ ok: true, prices: Object.fromEntries(asins.map(a => [a, BB[a] ?? null])) }), fees: async (uid, m, l) => Object.fromEntries(l.map(x => [x.asin, 5])), offerCount: async () => ({ total: 3, fba: 2 }) };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => S, discordPost: async () => ({ ok: true }) });
const mc = t => [...D.modelCodes(t)].join(',');
chk(mc('Philips Sonicare HX3826/33 Power Flosser 500ml 4K 2024 2 x 30') === 'HX382633', 'model numbers: HX3826/33 kept; 500ml, 4K, 2024, 2 x 30 ignored (' + mc('Philips Sonicare HX3826/33 Power Flosser 500ml 4K 2024 2 x 30') + ')');
chk(mc('WORX WX550 20V Cordless Saw') === 'WX550', 'WX550 read as a model number (20V ignored)');
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)");
const t = new Date().toISOString(); let n = 0;
const add = (title, price, image) => { n++; db.prepare("INSERT INTO deal_items(user_id,url,title,price,seen_at,image) VALUES(1,?,?,?,?,?)").run('https://shop.test/p' + n, title, price, t, image || null); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
(async () => {
  // 1. model number decides it even when the words don't line up
  CANDS['worx wx550'] = [{ asin: 'B0WX529000', title: 'WORX WX529 Cordless Reciprocating Saw', brand: 'WORX', specs: {} }, { asin: 'B0WX550900', title: 'WORX WX550.9 18V (20V MAX) AXIS 2-in-1 Reciprocating and Jigsaw body only', brand: 'WORX', specs: { model: 'WX550.9' } }];
  BB.B0WX550900 = 80; const a = add('WORX WX550 20V Cordless Saw', 45); await D.matchPub(1, a);
  chk(row(a).asin === 'B0WX550900' && row(a).match === 'name' && /Model number matches/.test(row(a).conf_why), 'WX550 matched to the WX550.9 listing, not WX529 · ' + row(a).conf_why);
  chk(calls.some(q => q.size === 10 && q.rich), 'title search pulls 10 candidates with photos and specs');
  // 2. Amazon's spec says 3-pack: rejected even though the title matches
  CANDS['dolce gusto latte'] = [{ asin: 'B0DG3PACK0', title: 'NESCAFE Dolce Gusto Latte Macchiato Coffee Pods', brand: 'NESCAFE', specs: { pack: '3' } }];
  const b = add('Nescafe Dolce Gusto Latte Macchiato Coffee Pods', 4.5); await D.matchPub(1, b);
  chk(!row(b).asin && row(b).match === 'none', 'title matches but Amazon\'s spec says 3-pack: no match');
  // 3. brand differs: rejected
  CANDS['wireless earbuds pro'] = [{ asin: 'B0GENERIC0', title: 'Wireless Earbuds Pro Bluetooth 5.3', brand: 'Generic', specs: {} }];
  const c = add('Sony Wireless Earbuds Pro Bluetooth 5.3', 30); await D.matchPub(1, c);
  chk(!row(c).asin, 'brand differs (Generic vs Sony): no match');
  // 4. two near-identical candidates (colours): Claude compares the photos and picks
  CANDS['stanley quencher'] = [{ asin: 'B0STANROSE', title: 'Stanley Quencher H2.0 FlowState Tumbler 1.18L', brand: 'Stanley', specs: { colour: 'Rose Quartz', size: '1.18 l' }, image: 'https://m.media-amazon.com/images/I/rose.jpg' },
    { asin: 'B0STANBLCK', title: 'Stanley Quencher H2.0 FlowState Tumbler 1.18L', brand: 'Stanley', specs: { colour: 'Black', size: '1.18 l' }, image: 'https://m.media-amazon.com/images/I/black.jpg' }];
  BB.B0STANROSE = 45; BB.B0STANBLCK = 44;
  let sent = null; global.fetch = async (u, o) => { if (!/anthropic/.test(u)) return { ok: false, status: 403, json: async () => ({}), text: async () => '' }; sent = JSON.parse(o.body); return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"pick": 1, "confidence": 92, "why": "Pink Rose Quartz tumbler in both photos, same 1.18L"}' }] }) }; };
  const d = add('Stanley Quencher H2.0 FlowState Tumbler 1.18L', 25, 'https://media.shop.test/stanley-rose.jpg');
  db.exec("UPDATE deal_rules SET ai_key='k', ai_auto=1, ai_budget=3 WHERE user_id=1"); await D.matchPub(1, d);
  const imgs = sent ? sent.messages[0].content.filter(x => x.type === 'image').map(x => x.source.url) : [];
  chk(imgs.length === 3 && imgs[0].includes('stanley-rose') && imgs.slice(1).every(u => /\._SL300_\.jpg$/.test(u)), 'Claude was shown the shop photo and both Amazon photos at 300px (' + imgs.slice(1).join(' ') + ')');
  chk(sent && /colour: Rose Quartz/.test(JSON.stringify(sent)), 'and Amazon\'s spec fields (colour, size)');
  const rd = row(d); chk(rd.asin === 'B0STANROSE' && rd.match === 'photo' && rd.ai_check === 'same' && rd.conf >= 90 && /photo/.test(rd.conf_why), 'picked the Rose Quartz listing by photo · conf ' + rd.conf + ' · ' + rd.conf_why);
  chk(rd.amz_image && JSON.parse(rd.amz_specs).colour === 'Rose Quartz', 'Amazon photo and specs saved with the deal');
  // 5. Claude not sure: no match
  global.fetch = async (u) => !/anthropic/.test(u) ? { ok: false, status: 403, json: async () => ({}), text: async () => '' } : ({ ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"pick": 0, "confidence": 40, "why": "colour not visible"}' }] }) });
  const e = add('Stanley Quencher H2.0 FlowState Tumbler 1.18L', 25); await D.matchPub(1, e); chk(!row(e).asin, 'Claude unsure: no match');
  // 6. a photo the API can't fetch: retried on text
  let tries = 0, pages = 0; global.fetch = async (u, o) => { if (!/anthropic/.test(u)) { pages++; return { ok: false, status: 403, json: async () => ({}), text: async () => '' }; } tries++; const b = JSON.parse(o.body); const hasImg = b.messages[0].content.some(x => x.type === 'image');
    return hasImg ? { ok: false, status: 400, json: async () => ({ error: { message: 'Unable to download the image' } }) } : { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: '{"pick": 2, "confidence": 88, "why": "specs say Black, as the shop title"}' }] }) }; };
  CANDS['stanley black'] = CANDS['stanley quencher'];
  const f = add('Stanley Quencher H2.0 FlowState Tumbler 1.18L Black', 25, 'https://media.shop.test/x.jpg'); await D.matchPub(1, f);
  chk(tries >= 2 && row(f).asin === 'B0STANBLCK' && row(f).ai_check !== 'same', 'photo couldn\'t be fetched: retried on text and specs, matched Black (88% pick: still gets the normal check)');
  // 7. no profit possible: Claude isn't asked
  tries = 0; BB.B0STANROSE = 20; BB.B0STANBLCK = 20; const g = add('Stanley Quencher H2.0 FlowState Tumbler 1.18L', 25); await D.matchPub(1, g); chk(tries === 0 && !row(g).asin, 'Buy Box under the shop price: Claude not asked (saves calls)');
  const ff = D.pageFactsFrom('<meta property="og:image" content="https://x.test/a.jpg"><span itemprop="gtin13" content="4006381333931"></span>'); chk(ff.ean === '4006381333931' && ff.image === 'https://x.test/a.jpg', 'falls back to page markup when there\'s no product data block');
  const E = D.dealEmbed({ asin: 'B09NQLW7GV', title: 'Barbie Dreamtopia Doll', amz_title: 'Barbie Dreamtopia Doll HGR16', url: 'https://www.argos.co.uk/x', price: 7.5, was: 10, bb: 29.27, bb90: 28.96, fees: 7.04, profit: 14.73, roi: 196, offers: 4, amz_pct: 0, match: 'photo', conf: 92, page_status: 'read', ean: '0194735055906', shop_age: new Date(Date.now() - 3 * 365.25 * 864e5).toISOString(), _minRoi: 20 }, false, 0).embeds[0];
  const fv = n => (E.fields.find(f => f.name === n) || {}).value || '';
  { const E2 = D.dealEmbed({ asin: 'B0X', title: 'x', amz_title: 'x', url: 'https://x.test', price: 7.5, bb: 29.27, fees: 7.04, profit: 14.73, roi: 196, match: 'barcode', conf: 99, _minRoi: 20, _vat: false }, false, 0).embeds[0]; const v2 = n => (E2.fields.find(f => f.name === n) || {}).value || '';
    chk(/£18\.53/.test(v2('🔝 Max buy')) && !/VAT on sale/.test(v2('🧾 Fees')), 'VAT off: max buy £18.53, no VAT line'); chk(/VAT on sale £4\.88/.test(fv('🧾 Fees')), 'VAT on: fees tile shows VAT on sale · ' + fv('🧾 Fees').replace(/\n/g, ' ')); }
  chk(/✅ £10\.89/.test(fv('📉 90d avg')), 'post: profit at the 90-day average · ' + fv('📉 90d avg').replace(/\n/g, ' '));
  chk(/£16\.79\n\(20% ROI\)/.test(fv('🔝 Max buy')) && /£/.test(fv('⚖️ Breakeven')), 'post: max buy at your ROI and breakeven · ' + fv('🔝 Max buy').replace(/\n/g, ' '));
  chk(/Photo \+ specs/.test(fv('🔍 Match')) && /shop page read/.test(fv('🔍 Match')), 'post: match by photo + specs, shop page read');
  chk(E.fields.slice(0, 9).every(f => f.inline) && E.fields.filter(f => f.inline).length % 3 === 0 && /DEAL FOUND/.test(E.author.name), 'post: tiles in rows of 3 (layout B)');
  chk(/shop 3 years old/.test(E.description) && /Google Shopping.*idealo.*PriceSpy/.test(fv('🔗 Links')) && /Amazon 0% on BB/.test(fv('⚔️ Sellers')), 'post: shop age, cheaper-elsewhere links, Amazon on the Buy Box');
  // only when it would meet the rules: fees eat the profit → not asked
  tries = 0; global.fetch = async (u) => { if (/anthropic/.test(u)) tries++; return { ok: false, status: 404, json: async () => ({}), text: async () => '' }; };
  BB.B0STANROSE = 30; BB.B0STANBLCK = 30; const k = add('Stanley Quencher H2.0 FlowState Tumbler 1.18L', 25); await D.matchPub(1, k);
  chk(tries === 0, 'Buy Box £30 on a £25 buy: under your profit/ROI after fees, Claude not asked');
  // spaced model numbers (POF 1200 AE): matched even though only 4 of 7 title words line up
  CANDS['plunge router'] = [{ asin: 'B001E4EJ5S', title: 'Bosch Home and Garden Router POF 1200 AE (1200 W, in carton packaging)', brand: 'Bosch', specs: {} }, { asin: 'B0OTHERRTR', title: 'Bosch Home and Garden Router POF 1400 ACE', brand: 'Bosch', specs: {} }];
  global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });
  BB.B001E4EJ5S = 82.99; const pr = add('Bosch POF 1200 AE Corded Plunge Router - 1200W', 50); await D.matchPub(1, pr);
  chk(row(pr).asin === 'B001E4EJ5S' && row(pr).match === 'name' && /Model number matches/.test(row(pr).conf_why || ''), 'Bosch POF 1200 AE matched by its spaced model number (not the POF 1400) · conf ' + row(pr).conf + ' · ' + row(pr).conf_why);
  chk(D.find(1, 'B001E4EJ5S').length === 1 && D.find(1, 'POF 1200').length === 1, 'lookup finds it by ASIN or title words');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
