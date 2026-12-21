// Held leads, shown for a scheduled Claude run to compare (shop photo + title vs Amazon photo + title + specs).
// Claude reads the cards, then calls HubReview.submit([{ id, verdict: 'same' | 'different' | 'unsure', why }]).
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const gb = v => v == null ? '–' : '£' + Number(v).toFixed(2);
  const big = u => String(u || '').replace(/\._[A-Z]{2}[^/]*?_\.(jpe?g|png|webp)/i, '._SL500_.$1');
  let last = [];
  // The hourly check opens review.html#k=<review key>: the key stays in the address fragment (never sent to the server or logged) and goes in the Authorization header.
  const key = (/[#&]k=(hub_[A-Za-z0-9_-]+)/.exec(location.hash) || [])[1] || '';
  const hdr = extra => Object.assign(key ? { Authorization: 'Bearer ' + key } : {}, extra || {});
  async function load(n) {
    const r = await fetch('/api/deals/review?n=' + (n || 6), { credentials: key ? 'omit' : 'same-origin', headers: hdr() }); if (!r.ok) { document.getElementById('hd').textContent = (key ? 'Review key not accepted (' : 'Not signed in to the hub (') + r.status + ')'; return { error: r.status }; }
    const d = await r.json(); last = d.items || [];
    document.getElementById('hd').textContent = 'Held leads for Claude to check · showing ' + last.length + ' · ' + d.left + ' waiting in total';
    document.getElementById('list').innerHTML = last.map(it => '<div class="card" id="c' + it.id + '"><span class="id">#' + it.id + '</span> <span class="dim">' + esc(it.shop || '') + ' · matched by ' + esc(it.match || 'name') + (it.conf != null ? ' ' + it.conf + '%' : '') + '</span>' +
      '<div class="row"><div class="side"><h4>Shop</h4>' + (it.image ? '<img src="' + esc(it.image) + '" alt="">' : '<div class="dim">no photo</div>') + '<div class="t">' + esc(it.title) + '</div><div class="dim">' + gb(it.price) + (it.was ? ' (was ' + gb(it.was) + ')' : '') + '</div></div>' +
      '<div class="side"><h4>Amazon · ' + esc(it.asin) + '</h4>' + (it.amz_image ? '<img src="' + esc(big(it.amz_image)) + '" alt="">' : '<div class="dim">no photo</div>') + '<div class="t">' + esc(it.amz_title) + '</div><div class="dim">Buy Box ' + gb(it.bb) + ' · profit ' + gb(it.profit) + (it.amz_brand ? ' · brand ' + esc(it.amz_brand) : '') + (it.ean ? ' · barcode ' + esc(it.ean) : '') + '</div>' +
      (it.specs ? '<div class="dim">' + esc(Object.entries(it.specs).map(([k, v]) => k + ': ' + v).join(' · ')) + '</div>' : '') + '</div></div>' +
      '<div class="why">Held because: ' + esc(it.hold) + (it.ai_why ? ' · earlier note: ' + esc(it.ai_why) : '') + '</div></div>').join('') || '<p style="padding:14px">Nothing waiting.</p>';
    return { shown: last.map(x => x.id), left: d.left };
  }
  async function submit(items) {
    const r = await fetch('/api/deals/review', { method: 'POST', credentials: key ? 'omit' : 'same-origin', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ items }) });
    const j = await r.json().catch(() => ({})); for (const v of items || []) { const c = document.getElementById('c' + v.id); if (c) c.classList.add('done'); } return j;
  }
  window.HubReview = { load, submit, data: () => last.map(x => ({ id: x.id, shop: x.title, amazon: x.amz_title, price: x.price, bb: x.bb, specs: x.specs, hold: x.hold })) };
  const n = +(new URLSearchParams(location.search).get('n') || 6); load(n);
})();
