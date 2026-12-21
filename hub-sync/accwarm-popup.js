/* Acc Warmer (built from Niche Harvester): the controls, in HubAIO › Tools › Acc Warmer.
   Pick a category and price band, open Amazon UK's three trend lists, then harvest each page
   from the panel bottom-right and copy the JSON for Claude. Nothing here signs in or buys. */
(() => {
  const S = { cat: 'aw_cat', band: 'aw_band', kw: 'aw_kw', items: 'aw_items', timerEnd: 'aw_timer_end', on: 'aw_on' };
  const $ = (id) => document.getElementById(id);
  const get = (keys) => new Promise((res) => chrome.storage.local.get(keys, res));
  const set = (obj) => new Promise((res) => chrome.storage.local.set(obj, res));

  NH_CATEGORIES.forEach((c) => { const o = document.createElement('option'); o.value = c.slug; o.textContent = c.label + (c.lowPriceFba2027 ? '  ★' : ''); $('awCat').appendChild(o); });
  NH_PRICE_BANDS.forEach((b) => { const o = document.createElement('option'); o.value = b.id; o.textContent = b.label; $('awBand').appendChild(o); });

  const paintCatNote = () => { const c = nhCategory($('awCat').value); $('awCatNote').textContent = c && c.lowPriceFba2027 ? '★ Joins Low-Price FBA at £20 on 15 Jan 2027' : ''; };
  const paintBasket = (items) => {
    if (!items.length) { $('awBasket').textContent = 'Basket empty. Harvest from the panel on each Amazon page.'; return; }
    const lists = new Set(items.map((i) => i.listType));
    $('awBasket').textContent = 'Basket: ' + items.length + ' items across ' + lists.size + ' list type(s). Copy all JSON below, then paste into Claude.';
  };
  const save = () => set({ [S.cat]: $('awCat').value, [S.band]: $('awBand').value, [S.kw]: $('awKw').value.trim() });

  (async () => {
    const o = await get([S.cat, S.band, S.kw, S.items, S.timerEnd]);
    if (o[S.cat]) $('awCat').value = o[S.cat];
    if (o[S.band]) $('awBand').value = o[S.band];
    if (o[S.kw]) $('awKw').value = o[S.kw];
    paintCatNote(); paintBasket(o[S.items] || []);
  })();
  chrome.storage.onChanged.addListener((ch) => { if (ch[S.items]) paintBasket(ch[S.items].newValue || []); });

  $('awCat').addEventListener('change', () => { paintCatNote(); save(); });
  $('awBand').addEventListener('change', save);
  $('awKw').addEventListener('input', save);

  function paintRun(run) {
    if (!run) { $('awProg').hidden = true; $('awOpen').textContent = 'Start'; return; } $('awProg').hidden = false;
    const row = (l, v, ok) => '<div class="res-row"><span>' + l + '</span><span class="chip ' + (ok ? 'ok' : '') + '">' + v + '</span></div>';
    $('awProg').innerHTML = row('Best Sellers', run.listItems != null ? run.listItems + ' in your band' : run.active ? 'Reading…' : 'Not done', run.listItems != null) +
      row('Products read', (run.products || 0) + (run.count ? ' of ' + run.count : '') + (run.offCat ? ' · ' + run.offCat + ' outside category skipped' : '') + (run.queue && run.queue.length && run.phase === 'amazon' ? ' · ' + run.queue.length + ' lined up' : ''), run.products > 0) +
      row('Google', (run.googleTotal ? 'item ' + (run.googleItem || 0) + ' of ' + run.googleTotal + ' · ' : '') + (run.googlePages || 0) + ' pages read', run.googlePages > 0) +
      '<div class="dim" style="font-size:12px">' + (run.stopped ? '<span style="color:var(--warn,#e8b65a)">' + run.stopped + '</span>' : run.active ? (run.status || 'Working…') : run.finishedAt ? 'Finished ' + new Date(run.finishedAt).toLocaleTimeString('en-GB').slice(0, 5) + '. Copy the JSON for your notes.' : 'Stopped.') + '</div>';
    $('awOpen').textContent = run.active ? 'Running… (press to stop)' : 'Start';
  }
  get(['aw_run']).then((o) => paintRun(o.aw_run));
  chrome.storage.onChanged.addListener((ch) => { if (ch.aw_run) paintRun(ch.aw_run.newValue); });

  // starts a run (or Google only) and only says it's running once HubAIO has really started it
  async function launch(extra, again) {
    await save();
    $('awStatus').textContent = 'Starting…';
    // a new HubAIO on disk but the old one still running behind it: restart into the new one first
    const bg = await new Promise((ok) => { const t = setTimeout(() => ok(null), 3000); chrome.runtime.sendMessage({ type: 'awVersion' }, (r) => { clearTimeout(t); ok(chrome.runtime.lastError ? null : r); }); });
    let disk = null; try { disk = (await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json()).version; } catch (e) { }
    if (!bg || !bg.aw || (disk && bg.v !== disk)) { $('awStatus').textContent = 'HubAIO is finishing an update (' + ((bg && bg.v) || 'old') + ' → ' + (disk || 'new') + '). It restarts now: open HubAIO again in 5 seconds and press ' + again + '.'; setTimeout(() => chrome.runtime.reload(), 1200); return; }
    const cfg = Object.assign({ cat: $('awCat').value, band: $('awBand').value, kw: $('awKw').value.trim(), count: Math.max(1, Math.min(500, parseInt($('awCount').value, 10) || 20)), google: $('awGoogle').checked }, extra);
    const res = await new Promise((ok) => { const t = setTimeout(() => ok(null), 5000); chrome.runtime.sendMessage({ type: 'awStart', cfg }, (r) => { clearTimeout(t); ok(chrome.runtime.lastError ? null : r); }); });
    if (!res) { $('awStatus').textContent = 'HubAIO didn\'t answer. Reload HubAIO in chrome://extensions, then press ' + again + ' again.'; return; }
    if (res.error) { $('awStatus').textContent = res.error; return; }
    setTimeout(async () => { const r = (await get(['aw_run'])).aw_run; $('awStatus').textContent = r && r.active ? 'Running in the tab it just opened (HubAIO ' + bg.v + '). Watch it go.' : (r && (r.stopped || r.status)) || 'It didn\'t start. Press ' + again + ' again.'; }, 2500);
  }
  $('awOpen').addEventListener('click', async () => {
    const cur = (await get(['aw_run'])).aw_run;
    if (cur && cur.active) { cur.active = false; cur.stopped = 'Stopped. What it read is in the basket.'; await set({ aw_run: cur }); return; }
    await launch({}, 'Start');
  });

  $('awCopy').addEventListener('click', async () => {
    const o = await get([S.items, S.cat, S.band, S.kw]); const items = o[S.items] || [];
    if (!items.length) { $('awStatus').textContent = 'The basket is empty.'; return; }
    const cat = nhCategory(o[S.cat]) || null; const band = nhBand(o[S.band] || 'any'); const byList = {};
    items.forEach((i) => { byList[i.listType] = (byList[i.listType] || 0) + 1; });
    const payload = { request: 'Amazon UK niche research', marketplace: 'amazon.co.uk', generatedAt: new Date().toISOString(),
      selection: { category: cat ? cat.label : null, categorySlug: cat ? cat.slug : null, joinsLowPriceFba2027: cat ? cat.lowPriceFba2027 : null, priceBand: band.label, priceMin: band.min, priceMax: band.max, keyword: o[S.kw] || null },
      googleBrief: 'Research this category and price band for UK demand heading into the next two quarters. Cover: which sub-niches are growing, which brands have real UK trade distribution (so they can be bought wholesale rather than private-labelled), seasonality and buying windows, and any regulatory or FBA restrictions (hazmat, aerosols, CE/UKCA, gating). Flag anything where the 15 Jan 2027 Low-Price FBA change to £20 alters the economics.',
      totals: { items: items.length, byListType: byList }, items };
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2)); $('awStatus').textContent = 'Copied ' + items.length + ' items. Paste into Claude.';
  });
  $('awGoogleNow').addEventListener('click', async () => { // Google only, read in one tab like the end of a run
    const cur = (await get(['aw_run'])).aw_run; if (cur && cur.active) { $('awStatus').textContent = 'A run is going: stop it first.'; return; }
    await launch({ google: true, googleOnly: true }, 'Google the items it read');
  });


  get(['aw_google_on']).then((o) => { $('awGoogle').checked = o.aw_google_on !== false; });
  get(['aw_count']).then((o) => { if (o.aw_count) $('awCount').value = o.aw_count; });
  $('awCount').addEventListener('input', () => set({ aw_count: parseInt($('awCount').value, 10) || 0 }));
  $('awGoogle').addEventListener('change', () => set({ aw_google_on: $('awGoogle').checked }));
  $('awClear').addEventListener('click', async () => { await set({ [S.items]: [], aw_run: null }); $('awStatus').textContent = 'Basket cleared.'; });

  $('awSearch').addEventListener('click', async () => {
    await save();
    const kw = $('awKw').value.trim();
    if (!kw) { $('awStatus').textContent = 'Type a keyword first.'; return; }
    await set({ [S.on]: true });
    const b = nhBand($('awBand').value);
    let url = 'https://www.amazon.co.uk/s?k=' + encodeURIComponent(kw);
    if (b.min !== null || b.max !== null) { const lo = Math.round((b.min ?? 0) * 100); const hi = b.max === null ? '' : Math.round(b.max * 100); url += '&rh=' + encodeURIComponent('p_36:' + lo + '-' + hi); }
    chrome.tabs.create({ url, active: true });
    $('awStatus').textContent = 'Opened filtered search.';
  });

  const show = (v) => { document.querySelectorAll('body > .wrap').forEach((w) => { w.hidden = true; }); (v === 'aw' ? $('awView') : $('toolsView')).hidden = false; };
  window.__awShow = () => show('aw');
  $('awBack').addEventListener('click', () => show('tools'));
})();
