/* Acc Warmer run, driven from HubAIO's background in ONE tab you can watch.
   1. Amazon: Best Sellers for your category, scrolled slowly; the top in-band best sellers are opened, each product page
      scrolled slowly top to bottom and read; the items Amazon links from it ("customers also bought" etc.) join the queue,
      so the research follows items, not categories, until the time you picked is used.
   2. Google: each item it read on Amazon searched by name in the same tab, results scrolled slowly, then the top results opened one at a time and
      scrolled slowly to the bottom.
   Only items in the category you picked are read and followed (checked from each item's breadcrumb / Best Sellers Rank).
   Cookie pop-ups are accepted on each page so the page you're reading isn't greyed out.
   Every step has a time limit, so a page that hangs is skipped rather than stopping the run. A robot check stops it. */
const AW = (() => {
  const SEEDS = 5, PER_PRODUCT_RELATED = 6, GOOGLE_PER_QUERY = 2, STEP = 260, STEP_MS = 1400;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = (k) => chrome.storage.local.get(k); const set = (o) => chrome.storage.local.set(o);
  let ctl = null; // the run in progress; a new Start (or Stop then Start) retires the old one at its next check
  const run = async () => (await get('aw_run')).aw_run || null;
  const patch = async (o) => { const r = await run(); if (!r) return null; Object.assign(r, o); await set({ aw_run: r }); return r; };
  const live = async (c) => { if (c && c.stop) return false; const r = await run(); return !!(r && r.active); };
  async function say(tab, text, ok = true) { await patch({ status: text }); try { await chrome.tabs.sendMessage(tab, { aw: 'status', text, ok }); } catch (e) { } }
  async function go(tab, url, ms = 30000) { // load a page in the run's tab and wait for it (time-limited)
    await chrome.tabs.update(tab, { url });
    const t0 = Date.now(); await sleep(800);
    while (Date.now() - t0 < ms) { try { const t = await chrome.tabs.get(tab); if (t.status === 'complete') break; } catch (e) { return false; } await sleep(500); }
    await sleep(1200);
    try { const t = await chrome.tabs.get(tab); if (/^chrome-error:/.test(t.url || '')) return false;
      if (t.status !== 'complete') { // still "loading" (often a hidden frame that never finishes): fine if the page itself is there
        const ready = await Promise.race([chrome.scripting.executeScript({ target: { tabId: tab }, func: () => document.readyState, injectImmediately: true }).then((x) => x && x[0] && x[0].result).catch(() => null), sleep(5000).then(() => null)]);
        if (ready !== 'interactive' && ready !== 'complete') return false; } // didn't load: skip it
    } catch (e) { return false; }
    await acceptCookies(tab);
    return true;
  }
  // cookie / consent pop-ups: accepted on each page so nothing greys out the page you're reading (you asked for accept)
  function acceptCookiesInPage() {
    const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
    const ids = ['#sp-cc-accept', '#onetrust-accept-btn-handler', '#accept-recommended-btn-handler', '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll', '#CybotCookiebotDialogBodyButtonAccept', '#didomi-notice-agree-button', '#truste-consent-button', '#L2AGLb', 'button[aria-label="Accept all"]', '.qc-cmp2-summary-buttons button[mode="primary"]', '.fc-cta-consent', '.cky-btn-accept', '#cookie-accept', '#accept-cookies', '.cc-allow', '.cc-accept', '.js-accept-cookies', 'button[data-testid="uc-accept-all-button"]', '#uc-btn-accept-banner', '.osano-cm-accept-all', '.iubenda-cs-accept-btn', '.cmplz-accept', '#wt-cli-accept-all-btn', '.sp_choice_type_11'];
    for (const q of ids) { const b = document.querySelector(q); if (vis(b)) { b.click(); return q; } }
    const WORDS = /^\s*(accept all( cookies)?|accept( cookies)?|allow all( cookies)?|allow cookies|i accept|agree( and (close|continue|proceed))?|i agree|accept & (close|continue)|got it|ok(ay)?,? (got it|i understand)?)\s*$/i;
    const ZONE = /cookie|consent|gdpr|privacy|cmp|banner|notice/i;
    for (const b of document.querySelectorAll('button, a[role="button"], [role="button"], input[type="button"], input[type="submit"]')) {
      const label = (b.innerText || b.value || b.getAttribute('aria-label') || '').trim(); if (!label || label.length > 40 || !WORDS.test(label) || !vis(b)) continue;
      let z = b, inZone = location.hostname.startsWith('consent.'); for (let i = 0; i < 8 && z && !inZone; i++, z = z.parentElement) inZone = ZONE.test((z.id || '') + ' ' + (typeof z.className === 'string' ? z.className : '') + ' ' + (z.getAttribute && (z.getAttribute('aria-label') || '')));
      if (inZone) { b.click(); return label; }
    }
    return null;
  }
  async function acceptCookies(tab) {
    for (let k = 0; k < 2; k++) {
      let hit = null; try { const res = await Promise.race([chrome.scripting.executeScript({ target: { tabId: tab, allFrames: true }, func: acceptCookiesInPage, injectImmediately: true }), sleep(6000).then(() => null)]); /* a hidden frame that never finishes loading mustn't hold the run up */ hit = (res || []).map((x) => x && x.result).find(Boolean); } catch (e) { }
      if (hit) { await sleep(1500); const t0 = Date.now(); while (Date.now() - t0 < 15000) { try { if ((await chrome.tabs.get(tab)).status === 'complete') break; } catch (e) { return; } await sleep(500); } return; } // accepted (Google's consent page then goes on to the search)
      await sleep(1500); // some banners show a moment after the page
    }
  }
  // the Google search for an item read on Amazon: its brand and the first words of its title
  function gQuery(title, brand) {
    const b = String(brand || '').replace(/^(visit the|brand:)\s*/i, '').replace(/\s+store$/i, '').trim();
    let t = String(title || '').replace(/\s+/g, ' ').trim(); const cut = t.search(/\s[,|–—(\[]|[,.;]\s|\s-\s/); if (cut > 15) t = t.slice(0, cut);
    t = t.split(' ').slice(0, 10).join(' ');
    if (b && b.split(' ').length <= 3 && !t.toLowerCase().includes(b.toLowerCase())) t = b + ' ' + t; // a short brand name only, not a store slogan
    return t;
  }
  const gUrl = (q) => 'https://www.google.co.uk/search?q=' + encodeURIComponent(q) + '&hl=en-GB&gl=uk';
  async function ask(tab, m, ms = 20000) { // a step in the page, time-limited
    return Promise.race([chrome.tabs.sendMessage(tab, m).catch(() => null), sleep(ms).then(() => null)]);
  }
  async function exec(tab, func, args = []) { try { const [x] = await chrome.scripting.executeScript({ target: { tabId: tab }, func, args, injectImmediately: true }); return x && x.result; } catch (e) { return null; } }
  async function slowScroll(c, tab, maxMs, mark, fill) { // reads down the page at a pace you can follow, in short steps
    await exec(tab, () => window.scrollTo({ top: 0, behavior: 'smooth' })); await sleep(1500);
    const t0 = Date.now(); let step = STEP;
    if (fill) { // spread the page over the whole reading time, then stay at the bottom until it is up
      const dist = await exec(tab, () => document.documentElement.scrollHeight - window.innerHeight) || 0;
      step = Math.max(40, Math.min(STEP, Math.ceil(dist / Math.max(1, (maxMs - 1500) / STEP_MS))));
    }
    while (Date.now() - t0 < maxMs) {
      if (!(await live(c))) return;
      const r = await exec(tab, (step, mark) => {
        window.scrollBy({ top: step, behavior: 'smooth' });
        if (mark) { const y = window.innerHeight / 2; const el = document.elementFromPoint(window.innerWidth / 2, y); const h = el && el.closest('h1,h2,h3,h4,li,p,tr'); // the bit being read: a soft outline
          document.querySelectorAll('.aw-reading-x').forEach((x) => { x.classList.remove('aw-reading-x'); x.style.outline = ''; });
          if (h && h.textContent.trim().length > 20) { h.classList.add('aw-reading-x'); h.style.outline = '2px solid rgba(210,176,113,.8)'; h.style.outlineOffset = '3px'; } }
        return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 30;
      }, [step, !!mark]);
      if (r === null) break;
      if (r === true) { if (fill) { while (Date.now() - t0 < maxMs) { if (!(await live(c))) return; await sleep(1000); } } break; } // stays on the page, checking each second so Stop works and HubAIO stays awake
      await sleep(STEP_MS);
    }
    await exec(tab, () => document.querySelectorAll('.aw-reading-x').forEach((x) => { x.classList.remove('aw-reading-x'); x.style.outline = ''; }));
  }
  async function addItems(items, extra = {}) { // the basket: one entry per ASIN, details merged in
    const all = (await get('aw_items')).aw_items || []; const by = new Map(all.map((i) => [i.asin, i]));
    for (const it of items) { const cur = by.get(it.asin); if (cur) Object.assign(cur, Object.fromEntries(Object.entries({ ...it, ...extra }).filter(([, v]) => v != null))); else { const n = { ...it, ...extra }; all.push(n); by.set(it.asin, n); } }
    await set({ aw_items: all }); return all.length;
  }
  const inBand = (price, band) => price == null || ((band.min == null || price >= band.min) && (band.max == null || price <= band.max));
  async function robotStop(tab, where) { const r = await ask(tab, { aw: 'robot' }, 5000); if (r && r.robot) { await patch({ active: false, stopped: where + ' showed a robot check. Sort it out yourself, then press Start again.' }); return true; } return false; }

  function begin(cfg) { // called by the popup's Start: answers straight away, the run carries on by itself
    if (ctl) ctl.stop = true;
    const c = ctl = { stop: false };
    const keep = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000); // keeps HubAIO's background awake through long reads
    try { chrome.power.requestKeepAwake('display'); } catch (e) { } // the computer and its screen stay awake while a run is going
    start(cfg, c).finally(() => { clearInterval(keep); if (ctl === null || ctl === c) { try { chrome.power.releaseKeepAwake(); } catch (e) { } } }); // run over: normal sleep again
    return { ok: true };
  }
  async function start(cfg, c) {
    try {
      const band = nhBand(cfg.band || 'any'); const cat = nhCategory(cfg.cat);
      const prev = await run(); let tab = null; // the last run's tab, if it's still open, is reused: one tab
      if (prev && prev.tab) { try { await chrome.tabs.update(prev.tab, { active: true }); tab = prev.tab; } catch (e) { } }
      if (!tab) tab = (await chrome.tabs.create({ url: 'about:blank', active: true })).id;
      await set({ aw_on: true, aw_run: { active: true, phase: 'amazon', tab, tabs: [tab], startedAt: new Date().toISOString(), cat: cfg.cat, band: cfg.band, count: cfg.count || 20, products: 0, googlePages: 0, queue: [], seen: [], status: 'Opening Best Sellers…', googleOn: cfg.google !== false, itemsRead: [] } });
      if (!cfg.googleOnly) {
      // 1. Best Sellers, scrolled and read
      await go(tab, nhListUrl('bestsellers', cfg.cat));
      if (await robotStop(tab, 'Amazon')) return;
      await say(tab, 'Loading the Best Sellers list…'); await ask(tab, { aw: 'loadList' }, 30000);
      for (let i = 0; i < 100; i++) { if (!(await live(c))) return; const r = await ask(tab, { aw: 'outline', i }, 5000); if (!r || r.done) break; await sleep(1100); }
      const h = await ask(tab, { aw: 'harvest', band: cfg.band }, 10000) || { items: [] };
      await addItems(h.items || []);
      const seeds = (h.items || []).slice().sort((a, b) => (a.rank || 999) - (b.rank || 999)).slice(0, SEEDS).map((i) => i.asin);
      // the rest of the best sellers in band are kept back in case the linked items run dry
      const reserve = (h.items || []).slice().sort((a, b) => (a.rank || 999) - (b.rank || 999)).map((i) => i.asin).filter((a) => !seeds.includes(a));
      await patch({ queue: seeds, seen: seeds.slice(), reserve, listItems: (h.items || []).length });
      await say(tab, (h.items || []).length + ' best sellers in your band · opening the top ' + seeds.length);
      // 2. item to item, until the time is used
      // a set number of items
      const want = cfg.count > 0 ? cfg.count : 20;
      while (await live(c)) {
        let r = await run();
        if (r.products >= want) break;
        if (!r.queue.length && (r.reserve || []).length) { await patch({ queue: r.reserve.slice(0, SEEDS), reserve: r.reserve.slice(SEEDS), seen: [...r.seen, ...r.reserve.slice(0, SEEDS)] }); r = await run(); }
        if (!r.queue.length) { await patch({ status: 'Ran out of items to follow after ' + r.products + ' of ' + want }); break; }
        const asin = r.queue[0]; await patch({ queue: r.queue.slice(1) });
        if (!(await go(tab, 'https://www.amazon.co.uk/dp/' + asin))) { await patch({ products: r.products, skipped: (r.skipped || 0) + 1 }); continue; }
        if (await robotStop(tab, 'Amazon')) return;
                const h = await exec(tab, () => document.documentElement.scrollHeight) || 0;
        const readMs = Math.round(Math.min(120, Math.max(40, 40 + (h - 4000) / 150)) * 1000); // 40s, plus 1s per extra screenful-ish of page, at most 120s
        if (cat) { const q = await ask(tab, { aw: 'product' }, 10000); const d0 = q && q.detail; // its category first: an item outside yours isn't read or followed
          if (d0 && !nhInCategory(cat, [d0.crumb, d0.mainRank && d0.mainRank.in])) { await say(tab, 'Not in ' + cat.label + ' (' + (d0.crumb || (d0.mainRank && d0.mainRank.in) || '?') + '): skipped, not counted'); await sleep(2500); await patch({ offCat: ((await run()).offCat || 0) + 1 }); continue; } }
        await say(tab, 'Product ' + (r.products + 1) + ' of ' + want + ' · reading for ' + Math.round(readMs / 1000) + 's');
        await slowScroll(c, tab, readMs, false, true);
        const p = await ask(tab, { aw: 'product' }, 10000);
        if (p && p.detail) {
          const d = p.detail; await addItems([{ asin, title: d.title, price: d.price, priceText: d.priceText, url: 'https://www.amazon.co.uk/dp/' + asin, listType: r.products < SEEDS ? 'best_sellers' : 'followed', category: cat ? cat.label : null }], { detail: d });
          r = await run(); const seen = new Set(r.seen); if (d.title) await patch({ itemsRead: [...(r.itemsRead || []), { asin, title: d.title, q: gQuery(d.title, d.brand) }] }); r = await run();
          const next = (p.related || []).filter((x) => !seen.has(x.asin) && inBand(x.price, band)).slice(0, PER_PRODUCT_RELATED);
          await addItems(next.map((x) => ({ asin: x.asin, title: x.title, price: x.price, url: 'https://www.amazon.co.uk/dp/' + x.asin, listType: 'linked', via: asin })));
          await patch({ products: r.products + 1, queue: [...r.queue, ...next.map((x) => x.asin)].slice(0, 300), seen: [...r.seen, ...next.map((x) => x.asin)] });
        } else await patch({ products: r.products + 1, skipped: (r.skipped || 0) + 1 }); // the page didn't answer in time: on to the next
      }
      }
      // 3. Google, the same tab
      const r0 = await run(); if (!r0 || !r0.active) return;
      if (r0.googleOn === false) { await patch({ active: false, phase: 'done', finishedAt: new Date().toISOString(), status: 'Finished' }); return; }
      let list = r0.itemsRead || [];
      if (cfg.googleOnly) { // Google only: the items Acc Warmer read on Amazon most recently (in this category)
        const all = ((await get('aw_items')).aw_items || []).filter((i) => i.detail && i.detail.title && (!cat || !i.category || i.category === cat.label));
        all.sort((a, b) => String(b.detail.readAt || '').localeCompare(String(a.detail.readAt || '')));
        list = all.slice(0, cfg.count || 20).map((i) => ({ asin: i.asin, title: i.detail.title, q: gQuery(i.detail.title, i.detail.brand) }));
      }
      if (!list.length) { await patch({ active: false, phase: 'done', finishedAt: new Date().toISOString(), status: 'No items to search on Google yet: press Start to read some on Amazon first.' }); return; }
      await patch({ phase: 'google', status: 'Google: searching the ' + list.length + ' items it read', googleTotal: list.length });
      for (let gi = 0; gi < list.length; gi++) {
        const it = list[gi]; const q = gUrl(it.q);
        if (!(await live(c))) return;
        await patch({ googleItem: gi + 1, status: 'Google ' + (gi + 1) + ' of ' + list.length + ': ' + it.q });
        if (!(await go(tab, q))) continue;
        await patch({ status: 'Google ' + (gi + 1) + ' of ' + list.length + ': reading the results for ' + it.q });
        const blocked = await exec(tab, () => /unusual traffic|not a robot|recaptcha/i.test(document.body ? document.body.innerText.slice(0, 2000) : '') || location.pathname.startsWith('/sorry'));
        if (blocked) { await patch({ active: false, stopped: 'Google showed a "not a robot" check. Sort it out yourself, then press Google the items it read.' }); return; }
        await slowScroll(c, tab, 25000, true);
        const links = await exec(tab, (n) => { // the ordinary results (not ads, not Amazon / YouTube / Google's own pages), whichever way Google lays them out
          const real = (href) => { try { const u = new URL(href, location.href);
            if (/(^|\.)google\./.test(u.hostname) && u.pathname === '/url') { const q = u.searchParams.get('q') || u.searchParams.get('url'); return q && /^https?:/.test(q) ? q : null; } // Google's redirect wrapper: the real address
            if (u.pathname === '/aclk' || /googleadservices|doubleclick/.test(u.hostname)) return null; // ads are left alone
            return /^https?:/.test(u.href) ? u.href : null; } catch (e) { return null; } };
          const skip = /(^|\.)(google\.[a-z.]+|youtube\.com|youtu\.be|amazon\.[a-z.]+|gstatic\.com|googleusercontent\.com|googleadservices\.com|doubleclick\.net)$/i;
          const root = document.querySelector('#rso') || document.querySelector('#search') || document.querySelector('#main') || document.body;
          let anchors = [...root.querySelectorAll('a h3, a [role="heading"]')].map((h) => h.closest('a'));
          if (!anchors.length) anchors = [...root.querySelectorAll('a[href]')].filter((a) => (a.innerText || '').trim().length > 20);
          const out = [];
          for (const a of anchors) { if (!a || a.closest('[data-text-ad], #tads, #bottomads')) continue; const u = real(a.getAttribute('href') || a.href); if (!u) continue;
            let h; try { h = new URL(u).hostname; } catch (e) { continue; } if (skip.test(h) || out.includes(u)) continue; out.push(u); if (out.length >= n) break; }
          return out;
        }, [GOOGLE_PER_QUERY]) || [];
        if (!links.length) { await say(tab, 'Google ' + (gi + 1) + ' of ' + list.length + ': no supplier sites in these results, next item'); await sleep(2500); }
        for (const u of links) {
          if (!(await live(c))) return;
          if (!(await go(tab, u, 25000))) continue; await patch({ status: 'Google: reading ' + new URL(u).hostname });
          await slowScroll(c, tab, 45000, true);
          const r = await run(); await patch({ googlePages: (r.googlePages || 0) + 1, read: [...(r.read || []), u] });
        }
      }
      await patch({ active: false, phase: 'done', finishedAt: new Date().toISOString(), status: 'Finished' });
    } catch (e) { await patch({ active: false, stopped: 'Stopped: ' + (e && e.message || e) }); }
    finally { if (ctl === c) ctl = null; }
  }
  return { begin, busy: () => !!ctl };
})();
