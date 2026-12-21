/* HubAIO Tools: the Lewi AIO tools, injected into the current tab on demand.
   Nothing runs until you press Run. Each tool draws its own panel on the page.
   The Subscribe & Save tool is also a content script on S&S pages so its safe
   mode can resume after a reload; its queue lives in that tab's sessionStorage,
   so HubAIO's background sync tabs can never pick a cancel run up. */
(() => {
  const STORES = /^www\.amazon\.(co\.uk|de|fr|it|es)$/;
  const TOOLS = [
    { group: 'Research', key: 'accwarm', name: 'Acc Warmer', view: true,
      desc: 'Pick a category and price band, open Amazon UK\'s Movers & Shakers, New Releases and Best Sellers in one go, harvest each page into a basket and copy it as JSON for Claude to research.',
      need: 'Any page', test: () => true },
    { group: 'Buying', key: 'percy', name: 'Prep Extractor', file: 'tools/percy.js',
      desc: 'Reads every Not Yet Dispatched order into a prep sheet, with a completeness check at the end.',
      need: 'Your Orders → Not Yet Dispatched',
      test: u => STORES.test(u.hostname) && /\/(your-orders|gp\/your-account\/order-history|gp\/css\/order-history)/.test(u.pathname),
      note: u => /co\.uk$/.test(u.hostname) ? '' : 'Built for .co.uk; check the results on EU stores.' },
    { group: 'Listing', key: 'asin', name: 'ASIN Inventory Check', file: 'tools/asin.js',
      desc: 'Shows which ASINs you already list and which still need adding. Drop in the All Listings Report for full coverage.',
      need: 'Any Seller Central page',
      test: u => u.hostname === 'sellercentral.amazon.co.uk' },
    { group: 'Listing', key: 'listing', name: 'Add to Inventory', file: 'tools/listing.js', open: () => { if (window.__ilOpen) window.__ilOpen(); },
      desc: 'Paste the flat-file tab from the master sheet, check the rows, and send the offers up in one upload.',
      need: 'Seller Central → Add Products via Upload',
      test: u => u.hostname === 'sellercentral.amazon.co.uk' },
    { group: 'Tidying up', key: 'sns', name: 'Cancel Subscribe & Save', file: 'tools/sns.js', danger: true, open: () => { if (window.__snsOpen) window.__snsOpen(); },
      desc: 'Click the tiles you want gone, confirm, cancel. Counts are checked afterwards, so a miss cannot look like a success.',
      need: 'Subscribe & Save → Your Subscriptions',
      test: u => STORES.test(u.hostname) && /\/(auto-deliveries|gp\/subscribe-and-save)/.test(u.pathname),
      note: u => /co\.uk$/.test(u.hostname) ? '' : 'New on EU stores: try one item with Dry run first.' }
  ];
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let tab = null, url = null;

  function paint() {
    $('toolWhere').textContent = url ? url.hostname + url.pathname : 'This tab isn\'t a web page.';
    let last = '';
    $('toolList').innerHTML = TOOLS.map(t => {
      const on = !!(url && t.test(url)); const note = on && t.note ? t.note(url) : '';
      const g = t.group !== last ? '<div class="tool-group">' + t.group + '</div>' : ''; last = t.group;
      return g + '<div class="tool ' + (on ? 'on' : 'off') + '"><div class="tool-name">' + esc(t.name) + '</div><div class="tool-desc">' + esc(t.desc) + '</div>' +
        '<div class="tool-foot"><span class="tool-need">' + (on ? (note ? esc(note) : 'Ready on this page') : 'Needs: ' + esc(t.need)) + '</span>' +
        '<button type="button" class="' + (t.danger ? 'danger' : 'primary') + '" data-tool="' + t.key + '"' + (on ? '' : ' disabled') + '>' + (t.view ? 'Open' : 'Run') + '</button></div></div>';
    }).join('');
  }
  function show(view) { document.querySelector('.wrap').hidden = view === 'tools'; $('toolsView').hidden = view !== 'tools'; if (view === 'tools') paint(); }

  async function run(t, btn) {
    if (t.view) { if (window.__awShow) window.__awShow(); return; }
    $('toolErr').textContent = ''; btn.disabled = true; btn.textContent = 'Starting…';
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [t.file] });
      if (t.open) await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: t.open });
      btn.textContent = 'Running';
      setTimeout(() => window.close(), 800);
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Run';
      $('toolErr').textContent = 'Couldn\'t start it: ' + (e && e.message ? e.message : e) + '. Reload the page and try again.';
    }
  }

  (async () => {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try { url = new URL(tab.url); } catch (e) { url = null; }
    const ready = url ? TOOLS.filter(t => !t.view && t.test(url)).length : 0;
    if (ready) { $('toolBadge').textContent = ready; $('toolBadge').hidden = false; }
    $('toolsBtn').onclick = () => show('tools');
    $('toolsBack').onclick = () => show('sync');
    $('toolList').addEventListener('click', e => { const b = e.target.closest('[data-tool]'); if (b && !b.disabled) run(TOOLS.find(t => t.key === b.dataset.tool), b); });
  })();
})();
