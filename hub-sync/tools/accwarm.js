/* Acc Warmer (built from Niche Harvester) - content script.
   Panel on Amazon UK list pages (Best Sellers, New Releases, Movers & Shakers, search).
   Harvests the page you are on, filters to the price band chosen in HubAIO › Tools › Acc Warmer,
   adds to a basket across pages, and copies everything as JSON (the clipboard write runs inside a real click).
   The panel only shows while a session is on (started from the popup), so HubAIO's own background
   sync tabs never get it. Read-only: it never clicks anything on Amazon. */

(() => {
  if (window.__accWarmLoaded) return;
  window.__accWarmLoaded = true;

  const K = { items: 'aw_items', cat: 'aw_cat', band: 'aw_band', kw: 'aw_kw', on: 'aw_on' };

  // ---------- extraction ----------

  const ASIN_RE = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/;
  const text = (el) => (el ? el.textContent.trim().replace(/\s+/g, ' ') : null);

  function findAsin(card) {
    const attr = card.getAttribute && card.getAttribute('data-asin');
    if (attr && /^[A-Z0-9]{10}$/.test(attr)) return attr;
    const link = card.querySelector('a[href*="/dp/"], a[href*="/gp/product/"]');
    if (link) {
      const m = link.getAttribute('href').match(ASIN_RE);
      if (m) return m[1];
    }
    return null;
  }

  function findTitle(card) {
    const h2 = card.querySelector('h2 span, h2 a span, h2');
    if (h2 && text(h2) && text(h2).length > 5) return text(h2);
    const clamp = card.querySelector('div[class*="line-clamp"]');
    if (clamp && text(clamp)) return text(clamp);
    const img = card.querySelector('img[alt]');
    if (img && img.alt && img.alt.length > 5) return img.alt.trim();
    return null;
  }

  function findPriceText(card) {
    const off = card.querySelector('.a-price .a-offscreen');
    if (off) return text(off);
    const p13n = card.querySelector('[class*="p13n-sc-price"]');
    if (p13n) return text(p13n);
    const any = Array.from(card.querySelectorAll('span')).find((s) =>
      /£\s?\d/.test(s.textContent)
    );
    return any ? text(any) : null;
  }

  const priceValue = (s) => {
    if (!s) return null;
    const m = s.replace(/,/g, '').match(/£\s?(\d+(?:\.\d{1,2})?)/);
    return m ? parseFloat(m[1]) : null;
  };

  function findRating(card) {
    const alt = card.querySelector('.a-icon-alt, [class*="a-icon-alt"]');
    if (alt) {
      const m = text(alt).match(/([\d.]+)\s*out of 5/i);
      if (m) return parseFloat(m[1]);
    }
    const aria = card.querySelector('[aria-label*="out of 5"]');
    if (aria) {
      const m = aria.getAttribute('aria-label').match(/([\d.]+)\s*out of 5/i);
      if (m) return parseFloat(m[1]);
    }
    return null;
  }

  function findReviews(card) {
    const cand = Array.from(card.querySelectorAll('span, a')).find((s) =>
      /^[\d,]{1,12}$/.test(s.textContent.trim())
    );
    if (!cand) return null;
    const n = parseInt(cand.textContent.trim().replace(/,/g, ''), 10);
    return Number.isFinite(n) ? n : null;
  }

  function findRank(card) {
    const badge = card.querySelector('.zg-bdg-text, [class*="zg-bdg"]');
    if (!badge) return null;
    const m = text(badge).match(/#?(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  }

  function pageContext() {
    const u = location.href;
    let listType = 'other';
    if (/movers-and-shakers/.test(u)) listType = 'movers_and_shakers';
    else if (/new-releases/.test(u)) listType = 'new_releases';
    else if (/bestsellers|\/zgbs\//.test(u)) listType = 'best_sellers';
    else if (/\/s\?/.test(u)) listType = 'search_results';
    const nodeMatch = u.match(/\/(\d{6,})\//);
    return {
      listType,
      nodeId: nodeMatch ? nodeMatch[1] : null,
      heading: text(document.querySelector('h1')) || document.title,
      url: u.split('?')[0]
    };
  }

  function cards() {
    const sels = [
      'div[data-component-type="s-search-result"]',
      'div[id^="gridItemRoot"]',
      '.zg-grid-general-faceout',
      '.p13n-sc-uncoverable-faceout',
      '[data-asin]:not([data-asin=""])'
    ];
    const out = new Set();
    sels.forEach((s) => document.querySelectorAll(s).forEach((el) => out.add(el)));
    return Array.from(out);
  }

  function harvest(band) {
    const ctx = pageContext();
    const byAsin = new Map();
    let filteredOut = 0;

    cards().forEach((card) => {
      const asin = findAsin(card);
      if (!asin) return;
      const title = findTitle(card);
      if (!title) return;

      const priceText = findPriceText(card);
      const price = priceValue(priceText);

      if (price !== null && band) {
        if (band.min !== null && price < band.min) { filteredOut++; return; }
        if (band.max !== null && price > band.max) { filteredOut++; return; }
      }

      const rec = {
        asin,
        title,
        price,
        priceText,
        priceKnown: price !== null,
        rating: findRating(card),
        reviews: findReviews(card),
        rank: findRank(card),
        amazonUrl: 'https://www.amazon.co.uk/dp/' + asin,
        listType: ctx.listType,
        nodeId: ctx.nodeId,
        node: ctx.heading,
        sourceUrl: ctx.url
      };
      const score = (r) => Object.values(r).filter((v) => v !== null).length;
      const prev = byAsin.get(asin);
      if (!prev || score(rec) > score(prev)) byAsin.set(asin, rec);
    });

    return { items: Array.from(byAsin.values()), filteredOut };
  }

  // ---------- storage ----------

  const get = (keys) => new Promise((r) => chrome.storage.local.get(keys, r));
  const set = (o) => new Promise((r) => chrome.storage.local.set(o, r));

  async function addToBasket(items) {
    const o = await get([K.items]);
    const map = new Map((o[K.items] || []).map((i) => [i.asin + '|' + i.listType, i]));
    items.forEach((i) => map.set(i.asin + '|' + i.listType, i));
    const merged = Array.from(map.values());
    await set({ [K.items]: merged });
    return merged.length;
  }

  async function buildPayload() {
    const o = await get([K.items, K.cat, K.band, K.kw]);
    const items = o[K.items] || [];
    const cat = nhCategory(o[K.cat]) || null;
    const band = nhBand(o[K.band] || 'any');

    const byList = {};
    items.forEach((i) => { byList[i.listType] = (byList[i.listType] || 0) + 1; });

    return {
      request: 'Amazon UK niche research',
      marketplace: 'amazon.co.uk',
      generatedAt: new Date().toISOString(),
      selection: {
        category: cat ? cat.label : null,
        categorySlug: cat ? cat.slug : null,
        joinsLowPriceFba2027: cat ? cat.lowPriceFba2027 : null,
        priceBand: band.label,
        priceMin: band.min,
        priceMax: band.max,
        keyword: o[K.kw] || null
      },
      googleBrief: [
        'Research this category and price band for UK demand heading into the next two quarters.',
        'Cover: which sub-niches are growing, which brands have real UK trade distribution',
        '(so they can be bought wholesale rather than private-labelled), seasonality and buying',
        'windows, and any regulatory or FBA restrictions (hazmat, aerosols, CE/UKCA, gating).',
        'Flag anything where the 15 Jan 2027 Low-Price FBA change to £20 alters the economics.'
      ].join(' '),
      totals: { items: items.length, byListType: byList },
      items
    };
  }

  // ---------- UI ----------

  const panel = document.createElement('div');
  panel.id = 'aw-panel'; panel.hidden = true;
  panel.innerHTML = `
    <div id="aw-head">
      <span id="aw-title">Acc Warmer</span>
      <span id="aw-min" title="collapse">—</span>
    </div>
    <div id="aw-body">
      <div id="aw-sel"></div>
      <div id="aw-count">0 saved</div>
      <button id="aw-grab" class="aw-btn aw-primary">Harvest this page</button>
      <button id="aw-copy" class="aw-btn">Copy all JSON</button>
      <button id="aw-clear" class="aw-btn aw-quiet">Clear basket</button>
      <button id="aw-end" class="aw-btn aw-quiet">End session (hide panel)</button>
      <div id="aw-msg"></div>
    </div>`;
  document.documentElement.appendChild(panel);

  const $ = (s) => panel.querySelector(s);
  const msg = (t, ok = true) => {
    $('#aw-msg').textContent = t;
    $('#aw-msg').className = ok ? 'aw-ok' : 'aw-err';
    setTimeout(() => ($('#aw-msg').textContent = ''), 5000);
  };

  async function refresh() {
    const o = await get([K.items, K.cat, K.band, K.on]);
    panel.hidden = !o[K.on];
    const items = o[K.items] || [];
    const cat = nhCategory(o[K.cat]);
    const band = nhBand(o[K.band] || 'any');
    $('#aw-sel').textContent =
      (cat ? cat.label : 'No category set') + ' · ' + band.label.split('  (')[0];
    $('#aw-count').textContent =
      items.length + ' saved · ' + new Set(items.map((i) => i.listType)).size + ' list type(s)';
  }

  $('#aw-min').addEventListener('click', () => {
    const b = $('#aw-body');
    b.style.display = b.style.display === 'none' ? 'block' : 'none';
  });

  $('#aw-grab').addEventListener('click', async () => {
    const o = await get([K.band]);
    const band = nhBand(o[K.band] || 'any');
    const { items, filteredOut } = harvest(band);
    if (!items.length) {
      msg(filteredOut ? filteredOut + ' found but all outside the price band' : 'Nothing found. Is this a list page?', false);
      return;
    }
    const total = await addToBasket(items);
    await refresh();
    msg('Harvested ' + items.length + (filteredOut ? ' (' + filteredOut + ' out of band)' : '') + ' · basket ' + total);
  });

  $('#aw-copy').addEventListener('click', async () => {
    const payload = await buildPayload();
    if (!payload.totals.items) { msg('Basket is empty', false); return; }
    const json = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      msg('Copied ' + payload.totals.items + ' items · paste into Claude');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = json;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      msg('Copied (fallback) ' + payload.totals.items + ' items');
    }
  });

  $('#aw-clear').addEventListener('click', async () => {
    await set({ [K.items]: [] });
    await refresh();
    msg('Basket cleared');
  });

  $('#aw-end').addEventListener('click', async () => { await set({ [K.on]: false }); });

  // ---------- automatic run (Start in the popup) ----------
  // One visible tab, the three lists in turn: on each page it scrolls to every item and outlines it while reading,
  // so you can watch and note what you like. Then page 2, then the next list, all in the same tab.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ORDER = [['movers_and_shakers', 'movers-and-shakers'], ['new_releases', 'new-releases'], ['best_sellers', 'bestsellers']];
  const stillOn = async () => { const r = (await get(['aw_run'])).aw_run; return r && r.active; };
  async function loadAll() { // Amazon loads the second half of each list as you scroll down
    let last = -1;
    for (let i = 0; i < 14; i++) { const n = cards().length; if (n === last && i > 2) break; last = n; window.scrollBy(0, Math.max(600, window.innerHeight * 0.9)); await sleep(800); }
    window.scrollTo({ top: 0, behavior: 'smooth' }); await sleep(800);
  }
  async function walk() { // the part you watch: each item scrolled into view and outlined in turn
    const list = cards().filter((c) => findAsin(c) && findTitle(c)); let n = 0;
    for (const c of list) {
      if (!(await stillOn())) return false;
      n++; c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('aw-reading');
      $('#aw-msg').textContent = 'Reading ' + n + ' of ' + list.length; $('#aw-msg').className = 'aw-ok';
      await sleep(900); c.classList.remove('aw-reading'); c.classList.add('aw-read');
    }
    return true;
  }
  // ---------- product pages: the details you can't see on a list ----------
  const isProduct = () => /\/(dp|gp\/product)\/[A-Z0-9]{10}/.test(location.pathname);
  const robot = () => /robot check|enter the characters you see/i.test(document.title + ' ' + (document.body ? document.body.innerText.slice(0, 400) : '')) || !!document.querySelector('form[action*="validateCaptcha"]');
  function readProduct() {
    const t = (sel) => { const e = document.querySelector(sel); return e ? e.textContent.trim().replace(/\s+/g, ' ') : null; };
    const mark = (sel) => { const e = document.querySelector(sel); if (e) e.classList.add('aw-reading'); return e; };
    let bsr = null; // "Best Sellers Rank: #1,234 in Beauty (See Top 100) #12 in Face Serums"
    for (const row of document.querySelectorAll('#detailBulletsWrapper_feature_div li, #productDetails_detailBullets_sections1 tr, #productDetails_db_sections tr, #detailBullets_feature_div li')) {
      if (/best sellers rank/i.test(row.textContent)) { bsr = row.textContent.replace(/\s+/g, ' ').replace(/^.*?best sellers rank:?\s*/i, '').replace(/\(see top 100[^)]*\)/ig, '').trim(); row.classList.add('aw-reading'); break; } }
    const ranks = bsr ? [...bsr.matchAll(/#?([\d,]+)\s+in\s+([^#]+?)(?=\s*#|$)/g)].map((m) => ({ rank: +m[1].replace(/,/g, ''), in: m[2].trim() })) : [];
    const bought = t('#social-proofing-faceout-title-tk_bought, [id*="social-proofing-faceout-title"]'); mark('#social-proofing-faceout-title-tk_bought, [id*="social-proofing-faceout-title"]');
    const soldBy = t('#merchantInfoFeature_feature_div .offer-display-feature-text-message, #sellerProfileTriggerId, #merchant-info'); mark('#merchantInfoFeature_feature_div, #merchant-info');
    const shipsFrom = t('#fulfillerInfoFeature_feature_div .offer-display-feature-text-message');
    const others = t('#olpLinkWidget_feature_div, #buybox-see-all-buying-choices'); const om = others && others.match(/\((\d+)\)/);
    const priceText = t('#corePrice_feature_div .a-price .a-offscreen, #corePriceDisplay_desktop_feature_div .a-price .a-offscreen, #apex_desktop .a-price .a-offscreen, .a-price .a-offscreen');
    const rt = document.querySelector('#acrPopover'); const rating = rt && rt.getAttribute('title') ? parseFloat(rt.getAttribute('title')) : null;
    const rv = t('#acrCustomerReviewText'); const reviews = rv ? parseInt(rv.replace(/[^\d]/g, ''), 10) || null : null;
    const crumb = t('#wayfinding-breadcrumbs_feature_div li a, #wayfinding-breadcrumbs_container li a, #nav-subnav .nav-b'); // the top of the breadcrumb, e.g. "Beauty", "Grocery"
    return { title: t('#productTitle'), brand: t('#bylineInfo'), crumb, price: priceValue(priceText), priceText, bsr, ranks, mainRank: ranks[0] || null, boughtPastMonth: bought, soldBy, shipsFrom,
      amazonSells: /amazon/i.test((soldBy || '') + ' ' + (shipsFrom || '')) && /amazon/i.test(soldBy || ''), otherSellers: om ? +om[1] : null, rating, reviews, readAt: new Date().toISOString() };
  }
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && Object.keys(ch).some((k) => k.startsWith('aw_'))) refresh(); });
  // ---------- steps HubAIO asks for (it drives the run from the background, one tab) ----------
  function related() { // the items Amazon links from this product: "customers also bought", "related to this item", "frequently bought together"
    const out = new Map(); const here = (location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/) || [])[1];
    const boxes = document.querySelectorAll('[data-a-carousel-options], #sims-consolidated-1_feature_div, #sims-consolidated-2_feature_div, #purchase-sims-feature, #session-sims-feature, #sp_detail, #sp_detail2, #similarities_feature_div, #anonCarousel1, #rhf, #sims-fbt, [cel_widget_id*="sims"], [cel_widget_id*="sp_detail"]');
    for (const box of boxes) for (const a of box.querySelectorAll('a[href*="/dp/"], a[href*="/gp/product/"]')) {
      const m = a.href.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/); if (!m || m[1] === here || out.has(m[1])) continue;
      const card = a.closest('li, .a-carousel-card, [data-asin]') || a.parentElement; const pt = card && card.querySelector('.a-price .a-offscreen, .p13n-sc-price, [class*="p13n-sc-price"]');
      const title = (card && (card.querySelector('[class*="line-clamp"], .p13n-sc-truncate, img[alt]') || {})); 
      out.set(m[1], { asin: m[1], price: pt ? priceValue(pt.textContent) : null, title: (title.textContent || title.alt || '').trim().slice(0, 140) || null, from: box.id || box.getAttribute('cel_widget_id') || 'related' });
    }
    return [...out.values()];
  }
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (!m || !m.aw) return;
    (async () => {
      if (m.aw === 'status') { msg(m.text, m.ok !== false); return reply({ ok: true }); }
      if (m.aw === 'robot') return reply({ robot: robot() });
      if (m.aw === 'loadList') { await loadAll(); return reply({ n: cards().length }); }
      if (m.aw === 'outline') { const list = cards().filter((c) => findAsin(c) && findTitle(c)); const c = list[m.i]; if (!c) return reply({ done: true, n: list.length });
        list.forEach((x) => x.classList.remove('aw-reading')); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('aw-reading'); setTimeout(() => { c.classList.remove('aw-reading'); c.classList.add('aw-read'); }, 1100);
        msg('Reading ' + (m.i + 1) + ' of ' + list.length); return reply({ n: list.length }); }
      if (m.aw === 'harvest') { const r = harvest(nhBand(m.band || 'any')); return reply({ items: r.items, outOfBand: r.filteredOut, ctx: pageContext() }); }
      if (m.aw === 'product') { const d = readProduct(); return reply({ detail: d, related: related(), url: location.href, asin: (location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/) || [])[1] || null }); }
      reply({});
    })();
    return true;
  });
  refresh();
})();
