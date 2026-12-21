// Injected into a retailer's product or order page. Reads price, stock and delivery; the Add OA buy panel;
// and the click-to-teach picker. It never presses buy or checkout. The only click it ever makes is the
// opt-in basket test (Add to basket, once), and only when a retailer's stock can't be read any other way.
(() => {
  if (globalThis.OALIB) return;
  const txt = el => String((el && (el.innerText || el.textContent)) || '').replace(/[ \t ]+/g, ' ').trim();
  const vis = el => !!(el && (el.offsetParent || el.getClientRects().length)) && getComputedStyle(el).visibility !== 'hidden';
  const money = s => { const m = /£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/.exec(String(s || '')); return m ? +m[1].replace(/,/g, '') : null; };
  const ADD_RE = /^(add to (basket|bag|cart|trolley|order)|add for delivery|buy now|add to my basket|add$|add item)/i;
  const OOS_RE = /(out of stock|sold out|currently unavailable|not available for (home )?delivery|unavailable for (home )?delivery|delivery (is )?unavailable|notify me|email me when (it'?s )?(back|available)|coming soon|no longer available|temporarily unavailable|discontinued|not in stock)\b/i;
  const COLLECT_ONLY_RE = /(collection only|click (and|&) collect only|reserve (and|&) collect only|in[- ]store only|available in store only)\b/i;
  const DELIVERY_OK_RE = /(available for (home )?delivery|home delivery available|free delivery|delivery available|in stock|order now)\b/i;

  // ---- what the retailer tells Google about the product (schema.org) ----
  function ld() {
    const out = { name: null, price: null, availability: null, sku: null, gtin: null };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      let j; try { j = JSON.parse(s.textContent); } catch (e) { continue; }
      const all = [].concat(j, j && j['@graph'] || []).flat();
      for (const x of all) {
        const t = [].concat(x && x['@type'] || []).join(' ');
        if (!/Product/i.test(t)) continue;
        out.name = out.name || x.name || null; out.sku = out.sku || x.sku || null; out.gtin = out.gtin || x.gtin13 || x.gtin || null;
        const offers = [].concat(x.offers || []).flatMap(o => o && o['@type'] === 'AggregateOffer' && o.offers ? [].concat(o.offers) : [o]).filter(Boolean);
        for (const o of offers) {
          const p = +(o.price ?? o.lowPrice ?? (o.priceSpecification && o.priceSpecification.price));
          if (Number.isFinite(p) && p > 0 && out.price == null) out.price = p;
          if (o.availability && !out.availability) out.availability = String(o.availability).replace(/^https?:\/\/schema\.org\//i, '');
        }
      }
    }
    if (out.price == null) { const m = document.querySelector('meta[property="product:price:amount"], meta[itemprop="price"], [itemprop="price"][content]'); if (m) { const p = +(m.getAttribute('content') || ''); if (p > 0) out.price = p; } }
    if (!out.availability) { const a = document.querySelector('[itemprop="availability"]'); if (a) out.availability = String(a.getAttribute('href') || a.getAttribute('content') || '').replace(/^https?:\/\/schema\.org\//i, '') || null; }
    return out;
  }
  // ---- the Add to basket button ----
  function findButton(rules) {
    // shops often have the same Add to basket twice (the main one plus a copy in a sticky bar that only switches on when you scroll), so a working one wins over a dormant copy
    const big = list => { const w = Math.max(0, ...list.map(b => b.getBoundingClientRect().width)); return list.filter(b => b.getBoundingClientRect().width >= w * 0.6); }; // not the small ones in "frequently bought with" strips
    if (rules && rules.buttonSel) { try { const all = [...document.querySelectorAll(rules.buttonSel)]; if (all.length) return all.find(b => vis(b) && enabled(b)) || all.find(vis) || all[0]; } catch (e) { } }
    const cands = [...document.querySelectorAll('button, input[type=submit], input[type=button], a[role=button], [role=button]')].filter(b => vis(b) && ADD_RE.test(txt(b) || b.value || b.getAttribute('aria-label') || ''));
    const main = big(cands).sort((a, b) => (b.getBoundingClientRect().width * b.getBoundingClientRect().height) - (a.getBoundingClientRect().width * a.getBoundingClientRect().height));
    return main.find(enabled) || main[0] || null;
  }
  function enabled(b) {
    if (!b) return false;
    if (b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest('fieldset[disabled]')) return false;
    // class names: only real state classes count; "disabled:opacity-50" (a style for IF it's ever disabled, common on Tailwind shops) doesn't
    if (String(b.className || '').split(/\s+/).some(c => !c.includes(':') && /(^|[-_])(disabled|inactive|unavailable|out-of-stock|outofstock|oos|sold-?out)($|[-_])/i.test(c))) return false;
    const st = getComputedStyle(b); if (st.pointerEvents === 'none' || +st.opacity < 0.45 || st.display === 'none') return false;
    return true;
  }
  function area(b) { // the product's own box (button's surroundings), so "out of stock" in a recommendations strip doesn't count
    let c = b; for (let i = 0; i < 8 && c && c.parentElement && c.parentElement !== document.body; i++) { if (txt(c.parentElement).length > 1200) break; c = c.parentElement; }
    return c || document.querySelector('main') || document.body;
  }
  function read(rules = {}) {
    const L = ld(); const btn = findButton(rules); const box = btn ? area(btn) : (document.querySelector('main') || document.body);
    let stockText = ''; if (rules.stockSel) { try { stockText = txt(document.querySelector(rules.stockSel)); } catch (e) { } }
    const near = (stockText + '\n' + txt(box)).slice(0, 4000);
    const oos = OOS_RE.exec(near); const collectOnly = COLLECT_ONLY_RE.test(near);
    const taughtOut = rules.stockOutText && stockText && stockText.toLowerCase().includes(String(rules.stockOutText).toLowerCase());
    const taughtIn = rules.stockInText && stockText && stockText.toLowerCase().includes(String(rules.stockInText).toLowerCase());
    let price = null; if (rules.priceSel) { try { price = money(txt(document.querySelector(rules.priceSel))); } catch (e) { } }
    if (price == null) price = L.price;
    if (price == null) { const el = [...document.querySelectorAll('[class*="price" i], [data-testid*="price" i], [id*="price" i]')].find(e => vis(e) && money(txt(e)) != null && txt(e).length < 40); price = el ? money(txt(el)) : null; }
    const lim = /(?:limit(?:ed)?(?: to)?|max(?:imum)?(?: of)?(?: order)?(?: quantity)?)\s*:?\s*(\d{1,3})\s*(?:per (?:customer|order|household|person))?/i.exec(near);
    const ldOut = /OutOfStock|SoldOut|Discontinued/i.test(L.availability || ''); const ldIn = /InStock|LimitedAvailability|OnlineOnly/i.test(L.availability || '');
    let buyable = 'unknown', reason = '';
    const on = enabled(btn);
    if (collectOnly) { buyable = 'no'; reason = 'Collection only, not for delivery'; }
    else if (taughtOut) { buyable = 'no'; reason = 'Stock message: ' + stockText.slice(0, 60); }
    else if (btn && !on) { buyable = 'no'; reason = 'Add to basket is greyed out'; }
    else if (!btn && oos) { buyable = 'no'; reason = 'Page says "' + oos[0] + '"'; }
    else if (btn && on && oos) { buyable = 'unknown'; reason = 'Button works but the page says "' + oos[0] + '"'; }
    else if (btn && on && ldOut) { buyable = 'unknown'; reason = 'Button works but product data says out of stock'; }
    else if (btn && on && (taughtIn || ldIn || DELIVERY_OK_RE.test(near) || !L.availability)) { buyable = 'yes'; reason = 'Add to basket available' + (ldIn ? ', in stock' : ''); }
    else if (!btn) { buyable = 'unknown';
      // nothing of the product on the page at all usually means the shop showed something else: a robot check, an "access denied", a cookie wall or an error page
      const pg = (document.title + ' ' + txt(document.body).slice(0, 3000)).toLowerCase();
      const blocked = /access denied|are you a robot|verify (that )?you are (a )?human|verifying you are human|just a moment|attention required|checking your browser|request blocked|unusual traffic|captcha|bot detection|pardon our interruption|security check|error 1020|forbidden/.test(pg);
      const cookieWall = !blocked && /accept (all )?cookies|cookie (settings|preferences|consent)|we use cookies/.test(pg) && price == null;
      const pageNote = ' (page title: "' + String(document.title || '').trim().slice(0, 60) + '")';
      reason = blocked ? 'The shop showed a robot check / access denied page instead of the product: open it once in the Discount profile\'s Chrome and complete any check yourself' + pageNote
        : price == null && cookieWall ? 'A cookie banner may be covering the page: open it once in the Discount profile\'s Chrome and accept or reject cookies' + pageNote
        : price == null ? 'The product didn\'t show (no price or Add to basket found): the page may not have loaded, or the link has changed' + pageNote
        : 'No Add to basket button found: teach this retailer'; }
    else { buyable = 'unknown'; reason = 'Stock not clear'; }
    const ord = /order (?:number|no\.?|reference|ref|id)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{4,24})/i.exec(txt(document.body).slice(0, 20000));
    // multibuy offers the page shows right now (3 for 2, BOGOF, 2 for £10…): the hub only counts a multibuy on a re-buy if it's still running
    const promoRe = /\b(\d+)\s*for\s*(\d+)\b(?!\s*(?:%|p\b|pence))|\b(\d+)\s*for\s*£\s?(\d+(?:\.\d{1,2})?)|buy\s*(?:one|1)\s*,?\s*get\s*(?:one|1)\s*(free|half\s*price|50%\s*off)|\bbogof\b|buy\s*(?:two|2)\s*,?\s*get\s*(?:the\s*)?(?:3rd|third)\s*(free|half\s*price)|save\s*£\s?(\d+(?:\.\d{1,2})?)\s*(?:when\s*you\s*buy|on|off)\s*(?:any\s*)?(\d+)\b|£\s?(\d+(?:\.\d{1,2})?)\s*off\s*(?:when\s*you\s*buy\s*|any\s*|on\s*)?(\d+)\b(?!\s*%)|(\d+)%\s*off\s*when\s*you\s*buy\s*(\d+)/gi;
    // taught: only the offer box you picked, so other products' offers on the page never count
    // taught: the offer box you picked, read in full even when parts are hidden (a rotating banner only shows one slide at a time)
    const allTxt = el => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
    let taughtPromo = null; if (rules.promoSel) { try { const el = document.querySelector(rules.promoSel); if (el) taughtPromo = allTxt(el); } catch (e) { } }
    // site-wide offers usually live in a banner at the top of the page, outside the product area, often collapsed or in a slider: those are read too, hidden or not
    const banners = () => { const seen = new Set(); let out = ''; for (const el of document.querySelectorAll('header, [role="banner"], [class*="banner" i], [id*="banner" i], [class*="promo" i], [id*="promo" i], [class*="announcement" i], [class*="offer" i], [class*="ticker" i], [class*="marquee" i], [class*="topbar" i], [class*="top-bar" i], [class*="sitewide" i], [class*="message-bar" i], [class*="usp" i]')) { if (out.length > 20000) break; if ([...seen].some(p => p.contains(el))) continue; seen.add(el); out += '\n' + allTxt(el).slice(0, 3000); } return out; };
    const pText = taughtPromo != null ? taughtPromo : (txt(box) + '\n' + txt(document.querySelector('main') || document.body).slice(0, 15000) + banners()); const promos = [...new Set([...pText.matchAll(promoRe)].map(m => m[0].replace(/\s+/g, ' ').trim()))].slice(0, 8);
    return {
      url: location.href.split('#')[0], title: L.name || (document.querySelector('meta[property="og:title"]') || {}).content || txt(document.querySelector('h1')).slice(0, 200) || document.title,
      price, ldPrice: L.price, availability: L.availability, button: btn ? { found: true, enabled: on, text: txt(btn).slice(0, 40) } : { found: false },
      stockText: stockText.slice(0, 120), buyable, reason, promos, maxQty: lim ? +lim[1] : null, orderNo: ord ? ord[1] : null, variant: variant(), gtin: L.gtin
    };
  }
  function variant() { // options picked on the page (size, colour…)
    const bits = [];
    document.querySelectorAll('select').forEach(s => { if (!vis(s) || /qty|quantity|sort|country|lang/i.test(s.name + s.id)) return; const o = s.options[s.selectedIndex]; if (o && o.value && !/^(select|choose|please)/i.test(o.text)) bits.push(o.text.trim()); });
    document.querySelectorAll('[aria-checked="true"], [aria-pressed="true"], [aria-selected="true"]').forEach(e => { const t = (e.getAttribute('aria-label') || txt(e)).trim(); if (t && t.length < 30 && vis(e) && !/^(menu|tab|home)$/i.test(t)) bits.push(t); });
    return [...new Set(bits)].slice(0, 3).join(' · ');
  }
  // ---- click-to-teach: returns a selector for the element you click ----
  function selectorFor(el) {
    const ok = s => { try { const f = document.querySelectorAll(s); return f.length === 1 && f[0] === el; } catch (e) { return false; } };
    if (el.id && !/\d{3,}|[a-f0-9]{8}/i.test(el.id) && ok('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
    for (const a of ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label']) { const v = el.getAttribute(a); if (v && ok(el.tagName.toLowerCase() + '[' + a + '="' + CSS.escape(v) + '"]')) return el.tagName.toLowerCase() + '[' + a + '="' + CSS.escape(v) + '"]'; }
    const parts = []; let c = el;
    while (c && c.nodeType === 1 && c !== document.body && parts.length < 6) {
      const cls = [...c.classList].filter(k => !/\d{3,}|^(is-|has-|active|hover|focus|js-)/.test(k) && k.length < 40).slice(0, 2);
      let part = c.tagName.toLowerCase() + cls.map(k => '.' + CSS.escape(k)).join('');
      const sib = c.parentElement ? [...c.parentElement.children].filter(x => x.tagName === c.tagName) : [];
      if (sib.length > 1 && !cls.length) part += ':nth-of-type(' + (sib.indexOf(c) + 1) + ')';
      parts.unshift(part); const s = parts.join(' > '); if (ok(s)) return s; c = c.parentElement;
    }
    return parts.join(' > ');
  }
  function pick(hint) {
    return new Promise(resolve => {
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border:2px solid #d2b071;background:rgba(210,176,113,.15);border-radius:4px;transition:all .05s';
      const tip = document.createElement('div'); tip.textContent = hint + '  (Esc to cancel)'; tip.style.cssText = 'position:fixed;z-index:2147483647;top:10px;left:50%;transform:translateX(-50%);background:#10141c;color:#eceae4;font:600 13px -apple-system,Segoe UI,Arial;padding:8px 14px;border-radius:999px;border:1px solid #d2b071';
      document.documentElement.append(box, tip); let cur = null;
      const move = e => { const el = document.elementFromPoint(e.clientX, e.clientY); if (!el || el === box || el === tip || el.closest('#__hubaio_oa')) return; cur = el; const r = el.getBoundingClientRect(); Object.assign(box.style, { left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' }); };
      const done = v => { document.removeEventListener('mousemove', move, true); document.removeEventListener('click', click, true); document.removeEventListener('keydown', key, true); box.remove(); tip.remove(); resolve(v); };
      const click = e => { if (!cur || (e.target.closest && e.target.closest('#__hubaio_oa'))) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); let el = cur; const b = el.closest('button, a, [role=button], input'); if (b) el = b; done({ sel: selectorFor(el), text: txt(el).slice(0, 80), enabled: enabled(el) }); };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } };
      document.addEventListener('mousemove', move, true); document.addEventListener('click', click, true); document.addEventListener('keydown', key, true);
    });
  }
  // ---- opt-in basket test: press Add to basket once and read the reply ----
  async function basketTest(rules) {
    const b = findButton(rules); if (!b || !enabled(b)) return { buyable: 'no', reason: 'Add to basket not available' };
    const before = txt(document.body).length; b.click(); await new Promise(r => setTimeout(r, 4500));
    const t = txt(document.body).slice(0, 30000);
    if (/added to (your )?(basket|bag|trolley|cart)|item added|added successfully|view basket|go to basket|checkout now/i.test(t)) return { buyable: 'yes', reason: 'Basket test: added' };
    if (OOS_RE.test(t) || /(could not|couldn'?t|unable to) (be )?add/i.test(t)) return { buyable: 'no', reason: 'Basket test: refused' };
    return { buyable: 'unknown', reason: 'Basket test: no clear reply' + (txt(document.body).length !== before ? '' : ' (page unchanged)') };
  }

  // ---- the Add OA buy panel (on the page itself, so you can click things while it's open) ----
  const METHODS = [['promo', 'Multibuy offer'], ['portal', 'Portal code'], ['code', 'Discount code'], ['giftcard', 'Discounted gift card'], ['newsletter', 'Newsletter code'], ['newaccount', 'New account discount'], ['sale', 'Sale price']];
  // counted on a re-buy: codes you can use again. Newsletter / new-account codes and sale prices aren't assumed: a 'Price hit · check a code' alert asks you to check instead
  const AGAIN = { portal: true, code: true, giftcard: true, newsletter: false, newaccount: false, sale: false };
  const againOf = m => !!AGAIN[m.type];
  // multibuy offers: [key, label, what the amount box means, needs a 'buy N' box]
  const PROMOS = [['3for2', '3 for 2'], ['bogof', 'Buy 1 get 1 free'], ['b1g1half', 'Buy 1 get 1 half price'], ['b2g3half', 'Buy 2 get 3rd half price'], ['nfor', 'Any N for £X', '£ for all', 'N'], ['saveon', 'Save £X when you buy N', '£ off', 'N'], ['pctoff', 'X% off when you buy N', '% off', 'N'], ['other', 'Other (type it)', 'Describe it']];
  const promoText = m => { const n = m.n || '?', a = m.amt || '?'; return ({ '3for2': '3 for 2', bogof: 'Buy 1 get 1 free', b1g1half: 'Buy 1 get 1 half price', b2g3half: 'Buy 2 get 3rd half price', nfor: 'Any ' + n + ' for £' + a, saveon: 'Save £' + a + ' when you buy ' + n, pctoff: a + '% off when you buy ' + n }[m.promo] || String(m.amt || 'Promotion')).slice(0, 40); };
  const promoFromText = t => { t = String(t || '').toLowerCase(); let m; // an offer seen on the page -> the matching multibuy choice
    if ((m = /(\d+) for £ ?(\d+(?:\.\d{1,2})?)/.exec(t))) return { promo: 'nfor', n: m[1], amt: m[2] };
    if (/\b3 for 2\b|buy (two|2),? get (the )?(3rd|third) free/.test(t)) return { promo: '3for2' };
    if (/bogof|buy (one|1),? get (one|1) free/.test(t)) return { promo: 'bogof' };
    if (/buy (one|1),? get (one|1) (half price|50% off)/.test(t)) return { promo: 'b1g1half' };
    if (/buy (two|2),? get (the )?(3rd|third) half price/.test(t)) return { promo: 'b2g3half' };
    if ((m = /save £ ?(\d+(?:\.\d{1,2})?) when you buy (\d+)/.exec(t))) return { promo: 'saveon', amt: m[1], n: m[2] };
    if ((m = /(\d+)% off when you buy (\d+)/.exec(t))) return { promo: 'pctoff', amt: m[1], n: m[2] };
    if ((m = /\b(\d+) for (\d+)\b/.exec(t))) return { promo: 'other', amt: m[0] };
    return null; };
  const PORTALS = ['Blue Light Card', 'Student Beans', 'Perks at Work', 'Coupert', 'VoucherCodes', 'Other'];
  async function panel(state) {
    let host = document.getElementById('__hubaio_oa'); if (host) host.remove();
    host = document.createElement('div'); host.id = '__hubaio_oa'; host.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483645'; document.documentElement.appendChild(host);
    const root = host.attachShadow({ mode: 'open' });
    const rules = Object.assign({}, state.rules || {}); let r = read(rules);
    // start with the offer the page shows (most buys use one); otherwise nothing, and you add what you used
    let methods = (() => { const p = (r.promos || []).map(promoFromText).find(Boolean); return p ? [{ type: 'promo', ...p }] : []; })();
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const css = '<style>*{box-sizing:border-box}.p{font:13px/1.45 -apple-system,Segoe UI,Arial,sans-serif;width:430px;max-height:calc(100vh - 24px);overflow:auto;background:#10141c;color:#eceae4;border:1px solid #d2b071;border-radius:14px;padding:14px 16px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6)}h2{margin:0 0 2px;font-size:16px}.d{color:#9aa0ab;font-size:12px}.l{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#d2b071;font-weight:700;margin:14px 0 6px}input,select{width:100%;background:#0b0e14;color:#eceae4;border:1px solid #2a303b;border-radius:8px;padding:7px 9px;font:inherit}.q{display:grid;grid-template-columns:1fr 120px;gap:8px;align-items:center;margin-bottom:7px}.q b{font-weight:600;font-size:13px}.q .d{display:block}.g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.g3{display:grid;grid-template-columns:1.5fr 1fr .8fr .55fr 22px;gap:6px;align-items:center;margin-bottom:6px}button{background:#1a1f29;color:#eceae4;border:1px solid #2a303b;border-radius:999px;padding:6px 12px;font:600 12.5px inherit;cursor:pointer}button.pr{background:#d2b071;color:#16130b;border-color:#d2b071}button.x{padding:2px 7px;border-radius:6px}.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.st{background:#0b0e14;border:1px solid #2a303b;border-radius:10px;padding:8px 10px;margin-top:8px;display:grid;gap:3px}.ok{color:#7ad8a8}.no{color:#ff9a8c}.uk{color:#f1d59c}.sum{background:#1b1810;border:1px solid #5a4a26;border-radius:10px;padding:10px 12px;margin-top:12px}.sum .big{font-size:18px;font-weight:700;color:#f1d59c}.err{color:#ff9a8c;font-size:12.5px;min-height:16px;margin-top:6px}details summary{cursor:pointer;color:#9aa0ab;font-size:12px;margin-top:8px}</style>';
    // ---- lead mode: a product you looked at but didn't buy, watched so you're told when it's worth buying ----
    const WHY = [['price', 'Price too high right now'], ['stock', 'Out of stock'], ['promo', 'Waiting for a promotion'], ['funds', 'No budget right now'], ['gated', 'Need to check gating / IP first'], ['limit', 'Order limit / max qty'], ['other', 'Other']];
    const leadBody = () => '<div class="l">Lead details</div>' +
      '<label class="q"><span><b>Buy if one costs £ or less</b><span class="d">Your target cost per unit. You\'ll be alerted when it\'s buyable at or below this</span></span><input id="tgt" type="number" step="0.01" value="' + esc(state.tgt != null ? state.tgt : (r.price != null ? r.price.toFixed(2) : '')) + '"></label>' +
      '<div style="margin-top:6px"><div class="d">Why not bought</div><select id="why" style="width:100%">' + WHY.map(([k, l]) => '<option value="' + k + '"' + ((state.why || (r.buyable === 'no' ? 'stock' : 'price')) === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
      '<div class="g" style="margin-top:6px"><div><div class="d">ASIN</div><input id="asin" placeholder="B0…" value="' + esc(state.asin || '') + '"></div><div><div class="d">Selling price £</div><input id="amz" type="number" step="0.01" value="' + esc(state.amz || '') + '"></div></div>' +
      '<div style="margin-top:6px"><div class="d">Notes (optional)</div><input id="note" maxlength="300" placeholder="e.g. 3 for 2 due back Friday, 6 sellers, BSR 4k" value="' + esc(state.note || '') + '"></div>' +
      '<div class="sum"><div style="margin-top:2px">You\'ll get a <b>LEAD AT YOUR PRICE</b> alert when it\'s buyable for delivery and one costs <b id="tgtS">' + (state.tgt || (r.price != null ? '£' + r.price.toFixed(2) : 'your target')) + '</b> or less (counting any offer the shop shows), or when it\'s <b>back in stock</b>.</div><div class="d" style="margin-top:4px">It\'s listed on the hub under OA › Past leads as <b>Lead · not bought</b>. Log the buy later and it becomes a normal past lead.</div></div>';
    const keepLead = () => { const g = id => root.getElementById(id); if (g('bt')) state.basketTest = g('bt').checked; if (!g('tgt')) return; state.tgt = g('tgt').value; state.why = g('why').value; state.asin = g('asin').value; state.amz = g('amz').value; state.note = g('note').value; };
    // "Something wrong? Teach this shop": works the same whether you're logging a buy or a lead
    const wireTeach = keepFn => {
      const $ = id => root.getElementById(id); if (!$('pPrice')) return;
      const teach = async (k, hint) => { try { keepFn(); } catch (e) { } const oldPrice = r.price; host.style.display = 'none'; const v = await pick(hint); host.style.display = '';
        if (v) { if (k === 'price') { rules.priceSel = v.sel; state.lp = null; } if (k === 'btn') { rules.buttonSel = v.sel; rules.buttonText = v.text; } if (k === 'stock') { rules.stockSel = v.sel; rules.stockInText = r.buyable !== 'no' ? v.text : rules.stockInText; } if (k === 'promo') { rules.promoSel = v.sel; } state.taught = true; }
        r = read(rules);
        if (state.lead && k === 'price' && r.price != null && (state.tgt == null || state.tgt === '' || (oldPrice != null && +state.tgt === +oldPrice.toFixed(2)))) state.tgt = r.price.toFixed(2); // a lead's target follows the price you just taught, unless you'd changed it
        paint(); };
      $('pPrice').onclick = () => teach('price', 'Click the price'); $('pBtn').onclick = () => teach('btn', 'Click the Add to basket button'); $('pStock').onclick = () => teach('stock', 'Click the stock / availability message'); $('pPromo').onclick = () => teach('promo', 'Click the offer message, e.g. "3 for 2"');
    };
    const wireLead = () => {
      const $ = id => root.getElementById(id); wireTeach(keepLead);
      $('tgt').oninput = () => { const v = +$('tgt').value; $('tgtS').textContent = v > 0 ? '£' + v.toFixed(2) : 'your target'; };
      $('close').onclick = $('close2').onclick = () => host.remove();
      $('save').onclick = async () => {
        keepLead(); const tgt = +$('tgt').value; if (!(tgt > 0)) return ($('err').textContent = 'Enter the most you\'d pay for one');
        const a = $('asin').value.trim().toUpperCase(); if (a && !/^[A-Z0-9]{10}$/.test(a)) return ($('err').textContent = 'That ASIN doesn\'t look right');
        $('save').disabled = true; $('save').textContent = 'Saving…';
        const res = await chrome.runtime.sendMessage({ type: 'oaCapture', payload: { lead: true, url: r.url, retailer: state.retailer, title: r.title, variant: r.variant, asin: a || null, target: tgt, price: r.price, why: $('why').value, notes: $('note').value.trim(), amzPrice: $('amz').value === '' ? null : +$('amz').value, maxQty: r.maxQty, rules, basketTest: !!($('bt') && $('bt').checked) } });
        if (res && res.ok) root.querySelector('.p').innerHTML = '<div class="l" style="margin:0">HubAIO</div><h2>Lead saved ✓</h2><div style="margin-top:6px">Watching <b>' + esc(r.title).slice(0, 80) + '</b> at ' + esc(res.retailer) + ' for £' + tgt.toFixed(2) + ' or less.</div><div class="d" style="margin-top:6px">' + (res.already ? 'You\'ve already logged a buy of this, so it stays a past lead: your notes were added. ' : '') + 'Your Discount profile re-checks it twice a day.</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="pr" id="ok">Done</button></div>', root.getElementById('ok').onclick = () => host.remove();
        else { $('err').textContent = (res && res.error) || 'Couldn\'t reach the hub'; $('save').disabled = false; $('save').textContent = 'Save lead'; }
      };
    };
    const paint = () => {
      const cls = r.buyable === 'yes' ? 'ok' : r.buyable === 'no' ? 'no' : 'uk';
      const mRow = (m, i) => '<div class="g3"><select data-i="' + i + '" data-k="type">' + METHODS.map(([k, l]) => '<option value="' + k + '"' + (m.type === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
          (m.type === 'promo' ? (() => { const P = PROMOS.find(x => x[0] === m.promo) || PROMOS[0]; return '<select data-i="' + i + '" data-k="promo" style="grid-column:2/5">' + PROMOS.map(([k, l]) => '<option value="' + k + '"' + (P[0] === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select><button class="x" data-rm="' + i + '" title="Remove">×</button>' +
            (P[2] ? '<span class="d" style="text-align:right">' + (P[3] ? '£/% and N' : '') + '</span><input data-i="' + i + '" data-k="amt" ' + (P[0] === 'other' ? 'style="grid-column:2/5" ' : 'type="number" step="0.01" ') + 'placeholder="' + P[2] + '" value="' + esc(m.amt) + '">' + (P[3] ? '<input data-i="' + i + '" data-k="n" type="number" min="2" placeholder="N" value="' + esc(m.n) + '" style="grid-column:3/4">' : '') + '<span></span>' : '') + '</div>'; })()
          : (m.type === 'portal' ? '<select data-i="' + i + '" data-k="portal">' + PORTALS.map(p => '<option' + (m.portal === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select>' : '<input data-i="' + i + '" data-k="code" placeholder="Code (optional)" value="' + esc(m.code) + '">') +
          '<input data-i="' + i + '" data-k="value" type="number" step="0.01" placeholder="Saving" value="' + esc(m.value) + '"><select data-i="' + i + '" data-k="unit"><option' + (m.unit === '%' ? ' selected' : '') + '>%</option><option' + (m.unit === '£' ? ' selected' : '') + '>£</option></select><button class="x" data-rm="' + i + '" title="Remove">×</button>' + '</div>');
      const LEAD = !!state.lead, TEACH = !!state.teach;
      root.innerHTML = css + '<div class="p"><div class="row" style="justify-content:space-between"><div><div class="l" style="margin:0">HubAIO</div><h2>' + (TEACH ? 'Teach this shop' : LEAD ? 'Log OA lead' : 'Add OA buy') + '</h2></div><button class="x" id="close" title="Close">×</button></div>' +
        (TEACH ? '<div class="d" style="margin:4px 0">Fix what the monitor reads here, then press <b>Save</b>. It\'s used for every past lead at ' + esc(state.retailer) + ' and they\'re re-checked straight away.</div>' : '<div class="row" style="margin:6px 0 2px;gap:6px"><button id="mBuy"' + (LEAD ? '' : ' class="pr"') + ' style="flex:1">I bought it</button><button id="mLead"' + (LEAD ? ' class="pr"' : '') + ' style="flex:1">Lead · not bought</button></div>') +
        '<div class="d">' + esc(state.retailer || location.hostname) + '</div><div style="margin-top:4px"><b>' + esc(r.title).slice(0, 140) + '</b>' + (r.variant ? '<div class="d">' + esc(r.variant) + '</div>' : '') + '</div>' +
        // what the monitor will watch on this page
        '<div class="st"><div class="d" style="font-weight:600;color:#c9cdd4">What the monitor reads on this page</div>' +
          '<div>Price: <b>' + (r.price != null ? '£' + r.price.toFixed(2) : '<span class="no">not found</span>') + '</b></div>' +
          '<div>Stock: <b class="' + cls + '">' + (r.buyable === 'yes' ? 'Buyable for delivery' : r.buyable === 'no' ? 'Not buyable' : 'Not sure') + '</b></div>' +
          '<div>Offer: <b>' + ((r.promos || []).length ? esc(r.promos.join(' · ')) : '<span class="d">none</span>') + '</b></div>' +
          '<details' + (TEACH ? ' open' : '') + '><summary>Something wrong? Teach this shop (once per shop)</summary><div class="row" style="margin-top:6px"><button id="pPrice">' + (rules.priceSel ? 'Re-pick price' : 'Pick price') + '</button><button id="pStock">Pick stock message</button><button id="pPromo">' + (rules.promoSel ? 'Re-pick offer' : 'Pick offer') + '</button><button id="pBtn">' + (rules.buttonSel ? 'Re-pick Add to basket' : 'Pick Add to basket') + '</button></div>' +
          '<div class="d" style="margin-top:4px">Click a button, then click that thing on the page. ' + esc(r.reason || '') + '</div>' +
          '<label class="d" style="margin-top:6px;display:grid;grid-template-columns:18px 1fr;gap:6px;align-items:start"><input type="checkbox" id="bt" style="width:auto;margin-top:2px"' + (state.basketTest ? ' checked' : '') + '> <span>If stock is unclear, test by adding 1 to the Discount profile\'s basket (never checks out)</span></label></details></div>' +
        (TEACH ? '' : LEAD ? leadBody() : '') + (LEAD || TEACH ? '' :
        // 1. the order
        '<div class="l">1 · Your order</div>' +
          '<label class="q"><span><b>How many did you get?</b><span class="d">Count the free ones too (buy 4 get 2 free = 6)</span></span><input id="qty" type="number" min="1" value="' + esc(state.qty || 1) + '"></label>' +
          '<label class="q"><span><b>Total you paid £</b><span class="d">The whole order, including delivery</span></span><input id="tot" type="number" step="0.01" value="' + esc(state.tot || '') + '"></label>' +
          '<label class="q"><span><b>Price of one £</b><span class="d">The shelf price, before any offer or code</span></span><input id="lp" type="number" step="0.01" value="' + esc(state.lp != null ? state.lp : (r.price != null ? r.price.toFixed(2) : '')) + '"></label>' +
        // 2. what made it cheaper
        '<div class="l">2 · What made it cheaper?</div>' + (methods.length ? methods.map(mRow).join('') : '<div class="d" style="margin-bottom:6px">Nothing: full price. Add anything you used.</div>') +
          '<button id="addM">+ Add an offer or discount</button>' +
        // the result, in plain words
        '<div class="sum" id="sum"></div>' +
        '<label class="d" style="margin-top:8px;display:grid;grid-template-columns:18px 1fr;gap:6px;align-items:start"><input type="checkbox" id="tosheet" style="width:auto;margin-top:2px"' + (state.toSheet !== false ? ' checked' : '') + '><span><b style="color:#e6e8eb">Add to my master sheet</b> · title, ASIN, SKU, date, retailer, qty, total, COG, link and code, in your hub Sheet setup columns</span></label>' +
        '<details' + (state.more ? ' open' : '') + ' id="more"><summary>More (optional): ASIN, selling price, cashback, date</summary><div class="g" style="margin-top:6px"><div><div class="d">ASIN</div><input id="asin" placeholder="B0…" value="' + esc(state.asin || '') + '"></div><div><div class="d">Selling price £</div><input id="amz" type="number" step="0.01" value="' + esc(state.amz || '') + '"></div>' +
          '<div><div class="d">Cashback % (not in COG)</div><input id="cb" type="number" step="0.1" placeholder="e.g. 5" value="' + esc(state.cb || '') + '"></div><div><div class="d">Bought on</div><input id="bd" type="date" max="' + new Date().toISOString().slice(0, 10) + '" value="' + esc(state.bd || new Date().toISOString().slice(0, 10)) + '"></div></div></details>' +
        '') + '<div class="err" id="err"></div><div class="row" style="justify-content:flex-end;margin-top:6px"><button id="close2">Cancel</button><button class="pr" id="save">' + (TEACH ? 'Save' : LEAD ? 'Save lead' : 'Save buy') + '</button></div></div>';
      if (TEACH) { // teach only: save the shop's settings, nothing else
        const $ = id => root.getElementById(id); wireTeach(() => { if ($('bt')) state.basketTest = $('bt').checked; });
        $('close').onclick = $('close2').onclick = () => host.remove();
        $('save').onclick = async () => { $('save').disabled = true; $('save').textContent = 'Saving…';
          const res = await chrome.runtime.sendMessage({ type: 'oaRules', payload: { url: location.href, rules, basketTest: !!($('bt') && $('bt').checked) } });
          if (res && res.ok) { root.querySelector('.p').innerHTML = '<div class="l" style="margin:0">HubAIO</div><h2>Saved ✓</h2><div style="margin-top:6px">Price: <b>' + (r.price != null ? '£' + r.price.toFixed(2) : 'not found') + '</b> · Stock: <b>' + (r.buyable === 'yes' ? 'Buyable' : r.buyable === 'no' ? 'Not buyable' : 'Not sure') + '</b></div><div class="d" style="margin-top:6px">' + (res.rechecking ? res.rechecking + ' past lead' + (res.rechecking > 1 ? 's' : '') + ' at this shop are being re-checked now: see OA › Past leads.' : 'Used from the next check.') + '</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="pr" id="ok">Done</button></div>'; root.getElementById('ok').onclick = () => host.remove(); }
          else { $('err').textContent = (res && res.error) || 'Couldn\'t reach the hub'; $('save').disabled = false; $('save').textContent = 'Save'; } };
        return;
      }
      root.getElementById('mBuy').onclick = () => { if (LEAD) { keepLead(); state.lead = false; paint(); } };
      root.getElementById('mLead').onclick = () => { if (!LEAD) { try { keep(); } catch (e) { } state.lead = true; paint(); } };
      if (LEAD) { wireLead(); return; }
      const $ = id => root.getElementById(id); const keep = () => { state.lp = $('lp').value; state.bd = $('bd').value; state.asin = $('asin').value; state.qty = $('qty').value; state.tot = $('tot').value; state.amz = $('amz').value; state.cb = $('cb').value; state.basketTest = $('bt').checked; state.more = $('more').open; };
      const sum = () => { // COG and what the re-buy alert means, updated as you type
        const q = Math.max(1, +$('qty').value || 1), t = +$('tot').value; const box = $('sum');
        if (!(t > 0)) { box.innerHTML = '<div class="d">Enter how many you got and the total you paid to see your COG.</div>'; return; }
        const cog = Math.round(t / q * 100) / 100;
        const counted = methods.filter(m => m.type === 'promo' || againOf(m)).map(m => m.type === 'promo' ? promoText(m) + ' (while the shop still shows it)' : m.type === 'portal' ? (m.portal || 'Portal') + ' code' : m.type === 'giftcard' ? 'gift card discount' : ((METHODS.find(x => x[0] === m.type) || [0, 'discount code'])[1].toLowerCase() + (m.code ? ' ' + m.code : '')));
        const notCounted = methods.filter(m => m.type !== 'promo' && !againOf(m)).map(m => (METHODS.find(x => x[0] === m.type) || [0, ''])[1]);
        box.innerHTML = '<div class="d">COG each</div><div class="big">£' + cog.toFixed(2) + ' <span class="d" style="font-size:12px;font-weight:400">= £' + t.toFixed(2) + ' ÷ ' + q + '</span></div>' +
          '<div style="margin-top:6px">You\'ll get an alert when:</div><ul style="margin:4px 0 0;padding-left:18px"><li>it\'s <b>back in stock</b> after being out of stock (whatever the price)</li><li>the <b>price drops</b> and one costs <b>£' + cog.toFixed(2) + ' or less</b>' + (counted.length ? ', counting ' + esc(counted.join(', ')) : '') + ' (no alert while the price stays the same)</li></ul>' +
          (notCounted.length ? '<div class="d" style="margin-top:4px">Not assumed on a re-buy: ' + esc(notCounted.join(', ')) + (methods.some(m => m.type === 'newsletter' || m.type === 'newaccount') ? '. If the price drops far enough that it would work with that code, you\'ll get a <b>Price hit · check a code</b> alert.' : '') + '</div>' : '');
      };
      ['qty', 'tot'].forEach(id => $(id).addEventListener('input', sum)); sum();
      $('close').onclick = $('close2').onclick = () => host.remove();
      root.querySelectorAll('[data-k]').forEach(el => el.onchange = el.oninput = () => { methods[+el.dataset.i][el.dataset.k] = el.value; if (el.dataset.k === 'type' || el.dataset.k === 'promo') { if (el.dataset.k === 'type' && el.value === 'promo' && !methods[+el.dataset.i].promo) methods[+el.dataset.i].promo = '3for2'; if (el.dataset.k === 'type' && el.value === 'portal' && !methods[+el.dataset.i].portal) methods[+el.dataset.i].portal = PORTALS[0]; keep(); paint(); } else sum(); });
      root.querySelectorAll('[data-rm]').forEach(el => el.onclick = () => { keep(); methods.splice(+el.dataset.rm, 1); paint(); });
      $('addM').onclick = () => { keep(); methods.push({ type: 'portal', portal: PORTALS[0], code: '', value: '', unit: '%' }); paint(); };
      wireTeach(keep);
      $('save').onclick = async () => {
        keep(); const qty = Math.max(1, +$('qty').value || 1); const tot = +$('tot').value;
        if (!(tot > 0)) return ($('err').textContent = 'Enter the total you paid');
        const a = $('asin').value.trim().toUpperCase(); if (a && !/^[A-Z0-9]{10}$/.test(a)) return ($('err').textContent = 'That ASIN doesn\'t look right');
        $('save').disabled = true; $('save').textContent = 'Saving…';
        const payload = { url: r.url, retailer: state.retailer, title: r.title, variant: r.variant, asin: a || null, qty, totalPaid: tot, unitPrice: $('lp').value === '' ? null : +$('lp').value, boughtAt: $('bd').value || null, maxQty: r.maxQty, methods: methods.map(m => m.type === 'promo' ? { type: 'promo', code: promoText(m), value: null, unit: '%' } : ({ ...m, value: m.value === '' ? null : +m.value })), amzPrice: +$('amz').value || null, cashbackPct: +$('cb').value || null, rules: state.taught || !state.rulesKnown ? rules : undefined, basketTest: $('bt').checked, toSheet: !!($('tosheet') && $('tosheet').checked) }; state.toSheet = payload.toSheet;
        const res = await chrome.runtime.sendMessage({ type: 'oaCapture', payload });
        const cog = (tot / qty).toFixed(2);
        if (res && res.ok) { root.querySelector('.p').innerHTML = '<div class="l" style="margin:0">HubAIO</div><h2>Saved ✓</h2><div style="margin-top:6px">Monitoring <b>' + esc(r.title).slice(0, 80) + '</b> at ' + esc(res.retailer) + '.</div><div class="d" style="margin-top:6px">Your Discount profile re-checks it twice a day. You\'ll get a Discord alert when it\'s back in stock after being out of stock, and when the price drops and one costs £' + cog + ' or less.</div>' +
          '<div class="st" style="margin-top:8px">' + (res.sheet === 'sent' ? '<b class="ok">Added to your master sheet ✓</b>' : res.sheet ? '<b class="no">Not added to your sheet:</b> ' + esc(res.sheet) : '<span class="d">Not sent to your sheet.</span>') + (res.sheetTsv ? '<div class="d" style="margin-top:4px">' + (res.sheet === 'sent' ? 'Need it elsewhere too?' : 'Paste it in yourself:') + ' <button id="cpRow" style="padding:3px 10px">Copy row</button> (your Sheet setup columns)</div>' : '') + '</div>' +
          '<div class="row" style="justify-content:flex-end;margin-top:10px"><button id="close3">Close</button></div>'; root.getElementById('close3').onclick = () => host.remove();
          const cp = root.getElementById('cpRow'); if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(res.sheetTsv); cp.textContent = 'Copied ✓'; } catch (e) { cp.textContent = 'Copy blocked'; } }; }
        else { $('err').textContent = (res && res.error) || 'Couldn\'t reach the hub'; $('save').disabled = false; $('save').textContent = 'Save buy'; }
      };
    };
    paint();
  }
  // ---- a shop's sale / offers listing page: every product tile with its link, name and prices (read only, nothing clicked but "load more"/scroll) ----
  async function tiles(max = 60) {
    for (let i = 0; i < 6; i++) { window.scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, 900)); } window.scrollTo(0, 0);
    const host = location.hostname.replace(/^www\./, ''); const seen = new Map();
    const prodLike = u => /\/(p|product|products|pd|prod|item|dp)\/|[-_/]\d{5,}(\.html?)?$|\.html?$|\/[a-z0-9-]+-\d{4,}/i.test(u.pathname) && !/\/(c|category|categories|brand|brands|search|basket|account|help|offers?|sale|deals?|clearance)\/?$/i.test(u.pathname);
    for (const a of document.querySelectorAll('a[href]')) {
      let u; try { u = new URL(a.href, location.href); } catch (e) { continue; } if (u.hostname.replace(/^www\./, '') !== host || !prodLike(u)) continue;
      const key = u.origin + u.pathname; if (seen.has(key)) continue;
      // the tile: the smallest box around the link that shows a £ price
      let box = a; for (let i = 0; i < 6 && box.parentElement; i++) { if (/£\s?\d/.test(txt(box)) || txt(box).length > 600) break; box = box.parentElement; }
      const t = txt(box); if (!/£\s?\d/.test(t) || t.length > 700) continue;
      const ps = [...t.matchAll(/£\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/g)].map(m => +m[1].replace(/,/g, '')).filter(x => x > 0);
      if (!ps.length) continue; const price = Math.min(...ps); const was = ps.length > 1 ? Math.max(...ps) : null;
      const img = box.querySelector('img[alt]'); const title = (txt(a) && txt(a).length > 8 ? txt(a) : (img && img.alt) || a.getAttribute('title') || '').slice(0, 200);
      if (!title) continue; const pic = box.querySelector('img'); const src = pic && (pic.currentSrc || pic.src || pic.getAttribute('data-src') || ''); seen.set(key, { url: key, title, price, was: was && was > price + 0.004 ? was : null, img: /^https?:/.test(src) ? src.slice(0, 600) : null });
      if (seen.size >= max * 2) break;
    }
    const list = [...seen.values()].sort((x, y) => ((y.was ? (y.was - y.price) / y.was : 0) - (x.was ? (x.was - x.price) / x.was : 0))); // biggest reductions first
    return { ok: true, host, n: list.length, tiles: list.slice(0, max) };
  }
  globalThis.OALIB = { read, pick, basketTest, panel, tiles, _t: { ld, money, selectorFor } };
})();
