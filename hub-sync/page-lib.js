// Injected into Amazon pages (isolated world). Reads only: never clicks buy, edit, skip or cancel (the only clicks it makes are the delivery-days carousel arrow and the subscriptions list's Load more).
// Exposes globalThis.HUBLIB with one reader per page type. Works on .co.uk .de .fr .it .es.
(() => {
  if (globalThis.HUBLIB) return;
  const ORDER_ID = /\b(\d{3}-\d{7}-\d{7}|D\d{2}-\d{7}-\d{7})\b/;
  const ORDER_ID_G = /\b(\d{3}-\d{7}-\d{7}|D\d{2}-\d{7}-\d{7})\b/g;

  // ---- dates in five languages ----
  const MONTH = [
    [1, ['january', 'jan', 'januar', 'jän', 'janvier', 'janv', 'gennaio', 'gen', 'enero', 'ene']],
    [2, ['february', 'feb', 'februar', 'février', 'fevrier', 'févr', 'fev', 'fév', 'febbraio', 'febrero']],
    [3, ['march', 'mar', 'märz', 'marz', 'mrz', 'mars', 'marzo']],
    [4, ['april', 'apr', 'avril', 'avr', 'aprile', 'abril', 'abr']],
    [5, ['may', 'mai', 'maggio', 'mag', 'mayo']],
    [6, ['june', 'jun', 'juni', 'juin', 'giugno', 'giu', 'junio']],
    [7, ['july', 'jul', 'juli', 'juillet', 'juil', 'luglio', 'lug', 'julio']],
    [8, ['august', 'aug', 'août', 'aout', 'agosto', 'ago']],
    [9, ['september', 'sep', 'sept', 'septembre', 'settembre', 'set', 'sett', 'septiembre', 'setiembre']],
    [10, ['october', 'oct', 'oktober', 'okt', 'octobre', 'ottobre', 'ott', 'octubre']],
    [11, ['november', 'nov', 'novembre', 'noviembre']],
    [12, ['december', 'dec', 'dezember', 'dez', 'décembre', 'déc', 'dicembre', 'dic', 'diciembre']]
  ];
  const MON = new Map(); for (const [n, names] of MONTH) for (const w of names) MON.set(w, n);
  const DATE_RE = /(\d{1,2})(?:\.|º|er)?\s+(?:de\s+)?([A-Za-zÀ-ÿ]{3,10})\.?(?:,?\s+(?:de\s+)?(\d{4}))?/g;
  const DATE_RE_EN = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g; // "October 24, 2026"
  const pad = n => String(n).padStart(2, '0');
  function mkDate(y, m, d) {
    if (!m || d < 1 || d > 31) return null;
    if (!y) { // no year: pick the one that lands within six months of today
      const now = new Date(); y = now.getFullYear();
      const c = new Date(y, m - 1, d); const diff = (c - now) / 864e5;
      if (diff > 183) y--; else if (diff < -183) y++;
    }
    return y + '-' + pad(m) + '-' + pad(d);
  }
  function datesIn(text) {
    const out = []; let m; const t = String(text || '');
    DATE_RE.lastIndex = 0;
    while ((m = DATE_RE.exec(t))) { const mo = MON.get(m[2].toLowerCase()); if (mo) out.push({ iso: mkDate(m[3] ? +m[3] : null, mo, +m[1]), at: m.index }); }
    DATE_RE_EN.lastIndex = 0;
    while ((m = DATE_RE_EN.exec(t))) { const mo = MON.get(m[1].toLowerCase()); if (mo) out.push({ iso: mkDate(+m[3], mo, +m[2]), at: m.index }); }
    let n; const num = /\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/g; // 24/10/2026, 24.10.2026
    while ((n = num.exec(t))) out.push({ iso: mkDate(+n[3], +n[2], +n[1]), at: n.index });
    return out.filter(x => x.iso).sort((a, b) => a.at - b.at);
  }
  const firstDate = t => (datesIn(t)[0] || {}).iso || null;

  // ---- money: £12.99 · 12,99 € · EUR 1.234,56 ----
  // "£12.99", "€ 5,20", "12,99 €", "EUR 1.234,56". A number only counts as money with a symbol right next to it, so
  // "24 October 2026\n£14.99" or "Pack of 12 £7.99" can't turn the year or pack size into a price.
  const MONEY_RE = /(£|€|EUR|GBP)[ \u00a0]?(\d{1,3}(?:[.,\u00a0 ]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d])|(?<![\d.,])(\d{1,3}(?:[.,\u00a0 ]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)[ \u00a0]?(€|EUR)/g;
  function num(s) {
    s = s.replace(/[\s ]/g, '');
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) { const dec = lc > ld ? ',' : '.'; s = s.split(dec === ',' ? '.' : ',').join(''); s = s.replace(',', '.'); }
    else if (lc > -1) { s = (s.length - lc - 1 === 3 && s.indexOf(',') === lc && lc <= 3) ? s.replace(',', '') : s.replace(',', '.'); }
    else if (ld > -1 && s.length - ld - 1 === 3 && /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', '');
    const v = parseFloat(s); return isFinite(v) ? v : null;
  }
  function moneyIn(text) {
    const out = []; let m; MONEY_RE.lastIndex = 0;
    while ((m = MONEY_RE.exec(String(text || '')))) {
      const sym = m[1] || m[4]; const v = num(m[2] || m[3]);
      if (v != null) out.push({ value: v, currency: sym === '£' || sym === 'GBP' ? 'GBP' : 'EUR', at: m.index });
    }
    return out;
  }
  const firstMoney = t => moneyIn(t)[0] || null;

  const txt = el => (el ? (el.innerText || el.textContent || '') : '').replace(/[ \t ]+/g, ' ').trim();
  const asinOf = href => { const m = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?#]|$)/i.exec(href || ''); return m ? m[1].toUpperCase() : null; };
  const CANCEL_RE = /\b(cancelled|canceled|storniert|annulée|annulé|annullato|cancelado|cancelada)\b/i;
  const SNS_RE = /subscribe\s*(?:&|and)\s*save|spar-?abo|abonnez-vous et économisez|prévoyez et économisez|iscriviti e risparmia|suscríbete y ahorra|suscripción y ahorro/i;
  // ---- delivery one-time passwords (shown for deliveries that need a code at the door) ----
  const OTP_KEY = /one[- ]time password|one[- ]time code|\bOTP\b|delivery (?:code|pin|password)|einmal[- ]?(?:passwort|kennwort|code|pin)|zustell(?:code|pin)|liefer(?:code|pin)|mot de passe (?:à|a) usage unique|code (?:à|a) usage unique|code de (?:livraison|remise)|password monouso|password usa e getta|codice (?:di consegna|monouso|otp)|contraseña de un solo uso|código (?:de entrega|de un solo uso)|clave de un solo uso/i;
  // "Delivered 24 October" / "Delivered today" — a status line with a when after it. A bare "Delivered" is the last
  // step of the tracking bar (Ordered > Dispatched > Out for delivery > Delivered) and shows before the parcel arrives.
  const DELIVERED_RE = /(?:^|\n)\s*(?:delivered|zugestellt|geliefert|livré|livrée|consegnato|entregado)\b[ \t:,-]*(?:today|yesterday|on\b|\d|monday|tuesday|wednesday|thursday|friday|saturday|sunday|heute|gestern|am\b|aujourd|hier|le\b|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|oggi|ieri|il\b|luned|marted|mercoled|gioved|venerd|sabato|domenica|hoy|ayer|el\b|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/i;
  function findOtp(text) {
    const t = String(text || ''); const m = OTP_KEY.exec(t); if (!m) return null;
    const near = t.slice(m.index, m.index + m[0].length + 140).replace(ORDER_ID_G, ' ');
    const cand = [...near.matchAll(/(?<![\d£€$.,:\/-])(\d{4,8})(?!\d|[.,:\/]\d|\s?(?:€|£|EUR|GBP))/g)].map(x => x[1]).filter(d => !/^(19|20)\d\d$/.test(d));
    return cand.find(d => d.length === 6) || cand[0] || null;
  }
  function track() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const body = txt(document.body);
    const otp = findOtp(body);
    return { status: 'ok', otp, delivered: !otp && DELIVERED_RE.test(body.slice(0, 2500)) && !STILL_COMING.test(body.slice(0, 1200)), hasKey: OTP_KEY.test(body) };
  }
  const STILL_COMING = /(arriving|out for delivery|dispatched|now expected|on the way|unterwegs|voraussichtliche|zustellung heute|en cours de livraison|arrive |in consegna|in arrivo|en reparto|llega)/i; // another parcel in the same order still on its way
  const ARRIVE_RE = /(arriv|deliver|zugestellt|zustellung|geliefert|lieferung|livr|consegn|entreg|llega)/i;
  // "Llega mañana", "Livraison prévue aujourd'hui", "In arrivo giovedì", "Arriving Thursday": no date, so work it out
  const REL_TODAY = /(^|[^a-zà-ÿ])(today|heute|aujourd.?hui|oggi|hoy)/i, REL_TOMORROW = /(^|[^a-zà-ÿ])(tomorrow|morgen|demain|domani|mañana|manana)/i; // no end boundary: Amazon sometimes runs a button label straight on
  const WEEKDAYS = [['sunday', 'sonntag', 'dimanche', 'domenica', 'domingo'], ['monday', 'montag', 'lundi', 'lunedì', 'lunedi', 'lunes'], ['tuesday', 'dienstag', 'mardi', 'martedì', 'martedi', 'martes'], ['wednesday', 'mittwoch', 'mercredi', 'mercoledì', 'mercoledi', 'miércoles', 'miercoles'], ['thursday', 'donnerstag', 'jeudi', 'giovedì', 'giovedi', 'jueves'], ['friday', 'freitag', 'vendredi', 'venerdì', 'venerdi', 'viernes'], ['saturday', 'samstag', 'samedi', 'sabato', 'sábado', 'sabado']];
  function relDate(line) {
    const t = new Date(); const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    if (REL_TODAY.test(line)) return iso(t);
    if (REL_TOMORROW.test(line)) { t.setDate(t.getDate() + 1); return iso(t); }
    const low = line.toLowerCase();
    for (let w = 0; w < 7; w++) if (WEEKDAYS[w].some(n => new RegExp('(^|[^a-zà-ÿ])' + n).test(low))) { const add = (w - t.getDay() + 7) % 7; t.setDate(t.getDate() + add); return iso(t); }
    return null;
  }
  const RETURN_RE = /\b(return (?:in progress|started|requested|received|complete)|refund(?:ed| issued| in progress)|r(?:ü|u)cksendung|erstattung|erstattet|retour (?:en cours|effectu)|rembours|reso (?:in corso|avviato)|rimborsat|devoluci(?:ó|o)n|reembols)/i;
  const QTY_RE = /(?:Qty|Quantity|Menge|Anzahl|Quantité|Qté|Quantità|Q\.tà|Cantidad|Cant\.)\s*:?\s*(\d{1,4})(?![\d.,]?\d)/i;

  function pageState() {
    const p = location.pathname + location.search;
    if (/\/ap\/signin|\/ap\/mfa|\/ap\/cvf/.test(p)) return 'signed_out';
    // amazon.de keeps a hidden, empty form named "signIn" on Your Orders even when you're signed in, so a form
    // only counts if it's on screen and actually asks for an email or password, and never on a page showing orders
    const seen = el => !!(el && (el.offsetParent || el.getClientRects().length));
    const box = [...document.querySelectorAll('#ap_email, #ap_password, form[name="signIn"] input[type="password"], form[name="signIn"] input[type="email"]')].find(seen);
    if (box && !document.querySelector('.order-card, .js-order-card, [class*="order-card"], [id="orderCard"]')) return 'signed_out';
    if (/validateCaptcha/.test(p) || document.querySelector('form[action*="validateCaptcha"], #captchacharacters')) return 'blocked';
    return 'ok';
  }

  // The smallest ancestor of an item link that holds that item and no other product
  function itemScope(anchor, asin, root) {
    let el = anchor, best = anchor;
    for (let i = 0; i < 9 && el && el !== root; i++) {
      el = el.parentElement; if (!el) break;
      const other = [...el.querySelectorAll('a[href]')].some(a => { const x = asinOf(a.getAttribute('href')); return x && x !== asin; });
      if (other) break; best = el;
    }
    return best;
  }
  function readItems(root) {
    const items = new Map();
    const SKIP = '[class*="carousel"],[id*="carousel"],[class*="p13n"],[id*="rhf"],[class*="rhf"],[class*="sponsored"],[id*="sponsored"],[class*="recommend"],[class*="buy-again"],[class*="buyAgain"],[id*="buy-again"],[class*="similarities"],[data-a-carousel-options],#navbar,#nav-main,header,footer';
    for (const a of root.querySelectorAll('a[href]')) {
      if (a.closest(SKIP)) continue;
      const asin = asinOf(a.getAttribute('href')); if (!asin) continue;
      const it = items.get(asin) || { asin, title: '', qty: null, unitPrice: null, image: '' };
      const t = txt(a); if (t.length > it.title.length && !/^(buy it again|view|ansehen|voir|vedi|ver|erneut kaufen|acheter à nouveau|acquista di nuovo|comprar de nuevo)/i.test(t)) it.title = t;
      const img = a.querySelector('img'); if (img && !it.image) { it.image = img.currentSrc || img.src || ''; if (!it.title && img.alt) it.title = img.alt; }
      const scope = itemScope(a, asin, root); const st = txt(scope);
      if (it.qty == null) {
        // the number badge on the product image (order details: .od-item-view-qty, Your Orders: .product-image__qty, older: .item-view-qty);
        // the class names change, so any element in this item whose class mentions qty/quantity and that holds just a number counts
        let q = null;
        for (const el of scope.querySelectorAll('[class*="qty" i], [class*="quantity" i], [aria-label*="quantity" i], [aria-label*="qty" i]')) {
          const m = /^\s*[x×]?\s*(\d{1,4})\s*$/.exec(el.textContent || '') || /(?:quantity|qty|menge|quantit[éà]|cantidad)\D{0,3}(\d{1,4})\b/i.exec(el.getAttribute('aria-label') || '');
          if (m && +m[1] > 0) { q = m; break; }
        }
        if (!q) for (const el of scope.querySelectorAll('span,div,td,label,p,li')) { if (el.childElementCount) continue; const m = QTY_RE.exec(el.textContent || ''); if (m) { q = m; break; } }
        if (!q) { const m = /(?:^|\n)\s*(\d{1,4})\s+(?:of|x|×)\s*:/i.exec(st); if (m) q = m; } // older layouts: "30 of: Item name"
        if (q) it.qty = +q[1];
      }
      if (!it.soldBy) { const sb = /(?:sold by|verkauf durch|verkauft von|vendu par|venduto da|vendido por)\s*:?\s*([^\n|]{2,60})/i.exec(st); if (sb) it.soldBy = sb[1].trim(); }
      if (it.unitPrice == null) { const mny = scope.querySelector('.a-color-price, [class*="price"]'); const mv = firstMoney(mny ? txt(mny) : st); if (mv) it.unitPrice = mv.value; }
      items.set(asin, it);
    }
    return [...items.values()].map(i => ({ ...i, qty: i.qty || 1, title: i.title.slice(0, 300), soldBy: (i.soldBy || '').slice(0, 80), image: /^https:\/\//.test(i.image) ? i.image : '' }));
  }

  // ---- Your Orders list ----
  function orders() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    // Amazon Business uses <div id="orderCard" class="a-box-group"> (repeated ids) instead of the order-card class
    let cards = [...document.querySelectorAll('.order-card, .js-order-card, [class*="order-card"], .a-box-group.order, [id="orderCard"]')];
    // fallback: boxes holding exactly one order number; the largest such box is the whole card
    if (!cards.length) cards = [...document.querySelectorAll('.a-box-group, .a-box')].filter(b => new Set(txt(b).match(ORDER_ID_G) || []).size === 1);
    cards = cards.filter(c => !cards.some(o => o !== c && o.contains(c)));
    const out = [];
    for (const c of cards) {
      try {
        const all = new Set((txt(c).match(ORDER_ID_G) || [])); if (all.size !== 1) continue;
        const orderId = [...all][0];
        const head = c.querySelector('.order-header, .a-box.order-info, [class*="order-header"], [id="orderCardHeader"]') || c;
        const ht = txt(head);
        const items = readItems(c).map(i => ({ ...i, unitPrice: null })); // list prices are unreliable; details page fills them
        const ct = txt(c);
        let delivery = null; for (const ln of ct.split('\n')) { if (ARRIVE_RE.test(ln)) { const d = firstDate(ln) || relDate(ln); if (d) { delivery = d; break; } } }
        const tl = [...c.querySelectorAll('a[href]')].map(a => a.href).find(h => /ship-?track|progress-tracker|track-package|trackpackage/i.test(h)) || null;
        out.push({ orderId, payIssue: payIssue(ct.slice(0, 2500)), otp: findOtp(ct), delivered: DELIVERED_RE.test(ct.slice(0, 1500)) && !STILL_COMING.test(ct.slice(0, 1500)), trackUrl: tl && /^https:\/\/www\.amazon\./.test(tl) ? tl : null, cancelled: CANCEL_RE.test(ct.slice(0, 1500)), returned: RETURN_RE.test(ct.slice(0, 1500)), sns: SNS_RE.test(ct), deliveryDate: delivery, date: firstDate(ht), total: (firstMoney(ht) || {}).value ?? null, currency: (firstMoney(ht) || {}).currency || null, items });
      } catch (e) { /* one odd card never stops the page */ }
    }
    let next = !!document.querySelector('.a-pagination .a-last:not(.a-disabled) a, ul.a-pagination li.a-last a');
    // Amazon Business pages with "#pagination/2/" links loaded in place, and ignores startIndex in the address
    const hashLinks = [...document.querySelectorAll('.a-pagination a[href^="#pagination/"]')];
    const hashPaging = hashLinks.length > 0; let page = null;
    if (hashPaging) {
      const sel = document.querySelector('.a-pagination .a-selected'); page = sel ? parseInt(txt(sel), 10) || 1 : 1;
      next = hashLinks.some(a => (parseInt((/#pagination\/(\d+)/.exec(a.getAttribute('href')) || [])[1], 10) || 0) > page);
    }
    const empty = !out.length && /no orders|keine bestellungen|aucune commande|nessun ordine|ningún pedido|no has realizado/i.test(txt(document.body));
    return { status: 'ok', orders: out, hasNext: next, empty, cardsSeen: cards.length, hashPaging, page };
  }

  // ---- Order details: card used, item prices, grand total ----
  const PAY_KEYS = /payment method|payment information|zahlungsart|zahlungsmethode|zahlungsinformationen|mode de paiement|moyen de paiement|méthode de paiement|metodo di pagamento|modalità di pagamento|método de pago|forma de pago/i;
  const TOTAL_KEYS = /grand total|order total|gesamtsumme|gesamtbetrag|montant total|total de la commande|totale ordine|totale complessivo|importe total|total del pedido/i;
  const BRAND = /(Visa(?: Debit)?|Mastercard|MasterCard|Debit Mastercard|American Express|Amex|Maestro|Diners|JCB)/;
  const LAST4 = /(?:ending in|ending with|endet auf|endend auf|endend mit|se terminant par|finissant par|terminant par|che termina con|termina con|terminada en|que termina en|acabada en|[•*·xX]{2,}\s*-?)\s*(\d{4})\b/i;
  function details() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const body = txt(document.body);
    const id = (body.match(ORDER_ID) || [])[1] || null;
    let card = { brand: '', last4: '' };
    const keyEls = [...document.querySelectorAll('h1,h2,h3,h4,h5,span,div,dt,th,b,strong')].filter(e => e.childElementCount < 4 && PAY_KEYS.test(e.textContent || '') && (e.textContent || '').length < 80);
    for (const k of keyEls) {
      let box = k; for (let i = 0; i < 4 && box.parentElement; i++) { box = box.parentElement; if (LAST4.test(txt(box))) break; }
      const bt = txt(box).slice(0, 600); const l4 = LAST4.exec(bt);
      if (l4) { const alt = [...box.querySelectorAll('img[alt]')].map(i => i.alt).join(' '); card = { brand: ((BRAND.exec(bt) || BRAND.exec(alt) || [])[1] || '').replace('MasterCard', 'Mastercard'), last4: l4[1] }; break; }
    }
    if (!card.last4) { const l4 = LAST4.exec(body); if (l4) card = { brand: (BRAND.exec(body.slice(Math.max(0, l4.index - 80), l4.index + 10)) || [])[1] || '', last4: l4[1] }; }
    let total = null, currency = null;
    const totEls = [...document.querySelectorAll('span,div,td,th,dt,b,strong')].filter(e => e.childElementCount < 3 && TOTAL_KEYS.test(e.textContent || '') && (e.textContent || '').length < 60);
    // EU stores: the order's own euro total. With Amazon's currency converter the page also shows what was charged in £ (and that line comes last), which isn't the order's price
    const euStore = !/\.co\.uk$/.test(location.hostname);
    for (const t of totEls.reverse()) { const row = t.closest('.a-row, tr, li, .od-line-item-row, div') || t.parentElement; const mm = moneyIn(txt(row)); if (!mm.length) continue;
      const pick = euStore ? mm.filter(x => x.currency === 'EUR').pop() : mm[mm.length - 1]; if (!pick) { if (total == null) { total = mm[mm.length - 1].value; currency = mm[mm.length - 1].currency; } continue; }
      total = pick.value; currency = pick.currency; break; }
    const main = document.querySelector('#orderDetails') || document.body;
    // the order's status as the details page shows it near the top ("Cancelled", "Delivered 26 November")
    const head = txt(main).slice(0, 900);
    const cancelled = CANCEL_RE.test(head) && !/cancel items|cancel this order|request cancellation/i.test(head.replace(CANCEL_RE, ''));
    const deliveredNow = DELIVERED_RE.test(head) && !STILL_COMING.test(head);
    return { status: 'ok', cancelled, delivered: deliveredNow, orderId: id, address: address(), summary: summary(), card, total, currency, date: firstDate(txt(document.querySelector('.order-date-invoice-item, [data-component="orderDate"], .a-column.a-span9') || document.body).slice(0, 400)), items: readItems(main) };
  }

  // ---- order summary: promotions (3 for 2, deals, coupons) and delivery charge ----
  // e.g. "Order Summary Item(s) Subtotal: £59.70 Postage & Packing: £0.00 ... Promotion Applied: -£32.35 Grand Total: £27.35"
  const SUM_HEAD = /order summary|riepilogo dell.?ordine|bestell(?:ü|ue)bersicht|bestellzusammenfassung|zusammenfassung|r(?:é|e)capitulatif|resumen del pedido|resumen/i;
  const SHIP_KEYS = /postage|packing|delivery|shipping|versand|verpackung|frais d.?(?:envoi|exp(?:é|e)dition|livraison)|livraison|spedizione|env(?:í|i)o/i;
  const PROMO_KEYS = /promotion|promo|discount|coupon|voucher|rabatt|gutschein|aktion|r(?:é|e)duction|remise|sconto|promozione|buono|descuento|cup(?:ó|o)n|ahorro/i;
  const VOUCHER_KEYS = /coupon|voucher|gutschein|coupon|bon de r(?:é|e)duction|buono|cup(?:ó|o)n/i; // vouchers / coupons, kept apart from promotions (3 for 2 …)
  const SNS_KEYS = /subscribe|abonnieren|spar-?abo|abonnez|iscriviti|suscr(?:í|i)bete/i; // the Subscribe & Save discount isn't a promotion
  function summary() {
    const t = (document.body.textContent || '').replace(/[\s\u00a0]+/g, ' ');
    const i = t.search(SUM_HEAD); if (i < 0) return { found: false };
    let seg = t.slice(i, i + 900); // the summary ends at its last total line ("Grand Total:", "Gesamtsumme:", "Totale:", "Total:")
    const ends = [...seg.matchAll(/(grand total|gesamtsumme|gesamtbetrag|montant total|totale ordine|importe total|total del pedido|totale|total)\s*:\s*\S+(?:\s?€)?/gi)].filter(m => m.index < 700);
    if (ends.length) { const e = ends[ends.length - 1]; seg = seg.slice(0, e.index + e[0].length); }
    let promo = 0, voucher = 0, shipping = null; const re = /([A-Za-zÀ-ÿ&().'’\s]{3,60}?)\s*:?\s*([-−–]\s?)?(£|€|EUR)?\s?(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})|\d+(?:[.,]\d{1,2})?)\s?(€|EUR)?/g; let m;
    while ((m = re.exec(seg))) {
      if (!m[3] && !m[5]) continue; const label = m[1].trim(); const v = num(m[4]); if (v == null) continue;
      if (m[2] || PROMO_KEYS.test(label)) { if (SNS_KEYS.test(label) || /gift ?card|geschenk|carte cadeau|buono regalo|tarjeta regalo|ch(?:è|e)que-cadeau/i.test(label)) continue; if (VOUCHER_KEYS.test(label)) voucher += Math.abs(v); else promo += Math.abs(v); }
      else if (shipping == null && SHIP_KEYS.test(label)) shipping = v;
    }
    return { found: true, promo: Math.round(promo * 100) / 100, voucher: Math.round(voucher * 100) / 100, shipping };
  }

  // ---- delivery address (first line) from the order details page ----
  const ADDR_KEYS = /shipping address|delivery address|deliver to|ship to|lieferadresse|versandadresse|lieferanschrift|adresse de livraison|livraison à|indirizzo di spedizione|indirizzo di consegna|dirección de envío|dirección de entrega|enviar a/i;
  function address() {
    const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,span,div,dt,b,strong')].filter(e => e.childElementCount < 3 && ADDR_KEYS.test(e.textContent || '') && (e.textContent || '').length < 60);
    for (const h of heads) {
      const box = h.closest('.a-box, .a-column, [data-component*="ddress"], .od-shipping-address-container, li, div') || h.parentElement;
      const lines = (box.innerText || '').split('\n').map(x => x.trim()).filter(Boolean).filter(x => !ADDR_KEYS.test(x));
      if (lines.length >= 2) return { name: lines[0].slice(0, 80), line1: lines[1].slice(0, 120), full: lines.slice(1, 7).join(', ').slice(0, 300), postcode: (lines.join(' ').match(/\b([A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|\d{5})\b/i) || [])[1] || '' };
    }
    return null;
  }

  // ---- Subscribe & Save: live subscription count (loads the whole grid first) ----
  // a subscription tile's ASIN: Amazon puts it in the tile's edit link (data-edit-url ...&subAsin=B0...)
  function tileSub(t) { // the tile's subscription id: from its edit link, any link or data attribute, or a hidden form field
    for (const el of [t, ...t.querySelectorAll('*')]) { if (!el.attributes) continue;
      for (const at of el.attributes) { const v = at.value || ''; if (!/subscription/i.test(v) && !/subscription/i.test(at.name)) continue;
        // the whole id, up to the next & or quote (ids can hold characters like %, _ or . : cutting at those made every tile look like the same subscription)
        const m = /[?&"']subscriptionId["']?\s*[=:]\s*["']?([^&"'\s<>]{4,120})/i.exec(v) || (/subscription.?id/i.test(at.name) && /^[^&"'\s<>]{4,120}$/.test(v) ? [0, v] : null); if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } } }
      if (el.tagName === 'INPUT' && /subscription.?id/i.test(el.name || '') && /^[^&"'\s<>]{4,120}$/.test(el.value || '')) return el.value; }
    return null;
  }
  function tileQty(t) { // units per delivery as the tile shows it ("2 units", "Qty: 2", "Quantity 2")
    const x = txt(t); const m = /(\d{1,4})\s*(?:units?|Einheiten|Stück|unités?|unità|unidades)\b/i.exec(x) || /(?:qty|quantity|menge|anzahl|quantité|quantità|cantidad)\s*:?\s*(\d{1,4})\b/i.exec(x);
    return m ? +m[1] : null;
  }
  function tileAsin(t) {
    for (const el of [t, ...t.querySelectorAll('[data-edit-url],[data-url],[href]')]) for (const at of ['data-edit-url', 'data-url', 'href']) {
      const v = el.getAttribute && el.getAttribute(at); if (!v) continue; const m = /[?&](?:subAsin|asin)=([A-Z0-9]{10})\b/i.exec(v) || /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i.exec(v); if (m) return m[1].toUpperCase();
    }
    const de = t.matches('[data-asin]') ? t : t.querySelector('[data-asin]'); const d = de && de.getAttribute('data-asin'); return d && /^[A-Z0-9]{10}$/i.test(d) ? d.toUpperCase() : null;
  }
  async function snsCount(maxMs = 90000) {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const sel = '[class*="clickableTile"]';
    // the list arrives in batches: scroll, and press "Load more" when Amazon shows it (it only loads more of the list).
    // Stop once the count has held for ~6 s with no Load more button left.
    const LOAD = /^(load more|show more|see more|mehr laden|weitere (anzeigen|laden)|charger plus|afficher plus|carica (altri|altro)|mostra (altri|altro)|cargar más|mostrar más|ver más)$/i;
    const vis = el => !!(el && (el.offsetParent || el.getClientRects().length));
    const t0 = Date.now(); let last = -1, stable = 0;
    while (Date.now() - t0 < maxMs) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const more = [...document.querySelectorAll('button,a,[role=button],input[type=submit],span.a-button-text')].find(b => vis(b) && LOAD.test((b.innerText || b.value || '').trim()) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
      if (more) { more.click(); stable = 0; }
      await new Promise(r => setTimeout(r, more ? 1200 : 700));
      const n = document.querySelectorAll(sel).length;
      if (n === last) { if (++stable >= 9 && !more) break; } else { stable = 0; last = n; }
    }
    const tiles = document.querySelectorAll(sel); const n = tiles.length; const asins = new Set();
    tiles.forEach(t => { const ta = tileAsin(t); if (ta) asins.add(ta); t.querySelectorAll('a[href]').forEach(a => { const x = asinOf(a.getAttribute('href')); if (x) asins.add(x); }); const de = t.matches('[data-asin]') ? t : t.querySelector('[data-asin]'); const d = de && de.getAttribute('data-asin'); if (d && /^[A-Z0-9]{10}$/.test(d)) asins.add(d); });
    window.scrollTo(0, 0);
    // every subscription, not just the next delivery's: its id (needed to cancel it), item, quantity and next delivery
    const sidRe = /subscriptionId(?:=|%3D|"\s*:\s*"|&quot;:&quot;)([A-Za-z0-9_-]{6,})/g;
    const list = [];
    tiles.forEach(t => {
      let e = t, ids = [];
      for (let k = 0; k < 7 && e; k++, e = e.parentElement) { ids = [...new Set([...e.outerHTML.matchAll(sidRe)].map(m => m[1]))]; if (ids.length) break; }
      if (ids.length !== 1) return; // can't tell which subscription this tile is: left out rather than guessed
      const lines = (t.innerText || '').split('\n').map(x => x.trim()).filter(Boolean);
      const nx = lines.find(l => /next delivery|nächste lieferung|prochaine livraison|prossima consegna|próxima entrega/i.test(l)) || '';
      const q = lines.map(l => /(\d+)\s*(?:units?|einheit|unité|unità|unidad)[^\d]*?(?:every|alle|tous les|ogni|cada)\s*(.+)$/i.exec(l)).find(Boolean);
      list.push({ sid: ids[0], asin: tileAsin(t) || null, title: (lines[0] || '').slice(0, 200), qty: q ? +q[1] : null, every: q ? q[2].slice(0, 40) : null, next: (datesIn(nx)[0] || {}).iso || null });
    });
    if (n) return { status: 'ok', liveSubs: n, asins: [...asins], list, listComplete: list.length === n, hidden: document.visibilityState === 'hidden' }; // hidden: Amazon doesn't load more of the list in a hidden window
    const none = /no (active )?subscriptions|not subscribed|keine (aktiven )?(abos|abonnements)|aucun abonnement|nessun abbonamento|ninguna suscripción|no tienes (ninguna )?suscrip/i.test(txt(document.body));
    return { status: 'ok', liveSubs: none ? 0 : null, note: none ? '' : 'No subscription tiles found' };
  }

  // ---- Subscribe & Save deliveries: last day to edit + next delivery ----
  const EDIT_KEYS = /(change|edit|skip|cancel|änder|bearbeit|überspring|modif|annul|cambi|modific|salta|omit)/i;
  const DELIV_KEYS = /(arriv|deliver|deliveries|liefer|zustell|livr|consegn|entreg|llega|recib)/i;
  function readCards(tIso) {
    const lines = (document.body.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
    // Each delivery card reads "Arriving Thu, 26 Nov" then "Last day to edit Fri, 20 Nov": pair them
    const pairs = [];
    for (const ln of lines) {
      if (/^next delivery/i.test(ln)) continue; // a subscription tile's own date, not a delivery card
      const d = datesIn(ln)[0]; if (!d) continue;
      if (EDIT_KEYS.test(ln)) { const last = pairs[pairs.length - 1]; if (last && !last.lock) last.lock = d.iso; else pairs.push({ arrive: null, lock: d.iso }); }
      else if (DELIV_KEYS.test(ln)) pairs.push({ arrive: d.iso, lock: null });
    }
    return pairs;
  }
  async function deliveries() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const today = new Date(); const tIso = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
    // The carousel can open on an old delivery (e.g. one with items needing attention) and only shows one card at a time:
    // press its "next" arrow until a delivery you can still edit is showing (at most 8 steps).
    // the delivery-days strip loads a moment after the page: wait (up to ~15 s) until it shows a date with a "last day to edit" before reading
    let pairs = readCards(tIso);
    for (let w = 0; w < 30 && !pairs.some(p => p.lock); w++) { await new Promise(r => setTimeout(r, 500)); pairs = readCards(tIso); }
    const seen = [...pairs];
    for (let i = 0; i < 8 && !pairs.some(p => p.lock && p.lock >= tIso); i++) {
      const nx = [...document.querySelectorAll('button,a,[role="button"]')].find(b => /^(next page|next|weiter|suivant|successivo|siguiente)$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
      if (!nx) break;
      const before = JSON.stringify(pairs); nx.click();
      for (let w = 0; w < 12; w++) { await new Promise(r => setTimeout(r, 500)); pairs = readCards(tIso); if (JSON.stringify(pairs) !== before && pairs.some(p => p.arrive || p.lock)) break; }
      if (JSON.stringify(pairs) === before) break;
      seen.push(...pairs);
    }
    const editable = seen.find(p => p.lock && p.lock >= tIso);
    const upcoming = seen.filter(p => p.arrive && p.arrive >= tIso).sort((x, y) => x.arrive.localeCompare(y.arrive))[0];
    return { status: 'ok', lockDate: editable ? editable.lock : null, nextDelivery: editable && editable.arrive ? editable.arrive : upcoming ? upcoming.arrive : null, deliveries: seen.slice(0, 8), hidden: document.visibilityState === 'hidden' };
  }

  // ---- the items in the upcoming (still editable) delivery: only these matter for price alerts ----
  // Finds the "Last day to edit <date>" line of that delivery, then the biggest block around it that holds no other delivery.
  async function upcomingItems(lock, arrive) {
    const st = pageState(); if (st !== 'ok') return { status: st };
    if (!lock) return { status: 'ok', asins: [], found: false };
    // 1. Your Subscriptions tiles each say "Next delivery: 18 Nov": the upcoming delivery is every tile with that date
    if (arrive) {
      const sel = '[class*="clickableTile"]'; let last = -1, stable = 0;
      // the subscription tiles load in a while after the page (a separate slot): wait up to 25 s for the first one, scrolling to wake it
      for (const w0 = Date.now(); !document.querySelector(sel) && Date.now() - w0 < 25000;) { window.scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 700)); window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 300)); }
      const t0 = Date.now();
      const skel = () => [...document.querySelectorAll('[class*="subscriptions-card"][class*="skeleton"]')].filter(e => e.getClientRects().length); // tiles still loading
      while (Date.now() - t0 < 60000) {
        const sk = skel(); if (sk.length) sk[0].scrollIntoView({ block: 'center' }); else window.scrollTo(0, document.documentElement.scrollHeight); // bring the next loading tile into view so it fills in
        await new Promise(r => setTimeout(r, 600)); const n = document.querySelectorAll(sel).length;
        if (n === last && !skel().length) { if (++stable >= 5) break; } else { stable = 0; last = n; }
      }
      window.scrollTo(0, 0);
      const tiles = [...document.querySelectorAll(sel)]; const asins = new Set(); const subs = []; let dated = 0;
      for (const t of tiles) {
        const ln = txt(t).split('\n').find(l => /next delivery|nächste lieferung|prochaine livraison|prossima consegna|próxima entrega/i.test(l)); if (!ln) continue;
        const d = datesIn(ln)[0]; if (!d) continue; dated++;
        if (d.iso === arrive) { const a = tileAsin(t); if (a) { asins.add(a); subs.push({ asin: a, sid: tileSub(t) || ('asin-' + a), qty: tileQty(t) }); } } // no id found: still listed (the hub can't skip it, but shows it)
      }
      if (dated) return { status: 'ok', found: true, asins: [...asins], subs, partial: false, via: 'tiles', tiles: tiles.length, waited: Math.round((Date.now() - t0) / 1000) };
    }
    // 2. fallback: the block around that delivery's "Last day to edit" line
    const dated = el => (txt(el).split('\n').filter(l => (EDIT_KEYS.test(l) || DELIV_KEYS.test(l)) && datesIn(l).length).map(l => datesIn(l)[0].iso));
    const marks = [...document.querySelectorAll('span,div,p,h2,h3,h4,h5,b,strong,li')].filter(e => e.childElementCount < 4 && (e.textContent || '').length < 140 && EDIT_KEYS.test(e.textContent || '') && datesIn(e.textContent).some(d => d.iso === lock));
    let best = null;
    for (const m of marks) {
      let box = m, good = null;
      for (let i = 0; i < 14 && box.parentElement && box.parentElement !== document.body; i++) {
        box = box.parentElement;
        const ds = new Set(dated(box)); if (ds.size > 2) break; // reached a block holding another delivery
        good = box;
      }
      if (good && (!best || good.contains(best))) best = good;
    }
    if (!best) return { status: 'ok', asins: [], found: false };
    const asins = new Set();
    best.querySelectorAll('a[href]').forEach(a => { const x = asinOf(a.getAttribute('href')); if (x) asins.add(x); });
    best.querySelectorAll('[data-asin]').forEach(e => { const x = String(e.getAttribute('data-asin') || '').toUpperCase(); if (/^[A-Z0-9]{10}$/.test(x)) asins.add(x); });
    const t = txt(best);
    const partial = /\+\s?\d+\b|\d+\s+(more|weitere|autres|altri|más)\b|view all|see all|alle anzeigen|voir tout|vedi tutt|ver todo/i.test(t);
    const link = [...best.querySelectorAll('a[href]')].find(a => /auto-deliveries/i.test(a.getAttribute('href') || '') && /deliver|detail|edit|view|order|lieferung|livraison|consegna|entrega/i.test((a.getAttribute('href') || '') + ' ' + (a.textContent || '')));
    return { status: 'ok', found: true, asins: [...asins], partial, detailUrl: link ? link.href : null, via: 'card' };
  }
  // every product on a delivery's own page
  function pageAsins() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const main = document.querySelector('main, #a-page, [role="main"]') || document.body; const asins = new Set();
    main.querySelectorAll('a[href]').forEach(a => { if (a.closest('[class*="carousel"], [id*="carousel"], [class*="recommend"]')) return; const x = asinOf(a.getAttribute('href')); if (x) asins.add(x); });
    main.querySelectorAll('[data-asin]').forEach(e => { if (e.closest('[class*="carousel"], [id*="carousel"], [class*="recommend"]')) return; const x = String(e.getAttribute('data-asin') || '').toUpperCase(); if (/^[A-Z0-9]{10}$/.test(x)) asins.add(x); });
    return { status: 'ok', asins: [...asins] };
  }

  // ---- Amazon's own warnings: orders on hold because a payment failed ----
  const HOLD_RE = /orders? (?:are |is )?on hold|problem with (?:your )?payment|payment (?:was )?declined|update your payment method|zahlungsproblem|problem mit (?:ihrer|deiner) zahlung|zurückgestellt|probl(?:è|e)me (?:avec|de) (?:votre )?paiement|commandes? en attente|problema con (?:il )?pagamento|ordini in sospeso|problema con (?:tu|el) pago|pedidos? en espera/i;
  // the same warning on a single order card: which orders have the payment problem
  const PAY_ISSUE_RE = /payment (?:revision|declined|failed|problem|issue|unsuccessful)|revise (?:your )?payment|update (?:your )?payment|problem with (?:your )?payment|confirm (?:your )?payment|zahlung (?:fehlgeschlagen|abgelehnt|aktualisieren)|zahlungsproblem|problem mit (?:ihrer|deiner) zahlung|paiement (?:refusé|échoué|refuse)|probl(?:è|e)me (?:avec|de) (?:votre )?paiement|mettre à jour (?:votre )?(?:mode de )?paiement|pagamento (?:rifiutato|non riuscito)|problema con (?:il )?pagamento|aggiorna(?:re)? (?:il )?(?:metodo di )?pagamento|pago (?:rechazado|fallido)|problema con (?:el )?pago|actualiza(?:r)? (?:tu |el )?(?:método de )?pago/i;
  function payIssue(t) { const l = t.split('\n').map(s => s.trim()).find(x => x.length < 200 && PAY_ISSUE_RE.test(x)); return l ? l.slice(0, 160) : null; }
  function paymentHold() {
    const m = (document.body.innerText || '').split('\n').map(s => s.trim()).find(l => l.length < 220 && HOLD_RE.test(l) && !SECURITY_RE.test(l)); // a security hold is reported by accountBan
    return m ? m.replace(/([.!])(?=[A-Z])/g, '$1 ').slice(0, 200) : null;
  }

  // ---- Amazon has closed this account, or put it on hold (not a payment hold on orders) ----
  const BAN_CLOSED_RE = /\b(?:your |this )?account (?:has been |was |is )(?:permanently )?(?:closed|deactivated|terminated)|we(?:'ve| have) (?:closed|deactivated) your account|konto (?:wurde |ist )?(?:geschlossen|deaktiviert|gekündigt)|compte (?:a été |est )?(?:fermé|clôturé|désactivé)|account (?:è stato |è )?(?:chiuso|disattivato)|cuenta (?:ha sido |está )?(?:cerrada|desactivada)/i;
  const BAN_HOLD_RE = /account on hold temporarily|(?:your |this )?account (?:has been |was |is )?(?:temporarily )?(?:placed )?(?:on hold|suspended|locked)|(?:put|placed) your account on hold|konto (?:wurde |ist )?(?:vorübergehend )?(?:gesperrt|gesperrt worden|gesichert)|compte (?:a été |est )?(?:temporairement )?(?:suspendu|bloqué|verrouillé)|account (?:è stato |è )?(?:temporaneamente )?(?:sospeso|bloccato)|cuenta (?:ha sido |está )?(?:temporalmente )?(?:suspendida|bloqueada)/i;
  const SECURITY_RE = /unusual (?:account )?activity|for security,? (?:your |existing |all )?orders|ungewöhnliche (?:konto)?aktivität|activité inhabituelle|attività insolita|actividad inusual/i;
  function accountBan() {
    const lines = (document.body.innerText || '').split('\n').map(x => x.trim()).filter(l => l.length > 8 && l.length < 260);
    const c = lines.find(l => BAN_CLOSED_RE.test(l)); if (c) return { kind: 'closed', text: c.slice(0, 220) };
    const sec = lines.filter(l => SECURITY_RE.test(l)); if (sec.length) return { kind: 'security', text: sec.slice(0, 2).join(' ').slice(0, 220) };
    const h = lines.find(l => BAN_HOLD_RE.test(l) && !/orders? (?:are |is )?on hold|payment/i.test(l)); if (h) return { kind: 'hold', text: h.slice(0, 220) };
    return null;
  }

  // ---- VAT invoice PDFs for one order (only reads; same files as Your Orders > Invoice) ----
  async function invoices(orderId) {
    const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    let links = [];
    for (const u of ['/your-orders/invoice/popover?orderId=' + encodeURIComponent(orderId), '/gp/shared-cs/ajax/invoice/invoice.html?orderId=' + encodeURIComponent(orderId) + '&relatedRequestId=' + encodeURIComponent(orderId)]) {
      let r; try { r = await fetch(u, { credentials: 'include' }); } catch (e) { continue; }
      if (/\/ap\/signin/.test(r.url)) return { status: 'signed_out' };
      if (/validateCaptcha|\/errors\//.test(r.url)) return { status: 'blocked' };
      if (!r.ok) continue;
      const html = await r.text(); if (/validateCaptcha|Enter the characters you see below|Type the characters you see in this image/i.test(html)) return { status: 'blocked' };
      const d = new DOMParser().parseFromString(html, 'text/html');
      links = [...new Set([...d.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => /\/documents\/download\/.+\.pdf|invoice\.pdf/i.test(h)))];
      if (links.length || d.querySelector('a[href*="print.html"]')) break; // the popover answered (with or without an invoice yet)
    }
    const files = [];
    for (const h of links.slice(0, 12)) {
      try { const r = await fetch(new URL(h, location.href), { credentials: 'include' }); if (!r.ok) continue; const buf = await r.arrayBuffer(); const head = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, 5));
        if (head === '%PDF-') files.push(b64(buf)); } catch (e) {}
      await new Promise(z => setTimeout(z, 400));
    }
    return { status: 'ok', files, found: links.length };
  }

  // ---- Selling review actions (only run for a cancel you confirmed in the hub) ----
  // On Your Orders > Cancel items: tick the item with this ASIN, set the quantity, press Request cancellation
  async function cancelItems(asin, qty) {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const form = [...document.querySelectorAll('form')].find(f => /request cancellation|stornierung anfordern|demander l'annulation|richiedi annullamento|solicitar cancelaci/i.test(f.textContent || ''));
    if (!form) { const t = txt(document.querySelector('main, #a-page, body') || document.body); // a real reason from the page, never the menu ("Not Yet Dispatched") or banners ("orders dispatched by Amazon over £35")
      const why = t.split('\n').map(l => l.trim()).find(l => l.length < 200 && /(?:has|have|was|were|already) (?:been )?(?:dispatched|shipped|cancell?ed)|can(?:no|')t be cancell?ed|cannot cancel|too late|no longer (?:be )?cancell?|bereits (?:versandt|storniert)|déjà (?:expédié|annulé)|già (?:spedito|annullato)|ya (?:enviado|cancelado)/i.test(l));
      return { status: 'not_cancellable', message: (why || 'Amazon showed no cancel option for this order (' + (/cancel-items/.test(location.pathname) ? 'cancel page empty' : 'sent to ' + location.pathname.slice(0, 40)) + ')').slice(0, 160) }; }
    const box = [...form.querySelectorAll('input[type=checkbox]')].find(c => { let el = c; for (let i = 0; i < 8 && el; i++) { el = el.parentElement; const a = el && el.querySelector('a[href*="/dp/"],a[href*="/gp/product/"]'); if (a) return (asinOf(a.getAttribute('href')) || '') === asin; } return false; });
    if (!box) return { status: 'not_found', message: 'That item isn\'t in this order\'s cancel list (already cancelled or dispatched)' };
    if (!box.checked) box.click();
    const sel = form.querySelector('select[name="quantity-' + box.name + '"]') || (() => { let el = box; for (let i = 0; i < 8 && el; i++) { el = el.parentElement; const x = el && el.querySelector('select[name^="quantity"]'); if (x) return x; } return null; })();
    let n = null;
    if (sel) { const opts = [...sel.options].map(o => +o.value || +o.text).filter(Number.isFinite); const max = Math.max(...opts); n = Math.min(qty || max, max); sel.value = String(n); if (sel.value !== String(n)) { const o = [...sel.options].find(o => +o.text === n); if (o) sel.value = o.value; } sel.dispatchEvent(new Event('change', { bubbles: true })); }
    const btn = [...form.querySelectorAll('button,input[type=submit],.a-button-input')].find(b => /request cancellation|stornierung|annulation|annullamento|cancelaci/i.test((b.textContent || b.value || '') + ' ' + ((b.closest('.a-button') || b).textContent || '')));
    if (!btn) return { status: 'error', message: 'Request cancellation button not found' };
    const OK_RE = /cancellation (?:has been |was |is )?requested|we(?:'ve| have) received your (?:cancellation )?request|(?:has|have) been cancelled|successfully cancelled|stornierung (?:wurde )?(?:angefordert|beantragt)|wurden? storniert|annulation (?:a été )?demandée|(?:a|ont) été annulée?s?|annullamento (?:è stato )?richiesto|(?:è stato|sono stati) annullat|cancelación solicitada|(?:ha|han) sido cancelad/i;
    const seen = new Set(txt(document.body).split('\n')); const before = location.href; btn.click();
    for (let i = 0; i < 40; i++) { // only text that appears after the click counts
      await new Promise(r => setTimeout(r, 500));
      const fresh = txt(document.body).split('\n').filter(l => !seen.has(l)); const hit = fresh.find(l => OK_RE.test(l));
      if (hit) return { status: 'requested', qty: n, message: hit.slice(0, 160) };
      if (location.href !== before && i > 10) break;
    }
    return { status: 'unconfirmed', qty: n, message: (txt(document.body).split('\n').find(l => /cancel|storn|annul|cancela/i.test(l)) || 'No confirmation shown').slice(0, 160) };
  }
  // On the S&S "cancel subscription" page: it holds both Skip next delivery (skipForm) and Cancel my subscription (cancelForm)
  // presses the page's own button (after choosing a reason in its drop-down for a cancel); the click happens just after this returns
  function snsAction(kind) {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const vis = el => !!(el && (el.offsetParent || el.getClientRects().length));
    let btn;
    if (kind === 'cancel') {
      const f = document.getElementById('cancelForm') || [...document.querySelectorAll('form')].find(x => (x.getAttribute('action') || '').includes('cancelSubscriptionAction'));
      const r = f && f.querySelector('select');
      if (r) { const o = [...r.options].find(o => /too expensive|zu teuer|trop cher|troppo costoso|demasiado caro/i.test(o.text)) || [...r.options].find(o => /other|sonstig|autre|altro|otro/i.test(o.text)); if (o) { r.value = o.value; r.dispatchEvent(new Event('change', { bubbles: true })); } }
      btn = document.getElementById('confirmCancelLink') || [...document.querySelectorAll('button,input[type=submit],a,.a-button-input')].find(b => vis(b) && /cancel my subscription|abonnement kündigen|annuler (?:mon|l')abonnement|annulla (?:il mio )?abbonamento|cancelar (?:mi )?suscripci/i.test((b.textContent || b.value || '') + ' ' + ((b.closest('.a-button') || b).textContent || '')));
    } else {
      btn = [...document.querySelectorAll('a,button,span.a-button-text,[role=button]')].find(b => vis(b) && /skip next delivery|nächste lieferung überspringen|ignorer la prochaine livraison|salta la prossima consegna|omitir (?:la )?próxima entrega/i.test((b.textContent || '').trim()) && (b.textContent || '').trim().length < 60);
    }
    if (!btn) return { status: 'not_found', message: 'Amazon\'s ' + (kind === 'cancel' ? 'Cancel my subscription' : 'Skip next delivery') + ' button isn\'t on this page' };
    btn.scrollIntoView({ block: 'center' });
    const text = (btn.textContent || btn.value || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    setTimeout(() => btn.click(), 600 + Math.random() * 700); // after the scroll settles, like a person
    return { status: 'clicked', button: text };
  }
  // is this subscription still in the account? Reads the full Your Subscriptions list (every delivery, not just the next one)
  async function snsGone(sid) {
    try {
      const r = await fetch('/gp/subscribe-and-save/manager/viewsubscriptions', { credentials: 'include' }); if (!r.ok) return { gone: null, why: 'list ' + r.status };
      const t = await r.text(); if (/ap\/signin|auth-workflow/i.test(r.url) || /name="password"/i.test(t)) return { gone: null, why: 'signed out' };
      const ids = new Set([...t.matchAll(/subscriptionId(?:=|"\s*:\s*")([A-Za-z0-9_-]{6,})/g)].map(x => x[1]));
      if (!ids.size) return { gone: null, why: 'list not read' }; // the list didn't load: can't tell
      if (ids.has(String(sid))) return { gone: false, left: ids.size };
      // that page only shows the first part of a long list, so "not in it" isn't proof: Amazon must also no longer offer a cancel for it
      const c = await fetch('/auto-deliveries/cancelSubscription?subscriptionId=' + encodeURIComponent(sid) + '&clientName=mydHub&enableMydExperience=1', { credentials: 'include' });
      if (!c.ok && c.status !== 404) return { gone: null, why: 'cancel page ' + c.status };
      const h = c.ok ? await c.text() : ''; const d = new DOMParser().parseFromString(h, 'text/html');
      const form = d.getElementById('cancelForm') || [...d.querySelectorAll('form')].find(x => (x.getAttribute('action') || '').includes('cancelSubscriptionAction'));
      const offered = !!(form && (d.getElementById('confirmCancelLink') || form.querySelector('select')));
      return { gone: !offered, left: ids.size, checked: 'cancel page' };
    } catch (e) { return { gone: null, why: String(e.message || e).slice(0, 80) }; }
  }
  // if Amazon asks "are you sure?" in a pop-up, press its confirm button (only inside a visible pop-up)
  function snsConfirm(kind) {
    const vis = el => !!(el && (el.offsetParent || el.getClientRects().length));
    const boxes = [...document.querySelectorAll('.a-popover:not([aria-hidden="true"]), [role=dialog], .a-modal-scroller')].filter(vis);
    for (const box of boxes) {
      const b = [...box.querySelectorAll('button,input[type=submit],a,.a-button-input,span.a-button-text')].find(x => vis(x) && (kind === 'cancel' ? /cancel (?:my )?subscription|confirm|yes|kündigen|annuler|annulla|cancelar/i : /skip|confirm|yes|überspringen|ignorer|salta|omitir/i).test((x.textContent || x.value || '').trim()) && !/^(?:no|back|close|keep|zurück|retour|indietro|volver)\b/i.test((x.textContent || x.value || '').trim()));
      if (b) { const text = (b.textContent || b.value || '').trim().slice(0, 60); setTimeout(() => b.click(), 500 + Math.random() * 600); return { clicked: true, text }; }
    }
    return { clicked: false };
  }


  // ---- signed-in email (account settings pages; not every store shows it without a password prompt) ----
  function email() {
    const st = pageState(); if (st !== 'ok') return { status: st };
    const m = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(txt(document.body));
    return { status: 'ok', email: m ? m[0].toLowerCase() : null };
  }

  // ---- signed in or out? Reads where the top-bar account link points (the same on every store and language) ----
  // On a sign-in page: is Amazon only asking for the password again (still signed in, re-checking before
  // a sensitive page like Your Orders), or is this profile fully signed out?
  // What the page looked like, for the hub to show when a store reads as signed out
  function pageInfo() {
    return { host: location.hostname.replace(/^www\./, ''), path: location.pathname.slice(0, 60), title: (document.title || '').trim().slice(0, 70),
      signInForm: !!document.querySelector('form[name="signIn"]'), emailBox: !!document.querySelector('#ap_email'), passwordBox: !!document.querySelector('#ap_password') };
  }
  function signinKind() {
    const pw = document.querySelector('#ap_password'); const em = document.querySelector('#ap_email');
    const emVisible = em && em.type !== 'hidden' && em.offsetParent !== null && !em.readOnly;
    if (/\/ap\/mfa|\/ap\/cvf/.test(location.pathname)) return 'verify';
    if (pw && !emVisible) return 'password';
    return 'signed_out';
  }
  function signedIn() {
    if (pageState() === 'signed_out') return 'out';
    if (pageState() === 'blocked') return 'blocked';
    const p = location.pathname;
    if (/^\/(gp\/css|gp\/your-account|your-orders|auto-deliveries|ax\/account|gp\/yourstore)/.test(p)) return 'in'; // account pages only load when signed in
    const link = document.querySelector('#nav-link-accountList, #nav-link-yourAccount, a[data-nav-role="signin"], #nav-al-signin a, a[data-nav-ref="nav_ya_signin"]');
    if (!link) return 'unknown';
    // The link's address is what changes when you sign in. Its data-nav-ref ("nav_ya_signin") is the same
    // signed in or out on most stores, so it is not used to decide.
    const href = link.getAttribute('href') || '';
    if (/\/ap\/signin/.test(href)) return 'out';
    if (/youraccount|homepage|your-account|\/gp\/css|\/ax\/account/.test(href)) return 'in';
    // fallback: Amazon's greeting text ("Hello, sign in" vs "Hello, <name>")
    const g = document.querySelector('#nav-link-accountList-nav-line-1, #nav-link-accountList .nav-line-1, #glow-ingress-line1');
    if (g) return /sign in|anmelden|identifiez|accedi|identifícate|identificate|inicia sesión/i.test(g.textContent || '') ? 'out' : 'in';
    return 'unknown';
  }

  // ---- diagnostics: page outline sent to Claude when a reader finds nothing ----
  function snapshot() {
    const classes = new Map(); document.querySelectorAll('[class]').forEach(e => String(e.className).split(/\s+/).forEach(c => c && classes.set(c, (classes.get(c) || 0) + 1)));
    return { url: location.href.replace(/([?&](?:ref|qid|sr|_encoding)=[^&]*)/g, ''), title: document.title, text: txt(document.body).slice(0, 6000), topClasses: [...classes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 80) };
  }


  // ---- one product page, read for the Discount profile's Amazon checks: Amazon's own offer only ----
  // Amazon's own seller IDs per store (UK, DE, FR, IT, ES)
  const AMZ_SELLERS = new Set(['A3P5ROKL5A1OLE', 'A3JWKAKR8XB7XF', 'A1X6FK5RDHNB96', 'A11IL2PNWYJU7H', 'A1AT7YVPFBWXBL']);
  const isAmazonName = t => /^\s*amazon(\.(co\.uk|de|fr|it|es))?(\s+(eu|uk|services))?(\s*s\.?\s*[aà]\.?\s*r\.?\s*l\.?)?\s*$/i.test(t || '');
  let FAST = false; // true while reading a fetched page: nothing is drawn, so "visible" means not hidden by Amazon's own classes/attributes
  const visF = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { if (e.hidden || /(^|\s)(a-hidden|aok-hidden|hidden|a-offscreen-hidden)(\s|$)/.test(typeof e.className === 'string' ? e.className : '') || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(e.getAttribute('style') || '')) return false; } return !!el; };
  const vis2 = el => FAST ? visF(el) : !!(el && (el.offsetParent || el.getClientRects().length));
  function promoLines(scope, page) { // promotion / coupon lines shown for an offer (the hub decides which are promotions)
    // on the product page itself: only the buy box / main price area, never the other-sellers panel or product carousels
    const OTHER = '#aod-container, #all-offers-display, #aod-offer-list, #aod-pinned-offer, .a-carousel-container, [data-a-carousel-options], #sims-consolidated-1_feature_div, #sp_detail, #similarities_feature_div';
    const sel = '#promoPriceBlockMessage_feature_div, #applicablePromotionList_feature_div, #applicable_promotion_list_sec, [id^="promotions_feature_div"], #quickPromoBucketContent, .promoPriceBlockMessage, #vpcButton, [id*="couponBadge"], [data-csa-c-content-id*="promotion" i], .aod-promotion-message, [id^="aod-promotion"], [id*="aod-offer-promo"]';
    const out = new Set();
    for (const el of scope.querySelectorAll(sel)) { if (!vis2(el) || (page && el.closest(OTHER))) continue; for (const line of txt(el).split(/\n+/)) { const l = line.trim(); if (l.length > 3 && l.length < 160 && !/^(terms|details|shop items|see all|learn more|redeem|apply)/i.test(l)) out.add(l.replace(/\s*(Terms|Shop items|Details)\s*$/i, '')); } }
    return [...out].slice(0, 6);
  }
  function maxQtyIn(scope) {
    const m = /(?:limit(?:ed to)?|maximum(?: of)?)\s*(\d{1,3})\s*(?:per\s*(?:customer|order|household)|units?)/i.exec(txt(scope)); if (m) return +m[1];
    const sel = scope.querySelector('select#quantity, select[name="quantity"]'); if (sel) { const n = Math.max(...[...sel.options].map(o => +o.value).filter(Number.isFinite)); if (n > 0) return Math.min(n, 30); } // 30 is the dropdown's own ceiling: "30 or more", i.e. no special limit (a limit lifted from 3 to none shows as 3 → 30)
    return null;
  }
  // Amazon's "1K+ bought in past month" line, as a number (null when the page doesn't show one)
  const boughtPM = (D = document) => { const m = /(\d+(?:[.,]\d+)?)\s*([KkMm])?\+?\s*bought in (?:the )?past month/.exec(txt(D.querySelector('#social-proofing-faceout-title-tk_bought, #socialProofingAsinFaceout_feature_div')) || txt(D.querySelector('#centerCol')).slice(0, 6000));
    if (!m) return null; const n = +m[1].replace(',', '.'); return Math.round(n * (/k/i.test(m[2] || '') ? 1000 : /m/i.test(m[2] || '') ? 1e6 : 1)); };
  async function productInfo(aod, D = document, asinGiven = null) {
    if (D === document) { const st = pageState(); if (st === 'blocked') return { status: 'blocked' }; }
    const asin = asinGiven || (/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/.exec(location.pathname) || [])[1] || null;
    if (/page not found|looking for something\?|dogs of amazon/i.test(D.title + ' ' + txt(D.querySelector('#g, #a-page')).slice(0, 300)) && !D.querySelector('#productTitle')) return { status: 'gone', asin };
    if (aod) { // the "Other sellers" panel: find Amazon's offer in it
      for (let i = 0; i < 20 && !D.querySelector('#aod-offer-list, #aod-pinned-offer'); i++) await new Promise(r => setTimeout(r, 500));
      const offers = [...D.querySelectorAll('#aod-pinned-offer, #aod-offer-list > div, #aod-offer')];
      const am = offers.find(o => { const sb = o.querySelector('#aod-offer-soldBy, [id*="soldBy"]'); const link = sb && sb.querySelector('a[href*="seller="]'); const id = link ? (/seller=([A-Z0-9]+)/.exec(link.getAttribute('href')) || [])[1] : null; return (id && AMZ_SELLERS.has(id)) || isAmazonName(txt(sb).replace(/^sold by\s*/i, '').split('\n').pop()); });
      if (!am) return { status: 'ok', asin, amazon: false, seller: 'not sold by Amazon' };
      const pm = firstMoney(txt(am.querySelector('.a-price .a-offscreen, .a-price')));
      return { status: 'ok', asin, amazon: true, price: pm ? pm.value : null, inStock: true, promos: promoLines(am), maxQty: maxQtyIn(am), from: 'other sellers' };
    }
    const buy = D.querySelector('#buybox, #desktop_buybox, #rightCol') || D.body;
    // the main buy box's own seller only: other forms on the page (Subscribe & Save, "add to basket" widgets) carry Amazon's
    // merchant ID even when the one-time offer in the buy box is a third-party seller's (their repriced £4.59…£4.69 was read as Amazon's)
    const mid = (D.querySelector('#addToCart input[name="merchantID"], #addToCart_feature_div input[name="merchantID"], #buybox #addToCart input#merchantID') || {}).value || '';
    const soldBy = txt(D.querySelector('#sellerProfileTriggerId, [offer-display-feature-name="desktop-merchant-info"] .offer-display-feature-text-message, #merchant-info, #tabular-buybox .tabular-buybox-text[tabular-attribute-name="Sold by"], #merchantInfoFeature_feature_div a, #merchantInfoFeature_feature_div .offer-display-feature-text-message'));
    const sellerName = soldBy.split('\n').map(x => x.trim()).filter(Boolean).pop() || '';
    const amazon = sellerName ? (isAmazonName(sellerName) || /sold by amazon(\.co\.uk|\.de|\.fr|\.it|\.es)?\s*\.?\s*$/i.test(sellerName)) : (AMZ_SELLERS.has(mid.toUpperCase()) || /(?:ships from and )?sold by amazon(\.co\.uk|\.de|\.fr|\.it|\.es)?\b(?! (?:eu )?marketplace)/i.test(txt(D.querySelector('#merchant-info')))); // a named seller in the buy box decides it
    const avail = txt(D.querySelector('#availability, #outOfStock, #outOfStockBuyBox_feature_div')).slice(0, 200);
    const canBuy = !!D.querySelector('#add-to-cart-button, #buy-now-button') && !/currently unavailable|out of stock|nicht verfügbar|indisponible|non disponibile|no disponible/i.test(avail);
    const otherSellers = !!D.querySelector('#aod-ingress-link, [data-action="show-all-offers-display"], #buybox-see-all-buying-choices, a[href*="aod=1"], #olpLinkWidget_feature_div a, a[href*="offer-listing"]') || /other sellers on amazon|new \(\d+\) from|weitere anbieter|autres vendeurs|altri venditori|otros vendedores/i.test(txt(D.querySelector('#olpLinkWidget_feature_div, #moreBuyingChoices_feature_div, #dynamic-aod-ingress-box')));
    if (!amazon) return { status: 'ok', asin, amazon: false, seller: (soldBy || mid || (canBuy ? 'another seller' : 'nobody')).slice(0, 80), otherSellers, inStock: canBuy, bought: boughtPM(D) };
    const pm = firstMoney(txt(D.querySelector('#corePrice_feature_div .a-offscreen, #corePriceDisplay_desktop_feature_div .a-price .a-offscreen, #apex_desktop .a-price .a-offscreen, #price_inside_buybox, #newBuyBoxPrice, #sns-base-price')));
    return { status: 'ok', asin, amazon: true, price: pm ? pm.value : null, inStock: canBuy, promos: promoLines(D, true), maxQty: maxQtyIn(buy), from: 'buy box', bought: boughtPM(D) };
  }

  // the same reading, from the page's HTML fetched in the background (no pictures, scripts or drawing): used by the fast-read test profile
  async function productInfoFast(asin) {
    const t0 = Date.now(); const r = await fetch('/dp/' + asin + '?smid=A3P5ROKL5A1OLE&psc=1', { credentials: 'include' }).catch(() => null); if (!r) return { status: 'error', message: 'no response' };
    if (/\/ap\/signin/.test(r.url)) return { status: 'signed_out' }; if (/validateCaptcha|\/errors\//.test(r.url)) return { status: 'blocked' };
    const html = await r.text(); if (/validateCaptcha|Enter the characters you see below|Type the characters you see in this image/i.test(html)) return { status: 'blocked' };
    const D = new DOMParser().parseFromString(html, 'text/html'); FAST = true;
    try { const x = await productInfo(false, D, asin); x.ms = Date.now() - t0; if (x.status === 'ok' && x.amazon === false && x.otherSellers) x.needsAod = true; return x; } finally { FAST = false; }
  }

  // ---- Tracking tab: an order's parcels (order-details page) and one parcel's tracking page ----
  // Read-only. The only click is an in-page "See all updates" style expander, never a link that leaves the page.
  // Works on .co.uk .de .fr .it .es: labels and carriers in each store's language too (EU wording: check on real pages).
  const tSleep = ms => new Promise(r => setTimeout(r, ms));
  const tClean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const tAsin = href => { const m = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i.exec(href || '') || /[?&]asin=([A-Z0-9]{10})/i.exec(href || ''); return m ? m[1].toUpperCase() : null; };
  const tAbs = href => { try { return new URL(href, location.href).href; } catch (e) { return null; } };
  const isParcelLink = a => { const h = a.getAttribute('href') || ''; return /\/progress-tracker\/package/.test(h) && !/\/preship\//.test(h); };
  function trackOrderScan() {
    const parcels = [];
    [...document.querySelectorAll('[data-component="shipmentsLeftGrid"]')].forEach((left, i) => {
      const box = left.closest('.a-fixed-right-grid') || left.parentElement || left;
      const st = left.querySelector('[data-component="shipmentStatus"]');
      const lines = st ? [...st.querySelectorAll('.od-status-message')].map(el => tClean(el.textContent)).filter(Boolean) : [];
      const qtyEls = [...left.querySelectorAll('[data-component="purchasedItemsLeftGrid"]')];
      const titleEls = [...left.querySelectorAll('[data-component="purchasedItemsRightGrid"]')];
      const items = [];
      for (let k = 0; k < Math.max(qtyEls.length, titleEls.length); k++) { // quantity badge and title paired by position
        const link = titleEls[k] ? titleEls[k].querySelector('[data-component="itemTitle"] a, a[href*="/dp/"]') : null;
        const qEl = qtyEls[k] ? qtyEls[k].querySelector('.od-item-view-qty') : null; const q = qEl ? parseInt(tClean(qEl.textContent), 10) : 1;
        const img = qtyEls[k] ? qtyEls[k].querySelector('a[href*="/dp/"]') : null;
        items.push({ asin: tAsin(link && link.getAttribute('href')) || tAsin(img && img.getAttribute('href')), title: link ? tClean(link.textContent) : '', quantity: Number.isFinite(q) && q > 0 ? q : 1 });
      }
      const conn = box.querySelector('[data-component="shipmentConnections"]');
      const tr = [...(conn || box).querySelectorAll('a[href*="/progress-tracker/package"]')].find(isParcelLink) || null;
      parcels.push({ index: i + 1, statusHeading: lines[0] || '', statusDetail: lines.slice(1).join(' · '), items, trackUrl: tr ? tAbs(tr.getAttribute('href')) : null });
    });
    if (!parcels.length) { // no component markup: at least the distinct tracking links
      const seen = new Set();
      [...document.querySelectorAll('a[href*="/progress-tracker/package"]')].filter(isParcelLink).forEach(a => { const u = tAbs(a.getAttribute('href')); if (!u || seen.has(u)) return; seen.add(u); parcels.push({ index: parcels.length + 1, statusHeading: '', statusDetail: '', items: [], trackUrl: u }); });
    }
    return parcels;
  }
  async function trackOrder() {
    const until = Date.now() + 15000;
    while (Date.now() < until) {
      const s = pageState(); if (s === 'signed_out') return { success: false, reason: 'not-logged-in', error: 'This profile is not logged in to Amazon' };
      if (s === 'blocked') return { success: false, reason: 'blocked', error: 'Amazon showed a robot check' };
      if (document.querySelector('[data-component="shipmentsLeftGrid"], [data-component="shipments"]')) break;
      await tSleep(400);
    }
    await tSleep(600);
    const parcels = trackOrderScan();
    if (!parcels.length) return { success: false, reason: 'no-parcels', error: 'No parcels found on the order page', pageText: tClean(document.body ? document.body.innerText : '').slice(0, 2500) };
    return { success: true, parcels };
  }

  const KNOWN_CARRIERS = ['Royal Mail', 'Parcelforce Worldwide', 'Parcelforce', 'DPD', 'Evri', 'Hermes Germany', 'Hermes', 'Yodel', 'DHL Paket', 'DHL', 'UPS', 'FedEx', 'Amazon Logistics', 'Amazon Shipping', 'Whistl', 'Tuffnells', 'UK Mail', 'ParcelHub', 'Arrow XL',
    'GLS', 'Colissimo', 'Chronopost', 'Poste Italiane', 'BRT', 'SEUR', 'Correos', 'Mondial Relay', 'Amazon'];
  const T_DAY = '(?:Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)(?:day)?|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica|lunes|martes|miércoles|jueves|viernes|sábado|domingo';
  const T_MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|Januar|Februar|März|Mai|Juni|Juli|Oktober|Dezember|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|dicembre|enero|febrero|abril|mayo|junio|julio|septiembre|octubre|noviembre|diciembre)\\.?';
  const T_DATE = new RegExp('(?:(?:' + T_DAY + '),?\\s+)?\\d{1,2}(?:st|nd|rd|th|\\.|er|º)?\\s+(?:de\\s+)?' + T_MON + '(?:\\s+(?:de\\s+)?\\d{4})?|(?:(?:' + T_DAY + '),?\\s+)?' + T_MON + '\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?', 'i');
  const T_TIME = /\b\d{1,2}[:.h]\d{2}(?::\d{2})?\s?(?:am|pm|AM|PM|Uhr)?\b/;
  const T_RELDAY = /^(today|yesterday|heute|gestern|aujourd'hui|hier|oggi|ieri|hoy|ayer)$/i;
  const T_DELIVERED = /deliver(ed|y completed)|zugestellt|livré|consegnato|entregado/i;
  const T_NOT_DELIVERED = /out for delivery|delivery attempt|will be delivered|to be delivered|in zustellung|wird.*zugestellt|en cours de livraison|sera livré|in consegna|sarà consegnato|en reparto|será entregado/i;
  const T_HEADLINE = /^(delivered|out for delivery|arriving|on the way|shipped|dispatched|preparing|delayed|delivery attempted|we attempted|zugestellt|in zustellung|unterwegs|versandt|livré|en cours de livraison|expédié|en route|consegnato|in consegna|spedito|in arrivo|entregado|en reparto|enviado|en camino)/i;
  function tVisible(el) { if (!el || !el.getClientRects || !el.getClientRects().length) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none'; }
  const POPUPS = ['.a-popover-modal .a-popover-content', '.a-popover.a-popover-modal', '.a-modal-scroller', '[role="dialog"]', '[aria-modal="true"]', '.a-popover-wrapper', '.a-popover'];
  function readPopup() { let best = ''; for (const sel of POPUPS) for (const el of document.querySelectorAll(sel)) { if (!tVisible(el)) continue; const t = (el.innerText || '').split('\n').map(tClean).filter(Boolean).join('\n'); if (t.length > best.length) best = t; } return best; }
  function realClick(el) { for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window })); }
  function updateTriggers() {
    const want = /^(see|view|show)\s+(all\s+)?(tracking\s+)?(updates|details|history)\b|^all\s+updates$|^tracking\s+(details|history)$|^alle\s+(updates|aktualisierungen)|^sendungsverlauf|^(voir|afficher)\s+(toutes\s+les\s+)?(mises\s+à\s+jour|détails)|^(vedi|mostra)\s+(tutti\s+gli\s+)?aggiornamenti|^(ver|mostrar)\s+(todas\s+las\s+)?actualizaciones/i;
    const c = [...document.querySelectorAll('a, button, [role="button"], span.a-declarative, .a-declarative, .a-expander-prompt, .a-expander-header')].filter(el => {
      const label = tClean(el.textContent); if (!label || label.length > 60 || !want.test(label)) return false;
      const href = el.getAttribute && el.getAttribute('href'); if (href && !/^#|^javascript/i.test(href)) return false; // a real link would leave the page
      return tVisible(el); });
    return c.filter(el => !c.some(o => o !== el && el.contains(o)));
  }
  async function openUpdates() {
    for (const el of updateTriggers().slice(0, 3)) {
      try { realClick(el); } catch (e) { continue; }
      let last = '', stable = 0; const until = Date.now() + 9000;
      while (Date.now() < until) { await tSleep(500); const t = readPopup(); if (t.length > 40) { if (t === last) { if (++stable >= 2) return t; } else { stable = 0; last = t; } } }
      if (last) return last;
    }
    return '';
  }
  function findCarrier(text) {
    const lab = /(?:Shipped with|Delivered by|Delivering with|Carrier|Shipped via|Courier|Delivery partner|Versanddienstleister|Zusteller|Versendet mit|Transporteur|Livré par|Corriere|Consegnato da|Transportista|Entregado por)\s*[:\-]?\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .&'-]{1,40}?)(?=\s{2,}|\s+(?:Tracking|Track|on\b|Delivery|Expected|Arriving|Delivered|Sendungsnummer|Numéro|Numero|Número)|[.,;\n]|$)/i.exec(text);
    if (lab) { const name = tClean(lab[1]); return KNOWN_CARRIERS.find(c => name.toLowerCase().startsWith(c.toLowerCase())) || name; }
    for (const c of KNOWN_CARRIERS) if (new RegExp('\\b' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(text)) return c;
    return null;
  }
  function findTrackingId(text, orderId) {
    const lab = /(?:Tracking\s*(?:ID|number|no\.?|#)|Sendungsnummer|Trackingnummer|Numéro de suivi|Numero di tracciamento|Número de seguimiento|ID de seguimiento)\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9-]{7,39})/i.exec(text);
    if (lab && lab[1] !== orderId) return lab[1];
    for (const re of [/\bTBA\d{9,15}\b/, /\b[A-Z]{2}\d{9}GB\b/, /\bH0[0-9A-Z]{14,17}\b/, /\b(?:JJD|JD)\d{16,20}\b/, /\b\d{14}\b/]) { const m = re.exec(text); if (m) return m[0]; }
    return null;
  }
  function historyLines(lines) {
    let start = lines.findIndex(l => /^(tracking history|shipment history|tracking updates|all updates|updates|history|package history|sendungsverlauf|historique|cronologia|historial)\b/i.test(l));
    if (start < 0) start = lines.findIndex(l => T_TIME.test(l) || T_DATE.test(l)); if (start < 0) return [];
    let end = lines.findIndex((l, i) => i > start + 2 && /^(need help|back to top|your account|conditions of use|©|get to know us|zurück nach oben|retour en haut|torna all'inizio|volver arriba)/i.test(l)); if (end < 0) end = lines.length;
    return lines.slice(start, Math.min(end, start + 90));
  }
  function parseEvents(lines) {
    const ev = []; let cur = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]; const dm = T_DATE.exec(line); const tm = T_TIME.exec(line);
      if (T_RELDAY.test(line)) { cur = line; continue; }
      if (dm && !tm && line.length <= dm[0].length + 12) { cur = tClean(dm[0]); continue; }
      if (tm) { const rest = tClean(line.replace(tm[0], '').replace(dm ? dm[0] : '', '').replace(/^[\s,·\-–—:]+|[\s,·\-–—:]+$/g, '')); const text = rest || tClean(lines[i + 1] || '');
        ev.push({ date: dm ? tClean(dm[0]) : cur, time: tClean(tm[0]), text }); if (!rest) i++; }
    }
    return ev;
  }
  function findDelivered(lines, ev) {
    const e = ev.find(x => T_DELIVERED.test(x.text) && !T_NOT_DELIVERED.test(x.text)); if (e) return { date: e.date || null, time: e.time || null, line: e.text };
    for (let i = 0; i < lines.length; i++) { if (!/^(delivered|zugestellt|livré|consegnato|entregado)\b/i.test(lines[i])) continue;
      const w = [lines[i], lines[i + 1] || '', lines[i + 2] || ''].join(' '); const t = T_TIME.exec(w), d = T_DATE.exec(w);
      return { date: d ? tClean(d[0]) : null, time: t ? tClean(t[0]) : null, line: lines[i] }; }
    return null;
  }
  async function trackPackage(orderId) {
    const until = Date.now() + 15000; let lastLen = -1, stable = 0;
    while (Date.now() < until) { // wait until the page text stops changing
      const s = pageState(); if (s === 'signed_out') return { success: false, reason: 'not-logged-in', error: 'This profile is not logged in to Amazon' };
      if (s === 'blocked') return { success: false, reason: 'blocked', error: 'Amazon showed a robot check' };
      const len = (document.body ? document.body.innerText : '').length;
      if (len > 400 && len === lastLen) { if (++stable >= 4) break; } else stable = 0; lastLen = len; await tSleep(400);
    }
    const popup = await openUpdates(); await tSleep(500);
    const all = (document.body ? document.body.innerText : '').split('\n').map(tClean).filter(Boolean); const text = all.join('\n');
    const pl = popup ? popup.split('\n') : [];
    const hist = pl.length ? pl.slice(0, 90) : historyLines(all);
    const events = parseEvents(hist);
    const oid = String(orderId || new URLSearchParams(location.search).get('orderId') || '').trim();
    return { success: true, carrier: findCarrier(text), trackingId: findTrackingId(text, oid), status: all.find(l => T_HEADLINE.test(l)) || '',
      deliveredAt: findDelivered(hist.length ? hist : all, events), popupFound: !!popup, events: events.slice(0, 60), historyRaw: hist,
      pageText: ((popup ? '[SEE ALL UPDATES POP-UP]\n' + popup + '\n\n[PAGE]\n' : '[NO POP-UP FOUND]\n') + text).slice(0, 8000) }; // pop-up first so the cap never cuts it
  }
  // ---------- Basket price watch (Discount profiles): your watched items sit in the basket, so one basket read shows every price at once ----------
  // HubAIO never checks out and never changes quantities: it only adds 1 of Amazon's own offer, reads prices, and removes items it added itself
  async function basketRead() {
    const r = await fetch('/gp/cart/view.html?ref_=nav_cart', { credentials: 'include' }).catch(() => null); if (!r) return { status: 'error', message: 'basket did not load' };
    if (/\/ap\/signin/.test(r.url)) return { status: 'signed_out' }; if (/validateCaptcha|\/errors\//.test(r.url)) return { status: 'blocked' };
    const html = await r.text(); if (/validateCaptcha|Enter the characters you see below|Type the characters you see in this image/i.test(html)) return { status: 'blocked' };
    const d = new DOMParser().parseFromString(html, 'text/html'); const items = [];
    for (const el of d.querySelectorAll('[data-asin][data-itemid], .sc-list-item[data-asin]')) {
      if (el.closest('#sc-saved-cart, [data-name="Saved Items"], #sc-secondary-list')) continue; // saved for later isn't watched
      const asin = String(el.getAttribute('data-asin') || '').toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin) || items.some(x => x.asin === asin)) continue;
      const t = (el.textContent || '').replace(/\s+/g, ' '); const pr = parseFloat(el.getAttribute('data-price'));
      items.push({ asin, price: Number.isFinite(pr) && pr > 0 ? Math.round(pr * 100) / 100 : null, avail: !/currently unavailable|out of stock|no longer available|isn't available/i.test(t), itemId: el.getAttribute('data-itemid') || null });
    }
    return { status: 'ok', items, full: /basket is full|maximum number of items|cart is full/i.test(html) };
  }
  async function basketAdd() { // on a product page opened on Amazon's own offer: Add to Basket, quantity 1
    const seen = el => !!(el && (el.offsetParent || el.getClientRects().length));
    const btn = [document.querySelector('#add-to-cart-button'), document.querySelector('input[name="submit.add-to-cart"]')].find(b => seen(b) && !b.disabled);
    if (!btn) return { status: 'no_button' };
    const q = document.querySelector('#quantity'); if (q && q.value && q.value !== '1') { q.value = '1'; q.dispatchEvent(new Event('change', { bubbles: true })); }
    btn.click(); const t0 = Date.now();
    while (Date.now() - t0 < 8000) { await new Promise(r => setTimeout(r, 400));
      const no = document.querySelector('#attachSiNoCoverage, #attach-warranty-decline, [aria-labelledby="attachSiNoCoverage-announce"]'); if (seen(no)) no.click(); // protection plan offer: No thanks
      const body = (document.body && document.body.innerText || '').slice(0, 20000);
      if (seen(document.querySelector('#NATC_SMART_WAGON_CONF_MSG_SUCCESS, #attach-added-to-cart-message, #sw-atc-details-single-container, #huc-v2-order-row-confirm-text')) || /added to (your )?basket/i.test(body) || /\/cart\/|huc|smart-wagon/.test(location.pathname)) return { status: 'ok' };
      if (/basket is full|maximum number of items/i.test(body)) return { status: 'full' }; }
    return { status: 'unknown' };
  }
  async function basketRemove(asins) { // on the basket page: Delete only the ASINs given (the items HubAIO added)
    const want = new Set((asins || []).map(a => String(a).toUpperCase())); let removed = 0;
    for (let pass = 0; pass < want.size + 1; pass++) {
      const el = [...document.querySelectorAll('[data-asin][data-itemid], .sc-list-item[data-asin]')].find(e => !e.closest('#sc-saved-cart, [data-name="Saved Items"], #sc-secondary-list') && want.has(String(e.getAttribute('data-asin')).toUpperCase()) && !e.dataset.hubGone);
      if (!el) break; const del = el.querySelector('input[name^="submit.delete"], input[value="Delete"], [data-action="delete"] input, button[data-action="delete"]'); el.dataset.hubGone = '1'; if (!del) continue;
      del.click(); removed++; await new Promise(r => setTimeout(r, 2000));
    }
    return { status: 'ok', removed };
  }
  globalThis.HUBLIB = { productInfoFast, basketRead, basketAdd, basketRemove, trackOrder, trackPackage, productInfo, snsGone, upcomingItems, pageAsins, payIssue, paymentHold, accountBan, invoices, cancelItems, snsAction, snsConfirm, summary, pageInfo, signinKind, track, address, signedIn, orders, details, snsCount, deliveries, email, snapshot, pageState, _test: { trackOrderScan, parseEvents, findCarrier, findTrackingId, findDelivered, readItems, SECURITY_RE, BAN_CLOSED_RE, BAN_HOLD_RE, relDate, findOtp, datesIn, moneyIn, firstDate, firstMoney } };
})();
