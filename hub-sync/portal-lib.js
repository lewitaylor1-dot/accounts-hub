// Injected into discount-portal pages in the Discount profile. Reads offers only: never presses Get code, Copy code or Reveal.
(() => {
  if (globalThis.PORTALLIB) return;
  const lines = el => String((el && (el.innerText || el.textContent)) || '').split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const norm = s => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, '');
  // does a portal's brand name belong to this retailer? ("Currys PC World" is Currys, "Argos" is Argos, "Ninja Kitchen" is not SharkNinja)
  const brandIs = (brand, r) => { const b = norm(brand), n = norm(r.name), d = norm(String(r.domain).split('.')[0]); return !!b && (b === n || b === d || b.startsWith(n) || b.startsWith(d) || (n.length > 4 && b.includes(n))); };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function ends(t) { // "Ends 31 Dec" / "Expires 4 Nov 2026" -> ISO date
    const m = /(?:ends|expires|valid until|until)\s*:?\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/i.exec(t); if (!m || !MON[m[2].toLowerCase()]) return null;
    const now = new Date(); let y = m[3] ? +m[3] : now.getFullYear(); const d = new Date(y, MON[m[2].toLowerCase()] - 1, +m[1]); if (!m[3] && d < new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)) d.setFullYear(y + 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const signedOut = () => !!document.querySelector('input[type=password]') || /\/(login|signin|sign-in|log-in)\b/i.test(location.pathname);
  const LABEL = /^(deal|code|top pick|verified|recommended|new|offer boost|save on sale|expires soon|exclusive|get deal|get code|show code|see detail|terms|online|in-store|\d+%|£\d+|off|wowpoints only|member pricing|e-code|e-codes)$/i;

  // Blue Light Card: search results are <article> cards: brand, offer, badges
  function blc(r) {
    if (signedOut() || (!document.querySelector('article') && /\blog in\b/i.test(document.body.innerText.slice(0, 1500)))) return { status: 'signed_out' };
    const out = [];
    for (const a of document.querySelectorAll('article')) {
      const l = lines(a); if (l.length < 2 || !brandIs(l[0], r)) continue;
      out.push({ title: l[1], type: 'code', tags: l.slice(2).filter(x => x.length < 25), ends: ends(l.join(' ')) });
    }
    return { status: 'ok', offers: out, seen: document.querySelectorAll('article').length };
  }
  // Student Beans: brand page, one card per offer ("10% off Dyson Floorcare / Online at Currys / Get code & open site")
  function sb(r) {
    if (/\/login|\/signin/i.test(location.pathname)) return { status: 'signed_out' };
    if (/page not found|404/i.test(document.title)) return { status: 'not_listed' };
    const marks = [...document.querySelectorAll('*')].filter(e => e.childElementCount === 0 && /^(online|in-store|online & in-store|in-store & online) at /i.test((e.textContent || '').trim()));
    const out = []; const seen = new Set();
    for (const m of marks) {
      let c = m; for (let i = 0; i < 6 && c.parentElement; i++) { const p = c.parentElement; if ([...p.querySelectorAll('*')].filter(e => e.childElementCount === 0 && /^(online|in-store)/i.test((e.textContent || '').trim()) && / at /i.test(e.textContent || '')).length > 1) break; c = p; }
      const l = lines(c); const i = l.findIndex(x => /^(online|in-store)/i.test(x) && / at /i.test(x)); if (i < 1) continue;
      const exp = l.map(x => /^expires (?:in )?(\d+) days?$/i.exec(x) || (/^expires today$/i.test(x) ? [0, 0] : null)).find(Boolean);
      const title = l.slice(Math.max(0, i - 2), i).filter(x => !LABEL.test(x) && !/^premium brand$/i.test(x) && !/^expires /i.test(x)).join(' ').replace(/^expires (?:in \d+ days?|today)\s*/i, '').trim(); if (!title || seen.has(title)) continue; seen.add(title);
      const btn = l.find(x => /^get (code|discount|deal)/i.test(x)) || '';
      const inDays = exp ? (() => { const d = new Date(); d.setDate(d.getDate() + (+exp[1] || 0)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })() : null;
      out.push({ title, type: /code/i.test(btn) ? 'code' : 'deal', tags: [l[i].replace(/ at .*/i, '')], ends: inDays || ends(l.join(' ')) });
    }
    return { status: 'ok', offers: out };
  }
  // Perks at Work: search results (.panda-result-item): badge, merchant, offer, description
  function paw(r) {
    if (signedOut()) return { status: 'signed_out' };
    const out = [];
    for (const it of document.querySelectorAll('.panda-result-item')) {
      const mEl = it.querySelector('[class*="panda-result-merchant"]'); const brand = mEl ? lines(mEl)[0] : lines(it)[1];
      if (!brandIs(brand, r)) continue; const l = lines(it); const bi = l.indexOf(brand);
      const title = l[bi + 1] || ''; if (!title) continue;
      out.push({ title, type: /wowpoints/i.test(title) ? 'points' : /code/i.test(l.join(' ')) ? 'code' : 'deal', tags: l.filter(x => /^(WOWPOINTS ONLY|MEMBER PRICING|E-CODES?|IN-STORE)$/i.test(x)), ends: ends(l.join(' ')) });
    }
    return { status: 'ok', offers: out, seen: document.querySelectorAll('.panda-result-item').length };
  }
  function pawSearch(name) { // fill the site search and submit it, the same as typing it in
    const i = document.getElementById('paw_header_search_input_mobile') || document.querySelector('input[name="panda-search-term"]'); if (!i || !i.form) return false;
    i.value = name; i.dispatchEvent(new Event('input', { bubbles: true })); (i.form.requestSubmit ? i.form.requestSubmit() : i.form.submit()); return true;
  }
  // a card's text can run together ("Black FridayBlack Friday sale: … Expires soonGet DealSee detailTerms and conditions: …"):
  // keep the offer itself, without the buttons and small print, and without a label repeated at the start
  const tidy = t => String(t || '').split(/\s*(?:Expires soon|Expires in|Get Deal|Get Code|Show Code|See details?|Terms and conditions|Terms & conditions|Terms & Conditions)/)[0].replace(/^(.{4,40}?)(?=\1)/, '').trim();
  // Coupert: store page by web address, <article class="CouponItem…"> cards
  function coupert(r) {
    if (/not found|404/i.test(document.title)) return { status: 'not_listed' };
    const out = []; const seen = new Set();
    for (const a of document.querySelectorAll('article[class*="CouponItem"], article[class*="coupon"]')) {
      const l = lines(a); const type = l.find(x => /^(deal|code)$/i.test(x)) || 'deal';
      const clean = x => x.replace(/^(?:(?:deal|code|top pick|verified|exclusive)|\d+%\s*off|£\d+\s*off)+\s*/i, '').trim();
      const title = tidy(clean(l.filter(x => !LABEL.test(x) && x.length > 8).sort((x, y) => y.length - x.length)[0] || '')); if (!title || seen.has(norm(title))) continue; seen.add(norm(title));
      const code = (l.find(x => /^[A-Z0-9]{4,16}$/.test(x) && !/^\d+$/.test(x)) || null);
      out.push({ title, type: type.toLowerCase(), code, tags: l.filter(x => /^(top pick|verified|expires soon|exclusive)$/i.test(x)), ends: ends(l.join(' ')) });
    }
    return { status: 'ok', offers: out };
  }
  // VoucherCodes: store page by web address; cards hold "10% / OFF / CODE / title / Ends 31 Dec / Get Code / R10"
  function vc(r) {
    if (/not found|404/i.test(document.title)) return { status: 'not_listed' };
    const isBtn = e => /^(get code|get deal)\b/i.test((e.textContent || '').trim());
    const card = b => { let c = b; for (let i = 0; i < 9 && c.parentElement; i++) { const p = c.parentElement; const all = p.querySelectorAll('a,button'); if (all.length > [...all].filter(x => x === b || b.contains(x) || x.contains(b)).length + 3) break; c = p; } return c; };
    const out = []; const seen = new Set();
    for (const b of [...document.querySelectorAll('a,button')].filter(isBtn)) {
      const l = lines(card(b)); const ti = l.findIndex(x => / at /i.test(x) && x.length > 12); if (ti < 0) continue;
      let title = l[ti].replace(/^(?:\d+%\s*off|£\d+\s*off|free delivery|up to \d+%\s*off)?\s*(?:code|deal)(?=[A-Z£\d])/i, '').replace(/\s*(last used|ends \d|added by|shared by).*$/i, '').trim();
      const tags = []; let m;
      while ((m = /^(EXCLUSIVE|NHS|VIP|STUDENT|APP ONLY)/.exec(title))) { tags.push(m[1]); title = title.slice(m[1].length); }
      if (!title || seen.has(norm(title))) continue; seen.add(norm(title));
      const bt = (b.textContent || '').trim(); const gi = l.findIndex(x => /^get code$/i.test(x));
      const partial = gi >= 0 && /^[A-Z0-9]{2,6}$/.test(l[gi + 1] || '') ? l[gi + 1] : (/^get code\s*([A-Z0-9]{2,6})$/i.exec(bt) || [])[1] || null;
      out.push({ title, type: /code/i.test(bt) || l.some(x => /^code$/i.test(x)) ? 'code' : 'deal', partial, tags, ends: ends(l.join(' ')) });
    }
    return { status: 'ok', offers: out };
  }
  function captcha() { // a robot check (Cloudflare, hCaptcha, reCAPTCHA or the site's own) instead of the page
    const t = (document.title + ' ' + (document.body ? document.body.innerText.slice(0, 1500) : '')).toLowerCase();
    if (/just a moment\.\.\.|attention required|verify you are (a )?human|are you a robot|checking your browser|press (and|&) hold|complete the security check|unusual traffic from your/.test(t)) return true;
    if (document.querySelector('#challenge-form, #challenge-stage, #cf-challenge-running')) return true;
    // a challenge box you can actually see (sites also load invisible reCAPTCHA badges on normal pages: those don't count)
    return [...document.querySelectorAll('iframe[src*="challenges.cloudflare.com"], iframe[src*="hcaptcha.com"], iframe[src*="recaptcha/api2/bframe"], iframe[src*="recaptcha/api2/anchor"], iframe[src*="recaptcha/enterprise/anchor"]')]
      .some(f => { const r = f.getBoundingClientRect(); return r.width > 120 && r.height > 50 && getComputedStyle(f).visibility !== 'hidden'; });
  }
  async function scrollAll() { for (let i = 0; i < 8; i++) { window.scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 600)); } window.scrollTo(0, 0); return true; } // lists that load more as you scroll
  async function sbSlugs() { // Student Beans' A-Z of brands: name -> page
    const r = await fetch('/student-discount/uk/brands'); const h = await r.text(); const doc = new DOMParser().parseFromString(h, 'text/html'); const out = {};
    doc.querySelectorAll('a[href*="/student-discount/uk/"]').forEach(a => { const s = (/\/student-discount\/uk\/([a-z0-9-]+)/.exec(a.getAttribute('href')) || [])[1]; const n = norm(a.textContent); if (s && n && !['brands', 'cats'].includes(s) && !out[n]) out[n] = s; });
    return out;
  }
  globalThis.PORTALLIB = { captcha, scrollAll, blc, sb, paw, pawSearch, coupert, vc, sbSlugs, _t: { brandIs, ends, norm } };
})();
