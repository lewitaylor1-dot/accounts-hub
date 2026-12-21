// Mailboxes: each hub user adds their own inboxes (IMAP + an app password). Every few minutes the hub reads new mail
// read-only, keeps only order-related messages (order confirmations, dispatch, out for delivery, delivery codes,
// delivered, cancellations, refunds, invoices) and joins them into one row per order that moves through the stages.
// App passwords are encrypted on disk (AES-256-GCM, key in data/mail.key) and never sent back to the browser.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Imap, parse, parseHeaders, decodeWords, htmlText, links, addr, hdrText } = require('./imap.js');

const PROVIDERS = {
  gmail: { name: 'Gmail', host: 'imap.gmail.com', help: 'Google account › Security › 2-Step Verification › App passwords' },
  yahoo: { name: 'Yahoo', host: 'imap.mail.yahoo.com', help: 'Yahoo account › Account security › Generate app password' },
  icloud: { name: 'iCloud', host: 'imap.mail.me.com', help: 'appleid.apple.com › Sign-In and Security › App-Specific Passwords' },
  privateemail: { name: 'Private Email (Namecheap)', host: 'mail.privateemail.com', help: 'Your normal mailbox password, or an app password if you turned on 2FA' },
  microsoft: { name: 'Outlook / Hotmail (Sign in with Microsoft)', host: 'outlook.office365.com', help: 'No app password: press Sign in with Microsoft and log in on Microsoft\'s own page' },
  other: { name: 'Other (IMAP)', host: '', help: 'Your provider\'s IMAP server name, port 993' },
};
const guessProvider = email => /@(gmail|googlemail)\./i.test(email) ? 'gmail' : /@(yahoo|ymail|rocketmail)\./i.test(email) ? 'yahoo' : /@(icloud|me|mac)\.com$/i.test(email) ? 'icloud' : /@(outlook|hotmail|live|msn)\./i.test(email) ? 'microsoft' : 'other';

// ---------- what an email is about ----------
const COURIERS = [ // name, how it shows in the sender / text, its tracking links
  ['Royal Mail', /royal ?mail/i, /royalmail\.com/i], ['Parcelforce', /parcelforce/i, /parcelforce\.com/i], ['DPD', /\bdpd\b|dpdlocal/i, /dpd\.co\.uk|dpdlocal/i],
  ['Evri', /\bevri\b|myhermes|\bhermes\b/i, /evri\.com|myhermes/i], ['Yodel', /\byodel\b/i, /yodel\.co\.uk/i], ['DHL', /\bdhl\b/i, /dhl\./i], ['UPS', /\bups\b/i, /ups\.com/i], ['FedEx', /fedex/i, /fedex\.com/i],
  ['InPost', /inpost/i, /inpost\.co\.uk/i], ['Amazon Logistics', /amazon logistics|swiship/i, /swiship/i], ['APC', /\bapc overnight\b|apc-overnight/i, /apc-overnight/i], ['Tuffnells', /tuffnells/i, /tuffnells/i], ['DX', /\bdx (freight|delivery)\b|dxdelivery/i, /dxdelivery/i],
];
// sending services: the shop is the sender's display name, not the domain
const PLATFORMS = /(^|\.)(stripe|squareup|square|sumup|paddle|gocardless|shopify(email)?|myshopify|squarespace|wix(email)?|bigcommerce|klaviyo(mail)?|sendgrid|mailchimp|mcsv|mandrillapp|amazonses|sparkpostmail|postmarkapp|mailgun|hubspot(email)?|zendesk|ebay|etsy|woocommerce|shopifyemail)\.(com|net|co\.uk|io)$/i;
const KIND = [ // checked top to bottom on the subject first, then the opening of the body; first match wins
  ['refund', /\brefund(ed)? (of|has been|is on its way|processed|issued|confirmation|for)\b|\bwe('ve| have) (issued|processed|sent) (your |a )?refund|\brefund (total|amount)\b|\byour refund\b|money back|credit(ed)? to your/i],
  ['return', /(received|got) your return|return (has been )?(received|accepted|processed)|return (is )?(on its way|in transit)|we('ve| have) received the item(s)? you returned/i],
  ['cancelled', /\bcancel+(ed|led|lation)\b|has been cancel/i],
  ['dispatched', /expecting your\s+(?:[\w&'.-]+\s+){0,6}(?:parcel|package|delivery)|we(?:'|’)?ll be in touch when we have it/i], // "we're expecting your LX PANTOS UK LTD parcel": not delivered yet
  ['delivered', /(?<!(will|to|can|should|could|may|must|would) (be |get |have been )?)\b(has been |was |been |successfully )?delivered\b(?! (today|tomorrow|between|by|on|in|to (you|your)|within|soon|next))|\bdelivery (complete|confirmation)\b|left (in|at|with) (a |your )?(safe ?place|porch|neighbour|reception)/i],
  ['collect', /ready (to|for) (collect|collection|pick ?up)|waiting (for you )?at (the |your )?(locker|store|parcelshop|pickup|post office)|collection code|available (to|for) collect/i],
  ['out', /out for delivery|arriving today|delivering today|delivered today|delivery today|with (your|the) (postie|postman|driver) today|on (its|the) way to you today|driver is (on (his|her|their) way|nearby)|today between|is coming today|scheduled for delivery today|requires? a one[- ]?time password|your delivery today/i],
  ['dispatched', /expecting your\s+(parcel|package|delivery)|dispatched|\bshipped\b|shipment|on (its|the) way|has been sent|been posted|handed (over )?to (the )?courier|track(ing)? (number|info)|track your (order|parcel|shipment)|in transit|delivery is booked|(parcel|package|order|delivery) is coming(?! soon)/i],
  ['invoice', /\b(vat |tax )?invoice\b|receipt for your payment|payment receipt|your receipt from|receipt #/i],
  ['order', /order (confirmation|confirmed|is confirmed|received|placed|summary|acknowledg)|thank(s| you) for (your )?(\w+ )?(order|shopping|purchas)|we('ve| have) (received|got) your ([\w-]+ )?order|your order (number|no|#|ref)|order (number|no\.?|#|ref)\b|purchase confirmation|receipt for your order|your receipt|^ordered:|is confirmed$|order #?[\w-]*\d[\w-]* (has been |is )?(confirmed|received|placed)|thanks for choosing/i],
  ['invoice', /\breceipt\b/i],
];
// delivery / collection codes: digits next to the words couriers use (never sign-in or bank codes)
const OTP_RE = [
  /(?:one[- ]?time (?:password|passcode|code)|\botp\b|delivery (?:code|pin|password)|safe ?pin|parcel pin|collection (?:code|pin)|share (?:this|the) code|show (?:this|the) code|give (?:this|the) code|pin code|(?:your|this|the) pin|unlock code|locker code)\D{0,70}?\b(\d{4,8})\b/i,
  /\b(\d{4,8})\b\D{0,40}?(?:is your (?:delivery |collection )?(?:code|pin|one[- ]?time password))/i,
];
const NOT_OTP_SUBJECT = /sign[- ]?in|log ?in|verification|verify|2-step|two[- ]factor|account security|security code|password reset|passcode for your account|authenticat|confirm (it'?s|its) you|bank|card/i;
const ORDER_RE = [
  /\b(\d{3}-\d{7}-\d{7})\b/, // Amazon
  /order\s*(?:number|no\.?|num|#|id|ref(?:erence)?)\s*(?:is|:|#|-)?\s*#?\s*([A-Z0-9][A-Z0-9-]{2,24})\b/i,
  /order\s*#\s*([A-Z0-9-]{3,25})\b/i,
  /\border\s+([A-Z]{0,4}-?\d[A-Z0-9-]{3,22})\b/i, // "your order 1234567890 is on its way", "order SD7781234"
  /\border\s+([A-Z0-9]{5,20})\b(?=[^\n]{0,40}(dispatch|ship|deliver|cancel|refund|return|confirm|is|has))/i, // "order Y1A2B3C4"
  /\b(?:ref(?:erence)?|confirmation)\s*(?:number|no\.?|#)?\s*[:#]\s*([A-Z0-9][A-Z0-9-]{4,24})\b/i,
  /\b(?:receipt|invoice)\b[^#\n]{0,60}#\s?([A-Z0-9][A-Z0-9-]{3,20})\b/i, // "Your receipt from MMT Distribution Ltd #2541-0319"
];
const TRACK_LABEL = /\b(?:tracking (?:number|no\.?|code|reference|id)|track(?:ing)? ref|(?:parcel|shipment|consignment) (?:number|no\.?|id|reference)|parcel number is|your (?:parcel|package|shipment)(?=\s*:))\s*(?:is|:|#)?\s*:?\s*([A-Z0-9]*\d[A-Z0-9]*(?:\s\d{2,6}){0,6})(?![A-Za-z])/i;
const TRACK_FMT = [/\b(?:shipment|consignment|parcel)\s+([A-Z0-9]{10,30})\b/i, /\b([A-Z]{2}\d{9}GB)\b/, /\b(1Z[A-Z0-9]{16})\b/, /\b(JD\d{16,18})\b/, /\b(H[0-9A-Z]{15})\b/, /\b(\d{24})\b/];
const MONEY = /(sub\s*-?\s*total|order total|order value|grand total|total (?:paid|charged|to pay|amount|price|cost)|amount (?:paid|charged)|payment of|you (?:sent|paid)|guide price|estimated total|\btotal(?:\s*\(inc[^)]{0,20}\))?)\s*:?\s*(?:\t|\s)*(£|€|GBP|EUR)?\s?(\d{1,6}(?:,\d{3})*(?:\.\d{2}))\s?(GBP|EUR)?/gi;
const NOT_ORDER = /newsletter|unsubscribe from (this|these)|% off|sale (now on|ends)|new arrivals|you might (also )?like|recommended for you|deals|black friday|cyber monday|\bwin\b|competition|survey|review (your|a) (purchase|order)|rate your|how did|meet your expectations|tell us (what|how)|password reset|verify your email|sign[- ]in|security alert|new device|log ?in|confirm your email|points statement|free delivery on your next|track down|gift guide|subscribe (and|&|&amp;) save|upcoming (subscribe|delivery)|back in stock|price drop alert|selling fast|in your (bag|basket|cart)|buy now,? pay later|pay later|available for your|introducing|new feature|your (shipping )?label is ready|label (has been )?created|shipping label/i;

// Amazon Seller Central mail (your customers' orders, returns, payments, buyer messages): sales, not your purchases
const SELLER_FROM = /^(seller-notification|seller-answers|sellercentral|seller-central|seller-performance|seller-guarantee|seller-billing|selling-partner|sp-|payments-messages|payments-bounce|atoz-guarantee|merch-|fba-|inbound-|sell-|seller|advertising|ads-|amazon-ads|vat-invoice|vat-calculation|brand-registry|vendor)[^@]*@(?:[a-z.-]*\.)?amazon\.|@marketplace\.amazon\.|@sellercentral\.amazon\.|@sellercentral-europe\.amazon\.|@advertising\.amazon\./i;
const SELLER_SUBJECT = /^(sold|item sold)\b|sold,? (dispatch|ship) now|(shipped|dispatched|sent) your sold item|your sold item|sold item\(s\)|^(dispatch|ship) now|refund initiated for order|return request|order cancellation request|a-to-z|buyer message|message from (an )?amazon customer|inquiry from (an )?amazon customer|settlement|disbursement|payment (summary|report)|seller central|selling partner|your listing|inventory (report|alert)|\bfba\b|inbound shipment|removal order|account health|performance notification|policy warning|customer return|amazon ads|advertising|sponsored products|selling fees?|seller fees?|seller invoice|fba fees?|subscription fee|professional selling|vat invoice for (your )?(selling|seller|fba|advertising)|tax invoice from amazon eu|brand registry|your listings?|listing (suppressed|removed|blocked)|stranded inventory|storage fees?|reimbursement|safe-t claim|case id|selling on amazon/i;
function isSellerMail(fromEmail, subject) { const f = String(fromEmail || '').toLowerCase(); return SELLER_FROM.test(f) || (/amazon\./.test(f) && SELLER_SUBJECT.test(String(subject || ''))); }
function domainOf(email) { return String(email || '').split('@')[1] || ''; }
// iCloud Hide My Email forwards mail from a relay address: auto-confirm_at_amazon_co_uk_yvcc8121dtvx16_86rd6108@icloud.com is really auto-confirm@amazon.co.uk
function unrelay(email) { const m = /^(.+?)_at_([a-z0-9_-]+?)_[a-z0-9]{8,}_[a-z0-9]{6,}@icloud\.com$/i.exec(String(email || '')); return m ? (m[1] + '@' + m[2].replace(/_/g, '.')).toLowerCase() : String(email || ''); }
function retailerFrom(fromEmail, fromName, retailerOf) {
  const full = domainOf(fromEmail).toLowerCase(); const name = String(fromName || '').replace(/["']/g, '').trim().replace(/^.{1,30}\s+(?:from|at|@)\s+(.{2,40})$/i, '$1'); // "Adelina from Qogita" -> Qogita
  const courier = COURIERS.find(c => c[1].test(full) || c[1].test(name));
  if (PLATFORMS.test(full) && name) return { name: name.slice(0, 60), domain: null, courier: courier ? courier[0] : null };
  const d = full.replace(/^(e|em|email|mail|mailer|info|news|noreply|no-reply|orders?|shop|store|service|customerservice|notifications?|updates?|marketing|uk|mg|bounce|reply|transactional|tx|t|mcinfo)\d*\./i, '');
  const r = retailerOf ? retailerOf('https://' + d) : null;
  const nice = name && !/^(no-?reply|orders?|customer ?service(s)?|service|info|support|team|notifications?|store|shop)$/i.test(name) && name.length <= 40 ? name.replace(/\s+(UK|Ltd|Limited|plc|Online|Store|Shop)$/i, '').replace(/\.(co\.uk|com)$/i, '') : null;
  const label = r ? r.domain.split('.')[0] : ''; const known = r && r.name !== label.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()); // a shop the hub knows by name (Argos, John Lewis…)
  const sq = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const name2 = known ? r.name : nice && r && sq(nice).includes(sq(label).slice(0, 5)) ? nice : r ? r.name : nice;
  return { name: name2 || d || 'Unknown', domain: (r && r.domain) || d, courier: courier ? courier[0] : null };
}
// courier emails: which shop the parcel is from ("Your parcel from Boots", "Shipper: JOHN LEWIS", PayPal "payment to Gamers Den Ltd")
function shopInText(t) {
  const m = /(?:[Pp]arcel|[Oo]rder|[Dd]elivery|[Ii]tem|[Ss]hipment|[Cc]onsignment|[Pp]ackage|[Pp]urchase)(?:\s+(?:number|no\.?|ref(?:erence)?):?)?(?:\s+[A-Z0-9]{6,30})?\s+from\s+(\p{Lu}[\p{L}\p{N}&'’-]*(?:\.(?:co\.uk|com|uk))?(?:[ \t]+(?:[\p{Lu}&][\p{L}\p{N}&'’-]*|of|and)){0,3})/u.exec(t || '') || /\bshipper:\s*([A-Z][\w&'’. -]{1,40})/i.exec(t || '') || /receipt from\s+([A-Z][\w&'’-]*(?:[ \t]+[A-Z&][\w&'’-]*){0,3})/.exec(t || '') || /payment (?:of [^\n]{0,20} )?to\s+([A-Z][\w&'’-]*(?:[ \t]+[A-Z&][\w&'’-]*){0,3})/.exec(t || '');
  if (!m) return null; const x = m[1].trim().replace(/\s+(is|has|will|was|are|at|on|in)$/i, '').replace(/[.,]$/, '');
  if (/^(Amazon\.co\.uk|Amazon)$/i.test(x)) return 'Amazon'; if (COURIERS.some(c => c[1].test(x)) || /^(your|the|our|us|today|tomorrow)$/i.test(x)) return null;
  return x.length > 1 ? x.replace(/^[A-Z ]+$/, w => w.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())) : null;
}
function amountOf(t) { // the order total: "Order total" / "Grand total" / "Total paid" beat a plain "Total", which beats "Guide price"; "Subtotal" never counts
  let best = null; MONEY.lastIndex = 0; let m;
  while ((m = MONEY.exec(t || ''))) { const lab = m[1].toLowerCase(); if (/sub/.test(lab)) continue; if (!m[2] && !m[4]) continue;
    const score = /order total|order value|grand total|total (paid|charged|to pay)|amount (paid|charged)/.test(lab) ? 4 : /^total/.test(lab.trim()) || /total (amount|price|cost)|estimated total/.test(lab) ? 3 : /payment of|you (sent|paid)/.test(lab) ? 2 : 1;
    const v = +m[3].replace(/,/g, ''); if (!(v > 0)) continue; if (!best || score > best.score || (score === best.score && lab.trim() === 'total')) best = { score, v, cur: /€|EUR/.test((m[2] || '') + (m[4] || '')) ? 'EUR' : 'GBP' }; }
  return best;
}
function classify({ subject, text, fromEmail, fromName, html }) {
  subject = String(subject || ''); text = String(text || '');
  const all = subject + '\n' + text; const head = subject + '\n' + text.slice(0, 1500);
  let kind = null; for (const [k, re] of KIND) if (re.test(subject)) { kind = k; break; }
  if (!kind) for (const [k, re] of KIND) if (re.test(text.slice(0, 1200))) { kind = k; break; }
  let otp = null;
  if (!NOT_OTP_SUBJECT.test(subject) && /deliver|parcel|package|courier|driver|collect|locker|order|postie/i.test(all)) for (const re of OTP_RE) { const m = re.exec(all); if (m && !/^(19|20)\d\d$/.test(m[1])) { otp = m[1]; break; } }
  if (otp && !['delivered', 'collect', 'cancelled', 'refund', 'return'].includes(kind) && !(kind === 'dispatched' && /expecting your|be in touch when we have it/i.test(head))) kind = /collect|locker|pick ?up/i.test(head) ? 'collect' : 'out';
  let orderRef = null; for (const re of ORDER_RE) { const m = re.exec(all); if (m && /\d/.test(m[1]) && (m[1].match(/\d/g) || []).length >= 3 && !/^(19|20)\d{2}$/.test(m[1]) && !/^\d{1,2}[/-]\d{1,2}/.test(m[1])) { orderRef = m[1].toUpperCase().replace(/-+$/, ''); break; } }
  const lk = links(html); let tracking = null, courier = null;
  for (const c of COURIERS) { const l = lk.find(x => c[2].test(x.href)); if (l) { tracking = l.href; courier = c[0]; break; } }
  if (!tracking) { const l = lk.find(x => /track/i.test(x.text + ' ' + x.href) && /^https?:/i.test(x.href)); if (l) tracking = l.href; }
  if (!courier) { const c = COURIERS.find(c => c[1].test(fromName || '') || c[1].test(domainOf(fromEmail)) || c[1].test(head)); if (c) courier = c[0]; }
  let trackNo = null; const tm = TRACK_LABEL.exec(all); if (tm) trackNo = tm[1].replace(/\s+/g, '').toUpperCase();
  if (!trackNo) for (const re of TRACK_FMT) { const m = re.exec(all + ' ' + (tracking || '')); if (m) { trackNo = m[1].toUpperCase(); break; } }
  if (trackNo && (trackNo === orderRef || /^(19|20)\d{2}$/.test(trackNo) || trackNo.length < 8)) trackNo = null;
  const am = amountOf(all); const amount = am ? am.v : null; const currency = am ? am.cur : null;
  if (/your (shipping )?label is ready|label (has been )?created|shipping label|buy now,? pay later/i.test(subject)) kind = null; // labels you print, finance offers: never an order
  else if (NOT_ORDER.test(subject) && !(otp || (kind && ['out', 'collect', 'dispatched', 'delivered'].includes(kind) && (trackNo || tracking)))) kind = null; // marketing, surveys, sign-in mail
  else if (NOT_ORDER.test(head) && !orderRef && !otp && !trackNo) kind = null;
  if (kind === 'invoice' && !orderRef && !amount && !/invoice|receipt/i.test(subject)) kind = null;
  const noCharge = kind === 'cancelled' && /(won'?t|will not|haven'?t|have not|has not|hasn'?t|were not|weren'?t|not) (be |been |yet been )?(charged|billed)|no (payment|charge|money) (was|has been|will be) taken|payment (was|has) not been taken/i.test(text);
  return { kind, otp, orderRef, tracking, courier, trackNo, amount: Number.isFinite(amount) ? amount : null, currency, noCharge };
}

// ---- your eBay sales (as the seller): "You made the sale for …" emails → the eBay sales channel, for the prep centre ----
const EBAY_FROM = /(^|[@.])ebay\.(co\.uk|com|de|fr|it|es|ie|com\.au)$/i;
const EBAY_SALE_SUBJECT = /you made the sale|you(?:'|’)ve sold|your (?:ebay )?item(?:s)? (?:has |have )?sold|you(?:'|’)ve got a sale|congratulations.{0,30}sold|item sold!?/i;
function isEbaySale(fromEmail, subject) { return EBAY_FROM.test(String(fromEmail || '').toLowerCase()) && EBAY_SALE_SUBJECT.test(String(subject || '')) && !/order confirmed|your order|you bought|you won|purchase/i.test(String(subject || '')); }
function parseEbaySale(subject, text) {
  const t = String(text || '').replace(/\r/g, ''); const one = s => String(s || '').replace(/\s+/g, ' ').trim();
  const grab = re => { const m = re.exec(t); return m ? one(m[1]).slice(0, 160) : null; };
  let title = one(String(subject || '').replace(/^.*?(you made the sale for|you(?:'|’)ve sold|item sold!?|your ebay item sold!?|congratulations[^:]*:)\s*/i, '').replace(/^[:\-–\s]+/, ''));
  if (!title || title.length < 4) title = grab(/you made the sale for\s*:?\s*([^\n]{4,160})/i) || 'eBay item';
  const items = [];
  // several items in one order: blocks of "Quantity: n" near a title; at least the one in the subject
  const qty = +(grab(/quantity(?: sold)?\s*:?\s*(\d{1,4})/i) || 1);
  items.push({ title: title.slice(0, 160), qty: qty > 0 ? qty : 1 });
  return {
    items,
    orderNo: grab(/order (?:number|no\.?)\s*:?\s*(\d{2}-\d{5}-\d{5})/i) || grab(/\b(\d{2}-\d{5}-\d{5})\b/),
    itemNo: grab(/item (?:number|no\.?|id)\s*:?\s*(\d{9,15})/i),
    label: grab(/custom label(?: \(sku\))?\s*:?\s*([^\n]{1,80})/i) || grab(/\bsku\s*:\s*([^\n]{1,80})/i),
    service: grab(/(?:postage|shipping|delivery) service\s*:?\s*([^\n]{2,80})/i),
    postBy: grab(/(?:post|dispatch|ship|send)(?: it)? by\s*:?\s*([^\n]{3,40})/i),
  };
}
module.exports = function makeMail({ db, now, dataDir, discordPost, retailerOf, metaGet, metaSet }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS mailboxes(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, label TEXT NOT NULL, email TEXT NOT NULL, provider TEXT, host TEXT NOT NULL, port INTEGER NOT NULL DEFAULT 993, login TEXT NOT NULL, pass_enc TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1, uid_validity TEXT, last_uid INTEGER DEFAULT 0, checked_at TEXT, ok_at TEXT, error TEXT, created_at TEXT NOT NULL, UNIQUE(user_id, email));
CREATE TABLE IF NOT EXISTS mail_msgs(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, mailbox_id INTEGER NOT NULL, uid INTEGER NOT NULL, msg_id TEXT, at TEXT, from_email TEXT, from_name TEXT, to_email TEXT, subject TEXT,
  retailer TEXT, retailer_domain TEXT, kind TEXT, order_ref TEXT, otp TEXT, tracking TEXT, track_no TEXT, courier TEXT, amount REAL, currency TEXT, snippet TEXT, order_id INTEGER, files TEXT, dismissed INTEGER DEFAULT 0, UNIQUE(mailbox_id, uid));
CREATE INDEX IF NOT EXISTS mail_msgs_user ON mail_msgs(user_id, at);
CREATE INDEX IF NOT EXISTS mail_msgs_mid ON mail_msgs(mailbox_id, msg_id);
CREATE TABLE IF NOT EXISTS mail_orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, key TEXT NOT NULL, retailer TEXT, retailer_domain TEXT, order_ref TEXT, mailbox_id INTEGER, to_email TEXT, placed_at TEXT, total REAL, currency TEXT,
  status TEXT NOT NULL, courier TEXT, tracking TEXT, track_no TEXT, otp TEXT, otp_at TEXT, dispatched_at TEXT, out_at TEXT, delivered_at TEXT, cancelled_at TEXT, refunded_at TEXT, updated_at TEXT NOT NULL, done INTEGER DEFAULT 0, UNIQUE(user_id, key));
CREATE TABLE IF NOT EXISTS mail_oauth(state TEXT PRIMARY KEY, user_id INTEGER NOT NULL, label TEXT, mailbox_id INTEGER, verifier TEXT NOT NULL, nonce_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mail_filters(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, mailbox_id INTEGER, created_at TEXT NOT NULL, UNIQUE(user_id, kind, value, mailbox_id));
CREATE TABLE IF NOT EXISTS mail_files(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, msg_id INTEGER NOT NULL, order_id INTEGER, name TEXT, size INTEGER, file TEXT NOT NULL, at TEXT);`);
  db.exec(`CREATE TABLE IF NOT EXISTS mail_senders(user_id INTEGER NOT NULL, mailbox_id INTEGER NOT NULL, email TEXT NOT NULL, name TEXT, n INTEGER, last_at TEXT, unsub_url TEXT, unsub_mail TEXT, one_click INTEGER, scanned_at TEXT, done TEXT, PRIMARY KEY(user_id, mailbox_id, email));
CREATE TABLE IF NOT EXISTS mail_rules(user_id INTEGER NOT NULL, mailbox_id INTEGER NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(user_id, mailbox_id, email));
CREATE TABLE IF NOT EXISTS mail_autolog(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, mailbox_id INTEGER NOT NULL, email TEXT, subject TEXT, msg_id TEXT, at TEXT, folder TEXT, result TEXT, restored_at TEXT);
CREATE TABLE IF NOT EXISTS mail_cleanlog(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, mailbox_id INTEGER, email TEXT, action TEXT, n INTEGER, kept INTEGER, result TEXT, at TEXT);`);
  for (const sql of ['ALTER TABLE mailboxes ADD COLUMN deep_at TEXT']) { try { db.exec(sql); } catch (e) { } }
  for (const sql of ['ALTER TABLE mailboxes ADD COLUMN personal INTEGER DEFAULT 0', 'ALTER TABLE mail_orders ADD COLUMN personal INTEGER',
    'ALTER TABLE mail_orders ADD COLUMN returned_at TEXT', 'ALTER TABLE mail_orders ADD COLUMN chased_at TEXT', 'ALTER TABLE mail_orders ADD COLUMN chase_n INTEGER DEFAULT 0', 'ALTER TABLE mail_orders ADD COLUMN replied_at TEXT', 'ALTER TABLE mail_orders ADD COLUMN replied_msg INTEGER', 'ALTER TABLE mail_orders ADD COLUMN chase_ping INTEGER DEFAULT 0']) { try { db.exec(sql); } catch (e) { /* already there */ } }
  db.exec('CREATE TABLE IF NOT EXISTS mail_contacts(user_id INTEGER NOT NULL, shop TEXT NOT NULL, email TEXT NOT NULL, at TEXT, PRIMARY KEY(user_id, shop))'); // a shop's support address, typed once when chasing a refund
  // Amazon emails that came through an iCloud Hide My Email address were credited to "Icloud": credit the real sender (once)
  try { if (!metaGet || !metaGet('mail_relay_v1')) { const fix = db.prepare('SELECT id, from_email, from_name, order_id FROM mail_msgs WHERE from_email LIKE ?').all('%at%@icloud.com').filter(x => unrelay(x.from_email) !== x.from_email);
      for (const x of fix) { const r = retailerFrom(unrelay(x.from_email), x.from_name, retailerOf); db.prepare('UPDATE mail_msgs SET retailer=?, retailer_domain=? WHERE id=?').run(r.name, r.domain, x.id); if (x.order_id) db.prepare("UPDATE mail_orders SET retailer=?, retailer_domain=COALESCE(?, retailer_domain) WHERE id=? AND (retailer IS NULL OR lower(retailer)='icloud')").run(r.name, r.domain, x.order_id); }
      if (metaSet) metaSet('mail_relay_v1', String(fix.length)); } } catch (e) { console.error('mail relay fix', e.message); }
  const DIR = path.join(dataDir, 'mail'); const KEY_FILE = path.join(dataDir, 'mail.key');
  let K = null; const key = () => { if (K) return K; if (!fs.existsSync(KEY_FILE)) fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString('base64'), { mode: 0o600 }); return (K = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'base64')); };
  const enc = s => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv); const ct = Buffer.concat([c.update(String(s), 'utf8'), c.final()]); return [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.'); };
  const dec = s => { const [iv, tag, ct] = String(s).split('.').map(x => Buffer.from(x, 'base64')); const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); };
  const str = (v, n) => String(v ?? '').trim().slice(0, n);

  // ---------- mailboxes ----------
  function list(userId) {
    return db.prepare('SELECT id, label, email, provider, host, port, login, enabled, personal, checked_at, ok_at, error, created_at, (SELECT COUNT(*) FROM mail_msgs m WHERE m.mailbox_id=mailboxes.id) msgs FROM mailboxes WHERE user_id=? ORDER BY id').all(userId)
      .map(r => ({ id: r.id, label: r.label, email: r.email, provider: r.provider, host: r.host, port: r.port, login: r.login, enabled: !!r.enabled, personal: !!r.personal, checkedAt: r.checked_at, okAt: r.ok_at, error: r.error || '', msgs: r.msgs }));
  }
  async function test(b) { const c = new Imap({ host: b.host, port: b.port, user: b.login, pass: b.pass, timeout: 20000 }); try { await c.connect(); await c.login(); const x = await c.examine('INBOX'); return { ok: true, messages: x.exists }; } finally { await c.logout(); } }
  async function save(userId, b) { // add, or change an existing one (an empty password keeps the saved one)
    const email = str(b.email, 200).toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter the mailbox\'s email address');
    const provider = PROVIDERS[b.provider] ? b.provider : guessProvider(email); if (provider === 'microsoft') throw new Error('Outlook and Hotmail don\'t allow app passwords: choose "Outlook / Hotmail" as the provider and press Sign in with Microsoft.');
    const host = str(b.host || (PROVIDERS[provider] || {}).host, 200); if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) throw new Error('Enter the IMAP server, e.g. imap.example.com');
    const port = Math.trunc(+b.port || 993); const login = str(b.login || email, 200); const label = str(b.label, 60) || email.split('@')[0];
    const old = b.id ? db.prepare('SELECT * FROM mailboxes WHERE id=? AND user_id=?').get(+b.id, userId) : null; if (b.id && !old) throw new Error('Mailbox not found');
    const pass = (['gmail', 'yahoo', 'icloud'].includes(provider) ? String(b.pass || '').replace(/\s+/g, '') : String(b.pass || '')) || (old ? dec(old.pass_enc) : ''); // app passwords are shown in groups with spaces; a normal password may really contain spaces if (!pass) throw new Error('Paste the app password');
    const t = await test({ host, port, login, pass }).catch(e => { throw new Error('Couldn\'t sign in: ' + (e.message || e) + (provider !== 'other' ? '. Check it\'s an app password (' + PROVIDERS[provider].help + '), not your normal password.' : '')); });
    if (old) db.prepare('UPDATE mailboxes SET label=?, email=?, provider=?, host=?, port=?, login=?, pass_enc=?, enabled=1, error=NULL WHERE id=?').run(label, email, provider, host, port, login, enc(pass), old.id);
    else db.prepare('INSERT INTO mailboxes(user_id,label,email,provider,host,port,login,pass_enc,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(userId, label, email, provider, host, port, login, enc(pass), now());
    const id = old ? old.id : db.prepare('SELECT id FROM mailboxes WHERE user_id=? AND email=?').get(userId, email).id;
    setTimeout(() => checkOne(id).catch(() => {}), 500);
    return { ok: true, id, messages: t.messages };
  }
  function setEnabled(userId, id, on) { return db.prepare('UPDATE mailboxes SET enabled=? WHERE id=? AND user_id=?').run(on ? 1 : 0, +id, userId).changes > 0; }
  // personal purchases: a whole mailbox, every order sent to one address, or a single order. Left out of the Business overview
  // (and the weekly summary), still shown everywhere else so codes and deliveries keep working.
  function setMailboxPersonal(userId, id, on) { return db.prepare('UPDATE mailboxes SET personal=? WHERE id=? AND user_id=?').run(on ? 1 : 0, +id, userId).changes > 0; }
  function personalTest(userId) {
    const mbs = new Set(db.prepare('SELECT id FROM mailboxes WHERE user_id=? AND personal=1').all(userId).map(r => r.id));
    const addrs = new Set(db.prepare("SELECT lower(value) v FROM mail_filters WHERE user_id=? AND kind='personal'").all(userId).map(r => r.v));
    return o => o.personal === 1 ? true : o.personal === 0 ? false : mbs.has(o.mailbox_id) || addrs.has(String(o.to_email || '').toLowerCase());
  }
  function setOrderPersonal(userId, id, val, always) { // val: true personal, false business, null = follow the mailbox / address rules
    const o = db.prepare('SELECT id, to_email FROM mail_orders WHERE id=? AND user_id=?').get(+id, userId); if (!o) return { ok: false };
    db.prepare('UPDATE mail_orders SET personal=? WHERE id=?').run(val == null ? null : val ? 1 : 0, o.id);
    if (always && o.to_email) {
      if (val) db.prepare("INSERT OR IGNORE INTO mail_filters(user_id,kind,value,mailbox_id,created_at) VALUES(?,'personal',?,NULL,?)").run(userId, String(o.to_email).toLowerCase(), now());
      else db.prepare("DELETE FROM mail_filters WHERE user_id=? AND kind='personal' AND lower(value)=?").run(userId, String(o.to_email).toLowerCase());
      db.prepare('UPDATE mail_orders SET personal=NULL WHERE user_id=? AND lower(to_email)=? AND id<>?').run(userId, String(o.to_email).toLowerCase(), o.id);
    }
    return { ok: true };
  }
  // ---------- Clean up: who fills your inboxes, unsubscribe, move to Trash ----------
  // The only place the hub changes a mailbox, and only when you press a button. Emails the hub kept as order emails
  // (confirmations, dispatch, delivery codes, invoices, refunds) are never moved, whoever sent them.
  const openBox = async mb => mb.provider === 'microsoft' ? new Imap({ host: mb.host, port: mb.port, user: mb.login, token: await msAccess(mb) }) : new Imap({ host: mb.host, port: mb.port, user: mb.login, pass: dec(mb.pass_enc) });
  const cleanBusy = new Set();
  function unsubOf(hd) {
    const v = decodeWords(hd['list-unsubscribe'] || ''); const parts = [...v.matchAll(/<([^>]+)>/g)].map(m => m[1].trim());
    const url = parts.find(x => /^https:\/\//i.test(x)) || null; const mail = parts.find(x => /^mailto:/i.test(x)) || null;
    return { url: url ? url.slice(0, 1000) : null, mail: mail ? mail.slice(0, 500) : null, oneClick: !!(url && /one-click/i.test(hd['list-unsubscribe-post'] || '')) };
  }
  async function scanSenders(userId, id) {
    const mb = db.prepare('SELECT * FROM mailboxes WHERE id=? AND user_id=?').get(+id, userId); if (!mb) throw new Error('Mailbox not found');
    if (cleanBusy.has(mb.id)) throw new Error('Already working on this mailbox'); cleanBusy.add(mb.id);
    let c = null; const by = new Map();
    try {
      c = await openBox(mb); await c.connect(); await c.login(); await c.examine('INBOX');
      const uids = (await c.searchSince(new Date(Date.now() - 30 * 864e5))).slice(-4000);
      for (let i = 0; i < uids.length; i += 250) {
        for (const h of await c.headerFields(uids.slice(i, i + 250), ['FROM', 'DATE', 'LIST-UNSUBSCRIBE', 'LIST-UNSUBSCRIBE-POST'])) {
          const hd = parseHeaders(hdrText(h.head)); const f = addr(hd.from); if (!f.email || !f.email.includes('@')) continue;
          const e = by.get(f.email) || { email: f.email, name: '', n: 0, last: '', url: null, mail: null, oneClick: false }; e.n++;
          if (!e.name && f.name) e.name = f.name.slice(0, 80); const at = (() => { const t = Date.parse(hd.date || ''); return isFinite(t) ? new Date(t).toISOString() : ''; })(); if (at > e.last) e.last = at;
          const u = unsubOf(hd); if (u.url && !e.url) e.url = u.url; if (u.mail && !e.mail) e.mail = u.mail; if (u.oneClick) e.oneClick = true;
          by.set(f.email, e);
        }
      }
    } finally { cleanBusy.delete(mb.id); if (c) await c.logout(); }
    const t = now(); const done = new Map(db.prepare('SELECT email, done FROM mail_senders WHERE user_id=? AND mailbox_id=?').all(userId, mb.id).map(r => [r.email, r.done]));
    db.prepare('DELETE FROM mail_senders WHERE user_id=? AND mailbox_id=?').run(userId, mb.id);
    const ins = db.prepare('INSERT INTO mail_senders(user_id,mailbox_id,email,name,n,last_at,unsub_url,unsub_mail,one_click,scanned_at,done) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    for (const e of by.values()) ins.run(userId, mb.id, e.email, e.name, e.n, e.last || null, e.url, e.mail, e.oneClick ? 1 : 0, t, done.get(e.email) || null);
    return { ok: true, senders: by.size };
  }
  function senders(userId) {
    const kept = new Map(); for (const r of db.prepare('SELECT mailbox_id, lower(from_email) e, COUNT(*) n FROM mail_msgs WHERE user_id=? GROUP BY mailbox_id, lower(from_email)').all(userId)) kept.set(r.mailbox_id + '|' + r.e, r.n);
    return db.prepare('SELECT s.*, m.label FROM mail_senders s JOIN mailboxes m ON m.id=s.mailbox_id WHERE s.user_id=? ORDER BY s.n DESC, s.email LIMIT 400').all(userId).map(r => ({
      mailboxId: r.mailbox_id, mailbox: r.label, email: r.email, name: r.name || '', count: r.n, lastAt: r.last_at, scannedAt: r.scanned_at, done: r.done || '',
      rule: !!db.prepare('SELECT 1 FROM mail_rules WHERE user_id=? AND mailbox_id=? AND email=?').get(userId, r.mailbox_id, r.email), unsub: r.one_click ? 'oneclick' : r.unsub_url ? 'page' : r.unsub_mail ? 'mail' : null, unsubUrl: r.one_click ? null : r.unsub_url, unsubMail: r.unsub_mail, orderEmails: kept.get(r.mailbox_id + '|' + r.email) || 0 }));
  }
  const privateIp = ip => /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) || /^(::1|::|f[cd]|fe80|::ffff:(10|127|192\.168|169\.254)\.)/i.test(ip);
  async function unsubscribe(userId, mailboxId, email) { // RFC 8058 one-click: a POST the sender built for exactly this
    const r = db.prepare('SELECT * FROM mail_senders WHERE user_id=? AND mailbox_id=? AND email=?').get(userId, +mailboxId, String(email || '').toLowerCase());
    if (!r || !r.one_click || !r.unsub_url) throw new Error('This sender doesn\'t offer one-click unsubscribe: use their unsubscribe page');
    let u; try { u = new URL(r.unsub_url); } catch (e) { throw new Error('Their unsubscribe link is broken'); }
    if (u.protocol !== 'https:') throw new Error('Their unsubscribe link isn\'t secure');
    const ips = await require('dns').promises.lookup(u.hostname, { all: true }).catch(() => []); if (!ips.length || (!process.env.HUB_TEST_UNSUB_LOCAL && ips.some(x => privateIp(x.address)))) throw new Error('Their unsubscribe link points somewhere the hub won\'t call');
    let res; try { res = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click', redirect: 'manual', signal: AbortSignal.timeout(20000) }); }
    catch (e) { throw new Error('Couldn\'t reach ' + u.hostname + ': ' + (e.cause && e.cause.code || e.message)); }
    const ok = res.status < 400; const t = now();
    db.prepare('INSERT INTO mail_cleanlog(user_id,mailbox_id,email,action,n,kept,result,at) VALUES(?,?,?,?,?,?,?,?)').run(userId, r.mailbox_id, r.email, 'unsubscribe', null, null, ok ? 'ok' : 'HTTP ' + res.status, t);
    if (!ok) throw new Error(u.hostname + ' answered ' + res.status + ': try their unsubscribe page instead');
    db.prepare("UPDATE mail_senders SET done=? WHERE user_id=? AND mailbox_id=? AND email=?").run('unsubscribed ' + t, userId, r.mailbox_id, r.email);
    return { ok: true };
  }
  async function trashSender(userId, mailboxId, email) {
    email = String(email || '').toLowerCase(); if (!/^[^@\s"]+@[^@\s"]+$/.test(email)) throw new Error('Bad sender address');
    const mb = db.prepare('SELECT * FROM mailboxes WHERE id=? AND user_id=?').get(+mailboxId, userId); if (!mb) throw new Error('Mailbox not found');
    if (cleanBusy.has(mb.id) || busy.has(mb.id)) throw new Error('The hub is reading this mailbox right now: try again in a minute'); cleanBusy.add(mb.id);
    let c = null; let moved = 0, kept = 0, folder = null;
    try {
      c = await openBox(mb); await c.connect(); await c.login();
      const caps = await c.caps(); folder = await c.trashFolder(); if (!folder) throw new Error('Couldn\'t find this mailbox\'s Trash folder, so nothing was moved');
      const box = await c.selectRW('INBOX');
      const keep = new Set(box.uidValidity && box.uidValidity === mb.uid_validity ? db.prepare('SELECT uid FROM mail_msgs WHERE mailbox_id=?').all(mb.id).map(r => r.uid) : []);
      if (!keep.size && db.prepare('SELECT 1 FROM mail_msgs WHERE mailbox_id=? AND lower(from_email)=?').get(mb.id, email)) throw new Error('This mailbox changed since the hub last read it: press Check now on the mailbox first, then try again');
      const found = (await c.searchFrom(email)); // the server's FROM search also matches the name, so confirm each one is really from this address
      const real = []; for (let i = 0; i < found.length; i += 250) for (const h of await c.headerFields(found.slice(i, i + 250), ['FROM'])) { if (addr(parseHeaders(hdrText(h.head)).from).email === email) real.push(h.uid); }
      const go = real.filter(u => !keep.has(u)); kept = real.length - go.length;
      if (go.length) await c.moveTo(go, folder, caps); moved = go.length;
    } finally { cleanBusy.delete(mb.id); if (c) await c.logout(); }
    const t = now(); db.prepare('INSERT INTO mail_cleanlog(user_id,mailbox_id,email,action,n,kept,result,at) VALUES(?,?,?,?,?,?,?,?)').run(userId, mb.id, email, 'trash', moved, kept, 'ok', t);
    db.prepare("UPDATE mail_senders SET done=?, n=0 WHERE user_id=? AND mailbox_id=? AND email=?").run('trashed ' + t, userId, mb.id, email);
    return { ok: true, moved, kept, folder };
  }
  // Keep doing it: the three checks. An email from a sender you chose is moved only if all three say it's marketing.
  const IMPORTANT = /\b(order|invoice|receipt|refund|return|deliver|despatch|dispatch|shipped|shipping|tracking|track|parcel|collect|code|otp|payment|paid|account|confirm|verify|verification|security|password|booking|subscription|statement)/i;
  function keepAway(subject, hd) { // header-level checks: true = keep it. 2) important words in the subject, 3) no unsubscribe header (not marketing)
    if (IMPORTANT.test(subject)) return true;
    if (!/<[^>]+>/.test(String(hd['list-unsubscribe'] || ''))) return true;
    return false;
  }
  function mattersInside(raw, h) { // 1) the hub's own order reader on the whole email, plus any invoice/receipt attachment
    try { const p = parse(raw); const text = p.text || htmlText(p.html);
      const cl = classify({ subject: h.subject, text, fromEmail: h.from.email, fromName: decodeWords(h.from.name), html: p.html });
      if (cl.kind || cl.otp || cl.orderRef || cl.trackNo) return true;
      if (p.attachments.some(a => /pdf/i.test(a.type) || /\.pdf$/i.test(a.name))) return true;
      return false;
    } catch (e) { return true; } // can't read it properly: keep it
  }
  function setRule(userId, mailboxId, email, on) {
    email = String(email || '').toLowerCase(); if (!/^[^@\s"]+@[^@\s"]+$/.test(email)) throw new Error('Bad sender address');
    if (!db.prepare('SELECT 1 FROM mailboxes WHERE id=? AND user_id=?').get(+mailboxId, userId)) throw new Error('Mailbox not found');
    if (on) db.prepare('INSERT OR IGNORE INTO mail_rules(user_id,mailbox_id,email,created_at) VALUES(?,?,?,?)').run(userId, +mailboxId, email, now());
    else db.prepare('DELETE FROM mail_rules WHERE user_id=? AND mailbox_id=? AND email=?').run(userId, +mailboxId, email);
    return { ok: true };
  }
  function autolog(userId) {
    return db.prepare('SELECT a.*, m.label FROM mail_autolog a LEFT JOIN mailboxes m ON m.id=a.mailbox_id WHERE a.user_id=? ORDER BY a.id DESC LIMIT 150').all(userId)
      .map(r => ({ id: r.id, mailboxId: r.mailbox_id, mailbox: r.label || '', email: r.email, subject: r.subject, at: r.at, folder: r.folder, result: r.result, restoredAt: r.restored_at }));
  }
  async function restore(userId, id) { // back from Trash to the inbox, found by its Message-ID; it won't be moved again
    const r = db.prepare('SELECT * FROM mail_autolog WHERE id=? AND user_id=?').get(+id, userId); if (!r) throw new Error('Not found');
    if (r.restored_at) return { ok: true, already: true }; if (!r.folder || !r.msg_id) throw new Error('This one was never moved');
    const mb = db.prepare('SELECT * FROM mailboxes WHERE id=?').get(r.mailbox_id); if (!mb) throw new Error('Mailbox not found');
    let c = null;
    try { c = await openBox(mb); await c.connect(); await c.login(); const caps = await c.caps(); await c.selectRW(r.folder);
      const hit = await c.searchHeader('Message-ID', r.msg_id); if (!hit.length) throw new Error('It\'s no longer in ' + r.folder + ' (Trash may have been emptied)');
      await c.moveTo(hit, 'INBOX', caps);
    } finally { if (c) await c.logout(); }
    db.prepare('UPDATE mail_autolog SET restored_at=? WHERE id=?').run(now(), r.id);
    return { ok: true };
  }
  function rename(userId, id, label) { return db.prepare('UPDATE mailboxes SET label=? WHERE id=? AND user_id=?').run(str(label, 60), +id, userId).changes > 0; }
  function remove(userId, id) { // the mailbox and everything read from it
    const mb = db.prepare('SELECT id FROM mailboxes WHERE id=? AND user_id=?').get(+id, userId); if (!mb) return false;
    for (const f of db.prepare('SELECT file FROM mail_files WHERE user_id=? AND msg_id IN (SELECT id FROM mail_msgs WHERE mailbox_id=?)').all(userId, mb.id)) try { fs.unlinkSync(path.join(DIR, f.file)); } catch (e) { }
    db.prepare('DELETE FROM mail_files WHERE user_id=? AND msg_id IN (SELECT id FROM mail_msgs WHERE mailbox_id=?)').run(userId, mb.id);
    db.prepare('DELETE FROM mail_msgs WHERE mailbox_id=?').run(mb.id); db.prepare('DELETE FROM mail_orders WHERE user_id=? AND mailbox_id=?').run(userId, mb.id); db.prepare('DELETE FROM mailboxes WHERE id=?').run(mb.id);
    return true;
  }

  // the first look, from the subject and sender only: is this worth downloading?
  function wanted(subject, from) { if (isEbaySale(unrelay(from.email), subject)) return true; if (isSellerMail(from.email, subject)) return false; return !!classify({ subject, text: '', fromEmail: from.email, fromName: from.name }).kind || /order|dispatch|ship|deliver|parcel|package|track|receipt|invoice|refund|return|cancel|collect|courier|\botp\b|code|payment|purchase/i.test(subject) || !!retailerFrom(from.email, from.name, retailerOf).courier; }
  // start again for one mailbox: forget what was read from it and read the last 30 days again with the current rules (filters are kept)
  function wipe(mbId) {
    for (const f of db.prepare('SELECT file FROM mail_files WHERE msg_id IN (SELECT id FROM mail_msgs WHERE mailbox_id=?)').all(mbId)) try { fs.unlinkSync(path.join(DIR, f.file)); } catch (e) { }
    db.prepare('DELETE FROM mail_files WHERE msg_id IN (SELECT id FROM mail_msgs WHERE mailbox_id=?)').run(mbId); db.prepare('DELETE FROM mail_msgs WHERE mailbox_id=?').run(mbId); db.prepare('DELETE FROM mail_orders WHERE mailbox_id=?').run(mbId);
    db.prepare('UPDATE mailboxes SET last_uid=0, uid_validity=NULL, checked_at=NULL WHERE id=?').run(mbId);
  }
  async function reread(userId, id) { const mb = db.prepare('SELECT id FROM mailboxes WHERE id=? AND user_id=?').get(+id, userId); if (!mb) return { ok: false, error: 'Mailbox not found' }; if (busy.has(mb.id)) return { ok: false, error: 'It\'s reading right now: try again in a minute' }; wipe(mb.id); return checkOne(mb.id); }
  // when the sorting rules improve, every mailbox is read again once, so older emails get the better rules too
  const RULES = '2026-11-17b';
  try { if (metaGet && metaGet('mail_rules') !== RULES) { for (const m of db.prepare('SELECT id FROM mailboxes').all()) wipe(m.id); metaSet('mail_rules', RULES); } } catch (e) { console.error('mail rules', e.message); }

  // ---------- reading ----------
  const busy = new Set();
  async function checkOne(id, opts = {}) {
    if (busy.has(id)) return { ok: false, error: 'Already checking' }; busy.add(id);
    const mb = db.prepare('SELECT * FROM mailboxes WHERE id=?').get(id); if (!mb) { busy.delete(id); return { ok: false }; }
    let c = null; let added = 0, seen = 0;
    try {
      c = mb.provider === 'microsoft' ? new Imap({ host: mb.host, port: mb.port, user: mb.login, token: await msAccess(mb) }) : new Imap({ host: mb.host, port: mb.port, user: mb.login, pass: dec(mb.pass_enc) });
      await c.connect(); await c.login(); const box = await c.examine('INBOX');
      let last = mb.uid_validity === box.uidValidity ? (mb.last_uid || 0) : 0;
      // once per mailbox: look back 120 days, with no 800-email cap. The first read only took the newest 800 emails of the last 30 days, so in a busy
      // inbox the order confirmations and invoices of earlier orders were never read (only their later dispatch emails). Only headers are fetched for
      // anything that isn't order mail; emails already read are skipped; alerts (delivery codes, eBay sales) only go out for recent emails.
      const deep = !mb.deep_at && !opts.days;
      const since = new Date(Date.now() - (deep ? 120 : last ? 3 : (opts.days || 30)) * 864e5);
      const uids = (await c.searchSince(since)).filter(u => deep || u > last).slice(-(deep ? 8000 : last ? 400 : 800));
      const rules = new Map(db.prepare('SELECT email, created_at FROM mail_rules WHERE mailbox_id=?').all(mb.id).map(r => [r.email, r.created_at]));
      const restored = rules.size ? new Set(db.prepare('SELECT msg_id FROM mail_autolog WHERE mailbox_id=? AND restored_at IS NOT NULL').all(mb.id).map(r => r.msg_id)) : new Set();
      const toTrash = []; // { uid, email, subject, mid }
      for (let i = 0; i < uids.length; i += 100) {
        const heads = await c.headers(uids.slice(i, i + 100));
        for (const h of heads) {
          seen++; const hd = parseHeaders(hdrText(h.head)); const subject = decodeWords(hd.subject || ''); const from = addr(hd.from); const to = addr(hd['delivered-to'] || hd.to);
          last = Math.max(last, h.uid);
          if (db.prepare('SELECT 1 FROM mail_msgs WHERE mailbox_id=? AND uid=?').get(mb.id, h.uid)) continue;
          const mid = String(hd['message-id'] || '').trim(); if (mid && db.prepare('SELECT 1 FROM mail_msgs WHERE mailbox_id=? AND msg_id=?').get(mb.id, mid.slice(0, 300))) continue; // same email again (the server renumbered its messages)
          const ruled = rules.has(from.email) && !restored.has(mid.slice(0, 300)) && (() => { const t = Date.parse(hd.date || ''); return !isFinite(t) || t >= Date.parse(rules.get(from.email)); })();
          if (!wanted(subject, from)) { // newsletters and everything else: never downloaded (unless a Keep doing it rule needs a proper look)
            if (ruled && keepAway(subject, hd) === false) { const raw = await c.body(h.uid, h.size > 6e6 ? 400000 : 0); if (raw && !mattersInside(raw, { subject, from })) toTrash.push({ uid: h.uid, email: from.email, subject, mid }); }
            continue;
          }
          const raw = await c.body(h.uid, h.size > 6e6 ? 400000 : 0); if (!raw) continue;
          added += store(mb, h.uid, raw, { subject, from, to, date: hd.date, msgId: hd['message-id'] }); // order-ish subject: kept, never moved
        }
        db.prepare('UPDATE mailboxes SET last_uid=?, uid_validity=? WHERE id=?').run(last, box.uidValidity, mb.id);
      }
      db.prepare('UPDATE mailboxes SET last_uid=?, uid_validity=?, checked_at=?, ok_at=?, error=NULL WHERE id=?').run(last, box.uidValidity, now(), now(), mb.id);
      if (deep) db.prepare('UPDATE mailboxes SET deep_at=? WHERE id=?').run(now(), mb.id);
      let cleaned = 0;
      if (toTrash.length) { // Keep doing it: only emails that passed all three checks
        const t = now(); const log = db.prepare('INSERT INTO mail_autolog(user_id,mailbox_id,email,subject,msg_id,at,folder,result) VALUES(?,?,?,?,?,?,?,?)');
        try { const caps = await c.caps(); const folder = await c.trashFolder(); if (!folder) throw new Error('no Trash folder found');
          await c.selectRW('INBOX'); await c.moveTo(toTrash.map(x => x.uid), folder, caps); cleaned = toTrash.length;
          for (const x of toTrash) log.run(mb.user_id, mb.id, x.email, x.subject.slice(0, 200), x.mid.slice(0, 300), t, folder, 'moved');
        } catch (e) { for (const x of toTrash) log.run(mb.user_id, mb.id, x.email, x.subject.slice(0, 200), x.mid.slice(0, 300), t, null, 'not moved: ' + String(e.message || e).slice(0, 120)); }
      }
      return { ok: true, seen, added, cleaned };
    } catch (e) {
      const msg = String(e.message || e).slice(0, 200); db.prepare('UPDATE mailboxes SET checked_at=?, error=? WHERE id=?').run(now(), msg, mb.id);
      return { ok: false, error: msg };
    } finally { if (c && c.sock) await c.logout(); busy.delete(id); }
  }
  db.exec('CREATE TABLE IF NOT EXISTS ebay_sales(user_id INTEGER NOT NULL, k TEXT NOT NULL, order_no TEXT, item_no TEXT, title TEXT, qty INTEGER, label TEXT, service TEXT, post_by TEXT, at TEXT, posted_at TEXT, PRIMARY KEY(user_id, k))');
  try { db.exec('ALTER TABLE settings ADD COLUMN ebay_url TEXT'); } catch (e) { }
  function ebaySale(mb, h, raw) {
    const p = parse(raw); const text = p.text || htmlText(p.html); const x = parseEbaySale(h.subject, text);
    const k = (x.orderNo || '') + '|' + (x.itemNo || '') + '|' + x.items.map(i => i.title).join('/');
    let at = now(); try { if (h.date) at = new Date(h.date).toISOString(); } catch (e) { }
    const r = db.prepare('INSERT OR IGNORE INTO ebay_sales(user_id,k,order_no,item_no,title,qty,label,service,post_by,at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(mb.user_id, k.slice(0, 400), x.orderNo, x.itemNo, x.items[0].title, x.items[0].qty, x.label, x.service, x.postBy, at);
    if (r.changes) postEbaySales(mb.user_id).catch(e => console.error('ebay sales', e.message));
    return 0;
  }
  async function postEbaySales(userId) {
    const st = db.prepare('SELECT ebay_url FROM settings WHERE user_id=?').get(userId) || {}; if (!st.ebay_url) return 0;
    const due = db.prepare('SELECT * FROM ebay_sales WHERE user_id=? AND posted_at IS NULL AND at >= ? ORDER BY at').all(userId, new Date(Date.now() - 3 * 864e5).toISOString()); let n = 0;
    for (const x of due) {
      const lines = [];
      if (x.label) lines.push('**Custom label (SKU):** `' + x.label + '`');
      if (x.order_no) lines.push('**Order:** `' + x.order_no + '`');
      if (x.item_no) lines.push('**Item number:** ' + x.item_no);
      if (x.service) lines.push('**Postage:** ' + x.service);
      if (x.post_by) lines.push('**Dispatch by:** ' + x.post_by);
      const r = await discordPost(st.ebay_url, { username: 'Accounts Hub', embeds: [{ title: '🛒 eBay sale · ' + (x.qty || 1) + ' × ' + String(x.title || 'item').slice(0, 200), description: lines.join('\n') || 'Open the order in eBay Seller Hub to post it.', color: 0xE53238, footer: { text: 'Sold on eBay · print the label from Seller Hub' }, timestamp: x.at }] }, true).catch(() => null);
      if (r && r.ok === false) break;
      db.prepare('UPDATE ebay_sales SET posted_at=? WHERE user_id=? AND k=?').run(now(), userId, x.k); n++;
    }
    return n;
  }
  function store(mb, uid, raw, h) {
    if (isEbaySale(unrelay(h.from.email), h.subject)) return ebaySale(mb, h, raw); // your eBay sales: to the eBay channel, not your purchases
    if (isSellerMail(h.from.email, h.subject)) return 0; // Seller Central: your customers' orders, not your purchases
    const p = parse(raw); const text = p.text || htmlText(p.html);
    if (/^\s*(fwd?|fw)\s*:/i.test(h.subject)) { const f = /From:\s*"?([^"<\n]{1,60}?)"?\s*<([^>\s]+@[^>\s]+)>/i.exec(text); if (f) { h = { ...h, from: { name: f[1].trim(), email: f[2].toLowerCase() }, subject: h.subject.replace(/^\s*(fwd?|fw)\s*:\s*/i, '') }; } } // a forwarded order email: credit the original shop
    const fromName = decodeWords(h.from.name); const realFrom = unrelay(h.from.email); // Hide My Email: the shop's own address
    if (realFrom !== h.from.email && isSellerMail(realFrom, h.subject)) return 0;
    const r = retailerFrom(realFrom, fromName, retailerOf);
    const cl = classify({ subject: h.subject, text, fromEmail: realFrom, fromName, html: p.html });
    { // a shop answering a refund chase: "Re: …" naming an order you chased. Recorded as a reply, so words like "refund" in it don't clear what you're owed
      const chased = db.prepare("SELECT order_ref FROM mail_orders WHERE user_id=? AND chased_at IS NOT NULL AND order_ref IS NOT NULL AND done=0 AND status IN ('cancelled','return')").all(mb.user_id).map(x => x.order_ref);
      const ref = chased.find(x => x.length >= 5 && (h.subject + '\n' + text.slice(0, 4000)).includes(x));
      if (ref && /^\s*(re|aw|sv)\s*:/i.test(h.subject)) { cl.kind = 'reply'; cl.orderRef = ref; cl.amount = null; cl.otp = null; }
    }
    const pdfs = p.attachments.filter(a => /pdf/i.test(a.type) || /\.pdf$/i.test(a.name));
    if (!cl.kind && pdfs.some(a => /invoice|receipt/i.test(a.name))) cl.kind = 'invoice';
    if (!cl.kind) return 0;
    let at = null; try { at = new Date(h.date).toISOString(); } catch (e) { at = now(); }
    const courier = r.courier || cl.courier; const isCourier = !!r.courier && !/amazon/i.test(r.name);
    const fromShop = shopInText(h.subject + '\n' + text); const retailer = isCourier || /paypal|stripe\.com|squareup|sumup/i.test(h.from.email) ? (fromShop || r.name) : r.name;
    const snippet = text.replace(/\s+/g, ' ').slice(0, 280);
    const ins = db.prepare(`INSERT OR IGNORE INTO mail_msgs(user_id,mailbox_id,uid,msg_id,at,from_email,from_name,to_email,subject,retailer,retailer_domain,kind,order_ref,otp,tracking,track_no,courier,amount,currency,snippet) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(mb.user_id, mb.id, uid, str(h.msgId, 300), at, h.from.email, fromName.slice(0, 120), h.to.email || mb.email, h.subject.slice(0, 300), retailer, isCourier || /paypal|stripe\.com|squareup|sumup/i.test(h.from.email) ? null : r.domain, cl.kind, cl.orderRef, cl.otp, cl.tracking, cl.trackNo, courier, cl.amount, cl.currency, snippet);
    if (!ins.changes) return 0;
    const msgId = db.prepare('SELECT id FROM mail_msgs WHERE mailbox_id=? AND uid=?').get(mb.id, uid).id;
    const orderId = joinOrder(mb, msgId, { ...cl, at, retailer, retailerDomain: isCourier || /paypal|stripe\.com|squareup|sumup/i.test(h.from.email) ? null : r.domain, courier, to: h.to.email || mb.email, isCourier, shopGuess: !!fromShop });
    if (pdfs.length) { fs.mkdirSync(DIR, { recursive: true }); for (const a of pdfs.slice(0, 5)) { if (a.data.length > 8e6) continue; const f = mb.user_id + '-' + msgId + '-' + crypto.randomBytes(4).toString('hex') + '.pdf'; fs.writeFileSync(path.join(DIR, f), a.data); db.prepare('INSERT INTO mail_files(user_id,msg_id,order_id,name,size,file,at) VALUES(?,?,?,?,?,?,?)').run(mb.user_id, msgId, orderId, str(a.name, 120), a.data.length, f, at); } }
    return 1;
  }
  function guessRetailerInText(t) { const m = /(?:your |an? )?(?:parcel|order|delivery) from ([A-Z][\w&'. -]{1,40}?)(?: is| has| will|\.|,|\n| \()/.exec(t || ''); return m ? m[1].trim() : null; }
  const RANK = { order: 1, invoice: 1, dispatched: 2, out: 3, collect: 3, delivered: 4, return: 5, cancelled: 5, refund: 6 };
  function joinOrder(mb, msgId, x) {
    const key = x.orderRef ? (x.retailer || '').toLowerCase() + '|' + x.orderRef : x.trackNo ? 'trk|' + x.trackNo : null;
    let o = key ? db.prepare('SELECT * FROM mail_orders WHERE user_id=? AND key=?').get(mb.user_id, key) : null;
    if (!o && x.orderRef) o = db.prepare('SELECT * FROM mail_orders WHERE user_id=? AND order_ref=? ORDER BY id DESC').get(mb.user_id, x.orderRef); // a courier email quoting the retailer's order number
    if (!o && x.trackNo) o = db.prepare('SELECT * FROM mail_orders WHERE user_id=? AND track_no=? ORDER BY id DESC').get(mb.user_id, x.trackNo);
    if (!o && !x.orderRef && x.isCourier && x.shopGuess && x.retailer) { // a courier email that names the shop: join that shop's one open order to this inbox
      const c = db.prepare("SELECT * FROM mail_orders WHERE user_id=? AND (lower(retailer)=lower(?) OR lower(retailer) LIKE lower(?) || ' %') AND to_email=? AND status IN ('order','dispatched') AND (track_no IS NULL OR track_no=?) AND updated_at > ? ORDER BY id DESC").all(mb.user_id, x.retailer, x.retailer, x.to, x.trackNo || '', new Date(Date.parse(x.at) - 21 * 864e5).toISOString());
      if (c.length === 1) o = c[0];
    }
    if (!o && !key) return null;
    const t = now();
    if (x.kind === 'reply') { if (!o) return null; db.prepare('UPDATE mail_orders SET replied_at=?, replied_msg=? WHERE id=?').run(x.at, msgId, o.id); db.prepare('UPDATE mail_msgs SET order_id=? WHERE id=?').run(o.id, msgId); return o.id; }
    if (!o) {
      db.prepare('INSERT INTO mail_orders(user_id,key,retailer,retailer_domain,order_ref,mailbox_id,to_email,placed_at,total,currency,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(mb.user_id, key, x.retailer, x.retailerDomain, x.orderRef, mb.id, x.to, x.kind === 'order' || x.kind === 'invoice' ? x.at : null, x.kind === 'order' || x.kind === 'invoice' ? x.amount : null, x.currency, x.kind === 'invoice' ? 'order' : x.kind, t);
      o = db.prepare('SELECT * FROM mail_orders WHERE user_id=? AND key=?').get(mb.user_id, key);
    }
    const up = {}; const later = (RANK[x.kind] || 0) >= (RANK[o.status] || 0);
    if (later && x.kind !== 'invoice') up.status = x.kind;
    if ((x.kind === 'order' || x.kind === 'invoice') && x.amount != null && o.total == null) { up.total = x.amount; up.currency = x.currency; }
    if (x.kind === 'order' && !o.placed_at) up.placed_at = x.at;
    if (x.kind === 'return' && !o.returned_at) up.returned_at = x.at;
    if (x.kind === 'dispatched' && !o.dispatched_at) up.dispatched_at = x.at; if (x.kind === 'out' || x.kind === 'collect') up.out_at = x.at; if (x.kind === 'delivered') up.delivered_at = x.at; if (x.kind === 'cancelled') { up.cancelled_at = x.at; if (x.noCharge) up.refunded_at = x.at; } // "you won't be charged": nothing to get back if (x.kind === 'refund') up.refunded_at = x.at;
    if (x.courier && !o.courier) up.courier = x.courier; if (x.tracking && !o.tracking) up.tracking = x.tracking; if (x.trackNo && !o.track_no) up.track_no = x.trackNo;
    if (x.otp && (!o.otp_at || x.at >= o.otp_at)) { up.otp = x.otp; up.otp_at = x.at; }
    if (!o.retailer_domain && x.retailerDomain) { up.retailer = x.retailer; up.retailer_domain = x.retailerDomain; }
    if (!o.order_ref && x.orderRef) up.order_ref = x.orderRef;
    const ks = Object.keys(up); if (ks.length) db.prepare('UPDATE mail_orders SET ' + ks.map(k => k + '=?').join(', ') + ', updated_at=? WHERE id=?').run(...ks.map(k => up[k]), t, o.id);
    db.prepare('UPDATE mail_msgs SET order_id=? WHERE id=?').run(o.id, msgId);
    if (x.otp && up.otp && Date.now() - new Date(x.at).getTime() < 36 * 3600e3) alertOtp(mb.user_id, o.id).catch(() => {});
    return o.id;
  }
  async function alertOtp(userId, orderId) {
    const s = db.prepare('SELECT discord_url, prep_url, codes_off FROM settings WHERE user_id=?').get(userId) || {}; if (!s.discord_url && !s.prep_url) return;
    const o = db.prepare('SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.id=?').get(orderId); if (!o || hider(userId).order(o)) return; // a shop or sender you've hidden: no Discord code
    if (s.prep_url && !s.codes_off && !o.personal) { // the prep centre's channel: the shop, order number, courier and code (no email address)
      const rp = await discordPost(s.prep_url, { username: 'Accounts Hub', embeds: [{ title: '📦 Delivery code ' + o.otp, color: 0xD2B071, description: '**' + (o.retailer || 'Shop order') + '**' + (o.order_ref ? ' · order ' + o.order_ref : '') + (o.courier ? '\n' + o.courier : '') + (o.track_no ? ' · tracking ' + o.track_no : '') }] }, true).catch(() => null);
      if (rp && rp.ok) await discordPost(s.prep_url, { username: 'Accounts Hub', content: o.otp }, true).catch(() => {});
    }
    if (!s.discord_url) return;
    const r = await discordPost(s.discord_url, { username: 'Accounts Hub', embeds: [{ title: '📦 Delivery code ' + o.otp, color: 0xD2B071, url: o.tracking || undefined,
      description: '**' + (o.retailer || 'Order') + '**' + (o.order_ref ? ' · order ' + o.order_ref : '') + (o.courier ? '\n' + o.courier : '') + '\n' + (o.to_email || '') + (o.label ? ' (' + o.label + ')' : '') + '\n\nAlso in hub › Out for delivery' }] });
    if (r && r.ok) await discordPost(s.discord_url, { username: 'Accounts Hub', content: o.otp });
  }
  let ticking = false;
  async function checkUserNow(userId) { // every enabled mailbox of this user, straight away (the prep centre's button): skipped if a round is already running
    if (ticking) return { running: true }; ticking = true;
    try { for (const mb of db.prepare('SELECT id FROM mailboxes WHERE enabled=1 AND user_id=? AND (checked_at IS NULL OR checked_at < ?)').all(userId, new Date(Date.now() - 60e3).toISOString())) await checkOne(mb.id).catch(() => {}); }
    finally { ticking = false; } return { ok: true };
  }
  async function tick() { // every few minutes: each enabled mailbox, one at a time
    if (ticking) return; ticking = true;
    try { for (const mb of db.prepare("SELECT id FROM mailboxes WHERE enabled=1 AND (checked_at IS NULL OR checked_at < ?) ORDER BY checked_at").all(new Date(Date.now() - 4.5 * 60e3).toISOString())) await checkOne(mb.id);
      await chaseNotify().catch(e => console.error('chase notify', e.message)); }
    finally { ticking = false; }
  }

  // ---------- Sign in with Microsoft (Outlook / Hotmail): OAuth, then IMAP with XOAUTH2 ----------
  // Uses one Microsoft app (Azure "App registration") for the whole hub, set up once by the hub owner; each user signs in to their own mailboxes.
  const MS_SCOPE = 'offline_access https://outlook.office.com/IMAP.AccessAsUser.All openid email';
  const MS = process.env.HUB_MS_BASE || 'https://login.microsoftonline.com/common/oauth2/v2.0/'; const MS_IMAP = (process.env.HUB_MS_IMAP || 'outlook.office365.com:993').split(':'); // test switches
  function msCfg() { const id = metaGet('ms_client_id') || ''; let secret = ''; try { secret = metaGet('ms_client_secret') ? dec(metaGet('ms_client_secret')) : ''; } catch (e) { } return { clientId: id, secret, configured: !!(id && secret) }; }
  function msSetCfg(b) { const id = str(b.clientId, 80); if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('The Application (client) ID looks like 00000000-0000-0000-0000-000000000000'); metaSet('ms_client_id', id); if (b.clientSecret) metaSet('ms_client_secret', enc(str(b.clientSecret, 200))); else if (!metaGet('ms_client_secret')) throw new Error('Paste the client secret value'); return { ok: true }; }
  const b64u = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function msStart(userId, b, redirect) {
    const c = msCfg(); if (!c.configured) throw new Error('Microsoft sign-in isn\'t set up on this hub yet. The hub owner adds the Microsoft app details first (Emails › Microsoft sign-in setup).');
    db.prepare('DELETE FROM mail_oauth WHERE created_at < ?').run(Date.now() - 15 * 60e3);
    const state = b64u(crypto.randomBytes(24)), verifier = b64u(crypto.randomBytes(48)), nonce = b64u(crypto.randomBytes(24));
    db.prepare('INSERT INTO mail_oauth(state,user_id,label,mailbox_id,verifier,nonce_hash,created_at) VALUES(?,?,?,?,?,?,?)').run(state, userId, str(b.label, 60), b.id ? +b.id : null, verifier, crypto.createHash('sha256').update(nonce).digest('hex'), Date.now());
    const u = new URL(MS + 'authorize'); Object.entries({ client_id: c.clientId, response_type: 'code', redirect_uri: redirect, response_mode: 'query', scope: MS_SCOPE, state, code_challenge: b64u(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', prompt: 'select_account' }).forEach(([k, v]) => u.searchParams.set(k, v));
    return { url: u.toString(), nonce };
  }
  async function msToken(form) {
    const c = msCfg(); const r = await fetch(MS + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: c.clientId, client_secret: c.secret, scope: MS_SCOPE, ...form }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error(String(j.error_description || j.error || ('Microsoft replied ' + r.status)).split('\r\n')[0].slice(0, 200)); return j;
  }
  async function msCallback(q, nonce, redirect) { // -> { ok, email } or throws
    const row = db.prepare('SELECT * FROM mail_oauth WHERE state=?').get(String(q.state || '')); if (!row) throw new Error('That sign-in link has expired. Start again from Emails › Add mailbox.');
    db.prepare('DELETE FROM mail_oauth WHERE state=?').run(row.state);
    if (Date.now() - row.created_at > 15 * 60e3) throw new Error('That sign-in took too long. Start again.');
    if (!nonce || crypto.createHash('sha256').update(nonce).digest('hex') !== row.nonce_hash) throw new Error('This sign-in wasn\'t started from this browser. Start again from Emails › Add mailbox.');
    if (q.error) throw new Error(String(q.error_description || q.error).slice(0, 200));
    const j = await msToken({ grant_type: 'authorization_code', code: String(q.code || ''), redirect_uri: redirect, code_verifier: row.verifier });
    let claims = {}; try { claims = JSON.parse(Buffer.from(String(j.id_token || '').split('.')[1] || '', 'base64url').toString('utf8')); } catch (e) { }
    const email = String(claims.email || claims.preferred_username || '').toLowerCase(); if (!/@/.test(email)) throw new Error('Microsoft didn\'t say which mailbox you signed in to');
    const c = new Imap({ host: MS_IMAP[0], port: +MS_IMAP[1], user: email, token: j.access_token, timeout: 20000 }); let n = 0;
    try { await c.connect(); await c.login(); n = (await c.examine('INBOX')).exists; } catch (e) { throw new Error('Signed in, but the mailbox refused IMAP: ' + (e.message || e) + '. In Outlook.com settings › Mail › Forwarding and IMAP, turn on "Let devices and apps use IMAP".'); } finally { if (c.sock) await c.logout(); }
    const secret = enc(JSON.stringify({ rt: j.refresh_token || '' })); const label = row.label || email.split('@')[0];
    const old = db.prepare('SELECT id FROM mailboxes WHERE user_id=? AND email=?').get(row.user_id, email);
    if (old) db.prepare("UPDATE mailboxes SET provider='microsoft', host=?, port=?, login=?, pass_enc=?, enabled=1, error=NULL, label=COALESCE(NULLIF(?,''), label) WHERE id=?").run(MS_IMAP[0], +MS_IMAP[1], email, secret, row.label || '', old.id);
    else db.prepare("INSERT INTO mailboxes(user_id,label,email,provider,host,port,login,pass_enc,created_at) VALUES(?,?,?,'microsoft',?,?,?,?,?)").run(row.user_id, label, email, MS_IMAP[0], +MS_IMAP[1], email, secret, now());
    const id = db.prepare('SELECT id FROM mailboxes WHERE user_id=? AND email=?').get(row.user_id, email).id; setTimeout(() => checkOne(id).catch(() => {}), 500);
    return { ok: true, email, messages: n };
  }
  async function msAccess(mb) { // a fresh access token from the saved refresh token (Microsoft may hand back a new refresh token: keep it)
    let s = {}; try { s = JSON.parse(dec(mb.pass_enc)); } catch (e) { } if (!s.rt) throw new Error('Sign in with Microsoft again (Edit › Sign in with Microsoft)');
    const j = await msToken({ grant_type: 'refresh_token', refresh_token: s.rt }).catch(e => { throw new Error('Microsoft sign-in expired: ' + e.message + '. Press Edit › Sign in with Microsoft.'); });
    if (j.refresh_token && j.refresh_token !== s.rt) db.prepare('UPDATE mailboxes SET pass_enc=? WHERE id=?').run(enc(JSON.stringify({ rt: j.refresh_token })), mb.id);
    return j.access_token;
  }

  // ---------- hidden shops and senders ----------
  // You choose shops or senders to leave out (everywhere, or only for one mailbox). Nothing is deleted: removing the filter brings them back.
  function filters(userId) { return db.prepare('SELECT f.id, f.kind, f.value, f.mailbox_id, f.created_at, m.label FROM mail_filters f LEFT JOIN mailboxes m ON m.id=f.mailbox_id WHERE f.user_id=? ORDER BY f.id').all(userId).map(f => ({ id: f.id, kind: f.kind, value: f.value, mailboxId: f.mailbox_id, mailbox: f.label || '', at: f.created_at })); }
  function addFilter(userId, b) {
    const kind = b.kind === 'sender' ? 'sender' : 'shop'; let value = kind === 'shop' ? str(b.value, 120) : str(b.value, 120).toLowerCase(); if (kind === 'sender') value = value.replace(/^.*<([^>]+)>.*$/, '$1').replace(/^\*?@/, '@'); if (!value) throw new Error(kind === 'shop' ? 'Enter the shop name' : 'Enter an email address or @domain');
    if (kind === 'sender' && !/^@?[a-z0-9.-]+\.[a-z]{2,}$/.test(value) && !/^[^@\s]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(value)) throw new Error('Enter an email address (orders@shop.co.uk) or a whole domain (@shop.co.uk)');
    const mb = b.mailboxId ? db.prepare('SELECT id FROM mailboxes WHERE id=? AND user_id=?').get(+b.mailboxId, userId) : null; if (b.mailboxId && !mb) throw new Error('Mailbox not found');
    if (db.prepare('SELECT 1 FROM mail_filters WHERE user_id=? AND kind=? AND lower(value)=lower(?) AND mailbox_id IS ?').get(userId, kind, value, mb ? mb.id : null)) return { ok: true }; // already hidden
    db.prepare('INSERT INTO mail_filters(user_id,kind,value,mailbox_id,created_at) VALUES(?,?,?,?,?)').run(userId, kind, value, mb ? mb.id : null, now()); return { ok: true };
  }
  function removeFilter(userId, id) { return db.prepare('DELETE FROM mail_filters WHERE id=? AND user_id=?').run(+id, userId).changes > 0; }
  function hider(userId) { // -> { order(o), msg(x) }: true when hidden
    const fs0 = db.prepare('SELECT kind, lower(value) value, mailbox_id FROM mail_filters WHERE user_id=?').all(userId);
    if (!fs0.length) return { order: () => false, msg: () => false, any: false };
    const inMb = (f, mb) => !f.mailbox_id || f.mailbox_id === mb;
    const shopHit = (name, mb) => fs0.some(f => f.kind === 'shop' && inMb(f, mb) && String(name || '').toLowerCase() === f.value);
    const sendHit = (from, mb) => { const e = String(from || '').toLowerCase(); return fs0.some(f => f.kind === 'sender' && inMb(f, mb) && (f.value.startsWith('@') ? e.endsWith(f.value) || e.endsWith('.' + f.value.slice(1)) : e === f.value)); };
    const msg = x => shopHit(x.retailer, x.mailbox_id) || sendHit(x.from_email, x.mailbox_id);
    const bySender = new Map(); if (fs0.some(f => f.kind === 'sender')) for (const r of db.prepare('SELECT order_id, from_email, mailbox_id FROM mail_msgs WHERE user_id=? AND order_id IS NOT NULL').all(userId)) { const v = bySender.get(r.order_id) || { all: 0, hid: 0 }; v.all++; if (sendHit(r.from_email, r.mailbox_id)) v.hid++; bySender.set(r.order_id, v); }
    const order = o => shopHit(o.retailer, o.mailbox_id) || (() => { const v = bySender.get(o.id); return !!v && v.all > 0 && v.hid === v.all; })();
    return { order, msg, any: true };
  }
  // one-off tidy-up: Seller Central emails read before this filter existed
  try { const bad = db.prepare('SELECT id, user_id, order_id, from_email, subject FROM mail_msgs').all().filter(x => isSellerMail(x.from_email, x.subject));
    for (const x of bad) { for (const f of db.prepare('SELECT file FROM mail_files WHERE msg_id=?').all(x.id)) try { fs.unlinkSync(path.join(DIR, f.file)); } catch (e) { } db.prepare('DELETE FROM mail_files WHERE msg_id=?').run(x.id); db.prepare('DELETE FROM mail_msgs WHERE id=?').run(x.id); }
    if (bad.length) db.prepare('DELETE FROM mail_orders WHERE id IN (' + [...new Set(bad.map(x => x.order_id).filter(Boolean))].map(Number).join(',') + ') AND NOT EXISTS (SELECT 1 FROM mail_msgs m WHERE m.order_id=mail_orders.id)').run();
  } catch (e) { console.error('mail tidy-up', e.message); }

  // ---------- business overview: spend, pipeline, money owed back, across your mailboxes and the Amazon orders HubAIO reads ----------
  function overview(userId) {
    const eur = (() => { try { return (db.prepare('SELECT eur_gbp FROM settings WHERE user_id=?').get(userId) || {}).eur_gbp ?? 0.86; } catch (e) { return 0.86; } })();
    const gbp = (v, c) => v == null ? null : c === 'EUR' ? v * eur : v;
    const ukMonth = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(new Date(iso)).slice(0, 7);
    const rows = []; // one per order: { src, retailer, account, date, total(GBP), status }
    let amz = []; try { amz = db.prepare('SELECT p.order_id, p.order_date, p.first_seen, p.total, p.currency, p.cancelled, p.domain, a.label, a.email FROM purchases p JOIN accounts a ON a.id=p.account_id WHERE p.user_id=? AND COALESCE(p.order_date, p.first_seen) >= ?').all(userId, new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)); } catch (e) { }
    if (db.prepare("SELECT 1 FROM mail_filters WHERE user_id=? AND kind='shop' AND lower(value)='amazon' AND mailbox_id IS NULL").get(userId)) amz = []; // Amazon hidden everywhere
    const amzIds = new Set(amz.map(p => p.order_id));
    for (const p of amz) rows.push({ src: 'hubaio', retailer: 'Amazon', account: p.email || p.label, date: p.order_date || String(p.first_seen).slice(0, 10), total: p.cancelled ? 0 : gbp(p.total, p.currency), cancelled: !!p.cancelled, status: p.cancelled ? 'cancelled' : 'order' });
    const H = hider(userId); const mo = db.prepare('SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND COALESCE(o.placed_at, o.updated_at) >= ?').all(userId, new Date(Date.now() - 400 * 864e5).toISOString()).filter(o => !H.order(o));
    const isP = personalTest(userId); const pThis = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
    const pers = mo.filter(isP); const personal = { orders: 0, spend: 0 };
    for (const o of pers) if (!['cancelled', 'refund'].includes(o.status) && (o.placed_at || o.updated_at).slice(0, 7) === pThis) { personal.orders++; personal.spend += gbp(o.total, o.currency) || 0; }
    for (let i = mo.length - 1; i >= 0; i--) if (isP(mo[i])) mo.splice(i, 1);
    for (const o of mo) { if (o.order_ref && amzIds.has(o.order_ref)) continue; // already counted from HubAIO
      const off = ['cancelled', 'refund'].includes(o.status); rows.push({ src: 'mail', retailer: o.retailer || 'Unknown', account: o.to_email || o.label || '', date: (o.placed_at || o.updated_at).slice(0, 10), total: off ? 0 : gbp(o.total, o.currency), cancelled: off, status: o.status, mailbox: o.label || '' }); }
    const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(); d.setUTCDate(15); d.setUTCMonth(d.getUTCMonth() - i); months.push(ukMonth(d.toISOString())); }
    const thisM = months[5], lastM = months[4];
    const byMonth = Object.fromEntries(months.map(m => [m, { month: m, spend: 0, orders: 0, amazon: 0, other: 0 }]));
    const ret = {}, acct = {}; let noTotal = 0;
    for (const r of rows) { const m = r.date.slice(0, 7); if (r.total == null && !r.cancelled) { if (m === thisM) noTotal++; }
      if (byMonth[m] && !r.cancelled) { byMonth[m].orders++; byMonth[m].spend += r.total || 0; byMonth[m][r.retailer === 'Amazon' ? 'amazon' : 'other'] += r.total || 0; }
      if ((m === thisM || m === lastM) && !r.cancelled) { const k = r.retailer; (ret[k] ||= { retailer: k, thisMonth: 0, lastMonth: 0, orders: 0 }); ret[k][m === thisM ? 'thisMonth' : 'lastMonth'] += r.total || 0; if (m === thisM) ret[k].orders++;
        if (m === thisM) { const a = r.account || '?'; (acct[a] ||= { account: a, spend: 0, orders: 0 }); acct[a].spend += r.total || 0; acct[a].orders++; } } }
    const open = mo.filter(o => !o.done);
    const week = new Date(Date.now() - 7 * 864e5).toISOString(); const monthStart = new Date(thisM + '-01T00:00:00Z').toISOString();
    const owed = open.filter(o => (o.status === 'return' || (o.status === 'cancelled' && !o.refunded_at)) && o.total != null && Date.parse(o.updated_at) > Date.now() - 60 * 864e5);
    const r2 = v => Math.round(v * 100) / 100;
    return {
      months: months.map(m => ({ ...byMonth[m], spend: r2(byMonth[m].spend), amazon: r2(byMonth[m].amazon), other: r2(byMonth[m].other) })), thisMonth: thisM,
      spendThisMonth: r2(byMonth[thisM].spend), spendLastMonth: r2((byMonth[lastM] || {}).spend || 0), ordersThisMonth: byMonth[thisM].orders, noTotal,
      pipeline: { placed: open.filter(o => o.status === 'order' && Date.parse(o.placed_at || o.updated_at) > Date.now() - 30 * 864e5).length, onTheWay: open.filter(o => o.status === 'dispatched').length, outToday: open.filter(o => o.status === 'out').length, toCollect: open.filter(o => o.status === 'collect').length, deliveredWeek: mo.filter(o => o.status === 'delivered' && (o.delivered_at || o.updated_at) > week).length },
      owed: { total: r2(owed.reduce((t, o) => t + (gbp(o.total, o.currency) || 0), 0)), count: owed.length, items: owed.slice(0, 20).map(o => ({ id: o.id, retailer: o.retailer, orderRef: o.order_ref, total: o.total, currency: o.currency || 'GBP', status: o.status, at: o.status === 'return' ? (o.returned_at || o.updated_at) : (o.cancelled_at || o.updated_at), to: o.to_email, chase: chaseOf(o) })), toChase: owed.filter(o => { const c = chaseOf(o); return c && (c.state === 'due' || c.state === 'again'); }).length },
      refunded: r2(mo.filter(o => o.status === 'refund' && (o.refunded_at || o.updated_at) > monthStart).reduce((t, o) => t + (gbp(o.total, o.currency) || 0), 0)),
      retailers: Object.values(ret).map(x => ({ ...x, thisMonth: r2(x.thisMonth), lastMonth: r2(x.lastMonth) })).sort((a, b) => b.thisMonth - a.thisMonth || b.lastMonth - a.lastMonth).slice(0, 12),
      accounts: Object.values(acct).map(x => ({ ...x, spend: r2(x.spend) })).sort((a, b) => b.spend - a.spend).slice(0, 15),
      personal: { orders: personal.orders, spend: r2(personal.spend) },
      followUp: followUp(userId).length, mailboxes: db.prepare('SELECT COUNT(*) n FROM mailboxes WHERE user_id=?').get(userId).n, failing: db.prepare('SELECT label, error FROM mailboxes WHERE user_id=? AND enabled=1 AND error IS NOT NULL').all(userId), amazonFromHub: amz.length > 0,
    };
  }

  // ---------- chasing refunds: when to chase, a ready-written email you send yourself, and the shop's reply ----------
  // The hub never sends anything: it writes the draft, you send it from your own mail app, then it watches for the reply and the refund.
  const CHASE_WAIT = { cancelled: 7, return: 14 }; const CHASE_AGAIN = 5; const DAY = 864e5;
  const noReply = e => /no-?reply|do-?not-?reply|mailer|notifications?@|auto-?confirm|bounce|alerts?@|newsletter|marketing@|shipment-tracking|order-update|delivery@|tracking@/i.test(e || '');
  const shopKey = o => String(o.retailer_domain || o.retailer || '').toLowerCase().slice(0, 80);
  const isAmazonOrder = (o, msgs) => /amazon/i.test(o.retailer || '') || /amazon\./i.test(o.retailer_domain || '') || (msgs || []).some(m => /@amazon\./i.test(unrelay(m.from_email)));
  function chaseOf(o) {
    if (o.done || !(o.status === 'return' || (o.status === 'cancelled' && !o.refunded_at))) return null;
    const t = Date.now(); const base = o.status === 'return' ? (o.returned_at || o.updated_at) : (o.cancelled_at || o.updated_at);
    if (o.replied_at && (!o.chased_at || o.replied_at >= o.chased_at)) { const next = Date.parse(o.replied_at) + 7 * DAY; return t >= next ? { state: 'again', replied: o.replied_at, since: o.chased_at, n: o.chase_n || 0 } : { state: 'replied', at: o.replied_at, msg: o.replied_msg, n: o.chase_n || 0, next: new Date(next).toISOString() }; }
    if (o.chased_at) { const next = Date.parse(o.chased_at) + CHASE_AGAIN * DAY; return t >= next ? { state: 'again', since: o.chased_at, n: o.chase_n || 0 } : { state: 'chased', at: o.chased_at, n: o.chase_n || 0, next: new Date(next).toISOString() }; }
    const due = Date.parse(base) + CHASE_WAIT[o.status] * DAY;
    return t >= due ? { state: 'due', since: base, n: 0 } : { state: 'wait', due: new Date(due).toISOString(), n: 0 };
  }
  const ukDate = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }) : '';
  function chaseDraft(userId, id) {
    const o = db.prepare('SELECT o.*, m.label, m.host, m.email mb_email FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.id=? AND o.user_id=?').get(+id, userId); if (!o) return null;
    const msgs = db.prepare('SELECT from_email, at FROM mail_msgs WHERE order_id=? ORDER BY at DESC').all(o.id);
    const amazon = isAmazonOrder(o, msgs);
    const saved = db.prepare('SELECT email FROM mail_contacts WHERE user_id=? AND shop=?').get(userId, shopKey(o));
    const guess = msgs.map(m => unrelay(m.from_email)).find(e => e && /@/.test(e) && !noReply(e) && !/@(icloud|me|mac)\.com$/i.test(e)) || '';
    const amt = o.total != null ? ({ EUR: '€', USD: '$' }[o.currency] || '£') + Number(o.total).toFixed(2) : '';
    const ref = o.order_ref ? 'order ' + o.order_ref : 'my order'; const second = (o.chase_n || 0) >= 1;
    const what = o.status === 'return' ? 'The items were returned to you, and you confirmed you received them on ' + ukDate(o.returned_at || o.updated_at) : 'The order was cancelled on ' + ukDate(o.cancelled_at || o.updated_at);
    const placed = o.placed_at ? ', placed on ' + ukDate(o.placed_at) : '';
    const subject = (second ? 'Second request: ' : '') + 'Refund for ' + ref;
    const body = (second
      ? ['Hello,', '', 'I contacted you on ' + ukDate(o.chased_at) + ' about a refund' + (amt ? ' of ' + amt : '') + ' for ' + ref + placed + ', and I still haven\'t received it. ' + what + '.', '', 'Please could you process the refund within the next 7 days, or let me know why it can\'t be refunded.', '', 'Many thanks']
      : ['Hello,', '', 'I\'m getting in touch about ' + ref + placed + (amt ? ' (' + amt + ')' : '') + '. ' + what + ', but I haven\'t received a refund yet.', '', 'Please could you let me know when the refund' + (amt ? ' of ' + amt : '') + ' will be made, or if you need anything else from me.', '', 'Many thanks']).join('\n');
    const host = String(o.host || ''); const app = /gmail|googlemail/i.test(host) ? 'gmail' : /yahoo/i.test(host) ? 'yahoo' : /outlook|office365|hotmail/i.test(host) ? 'outlook' : null;
    const amzDom = /amazon\.(de|fr|it|es)/i.exec(o.retailer_domain || '') ? 'amazon.' + /amazon\.(de|fr|it|es)/i.exec(o.retailer_domain)[1] : 'amazon.co.uk';
    return { id: o.id, shop: o.retailer || 'the shop', orderRef: o.order_ref, status: o.status, total: o.total, currency: o.currency || 'GBP', from: o.to_email || o.mb_email, mailboxEmail: o.mb_email, mailbox: o.label || '', app,
      to: saved ? saved.email : guess, toSaved: !!saved, toGuess: !saved && !!guess, subject, body, n: o.chase_n || 0, chase: chaseOf(o),
      amazon: amazon ? { order: o.order_ref ? 'https://www.' + amzDom + '/gp/your-account/order-details?orderID=' + encodeURIComponent(o.order_ref) : null, contact: 'https://www.' + amzDom + '/gp/help/customer/contact-us' } : null };
  }
  function setChased(userId, id, undo) {
    const o = db.prepare('SELECT id, chase_n FROM mail_orders WHERE id=? AND user_id=?').get(+id, userId); if (!o) return false;
    if (undo) { const n = Math.max(0, (o.chase_n || 0) - 1); db.prepare('UPDATE mail_orders SET chase_n=?, chased_at=CASE WHEN ?=0 THEN NULL ELSE chased_at END, chase_ping=MIN(chase_ping, ?+1) WHERE id=?').run(n, n, n, o.id); return true; }
    db.prepare('UPDATE mail_orders SET chased_at=?, chase_n=COALESCE(chase_n,0)+1 WHERE id=?').run(now(), o.id); return true;
  }
  function setContact(userId, id, email) {
    const o = db.prepare('SELECT * FROM mail_orders WHERE id=? AND user_id=?').get(+id, userId); if (!o) throw new Error('Order not found');
    const e = String(email || '').trim().toLowerCase(); if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(e)) throw new Error('That doesn\'t look like an email address');
    db.prepare('INSERT INTO mail_contacts(user_id, shop, email, at) VALUES(?,?,?,?) ON CONFLICT(user_id, shop) DO UPDATE SET email=excluded.email, at=excluded.at').run(userId, shopKey(o), e, now()); return { ok: true, email: e };
  }
  function owedRows(userId) {
    const H = hider(userId); const isP = personalTest(userId);
    return db.prepare("SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND o.done=0 AND (o.status='return' OR (o.status='cancelled' AND o.refunded_at IS NULL)) AND o.total IS NOT NULL AND o.updated_at > ?").all(userId, new Date(Date.now() - 60 * DAY).toISOString()).filter(o => !H.order(o) && !isP(o));
  }
  const chaseDue = userId => owedRows(userId).filter(o => { const c = chaseOf(o); return c && (c.state === 'due' || c.state === 'again'); }).length;
  async function chaseNotify() { // one Discord message per refund each time it becomes due to chase
    for (const u of db.prepare("SELECT s.user_id, s.discord_url FROM settings s WHERE s.discord_url IS NOT NULL AND s.discord_url<>''").all()) {
      const due = owedRows(u.user_id).map(o => ({ o, c: chaseOf(o) })).filter(x => x.c && (x.c.state === 'due' || x.c.state === 'again') && (x.o.chase_ping || 0) < (x.o.chase_n || 0) + 1);
      if (!due.length) continue;
      const line = ({ o, c }) => '**' + (o.retailer || 'Order') + '**' + (o.order_ref ? ' `' + o.order_ref + '`' : '') + ' · ' + ({ EUR: '€', USD: '$' }[o.currency] || '£') + Number(o.total).toFixed(2) + ' · ' + (c.state === 'again' ? (c.replied ? 'shop replied ' + ukDate(c.replied) + ', still no refund' : 'chased ' + ukDate(c.since) + ', no reply') : (o.status === 'return' ? 'return received ' : 'cancelled ') + ukDate(c.since)) + (o.to_email ? '\n  ' + o.to_email : '');
      const r = await discordPost(u.discord_url, { username: 'Accounts Hub', embeds: [{ title: '✉️ ' + due.length + ' refund' + (due.length === 1 ? '' : 's') + ' to chase', color: 0xD2B071, description: due.slice(0, 12).map(line).join('\n') + (due.length > 12 ? '\n…and ' + (due.length - 12) + ' more' : '') + '\n\nPress **Chase** on the hub\'s Business overview or Mailboxes page for a ready-written email.' }] }).catch(() => null);
      if (r && r.ok) for (const x of due) db.prepare('UPDATE mail_orders SET chase_ping=? WHERE id=?').run((x.o.chase_n || 0) + 1, x.o.id);
    }
  }

  // ---------- pages ----------
  const oRow = o => ({ id: o.id, retailer: o.retailer, domain: o.retailer_domain, orderRef: o.order_ref, mailbox: o.label || '', mailboxId: o.mailbox_id, to: o.to_email, placedAt: o.placed_at, total: o.total, currency: o.currency || 'GBP', status: o.status,
    courier: o.courier, tracking: o.tracking, trackNo: o.track_no, otp: o.otp, otpAt: o.otp_at, dispatchedAt: o.dispatched_at, outAt: o.out_at, deliveredAt: o.delivered_at, cancelledAt: o.cancelled_at, refundedAt: o.refunded_at, updatedAt: o.updated_at, personal: o.personal == null ? null : !!o.personal, done: !!o.done,
    files: db.prepare('SELECT id, name FROM mail_files WHERE order_id=?').all(o.id), chase: chaseOf(o) });
  function orders(userId, q = {}) {
    const days = Math.min(365, Math.max(1, +q.days || 60));
    return db.prepare('SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND o.updated_at > ? ORDER BY COALESCE(o.placed_at, o.updated_at) DESC LIMIT 1500').all(userId, new Date(Date.now() - days * 864e5).toISOString()).filter(o => !hider(userId).order(o)).map(oRow);
  }
  function deliveries(userId) { // out for delivery today first, then dispatched and on the way
    const rows = db.prepare("SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND o.done=0 AND o.status IN ('out','collect','dispatched') AND o.updated_at > ? ORDER BY (o.status IN ('out','collect')) DESC, (o.otp IS NOT NULL) DESC, COALESCE(o.otp_at, o.out_at, o.dispatched_at, o.updated_at) DESC").all(userId, new Date(Date.now() - 21 * 864e5).toISOString()).filter(o => !hider(userId).order(o)).map(oRow);
    return { out: rows.filter(r => r.status === 'out' || r.status === 'collect' || (r.otp && r.otpAt && Date.now() - new Date(r.otpAt).getTime() < 48 * 3600e3)), coming: rows.filter(r => !(r.status === 'out' || r.status === 'collect' || (r.otp && r.otpAt && Date.now() - new Date(r.otpAt).getTime() < 48 * 3600e3))) };
  }
  function followUp(userId) { // dispatched a while ago and not delivered, cancellations, refunds
    let hubaio = new Set(); try { hubaio = new Set(db.prepare('SELECT order_id FROM purchases WHERE user_id=? AND order_id IS NOT NULL').all(userId).map(r => r.order_id)); } catch (e) { } // Amazon orders HubAIO already tracks to the door
    const old = new Date(Date.now() - 5 * 864e5).toISOString(); const recent = new Date(Date.now() - 30 * 864e5).toISOString();
    return db.prepare(`SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND o.done=0 AND (
      (o.status IN ('dispatched','out') AND COALESCE(o.dispatched_at, o.out_at) < ?) OR (o.status='order' AND o.placed_at < ?) OR ((o.status='cancelled' AND o.refunded_at IS NULL) OR o.status='return') AND o.updated_at > ?) ORDER BY o.updated_at DESC LIMIT 300`).all(userId, old, new Date(Date.now() - 10 * 864e5).toISOString(), recent)
      .filter(o => !hider(userId).order(o) && !(['order', 'dispatched', 'out'].includes(o.status) && o.order_ref && hubaio.has(o.order_ref))).map(o => ({ ...oRow(o), why: o.status === 'cancelled' ? 'Cancelled: check the refund comes through' : o.status === 'return' ? 'Return received: waiting for the refund' : o.status === 'order' ? 'No dispatch email after 10 days' : 'Dispatched over 5 days ago, not delivered yet' }));
  }
  function messages(userId, q = {}) {
    const kinds = ['order', 'dispatched', 'out', 'delivered', 'cancelled', 'refund', 'invoice']; const k = kinds.includes(q.kind) ? q.kind : null;
    const H = hider(userId); const kinds2 = ['collect', 'return']; const k2 = kinds2.includes(q.kind) ? q.kind : k;
    return db.prepare('SELECT x.id, x.at, x.from_email, x.from_name, x.to_email, x.subject, x.retailer, x.kind, x.order_ref, x.otp, x.tracking, x.courier, x.amount, x.currency, x.snippet, x.order_id, x.mailbox_id, m.label FROM mail_msgs x LEFT JOIN mailboxes m ON m.id=x.mailbox_id WHERE x.user_id=?' + (k2 ? ' AND x.kind=?' : '') + ' ORDER BY x.at DESC LIMIT 600').all(...(k2 ? [userId, k2] : [userId]))
      .filter(x => !H.msg(x)).slice(0, 400).map(r => ({ id: r.id, at: r.at, from: r.from_name || r.from_email, fromEmail: r.from_email, to: r.to_email, subject: r.subject, retailer: r.retailer, kind: r.kind, orderRef: r.order_ref, otp: r.otp, tracking: r.tracking, courier: r.courier, amount: r.amount, currency: r.currency, snippet: r.snippet, orderId: r.order_id, mailbox: r.label || '' }));
  }
  function invoices(userId) {
    const H = hider(userId);
    const files = db.prepare('SELECT f.id, f.name, f.size, f.at, f.order_id, x.subject, x.retailer, x.to_email, x.order_ref, x.amount, x.currency, x.from_email, x.mailbox_id, m.label FROM mail_files f JOIN mail_msgs x ON x.id=f.msg_id LEFT JOIN mailboxes m ON m.id=x.mailbox_id WHERE f.user_id=? ORDER BY f.at DESC LIMIT 1000').all(userId).filter(x => !H.msg(x));
    const receipts = db.prepare("SELECT x.id, x.at, x.subject, x.retailer, x.to_email, x.order_ref, x.amount, x.currency, x.order_id, x.from_email, x.mailbox_id, m.label FROM mail_msgs x LEFT JOIN mailboxes m ON m.id=x.mailbox_id WHERE x.user_id=? AND x.kind IN ('order','invoice') AND x.amount IS NOT NULL AND NOT EXISTS (SELECT 1 FROM mail_files f WHERE f.msg_id=x.id) ORDER BY x.at DESC LIMIT 1000").all(userId).filter(x => !H.msg(x));
    // shop orders with no PDF and no receipt total yet (not Amazon: its VAT invoices are collected by HubAIO, see Amazon › Invoices)
    const have = new Set([...files.map(f => f.order_id), ...receipts.map(r => r.order_id)].filter(Boolean));
    const missing = db.prepare("SELECT o.id, o.retailer, o.order_ref, o.placed_at, o.updated_at, o.total, o.currency, o.status, o.to_email, o.mailbox_id, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND COALESCE(o.personal,0)=0 AND o.status NOT IN ('cancelled') AND lower(COALESCE(o.retailer,'')) NOT LIKE '%amazon%' AND COALESCE(o.placed_at, o.updated_at) > ? ORDER BY COALESCE(o.placed_at, o.updated_at) DESC LIMIT 500").all(userId, new Date(Date.now() - 120 * 864e5).toISOString())
      .filter(o => !have.has(o.id) && !H.order(o)).map(o => ({ id: o.id, retailer: o.retailer, orderRef: o.order_ref, at: o.placed_at || o.updated_at, placed: !!o.placed_at, total: o.total, currency: o.currency || 'GBP', status: o.status, mailbox: o.label || '' }));
    const deep = db.prepare('SELECT COUNT(*) n, SUM(deep_at IS NOT NULL) d FROM mailboxes WHERE user_id=? AND enabled=1').get(userId) || {};
    return { missing, deepDone: (deep.d || 0) >= (deep.n || 0), files: files.map(f => ({ id: f.id, name: f.name, size: f.size, at: f.at, orderId: f.order_id, subject: f.subject, retailer: f.retailer, to: f.to_email, orderRef: f.order_ref, amount: f.amount, currency: f.currency || 'GBP', mailbox: f.label || '' })),
      receipts: receipts.map(r => ({ id: r.id, at: r.at, subject: r.subject, retailer: r.retailer, to: r.to_email, orderRef: r.order_ref, amount: r.amount, currency: r.currency || 'GBP', orderId: r.order_id, mailbox: r.label || '' })) };
  }
  function orderEmails(userId, id) { // the emails an order was built from: who sent them, to which address, and what they said
    return db.prepare('SELECT x.id, x.at, x.from_name, x.from_email, x.to_email, x.subject, x.kind, x.snippet, m.label FROM mail_msgs x LEFT JOIN mailboxes m ON m.id=x.mailbox_id WHERE x.user_id=? AND x.order_id=? ORDER BY x.at').all(userId, +id)
      .map(r => ({ id: r.id, at: r.at, from: r.from_name, fromEmail: r.from_email, to: r.to_email, subject: r.subject, kind: r.kind, snippet: r.snippet, mailbox: r.label || '' }));
  }
  function file(userId, id) { const f = db.prepare('SELECT * FROM mail_files WHERE id=? AND user_id=?').get(+id, userId); if (!f) return null; const p = path.join(DIR, path.basename(f.file)); return fs.existsSync(p) ? { path: p, name: f.name || 'invoice.pdf' } : null; }
  function setDone(userId, id, done) { return db.prepare('UPDATE mail_orders SET done=? WHERE id=? AND user_id=?').run(done ? 1 : 0, +id, userId).changes > 0; }
  function setStatus(userId, id, status) { if (!['delivered', 'cancelled', 'refund', 'dispatched', 'out', 'order'].includes(status)) return false; return db.prepare('UPDATE mail_orders SET status=?, updated_at=?' + (status === 'delivered' ? ', delivered_at=COALESCE(delivered_at, ?)' : '') + ' WHERE id=? AND user_id=?').run(...[status, now(), ...(status === 'delivered' ? [now()] : []), +id, userId]).changes > 0; }
  function counts(userId) { const d = deliveries(userId); return { out: d.out.length, followUp: followUp(userId).length, mailboxes: db.prepare('SELECT COUNT(*) n FROM mailboxes WHERE user_id=?').get(userId).n, failing: db.prepare('SELECT COUNT(*) n FROM mailboxes WHERE user_id=? AND enabled=1 AND error IS NOT NULL').get(userId).n }; }

  // shop orders (non-Amazon, not personal) in the last N days that you haven't logged as an OA buy: matched by order number, or same retailer within 2 days
  function unloggedOA(userId, days = 14) {
    let buys = []; try { buys = db.prepare('SELECT retailer, order_no, created_at FROM oa_buys WHERE user_id=? AND created_at > ?').all(userId, new Date(Date.now() - (days + 3) * 864e5).toISOString()); } catch (e) { }
    const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const rows = db.prepare("SELECT o.*, m.label FROM mail_orders o LEFT JOIN mailboxes m ON m.id=o.mailbox_id WHERE o.user_id=? AND COALESCE(o.placed_at, o.updated_at) > ? AND o.status NOT IN ('cancelled') ORDER BY COALESCE(o.placed_at, o.updated_at) DESC LIMIT 300").all(userId, new Date(Date.now() - days * 864e5).toISOString());
    const h = hider(userId); db.exec('CREATE TABLE IF NOT EXISTS oa_skip(user_id INTEGER NOT NULL, order_id INTEGER NOT NULL, PRIMARY KEY(user_id, order_id))'); const skip = new Set(db.prepare('SELECT order_id FROM oa_skip WHERE user_id=?').all(userId).map(r => r.order_id));
    return rows.filter(o => !skip.has(o.id) && !h.order(o) && !/amazon/i.test((o.retailer || '') + ' ' + (o.retailer_domain || '')) && !buys.some(b => (b.order_no && o.order_ref && norm(b.order_no) === norm(o.order_ref)) ||
      (norm(b.retailer) && norm(o.retailer) && (norm(b.retailer).includes(norm(o.retailer)) || norm(o.retailer).includes(norm(b.retailer))) && Math.abs(Date.parse(b.created_at) - Date.parse(o.placed_at || o.updated_at)) < 2 * 864e5)))
      .map(o => ({ id: o.id, retailer: o.retailer || o.retailer_domain || 'Shop', domain: o.retailer_domain || null, ref: o.order_ref || null, at: o.placed_at || o.updated_at, total: o.total, currency: o.currency || 'GBP', mailbox: o.label || null }));
  }
  const skipOA = (userId, id) => { db.exec('CREATE TABLE IF NOT EXISTS oa_skip(user_id INTEGER NOT NULL, order_id INTEGER NOT NULL, PRIMARY KEY(user_id, order_id))'); db.prepare('INSERT OR IGNORE INTO oa_skip VALUES(?,?)').run(userId, id); return true; };
  return { postEbaySales, _alertOtp: alertOtp, checkUserNow, unloggedOA, skipOA, chaseDraft, setChased, setContact, chaseDue, setRule, autolog, restore, scanSenders, senders, unsubscribe, trashSender, setMailboxPersonal, setOrderPersonal, personalTest, reread, orderEmails, filters, addFilter, removeFilter, overview, _wanted: wanted, PROVIDERS, msCfg, msSetCfg, msStart, msCallback, list, save, setEnabled, rename, remove, checkOne, tick, orders, deliveries, followUp, messages, invoices, file, setDone, setStatus, counts, _classify: classify, _store: store };
};
module.exports.unrelay = unrelay; module.exports.isEbaySale = isEbaySale; module.exports.parseEbaySale = parseEbaySale; module.exports.classify = classify; module.exports.isSellerMail = isSellerMail;
