(function () {
'use strict';
// ---------- constants ----------
const DOMS = { uk: { tld: 'co.uk', ccy: 'GBP', name: '.co.uk', code: 'UK' }, de: { tld: 'de', ccy: 'EUR', name: '.de', code: 'DE' }, fr: { tld: 'fr', ccy: 'EUR', name: '.fr', code: 'FR' }, it: { tld: 'it', ccy: 'EUR', name: '.it', code: 'IT' }, es: { tld: 'es', ccy: 'EUR', name: '.es', code: 'ES' } };
const DOM_KEYS = Object.keys(DOMS);
const SNS_PATH = '/auto-deliveries';
const ICON = {
  settings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  journey: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/></svg>',
  status: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  mover: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  emails: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  morders: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h11M9 12h11M9 19h11"/><path d="m3 5 1.5 1.5L7 4M3 12l1.5 1.5L7 11M3 19l1.5 1.5L7 18"/></svg>',
  minv: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  mout: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 6h13v10H1zM14 10h4l3 3v3h-7z"/><circle cx="5.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/></svg>',
  mark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/></svg>',
  today: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/></svg>',
  purchases: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/></svg>',
  sns: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11a8 8 0 0 1 14-5l2 2M20 13a8 8 0 0 1-14 5l-2-2"/><path d="M20 4v4h-4M4 20v-4h4"/></svg>',
  spend: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  guide: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M9 8h7M9 12h5"/></svg>',
  prep: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/><path d="m15.5 14.5 1.5 1.5 3-3"/></svg>',
  calendar: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h2M14 14h2M8 17h2"/></svg>',
  alerts: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  oa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16l-1.5 11a2 2 0 0 1-2 1.7h-9a2 2 0 0 1-2-1.7z"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/></svg>',
  selling: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
  invoices: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  stk: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  listings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/></svg>',
  more: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  codes: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M9 15.5h.01M12 15.5h.01M15 15.5h.01" stroke-width="2.4"/></svg>',
  accounts: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4"/></svg>'
};
const HUB_VERSION = '13.7.9'; const EXT_VERSION = '2.21.22'; // the HubAIO zip this hub hands out
const verLt = (a, b) => { const x = String(a || '0').split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
const extDl = (cls, label) => '<a class="' + (cls || 'btn small') + '" href="/downloads/HubAIO.zip" download="HubAIO-' + EXT_VERSION + '.zip">' + (label || 'Download HubAIO ' + EXT_VERSION) + '</a>';
const THEME = { get() { try { return localStorage.getItem('hubTheme') === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } }, apply(t) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#ffffff' : '#12151c'; }, set(t) { try { localStorage.setItem('hubTheme', t); } catch (e) {} this.apply(t); } };
THEME.apply(THEME.get());
const VIEWS = [
  { id: 'today', label: 'Today' }, { id: 'sns', label: 'Amazon', short: 'Amazon' }, { id: 'oa', label: 'OA', short: 'OA' }, { id: 'prep', label: 'Stock', short: 'Stock' },
  { id: 'settings', label: 'Settings', foot: true },
  // every other page sits in the sidebar under its group, and in the tabs across the top of its group's pages
  { id: 'calendar', label: 'Calendar', hidden: true }, { id: 'codes', label: 'Delivery codes', hidden: true },
  { id: 'purchases', label: 'Amazon orders', hidden: true }, { id: 'alerts', label: 'Price alerts', hidden: true }, { id: 'spend', label: 'Spend', hidden: true }, { id: 'invoices', label: 'Amazon invoices', hidden: true },
  { id: 'tracking', label: 'Tracking', hidden: true }, { id: 'shipments', label: 'Shipments', hidden: true }, { id: 'reimb', label: 'Reimbursements', hidden: true }, { id: 'monitors', label: 'Monitors', hidden: true }, { id: 'stockwatch', label: 'Stock health', hidden: true }, { id: 'mout', hidden: true }, { id: 'morders', hidden: true }, { id: 'minv', hidden: true },
  { id: 'listings', label: 'Listings', hidden: true }, { id: 'stk', label: 'STK COG', hidden: true }, { id: 'journey', label: 'Stock journey', hidden: true }, { id: 'prepsheet', label: 'Send to Prep tab', hidden: true },
  { id: 'accounts', label: 'Account setup', hidden: true }, { id: 'emails', label: 'Mailboxes & clean-up', hidden: true }, { id: 'status', label: 'System status', hidden: true },
  { id: 'mover', label: 'Business overview', hidden: true }, { id: 'rebuy', label: 'Re-buy watcher', hidden: true }, { id: 'deals', label: 'Deals found', hidden: true }, { id: 'selling', label: 'Selling review', hidden: true }, { id: 'guide', label: 'How to use', hidden: true },
];
// each group's pages, as tabs across the top of every page in the group
const TABSETS = {
  sns: [['sns', 'Accounts & S&S'], ['purchases', 'Orders'], ['alerts', 'Price alerts'], ['codes', 'Delivery codes'], ['calendar', 'Calendar'], ['selling', 'Sub canceller'], ['tracking', 'Tracking']],
  oa: [['oa', 'Buys & past leads'], ['rebuy', 'Re-buys'], ['deals', 'Deals found'], ['monitors', 'Monitors'], ['mout', 'Shop deliveries'], ['morders', 'Shop orders'], ['minv', 'Receipts']],
  prep: [['prep', 'Prep run'], ['listings', 'Listings'], ['stockwatch', 'Stock health'], ['shipments', 'Shipments'], ['reimb', 'Reimbursements'], ['stk', 'STK COG'], ['journey', 'Stock journey'], ['prepsheet', 'Send to Prep tab']],
  spend: [['spend', 'Spend by card'], ['invoices', 'Invoices'], ['mover', 'Overview']],
  settings: [['settings', 'Settings'], ['accounts', 'Account setup'], ['emails', 'Mailboxes & clean-up'], ['status', 'System status'], ['guide', 'How to use']],
};
const PARENT = Object.fromEntries(Object.entries(TABSETS).flatMap(([p, t]) => t.map(([id]) => [id, p])));
const NAV = () => VIEWS.filter(v => !v.hidden);
// the sidebar is the hub's full directory: every page, under its section, always in view
const DIRECTORY = [
  [null, [['today', 'Today']]],
  ['Amazon', [['sns', 'Accounts & S&S'], ['purchases', 'Orders'], ['alerts', 'Price alerts'], ['codes', 'Delivery codes'], ['calendar', 'Calendar'], ['selling', 'Sub canceller'], ['tracking', 'Tracking']]],
  ['OA', [['oa', 'Buys & past leads'], ['rebuy', 'Re-buys'], ['deals', 'Deals found'], ['monitors', 'Monitors'], ['mout', 'Shop deliveries'], ['morders', 'Shop orders'], ['minv', 'Receipts']]],
  ['Stock', [['prep', 'Prep run'], ['listings', 'Listings'], ['stockwatch', 'Stock health'], ['shipments', 'Shipments'], ['reimb', 'Reimbursements'], ['stk', 'STK COG'], ['journey', 'Stock journey']]],
  ['Money', [['spend', 'Spend by card'], ['invoices', 'Invoices'], ['mover', 'Overview']]],
];
const DIR_FOOT = [['settings', 'Settings'], ['status', 'System status']];
const TAB_IDS = ['today', 'sns', 'oa', 'prep']; // phone bar: these four plus More
// pages and settings you can add to the side panel yourself (Settings › Side panel): v: a page, m: a settings panel
// the key features have their own section at the top of Settings, each with its own Show in sidebar switch
const KEY_FEATURES = [['v:selling', 'Sub canceller', 'Cancel items and subscriptions on every account (or one account), retry any that fail'], ['v:invoices', 'Amazon invoices', 'Every Amazon order\'s invoice, collected by HubAIO, ready to download'], ['v:prep', 'Prep run', 'Review, cancel, list and finalise incoming orders']];
const PINNABLE = [
  ['Key features', KEY_FEATURES.map(([k, l]) => [k, l])],
  ['Accounts', [['v:purchases', 'Amazon orders'], ['v:alerts', 'Price alerts'], ['v:spend', 'Spend by card']]],
  ['Inbox', [['v:mout', 'Shop deliveries'], ['v:morders', 'Shop orders'], ['v:minv', 'Receipts']]],
  ['Stock', [['v:listings', 'Listings'], ['v:stockwatch', 'Stock health'], ['v:shipments', 'Shipments'], ['v:stk', 'STK COG'], ['v:journey', 'Stock journey']]],
  ['More tools', [['v:mover', 'Business overview'], ['v:oa', 'OA'], ['v:prepsheet', 'Send to Prep tab'], ['v:guide', 'How to use']]],
  ['Settings', [['v:accounts', 'Account setup'], ['v:emails', 'Mailboxes & clean-up'], ['v:status', 'System status'], ['m:discord', 'Discord'], ['m:sheet', 'Google Sheet'], ['m:spapi', 'Amazon Seller API'], ['m:runner', 'Multilogin runner'], ['m:token', 'HubAIO connections'], ['m:settings', 'Preferences']]],
];
const PIN_LABEL = Object.fromEntries(PINNABLE.flatMap(([, l]) => l));
const navPins = () => ((S.settings && S.settings.navPins) || []).filter(k => PIN_LABEL[k]);

// ---------- state ----------
const S = { me: null, accounts: new Map(), sync: new Map(), purchases: [], settings: { eurGbp: 0.86, warnDays: 3, staleDays: 7 }, hasSyncToken: false, loaded: false };
const UI = { view: 'today', pf: { status: 'todo', account: '', domain: '', range: '30', kind: '', addr: '' }, selected: new Set(), copied: null, format: 'master' };

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const isoDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parseDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const daysTo = s => { const d = parseDay(s); return d ? Math.round((d - today()) / 864e5) : null; };
const fmtDay = s => { const d = parseDay(s); return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '–'; };
const fmtDayLong = s => { const n = daysTo(s); if (n === 0) return 'Today'; if (n === -1) return 'Yesterday'; return fmtDay(s); };
const fmtAgo = iso => { if (!iso) return 'never'; const m = Math.floor((Date.now() - new Date(iso).getTime()) / 6e4); if (m < 2) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago'; };
const hoursSince = iso => iso ? (Date.now() - new Date(iso).getTime()) / 36e5 : Infinity;
const money = (n, c = 'GBP', dp = 0) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, minimumFractionDigits: dp, maximumFractionDigits: dp }).format(n || 0);
const toGbp = (n, c) => c === 'EUR' ? (n || 0) * (+S.settings.eurGbp || 0) : (n || 0);
const monthKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const snsUrl = k => 'https://www.amazon.' + DOMS[k].tld + SNS_PATH;
const orderUrl = p => 'https://www.amazon.' + DOMS[p.domain].tld + '/gp/your-account/order-details?orderID=' + encodeURIComponent(p.orderId);
const pDate = p => p.date || (p.firstSeen || '').slice(0, 10);
const plural = (n, w, pl) => n + ' ' + (n === 1 ? w : (pl || w + 's'));
let toastT; function toast(msg, act, fn) { const t = $('toast'); t.textContent = msg; if (act) { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'toast-act'; bt.textContent = act; bt.onclick = () => { t.hidden = true; fn(); }; t.append(' ', bt); } t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, Math.max(act ? 5000 : 2800, msg.length * 55)); }
async function copyText(text, quiet) { try { await navigator.clipboard.writeText(text); if (!quiet) toast('Copied'); return true; } catch (e) { toast('Copy blocked. Select the text and copy it manually.'); return false; } }
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = ICON[el.dataset.icon]);

// ---------- API ----------
async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status === 401 && !url.startsWith('/api/login') && !url.startsWith('/api/password')) { showAuth(); throw new Error('Signed out'); }
  if (!r.ok) throw new Error(j.error || 'Something went wrong (' + r.status + ')');
  return j;
}
async function load() {
  if (S.me && S.me.va) { S.loaded = true; dlLoad(); render(); return; } // a VA login: Deals found only
  try {
    const st = await api('GET', '/api/state');
    S.accounts = new Map(st.accounts.map(a => [a.id, a])); S.sync = new Map(Object.entries(st.sync)); S.purchases = st.purchases || []; S.autoEditBad = st.autoEditBad || []; S.autoEditWait = st.autoEditWait || []; S.prepDue = st.prepDue || null; S.cog = st.cog || { pending: 0 }; S.skus = st.skus || {}; S.feedOpen = st.feedOpen || 0; S.mail = st.mail || null; S.status = st.status || null; S.journey = st.journey || null; S.requests = st.requests || {}; S.runner = st.runner || {}; S.acks = st.acks || {}; S.cardSpend = st.cardSpend || []; S.discord = st.discord || { url: '', red: true, summary: true, hour: 8 }; S.settings = st.settings; S.hasSyncToken = st.hasSyncToken; S.sheet = st.sheet || { layout: null, url: '', tab: '', secret: '' }; S.loaded = true;
    const ids = new Set(S.purchases.map(p => p.id)); for (const id of [...UI.selected]) if (!ids.has(id)) UI.selected.delete(id);
    render();
  } catch (e) { if (e.message !== 'Signed out') { S.offline = true; render(); } }
}

// ---------- auth ----------
let pollT;
function showAuth() { $('appView').hidden = true; $('authView').hidden = false; clearInterval(pollT); setTimeout(() => $('lUser').focus(), 30); }
async function showApp() {
  const me = await api('GET', '/api/me'); S.me = me;
  if (me.va && me.vaRole === 'monitors') { location.replace('/monitors'); return; } // this login can open the Monitors page only
  document.querySelectorAll('[data-name]').forEach(e => e.textContent = me.username);
  document.querySelectorAll('[data-avatar]').forEach(e => e.textContent = (me.username[0] || '?').toUpperCase());
  document.body.classList.toggle('is-va', !!me.va); if (me.va) UI.view = 'deals';
  buildMenus();
  $('authView').hidden = true; $('appView').hidden = false;
  if (me.need2fa) { openTwoFa(true); return; } // admin login: two-step sign-in must be on before anything else loads
  const h = location.hash.slice(1); if (VIEWS.some(v => v.id === h) && !me.va) UI.view = h;
  if (h.startsWith('import=')) { try { sessionStorage.setItem('hubImport', h.slice(7)); } catch (e) { } history.replaceState(null, '', '#deals'); UI.view = 'deals'; }
  await load(); if (me.va) { clearInterval(pollT); pollT = setInterval(() => { if (!document.hidden) dlLoad(); }, 60000); return; } importPrompt(); if (!S.accounts.size && !VIEWS.some(v => v.id === h)) go('guide');
  clearInterval(pollT); pollT = setInterval(() => { if (!document.hidden) load(); }, 60000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('appView').hidden) load(); });
function authTab(reg) { $('aTabLogin').setAttribute('aria-selected', !reg); $('aTabReg').setAttribute('aria-selected', reg); $('loginForm').hidden = reg; $('regForm').hidden = !reg; (reg ? $('rCode') : $('lUser')).focus(); }
$('aTabLogin').onclick = () => authTab(false); $('aTabReg').onclick = () => authTab(true);
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); $('lErr').textContent = ''; $('lGo').disabled = true;
  try { const r = await api('POST', '/api/login', { username: $('lUser').value.trim(), password: $('lPass').value, code: $('lCodeF').hidden ? undefined : $('lCode').value.trim() });
    if (r && r.need2fa) { $('lCodeF').hidden = false; $('lCode').focus(); $('lErr').textContent = ''; return; }
    $('lPass').value = ''; $('lCode').value = ''; $('lCodeF').hidden = true; await showApp(); }
  catch (err) { $('lErr').textContent = err.message; } finally { $('lGo').disabled = false; }
});
$('regForm').addEventListener('submit', async e => {
  e.preventDefault(); $('rErr').textContent = ''; $('rGo').disabled = true;
  try { await api('POST', '/api/register', { invite: $('rCode').value.trim().toUpperCase(), username: $('rUser').value.trim(), password: $('rPass').value }); $('rPass').value = ''; await showApp(); toast('Welcome. Add your first Amazon account to get started.'); }
  catch (err) { $('rErr').textContent = err.message; } finally { $('rGo').disabled = false; }
});

// ---------- derived ----------
const sortedAccounts = () => [...S.accounts.values()].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.label).localeCompare(String(b.label)));
const who = a => (a && (a.email || a.label)) || '?';
const syncOf = (a, k) => (((S.sync.get(a.id) || {}).domains) || {})[k] || null;
function rowsSns() {
  const out = [];
  for (const a of sortedAccounts()) for (const k of (a.domains || [])) {
    const e = syncOf(a, k); const lock = (a.lockOverride || {})[k] || (e && e.lockDate) || null;
    out.push({ a, k, e, lock, overridden: !!(a.lockOverride || {})[k], subs: e && e.subsSyncedAt !== null ? e.liveSubs : (e ? e.liveSubs : null), dl: daysTo(lock) });
  }
  return out;
}
function liveByAccount() {
  return sortedAccounts().map(a => { const per = {}; let total = 0; for (const k of a.domains || []) { const e = syncOf(a, k); const n = e && e.liveSubs; if (n > 0) { per[k] = n; total += n; } } return { a, per, total }; })
    .filter(x => x.total > 0).sort((x, y) => y.total - x.total);
}
function liveList(max) {
  const L = liveByAccount(); if (!L.length) return '<span class="note">None live</span>';
  const shown = max ? L.slice(0, max) : L;
  return '<div class="sublist">' + shown.map(x => '<div class="sub-line"><span class="a-mail">' + esc(who(x.a)) + '</span> <span class="sub-n">(' + x.total + ' live)</span></div>').join('') + (max && L.length > max ? '<button class="ghost small" type="button" data-view="sns" style="justify-self:start;padding-left:0">+' + (L.length - max) + ' more</button>' : '') + '</div>';
}
const isSns = p => p.kind === 'sns';
const todoAll = () => S.purchases.filter(p => p.status === 'todo' && !p.cancelled && S.accounts.has(p.accountId));
const todo = () => todoAll().filter(p => !isSns(p));
const todoSns = () => todoAll().filter(isSns);
// "10 S&S orders (due Thu 5 Nov)" — grouped by due date
function snsSummary(list) { // "12 S&S orders · next due Thu 26 Nov"
  if (!list.length) return '';
  const up = list.map(p => p.deliveryDate).filter(d => d && daysTo(d) >= 0).sort();
  return plural(list.length, 'S&S order') + (up.length ? ' · next due ' + fmtDay(up[0]) : '');
}
function snsDetail(list) { // for bullets: upcoming due dates (max 2) and how many already arrived
  const up = {}; let past = 0, none = 0;
  list.forEach(p => { if (!p.deliveryDate) none++; else if (daysTo(p.deliveryDate) < 0) past++; else up[p.deliveryDate] = (up[p.deliveryDate] || 0) + 1; });
  const ds = Object.keys(up).sort(); const bits = ds.slice(0, 2).map(d => up[d] + ' due ' + fmtDay(d));
  if (ds.length > 2) bits.push(ds.slice(2).reduce((n, d) => n + up[d], 0) + ' due later');
  if (past) bits.push(past + ' already delivered'); if (none) bits.push(none + ' date not read');
  return bits.join(' · ');
}

// ---------- syncs forced from the hub ----------
function reqState(a) {
  const r = (S.requests || {})[a.id]; if (!r) return null;
  const mins = (Date.now() - new Date(r.createdAt).getTime()) / 6e4;
  if (!r.pickedAt) { // nobody has collected the request: say whether HubAIO in that profile is even checking in
    const seen = a.extSeen ? (Date.now() - new Date(a.extSeen).getTime()) / 6e4 : null;
    if (seen == null && mins > 1.5) return { cls: 'warn', text: 'Not picked up · HubAIO in this profile isn\'t checking in (needs v1.7.2+, open the profile)' };
    if (seen != null && seen > 3 && mins > 1.5) return { cls: 'warn', text: 'Not picked up · HubAIO last checked in ' + fmtAgo(a.extSeen) + ' · open this account\'s profile' };
    return mins > 3 ? { cls: 'warn', text: 'Waiting ' + Math.round(mins) + ' min · open this account\'s profile' } : { cls: 'info', text: 'Sync requested · waiting for the profile' };
  }
  if (!r.doneAt) return { cls: 'info', text: 'Syncing now…', busy: true };
  if ((Date.now() - new Date(r.doneAt).getTime()) / 6e4 < 15) return { cls: /fail|signed out|blocked|error/.test(r.result || '') ? 'warn' : 'ok', text: 'Synced ' + fmtAgo(r.doneAt) + (r.result ? ' · ' + r.result : '') };
  return null;
}
// how one HubAIO copy is described: your name for it, where it checks in from, and its version
function copyDesc(id, x) {
  const name = x.label || x.n || ''; const where = x.where === 'vps' ? 'on the VPS' : x.where === 'away' ? 'not on the VPS (' + (x.ip || '?') + ')' : '';
  return '<b class="num">' + esc(id) + '</b>' + (name ? ' “' + esc(name) + '”' : '') + ' · v' + esc(x.v || '?') + (where ? ' · ' + where : '') + (x.e ? ' · ext ' + esc(x.e) : '') + ' · seen ' + fmtAgo(x.seen);
}
function profilesSyncing(a) { // browser profiles that have checked in for this account in the last 30 minutes (a copy you've removed drops off by itself)
  return Object.entries(a.extInstalls || {}).filter(([, x]) => Date.now() - new Date(x.seen).getTime() < 30 * 60e3).sort((x, y) => y[1].seen.localeCompare(x[1].seen));
}
function extHealth(a) { // when HubAIO in this account's profile last checked in (it does every minute while the profile is open)
  if (!a.extSeen) return { cls: 'idle', text: 'HubAIO hasn\'t checked in from this profile yet', tip: 'Install HubAIO 1.7.2 or later in this account\'s profile, with its sync key. Older versions don\'t check in.' };
  const live = Object.values(a.extInstalls || {}).filter(x => x && x.seen && Date.now() - new Date(x.seen).getTime() < 15 * 60e3); const vs = [...new Set(live.map(x => x.v))];
  if (vs.length > 1) return { cls: 'warn', text: 'Two copies of HubAIO connected (' + vs.join(' and ') + '): remove the older one', tip: 'Two browsers or two extensions are connected to this account. The older copy is ignored, but remove it: chrome://extensions in each profile.' };
  const mins = (Date.now() - new Date(a.extSeen).getTime()) / 6e4; const v = a.extVersion ? ' · v' + a.extVersion + (verLt(a.extVersion, EXT_VERSION) ? ' (update to ' + EXT_VERSION + ')' : '') : '';
  if (mins < 3) return { cls: 'ok', text: 'HubAIO online ' + (a.extBusy ? '· syncing now' : '· ready') + v };
  return { cls: mins < 60 ? 'warn' : 'crit', text: 'HubAIO last seen ' + fmtAgo(a.extSeen) + v, tip: 'Open this account\'s browser profile (Chrome or Multilogin) and leave it open. HubAIO checks in every minute while it\'s open.' };
}
function syncBtn(a, doms, label, cls) {
  const q = (S.requests || {})[a.id]; const covers = !q || !q.domains || !doms || doms.every(d => q.domains.includes(d)); // a request for .de doesn't block the .co.uk button
  const r = reqState(a); const waiting = covers && r && (r.busy || /^Sync requested|^Waiting|^Not picked up/.test(r.text));
  return '<button class="small ' + (cls || '') + '" type="button" data-act="force-sync" data-id="' + esc(a.id) + '"' + (doms ? ' data-doms="' + doms.join(',') + '"' : '') + (waiting ? ' disabled' : '') + '>' + (waiting ? (r.busy ? 'Syncing…' : 'Requested') : (label || 'Sync now')) + '</button>';
}
let fastT = null;
function fastRefresh() { clearInterval(fastT); let n = 0; fastT = setInterval(() => { if (++n > 36) clearInterval(fastT); load(); }, 5000); }
function deliveryChip(p) {
  if (!p.deliveryDate) return '<span class="deliv none">Delivery date not read yet</span>';
  const n = daysTo(p.deliveryDate);
  if (n < 0) return '<span class="deliv done">Delivered ' + fmtDay(p.deliveryDate) + '</span>';
  return '<span class="deliv">' + (n === 0 ? 'Arriving today' : n === 1 ? 'Arriving tomorrow' : 'Arriving ' + fmtDay(p.deliveryDate)) + '</span>';
}
// ---------- delivery one-time passwords ----------
document.addEventListener('input', e => {
  if (!e.target.classList || !e.target.classList.contains('otp-find')) return;
  const q = e.target.value.trim().toLowerCase(); const list = e.target.closest('.otp-panel'); let n = 0;
  list.querySelectorAll('.otp-row').forEach(r => { const hit = !q || r.dataset.q.includes(q); r.hidden = !hit; if (hit) n++; });
  list.querySelector('.otp-none').hidden = n > 0;
});
function activeOtps(fn) {
  // a code stays visible on its delivery day unless you pressed Delivered yourself (Amazon's own status can lag)
  return S.purchases.filter(p => p.otp && !p.cancelled && (!p.delivered || (p.deliveredBy !== 'user' && p.deliveryDate && daysTo(p.deliveryDate) >= 0)) && (!p.deliveryDate || daysTo(p.deliveryDate) >= -1) && (!fn || fn(p)))
    .sort((x, y) => (x.deliveryDate || '9999').localeCompare(y.deliveryDate || '9999') || (y.otpAt || '').localeCompare(x.otpAt || ''));
}
function otpWhen(p) { if (!p.deliveryDate) return '<span class="otp-when">Arriving soon</span>'; const n = daysTo(p.deliveryDate); return '<span class="otp-when' + (n <= 0 ? ' now' : '') + '">' + (n < 0 ? 'Due ' + fmtDay(p.deliveryDate) : n === 0 ? 'Arriving today' : n === 1 ? 'Tomorrow' : fmtDay(p.deliveryDate)) + '</span>'; }
function otpCode(p, cls) { return '<button type="button" class="otp-code ' + (cls || '') + '" data-copy="' + esc(p.otp) + '" title="Copy code">' + esc(p.otp.length === 6 ? p.otp.slice(0, 3) + ' ' + p.otp.slice(3) : p.otp) + '</button>'; }
function otpRow(p) {
  const a = S.accounts.get(p.accountId) || { label: '?' }; const it = (p.items || [])[0] || {};
  const q = [who(a), a.label, DOMS[p.domain].name, p.orderId, ...(p.items || []).map(i => i.title + ' ' + i.asin)].join(' ').toLowerCase();
  return '<div class="otp-row" data-q="' + esc(q) + '">' + otpCode(p) +
    '<div class="otp-main"><div class="otp-who"><span class="a-mail">' + esc(who(a)) + '</span><span class="otp-dom">' + DOMS[p.domain].name + '</span></div>' +
    '<div class="otp-item" title="' + esc(it.title || '') + '">' + esc(it.title || 'Order ' + p.orderId) + ((p.items || []).length > 1 ? ' <span class="faint">+' + (p.items.length - 1) + ' more</span>' : '') + '</div></div>' +
    otpWhen(p) + '<div class="otp-act"><a class="btn small" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">Order ↗</a><button type="button" class="small ghost" data-act="otp-done" data-id="' + p.id + '" title="Hide this code">Delivered</button></div></div>';
}
function otpPanel(full, fn) {
  const list = activeOtps(fn); if (!list.length) return '';
  const today = list.filter(p => p.deliveryDate && daysTo(p.deliveryDate) <= 0).length;
  return '<section class="panel otp-panel"><div class="panel-hd"><div><h2>Delivery codes</h2><span class="dim" style="font-size:12.5px">' + plural(list.length, 'code') + (today ? ' · <b class="otp-today">' + today + ' arriving today</b>' : '') + ' · tap a code to copy it</span></div>' +
    (full || list.length > 3 ? '<input class="otp-find" type="search" placeholder="Find by email, store, item or order" aria-label="Find a delivery code">' : '') + '</div>' +
    '<div class="otp-list">' + list.map(otpRow).join('') + '<div class="otp-none dim" hidden>No code matches that.</div></div></section>';
}
const CP = () => (UI.codePick && UI.codePick.accts ? UI.codePick : (UI.codePick = { accts: new Set(), doms: new Set() })); // nothing ticked = all
function cpScope() {
  const pk = CP(); const accts = sortedAccounts().filter(a => !pk.accts.size || pk.accts.has(a.id));
  const doms = pk.doms.size ? [...pk.doms] : null;
  const scope = accts.filter(a => !doms || (a.domains || []).some(d => doms.includes(d)));
  const stores = scope.reduce((n, a) => n + (a.domains || []).filter(d => !doms || doms.includes(d)).length, 0);
  return { scope, doms, stores };
}
let liveT = null;
function liveCodes() { // refresh every 4 s while a code check is running and the page is open
  clearInterval(liveT);
  liveT = setInterval(async () => { if (document.hidden) return; await load(); if (UI.view !== 'codes' || !codeRun().some(x => !x.r.doneAt)) { clearInterval(liveT); liveT = null; } }, 4000);
}
function codeRun() { // the latest code check: per-account live progress from HubAIO
  const L = [...S.accounts.values()].map(a => ({ a, r: (S.requests || {})[a.id] })).filter(x => x.r && x.r.mode === 'codes' && Date.now() - new Date(x.r.createdAt).getTime() < 3 * 3600e3);
  return L.sort((x, y) => (x.r.doneAt ? 1 : 0) - (y.r.doneAt ? 1 : 0) || String(who(x.a)).localeCompare(String(who(y.a))));
}
function codeCheck() {
  const L = codeRun(); if (!L.length) return '';
  let checked = 0, total = 0, found = 0;
  const rows = L.map(({ a, r }) => {
    const ds = Object.entries(r.progress || {});
    const c1 = ds.reduce((n, [, v]) => n + (v.checked || 0), 0), t1 = ds.reduce((n, [, v]) => n + (v.total || 0), 0), f1 = ds.reduce((n, [, v]) => n + (v.found || 0), 0);
    checked += c1; total += t1; found += f1;
    const live = ds.find(([, v]) => v.phase === 'codes' || v.phase === 'orders');
    const asleep = !r.pickedAt && (!a.extSeen || Date.now() - new Date(a.extSeen).getTime() > 3 * 6e4);
    let st, cls = '';
    if (r.doneAt) {
      const stopped = /stopped/i.test(r.result || ''); const failed = /^failed/i.test(r.result || '');
      st = stopped ? (t1 ? 'Stopped · ' + c1 + ' of ' + t1 + ' orders checked' : 'Stopped before it started') : failed ? 'Problem: ' + esc(String(r.result).replace(/^failed:\s*/i, '')) : (t1 ? plural(c1, 'order') + ' checked' : 'No orders due today or tomorrow');
      cls = stopped || failed ? 'warn' : 'done';
    } else if (r.stop) { st = 'Stopping…'; cls = 'warn'; }
    else if (!r.pickedAt) { st = asleep ? 'Waiting · profile not open' : 'Waiting to start'; cls = asleep ? 'warn' : ''; }
    else if (live) { const [d, v] = live; st = v.phase === 'orders' ? 'Reading ' + DOMS[d].name + ' orders…' : 'Checking ' + DOMS[d].name + ' · ' + v.checked + ' of ' + v.total + ' orders'; cls = 'live'; }
    else st = 'Starting…';
    const pct = t1 ? Math.round(c1 / t1 * 100) : r.doneAt ? 100 : 0;
    return '<div class="cr-row ' + cls + '"><div class="cr-top"><span class="a-mail">' + esc(who(a)) + '</span><span class="cr-st">' + st + '</span><span class="cr-f' + (f1 ? ' hit' : '') + '">' + plural(f1, 'code') + '</span></div><div class="cr-bar"><i style="width:' + pct + '%"></i></div></div>';
  }).join('');
  const running = L.some(x => !x.r.doneAt);
  const head = running ? '<b>Checking for codes…</b> ' + checked + ' of ' + total + ' orders checked · ' + plural(found, 'code') + ' found so far'
    : '<b>Code check finished</b> · ' + plural(checked, 'order') + ' checked · <b>' + plural(found, 'code') + ' found</b>';
  return '<div class="panel code-run"><div class="cr-head"><div>' + head + '</div>' + (running ? '<button type="button" class="small" data-act="stop-codes">Stop</button>' : '') + '</div>' + rows + '</div>';
}
// ---------- Calendar: deliveries, S&S last days to edit, S&S deliveries and delivery codes on one month view ----------
function calEvents() {
  const ev = []; // { date, type, a, dom, text, n }
  const del = {};
  for (const p of S.purchases) {
    if (!p.deliveryDate || p.cancelled || !S.accounts.has(p.accountId)) continue;
    const k = p.deliveryDate + '|' + p.accountId + '|' + p.domain;
    const g = (del[k] ||= { date: p.deliveryDate, a: S.accounts.get(p.accountId), dom: p.domain, n: 0, codes: 0, delivered: 0, ps: [] });
    g.n++; g.ps.push(p); if (p.otp && !p.delivered) g.codes++; if (p.delivered) g.delivered++;
  }
  for (const g of Object.values(del)) ev.push({ date: g.date, type: g.codes ? 'code' : 'delivery', a: g.a, dom: g.dom, n: g.n, ps: g.ps, key: g.date + '|' + g.a.id + '|' + g.dom, text: plural(g.n, 'order') + (() => { const by = {}; for (const p of g.ps) if (p.total != null) by[p.currency || 'GBP'] = (by[p.currency || 'GBP'] || 0) + p.total; const t = Object.entries(by).map(([c, v]) => money(v, c, 2)).join(' + '); return t ? ' · ' + t : ''; })() + (g.codes ? ' · ' + plural(g.codes, 'code') : '') + (g.delivered === g.n ? ' · delivered' : '') });
  for (const a of sortedAccounts()) for (const k of a.domains || []) {
    const e = syncOf(a, k); if (!e) continue;
    if (e.lockDate) ev.push({ date: e.lockDate, type: 'lock', a, dom: k, text: 'Last day to edit S&S' });
    if (e.nextDelivery) ev.push({ date: e.nextDelivery, type: 'sns', a, dom: k, text: 'S&S delivery' });
  }
  return ev;
}
const CAL_TYPES = { lock: ['Last day to edit', 'crit'], code: ['Delivery with code', 'brass'], delivery: ['Delivery', 'ok'], sns: ['S&S delivery', 'info'] };
const CAL_ORDER = ['lock', 'code', 'delivery', 'sns'];
function viewCalendar() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Calendar</h1></div></div>' + emptyAccounts('today');
  const t = today(); const cur = UI.calMonth || new Date(t.getFullYear(), t.getMonth(), 1);
  const y = cur.getFullYear(), m = cur.getMonth(); const first = new Date(y, m, 1); const start = new Date(y, m, 1 - ((first.getDay() + 6) % 7)); // weeks start Monday
  const ev = calEvents(); const by = {}; ev.forEach(e => (by[e.date] ||= []).push(e));
  Object.values(by).forEach(l => l.sort((a, b) => CAL_ORDER.indexOf(a.type) - CAL_ORDER.indexOf(b.type) || who(a.a).localeCompare(who(b.a))));
  const sel = UI.calDay || isoDay(t);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const iso = isoDay(d); const list = by[iso] || [];
    if (i === 35 && d.getMonth() !== m) break; // drop a 6th row that's all next month
    const types = CAL_ORDER.filter(ty => list.some(e => e.type === ty));
    cells += '<button type="button" class="cal-d' + (d.getMonth() !== m ? ' out' : '') + (iso === isoDay(t) ? ' now' : '') + (iso === sel ? ' sel' : '') + '" data-cal="' + iso + '"><span class="cal-n">' + d.getDate() + '</span>' +
      '<span class="cal-pills">' + types.map(ty => { const n = list.filter(e => e.type === ty).length; return '<span class="cal-p ' + CAL_TYPES[ty][1] + '">' + (n > 1 ? n + ' ' : '') + CAL_TYPES[ty][0].replace('Delivery with code', 'Code').replace('Last day to edit', 'Lock').replace('S&S delivery', 'S&S').replace('Delivery', 'Deliv.') + '</span>'; }).join('') + '</span></button>';
  }
  const dayList = by[sel] || []; const sd = parseDay(sel);
  return '<div class="page-head"><div><h1 class="page-title">Calendar</h1><p class="dim" style="margin:6px 0 0">Deliveries, delivery codes and Subscribe &amp; Save dates for every account, on one calendar.</p></div></div>' +
    '<section class="panel cal"><div class="cal-hd"><button type="button" class="small ghost" data-calnav="-1" aria-label="Previous month">‹</button><h2>' + first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</h2><button type="button" class="small ghost" data-calnav="1" aria-label="Next month">›</button><button type="button" class="small" data-calnav="0">Today</button>' +
      '<div class="cal-legend">' + CAL_ORDER.map(ty => '<span class="cal-p ' + CAL_TYPES[ty][1] + '">' + CAL_TYPES[ty][0] + '</span>').join('') + '</div></div>' +
      '<div class="cal-grid">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => '<div class="cal-w">' + w + '</div>').join('') + cells + '</div></section>' +
    '<section class="panel cal-day"><div class="panel-hd"><h2>' + (sd ? sd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '') + '</h2><span class="dim" style="font-size:12.5px">' + (dayList.length ? plural(dayList.length, 'item') : 'Nothing on this day') + '</span></div>' +
      (dayList.length ? '<div class="cal-list">' + dayList.map(e => '<div class="cal-row' + (e.ps ? ' cal-click' : '') + '"' + (e.ps ? ' data-calopen="' + esc(e.key) + '" title="Show what\'s arriving"' : '') + '><span class="cal-p ' + CAL_TYPES[e.type][1] + '">' + CAL_TYPES[e.type][0] + '</span><span class="a-mail">' + esc(who(e.a)) + '</span><span class="otp-dom">' + DOMS[e.dom].name + '</span><span class="dim">' + esc(e.text) + '</span>' +
        (e.type === 'code' ? '<button type="button" class="small ghost" data-view="codes">Codes ›</button>' : e.type === 'delivery' || e.type === 'code' ? '' : e.type === 'lock' ? '<a class="btn small ghost" data-acct="' + esc(e.a.id) + '" href="' + snsUrl(e.dom) + '" target="_blank" rel="noopener">Open S&amp;S ↗</a>' : '') +
        (e.type === 'delivery' ? '<button type="button" class="small ghost" data-act="prep-run" data-id="' + esc(e.a.id) + '">Prep ›</button>' : '') + (e.ps ? '<span class="cal-chev">' + (UI.calOpen === e.key ? '▾' : '▸') + '</span>' : '') + '</div>' + (e.ps && UI.calOpen === e.key ? calItems(e) : '')).join('') + '</div>' : '') + '</section>';
}
const RBO = { data: null, at: 0, busy: false };
function rboLoad(force) { if (RBO.busy || (!force && Date.now() - RBO.at < 10 * 60e3)) return; RBO.busy = true; RBO.at = Date.now(); api('GET', '/api/rebuy/oa').then(r => { RBO.data = r; }).catch(() => { }).finally(() => { RBO.busy = false; render(); }); }
function rbwOA() { // OA re-buys: past leads the Discount profile re-checks at the retailer, plus shop orders you haven't logged as OA buys
  rboLoad(); const d = RBO.data; if (!d) return '<section class="panel"><div class="panel-bd"><p class="dim" style="margin:0">Loading OA re-buys…</p></div></section>';
  const un = d.unlogged || [], L = (d.leads || []).filter(l => !l.paused);
  const nudge = un.length ? '<section class="panel" style="border-color:var(--brass)"><div class="panel-hd"><h2>⚠ Not logged as OA buys yet <span class="dim" style="font-weight:400">(' + un.length + ')</span></h2><span class="dim" style="font-size:12.5px">Shop orders from your mailboxes in the last 14 days with no OA buy logged. Unlogged buys never get a re-buy alert.</span></div><div class="panel-bd">' +
      '<p class="dim" style="margin:0 0 10px;font-size:12.5px">To log one: open the product page in your sourcing Chrome and press <b>Log OA buy</b> in HubAIO. It drops off this list once it\'s logged (matched by order number, or same shop within 2 days).</p>' +
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Shop</th><th>Order</th><th>Placed</th><th class="r">Total</th><th>Mailbox</th><th></th></tr></thead><tbody>' +
      un.map(o => '<tr><td>' + esc(o.retailer) + '</td><td class="num">' + esc(o.ref || '—') + '</td><td>' + fmtDay(String(o.at).slice(0, 10)) + '</td><td class="r num">' + (o.total != null ? money(o.total, o.currency, 2) : '–') + '</td><td class="dim">' + esc(o.mailbox || '') + '</td><td style="white-space:nowrap"><button type="button" class="small" data-oaskip="' + o.id + '" data-logged="1" title="You\'ve logged this buy (or don\'t need it logged): clear it from this list">Logged ✓</button> <button type="button" class="small ghost" data-oaskip="' + o.id + '" title="Business supplies, personal or anything you won\'t resell: hide it from this list">Not an OA buy</button></td></tr>').join('') + '</tbody></table></div></div></section>' : '';
  const list = '<section class="panel"><div class="panel-hd"><h2>OA re-buys <span class="dim" style="font-weight:400">(' + L.length + ')</span></h2><span class="dim" style="font-size:12.5px">Past OA buys the Discount profile re-checks twice a day at the shop, with your codes and cashback re-applied. <a href="#oa" data-view="oa">Manage on OA ›</a></span></div><div class="panel-bd">' +
    (!L.length ? '<p class="dim" style="margin:0">No past leads yet. Every OA buy you log becomes one automatically.</p>' :
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>Re-buy?</th><th>Shop</th><th class="r">Your COG / target</th><th class="r">COG now</th><th>Checked</th><th></th></tr></thead><tbody>' +
      L.map(l => { const hit = l.estCog != null && l.buyCog != null && l.estCog <= l.buyCog + 0.004 && l.buyable === 'yes';
        return '<tr><td><div class="pv-title">' + esc(l.title || l.url) + (l.variant ? ' <span class="dim">· ' + esc(l.variant) + '</span>' : '') + '</div>' + (l.asin ? '<span class="num dim">' + esc(l.asin) + '</span>' : '') + '</td><td>' + rebuyLight(l.buyable, l.estCog, l.buyCog) + '</td><td>' + esc(l.retailer || '') + '</td>' +
          '<td class="r num">' + (l.buyCog != null ? gbp2(l.buyCog) : '–') + (l.unbought ? '<div class="dim" style="font-size:11px">target · not bought</div>' : '') + '</td><td class="r num' + (hit ? ' ok' : '') + '">' + (l.estCog != null ? gbp2(l.estCog) + (hit ? ' ✓' : '') : l.buyable === 'no' ? '<span class="dim">out of stock</span>' : '<span class="dim">not checked yet</span>') + '</td>' +
          '<td>' + (l.checkedAt ? fmtAgo(l.checkedAt) : '–') + '</td><td><a class="btn small ghost" href="' + esc(l.url) + '" target="_blank" rel="noopener">Open shop ↗</a></td></tr>'; }).join('') + '</tbody></table></div>') + '</div></section>';
  return nudge + list;
}
document.addEventListener('click', async e => { const b = e.target.closest('[data-oaskip]'); if (!b) return; b.disabled = true; try { await api('POST', '/api/rebuy/oa/skip', { id: +b.dataset.oaskip }); toast(b.dataset.logged ? 'Marked as logged: cleared from the list' : 'Hidden: not an OA buy'); } catch (err) { toast(err.message); } rboLoad(true); });
// Deal finder: shops' sale pages → Amazon matches → keepers
const DL = { data: null, at: 0, busy: false };
const AE = { data: null, at: 0 };
document.addEventListener('click', async e => {
  const ap = e.target.closest('[data-dlapprove]'), wr = e.target.closest('[data-dlheldwrong]'); if (!ap && !wr) return; const b = ap || wr; b.disabled = true;
  try { if (ap) { await api('POST', '/api/deals/approve', { id: +ap.dataset.dlapprove }); toast('Marked right: sent to Discord if it still meets your rules'); }
    else { await api('POST', '/api/deals/mark', { id: +wr.dataset.dlheldwrong, status: 'wrong' }); toast('Marked wrong: it learns from this'); }
    dlLoad(true); } catch (err) { toast(err.message); b.disabled = false; } });
const ALL = { data: null, at: 0 };
function allLoad(force) { if (!force && Date.now() - ALL.at < 60e3) return; ALL.at = Date.now(); api('GET', '/api/alerts-all').then(r => { ALL.data = r.list; if (UI.view === 'alerts' || UI.view === 'deals') render(); }).catch(() => { }); }
document.addEventListener('click', e => { const b = e.target.closest('[data-ak]'); if (b) { FA().ak = b.dataset.ak; render(); } const o = e.target.closest('[data-oak]'); if (o) { UI.oak = o.dataset.oak; render(); } });
document.addEventListener('change', e => { if (e.target.id === 'oakOpen') { UI.oaopen = e.target.checked; render(); } });
document.addEventListener('change', e => { if (e.target.id === 'akOpen') { FA().aopen = e.target.checked; render(); } });
function aeLoad(force) { if (!force && Date.now() - AE.at < 60e3) return; AE.at = Date.now(); api('GET', '/api/auto-edit').then(r => { AE.data = r; if (UI.view === 'alerts' || UI.view === 'settings') render(); }).catch(() => { }); }
async function aeSet(b) { try { AE.data = await api('POST', '/api/auto-edit', b); render(); } catch (err) { toast(err.message); } }
document.addEventListener('change', e => { const t = e.target;
  if (t.id === 'aePause') { aeSet({ paused: t.checked }); toast(t.checked ? 'Auto-edit paused on every account' : 'Auto-edit back on'); }
  else if (t.dataset && t.dataset.aeacct) { aeSet({ accountId: t.dataset.aeacct, on: t.checked }); toast(t.checked ? 'Auto-edit on for this account' : 'Auto-edit off for this account'); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-aeall]'); if (b) aeSet({ all: b.dataset.aeall === '1' }); });
// collapsible panels: click the heading to fold one away; each remembers its state on this browser
const FOLD = (() => { try { return JSON.parse(localStorage.getItem('hubFold') || '{}'); } catch (e) { return {}; } })();
const fold = (key, html, def = true) => { const open = FOLD[key] ?? def;
  return html.replace(/^<section class="panel"([^>]*)><div class="panel-hd">([\s\S]*?)<\/div><div class="panel-bd">/, (m0, a, hd) => '<section class="panel"' + a + '><details class="dl-wrong" data-fold="' + key + '"' + (open ? ' open' : '') + '><summary class="panel-hd">' + hd + '</summary><div class="panel-bd">').replace(/<\/section>$/, '</details></section>'); };
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.fold; if (!k) return; FOLD[k] = e.target.open; try { localStorage.setItem('hubFold', JSON.stringify(FOLD)); } catch (err) { } }, true);
const VA = { list: null, at: 0 };
function vaLoad(force) { if (S.me && S.me.va) return; if (!force && Date.now() - VA.at < 120e3) return; VA.at = Date.now(); api('GET', '/api/va').then(r => { VA.list = r.list; if (UI.view === 'deals' || UI.view === 'settings') render(); }).catch(() => { }); }
document.addEventListener('click', e => { if (!e.target.closest('#miAmz')) return; const o = MAILD(); o.invAmz = !o.invAmz; render(); });
document.addEventListener('click', async e => { if (!e.target.closest('#rpSave')) return; const b = { days: $('rp_days').value, morning: $('rp_morning').checked, afternoon: $('rp_afternoon').checked, evening: $('rp_evening').checked };
  try { RPS.v = await api('PUT', '/api/replen-settings', b); RPS.at = Date.now(); toast('Replen alerts: ' + RPS.v.days + ' days · ' + (['morning', 'afternoon', 'evening'].filter(k => RPS.v[k]).join(', ') || 'no reminders')); render(); } catch (err) { toast(err.message); } });
document.addEventListener('change', async e => { const t = e.target.closest('[data-varole]'); if (!t) return; try { await api('PATCH', '/api/va', { id: +t.dataset.varole, role: t.value }); toast('Updated: they sign in again to see the change'); vaLoad(true); } catch (err) { toast(err.message); } });
document.addEventListener('click', async e => {
  if (e.target.closest('#vaAdd')) { $('vaErr').textContent = ''; try { const role = $('vaR') ? $('vaR').value : 'monitors'; await api('POST', '/api/va', { username: $('vaU').value.trim(), password: $('vaP').value, role }); toast(role === 'monitors' ? 'VA login added. They sign in at this same address and only see Monitors.' : 'VA login added. They sign in at this same address.'); vaLoad(true); } catch (err) { $('vaErr').textContent = err.message; } return; }
  const vo = e.target.closest('[data-vaoff]'); if (vo) { const off = vo.dataset.off === '1'; try { await api('PATCH', '/api/va', { id: +vo.dataset.vaoff, disabled: off }); toast(off ? 'Switched off: signed out straight away' : 'Switched back on'); vaLoad(true); } catch (err) { toast(err.message); } return; }
  const r = e.target.closest('[data-varm]'); if (r) { if (!confirm('Remove the VA login ' + r.dataset.name + '? They are signed out straight away.')) return; try { await api('DELETE', '/api/va?id=' + r.dataset.varm); toast('VA login removed'); vaLoad(true); } catch (err) { toast(err.message); } }
});
function dlLoad(force) { if (DL.busy || (!force && Date.now() - DL.at < 60e3)) return; DL.busy = true; DL.at = Date.now(); api('GET', '/api/deals').then(r => { DL.data = r; }).catch(e => { DL.err = e.message; }).finally(() => { DL.busy = false; render(); }); }
function viewDeals() {
  dlLoad(); const d = DL.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Deals found</h1><p class="dim" style="margin:6px 0 0">Reduced products from your shops and monitors, matched to Amazon and priced at the Buy Box after fees. Keepers post to Discord as <b>DEAL FOUND</b>.</p></div></div>';
  if (!d) return head + '<p class="dim">' + (DL.err ? esc(DL.err) : 'Loading…') + '</p>';
  const R = d.rules || {}, c = d.counts || {};
  const stats = '<div class="dl-stats">' + [['Products seen', c.seen || 0], ['Opened', c.read || 0], ['Matched to Amazon', c.matched || 0], ['Deals alerted', c.alerted || 0], ['Right / wrong match', (c.correct || 0) + ' / ' + (c.wrong || 0)]].map(([l, v]) => '<div><span>' + l + '</span><b>' + v + '</b></div>').join('') + '</div>';
  const skipLine = (d.skipped || []).length ? '<p class="dim" style="font-size:12.5px;margin:6px 0 0">Skipped this week, not checked: ' + d.skipped.map(([k, n]) => esc(k) + ' ' + n).join(' · ') + '</p>' : '';
  const fld = (id, label, input) => '<div class="dl-f"><label for="' + id + '">' + label + '</label>' + input + '</div>';
  const num = (id, v, step, extra) => '<input id="' + id + '" type="number" step="' + step + '" min="0" value="' + (v ?? '') + '"' + (extra || '') + '>';
  const conn = (id, label, ph, saveId, saveTxt, rest, errId) => '<div class="dl-conn"><label for="' + id + '">' + label + '</label><div class="dl-conn-row"><input id="' + id + '" type="password" autocomplete="off" placeholder="' + ph + '"><div class="dl-btns"><button type="button" id="' + saveId + '">' + saveTxt + '</button>' + (rest || '') + '</div></div>' + (errId ? '<p class="err" id="' + errId + '"></p>' : '') + '</div>';
  const rulesBox = '<section class="panel"><div class="panel-hd"><h2>Rules</h2><label class="dl-live"><input type="checkbox" id="dlLive"' + (R.live ? ' checked' : '') + '> Finding deals</label></div><div class="panel-bd">' +
    '<div class="dl-sub">Alert when</div><div class="dl-grid">' +
      fld('dlP', 'Min profit (£)', num('dlP', R.min_profit ?? 1, '0.5')) + fld('dlR', 'Min ROI (%)', num('dlR', R.min_roi ?? 20, '1')) +
      fld('dlK', 'Max sales rank', num('dlK', R.max_rank, '1000', ' placeholder="Any"')) +
      fld('dlDR', 'Min BSR drops', '<div class="dl-pair">' + num('dlDR', R.min_drops, '1', ' placeholder="Any"') + '<select id="dlDD"><option value="30"' + (R.drops_days !== 90 ? ' selected' : '') + '>30d</option><option value="90"' + (R.drops_days === 90 ? ' selected' : '') + '>90d</option></select></div>') +
      fld('dlHP', 'Big profit: fewer drops OK', '<div class="dl-pair">' + num('dlHP', R.hp_profit ?? 10, '1', ' placeholder="£" aria-label="Profit of at least (£)"') + num('dlHD', R.hp_drops ?? 3, '1', ' aria-label="Drops needed then"') + '</div><span class="dim" style="font-size:12px">Profit of £ at least / drops needed then</span>') +
      fld('dlE', 'Scan shops every (hrs)', num('dlE', R.every_h ?? 6, '1', ' max="48"')) + '</div>' +
    '<div class="dl-sub">Or at a lower ROI, when it sells well with few sellers</div><div class="dl-grid">' +
      fld('dlAR', 'ROI (%)', num('dlAR', R.alt_roi ?? 15, '1')) + fld('dlAS', 'Sales a month (at least)', num('dlAS', R.alt_sales ?? 500, '50')) + fld('dlAL', 'Sellers (at most)', num('dlAL', R.alt_sellers ?? 5, '1')) +
      '<div class="dl-f dl-f-btn"><button type="button" class="primary" id="dlSave">Save rules</button></div></div>' +
    '<label class="dl-live" style="margin:10px 0 0"><input type="checkbox" id="dlVAT"' + (R.vat_reg !== 0 ? ' checked' : '') + '> VAT registered: take the VAT on the sale off, reclaim the VAT on the buy price and on Amazon\'s fees (same as SellerAmp)</label></div></section>';
  const connBox = '<section class="panel"><div class="panel-hd"><h2>Connections</h2></div><div class="panel-bd dl-conns">' +
    conn('dlSA', 'SerpApi key (barcodes)' + (d.argos && d.argos.keySet ? ' <span class="ok">· set</span>' : ''), d.argos && d.argos.keySet ? 'Paste a new key to replace it' : 'From serpapi.com › Your account', 'dlSASave', d.argos && d.argos.keySet ? 'Replace' : 'Save', '') +
    conn('dlBD', 'Bright Data API key (barcode test)' + (d.argos && d.argos.bdSet ? ' <span class="ok">· set</span>' : ''), d.argos && d.argos.bdSet ? 'Paste a new key to replace it' : 'From brightdata.com › Account settings › API key', 'dlBDSave', d.argos && d.argos.bdSet ? 'Replace' : 'Save', '') +
    '<p class="dim" style="font-size:12.5px;margin:0 0 12px"><b>Scheduled Claude check</b> (your Claude plan, no API bill): ' + (R.review_last ? 'last run ' + esc(R.review_last.replace(/^\S+ · /, fmtAgo(R.review_last.split(' · ')[0]) + ' · ')) : 'not run yet') + '. It reads <a href="/review.html" target="_blank" rel="noopener">the review page</a> and sends verdicts back.</p>' +
    conn('dlCK', 'Check channel: held leads to check in Discord' + (R.checkSet ? ' <span class="ok">· set</span>' + (d.check ? ' <span class="dim">· ' + d.check.today + (d.check.daily != null ? ' / ' + d.check.daily : '') + ' posted today · ' + d.check.waiting + ' waiting for your reaction</span>' : '') : ''), R.checkSet ? 'Paste a new one to replace it' : 'Webhook of a channel for checks (e.g. #hub-check)', 'dlCKSave', R.checkSet ? 'Replace' : 'Save', '<input id="dlCKN" type="number" min="0" value="' + ((d.check && d.check.daily) ?? '') + '" placeholder="No limit" title="Most posts a day (blank = no limit)" aria-label="Most posts a day" style="width:80px"> <span class="dim" style="font-size:12px">a day max</span>' + (R.checkSet ? '<button type="button" class="ghost" id="dlCKDel">Stop</button>' : '')) +
    conn('dlSH', 'Shared channel: DEAL FOUND + Keepa leads' + (R.shareSet ? ' <span class="ok">· set</span>' : ''), R.shareSet ? 'Paste a new one to replace it' : 'Webhook of the channel you share (optional)', 'dlSHSave', R.shareSet ? 'Replace' : 'Save', R.shareSet ? '<button type="button" class="ghost" id="dlSHDel">Stop sharing</button>' : '') +
    conn('dlWH', 'Discord webhook for deals (Hub-OA)' + (R.webhookSet ? ' <span class="ok">· set</span>' : ''), R.webhookSet ? 'Paste a new one to replace it' : 'Hub-OA channel webhook (blank = main channel)', 'dlWHSave', R.webhookSet ? 'Replace' : 'Save', (R.webhookSet ? '<button type="button" class="ghost" id="dlWHDel">Use main channel</button>' : '') + '<button type="button" class="ghost" id="dlTest">Send test deal</button>') +
    conn('dlKP', 'Keepa API key' + (R.keepa ? ' <span class="ok">· connected</span>' + (R.keepa_error ? ' <span class="hot">' + esc(R.keepa_error) + '</span>' : (R.keepa_tokens != null ? ' <span class="dim">· ' + R.keepa_tokens + ' tokens left</span>' : '')) : ''), R.keepa ? 'Paste a new key to replace it' : 'Paste your Keepa API key', 'dlKPSave', R.keepa ? 'Replace' : 'Connect', R.keepa ? '<button type="button" class="ghost" id="dlKPDel">Disconnect</button>' : '', 'dlKPErr') +
    conn('dlGH', 'Overnight leads from GitHub' + (R.gh ? ' <span class="ok">· connected to ' + esc(R.gh_repo || '') + '</span>' + (R.gh_error ? ' <span class="hot">' + esc(R.gh_error) + '</span>' : (R.gh_at ? ' <span class="dim">· checked ' + fmtAgo(R.gh_at) + (R.gh_n != null ? ', last batch ' + R.gh_n + ' leads' : '') + '</span>' : '')) + (R.owned_at ? ' <span class="dim">· owned.json · updated ' + fmtAgo(R.owned_at) + ' · ' + (R.owned_n || 0) + ' ASINs</span>' : '') + (R.owned_error ? ' <span class="hot">owned.json: ' + esc(R.owned_error) + '</span>' : '') : ' <span class="dim">(token for your oa-leads repo)</span>'), R.gh ? 'Paste a new token to replace it' : 'Paste the GitHub token', 'dlGHSave', R.gh ? 'Replace' : 'Connect', '<input id="dlGHRepo" class="dl-repo" value="' + esc(R.gh_repo || 'lewitaylor1-dot/oa-leads') + '" aria-label="GitHub repository">' + (R.gh ? '<button type="button" class="ghost" id="dlGHDel">Disconnect</button>' : ''), 'dlGHErr') +
    conn('dlAI', 'Claude API key <span class="dim">(optional, paid per check: off at $0. Held leads are checked by the scheduled Claude run on your plan)</span>' + (R.ai ? ' <span class="ok">· connected</span>' + (d.aiSpend ? ' <span class="dim">· $' + d.aiSpend.usd.toFixed(2) + ' of $' + Number(d.aiSpend.budget).toFixed(2) + ' used today' + ((d.aiSpendBy || []).length ? ': ' + d.aiSpendBy.map(k => ({ pick: 'picking listings', check: 'match checks', second: 'second looks' }[k.kind] || k.kind) + ' $' + Number(k.usd).toFixed(2) + ' (' + k.n + ')').join(', ') : '') + '</span>' : '') + (R.ai_error ? ' <span class="hot">' + esc(R.ai_error) + '</span>' : '') : ''), R.ai ? 'Paste a new key to replace it' : 'Anthropic API key from console.anthropic.com', 'dlAISave', R.ai ? 'Replace' : 'Connect', (R.ai ? '<span class="dim" style="font-size:12px">Daily limit $</span><input id="dlAIB" type="number" min="0" step="0.5" value="' + (R.ai_budget ?? 0) + '" style="width:70px" aria-label="Claude daily limit in dollars"><button type="button" class="ghost" id="dlAIBSave">Set</button><button type="button" class="ghost" id="dlAIDel">Disconnect</button>' : ''), 'dlAIErr') +
    (R.ai ? '<label class="dl-live" style="margin:2px 0 8px"><input type="checkbox" id="dlAIReal"' + (R.ai_real_sales !== 0 ? ' checked' : '') + '> Only pay Claude for leads with confirmed sales (Keepa or the hub\'s own drops, not a rank estimate)</label>' : '') + (R.ai ? '<label class="dl-live" style="margin:2px 0 12px"><input type="checkbox" id="dlAIAuto"' + (R.ai_auto !== 0 ? ' checked' : '') + '> Claude self-reviews every profitable match before it alerts</label>' + (d.selfChk && (d.selfChk.same || d.selfChk.diff || d.selfChk.unsure) ? '<p class="dim" style="margin:-6px 0 12px;font-size:12.5px">Last 7 days: ' + (d.selfChk.same || 0) + ' confirmed · ' + (d.selfChk.diff || 0) + ' rejected as wrong · ' + (d.selfChk.unsure || 0) + ' left for you</p>' : '') : '') +
    '<details class="dl-help"><summary>How the numbers are worked out</summary><ul><li><b>Profit</b> = Buy Box − Amazon fees − shop price. Codes and cashback aren\'t counted.</li><li><b>Keepa</b> adds monthly sales, sellers, 90-day Buy Box, Amazon in-stock % and BSR drops to each profitable match (a few tokens each), and warns when the Buy Box is 15%+ above its 90-day average.</li><li><b>BSR drops</b> ≈ sales: 30 in 30 days is about a sale a day. With a minimum set, items Keepa has no count for aren\'t alerted.</li><li>Without Keepa, monthly sales come from Amazon\'s "bought in past month".</li><li>Shops are scanned during the Discount profile\'s portal runs.</li></ul></details></div></section>';
  const FD = d.finder || {}; const fnum = (id, v, step) => '<input id="' + id + '" type="number" step="' + step + '" min="0" value="' + (v ?? '') + '" placeholder="Any">';
  const finderBox = '<section class="panel"><div class="panel-hd"><h2>Keepa finder</h2><label class="dl-live"><input type="checkbox" id="fdOn"' + (FD.enabled ? ' checked' : '') + '> Run nightly</label></div><div class="panel-bd">' +
    '<p class="dim dl-note">Starts from Amazon: Keepa picks items that already sell, then the Discount profile searches your shops for each one during portal runs. Every pick is saved to GitHub for Claude\'s overnight search, which looks for it across the whole web; the 20 best sellers are also searched in the shops below during portal runs. Anything cheap enough is matched and priced like every other deal, and keepers post to Hub-OA marked <b>Keepa finder</b>. Uses about 3 Keepa tokens per product.</p>' +
    '<div class="dl-sub">Amazon items to look for</div><div class="dl-grid">' +
      fld('fdS', 'Sales a month (at least)', fnum('fdS', FD.min_sales, '50')) + fld('fdL', 'Sellers (at most)', fnum('fdL', FD.max_sellers, '1')) + fld('fdB1', 'Buy Box from (£)', fnum('fdB1', FD.min_bb, '1')) + fld('fdB2', 'Buy Box up to (£)', fnum('fdB2', FD.max_bb, '1')) + fld('fdD', 'BSR drops in 30d (at least)', fnum('fdD', FD.min_drops, '1')) + fld('fdN', 'Products per run', fnum('fdN', FD.per_run ?? 25, '5')) + '</div>' +
    '<div class="dl-sub">Categories</div><div class="dl-chips">' + (FD.allCats || []).map(([id, l]) => '<label class="dl-chip"><input type="checkbox" data-fdcat="' + id + '"' + ((FD.cats || []).includes(id) ? ' checked' : '') + '> ' + esc(l) + '</label>').join('') + '</div>' +
    '<div class="dl-sub">Shops to search</div>' + (FD.shops || []).map(x => '<div class="dl-fshop"><label class="dl-chip"><input type="checkbox" data-fdshop="' + x.id + '"' + (x.enabled ? ' checked' : '') + '> ' + esc(x.name) + '</label><span class="dim">' + esc(x.tpl) + '</span><button type="button" class="small ghost" data-fdrm="' + x.id + '">Remove</button></div>').join('') +
    '<div class="dl-add"><div class="dl-f"><label for="fdSN">Shop</label><input id="fdSN" placeholder="e.g. Savers"></div><div class="dl-f dl-grow"><label for="fdST">Search address, with {q} for the words</label><input id="fdST" placeholder="https://www.shop.co.uk/search?q={q}"></div><div class="dl-f dl-f-btn"><button type="button" id="fdSAdd">Add shop</button></div></div>' +
    '<div class="dl-fbar"><span class="dim">' + (FD.last_at ? 'Last run ' + fmtAgo(FD.last_at) + ' · ' + (FD.last_n || 0) + ' products' : 'Not run yet') + ' · ' + (FD.waiting || 0) + ' shop searches waiting for a portal run' + (FD.last_error ? ' · <span class="hot">' + esc(FD.last_error) + '</span>' : '') + '</span><div class="dl-btns"><button type="button" class="ghost" id="fdRun">Run now</button><button type="button" class="primary" id="fdSave">Save finder</button></div></div><p class="err" id="fdErr"></p></div></section>';
  const deals = d.deals || [];
  const MARK = [['bought', 'Bought'], ['pass', 'Right · not bought'], ['no:slow', 'Not for me · too slow'], ['no:sellers', 'Not for me · too many sellers'], ['no:margin', 'Not for me · margin too thin'], ['no:gated', 'Not for me · gated'], ['no:other', 'Not for me · other'], ['wrong', 'Wrong match']];
  const stat = (l, v, cls) => '<div class="dl-m"><span>' + l + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>';
  const row = x => { const shopHost = (() => { try { return new URL(x.url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
    const cc = x.conf == null ? '' : x.conf >= 85 ? 'tg' : x.conf >= 65 ? 'ta' : 'tr';
    const matchTag = x.conf != null ? '<span class="dl-tag ' + cc + '" title="' + esc(x.conf_why || '') + '">● ' + x.conf + '% · ' + (x.match === 'barcode' ? 'barcode' : 'name') + '</span>' : '<span class="dl-tag ' + (x.match === 'barcode' ? 'tg' : 'ta') + '">' + (x.match === 'barcode' ? 'barcode' : 'name: check it') + '</span>';
    return '<div class="dl-card' + (x.status === 'bought' ? ' is-bought' : '') + '"><div class="dl-top"><div class="dl-name"><div class="pv-title">' + esc(x.title || '') + '</div>' +
      '<div class="dl-meta"><span>' + esc(x.shop_name || (x.shop || shopHost).replace(/ · .*$/, '')) + '</span>' + (x.asin ? '<span class="dl-asin num">' + esc(x.asin) + copyIco(x.asin) + '</span>' : '') + matchTag + (x.status === 'bought' ? '<span class="dl-tag tg">✓ Bought</span>' : '') + '</div>' +
      (x.amz_title ? '<div class="dl-amz">Amazon: ' + esc(String(x.amz_title).slice(0, 110)) + '</div>' : '') + (x.conf_why ? '<div class="dl-amz">' + esc(x.conf_why) + '</div>' : '') + '</div>' +
      '<div class="dl-act"><div class="dl-links"><a href="' + esc(x.url) + '" target="_blank" rel="noopener">Shop</a><a href="https://www.amazon.co.uk/dp/' + x.asin + '" target="_blank" rel="noopener">Amazon</a><a href="' + sasUrl({ asin: x.asin, cog: x.price }) + '" target="_blank" rel="noopener">SAS</a><a href="https://keepa.com/#!product/2-' + x.asin + '" target="_blank" rel="noopener">Keepa</a></div>' +
      '<select data-dlact="' + x.id + '" data-title="' + esc(x.title || '') + '" aria-label="Mark this deal"><option value="">Mark as…</option>' + MARK.filter(([k]) => !(x.status === 'bought' && (k === 'bought' || k === 'pass'))).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></div></div>' +
      '<div class="dl-ms">' + stat('Shop', gbp2(x.price) + (x.was ? '<s class="dim dl-was">' + gbp2(x.was) + '</s>' : '')) + stat('Buy Box', x.bb != null ? gbp2(x.bb) : '–') + stat('Fees', x.fees != null ? gbp2(x.fees) : '–') + stat('Profit', gbp2(x.profit), x.profit >= (R.min_profit ?? 1) ? 'ok' : '') + stat('ROI', x.roi + '%') +
        stat('Rank', x.rank ? x.rank.toLocaleString('en-GB') : '–') + stat('Sales/mo', x.sales ? x.sales.toLocaleString('en-GB') + '+' : '–') + stat('Sellers', x.offers ?? '–') + stat('BSR drops', x.drops30 != null ? x.drops30 + ' / ' + (x.drops90 ?? '–') : '–') + '</div></div>'; };
  const list = '<section class="panel"><div class="panel-hd"><h2>Deals <span class="dim" style="font-weight:400">(' + deals.length + ')</span></h2><span class="dim" style="font-size:12.5px">Sent to Hub-OA, newest first' + (d.below ? ' · ' + d.below + ' more matched below your minimums' : '') + '</span></div><div class="panel-bd">' +
    (!deals.length ? '<p class="dim" style="margin:0">No deals yet' + (d.below ? ': ' + d.below + ' products matched so far, but none made your minimum profit and ROI' : '') + '.</p>' :
      '<p class="dim dl-note">BSR drops show 30 / 90 days. Use <b>Mark as…</b> on each one: it clears the list and teaches the matcher.</p>' + deals.map(row).join('')) + '</div></section>';
  const wr = d.wrong || []; const wrongBox = '<section class="panel"><details class="dl-wrong"' + (DL.wrongOpen ? ' open' : '') + '><summary class="panel-hd"><h2>Wrong matches · what went wrong <span class="dim" style="font-weight:400">(' + wr.length + ')</span></h2><span class="dim" style="font-size:12.5px">' + ((d.lessons || []).length ? 'Learned variant words: ' + d.lessons.slice(0, 20).map(esc).join(', ') : 'Reviewed and learned from the moment you mark one') + '</span></summary><div class="panel-bd">' +
    (!wr.length ? '<p class="dim" style="margin:0">None yet. Press <b>Wrong match</b> on a deal and its review appears here.</p>' : wr.map(x => '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="pv-title">' + esc(x.title || '') + '</div><div class="dim" style="font-size:12px">Amazon: <a href="https://www.amazon.co.uk/dp/' + esc(x.asin || '') + '" target="_blank" rel="noopener">' + esc(String(x.amz_title || x.asin || '').slice(0, 110)) + '</a> · ' + (x.match === 'barcode' ? 'barcode match' : 'name match') + '</div>' +
      (x.reason === 'claude' ? '<span class="dl-tag ta" style="margin-top:4px;display:inline-block">Rejected by Claude\'s self-review</span>' : '') + '<div style="font-size:13px;margin-top:4px"><b>Why it was wrong:</b> ' + esc(x.wrong_why || '') + '</div>' + (x.wrong_ai ? '<div style="font-size:13px;margin-top:2px"><b>Claude:</b> ' + esc(x.wrong_ai) + '</div>' : '') + '<div class="dim" style="font-size:12.5px;margin-top:2px"><b>What changed:</b> ' + esc(x.wrong_fix || '') + '</div><button type="button" class="small ghost" style="margin-top:6px" data-dlunwrong="' + x.id + '">It was right · put it back</button></div>').join('')) + '</div></details></section>';
  const src = '<section class="panel"><div class="panel-hd"><h2>Shops</h2><span class="dim" style="font-size:12.5px">The sale pages it reads</span></div><div class="panel-bd">' +
    (d.sources || []).map(x => '<div class="dl-shop"><label class="dl-shop-on"><input type="checkbox" data-dlsrc="' + x.id + '"' + (x.enabled ? ' checked' : '') + ' aria-label="Scan this shop"></label><div class="dl-shop-name"><b>' + esc(x.name) + '</b><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.url) + '</a></div>' +
      '<div class="dl-shop-st">' + (x.last_at ? fmtAgo(x.last_at) + (x.last_status && x.last_status !== 'ok' ? ' · <span class="hot">' + esc(x.last_status === 'empty' ? 'no products found' : x.last_message || x.last_status) + '</span>' : ' · ' + (x.last_tiles || 0) + ' on page') : '<span class="dim">Next portal run</span>') + '<div class="dim">' + (x.items || 0) + ' products · ' + (x.matched || 0) + ' matched</div></div>' +
      '<div class="dl-btns"><button type="button" class="small ghost" data-dlscan="' + x.id + '">Scan next run</button><button type="button" class="small ghost" data-dlrm="' + x.id + '">Remove</button></div></div>').join('') +
    '<div class="dl-add"><div class="dl-f"><label for="dlN">Name</label><input id="dlN" placeholder="e.g. Argos · Clearance"></div><div class="dl-f dl-grow"><label for="dlU">Sale page address</label><input id="dlU" placeholder="https://…"></div><div class="dl-f dl-f-btn"><button type="button" id="dlAdd">Add shop</button></div></div><p class="err" id="dlErr"></p></div></section>';
  const H = d.hook || {}; const hookUrl = location.origin + '/api/deals/hook/' + (H.key || '');
  const hook = '<section class="panel"><div class="panel-hd"><h2>Or: a webhook address</h2><span class="dim" style="font-size:12.5px">' + (H.received ? plural(H.received, 'drop') + ' received · last ' + fmtAgo(H.lastAt) : 'Nothing received yet') + '</span></div><div class="panel-bd">' +
    '<p style="margin:0 0 8px">For monitors that let you post to any address (not Slashd: it only takes Discord addresses). Every drop sent here gets matched to Amazon and priced, and keepers come back as DEAL FOUND.</p>' +
    '<div class="feed-copy"><code>' + esc(hookUrl) + '</code>' + copyIco(hookUrl) + '</div><p class="dim" style="margin:8px 0 0;font-size:12.5px">It answers like a Discord webhook. Keep the address private: anyone with it can send drops in. Name matches get their barcode checked on the next portal run.</p></div></section>';
  const DC = d.discord || {};
  const disc = '<section class="panel"><div class="panel-hd"><h2>Read your monitor channels on Discord</h2><span class="dim" style="font-size:12.5px">' + (DC.bot ? 'Bot <b>' + esc(DC.bot) + '</b> connected' + (DC.checkedAt ? ' · read ' + fmtAgo(DC.checkedAt) : '') : 'Not connected') + '</span></div><div class="panel-bd">' +
    '<p style="margin:0 0 8px">For Slashd (and any monitor that only posts to Discord): let it post to its channel as normal, and the hub reads that channel once a minute with your own bot. It\'s one small request per channel: nothing runs on the VPS\'s browser.</p>' +
    (!DC.bot ? '<details class="cog-nf" open><summary>Make the bot (5 minutes, once)</summary><ol style="margin:8px 0 0;padding-left:18px;line-height:1.7">' +
      '<li>Go to <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">discord.com/developers/applications</a> › <b>New Application</b>, call it e.g. <i>Hub reader</i>.</li>' +
      '<li><b>Bot</b> tab: turn on <b>Message Content Intent</b>, save, then <b>Reset Token</b> and copy the token.</li>' +
      '<li><b>OAuth2 › URL Generator</b>: tick <b>bot</b>, then permissions <b>View Channels</b> and <b>Read Message History</b>. Open the link it makes and add the bot to your server.</li>' +
      '<li>Paste the token below, then add the Slashd channel (right-click it in Discord › <b>Copy Link</b>).</li></ol></details>' : '') +
    '<div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px"><div class="field" style="margin:0;flex:1 1 300px"><label for="dcTok">Bot token</label><input id="dcTok" type="password" autocomplete="off" placeholder="' + (DC.bot ? 'Saved · paste a new one to replace it' : 'Paste the bot token') + '"></div><button type="button" id="dcTokSave">' + (DC.bot ? 'Replace token' : 'Connect bot') + '</button>' + (DC.bot ? '<button type="button" class="ghost" id="dcTokDel">Disconnect</button>' : '') + '</div>' +
    (DC.bot ? '<div class="tablewrap" style="margin-top:12px"><table class="pv-tbl"><thead><tr><th>Channel</th><th>Last read</th><th class="r">Drops taken</th><th></th></tr></thead><tbody>' + ((DC.channels || []).map(c => '<tr><td><b>' + esc(c.name || c.channel_id) + '</b>' + (c.error ? '<div class="hot" style="font-size:12px">' + esc(c.error) + '</div>' : '') + '</td><td>' + (c.last_at ? fmtAgo(c.last_at) : '–') + '</td><td class="r num">' + (c.taken || 0) + '</td><td><button type="button" class="small ghost" data-dcrm="' + c.channel_id + '">Remove</button></td></tr>').join('') || '<tr><td colspan="4" class="dim">No channels yet</td></tr>') + '</tbody></table></div>' +
      '<div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px"><div class="field" style="margin:0;flex:1 1 300px"><label for="dcCh">Channel link</label><input id="dcCh" placeholder="https://discord.com/channels/…/…"></div><button type="button" id="dcChAdd">Add channel</button></div>' : '') +
    '<p class="err" id="dcErr"></p><p class="dim" style="margin:6px 0 0;font-size:12.5px">The token is stored in your hub only and never shown again. Reading starts from the moment you add a channel: older drops aren\'t fetched.</p></div></section>';
  const HL = d.held || [];
  const heldBox = !HL.length ? '' : fold('held', '<section class="panel" style="border-color:var(--brass)"><div class="panel-hd"><h2>Held back · check these <span class="dim" style="font-weight:400">(' + ((d.heldTotal || HL.length) > HL.length ? d.heldTotal + ', top ' + HL.length + ' by profit shown' : HL.length) + ')</span></h2><span class="dim" style="font-size:12.5px">Profitable on paper, but not clearly the same product, so they were NOT sent. Right sends it to Discord; Wrong teaches the matcher.</span></div><div class="panel-bd">' +
    HL.map(x => '<div class="held-row"><div class="held-main"><div><a href="' + esc(x.url) + '" target="_blank" rel="noopener"><b>' + esc(x.title || '') + '</b> ↗</a> <span class="dim">' + esc(x.shop || '') + ' · ' + money(x.price, 'GBP', 2) + '</span></div>' +
      '<div><a href="https://www.amazon.co.uk/dp/' + esc(x.asin || '') + '" target="_blank" rel="noopener">' + esc(x.amz_title || x.asin || '') + ' ↗</a> <span class="dim">Amazon ' + (x.bb != null ? money(x.bb, 'GBP', 2) : '?') + '</span> <span class="num dl-asin" title="Click to copy" data-copy="' + esc(x.asin || '') + '">' + esc(x.asin || '') + '</span></div>' +
      '<div class="dim" style="font-size:12.5px"><span class="hot-t">' + esc(x.hold) + '</span> · ' + (x.match === 'barcode' ? 'barcode' : 'name') + ' match ' + (x.conf ?? '?') + '%' + (x.profit != null ? ' · profit ' + money(x.profit, 'GBP', 2) + ' · ROI ' + Math.round(x.roi || 0) + '%' : '') + '</div></div>' +
      '<div class="held-act"><button type="button" class="small" data-dlapprove="' + x.id + '">Right · send it</button><button type="button" class="small danger-ghost" data-dlheldwrong="' + x.id + '">Wrong match</button></div></div>').join('') + '</div></section>', true);
  allLoad(); const OAL = ALL.data ? ALL.data.filter(x => x.kind === 'deal' || x.kind === 'oa') : null; const ok2 = (UI.oak || 'all');
  const OAN = { all: 'All', deal: 'Deals', oa: 'OA re-buys' };
  const oaShow = !OAL ? [] : OAL.filter(x => (ok2 === 'all' || x.kind === ok2) && (!UI.oaopen || x.open));
  const oaBox = !OAL || !OAL.length ? '' : fold('oaall', '<section class="panel"><div class="panel-hd"><h2>OA · last 7 days</h2><span class="dim" style="font-size:12.5px">Deals sent to you and OA re-buy alerts, newest first</span></div><div class="panel-bd">' +
    '<div class="cp-chips" style="margin:0 0 10px">' + Object.entries(OAN).map(([k, l]) => { const n = k === 'all' ? OAL.length : OAL.filter(x => x.kind === k).length; return n || k === 'all' ? '<button type="button" class="cp-chip' + (ok2 === k ? ' on' : '') + '" data-oak="' + k + '">' + l + ' (' + n + ')</button>' : ''; }).join('') +
    '<label class="dl-live" style="margin-left:8px"><input type="checkbox" id="oakOpen"' + (UI.oaopen ? ' checked' : '') + '> Open only</label></div>' +
    (oaShow.length ? '<div class="all-list">' + oaShow.slice(0, 120).map(x => '<div class="all-row' + (x.open ? '' : ' done') + '"><span class="cal-p ' + (x.kind === 'oa' ? 'ok' : 'info') + '">' + esc(x.tag) + '</span><div class="all-main"><b>' + esc(String(x.title || '').slice(0, 90)) + '</b><span class="dim">' + esc(x.line || '') + '</span></div><span class="dim all-when">' + (x.at && !isNaN(Date.parse(x.at)) ? fmtAgo(x.at) : '') + '</span>' +
      (x.link ? '<a class="small btn ghost" href="' + esc(x.link) + '" target="_blank" rel="noopener noreferrer">↗</a>' : '') + '<button type="button" class="small ghost" data-view="' + x.go + '">Open</button></div>').join('') + '</div>' : '<p class="dim" style="margin:0">Nothing ' + (UI.oaopen ? 'open ' : '') + 'here in the last 7 days.</p>') + '</div></section>', false);
  const listF = fold('deals', list), finderF = fold('finder', finderBox);
  if (d.va) return head + stats + heldBox + listF + wrongBox; // a VA login: review only
  vaLoad(); const VL = VA.list || [];
  const vaBox = '<section class="panel"><div class="panel-hd"><h2>VA logins</h2><span class="dim" style="font-size:12.5px">A VA signs in at this same address and sees only Deals found: the deals and wrong matches, to mark right or wrong. No settings, keys, accounts, orders or shops.</span></div><div class="panel-bd">' +
    (VL.length ? VL.map(v => '<div class="dl-fshop"><b>' + esc(v.username) + '</b><span class="dim">added ' + fmtAgo(v.created_at) + '</span><button type="button" class="small ghost" data-varm="' + v.id + '" data-name="' + esc(v.username) + '">Remove</button></div>').join('') : '<p class="dim" style="margin:0 0 8px">No VA logins yet.</p>') +
    '<div class="dl-add"><div class="dl-f"><label for="vaU">VA username</label><input id="vaU" autocomplete="off" placeholder="e.g. va-maria"></div><div class="dl-f"><label for="vaP">Password (10+ characters)</label><input id="vaP" type="password" autocomplete="new-password"></div><div class="dl-f dl-f-btn"><button type="button" id="vaAdd">Add VA login</button></div></div><p class="err" id="vaErr"></p></div></section>';
  const sf = d.storefronts; const sfBox = !sf || !(sf.sellers || []).length ? '' : (() => {
    const on = sf.sellers.filter(x => x.enabled), looked = sf.sellers.filter(x => x.lastAt);
    const st = x => !x.enabled ? '<span class="dim">off · ' + esc(x.message || 'no store codes in its SKUs') + '</span>' : x.status === 'ok' ? esc(x.message || 'ok') : x.status === 'too_many' ? '<span class="warn-t">SourceMogul asked to slow down · tries again later</span>' : x.status === 'signed_out' ? '<span class="hot-t">Sign in to SourceMogul in the Discount profile</span>' : x.status ? '<span class="warn-t">' + esc(x.message || x.status) + '</span>' : '<span class="dim">waiting for its first look</span>';
    return '<section class="panel"><details class="dl-wrong"><summary class="panel-hd"><h2>Seller storefronts · SKU leads</h2><span class="dim" style="font-size:12.5px">' + on.length + ' storefronts · ' + looked.length + ' looked up · ' + (sf.items || 0) + ' listings read · ' + (sf.leads || 0) + ' searched at the store</span></summary><div class="panel-bd">' +
      '<p class="dim" style="font-size:12.5px;margin:0 0 10px">Each storefront is looked up on SourceMogul once a day by the Discount profile (a few per run, paced). Their custom SKUs give the store, what they paid and how many: that store is searched for the product and anything that makes your rules comes through as DEAL FOUND. Short store codes are learnt per seller from where the product turns up at their price.</p>' + (sf.disc ? '<p class="dim" style="font-size:12.5px;margin:0 0 10px"><b>Sellers on your best sellers:</b> checked ' + fmtAgo(sf.disc.at) + ' across ' + (sf.disc.winners || 0) + ' of your top ASINs · ' + (sf.disc.added || 0) + ' new storefronts added' + (sf.disc.note ? ' · <span class="warn-t">' + esc(sf.disc.note) + '</span>' : '') + '. Checked again weekly.</p>' : '<p class="dim" style="font-size:12.5px;margin:0 0 10px"><b>Sellers on your best sellers:</b> first check runs within the next 10 minutes.</p>') +
      '<div class="tablewrap"><table><thead><tr><th>Storefront</th><th>Last look</th><th>Listings</th><th>SKUs with a store</th><th>Status</th></tr></thead><tbody>' +
      sf.sellers.map(x => '<tr><td>' + esc(x.name || x.id) + '<div class="dim num" style="font-size:11.5px">' + esc(x.id) + (x.source === 'winners' ? ' · sells ' + (x.onWinners || 1) + ' of your best sellers' : '') + '</div></td><td>' + (x.lastAt ? fmtAgo(x.lastAt) : '–') + '</td><td>' + (x.rows ?? '–') + '</td><td>' + (x.rows ? Math.round(100 * (x.decoded || 0) / x.rows) + '%' : '–') + '</td><td style="font-size:12.5px">' + st(x) + '</td></tr>').join('') + '</tbody></table></div>' +
      ((sf.codes || []).length ? '<p style="margin:12px 0 4px;font-size:13px"><b>Store codes learnt</b></p><p class="dim" style="font-size:12.5px;margin:0">' + sf.codes.map(c => esc(c.code) + ' = ' + esc(c.shop) + ' <span class="dim">(' + esc((sf.sellers.find(x => x.id === c.seller) || {}).name || c.seller) + ', ' + c.hits + ' finds)</span>').join(' · ') + '</p>' : '') +
      '</div></details></section>';
  })();
  const blockBox = '<section class="panel"><div class="panel-hd"><h2>Blocked brands</h2><span class="dim" style="font-size:12.5px">never matched, checked, alerted or posted to Discord</span></div><div class="panel-bd">' +
    '<div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 8px"><input id="bkIn" placeholder="e.g. Generic, Bosch, Dyson (comma separated)" style="flex:1;min-width:220px"><button type="button" id="bkAdd">Block</button></div>' +
    ((d.blocked || []).length ? '<div class="row" style="gap:6px;flex-wrap:wrap">' + d.blocked.map(b => '<span class="chip" style="display:inline-flex;gap:6px;align-items:center;padding:3px 8px;border:1px solid var(--line,#ddd);border-radius:12px;font-size:12.5px">' + esc(b) + ' <button type="button" class="ghost small" data-bkdel="' + esc(b) + '" aria-label="Unblock ' + esc(b) + '" style="padding:0 4px">✕</button></span>').join('') + '</div>' : '<p class="dim" style="font-size:12.5px;margin:0">No brands blocked. A brand is blocked when the shop title starts with it or Amazon lists it as the brand.</p>') +
    ((d.blockSuggest || []).length ? '<div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line,#eee)"><p style="font-size:13px;margin:0 0 6px"><b>Brands you keep passing on</b> <span class="dim">(3+ "not for me" in 30 days, never bought; gated ones don\'t count)</span></p>' + d.blockSuggest.map(x => '<div class="row" style="gap:8px;align-items:center;margin:4px 0;font-size:13px"><span style="min-width:140px">' + esc(x.brand) + ' <span class="dim">· passed ' + x.n + '×</span></span><button type="button" class="small" data-bksug="' + esc(x.brand) + '">Block</button><button type="button" class="ghost small" data-bkok="' + esc(x.brand) + '">Not this one</button></div>').join('') + '</div>' : '') + '</div></section>';
  const tz = d.taste; const tasteBox = !tz ? '' : (() => {
    const cap = v => esc(String(v).charAt(0).toUpperCase() + String(v).slice(1)); const lst = a => (a || []).map(x => cap(x.v) + (x.n ? ' <span class="dim">' + x.b + '/' + x.n + '</span>' : '')).join(' · ') || '<span class="dim">–</span>';
    const sum = tz.ready ? tz.n + ' leads learnt · ' + tz.bought + ' you bought' : 'Not learnt yet';
    return '<section class="panel"><details class="dl-wrong"' + (tz.ready ? '' : ' open') + '><summary class="panel-hd"><h2>Your sourcing taste</h2><span class="dim" style="font-size:12.5px">' + sum + '</span></summary><div class="panel-bd">' +
      '<p class="dim" style="font-size:12.5px;margin:0 0 10px">Learnt from leads you\'ve already judged in your VA\'s sheet (Purchased Y/N, Lead quality, your feedback). Every deal that makes your rules gets a taste score; inflated prices are held for your VA, and every other Keepa finder run searches the brands you buy.</p>' +
      (tz.ready ? '<p style="font-size:13px;margin:0 0 6px"><b>Brands you buy:</b> ' + lst(tz.likes.brands) + '</p><div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 8px"><input id="tzBrands" placeholder="More brands you buy, e.g. Dyson, Lego" style="flex:1;min-width:200px"><button type="button" class="small" id="tzBrandAdd">Add</button></div>' +
        '<p style="font-size:13px;margin:0 0 6px"><b>Held automatically:</b> ' + ((tz.holds || []).map(h => h.k === 'brand' ? cap(h.v) + ' <span class="dim">' + h.b + '/' + h.n + '</span>' : esc(h.v) + ' <span class="dim">' + h.b + '/' + h.n + '</span>').join(' · ') || '<span class="dim">nothing yet</span>') + '</p>' +
        '<p style="font-size:13px;margin:0 0 10px"><b>Your reasons for passing:</b> ' + ((tz.why || []).map(w => esc(w[0]) + ' <span class="dim">' + w[1] + '</span>').join(' · ') || '<span class="dim">–</span>') + '</p>' +
        '<p class="dim" style="font-size:12.5px;margin:0 0 10px">Learnt ' + fmtAgo(tz.builtAt) + (tz.readAt ? ' · VA sheet read ' + fmtAgo(tz.readAt) + ', again weekly' : '') + (tz.error ? ' · <span class="warn-t">' + esc(tz.error) + '</span>' : '') + '</p>' : '') +
      '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><label class="small" style="margin:0">Learn from a CSV <input type="file" id="tzCsv" accept=".csv,text/csv" style="font-size:12px"></label></div>' +
      '<p class="dim" style="font-size:12.5px;margin:10px 0 4px">To keep learning by itself: open the VA sheet › Extensions › Apps Script, paste the sheet script (Sheet setup › Copy script), Deploy › New deployment › Web app (Execute as me, Anyone), then paste the /exec address here.</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><input id="tzUrl" placeholder="' + (tz.url ? 'VA sheet connected · paste a new address to change it' : 'https://script.google.com/macros/s/…/exec') + '" style="flex:1;min-width:220px"><input id="tzTab" value="' + esc(tz.tab || 'Deals To Review') + '" style="width:150px"><button type="button" class="small" id="tzSave">Connect &amp; read now</button></div><div class="err" id="tzErr"></div>' +
      '</div></details></section>';
  })();
  const pc = d.prices; const priceBox = !pc ? '' : (() => {
    const it = pc.items || []; const when = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–';
    const rows = it.map(x => { const L = x.latest; const val = !L ? '<span class="dim">waiting for first check</span>' : L.ok ? '<b>' + esc(L.text) + '</b>' + (L.stock ? ' <span class="dim">· ' + esc(L.stock) + '</span>' : '') : '<span class="warn-t">' + esc(L.text) + '</span>';
      return '<tr><td>' + esc(x.retailer) + '</td><td><a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(String(x.title || x.url).slice(0, 70)) + '</a></td><td>' + val + '</td><td class="dim">' + when(x.lastAt) + '</td></tr>'; }).join('');
    return fold('prices', '<section class="panel"><div class="panel-hd"><h2>Retailer price checks</h2><span class="dim" style="font-size:12.5px">' + esc(pc.allowed.join(' & ')) + ' · one check at a time, every 6 hours · ' + ((pc.today && pc.today.n) || 0) + ' today' + (pc.paused.length ? ' · <span class="warn-t">paused: ' + esc(pc.paused.map(p => p.retailer).join(', ')) + '</span>' : '') + '</span></div><div class="panel-bd">' +
      (it.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Shop</th><th>Product</th><th>Price</th><th>Checked</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="dim" style="margin:0">John Lewis and Powertoolmate deals are checked here automatically: today\'s price, stock and barcode. Argos, Currys, Boots and Superdrug aren\'t checked (they refuse automated requests).</p>') +
      '</div></section>');
  })();
  const ag = d.argos; const argosBox = !ag ? '' : fold('argos', '<section class="panel"><div class="panel-hd"><h2>Barcodes (EAN lookup)</h2><span class="dim" style="font-size:12.5px">price drop → title + photo → only if unsure: the barcode from Google Shopping (SerpApi), then an exact barcode match</span></div><div class="panel-bd">' +
    '<div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;font-size:13px"><label>Route <select id="agRoute"><option value="serpapi_only"' + (ag.route === 'serpapi_only' ? ' selected' : '') + '>Google Shopping (SerpApi)</option><option value="disabled"' + (ag.route === 'disabled' ? ' selected' : '') + '>Off: alert and cache only</option></select></label>' +
    '<label>Monthly SerpApi budget <input id="agBudget" type="number" min="0" value="' + ag.budget + '" style="width:90px"></label><button type="button" class="small" id="agSave">Save</button></div>' +
    '<p style="font-size:13px;margin:10px 0 0">SerpApi this month: <b>' + ag.used + ' / ' + ag.budget + '</b>' + (ag.keySet ? '' : ' · <span class="warn-t">no key yet (Connections)</span>') + ' · cached barcodes: <b>' + ag.cache + '</b></p>' +
    '<p class="dim" style="font-size:12.5px;margin:6px 0 0">Where barcodes came from this week: ' + (ag.sources.length ? ag.sources.map(([k, n]) => esc({ alert: 'alert', page: 'shop page', cache: 'cache', serpapi: 'Google Shopping', hubaio: 'your browser (HubAIO)', 'serpapi-title': 'title only → REVIEW', brightdata: 'Bright Data', spapi: 'keyword only → REVIEW' }[k] || k) + ' ' + n).join(' · ') : 'none yet') + '</p>' + (() => { const T = ag.bdTest; if (!ag.bdSet) return '<p class="dim" style="font-size:12.5px;margin:10px 0 0">Bright Data test: add the key in Connections first.</p>';
      const btn = '<button type="button" class="small" id="agBDTest"' + (T && T.running ? ' disabled' : '') + '>' + (T && T.running ? 'Testing… ' + T.done + ' / ' + T.total : T ? 'Run the test again' : 'Run barcode test (20 drops)') + '</button>';
      if (!T) return '<div style="margin-top:12px;font-size:13px">' + btn + ' <span class="dim">Takes the last 20 drops the hub was unsure of and asks Bright Data for their Google Shopping page, to see how often it lists a barcode. Uses about 40 of your 5,000 free records.</span></div>';
      const rows = (T.items || []).map(x => '<tr><td>' + esc(x.title) + '</td><td>' + (x.gtin ? '<b>' + esc(x.gtin) + '</b>' : x.error ? '<span class="warn-t">' + esc(x.error) + '</span>' : x.page ? '<span class="dim">page, no barcode</span>' : '<span class="dim">no clear listing</span>') + '</td><td>' + (x.asin ? '<a href="https://www.amazon.co.uk/dp/' + esc(x.asin) + '" target="_blank" rel="noopener noreferrer">' + esc(x.asin) + '</a>' : '') + '</td></tr>').join('');
      return '<div style="margin-top:12px;font-size:13px">' + btn + ' <b>Bright Data test:</b> ' + T.found + ' of ' + T.done + ' had a barcode · ' + T.matched + ' matched an Amazon listing · ' + T.records + ' records used' + (T.error ? ' · <span class="warn-t">' + esc(T.error) + '</span>' : '') + '</div>' +
        (rows ? '<div class="table-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Drop</th><th>Barcode</th><th>Amazon</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : ''); })() + '</div></section>');
  return head + stats + skipLine + heldBox + argosBox + listF + oaBox + rulesBox + blockBox + finderF + tasteBox + sfBox + connBox + disc + hook + src + wrongBox + vaBox;
}
document.addEventListener('click', async e => {
  const err = () => $('dcErr'); let t;
  if (e.target.closest('#dcTokSave')) { err().textContent = ''; const v = $('dcTok').value.trim(); if (!v) { err().textContent = 'Paste the bot token first'; return; } try { await api('POST', '/api/deals/discord', { token: v }); toast('Bot connected'); } catch (x) { err().textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dcTokDel')) { if (!confirm('Disconnect the bot? The hub stops reading your channels.')) return; await api('POST', '/api/deals/discord', { token: '' }); dlLoad(true); return; }
  if (e.target.closest('#dcChAdd')) { err().textContent = ''; try { await api('POST', '/api/deals/discord', { channel: $('dcCh').value.trim() }); toast('Channel added: new drops are read within a minute'); } catch (x) { err().textContent = x.message; } dlLoad(true); return; }
  if ((t = e.target.closest('[data-dcrm]'))) { await api('POST', '/api/deals/discord', { removeChannel: t.dataset.dcrm }); dlLoad(true); return; }
});
document.addEventListener('click', async e => {
  let t;
  if ((t = e.target.closest('[data-dlmark]'))) { const st = t.dataset.dlmark;
    if (st === 'no') { DL.why = +t.dataset.id; render(); return; } // one tap for the reason, then it's hidden
    try { const r = await api('POST', '/api/deals/mark', { id: +t.dataset.id, status: st }); toast(st === 'bought' ? 'Marked bought. Log it with HubAIO\'s Log OA buy so it becomes a past lead' : st === 'pass' ? 'Cleared · counted as a right match' : 'Wrong: ' + (r.review || 'reviewed') + ' · see Wrong matches below'); if (st === 'wrong') setTimeout(() => dlLoad(true), 8000); } catch (x) { toast(x.message); } dlLoad(true); return; }
  if (e.target.closest('#fdSave') || e.target.closest('#fdRun')) { const run = !!e.target.closest('#fdRun'); $('fdErr').textContent = '';
    try { const r = await api('POST', '/api/deals/finder', { enabled: $('fdOn').checked, minSales: $('fdS').value, maxSellers: $('fdL').value, minBb: $('fdB1').value, maxBb: $('fdB2').value, minDrops: $('fdD').value, perRun: $('fdN').value, cats: [...document.querySelectorAll('[data-fdcat]:checked')].map(x => x.dataset.fdcat), runNow: run });
      toast(run ? 'Keepa found ' + (r.made || 0) + ' products · their shop searches run with the next portal runs' : 'Finder saved'); } catch (x) { $('fdErr').textContent = x.message; } dlLoad(true); return; }
  if ((t = e.target.closest('[data-fdrm]'))) { await api('POST', '/api/deals/finder', { shop: { id: +t.dataset.fdrm, remove: true } }); dlLoad(true); return; }
  if (e.target.closest('#fdSAdd')) { $('fdErr').textContent = ''; try { await api('POST', '/api/deals/finder', { shop: { name: $('fdSN').value.trim(), tpl: $('fdST').value.trim() } }); toast('Shop added to the finder'); } catch (x) { $('fdErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlGHSave')) { $('dlGHErr').textContent = ''; const v = $('dlGH').value.trim(); if (!v) { $('dlGHErr').textContent = 'Paste the token first'; return; } try { await api('POST', '/api/deals/github', { repo: $('dlGHRepo').value.trim(), token: v }); toast('GitHub connected: overnight leads are collected every 30 minutes'); } catch (x) { $('dlGHErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlGHDel')) { if (!confirm('Stop collecting overnight leads from GitHub?')) return; await api('POST', '/api/deals/github', { token: '' }); dlLoad(true); return; }
  if (e.target.closest('#dlAISave')) { $('dlAIErr').textContent = ''; const v = $('dlAI').value.trim(); if (!v) { $('dlAIErr').textContent = 'Paste the key first'; return; } try { await api('POST', '/api/deals/ai', { key: v }); toast('Claude connected: wrong matches get a written review'); } catch (x) { $('dlAIErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#tzBrandAdd')) { const v = $('tzBrands').value.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); if (!v.length) return; await api('POST', '/api/deals/taste', { brands: v }); toast('Added: ' + v.join(', ')); dlLoad(true); return; }
  if (e.target.closest('#tzSave')) { $('tzErr').textContent = ''; const u = $('tzUrl').value.trim(); if (!u) { $('tzErr').textContent = 'Paste the web app address first'; return; } try { const r = await api('POST', '/api/deals/taste', { url: u, tab: $('tzTab').value.trim() }); toast('Read ' + (r.leads || 0) + ' leads from the VA sheet · ' + (r.bought || 0) + ' bought'); } catch (x) { $('tzErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlAIDel')) { if (!confirm('Disconnect Claude reviews?')) return; await api('POST', '/api/deals/ai', { key: '' }); dlLoad(true); return; }
  if ((t = e.target.closest('[data-dlwhy]'))) { const why = t.dataset.dlwhy; const brand = why === 'gated' ? ((t.dataset.title || '').split(/\s+/)[0] || '') : null; DL.why = null;
    try { await api('POST', '/api/deals/mark', { id: +t.dataset.id, status: 'no', reason: why, skipWord: brand && brand.length > 2 ? brand : null }); toast('Hidden' + (brand && brand.length > 2 ? ' · "' + brand + '" skipped from now on (gated)' : '')); } catch (x) { toast(x.message); } dlLoad(true); return; }
  if (e.target.closest('#dlWHSave')) { $('dlKPErr').textContent = ''; try { await api('POST', '/api/deals/webhook', { url: $('dlWH').value.trim() }); toast('DEAL FOUND alerts now go to that channel'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlTest')) { const b = e.target.closest('#dlTest'); b.disabled = true; try { await api('POST', '/api/deals/test'); toast('Test deal sent: check ' + (DL.data && DL.data.rules && DL.data.rules.webhookSet ? 'your Hub-OA channel' : 'your main Discord channel')); } catch (x) { $('dlKPErr').textContent = x.message; } b.disabled = false; return; }
  if (e.target.closest('#dlSASave')) { $('dlKPErr').textContent = ''; const v = $('dlSA').value.trim(); if (!v) return; try { await api('POST', '/api/deals/argos', { key: v }); $('dlSA').value = ''; toast('SerpApi key saved'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlBDSave')) { $('dlKPErr').textContent = ''; const v = $('dlBD').value.trim(); if (!v) return; try { await api('POST', '/api/deals/argos', { bdKey: v }); $('dlBD').value = ''; toast('Bright Data key saved · run the test under Barcodes'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#agBDTest')) { const b = e.target.closest('#agBDTest'); b.disabled = true; try { await api('POST', '/api/deals/bdtest'); toast('Barcode test started · takes a few minutes'); const tick = setInterval(async () => { await dlLoad(true); const T = DL.data && DL.data.argos && DL.data.argos.bdTest; if (!T || !T.running) clearInterval(tick); }, 15000); } catch (x) { toast(x.message); b.disabled = false; } dlLoad(true); return; }
  if (e.target.closest('#agSave')) { try { await api('POST', '/api/deals/argos', { route: $('agRoute').value, budget: +$('agBudget').value }); toast('Argos settings saved'); } catch (x) { toast(x.message); } dlLoad(true); return; }
  if (e.target.closest('#bkAdd')) { const v = $('bkIn').value.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); if (!v.length) return; const r = await api('POST', '/api/deals/block', { add: v }); toast('Blocked: ' + v.join(', ') + (r.hidden ? ' · ' + r.hidden + ' waiting lead' + (r.hidden === 1 ? '' : 's') + ' hidden' : '')); dlLoad(true); return; }
  if ((t = e.target.closest('[data-bksug]'))) { const r = await api('POST', '/api/deals/block', { add: [t.dataset.bksug] }); toast('Blocked ' + t.dataset.bksug + (r.hidden ? ' · ' + r.hidden + ' waiting hidden' : '')); dlLoad(true); return; }
  if ((t = e.target.closest('[data-bkok]'))) { await api('POST', '/api/deals/block', { keep: [t.dataset.bkok] }); toast('Won\'t suggest ' + t.dataset.bkok + ' again'); dlLoad(true); return; }
  if ((t = e.target.closest('[data-bkdel]'))) { await api('POST', '/api/deals/block', { remove: [t.dataset.bkdel] }); toast('Unblocked ' + t.dataset.bkdel); dlLoad(true); return; }
  if (e.target.closest('#dlAIBSave')) { $('dlAIErr').textContent = ''; try { await api('PUT', '/api/deals/rules', { aiBudget: $('dlAIB').value }); toast('Claude daily limit saved'); } catch (x) { $('dlAIErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlCKSave')) { $('dlKPErr').textContent = ''; const u = $('dlCK').value.trim(); try { await api('POST', '/api/deals/check', { ...(u ? { url: u } : {}), daily: $('dlCKN').value.trim() }); $('dlCK').value = ''; toast(u ? 'Held leads will be posted there to check' : 'Saved'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlCKDel')) { await api('POST', '/api/deals/check', { url: '' }); toast('Stopped posting checks'); dlLoad(true); return; }
  if (e.target.closest('#dlSHSave')) { $('dlKPErr').textContent = ''; try { await api('POST', '/api/deals/share', { url: $('dlSH').value.trim() }); toast('Sharing DEAL FOUND and Keepa leads to that channel'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlSHDel')) { await api('POST', '/api/deals/share', { url: '' }); toast('Stopped sharing'); dlLoad(true); return; }
  if (e.target.closest('#dlWHDel')) { await api('POST', '/api/deals/webhook', { url: '' }); toast('DEAL FOUND alerts go to your main channel'); dlLoad(true); return; }
  if (e.target.closest('#dlKPSave')) { $('dlKPErr').textContent = ''; const v = $('dlKP').value.trim(); if (!v) { $('dlKPErr').textContent = 'Paste the key first'; return; } try { const r = await api('POST', '/api/deals/keepa', { key: v }); toast('Keepa connected · ' + r.tokens + ' tokens left'); } catch (x) { $('dlKPErr').textContent = x.message; } dlLoad(true); return; }
  if (e.target.closest('#dlKPDel')) { if (!confirm('Disconnect Keepa?')) return; await api('POST', '/api/deals/keepa', { key: '' }); dlLoad(true); return; }
  if (e.target.closest('#dlSave')) { try { await api('PUT', '/api/deals/rules', { live: $('dlLive').checked, minProfit: $('dlP').value, hpProfit: $('dlHP').value, hpDrops: $('dlHD').value, minRoi: $('dlR').value, altRoi: $('dlAR').value, altSales: $('dlAS').value, altSellers: $('dlAL').value, maxRank: $('dlK').value, minDrops: $('dlDR').value, dropsDays: $('dlDD').value, everyH: $('dlE').value, vatReg: $('dlVAT') ? $('dlVAT').checked : true }); toast('Saved'); } catch (x) { toast(x.message); } dlLoad(true); return; }
  if ((t = e.target.closest('[data-dlscan]'))) { await api('POST', '/api/deals/source', { id: +t.dataset.dlscan, scanNow: true }); toast('It\'ll be read on the next portal run'); dlLoad(true); return; }
  if ((t = e.target.closest('[data-dlrm]'))) { if (!confirm('Remove this shop page?')) return; await api('POST', '/api/deals/source', { id: +t.dataset.dlrm, remove: true }); dlLoad(true); return; }
  if (e.target.closest('#dlAdd')) { $('dlErr').textContent = ''; try { await api('POST', '/api/deals/source', { name: $('dlN').value.trim(), url: $('dlU').value.trim() }); toast('Shop added: read on the next portal run'); } catch (x) { $('dlErr').textContent = x.message; } dlLoad(true); return; }
});
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('dl-wrong')) DL.wrongOpen = e.target.open; }, true);
document.addEventListener('click', async e => { const b = e.target.closest('[data-dlunwrong]'); if (!b) return; b.disabled = true; try { await api('POST', '/api/deals/unwrong', { id: +b.dataset.dlunwrong }); toast('Put back on the list. That pairing is allowed again.'); dlLoad(true); } catch (err) { toast(err.message); b.disabled = false; } });
document.addEventListener('change', async e => { if (e.target.id !== 'tzCsv' || !e.target.files[0]) return; const f = e.target.files[0]; try { const r = await api('POST', '/api/deals/taste', { csv: await f.text(), name: f.name }); toast('Learnt from ' + r.leads + ' leads · ' + r.bought + ' you bought'); } catch (x) { toast(x.message); } dlLoad(true); });
document.addEventListener('change', async e => { const t = e.target.closest('#dlAIReal'); if (!t) return; try { await api('POST', '/api/deals/ai-real-sales', { on: t.checked }); toast(t.checked ? 'Claude only checks leads with confirmed sales' : 'Claude also checks leads with estimated sales'); } catch (err) { toast(err.message); t.checked = !t.checked; } });
document.addEventListener('change', async e => { const t = e.target.closest('#dlAIAuto'); if (!t) return; try { await api('POST', '/api/deals/ai-auto', { on: t.checked }); toast(t.checked ? 'Self-review on' : 'Self-review off'); } catch (err) { toast(err.message); } });
document.addEventListener('change', async e => { const a = e.target.closest('[data-dlact]'); if (a) { const v = a.value; if (!v) return; const [st, why] = v.split(':'); const brand = why === 'gated' ? ((a.dataset.title || '').split(/\s+/)[0] || '') : null;
    try { const r = await api('POST', '/api/deals/mark', { id: +a.dataset.dlact, status: st, reason: why || null, skipWord: brand && brand.length > 2 ? brand : null });
      toast(st === 'bought' ? 'Marked bought. Log it with HubAIO\'s Log OA buy so it becomes a past lead' : st === 'pass' ? 'Cleared · counted as a right match' : st === 'no' ? 'Hidden' + (brand && brand.length > 2 ? ' · "' + brand + '" skipped from now on (gated)' : '') : 'Wrong: ' + (r.review || 'reviewed') + ' · see Wrong matches'); if (st === 'wrong') setTimeout(() => dlLoad(true), 8000); } catch (x) { toast(x.message); } dlLoad(true); return; }
  const fs = e.target.closest('[data-fdshop]'); if (fs) { await api('POST', '/api/deals/finder', { shop: { id: +fs.dataset.fdshop, enabled: fs.checked } }); return; }
  const t = e.target.closest('[data-dlsrc]'); if (!t) return; await api('POST', '/api/deals/source', { id: +t.dataset.dlsrc, enabled: t.checked }); dlLoad(true); });
function viewRebuy() { // one-off buys to catch when Amazon is back at your price
  rbwLoad(); const rl = RBW.list || [];
  const list = '<section class="panel"><div class="panel-hd"><h2>★ Re-buy watch' + (rl.length ? ' <span class="dim" style="font-weight:400">(' + rl.length + ')</span>' : '') + '</h2><span class="dim" style="font-size:12.5px">One-off buys you\'ve ticked. BUY AGAIN when Amazon is back at your price or lower, however long it takes.</span></div><div class="panel-bd">' +
    (!rl.length ? '<p class="dim" style="margin:0">Nothing yet. Add an ASIN above, or tap <b>☆ Re-buy watch</b> on an item in Calendar deliveries or the Prep run.</p>' :
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>Store</th><th class="r">Your price</th><th class="r">Amazon now</th><th>Added</th><th></th></tr></thead><tbody>' + rl.map(x => { const c = x.domain === 'uk' ? 'GBP' : 'EUR'; const hit = x.now_price != null && x.target != null && x.now_price <= x.target + 0.004;
        return '<tr><td><div class="pv-title">' + esc(x.title || x.asin) + '</div><a class="num dim" href="https://www.amazon.' + ({ uk: 'co.uk' }[x.domain] || x.domain) + '/dp/' + x.asin + '" target="_blank" rel="noopener">' + x.asin + '</a></td><td>.' + ({ uk: 'co.uk' }[x.domain] || x.domain) + '</td>' +
          '<td class="r"><input type="number" step="0.01" min="0" class="rbw-t" data-rbwset="' + x.id + '" value="' + (x.target != null ? x.target.toFixed(2) : '') + '" style="width:90px;text-align:right" title="Alert when Amazon is at this price or lower"></td>' +
          '<td class="r num' + (hit ? ' ok' : '') + '">' + (x.now_price != null ? money(x.now_price, c, 2) + (hit ? ' ✓' : '') : '<span class="dim">not read yet</span>') + '</td><td>' + fmtDay(String(x.added_at).slice(0, 10)) + '</td>' +
          '<td><a class="btn small ghost" href="' + sasUrl({ asin: x.asin, cog: c === 'GBP' ? x.target : null }) + '" target="_blank" rel="noopener">SAS ↗</a> <button type="button" class="small ghost" data-rbwdel="' + x.id + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>') + '</div></section>';
  const add = '<section class="panel"><div class="panel-bd"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">' +
    '<div class="field" style="margin:0"><label for="rbA">ASIN</label><input id="rbA" placeholder="B0…" maxlength="10" style="width:140px;text-transform:uppercase"></div>' +
    '<div class="field" style="margin:0"><label for="rbD">Store</label><select id="rbD"><option value="uk">.co.uk</option><option value="de">.de</option><option value="fr">.fr</option><option value="it">.it</option><option value="es">.es</option></select></div>' +
    '<div class="field" style="margin:0"><label for="rbP">Your price</label><input id="rbP" type="number" step="0.01" min="0" placeholder="0.00" style="width:110px"></div>' +
    '<div class="field" style="margin:0;flex:1 1 220px"><label for="rbT">Name (optional)</label><input id="rbT" placeholder="What it is"></div>' +
    '<button type="button" class="primary" id="rbAdd">Add to watch</button></div><p class="err" id="rbErr" style="margin:6px 0 0"></p></div></section>';
  return '<div class="page-head"><div><h1 class="page-title">Re-buy watcher</h1><p class="dim" style="margin:6px 0 0">One-off buys worth buying again. The Discount profile keeps checking them, and you get <b>BUY AGAIN · BACK AT YOUR PRICE</b> (or <b>CHEAPER THAN YOU PAID</b>) on Discord when Amazon sells them there again, however long it takes.</p></div></div>' + add + list.replace('★ Re-buy watch', '★ Amazon re-buys') + rbwOA();
}
document.addEventListener('click', async e => { if (!e.target.closest('#rbAdd')) return; const err = $('rbErr'); err.textContent = '';
  const asin = $('rbA').value.trim().toUpperCase(); if (!/^[A-Z0-9]{10}$/.test(asin)) { err.textContent = 'That doesn\'t look like an ASIN (10 letters and numbers).'; return; }
  if (!(+$('rbP').value > 0)) { err.textContent = 'Add the price you\'d be happy to buy at again: that\'s what it watches for.'; return; }
  try { await api('POST', '/api/rebuy', { asin, domain: $('rbD').value, target: $('rbP').value || null, title: $('rbT').value.trim() || null }); toast(asin + ' added to your Re-buy watcher'); rbwLoad(true); } catch (x) { err.textContent = x.message; } });
// Re-buy watch: one-off buys you tick ★ to be told when Amazon is back at your price
const RBW = { list: null, loading: false };
function rbwLoad(force) { if (RBW.loading || (RBW.list && !force)) return; RBW.loading = true; api('GET', '/api/rebuy').then(r => { RBW.list = r.list || []; }).catch(() => { RBW.list = RBW.list || []; }).finally(() => { RBW.loading = false; render(); }); }
const rbwFind = (asin, dom) => (RBW.list || []).find(x => x.asin === asin && x.domain === (dom || 'uk'));
function rbwBtn(o) { rbwLoad(); const on = rbwFind(o.asin, o.domain);
  return '<button type="button" class="small ' + (on ? 'rbw-on' : 'ghost') + '" data-rbw="' + esc(JSON.stringify(o)) + '" title="' + (on ? 'On your Re-buy watch (alerts when Amazon is back at ' + (on.target != null ? money(on.target, o.domain && o.domain !== 'uk' ? 'EUR' : 'GBP', 2) : 'your price') + '). Click to remove.' : 'Re-buy watch: tell me when Amazon is back at this price, however long it takes') + '">' + (on ? '★ Watching' : '☆ Re-buy watch') + '</button>'; }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-rbw]'); if (!b) return; e.stopPropagation(); let o = {}; try { o = JSON.parse(b.dataset.rbw); } catch (err) { return; } b.disabled = true;
  const on = rbwFind(o.asin, o.domain);
  try { if (on) { await api('DELETE', '/api/rebuy?id=' + on.id); toast('Removed from Re-buy watch'); } else { await api('POST', '/api/rebuy', o); toast('On your Re-buy watch: you\'ll get BUY AGAIN when Amazon is back at ' + (o.target != null ? money(o.target, o.domain && o.domain !== 'uk' ? 'EUR' : 'GBP', 2) : 'your price')); } } catch (err) { toast(err.message); }
  rbwLoad(true);
}, true);
// what's arriving in one delivery: title, ASIN and whether it's in your Amazon inventory yet
const LISTED = { map: {}, asked: new Set(), connected: null };
function calItems(e) {
  const rows = []; for (const p of e.ps) { const v = itemValues(p, { money: 'order', dateFormat: 'iso' }); const ccy = p.currency || 'GBP'; (p.items || []).forEach((i, n) => rows.push({ p, i, ccy, cog: v[n] && v[n].cog !== '' ? +v[n].cog : null })); } // COG per unit: the order's real total shared across its items, in the order's own currency (€ for EU orders)
  const want = [...new Set(rows.map(r => r.i.asin).filter(a => a && !LISTED.asked.has(a)))];
  if (want.length) { want.forEach(a => LISTED.asked.add(a)); api('GET', '/api/listed?asins=' + want.join(',')).then(r => { Object.assign(LISTED.map, r.listed || {}); LISTED.connected = r.connected; render(); }).catch(() => {}); }
  const tag = a => { if (!a) return '<span class="dim">no ASIN</span>'; if (!LISTED.asked.has(a) || LISTED.connected === null) return '<span class="dim">checking…</span>';
    const L = LISTED.map[a]; if (!L) return LISTED.connected ? '<button type="button" class="cal-inv no cal-add" data-caladd="' + esc(a) + '" title="Opens Listings › Needs adding with this item ticked, ready to price and create">Not in inventory · Add ＋</button>' : '<span class="dim">Connect the Seller API to see</span>';
    return '<span class="cal-inv ' + (L.active ? 'yes' : 'part') + '" title="SKU ' + esc(L.sku) + (L.status ? ' · ' + esc(L.status) : '') + '">' + (L.active ? 'In inventory' : 'In inventory · ' + esc(L.status || 'inactive')) + '</span>'; };
  if (!rows.length) return '<div class="cal-items dim">No item details for ' + (e.ps.length === 1 ? 'this order' : 'these orders') + ' yet.</div>';
  return '<div class="cal-items">' + rows.map(({ p, i, cog, ccy }) => '<div class="cal-it"><div class="cal-it-t" title="' + esc(i.title || '') + '">' + esc(i.title || 'Order ' + (p.orderId || '')) + '</div>' +
    '<span class="num cal-asin" data-copy="' + esc(i.asin || '') + '" title="Click to copy">' + esc(i.asin || '—') + '</span><span class="dim">×' + (+i.qty || 1) + '</span>' +
    '<span class="num cal-cog" title="COG per unit (order total after promos, shared across its items)">' + (cog != null ? 'COG ' + money(cog, ccy, 2) : '<span class="dim">COG —</span>') + '</span>' +
    (i.asin ? '<a class="btn small ghost" href="' + sasUrl({ asin: i.asin, cog: ccy === 'GBP' ? cog : null }) + '" target="_blank" rel="noopener" title="Opens SellerAmp with this ASIN' + (cog != null && ccy === 'GBP' ? ' and its COG (' + cog.toFixed(2) + ') filled in' : ccy !== 'GBP' ? ' (COG left blank: this order is in ' + ccy + ', convert it first)' : '') + '">SAS ↗</a>' : '') + tag(i.asin) + (i.asin ? rbwBtn({ asin: i.asin, domain: p.domain, target: i.unitPrice ?? cog, title: i.title || '', accountId: p.accountId, bought: p.orderDate || null }) : '') + (p.delivered ? '<span class="dim">delivered</span>' : '') + '</div>').join('') + '</div>';
}
document.addEventListener('click', e => {
  const ad = e.target.closest('[data-caladd]'); if (ad) { // jump to Listings › Needs adding with this item ticked and in view
    const asin = ad.dataset.caladd; const L0 = LST(); L0.mkt = 'uk'; L0.q = ''; L0.pick.add(asin); go('listings');
    let tries = 0; const find = () => { const box = document.querySelector('[data-sppick="' + asin + '"]'); if (box) { const r = box.closest('.spi') || box; r.scrollIntoView({ behavior: 'smooth', block: 'center' }); r.classList.add('flash'); setTimeout(() => r.classList.remove('flash'), 2600); return; }
      if (++tries < 40) setTimeout(find, 250); else toast(asin + ' isn\'t in Needs adding: it may be marked "Don\'t list" or still waiting for the order to sync'); };
    setTimeout(find, 300); return;
  }
  const o = e.target.closest('[data-calopen]'); if (o && !e.target.closest('button, a, [data-copy]')) { UI.calOpen = UI.calOpen === o.dataset.calopen ? null : o.dataset.calopen; render(); return; }
  const d = e.target.closest('[data-cal]'); if (d) { UI.calDay = d.dataset.cal; render(); return; }
  const n = e.target.closest('[data-calnav]'); if (!n) return;
  const t = today(); const cur = UI.calMonth || new Date(t.getFullYear(), t.getMonth(), 1); const step = +n.dataset.calnav;
  UI.calMonth = step === 0 ? new Date(t.getFullYear(), t.getMonth(), 1) : new Date(cur.getFullYear(), cur.getMonth() + step, 1);
  if (step === 0) UI.calDay = isoDay(t);
  render();
});

// ---------- pages for the next stages: what each will do ----------
function soonPage(title, intro, items, stage) {
  return '<div class="page-head"><div><h1 class="page-title">' + title + '</h1><p class="dim" style="margin:6px 0 0;max-width:680px">' + intro + '</p></div></div>' +
    '<section class="panel soon"><div class="soon-tag">Coming in stage ' + stage + '</div><ul>' + items.map(i => '<li>' + i + '</li>').join('') + '</ul></section>';
}
const soonOA = () => soonPage('OA', 'Retail buys and past leads. Every buy is logged with its URL and how the COG was achieved, then watched for the next profitable re-buy.',
  ['<b>OA button</b> in HubAIO: capture URL, title and price; add ASIN, quantity and the discount used', '<b>Past leads</b> re-checked automatically for price and stock', '<b>Re-buy alerts</b> with your best code applied: profit and ROI against your minimums (£1, 20%)', '<b>Code library</b> per retailer and a <b>Test code</b> button: Miele, SharkNinja, Currys and Argos first'], 3);
const soonSelling = () => soonPage('Selling', 'One review table for everything you\'ve ordered: what each item cost, whether it meets your minimums, how much you already hold, and keep or cancel across every account.',
  ['One row per ASIN across accounts: orders, quantity, total, <b>COG</b>, <b>SAS link</b> with COG filled in', '<b>Stock held</b> in FBA next to each item', '<b>Cancel</b> on all accounts at once, after you confirm', 'Lock dates shown so nothing slips past its last day to edit'], 4);
const soonListings = () => soonPage('Listings', 'Your live inventory and what still needs listing, pulled from Amazon every day, with bulk upload straight from the hub.',
  ['Daily <b>FBA inventory</b> and <b>active listings</b> from Amazon (Selling Partner API)', '<b>Needs adding</b>: bought but not yet listed', '<b>Bulk upload</b> new items to Amazon in one click'], 5);

// ---------- Prep run: pick accounts + deliveries, optionally sync them first, send them to the Prep tab ----------
const PR = () => { const p = (UI.prep ||= { accts: new Set(), doms: new Set(), when: 'tt', sns: true, synced: null, stack: true }); p.dates ||= new Set(); if (p.stack == null) p.stack = true; return p; };
// Amazon's own wording: "Arriving today", "Arriving tomorrow", "Arriving Friday", "Arriving 3 November"
function arrivingText(d) {
  const n = daysTo(d); const dt = parseDay(d); if (n == null || !dt) return '';
  if (n < 0) return 'Was due ' + dt.getDate() + ' ' + dt.toLocaleDateString('en-GB', { month: 'long' });
  if (n === 0) return 'Arriving today'; if (n === 1) return 'Arriving tomorrow';
  if (n < 7) return 'Arriving ' + dt.toLocaleDateString('en-GB', { weekday: 'long' });
  return 'Arriving ' + dt.getDate() + ' ' + dt.toLocaleDateString('en-GB', { month: 'long' });
}
// "Friday", "fri", "22nd", "22", "22/11", "22 Nov", "22 November", "tomorrow", "2026-11-22" -> the next matching day
function parseWhen(txt) {
  const t = String(txt || '').trim().toLowerCase().replace(/[,.]/g, ' ').replace(/\s+/g, ' '); if (!t) return null;
  const base = today(); const iso = d => isoDay(d); const add = n => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
  if (/^(today|tod)$/.test(t)) return iso(base); if (/^(tomorrow|tom|tmrw)$/.test(t)) return iso(add(1));
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t); if (m) return t;
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const wd = WD.findIndex(w => t.replace(/^(this|next) /, '').length >= 3 && w.startsWith(t.replace(/^(this|next) /, '')));
  if (wd >= 0) { let n = (wd - base.getDay() + 7) % 7; if (/^next /.test(t) && n < 7) n += n === 0 ? 7 : 0; return iso(add(n)); }
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  m = /^(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:of\s*)?([a-z]{3,})|\s*[\/-]\s*(\d{1,2}))?(?:\s*[\/-]?\s*(\d{2,4}))?$/.exec(t) || (() => { const x = /^([a-z]{3,})\s+(\d{1,2})(?:st|nd|rd|th)?$/.exec(t); return x ? [x[0], x[2], x[1]] : null; })();
  if (!m) return null;
  const day = +m[1]; let mon = null;
  if (m[2]) { const k = MON.findIndex(x => m[2].startsWith(x)); if (k < 0) return null; mon = k; } else if (m[3]) mon = +m[3] - 1;
  if (day < 1 || day > 31) return null;
  let y = m[4] ? (+m[4] < 100 ? 2000 + +m[4] : +m[4]) : base.getFullYear();
  let d;
  if (mon == null) { d = new Date(base.getFullYear(), base.getMonth(), day); if (d < base) d = new Date(base.getFullYear(), base.getMonth() + 1, day); } // "22nd": the next 22nd
  else { d = new Date(y, mon, day); if (!m[4] && d < base) d = new Date(y + 1, mon, day); }
  return d.getDate() === day ? iso(d) : null;
}
const PREP_WHEN = [['today', 'Arriving today (and late)'], ['tt', 'Arriving today or tomorrow'], ['3', 'Arriving in the next 3 days'], ['all', 'Everything not sent yet']];
function prepOrders() {
  const pk = PR();
  const pool = pk.resend ? S.purchases.filter(p => !p.cancelled && S.accounts.has(p.accountId) && (p.status === 'todo' || p.status === 'added')) : todoAll(); // send again: include orders already sent
  return pool.filter(p => (!pk.accts.size || pk.accts.has(p.accountId)) && (!pk.doms.size || pk.doms.has(p.domain)) && (pk.sns || !isSns(p)) && (() => {
    if (pk.when === 'all') return true;
    if (!p.deliveryDate) return false; const n = daysTo(p.deliveryDate);
    if (pk.when === 'dates') return pk.dates.has(p.deliveryDate);
    return pk.when === 'today' ? n <= 0 : pk.when === 'tt' ? n <= 1 : n <= 3;
  })()).sort((x, y) => (x.deliveryDate || '9').localeCompare(y.deliveryDate || '9'));
}
function prepBody() {
  const pk = PR(); const accts = sortedAccounts(); const list = prepOrders();
  const chip = (kind, id, label, on) => '<button type="button" class="cp-chip' + (on ? ' on' : '') + '" data-pr="' + kind + '" data-id="' + esc(id) + '" aria-pressed="' + on + '">' + label + '</button>';
  const doms = Object.keys(DOMS).filter(k => accts.some(a => (!pk.accts.size || pk.accts.has(a.id)) && (a.domains || []).includes(k)));
  const L = layoutOf(); const vals = list.flatMap(p => itemValues(p, L)); const combined = pk.stack ? combineValues(vals) : vals; const rows = combined.length;
  const stacks = combined.filter(v => v._stack > 1);
  const notReady = list.filter(p => !(p.items || []).length || (p.items || []).some(i => i.unitPrice == null) || !(p.card && p.card.last4));
  const byAcct = {}; list.forEach(p => (byAcct[p.accountId] ||= []).push(p));
  // live sync state for the chosen accounts
  const scope = accts.filter(a => (!pk.accts.size || pk.accts.has(a.id)));
  const syncing = pk.synced ? scope.map(a => ({ a, r: (S.requests || {})[a.id] })).filter(x => x.r && x.r.createdAt >= pk.synced) : [];
  const waiting = syncing.filter(x => !x.r.doneAt);
  return '' +
    (() => { // orders whose delivery date is long gone and were never sent: let them be cleared in one go
      const old = todoAll().filter(p => p.deliveryDate && daysTo(p.deliveryDate) < -3 && (!pk.accts.size || pk.accts.has(p.accountId)) && (pk.sns || !isSns(p)));
      if (!old.length) return ''; const ids = old.map(p => p.id).join(',');
      return '<div class="banner prep-old" style="margin:0 0 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center"><span style="flex:1 1 280px"><b>' + plural(old.length, 'order') + ' due over 3 days ago</b> never went to the sheet (oldest ' + fmtDay(old.map(p => p.deliveryDate).sort()[0]) + '). Already prepped them, or don\'t need them?</span>' +
        '<button type="button" class="small" data-act="mark-added" data-ids="' + ids + '">Mark as done</button><button type="button" class="small ghost" data-act="ignore-ids" data-ids="' + ids + '">Skip them</button></div>';
    })() +
    '<div class="cp-lab">Accounts</div><div class="cp-chips">' + chip('acct-all', '', 'All accounts', !pk.accts.size) + accts.map(a => chip('acct', a.id, esc(who(a)), pk.accts.has(a.id))).join('') + '</div>' +
    '<div class="cp-lab">Stores</div><div class="cp-chips">' + chip('dom-all', '', 'All stores', !pk.doms.size) + doms.map(k => chip('dom', k, DOMS[k].name, pk.doms.has(k))).join('') + '</div>' +
    '<div class="cp-lab">Which orders</div><div class="cp-chips">' + PREP_WHEN.map(([k, l]) => chip('when', k, l, pk.when === k)).join('') + '</div>' +
    '<div class="cp-lab">Or type when it\'s arriving</div><div class="pr-when"><input id="prDate" placeholder="e.g. Friday, 22nd, 22/11, 22 November" value="' + esc(pk.dateText || '') + '" autocomplete="off">' +
      (pk.dateText ? (parseWhen(pk.dateText) ? '<span class="pr-hit">' + arrivingText(parseWhen(pk.dateText)) + ' · ' + plural((pk.resend ? S.purchases.filter(p => !p.cancelled && (p.status === 'todo' || p.status === 'added')) : todoAll()).filter(p => p.deliveryDate === parseWhen(pk.dateText) && (!pk.accts.size || pk.accts.has(p.accountId)) && (!pk.doms.size || pk.doms.has(p.domain)) && (pk.sns || !isSns(p))).length, 'order') + '</span>' : '<span class="err" style="margin:0">Try "Friday", "22nd" or "22/11"</span>') : '') + '</div>' +
    (() => { // upcoming Subscribe & Save deliveries (from each store's S&S page), even before Amazon has placed the orders
      const up = {}; for (const a of sortedAccounts()) { if (pk.accts.size && !pk.accts.has(a.id)) continue; for (const k of a.domains || []) { if (pk.doms.size && !pk.doms.has(k)) continue; const e = syncOf(a, k); if (e && e.nextDelivery && daysTo(e.nextDelivery) >= 0) (up[e.nextDelivery] ||= []).push(who(a) + ' ' + DOMS[k].name); } }
      const ds = Object.keys(up).sort(); if (!ds.length) return '';
      return '<div class="cp-lab">Subscribe &amp; Save deliveries coming up</div><div class="cp-chips">' + ds.map(d => chip('date', d, 'S&amp;S · ' + arrivingText(d) + ' <b class="num">' + up[d].length + '</b>', pk.when === 'dates' && pk.dates.has(d)).replace('<button ', '<button title="' + esc(up[d].join(', ')) + '" ')).join('') + '</div>';
    })() +
    (() => { // or pick the delivery date(s): every date an unsent order is due, with how many
      const inScope = (pk.resend ? S.purchases.filter(p => !p.cancelled && S.accounts.has(p.accountId) && (p.status === 'todo' || p.status === 'added')) : todoAll()).filter(p => p.deliveryDate && (!pk.accts.size || pk.accts.has(p.accountId)) && (!pk.doms.size || pk.doms.has(p.domain)) && (pk.sns || !isSns(p)));
      const cnt = {}; inScope.forEach(p => cnt[p.deliveryDate] = (cnt[p.deliveryDate] || 0) + 1);
      const ds = Object.keys(cnt).sort(); if (!ds.length) return '';
      return '<div class="cp-lab">Or pick when it\'s arriving</div><div class="cp-chips">' + ds.map(d => { const n = daysTo(d); return chip('date', d, arrivingText(d) + ' <b class="num">' + cnt[d] + '</b>', pk.when === 'dates' && pk.dates.has(d)); }).join('') + '</div>';
    })() +
    '<label class="check" style="margin:2px 0 4px"><input type="checkbox" id="prSns"' + (pk.sns ? ' checked' : '') + '> <span>Include Subscribe &amp; Save orders</span></label>' +
    '<label class="check" style="margin:0 0 4px"><input type="checkbox" id="prResend"' + (pk.resend ? ' checked' : '') + '> <span><b>Send again</b> <span class="dim">(include orders already sent to the sheet; delete their old rows in Prep first)</span></span></label>' +
    '<label class="check" style="margin:0 0 10px"><input type="checkbox" id="prStack"' + (pk.stack ? ' checked' : '') + '> <span><b>Combine the same item across accounts</b><br><span class="dim">One row per ASIN: quantities and totals added up, COG = total ÷ quantity, accounts listed by short name (Graver, Things…)</span></span></label>' +
    '<div class="prep-sync"><div><b>1. Sync first</b> <span class="dim">(recommended, so today\'s orders and prices are in)</span></div>' +
      (syncing.length ? '<div class="prep-st">' + syncing.map(({ a, r }) => '<div><span class="a-mail">' + esc(who(a)) + '</span> <span class="' + (r.doneAt ? 'ok-t' : 'dim') + '">' + (r.doneAt ? (/^failed|stopped/i.test(r.result || '') ? 'problem: ' + esc(r.result) : 'synced ✓') : r.pickedAt ? 'syncing…' : 'waiting for its profile…') + '</span></div>').join('') + '</div>' : '') +
      '<button type="button" class="small" id="prSync"' + (scope.length ? '' : ' disabled') + '>' + (waiting.length ? 'Syncing ' + waiting.length + ' of ' + syncing.length + '…' : 'Sync ' + plural(scope.length, 'account') + ' now') + '</button></div>' +
    '<div class="prep-sum"><b>2. Send to Prep</b> · ' + (list.length ? plural(list.length, 'order') + ' · ' + plural(rows, 'row') + (stacks.length ? ' (' + plural(stacks.length, 'item') + ' combined)' : '') : 'no orders match') + '</div>' +
    (stacks.length ? '<div class="prep-list prep-stack">' + stacks.map(v => '<div><span class="num">' + esc(v.asin) + '</span> <b>×' + v.qty + '</b> · ' + esc(String(v.title || '').slice(0, 48)) + ' <span class="dim">· ' + esc(v.account) + (v.lineTotal !== '' ? ' · ' + money(+v.lineTotal, v.currency, 2) + ' · COG ' + money(+v.cog, v.currency, 2) : '') + '</span></div>').join('') + '</div>' : '') +
    (!list.length && pk.when === 'dates' ? '<p class="hint">No orders for that day yet. Subscribe &amp; Save orders appear once Amazon places them, around the last day to edit. Press <b>Sync</b> above on or after that day and they\'ll show here.</p>' : '') +
    (list.length ? '<div class="prep-list">' + Object.entries(byAcct).map(([id, ps]) => { const a = S.accounts.get(id); return '<div class="prep-a"><span class="a-mail">' + esc(who(a)) + '</span> <span class="dim">' + plural(ps.length, 'order') + ' · ' + [...new Set(ps.map(p => DOMS[p.domain].name))].join(' ') + (ps.some(p => p.deliveryDate) ? ' · ' + [...new Set(ps.filter(p => p.deliveryDate).sort((x, y) => x.deliveryDate.localeCompare(y.deliveryDate)).map(p => arrivingText(p.deliveryDate)))].slice(0, 3).join(', ') : '') + '</span></div>'; }).join('') + '</div>' : '') +
    (notReady.length ? '<p class="hint" style="color:var(--warn,#d29922)">' + plural(notReady.length, 'order') + ' still missing a price or card. Sync first, or send anyway and fill those in on the sheet.</p>' : '') +
    (!S.sheet.url ? '<p class="err">Your sheet isn\'t connected yet: menu › Sheet setup.</p>' : L.preset !== 'percy' ? '<p class="hint">Tip: your sheet layout isn\'t the Prep Extractor layout (A–R). Choose it in menu › Sheet setup if this goes to your Prep tab.</p>' : '') +
    (pk.resend ? '<p class="hint" style="color:var(--warn,#d29922)">Send again is on: these rows go to the sheet even if they were sent before. Delete the old rows in your Prep tab first so nothing is doubled.</p>' : '<p class="hint">Orders already sent are never sent twice.</p>') + '<p class="err" id="prErr"></p>';
}
let prepT = null;
function openPrepRun(acctId) { // buttons elsewhere jump to the Prep run page, with that account picked
  const pk = PR(); if (acctId) { pk.accts = new Set([acctId]); pk.doms.clear(); }
  go('prepsheet');
}
function viewPrep() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Prep run</h1></div></div>' + emptyAccounts('today');
  return '<div class="page-head"><div><h1 class="page-title">Send to Prep tab</h1><p class="dim" style="margin:6px 0 0;max-width:660px">The old way, for your sheet\'s own prep run. Your daily prep admin: pick the accounts and when the deliveries are arriving, sync them, then send them to your Prep tab in one go.</p></div></div>' +
    '<section class="panel prep-page"><div id="prepRun">' + prepBody() + '</div><div class="prep-foot"><button type="button" class="primary" id="prSend">Send to Prep</button></div></section>';
}
function paintPrep() {
  const box = $('prepRun'); if (!box) { clearInterval(prepT); prepT = null; return; }
  box.innerHTML = prepSkuNote() + prepBody(); const n = prepOrders().length;
  const send = $('prSend'); if (send) { send.disabled = !n || !S.sheet.url; send.textContent = n ? 'Send ' + plural(n, 'order') + ' to Prep' : 'Send to Prep'; send.onclick = prepSend; }
  $('prSns').onchange = e => { PR().sns = e.target.checked; paintPrep(); };
  $('prStack').onchange = e => { PR().stack = e.target.checked; paintPrep(); };
  $('prResend').onchange = e => { PR().resend = e.target.checked; paintPrep(); };
  const inp = $('prDate');
  inp.oninput = () => { const pk = PR(); pk.dateText = inp.value; const d = parseWhen(inp.value); if (d) { pk.when = 'dates'; pk.dates = new Set([d]); } else if (!inp.value.trim() && pk.when === 'dates') { pk.dates.clear(); pk.when = 'tt'; }
    const pos = inp.selectionStart; paintPrep(); const n = $('prDate'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  $('prSync').onclick = async () => {
    const pk = PR(); const scope = sortedAccounts().filter(a => !pk.accts.size || pk.accts.has(a.id));
    try {
      pk.synced = new Date(Date.now() - 2000).toISOString();
      await api('POST', '/api/sync-request', { accountIds: scope.map(a => a.id), ...(pk.doms.size ? { domains: [...pk.doms] } : {}) });
      await load(); paintPrep(); clearInterval(prepT);
      prepT = setInterval(async () => { if (!$('prepRun')) { clearInterval(prepT); prepT = null; return; } await load(); paintPrep(); const s = sortedAccounts().filter(a => !pk.accts.size || pk.accts.has(a.id)).map(a => (S.requests || {})[a.id]).filter(r => r && r.createdAt >= pk.synced); if (s.length && s.every(r => r.doneAt)) { clearInterval(prepT); prepT = null; toast('Sync finished. Check the list and press Send to Prep.'); } }, 5000);
    } catch (e) { $('prErr').textContent = e.message; }
  };
}
// before sending: items in this run that aren't listed yet, so their SKU in the sheet is the one Listings will create
function prepSkuNote() {
  const L = layoutOf(); if (!L.map || !L.map.sku || !S.skus || !Object.keys(S.skus).length) return '';
  const asins = new Set(); for (const p of prepOrders()) for (const i of p.items || []) if (i.asin) asins.add(i.asin);
  const notListed = [...asins].filter(a => !(S.skus[a] && S.skus[a].listed));
  if (!notListed.length) return '<p class="dim" style="margin:0 0 10px;font-size:12.5px">✓ Every item in this run is listed: the SKU column gets your live SKUs.</p>';
  return '<div class="banner" style="margin:0 0 12px">' + plural(notListed.length, 'item') + ' in this run ' + (notListed.length === 1 ? 'isn\'t' : 'aren\'t') + ' listed yet. The sheet gets the SKU Listings will create for ' + (notListed.length === 1 ? 'it' : 'them') + ', so create the offers with that SKU (or list first, then send). <button type="button" class="small" data-view="listings">Open Listings</button></div>';
}
async function prepSend() {
  const b = $('prSend'); const sel = prepOrders().reverse(); const L = layoutOf(); if (!sel.length) return;
  const groupsK = S.sheet.tabSns ? [['oneoff', sel.filter(p => !isSns(p))], ['sns', sel.filter(isSns)]] : [['oneoff', sel]];
  b.disabled = true; b.textContent = 'Sending…'; const msgs = [];
  try {
    for (const [kind, ps] of groupsK) {
      if (!ps.length) continue; const vals = ps.flatMap(p => itemValues(p, L)); const rows = valuesToRows(PR().stack ? combineValues(vals) : vals, L);
      const again = PR().resend ? '|again' + Date.now().toString(36) : '';
      const r = await api('POST', '/api/sheet/send', { kind, ids: ps.map(p => p.id), rows: rows.map(x => [...x]), keys: rows.map(x => x._key + again), cols: Object.values(L.map), keyCol: L.map.asin || L.map.orderId || Object.values(L.map)[0] });
      msgs.push(plural(r.added, 'row') + ' to "' + (kind === 'sns' ? S.sheet.tabSns : S.sheet.tab) + '"' + (r.skipped ? ' (' + r.skipped + ' already there)' : ''));
    }
    if (PR().resend) PR().resend = false; // back off after one go
    toast('Prep run sent: ' + msgs.join(' · ')); await load(); paintPrep();
  } catch (e) { $('prErr').textContent = e.message; b.disabled = false; b.textContent = 'Send to Prep'; if (msgs.length) load(); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pr]'); if (!b) return;
  const pk = PR(); const k = b.dataset.pr, id = b.dataset.id;
  if (k === 'acct-all') pk.accts.clear(); else if (k === 'dom-all') pk.doms.clear(); else if (k === 'when') { pk.when = id; pk.dates.clear(); pk.dateText = ''; }
  else if (k === 'date') { pk.dateText = ''; if (pk.when !== 'dates') { pk.when = 'dates'; pk.dates.clear(); } if (pk.dates.has(id)) pk.dates.delete(id); else pk.dates.add(id); if (!pk.dates.size) pk.when = 'tt'; }
  else { const set = k === 'acct' ? pk.accts : pk.doms; if (set.has(id)) set.delete(id); else set.add(id); }
  paintPrep();
});
// Amazon links open in the account's own browser profile: its HubAIO picks the request up (every 30 s), or the
// Multilogin runner starts the profile first. Ctrl+click opens the link here instead.
async function openInProfile(acctId, href, signinDom) {
  const a = S.accounts.get(acctId); const name = a ? who(a) : 'that account';
  try {
    if (signinDom) api('POST', '/api/sync-request', { accountId: acctId, domains: [signinDom] }).then(() => fastRefresh()).catch(() => {});
    const r = await api('POST', '/api/open-in-profile', { accountId: acctId, url: href, signin: !!signinDom });
    const here = () => window.open(href, '_blank', 'noopener');
    toast('Opening in ' + name + '\'s browser profile…', 'Open here instead', here);
    let said = ''; const say = (k, msg, withHere) => { if (said === k) return; said = k; withHere ? toast(msg, 'Open here instead', here) : toast(msg); };
    for (let i = 0; i < 60; i++) { // up to about 4 minutes
      await new Promise(res => setTimeout(res, 4000));
      const st = await api('GET', '/api/open-in-profile?id=' + r.id);
      if (st.missing) return;
      if (st.done) {
        if (/^failed/.test(st.result || '')) return say('fail', 'Couldn\'t open it: ' + st.result.replace(/^failed:\s*/, ''), true);
        return say('done', st.viaRunner ? 'Opened: ' + name + '\'s Multilogin profile was started' + (st.runnerHost ? ' on ' + st.runnerHost : '') + ' and the page is open in it.'
          : 'Opened in ' + name + '\'s profile, which was already open. Can\'t see it? That profile is open on your other computer (PC or VPS): look there, or close it there and click again.');
      }
      if (st.runnerState === 'starting' || st.runnerState === 'started') say('start', 'Starting ' + name + '\'s Multilogin profile' + (st.runnerHost ? ' on ' + st.runnerHost : '') + '… the page opens once HubAIO in it checks in.');
      if (i === 11 && !st.picked && !st.runnerState) { // ~45 s and nothing has taken it
        say('none', !st.linked ? name + '\'s profile isn\'t open and this account isn\'t linked to a Multilogin profile (Accounts > Multilogin profile), so nothing can start it. Open the profile yourself and it opens straight away.'
          : !st.runnerOnline ? name + '\'s profile isn\'t open and no Multilogin runner has checked in recently. Start the runner (or open the profile yourself) and it opens straight away.'
          : 'Still waiting for ' + name + '\'s profile. The runner may be busy starting another profile.', true);
      }
    }
    say('slow', 'Gave up waiting for ' + name + '\'s profile after 4 minutes. Check the runner window for an error.', true);
  } catch (e) { toast(e.message); }
}
function autoNote() {
  const a = S.settings.otpAuto || {}; if (a.on === false || !(a.times || []).length) return ' <span class="dim">Automatic checks are off (Settings).</span>';
  const hm = new Date().toTimeString().slice(0, 5); const next = a.times.find(t => t > hm);
  return ' <span class="dim">Also runs by itself at ' + a.times.join(', ') + (next ? ' · next at <b>' + next + '</b>' : ' · next tomorrow at ' + a.times[0]) + '.</span>';
}
function codePicker() { // any mix of accounts and stores; nothing ticked = all
  const pk = CP(); const accts = sortedAccounts();
  const allDoms = Object.keys(DOMS).filter(k => accts.some(a => (!pk.accts.size || pk.accts.has(a.id)) && (a.domains || []).includes(k)));
  const { scope, stores } = cpScope(); const running = codeRun().some(x => !x.r.doneAt);
  const chip = (kind, id, label, on) => '<button type="button" class="cp-chip' + (on ? ' on' : '') + '" data-cp="' + kind + '" data-id="' + esc(id) + '" aria-pressed="' + on + '">' + label + '</button>';
  return '<div class="panel code-pick">' +
    '<div class="cp-lab">Accounts</div><div class="cp-chips">' + chip('acct-all', '', 'All accounts', !pk.accts.size) + accts.map(a => chip('acct', a.id, esc(who(a)), pk.accts.has(a.id))).join('') + '</div>' +
    '<div class="cp-lab">Stores</div><div class="cp-chips">' + chip('dom-all', '', 'All stores', !pk.doms.size) + allDoms.map(k => chip('dom', k, DOMS[k].name, pk.doms.has(k))).join('') + '</div>' +
    '<div class="cp-row"><div class="faint cp-note">Opens every order arriving <b>today or tomorrow</b> in ' + plural(stores, 'store') + ' across ' + plural(scope.length, 'account') + ' and reads the code from inside each order.' + ((S.settings.otpMin || 0) > 0 ? ' Orders from ' + money(S.settings.otpMin, 'GBP') + ' are checked first, then the rest.' : '') + autoNote() + '</div>' +
    '<button type="button" class="primary" data-act="check-codes"' + (scope.length ? '' : ' disabled') + '>' + (running ? 'Start again' : 'Start code check') + '</button></div></div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-cp]'); if (!b) return;
  const pk = CP(); const k = b.dataset.cp, id = b.dataset.id;
  if (k === 'acct-all') pk.accts.clear(); else if (k === 'dom-all') pk.doms.clear();
  else { const set = k === 'acct' ? pk.accts : pk.doms; if (set.has(id)) set.delete(id); else set.add(id); }
  render();
});
function viewCodes() {
  if (!liveT && codeRun().some(x => !x.r.doneAt)) setTimeout(liveCodes, 0); // keep the live feed going when you come back to this page
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Delivery codes</h1></div></div>' + emptyAccounts('today');
  const pk = CP(); const fn = (pk.accts.size || pk.doms.size) ? p => (!pk.accts.size || pk.accts.has(p.accountId)) && (!pk.doms.size || pk.doms.has(p.domain)) : null;
  const list = activeOtps(fn);
  const head = '<div class="page-head"><div><h1 class="page-title">Delivery codes</h1><p class="dim" style="margin:6px 0 0;max-width:660px">One-time delivery codes (OTP) from every account and store in one place. HubAIO opens every order arriving today or tomorrow and reads the code from inside the order, on every run. Tap a code to copy it; press <b>Delivered</b> to hide it once the parcel is in.</p></div><div class="row"><button type="button" class="codes-switch' + (S.settings.codesOff ? '' : ' on') + '" data-codes-switch aria-pressed="' + !S.settings.codesOff + '"><span class="dot"></span>Delivery codes ' + (S.settings.codesOff ? 'off' : 'on') + '</button></div></div>' + (S.settings.codesOff ? '<div class="banner warn" style="margin-bottom:14px"><b>Delivery codes are off.</b> HubAIO won\'t open orders to look for codes, and no automatic checks run. Turn them back on with the switch above.</div>' : '') + (S.settings.codesOff ? '' : codePicker() + codeCheck());
  if (!list.length) return head + '<div class="panel"><div class="empty"><strong>No delivery codes right now' + (fn ? ' for this selection' : '') + '</strong><span>When an order needs a code to hand to the driver, it appears here with the account, store and item. Codes drop off once the order is delivered. Expecting one? Pick the account and store above and press <b>Start code check</b>.</span></div></div>';
  const by = {}; list.forEach(p => { const n = p.deliveryDate ? daysTo(p.deliveryDate) : null; const k = n == null ? 'Arriving soon' : n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'Later'; (by[k] = by[k] || []).push(p); });
  return head + otpPanel(true, fn).replace('<div class="otp-list">' + list.map(otpRow).join(''), '<div class="otp-list">' + ['Today', 'Tomorrow', 'Later', 'Arriving soon'].filter(k => by[k]).map(k => '<div class="otp-group">' + k + ' · ' + by[k].length + '</div>' + by[k].map(otpRow).join('')).join(''));
}
function kindSummary(one, sns) { return [one.length ? plural(one.length, 'A2A one-off order') : '', sns.length ? plural(sns.length, 'S&S order') : ''].filter(Boolean).join(' · '); }
const toRemove = () => S.purchases.filter(p => p.cancelled && p.status === 'added' && S.accounts.has(p.accountId));
function cardInfo(p) {
  const a = S.accounts.get(p.accountId) || {}; const c = p.card || {};
  if (!c.last4) return { cls: 'idle', html: '<span class="card-chip"><i></i>card not read</span>', bad: false };
  const label = esc((c.brand || 'Card') + ' ·' + c.last4);
  if (a.card && a.card.last4 && a.card.last4 !== c.last4) return { cls: 'bad', html: '<span class="card-chip bad" title="This account normally uses ' + esc((a.card.brand || 'card') + ' ending ' + a.card.last4) + '"><i></i>' + label + ' · not usual card</span>', bad: true };
  return { cls: '', html: '<span class="card-chip"><i></i>' + label + '</span>', bad: false };
}
function emailIssue(a) {
  if (!a.email) return null;
  for (const k of a.domains || []) { const e = syncOf(a, k); if (e && e.signedInEmail && e.signedInEmail.toLowerCase() !== a.email.toLowerCase()) return { k, seen: e.signedInEmail }; }
  return null;
}
function ageChip(p) {
  const n = daysTo(pDate(p)); if (n == null) return '';
  if (p.cancelled) return p.status === 'added' ? '<span class="chip crit">' + (p.returned ? 'Returned' : 'Cancelled') + ' · remove from sheet</span>' : p.status === 'removed' ? '<span class="chip idle">Cancelled · removed</span>' : '<span class="chip idle">Cancelled on Amazon</span>';
  if (isSns(p) && p.status === 'todo') return '<span class="chip sns">S&amp;S' + (p.deliveryDate ? ' · due ' + fmtDay(p.deliveryDate) : '') + '</span>';
  if (p.status !== 'todo') return p.status === 'added' ? '<span class="chip ok">Added</span>' : '<span class="chip idle">Ignored</span>';
  if (n >= 0) return '<span class="chip brass">Add today</span>';
  return '<span class="chip crit">' + plural(-n, 'day') + ' waiting</span>';
}
function accountHealth(a) {
  const last = Math.max(0, ...(a.domains || []).map(k => { const e = syncOf(a, k); return e && e.ordersSyncedAt ? new Date(e.ordersSyncedAt).getTime() : 0; }));
  const h = last ? (Date.now() - last) / 36e5 : Infinity;
  return { last: last ? new Date(last).toISOString() : null, cls: h <= 26 ? 'ok' : h <= 72 ? 'warn' : last ? 'crit' : 'idle' };
}
function lockChip(r) {
  if (r.dl == null) return '<span class="chip idle">No date</span>';
  if (r.dl < 0) return '<span class="chip idle">Passed · resync</span>';
  if (r.dl === 0) return '<span class="chip crit">Last day today</span>';
  if (r.dl === 1) return '<span class="chip crit">Tomorrow</span>';
  if (r.dl <= S.settings.warnDays) return '<span class="chip warn">' + r.dl + ' days left</span>';
  return '<span class="chip ok">' + r.dl + ' days left</span>';
}
function subsChip(r) {
  if (r.subs == null) return '<span class="chip idle">Not synced</span>';
  if (r.subs > 0) return '<span class="chip crit"><span class="num">' + r.subs + '</span> live · run canceller</span>';
  return '<span class="chip ok">0 live</span>';
}

// ---------- shell ----------
function tabCount(id) { const n = id === 'mout' && S.mail ? S.mail.out : id === 'codes' && S.loaded ? activeOtps().length : 0; return n ? ' <span class="count hot">' + n + '</span>' : ''; }
const navIcon = id => ({ sns: ICON.accounts, codes: ICON.emails, prep: ICON.prep, settings: ICON.settings })[id] || ICON[id] || '';
function navHtml(tab) {
  if (S.me && S.me.va) return '<button type="button" data-view="deals" aria-current="page">' + (navIcon('deals') || navIcon('oa') || '') + '<span>Deals found</span></button>' + (S.me.vaRole === 'both' ? '<a href="/monitors" style="display:flex;align-items:center;gap:10px;padding:8px 12px;color:inherit;text-decoration:none">' + (navIcon('oa') || '') + '<span>Monitors</span></a>' : '');
  const t = todo().length; const live = rowsSns().reduce((s, r) => s + (r.subs || 0), 0);
  const urgent = S.loaded ? activeAlerts().filter(x => x.sev === 'crit').length : 0;
  const codes = S.loaded ? activeOtps() : []; const codesToday = codes.filter(p => p.deliveryDate && daysTo(p.deliveryDate) <= 0).length;
  const prepDue = S.loaded && S.prepDue ? S.prepDue.orders : 0;
  const snsSoon = S.loaded ? rowsSns().filter(r => (r.subs || 0) > 0 && r.lock && daysTo(r.lock) >= 0 && daysTo(r.lock) <= 1).length : 0; // deliveries locking today or tomorrow, not every live sub
  const counts = { today: S.loaded ? dayItems().length : 0 }; // only Today counts: everything that needs you is listed there
  const hot = { today: true };
  let lastGroup = null;
  const list = tab ? NAV().filter(v => v.id !== 'settings').concat([{ id: 'more' }]) : NAV(); const pins = tab ? [] : navPins(); const pinnedNow = pins.includes('v:' + UI.view);
  const pinHtml = pins.length ? '<div class="nav-group">Pinned</div>' + pins.map(k => { const [kind, id] = k.split(':');
    return '<button type="button" ' + (kind === 'v' ? 'data-view="' + id + '"' + (UI.view === id ? ' aria-current="page"' : '') : 'data-menu="' + id + '"') + '>' + (kind === 'm' ? ICON.settings : (navIcon(id) || navIcon(PARENT[id]) || '')) + '<span>' + esc(PIN_LABEL[k]) + '</span>' + (k === 'v:prep' && prepDue ? '<span class="count">' + prepDue + '</span>' : '') + '</button>'; }).join('') : '';
  if (!tab) { // desktop: the full directory, grouped by job
    rboLoad(); const held = DL.data ? (DL.data.heldTotal ?? (DL.data.held || []).length) : 0;
    const cnt = { today: [counts.today, 'hot'], alerts: [S.feedOpen || 0, 'warn'], codes: [codesToday, 'hot'], prep: [prepDue, ''], rebuy: [RBO.data && (RBO.data.unlogged || []).length, ''], deals: [held, '', ' held'] };
    const btn = (id, label, sub) => { const [c, cls, suf] = cnt[id] || [];
      return '<button type="button" class="' + (sub ? 'nav-sub' : '') + '" data-view="' + id + '"' + (UI.view === id ? ' aria-current="page"' : '') + '>' + (sub ? '' : navIcon(id)) + '<span>' + esc(label) + '</span>' + (c ? '<span class="count' + (cls ? ' ' + cls : '') + '">' + (c > 99 ? '99+' : c) + (suf || '') + '</span>' : '') + '</button>'; };
    const st = S.status; const bad = st && st.problems;
    const foot = '<div class="nav-spacer"></div>' + btn('settings', 'Settings', false) +
      '<button type="button" data-view="status"' + (UI.view === 'status' ? ' aria-current="page"' : '') + '>' + navIcon('status') + '<span>System status</span><span class="nav-dot ' + (bad ? 'bad' : st ? 'ok' : '') + '">' + (bad ? plural(bad, 'problem') : st ? 'All OK' : '') + '</span></button>';
    return DIRECTORY.map(([g, items]) => (g ? '<div class="nav-group">' + g + '</div>' : '') + items.map(([id, label]) => btn(id, label, !!g)).join('')).join('') + foot;
  }
  return list.map(v => {
    if (v.id === 'more') { const inMore = !TAB_IDS.includes(PARENT[UI.view] || UI.view); return '<button type="button" data-more' + (inMore ? ' aria-current="page"' : '') + '>' + ICON.more + '<span>More</span></button>'; }
    const head = !tab && v.foot ? pinHtml + '<div class="nav-spacer"></div>' : '';
    const c = counts[v.id];
    const badge = tab ? (c ? '<span class="badge' + (hot[v.id] ? '' : ' cool') + '">' + (c > 99 ? '99+' : c) + '</span>' : '') : (c ? '<span class="count' + (hot[v.id] ? ' hot' : '') + '">' + c + '</span>' : '');
    return head + '<button type="button" data-view="' + v.id + '"' + (!pinnedNow && (PARENT[UI.view] || UI.view) === v.id ? ' aria-current="page"' : '') + '>' + navIcon(v.id) + '<span>' + (tab && v.short ? v.short : v.label) + '</span>' + badge + '</button>';
  }).join('');
}
function themeSwitch() { const dark = THEME.get() === 'dark'; return (dark ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>') + '<span>' + (dark ? 'Light mode' : 'Dark mode') + '</span>'; }
document.addEventListener('click', e => { if (!e.target.closest('[data-theme-toggle]')) return; THEME.set(THEME.get() === 'dark' ? 'light' : 'dark'); document.querySelectorAll('[data-theme-toggle]').forEach(b => b.innerHTML = themeSwitch()); buildMenus(); });
function syncNote() {
  if (S.me && S.me.va) return '<span class="label">VA login · ' + esc(S.me.owner || '') + '\'s hub</span><span>Review deals: mark each one right or wrong</span>';
  let last = null; for (const v of S.sync.values()) for (const k in v.domains) { const t = v.domains[k].syncedAt; if (t && (!last || t > last)) last = t; }
  const oldList = [...S.accounts.values()].filter(x => x.extVersion && verLt(x.extVersion, EXT_VERSION) && x.extSeen && Date.now() - new Date(x.extSeen).getTime() < 3 * 864e5); const old = oldList.length; // profiles not opened for 3 days aren't counted: they show their own 'last seen'
  return '<span class="label">Hub v' + HUB_VERSION + ' · <button type="button" class="linkbtn" data-view="guide" style="font:inherit;letter-spacing:inherit;text-transform:inherit">How to use</button></span><span>' + (last ? 'Last sync ' + fmtAgo(last) : 'Waiting for the first sync') + '</span>' +
    (old ? '<button type="button" class="linkbtn hot-t" style="text-align:left;padding:0" data-view="accounts" title="' + esc(oldList.map(x => (shortName(x) || x.label) + ' · v' + x.extVersion + ' · seen ' + fmtAgo(x.extSeen) + Object.entries(x.extInstalls || {}).filter(([, y]) => y.v && verLt(y.v, EXT_VERSION)).map(([id, y]) => '\n   old copy ' + id + (y.label || y.n ? ' “' + (y.label || y.n) + '”' : '') + (y.where === 'vps' ? ' on the VPS' : y.where === 'away' ? ' not on the VPS (' + y.ip + ')' : '')).join('')).join('\n')) + '">' + plural(old, 'profile') + ' on an older HubAIO: ' + esc(oldList.slice(0, 3).map(x => shortName(x) || x.label).join(', ')) + (old > 3 ? ' +' + (old - 3) : '') + '</button>' : '') + extDl('dl-link', '↓ HubAIO ' + EXT_VERSION) + (S.hasSyncToken || [...S.accounts.values()].some(x => x.extSeen) ? '' : '<button class="small" type="button" data-view="accounts" style="justify-self:start;margin-top:4px">Connect HubAIO</button>');
}
function buildMenus() {
  if (S.me && S.me.va) { const it = '<button type="button" data-menu="theme">' + (THEME.get() === 'dark' ? 'Light mode' : 'Dark mode') + '</button><button type="button" data-menu="logout">Sign out</button>'; document.querySelectorAll('.menu-list').forEach(m => m.innerHTML = it); return; }
  const items = '<button type="button" data-menu="twofa">Two-step sign-in</button><button type="button" data-menu="token">HubAIO connections</button><button type="button" data-menu="sheet">Sheet setup</button><button type="button" data-menu="discord">Discord alerts</button><button type="button" data-menu="runner">Multilogin runner</button><button type="button" data-menu="spapi">Amazon Seller API</button><button type="button" data-menu="settings">Settings</button>' + (S.me && S.me.isAdmin ? '<button type="button" data-menu="invites">Invites &amp; users</button><button type="button" data-menu="backups">Backups</button>' : '') + '<button type="button" data-menu="theme">' + (THEME.get() === 'dark' ? 'Light mode' : 'Dark mode') + '</button><button type="button" data-menu="password">Change password</button><button type="button" data-menu="logout">Sign out</button>';
  document.querySelectorAll('.menu-list').forEach(m => m.innerHTML = items);
}
function openMore() { // phones: every page, in its group
  let html = '', g = null;
  for (const [grp, items] of DIRECTORY) { if (grp) html += '<div class="nav-group">' + grp + '</div>'; for (const [id, label] of items) html += '<button type="button" class="more-item" data-view="' + id + '">' + (navIcon(id) || navIcon(PARENT[id]) || '') + '<span>' + esc(label) + '</span></button>'; } void g;
  html += '<div class="nav-group">Set up</div>' + DIR_FOOT.map(([id, label]) => '<button type="button" class="more-item" data-view="' + id + '">' + navIcon(id) + '<span>' + label + '</span></button>').join('');
  drawer('All pages', '<div class="nav more-nav">' + html + '</div><div class="sync-note more-sync">' + syncNote() + '</div>', '');
}
document.addEventListener('click', e => { if (e.target.closest('[data-more]')) openMore(); });
// phones: a table too wide for the screen becomes a list of labelled cards, so every column shows without scrolling sideways
const PHONE = () => window.innerWidth <= 700;
function cardify(root) {
  if (!PHONE()) return;
  for (const w of (root || document).querySelectorAll('.tablewrap')) {
    if (w.classList.contains('stack') || w.classList.contains('cards')) continue; const t = w.querySelector('table'); if (!t || !t.tHead) continue;
    if (w.scrollWidth <= w.clientWidth + 4) continue;
    const hs = []; for (const th of t.tHead.rows[0].cells) { const n = th.colSpan || 1; for (let i = 0; i < n; i++) hs.push(th.textContent.replace(/\s+/g, ' ').trim()); }
    for (const tr of t.tBodies.length ? [...t.tBodies].flatMap(b => [...b.rows]) : []) { let c = 0, first = true;
      for (const td of tr.cells) { if (td.colSpan > 1 && tr.cells.length === 1) { td.classList.add('c-full'); break; }
        if (!td.hasAttribute('data-l') && hs[c]) td.setAttribute('data-l', hs[c]); if (first && td.textContent.trim()) { td.classList.add('c-first'); first = false; } c += td.colSpan || 1; } }
    w.classList.add('cards');
  }
}
let cardT; new MutationObserver(() => { clearTimeout(cardT); cardT = setTimeout(() => cardify(), 30); }).observe(document.getElementById('page') || document.body, { childList: true, subtree: true });
window.addEventListener('resize', () => { clearTimeout(cardT); cardT = setTimeout(() => cardify(), 150); });
function go(view) { UI.rowRank = null; if (UI.modal) { $('modalHost').innerHTML = ''; document.body.classList.remove('modal-open'); UI.modal = null; UI.modalOrigin = null; } UI.view = view; try { history.replaceState(null, '', '#' + view); } catch (e) {} closeDrawer(); render(); window.scrollTo({ top: 0 }); }

// ---------- render ----------
// leads sent from the Overnight Leads page (Claude's nightly search): confirm, then they're matched and priced like any other deal
function importPrompt() {
  let raw = null; try { raw = sessionStorage.getItem('hubImport'); sessionStorage.removeItem('hubImport'); } catch (e) { } if (!raw) return;
  let leads; try { const b = raw.replace(/-/g, '+').replace(/_/g, '/'); leads = JSON.parse(decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))))); } catch (e) { toast('That import link was damaged: send it again from the Overnight Leads page'); return; }
  if (!Array.isArray(leads) || !leads.length) return;
  const box = document.createElement('div'); box.className = 'imp-back';
  box.innerHTML = '<div class="imp-card panel"><h2 style="margin:0 0 6px">Import ' + leads.length + ' overnight lead' + (leads.length > 1 ? 's' : '') + '?</h2><p class="dim" style="margin:0 0 12px">From Claude\'s nightly search. Each one is matched to Amazon, priced at the Buy Box after fees and checked against your rules; keepers post to Hub-OA.</p><div class="imp-list">' +
    leads.slice(0, 40).map(l => '<div><b>' + esc(l.title || '') + '</b><span class="dim">' + esc(l.retailer || '') + ' · ' + gbp2(+(l.unit ?? l.price)) + (l.conf != null ? ' · ' + esc(l.conf) + '% match' : '') + '</span></div>').join('') + '</div><div class="row" style="gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="ghost" id="impNo">Cancel</button><button type="button" class="primary" id="impYes">Import</button></div></div>';
  document.body.appendChild(box);
  box.addEventListener('click', async e => { if (e.target.id === 'impNo' || e.target === box) { box.remove(); return; }
    if (e.target.id === 'impYes') { e.target.disabled = true; try { const r = await api('POST', '/api/deals/import', { leads }); toast(r.n + ' leads imported · matching now, keepers post to Hub-OA'); } catch (x) { toast(x.message); } box.remove(); if (typeof dlLoad === 'function') setTimeout(() => dlLoad(true), 4000); } });
}
function render() {
  $('nav').innerHTML = navHtml(false); $('tabbar').innerHTML = navHtml(true); $('syncNote').innerHTML = syncNote(); document.querySelectorAll('[data-theme-toggle]').forEach(b => b.innerHTML = themeSwitch());
  if (S.me && S.me.va) UI.view = 'deals';
  const P = $('page'); P.classList.toggle('wide', UI.view !== 'guide'); // tables use the whole screen; the guide stays at reading width
  if (!S.loaded) { P.innerHTML = S.offline ? '<div class="banner">Can\'t reach the server right now. Your data will reappear when the connection comes back.</div>' : '<div class="dim">Loading…</div>'; return; }
  const v = { monitors: viewMonitors, shipments: viewShipments, reimb: viewReimb, stockwatch: viewStockwatch, tracking: viewTracking, settings: viewSettings, journey: viewJourney, status: viewStatus, mover: viewMover, emails: viewEmails, morders: viewMorders, minv: viewMinv, mout: viewMout, today: viewToday, purchases: viewPurchases, sns: viewSns, spend: viewSpend, accounts: viewAccounts, guide: viewGuide, codes: viewCodes, prep: viewPrepRun, prepsheet: viewPrep, calendar: viewCalendar, alerts: viewAlerts, oa: viewOA, rebuy: viewRebuy, deals: viewDeals, selling: viewSelling, listings: viewListings, stk: viewStk, invoices: viewInvoices }[UI.view] || viewToday;
  const ts = S.me && S.me.va ? null : TABSETS[PARENT[UI.view]]; /* a VA login gets Deals found only: no tabs to other pages */ const tabsHtml = ts ? '<div class="seg page-tabs" role="tablist">' + ts.map(([id, l]) => '<button type="button" role="tab" aria-selected="' + (UI.view === id) + '" data-view="' + id + '">' + l + tabCount(id) + '</button>').join('') + '</div>' : '';
  const html = (S.offline ? '<div class="banner">Connection lost. Showing the last data loaded.</div>' : '') + tabsHtml + v();
  if (html !== UI.lastHtml) { // a background refresh with nothing new leaves the page exactly as it is
    const openDet = [...P.querySelectorAll('details[open] > summary')].map(x => x.textContent);
    const y = window.scrollY; const keep = {}; P.querySelectorAll('[data-keep-scroll]').forEach(x => { keep[x.dataset.keepScroll] = x.scrollTop; });
    P.innerHTML = html; UI.lastHtml = html; P.querySelectorAll('.pv-title').forEach(x => { if (!x.title) x.title = x.textContent; });
    P.querySelectorAll('[data-keep-scroll]').forEach(x => { const t = keep[x.dataset.keepScroll]; if (t) x.scrollTop = t; });
    if (openDet.length) P.querySelectorAll('details > summary').forEach(x => { if (openDet.includes(x.textContent)) x.parentElement.open = true; });
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y });
    if (UI.view === 'prepsheet' && $('prepRun')) paintPrep();
  }
  refreshAcct();
  S.offline = false;
}

function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
const copyChip = (v, label) => '<button type="button" class="copy-chip num" data-copy="' + esc(v) + '" title="Copy">' + esc(label || v) + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>';
const copyIco = v => '<button type="button" class="copy-ico" data-copy="' + esc(v) + '" title="Copy ' + esc(v) + '" aria-label="Copy"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>';
function sheetLight() { // Prep sheet: connected and last call worked (green), set but not tried (amber), missing or failing (red)
  const sh = S.sheet || {}; const ok = sh.url && sh.lastOk && (!sh.lastErrAt || sh.lastOk > sh.lastErrAt); const bad = !sh.url || (sh.lastErrAt && (!sh.lastOk || sh.lastErrAt > sh.lastOk));
  const cls = ok ? 'ok' : bad ? 'crit' : 'warn'; const txt = ok ? 'Prep sheet connected' : !sh.url ? 'Prep sheet not connected' : bad ? 'Prep sheet not answering' : 'Prep sheet awaiting first run';
  return '<button type="button" class="sheet-light" data-menu="sheet" title="' + esc(bad && sh.lastErr ? sh.lastErr : !ok && sh.url ? 'Turns green once a Prep run or connection test gets a reply from your sheet' : 'Sheet setup') + '"><span class="dot ' + cls + '"></span>' + txt + '</button>';
}
function headActions(extra) { return '<div class="row">' + sheetLight() + (S.accounts.size ? '<button type="button" data-act="force-sync-all">Sync all accounts</button>' : '') + (extra || '') + '<button type="button" class="primary" data-act="add">Add account</button></div>'; }

const EMPTY = {
  today: ['Welcome to your Accounts Hub', 'This page becomes your daily checklist: orders to add to your sheet, Subscribe & Save lock dates and live subscriptions, all labelled by account email. It fills up once your accounts are added and HubAIO is running in their browser profiles.'],
  purchases: ['Your orders will land here', 'HubAIO reads every new order from your accounts several times a day, including the card used and each item\'s ASIN, quantity and price. Tick orders, copy them straight into your sheet, then mark them added so nothing gets logged twice.'],
  sns: ['Subscribe & Save, every store at once', 'See how many subscriptions are live on each account email and the last day you can edit each delivery, across .co.uk, .de, .fr, .it and .es. Alerts tell you when to run the canceller before a delivery locks.'],
  spend: ['Spend league and spend by month', 'Six months of spend per account from Your Orders on each store, with euro spend converted to pounds at your chosen rate.'],
  accounts: ['Add your Amazon accounts', 'One entry per Amazon login: its name, the stores it buys on, its email and the last four digits of its usual card. Each account gets a sync key that you paste into HubAIO in that account\'s browser profile.']
};
function emptyAccounts(view) {
  const e = EMPTY[view || UI.view] || EMPTY.today;
  return '<div class="panel"><div class="empty"><strong>' + e[0] + '</strong><span>' + e[1] + '</span><div class="row" style="justify-content:center"><button type="button" class="primary" data-act="add">Add your first account</button><button type="button" data-view="guide">Start here</button></div></div></div>';
}

function orderRow(p, opts = {}) {
  const a = S.accounts.get(p.accountId) || { label: '?' }; const items = p.items || [];
  const first = items[0] || {}; const more = items.length > 1 ? ' <span class="faint">+' + (items.length - 1) + ' more</span>' : '';
  const qty = items.reduce((s, i) => s + (i.qty || 1), 0) || 1;
  const img = first.image ? '<img class="thumb" src="' + esc(first.image) + '" alt="" loading="lazy">' : '<div class="thumb">' + DOMS[p.domain].code + '</div>';
  const ci = cardInfo(p);
  return '<div class="order' + (p.status !== 'todo' ? ' done' : '') + '">' +
    (opts.check ? '<input type="checkbox" data-sel="' + p.id + '"' + (UI.selected.has(p.id) ? ' checked' : '') + ' aria-label="Select order ' + esc(p.orderId) + '">' : '<span></span>') + img +
    '<div class="what"><div class="title" title="' + esc(items.map(i => i.title).join(' / ')) + '">' + esc(first.title || 'Items not read yet') + more + '</div>' +
    '<div class="meta"><span class="a-dom">' + DOMS[p.domain].name + '</span><span class="kind ' + (isSns(p) ? 'k-sns' : 'k-one') + '">' + (isSns(p) ? 'S&amp;S' : 'A2A one-off') + '</span>' + (opts.showAccount ? '<span class="mono-mail">' + esc(who(a)) + '</span>' : '') + '<span>Ordered ' + fmtDayLong(pDate(p)) + '</span>' + (!isSns(p) ? deliveryChip(p) : '') + (p.promo > 0 ? '<span class="promo-chip" title="Promotion on this order">−' + money(p.promo, p.currency, 2) + ' promo</span>' : '') + (p.otp && !p.delivered && !p.cancelled ? '<span class="otp-chip">Code ' + otpCode(p, 'sm') + '</span>' : '') + (p.address ? '<span class="addr" title="' + esc([p.address.name, p.address.line1, p.address.postcode].filter(Boolean).join(', ')) + '">To ' + esc(p.address.line1) + '</span>' : '') + '<span>' + plural(qty, 'unit') + '</span>' + ci.html + '<a class="faint num" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">' + esc(p.orderId) + '</a></div></div>' +
    '<div class="right"><span class="amt">' + (p.total != null ? money(p.total, p.currency, 2) : '–') + '</span>' + ageChip(p) + '</div></div>';
}

// ---------- data check: spot orders the extension may have misread ----------
// Orders worth a second look: ones that got no discount (you normally buy on 3 for 2 and similar), and big ones.
// Returns [{type, text}]. Orders whose total or item prices weren't read are simply not judged.
function orderProblems(p) {
  const out = []; const items = p.items || [];
  if (p.total == null) return out;
  const limit = S.settings.flagOver ?? 200; const gbp = toGbp(p.total, p.currency);
  if (limit > 0 && gbp > limit) out.push({ type: 'OVER ' + money(limit), text: money(p.total, p.currency, 2) + (p.currency !== 'GBP' ? ' (' + money(gbp, 'GBP', 2) + ')' : '') + ', over your ' + money(limit) + ' limit' });
  const minFull = S.settings.flagFullMin ?? 10;
  if (gbp >= minFull) {
    if (p.promo != null) { // read from the order summary: "Promotion Applied: -£32.35", "Rabatt", "Promozione applicata"…
      if (p.promo === 0) out.push({ type: 'FULL PRICE', text: 'no promotion on this order: paid ' + money(p.total, p.currency, 2) + (p.shipping > 0 ? ' incl. ' + money(p.shipping, p.currency, 2) + ' delivery (before VAT)' : '') });
    } else if (items.length && items.every(i => i.unitPrice != null)) { // older orders: compare with the listed prices, ignoring anything that could be delivery
      const sum = items.reduce((n, i) => n + i.unitPrice * (i.qty || 1), 0);
      if (sum > 0 && p.total >= sum * 0.97 && p.total <= sum * 1.03) out.push({ type: 'FULL PRICE', text: 'no discount: paid ' + money(p.total, p.currency, 2) + ' for ' + money(sum, p.currency, 2) + ' of items' });
    }
  }
  return out;
}

// ---------- alerts: one line per account email, alert type and store ----------
const SEV = { crit: 0, warn: 1, info: 2, idle: 3 };
function buildAlerts() {
  const out = []; const T = todo();
  const day = isoDay(today());
  const add = (sev, a, k, type, detail, action, sortKey = 0, sig = '') => out.push({ sev, a, k, type, detail, action, sortKey, key: [type, a.id, k || '', sig].join('|') });
  for (const a of sortedAccounts()) {
    const anySync = (a.domains || []).some(k => syncOf(a, k));
    if (!anySync) { add('idle', a, null, 'NOT CONNECTED', 'Connect HubAIO in this account\'s browser profile to start syncing it', '<button class="small" type="button" data-act="connect" data-id="' + esc(a.id) + '">Connect HubAIO</button>', 0, ''); continue; }
    const pr = profilesSyncing(a);
    if (pr.length > 1) add('crit', a, null, 'TWO PROFILES SYNCING', 'This account is connected in ' + pr.length + ' browser profiles:<br>' + pr.map(([id, x]) => '• ' + copyDesc(id, x) + (pr.some(([, y]) => verLt(x.v, y.v)) ? ' <span class="dim">· older, ignored</span>' : '')).join('<br>') + '<br>Copies with the same “ext” code load from the same folder. Name each copy in HubAIO › Settings › Name this copy, or with Name here. Each one shows its ID in HubAIO › Settings. In the profile that isn\'t this account, or that has an old copy, remove HubAIO at chrome://extensions (or press Disconnect in its Settings), then press Forget here.', pr.map(([id]) => '<button type="button" class="small ghost" data-name-iid="' + esc(id) + '" data-id="' + esc(a.id) + '">Name ' + esc(id) + '</button><button type="button" class="small ghost" data-forget-iid="' + esc(id) + '" data-id="' + esc(a.id) + '">Forget ' + esc(id) + '</button>').join(' '), -2, pr.map(p => p[0]).sort().join(','));
    for (const k of a.domains || []) {
      const e = syncOf(a, k);
      const r = rowsSns().find(x => x.a.id === a.id && x.k === k);
      const snsBtn = '<a class="btn small" data-acct="' + esc(a.id) + '" href="' + snsUrl(k) + '" target="_blank" rel="noopener">Open S&amp;S ↗</a>';
      if (e && e.ban && e.ban.kind === 'security') add('crit', a, k, 'SECURITY HOLD', 'Amazon says: <b>' + esc(e.ban.text) + '</b><br>Open Amazon in this account\'s profile and complete Amazon\'s check (usually confirming your identity). Orders stay on hold until then.' + (e.ban.at ? ' <span class="dim">Seen ' + fmtAgo(e.ban.at) + '.</span>' : ''), '<a class="btn small primary" data-acct="' + esc(a.id) + '" href="https://www.amazon.' + DOMS[k].tld + '/gp/css/order-history" target="_blank" rel="noopener">Open Amazon ↗</a>', -6, 'security');
      else if (e && e.ban) { const card = a.card && a.card.last4 ? (a.card.brand || 'Card') + ' ····' + a.card.last4 : ''; const also = card ? [...S.accounts.values()].filter(x => x.id !== a.id && x.card && x.card.last4 === a.card.last4).map(x => x.label) : [];
        add('crit', a, k, e.ban.kind === 'closed' ? 'ACCOUNT CLOSED' : 'ACCOUNT ON HOLD', 'Amazon says: <b>' + esc(e.ban.text) + '</b><br>' + (card ? (e.ban.kind === 'closed' ? 'Cancel <b class="num">' + esc(card) + '</b> now.' : 'If Amazon doesn\'t reinstate it, cancel <b class="num">' + esc(card) + '</b>.') + (also.length ? ' <span class="hot-t">The same card is on ' + also.map(esc).join(', ') + '.</span>' : '') : 'No card saved for this account: cancel the card it uses.') + (e.ban.at ? ' <span class="dim">Seen ' + fmtAgo(e.ban.at) + '.</span>' : ''),
          '<a class="btn small" data-acct="' + esc(a.id) + '" href="https://www.amazon.' + DOMS[k].tld + '/gp/css/order-history" target="_blank" rel="noopener">Open Amazon ↗</a>', -6, e.ban.kind); }
      const payBad = S.purchases.filter(p => p.accountId === a.id && p.domain === k && p.payIssue && !p.cancelled);
      if (payBad.length || (e && e.paymentHold)) add('crit', a, k, 'PAYMENT PROBLEM', (e && e.paymentHold ? 'Amazon says: <b>' + esc(e.paymentHold) + '</b> ' : '') +
        (payBad.length ? '<div class="pay-bad"><span class="dim">' + plural(payBad.length, 'order') + ' with errors · click to open the order:</span>' + payBad.map(p => '<a class="copy-chip num" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">' + esc(p.orderId) + ' ↗</a>' + copyIco(p.orderId) + '<span class="dim pay-why">' + esc(p.payIssue) + '</span>').join('') + '</div>' : 'HubAIO couldn\'t tell which orders: check Your Orders.'),
        '<a class="btn small" data-acct="' + esc(a.id) + '" href="https://www.amazon.' + DOMS[k].tld + '/gp/css/order-history" target="_blank" rel="noopener">Your Orders ↗</a>', -4, payBad.length ? payBad.map(p => p.orderId).join(',') : e.paymentHold.slice(0, 40));
      if (e && e.status === 'signed_out') add('crit', a, k, /password again/.test(e.statusMsg || '') ? 'PASSWORD NEEDED' : /verification code/.test(e.statusMsg || '') ? 'CODE NEEDED' : 'SIGNED OUT', /password again|verification code/.test(e.statusMsg || '') ? esc(e.statusMsg) + ' Then press <b>I\'ve signed in</b>.' : 'Sign in on amazon.' + DOMS[k].tld + ' Your Orders in this account\'s profile, then press <b>I\'ve signed in</b>. HubAIO checks once and clears this.' + (e.statusMsg && /HubAIO saw/.test(e.statusMsg) ? ' <span class="faint">' + esc(e.statusMsg.slice(e.statusMsg.indexOf('HubAIO saw'))) + ' Checked ' + fmtAgo(e.statusAt) + '.</span>' : ''), '<a class="btn small primary" href="https://www.amazon.' + DOMS[k].tld + '/gp/css/order-history" target="_blank" rel="noopener" data-signin="' + esc(a.id) + '|' + k + '" title="Opens in this browser. Use the profile signed into ' + esc(who(a)) + '">Sign in ↗</a>' + syncBtn(a, [k], 'I\'ve signed in ✓', 'primary-ghost'), 0, day);
      else if (e && e.status === 'blocked') add('crit', a, k, 'CHECK BLOCKED', 'Amazon showed a robot check. Open the store in this profile and complete it', '<a class="btn small" href="https://www.amazon.' + DOMS[k].tld + '/" target="_blank" rel="noopener">Open store ↗</a>' + syncBtn(a, [k], 'Re-sync ' + DOMS[k].name), 0, day);
      else if (e && (!e.status || e.status === 'ok') && e.statusMsg) add('warn', a, k, 'DATA CHECK', esc(e.statusMsg), syncBtn(a, [k], 'Re-sync ' + DOMS[k].name), 30, day);
      else if (e && e.status === 'error' && !e.ban) add('warn', a, k, 'SYNC PROBLEM', esc(e.statusMsg || 'The last check on this store failed'), syncBtn(a, [k], 'Re-sync ' + DOMS[k].name), 0, day);
      if (e && e.signedInEmail && a.email && e.signedInEmail.toLowerCase() !== a.email.toLowerCase()) add('crit', a, k, 'WRONG LOGIN', 'This profile is signed in as ' + esc(e.signedInEmail), '<button class="small" type="button" data-act="edit" data-id="' + esc(a.id) + '">Check account</button>', 0, e.signedInEmail);
      if (r && r.dl != null && r.dl >= 0 && r.dl <= S.settings.warnDays) {
        const when = r.dl === 0 ? 'Today' : r.dl === 1 ? 'Tomorrow' : fmtDay(r.lock) + ' · ' + r.dl + ' days';
        add(r.dl <= 1 ? 'crit' : 'warn', a, k, 'LAST DAY TO EDIT', when + (r.subs > 0 ? ' · <strong class="num">' + r.subs + '</strong> live subs' : ''), snsBtn, r.dl, r.lock);
      } else if (r && r.subs > 0) add('warn', a, k, 'LIVE SUBS', '<strong class="num">' + r.subs + '</strong> live · run the canceller' + (r.lock && r.dl >= 0 ? ' before ' + fmtDay(r.lock) : ''), snsBtn, 50, String(r.subs));
      const td = T.filter(p => p.accountId === a.id && p.domain === k);
      const tds = todoSns().filter(p => p.accountId === a.id && p.domain === k);
      if (td.length || tds.length) {
        const old = td.filter(p => daysTo(pDate(p)) < 0).length; const val = td.reduce((s2, p) => s2 + (p.total || 0), 0);
        add(old ? 'crit' : td.length ? 'info' : 'idle', a, k, 'ADD TO SHEET', '<strong>' + kindSummary(td, tds) + '</strong>' + (td.length ? ' · ' + money(val, DOMS[k].ccy) + (old ? ' · ' + old + ' from earlier days' : '') : '') + (tds.length && snsSummary(tds).includes('next due') ? ' · S&amp;S ' + snsSummary(tds).split(' · ')[1] : ''),
          (td.length ? '<button class="small" type="button" data-act="review" data-id="' + esc(a.id) + '" data-dom="' + k + '" data-kind="oneoff">A2A one-off</button>' : '') + (tds.length ? '<button class="small" type="button" data-act="review" data-id="' + esc(a.id) + '" data-dom="' + k + '" data-kind="sns">S&amp;S</button>' : ''), old ? -1 : td.length ? 0 : 60, [...td, ...tds].map(p => p.id).sort((x, y) => x - y).join(','));
      }
      // price check: A2A one-off orders with no discount, or over your limit, get an amber flag
      for (const p of S.purchases.filter(x => x.accountId === a.id && x.domain === k && !x.cancelled && !isSns(x) && (x.status === 'todo' || daysTo(pDate(x)) >= -7))) {
        const why = orderProblems(p); if (!why.length) continue;
        const it = (p.items || [])[0] || {};
        add('warn', a, k, why.map(w => w.type).join(' · '), '<span class="num">' + esc(p.orderId) + '</span> · ' + esc((it.title || '').slice(0, 60)) + ((p.items || []).length > 1 ? ' +' + (p.items.length - 1) + ' more' : '') + ' · ' + why.map(w => w.text).join(' · '), '<a class="btn small" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">Order ↗</a>', 40, 'price:' + p.id + ':' + why.map(w => w.type).join(','));
      }
      for (const p of toRemove().filter(x => x.accountId === a.id && x.domain === k)) out.push({ sev: 'crit', a, k, type: p.returned ? 'RETURNED ORDER' : 'CANCELLED ORDER', cancel: p, sortKey: -3 });
      const bad = td.filter(p => cardInfo(p).bad);
      if (bad.length) add('warn', a, k, 'CARD CHECK', plural(bad.length, 'order') + ' paid with ' + esc((bad[0].card.brand || 'card') + ' ·' + bad[0].card.last4) + ', not ' + esc((a.card.brand || 'card') + ' ·' + a.card.last4), '', 0, bad.map(p => p.id).join(','));
      if (e && (!e.status || e.status === 'ok') && hoursSince(e.ordersSyncedAt || e.syncedAt) > 26) add('warn', a, k, 'NOT CHECKED', 'Last checked ' + fmtAgo(e.ordersSyncedAt || e.syncedAt) + '. Sync now, or open this profile so the loop can run', syncBtn(a, [k], 'Sync ' + DOMS[k].name), 90, day);
    }
  }
  const acks = S.acks || {};
  out.forEach(al => { if (al.key && acks[al.key]) al.done = acks[al.key]; });
  return out.sort((x, y) => SEV[x.sev] - SEV[y.sev] || x.sortKey - y.sortKey || who(x.a).localeCompare(who(y.a)));
}
const activeAlerts = () => buildAlerts().filter(x => !x.done);
function cancelRow(al) {
  const p = al.cancel; const items = (p.items && p.items.length) ? p.items : [{ asin: '' }];
  return '<div class="alert cancel-alert sev-crit"><div class="ca-head"><span class="ca-badge">Alert</span><span class="ca-title">' + (p.returned ? 'Returned / refunded order' : 'Cancelled order') + '</span><span class="ca-when">' + (p.cancelledAt ? 'Seen ' + fmtAgo(p.cancelledAt) : '') + '</span></div>' +
    '<dl class="ca-grid"><div><dt>Email</dt><dd class="a-mail">' + esc(who(al.a)) + copyIco(who(al.a)) + '</dd></div>' +
    '<div><dt>Order number</dt><dd><a class="num" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">' + esc(p.orderId) + '</a>' + copyIco(p.orderId) + '</dd></div>' +
    '<div><dt>ASIN</dt><dd class="num">' + items.map(i => i.asin ? '<a href="https://www.amazon.' + DOMS[p.domain].tld + '/dp/' + esc(i.asin) + '" target="_blank" rel="noopener">' + esc(i.asin) + '</a>' + copyIco(i.asin) : '–').join('<br>') + '</dd></div>' +
    '<div><dt>Domain</dt><dd><span class="ca-dom">' + DOMS[p.domain].name + '</span></dd></div></dl>' +
    '<div class="ca-foot"><span>This order is in your sheet. Delete its row' + (items.length > 1 ? 's' : '') + ', then confirm.</span><button class="small" type="button" data-act="removed" data-ids="' + p.id + '">Removed from sheet</button></div></div>';
}
function alertRow(al, inAccount) { // inside an account's own pop-up the email would just repeat, so it's left out
  if (al.cancel) return cancelRow(al);
  return '<div class="alert sev-' + al.sev + (al.done ? ' is-done' : '') + '"><div class="a-main"><div class="a-line">' + (inAccount === true ? '' : '<span class="a-mail">' + esc(who(al.a)) + '</span><span class="a-sep">—</span>') + '<span class="a-type">' + al.type + '</span>' + (al.k ? '<span class="a-sep">—</span><span class="a-dom">' + DOMS[al.k].name + '</span>' : '') + '</div>' +
    '<div class="a-detail">' + (al.a.email && inAccount !== true ? '<span class="faint">' + esc(al.a.label) + '</span> · ' : '') + al.detail + '</div></div>' +
    '<div class="a-act">' + (al.done ? '<span class="done-at">Done ' + fmtAgo(al.done) + '</span><button class="small ghost" type="button" data-act="unack" data-key="' + esc(al.key) + '">Undo</button>' : (al.action || '') + '<button class="tick" type="button" data-act="ack" data-key="' + esc(al.key) + '" title="Mark as done" aria-label="Mark as done"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>') + '</div></div>';
}

// ---------- Needs sorting: one row per account, expands into a tick-to-complete checklist ----------
function accountTasks(a, all) {
  const tasks = [];
  // alerts (except ADD TO SHEET, which becomes order tasks below)
  for (const al of all.filter(x => x.a.id === a.id && x.type !== 'ADD TO SHEET')) {
    if (al.cancel) { const p = al.cancel; tasks.push({ sev: 'crit', done: false, kind: 'cancel', title: 'Cancelled order · remove from sheet', sub: '<span class="num">' + esc(p.orderId) + '</span> · ' + (p.items || []).map(i => esc(i.asin)).join(', '), dom: p.domain, act: '<a class="btn small ghost" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">Order ↗</a>', tick: 'data-act="removed" data-ids="' + p.id + '"', tickLabel: 'Removed from sheet' }); continue; }
    tasks.push({ sev: al.sev, done: !!al.done, doneAt: al.done, kind: 'alert', title: al.type.charAt(0) + al.type.slice(1).toLowerCase(), sub: al.detail, dom: al.k, act: al.action || '', tick: (al.done ? 'data-act="unack"' : 'data-act="ack"') + ' data-key="' + esc(al.key) + '"', tickLabel: al.done ? 'Undo' : 'Mark as done' });
  }
  // A2A one-off orders: one task each
  for (const p of todo().filter(p => p.accountId === a.id).sort((x, y) => pDate(x).localeCompare(pDate(y)))) {
    const it = (p.items || [])[0] || {}; const late = daysTo(pDate(p)) < 0; const qty = (p.items || []).reduce((n, i) => n + (i.qty || 1), 0) || 1;
    tasks.push({ sev: late ? 'crit' : 'info', kind: 'order', title: 'Add to sheet · ' + esc((it.title || 'Order ' + p.orderId).slice(0, 70)) + ((p.items || []).length > 1 ? ' <span class="faint">+' + ((p.items || []).length - 1) + '</span>' : ''), sub: 'A2A one-off · ' + (p.total != null ? money(p.total, p.currency, 2) : '–') + ' · ' + plural(qty, 'unit') + ' · ordered ' + fmtDayLong(pDate(p)) + (late ? ' · <span class="hot-t">' + plural(-daysTo(pDate(p)), 'day') + ' waiting</span>' : '') + (p.deliveryDate ? ' · ' + (daysTo(p.deliveryDate) < 0 ? 'delivered ' : 'arriving ') + fmtDay(p.deliveryDate) : '') + (p.address ? ' · to ' + esc(p.address.line1) : ''), dom: p.domain, act: '<a class="btn small ghost" href="' + orderUrl(p) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener">Order ↗</a>', tick: 'data-act="mark-added" data-ids="' + p.id + '"', tickLabel: 'Mark as added to sheet' });
  }
  // S&S orders: one task per store and due date
  const g = {}; todoSns().filter(p => p.accountId === a.id).forEach(p => { const d = p.deliveryDate || ''; const k2 = p.domain + '|' + d; (g[k2] ||= []).push(p); });
  Object.entries(g).sort((x, y) => (x[0].split('|')[1] || '9').localeCompare(y[0].split('|')[1] || '9')).forEach(([k2, ps]) => {
    const [dom, d] = k2.split('|'); const past = d && daysTo(d) < 0;
    tasks.push({ sev: 'idle', kind: 'sns', title: 'Add to sheet · ' + plural(ps.length, 'S&S order'), sub: (d ? (past ? 'Delivered ' : 'Due ') + fmtDay(d) : 'Delivery date not read') + ' · ' + money(ps.reduce((n, p) => n + (p.total || 0), 0), DOMS[dom].ccy), dom, act: '<button class="small ghost" type="button" data-act="review" data-id="' + esc(a.id) + '" data-dom="' + dom + '" data-kind="sns">Review</button>', tick: 'data-act="mark-added" data-ids="' + ps.map(p => p.id).join(',') + '"', tickLabel: 'Mark all as added to sheet' });
  });
  tasks.forEach(t => { t.sev = t.sev === 'crit' ? 'crit' : 'warn'; }); // two levels only: red or amber
  const rank = t => (t.done ? 2 : 0) + (t.sev === 'crit' ? 0 : 1);
  return tasks.map((t, i) => [t, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(x => x[0]);
}
function taskRow(t) {
  return '<li class="task sev-' + t.sev + (t.done ? ' is-done' : '') + '"><button class="tick' + (t.done ? ' on' : '') + '" type="button" ' + t.tick + ' title="' + t.tickLabel + '" aria-label="' + t.tickLabel + '"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>' +
    '<div class="task-main"><div class="task-title">' + (t.dom ? '<span class="a-dom">' + DOMS[t.dom].name + '</span>' : '') + '<span>' + t.title + '</span></div><div class="task-sub">' + t.sub + (t.done ? ' · <span class="done-at">done ' + fmtAgo(t.doneAt) + '</span>' : '') + '</div></div>' +
    (t.act && !t.done ? '<div class="task-act">' + t.act + '</div>' : '') + '</li>';
}
function needsSorting() { // one row per account + store: each store is its own sign-in and its own orders
  const all = buildAlerts(); const rows = [];
  for (const a of sortedAccounts()) {
    const tasks = accountTasks(a, all); const by = {};
    tasks.forEach(t => { (by[t.dom || ''] ||= []).push(t); });
    for (const [dom, ts] of Object.entries(by)) { const open = ts.filter(t => !t.done); if (open.length) rows.push({ a, dom, tasks: ts, open }); }
  }
  const red = r => r.open.filter(t => t.sev === 'crit').length;
  rows.sort((x, y) => (red(y) > 0) - (red(x) > 0) || red(y) - red(x) || y.open.length - x.open.length || who(x.a).localeCompare(who(y.a)));
  // once shown, a row keeps its place (until you leave Today), so ticking tasks off never makes the list jump
  const rank = UI.rowRank ||= new Map(); let next = rank.size ? Math.max(...rank.values()) + 1 : 0;
  rows.forEach(r => { const k = r.a.id + '|' + r.dom; if (!rank.has(k)) rank.set(k, next++); });
  return rows.sort((x, y) => rank.get(x.a.id + '|' + x.dom) - rank.get(y.a.id + '|' + y.dom));
}
function sortRow({ a, dom, tasks, open }) {
  const id = a.id + '|' + dom; const isOpen = UI.openRows && UI.openRows.has(id);
  const red = open.filter(t => t.sev === 'crit').length, amber = open.length - red;
  const chips = (red ? '<span class="chip crit">' + red + ' red</span>' : '') + (amber ? '<span class="chip warn">' + amber + ' amber</span>' : '');
  const doneN = tasks.length - open.length;
  return '<div class="srow sev-' + (red ? 'crit' : 'warn') + (isOpen ? ' open' : '') + '"><button class="srow-hd" type="button" data-act="toggle-row" data-id="' + esc(id) + '" aria-expanded="' + isOpen + '">' +
      '<span class="srow-bar"></span><span class="srow-who"><span class="srow-line"><span class="a-mail">' + esc(who(a)) + '</span>' + (dom ? '<span class="a-sep">—</span><span class="srow-dom">' + DOMS[dom].name + '</span>' : '') + '</span><span class="srow-name">' + esc(a.label) + (a.card && a.card.last4 ? ' · ' + esc((a.card.brand || 'Card') + ' ·' + a.card.last4) : '') + '</span></span>' +
      '<span class="srow-chips">' + chips + '</span><span class="srow-count"><b>' + open.length + '</b> to do</span><span class="chev" aria-hidden="true">›</span></button>' +
    (isOpen ? '<div class="srow-body' + (UI.justOpened === id ? ' anim' : '') + '"><ul class="tasks">' + tasks.filter(t => !t.done).map(t => taskRow({ ...t, dom: null })).join('') + '</ul>' + (doneN ? '<details class="actioned"><summary>Done · ' + doneN + '</summary><ul class="tasks">' + tasks.filter(t => t.done).map(t => taskRow({ ...t, dom: null })).join('') + '</ul></details>' : '') +
      '<div class="srow-foot"><button class="small" type="button" data-open="' + esc(a.id) + '">Open account</button>' + (dom ? syncBtn(a, [dom], 'Sync ' + DOMS[dom].name) : syncBtn(a)) + '</div></div>' : '') + '</div>';
}

function viewSettings() { // one page: every setting, in sections, with a jump list at the top
  aeLoad(); vaLoad(); const AEv = AE.data; const VL = VA.list || []; const admin = S.me && S.me.isAdmin;
  const line = (title, sub, ctl) => '<div class="set-line"><div><b>' + title + '</b>' + (sub ? '<span class="dim">' + sub + '</span>' : '') + '</div><div class="set-ctl">' + ctl + '</div></div>';
  const b = (attr, l, cls) => '<button type="button" class="small' + (cls ? ' ' + cls : '') + '" ' + attr + '>' + l + '</button>';
  const sw = (attr, on, dis) => '<label class="set-sw"><input type="checkbox" ' + attr + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span class="sw"></span></label>';
  const sec = (id, title, body, wide) => '<section class="panel set-sec' + (wide ? ' wide' : '') + '" id="set-' + id + '"><div class="panel-hd"><h2>' + title + '</h2></div><div class="panel-bd">' + body + '</div></section>';
  const SECS = [['accounts', 'Accounts'], ['autoedit', 'Auto-edit'], ['discord', 'Discord'], ['sheet', 'Sheet & backups'], ['hubaio', 'HubAIO & updates'], ['va', 'VA logins'], ['security', 'Security & keys'], ['prefs', 'Preferences'], ['more', 'More']];
  const accs = [...S.accounts.values()].sort((x, y) => (x.order ?? 999) - (y.order ?? 999));
  const aeOn = id => AEv ? (AEv.accounts.find(a => a.id === id) || {}).on : (S.accounts.get(id) || {}).autoEdit;
  const accTable = accs.length ? '<div class="tablewrap"><table class="set-acc"><thead><tr><th>Account</th><th>Email</th><th>Profile</th><th>Stores</th><th>HubAIO</th><th>Auto-edit</th><th></th></tr></thead><tbody>' +
    accs.map(a => '<tr><td><b>' + esc(a.label) + '</b></td><td class="dim">' + esc(a.email || '—') + '</td><td class="dim">' + esc(a.profile || '—') + '</td><td class="dim">' + a.domains.map(d => d.toUpperCase()).join(' · ') + '</td><td class="dim">' + (a.extVersion ? (verLt(a.extVersion, EXT_VERSION) ? '<span class="warn-t">v' + esc(a.extVersion) + '</span>' : 'v' + esc(a.extVersion)) : '—') + '</td><td>' + sw('data-aeacct="' + esc(a.id) + '"', aeOn(a.id), AEv && AEv.paused) + '</td><td>' + b('data-act="edit" data-id="' + esc(a.id) + '"', 'Edit') + '</td></tr>').join('') + '</tbody></table></div>'
    : '<p class="dim" style="margin:0">No accounts yet.</p>';
  const body = [
    sec('accounts', 'Accounts', '<div class="set-top">' + b('data-act="add"', 'Add account', 'primary') + b('data-view="accounts"', 'Cards, profiles &amp; import') + '</div>' + accTable, true),
    sec('autoedit', 'Auto-edit', line('Pause every auto-edit', 'Stops new seller switches on all accounts; queued ones wait', sw('id="aePause"', AEv && AEv.paused)) +
      line('Switch every account', 'Or use the switches in the Accounts list above', b('data-aeall="1"', 'All on') + b('data-aeall="0"', 'All off')) +
      line('What it did', 'Last 7 days with confirmed totals and SAS links', b('data-view="alerts"', 'Price alerts'))),
    sec('discord', 'Discord', line('Webhooks', (S.discord && S.discord.url ? 'Connected · ' : '<span class="warn-t">Not set up</span> · ') + 'Delivery codes, price alerts, OA deals, problems and the morning summary', b('data-menu="discord"', 'Edit')) +
      line('Prep centre codes', S.discord && S.discord.prepUrl ? 'On · each delivery code goes to your prep centre\'s channel too' : 'Off · send delivery codes straight to your prep centre\'s Discord', b('data-menu="discord"', S.discord && S.discord.prepUrl ? 'Change' : 'Set up')) +
      line('Returns', S.discord && S.discord.returnsUrl ? 'On · Amazon removal parcels go to your Returns channel, with tracking' : 'Off · send Amazon removal shipments (with tracking) to a Returns channel', b('data-menu="discord"', S.discord && S.discord.returnsUrl ? 'Change' : 'Set up')) +
      line('Twice-a-day digest', S.discord && S.discord.digest ? 'On · promotions, max-qty and reminders roll into one post at 12:00 and 18:00' : 'Off · everything posts straight away', b('data-menu="discord"', 'Change'))),
    sec('sheet', 'Sheet &amp; backups', line('Google Sheet', S.sheet && S.sheet.url ? 'Connected' + (S.sheet.tab ? ' · tab ' + esc(S.sheet.tab) : '') : 'Not set up', b('data-menu="sheet"', S.sheet && S.sheet.url ? 'Change' : 'Set up')) +
      (admin ? line('Backups', 'Nightly copies of the hub\'s data', b('data-menu="backups"', 'Open')) : '')),
    sec('hubaio', 'HubAIO &amp; updates', line('HubAIO extension', 'Version ' + EXT_VERSION + ' · updates itself on each PC', extDl('small btn ghost', 'Download')) +
      line('HubAIO connections', 'The key HubAIO uses to talk to the hub', b('data-menu="token"', 'Open')) +
      line('Sourcing browsers', 'Laptop, PC…: each gets its own code, up to 3 at once. They only add OA buys and monitors', b('data-po="connectsrc"', '＋ Add code', 'primary')) +
      line('Multilogin runner', 'Opens profiles on your PC to sync and cancel', b('data-menu="runner"', 'Open')) +
      line('Update the hub', 'Hub ' + HUB_VERSION + ' · upload a new zip on System status, no PowerShell', b('data-view="status"', 'Open'))),
    sec('va', 'VA logins', (VL.length ? VL.map(v => line(esc(v.username) + (v.disabled ? ' <span class="chip">Off</span>' : ''), 'Can open <select class="small" data-varole="' + v.id + '" aria-label="What ' + esc(v.username) + ' can open">' + [['monitors', 'Monitors only'], ['both', 'Deals found + Monitors'], ['deals', 'Deals found only']].map(([k, l]) => '<option value="' + k + '"' + (v.role === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select> · added ' + fmtAgo(v.created_at), '<button type="button" class="small ghost" data-vaoff="' + v.id + '" data-off="' + (v.disabled ? '0' : '1') + '">' + (v.disabled ? 'Switch on' : 'Switch off') + '</button> <button type="button" class="small ghost" data-varm="' + v.id + '" data-name="' + esc(v.username) + '">Remove</button>')).join('') : '<p class="dim" style="margin:0 0 8px">No VA logins yet.</p>') +
      '<div class="dl-add"><div class="dl-f"><label for="vaU">VA username</label><input id="vaU" autocomplete="off" placeholder="e.g. va-maria"></div><div class="dl-f"><label for="vaP">Password (10+ characters)</label><input id="vaP" type="password" autocomplete="new-password"></div><div class="dl-f"><label for="vaR">Can open</label><select id="vaR"><option value="monitors">Monitors page only</option><option value="both">Deals found + Monitors</option><option value="deals">Deals found only</option></select></div><div class="dl-f dl-f-btn"><button type="button" id="vaAdd">Add VA login</button></div></div><p class="err" id="vaErr"></p>'),
    sec('security', 'Security &amp; keys', line('Two-step sign-in', 'A code from your phone app as well as your password', b('data-menu="twofa"', 'Manage')) +
      line('Password', '', b('data-menu="password"', 'Change')) +
      line('Amazon Seller API', 'Listings, stock and creating offers · keys stay on the server', b('data-menu="spapi"', 'Open')) +
      (admin ? line('Invites &amp; users', '', b('data-menu="invites"', 'Open')) : '')),
    sec('prefs', 'Preferences', line('Euro rate, warning days and more', '', b('data-menu="settings"', 'Open')) +
      line('Light or dark', '', '<button type="button" class="small ghost" data-menu="theme">' + (THEME.get() === 'dark' ? 'Light mode' : 'Dark mode') + '</button>')),
    sec('more', 'More', line('Mailboxes &amp; clean-up', 'Mailboxes, personal purchases, hidden shops, unsubscribe', b('data-view="emails"', 'Open')) +
      line('System status', S.status && S.status.problems ? '<span class="hot-t">' + plural(S.status.problems, 'problem') + '</span>' : 'Website, HubAIO, auto-update', b('data-view="status"', 'Open')) +
      line('How to use', 'A short guide to each page', b('data-view="guide"', 'Open'))),
  ].join('');
  return '<div class="page-head"><div><h1 class="page-title">Settings</h1><p class="page-sub">Everything you set up once, on one page.</p></div></div>' +
    '<div class="set-jump">' + SECS.map(([id, l]) => '<a href="#settings" data-jump="set-' + id + '">' + l + '</a>').join('') + '</div><div class="set-cols">' + body + '</div>';
}
document.addEventListener('click', e => { const j = e.target.closest('[data-jump]'); if (!j) return; e.preventDefault(); const el = document.getElementById(j.dataset.jump); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
document.addEventListener('change', async e => {
  const t = e.target.closest('[data-pin]'); if (!t) return;
  const cur = navPins().filter(k => k !== t.dataset.pin); const next = t.checked ? [...cur, t.dataset.pin] : cur;
  S.settings.navPins = next; render();
  try { const r = await api('PUT', '/api/nav-pins', { pins: next }); S.settings.navPins = r.pins; } catch (err) { toast(err.message); }
});
function viewToday() {
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  if (!S.accounts.size) return '<div class="page-head"><div><p class="eyebrow">' + date + '</p><h1 class="page-title">' + greeting() + ', ' + esc(S.me.username) + '</h1></div></div>' + emptyAccounts(UI.view);
  const n = dayItems().length + activeOtps().filter(p => p.deliveryDate && daysTo(p.deliveryDate) <= 0).length;
  return '<div class="page-head"><div><p class="eyebrow">' + date + '</p><h1 class="page-title">' + (n ? plural(n, 'thing') + ' need' + (n === 1 ? 's' : '') + ' you' : 'All clear') + '</h1><p class="page-sub">' + (n ? '<span class="pulse"></span>Most urgent first. Each one clears when it\'s done.' : 'Nothing needs you right now.') + '</p></div></div>' + todayTiles() +
    '<div class="today-grid"><div class="today-main">' + otpPanel() + stockAlertPanel() + yourDay() + '</div><div class="today-side">' + comingUp() + thisMonth() + '</div></div>';
}

// ---------- purchases ----------
function filtered() {
  const f = UI.pf; const since = f.range === 'all' ? null : isoDay(new Date(today().getTime() - (+f.range - 1) * 864e5));
  return S.purchases.filter(p => S.accounts.has(p.accountId) && (!f.kind || (f.kind === 'sns') === isSns(p)) && (!f.addr || (p.address && p.address.line1) === f.addr) && (f.status === 'all' || (f.status === 'todo' ? p.status === 'todo' && !p.cancelled : p.status === f.status)) && (!f.account || p.accountId === f.account) && (!f.domain || p.domain === f.domain) && (!since || f.status === 'todo' || pDate(p) >= since))
    .sort((x, y) => pDate(y).localeCompare(pDate(x)) || y.id - x.id);
}
function viewPurchases() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Purchases</h1></div></div>' + emptyAccounts(UI.view);
  const list = filtered(); const f = UI.pf;
  const pill = (key, val, label) => '<button type="button" class="pill" data-pf="' + key + '" data-val="' + val + '" aria-pressed="' + (f[key] === val) + '">' + label + '</button>';
  const byDay = {}; list.forEach(p => { const g = isSns(p) && f.kind === 'sns' ? 'due:' + (p.deliveryDate || '') : pDate(p); (byDay[g] ||= []).push(p); });
  const allSel = list.length && list.every(p => UI.selected.has(p.id));
  const sel = [...UI.selected].map(id => S.purchases.find(p => p.id === id)).filter(Boolean);
  return '<div class="page-head"><div><h1 class="page-title">Purchases</h1><p class="page-sub">Every order HubAIO has read from your accounts. Send or copy them into your sheet in your own column layout.</p></div><div class="row"><button type="button" data-menu="sheet">Sheet setup' + (S.sheet.layout ? '' : ' <span class="chip brass">Not set</span>') + '</button><button type="button" data-act="import">Paste sync</button></div></div>' +
    '<div class="filters">' + pill('kind', '', 'All types') + pill('kind', 'oneoff', 'A2A one-off') + pill('kind', 'sns', 'S&amp;S') + '<span class="fsep"></span>' + pill('status', 'todo', 'To add (' + todoAll().filter(p => !f.kind || (f.kind === 'sns') === isSns(p)).length + ')') + pill('status', 'added', 'Added') + pill('status', 'all', 'All') +
      '<select id="pfAccount" aria-label="Account"><option value="">All accounts</option>' + sortedAccounts().map(a => '<option value="' + esc(a.id) + '"' + (f.account === a.id ? ' selected' : '') + '>' + esc(a.label) + '</option>').join('') + '</select>' +
      (() => { const ads = [...new Set(S.purchases.map(p => p.address && p.address.line1).filter(Boolean))].sort(); return ads.length ? '<select id="pfAddr" aria-label="Delivery address"><option value="">All addresses</option>' + ads.map(x => '<option' + (f.addr === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>' : ''; })() +
      '<select id="pfDomain" aria-label="Domain"><option value="">All domains</option>' + DOM_KEYS.map(k => '<option value="' + k + '"' + (f.domain === k ? ' selected' : '') + '>amazon.' + DOMS[k].tld + '</option>').join('') + '</select>' +
      (f.status !== 'todo' ? '<select id="pfRange" aria-label="Period"><option value="1"' + (f.range === '1' ? ' selected' : '') + '>Today</option><option value="7"' + (f.range === '7' ? ' selected' : '') + '>Last 7 days</option><option value="30"' + (f.range === '30' ? ' selected' : '') + '>Last 30 days</option><option value="all"' + (f.range === 'all' ? ' selected' : '') + '>Everything</option></select>' : '') +
    '</div>' +
    (UI.copied ? '<div class="inline-confirm"><span>Copied ' + plural(UI.copied.rows, 'row') + ' from ' + plural(UI.copied.ids.length, 'order') + '. Paste into your sheet, then:</span><button class="small primary" type="button" data-act="mark-copied">Mark ' + UI.copied.ids.length + ' as added</button><button class="small ghost" type="button" data-act="dismiss-copied">Not yet</button></div>' : '') +
    '<section class="panel">' + (list.length ? '<div class="panel-hd"><label class="row" style="gap:10px;cursor:pointer"><input type="checkbox" id="selAll"' + (allSel ? ' checked' : '') + '><span class="dim">Select all ' + list.length + '</span></label></div>' +
      Object.entries(byDay).map(([d, ps]) => '<div class="label" style="padding:10px 18px 6px;border-top:1px solid var(--line)">' + (d.startsWith('due:') ? 'S&amp;S · due ' + (d.slice(4) ? fmtDay(d.slice(4)) : 'date not read') : fmtDayLong(d)) + ' · ' + plural(ps.length, 'order') + '</div>' + ps.map(p => orderRow(p, { check: true, showAccount: true })).join('')).join('') :
      '<div class="empty"><strong>' + (f.status === 'todo' ? 'Nothing to add' : 'No orders here') + '</strong><span>' + (f.status === 'todo' ? 'Every order HubAIO has found is in your sheet.' : 'Try another account, domain or period.') + '</span></div>') + '</section>' +
    (sel.length ? '<div class="bulk"><span><strong>' + sel.length + '</strong> selected</span><div class="row">' + (S.sheet.url && S.sheet.tab ? '<button class="primary small" type="button" data-act="send-sheet">Send to sheet</button><button class="small" type="button" data-act="copy-rows">Copy for sheet</button>' : '<button class="primary small" type="button" data-act="copy-rows">Copy for sheet</button>') + '<button class="small" type="button" data-act="bulk" data-status="added">Mark added</button>' + (f.status === 'todo' ? '<button class="small ghost" type="button" data-act="bulk" data-status="ignored">Ignore</button>' : '<button class="small ghost" type="button" data-act="bulk" data-status="todo">Back to to-add</button>') + '</div></div>' : '');
}

// ---------- sheet layout: which column each piece of data goes into ----------
const FIELDS = [
  ['title', 'Product title'], ['asin', 'ASIN'], ['qty', 'Quantity'], ['cog', 'Cost per unit (COG)'], ['lineTotal', 'Total for the item'], ['orderTotal', 'Whole order total'],
  ['date', 'Date ordered'], ['delivery', 'Delivery date'], ['address', 'Delivery address (line 1)'], ['retailer', 'Retailer'], ['store', 'Store (.co.uk, .es…)'], ['card', 'Payment card'], ['email', 'Account email'], ['account', 'Account (short name, e.g. Graver)'],
  ['orderId', 'Order number'], ['promo', 'Promotion on the order'], ['shipping', 'Delivery charge (before VAT)'], ['url', 'Product link'], ['currency', 'Currency'], ['listPrice', 'Amazon listed price'], ['sku', 'SKU (your listing\'s SKU, from Listings)'],
  ['deliverTo', 'Deliver to (name)'], ['addressFull', 'Delivery address (full)'], ['arriving', 'Arriving (text, e.g. "Arriving 18 November")'], ['soldBy', 'Sold by'], ['itemsInOrder', 'Items in the order'], ['flags', 'Flags (full price, over limit, card not read)'],
  ['invLink', 'Add to Inventory link (Seller Central)'], ['sasLink', 'SellerAmp link']
];
const PRESETS = {
  master: { label: 'Master sheet (A–O)', map: { title: 3, asin: 4, date: 6, retailer: 7, qty: 8, lineTotal: 9, cog: 10, card: 11, url: 14, orderId: 15 } },
  percy: { label: 'Prep Extractor layout (A–R)', map: { deliverTo: 1, address: 2, addressFull: 3, arriving: 4, date: 5, orderId: 6, asin: 7, invLink: 8, title: 9, qty: 10, listPrice: 11, orderTotal: 12, lineTotal: 13, cog: 14, soldBy: 15, itemsInOrder: 16, flags: 17, sasLink: 18 } },
  simple: { label: 'Simple', map: { date: 1, store: 2, email: 3, orderId: 4, asin: 5, title: 6, qty: 7, cog: 8, lineTotal: 9, currency: 10, card: 11 } }
};
const colName = n => { let s2 = ''; while (n > 0) { const m = (n - 1) % 26; s2 = String.fromCharCode(65 + m) + s2; n = Math.floor((n - 1) / 26); } return s2; };
const layoutOf = () => S.sheet.layout || { map: PRESETS.simple.map, preset: 'simple', dateFormat: 'dmy', retailer: 'name', money: 'native' };
// Cost per unit uses the order's real total (after promos and business discounts), shared across its items
function itemValues(p, L) {
  const a = S.accounts.get(p.accountId) || {}; const items = (p.items && p.items.length) ? p.items : [{ title: '', asin: '', qty: 1, unitPrice: null }];
  const allPriced = items.every(i => i.unitPrice != null);
  const base = items.map(i => (allPriced ? i.unitPrice : 1) * (i.qty || 1)); const sumBase = base.reduce((x, y) => x + y, 0) || 1;
  const d = parseDay(pDate(p));
  const date = d ? (L.dateFormat === 'iso' ? isoDay(d) : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear()) : '';
  const conv = L.money === 'gbp' && p.currency === 'EUR'; const cur = conv ? 'GBP' : p.currency;
  const amt = v => v == null || !isFinite(v) ? '' : Math.round((conv ? toGbp(v, 'EUR') : v) * 100) / 100;
  const yymmdd = d ? String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') : '';
  return items.map((i, n) => {
    const q = i.qty || 1; const line = p.total != null ? p.total * base[n] / sumBase : (i.unitPrice != null ? i.unitPrice * q : null);
    const dd = parseDay(p.deliveryDate); const delivery = dd ? (L.dateFormat === 'iso' ? isoDay(dd) : String(dd.getDate()).padStart(2, '0') + '/' + String(dd.getMonth() + 1).padStart(2, '0') + '/' + dd.getFullYear()) : '';
    return { address: p.address ? p.address.line1 : '', delivery, title: i.title || '', asin: i.asin || '', qty: q, cog: line != null ? amt(line / q) : '', lineTotal: amt(line), orderTotal: amt(p.total), date,
      retailer: 'Amazon ' + DOMS[p.domain].code, store: DOMS[p.domain].name,
      card: p.card && p.card.last4 ? ((p.card.brand || 'Card') + ' ' + p.card.last4) : '', email: a.email || '', account: shortName(a), orderId: p.orderId, _accountId: p.accountId, _date: pDate(p) || '', _dd: p.deliveryDate || '', _line: line, _conv: conv,
      url: i.asin ? 'https://www.amazon.' + DOMS[p.domain].tld + '/dp/' + i.asin : '', currency: cur, listPrice: amt(i.unitPrice), sku: i.asin ? ((S.skus && S.skus[i.asin] && S.skus[i.asin].sku) || (yymmdd ? yymmdd + '-' + i.asin : '')) : '', promo: p.promo != null ? amt(p.promo) : '', shipping: p.shipping != null ? amt(p.shipping) : '',
      deliverTo: (p.address && p.address.name) || a.email || a.label || 'Amazon order', /* Prep triage only counts rows with column A filled */ addressFull: p.address ? (p.address.full || p.address.line1 || '') : '',
      arriving: p.delivered ? 'Delivered' : dd ? 'Arriving ' + dd.getDate() + ' ' + dd.toLocaleDateString('en-GB', { month: 'long' }) : 'No estimate shown',
      soldBy: i.soldBy || '', itemsInOrder: items.length, flags: [...orderProblems(p).map(x => x.type), p.card && p.card.last4 ? '' : 'card-not-read', allPriced ? '' : 'price-not-read'].filter(Boolean).join('|'),
      invLink: i.asin ? '=HYPERLINK("https://sellercentral.amazon.co.uk/product-search/search?q=' + i.asin + '","' + i.asin + '")' : '',
      sasLink: i.asin ? '=HYPERLINK("https://sas.selleramp.com/sas/lookup?search_term=' + i.asin + '&asin=' + i.asin + (line != null ? '&sas_cost_price=' + (Math.round((conv ? toGbp(line, 'EUR') : line) / q * 100) / 100).toFixed(2) : '') + '&src=ext","SAS")' : '',
      _key: p.orderId + '|' + (i.asin || n) };
  });
}
// "graver-polls0b@icloud.com" -> "Graver", "things_rewrite03@…" -> "Things"; accounts without an email keep their name
function shortName(a) {
  if (!a) return ''; const local = String(a.email || '').split('@')[0];
  const w = local.split(/[^A-Za-z0-9]+/).find(x => /[A-Za-z]{2}/.test(x)) || ''; // keep digits so testemail1 and testemail2 stay different
  return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : (a.label || '');
}
// Prep run: the same item bought on several accounts becomes one row, quantities and totals added up
const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
function combineValues(vals) {
  const groups = new Map(); const out = [];
  for (const v of vals) { if (!v.asin) { out.push(v); continue; } const k = v.asin + '|' + v.currency; if (!groups.has(k)) { groups.set(k, []); out.push(k); } groups.get(k).push(v); }
  const uniq = (xs, sep = ', ') => [...new Set(xs.filter(Boolean))].join(sep);
  return out.map(k => {
    if (typeof k !== 'string') return k; const g = groups.get(k); if (g.length === 1) return g[0];
    const byDate = [...g].sort((x, y) => (x._date || '9').localeCompare(y._date || '9')); const first = byDate[0];
    const byDue = [...g].sort((x, y) => (x._dd || '9').localeCompare(y._dd || '9'))[0];
    const qty = g.reduce((n, v) => n + (v.qty || 0), 0);
    const priced = g.every(v => v.lineTotal !== '' && v.lineTotal != null); const total = priced ? Math.round(g.reduce((n, v) => n + (+v.lineTotal || 0), 0) * 100) / 100 : '';
    const cog = priced && qty ? Math.round(total / qty * 100) / 100 : '';
    return { ...first, qty, lineTotal: total, orderTotal: total, cog,
      account: uniq(g.map(v => v.account)), email: uniq(g.map(v => v.email)), card: uniq(g.map(v => v.card)), orderId: uniq(g.map(v => v.orderId)),
      address: uniq(g.map(v => v.address), ' / '), addressFull: uniq(g.map(v => v.addressFull), ' / '), deliverTo: uniq(g.map(v => v.deliverTo), ' / '),
      delivery: byDue.delivery, arriving: byDue.arriving, itemsInOrder: g.length, soldBy: uniq(g.map(v => v.soldBy)),
      promo: g.every(v => v.promo === '') ? '' : Math.round(g.reduce((n, v) => n + (+v.promo || 0), 0) * 100) / 100,
      shipping: g.every(v => v.shipping === '') ? '' : Math.round(g.reduce((n, v) => n + (+v.shipping || 0), 0) * 100) / 100,
      flags: uniq(g.flatMap(v => String(v.flags || '').split('|')), '|'),
      sasLink: first.asin ? '=HYPERLINK("https://sas.selleramp.com/sas/lookup?search_term=' + first.asin + '&asin=' + first.asin + (cog !== '' ? '&sas_cost_price=' + cog.toFixed(2) : '') + '&src=ext","SAS")' : '',
      _keys: g.map(v => v._key), _key: 'stack|' + first.asin + '|' + fnv(g.map(v => v._key).sort().join(',')), _stack: g.length };
  });
}
function valuesToRows(vals, L) { const max = Math.max(...Object.values(L.map)); return vals.map(v => { const row = new Array(max).fill(''); for (const [f, c] of Object.entries(L.map)) row[c - 1] = v[f] ?? ''; row._key = v._key; return row; }); }
function sheetRows(p, L = layoutOf()) {
  const max = Math.max(...Object.values(L.map));
  return itemValues(p, L).map(v => { const row = new Array(max).fill(''); for (const [f, c] of Object.entries(L.map)) row[c - 1] = v[f] ?? ''; row._key = v._key; return row; });
}
const tsv = rows => rows.map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');


// ---------- S&S / spend / accounts ----------
// ---------- Subscribe & Save: each account's next delivery, item by item ----------
const SNSU = () => (UI.snsu ||= { data: null, at: 0, busy: false, err: '', f: 'week', open: {}, rowOpen: {} });
const snsGroupFor = (accId, dom) => { const o = SNSU(); snsuLoad(); return o.data ? o.data.groups.filter(g => g.accountId === accId && g.domain === dom).sort((x, y) => String(x.lock || '9').localeCompare(String(y.lock || '9')))[0] || null : null; };
const sasUrl = i => 'https://sas.selleramp.com/sas/lookup?search_term=' + i.asin + (i.cog != null ? '&sas_cost_price=' + (+i.cog).toFixed(2) : ''); // SellerAmp with the true COG per unit filled in
function snsDetail(r, g) { // the drop-down under one account's row: what's in its next delivery, with COG, and Skip / Cancel per item
  const o = SNSU(); if (!o.data) return '<p class="dim" style="margin:8px 0">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  if (!g) return '<p class="dim" style="margin:8px 0">No item list for this delivery yet. It appears after this account next syncs with HubAIO 2.10 or later.</p>';
  const c = DOMS[g.domain].ccy; const live = g.items.filter(i => !i.gone);
  const units = live.reduce((t, i) => t + (i.qty || 0), 0); const noQty = live.filter(i => !i.qty).length; const costed = live.filter(i => i.cog != null && i.qty); const tot = costed.reduce((t, i) => t + i.cog * i.qty, 0);
  const st = a => { const t = ACT_TXT[a.status] || [a.status, '']; return '<span class="cal-p ' + (t[1] === 'ok' ? 'ok' : t[1] === 'crit' ? 'crit' : 'brass') + '" title="' + esc(a.message) + '">' + (a.kind === 'sns_cancel' ? 'Cancel: ' : 'Skip: ') + t[0] + '</span>'; };
  const busy = a => a && ['queued', 'working', 'done', 'requested'].includes(a.status);
  return '<div class="snsx-in"><div class="snsx-hd"><b>Next delivery</b> <span class="dim">· edit by ' + (g.lock ? fmtDay(g.lock) : '?') + ' · arrives ' + (g.arrive ? fmtDay(g.arrive) : '?') + '</span>' + (g.read ? ' <span class="faint" style="font-size:11.5px;margin-left:8px" title="How HubAIO read this delivery on its last sync">last read ' + fmtAgo(g.read.at) + ' · HubAIO ' + esc(g.read.v || '?') + ' · ' + (g.read.via === 'tiles' ? g.read.tiles + ' tiles, ' + g.read.ids + ' with IDs, ' + g.read.qty + ' with qty' : 'basic read (' + g.read.asins + ' items, no qty)') + '</span>' : '') + '</div>' +
    '<table class="pv-tbl snsu-tbl"><thead><tr><th>Item</th><th>Check</th><th class="r">Qty</th><th class="r" title="True cost per unit from your latest order of it: order total shared by price, after promotions">COG / unit</th><th class="r">COG total</th><th class="r" title="Item price on your latest order of it, before any promotion or Subscribe &amp; Save discount: the price Amazon now is compared with">Order price</th><th class="r" title="Amazon\'s own price, from the Amazon watch. Green: lower than your order price, so editing the order would save you money">Amazon now</th><th></th></tr></thead><tbody>' +
    g.items.map(i => '<tr class="' + (i.gone ? 'pv-done' : '') + '"><td><div class="pv-title">' + esc(i.title || 'Item') + '</div><a class="num dim" href="https://www.amazon.' + DOMS[g.domain].tld + '/dp/' + i.asin + '" target="_blank" rel="noopener">' + i.asin + '</a>' + copyIco(i.asin) + (i.promo ? ' <span class="cal-p ok" title="Promotion seen by the Amazon watch">' + esc(i.promo.slice(0, 40)) + '</span>' : '') + '</td>' +
      '<td><a class="btn small" href="' + sasUrl(i) + '" target="_blank" rel="noopener" title="Opens SellerAmp with this ASIN' + (i.cog != null ? ' and its COG per unit (' + i.cog.toFixed(2) + ') filled in' : '') + '">SAS ↗</a></td>' +
      '<td class="r num">' + (i.qty ? '×' + i.qty : '<span class="dim" title="HubAIO didn\'t read the quantity for this item">?</span>') + '</td><td class="r num">' + (i.cog != null ? money(i.cog, 'GBP', 2) + (i.cogOther ? ' <span class="dim" title="From another account\'s order: this account hasn\'t ordered it yet">*</span>' : '') : '<span class="dim">–</span>') + '</td><td class="r num">' + (i.cog != null && i.qty ? money(i.cog * i.qty, 'GBP', 2) : '<span class="dim">–</span>') + '</td><td class="r num">' + (i.lastPrice != null ? money(i.lastPrice, c, 2) : '<span class="dim">–</span>') + '</td><td class="r num">' + (i.amazonNow != null ? (i.lastPrice != null && i.amazonNow < i.lastPrice - 0.004 ? '<b class="ok-t" title="' + money(i.lastPrice - i.amazonNow, c, 2) + ' a unit below your order price">' + money(i.amazonNow, c, 2) + ' ↓</b>' : money(i.amazonNow, c, 2)) : '<span class="dim">–</span>') + '</td>' +
      '<td class="pv-act">' + (i.action ? st(i.action) + (i.action.status === 'queued' ? ' <button type="button" class="small ghost" data-snsact="undo" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '">Undo</button>' : '') : '') +
      (i.noId ? '<span class="dim" style="font-size:12px" title="HubAIO 2.15 or later reads this item\'s ID so it can be skipped from here">Skip in Open S&amp;S ↗</span>' : !i.gone && !busy(i.action) ? '<button type="button" class="small" data-snsact="skip" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '" data-t="' + esc(i.title || i.asin) + '" data-who="' + esc(g.name) + '">Skip</button><button type="button" class="small danger-ghost" data-snsact="cancel" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '" data-t="' + esc(i.title || i.asin) + '" data-who="' + esc(g.name) + '">Cancel sub</button>' : '') + '</td></tr>').join('') +
    '</tbody><tfoot><tr><td><b>' + plural(live.length, 'item') + '</b></td><td></td><td class="r num"><b>×' + units + (noQty ? ' + ' + noQty + ' ?' : '') + '</b></td><td></td><td class="r num"><b>' + (costed.length ? money(tot, 'GBP', 2) : '–') + '</b>' + (costed.length < live.length ? ' <span class="dim" title="Items with no order to cost them from">+ ' + (live.length - costed.length) + ' not costed</span>' : '') + '</td><td></td><td></td><td></td></tr></tfoot></table></div>';
}
async function snsuLoad(force) { const o = SNSU(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/sns/upcoming'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'sns') render(); }
function snsUpcomingPanel() {
  const o = SNSU(); snsuLoad(); const d = o.data;
  const hd = '<div class="panel-hd"><h2>Upcoming deliveries</h2><span class="dim" style="font-size:12.5px">From each account\'s last sync · Skip or Cancel is done by HubAIO in that account\'s profile, after you confirm here</span></div>';
  if (!d) return '<section class="panel">' + hd + '<div class="panel-bd"><p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p></div></section>';
  const today = isoDay(new Date()); const wk = isoDay(new Date(Date.now() + 7 * 864e5));
  const inF = g => o.f === 'all' || (o.f === 'today' ? g.lock && g.lock <= today : !g.lock || g.lock <= wk);
  const gs = d.groups.filter(inF);
  const chips = '<div class="cp-chips" style="margin:0 0 12px">' + [['today', 'Edit by today'], ['week', 'Edit by within 7 days'], ['all', 'All']].map(([k, l]) => '<button type="button" class="cp-chip' + (o.f === k ? ' on' : '') + '" data-snsf="' + k + '">' + l + ' <span class="dim">' + d.groups.filter(g => k === 'all' || (k === 'today' ? g.lock && g.lock <= today : !g.lock || g.lock <= wk)).length + '</span></button>').join('') + '</div>';
  const st = a => { const t = ACT_TXT[a.status] || [a.status, '']; return '<span class="cal-p ' + (t[1] === 'ok' ? 'ok' : t[1] === 'crit' ? 'crit' : 'brass') + '" title="' + esc(a.message) + '">' + (a.kind === 'sns_cancel' ? 'Cancel: ' : 'Skip: ') + t[0] + '</span>'; };
  const item = (g, i) => { const c = DOMS[g.domain].ccy;
    return '<tr class="' + (i.gone ? 'pv-done' : '') + '"><td><div class="pv-title">' + esc(i.title || 'Item') + '</div><a class="num dim" href="https://www.amazon.' + DOMS[g.domain].tld + '/dp/' + i.asin + '" target="_blank" rel="noopener">' + i.asin + '</a>' + copyIco(i.asin) + (i.promo ? ' <span class="cal-p ok" title="Amazon promotion seen by the Amazon watch">' + esc(i.promo.slice(0, 40)) + '</span>' : '') + '</td>' +
      '<td><a class="btn small" href="' + sasUrl(i) + '" target="_blank" rel="noopener" title="Opens SellerAmp with this ASIN' + (i.cog != null ? ' and its COG per unit (' + i.cog.toFixed(2) + ') filled in' : '') + '">SAS ↗</a></td>' +
      '<td class="r num">×' + i.qty + '</td><td class="r num">' + (i.lastPrice != null ? money(i.lastPrice, c, 2) : '<span class="dim">–</span>') + '</td><td class="r num">' + (i.amazonNow != null ? money(i.amazonNow, c, 2) : '<span class="dim">–</span>') + '</td>' +
      '<td class="pv-act">' + (i.action ? st(i.action) + (i.action.status === 'queued' ? ' <button type="button" class="small ghost" data-snsact="undo" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '">Undo</button>' : '') + (i.gone || ['queued', 'working', 'done', 'requested'].includes(i.action.status) ? '' : ' ')
        : '') + (!i.gone && (!i.action || !['queued', 'working', 'done', 'requested'].includes(i.action.status)) ? '<button type="button" class="small" data-snsact="skip" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '" data-t="' + esc(i.title || i.asin) + '" data-who="' + esc(g.name) + '">Skip</button><button type="button" class="small danger-ghost" data-snsact="cancel" data-acc="' + esc(g.accountId) + '" data-sid="' + esc(i.sid) + '" data-t="' + esc(i.title || i.asin) + '" data-who="' + esc(g.name) + '">Cancel sub</button>' : '') + '</td></tr>'; };
  const card = g => { const k = g.accountId + '|' + g.domain + '|' + g.lock; const live = g.items.filter(i => !i.gone); const units = live.reduce((n, i) => n + i.qty, 0); const est = live.reduce((n, i) => n + (i.lastPrice != null ? i.lastPrice * i.qty : 0), 0);
    const urgent = g.lock && g.lock <= today; const open = o.open[k] ?? (g.lock && g.lock <= isoDay(new Date(Date.now() + 2 * 864e5)));
    return '<details class="snsu"' + (open ? ' open' : '') + ' data-snsk="' + esc(k) + '"><summary><span class="snsu-who"><b>' + esc(g.name) + '</b> <span class="dom">' + DOMS[g.domain].name + '</span></span>' +
      '<span class="snsu-when ' + (urgent ? 'hot-t' : '') + '">Edit by ' + (g.lock ? fmtDay(g.lock) : '?') + '</span><span class="dim">arrives ' + (g.arrive ? fmtDay(g.arrive) : '?') + '</span><span class="dim">' + plural(live.length, 'item') + ' · ' + units + ' units' + (est ? ' · ≈ ' + money(est, DOMS[g.domain].ccy, 2) : '') + '</span>' +
      '<a class="btn small ghost" data-acct="' + esc(g.accountId) + '" href="' + snsUrl(g.domain) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open S&amp;S ↗</a></summary>' +
      '<div class="tablewrap"><table class="pv-tbl snsu-tbl"><thead><tr><th>Item</th><th>Check</th><th class="r">Qty</th><th class="r" title="Price per unit on your last order of it">Last paid</th><th class="r" title="Amazon\'s own price, from the Amazon watch">Amazon now</th><th></th></tr></thead><tbody>' + g.items.map(i => item(g, i)).join('') + '</tbody></table></div></details>'; };
  return '<section class="panel">' + hd + '<div class="panel-bd">' + chips + (gs.length ? gs.map(card).join('') : '<p class="dim">' + (d.groups.length ? 'Nothing due in this range.' : 'No upcoming deliveries read yet. They appear after each account syncs with HubAIO.') + '</p>') + '</div></section>';
}
document.addEventListener('click', async e => {
  const f = e.target.closest('[data-snsf]'); if (f) { SNSU().f = f.dataset.snsf; return render(); }
  const row = e.target.closest('tr[data-snsrow]'); if (row && !e.target.closest('a,button')) { const o = SNSU(); o.rowOpen[row.dataset.snsrow] = !o.rowOpen[row.dataset.snsrow]; return render(); }
  const b = e.target.closest('[data-snsact]'); if (!b) return; e.preventDefault();
  const mode = b.dataset.snsact;
  if (mode !== 'undo' && !confirm((mode === 'cancel' ? 'Cancel the subscription for ' : 'Skip the next delivery of ') + b.dataset.t + ' on ' + b.dataset.who + '?\n\nHubAIO does it in that account\'s profile and checks it worked.')) return;
  b.disabled = true;
  try { await api('POST', '/api/sns/item', { accountId: b.dataset.acc, sid: b.dataset.sid, mode }); toast(mode === 'undo' ? 'Removed from the queue' : 'Queued. HubAIO does it next time that profile checks in (about a minute if it\'s open).'); SNSU().at = 0; snsuLoad(true); } catch (err) { toast(err.message); b.disabled = false; }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details[data-snsk]')) SNSU().open[d.dataset.snsk] = d.open; }, true);
function viewSns() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Subscribe &amp; Save</h1></div></div>' + emptyAccounts(UI.view);
  const rows = rowsSns();
  return '<div class="page-head"><div><h1 class="page-title">Accounts</h1><p class="page-sub">One row per account and store: the next Subscribe &amp; Save delivery, the last day you can edit it, and live subscriptions. Click a row to see what\'s coming, with quantities and COG.</p></div>' + headActions() + '</div>' + snsToolsPanel() +
    '<section class="panel"><div class="panel-hd"><h2>Live subscriptions</h2><span class="dim" style="font-size:12.5px">' + plural(rows.reduce((s2, r) => s2 + (r.subs || 0), 0), 'subscription') + ' to cancel</span></div><div class="panel-bd">' +
      (liveByAccount().length ? '<div class="live-list">' + liveByAccount().map(x => '<div class="live-row"><div class="sub-line"><span class="a-mail">' + esc(who(x.a)) + '</span> <span class="sub-n">(' + x.total + ' live)</span></div><div class="row" style="gap:6px">' + Object.entries(x.per).map(([k, n]) => '<a class="a-dom" data-acct="' + esc(x.a.id) + '" href="' + snsUrl(k) + '" target="_blank" rel="noopener" title="Open Subscribe &amp; Save on amazon.' + DOMS[k].tld + '">' + DOMS[k].name + ' <b class="num">' + n + '</b></a>').join('') + '</div></div>').join('') + '</div>' : '<div class="dim">No live subscriptions on any account.</div>') +
    '</div></section>' +
    '<section class="panel tablewrap stack"><table><thead><tr><th>Account email</th><th>Store</th><th class="r">Live subs</th><th>Last day to edit</th><th>Countdown</th><th>Next delivery</th><th>Synced</th><th></th></tr></thead><tbody>' +
    rows.map(r => { const k = r.a.id + '|' + r.k; const open = !!SNSU().rowOpen[k]; const g = snsGroupFor(r.a.id, r.k); const n = g ? g.items.filter(i => !i.gone).length : 0;
      return '<tr class="snsr' + (open ? ' on' : '') + '" data-snsrow="' + esc(k) + '" title="Click to see what\'s in the next delivery"><td><div class="a-mail"><span class="snsr-chev">' + (open ? '▾' : '▸') + '</span> ' + esc(who(r.a)) + (g ? ' <span class="cal-p brass" style="font-size:11px">' + plural(n, 'item') + ' · ' + g.items.filter(i => !i.gone).reduce((t, i) => t + (i.qty || 0), 0) + ' units' + (g.items.some(i => !i.gone && !i.qty) ? '+' : '') + '</span>' : '') + '</div>' + (r.a.email ? '<div class="faint" style="font-size:12px">' + esc(r.a.label) + '</div>' : '') + '</td><td data-l="Store"><span class="dom">' + DOMS[r.k].name + '</span></td><td class="r full" data-l="Live subs">' + subsChip(r) + '</td><td data-l="Last day to edit">' + (r.lock ? fmtDay(r.lock) : '<span class="faint">–</span>') + (r.overridden ? ' <span class="faint">(manual)</span>' : '') + '</td><td data-l="Countdown">' + lockChip(r) + '</td><td data-l="Next delivery">' + (r.e && r.e.nextDelivery ? fmtDay(r.e.nextDelivery) : '<span class="faint">–</span>') + '</td><td class="dim" data-l="Synced">' + (r.e ? fmtAgo(r.e.subsSyncedAt || r.e.syncedAt) : 'never') + '</td><td class="r"><a class="btn small" data-acct="' + esc(r.a.id) + '" href="' + snsUrl(r.k) + '" target="_blank" rel="noopener">Open S&amp;S ↗</a></td></tr>' + (open ? '<tr class="snsx"><td colspan="8">' + snsDetail(r, g) + '</td></tr>' : ''); }).join('') +
    '</tbody></table></section>';
}
function viewSpend() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Spend</h1></div></div>' + emptyAccounts(UI.view);
  const months = []; const d = new Date(); for (let i = 5; i >= 0; i--) months.push(monthKey(new Date(d.getFullYear(), d.getMonth() - i, 1)));
  // built from the orders HubAIO has read (cancelled and returned orders left out), the same source as the league,
  // so an account with more orders than one sync can page through still adds up
  const lines = sortedAccounts().map(a => { const vals = months.map(m => { let v = 0, any = false; const per = {}; for (const r of S.cardSpend || []) { if (r.acct !== a.id || r.month !== m) continue; any = true; v += toGbp(r.total, r.currency); per[r.dom] = (per[r.dom] || 0) + r.total; } return { v, any, parts: Object.entries(per).map(([k, n]) => DOMS[k].name + ' ' + money(n, DOMS[k].ccy)) }; }); return { a, vals, total: vals.reduce((s, x) => s + x.v, 0) }; });
  const max = Math.max(1, ...lines.map(l => l.total)); const colTot = months.map((_, i) => lines.reduce((s, l) => s + l.vals[i].v, 0));
  const mName = m => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
  return '<div class="page-head"><div><h1 class="page-title">Spend</h1><p class="page-sub">Six months of orders HubAIO has read, cancelled and returned orders left out. Euro spend converted at £' + S.settings.eurGbp + ' per €; hover a figure for the original currency.</p></div>' + headActions() + '</div>' + cardSpendHtml(months, mName) +
    '<section class="panel tablewrap"><table><thead><tr><th>Account</th>' + months.map(m => '<th class="r">' + mName(m) + '</th>').join('') + '<th class="r">6 months</th></tr></thead><tbody>' +
    lines.map(l => '<tr><td class="acct-name">' + esc(l.a.label) + '</td>' + l.vals.map(x => '<td class="r num" title="' + esc(x.parts.join(' · ')) + '">' + (x.any ? money(x.v) : '<span class="faint">–</span>') + '</td>').join('') + '<td class="r num"><strong>' + money(l.total) + '</strong><div class="bar" style="width:' + Math.round(l.total / max * 100) + '%"></div></td></tr>').join('') +
    '</tbody><tfoot><tr><td class="label">All accounts</td>' + colTot.map(v => '<td class="r num">' + money(v) + '</td>').join('') + '<td class="r num">' + money(colTot.reduce((a, b) => a + b, 0)) + '</td></tr></tfoot></table></section>';
}
function cardSpendHtml(months, mName) { // league: which account + card spends most, and where
  const per = UI.leaguePer || 6; const keep = months.slice(-per);
  const rows = {};
  for (const r of S.cardSpend || []) {
    if (!keep.includes(r.month)) continue;
    const k = r.acct + '|' + r.last4; const x = rows[k] ||= { acct: r.acct, last4: r.last4, brand: r.brand || '', total: 0, orders: 0, dom: {}, m: {} };
    const v = toGbp(r.total, r.currency); x.total += v; x.orders += r.orders; x.dom[r.dom] = (x.dom[r.dom] || 0) + v; x.m[r.month] = (x.m[r.month] || 0) + v; if (r.brand) x.brand = r.brand;
  }
  const list = Object.values(rows).filter(x => x.total > 0).sort((a, b) => b.total - a.total);
  const tabs = '<div class="seg" role="tablist">' + [[1, 'This month'], [3, '3 months'], [6, '6 months']].map(([n, t]) => '<button type="button" aria-selected="' + (per === n) + '" data-league="' + n + '">' + t + '</button>').join('') + '</div>';
  const head = '<div class="panel-hd"><div><h2>Spend league</h2><span class="dim" style="font-size:12.5px">Which account and card spends most, and the store it spends most on · cancelled orders left out · € at £' + S.settings.eurGbp + '</span></div>' + tabs + '</div>';
  if (!list.length) return '<section class="panel league">' + head + '<div class="empty" style="padding:20px"><span>The league fills up as HubAIO reads your orders. It only counts orders read since it was installed.</span></div></section>';
  const max = list[0].total; const grand = list.reduce((s2, x) => s2 + x.total, 0);
  const cards = {}; list.forEach(x => { if (x.last4 !== '?') cards[x.last4] = (cards[x.last4] || 0) + x.total; });
  const topCard = Object.entries(cards).sort((a, b) => b[1] - a[1])[0];
  const domTot = {}; list.forEach(x => Object.entries(x.dom).forEach(([k, v]) => domTot[k] = (domTot[k] || 0) + v)); const topDom = Object.entries(domTot).sort((a, b) => b[1] - a[1])[0];
  const kpis = '<div class="league-kpis"><div><span>Total</span><b class="num">' + money(grand) + '</b><i>' + plural(list.reduce((s2, x) => s2 + x.orders, 0), 'order') + '</i></div><div><span>Top spender</span><b>' + esc(who(S.accounts.get(list[0].acct) || { label: '?' })) + '</b><i class="num">' + money(list[0].total) + ' · ' + Math.round(list[0].total / grand * 100) + '% of all spend</i></div>' + (topCard ? '<div><span>Busiest card</span><b class="num">·' + esc(topCard[0]) + '</b><i class="num">' + money(topCard[1]) + '</i></div>' : '') + (topDom ? '<div><span>Busiest store</span><b>' + DOMS[topDom[0]].name + '</b><i class="num">' + money(topDom[1]) + '</i></div>' : '') + '</div>';
  return '<section class="panel league">' + head + kpis + '<ol class="league-list">' + list.map((x, i) => {
    const a = S.accounts.get(x.acct) || { label: 'Deleted account' }; const doms = Object.entries(x.dom).sort((p, q) => q[1] - p[1]); const [tk, tv] = doms[0];
    const odd = x.last4 !== '?' && a.card && a.card.last4 && a.card.last4 !== x.last4;
    return '<li class="lg-row' + (i < 3 ? ' top' + (i + 1) : '') + '"' + (S.accounts.has(x.acct) ? ' data-open="' + esc(x.acct) + '" tabindex="0" role="button"' : '') + '>' +
      '<span class="lg-rank">' + (i + 1) + '</span>' +
      '<div class="lg-who"><div class="a-mail">' + esc(who(a)) + '</div><div class="lg-sub"><span class="card-chip' + (odd ? ' bad' : '') + '" title="' + (odd ? 'Not the usual card saved for this account' : '') + '"><i></i>' + (x.last4 === '?' ? 'Card not read' : esc((x.brand || 'Card') + ' ·' + x.last4)) + '</span><span class="faint">' + plural(x.orders, 'order') + '</span></div></div>' +
      '<div class="lg-dom"><span class="a-dom">' + DOMS[tk].name + '</span><span class="num">' + money(tv) + '</span><span class="faint">' + Math.round(tv / x.total * 100) + '% of its spend</span>' + (doms.length > 1 ? '<span class="lg-more" title="' + esc(doms.slice(1).map(([k, v]) => DOMS[k].name + ' ' + money(v)).join(' · ')) + '">+' + (doms.length - 1) + ' store' + (doms.length > 2 ? 's' : '') + '</span>' : '') + '</div>' +
      '<div class="lg-total"><b class="num">' + money(x.total) + '</b><div class="lg-bar"><i style="width:' + Math.max(3, Math.round(x.total / max * 100)) + '%"></i></div></div></li>';
  }).join('') + '</ol></section>';
}
function acctStats(a) {
  const one = todo().filter(p => p.accountId === a.id), sns = todoSns().filter(p => p.accountId === a.id);
  const subs = (a.domains || []).reduce((s2, k) => s2 + ((syncOf(a, k) || {}).liveSubs || 0), 0);
  const issues = (a.domains || []).filter(k => { const e = syncOf(a, k); return e && e.status && e.status !== 'ok'; });
  return { one, sns, subs, issues, h: accountHealth(a), ei: emailIssue(a) };
}
function viewAccounts() {
  if (!S.accounts.size) return '<div class="page-head"><div><h1 class="page-title">Accounts</h1></div></div>' + emptyAccounts(UI.view);
  return '<div class="page-head"><div><h1 class="page-title">Accounts</h1><p class="page-sub">' + plural(S.accounts.size, 'account') + '. Open an account to sync each store, sign in, see its orders and manage its details.</p></div>' + headActions('<button type="button" data-act="import">Paste sync</button>') + '</div><div class="cards">' + sortedAccounts().map(a => {
    const x = acctStats(a); const r = reqState(a);
    return '<article class="acard clickable" data-open="' + esc(a.id) + '" tabindex="0" role="button" aria-label="Open ' + esc(who(a)) + '">' +
      '<div class="top"><div style="min-width:0"><div class="a-mail" style="font-size:14.5px">' + esc(who(a)) + '</div><div class="acct-name dim">' + (a.email ? esc(a.label) : '') + (a.profile ? ' · ' + esc(a.profile) : '') + '</div></div><span class="dot ' + (x.ei || x.issues.length ? 'crit' : x.h.cls) + '" style="margin-top:6px"></span></div>' +
      '<div class="dom-sync">' + (a.domains || []).map(k => { const e = syncOf(a, k); const bad = e && e.status && e.status !== 'ok'; const q = (S.requests || {})[a.id]; const r = reqState(a);
        const waiting = q && !q.doneAt && (!q.domains || q.domains.includes(k)) && r && (r.busy || /^Sync requested|^Waiting|^Not picked up/.test(r.text));
        return '<div class="ds-row' + (bad ? ' bad' : '') + '"><span class="a-dom' + (bad ? ' bad' : '') + '">' + DOMS[k].name + '</span><span class="ds-state">' + (bad ? esc(e.status === 'blocked' ? 'Robot check' : e.status === 'signed_out' ? 'Signed out' : 'Sync problem') : e && (e.ordersSyncedAt || e.syncedAt) ? 'Synced ' + fmtAgo(e.ordersSyncedAt || e.syncedAt) : 'Never synced') + '</span>' +
          '<button class="small ds-btn" type="button" data-act="force-sync" data-id="' + esc(a.id) + '" data-doms="' + k + '"' + (waiting ? ' disabled' : '') + ' title="Sync amazon.' + DOMS[k].tld + ' for this account">' + (waiting ? (r.busy ? 'Syncing…' : 'Requested') : 'Sync ' + DOMS[k].name) + '</button></div>'; }).join('') + '</div>' +
      '<div class="acard-stats"><div><b class="' + (x.one.length ? 'hot' : '') + '">' + x.one.length + '</b><span>A2A one-off to add</span></div><div><b>' + x.sns.length + '</b><span>S&amp;S to add</span></div><div><b class="' + (x.subs ? 'hot' : '') + '">' + x.subs + '</b><span>live subs</span></div></div>' +
      '<div class="acard-foot"><span class="dim">' + (r ? esc(r.text) : extHealth(a).cls === 'crit' ? '<span class="hot">' + esc(extHealth(a).text) + '</span>' : x.ei ? 'Wrong login' : x.issues.length ? x.issues.map(k => DOMS[k].name).join(' ') + ' needs attention' : x.h.last ? 'Last sync ' + fmtAgo(x.h.last) : 'Never synced') + '</span>' + (extHealth(a).cls === 'ok' ? '' : '<button type="button" class="small" data-act="connect" data-id="' + esc(a.id) + '">Connect</button>') + '<span class="open-link">Open ›</span></div></article>';
  }).join('') + '</div>';
}

// ---------- one account: click a card and it zooms up into a pop-up panel ----------
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function openAcct(id, origin) {
  const a = S.accounts.get(id); if (!a) return;
  UI.modal = id; const host = $('modalHost');
  host.innerHTML = '<div class="m-scrim" data-mclose></div><div class="m-panel" role="dialog" aria-modal="true" aria-label="' + esc(who(a)) + '"><button class="m-close" type="button" data-mclose aria-label="Close">✕</button><div class="m-body">' + accountDetail(a) + '</div></div>';
  const panel = host.querySelector('.m-panel'); const scrim = host.querySelector('.m-scrim');
  document.body.classList.add('modal-open');
  UI.modalOrigin = origin && origin.getBoundingClientRect ? origin : null;
  if (!reduceMotion()) {
    const end = panel.getBoundingClientRect(); const o = UI.modalOrigin ? UI.modalOrigin.getBoundingClientRect() : { left: end.left + end.width * .35, top: end.top + end.height * .35, width: end.width * .3, height: end.height * .3 };
    const sx = o.width / end.width, sy = o.height / end.height, dx = o.left - end.left, dy = o.top - end.top;
    panel.animate([{ transformOrigin: '0 0', transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', opacity: .4, borderRadius: '30px' }, { transformOrigin: '0 0', transform: 'none', opacity: 1, borderRadius: '20px' }], { duration: 380, easing: 'cubic-bezier(.2,.85,.25,1)' });
    host.querySelector('.m-body').animate([{ opacity: 0 }, { opacity: 0, offset: .45 }, { opacity: 1 }], { duration: 420 });
    scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    if (UI.modalOrigin) UI.modalOrigin.style.visibility = 'hidden';
  }
  setTimeout(() => { const c = host.querySelector('.m-close'); if (c) c.focus({ preventScroll: true }); }, 50);
}
function closeAcct() {
  const host = $('modalHost'); const panel = host.querySelector('.m-panel'); if (!panel) return;
  const finish = () => { host.innerHTML = ''; document.body.classList.remove('modal-open'); if (UI.modalOrigin) UI.modalOrigin.style.visibility = ''; UI.modal = null; UI.modalOrigin = null; };
  const origin = UI.modalOrigin && document.body.contains(UI.modalOrigin) ? UI.modalOrigin : null;
  if (reduceMotion() || !origin) { if (!reduceMotion()) { const an = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { duration: 180 }); an.onfinish = finish; } else finish(); return; }
  const end = panel.getBoundingClientRect(); const o = origin.getBoundingClientRect();
  host.querySelector('.m-body').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
  host.querySelector('.m-scrim').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
  const an = panel.animate([{ transformOrigin: '0 0', transform: 'none', opacity: 1 }, { transformOrigin: '0 0', transform: 'translate(' + (o.left - end.left) + 'px,' + (o.top - end.top) + 'px) scale(' + (o.width / end.width) + ',' + (o.height / end.height) + ')', opacity: .5 }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  an.onfinish = finish;
}
function refreshAcct() { // keep the open panel current when data reloads
  if (!UI.modal) return; const a = S.accounts.get(UI.modal); const body = document.querySelector('#modalHost .m-body');
  if (!a) { closeAcct(); return; } if (!body) return; const sc = body.parentElement.scrollTop; body.innerHTML = accountDetail(a); body.parentElement.scrollTop = sc;
  if (UI.modalOrigin && !document.body.contains(UI.modalOrigin)) { const n = document.querySelector('[data-open="' + CSS.escape(UI.modal) + '"].acard'); if (n) { UI.modalOrigin = n; n.style.visibility = 'hidden'; } }
}

function storeCard(a, k) {
  const e = syncOf(a, k); const st = e ? (e.status || 'ok') : 'none';
  const r = rowsSns().find(x => x.a.id === a.id && x.k === k) || {};
  const one = todo().filter(p => p.accountId === a.id && p.domain === k), sns = todoSns().filter(p => p.accountId === a.id && p.domain === k);
  const mk = monthKey(); const spend = e && (e.spend || {})[mk];
  const badge = st === 'ok' ? '<span class="chip ok">Connected</span>' : st === 'signed_out' ? '<span class="chip crit">Signed out</span>' : st === 'blocked' ? '<span class="chip crit">Robot check</span>' : st === 'error' ? '<span class="chip warn">Sync problem</span>' : '<span class="chip idle">Not synced yet</span>';
  const base = 'https://www.amazon.' + DOMS[k].tld;
  return '<section class="store' + (st === 'signed_out' || st === 'blocked' ? ' store-bad' : '') + '"><div class="store-hd"><div class="row" style="gap:10px"><span class="store-dom">' + DOMS[k].name + '</span>' + badge + '</div><span class="dim" style="font-size:12px">' + (e && (e.ordersSyncedAt || e.syncedAt) ? 'Synced ' + fmtAgo(e.ordersSyncedAt || e.syncedAt) : e && e.statusAt ? 'Checked ' + fmtAgo(e.statusAt) : 'Never synced') + '</span></div>' +
    (st === 'signed_out' ? '<p class="store-msg">' + (e && /password again|verification code/.test(e.statusMsg || '') ? esc(e.statusMsg) : 'Amazon showed a sign-in page instead of Your Orders on amazon.' + DOMS[k].tld + '. ' + (e && /HubAIO saw/.test(e.statusMsg || '') ? esc(e.statusMsg.slice(e.statusMsg.indexOf('HubAIO saw'))) : '')) + (e && e.statusAt ? ' <span class="faint">Checked ' + fmtAgo(e.statusAt) + '.</span>' : '') + '</p>' : st === 'blocked' ? '<p class="store-msg">Amazon showed a robot check. Open the store in this account\'s profile, complete it, then re-sync.</p>' : st === 'error' && e.statusMsg ? '<p class="store-msg">' + esc(e.statusMsg) + '</p>' : '') +
    (activeOtps(p => p.accountId === a.id && p.domain === k).length ? '<div class="store-otps"><span class="label">Delivery codes</span>' + activeOtps(p => p.accountId === a.id && p.domain === k).map(p => '<div class="store-otp">' + otpCode(p, 'sm') + '<span class="otp-item">' + esc(((p.items || [])[0] || {}).title || p.orderId) + '</span>' + otpWhen(p) + '</div>').join('') + '</div>' : '') +
    '<dl class="store-grid">' +
      '<div><dt>A2A one-off to add</dt><dd class="' + (one.length ? 'hot' : '') + '">' + one.length + '</dd></div>' +
      '<div><dt>S&amp;S to add</dt><dd>' + sns.length + (sns.length && sns[0].deliveryDate ? '<small>due ' + fmtDay(sns[0].deliveryDate) + '</small>' : '') + '</dd></div>' +
      '<div><dt>Live subs</dt><dd class="' + (r.subs > 0 ? 'hot' : '') + '">' + (r.subs ?? '–') + '</dd></div>' +
      '<div><dt>Last day to edit</dt><dd>' + (r.lock ? fmtDay(r.lock) + '<small>' + (r.dl === 0 ? 'today' : r.dl === 1 ? 'tomorrow' : r.dl < 0 ? 'passed' : r.dl + ' days') + '</small>' : '–') + '</dd></div>' +
      '<div><dt>Next delivery</dt><dd>' + (e && e.nextDelivery ? fmtDay(e.nextDelivery) : '–') + '</dd></div>' +
      '<div><dt>Spend this month</dt><dd>' + (spend != null ? money(spend, DOMS[k].ccy) : '–') + '</dd></div>' +
    '</dl><div class="store-actions">' + syncBtn(a, [k], 'Sync ' + DOMS[k].name, 'primary') + '<button class="small" type="button" data-act="prep-run" data-id="' + esc(a.id) + '">Prep run</button>' +
      (st === 'signed_out' || st === 'blocked' ? '<a class="btn small" href="' + base + '/gp/css/order-history" target="_blank" rel="noopener" data-acct="' + esc(a.id) + '" data-signin="' + esc(a.id) + '|' + k + '">Sign in ↗</a>' : '') +
      (one.length ? '<button class="small" type="button" data-act="review" data-id="' + esc(a.id) + '" data-dom="' + k + '" data-kind="oneoff">Review A2A one-off</button>' : '') +
      (sns.length ? '<button class="small" type="button" data-act="review" data-id="' + esc(a.id) + '" data-dom="' + k + '" data-kind="sns">Review S&amp;S</button>' : '') +
      '<a class="btn small ghost" data-acct="' + esc(a.id) + '" href="' + snsUrl(k) + '" target="_blank" rel="noopener">S&amp;S ↗</a><a class="btn small ghost" data-acct="' + esc(a.id) + '" href="' + base + '/gp/css/order-history" target="_blank" rel="noopener">Orders ↗</a></div></section>';
}
function accountDetail(a) {
  const x = acctStats(a); const r = reqState(a);
  const alerts = activeAlerts().filter(al => al.a.id === a.id);
  const recent = S.purchases.filter(p => p.accountId === a.id).slice(0, 8);
  return '<div class="acct-page">' +
    '<div class="acct-hero"><div style="min-width:0"><p class="eyebrow">' + esc(a.label) + (a.profile ? ' · ' + esc(a.profile) : '') + '</p><h1 class="acct-title">' + esc(who(a)) + '</h1>' +
      '<div class="hero-meta">' + (a.card && a.card.last4 ? '<span class="card-chip"><i></i>' + esc((a.card.brand || 'Card') + ' ·' + a.card.last4) + '</span>' : '<span class="faint">No card saved</span>') +
      '<span class="faint">Sync key</span> <span class="num">' + esc(a.id) + '</span><button class="copy" type="button" data-copy="' + esc(a.id) + '">Copy</button>' + (a.email ? '<button class="copy" type="button" data-copy="' + esc(a.email) + '">Copy email</button>' : '') + '</div>' +
      '<div class="sync-sub ' + (r ? 'r-' + r.cls : '') + '" style="margin-top:6px;font-size:13px">' + (r ? esc(r.text) : x.ei ? 'Signed in as ' + esc(x.ei.seen) + ' on ' + DOMS[x.ei.k].name + ', not this account' : x.h.last ? 'Last sync ' + fmtAgo(x.h.last) : 'Never synced. Add this sync key to HubAIO in this account\'s profile.') + '</div></div>' +
      (() => { const h = extHealth(a); return '<div class="ext-health h-' + h.cls + '"' + (h.tip ? ' title="' + esc(h.tip) + '"' : '') + '><i></i>' + esc(h.text) + (h.tip && h.cls !== 'ok' ? '<span class="ext-tip">' + esc(h.tip) + '</span>' : '') + '</div>'; })() +
      '<div class="row hero-actions">' + syncBtn(a, null, 'Sync all stores', 'primary') + (r && !r.busy && /^Sync requested|^Waiting|^Not picked up/.test(r.text) ? '<button type="button" data-act="cancel-sync" data-id="' + esc(a.id) + '">Cancel request</button>' : '') + '<button type="button" data-act="connect" data-id="' + esc(a.id) + '">Connect HubAIO</button><button type="button" data-act="edit" data-id="' + esc(a.id) + '">Edit account</button></div></div>' +
    '<section class="figures" aria-label="Account summary"><div class="figure lead"><span class="label">A2A one-off to add</span><span class="big' + (x.one.length ? ' hot' : '') + '">' + x.one.length + '</span><span class="note">' + (x.one.length ? money(x.one.reduce((s2, p) => s2 + toGbp(p.total || 0, p.currency), 0)) : 'All logged') + '</span></div>' +
      '<div class="figure"><span class="label">S&amp;S to add</span><span class="big">' + x.sns.length + '</span><span class="note">' + (x.sns.length ? (snsSummary(x.sns).split(' · ')[1] || snsDetail(x.sns) || '&nbsp;') : 'None waiting') + '</span></div>' +
      '<div class="figure"><span class="label">Live subscriptions</span><span class="big' + (x.subs ? ' hot' : '') + '">' + x.subs + '</span><span class="note">' + (x.subs ? 'Run the canceller' : 'None live') + '</span></div>' +
      '<div class="figure"><span class="label">Alerts</span><span class="big' + (alerts.some(al => al.sev === 'crit') ? ' hot' : '') + '">' + alerts.length + '</span><span class="note">' + (alerts.filter(al => al.sev === 'crit').length ? alerts.filter(al => al.sev === 'crit').length + ' urgent' : 'Nothing urgent') + '</span></div></section>' +
    '<div class="section-row"><h2 class="section-title" style="margin:4px 0 0">Stores</h2>' + syncBtn(a, null, 'Sync all stores') + '</div><div class="stores">' + (a.domains || []).map(k => storeCard(a, k)).join('') + '</div>' +
    (alerts.length ? '<section class="panel"><div class="panel-hd"><h2>Alerts for this account</h2></div><div class="panel-bd"><div class="alerts">' + alerts.map(al => alertRow(al, true)).join('') + '</div></div></section>' : '') +
    '<section class="panel"><div class="panel-hd"><h2>Recent orders</h2><button class="small" type="button" data-act="review" data-id="' + esc(a.id) + '">Open in Purchases</button></div>' + (recent.length ? recent.map(p => orderRow(p)).join('') : '<div class="empty" style="padding:20px"><span>No orders read yet. Sync this account to fetch them.</span></div>') + '</section>' +
    (a.notes ? '<section class="panel"><div class="panel-hd"><h2>Notes</h2></div><div class="panel-bd"><p style="margin:0;white-space:pre-wrap">' + esc(a.notes) + '</p></div></section>' : '') + '</div>';
}

// ---------- sheet setup: column layout + Google Sheet connection ----------
function sheetScript(secret) {
  return `/**
 * Accounts Hub -> sheet inbox (HubSync.gs)
 * Receives purchase rows from your Accounts Hub and writes them into the tab you chose.
 * Only the columns you mapped in the hub are written; every other column is left alone.
 * Deploy: Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 */
function hubSyncCfg_() { return { secret: '${secret}', logSheet: '_hub_sent' }; }
function hubSyncOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doPost(e) {
  var cfg = hubSyncCfg_();
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.secret !== cfg.secret) return hubSyncOut_({ ok: false, error: 'The secret key in the sheet script does not match the hub. Copy the script from the hub again.' });
    if (body.action === 'invoice') { // a period's invoices for one account, into Accounts Hub invoices / <account>; a rebuild replaces the old copy
      var ri = DriveApp.getFoldersByName('Accounts Hub invoices'); var root = ri.hasNext() ? ri.next() : DriveApp.createFolder('Accounts Hub invoices');
      var ai = root.getFoldersByName(body.folder); var af = ai.hasNext() ? ai.next() : root.createFolder(body.folder);
      var old = af.getFilesByName(body.name); while (old.hasNext()) old.next().setTrashed(true);
      af.createFile(Utilities.newBlob(Utilities.base64Decode(body.data), 'application/pdf', body.name));
      return hubSyncOut_({ ok: true, saved: body.name });
    }
    if (body.action === 'backup') { // weekly hub backup into your Google Drive, keeps the newest 12
      var it = DriveApp.getFoldersByName('Accounts Hub backups'); var fo = it.hasNext() ? it.next() : DriveApp.createFolder('Accounts Hub backups');
      fo.createFile(Utilities.newBlob(Utilities.base64Decode(body.data), 'application/gzip', body.name));
      var fs = [], fi = fo.getFiles(); while (fi.hasNext()) fs.push(fi.next());
      fs.sort(function (x, y) { return y.getDateCreated() - x.getDateCreated(); }).slice(12).forEach(function (f) { f.setTrashed(true); });
      return hubSyncOut_({ ok: true, saved: body.name });
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(body.tab);
    if (!sh) return hubSyncOut_({ ok: false, error: 'No tab called "' + body.tab + '" in ' + ss.getName() });
    if (body.action === 'read') { var lr = Math.min(sh.getLastRow(), 5000), lc = Math.min(sh.getLastColumn(), 30); return hubSyncOut_({ ok: true, values: lr && lc ? sh.getRange(1, 1, lr, lc).getDisplayValues() : [] }); } // the hub learning from a leads sheet: read only
    if (body.action === 'test') return hubSyncOut_({ ok: true, sheet: ss.getName(), tab: sh.getName(), header: sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0] });
    var lock = LockService.getDocumentLock(); lock.waitLock(20000);
    try {
      var log = ss.getSheetByName(cfg.logSheet);
      if (!log) { log = ss.insertSheet(cfg.logSheet); log.getRange(1, 1, 1, 2).setValues([['key', 'sent']]); log.hideSheet(); }
      var seen = {}, lastLog = log.getLastRow();
      if (lastLog > 1) log.getRange(2, 1, lastLog - 1, 1).getValues().forEach(function (r) { seen[r[0]] = true; });
      var rows = [], keys = [], skipped = 0;
      for (var i = 0; i < body.rows.length; i++) {
        if (seen[body.keys[i]]) { skipped++; continue; }
        seen[body.keys[i]] = true; rows.push(body.rows[i]); keys.push(body.keys[i]);
      }
      var start = null;
      if (rows.length) {
        var col = sh.getRange(1, body.keyCol, sh.getMaxRows(), 1).getValues(), last = 0;
        for (var j = col.length - 1; j >= 0; j--) { if (String(col[j][0]).trim() !== '') { last = j + 1; break; } }
        start = last + 1;
        var need = start + rows.length - 1;
        if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows());
        body.cols.forEach(function (c) {
          sh.getRange(start, c, rows.length, 1).setValues(rows.map(function (r) { var v = r[c - 1]; return [v === undefined || v === null ? '' : v]; }));
        });
        var stamp = new Date();
        log.getRange(log.getLastRow() + 1, 1, keys.length, 2).setValues(keys.map(function (k) { return [k, stamp]; }));
      }
      return hubSyncOut_({ ok: true, added: rows.length, skipped: skipped, startRow: start });
    } finally { lock.releaseLock(); }
  } catch (err) { return hubSyncOut_({ ok: false, error: String(err) }); }
}
`;
}
async function ensureSecret() { if (!S.sheet.secret) { const r = await api('PUT', '/api/sheet/settings', {}); S.sheet.secret = r.secret; } return S.sheet.secret; }
function openSheet() {
  const L = JSON.parse(JSON.stringify(layoutOf())); const colOpts = sel => '<option value="">Not used</option>' + Array.from({ length: 52 }, (_, i) => '<option value="' + (i + 1) + '"' + (sel === i + 1 ? ' selected' : '') + '>' + colName(i + 1) + '</option>').join('');
  const sample = S.purchases.find(p => p.items && p.items.length) || null;
  const body =
    '<p class="dim" style="margin:0">Match the hub to your own sheet. Pick the column each piece of information goes into; anything set to <b>Not used</b> is left out. Copy for sheet and Send to sheet both follow this layout.</p>' +
    '<div class="field"><label for="shPreset">Start from</label><select id="shPreset"><option value="master"' + (L.preset === 'master' ? ' selected' : '') + '>Master sheet (A–O)</option><option value="percy"' + (L.preset === 'percy' ? ' selected' : '') + '>Prep Extractor layout (A–R)</option><option value="simple"' + (L.preset === 'simple' ? ' selected' : '') + '>Simple</option><option value="custom"' + (L.preset === 'custom' ? ' selected' : '') + '>My own layout</option></select></div>' +
    '<div class="map-grid">' + FIELDS.map(([k, label]) => '<label class="map-row" for="col-' + k + '"><span>' + label + '</span><select id="col-' + k + '" data-field="' + k + '">' + colOpts(L.map[k]) + '</select></label>').join('') + '</div>' +
    '<p class="err" id="shErr"></p>' +
    '<div class="field"><label for="shDate">Date format</label><select id="shDate"><option value="dmy"' + (L.dateFormat !== 'iso' ? ' selected' : '') + '>24/10/2026</option><option value="iso"' + (L.dateFormat === 'iso' ? ' selected' : '') + '>2026-10-24</option></select><span class="hint">Retailer is filled in from each order\'s store: Amazon UK, Amazon DE, Amazon FR, Amazon IT or Amazon ES.</span></div>' +
    '<div class="field"><label for="shMoney">EU amounts</label><select id="shMoney"><option value="native"' + (L.money !== 'gbp' ? ' selected' : '') + '>Keep in euros</option><option value="gbp"' + (L.money === 'gbp' ? ' selected' : '') + '>Convert to pounds at £' + S.settings.eurGbp + ' per €</option></select><span class="hint">Cost per unit is the order\'s real total (after promotions and business discounts) shared across its items, divided by the quantity.</span></div>' +
    '<div class="field"><span class="lbl">Preview' + (sample ? '' : ' (example values)') + '</span><div class="preview" id="shPreview"></div></div>' +
    '<hr class="sep">' +
    '<div><h3 class="sub-h">Send straight to Google Sheets</h3><p class="dim" style="margin:4px 0 0">Optional. Lets <b>Send to sheet</b> write rows into your sheet and mark them added in one click. Copy for sheet works without it.</p></div>' +
    '<div class="two"><div class="field"><label for="shTab">Tab for A2A one-off orders</label><input id="shTab" maxlength="100" value="' + esc(S.sheet.tab) + '" placeholder="e.g. Amazon Purchases"></div><div class="field"><label for="shTabSns">Tab for S&amp;S orders</label><input id="shTabSns" maxlength="100" value="' + esc(S.sheet.tabSns || '') + '" placeholder="Leave blank to use the same tab"></div></div><span class="hint" style="margin-top:-8px">Exactly as they appear on the tabs at the bottom of your sheet. Both use the column layout above.</span>' +
    '<ol class="routine setup-steps">' +
      '<li>Click <b>Copy sheet script</b> below.</li>' +
      '<li>In your Google Sheet, open <b>Extensions › Apps Script</b>. Click <b>+</b> next to Files, choose <b>Script</b>, name it <span class="num">HubSync</span>, paste, and click Save.</li>' +
      '<li>Click <b>Deploy › New deployment</b>. Choose type <b>Web app</b>, set <b>Execute as: Me</b> and <b>Who has access: Anyone</b>, then <b>Deploy</b> and allow access when Google asks.</li>' +
      '<li>Copy the <b>Web app URL</b> it gives you and paste it here.</li>' +
    '</ol>' +
    '<div class="row"><button type="button" class="small" id="shCopyScript">Copy sheet script</button><span class="hint">Contains your private key. Don\'t share it.</span></div>' +
    '<div class="field"><label for="shUrl">Web app URL</label><input id="shUrl" value="' + esc(S.sheet.url) + '" placeholder="https://script.google.com/macros/s/…/exec"></div>' +
    '<div id="shTest"></div>';
  drawer('Sheet setup', body, '<span></span><div class="row"><button type="button" id="shTestBtn">Save and test connection</button><button type="button" class="primary" id="shSave">Save layout</button></div>');
  $('drawerHost').querySelector('.drawer').classList.add('wide');
  const read = () => { const map = {}; FIELDS.forEach(([k]) => { const v = +$('col-' + k).value; if (v) map[k] = v; }); return { map, preset: $('shPreset').value, dateFormat: $('shDate').value, retailer: 'name', money: $('shMoney').value }; };
  const paint = () => {
    const cur = read(); const used = {}; let dup = null; Object.entries(cur.map).forEach(([k, c]) => { if (used[c]) dup = colName(c); used[c] = k; });
    $('shErr').textContent = dup ? 'Column ' + dup + ' is used twice. Give each field its own column.' : !Object.keys(cur.map).length ? 'Choose a column for at least one field.' : '';
    FIELDS.forEach(([k]) => $('col-' + k).closest('.map-row').classList.toggle('on', !!cur.map[k]));
    if (!Object.keys(cur.map).length) { $('shPreview').innerHTML = ''; return; }
    const max = Math.max(...Object.values(cur.map));
    const ex = sample || { accountId: (sortedAccounts()[0] || {}).id, domain: 'es', orderId: '404-1234567-1111111', date: isoDay(today()), total: 63.96, currency: 'EUR', card: { brand: 'Visa', last4: '4417' }, items: [{ asin: 'B07XJ8C8F5', title: 'Oral-B Pro 3 3000 Electric Toothbrush', qty: 2, unitPrice: 24.99 }, { asin: 'B08N5WRWNW', title: 'Philips Sonicare heads, 8 pack', qty: 2, unitPrice: 6.99 }] };
    const rows = sheetRows(ex, cur); const label = Object.fromEntries(FIELDS);
    $('shPreview').innerHTML = '<table><thead><tr>' + Array.from({ length: max }, (_, i) => '<th>' + colName(i + 1) + '</th>').join('') + '</tr><tr class="fieldnames">' + Array.from({ length: max }, (_, i) => '<td>' + esc(label[used[i + 1]] || '') + '</td>').join('') + '</tr></thead><tbody>' +
      rows.slice(0, 3).map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  };
  $('shPreset').addEventListener('change', e => { const pr = PRESETS[e.target.value]; if (pr) FIELDS.forEach(([k]) => { $('col-' + k).value = pr.map[k] || ''; }); paint(); });
  FIELDS.forEach(([k]) => $('col-' + k).addEventListener('change', () => { $('shPreset').value = 'custom'; paint(); }));
  ['shDate', 'shMoney'].forEach(id => $(id).addEventListener('change', paint));
  paint();
  const save = async () => { const L2 = read(); if ($('shErr').textContent) throw new Error($('shErr').textContent); await api('PUT', '/api/sheet/settings', { layout: L2, tab: $('shTab').value.trim(), tabSns: $('shTabSns').value.trim(), url: $('shUrl').value.trim() }); S.sheet.layout = { ...L2 }; S.sheet.tab = $('shTab').value.trim(); S.sheet.tabSns = $('shTabSns').value.trim(); S.sheet.url = $('shUrl').value.trim(); };
  $('shSave').onclick = async () => { try { await save(); closeDrawer(); toast('Sheet layout saved'); render(); } catch (e) { toast(e.message); } };
  $('shCopyScript').onclick = async () => { try { const sec = await ensureSecret(); copyText(sheetScript(sec), true); toast('Sheet script copied. Paste it into Apps Script.'); } catch (e) { toast(e.message); } };
  $('shTestBtn').onclick = async () => {
    $('shTest').innerHTML = '<div class="dim">Testing…</div>';
    try {
      await save(); if (!S.sheet.url) throw new Error('Paste the Web app URL first'); if (!S.sheet.tab) throw new Error('Enter the tab name first');
      const r = await api('POST', '/api/sheet/test', {});
      $('shTest').innerHTML = '<div class="inline-confirm"><span>Connected to <b>' + esc(r.sheet) + '</b>, tab <b>' + esc(r.tab) + '</b>.' + (r.header && r.header.length ? ' Row 1 reads: ' + r.header.slice(0, 8).map((h, i) => colName(i + 1) + ' ' + esc(h || '–')).join(' · ') : '') + '</span></div>';
      render();
    } catch (e) { $('shTest').innerHTML = '<div class="confirm">' + esc(e.message) + '</div>'; }
  };
}

// ---------- how to use ----------
function viewGuide() {
  const anySync = [...S.sync.values()].some(v => Object.values(v.domains || {}).some(d => d.syncedAt || d.status));
  const steps = [
    { done: S.accounts.size > 0, title: 'Add your Amazon accounts', body: 'Click <b>Add account</b> for each Amazon login. Tick the stores it buys on (.co.uk, .de, .fr, .it, .es), and add its email and the last four digits of its usual card. The email is how every alert names the account; the card lets the hub flag orders paid with a different one.', action: '<button class="small primary" type="button" data-act="add">Add account</button>' },
    { done: anySync, title: 'Install HubAIO in each browser profile', body: '<b>Chrome:</b> unzip the extension somewhere permanent, open <span class="num">chrome://extensions</span>, turn on Developer mode, click <b>Load unpacked</b> and pick the <span class="num">hub-sync</span> folder.<br><b>Multilogin:</b> copy the <span class="num">hub-sync</span> folder into <span class="num">C:\\Users\\&lt;you&gt;\\mlx\\custom_extensions\\mimic\\</span> and restart the profiles.', action: extDl('btn small', 'Download HubAIO ' + EXT_VERSION) },
    { done: anySync, title: 'Connect each profile with its connection code', body: 'On the <b>Accounts</b> page, open an account and press <b>Connect HubAIO</b>. Copy the code it shows. Then, in that account\'s own browser profile, click the HubAIO icon › <b>Settings</b>, paste it into <b>Connection code</b> and press <b>Connect</b>. That\'s all: the code carries the hub address, a token for that profile and the account\'s sync key. Each profile gets its own code, so connecting one never disconnects another.', action: '<button class="small" type="button" data-view="accounts">Go to Accounts</button>' },
    { done: !!(S.sheet && S.sheet.layout), title: 'Match the hub to your sheet', body: 'Open <b>Sheet setup</b> and choose which column each piece of information goes into, so exports line up with your own prep sheet. Optionally connect your Google Sheet so <b>Send to sheet</b> adds rows in one click.', action: '<button class="small" type="button" data-menu="sheet">Sheet setup</button>' },
    { done: anySync && todo().length + S.purchases.length > 0, title: 'Check your first results', body: 'After the first run, open <b>Today</b>. Orders, live subscriptions and lock dates appear under each account\'s email. If a store looks wrong, click <b>Copy diagnostics</b> in the extension\'s Settings and send it to whoever looks after your hub.', action: '<button class="small" type="button" data-view="today">Open Today</button>' }
  ];
  const doneN = steps.filter(x => x.done).length;
  const feat = [
    ['purchases', 'Purchases to log', '<strong class="feat-key">Every A2A one-off order, ready for your sheet the same day.</strong>Read automatically with the card used and each item\'s ASIN, quantity and price. Copy them in one go, then mark them added.'],
    ['sns', 'Subscribe & Save', '<strong class="feat-key">Never miss a lock date again.</strong>Live subscriptions per account email and the last day to edit each delivery, on every store.'],
    ['today', 'Account overview in one place', '<strong class="feat-key">Every account and every store on one screen.</strong>Each alert is labelled with the account email, what needs doing and the store, from lock dates to wrong logins.'],
    ['spend', 'Spend overview', '<strong class="feat-key">See what every account has spent.</strong>Monthly totals across all stores, with euros converted to pounds.']
  ];
  return '<div class="page-head"><div><p class="eyebrow">Start here</p><h1 class="page-title">Your Amazon admin, on autopilot</h1><p class="page-sub" style="max-width:70ch;display:block">Accounts Hub keeps every Amazon account you buy on in one place, across .co.uk, .de, .fr, .it and .es. It supports your Amazon-to-Amazon buying for both Subscribe &amp; Save and A2A one-off purchases: HubAIO reads each account several times a day and feeds the results here, so purchases are logged the same day, subscriptions are cancelled before they lock, and you always know what each account has spent.</p></div></div>' +
    '<section class="panel"><div class="panel-hd"><h2>First-time setup</h2><span class="chip ' + (doneN === steps.length ? 'ok' : 'brass') + '">' + doneN + ' of ' + steps.length + ' done</span></div><div class="panel-bd"><ol class="steps">' +
      steps.map((x, i) => '<li class="step' + (x.done ? ' done' : '') + '"><span class="step-n">' + (x.done ? '✓' : i + 1) + '</span><div class="step-body"><div class="step-title">' + x.title + '</div><p>' + x.body + '</p></div><div class="step-act">' + x.action + '</div></li>').join('') +
    '</ol></div></section>' +
    '<section><h2 class="section-title">What the hub does for you</h2><div class="feat-grid">' + feat.map(f => '<button type="button" class="feat" data-view="' + f[0] + '"><span class="feat-ico">' + ICON[f[0]] + '</span><span class="feat-title">' + f[1] + '</span><span class="feat-body">' + f[2] + '</span></button>').join('') + '</div></section>' +
    '<div class="split"><section class="panel"><div class="panel-hd"><h2>A good daily routine</h2></div><div class="panel-bd"><ol class="routine">' +
      '<li><b>Open Today</b> and work through the alerts from the top. Red ones need doing today.</li>' +
      '<li><b>Purchases:</b> tick the orders under "To add", click <b>Copy for sheet</b>, paste into your sheet, then <b>Mark added</b>.</li>' +
      '<li><b>Subscribe &amp; Save:</b> where an email shows live subs, open that store and run the canceller before the last day to edit.</li>' +
      '<li><b>Sync health:</b> a red or amber dot means a profile hasn\'t been opened recently or is signed out. Open it so the loop can catch up.</li>' +
    '</ol></div></section><section class="panel"><div class="panel-hd"><h2>Good to know</h2></div><div class="panel-bd"><dl class="faq">' +
      '<dt>When does it sync?</dt><dd>At 07:00, 12:00, 17:00 and 22:00, and a couple of minutes after a profile opens. A profile has to be open to sync.</dd>' +
      '<dt>Does it change anything on Amazon?</dt><dd>No. The extension only reads pages. It never buys, edits, skips or cancels.</dd>' +
      '<dd class="callout"><strong class="faq-key">Sign in once on every store you use, in every profile.</strong>Amazon treats .co.uk, .de, .fr, .it and .es as separate sign-ins. If one lapses, the hub shows a Signed out alert for that account.</dd>' +
      '<dt>Is my data private?</dt><dd>Yes. Each user sees only their own accounts. Only the last four card digits are stored.</dd>' +
    '</dl></div></section></div>';
}

// ---------- events ----------
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('actioned')) UI.showDone = e.target.open; }, true);
document.addEventListener('click', async e => {
  const tg = e.target.closest('[data-menu-toggle]');
  if (tg) { const list = tg.parentElement.querySelector('.menu-list'); const open = list.hidden; document.querySelectorAll('.menu-list').forEach(m => m.hidden = true); list.hidden = !open; return; }
  if (!e.target.closest('.menu')) document.querySelectorAll('.menu-list').forEach(m => m.hidden = true);
  const v = e.target.closest('[data-view]'); if (v) { go(v.dataset.view); return; }
  if (e.target.closest('[data-mclose]')) { closeAcct(); return; }
  const op = e.target.closest('[data-open]'); if (op && (op.tagName === 'A' || !e.target.closest('button,a'))) { e.preventDefault(); openAcct(op.dataset.open, op.classList.contains('acard') ? op : null); return; }
  const c = e.target.closest('[data-copy]'); if (c) { copyText(c.dataset.copy); return; }
  const m = e.target.closest('[data-menu]');
  if (m) { document.querySelectorAll('.menu-list').forEach(x => x.hidden = true); ({ twofa: openTwoFa, token: openToken, sheet: openSheet, settings: openSettings, discord: openDiscord, runner: openRunner, spapi: () => spSettings(), backups: openBackups, feed: openFeed, invites: openInvites, password: openPassword, theme: () => { THEME.set(THEME.get() === 'dark' ? 'light' : 'dark'); document.querySelectorAll('[data-menu=theme]').forEach(x => x.textContent = THEME.get() === 'dark' ? 'Light mode' : 'Dark mode'); render(); }, logout })[m.dataset.menu](); return; }
  const al = e.target.closest('a[data-acct]');
  if (al && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0 && /^https:\/\/www\.amazon\./.test(al.href)) { // open it in that account's own profile, not this browser
    e.preventDefault(); openInProfile(al.dataset.acct, al.href, al.dataset.signin ? al.dataset.signin.split('|')[1] : null); return;
  }
  const lg = e.target.closest('[data-league]'); if (lg) { UI.leaguePer = +lg.dataset.league; render(); return; }
  const pf = e.target.closest('[data-pf]'); if (pf) { UI.pf[pf.dataset.pf] = pf.dataset.val; UI.selected.clear(); render(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act && act.startsWith('cog-')) return cogAct(act, a);
  if (act === 'add') openAccount(null);
  else if (act === 'edit') openAccount(S.accounts.get(a.dataset.id));
  else if (act === 'import') openImport('');
  else if (act === 'review') { UI.pf = { status: 'todo', account: a.dataset.id, domain: a.dataset.dom || '', range: '30', kind: a.dataset.kind || '' }; UI.selected.clear(); go('purchases'); }
  else if (act === 'copy-rows') {
    const sel = filtered().filter(p => UI.selected.has(p.id)).reverse(); const rows = sel.flatMap(p => sheetRows(p));
    if (await copyText(tsv(rows), true)) { UI.copied = { ids: sel.map(p => p.id), rows: rows.length }; render(); }
  }
  else if (act === 'send-sheet') {
    const sel = filtered().filter(p => UI.selected.has(p.id)).reverse(); const L = layoutOf();
    const groupsK = S.sheet.tabSns ? [['oneoff', sel.filter(p => !isSns(p))], ['sns', sel.filter(isSns)]] : [['oneoff', sel]];
    a.disabled = true; a.textContent = 'Sending…'; const msgs = [];
    try {
      for (const [kind, ps] of groupsK) {
        if (!ps.length) continue; const rows = ps.flatMap(p => sheetRows(p, L));
        const r = await api('POST', '/api/sheet/send', { kind, ids: ps.map(p => p.id), rows: rows.map(x => [...x]), keys: rows.map(x => x._key), cols: Object.values(L.map), keyCol: L.map.asin || L.map.orderId || Object.values(L.map)[0] });
        msgs.push(plural(r.added, 'row') + ' to "' + (kind === 'sns' ? S.sheet.tabSns : S.sheet.tab) + '"' + (r.skipped ? ' (' + r.skipped + ' already there)' : ''));
      }
      UI.selected.clear(); toast('Added ' + msgs.join(' · ')); load();
    } catch (e) { a.disabled = false; a.textContent = 'Send to sheet'; toast(e.message); if (msgs.length) load(); }
  }
  else if (act === 'prep-run') openPrepRun(a.dataset.id || null);
  else if (act === 'mark-copied') { await setStatus(UI.copied.ids, 'added'); UI.copied = null; }
  else if (act === 'dismiss-copied') { UI.copied = null; render(); }
  else if (act === 'connect') { openConnect(a.dataset.id); }
  else if (act === 'cancel-sync') {
    try { await api('DELETE', '/api/sync-request', { accountId: a.dataset.id }); toast('Request cancelled'); await load(); } catch (e) { toast(e.message); }
  }
  else if (act === 'force-sync' || act === 'force-sync-all') {
    try {
      const body = act === 'force-sync-all' ? { all: true } : { accountId: a.dataset.id, domains: a.dataset.doms ? a.dataset.doms.split(',') : null };
      const r = await api('POST', '/api/sync-request', body);
      toast(act === 'force-sync-all' ? 'Sync requested for ' + plural(r.requested, 'account') + '. Each runs within a minute while its profile is open.' : 'Sync requested. It runs within a minute while that profile is open.');
      await load(); fastRefresh();
    } catch (e) { toast(e.message); }
  }
  else if (act === 'toggle-row') { UI.openRows ||= new Set(); const id = a.dataset.id; if (UI.openRows.has(id)) UI.openRows.delete(id); else { UI.openRows.add(id); UI.justOpened = id; } render(); UI.justOpened = null; const box = document.querySelector('.srows-scroll'), row = box && [...box.querySelectorAll('.srow-hd')].find(b => b.dataset.id === id); if (row && UI.openRows.has(id)) { const rb = row.parentElement.getBoundingClientRect(), bb = box.getBoundingClientRect(); if (rb.bottom > bb.bottom) box.scrollTop += Math.min(rb.bottom - bb.bottom + 8, rb.top - bb.top - 8); } }
  else if (act === 'check-codes') {
    a.disabled = true; const { scope, doms } = cpScope(); const pk = CP(); const today = a.dataset.today === '1'; // from "Arriving today · no code found": just today's
    const body = { mode: 'codes', todayOnly: today, ...(!today && pk.accts.size ? { accountIds: scope.map(x => x.id) } : { all: true }), ...(!today && doms ? { domains: doms } : {}) };
    try { const r = await api('POST', '/api/sync-request', body); if (r.none) { toast('Nothing to check: every order arriving ' + (today ? 'today' : 'today or tomorrow') + ' already has a code.'); a.disabled = false; return; }
      toast('Code check started for ' + plural(r.requested, 'account') + ' with ' + (today ? 'a delivery today' : 'deliveries today or tomorrow') + '. Progress shows live on Delivery codes.'); await load(); liveCodes(); }
    catch (e) { toast(e.message); a.disabled = false; }
  }
  else if (act === 'stop-codes') {
    a.disabled = true;
    try { const ids = codeRun().filter(x => !x.r.doneAt).map(x => x.a.id); const r = await api('POST', '/api/sync-request/stop', { accountIds: ids }); toast('Stopping ' + plural(r.stopped, 'check') + '. Each profile finishes the order it is on, then stops.'); await load(); }
    catch (e) { toast(e.message); a.disabled = false; }
  }
  else if (act === 'otp-done') {
    const id = +a.dataset.id; const row = a.closest('.otp-row'); if (row && !reduceMotion()) { row.classList.add('leaving'); await new Promise(r => setTimeout(r, 240)); }
    try { await api('POST', '/api/purchases/delivered', { ids: [id], delivered: true }); const p = S.purchases.find(x => x.id === id); if (p) p.delivered = true; render(); toast('Code hidden', 'Undo', async () => { await api('POST', '/api/purchases/delivered', { ids: [id], delivered: false }); if (p) p.delivered = false; render(); }); } catch (e) { toast(e.message); }
  }
  else if (act === 'mark-added') {
    const ids = a.dataset.ids.split(',').map(Number); const row = a.closest('.task'); if (row && !reduceMotion()) { row.classList.add('leaving'); await new Promise(r => setTimeout(r, 240)); }
    await setStatus(ids, 'added');
  }
  else if (act === 'ack' || act === 'unack') {
    const key = a.dataset.key; const row = a.closest('.alert');
    const row2 = a.closest('.task'); if (act === 'ack' && row2 && !reduceMotion()) { row2.classList.add('leaving'); await new Promise(r => setTimeout(r, 240)); }
    if (act === 'ack') { S.acks = { ...(S.acks || {}), [key]: new Date().toISOString() }; if (row && !reduceMotion()) { row.classList.add('leaving'); await new Promise(r => setTimeout(r, 260)); } }
    else { const n = { ...(S.acks || {}) }; delete n[key]; S.acks = n; }
    render();
    try { await api(act === 'ack' ? 'POST' : 'DELETE', '/api/alerts/ack', { key }); if (act === 'ack') toast('Marked as done'); } catch (e) { toast(e.message); load(); }
  }
  else if (act === 'removed') {
    { const r3 = a.closest('.task'); if (r3 && !reduceMotion()) { r3.classList.add('leaving'); await new Promise(r => setTimeout(r, 240)); } } await setStatus(a.dataset.ids.split(',').map(Number), 'removed'); }
  else if (act === 'bulk') { await setStatus([...UI.selected], a.dataset.status); }
  else if (act === 'ignore-ids') { await setStatus(a.dataset.ids.split(',').map(Number), 'ignored'); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-sel]')) { const id = +t.dataset.sel; if (t.checked) UI.selected.add(id); else UI.selected.delete(id); render(); }
  else if (t.id === 'selAll') { const ids = filtered().map(p => p.id); if (t.checked) ids.forEach(i => UI.selected.add(i)); else ids.forEach(i => UI.selected.delete(i)); render(); }
  else if (t.id === 'pfAccount') { UI.pf.account = t.value; UI.selected.clear(); render(); }
  else if (t.id === 'pfAddr') { UI.pf.addr = t.value; UI.selected.clear(); render(); }
  else if (t.id === 'pfDomain') { UI.pf.domain = t.value; UI.selected.clear(); render(); }
  else if (t.id === 'pfRange') { UI.pf.range = t.value; UI.selected.clear(); render(); }
});
async function setStatus(ids, status) {
  if (!ids.length) return;
  try { const r = await api('POST', '/api/purchases/status', { ids, status }); ids.forEach(id => { const p = S.purchases.find(x => x.id === id); if (p) p.status = status; }); UI.selected.clear(); toast(plural(r.updated, 'order') + (status === 'added' ? ' marked as added' : status === 'ignored' ? ' ignored' : status === 'removed' ? ' marked as removed from your sheet' : ' moved back to to-add')); render(); load(); }
  catch (e) { toast(e.message); }
}
async function logout() { try { await api('POST', '/api/logout'); } catch (e) {} S.accounts = new Map(); S.sync = new Map(); S.purchases = []; S.loaded = false; showAuth(); }

// ---------- drawer ----------
function drawer(title, body, foot) {
  $('drawerHost').innerHTML = '<div class="scrim" data-close></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="hd"><h2>' + esc(title) + '</h2><button type="button" class="small" data-close>Close</button></div><div class="bd">' + body + '</div><div class="ft">' + foot + '</div></aside>';
  $('drawerHost').querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', closeDrawer));
  const f = $('drawerHost').querySelector('input,textarea,select'); if (f) f.focus();
}
function closeDrawer() { $('drawerHost').innerHTML = ''; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('drawerHost').innerHTML) closeDrawer(); else if (UI.modal) closeAcct(); } if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-open]')) { e.preventDefault(); openAcct(e.target.dataset.open, e.target); } });

document.addEventListener('change', async e => { if (e.target.id !== 'fAutoEdit') return; const t = e.target; const id = t.dataset.acct; if (!id) return;
  try { await api('POST', '/api/auto-edit', { accountId: id, on: t.checked }); const a = S.accounts.get(id); if (a) a.autoEdit = t.checked; AE.at = 0; toast(t.checked ? 'Auto-edit on for this account' : 'Auto-edit off for this account'); } catch (err) { t.checked = !t.checked; toast(err.message); } });
function openAccount(a) {
  const isNew = !a; a = a || { domains: ['uk'], card: {}, lockOverride: {} };
  const body =
    '<div class="field"><label for="fLabel">Account name</label><input id="fLabel" maxlength="80" value="' + esc(a.label || '') + '" placeholder="e.g. Test Account 1"></div>' +
    '<div class="field"><span class="lbl">Domains used</span><div class="checks">' + DOM_KEYS.map(k => '<label><input type="checkbox" id="fDom-' + k + '"' + ((a.domains || []).includes(k) ? ' checked' : '') + '>amazon.' + DOMS[k].tld + '</label>').join('') + '</div></div>' +
    '<div class="field"><label for="fEmail">Email on the account</label><input id="fEmail" type="email" value="' + esc(a.email || '') + '"><span class="hint">HubAIO checks this against the signed-in account, so you\'ll know if a profile is logged into the wrong account.</span></div>' +
    '<div class="two"><div class="field"><label for="fBrand">Usual card</label><select id="fBrand">' + ['Visa', 'Mastercard', 'Amex', 'Debit', 'Credit', 'Other'].map(b => '<option' + ((a.card || {}).brand === b ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></div>' +
    '<div class="field"><label for="fLast4">Last 4 digits</label><input id="fLast4" inputmode="numeric" maxlength="4" value="' + esc((a.card || {}).last4 || '') + '" placeholder="4417"></div></div>' +
    '<div class="hint" style="margin-top:-8px">Only the last four digits are kept. Orders paid with a different card are flagged.</div>' +
    '<div class="field"><label for="fProfile">Browser profile</label><input id="fProfile" maxlength="80" value="' + esc(a.profile || '') + '" placeholder="Chrome or Multilogin profile name"></div>' +
    '<div class="field"><span class="lbl">Last day to edit, manual override</span><span class="hint">Leave blank to use the date HubAIO reads from Amazon.</span><div class="two">' + DOM_KEYS.map(k => '<div class="field" data-ovr="' + k + '"><label for="fOvr-' + k + '">' + DOMS[k].name + '</label><input type="date" id="fOvr-' + k + '" value="' + esc((a.lockOverride || {})[k] || '') + '"></div>').join('') + '</div></div>' +
    (isNew ? '' : '<div class="field"><label class="dl-live" style="margin:0;align-items:flex-start"><input type="checkbox" id="fAutoEdit" data-acct="' + esc(a.id) + '"' + (a.autoEdit ? ' checked' : '') + '> <span><b>Auto-edit on price drops</b><br><span class="dim" style="font-size:12.5px">When a price drop alert names this account, HubAIO switches the seller on that delivery\'s subscription (Amazon only, or top-rated and back) and checks the new order total about 15–20 minutes later. Saved as soon as you tick it. Same switch as Price alerts › Auto-edit.</span></span></label></div>') +
    '<div class="field"><label for="fNotes">Notes</label><textarea id="fNotes" maxlength="1000" style="min-height:64px;font-family:var(--f-body);font-size:14px">' + esc(a.notes || '') + '</textarea></div>' +
    '<div class="field"><label for="fOrder">Sort position</label><input id="fOrder" type="number" min="1" value="' + esc(a.order ?? (S.accounts.size + 1)) + '"></div>' +
    (isNew ? '' : '<div id="delZone"></div>');
  drawer(isNew ? 'Add account' : 'Edit account', body, (isNew ? '<span></span>' : '<button type="button" class="danger" id="fDel">Delete account</button>') + '<button type="button" class="primary" id="fSave">' + (isNew ? 'Add account' : 'Save changes') + '</button>');
  const syncOvr = () => DOM_KEYS.forEach(k => { document.querySelector('[data-ovr="' + k + '"]').hidden = !$('fDom-' + k).checked; });
  DOM_KEYS.forEach(k => $('fDom-' + k).addEventListener('change', syncOvr)); syncOvr();
  $('fLast4').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(-4); });
  $('fSave').addEventListener('click', async () => {
    const domains = DOM_KEYS.filter(k => $('fDom-' + k).checked); const lockOverride = {}; domains.forEach(k => { const v = $('fOvr-' + k).value; if (v) lockOverride[k] = v; });
    const doc = { label: $('fLabel').value.trim(), domains, email: $('fEmail').value.trim(), card: { brand: $('fBrand').value, last4: $('fLast4').value.replace(/\D/g, '').slice(-4) }, profile: $('fProfile').value.trim(), notes: $('fNotes').value.trim(), order: +$('fOrder').value || 999, lockOverride };
    $('fSave').disabled = true;
    try { if (isNew) await api('POST', '/api/accounts', doc); else await api('PUT', '/api/accounts/' + a.id, doc); closeDrawer(); toast(isNew ? 'Account added' : 'Saved'); load(); }
    catch (e) { $('fSave').disabled = false; toast(e.message); }
  });
  if (!isNew) $('fDel').addEventListener('click', () => {
    $('delZone').innerHTML = '<div class="confirm"><span>Delete <strong>' + esc(a.label) + "</strong> with its purchases and synced figures? This can't be undone.</span><div class=\"row\"><button type=\"button\" class=\"small\" id=\"dNo\">Keep it</button><button type=\"button\" class=\"small primary\" id=\"dYes\">Yes, delete</button></div></div>";
    $('dNo').onclick = () => $('delZone').innerHTML = '';
    $('dYes').onclick = async () => { try { await api('DELETE', '/api/accounts/' + a.id); closeDrawer(); toast('Account deleted'); load(); } catch (e) { toast(e.message); } };
  });
}
// the cheapest order Amazon has given a delivery code to, so the £ figure can be set with real numbers in mind
function otpInsight() {
  try { const r = (S.settings && +S.settings.eurGbp) || 0.86; const v = (S.purchases || []).filter(p => p.otp && p.total != null).map(p => ({ gbp: p.currency === 'EUR' ? p.total * r : p.total, d: p.domain }));
    if (!v.length) return ''; v.sort((a, b) => a.gbp - b.gbp); return 'Cheapest order that has had a code: ' + money(v[0].gbp, 'GBP') + ' (.' + esc(v[0].d || 'uk') + ').'; } catch (e) { return ''; }
}
async function openTwoFa(forced) {
  let st; try { st = await api('GET', '/api/2fa'); } catch (e) { return toast(e.message); }
  if (st.on) {
    drawer('Two-step sign-in', '<p style="margin-top:0"><span class="cal-p ok">On</span> Signing in needs your password and a 6-digit code from your authenticator app.</p><p class="dim">' + plural(st.recoveryLeft, 'recovery code') + ' left. Each works once, if you lose your phone.</p>' +
      '<details class="dl-help"><summary>Turn it off</summary><div class="field"><label for="tfPw">Password</label><input id="tfPw" type="password" autocomplete="current-password"></div><div class="field"><label for="tfOffCode">Code from the app</label><input id="tfOffCode" inputmode="numeric" autocomplete="one-time-code"></div><button type="button" class="ghost" id="tfOff">Turn two-step sign-in off</button></details>' +
      '<h3 style="margin:18px 0 6px;font-size:14px">Where you\'re signed in</h3><div id="tfSess" class="dim" style="font-size:12.5px">Loading…</div><button type="button" class="ghost" id="tfAll" style="margin-top:8px">Sign out everywhere</button><p class="dim" style="font-size:12px;margin:4px 0 0">Ends every session, this one and your VA logins too. Sessions also end after 14 days, or 3 days unused.</p>' +
      (S.me && S.me.isAdmin ? '<h3 style="margin:18px 0 6px;font-size:14px">Backup key</h3><p class="dim" style="font-size:12.5px;margin:0 0 6px">Off-server backups (folder, Discord, Google Drive) are encrypted. Keep this key in your password manager: without it they can\'t be opened.</p><div class="row" style="gap:8px"><input id="tfBkCode" inputmode="numeric" placeholder="6-digit code" style="max-width:130px"><button type="button" class="ghost" id="tfBk">Show backup key</button></div><div id="tfBkOut"></div>' : '') +
      '<p class="err" id="tfErr"></p>', '');
    api('GET', '/api/sessions').then(r => { $('tfSess').innerHTML = r.list.map(x => '<div style="margin:3px 0">' + (x.current ? '<b>This device</b> · ' : '') + esc((/Windows/.test(x.ua) ? 'Windows' : /Mac OS/.test(x.ua) ? 'Mac' : /iPhone|iPad/.test(x.ua) ? 'iPhone/iPad' : /Android/.test(x.ua) ? 'Android' : 'Device') + ' · ' + (x.ip || 'unknown address')) + ' · last used ' + (x.lastSeen ? fmtAgo(new Date(x.lastSeen).toISOString()) : 'unknown') + '</div>').join('') || 'None'; }).catch(() => { $('tfSess').textContent = ''; });
    $('tfAll').onclick = async () => { if (!confirm('Sign out on every device, including this one?')) return; try { await api('POST', '/api/sessions'); } catch (e) { } location.reload(); };
    if ($('tfBk')) $('tfBk').onclick = async () => { try { const r = await api('POST', '/api/admin/backup/key', { code: $('tfBkCode').value }); $('tfBkOut').innerHTML = '<div class="num" style="margin:8px 0;word-break:break-all;user-select:all">' + esc(r.key) + '</div><button type="button" class="small ghost" data-copy="' + esc(r.key) + '">Copy key</button>'; $('tfErr').textContent = ''; } catch (e) { $('tfErr').textContent = e.message; } };
    $('tfOff').onclick = async () => { try { await api('POST', '/api/2fa', { action: 'off', password: $('tfPw').value, code: $('tfOffCode').value }); toast('Two-step sign-in is off'); openTwoFa(); } catch (e) { $('tfErr').textContent = e.message; } };
    return;
  }
  drawer('Two-step sign-in', (forced ? '<p style="margin-top:0;padding:10px;border-radius:8px;background:#fff4d6;color:#6a4b00"><b>Required for the admin login.</b> Turn on two-step sign-in to use the hub. It takes about a minute.</p>' : '') + '<p style="margin-top:0">The hub can now edit your orders, so a stolen password matters more. With this on, signing in also needs a 6-digit code from an app on your phone (Google Authenticator, Microsoft Authenticator, Authy or 1Password). VA logins aren\'t affected.</p><button type="button" class="primary" id="tfStart">Set it up</button><div id="tfBox"></div><p class="err" id="tfErr"></p>', '');
  $('tfStart').onclick = async () => { let r; try { r = await api('POST', '/api/2fa', { action: 'start' }); } catch (e) { return $('tfErr').textContent = e.message; }
    $('tfStart').hidden = true;
    $('tfBox').innerHTML = '<ol style="padding-left:18px;line-height:1.6"><li>In your authenticator app, add an account and choose <b>Enter a setup key</b> (not scan).</li><li>Account name: <b>Accounts Hub</b>. Key:<div style="font:600 20px/1.5 Consolas,Menlo,monospace;letter-spacing:.12em;margin:6px 0;user-select:all">' + esc(r.secret).replace(/[2-7]/g, d => '<span style="color:var(--accent,#d4af6a)">' + d + '</span>') + '</div><div class="dim" style="font-size:12.5px;margin:-2px 0 6px">Letters A–Z and the numbers 2–7 only (numbers in colour). There are no zeros: a round one is always the letter O.</div><button type="button" class="small ghost" data-copy="' + esc(r.secret.replace(/ /g, '')) + '">Copy key</button> <span class="dim">Type: time-based</span></li><li>Type the 6-digit code it shows:</li></ol>' +
      '<div class="row" style="gap:8px"><input id="tfCode" inputmode="numeric" autocomplete="one-time-code" placeholder="123456" style="max-width:140px"><button type="button" class="primary" id="tfConfirm">Turn on</button></div>';
    $('tfConfirm').onclick = async () => { try { const x = await api('POST', '/api/2fa', { action: 'confirm', code: $('tfCode').value });
      $('tfBox').innerHTML = '<p><span class="cal-p ok">On</span> Other devices are signed out and will need a code next time.</p><p><b>Save these recovery codes now</b> (each works once if you lose your phone; they won\'t be shown again):</p><div class="num" style="line-height:1.8;user-select:all">' + x.recovery.map(esc).join('<br>') + '</div><button type="button" class="small ghost" data-copy="' + esc(x.recovery.join('\n')) + '">Copy all</button>' + '<div class="dim" style="font-size:12.5px;margin-top:4px">Recovery codes use 0–9 and A–F only: a round one is always a zero.</div>' + (forced ? '<p><button type="button" class="primary" id="tfGo">I\'ve saved them · open the hub</button></p>' : ''); $('tfErr').textContent = ''; if ($('tfGo')) $('tfGo').onclick = () => location.reload();
    } catch (e) { $('tfErr').textContent = e.message; } };
  };
}
function openSettings() {
  const s = S.settings;
  drawer('Settings',
    '<div class="field"><label for="sRate">€1 in £</label><input id="sRate" type="number" step="0.001" min="0" value="' + esc(s.eurGbp) + '"><span class="hint">Used to convert EU spend to pounds.</span></div>' +
    '<div class="field"><label for="sWarn">Warn this many days before the last day to edit</label><input id="sWarn" type="number" min="0" value="' + esc(s.warnDays) + '"></div>' +
    '<div class="field"><label for="sOtp">Check orders from this £ first</label><input id="sOtp" type="number" min="0" step="1" value="' + esc(s.otpMin ?? 0) + '"><span class="hint">Every order arriving today or tomorrow is checked for a delivery code, whatever it cost: Amazon gives codes by category as well as value (electronics often get one under £100). Orders at or above this amount are checked first. ' + otpInsight() + '</span></div>' +
    '<div class="field"><label for="sGrace">Days you can still change an S&amp;S order after its last day to edit</label><input id="sGrace" type="number" min="0" max="7" step="1" value="' + esc(s.editGrace ?? 2) + '"><span class="hint">Price alerts keep covering a delivery for this many days after Amazon\'s last day to edit (e.g. 2: last day Tuesday, alerts until Thursday), then close by themselves.</span></div>' +
    '<div class="field"><label class="check" style="margin:0"><input type="checkbox" id="sAutoOn"' + ((s.otpAuto || {}).on !== false ? ' checked' : '') + '> <span><b>Check for codes automatically through the day</b></span></label><label for="sAutoT" style="margin-top:8px">At these times (UK)</label><input id="sAutoT" value="' + esc(((s.otpAuto || {}).times || []).join(', ')) + '" placeholder="07:30, 10:00, 12:30, 15:00, 17:30, 20:00"><span class="hint">Amazon issues codes at different times of day, so each check re-opens the orders that still have no code. Only accounts with an order over the amount above, arriving today or tomorrow and still without a code, are checked; everything else is left alone. The account\'s profile needs to be open, or the Multilogin runner opens it.</span></div>' +
    '<div class="field"><label for="sOver">Flag A2A one-off orders over (£)</label><input id="sOver" type="number" min="0" step="1" value="' + esc(s.flagOver ?? 200) + '"><span class="hint">Orders above this get an amber flag on Today. Orders with no discount are always flagged. 0 turns the amount check off.</span></div>' +
    '<div class="field"><label for="sFull">Only flag full-price orders from (£)</label><input id="sFull" type="number" min="0" step="1" value="' + esc(s.flagFullMin ?? 10) + '"><span class="hint">Cheaper full-price orders aren\'t flagged. 0 flags every one.</span></div>' +
    '<div class="field"><label for="sStale">Flag subscription figures as out of date after (days)</label><input id="sStale" type="number" min="1" value="' + esc(s.staleDays) + '"></div>',
    '<span></span><button type="button" class="primary" id="sSave">Save settings</button>');
  $('sSave').addEventListener('click', async () => { try { await api('PUT', '/api/settings', { eurGbp: $('sRate').value, warnDays: $('sWarn').value, staleDays: $('sStale').value, flagOver: $('sOver').value, flagFullMin: $('sFull').value, otpMin: $('sOtp').value, editGrace: $('sGrace').value, otpAuto: { on: $('sAutoOn').checked, times: $('sAutoT').value } }); closeDrawer(); toast('Settings saved'); load(); } catch (e) { toast(e.message); } });
}
function openRunner() {
  const r = S.runner || {}; const age = r.seen ? (Date.now() - new Date(r.seen).getTime()) / 6e4 : null;
  const state = !r.set ? '<span class="chip idle">Not set up</span>' : age == null ? '<span class="chip warn">Key made · runner not seen yet</span>' : age < 15 ? '<span class="chip ok">Running · checked in ' + fmtAgo(r.seen) + '</span>' : '<span class="chip crit">Not running · last seen ' + fmtAgo(r.seen) + '</span>';
  const profs = (r.profiles && r.profiles.list) || []; const accts = sortedAccounts();
  const linkOf = pid => accts.find(a => a.mlx && a.mlx.id === pid);
  const emailIn = n => (String(n || '').match(/[^\s@]+@[^\s@]+\.[a-z]{2,}/i) || [''])[0];
  const rows = profs.map(pf => {
    const a = linkOf(pf.id); const isPo = !a && r.portalMlx && r.portalMlx.id === pf.id;
    const opts = '<option value="">Not linked</option><option value="portal"' + (isPo ? ' selected' : '') + '>Discount profile (portal offers + OA checks)</option>' + accts.map(x => '<option value="' + x.id + '"' + (a && a.id === x.id ? ' selected' : '') + '>' + esc(who(x)) + (x.mlx && x.mlx.id !== pf.id ? ' (linked to another profile)' : '') + '</option>').join('');
    return '<div class="mlx-row' + (a || isPo ? ' on' : '') + '"><div class="mlx-name">' + esc(pf.name) + '</div><select data-mlx="' + esc(pf.id) + '" aria-label="Account for ' + esc(pf.name) + '">' + opts + '</select>' +
      (a || isPo ? '' : '<button type="button" class="small" data-mlx-new="' + esc(pf.id) + '" data-email="' + esc(emailIn(pf.name)) + '" data-name="' + esc(pf.name) + '">Add as new account</button>') + '</div>';
  }).join('');
  const nLinked = profs.filter(pf => linkOf(pf.id) || (r.portalMlx && r.portalMlx.id === pf.id)).length;
  drawer('Multilogin runner',
    '<p style="margin:0">A small program on the computer that runs Multilogin. It opens each <b>linked</b> profile when there\'s work for it (the scheduled rounds, a <b>Sync</b> press or <b>Check for codes now</b>), lets HubAIO in that profile do its run, then closes it. Profiles you already have open are left alone.</p>' +
    '<div class="field"><label>Status</label><div>' + state + '</div>' + (r.note ? '<span class="hint">' + esc(r.note) + '</span>' : '') + '</div>' +
    (profs.length ? '<div class="field"><label>Your Multilogin profiles · ' + nLinked + ' of ' + profs.length + ' linked</label><span class="hint" style="margin-top:0">Pick the hub account each profile is signed into. Profiles left on <b>Not linked</b> are never opened. A profile not in the hub yet? Press <b>Add as new account</b>, then tick its stores.</span><div class="mlx-list">' + rows + '</div><span class="hint">List from the runner ' + fmtAgo(r.profiles.at) + '. New Multilogin profiles appear here within 30 minutes.</span></div>' : '') +
    '<details class="mlx-setup"' + (r.set ? '' : ' open') + '><summary><b>' + (r.set ? 'Set up the runner again or on another computer' : 'Set it up (about 10 minutes)') + '</b></summary><ol class="cn-steps">' +
    '<li>Press <b>New runner key</b> below and copy it.</li>' +
    '<li>On the computer that runs Multilogin, with Multilogin open and signed in, <a href="/api/runner-installer" download>download HubAIO-runner.zip</a>, unzip it and double-click <b>Install runner.bat</b> inside (not as administrator).</li>' +
    '<li>Paste the key and sign in to Multilogin once (the password isn\'t saved). Your profiles then appear on this page to link.</li><li>Choose what that computer does: <b>open pages I click</b> on your desktop, <b>background syncs</b> on an always-on VPS, or everything. Each computer gets its own key; making a new one never stops the others.</li></ol></details>' +
    '<div class="cn-code" id="rKey" hidden></div><p class="err" id="rErr"></p>',
    '<button type="button" class="' + (r.set ? '' : 'primary') + '" id="rNew">' + (r.set ? 'New runner key (for another computer)' : 'New runner key') + '</button>');
  $('rNew').onclick = async () => {
    try { const k = await api('POST', '/api/runner-key'); const el = $('rKey'); el.textContent = k.key; el.hidden = false; try { await navigator.clipboard.writeText(k.key); toast('Runner key copied'); } catch (e) {} S.runner = { ...r, set: true }; }
    catch (e) { $('rErr').textContent = e.message; }
  };
  const host = $('drawerHost');
  host.querySelectorAll('select[data-mlx]').forEach(sel => sel.onchange = async () => {
    const pid = sel.dataset.mlx; const acct = sel.value;
    try {
      if (acct) await api('POST', '/api/mlx-link', { accountId: acct, profileId: pid });
      else { const a = linkOf(pid); if (a) await api('POST', '/api/mlx-link', { accountId: a.id, profileId: null }); else if (r.portalMlx && r.portalMlx.id === pid) await api('POST', '/api/mlx-link', { accountId: 'portal', profileId: null }); }
      await load(); openRunner(); toast(acct ? 'Linked' : 'Unlinked');
    } catch (e) { $('rErr').textContent = e.message; }
  });
  host.querySelectorAll('[data-mlx-new]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      const email = b.dataset.email; const label = email || b.dataset.name;
      const made = await api('POST', '/api/accounts', { label, email, domains: ['uk'], profile: 'Multilogin · ' + b.dataset.name, order: S.accounts.size + 1 });
      await api('POST', '/api/mlx-link', { accountId: made.id, profileId: b.dataset.mlxNew });
      await load(); toast('Account added and linked. Tick its stores and card, then save.'); openAccount(S.accounts.get(made.id));
    } catch (e) { $('rErr').textContent = e.message; b.disabled = false; }
  });
}
function openDiscord() {
  const d = S.discord || {};
  const hrs = Array.from({ length: 24 }, (_, h) => '<option value="' + h + '"' + (h === d.hour ? ' selected' : '') + '>' + String(h).padStart(2, '0') + ':00</option>').join('');
  drawer('Discord alerts',
    '<p style="margin:0">Get red alerts on your phone the moment they appear, plus one summary each morning. Nothing is emailed.</p>' +
    '<div class="field"><label for="dUrl">Discord webhook link</label><input id="dUrl" placeholder="https://discord.com/api/webhooks/…" value="' + esc(d.url) + '" autocomplete="off"><span class="hint">In Discord: open your channel\'s settings › Integrations › Webhooks › New Webhook › Copy Webhook URL. Leave empty to turn alerts off.</span></div>' +
    '<label class="check"><input type="checkbox" id="dRed"' + (d.red !== false ? ' checked' : '') + '> <span><b>Instant red alerts</b><br><span class="dim">Signed out or robot check, wrong login, last day to edit today or tomorrow, an order cancelled after it went into your sheet. Checked every 5 minutes, each one sent once.</span></span></label>' +
    '<label class="check"><input type="checkbox" id="dSum"' + (d.summary !== false ? ' checked' : '') + '> <span><b>Morning briefing</b><br><span class="dim">Delivery codes due today, what\'s arriving today and tomorrow, S&amp;S locking, prep to send, A2A one-offs to add and anything that needs fixing.</span></span></label>' +
    '<label class="check"><input type="checkbox" id="dDigest"' + (d.digest ? ' checked' : '') + '> <span><b>Digest for the less urgent ones</b><br><span class="dim">New promotions, max-qty changes, promotions ending and "still open" reminders are gathered and sent together at 12:00 and 18:00. Price drops, re-buys, delivery codes, auto-edit reports and problems still go straight away.</span></span></label>' +
    '<label class="check"><input type="checkbox" id="dOtp"' + (d.otp ? ' checked' : '') + '> <span><b>Delivery codes</b><br><span class="dim">Post each new delivery one-time password as soon as it\'s read, with the email, store and item. Only turn this on for a private channel.</span></span></label>' +
    '<div class="prep-box"><b>Prep centre · delivery codes</b><span class="dim" style="font-size:12.5px">Each delivery code goes to your prep centre\'s own Discord channel as soon as it\'s found. Amazon: the code, what\'s in the parcel, the day it\'s arriving and the order number. Shop orders (codes from your emails): the shop, order number, courier and code. Parcels you\'ve marked personal aren\'t sent. No prices, no account emails. Codes still come to you as well.</span>' +
    '<div class="field"><label for="dEbay">eBay sales webhook link</label><input id="dEbay" placeholder="https://discord.com/api/webhooks/…" value="' + esc(d.ebayUrl || '') + '" autocomplete="off"><span class="hint">Each eBay sale, read from eBay\'s "You made the sale" email: item, quantity, custom label (SKU), order number, postage and dispatch-by. No prices or buyer details, so it\'s fine for the prep centre. Needs the inbox your eBay account emails to be one of your Mail mailboxes.</span></div>' +
    '<div class="field"><label for="dRet">Returns webhook link</label><input id="dRet" placeholder="https://discord.com/api/webhooks/…" value="' + esc(d.returnsUrl || '') + '" autocomplete="off"><span class="hint">Amazon removal shipments sent back to you: SKU, ASIN, sellable or not, carrier and tracking. Checked every 3 hours from your seller account. Make it in your Returns channel: settings › Integrations › Webhooks › Copy Webhook URL. Leave empty to stop.</span></div>' +
    '<div class="field"><label for="dRetSheet">Prep sheet for removals (Returns tab)</label><input id="dRetSheet" placeholder="' + (d.sheetLinked ? 'Leave empty to use the sheet already linked to the hub' : 'https://script.google.com/macros/s/…/exec') + '" value="' + esc(d.returnsSheetUrl || '') + '" autocomplete="off"><span class="hint">' + (d.returnsSheetError ? '<b class="hot-t">Last write failed: ' + esc(d.returnsSheetError) + '.</b> ' : '') + 'Each removal parcel is also added to the <b>Returns</b> tab: Return Date, Removal ID, Product Title, ASIN, EAN, SKU and Total Qty (columns A–G). The team\'s columns are left alone. If the Returns tab is in a different spreadsheet from the one linked to the hub, add the HubSync script there (Sheet setup › Copy sheet script) and paste its Web app URL here.</span></div>' +
    '<div class="field"><label for="dPrep">Prep centre webhook link</label><input id="dPrep" placeholder="https://discord.com/api/webhooks/…" value="' + esc(d.prepUrl || '') + '" autocomplete="off"><span class="hint">They make it in their channel: settings › Integrations › Webhooks › Copy Webhook URL. Leave empty to stop.</span></div>' +
    '<div class="row"><button type="button" class="small" id="dPrepTest">Send test to prep centre</button></div>' +
    '<div class="prep-link"><b>Let them check for codes</b><span class="dim" style="font-size:12.5px">A private link for the prep centre: it opens a page with one <b>Check for codes now</b> button that looks up today\'s delivery codes again: Amazon orders, and your mailboxes for shop orders (at most once every 5 minutes). It can\'t do anything else.</span>' +
    (d.prepKey ? '<div class="cn-code" id="dPrepLink">' + esc(location.origin + '/api/prep/' + d.prepKey) + '</div><div class="row"><button type="button" class="small primary" id="dPrepSend">Send link to their channel</button><button type="button" class="small" id="dPrepCopy">Copy link</button><button type="button" class="small ghost" id="dPrepNew">New link (old one stops)</button><button type="button" class="small ghost" id="dPrepOff">Turn link off</button></div>'
      : '<span class="dim" style="font-size:12.5px">' + (d.prepUrl ? 'Off. <button type="button" class="small" id="dPrepNew">Make a link</button>' : 'Save their webhook link first and a link is made for them.') + '</span>') + '</div></div>' +
    '<div class="field"><label for="dHour">Send the summary at</label><select id="dHour">' + hrs + '</select><span class="hint">Server time (UK).</span></div>' +
    '<div class="field"><label for="dOa">OA alert webhooks <span class="dim">(optional, one per line)</span></label><textarea id="dOa" rows="3" placeholder="https://discord.com/api/webhooks/…" autocomplete="off">' + esc((d.oaHooks || []).join('\n')) + '</textarea><span class="hint">Your OA monitor\'s re-buy and back-in-stock alerts go to every webhook listed here. Add as many channels as you like (up to 10).</span></div>' +
    '<label class="check"><input type="checkbox" id="dOaMain"' + (d.oaMain !== false ? ' checked' : '') + '> <span>Also send OA alerts to the main channel above</span></label>' +
    '<label class="check"><input type="checkbox" id="dOaBuys"' + (d.oaBuys ? ' checked' : '') + '> <span>Also post each new OA buy I log to these webhooks <span class="dim">(shop, item, ASIN, qty, paid, COG, discount)</span></span></label><p class="err" id="dErr"></p>',
    '<div class="row"><button type="button" id="dTest">Send test</button><button type="button" id="dNowSum">Send summary now</button><button type="button" id="dOaTest">Test OA webhooks</button></div><button type="button" class="primary" id="dSave">Save</button>');
  const save = async () => { $('dErr').textContent = ''; const body = { ebayUrl: $('dEbay').value.trim(), returnsSheetUrl: $('dRetSheet').value.trim(), returnsUrl: $('dRet').value.trim(), prepUrl: $('dPrep').value.trim(), digest: $('dDigest').checked, url: $('dUrl').value.trim(), otp: $('dOtp').checked, red: $('dRed').checked, summary: $('dSum').checked, hour: +$('dHour').value, oaHooks: $('dOa').value.split(/[\s,]+/).map(x => x.trim()).filter(Boolean), oaMain: $('dOaMain').checked, oaBuys: $('dOaBuys').checked }; await api('PUT', '/api/discord', body); S.discord = { ...S.discord, ...body }; };
  $('dSave').onclick = async () => { try { await save(); closeDrawer(); toast(S.discord.url ? 'Discord alerts on' : 'Discord alerts off'); } catch (e) { $('dErr').textContent = e.message; } };
  $('dTest').onclick = async () => { try { await save(); await api('POST', '/api/discord/test'); toast('Test sent. Check your Discord channel'); } catch (e) { $('dErr').textContent = e.message; } };
  const prepKeyAct = async extra => { try { await api('PUT', '/api/discord', { prepUrl: $('dPrep').value.trim(), ...extra }); await load(); openDiscord(); } catch (e) { $('dErr').textContent = e.message; } };
  if ($('dPrepSend')) $('dPrepSend').onclick = async () => { try { await save(); await api('POST', '/api/discord/prep-link'); toast('Link sent to the prep centre\'s channel. Ask them to pin it.'); } catch (e) { $('dErr').textContent = e.message; } };
  if ($('dPrepCopy')) $('dPrepCopy').onclick = () => copyText($('dPrepLink').textContent);
  if ($('dPrepNew')) $('dPrepNew').onclick = () => prepKeyAct({ prepNewKey: true });
  if ($('dPrepOff')) $('dPrepOff').onclick = () => { if (confirm('Turn the prep centre\'s link off? It stops working straight away.')) prepKeyAct({ prepLinkOff: true }); };
  $('dPrepTest').onclick = async () => { try { await save(); await api('POST', '/api/discord/test-prep'); toast('Test sent to the prep centre channel'); } catch (e) { $('dErr').textContent = e.message; } };
  $('dOaTest').onclick = async () => { try { await save(); await api('POST', '/api/discord/test-oa'); toast('Test sent to your OA webhooks'); } catch (e) { $('dErr').textContent = e.message; } };
  $('dNowSum').onclick = async () => { try { await save(); await api('POST', '/api/discord/summary'); toast('Summary sent'); } catch (e) { $('dErr').textContent = e.message; } };
}
async function openBackups() {
  drawer('Backups', '<div class="dim">Loading…</div>', '<a class="btn" id="bDl" href="/api/admin/backup/download">Download latest</a><div class="row"><button type="button" id="bNow">Back up now</button><button type="button" class="primary" id="bSave">Save</button></div>');
  let b; try { b = await api('GET', '/api/admin/backup'); } catch (e) { return toast(e.message); }
  const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
  bd.innerHTML = '<p style="margin:0">The hub copies its whole database every night and keeps 14 days on the server. Add somewhere off the server too, so a lost VPS doesn\'t lose your history.</p>' +
    '<div class="bk-stat"><div><span>Last server backup</span><b>' + (b.last ? fmtAgo(b.last) : 'Not yet') + '</b></div><div><span>Last off-server copy</span><b class="' + (b.lastErr ? 'hot' : '') + '">' + (b.lastOff ? fmtAgo(b.lastOff) : (b.webhook || b.dir) ? 'Not yet' : 'Not set up') + '</b></div></div>' + (b.lastErr ? '<p class="err" style="margin:0">Last attempt: ' + esc(b.lastErr) + '</p>' : '') +
    '<label class="check"><input type="checkbox" id="bDrive"' + (b.drive ? ' checked' : '') + '> <span><b>Weekly copy to my Google Drive</b>' + (b.driveLast ? ' <span class="dim">· last ' + fmtAgo(b.driveLast) + '</span>' : '') + '<br><span class="dim">Saved by your sheet\'s script into a Drive folder called "Accounts Hub backups" (newest 12 kept). After turning this on, copy the script again from Sheet setup, paste it over HubSync.gs and deploy a new version, allowing Drive access when Google asks.</span></span></label>' +
    '<div class="field"><label for="bHook">Private Discord channel webhook</label><input id="bHook" placeholder="https://discord.com/api/webhooks/…" value="' + esc(b.webhook) + '" autocomplete="off"><span class="hint">Each night\'s backup is posted as a file. Use a private channel only you can see, separate from your alerts channel.</span></div>' +
    '<div class="field"><label for="bDir">And/or a folder on the server</label><input id="bDir" placeholder="G:\\My Drive\\Hub backups" value="' + esc(b.dir) + '"><span class="hint">Install Google Drive for Desktop on the VPS and point this at a folder in it: Drive then copies each backup off the server. Keeps the last 30.</span></div><p class="err" id="bErr"></p>';
  const save = () => api('PUT', '/api/admin/backup', { webhook: $('bHook').value.trim(), dir: $('bDir').value.trim(), drive: $('bDrive').checked });
  $('bSave').onclick = async () => { try { await save(); toast('Backup settings saved'); openBackups(); } catch (e) { $('bErr').textContent = e.message; } };
  $('bNow').onclick = async () => { $('bNow').disabled = true; try { await save(); await api('POST', '/api/admin/backup/run'); toast('Backup done'); openBackups(); } catch (e) { $('bErr').textContent = e.message; $('bNow').disabled = false; } };
}
function connCode(token, key) { return 'HUBAIO1:' + btoa(JSON.stringify({ u: location.origin, t: token, k: key })); }
async function openConnect(id) {
  const a = S.accounts.get(id); if (!a) return;
  drawer('Connect HubAIO', '<div class="dim">Making a connection code…</div>', '<span class="dim" id="cnState"></span><button type="button" class="primary" id="cnCopy" disabled>Copy code</button>');
  let code; try { const r = await api('POST', '/api/connect-code', { accountId: id }); code = connCode(r.token, r.key); } catch (e) { return toast(e.message); }
  const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
  bd.innerHTML = '<p style="margin:0">This connects HubAIO in <b>' + esc(who(a)) + '</b>\'s browser profile' + (a.profile ? ' (' + esc(a.profile) + ')' : '') + ' to this account. Three steps:</p>' +
    '<ol class="cn-steps"><li><b>Copy the code below.</b><div class="cn-code" id="cnCode">' + esc(code) + '</div></li>' +
    '<li><b>Open ' + esc(who(a)) + '\'s own browser profile</b> (the Chrome or Multilogin profile signed into this Amazon account), click the <b>HubAIO</b> icon, then <b>Settings</b>.</li>' +
    '<li><b>Paste it into Connection code</b> at the top and press <b>Connect</b>. It fills in the hub address, token and sync key for you and tests the connection.</li></ol>' +
    '<div class="cn-live" id="cnLive"><i></i><span>Waiting for HubAIO in that profile to check in…</span></div>' +
    '<p class="dim" style="margin:0;font-size:12.5px">This code is for this profile only. Making it doesn\'t disconnect any other profile. Keep it private: it lets a browser send data into your hub. Codes you no longer use can be removed under your name menu › HubAIO connections.</p>';
  $('cnCopy').disabled = false; $('cnCopy').onclick = () => copyText(code);
  const started = Date.now();
  const watch = async () => { // turns green as soon as that profile checks in with the new code
    if (!$('cnLive')) return;
    try { await load(); } catch (e) {}
    const b2 = S.accounts.get(id); const seen = b2 && b2.extSeen && new Date(b2.extSeen).getTime() > started - 5000;
    if (seen && $('cnLive')) { $('cnLive').classList.add('ok'); $('cnLive').querySelector('span').textContent = 'Connected. HubAIO checked in ' + fmtAgo(b2.extSeen) + (b2.extVersion ? ' · v' + b2.extVersion : '') + '. Press Sync on any store to run it now.'; return; }
    setTimeout(watch, 5000);
  };
  setTimeout(watch, 5000);
}
async function openToken() { // name menu › HubAIO connections
  drawer('HubAIO connections', '<div class="dim">Loading…</div>', '<span></span><div class="row" style="gap:8px"><button type="button" id="cnSrc">＋ Add sourcing code</button><button type="button" class="primary" id="cnGo">Connect a profile</button></div>');
  $('cnSrc').onclick = () => { closeDrawer(); setTimeout(() => { const x = document.createElement('button'); x.dataset.po = 'connectsrc'; x.hidden = true; document.body.appendChild(x); x.click(); x.remove(); }, 0); };
  $('cnGo').onclick = () => { closeDrawer(); go('accounts'); };
  const paint = async () => {
    let r; try { r = await api('GET', '/api/connections'); } catch (e) { return toast(e.message); }
    const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
    bd.innerHTML = '<div class="row" style="margin:0 0 14px;align-items:center">' + extDl('btn small primary') + '<span class="dim" style="font-size:12.5px">Unzip it somewhere permanent, then Load unpacked on chrome://extensions. To update, replace the folder\'s files and press ↻ on the extension.</span></div>' + '<p style="margin:0">To connect a browser profile, open the account on the <b>Accounts</b> page and press <b>Connect HubAIO</b>. You get one code to paste into HubAIO\'s Settings in that profile.</p>' +
      '<span class="label">Connected profiles</span><div class="list">' + (r.connections.length ? r.connections.map(c => '<div class="list-row"><div><strong>' + esc(c.email || c.label || 'Deleted account') + '</strong><div class="dim" style="font-size:12px">Made ' + fmtAgo(c.created_at) + ' · ' + (c.last_used ? 'last used ' + fmtAgo(c.last_used) : 'not used yet') + '</div></div><button class="small danger" type="button" data-revoke-conn="' + c.id + '">Remove</button></div>').join('') : '<div class="dim">No profiles connected with a code yet.</div>') + '</div>' +
      (S.hasSyncToken ? '<p class="dim" style="margin:0;font-size:12.5px">Profiles set up earlier with your single sync token keep working too.</p>' : '');
    bd.querySelectorAll('[data-revoke-conn]').forEach(b => b.onclick = async () => { try { await api('DELETE', '/api/connections/' + b.dataset.revokeConn); toast('Removed. That profile stops syncing until you connect it again.'); paint(); } catch (e) { toast(e.message); } });
  };
  paint();
}
function openPassword() {
  drawer('Change password',
    '<form id="pwForm" style="display:grid;gap:14px"><div class="field"><label for="pCur">Current password</label><input id="pCur" type="password" autocomplete="current-password" required></div>' +
    '<div class="field"><label for="pNew">New password</label><input id="pNew" type="password" autocomplete="new-password" minlength="10" required><span class="hint">At least 10 characters. Other devices will be signed out.</span></div><p class="err" id="pErr"></p></form>',
    '<span></span><button type="submit" form="pwForm" class="primary">Change password</button>');
  $('pwForm').addEventListener('submit', async e => { e.preventDefault(); try { await api('POST', '/api/password', { current: $('pCur').value, next: $('pNew').value }); closeDrawer(); toast('Password changed'); } catch (err) { $('pErr').textContent = err.message; } });
}
async function openInvites() {
  drawer('Invites & users', '<div class="dim">Loading…</div>', '<span></span><button type="button" class="primary" id="ivNew">New invite code</button>');
  const paint = async () => {
    try {
      const [iv, us] = await Promise.all([api('GET', '/api/admin/invites'), api('GET', '/api/admin/users')]);
      const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
      bd.innerHTML = '<div class="field"><label for="ivNote">Who is the next invite for? (optional)</label><input id="ivNote" maxlength="80" placeholder="e.g. Dan"></div>' +
        '<span class="label">Invite codes</span><div class="list">' + (iv.invites.length ? iv.invites.map(i => '<div class="list-row"><div><span class="num">' + esc(i.code) + '</span>' + (i.note ? ' <span class="dim">· ' + esc(i.note) + '</span>' : '') + '</div>' + (i.used_by ? '<span class="chip ok">Used by ' + esc(i.used_by) + '</span>' : '<div class="row"><button class="small" type="button" data-copy="' + esc(i.code) + '">Copy</button><button class="small danger" type="button" data-revoke="' + esc(i.code) + '">Revoke</button></div>') + '</div>').join('') : '<div class="dim">No invites yet.</div>') + '</div>' +
        '<span class="label">Users</span><div class="list">' + us.users.map(u => '<div class="list-row"><div><strong>' + esc(u.username) + '</strong> <span class="dim">· ' + plural(u.accounts, 'account') + (u.is_admin ? ' · admin' : '') + '</span></div>' + (u.username === S.me.username ? '' : '<button class="small danger" type="button" data-deluser="' + u.id + '" data-name="' + esc(u.username) + '">Remove</button>') + '</div>').join('') + '</div><div id="uConfirm"></div>' +
        '<p class="dim" style="margin:0">Send the code with this address: <span class="num">' + esc(location.origin) + '</span>. They choose their own username and password and start with an empty hub. You can\'t see their data and they can\'t see yours.</p>';
      bd.querySelectorAll('[data-revoke]').forEach(b => b.onclick = async () => { try { await api('DELETE', '/api/admin/invites/' + b.dataset.revoke); paint(); } catch (e) { toast(e.message); } });
      bd.querySelectorAll('[data-deluser]').forEach(b => b.onclick = () => {
        $('uConfirm').innerHTML = '<div class="confirm"><span>Remove <strong>' + esc(b.dataset.name) + "</strong> and all their data? This can't be undone.</span><div class=\"row\"><button type=\"button\" class=\"small\" id=\"uNo\">Cancel</button><button type=\"button\" class=\"small primary\" id=\"uYes\">Yes, remove</button></div></div>";
        $('uNo').onclick = () => $('uConfirm').innerHTML = '';
        $('uYes').onclick = async () => { try { await api('DELETE', '/api/admin/users/' + b.dataset.deluser); toast('User removed'); paint(); } catch (e) { toast(e.message); } };
      });
    } catch (e) { toast(e.message); }
  };
  $('ivNew').onclick = async () => { try { const note = ($('ivNote') || {}).value || ''; const r = await api('POST', '/api/admin/invites', { note }); await paint(); copyText(r.code, true); toast('Invite ' + r.code + ' copied'); } catch (e) { toast(e.message); } };
  paint();
}

// ---------- paste import ----------
function parsePayloads(text) {
  const out = []; const re = /LEWIAIO1:(\{[\s\S]*?\})(?=\s*(?:LEWIAIO1:|$))/g; let m;
  while ((m = re.exec(text))) { try { out.push(JSON.parse(m[1])); } catch (e) {} }
  if (!out.length) { try { const j = JSON.parse(text.trim()); (Array.isArray(j) ? j : [j]).forEach(x => x && x.domain && out.push(x)); } catch (e) {} }
  return out.filter(p => p && DOMS[p.domain]);
}
function openImport(prefill) {
  drawer('Paste sync',
    '<div class="field"><label for="iText">Sync text from HubAIO</label><textarea id="iText" placeholder="LEWIAIO1:{…}">' + esc(prefill) + '</textarea><span class="hint">For a profile that can\'t reach the hub directly: press <em>Copy for hub</em> in HubAIO and paste here. Ctrl+V anywhere on the page also works.</span></div><div id="iList" style="display:grid;gap:10px"></div>',
    '<span class="dim" id="iCount"></span><button type="button" class="primary" id="iSave" disabled>Save to hub</button>');
  const refresh = () => {
    const ps = parsePayloads($('iText').value);
    $('iCount').textContent = $('iText').value.trim() ? (ps.length ? ps.length + ' sync' + (ps.length > 1 ? 's' : '') + ' found' : 'No sync text found') : '';
    $('iSave').disabled = !ps.length || !S.accounts.size; const opts = sortedAccounts();
    $('iList').innerHTML = !ps.length ? '' : !opts.length ? '<div class="banner">Add the account first, then paste again.</div>' : ps.map((p, i) => {
      const match = S.accounts.get(p.key) || null;
      return '<div class="imp"><div class="row"><span class="dom">' + DOMS[p.domain].name + '</span>' + (Number.isFinite(+p.liveSubs) && p.liveSubs !== null ? '<strong class="num">' + esc(+p.liveSubs) + '</strong> live subs' : '') + (Array.isArray(p.orders) ? ' · ' + plural(p.orders.length, 'order') : '') + (p.lockDate ? ' · edit by ' + fmtDay(p.lockDate) : '') + '</div>' +
        '<div class="field"><label for="iAcc-' + i + '">Save to account</label><select id="iAcc-' + i + '"><option value="">Choose…</option>' + opts.map(a => '<option value="' + esc(a.id) + '"' + (match && match.id === a.id ? ' selected' : '') + '>' + esc(a.label) + '</option>').join('') + '</select>' + (match ? '' : '<span class="hint">No sync key matched. Pick the account, then set its sync key in HubAIO.</span>') + '</div></div>';
    }).join('');
    return ps;
  };
  $('iText').addEventListener('input', refresh); refresh();
  $('iSave').addEventListener('click', async () => {
    const ps = refresh(); const items = ps.map((p, i) => ({ accountId: $('iAcc-' + i).value, payload: p }));
    if (items.some(x => !x.accountId)) { toast('Choose an account for each sync'); return; }
    $('iSave').disabled = true;
    try { const r = await api('POST', '/api/sync', { items }); const ok = r.results.filter(x => x.ok); const nw = ok.reduce((s, x) => s + (x.newOrders || 0), 0); closeDrawer(); toast(ok.length + ' of ' + items.length + ' saved' + (nw ? ' · ' + plural(nw, 'new order') : '')); load(); }
    catch (e) { $('iSave').disabled = false; toast(e.message); }
  });
}
document.addEventListener('paste', e => {
  if ($('appView').hidden) return; if (e.target.closest && e.target.closest('input,textarea')) return;
  const t = (e.clipboardData || window.clipboardData).getData('text'); if (t && /LEWIAIO1:/.test(t)) { e.preventDefault(); openImport(t); }
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (VIEWS.some(v => v.id === h) && h !== UI.view) { UI.view = h; render(); } });

// ---------- STK COG: fill STK's own Update List with cost per unit (VAT included) by SKU = YYMMDD-ASIN ----------
const CG = () => (UI.cog ||= { items: null, busy: false, res: null, name: '', overwrite: false, loadedAt: 0 });
async function cogLoad(force) {
  const c = CG(); if (c.busy || (!force && Date.now() - c.loadedAt < 20000)) return;
  c.busy = true; c.loadedAt = Date.now(); try { c.items = (await api('GET', '/api/cog')).items; } catch (e) { c.items = c.items || []; } c.busy = false;
  if (UI.view === 'stk') render();
}
// Prep runs <-> FBA shipments: which batch in STK each run's units are, so the right cost goes on the right batch
async function cogRunsLoad(force) { const c = CG(); if (c.rBusy || (!force && Date.now() - (c.rAt || 0) < 20000)) return; c.rBusy = true; c.rAt = Date.now(); try { c.runs = await api('GET', '/api/cog/runs'); } catch (e) { c.runs = c.runs || { runs: [], err: e.message }; } c.rBusy = false; if (UI.view === 'stk') render(); }
function cogRunsPanel() {
  const c = CG(); cogRunsLoad(); const d = c.runs;
  const on = !d || d.match !== false;
  const hd = '<div class="panel-hd"><h2>Prep runs → FBA shipments</h2><span class="dim" style="font-size:12.5px">' + (on ? 'Only needed when a SKU has been through Prep runs at different costs: link those batches to their shipment so STK gets the right cost. A SKU with only one possible cost fills by itself.' : 'Matching is off. SKUs with one possible cost fill as normal. Where a SKU has had different costs, each STK batch gets the latest Prep run ordered by that batch\'s date, marked <b>by date</b> in the results.') + '</span>' +
    '<label class="check" style="margin-left:auto;white-space:nowrap" title="On: the hub asks you to pick when a SKU could have two costs. Off: it uses the latest run by date."><input type="checkbox" data-cogmatch' + (on ? ' checked' : '') + '> <span><b>Match shipments</b></span></label></div>';
  if (!d) return '<section class="panel">' + hd + '<div class="panel-bd"><p class="dim">Loading…</p></div></section>';
  if (!on) return '<section class="panel">' + hd + '</section>';
  const ib = d.inbound || {};
  const inb = '<div class="row" style="gap:10px;align-items:center;margin:0 0 12px;flex-wrap:wrap"><span class="dim" style="font-size:12.5px">' + (!ib.set ? 'Amazon shipments: add your Seller API details (Listings page) to read them. Until then the hub uses the shipments in the STK file you drop.' : ib.error ? '<span class="hot-t">Amazon shipments: ' + esc(ib.error) + '</span>' : 'Amazon shipments checked ' + (ib.at ? fmtAgo(ib.at) : 'not yet') + ' · ' + plural(ib.shipments || 0, 'shipment') + ' known') + '</span>' + (ib.set ? '<button type="button" class="small ghost" data-act="cog-inb">Check shipments now</button>' : '') + '</div>';
  if (!d.runs.length) return '<section class="panel">' + hd + '<div class="panel-bd">' + inb + '<p class="dim">No finalised Prep runs yet.</p></div></section>';
  const fmtD = x => x ? fmtDay(x) : '?';
  const sk = (r, k) => {
    const linked = k.links.map(l => '<span class="cal-p ok" style="margin:0 4px 4px 0" title="' + esc((l.name || '') + (l.status ? ' · ' + l.status : '')) + '"><span class="ship-id">' + esc(l.shipment) + '</span>' + copyIco(l.shipment) + '<span class="nosel"> ×' + l.qty + (l.day ? ' · ' + fmtD(l.day) : '') + (l.how === 'you' ? ' · you' : '') + '</span> <button type="button" class="linkish" data-act="cog-unlink" data-run="' + esc(r.runAt) + '" data-sku="' + esc(k.sku) + '" data-ship="' + esc(l.shipment) + '" title="Remove this link">✕</button></span>').join('');
    const pick = k.choose ? '<div style="margin-top:4px"><span class="hot-t" style="font-size:12.5px">Which shipment are these ' + k.need + ' in?</span> ' + k.choose.map(o => '<span class="ship-opt"><span class="ship-id">' + esc(o.id) + '</span>' + copyIco(o.id) + '<span class="nosel dim">' + o.cap + ' units · ' + fmtD(o.day) + '</span><button type="button" class="small" data-act="cog-pick" data-run="' + esc(r.runAt) + '" data-sku="' + esc(k.sku) + '" data-ship="' + esc(o.id) + '" title="Link these ' + k.need + ' to ' + esc(o.id) + '">Link</button></span>').join('') + '</div>' : '';
    const typed = k.need ? '<div class="row" style="gap:6px;margin-top:4px"><input class="num" style="width:150px" placeholder="FBA15… shipment ID" data-cogship="' + esc(r.runAt) + '|' + esc(k.sku) + '" aria-label="Shipment ID for ' + esc(k.sku) + '"><button type="button" class="small ghost" data-act="cog-type" data-run="' + esc(r.runAt) + '" data-sku="' + esc(k.sku) + '">Link</button></div>' : '';
    const st = !k.need ? '<span class="ok-t">✓ linked</span>' : k.oneCost && !k.links.length ? '<span class="ok-t" title="Every Prep run of this SKU cost the same, so STK fills every shipment of it with that cost">✓ one cost: no link needed</span>' : k.choose ? '' : '<span class="dim">' + (k.links.length ? k.need + ' still to ship' : 'not in a shipment yet') + '</span>';
    if (k.need && k.oneCost && !k.links.length) return '<tr><td class="num">' + esc(k.sku) + '<div class="dim" style="font-size:11.5px">' + esc(String(k.title || '').slice(0, 60)) + '</div></td><td class="num">' + k.qty + '</td><td class="num">' + (k.cost != null ? money(k.cost, 'GBP', 2) : '–') + '</td><td>' + st + '</td></tr>';
    return '<tr><td class="num">' + esc(k.sku) + '<div class="dim" style="font-size:11.5px">' + esc(String(k.title || '').slice(0, 60)) + '</div></td><td class="num">' + k.qty + '</td><td class="num">' + (k.cost != null ? money(k.cost, 'GBP', 2) : '–') + '</td><td>' + linked + st + pick + typed + '</td></tr>';
  };
  const runCard = r => { const n = r.skus.length, ok = r.skus.filter(k => !k.need || (k.oneCost && !k.links.length)).length, ch = r.skus.filter(k => k.choose).length;
    return '<details class="snsu"' + (ch || c.rOpen === r.runAt ? ' open' : '') + '><summary><span class="snsu-who"><b>Prep run · finalised ' + fmtD(r.runAt.slice(0, 10)) + ' ' + new Date(r.runAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + '</b></span><span class="dim">' + plural(n, 'SKU') + ' · ' + ok + ' sorted' + (ch ? '</span><span class="hot-t">' + ch + ' to choose' : '') + '</span></summary>' +
      '<div class="tbl-wrap"><table class="cog-tbl"><thead><tr><th>SKU</th><th>Qty</th><th>COG inc VAT</th><th>Shipment</th></tr></thead><tbody>' + r.skus.map(k => sk(r, k)).join('') + '</tbody></table></div></details>'; };
  return '<section class="panel">' + hd + '<div class="panel-bd">' + inb + (d.waiting ? '<p class="hint hot-t" style="margin:0 0 10px">' + plural(d.waiting, 'SKU') + ' could be in more than one shipment: pick the right one below.</p>' : '') + d.runs.map(runCard).join('') + '</div></section>';
}
function feedBanner() {
  const n = S.feedOpen || 0; if (!n) return '';
  return '<section class="panel cog-banner feed-banner"><div><b>🔔 ' + plural(n, 'price alert') + ' to action</b><span class="dim"> · price drops, promotions or max qty increases on your subscriptions</span></div><button type="button" class="primary small" data-view="alerts">Open alerts ›</button></section>';
}
function cogBanner() {
  const n = (S.cog || {}).pending || 0; if (!n) return '';
  return '<section class="panel cog-banner"><div><b>🧾 New COG file ready for upload to STK</b><span class="dim"> · ' + plural(n, 'SKU') + ' waiting since ' + fmtAgo(S.cog.since) + '</span></div><button type="button" class="primary small" data-view="stk">Fill STK file ›</button></section>';
}
function viewStk() {
  const c = CG(); cogLoad(); const items = c.items || [];
  const waiting = items.filter(i => !i.uploadedAt), done = items.filter(i => i.uploadedAt);
  const r = c.res && c.res.report;
  const row = i => '<tr><td class="num">' + esc(i.sku) + (i.liveSku ? '<div class="dim" style="font-size:11.5px" title="You already sell this ASIN under another SKU. In STK the cost goes on that SKU: the hub fills it there when you drop the Update List">sold as ' + esc(i.liveSku) + '</div>' : '') + '</td><td class="cog-t">' + esc(String(i.title || '').slice(0, 70)) + '</td><td class="num">' + (i.qty || '–') + '</td><td class="num">' + (i.cog != null ? money(i.cog, 'GBP', 2) : '<span class="hot-t">no price</span>') + '</td><td class="dim">' + esc(i.reason || '') + ' · ' + fmtAgo(i.addedAt) + '</td></tr>';
  return '<div class="page-head"><div><h1 class="page-title">STK COG</h1><p class="dim" style="margin:6px 0 0;max-width:720px">Your cost per unit (VAT included) for every SKU, worked out from the orders in the hub: SKU = order date + ASIN (e.g. 261013-B00QQB81PS). The same item bought on several accounts on the same day is one SKU, cost = total ÷ quantity. STK has no API and uses 2FA, so you do the upload: it takes four clicks.</p></div></div>' +
    '<section class="panel cog-steps"><ol>' +
      '<li><b>In STK</b>, download the <b>Update List</b> for your COG (leave it exactly as STK gives it).</li>' +
      '<li><b>Drop it below.</b> The hub fills <code>UNIT_COST_VAT_INCLUSIVE</code> and <code>PURCHASE_DATE</code> for every SKU it knows. Nothing else changes, so <code>UNIQUE_NUMBER</code> stays as STK needs it.</li>' +
      '<li><b>Upload the filled file</b> back into STK.</li>' +
      '<li>Press <b>Mark as uploaded</b>, so the reminder and Discord alert stop.</li></ol></section>' +
    '<section class="panel"><div class="panel-hd"><h2>Fill your STK Update List</h2></div><div class="panel-bd">' +
      '<label class="cog-drop" id="cogDrop"><input type="file" id="cogFile" accept=".txt,.tsv,.csv,text/plain,text/csv" hidden><b>Drop the STK Update List here</b><span class="dim">or click to choose the file (.txt / .csv)</span></label>' +
      '<label class="check" style="margin:10px 0 0"><input type="checkbox" id="cogOver"' + (c.overwrite ? ' checked' : '') + '> <span>Also replace costs that are already filled in <span class="dim">(normally off: only empty costs are filled)</span></span></label>' +
      '<label class="check" style="margin:6px 0 0"><input type="checkbox" id="cogAll"' + (c.all ? ' checked' : '') + '> <span>Also fill SKUs that didn\'t go through a Prep run, from order history <span class="dim">(normally off: only SKUs you finalised in a Prep run are filled, with exactly that run\'s cost)</span></span></label>' +
      (c.err ? '<p class="err">' + esc(c.err) + '</p>' : '') +
      (r ? '<div class="cog-res"><div class="cog-figs"><div><span class="big ok-t">' + r.filled + '</span><span class="dim">costs filled</span></div><div><span class="big">' + r.already + '</span><span class="dim">already had a cost</span></div><div><span class="big">' + (r.prepOnly ? (r.notPrep || []).length : r.notFound.length) + '</span><span class="dim">' + (r.prepOnly ? 'not from a Prep run' : 'not found in the hub') + '</span></div></div>' +
        '<p class="dim" style="margin:6px 0 10px">' + esc(c.name) + ' · ' + plural(r.rows, 'SKU') + ' in the file</p>' +
        ((r.fixed || []).some(f => f.ship) ? '<div class="tbl-wrap" style="margin:0 0 10px"><table class="cog-tbl"><thead><tr><th>SKU</th><th>Shipment</th><th>Qty</th><th>STK had</th><th>Now</th></tr></thead><tbody>' + r.fixed.map(f => '<tr><td class="num">' + esc(f.sku) + '</td><td class="num">' + esc(f.ship || '–') + '</td><td class="num">' + (f.qty || '–') + (f.runQty && f.runQty !== f.qty ? ' <span class="dim">of ' + f.runQty + '</span>' : '') + '</td><td class="num">' + (f.was ? '£' + esc(f.was) + ' <span class="dim" title="STK copies the SKU\'s previous cost onto a new batch">(copied)</span>' : '<span class="dim">empty</span>') + '</td><td class="num ok-t">' + money(f.cost, 'GBP', 2) + ' <span class="cal-p ' + (f.how === 'by date' ? 'brass' : 'ok') + '" style="font-family:inherit" title="' + (f.how === 'one cost' ? 'Every Prep run this batch could be from cost the same' : f.how === 'by date' ? 'Shipment matching is off: the latest Prep run ordered by this batch\'s date (' + (f.choices || 2) + ' costs were possible)' : 'This batch is linked to the Prep run(s) it came from') + '">' + esc(f.how || 'linked') + '</span></td></tr>').join('') + '</tbody></table></div><p class="hint">Each Prep run is matched to its SKU\'s shipment in STK: the one with the same quantity, dated on or after the order. Check these before you upload.</p>' : '') +
        (r.nearest.length ? '<p class="hint">' + plural(r.nearest.length, 'SKU') + ' had no order on that exact day, so the closest order date (within 7 days) was used: ' + r.nearest.slice(0, 8).map(x => esc(x.sku) + ' ← ' + esc(x.from)).join(', ') + (r.nearest.length > 8 ? '…' : '') + '</p>' : '') +
        ((r.mismatch || []).length ? '<p class="hint hot-t">' + plural(r.mismatch.length, 'batch', 'batches') + ' left as they were: STK\'s unit count doesn\'t match the Prep run units linked to them (' + r.mismatch.slice(0, 6).map(x => esc(x.sku) + ' ' + esc(x.ship) + ': STK ' + x.rowQty + ', runs ' + x.units).join('; ') + '). Check the link below.</p>' : '') +
        ((r.older || []).length ? '<p class="hint">' + plural(r.older.length, 'batch', 'batches') + ' are older than any Prep run for that SKU, so they were left as they are: ' + r.older.slice(0, 8).map(esc).join(', ') + (r.older.length > 8 ? '…' : '') + '</p>' : '') +
        ((r.unlinked || []).length ? '<p class="hint">' + plural(r.unlinked.length, 'batch', 'batches') + ' of Prep run SKUs could be from runs with different costs and aren\'t linked, so they were left as they are: ' + r.unlinked.slice(0, 8).map(esc).join(', ') + (r.unlinked.length > 8 ? '…' : '') + '. If one of them is a run\'s, link it under <b>Prep runs → FBA shipments</b> and drop the file again.</p>' : '') +
        (r.prepOnly && (r.batches || []).length ? '<p class="hint hot-t">' + plural(r.batches.length, 'SKU') + ' from a Prep run had more than one empty batch in STK and no dates to tell them apart, so they were left blank. Fill them in STK: ' + [...new Set(r.batches)].slice(0, 20).map(esc).join(', ') + '</p>' : '') +
        (r.prepOnly && (r.notPrep || []).length ? '<details class="cog-nf"><summary>Not from a Prep run (' + r.notPrep.length + '): left blank</summary><div class="num">' + r.notPrep.slice(0, 300).map(esc).join(' · ') + '</div><p class="dim">Older stock, other shops, or orders you didn\'t finalise in a Prep run. Tick "Also fill SKUs that didn\'t go through a Prep run" to fill these from order history.</p></details>' : '') +
        (r.notFound.length ? '<details class="cog-nf"><summary>Not found (' + r.notFound.length + '): left empty for you to fill in STK</summary><div class="num">' + r.notFound.slice(0, 300).map(esc).join(' · ') + '</div><p class="dim">Usually older stock, retail (OA) buys, or orders from accounts not in the hub.</p></details>' : '') +
        '<div class="cog-act"><button type="button" class="primary" data-act="cog-dl"' + (r.filled ? '' : ' disabled') + '>Download filled file</button><button type="button" data-act="cog-done">Mark as uploaded</button></div></div>' : '') +
    '</div></section>' +
    cogRunsPanel() +
    '<section class="panel"><div class="panel-hd"><h2>Waiting for STK</h2><span class="dim" style="font-size:12.5px">' + (waiting.length ? plural(waiting.length, 'SKU') + ' added by Prep runs since your last upload' : 'Nothing waiting') + '</span>' +
      '<div class="cog-hd-act"><button type="button" class="small ghost" data-act="cog-add">Add last 7 days</button>' + (waiting.length ? '<a class="btn small ghost" href="/api/cog/list.csv">List (CSV)</a><button type="button" class="small" data-act="cog-done">Mark as uploaded</button>' : '') + '</div></div>' +
      '<div class="panel-bd">' + (c.items == null ? '<p class="dim">Loading…</p>' : waiting.length ? '<div class="tbl-wrap"><table class="cog-tbl"><thead><tr><th>SKU</th><th>Item</th><th>Qty</th><th>COG inc VAT</th><th>Added</th></tr></thead><tbody>' + waiting.map(row).join('') + '</tbody></table></div>' :
        '<div class="empty" style="padding:18px 8px"><strong>All uploaded</strong><span>When you send a Prep run, its SKUs land here and you get a Discord alert with the list attached.</span></div>') +
      (done.length ? '<details class="cog-nf" style="margin-top:12px"><summary>Uploaded in the last 2 weeks (' + done.length + ')</summary><div class="tbl-wrap"><table class="cog-tbl"><tbody>' + done.slice(0, 200).map(row).join('') + '</tbody></table></div></details>' : '') +
    '</div></section>';
}
async function cogFill(file) {
  const c = CG(); if (!file) return; c.err = ''; c.res = null; c.name = file.name;
  if (/\.xlsx?$/i.test(file.name)) { c.err = 'That\'s an Excel file. Download the Update List from STK as text/CSV, or open it and Save As "Text (Tab delimited)", then drop that here.'; render(); return; }
  try { const text = await file.text(); c.res = await api('POST', '/api/cog/fill', { text, overwrite: c.overwrite, all: !!c.all }); cogRunsLoad(true); toast(c.res.report.filled ? plural(c.res.report.filled, 'cost') + ' filled. Download the file and upload it to STK.' : 'Nothing to fill in that file.'); }
  catch (e) { c.err = e.message; }
  render();
}
document.addEventListener('change', e => {
  if (e.target.id === 'cogFile') cogFill(e.target.files[0]);
  if (e.target.id === 'cogOver') CG().overwrite = e.target.checked;
  if (e.target.id === 'cogAll') CG().all = e.target.checked;
  if (e.target.matches && e.target.matches('[data-cogmatch]')) { const on = e.target.checked; api('POST', '/api/cog/match', { on }).then(() => { const c = CG(); if (c.runs) c.runs.match = on; toast(on ? 'Shipment matching on: you pick where a SKU could have two costs' : 'Shipment matching off: SKUs with different costs use the latest run by date'); cogRunsLoad(true); render(); }).catch(err => { toast(err.message); e.target.checked = !on; }); }
});
document.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('#cogDrop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('#cogDrop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('#cogDrop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); cogFill(e.dataTransfer.files[0]); });
async function cogAct(act, a) {
  const c = CG();
  if (act === 'cog-dl') {
    const name = c.name.replace(/(\.[^.]+)?$/, m => '-filled' + (m || '.txt'));
    const blob = new Blob([c.res.text], { type: 'text/plain;charset=utf-8' }); const u = URL.createObjectURL(blob);
    const l = document.createElement('a'); l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    toast('Saved ' + name + '. Upload it in STK, then press Mark as uploaded.');
  } else if (act === 'cog-done') {
    if (!confirm('Mark the waiting COG as uploaded to STK?')) return;
    a.disabled = true; try { await api('POST', '/api/cog/uploaded', {}); c.res = null; toast('Marked as uploaded.'); await load(); await cogLoad(true); } catch (e) { toast(e.message); a.disabled = false; }
  } else if (act === 'cog-pick' || act === 'cog-type') {
    const shipId = act === 'cog-pick' ? a.dataset.ship : ((document.querySelector('[data-cogship="' + CSS.escape(a.dataset.run + '|' + a.dataset.sku) + '"]') || {}).value || '').trim();
    if (!shipId) return toast('Type the FBA shipment ID first');
    if (!confirm('Link ' + a.dataset.sku + ' from this Prep run to shipment ' + shipId + '?\n\nIts cost goes on that shipment\'s batch in STK.')) return;
    a.disabled = true; try { const r = await api('POST', '/api/cog/link', { runAt: a.dataset.run, sku: a.dataset.sku, shipment: shipId }); c.rOpen = a.dataset.run; toast(plural(r.linked, 'unit') + ' linked to ' + shipId); await cogRunsLoad(true); } catch (e) { toast(e.message); a.disabled = false; }
  } else if (act === 'cog-unlink') {
    if (!confirm('Remove the link between ' + a.dataset.sku + ' and ' + a.dataset.ship + '?')) return;
    try { await api('POST', '/api/cog/unlink', { runAt: a.dataset.run, sku: a.dataset.sku, shipment: a.dataset.ship }); c.rOpen = a.dataset.run; await cogRunsLoad(true); } catch (e) { toast(e.message); }
  } else if (act === 'cog-inb') {
    a.disabled = true; a.textContent = 'Checking…'; try { const r = await api('POST', '/api/cog/inbound-sync', {}); toast(plural(r.shipments, 'shipment') + ' read from Amazon'); await cogRunsLoad(true); } catch (e) { toast(e.message); await cogRunsLoad(true); }
  } else if (act === 'cog-add') {
    a.disabled = true; try { const r = await api('POST', '/api/cog/add', { days: 7 }); toast(r.added ? plural(r.added, 'SKU') + ' added from the last 7 days.' : 'Every SKU from the last 7 days is already listed.'); await load(); await cogLoad(true); } catch (e) { toast(e.message); a.disabled = false; }
  }
}

// ---------- Alerts: price drops, new promotions and order-limit changes from your scraper, matched to your subscriptions ----------
const FA = () => (UI.fa ||= { data: null, at: 0, busy: false, type: '' });
async function faLoad(force) { const f = FA(); if (f.busy || (!force && Date.now() - f.at < 15000)) return; f.busy = true; f.at = Date.now(); try { f.data = await api('GET', '/api/feed-alerts'); } catch (e) { f.data = f.data || { alerts: [], live: false, watched: 0 }; } f.busy = false; if (UI.view === 'alerts') render(); }
const AMZ_ID = { uk: 'A3P5ROKL5A1OLE', de: 'A3JWKAKR8XB7XF', fr: 'A1X6FK5RDHNB96', it: 'A11IL2PNWYJU7H', es: 'A1AT7YVPFBWXBL' }; // Amazon's own seller ID per store: alert links open Amazon's offer, not a third-party seller's
const FA_HOW = { promo: ['Promo price drop', 'Purchased on promo and the price has since reduced'], voucher: ['Voucher price drop', 'Purchased on voucher and the price has since reduced'], both: ['Promo + voucher price drop', 'Purchased on promo and voucher and the price has since reduced'], plain: ['Price drop', 'Purchased at full price and the price has since reduced'], unknown: ['Price drop', 'The price has reduced since you bought it'], mixed: ['Price drop', 'Accounts bought it different ways: see each account'] };
const FA_TAG = { promo: 'on promo', voucher: 'on voucher', both: 'on promo + voucher', plain: 'full price' };
const FA_T = { rebuy: ['Buy again', 'ok'], price: ['Sub price drop', 'ok'], promo: ['New promotion', 'brass'], replen: ['Replen · promo live', 'replen'], limit: ['Max qty up', 'info'], priceup: ['Price up', 'hot'], promoend: ['Promotion ended', 'hot'], amazonout: ['Amazon out', 'hot'], amazonback: ['Amazon back', 'ok'] };
const faT = t => FA_T[t] || [String(t || 'Change'), 'info'];
// a replen only counts when every account's last order of the item is 7 or more days old (from the alert, else from your orders here)
function replenAge(a) { const x = a.data || {}; const ids = [...new Set([...(x.deliveries || []).map(d => d.accountId), ...(x.accountIds || []), ...((x.per || []).map(p => p.accountId))].filter(Boolean))]; const asin = String(a.asin || '').toUpperCase();
  let min = null; for (const id of ids) { const dv = (x.deliveries || []).find(d => d.accountId === id); let last = dv && dv.bought || null;
    for (const p of S.purchases || []) if (p.accountId === id && p.domain === a.domain && !p.cancelled && (p.items || []).some(i => String(i.asin || '').toUpperCase() === asin)) { const dy = pDate(p); if (dy && (!last || dy > last)) last = dy; }
    if (last) { const ago = -daysTo(last); if (min == null || ago < min) min = ago; } }
  return min; } // null: no order of it found here, so it's older than anything the hub keeps
const RPS = { v: null, busy: false, at: 0 }; // replen settings: days to wait and which reminders
async function rpsLoad() { if (RPS.busy || Date.now() - RPS.at < 300000) return; RPS.busy = true; RPS.at = Date.now(); try { RPS.v = await api('GET', '/api/replen-settings'); render(); } catch (e) { } RPS.busy = false; }
const replenDays = () => (RPS.v && RPS.v.days) || 7;
const replenOk = a => { const ag = replenAge(a); return ag == null || ag >= replenDays(); };
function replenBox() { rpsLoad(); const v = RPS.v || { days: 7, morning: true, afternoon: true, evening: true };
  const ck = (k, l, h) => '<label style="display:inline-flex;gap:6px;align-items:center;margin-right:14px"><input type="checkbox" id="rp_' + k + '"' + (v[k] ? ' checked' : '') + '> ' + l + ' <span class="dim">(' + h + ')</span></label>';
  return '<div class="panel" style="padding:10px 14px;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center"><b style="margin-right:4px">Replen alerts</b>' + ck('morning', 'Morning', '9am') + ck('afternoon', 'Afternoon', '2pm') + ck('evening', 'Evening', '7pm') +
    '<label style="display:inline-flex;gap:6px;align-items:center">Days <input id="rp_days" type="number" min="1" max="60" step="1" value="' + v.days + '" style="width:64px" aria-label="Days after the last order before a replen alert"></label><button type="button" class="small" id="rpSave">Save</button>' +
    '<span class="dim" style="font-size:12.5px;flex-basis:100%">A replen alerts once the last order is ' + v.days + '+ days old, then reminds you at the times ticked until you press Actioned. Untick all three for one alert and no reminders.</span></div>'; }
function watchPill(d) { // the Amazon watch as one light: green when it read something in the last 20 minutes
  const w = d.watch || {}; const ok = w.lastAt && Date.now() - new Date(w.lastAt) < 20 * 60e3;
  const tip = (w.lastAt ? 'Last reading ' + fmtAgo(w.lastAt) + ' · ' + (w.lastHour || 0) + ' read in the last hour' : 'No readings yet: open the Discount profile with HubAIO') + (w.skipped3p ? ' · ' + w.skipped3p + ' bought from third-party sellers not watched' : '') + (d.remindMin > 0 ? ' · open alerts repeat on Discord every ' + d.remindMin + ' min until Actioned' : ' · repeats off');
  return '<span class="watch-pill" title="' + esc(tip) + '"><span class="dot ' + (ok ? 'ok' : 'warn') + '"></span>Amazon watch · <b>' + (w.items || 0) + '</b> tracked' + (w.lastAt ? '<span class="dim"> · ' + fmtAgo(w.lastAt) + '</span>' : '') + '</span>';
}
function viewAlerts() { rpsLoad();
  const f = FA(); faLoad(); const d = f.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Price alerts</h1><p class="dim" style="margin:6px 0 0;max-width:720px">Price drops, promotions, replens and max qty rises on Amazon\'s own offer, matched to what\'s subscribed on each account and sent to your Discord.</p></div>' + (d ? watchPill(d) : '') + '</div>';
  if (!d) return head + '<p class="dim">Loading…</p>';
  const OTHER = ['priceup', 'promoend', 'amazonout', 'amazonback']; const isType = (a, k) => !k || (k === 'replen' ? a.type === 'replen' && replenOk(a) : k === 'promo' ? a.type === 'promo' || (a.type === 'replen' && !replenOk(a)) : a.type === k) || (k === 'change' && OTHER.includes(a.type));
  const list = d.alerts.filter(a => isType(a, f.type)); const rpBox = f.type === 'replen' ? replenBox() : '';
  const chips = '<div class="cp-chips" style="margin:0 0 12px">' + [['', 'All'], ['price', 'Sub price drops'], ['promo', 'Promotions'], ['replen', 'Replen'], ['limit', 'Max qty'], ['change', 'Other changes']].map(([k, l]) => '<button type="button" class="cp-chip' + (f.type === k ? ' on' : '') + '" data-fa="' + k + '">' + l + ' <span class="dim">' + d.alerts.filter(a => isType(a, k) && !a.doneAt).length + '</span></button>').join('') + '</div>';
  const row = a => { const x = a.data || {}; const dm = DOMS[a.domain] || DOMS.uk; const c = x.currency || dm.ccy; const tld = dm.tld; const amzLink = 'https://www.amazon.' + tld + '/dp/' + a.asin + '?smid=' + (AMZ_ID[a.domain] || AMZ_ID.uk) + '&psc=1';
    const what = a.type === 'price' ? (x.further != null ? '<b class="ok-t">Further drop ' + money(x.further, c, 2) + '</b>' : x.drop != null ? '<b class="ok-t">Down ' + money(x.drop, c, 2) + '</b>' : '<b class="ok-t">Down</b>') + ' · now ' + money(x.price, c, 2) + (x.how ? '<div class="dim" style="font-size:12.5px">' + esc((FA_HOW[x.how] || FA_HOW.plain)[1]) + '</div>' : '')
      : a.type === 'promo' ? '<b>' + esc(x.promo) + '</b>' + (x.price != null ? ' · ' + money(x.price, c, 2) : '')
      : a.type === 'replen' ? '<b>' + esc(x.promo || 'Promotion live') + '</b>' + (x.price != null ? ' · ' + money(x.price, c, 2) : '') + (x.paused && !a.doneAt ? '<div class="warn-t" style="font-size:12.5px">Promotion not showing right now · waiting: you\'ll be pinged the moment it\'s back</div>' : '') + (replenOk(a) ? '<div class="dim" style="font-size:12.5px">Last bought ' + (replenAge(a) != null ? replenAge(a) + ' days ago' : 'over 7 days ago') + ' on a promotion and the delivery\'s still open: subscribe again to buy more on this promo</div>' : '<div class="dim" style="font-size:12.5px">Not a replen yet: last bought ' + replenAge(a) + ' day' + (replenAge(a) === 1 ? '' : 's') + ' ago (needs 7+)</div>')
      : a.type === 'priceup' ? '<b class="hot-t">Price up</b> to ' + money(x.price, c, 2) + (x.was != null ? ' (was ' + money(x.was, c, 2) + ')' : '')
      : a.type === 'promoend' ? '<b class="hot-t">Promotion ended</b> · ' + esc(x.was || '') + (x.price != null ? ' · now ' + money(x.price, c, 2) : '')
      : a.type === 'amazonout' ? '<b class="hot-t">Amazon not selling it</b> · ' + esc(x.why || '')
      : a.type === 'amazonback' ? '<b class="ok-t">Amazon selling it again</b>' + (x.price != null ? ' at ' + money(x.price, c, 2) : '')
      : 'Max qty ' + (x.maxQty > x.was ? 'up' : 'down') + ' to <b>' + (x.maxQty >= 30 ? '30+ (limit lifted)' : x.maxQty) + '</b> (was ' + x.was + ') · sold by Amazon';
    const per = x.per || (x.accountIds || []).map((id, i) => ({ accountId: id, name: (x.accounts || [])[i] }));
    const dl = Object.fromEntries((x.deliveries || []).map(z => [z.accountId, z]));
    const accts = per.map(y => { const ac = S.accounts.get(y.accountId); const dv = dl[y.accountId];
      let info = a.type !== 'price' ? '' : ((y.first ?? y.list ?? y.paid) == null ? '' : 'bought at ' + money(y.first ?? y.list ?? y.paid, c, 2)) + (FA_TAG[y.how] ? ' <b>(' + FA_TAG[y.how] + ')</b>' : '') + ((y.first ?? y.list ?? y.paid) == null ? '' : '') + (y.first != null && y.list != null && Math.abs(y.list - y.first) > 0.009 ? ' · order now ' + money(y.list, c, 2) + (y.list < y.first ? ' ✓' : '') : '') + (y.est != null && y.paid != null && Math.abs(y.est - x.price) > 0.009 ? ' · ≈ ' + money(y.est, c, 2) + ' with your discount' : '');
      const os = a.type === 'price' ? (y.orders || []).filter(o => o.was != null) : []; // 2+ open orders of the item in this delivery: each one listed
      const ordHtml = os.length > 1 ? '<span class="fa-ords">' + os.map(o => '<span>↳ order <span class="num">' + esc(o.id) + '</span> · qty ' + o.qty + ' · bought at ' + money(o.was, c, 2) + (o.was > x.price + 0.004 ? '' : ' <span class="dim">(no drop)</span>') + '</span>').join('') + '</span>' : '';
      if (os.length > 1) info = os.length + ' orders in this delivery' + (FA_TAG[y.how] ? ' <b>(' + FA_TAG[y.how] + ')</b>' : '') + (y.est != null && y.paid != null && Math.abs(y.est - x.price) > 0.009 ? ' · ≈ ' + money(y.est, c, 2) + ' with your discount' : '');
      return '<a class="fa-acct" href="' + snsUrl(a.domain) + '" data-acct="' + esc(y.accountId) + '" target="_blank" rel="noopener" title="Open Subscribe &amp; Save in this account\'s profile">' + esc(ac ? shortName(ac) : y.name || '?') + (info ? ' <span class="dim">' + info + '</span>' : '') + (dv && (dv.until || dv.lock) ? ' <span class="dim">· edit until ' + fmtDay(dv.until || dv.lock) + '</span>' : '') + ' ↗' + ordHtml + '</a>'; }).join('');
    return '<div class="fa-row' + (a.doneAt ? ' done' : '') + '"><span class="cal-p ' + (a.type === 'replen' && !replenOk(a) ? 'brass' : faT(a.type)[1]) + '">' + (a.type === 'price' ? (x.cleared != null ? 'Further ' + (FA_HOW[x.how] || FA_HOW.plain)[0].toLowerCase() : (FA_HOW[x.how] || FA_HOW.plain)[0]) : a.type === 'replen' && !replenOk(a) ? 'Promotion live' : faT(a.type)[0]) + '</span><div class="fa-main"><div><a class="num" href="' + esc(amzLink) + '" title="Amazon\'s own offer" target="_blank" rel="noopener">' + esc(a.asin) + '</a><span class="fa-copy"><button type="button" data-copy="' + esc(a.asin) + '" title="Copy the ASIN">ASIN</button><button type="button" data-copy="' + esc(amzLink) + '" title="Copy the link to Amazon\'s own offer">Link</button></span>' + ' <span class="otp-dom">' + dm.name + '</span> · ' + what + '</div>' +
      '<div class="fa-accts"><span class="dim">Accounts that require editing:</span>' + accts + '</div></div><div class="fa-side"><span class="dim fa-when">' + fmtAgo(a.at) + '</span>' +
      (a.type === 'promo' && !a.expired && !a.doneAt ? '<button type="button" class="small primary" data-farevise="' + a.id + '" title="Opens Amazon\'s revise-payment page for every pending order of this item on these accounts, each in its own tab">Revise payment ↗</button>' : '') +
      (a.superseded ? '<span class="dim fa-exp">Replaced by a newer reading</span>' : a.untrue ? '<span class="dim fa-exp">Closed · no longer true (price back up, promotion ended or order gone)</span>' : a.expired ? '<span class="dim fa-exp">Expired · delivery locked</span>' : a.doneAt ? '<button type="button" class="small ghost" data-fadone="' + a.id + '" data-undo="1">Undo</button>' : (a.type === 'price' ? '<button type="button" class="small primary" data-faae="' + a.id + '" title="Switch the seller on these accounts\' subscriptions now (accounts with Auto-edit on)">🤖 Auto-edit now</button> ' : '') + '<button type="button" class="small" data-fadone="' + a.id + '" title="' + (a.type === 'price' ? 'Clears this item. You\'re alerted again only if the price drops further.' : 'Clears this alert') + (d.remindMin > 0 && ['price', 'promo', 'limit', 'amazonback'].includes(a.type) ? ' and stops the Discord repeats' : '') + '">✓ Actioned</button>' + (a.reminds ? ' <span class="dim">repeated ' + a.reminds + '×</span>' : '')) + '</div></div>'; };
  const isRep = a => a.type === 'replen' && replenOk(a);
  const reps = d.alerts.filter(a => isRep(a) && !a.doneAt);
  const repBox = '<section class="panel rep-panel"><div class="panel-hd"><h2><span class="cal-p replen">Replen</span> Subscribe again</h2><span class="dim" style="font-size:12.5px">Promotions live on items last bought ' + replenDays() + '+ days ago with the delivery still open. Amazon won\'t take the same item again inside 168 hours, so if it says too soon, try again later. ' + (RPS.v && !(RPS.v.morning || RPS.v.afternoon || RPS.v.evening) ? 'Alerted once on Discord (no reminders picked)' : 'Reminded on Discord at ' + [['morning', '9am'], ['afternoon', '2pm'], ['evening', '7pm']].filter(([k]) => !RPS.v || RPS.v[k]).map(x => x[1]).join(', ').replace(/, ([^,]*)$/, ' and $1')) + ' while the promotion is live. If it ends, the replen waits here and pings again when it\'s back, until you tick ✓ Actioned.</span></div><div class="panel-bd">' +
    (reps.length ? '<div class="fa-list">' + reps.map(row).join('') + '</div>' : '<p class="dim" style="margin:0">No replens right now.</p>') + '</div></section>';
  const open = list.filter(a => !a.doneAt && (f.type === 'replen' || !isRep(a))), cleared = list.filter(a => a.doneAt);
  const wn = (d.wording || []).filter(w => w.status === 'new'); const wd = (d.wording || []).filter(w => w.status !== 'new');
  const wording = d.admin && (d.wording || []).length ? '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>New promotion wording</h2><span class="dim" style="font-size:12.5px">Promotions are “3 for 2”, “Any 2 for”, “Save X on 1 when you buy 2” and “BOGOF”. Also “3 for the price of 2”. Seller promotions (“Save X% on 1 when you buy 3 qualifying items”) and vouchers never alert; anything else waits here for you.</span></div><div class="panel-bd">' +
    (wn.length ? wn.map(w => '<div class="fa-row"><div class="fa-main"><div><b>“' + esc(w.example) + '”</b></div><div class="dim" style="font-size:12.5px">seen ' + fmtAgo(w.first_at) + (w.asin ? ' on <span class="num">' + esc(w.asin) + '</span>' : '') + (w.domain ? ' · <b>amazon.' + esc(({ uk: 'co.uk' })[w.domain] || w.domain) + '</b>' : '') + ' · ' + plural(w.seen, 'time') + '</div></div><div class="fa-side"><button type="button" class="small primary" data-word="promo" data-tpl="' + esc(w.template) + '">It\'s a promotion</button><button type="button" class="small ghost" data-word="ignore" data-tpl="' + esc(w.template) + '">Not a promotion</button></div></div>').join('') : '<p class="dim" style="margin:0">Nothing new: every wording seen so far has been sorted.</p>') +
    (wd.length ? '<details class="cog-nf" style="margin-top:10px"><summary>Decided (' + wd.length + ')</summary>' + wd.map(w => '<div style="font-size:13px;margin:4px 0">“' + esc(w.example) + '” · ' + (w.status === 'promo' ? '<span class="ok-t">promotion</span>' : '<span class="dim">ignored</span>') + ' <button type="button" class="small ghost" data-word="new" data-tpl="' + esc(w.template) + '">Change</button></div>').join('') + '</details>' : '') + '</div></section>' : '';
  const PL = d.promos || []; const pf = f.pl || 'live'; const pLive = PL.filter(x => x.live), pEnd = PL.filter(x => !x.live);
  const pShow = pf === 'live' ? pLive : pf === 'ended' ? pEnd : PL;
  const dayFmt = t => { try { return new Date(t + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return t; } };
  const pRow = x => { const dm = DOMS[x.domain] || DOMS.uk; const link = 'https://www.amazon.' + dm.tld + '/dp/' + x.asin + '?smid=' + (AMZ_ID[x.domain] || AMZ_ID.uk) + '&psc=1';
    return '<tr><td><a href="' + link + '" target="_blank" rel="noopener">' + esc(x.title || 'View on Amazon') + '</a><div class="dim" style="font-size:12px"><span class="num dl-asin" title="Click to copy" data-copy="' + esc(x.asin) + '">' + esc(x.asin) + '</span>' + (x.domain !== 'uk' ? ' · ' + esc(x.domain.toUpperCase()) : '') + '</div></td>' +
      '<td><b>' + esc(x.promo) + '</b></td><td class="r">' + (x.price != null ? money(x.price, dm.ccy, 2) : '<span class="dim">–</span>') + '</td>' +
      '<td>' + dayFmt(x.first) + '</td><td>' + (x.live ? '<span class="cal-p ok">Live</span>' : '<span class="dim">Ended ' + dayFmt(x.last) + '</span>') + '</td></tr>'; };
  const promosPanel = '<section class="panel" style="margin-top:16px"><div class="panel-hd"><h2>Promotions seen</h2><span class="dim" style="font-size:12.5px">Every promotion the Amazon watch has read on Amazon\'s own offer, last 60 days, whether or not it alerted</span></div><div class="panel-bd">' +
    '<div class="cp-chips" style="margin:0 0 12px">' + [['live', 'Live now (' + pLive.length + ')'], ['ended', 'Ended (' + pEnd.length + ')'], ['all', 'All (' + PL.length + ')']].map(([k, l]) => '<button type="button" class="cp-chip' + (pf === k ? ' on' : '') + '" data-faplf="' + k + '">' + l + '</button>').join('') + '</div>' +
    (pShow.length ? '<div class="tablewrap"><table><thead><tr><th>Item</th><th>Promotion</th><th class="r">Price now</th><th>First seen</th><th>Status</th></tr></thead><tbody>' + pShow.map(pRow).join('') + '</tbody></table></div>'
      : '<div class="empty" style="padding:18px 8px"><strong>' + (PL.length ? 'Nothing here' : 'No promotions seen yet') + '</strong><span>' + (PL.length ? 'Try another filter.' : 'They\'re listed here as the Amazon watch reads them.') + '</span></div>') + '</div></section>';
  allLoad(); const AL = ALL.data ? ALL.data.filter(x => ['price', 'promo', 'auto'].includes(x.kind)) : null; const ak = f.ak || 'all'; // Amazon only: subscriptions, promotions, auto-edits (OA lives on Deals found)
  const KN = { all: 'All', price: 'Sub price drops', promo: 'Promotions', auto: 'Auto-edit' };
  const alShow = !AL ? [] : AL.filter(x => (ak === 'all' || x.kind === ak) && (!f.aopen || x.open));
  const allBox = !AL ? '' : fold('allalerts', '<section class="panel"><div class="panel-hd"><h2>Everything · last 7 days</h2><span class="dim" style="font-size:12.5px">Your Amazon subscriptions: sub price drops, promotions and auto-edits, newest first. OA deals and re-buys are on Deals found.</span></div><div class="panel-bd">' +
    '<div class="cp-chips" style="margin:0 0 10px">' + Object.entries(KN).map(([k, l]) => { const n = k === 'all' ? AL.length : AL.filter(x => x.kind === k).length; return n || k === 'all' ? '<button type="button" class="cp-chip' + (ak === k ? ' on' : '') + '" data-ak="' + k + '">' + l + ' (' + n + ')</button>' : ''; }).join('') +
    '<label class="dl-live" style="margin-left:8px"><input type="checkbox" id="akOpen"' + (f.aopen ? ' checked' : '') + '> Open only</label></div>' +
    (alShow.length ? '<div class="all-list">' + alShow.slice(0, 120).map(x => '<div class="all-row' + (x.open ? '' : ' done') + '"><span class="cal-p ' + (x.type === 'replen' && (x.okR = replenOk({ asin: x.asin, domain: x.domain, data: x.data || {} })) ? 'replen' : x.type === 'replen' ? 'brass' : { price: 'crit', promo: 'brass', oa: 'ok', deal: 'ok', auto: 'idle' }[x.kind] || 'idle') + '">' + esc(x.type === 'replen' && !x.okR ? 'Promotion live' : x.tag) + (x.region ? ' · ' + esc(x.region) : '') + '</span><div class="all-main"><b>' + esc(String(x.title || '').slice(0, 90)) + '</b><span class="dim">' + esc(x.line || '') + '</span></div><span class="dim all-when">' + (x.at && !isNaN(Date.parse(x.at)) ? fmtAgo(x.at) : '') + '</span>' +
      (x.link ? '<a class="small btn ghost" href="' + esc(x.link) + '" target="_blank" rel="noopener noreferrer">↗</a>' : '') + '<button type="button" class="small ghost" data-view="' + x.go + '">Open</button></div>').join('') + '</div>' + (alShow.length > 120 ? '<p class="dim">…and ' + (alShow.length - 120) + ' more</p>' : '')
      : '<p class="dim" style="margin:0">Nothing ' + (f.aopen ? 'open ' : '') + 'here in the last 7 days.</p>') + '</div></section>', true);
  aeLoad(); const AEv = AE.data;
  const aeBox = !AEv ? '' : fold('autoedit', '<section class="panel"><div class="panel-hd"><h2>Auto-edit on price drops</h2><span class="dim" style="font-size:12.5px">When a price drop alert names an account, HubAIO in that account switches the seller on that delivery\'s subscription: to Amazon only, or if it\'s already Amazon only, to top-rated, Save, then straight back to Amazon only. Each save is checked. Only before the last day to edit.</span></div><div class="panel-bd">' +
    '<label class="dl-live" style="margin:0 0 12px"><input type="checkbox" id="aePause"' + (AEv.paused ? ' checked' : '') + '> Pause all auto-edits</label>' +
    '<div class="ae-accts">' + AEv.accounts.map(a => '<label class="ae-acct"><input type="checkbox" data-aeacct="' + esc(a.id) + '"' + (a.on ? ' checked' : '') + (AEv.paused ? ' disabled' : '') + '> ' + esc(a.name) + '</label>').join('') + '</div>' +
    '<div style="margin-top:8px"><button type="button" class="small ghost" data-aeall="1">All on</button> <button type="button" class="small ghost" data-aeall="0">All off</button></div>' +
    (AEv.recent.length ? '<details class="dl-help" style="margin-top:12px"><summary>Last 7 days (' + AEv.recent.length + ')</summary><div class="tablewrap"><table><thead><tr><th>When</th><th>Account</th><th>ASIN</th><th>Result</th></tr></thead><tbody>' + AEv.recent.map(x => '<tr><td>' + fmtAgo(x.at) + '</td><td>' + esc(x.account) + '</td><td class="num">' + esc(x.asin) + (x.domain !== 'uk' ? ' · ' + esc(x.domain.toUpperCase()) : '') + (x.info && x.info.orderId ? '<div class="dim" style="font-size:12px">order ' + esc(x.info.orderId) + (x.info.qty ? ' · qty ' + x.info.qty : '') + '</div>' : '') + '</td><td>' + (x.info && x.info.total != null ? (() => { const cc = x.domain === 'uk' ? 'GBP' : 'EUR'; const q = x.info.qty || 1; const cf = x.conf; const nt = cf && cf.status === 'done' ? cf.total : null;
      const cog = nt != null ? Math.round(((x.info.share ?? x.info.total) - (x.info.total - nt)) / q * 100 + 1e-6) / 100 : x.info.cog;
      return '<div style="font-size:12.5px">Total ' + money(x.info.total, cc, 2) + (nt != null ? ' → <b>' + money(nt, cc, 2) + '</b> <span class="cal-p ok">saved ' + money(x.info.total - nt, cc, 2) + '</span>' : cf && cf.status === 'waiting' ? ' <span class="dim">· new total read ' + (cf.due && Date.parse(cf.due) > Date.now() ? 'in ' + Math.max(1, Math.round((Date.parse(cf.due) - Date.now()) / 6e4)) + ' min' : 'shortly') + '</span>' : cf && cf.status === 'unconfirmed' ? ' <span class="hot">· unchanged after 30 minutes</span>' : '') +
        ' <a class="small" href="https://sas.selleramp.com/sas/lookup?search_term=' + encodeURIComponent(x.asin) + (x.domain === 'uk' && cog != null ? '&sas_cost_price=' + (+cog).toFixed(2) : '') + '" target="_blank" rel="noopener">SAS ↗</a></div>'; })() : '') + (x.status === 'done' ? '<span class="cal-p ok">Done</span> ' : x.status === 'queued' || x.status === 'working' ? '<span class="dim">' + (x.status === 'queued' ? 'Waiting for HubAIO' : 'Working…') + '</span> ' : '<span class="hot">Edit by hand</span> <a class="small" href="https://www.amazon.' + ({ uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' }[x.domain] || 'co.uk') + '/auto-deliveries/subscriptions/edit?subscriptionId=' + encodeURIComponent(x.sid || '') + '&editAction=changeItemCriteriaPreference&sourcePage=myd" data-acct="' + esc(x.accountId || '') + '" target="_blank" rel="noopener noreferrer">Open subscription ↗</a> ') + '<span class="dim">' + esc(x.message) + '</span></td></tr>').join('') + '</tbody></table></div></details>' : '') +
    '</div></section>', false);
  rbwLoad(); const nR = (RBW.list || []).length;
  const rbw = '<p class="dim" style="margin:0 0 12px;font-size:12.5px">★ ' + plural(nR, 'item') + ' on your <a href="#rebuy" data-view="rebuy">Re-buy watcher</a>.</p>';
  return head + '<section class="panel"><div class="panel-hd"><h2>Recent alerts</h2><span class="dim" style="font-size:12.5px">Last 30 days · open alerts repeat on Discord for up to 3 days</span>' + (S.feedOpen ? '<button type="button" class="small" data-fadoneall style="margin-left:auto">Mark all ' + S.feedOpen + ' as actioned</button>' : '') + '</div><div class="panel-bd">' + chips + rpBox +
    (open.length ? '<div class="fa-list">' + open.map(row).join('') + '</div>' : '<div class="empty" style="padding:22px 8px"><strong>' + (cleared.length ? 'All done' : 'No alerts yet') + '</strong><span>' + 'They appear here the moment a subscribed item drops in price, gets a promotion or has its max qty raised by Amazon.' + '</span></div>') +
    (cleared.length ? '<details class="cog-nf" style="margin-top:12px"><summary>Done and expired (' + cleared.length + '): ticked items alert again only if they drop further while their delivery can still be changed</summary><div class="fa-list" style="margin-top:8px">' + cleared.map(row).join('') + '</div></details>' : '') + '</div></section>' + repBox + aeBox + wording + rbw + fold('promos', promosPanel) + allBox;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-faplf]'); if (!b) return; FA().pl = b.dataset.faplf; render(); });
document.addEventListener('click', async e => { const d = e.target.closest('[data-rbwdel]'); if (!d) return; try { await api('DELETE', '/api/rebuy?id=' + d.dataset.rbwdel); toast('Removed from Re-buy watch'); } catch (err) { toast(err.message); } rbwLoad(true); });
document.addEventListener('change', async e => { const t = e.target.closest('[data-rbwset]'); if (!t) return; try { await api('PUT', '/api/rebuy', { id: +t.dataset.rbwset, target: t.value }); toast('Re-buy price saved'); } catch (err) { toast(err.message); } rbwLoad(true); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fadoneall]'); if (!b) return; if (!confirm('Mark every open alert as actioned? Their Discord repeats stop. Nothing changes on Amazon.')) return; b.disabled = true;
  try { const r = await api('POST', '/api/feed-alerts/done-all'); toast(plural(r.n, 'alert') + ' marked as actioned'); FA().at = 0; await faLoad(true); load(); } catch (err) { toast(err.message); b.disabled = false; }
});
document.addEventListener('click', async e => {
  const ae = e.target.closest('[data-faae]'); if (ae) { ae.disabled = true;
    try { const r = await api('POST', '/api/feed-alerts/autoedit', { id: +ae.dataset.faae });
      const parts = [r.queued.length ? 'Switching ' + r.queued.join(', ') : '', r.byHand.length ? 'edit by hand: ' + r.byHand.join(', ') : '', r.late.length ? 'too late to edit: ' + r.late.join(', ') : '', r.off.length ? 'Auto-edit off: ' + r.off.join(', ') : ''].filter(Boolean);
      toast((r.queued.length ? '🤖 ' : '') + (parts.join(' · ') || 'Nothing to switch: each account already has a switch waiting') + (r.queued.length ? '. Report on Discord when done, new totals 15–20 min later.' : ''));
      FA().at = 0; await faLoad(true); load(); } catch (err) { toast(err.message); ae.disabled = false; } return; }
  const b = e.target.closest('[data-fadone]'); if (!b) return; b.disabled = true;
  try { await api('POST', '/api/feed-alerts/done', { id: +b.dataset.fadone, undo: !!b.dataset.undo }); FA().at = 0; await faLoad(true); load(); if (!b.dataset.undo) toast('Actioned. Repeats stopped; a new change alerts again.'); } catch (err) { toast(err.message); b.disabled = false; }
});
document.addEventListener('click', e => { const b = e.target.closest('[data-fa]'); if (!b) return; FA().type = b.dataset.fa; render(); });
document.addEventListener('click', async e => { const b = e.target.closest('[data-word]'); if (!b) return; b.disabled = true;
  try { await api('POST', '/api/admin/feed/wording', { template: b.dataset.tpl, verdict: b.dataset.word }); toast(b.dataset.word === 'promo' ? 'Saved: that wording now counts as a promotion. Items showing it alert on their next scraper update.' : b.dataset.word === 'ignore' ? 'Saved: that wording is ignored' : 'Moved back to undecided'); FA().at = 0; faLoad(true); } catch (err) { toast(err.message); b.disabled = false; } });
document.addEventListener('click', async e => { // promotion alert: revise payment on every pending order of that item, each in its own tab
  const b = e.target.closest('[data-farevise]'); if (!b) return; b.disabled = true;
  try {
    const r = await api('GET', '/api/feed-alerts/orders?id=' + b.dataset.farevise);
    if (!r.orders.length) { toast('No pending orders for ' + r.asin + ' on these accounts yet (the S&S delivery may not have been ordered)'); b.disabled = false; return; }
    let n = 0; for (const o of r.orders) { try { await api('POST', '/api/open-in-profile', { accountId: o.accountId, url: 'https://www.amazon.' + (DOMS[o.domain] || DOMS.uk).tld + '/cpe/revisepayments?orderId=' + encodeURIComponent(o.orderId) }); n++; } catch (err) {} }
    const accts = new Set(r.orders.map(o => o.accountId)).size;
    toast('Opening ' + plural(n, 'order') + ' on ' + plural(accts, 'account') + ': each in its own tab, in a separate window in that profile');
  } catch (err) { toast(err.message); }
  b.disabled = false;
});

async function openFeed() {
  drawer('Scraper feed', '<div class="dim">Loading…</div>', '<span class="dim" id="fdNote"></span><div class="row"><button type="button" id="fdTest">Send test alert</button><button type="button" class="primary" id="fdSave">Save</button></div>');
  let s; try { s = await api('GET', '/api/admin/feed'); } catch (e) { return toast(e.message); }
  const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
  const ex = JSON.stringify({ asin: 'B00QQB81PS', marketplace: 'uk', price: 14.99, promo: 'Save 10% with voucher', maxQty: 3, seller: 'Amazon.co.uk', inStock: true }, null, 2);
  bd.innerHTML = '<p style="margin:0">Your scraper sends one update per ASIN to the hub. The hub ignores anything that isn\'t in an upcoming Subscribe &amp; Save delivery you can still edit (on your accounts or your users\' accounts) and alerts straight away when one of those items drops in price, gets a new promotion or has its max qty raised by Amazon.</p>' +
    '<label class="feed-live"><input type="checkbox" id="fdLive"' + (s.live ? ' checked' : '') + '><span class="sw"></span><span><b>' + (s.live ? 'Live' : 'Not live') + '</b><br><span class="dim">' + (s.live ? 'Updates are checked and alerts are sent.' : 'Updates are received and counted (so you can check the connection) but no alerts are sent.') + '</span></span></label>' +
    '<div class="bk-stat"><div><span>Last update</span><b>' + (s.lastAt ? fmtAgo(s.lastAt) : 'None yet') + '</b></div><div><span>This hour</span><b>' + s.thisHour.received.toLocaleString() + '</b></div><div><span>Subscribed items</span><b>' + s.watched + '</b></div><div><span>Alerts this hour</span><b>' + s.thisHour.alerts + '</b></div></div>' +
    '<div class="field"><label>Send updates to</label><div class="feed-copy"><code>' + esc(s.url) + '</code>' + copyIco(s.url) + '</div><span class="hint">POST, JSON body, one update or a list of them.</span></div>' +
    '<div class="field"><label>Feed key</label><div class="feed-copy"><code id="fdKey">' + esc(s.key) + '</code>' + copyIco(s.key) + '<button type="button" class="small ghost" id="fdNew">New key</button></div><span class="hint">Send it as the header <code>X-Feed-Key</code>. If your scraper can\'t add headers, use <code>' + esc(s.url) + '/' + esc(s.key.slice(0, 8)) + '…</code> (the key on the end of the address). Keep it private.</span></div>' +
    '<div class="field"><label for="fdOnly">Price drops to alert on</label><select id="fdOnly"><option value="promo"' + (s.priceOnly !== 'all' ? ' selected' : '') + '>Only orders bought on a promotion</option><option value="all"' + (s.priceOnly === 'all' ? ' selected' : '') + '>All orders (promo, voucher and full price)</option></select><span class="hint">Only a promo order gains from a lower price, so the others are left out by default. Orders read before HubAIO recorded promos still alert, as they might have been on one.</span></div>' +
    '<div class="field"><label for="fdMin">Smallest price drop to alert on (%)</label><input id="fdMin" type="number" min="0" max="90" step="0.5" value="' + esc(s.minDrop) + '"><span class="hint">Compared with what each account paid per unit (promos included). 1% ignores penny changes.</span></div>' +
    '<div class="field"><label for="fdPence">…and at least (pence per unit)</label><input id="fdPence" type="number" min="0" max="5000" step="1" value="' + esc(s.minPence ?? 0) + '"><span class="hint">A drop has to clear both: e.g. 5% and 20p ignores 10p wobbles on cheap items. 0 = no pence minimum.</span></div>' +
    '<div class="field"><label for="fdRem">Repeat open alerts on Discord every (minutes)</label><input id="fdRem" type="number" min="0" max="240" step="1" value="' + esc(s.remindMin ?? 10) + '"><span class="hint">Repeats only while it\'s still true: the price still below what was paid, the promotion still live, the order still open. Otherwise the alert closes itself. Stops when someone ticks ✓ Actioned. 0 turns repeats off.</span></div>' +
    '<details class="cog-nf"><summary>What the scraper should send</summary><pre class="feed-ex">' + esc(ex) + '</pre><p class="dim" style="margin:6px 0 0">Field names are flexible (price / currentPrice, maxQty / limit, promo / coupon…), marketplace can be uk, de, fr, it or es, and a copy of a Discord alert works too. The hub works out what changed by comparing each update with the last one.</p></details>' +
    (s.lastRaw ? '<details class="cog-nf" open><summary>Last update received</summary><pre class="feed-ex">' + esc(s.lastRaw) + '</pre></details>' : '') +
    '<p class="err" id="fdErr"></p>';
  const save = () => api('PUT', '/api/admin/feed', { live: $('fdLive').checked, minDrop: $('fdMin').value, minPence: $('fdPence').value, remindMin: $('fdRem').value, priceOnly: $('fdOnly').value });
  $('fdLive').onchange = async () => { try { await save(); toast($('fdLive').checked ? 'Scraper feed is live' : 'Scraper feed paused'); openFeed(); FA().at = 0; } catch (e) { $('fdErr').textContent = e.message; } };
  $('fdSave').onclick = async () => { try { await save(); toast('Saved'); closeDrawer(); FA().at = 0; render(); } catch (e) { $('fdErr').textContent = e.message; } };
  $('fdNew').onclick = async () => { if (!confirm('Make a new key? The old one stops working, so update your scraper too.')) return; try { await api('POST', '/api/admin/feed/key'); openFeed(); } catch (e) { $('fdErr').textContent = e.message; } };
  $('fdTest').onclick = async () => { $('fdTest').disabled = true; try { const r = await api('POST', '/api/admin/feed/test'); toast(r.sent ? 'Test alert sent to Discord for ' + r.asin + '.' : 'Test ran for ' + r.asin + ' but nothing went out: add a Discord webhook first.'); } catch (e) { $('fdErr').textContent = e.message; } $('fdTest').disabled = false; };
}

// ---------- retailer from a product link: www.thetoyshop.co.uk/abc -> "The Toy Shop" (affiliate / cashback links unwrapped first) ----------
const RETAILER_NAMES = { currys: 'Currys', argos: 'Argos', thetoyshop: 'The Toy Shop', sharkninja: 'SharkNinja', ninjakitchen: 'Ninja', miele: 'Miele', johnlewis: 'John Lewis', boots: 'Boots', very: 'Very', ao: 'AO', superdrug: 'Superdrug', lookfantastic: 'Lookfantastic', smythstoys: 'Smyths Toys', theentertainer: 'The Entertainer', tesco: 'Tesco', asda: 'Asda', sainsburys: 'Sainsbury\'s', dunelm: 'Dunelm', richersounds: 'Richer Sounds', hughes: 'Hughes', game: 'GAME', hmv: 'HMV', notonthehighstreet: 'Not On The High Street', marksandspencer: 'M&S', matalan: 'Matalan', next: 'Next', costco: 'Costco', diy: 'B&Q', screwfix: 'Screwfix', toolstation: 'Toolstation', wickes: 'Wickes', homebase: 'Homebase', halfords: 'Halfords', petsathome: 'Pets at Home', zooplus: 'zooplus', chemistdirect: 'Chemist Direct', debenhams: 'Debenhams', selfridges: 'Selfridges', harveynichols: 'Harvey Nichols', jdsports: 'JD Sports', sportsdirect: 'Sports Direct', decathlon: 'Decathlon', ikea: 'IKEA', wayfair: 'Wayfair', lakeland: 'Lakeland', robertdyas: 'Robert Dyas', dyson: 'Dyson', philips: 'Philips', samsung: 'Samsung', apple: 'Apple', lego: 'LEGO', hamleys: 'Hamleys', waterstones: 'Waterstones', whsmith: 'WHSmith', bmstores: 'B&M', homebargains: 'Home Bargains', theworks: 'The Works', boden: 'Boden', cultbeauty: 'Cult Beauty', spacenk: 'Space NK', feelunique: 'Feelunique', savers: 'Savers', wilko: 'Wilko', ebuyer: 'Ebuyer', scan: 'Scan', box: 'Box', laptopsdirect: 'Laptops Direct', appliancesdirect: 'Appliances Direct', hollandandbarrett: 'Holland & Barrett', myprotein: 'Myprotein', bulk: 'Bulk', gymshark: 'Gymshark' };
const AFF_PARAMS = ['ued', 'url', 'u', 'murl', 'dest', 'destination', 'redirect', 'redirect_url', 'r', 'p', 'target', 'link', 'deeplink', 'to'];
const MULTI_SUFFIX = /\.(co|org|me|ltd|plc|net|ac|gov)\.uk$|\.com\.au$|\.co\.nz$/;
function unwrapLink(u) {
  for (let i = 0; i < 4; i++) {
    let x; try { x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); } catch (e) { return null; }
    const inner = AFF_PARAMS.map(k => x.searchParams.get(k)).find(v => v && /^(https?:\/\/|www\.)/i.test(decodeURIComponent(v)));
    if (!inner) return x; u = decodeURIComponent(inner);
  }
  try { return new URL(u); } catch (e) { return null; }
}
function retailerOf(link, aliases = (S.retailerAliases || {})) {
  const x = unwrapLink(String(link || '').trim()); if (!x) return null;
  if (!/\.[a-z]{2,}$/i.test(x.hostname)) return null;
  const host = x.hostname.toLowerCase().replace(/^(www\d?|m|shop|store|uk|en-gb|gb)\./, '');
  const suffix = (MULTI_SUFFIX.exec(host) || [''])[0] || host.slice(host.lastIndexOf('.'));
  const label = host.slice(0, host.length - suffix.length).split('.').pop();
  const domain = label + suffix;
  if (aliases[domain]) return { name: aliases[domain], domain };
  const name = RETAILER_NAMES[label] || label.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return { name, domain, known: !!RETAILER_NAMES[label] };
}

// ---------- PREVIEW pages (test drive only): how Selling, Listings and OA will look, with made-up data ----------
const PV = () => (UI.pv ||= { sell: {}, sellF: 'review', oaTab: 'buys', pick: new Set() });
const pvBanner = what => '<div class="pv-banner"><b>Preview</b> · made-up demo data showing how ' + what + ' will look and work once it\'s built. Nothing here touches Amazon or your sheet.</div>';
const pvAcct = i => { const a = sortedAccounts()[i % Math.max(1, S.accounts.size)]; return a ? { id: a.id, name: shortName(a) } : { id: '', name: 'Testemail' + (i + 1) }; };
const pvDay = n => { const d = today(); d.setDate(d.getDate() + n); return isoDay(d); };
const gbp2 = v => money(v, 'GBP', 2);
const pvProfit = (sell, fees, cog) => { const p = Math.round((sell - fees - cog) * 100) / 100; return { p, roi: cog ? Math.round(p / cog * 1000) / 10 : 0 }; };
const pvMin = (p, roi) => p >= 1 && roi >= 20;

// ---- Selling: one review row per ASIN across every account ----
const PV_SELL = [
  ['B0DEMO0001', 'Italian coffee beans 1kg (2-pack)', [[0, 2, 9], [1, 1, 6], [5, 1, 10]], 17.57, 29.99, 8.42, 14, 25, 1],
  ['B0DEMO0002', 'Bamboo pocket tissues, box of 96', [[0, 1, 10], [2, 1, 6]], 12.10, 21.49, 6.10, 0, 16, 1],
  ['B0DEMO0004', 'Laundry capsules, 90 washes', [[0, 1, 2], [2, 2, 6]], 21.50, 27.99, 7.35, 31, 8, 3],
  ['B0DEMO0003', 'Multivitamin tablets, 365 count', [[1, 1, 8], [3, 1, 4]], 9.99, 12.49, 4.20, 6, 12, 2],
  ['B0DEMO0006', 'Protein bars, box of 24', [[1, 1, 3], [5, 1, 2]], 24.00, 39.95, 10.80, 2, 5, 4],
  ['B0DEMO0007', 'Dishwasher tablets, 110 pack', [[2, 1, 3]], 18.75, 22.99, 6.95, 48, 3, 0],
  ['B0DEMO0009', 'Instant coffee 500g', [[3, 1, 6]], 13.29, 24.50, 7.05, 0, 6, 5],
  ['B0DEMO0010', 'Hand soap refill 5L', [[2, 1, 2], [4, 1, 3]], 11.40, 13.99, 5.20, 22, 5, 1]];
function viewSelling() {
  return viewSellingLive();
  const pv = PV(); const rows = PV_SELL.map(([asin, title, acc, cog, sell, fees, inHand, pending, lockIn]) => {
    const accts = acc.map(([i, orders, qty]) => ({ ...pvAcct(i), orders, qty })); const qty = accts.reduce((n, a) => n + a.qty, 0); const orders = accts.reduce((n, a) => n + a.orders, 0);
    const { p, roi } = pvProfit(sell, fees, cog); return { asin, title, accts, qty, orders, cog, total: Math.round(cog * qty * 100) / 100, sell, fees, p, roi, inHand, pending, until: pvDay(lockIn), st: pv.sell[asin] || 'review' };
  });
  const list = rows.filter(r => pv.sellF === 'all' || r.st === pv.sellF);
  const rev = rows.filter(r => r.st === 'review'); const spend = rev.reduce((n, r) => n + r.total, 0); const prof = rev.reduce((n, r) => n + r.p * r.qty, 0);
  const tabs = '<div class="seg" role="tablist" style="max-width:520px;margin-bottom:14px">' + [['review', 'To decide'], ['keep', 'Kept'], ['cancel', 'Cancelled'], ['all', 'All']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (pv.sellF === k) + '" data-pvsf="' + k + '">' + l + ' <span class="dim">' + (k === 'all' ? rows.length : rows.filter(r => r.st === k).length) + '</span></button>').join('') + '</div>';
  const tr = r => { const ok = pvMin(r.p, r.roi);
    return '<tr class="' + (r.st !== 'review' ? 'pv-done' : '') + '"><td><div class="pv-title">' + esc(r.title) + '</div><a class="num dim" href="https://www.amazon.co.uk/dp/' + r.asin + '" target="_blank" rel="noopener">' + r.asin + '</a>' + copyIco(r.asin) + '</td>' +
      '<td><div class="pv-accts">' + r.accts.map(a => '<span class="fa-acct">' + esc(a.name) + ' <span class="dim">×' + a.qty + '</span></span>').join('') + '</div><div class="dim" style="font-size:12px;margin-top:4px">' + plural(r.orders, 'order') + ' · edit until ' + fmtDay(r.until) + '</div></td>' +
      '<td class="r num">' + r.qty + '</td><td class="r num">' + gbp2(r.total) + '</td><td class="r num">' + gbp2(r.cog) + '</td>' +
      '<td class="r num">' + gbp2(r.sell) + '<div class="dim" style="font-size:11.5px">fees ' + gbp2(r.fees) + '</div></td>' +
      '<td class="r num ' + (ok ? 'ok-t' : 'hot-t') + '">' + gbp2(r.p) + '<div style="font-size:11.5px">' + r.roi + '% ROI</div></td>' +
      '<td class="r num">' + r.inHand + '<div class="dim" style="font-size:11.5px">+' + r.pending + ' pending</div></td>' +
      '<td><a class="btn small ghost" href="https://sas.selleramp.com/sas/lookup?search_term=' + r.asin + '&sas_cost_price=' + r.cog.toFixed(2) + '" target="_blank" rel="noopener">SAS ↗</a></td>' +
      '<td class="pv-act">' + (r.st === 'review' ? '<button type="button" class="small" data-pvkeep="' + r.asin + '">Keep</button><button type="button" class="small danger-ghost" data-pvcancel="' + r.asin + '">Cancel</button>' : '<span class="cal-p ' + (r.st === 'keep' ? 'ok' : 'crit') + '">' + (r.st === 'keep' ? 'Kept' : 'Cancelled on ' + plural(r.accts.length, 'account')) + '</span> <button type="button" class="small ghost" data-pvundo="' + r.asin + '">Undo</button>') + '</td></tr>'; };
  return '<div class="page-head"><div><h1 class="page-title">Selling</h1><p class="dim" style="margin:6px 0 0;max-width:720px">Every item you\'ve ordered, one row per ASIN across all accounts: what it cost, whether it beats your minimums (£1 profit, 20% ROI), what you already hold in FBA, and keep or cancel everywhere at once.</p></div></div>' + pvBanner('the Selling review') +
    '<section class="figures" aria-label="Summary"><div class="figure lead"><span class="label">To decide</span><span class="big' + (rev.length ? ' hot' : '') + '">' + rev.length + '</span><span class="note">' + gbp2(spend) + ' ordered</span></div>' +
      '<div class="figure"><span class="label">Est. profit if kept</span><span class="big">' + money(prof) + '</span><span class="note">after Amazon fees</span></div>' +
      '<div class="figure"><span class="label">Below minimums</span><span class="big' + (rev.some(r => !pvMin(r.p, r.roi)) ? ' hot' : '') + '">' + rev.filter(r => !pvMin(r.p, r.roi)).length + '</span><span class="note">£1 profit · 20% ROI</span></div>' +
      '<div class="figure"><span class="label">Next to lock</span><span class="big" style="font-size:28px">' + (rev.length ? fmtDay(rev.map(r => r.until).sort()[0]) : '–') + '</span><span class="note">last day to change an order</span></div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>Review</h2><span class="dim" style="font-size:12.5px">In hand = FBA available now · pending = inbound and already ordered, counted once</span></div><div class="panel-bd">' + tabs +
      (list.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>Accounts</th><th class="r">Qty</th><th class="r">Total</th><th class="r">COG</th><th class="r">Sells at</th><th class="r">Profit / unit</th><th class="r">In hand</th><th></th><th></th></tr></thead><tbody>' + list.map(tr).join('') + '</tbody></table></div>' : '<div class="empty" style="padding:22px 8px"><strong>Nothing here</strong></div>') +
    '</div></section>';
}
function pvCancel(asin) {
  const r = PV_SELL.find(x => x[0] === asin); if (!r) return; const accts = r[2].map(([i, orders, qty]) => ({ ...pvAcct(i), orders, qty }));
  drawer('Cancel on every account', '<p style="margin:0">Cancel <b>' + esc(r[1]) + '</b> (<span class="num">' + asin + '</span>) everywhere it\'s on order:</p>' +
    '<div class="tablewrap" style="margin-top:12px"><table style="min-width:0"><thead><tr><th>Account</th><th class="r">Orders</th><th class="r">Qty</th></tr></thead><tbody>' + accts.map(a => '<tr><td>' + esc(a.name) + '</td><td class="r num">' + a.orders + '</td><td class="r num">' + a.qty + '</td></tr>').join('') + '</tbody></table></div>' +
    '<p class="hint">When this is built, HubAIO opens each account\'s profile and cancels these orders or removes the item from the upcoming S&amp;S delivery, then reports back here. You confirm first, every time.</p>',
    '<button type="button" data-close>Back</button><button type="button" class="primary danger" id="pvCancelGo">Cancel on ' + plural(accts.length, 'account') + '</button>');
  $('pvCancelGo').onclick = () => { PV().sell[asin] = 'cancel'; closeDrawer(); toast('Preview: cancelled on ' + plural(accts.length, 'account') + '.'); render(); };
}

// ---- Listings: FBA inventory, active listings and what still needs listing ----
const PV_LIST = [['B0DEMO0001', 'Italian coffee beans 1kg (2-pack)', 14, 25, 3, 29.99, 41], ['B0DEMO0004', 'Laundry capsules, 90 washes', 31, 8, 0, 27.99, 62], ['B0DEMO0007', 'Dishwasher tablets, 110 pack', 48, 3, 2, 22.99, 95], ['B0DEMO0010', 'Hand soap refill 5L', 22, 5, 0, 13.99, 54], ['B0DEMO0003', 'Multivitamin tablets, 365 count', 6, 12, 1, 12.49, 9], ['B0DEMO0006', 'Protein bars, box of 24', 2, 5, 0, 39.95, 4]];
const PV_ADD = [['B0DEMO0002', 'Bamboo pocket tissues, box of 96', 16, 12.10, 21.49], ['B0DEMO0009', 'Instant coffee 500g', 6, 13.29, 24.50], ['B0DEMO0011', 'Electric toothbrush heads, 8 pack', 12, 6.99, 14.99], ['B0DEMO0012', 'Lip balm gift set', 24, 4.48, 9.99], ['B0DEMO0013', 'Kitchen roll, 12 pack', 10, 8.75, 15.49], ['B0DEMO0014', 'Pet food pouches, 48 pack', 8, 17.20, 26.99]];
function viewListings() { return viewListingsLive(); }
function viewListingsPreview() {
  const pv = PV(); const sku = a => isoDay(today()).slice(2).replace(/-/g, '') + '-' + a;
  return '<div class="page-head"><div><h1 class="page-title">Listings</h1><p class="dim" style="margin:6px 0 0;max-width:720px">Your FBA inventory and active listings, pulled from Amazon every morning, and everything you\'ve bought that still needs listing, ready to bulk upload.</p></div></div>' + pvBanner('Listings') +
    '<section class="figures"><div class="figure lead"><span class="label">Needs adding</span><span class="big hot">' + PV_ADD.length + '</span><span class="note">bought, not listed yet</span></div><div class="figure"><span class="label">Active listings</span><span class="big">412</span><span class="note">report from today 06:00</span></div><div class="figure"><span class="label">FBA available</span><span class="big">3,214</span><span class="note">units</span></div><div class="figure"><span class="label">Inbound</span><span class="big">486</span><span class="note">units on their way</span></div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>Needs adding</h2><span class="dim" style="font-size:12.5px">SKU = order date + ASIN, COG filled in</span><button type="button" class="primary small" data-pvupload ' + (pv.pick.size ? '' : 'disabled') + ' style="margin-left:auto">Bulk upload ' + (pv.pick.size ? plural(pv.pick.size, 'listing') : '') + '</button></div><div class="panel-bd"><div class="tablewrap"><table class="pv-tbl"><thead><tr><th><input type="checkbox" data-pvall' + (pv.pick.size === PV_ADD.length ? ' checked' : '') + ' aria-label="Select all"></th><th>SKU</th><th>Item</th><th class="r">Qty</th><th class="r">COG</th><th class="r">Price</th></tr></thead><tbody>' +
      PV_ADD.map(([a, t, q, cog, price]) => '<tr><td><input type="checkbox" data-pvpick="' + a + '"' + (pv.pick.has(a) ? ' checked' : '') + ' aria-label="Select ' + esc(t) + '"></td><td class="num">' + sku(a) + '</td><td>' + esc(t) + '</td><td class="r num">' + q + '</td><td class="r num">' + gbp2(cog) + '</td><td class="r num">' + gbp2(price) + '</td></tr>').join('') + '</tbody></table></div></div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>FBA inventory</h2><span class="dim" style="font-size:12.5px">Top items · days of cover from the last 30 days\' sales</span></div><div class="panel-bd"><div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th class="r">Available</th><th class="r">Inbound</th><th class="r">Reserved</th><th class="r">Price</th><th class="r">Days of cover</th></tr></thead><tbody>' +
      PV_LIST.map(([a, t, av, inb, res, price, cover]) => '<tr><td><div class="pv-title">' + esc(t) + '</div><span class="num dim">' + a + '</span></td><td class="r num">' + av + '</td><td class="r num">' + inb + '</td><td class="r num">' + res + '</td><td class="r num">' + gbp2(price) + '</td><td class="r num ' + (cover < 14 ? 'hot-t' : '') + '">' + cover + '</td></tr>').join('') + '</tbody></table></div></div></section>';
}


// ---------- Listings (live, Amazon Selling Partner API: each hub user's own seller app) ----------
const LST = () => (UI.lst ||= { data: null, at: 0, busy: false, err: '', mkt: null, pick: new Set(), res: {}, q: '', working: '', invOpen: (() => { try { return localStorage.getItem('spInvOpen') === '1'; } catch (e) { return false; } })() });
async function lstLoad(force) {
  const o = LST(); const ae = document.activeElement;
  if (!force && ae && ae.closest && ae.closest('#page') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) return; // never rebuild under your cursor
  if (o.busy || (!force && Date.now() - o.at < (o.data && o.data.running ? 5000 : 30000))) return;
  o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/sp' + (o.mkt ? '?mkt=' + o.mkt : '')); o.err = ''; if (!o.mkt) o.mkt = o.data.mkt || null; } catch (e) { o.err = e.message; } o.busy = false;
  if (UI.view === 'listings') render();
}
setInterval(() => { if (UI.view === 'listings' && LST().data && LST().data.running) lstLoad(); }, 5000);
const ccyOf = d => ((d.mkts || []).find(m => m.key === d.mkt) || {}).ccy || 'GBP';
const cur2 = (v, c) => v == null ? '–' : money(v, c, 2);
function stockCell(st, asin) {
  if (!st) return ''; const x = st.items[asin];
  if (!x) return '<td class="r num"><span class="dim" title="Not in your FBA stock">0</span></td>';
  const cover = x.sold30 ? Math.round(x.available / (x.sold30 / 30)) : null;
  return '<td class="r num" title="Available ' + x.available + ' · inbound ' + x.inbound + ' · reserved ' + x.reserved + ' · sold ' + x.sold30 + ' in 30 days">' + x.available + (x.inbound ? '<span class="dim"> +' + x.inbound + '</span>' : '') +
    '<div class="dim" style="font-size:11.5px">' + x.sold30 + ' sold' + (cover != null ? ' · ' + cover + 'd' : '') + '</div></td>';
}
function viewListingsLive() {
  const o = LST(); lstLoad(); const d = o.data;
  const head = (extra) => '<div class="page-head"><div><h1 class="page-title">Listings</h1><p class="dim" style="margin:6px 0 0;max-width:740px">Your FBA stock and listings, read from your own seller account through the day, and everything you\'ve bought that isn\'t listed yet. Set a price and the hub creates the FBA offers on Amazon.</p></div>' + (extra || '') + '</div>';
  if (!d) return head() + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  if (!d.set) return head() + '<section class="panel"><div class="panel-bd" style="padding:26px 22px"><h2 style="margin:0 0 6px">Connect your seller account</h2><p class="dim" style="margin:0 0 14px;max-width:640px">Each person using the hub adds <b>their own</b> Amazon seller app details, so everyone only sees their own listings and stock. Your secret and refresh token are stored encrypted on the hub and never shown again.</p>' +
    '<button type="button" class="primary" data-sp="settings">Add my seller app details</button></div></section>';
  const ccy = ccyOf(d); const run = d.running;
  const seg = d.creds.mkts.length > 1 ? '<div class="seg" role="tablist" style="max-width:420px">' + d.creds.mkts.map(k => '<button type="button" role="tab" aria-selected="' + (d.mkt === k) + '" data-spmkt="' + k + '">' + esc((d.mkts.find(m => m.key === k) || {}).name || k) + '</button>').join('') + '</div>' : '';
  const actions = '<div class="row">' + seg + '<button type="button" data-sp="sync"' + (run ? ' disabled' : '') + '>' + (run ? 'Syncing…' : 'Sync now') + '</button><button type="button" class="ghost" data-sp="settings">Seller API settings</button></div>';
  const status = '<p class="dim" style="margin:0 0 14px;font-size:13px">' + (run ? '<span class="dot warn"></span> Syncing: <b>' + esc(run.step) + '</b>' : d.lastOk ? 'Stock ' + fmtAgo(d.invAt) + ' · sales ' + fmtAgo(d.salesAt) + ' · listings ' + fmtAgo(d.listAt) + ' <span class="dim">(stock refreshes every 15 min, sales hourly, listings every 2 hours)</span>' : 'Not synced yet.') +
    (d.lastErr && !run ? ' <span class="hot-t">Last sync failed: ' + esc(d.lastErr) + '</span>' : '') + '</p>';
  if (!d.synced) return head(actions) + status + '<section class="panel"><div class="panel-bd" style="padding:24px 22px"><strong>' + (run ? 'First sync running' : 'Run your first sync') + '</strong><p class="dim" style="margin:6px 0 12px">The hub reads your FBA stock, your All Listings report and 30 days of sales. Amazon builds the reports itself, so the first sync takes about 5–15 minutes.</p>' + (run ? '' : '<button type="button" class="primary" data-sp="sync">Sync now</button>') + '</div></section>';
  const inv = d.inventory; const avail = inv.reduce((n, x) => n + x.available, 0), inb = inv.reduce((n, x) => n + x.inbound, 0);
  const needs = d.needs; const picked = needs.filter(x => o.pick.has(x.asin)); const bad = a => o.res[a] && !/^(VALID|ACCEPTED)$/.test(o.res[a].status); const ready = picked.filter(x => x.price > 0 && x.sku && !bad(x.asin));
  const res = a => { const r = o.res[a]; if (!r) return ''; const ok = r.status === 'VALID' || r.status === 'ACCEPTED';
    return '<div class="sp-res ' + (ok ? 'ok-t' : 'hot-t') + '">' + (r.status === 'ACCEPTED' ? 'Created ✓' : r.status === 'VALID' ? 'Amazon says OK ✓' : 'Not accepted') + (r.issues && r.issues.length ? '<ul>' + r.issues.slice(0, 4).map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>' : '') + '</div>'; };
  const F = (label, inner, cls) => '<label class="spi-f' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span>' + inner + '</label>';
  const row = x => '<div class="spi' + (o.pick.has(x.asin) ? ' on' : '') + '"><div class="spi-top"><input type="checkbox" data-sppick="' + x.asin + '"' + (o.pick.has(x.asin) ? ' checked' : '') + ' aria-label="Select ' + esc(x.title || x.asin) + '">' +
    '<div class="spi-item"><div class="pv-title">' + esc(x.title || 'Item') + '</div><a class="num dim" href="https://www.' + esc((d.mkts.find(m => m.key === d.mkt) || {}).name || 'amazon.co.uk') + '/dp/' + x.asin + '" target="_blank" rel="noopener">' + x.asin + '</a>' + copyIco(x.asin) + ' <span class="kind">' + esc(x.src) + '</span>' + (x.elsewhere.length ? ' <span class="dim" style="font-size:12px">listed on ' + esc(x.elsewhere.join(', ')) + '</span>' : '') + res(x.asin) +
    '<details class="spi-parts"><summary>How the COG adds up</summary><table><tbody>' + x.parts.map(pt => '<tr><td class="dim">' + fmtDay(pt.day) + '</td><td>' + esc(pt.src === 'OA' ? pt.ref : (pt.who || 'Amazon')) + (pt.src === 'Amazon' ? ' <span class="num dim">' + esc(pt.ref) + '</span>' : '') + (pt.mixed ? ' <span class="dim" title="Order had other items: its total is shared by listed price">· shared order</span>' : '') + '</td><td class="r num">×' + pt.qty + qtyTag(pt.qtySrc) + (pt.pid ? ' <button type="button" class="linkbtn" data-qtyedit="' + pt.pid + '" data-asin="' + x.asin + '" data-q="' + pt.qty + '" title="Set the units in this order yourself">✎</button>' : '') + '</td><td class="r num">' + (pt.cost != null ? (pt.ccy === 'EUR' && pt.natCost != null ? cur2(pt.natCost, 'EUR') : gbp2(pt.cost)) : '–') + '</td><td class="r num dim">' + (pt.cost != null ? (pt.ccy === 'EUR' && pt.natCost != null ? cur2(pt.natCost / pt.qty, 'EUR') : gbp2(pt.cost / pt.qty)) + '/u' : '') + '</td></tr>').join('') +
      '<tr class="spi-sum"><td></td><td>Total</td><td class="r num">×' + x.qty + '</td><td class="r num">' + (x.total != null ? gbp2(x.total) : '–') + '</td><td class="r num">' + (x.cog != null ? gbp2(x.cog) + '/u' : '') + '</td></tr></tbody></table></details></div>' +
    '<div class="spi-fig"><span>Bought</span><b class="num">' + x.qty + '</b><i>' + fmtDay(x.day) + '</i></div>' +
    '<div class="spi-fig"><span>Total</span><b class="num"' + (x.ccy === 'EUR' && x.total != null ? ' title="≈ ' + gbp2(x.total) + ' at your EUR→GBP rate"' : '') + '>' + (x.ccy === 'EUR' && x.totalNat != null ? cur2(x.totalNat, 'EUR') : x.total != null ? gbp2(x.total) : '–') + '</b><i>' + plural(x.parts.length, x.parts.length === 1 && x.parts[0].src === 'OA' ? 'buy' : 'order') + '</i></div>' +
    '<div class="spi-fig"><span>COG/unit</span><b class="num"' + (x.ccy === 'EUR' && x.cog != null ? ' title="≈ ' + gbp2(x.cog) + ' at your EUR→GBP rate"' : '') + '>' + (x.ccy === 'EUR' && x.cogNat != null ? cur2(x.cogNat, 'EUR') : x.cog != null ? gbp2(x.cog) : '–') + '</b>' + (x.uncosted ? '<i class="hot-t">' + x.uncosted + ' unpriced</i>' : '') + '</div>' +
    '<div class="spi-fig"><span>Buy Box</span><b class="num">' + (x.buybox != null ? '<button type="button" class="linkish" data-spbb="' + x.asin + '" data-v="' + x.buybox + '" title="Use the Buy Box price">' + cur2(x.buybox, ccy) + '</button>' : '–') + '</b></div>' +
    F('Price (' + ccy + ')', '<input class="num" data-spprice="' + x.asin + '" inputmode="decimal" value="' + (x.price != null ? x.price.toFixed(2) : '') + '" placeholder="0.00">', 'spi-price') + '</div>' +
    '<div class="spi-bot">' +
    F('SKU', '<input class="mono" data-spsku="' + x.asin + '" value="' + esc(x.sku) + '" maxlength="40">', 'w-sku') +
    F('Max qty', '<input class="num" data-spmq="' + x.asin + '" type="number" min="1" value="' + (x.maxQty || '') + '" placeholder="–">', 'w-mq') +
    F('Batteries', '<select data-spbat="' + x.asin + '"><option value="n"' + (x.batteries !== 'y' ? ' selected' : '') + '>No</option><option value="y"' + (x.batteries === 'y' ? ' selected' : '') + '>Yes</option></select>', 'w-bat') +
    F('Dangerous goods', '<select data-spdg="' + x.asin + '">' + Object.entries(d.dgOptions || {}).map(([k, l]) => '<option value="' + k + '"' + ((x.dg || 'not_applicable') === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>', 'w-dg') +
    F('Tax code', '<select data-spptc="' + x.asin + '"><option value=""' + (!x.ptc ? ' selected' : '') + '>Account default</option>' + Object.entries(d.ptcOptions || {}).map(([k, l]) => '<option value="' + k + '"' + (x.ptc === k ? ' selected' : '') + ' title="' + k + '">' + esc(l) + '</option>').join('') + '</select>', 'w-ptc') +
    '<div class="spi-act"><a class="btn small ghost" href="https://sas.selleramp.com/sas/lookup?search_term=' + x.asin + (x.cog != null && x.ccy !== 'EUR' ? '&sas_cost_price=' + x.cog.toFixed(2) : '') + (x.price ? '&sas_sale_price=' + x.price.toFixed(2) : '') + '" target="_blank" rel="noopener">SAS ↗</a><button type="button" class="small ghost" data-spskip="' + x.asin + '" title="I\'m not listing this">Not listing</button></div></div></div>';
  const q = o.q.trim().toLowerCase(); const invShow = (q ? inv.filter(x => (x.title + ' ' + x.sku + ' ' + x.asin).toLowerCase().includes(q)) : inv).slice(0, 400);
  const cover = x => x.sold30 ? Math.round(x.available / (x.sold30 / 30)) : null;
  return head(actions) + status +
    '<section class="figures"><div class="figure lead"><span class="label">Not listed yet</span><span class="big' + (needs.length ? ' hot' : '') + '">' + needs.length + '</span><span class="note">bought in the last 60 days</span></div>' +
      '<div class="figure"><span class="label">Active listings</span><span class="big">' + d.listings.active + '</span><span class="note">' + d.listings.all + ' in your All Listings report</span></div>' +
      '<div class="figure"><span class="label">FBA available</span><span class="big">' + avail + '</span><span class="note">units across ' + inv.filter(x => x.available).length + ' SKUs</span></div>' +
      '<div class="figure"><span class="label">Inbound</span><span class="big">' + inb + '</span><span class="note">units on the way to Amazon</span></div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>Bought, not listed yet</h2><span class="dim" style="font-size:12.5px">FBA, new condition · SKU = order date + ASIN</span>' +
      '<div class="row" style="margin-left:auto"><button type="button" class="small ghost" data-sp="bb"' + (needs.length ? '' : ' disabled') + '>Get Buy Box prices</button><button type="button" class="small" data-sp="check"' + (ready.length ? '' : ' disabled') + '>Check with Amazon' + (ready.length ? ' (' + ready.length + ')' : '') + '</button><button type="button" class="small primary" data-sp="create"' + (ready.length ? '' : ' disabled') + '>Create ' + (ready.length ? plural(ready.length, 'offer') : 'offers') + '</button></div></div><div class="panel-bd">' +
      (o.working ? '<p class="dim" style="margin:0 0 10px"><span class="dot warn"></span> ' + esc(o.working) + '</p>' : '') +
      (needs.length ? '<label class="check spi-all"><input type="checkbox" data-sppickall' + (picked.length === needs.length ? ' checked' : '') + '> <span>Select all ' + needs.length + '</span></label><div class="spi-list">' + needs.map(row).join('') + '</div>' +
        '<p class="hint">Batteries and Dangerous goods are <b>No</b> unless you change them. · Max qty is optional (blank = Amazon\'s default). If an item has batteries or is dangerous goods, Amazon will ask for more details (safety data sheet, battery type) in Seller Central.</p><p class="hint">Tick the ones to list, set a price, then <b>Check with Amazon</b> (a dry run: nothing is created) and <b>Create offers</b>. Each offer goes live once your stock reaches Amazon.</p>'
        : '<div class="empty" style="padding:22px 8px"><strong>Everything you\'ve bought is listed</strong><span>Items bought in the hub (Amazon orders and OA buys) that aren\'t in your listings appear here after each sync.</span></div>') +
      (d.skipped.length ? '<details class="actioned"><summary>Not listing · ' + d.skipped.length + '</summary><div class="pv-accts" style="padding:8px 0">' + d.skipped.map(x => '<span class="fa-acct"><span class="num">' + x.asin + '</span> <button type="button" class="linkish" data-spunskip="' + x.asin + '">undo</button></span>').join('') + '</div></details>' : '') + '</div></section>' +
    '<section class="panel"><div class="panel-hd"><button type="button" class="linkish sp-fold" data-sp="inv" aria-expanded="' + !!o.invOpen + '"><h2 style="display:inline">' + (o.invOpen ? '▾' : '▸') + ' FBA inventory</h2></button><span class="dim" style="font-size:12.5px">' + plural(inv.length, 'SKU') + ' · days of cover = available ÷ last 30 days\' sales</span>' + (o.invOpen ? '<input id="spQ" type="search" placeholder="Search title, SKU or ASIN" value="' + esc(o.q) + '" style="margin-left:auto;max-width:260px">' : '<button type="button" class="small ghost" data-sp="inv" style="margin-left:auto">Show</button>') + '</div>' + (!o.invOpen ? '' : '<div class="panel-bd">' +
      (invShow.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>SKU</th><th class="r">Available</th><th class="r">Inbound</th><th class="r">Reserved</th><th class="r">Sold 30d</th><th class="r">Days of cover</th></tr></thead><tbody>' +
        invShow.map(x => { const c = cover(x); return '<tr><td><div class="pv-title">' + esc(x.title || 'Item') + '</div><span class="num dim">' + esc(x.asin || '') + '</span></td><td class="num">' + esc(x.sku) + '</td><td class="r num">' + x.available + '</td><td class="r num">' + x.inbound + '</td><td class="r num">' + x.reserved + '</td><td class="r num">' + x.sold30 + '</td><td class="r num ' + (c != null && c < 14 ? 'hot-t' : '') + '">' + (c == null ? (x.available ? '<span class="dim">no sales</span>' : '–') : c) + '</td></tr>'; }).join('') + '</tbody></table></div>' + (inv.length > invShow.length && !q ? '<p class="hint">Showing 400 of ' + inv.length + '. Search to find the rest.</p>' : '')
        : '<p class="dim">' + (q ? 'Nothing matches.' : 'No FBA stock in this store.') + '</p>') + '</div>') + '</section>' +
    (d.uploads.length ? '<section class="panel"><details class="sp-det"><summary class="panel-hd"><h2 style="display:inline">Recent offer uploads</h2> <span class="dim" style="font-size:12.5px">' + d.uploads.length + '</span></summary><div class="panel-bd"><div class="row" style="margin-bottom:10px"><input id="spInsp" class="mono" placeholder="Any SKU" style="max-width:220px"><button type="button" class="small" data-spinsp="">Check on Amazon</button><span class="dim" style="font-size:12.5px">Shows what Amazon holds for a SKU: status, price, FBA and any issues.</span></div><div class="tablewrap"><table class="pv-tbl pv-nofirst"><thead><tr><th>When</th><th>SKU</th><th class="r">Price</th><th>Result</th><th></th></tr></thead><tbody>' +
      d.uploads.map(u => '<tr><td class="dim">' + fmtAgo(u.at) + '</td><td class="num">' + esc(u.sku) + '</td><td class="r num">' + (u.price != null ? u.price.toFixed(2) : '') + '</td><td>' + (u.preview ? '<span class="dim">Check: </span>' : '') + '<span class="' + (u.status === 'ACCEPTED' || u.status === 'VALID' ? 'ok-t' : 'hot-t') + '">' + esc(u.status) + '</span>' + (u.issues.length ? ' <span class="dim">' + esc(u.issues.slice(0, 2).join(' · ')) + '</span>' : '') + '</td><td>' + (u.preview ? '' : '<button type="button" class="small ghost" data-spinsp="' + esc(u.sku) + '" data-price="' + (u.price ?? '') + '">Check on Amazon</button>') + '</td></tr>').join('') + '</tbody></table></div></div></details></section>' : '');
}
function spSettings() {
  const d = LST().data || {}; const c = d.creds || {}; const mkts = d.mkts || [{ key: 'uk', name: 'amazon.co.uk' }, { key: 'de', name: 'amazon.de' }, { key: 'fr', name: 'amazon.fr' }, { key: 'it', name: 'amazon.it' }, { key: 'es', name: 'amazon.es' }];
  const has = !!d.creds; const on = c.mkts || ['uk'];
  drawer('Amazon Seller API', '<p class="dim" style="margin:0 0 12px">These are <b>your</b> seller app\'s details. Each hub user adds their own, and nobody else on the hub can see them. The secret and refresh token are stored encrypted and are never shown again.</p>' +
    '<div class="field"><label for="spSeller">Seller ID (merchant token)</label><input id="spSeller" class="mono" value="' + esc(c.sellerId || '') + '" placeholder="A1B2C3D4E5F6G7" autocomplete="off"><span class="hint">Seller Central › Settings › Account info › Your merchant token.</span></div>' +
    '<div class="field"><label for="spClient">LWA client ID</label><input id="spClient" class="mono" placeholder="' + (has ? 'saved (…' + esc(c.clientIdTail) + '): enter it again to change' : 'amzn1.application-oa2-client.…') + '" autocomplete="off"><span class="hint">Seller Central › Apps and services › Develop apps › your app › View (LWA credentials).</span></div>' +
    '<div class="field"><label for="spSecret">LWA client secret</label><input id="spSecret" class="mono" type="password" placeholder="' + (c.hasSecret ? 'saved: leave blank to keep' : '') + '" autocomplete="new-password"></div>' +
    '<div class="field"><label for="spRefresh">Refresh token</label><input id="spRefresh" class="mono" type="password" placeholder="' + (c.hasRefresh ? 'saved: leave blank to keep' : 'Atzr|…') + '" autocomplete="new-password"><span class="hint">Same page › Authorise (self-authorisation). Starts <span class="num">Atzr|</span>. If you re-authorise the app, paste the new one here.</span></div>' +
    '<div class="field"><span class="lbl">Stores you sell in</span><div class="checks">' + mkts.map(m => '<label><input type="checkbox" data-spm="' + m.key + '"' + (on.includes(m.key) ? ' checked' : '') + '>' + esc(m.name) + '</label>').join('') + '</div></div>' +
    '<p class="hint" style="margin-top:0">Refreshes on its own all day: FBA stock every 15 minutes, sales every hour, your All Listings report every 2 hours.</p><div class="two"><div class="field"><label for="spTime">Daily Discord summary at (UK)</label><input id="spTime" type="time" value="' + esc(c.syncTime || '06:00') + '"></div><div class="field"><span class="lbl">Discord</span><label class="check" style="margin-top:6px"><input type="checkbox" id="spNotify"' + (c.notify !== false ? ' checked' : '') + '> <span>Each morning, tell me what\'s bought but not listed</span></label></div></div>' +
    (c.stores && c.stores.length ? '<p class="hint">Last test: your app can sell in ' + esc(c.stores.map(k => (mkts.find(m => m.key === k) || {}).name || k).join(', ')) + '.</p>' : '') +
    '<p class="hint">Roles the app needs: <b>Product Listing</b> (listings, creating offers), <b>Inventory and Order Tracking</b> (sales), <b>Amazon Fulfillment</b> (FBA stock) and <b>Pricing</b> (Buy Box prices). Anything missing just switches that part off until you add the role. Tip: Amazon\'s client secret expires every 180 days; when Amazon gives you a new one, paste it here.</p><p class="err" id="spErr"></p><p class="ok-t" id="spOk"></p>',
    (has ? '<button type="button" class="ghost danger-ghost" id="spForget">Remove</button>' : '') + '<button type="button" class="primary" id="spSave">Save and test</button>');
  $('spSave').onclick = async () => {
    const b = { sellerId: $('spSeller').value, clientId: $('spClient').value.trim(), clientSecret: $('spSecret').value, refreshToken: $('spRefresh').value, mkts: [...document.querySelectorAll('[data-spm]')].filter(x => x.checked).map(x => x.dataset.spm), syncTime: $('spTime').value, notify: $('spNotify').checked };
    if (has && !b.clientId) b.clientId = '__keep__';
    $('spErr').textContent = ''; $('spOk').textContent = ''; $('spSave').disabled = true; $('spSave').textContent = 'Testing…';
    try { const r = await api('POST', '/api/sp/creds', b); if (r.test && r.test.ok) { $('spOk').textContent = 'Saved. Connected: your app can sell in ' + r.test.stores.join(', ') + '.'; LST().at = 0; lstLoad(true); setTimeout(closeDrawer, 1600); } else $('spErr').textContent = 'Saved, but the test failed: ' + ((r.test && r.test.error) || 'no answer'); }
    catch (e) { $('spErr').textContent = e.message; }
    $('spSave').disabled = false; $('spSave').textContent = 'Save and test';
  };
  if ($('spForget')) $('spForget').onclick = async () => { if ($('spForget').dataset.sure !== '1') { $('spForget').dataset.sure = '1'; $('spForget').textContent = 'Remove: are you sure?'; return; } await api('DELETE', '/api/sp/creds'); closeDrawer(); LST().data = null; LST().at = 0; lstLoad(true); toast('Seller app details and the data read with them removed'); };
}
async function spOffers(preview) {
  const o = LST(); const d = o.data; const items = d.needs.filter(x => o.pick.has(x.asin) && x.price > 0 && x.sku && !(o.res[x.asin] && !/^(VALID|ACCEPTED)$/.test(o.res[x.asin].status))).map(x => ({ asin: x.asin, sku: x.sku, price: x.price, title: x.title, maxQty: x.maxQty || null, batteries: x.batteries || null, dg: x.dg || null, ptc: x.ptc || null }));
  if (!items.length) return;
  if (!preview) { const ok = await confirmIn('Create ' + plural(items.length, 'FBA offer') + ' on ' + ((d.mkts.find(m => m.key === d.mkt) || {}).name) + '?', '<div class="spc-list">' + items.map(x => { const dgL = (d.dgOptions || {})[x.dg || 'not_applicable'] || x.dg || 'No'; const ptcL = x.ptc ? (d.ptcOptions || {})[x.ptc] || x.ptc : 'account default';
      return '<div class="spc"><div class="pv-title">' + esc(x.title || 'Item') + '</div><div class="dim" style="font-size:12.5px"><span class="num">' + esc(x.asin) + '</span> · SKU <span class="num">' + esc(x.sku) + '</span></div>' +
        '<div class="spc-grid"><span>Price</span><b>' + cur2(x.price, ccyOf(d)) + '</b><span>Max qty</span><b>' + (x.maxQty || 'Amazon default') + '</b><span>Batteries</span><b>' + (x.batteries === 'y' ? 'Yes' : 'No') + '</b><span>Dangerous goods</span><b>' + esc(dgL) + '</b><span>Tax code</span><b>' + esc(ptcL) + '</b></div></div>'; }).join('') + '</div><p class="hint">FBA, New condition. Each offer goes live once the stock reaches Amazon.</p>'); if (!ok) return; }
  o.working = (preview ? 'Checking ' : 'Creating ') + plural(items.length, 'offer') + ' with Amazon…'; render();
  try { const r = await api('POST', '/api/sp/offers', { mkt: d.mkt, items, preview }); r.results.forEach(x => { o.res[x.asin] = x; if (!preview && x.status === 'ACCEPTED') o.pick.delete(x.asin); });
    const good = r.results.filter(x => x.status === (preview ? 'VALID' : 'ACCEPTED')).length; toast(preview ? good + ' of ' + r.results.length + ' passed Amazon\'s check' : good + ' of ' + r.results.length + ' offers created'); }
  catch (e) { toast(e.message); }
  o.working = ''; o.at = 0; await lstLoad(true);
}
function confirmIn(title, body) { // a confirm drawn in the page (no native dialogs)
  return new Promise(res => { drawer(title, body, '<button type="button" class="ghost" id="cfNo">Back</button><button type="button" class="primary" id="cfYes">Yes, create them</button>');
    $('cfNo').onclick = () => { closeDrawer(); res(false); }; $('cfYes').onclick = () => { closeDrawer(); res(true); }; });
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-sp],[data-spmkt],[data-spskip],[data-spunskip],[data-spbb]'); if (!t) return; const o = LST();
  if (t.dataset.spmkt) { o.mkt = t.dataset.spmkt; o.pick.clear(); o.res = {}; o.at = 0; return lstLoad(true); }
  if (t.dataset.spskip) { await api('POST', '/api/sp/skip', { asin: t.dataset.spskip }); o.pick.delete(t.dataset.spskip); o.at = 0; return lstLoad(true); }
  if (t.dataset.spunskip) { await api('POST', '/api/sp/skip', { asin: t.dataset.spunskip, undo: true }); o.at = 0; return lstLoad(true); }
  if (t.dataset.spbb) { const x = o.data.needs.find(n => n.asin === t.dataset.spbb); if (x) { x.price = +t.dataset.v; o.pick.add(x.asin); api('POST', '/api/sp/price', { mkt: o.data.mkt, asin: x.asin, price: x.price }).catch(err => toast(err.message)); render(); } return; }
  const k = t.dataset.sp;
  if (k === 'settings') return spSettings();
  if (k === 'inv') { o.invOpen = !o.invOpen; try { localStorage.setItem('spInvOpen', o.invOpen ? '1' : ''); } catch (err) {} return render(); }
  if (k === 'sync') { try { await api('POST', '/api/sp/sync'); toast('Sync started. Amazon builds the reports, so it takes a few minutes.'); } catch (err) { toast(err.message); } o.at = 0; return lstLoad(true); }
  if (k === 'bb') { const asins = (o.pick.size ? o.data.needs.filter(x => o.pick.has(x.asin)) : o.data.needs).map(x => x.asin); o.working = 'Getting Buy Box prices for ' + plural(asins.length, 'item') + '…'; render();
    try { const r = await api('POST', '/api/sp/buybox', { mkt: o.data.mkt, asins }); const n = Object.values(r.prices).filter(v => v != null).length; toast(n + ' of ' + asins.length + ' have a Buy Box price. Click one to use it.'); } catch (err) { toast(err.message); }
    o.working = ''; o.at = 0; return lstLoad(true); }
  if (k === 'blanksno') { const list = o.data.needs.filter(x => !x.batteries || !x.dg); for (const x of list) { const body = { mkt: o.data.mkt, asin: x.asin }; if (!x.batteries) { x.batteries = 'n'; body.batteries = 'n'; } if (!x.dg) { x.dg = 'not_applicable'; body.dg = 'not_applicable'; } delete o.res[x.asin]; await api('POST', '/api/sp/price', body).catch(err => toast(err.message)); } render(); return toast(plural(list.length, 'item') + ' set to No. Change any that do have batteries or are dangerous goods.'); }
  if (k === 'check') return spOffers(true);
  if (k === 'create') return spOffers(false);
});
async function spInspect(sku, price) {
  const o = LST(); if (!sku) return toast('Enter a SKU');
  drawer('On Amazon: ' + sku, '<p class="dim">Asking Amazon…</p>', '<span></span>');
  let r; try { r = await api('POST', '/api/sp/inspect', { mkt: o.data.mkt, sku }); } catch (e) { r = { ok: false, error: e.message }; }
  const bd = $('drawerHost').querySelector('.bd'); if (!bd) return;
  if (!r.ok) { bd.innerHTML = '<p class="err">' + esc(r.error) + '</p>'; return; }
  if (!r.found) { bd.innerHTML = '<p>Amazon has no SKU <b class="num">' + esc(sku) + '</b> in this store.</p>'; return; }
  const ok = v => v ? '<span class="ok-t">yes</span>' : '<span class="hot-t">no</span>';
  const offerP = r.offers.find(x => x.price != null);
  bd.innerHTML = '<table style="min-width:0"><tbody>' +
    '<tr><td class="dim">Status</td><td>' + esc((r.status || []).join(', ') || 'none yet') + '</td></tr>' +
    '<tr><td class="dim">ASIN</td><td class="num">' + esc(r.asin || '–') + '</td></tr>' +
    '<tr><td class="dim">Price held</td><td>' + (offerP ? money(offerP.price, offerP.currency || 'GBP', 2) : '<span class="hot-t">none</span>') + ' <span class="dim">(price attribute sent: ' + (r.has.price ? 'yes' : 'no') + ')</span></td></tr>' +
    '<tr><td class="dim">Fulfilment</td><td>' + (r.fulfilment.map(f => esc(f.channel) + (f.qty != null ? ' · qty ' + f.qty : '')).join(', ') || '–') + ' <span class="dim">(FBA attribute: ' + (r.has.fba ? 'yes' : 'no') + ')</span></td></tr>' +
    '<tr><td class="dim">Tax code</td><td>' + esc(r.has.taxCode || 'account default') + '</td></tr>' +
    '<tr><td class="dim">Batteries / DG set</td><td>' + ok(r.has.batteries) + ' / ' + ok(r.has.dg) + '</td></tr></tbody></table>' +
    (r.issues.length ? '<h3 style="margin:16px 0 6px;font-size:14px">Amazon\'s issues</h3><ul style="margin:0;padding-left:18px">' + r.issues.map(i => '<li><span class="' + (i.severity === 'ERROR' ? 'hot-t' : 'dim') + '">' + esc(i.severity) + '</span> ' + esc(i.message) + (i.attributes.length ? ' <span class="dim">(' + esc(i.attributes.join(', ')) + ')</span>' : '') + '</li>').join('') + '</ul>' : '<p class="dim" style="margin-top:14px">Amazon reports no issues.</p>') +
    '<div class="field" style="margin-top:16px"><label for="spFixP">Send the FBA offer again at this price (' + ccyOf(o.data) + ')</label><div class="row"><input id="spFixP" class="num" style="max-width:120px" value="' + esc(price || (offerP ? offerP.price : '')) + '"><button type="button" class="primary small" id="spFix">Re-send offer</button></div><span class="hint">Re-sends only the price, FBA and New condition for this SKU. Use it when Seller Central shows "Missing offer" or the wrong fulfilment.</span></div><p class="err" id="spFixErr"></p>';
  $('spFix').onclick = async () => { $('spFix').disabled = true; try { const x = await api('POST', '/api/sp/refix', { mkt: o.data.mkt, sku, price: $('spFixP').value }); toast(x.ok ? 'Sent. Amazon takes a few minutes; check again shortly.' : 'Amazon said: ' + (x.issues || []).join(' · ')); if (x.ok) closeDrawer(); else $('spFixErr').textContent = (x.issues || []).join(' · '); } catch (e) { $('spFixErr').textContent = e.message; } $('spFix').disabled = false; o.at = 0; lstLoad(true); };
}
document.addEventListener('click', e => { const t = e.target.closest('[data-spinsp]'); if (!t) return; spInspect(t.dataset.spinsp || ($('spInsp') && $('spInsp').value.trim()), t.dataset.price); });
document.addEventListener('change', e => {
  const t = e.target; const o = LST(); if (!o.data) return;
  if (t.dataset && t.dataset.sppick) { if (t.checked) o.pick.add(t.dataset.sppick); else o.pick.delete(t.dataset.sppick); render(); }
  else if (t.hasAttribute && t.hasAttribute('data-sppickall')) { o.pick = t.checked ? new Set(o.data.needs.map(x => x.asin)) : new Set(); render(); }
  else if (t.dataset && (t.dataset.spmq || t.dataset.spbat || t.dataset.spdg || t.dataset.spptc)) {
    const asin = t.dataset.spmq || t.dataset.spbat || t.dataset.spdg || t.dataset.spptc; const x = o.data.needs.find(n => n.asin === asin); const body = { mkt: o.data.mkt, asin };
    if (t.dataset.spmq) { body.maxQty = t.value.trim(); if (x) x.maxQty = body.maxQty ? +body.maxQty : null; }
    else if (t.dataset.spbat) { body.batteries = t.value; if (x) x.batteries = t.value; }
    else if (t.dataset.spptc) { body.ptc = t.value; if (x) x.ptc = t.value; }
    else { body.dg = t.value; if (x) x.dg = t.value; }
    delete o.res[asin]; api('POST', '/api/sp/price', body).then(() => render()).catch(err => { toast(err.message); o.at = 0; lstLoad(true); });
  }
  else if (t.dataset && (t.dataset.spprice || t.dataset.spsku)) {
    const asin = t.dataset.spprice || t.dataset.spsku; const x = o.data.needs.find(n => n.asin === asin); const body = { mkt: o.data.mkt, asin };
    if (t.dataset.spprice) { const v = t.value.trim().replace(',', '.'); body.price = v; if (x) x.price = v === '' ? null : Math.round(parseFloat(v) * 100) / 100; if (x && x.price > 0) o.pick.add(asin); }
    else { body.sku = t.value.trim(); if (x) x.sku = body.sku; }
    delete o.res[asin];
    api('POST', '/api/sp/price', body).then(() => render()).catch(err => { toast(err.message); o.at = 0; lstLoad(true); });
  }
});
document.addEventListener('input', e => { if (e.target.id !== 'spQ') return; LST().q = e.target.value; clearTimeout(LST().qT); LST().qT = setTimeout(() => { const pos = e.target.selectionStart; render(); const q = $('spQ'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250); });

// ---- OA: retail buys, past leads with re-buy checks, and the code library ----
const PV_CODES = [['Currys', [['BLUELIGHT15', '15% off', 'Blue Light Card', -1, 'works'], ['STUDENT10', '10% off', 'Student Beans', -3, 'works'], ['CARERS8', '8% off', 'Discount for Carers', -20, 'expired']]], ['Argos', [['SAVE10ON50', '£10 off £50', 'Perks at Work', -2, 'works']]], ['SharkNinja', [['SB20SHARK', '20% off', 'Student Beans', -1, 'works'], ['BLC15NINJA', '15% off', 'Blue Light Card', -6, 'works']]], ['Miele', [['PERKS10', '10% off', 'Perks at Work', -4, 'works']]]];
function viewOA() { return viewOAlive(); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-pvsf],[data-pvkeep],[data-pvcancel],[data-pvundo],[data-pvoa],[data-pvtest],[data-pvupload]'); if (!t) return; const pv = PV();
  if (t.dataset.pvsf) pv.sellF = t.dataset.pvsf;
  else if (t.dataset.pvkeep) { pv.sell[t.dataset.pvkeep] = 'keep'; toast('Kept. Its COG goes into your next STK file.'); }
  else if (t.dataset.pvcancel) return pvCancel(t.dataset.pvcancel);
  else if (t.dataset.pvundo) delete pv.sell[t.dataset.pvundo];
  else if (t.dataset.pvoa) pv.oaTab = t.dataset.pvoa;
  else if (t.dataset.pvtest) { toast(t.dataset.get ? 'Preview: would open ' + t.dataset.pvtest + ' in your Discount profile.' : 'Preview: would test ' + t.dataset.pvtest + ' in your Discount profile (basket only).'); return; }
  else if (t.hasAttribute('data-pvupload')) { toast('Preview: would create ' + plural(pv.pick.size, 'listing') + ' on Amazon in one upload.'); return; }
  render();
});
document.addEventListener('input', e => { if (e.target.id !== 'pvUrl') return; PV().url = e.target.value; const r = retailerOf(e.target.value); $('pvRet').textContent = e.target.value ? (r ? r.name + ' · ' + r.domain : 'Not a link') : '–'; });
document.addEventListener('change', e => {
  const t = e.target; const pv = PV();
  if (t.dataset && t.dataset.pvpick) { if (t.checked) pv.pick.add(t.dataset.pvpick); else pv.pick.delete(t.dataset.pvpick); render(); }
  else if (t.hasAttribute && t.hasAttribute('data-pvall')) { pv.pick = t.checked ? new Set(PV_ADD.map(x => x[0])) : new Set(); render(); }
});

// ---------- OA › Portal offers (live): discount-portal offers read by HubAIO in the Discount profile ----------
const PO = () => (UI.po ||= { data: null, at: 0, busy: false, err: '' });
async function poLoad(force) { const p = PO(); if (p.busy || (!force && Date.now() - p.at < 20000)) return; p.busy = true; p.at = Date.now(); try { p.data = await api('GET', '/api/portal'); p.err = ''; } catch (e) { p.err = e.message; } p.busy = false; if (UI.view === 'oa') render(); }
const PO_URL = { blc: r => 'https://www.bluelightcard.co.uk/search?q=' + encodeURIComponent(r.name), sb: r => 'https://www.studentbeans.com/student-discount/uk/brands', paw: () => 'https://www.perksatwork.com/', coupert: r => 'https://www.coupert.com/store/' + r.domain, vc: r => 'https://www.vouchercodes.co.uk/' + r.domain };
function portalPanel() {
  const p = PO(); poLoad(); const d = p.data;
  if (!d) return '<section class="panel"><div class="panel-bd"><p class="dim">' + (p.err ? esc(p.err) : 'Loading portal offers…') + '</p></div></section>';
  const online = d.seen && Date.now() - new Date(d.seen).getTime() < 5 * 60e3;
  const hm = new Date().toTimeString().slice(0, 5); const next = d.times.find(t => t > hm) || d.times[0];
  const WL = d.watchLoops || []; const wline = WL.length ? '<div class="dim" style="font-size:12.5px;margin:6px 0 0">Amazon watch: ' + WL.map(w => 'loop ' + w.loop + (w.of > 1 ? ' of ' + w.of : '') + ' · ' + w.items + ' items · lap started ' + fmtAgo(w.lapStarted) + (w.lastLapMin != null ? ' · last lap ' + w.lastLapMin + ' min' : '')).join('  |  ') + '</div>' : '<div class="dim" style="font-size:12.5px;margin:6px 0 0">Amazon watch: no loop has asked for its list in the last hour</div>';
  const F = d.fastTest; const FL = { price: 'price', seller: 'seller', stock: 'stock', limit: 'limit', promo: 'promos' };
  const fline = !F ? '' : '<div style="font-size:12.5px;margin:6px 0 0;padding:8px 10px;border:1px solid var(--line);border-radius:8px"><b>Fast-read test</b> ' + (F.live ? '<span class="ok-t">running</span>' : '<span class="dim">test profile not running</span>') +
    (F.lapMin != null ? ' · lap ' + F.lapMin + ' min' : '') + (F.loopLapMin && F.loopLapMin.length ? ' (loops: ' + F.loopLapMin.join(' / ') + ' min)' : '') + (F.avgMs != null ? ' · ' + (F.avgMs / 1000).toFixed(1) + ' s per read' : '') +
    ' · robot checks 24 h: test ' + (F.blocksTest || 0) + ', loops ' + (F.blocksLoops || 0) + '<br>' +
    (F.compared ? Object.keys(FL).filter(k => F.fields && F.fields[k]).map(k => { const x = F.fields[k]; return '<span class="' + (x.pct >= 98 ? 'ok-t' : x.pct >= 90 ? 'warn-t' : 'hot-t') + '">' + FL[k] + ' ' + x.pct + '%</span> <span class="dim">(' + x.n + ')</span>'; }).join(' · ') + ' <span class="dim">· ' + F.compared + ' items compared' + (F.aod ? ', ' + F.aod + ' needed Other sellers (not tested)' : '') + '</span>' : '<span class="dim">No comparisons yet: each item is compared with the loops\' full-page reading from the last 10 minutes.</span>') +
    (F.diffs && F.diffs.length ? '<details style="margin-top:4px"><summary class="dim" style="cursor:pointer">Latest differences</summary>' + F.diffs.map(x => '<div class="num" style="font-size:12px">' + esc(x.asin) + ' · ' + esc(FL[x.field] || x.field) + ': full page <b>' + esc(x.full) + '</b> · fast <b>' + esc(x.fast) + '</b></div>').join('') + '</details>' : '') + '</div>';
  const st = '<div class="po-status"><span class="dot ' + (online ? 'ok' : d.seen ? 'warn' : 'crit') + '"></span><b>Discount profile ' + (online ? 'online' : d.seen ? 'offline · last seen ' + fmtAgo(d.seen) : 'not connected yet') + '</b>' +
    '<span class="dim">' + (d.last ? 'last check ' + fmtAgo(d.last.at) + ' (' + esc(d.last.result) + ')' : 'no check yet') + ' · checks at ' + d.times.join(', ') + ' (next ' + next + ')</span>' +
    '<div class="row" style="margin-left:auto"><button type="button" class="small" data-po="check"' + (d.seen ? '' : ' disabled') + '>Check now</button><button type="button" class="small ghost" data-po="times">Times</button><button type="button" class="small ghost" data-po="connect">' + (d.seen ? 'Connect another Discount profile' : 'Connect Discount profile') + '</button></div></div>';
  const add = '<div class="po-add"><input id="poLink" placeholder="Add a retailer: paste any product link or web address (e.g. www.thetoyshop.co.uk/…)"><button type="button" class="small" data-po="add">Add</button><span class="dim" id="poGuess"></span></div>';
  return portalWrap(st, add, d);
}
function poCards(d) {
  const p = PO(); const words = String(p.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (o, r) => { const t = (o.title + ' ' + (o.tags || []).join(' ') + ' ' + d.portals[o.portal] + ' ' + (o.code || '')).toLowerCase(); return words.every(w => t.includes(w)); };
  const hl = t => { let x = esc(t); for (const w of words) x = x.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>'); return x; };
  let shown = 0;
  const cards = d.retailers.filter(r => !p.ret || r.domain === p.ret).map(r => {
    const all = r.offers.filter(o => !o.gone); const live = words.length ? all.filter(o => hit(o, r)) : all; if (words.length && !live.length && !p.ret) return ''; shown += live.length; const base = {}; r.offers.forEach(o => { if (!base[o.portal] || o.firstSeen < base[o.portal]) base[o.portal] = o.firstSeen; }); // the first read of each portal is the starting point, not news
    const isNew = o => o.firstSeen > base[o.portal] && Date.now() - new Date(o.firstSeen).getTime() < 36 * 3600e3;
    const pills = Object.keys(d.portals).map(k => { const s = r.status[k]; const cls = !s ? '' : s.status === 'ok' ? 'ok' : s.status === 'signed_out' || s.status === 'captcha' ? 'crit' : s.status === 'not_listed' ? '' : 'warn';
      return '<span class="po-pill ' + cls + '" title="' + (s ? esc(s.status.replace('_', ' ') + (s.message ? ': ' + s.message : '') + ' · ' + fmtAgo(s.at)) : 'not checked yet') + '">' + d.portals[k] + (s ? s.status === 'ok' ? ' · ' + (s.offers || 0) : s.status === 'signed_out' ? ' · signed out' : s.status === 'captcha' ? ' · robot check' : s.status === 'not_listed' ? ' · not listed' : ' · problem' : '') + '</span>'; }).join('');
    const rows = live.sort((a, b) => (isNew(b) ? 1 : 0) - (isNew(a) ? 1 : 0) || a.portal.localeCompare(b.portal)).map(o => '<div class="pv-code">' + (isNew(o) ? '<span class="cal-p ok">New</span>' : '') + '<span><b>' + hl(o.title) + '</b></span><span class="dim">' + d.portals[o.portal] + '</span>' +
      (o.code ? '<span class="num">' + esc(o.code) + '</span>' + copyIco(o.code) : (o.type === 'code' || o.partial) ? '<a class="btn small ghost" href="' + PO_URL[o.portal](r) + '" target="_blank" rel="noopener">Get code' + (o.partial ? ' …' + esc(o.partial) : '') + ' ↗</a>' : '') +
      (o.tags.length ? '<span class="dim" style="font-size:11.5px">' + o.tags.map(esc).join(' · ') + '</span>' : '') + '<span class="dim" style="font-size:12px;margin-left:auto">' + (o.ends ? 'ends ' + fmtDay(o.ends) : '') + '</span></div>').join('');
    return '<div class="pv-ret"><div class="pv-ret-hd"><b>' + esc(r.name) + '</b><span class="dim num">' + esc(r.domain) + ' <button type="button" class="copy-ico" data-po="remove" data-dom="' + esc(r.domain) + '" title="Stop watching ' + esc(r.name) + '">✕</button></span></div><div class="po-pills">' + pills + '</div>' +
      (rows || '<p class="dim" style="font-size:13px;margin:8px 0 0">' + (words.length ? 'No ' + esc(p.q) + ' offers.' : Object.keys(r.status).length ? 'No offers on any portal right now.' : 'Not checked yet.') + '</p>') + (words.length && all.length > live.length ? '<p class="dim" style="font-size:12px;margin:6px 0 0">' + (all.length - live.length) + ' other offers hidden by the search</p>' : '') + '</div>';
  }).join('');
  return (words.length ? '<p class="dim po-count">' + plural(shown, 'offer') + ' matching <b>' + esc(p.q) + '</b>' + (p.ret ? '' : ' across all retailers') + '</p>' : '') + (cards || '<p class="dim">No offers match.</p>');
}
function portalWrap(st, add, d) {
  const p = PO();
  const tools = '<div class="po-tools"><div class="cp-chips">' + '<button type="button" class="cp-chip' + (!p.ret ? ' on' : '') + '" data-poret="">All retailers</button>' + d.retailers.map(r => '<button type="button" class="cp-chip' + (p.ret === r.domain ? ' on' : '') + '" data-poret="' + esc(r.domain) + '">' + esc(r.name) + ' <span class="dim">' + r.offers.filter(o => !o.gone).length + '</span></button>').join('') + '</div>' +
    '<input id="poQ" type="search" placeholder="Search offers, e.g. laptop, Ninja, TV" value="' + esc(p.q || '') + '" autocomplete="off"></div>';
  return '<section class="panel"><div class="panel-hd"><h2>Portal offers</h2><span class="dim" style="font-size:12.5px">Blue Light Card · Student Beans · Perks at Work · Coupert · VoucherCodes</span></div><div class="panel-bd">' + st + wline + fline + add +
    tools + '<div class="pv-codes" id="poCards" style="margin-top:12px">' + poCards(d) + '</div><p class="hint">New offers go to Discord the moment they\'re found. <b>Get code</b> opens the portal page; open it in your Discount profile to reveal the code. HubAIO never presses reveal buttons, because portals limit how many single-use codes you get.</p></div></section>';
}
async function poAct(t) {
  const k = t.dataset.po;
  try {
    if (k === 'check') { await api('POST', '/api/portal/check-now'); toast('Check requested. The Discount profile starts within a minute.'); }
    else if (k === 'add') { const v = ($('poLink') || {}).value || ''; const r = await api('POST', '/api/portal/retailer', { link: v }); toast(r.name + ' added. It\'s checked on the next run (or press Check now).'); }
    else if (k === 'remove') { if (!confirm('Stop watching ' + t.dataset.dom + '?')) return; await api('POST', '/api/portal/retailer', { remove: true, domain: t.dataset.dom }); }
    else if (k === 'times') { const cur = (PO().data || {}).times || []; const v = prompt('Check times (UK), comma separated:', cur.join(', ')); if (v == null) return; await api('PUT', '/api/portal/times', { times: v }); }
    else if (k === 'connectsrc') { const r = await api('POST', '/api/sourcing/connect'); const code = connCode(r.token, r.key);
      drawer('Connect your sourcing browser', '<ol class="cn-steps"><li><b>Copy the code below.</b><div class="cn-code">' + esc(code) + '</div></li><li><b>In your sourcing Chrome</b>, click the <b>HubAIO</b> icon, then <b>Settings</b>.</li><li><b>Paste it into Connection code</b> and press Connect.</li></ol><p class="dim" style="font-size:13px">This browser only sends what you add: <b>＋ Add OA buy from this page</b> in the HubAIO menu. It never loops sites, checks stock, watches Amazon or syncs accounts. Stock checks and re-buy alerts stay with your Discount profile. Each browser gets its own code, so your laptop and PC can both stay connected (up to 3 at once). Remove one in Settings › HubAIO connections.</p><div class="row"><button type="button" class="primary" id="srcCopy">Copy code</button></div>', '');
      $('srcCopy').onclick = () => copyText(code); return; }
    else if (k === 'connect') { const r = await api('POST', '/api/portal/connect'); const code = connCode(r.token, r.key);
      drawer('Connect a Discount profile', '<p class="hint">You can run <b>two</b> Discount profiles: they split the Amazon watch between them, so each lap takes half as long. Connecting a third replaces the oldest.</p><ol class="cn-steps"><li><b>Copy the code below.</b><div class="cn-code">' + esc(code) + '</div></li><li><b>Open the browser you\'ll use as the Discount profile</b> (for example your sourcing Chrome), click the <b>HubAIO</b> icon, then <b>Settings</b>.</li><li><b>Paste it into Connection code</b> and press Connect. Keep that browser open on most days: it checks your past leads and the portals at your set times.</li></ol><p class="dim" style="font-size:12.5px">You can connect two: the second takes half of the Amazon watch. A third code replaces the oldest.</p>', '<span></span><button type="button" class="primary" id="poCopy">Copy code</button>');
      $('poCopy').onclick = () => copyText(code); return; }
    PO().at = 0; await poLoad(true);
  } catch (e) { toast(e.message); }
}
document.addEventListener('click', e => { const t = e.target.closest('[data-po]'); if (t) poAct(t); const c = e.target.closest('[data-poret]'); if (c) { PO().ret = c.dataset.poret; render(); } });
document.addEventListener('input', e => { if (e.target.id !== 'poQ') return; PO().q = e.target.value; const box = $('poCards'); if (box && PO().data) box.innerHTML = poCards(PO().data); });
document.addEventListener('input', e => { if (e.target.id !== 'poLink') return; const r = retailerOf(e.target.value); const g = $('poGuess'); if (g) g.textContent = e.target.value ? (r ? '→ ' + r.name + ' · ' + r.domain : 'not a web address') : ''; });

// ---------- OA (live): Buys, Past leads, Portal offers, Retailers ----------
const OAS = () => (UI.oas ||= { tab: 'leads', data: null, at: 0, busy: false, sel: new Set() });
async function oaLoad(force) { const o = OAS(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/oa'); } catch (e) { o.data = o.data || { buys: [], leads: [], rules: [] }; } o.busy = false; if (UI.view === 'oa') render(); }
const OA_WHY = { price: 'Price too high', stock: 'Out of stock', promo: 'Waiting for a promotion', funds: 'No budget right now', gated: 'Check gating / IP first', limit: 'Order limit / max qty', other: 'Other' };
const OA_STOCK = { yes: ['In stock', 'ok'], no: ['Out of stock', 'crit'], unknown: ['Stock unknown', 'brass'] };
// the re-buy light: green only when it's in stock AND today's COG (your codes re-applied) is at or below what you paid
function rebuyLight(stock, est, paid) {
  if (stock === 'no') return '<span class="rb-l no"><i></i>Not a rebuy</span><div class="dim" style="font-size:11px">out of stock</div>';
  if (est == null || paid == null) return '<span class="rb-l wait"><i></i>Not checked</span>';
  const d = Math.round((est - paid) * 100) / 100;
  if (d <= 0.004 && stock === 'yes') return '<span class="rb-l yes"><i></i>REBUY</span><div class="ok-t" style="font-size:11px">' + (d < -0.004 ? money(-d, 'GBP', 2) + ' cheaper' : 'same COG') + '</div>';
  if (d <= 0.004) return '<span class="rb-l wait"><i></i>Price OK</span><div class="dim" style="font-size:11px">stock unknown</div>';
  return '<span class="rb-l no"><i></i>Not a rebuy</span><div class="hot-t" style="font-size:11px">' + money(d, 'GBP', 2) + ' more than you paid</div>';
}
const OA_PROMOS = [['3for2', '3 for 2'], ['bogof', 'Buy 1 get 1 free'], ['b1g1half', 'Buy 1 get 1 half price'], ['b2g3half', 'Buy 2 get 3rd half price'], ['nfor', 'Any N for £X', '£ for all', 'N'], ['saveon', 'Save £X when you buy N', '£ off', 'N'], ['pctoff', 'X% off when you buy N', '% off', 'N'], ['other', 'Other (type it)', 'Describe it']];
const oaPromoText = (k, a, n) => { a = a || '?'; n = n || '?'; return ({ '3for2': '3 for 2', bogof: 'Buy 1 get 1 free', b1g1half: 'Buy 1 get 1 half price', b2g3half: 'Buy 2 get 3rd half price', nfor: 'Any ' + n + ' for £' + a, saveon: 'Save £' + a + ' when you buy ' + n, pctoff: a + '% off when you buy ' + n }[k] || String(a === '?' ? 'Promotion' : a)).slice(0, 40); };
const methodText = (m, M) => (m.value != null ? (m.unit === '£' ? '£' + m.value + ' off' : m.value + '%') + ' ' : '') + (m.type === 'portal' && m.portal ? m.portal : (M[m.type] || {}).label || m.type) + (m.code ? ' · ' + m.code : '');
function viewOAlive() {
  const o = OAS(); oaLoad(); const d = o.data;
  const tabs = '<div class="seg" role="tablist" style="max-width:620px;margin-bottom:14px">' + [['leads', 'Past leads'], ['buys', 'Buys'], ['portals', 'Portal offers'], ['retailers', 'Retailers']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (o.tab === k) + '" data-oatab="' + k + '">' + l + (d && k === 'leads' ? ' <span class="dim">' + d.leads.length + '</span>' : d && k === 'buys' ? ' <span class="dim">' + d.buys.length + '</span>' : '') + '</button>').join('') + '</div>';
  const head = '<div class="page-head"><div><h1 class="page-title">OA</h1><p class="dim" style="margin:6px 0 0;max-width:740px">Retail buys captured with HubAIO (<b>＋ Add OA buy</b> in the HubAIO menu), plus leads you didn\'t buy (<b>＋ Log lead (not bought)</b>), re-checked twice a day in your Discount profile. A re-buy alert only goes out when the item can be bought for delivery <b>and</b> today\'s COG, using only methods you can repeat, is no higher than the COG you bought at.</p></div><div class="row"><button type="button" class="ghost" data-po="connectsrc" title="Connect a browser you only use for sourcing: it adds OA buys and monitors, and never runs any checks">＋ Add sourcing code</button><button type="button" class="primary" data-oa="add">Add buy by hand</button></div></div>';
  if (o.tab === 'portals') return head + tabs + portalPanel();
  if (!d) return head + tabs + '<p class="dim">Loading…</p>';
  let body = '';
  if (o.tab === 'leads') {
    const cq = d.checkReq; const checking = l => !!(cq && (!l.checked_at || l.checked_at < cq.at) && (cq.ids === 'all' || (cq.ids || []).includes(l.id)) && Date.now() - Date.parse(cq.at) < 15 * 60e3);
    const anyChecking = d.leads.some(checking); if (anyChecking) { clearTimeout(o.poll); o.poll = setTimeout(() => { if (UI.view === 'oa') oaLoad(true); }, 15000); }
    const seenAgo = d.portalSeen ? (Date.now() - Date.parse(d.portalSeen)) / 60e3 : null;
    body = (d.leads.length ? '<div class="row" style="justify-content:space-between;margin:4px 0 12px;padding-top:6px;gap:10px;flex-wrap:wrap;align-items:center"><span class="dim" style="font-size:12.5px">' + (anyChecking ? 'Checking now in your Discount profile: results appear here as each one finishes.' : 'Checked twice a day in your Discount profile, or press Check now.') + (seenAgo != null && seenAgo > 5 ? ' <span class="hot-t">Discount profile last checked in ' + fmtAgo(d.portalSeen) + ': is its Chrome open?</span>' : '') + '</span>' + (anyChecking ? '' : '<button type="button" class="small" data-oa="checkall">Check all now</button>') + '</div>' : '') +
      (d.leads.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>Re-buy?</th><th class="r">You paid / target</th><th class="r">Price now</th><th>Stock</th><th class="r">COG if re-bought</th><th class="r">vs last COG</th><th class="r">Selling price</th><th>Checked</th><th></th></tr></thead><tbody>' +
      d.leads.map(l => { const st = OA_STOCK[l.buyable] || ['Not checked yet', '']; const diff = l.est_cog != null && l.buy_cog != null ? Math.round((l.est_cog - l.buy_cog) * 100) / 100 : null;
        return '<tr class="' + (l.paused ? 'pv-done' : '') + '"><td><div class="pv-title"><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.title || l.url) + ' ↗</a></div><span class="dim">' + esc(l.retailer || l.domain) + (l.variant ? ' · ' + esc(l.variant) : '') + '</span>' + (l.asin ? ' <span class="num dim">' + esc(l.asin) + '</span>' + copyIco(l.asin) : '') + (l.unbought ? '<div><span class="cal-p brass">Lead · not bought</span>' + (l.lead_why ? ' <span class="dim" style="font-size:11.5px">' + esc(OA_WHY[l.lead_why] || l.lead_why) + '</span>' : '') + (l.lead_notes ? '<div class="dim" style="font-size:11.5px;max-width:320px">' + esc(l.lead_notes) + '</div>' : '') + '</div>' : '') + '</td>' +
          '<td>' + rebuyLight(l.buyable, l.est_cog, l.buy_cog) + '</td>' +
          (l.unbought ? '<td class="r num"><span class="dim" style="font-size:11.5px">Target</span><div>' + (l.buy_cog != null ? money(l.buy_cog, 'GBP', 2) : '–') + '</div>' + (l.buy_price != null ? '<div class="dim" style="font-size:11.5px">was ' + money(l.buy_price, 'GBP', 2) + ' when logged</div>' : '') + '</td>' :
          '<td class="r num">' + (l.buy_price != null ? money(l.buy_price, 'GBP', 2) : '–') + '<div class="dim" style="font-size:11.5px">COG ' + (l.buy_cog != null ? money(l.buy_cog, 'GBP', 2) : '–') + '</div></td>') +
          '<td class="r num">' + (l.price != null ? money(l.price, 'GBP', 2) : '–') + '</td>' +
          '<td>' + (st[1] ? '<span class="cal-p ' + st[1] + '">' + st[0] + '</span>' : '<span class="dim">' + st[0] + '</span>') + (l.reason ? '<div class="dim" style="font-size:11.5px;max-width:200px">' + esc(l.reason) + (/teach/i.test(l.reason) ? ' <a href="' + esc(l.url.replace(/#.*$/, '') + '#hubaio-teach') + '" target="_blank" rel="noopener">Teach it now ↗</a>' : '') + '</div>' : '') + (l.max_qty ? '<div class="dim" style="font-size:11.5px">max ' + l.max_qty + '</div>' : '') + '</td>' +
          '<td class="r num">' + (l.est_cog != null ? money(l.est_cog, 'GBP', 2) : '–') + (l.reapplied && l.reapplied.lost.length ? '<div class="hot-t" style="font-size:11px" title="Not re-applied: ' + esc(l.reapplied.lost.join(', ')) + '">one-off not applied</div>' : '') + '</td>' +
          '<td class="r num ' + (diff == null ? '' : diff <= 0 ? 'ok-t' : 'hot-t') + '">' + (diff == null ? '–' : diff < 0 ? money(-diff, 'GBP', 2) + ' cheaper' : diff === 0 ? 'same' : money(diff, 'GBP', 2) + ' more') + '</td>' +
          '<td class="r num">' + (l.amz_price != null ? money(l.amz_price, 'GBP', 2) : '–') + '</td>' +
          '<td class="dim" style="font-size:12px;white-space:nowrap">' + (l.checked_at ? fmtAgo(l.checked_at) : 'not yet') + (l.alerted_at ? '<div class="ok-t">alerted ' + fmtAgo(l.alerted_at) + '</div>' : '') + (l.paused ? '' : checking(l) ? '<div class="brass-t" style="margin-top:4px">Checking…</div>' : '<div style="margin-top:4px;display:flex;gap:4px"><button type="button" class="small" data-oa="checknow" data-id="' + l.id + '" title="Re-check this lead now with the Discount profile">Check now</button><a class="btnlink small" href="' + esc(l.url.replace(/#.*$/, '') + '#hubaio-teach') + '" target="_blank" rel="noopener" title="Opens the shop page with HubAIO\'s Teach panel: fix the price, stock or Add to basket button it reads">Teach</a></div>') + '</td>' +
          '<td class="pv-act"><button type="button" class="small ghost" data-oa="pause" data-id="' + l.id + '" data-p="' + (l.paused ? 0 : 1) + '">' + (l.paused ? 'Resume' : 'Pause') + '</button><button type="button" class="small danger-ghost" data-oa="dellead" data-id="' + l.id + '" data-t="' + esc((l.title || l.url || '').slice(0, 60)) + '" title="Stop monitoring this and remove it from the list. Your buys stay in Buys.">Delete</button></td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="empty" style="padding:26px 8px"><strong>No past leads yet</strong><span>On a retailer\'s product or order page, open the HubAIO menu and press <b>＋ Add OA buy</b>, or <b>＋ Log lead (not bought)</b> for one you didn\'t buy. Each becomes a lead that\'s re-checked twice a day.</span></div>');
  } else if (o.tab === 'buys') {
    const sel = o.sel || (o.sel = new Set()); const notSent = d.buys.filter(b => !b.sheet_at).length; const sheetOn = S.sheet && S.sheet.url && S.sheet.tab;
    const bar = '<div class="bulk" style="margin-bottom:10px"><span>' + (sel.size ? '<strong>' + sel.size + '</strong> selected' : notSent + ' not in your sheet yet') + '</span><div class="row">' +
      '<button type="button" class="small ghost" data-oa="selnew">Select not in sheet</button>' + (sel.size ? (sheetOn ? '<button type="button" class="primary small" data-oa="tosheet">Send to sheet</button>' : '') + '<button type="button" class="small" data-oa="copysheet">Copy for sheet</button><button type="button" class="small ghost" data-oa="marksheet">Mark added</button><button type="button" class="small ghost" data-oa="selnone">Clear</button>' : '') + '</div></div>' +
      (sheetOn ? '' : '<p class="hint" style="margin:0 0 10px">Rows use your <b>Sheet setup</b> columns (e.g. Master sheet A–O). Connect the sheet there to send rows straight in; until then use <b>Copy for sheet</b> and paste.</p>');
    body = d.buys.length ? bar + '<div class="tablewrap"><table class="pv-tbl pv-nofirst pv-second"><thead><tr><th style="width:28px"></th><th>Date</th><th>Item</th><th class="r">Qty</th><th class="r">Paid</th><th>How COG was achieved</th><th class="r">COG / unit</th><th class="r">Selling price</th><th class="r">Cashback</th><th>Sheet</th><th></th></tr></thead><tbody>' +
      d.buys.map(b => {
        return '<tr><td><input type="checkbox" data-oasel="' + b.id + '"' + (sel.has(b.id) ? ' checked' : '') + ' aria-label="Select this buy"></td><td class="num">' + fmtDay(b.created_at.slice(0, 10)) + '</td><td><div class="pv-title"><a href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc(b.title || b.url) + ' ↗</a></div><span class="dim">' + esc(b.retailer) + '</span>' + (b.asin ? ' <span class="num dim">' + esc(b.asin) + '</span>' + copyIco(b.asin) : '') + '</td>' +
          '<td class="r num">' + b.qty + '</td><td class="r num">' + money(b.total_paid, 'GBP', 2) + '</td><td>' + (b.methods.map(m => esc(methodText(m, d.methods))).join('<br>') || '<span class="dim">–</span>') + '</td>' +
          '<td class="r num">' + money(b.unit_cog, 'GBP', 2) + '</td><td class="r num">' + (b.amz_price != null ? money(b.amz_price, 'GBP', 2) : '–') + '</td>' +
          '<td class="r num dim">' + (b.cashback_pct ? b.cashback_pct + '%' : '–') + '</td><td>' + (b.sheet_at ? '<span class="ok-t" title="Added ' + esc(b.sheet_at.slice(0, 16).replace('T', ' ')) + '">✓ ' + fmtDay(b.sheet_at.slice(0, 10)) + '</span>' : '<span class="dim">–</span>') + '</td><td><button type="button" class="copy-ico" data-oa="delbuy" data-id="' + b.id + '" title="Delete this buy">✕</button></td></tr>'; }).join('') + '</tbody></table></div>'
      : '<div class="empty" style="padding:26px 8px"><strong>No buys yet</strong><span>Your first OA buy captured with HubAIO appears here.</span></div>';
  } else {
    const doms = [...new Set([...d.rules.map(r => r.domain), ...d.leads.map(l => l.domain)])].sort();
    body = doms.length ? '<div class="tablewrap"><table class="pv-tbl" style="min-width:640px"><thead><tr><th>Retailer</th><th>Price</th><th>Add to basket</th><th>Stock message</th><th>Basket test</th><th class="r">Leads</th></tr></thead><tbody>' +
      doms.map(dm => { const r = d.rules.find(x => x.domain === dm) || { rules: {}, basketTest: false }; const ls = d.leads.filter(l => l.domain === dm); const unk = ls.filter(l => l.buyable === 'unknown').length;
        const tick = v => v ? '<span class="ok-t">taught ✓</span>' : '<span class="dim">automatic</span>';
        return '<tr><td><b>' + esc((ls[0] || {}).retailer || dm) + '</b><div class="dim num">' + esc(dm) + '</div>' + (unk ? '<div class="hot-t" style="font-size:11.5px">' + unk + ' with stock unknown: teach on the product page</div>' : '') + '</td><td>' + tick(r.rules.priceSel) + '</td><td>' + tick(r.rules.buttonSel) + (r.rules.buttonText ? '<div class="dim" style="font-size:11.5px">"' + esc(r.rules.buttonText) + '"</div>' : '') + '</td><td>' + tick(r.rules.stockSel) + '</td>' +
          '<td><label class="check" style="margin:0"><input type="checkbox" data-oabt="' + esc(dm) + '"' + (r.basketTest ? ' checked' : '') + '> <span class="dim">when unclear</span></label></td><td class="r num">' + ls.length + '</td></tr>'; }).join('') + '</tbody></table></div><p class="hint">To teach a retailer, open one of its product pages, press <b>＋ Add OA buy from this page</b> in HubAIO and use <b>Pick Add to basket</b> / <b>Pick stock message</b> / <b>Pick price</b>. You don\'t need to save a buy to teach.</p>'
      : '<div class="empty" style="padding:26px 8px"><strong>No retailers yet</strong><span>Retailers appear here as you add buys.</span></div>';
  }
  return head + tabs + '<section class="panel"><div class="panel-bd">' + body + '</div></section>';
}
function oaAddDrawer() {
  drawer('Add buy by hand', '<p style="margin:0" class="dim">Quicker on the retailer\'s page with HubAIO (it reads the price and stock), but you can add one here too.</p>' +
    '<div class="field"><label for="oaUrl">Product link</label><input id="oaUrl" placeholder="https://www.retailer.co.uk/product…"><span class="hint" id="oaRet"></span></div>' +
    '<div class="field"><label for="oaTitle">Product</label><input id="oaTitle"></div>' +
    '<div class="field"><label for="oaAsin">ASIN</label><input id="oaAsin" placeholder="B0…"></div>' +
    '<div class="two"><div class="field"><label for="oaQty">Quantity</label><input id="oaQty" type="number" min="1" value="1"></div><div class="field"><label for="oaTot">Total paid £ (all units, inc delivery)</label><input id="oaTot" type="number" step="0.01"></div></div>' +
    '<div class="two"><div class="field"><label for="oaLp">Site price per unit £ (before discounts)</label><input id="oaLp" type="number" step="0.01"><span class="hint">What the shop listed it at when you bought it.</span></div><div class="field"><label for="oaBd">Bought on</label><input id="oaBd" type="date" max="' + isoDay(today()) + '" value="' + isoDay(today()) + '"><span class="hint">For older leads, the date you bought it.</span></div></div>' +
    '<div class="field"><label for="oaM">How the COG was achieved</label><select id="oaM"><option value="portal">Portal code</option><option value="giftcard">Discounted gift card</option><option value="code">Other discount code</option><option value="newsletter">Newsletter sign-up code (one-off)</option><option value="newaccount">New account discount (one-off)</option><option value="sale">Sale / clearance price</option><option value="promo">Multibuy promotion</option></select></div>' +
    '<div class="field" id="oaPromoF" hidden><label for="oaPr">Promotion</label><div class="row"><select id="oaPr" style="flex:1">' + OA_PROMOS.map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select><input id="oaPa" type="number" step="0.01" placeholder="£" style="max-width:100px" hidden><input id="oaPn" type="number" min="2" placeholder="Buy N" style="max-width:90px" hidden></div></div>' +
    '<div class="field" id="oaDiscF"><label for="oaMv">Discount</label><div class="row"><input id="oaMv" type="number" step="0.01" style="max-width:120px" placeholder="15"><select id="oaMu" style="max-width:80px"><option>%</option><option>£</option></select><input id="oaMc" placeholder="Code or portal name" style="flex:1"></div></div>' +
    '<div class="field"><label for="oaAmz">Selling price £</label><input id="oaAmz" type="number" step="0.01"></div>' +
    '<div class="field"><label for="oaCb">Cashback % (extra, not in COG)</label><input id="oaCb" type="number" step="0.1" placeholder="e.g. 5"></div><p class="err" id="oaErr"></p>',
    '<button type="button" data-close>Cancel</button><button type="button" class="primary" id="oaSave">Save buy</button>');
  $('oaUrl').oninput = () => { const r = retailerOf($('oaUrl').value); $('oaRet').textContent = $('oaUrl').value ? (r ? '→ ' + r.name + ' · ' + r.domain : 'not a web address') : ''; };
  const promoUi = () => { const pr = $('oaM').value === 'promo'; $('oaPromoF').hidden = !pr; $('oaDiscF').hidden = pr; const P = OA_PROMOS.find(x => x[0] === $('oaPr').value) || OA_PROMOS[0]; $('oaPa').hidden = !P[2]; $('oaPa').placeholder = P[2] || ''; $('oaPa').type = P[0] === 'other' ? 'text' : 'number'; $('oaPn').hidden = !P[3]; };
  $('oaM').onchange = promoUi; $('oaPr').onchange = promoUi; promoUi();
  $('oaSave').onclick = async () => {
    const t = $('oaM').value; const c = $('oaMc').value.trim();
    const method = t === 'promo' ? { type: 'promo', code: oaPromoText($('oaPr').value, $('oaPa').value.trim(), $('oaPn').value.trim()), value: null, unit: '%' } : { type: t, portal: t === 'portal' ? c : '', code: t === 'portal' ? '' : c, value: $('oaMv').value === '' ? null : +$('oaMv').value, unit: $('oaMu').value };
    try { await api('POST', '/api/oa/buy', { url: $('oaUrl').value.trim(), title: $('oaTitle').value.trim(), asin: $('oaAsin').value.trim(), qty: $('oaQty').value, totalPaid: $('oaTot').value, unitPrice: $('oaLp').value || null, boughtAt: $('oaBd').value || null, methods: [method], amzPrice: $('oaAmz').value || null, cashbackPct: $('oaCb').value || null });
      closeDrawer(); toast('Buy saved. It\'s re-checked on the next Discount profile run.'); OAS().at = 0; oaLoad(true); }
    catch (e) { $('oaErr').textContent = e.message; }
  };
}
document.addEventListener('change', e => { const c = e.target.closest('[data-oasel]'); if (!c) return; const o = OAS(); const id = +c.dataset.oasel; if (c.checked) o.sel.add(id); else o.sel.delete(id); render(); });
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-oatab],[data-oa]'); if (!t) return; const o = OAS();
  if (t.dataset.oatab) { o.tab = t.dataset.oatab; render(); return; }
  const k = t.dataset.oa; e.preventDefault();
  try {
    if (k === 'add') return oaAddDrawer();
    if (k === 'pause') await api('POST', '/api/oa/lead', { id: +t.dataset.id, paused: t.dataset.p === '1' });
    if (k === 'dellead') { if (!confirm('Stop monitoring "' + t.dataset.t + '" and remove it?\n\nYour buys of it stay in Buys. Saving a new buy of it starts monitoring again.')) return; await api('POST', '/api/oa/lead', { id: +t.dataset.id, remove: true }); toast('Monitor deleted'); }
    if (k === 'checknow' || k === 'checkall') { await api('POST', '/api/oa/check-now', k === 'checkall' ? {} : { ids: [+t.dataset.id] }); toast(k === 'checkall' ? 'Checking all past leads now: the Discount profile starts within a minute' : 'Checking now: the Discount profile picks it up within a minute'); }
    if (k === 'selnew') { o.sel = new Set(o.data.buys.filter(b => !b.sheet_at).map(b => b.id)); render(); return; }
    if (k === 'selnone') { o.sel = new Set(); render(); return; }
    if (k === 'copysheet') { const r = await api('POST', '/api/oa/sheet', { ids: [...o.sel], action: 'copy' }); if (await copyText(r.tsv, true)) toast(o.sel.size + ' row' + (o.sel.size > 1 ? 's' : '') + ' copied: paste into your sheet, then Mark added'); return; }
    if (k === 'marksheet') { await api('POST', '/api/oa/sheet', { ids: [...o.sel], action: 'mark' }); toast('Marked as added to your sheet'); o.sel = new Set(); }
    if (k === 'tosheet') { t.disabled = true; t.textContent = 'Sending…'; const r = await api('POST', '/api/oa/sheet', { ids: [...o.sel], action: 'send' }); toast(r.n + ' row' + (r.n > 1 ? 's' : '') + ' added to your sheet'); o.sel = new Set(); }
    if (k === 'delbuy') { if (!confirm('Delete this buy? Its lead stays.')) return; await api('DELETE', '/api/oa/buy?id=' + t.dataset.id); }
    o.at = 0; await oaLoad(true);
  } catch (err) { toast(err.message); }
});
document.addEventListener('change', async e => { const t = e.target; if (!t.dataset || !t.dataset.oabt) return; try { await api('POST', '/api/oa/basket', { domain: t.dataset.oabt, on: t.checked }); toast(t.checked ? 'Basket test on for ' + t.dataset.oabt : 'Basket test off'); OAS().at = 0; oaLoad(true); } catch (err) { toast(err.message); } });

// ---------- Invoices: one PDF per account per period ----------
const INVS = () => (UI.invs ||= { data: null, at: 0, busy: false });
async function invLoad(force) { const o = INVS(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/invoices'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'invoices') render(); }
const fmtDM = s => new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
function viewInvoicesPeriods() {
  const o = INVS(); invLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Amazon invoices</h1><p class="dim" style="margin:6px 0 0;max-width:760px">' + (d && d.cfg.auto ? 'HubAIO picks up each order\'s VAT invoice from Amazon during its normal syncs (once Amazon has issued it, usually after dispatch).' : 'Automatic fetching is off, so HubAIO opens no extra Amazon pages for invoices.') + ' Every period, each account\'s invoices are joined into one PDF named like <b>Graver – 11-10 to 24-10</b>' + (d && d.cfg.drive ? ', also saved to Google Drive' : '') + '.</p></div><div class="row"><button type="button" data-inv="settings">Invoice settings</button></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  if (!d.cfg.on) return head + '<div class="empty" style="padding:26px 8px"><strong>Invoice collecting is off</strong><span>Turn it on in Invoice settings.</span></div>';
  const per = d.periods.map(p => {
    const rows = p.accounts.filter(a => a.orders || a.bundle);
    const status = p.current ? '<span class="chip warn">Running · PDFs on ' + fmtDM(p.readyOn) + '</span>' : p.readyOn > new Date().toISOString().slice(0, 10) ? '<span class="chip warn">Ready on ' + fmtDM(p.readyOn) + '</span>' : '<span class="chip ok">Closed</span>';
    return '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>' + fmtDM(p.start) + ' – ' + fmtDM(p.end) + '</h2>' + status + '</div><div class="panel-bd">' +
      (rows.length ? '<div class="tablewrap"><table class="pv-tbl" style="min-width:640px"><thead><tr><th>Account</th><th class="r">Orders</th><th class="r">Invoices</th><th>Waiting</th><th>PDF</th><th></th></tr></thead><tbody>' +
        rows.map(a => '<tr><td><b>' + esc(a.label) + '</b>' + (a.email ? '<div class="dim">' + esc(a.email) + '</div>' : '') + '</td><td class="r num">' + a.orders + '</td><td class="r num">' + a.files + '</td>' +
          '<td>' + (a.waiting ? '<span class="dim">' + a.waiting + ' not issued yet</span>' : '') + (a.none ? '<div class="hot-t" style="font-size:12px">' + a.none + ' with no invoice from Amazon</div>' : '') + (!a.waiting && !a.none && a.orders ? '<span class="ok-t">all in</span>' : '') + '</td>' +
          '<td>' + (a.bundle ? '<a class="btn small primary" href="/api/invoices/file?account=' + encodeURIComponent(a.id) + '&start=' + p.start + '">⬇ ' + esc(a.bundle.name) + '</a><div class="dim" style="font-size:11.5px;margin-top:3px">' + a.bundle.invoices + ' invoices · made ' + fmtAgo(a.bundle.built_at) + (a.bundle.drive_at ? ' · <span class="ok-t">in Drive</span>' : a.bundle.drive_err ? ' · <span class="hot-t" title="' + esc(a.bundle.drive_err) + '">Drive failed</span>' : '') + '</div>' : '<span class="dim">' + (a.files ? 'made after the period closes' : 'nothing to join yet') + '</span>') + '</td>' +
          '<td>' + (a.files ? '<button type="button" class="small ghost" data-inv="build" data-acct="' + esc(a.id) + '" data-start="' + p.start + '">' + (a.bundle ? 'Rebuild' : 'Make now') + '</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>'
        : '<p class="dim" style="margin:0">No orders in this period.</p>') + '</div></section>';
  }).join('');
  return head + '<p class="hint" style="margin:0 0 14px">Every ' + d.cfg.every + ' days, collecting from ' + fmtDM(d.cfg.from) + ' · ' + d.stored.files + ' invoice PDFs stored (' + d.stored.mb + ' MB) · Orders without an invoice are re-tried on each sync for 45 days.</p>' + per;
}
function invSettings() {
  const c = (ISORT().hist && ISORT().hist.cfg) || INVS().data.cfg;
  drawer('Invoice settings',
    '<label class="check"><input type="checkbox" id="ivOn"' + (c.on ? ' checked' : '') + '> <span><b>Invoices page on</b><br><span class="dim">Periods and joined PDFs per account.</span></span></label>' +
    '<label class="check"><input type="checkbox" id="ivRemind"' + (c.remind !== false ? ' checked' : '') + '> <span><b>Month-end reminder on Discord</b><br><span class="dim">On the last day of each month at 6pm: a link to request each account\'s data.</span></span></label>' +
    '<label class="check"><input type="checkbox" id="ivAuto"' + (c.auto ? ' checked' : '') + '> <span><b>Fetch invoices automatically during syncs</b><br><span class="dim">Off by default: it means HubAIO opens extra Amazon pages. Leave it off if you use the monthly Amazon data export instead.</span></span></label>' +
    '<div class="field"><label for="ivEvery">Period length (days)</label><input id="ivEvery" type="number" min="7" max="62" value="' + c.every + '"><span class="hint">14 = every 2 weeks.</span></div>' +
    '<div class="field"><label for="ivAnchor">First period starts on</label><input id="ivAnchor" type="date" value="' + c.anchor + '"><span class="hint">Periods run back to back from this date.</span></div>' +
    '<div class="field"><label for="ivFrom">Collect invoices for orders placed from</label><input id="ivFrom" type="date" value="' + c.from + '"></div>' +
    '<label class="check"><input type="checkbox" id="ivDrive"' + (c.drive ? ' checked' : '') + '> <span><b>Also save each PDF to my Google Drive</b><br><span class="dim">Into "Accounts Hub invoices" › account name, by your sheet\'s script. After turning this on, copy the script again from Sheet setup, paste it over HubSync.gs and deploy a new version, allowing Drive access when Google asks.</span></span></label><p class="err" id="ivErr"></p>',
    '<button type="button" data-close>Cancel</button><button type="button" class="primary" id="ivSave">Save</button>');
  $('ivSave').onclick = async () => { try { await api('PUT', '/api/invoices/settings', { remind: $('ivRemind').checked, on: $('ivOn').checked, auto: $('ivAuto').checked, every: $('ivEvery').value, anchor: $('ivAnchor').value, from: $('ivFrom').value, drive: $('ivDrive').checked }); closeDrawer(); toast('Invoice settings saved'); ISORT().histAt = 0; isortHist(true); } catch (e) { $('ivErr').textContent = e.message; } };
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-inv]'); if (!t) return; e.preventDefault();
  if (t.dataset.inv === 'settings') return (ISORT().hist || INVS().data) && invSettings();
  if (t.dataset.inv === 'build') { t.disabled = true; t.textContent = 'Making…'; try { const r = await api('POST', '/api/invoices/build', { accountId: t.dataset.acct, start: t.dataset.start, drive: INVS().data.cfg.drive }); toast(r.name + ' · ' + r.invoices + ' invoices' + (r.drive && r.drive !== 'saved' ? ' · Drive: ' + r.drive : '')); } catch (err) { toast(err.message); } invLoad(true); }
});

// ---------- Selling review (live) ----------
const SELLS = () => (UI.sells ||= { data: null, at: 0, busy: false, f: 'review' });
async function sellLoad(force) { const o = SELLS(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/sell'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'selling') render(); }
const ACT_TXT = { queued: ['Waiting for HubAIO', 'brass'], working: ['Working…', 'brass'], stalled: ['Stopped part-way · carries on when the profile next opens', 'brass'], done: ['Done ✓', 'ok'], requested: ['Cancellation requested ✓', 'ok'], unconfirmed: ['Sent, not confirmed: check it', 'brass'], not_cancellable: ['Too late: already dispatched', 'crit'], not_found: ['Not found on that page', 'crit'], signed_out: ['Profile signed out', 'crit'], blocked: ['Robot check', 'crit'], error: ['Failed', 'crit'] };
// how a quantity was worked out (see qty.js on the hub)
function qtyTag(src) {
  if (src === 'total') return ' <span class="dim" style="font-size:11.5px" title="Read as 1 by an old HubAIO: worked out from the order total ÷ Amazon\'s unit price">· from total</span>';
  if (src === 'estimate') return ' <span class="warn-t" style="font-size:11.5px" title="Worked out from the order total, but no promotion figure was read, so it could be higher. Check the order and set it with ✎">· estimate</span>';
  if (src === 'check') return ' <span class="hot-t" style="font-size:11.5px" title="The order total doesn\'t match this quantity, so it isn\'t costed. Set the units with ✎">· check</span>';
  if (src === 'you') return ' <span class="dim" style="font-size:11.5px">· set by you</span>';
  return '';
}
function qtyDrawer(asin) { // every order line for one ASIN in Selling, with its units editable
  const r = (SELLS().data && SELLS().data.rows || []).find(x => x.asin === asin); if (!r) return;
  const ls = r.lines.filter(l => l.type === 'order');
  drawer('Units per order · ' + asin, '<p class="dim" style="margin-top:0">' + esc(r.title || '') + '</p><p style="margin:0 0 10px">Older HubAIO copies read multi-unit orders as 1. Check each order in Amazon (Your orders › order details) and enter the units bought. The COG everywhere in the hub uses what you set.</p>' +
    '<table class="pv-tbl"><thead><tr><th>Order</th><th class="r">Order total</th><th class="r">Unit price</th><th class="r">Units</th></tr></thead><tbody>' + ls.map(l => '<tr><td><span class="num">' + esc(l.orderId) + '</span>' + qtyTag(l.qtySrc) + '<div class="dim" style="font-size:12px">' + esc((S.accounts.get(l.accountId) && shortName(S.accounts.get(l.accountId))) || '') + ' · ' + fmtDay(l.date) + '</div></td><td class="r num">' + (l.orderTotal != null ? gbp2(l.orderTotal) : '–') + '</td><td class="r num">' + (l.unitPrice != null ? gbp2(l.unitPrice) : '–') + '</td><td class="r"><input type="number" min="1" max="5000" step="1" style="width:84px" value="' + l.qty + '" data-qpid="' + l.purchaseId + '" data-q0="' + l.qty + '"></td></tr>').join('') + '</tbody></table><p class="err" id="qErr"></p>',
    '<button type="button" id="qSave">Save units</button>');
  $('qSave').onclick = async () => { $('qSave').disabled = true;
    try { for (const i of $('drawerHost').querySelectorAll('[data-qpid]')) if (+i.value !== +i.dataset.q0) await api('POST', '/api/purchases/qty', { purchaseId: +i.dataset.qpid, asin, qty: +i.value });
      closeDrawer(); toast('Units saved. COG updated.'); SELLS().at = 0; sellLoad(true); if (typeof LST === 'function') LST().at = 0; } catch (e) { $('qErr').textContent = e.message; $('qSave').disabled = false; } };
}
document.addEventListener('click', async e => {
  const nm = e.target.closest('[data-name-iid]'); if (nm) { const a0 = S.accounts.get(nm.dataset.id); const cur = ((a0 && a0.extInstalls || {})[nm.dataset.nameIid] || {}); const v = prompt('Name for HubAIO copy ' + nm.dataset.nameIid + ' (e.g. Laptop · Chrome · Default):', cur.label || cur.n || ''); if (v == null) return; try { await api('POST', '/api/accounts/name-install', { accountId: nm.dataset.id, iid: nm.dataset.nameIid, label: v.trim() }); toast('Named'); load(); } catch (err) { toast(err.message); } return; }
  const f = e.target.closest('[data-forget-iid]'); if (f) { f.disabled = true; try { await api('POST', '/api/accounts/forget-install', { accountId: f.dataset.id, iid: f.dataset.forgetIid }); toast('Forgotten. If that copy is still installed, it shows up again when it next checks in.'); load(); } catch (err) { toast(err.message); f.disabled = false; } return; }
  const a = e.target.closest('[data-qtyrows]'); if (a) return qtyDrawer(a.dataset.qtyrows);
  const b = e.target.closest('[data-qtyedit]'); if (!b) return; e.preventDefault();
  const v = prompt('Units bought in this order for ' + b.dataset.asin + ' (check the order in Amazon):', b.dataset.q); if (v == null) return;
  try { await api('POST', '/api/purchases/qty', { purchaseId: +b.dataset.qtyedit, asin: b.dataset.asin, qty: +v }); toast('Units saved. COG updated.'); LST().at = 0; lstLoad(true); SELLS().at = 0; } catch (err) { toast(err.message); }
});
function viewSellingLive() {
  const o = SELLS(); sellLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Selling</h1><p class="dim" style="margin:6px 0 0;max-width:760px">Everything still changeable, one row per ASIN across all accounts: placed orders not yet delivered, and items in each account\'s next Subscribe &amp; Save delivery. <b>Keep</b> adds its SKUs to the STK COG list. <b>Cancel</b> shows exactly what will happen on each account, then HubAIO does it in that account\'s profile and checks it worked.</p></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const rows = d.rows; const list = rows.filter(r => o.f === 'all' || r.status === o.f);
  const rev = rows.filter(r => r.status === 'review');
  const tabs = '<div class="seg" role="tablist" style="max-width:520px;margin-bottom:14px">' + [['review', 'To decide'], ['keep', 'Kept'], ['cancel', 'Cancelled'], ['all', 'All']].map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (o.f === k) + '" data-sellf="' + k + '">' + l + ' <span class="dim">' + (k === 'all' ? rows.length : rows.filter(r => r.status === k).length) + '</span></button>').join('') + '</div>';
  const failedN = r => r.actions.filter(x => !['queued', 'working', 'done', 'requested'].includes(x.status)).length;
  const fails = d.failed || []; const failAll = fails.reduce((n, x) => n + x.n, 0);
  const failBar = failAll ? '<div class="banner" style="margin:0 0 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 260px"><b>' + plural(failAll, 'cancel') + ' didn\'t work</b> <span class="dim">(' + fails.map(x => esc(x.name) + ' ' + x.n).join(', ') + ')</span>. Run them again: HubAIO checks each one first, so anything already cancelled isn\'t pressed twice.</span>' +
    '<button type="button" class="small primary" data-slretry="">Retry all ' + failAll + '</button>' + (fails.length > 1 ? fails.map(x => '<button type="button" class="small ghost" data-slretryacct="' + esc(x.id) + '">' + esc(x.name) + ' (' + x.n + ')</button>').join('') : '') + '</div>' : '';
  if (!o.sel) o.sel = new Set(); for (const a of [...o.sel]) if (!rev.some(r => r.asin === a)) o.sel.delete(a); // only items still to decide
  const tr = r => '<tr class="' + (r.status !== 'review' ? 'pv-done' : '') + '"><td class="sl-ck">' + (r.status === 'review' ? '<input type="checkbox" data-slsel="' + r.asin + '"' + (o.sel.has(r.asin) ? ' checked' : '') + ' aria-label="Select ' + esc(r.title || r.asin) + '">' : '') + '</td><td><div class="pv-title">' + esc(r.title || 'Item') + '</div><a class="num dim" href="https://www.amazon.co.uk/dp/' + r.asin + '" target="_blank" rel="noopener">' + r.asin + '</a>' + copyIco(r.asin) + '</td>' +
    '<td><div class="pv-accts">' + r.accounts.map(a => '<span class="fa-acct">' + esc(a.name) + ' <span class="dim">×' + a.qty + (a.sns ? ' · S&amp;S' : '') + '</span></span>').join('') + '</div>' + (r.next ? '<div class="dim" style="font-size:12px;margin-top:4px">next change-by ' + fmtDay(r.next) + '</div>' : '') +
      (r.actions.length ? '<div style="margin-top:6px">' + r.actions.map(x => { const t = ACT_TXT[x.status] || [x.status, '']; return '<div style="font-size:12px"><span class="dim">' + esc(x.account) + ' · ' + (x.kind === 'cancel_items' ? 'order ' + esc(x.orderId) : x.kind === 'sns_skip' ? 'skip S&amp;S' : 'cancel S&amp;S') + ':</span> <span class="' + (t[1] === 'ok' ? 'ok-t' : t[1] === 'crit' ? 'hot-t' : '') + '" title="' + esc(x.message) + '">' + t[0] + '</span></div>'; }).join('') + '</div>' : '') + '</td>' +
    stockCell(d.stock, r.asin) + '<td class="r num">' + r.units + (r.lines.some(l => l.qtySrc === 'check' || l.qtySrc === 'estimate') ? '<br><button type="button" class="small ghost" data-qtyrows="' + r.asin + '" title="Some quantities on this item were read by an old HubAIO and don\'t add up: confirm them">⚠ Check qty</button>' : r.lines.some(l => l.qtySrc === 'total') ? '<div class="dim" style="font-size:11.5px" title="An old HubAIO read these as 1; the hub worked the units out from the order total">fixed from total</div>' : '') + '</td><td class="r num">' + (r.unit != null ? gbp2(r.unit) : '–') + '</td><td class="r num">' + (r.total != null ? gbp2(r.total) : '–') + '</td><td class="r num">' + (r.amazon != null ? gbp2(r.amazon) : '<span class="dim">–</span>') + '</td>' +
    '<td class="pv-act"><a class="btn small ghost" href="https://sas.selleramp.com/sas/lookup?search_term=' + r.asin + (r.unit != null ? '&sas_cost_price=' + r.unit.toFixed(2) : '') + '" target="_blank" rel="noopener">SAS ↗</a>' + (r.status === 'review' ? '<button type="button" class="small" data-sell="keep" data-asin="' + r.asin + '">Keep</button><button type="button" class="small danger-ghost" data-sell="cancel" data-asin="' + r.asin + '">Cancel…</button>'
      : '<span class="cal-p ' + (r.status === 'keep' ? 'ok' : 'crit') + '">' + (r.status === 'keep' ? 'Kept' : 'Cancel sent') + '</span> ' + (failedN(r) ? '<button type="button" class="small" data-slretry="' + r.asin + '" title="Queue the cancels that didn\'t work again">Retry ' + failedN(r) + ' failed</button> ' : '') + (r.status === 'keep' || r.actions.some(x => x.status === 'queued') ? '<button type="button" class="small ghost" data-sell="undo" data-asin="' + r.asin + '">Undo</button>' : '')) + '</td></tr>';
  return head +
    '<section class="figures" aria-label="Summary"><div class="figure lead"><span class="label">To decide</span><span class="big' + (rev.length ? ' hot' : '') + '">' + rev.length + '</span><span class="note">' + gbp2(rev.reduce((n, r) => n + (r.total || 0), 0)) + ' on order</span></div>' +
      '<div class="figure"><span class="label">Next change-by</span><span class="big" style="font-size:28px">' + (rev.some(r => r.next) ? fmtDay(rev.map(r => r.next).filter(Boolean).sort()[0]) : '–') + '</span><span class="note">S&amp;S last day to edit / order arrival</span></div>' +
      '<div class="figure"><span class="label">Cancels in progress</span><span class="big">' + rows.reduce((n, r) => n + r.actions.filter(x => x.status === 'queued' || x.status === 'working').length, 0) + '</span><span class="note">done by HubAIO in each profile</span></div></section>' +
    failBar + subsPanel() + '<section class="panel"><div class="panel-hd"><h2>Review</h2><span class="dim" style="font-size:12.5px">Amazon price from your scraper feed when it\'s live · check profit in SAS</span></div><div class="panel-bd">' + tabs +
      (list.length ? (() => { const can = list.filter(r => r.status === 'review'); const all = can.length && can.every(r => o.sel.has(r.asin));
        const accs = new Map(); for (const r of rev) for (const a of r.accounts) { const x = accs.get(a.id) || { name: a.name, n: 0 }; x.n++; accs.set(a.id, x); }
        const accSel = accs.size ? '<label class="sr" for="slAcct">Cancel everything for one account</label><select id="slAcct" style="max-width:280px"><option value="">Everything for one account…</option>' + [...accs.entries()].sort((p1, p2) => p1[1].name.localeCompare(p2[1].name)).map(([id, x]) => '<option value="' + esc(id) + '"' + (o.acct === id ? ' selected' : '') + '>' + esc(x.name) + ' (' + plural(x.n, 'item') + ')</option>').join('') + '</select>' : '';
        return '<div class="row sl-bulk" style="gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px">' + (can.length && !o.acct ? '<label class="check" style="margin:0"><input type="checkbox" data-slall' + (all ? ' checked' : '') + '> <span>Select all ' + can.length + '</span></label>' : '') + accSel +
          (o.acct ? '<span class="cal-p brass">Only on ' + esc((accs.get(o.acct) || {}).name || 'that account') + '</span>' : '') +
          (o.sel.size ? '<b style="margin-left:8px">' + o.sel.size + ' selected</b><button type="button" class="small danger-ghost" data-slbulk>Cancel ' + plural(o.sel.size, 'item') + (o.acct ? ' on this account' : '') + '…</button><button type="button" class="small ghost" data-slclear>Clear</button>' : '<span class="dim" style="font-size:12.5px">Tick items, or pick an account, to cancel several at once</span>') + '</div>'; })() +
        '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th class="sl-ck"></th><th>Item</th><th>Accounts</th>' + (d.stock ? '<th class="r" title="From your seller account (Amazon Seller API), refreshed daily">FBA stock</th>' : '') + '<th class="r">Units</th><th class="r">Unit cost</th><th class="r">Total</th><th class="r">Amazon now</th><th></th></tr></thead><tbody>' + list.map(tr).join('') + '</tbody></table></div>'
        : '<div class="empty" style="padding:22px 8px"><strong>' + (o.f === 'review' ? 'Nothing to decide' : 'Nothing here') + '</strong><span>' + (o.f === 'review' ? 'New orders and S&amp;S items appear here after each sync.' : '') + '</span></div>') + '</div></section>';
}
// ---------- Sub canceller: every live subscription per account (the whole list, read by HubAIO on each sync) ----------
const SUBSD = () => (UI.subsd ||= { data: null, at: 0, busy: false, open: {} });
async function subsLoad(force) { const o = SUBSD(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now(); try { o.data = (await api('GET', '/api/subs')).accounts; } catch (e) { o.data = o.data || []; } o.busy = false; if (UI.view === 'selling') render(); }
function subsPanel() {
  const o = SUBSD(); subsLoad(); const d = o.data;
  const hd = '<div class="panel-hd"><h2>All live subscriptions</h2><span class="dim" style="font-size:12.5px">Every subscription on each account, read in full by HubAIO on each sync. Cancel all of an account\'s, or pick some.</span></div>';
  if (!d) return '<section class="panel">' + hd + '<div class="panel-bd"><p class="dim">Loading…</p></div></section>';
  if (!d.length) return '<section class="panel">' + hd + '<div class="panel-bd"><p class="dim" style="margin:0">No lists yet. Each account\'s full list appears after it syncs with HubAIO 2.20.15 or later.</p></div></section>';
  const st = x => { const c = x.subs.reduce((m, y) => { const k = !y.action ? 'live' : ['done', 'requested'].includes(y.action) ? 'done' : ['queued', 'working'].includes(y.action) ? 'busy' : 'failed'; m[k]++; return m; }, { live: 0, done: 0, busy: 0, failed: 0 });
    return [c.busy ? '<span class="cal-p brass">' + c.busy + ' cancelling</span>' : '', c.failed ? '<span class="cal-p crit">' + c.failed + ' failed</span>' : '', c.done ? '<span class="cal-p ok">' + c.done + ' cancelled</span>' : ''].filter(Boolean).join(' '); };
  return '<section class="panel">' + hd + '<div class="panel-bd"><div class="tablewrap"><table class="pv-tbl pv-nofirst"><thead><tr><th>Account</th><th>Store</th><th class="r">To cancel</th><th>Progress</th><th class="dim">Read</th><th></th></tr></thead><tbody>' +
    d.map(x => '<tr><td><b>' + esc(x.name) + '</b></td><td><span class="otp-dom">.' + esc(DOMS[x.domain] ? DOMS[x.domain].tld : x.domain) + '</span></td><td class="r num">' + x.left + '</td><td>' + st(x) + '</td><td class="dim" style="font-size:12.5px">' + fmtAgo(x.seenAt) + '</td><td class="pv-act">' +
      (x.left ? '<button type="button" class="small danger-ghost" data-subsall="' + esc(x.accountId) + '|' + esc(x.domain) + '">Cancel all ' + x.left + '…</button>' : x.subs.some(y => ['queued', 'working'].includes(y.action)) ? '<span class="dim">in progress…</span>' : '<span class="ok-t">✓ none left</span>') + '</td></tr>').join('') + '</tbody></table></div></div></section>';
}
function subsDrawer(key) {
  const [acc, dom] = key.split('|'); const x = (SUBSD().data || []).find(y => y.accountId === acc && y.domain === dom); if (!x) return;
  const todo = x.subs.filter(y => !y.action || !['queued', 'working', 'done', 'requested'].includes(y.action));
  drawer('Cancel subscriptions · ' + x.name, '<p style="margin:0">HubAIO cancels each ticked subscription in <b>' + esc(x.name) + '</b>\'s profile on amazon.' + esc(DOMS[dom] ? DOMS[dom].tld : dom) + ', then checks it\'s gone. Untick any to keep.</p>' +
    '<label class="check" style="margin:12px 0 6px"><input type="checkbox" id="sbAll" checked> <span><b>All ' + todo.length + '</b></span></label>' +
    '<div class="sb-list">' + todo.map(y => '<label class="check sb-row"><input type="checkbox" data-sbsid="' + esc(y.sid) + '" checked> <span><b>' + esc(y.title || y.asin || 'Subscription') + '</b><span class="dim" style="display:block;font-size:12px">' + (y.asin ? '<span class="num">' + esc(y.asin) + '</span> · ' : '') + (y.qty ? y.qty + ' every ' + esc(y.every || '?') : '') + (y.next_day ? ' · next ' + fmtDay(y.next_day) : '') + (y.action ? ' · <span class="hot-t">last try ' + esc(y.action.replace('_', ' ')) + '</span>' : '') + '</span></span></label>').join('') + '</div><p class="err" id="sbErr"></p>',
    '<button type="button" data-close>Back</button><button type="button" class="primary danger" id="sbGo">Cancel ' + plural(todo.length, 'subscription') + '</button>');
  const count = () => { const n = document.querySelectorAll('[data-sbsid]:checked').length; $('sbGo').textContent = 'Cancel ' + plural(n, 'subscription'); $('sbGo').disabled = !n; };
  $('sbAll').onchange = () => { document.querySelectorAll('[data-sbsid]').forEach(c => c.checked = $('sbAll').checked); count(); };
  document.querySelectorAll('[data-sbsid]').forEach(c => c.onchange = count);
  $('sbGo').onclick = async () => { $('sbGo').disabled = true; const sids = [...document.querySelectorAll('[data-sbsid]:checked')].map(c => c.dataset.sbsid);
    try { const r = await api('POST', '/api/subs/cancel', { accountId: acc, domain: dom, sids }); closeDrawer(); toast(plural(r.queued, 'subscription') + ' queued to cancel on ' + x.name); SUBSD().at = 0; subsLoad(true); SELLS().at = 0; sellLoad(true); } catch (e) { $('sbErr').textContent = e.message; $('sbGo').disabled = false; } };
}
document.addEventListener('click', e => { const b = e.target.closest('[data-subsall]'); if (b) subsDrawer(b.dataset.subsall); });
async function sellBulk(snsMode) {
  const o = SELLS(); const asins = [...o.sel]; if (!asins.length) return;
  drawer('Cancel ' + plural(asins.length, 'item'), '<p class="dim">Working out what happens on each account…</p>', '<button type="button" data-close>Back</button>');
  const plans = []; for (const asin of asins) { try { plans.push({ asin, plan: (await api('POST', '/api/sell/plan', { asin, snsMode, accountId: o.acct || null })).plan }); } catch (e) { plans.push({ asin, plan: [], err: e.message }); } }
  const rowOf = a => o.data.rows.find(x => x.asin === a) || {}; const hasSns = plans.some(p => p.plan.some(x => x.kind !== 'cancel_items'));
  const what = p => p.kind === 'cancel_items' ? 'cancel ×' + p.qty + ' in order ' + esc(p.orderId) : p.kind === 'sns_skip' ? 'skip ' + (p.arrive ? fmtDay(p.arrive) + ' ' : '') + 'delivery (×' + p.qty + ')' : '<b>cancel subscription</b> (×' + p.qty + ')';
  const accts = new Set(plans.flatMap(p => p.plan.map(x => x.accountId))); const n = plans.reduce((t, p) => t + p.plan.length, 0);
  drawer('Cancel ' + plural(asins.length, 'item'), (o.acct ? '<p style="margin:0 0 8px"><span class="cal-p brass">Only on this account</span> Other accounts with these items aren\'t touched and stay in To decide.</p>' : '') + '<p style="margin:0">HubAIO will do exactly this in each account\'s profile, then check each one worked:</p>' +
    '<div class="tablewrap" style="margin-top:12px"><table style="min-width:0"><thead><tr><th>Item</th><th>What happens on Amazon</th></tr></thead><tbody>' + plans.map(p => '<tr><td><div class="pv-title" style="max-width:260px">' + esc(rowOf(p.asin).title || p.asin) + '</div><span class="num dim">' + p.asin + '</span></td><td style="font-size:12.5px">' + (p.err ? '<span class="hot-t">' + esc(p.err) + '</span>' : p.plan.map(x => esc(x.account) + ' · ' + what(x)).join('<br>')) + '</td></tr>').join('') + '</tbody></table></div>' +
    (hasSns ? '<label class="check" style="margin-top:12px"><input type="checkbox" id="slbSub"' + (snsMode === 'cancel' ? ' checked' : '') + '> <span><b>Cancel the subscriptions</b> instead of skipping this delivery<br><span class="dim">Applies to every item above. Skipping keeps the subscriptions for later deliveries.</span></span></label>' : '') +
    '<p class="hint">Orders already dispatched can\'t be cancelled; those come back as "Too late". Profiles that aren\'t open are opened by the Multilogin runner, or it happens next time you open them.</p><p class="err" id="slbErr"></p>',
    '<button type="button" data-close>Back</button><button type="button" class="primary danger" id="slbGo"' + (n ? '' : ' disabled') + '>Cancel ' + plural(plans.filter(p => p.plan.length).length, 'item') + ' on ' + plural(accts.size, 'account') + '</button>');
  if ($('slbSub')) $('slbSub').onchange = () => sellBulk($('slbSub').checked ? 'cancel' : 'skip');
  $('slbGo').onclick = async () => { $('slbGo').disabled = true; let ok = 0; const bad = [];
    for (const p of plans) { if (!p.plan.length) continue; try { await api('POST', '/api/sell/decide', { asin: p.asin, decision: 'cancel', snsMode, expect: p.plan.length, accountId: o.acct || null }); ok++; o.sel.delete(p.asin); } catch (e) { bad.push(p.asin + ': ' + e.message); } }
    if (bad.length) { $('slbErr').innerHTML = esc(ok + ' queued. Not queued: ') + bad.map(esc).join('<br>'); $('slbGo').disabled = false; } else { o.acct = ''; closeDrawer(); toast(plural(ok, 'item') + ' queued to cancel on ' + plural(accts.size, 'account')); }
    SELLS().at = 0; sellLoad(true); };
}
document.addEventListener('change', e => {
  if (e.target.id === 'slAcct') { const o = SELLS(); o.acct = e.target.value; o.sel = new Set(o.acct && o.data ? o.data.rows.filter(r => r.status === 'review' && r.accounts.some(a => a.id === o.acct)).map(r => r.asin) : []); return render(); }
  if (!e.target.matches || !e.target.matches('[data-slsel],[data-slall]')) return; const o = SELLS(); if (!o.sel) o.sel = new Set();
  if (e.target.matches('[data-slsel]')) { e.target.checked ? o.sel.add(e.target.dataset.slsel) : o.sel.delete(e.target.dataset.slsel); }
  else { const can = (o.data ? o.data.rows : []).filter(r => r.status === 'review'); if (e.target.checked) can.forEach(r => o.sel.add(r.asin)); else o.sel.clear(); }
  render();
});
document.addEventListener('click', async e => {
  const rt = e.target.closest('[data-slretry],[data-slretryacct]'); if (rt) { rt.disabled = true; try { const x = await api('POST', '/api/sell/retry', rt.dataset.slretryacct ? { accountId: rt.dataset.slretryacct } : rt.dataset.slretry ? { asin: rt.dataset.slretry } : {}); toast(x.queued ? plural(x.queued, 'cancel') + ' queued again on ' + plural(x.accounts, 'account') : 'Nothing to retry'); } catch (err) { toast(err.message); } SELLS().at = 0; SUBSD().at = 0; subsLoad(true); return sellLoad(true); }
  if (e.target.closest('[data-slbulk]')) return sellBulk('skip'); if (e.target.closest('[data-slclear]')) { SELLS().sel.clear(); SELLS().acct = ''; render(); } });
async function sellCancel(asin, snsMode) {
  const r = SELLS().data.rows.find(x => x.asin === asin); let plan;
  try { plan = (await api('POST', '/api/sell/plan', { asin, snsMode })).plan; } catch (e) { return toast(e.message); }
  const hasSns = plan.some(p => p.kind !== 'cancel_items');
  const what = p => p.kind === 'cancel_items' ? 'Cancel ×' + p.qty + ' in order <span class="num">' + esc(p.orderId) + '</span>' : p.kind === 'sns_skip' ? 'Skip it in the ' + (p.arrive ? fmtDay(p.arrive) + ' ' : '') + 'S&amp;S delivery (×' + p.qty + ')' : '<b>Cancel the subscription</b> (×' + p.qty + ' every delivery)';
  drawer('Cancel on every account', '<p style="margin:0">Cancel <b>' + esc((r && r.title) || asin) + '</b> (<span class="num">' + asin + '</span>). HubAIO will do exactly this in each account\'s profile:</p>' +
    '<div class="tablewrap" style="margin-top:12px"><table style="min-width:0"><thead><tr><th>Account</th><th>What happens on Amazon</th></tr></thead><tbody>' + plan.map(p => '<tr><td>' + esc(p.account) + ' <span class="dim">.' + esc(DOMS[p.domain] ? DOMS[p.domain].tld : p.domain) + '</span></td><td>' + what(p) + '</td></tr>').join('') + '</tbody></table></div>' +
    (hasSns ? '<label class="check" style="margin-top:12px"><input type="checkbox" id="slSub"' + (snsMode === 'cancel' ? ' checked' : '') + '> <span><b>Cancel the subscriptions</b> instead of skipping this delivery<br><span class="dim">Skipping keeps the subscription for later deliveries.</span></span></label>' : '') +
    '<p class="hint">Orders already dispatched can\'t be cancelled; those come back as "Too late". Profiles that aren\'t open are opened by the Multilogin runner, or it happens next time you open them. You get a Discord summary when every account is done.</p><p class="err" id="slErr"></p>',
    '<button type="button" data-close>Back</button><button type="button" class="primary danger" id="slGo">Cancel on ' + plural(new Set(plan.map(p => p.accountId)).size, 'account') + '</button>');
  if ($('slSub')) $('slSub').onchange = () => sellCancel(asin, $('slSub').checked ? 'cancel' : 'skip');
  $('slGo').onclick = async () => { $('slGo').disabled = true; try { const x = await api('POST', '/api/sell/decide', { asin, decision: 'cancel', snsMode, expect: plan.length }); closeDrawer(); toast(plural(x.queued, 'cancel') + ' queued on ' + plural(x.accounts, 'account')); SELLS().at = 0; sellLoad(true); } catch (e) { $('slErr').textContent = e.message; $('slGo').disabled = false; } };
}
document.addEventListener('click', async e => {
  const f = e.target.closest('[data-sellf]'); if (f) { SELLS().f = f.dataset.sellf; return render(); }
  const t = e.target.closest('[data-sell]'); if (!t) return; const asin = t.dataset.asin;
  try {
    if (t.dataset.sell === 'cancel') return sellCancel(asin, 'skip');
    if (t.dataset.sell === 'keep') { const x = await api('POST', '/api/sell/decide', { asin, decision: 'keep' }); toast('Kept' + (x.cog ? ' · ' + plural(x.cog, 'SKU') + ' added to STK COG' : '')); }
    if (t.dataset.sell === 'undo') { const x = await api('POST', '/api/sell/undo', { asin }); toast(x.removed ? plural(x.removed, 'cancel') + ' withdrawn' : 'Back to To decide'); }
    SELLS().at = 0; sellLoad(true);
  } catch (err) { toast(err.message); }
});

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-codes-switch]'); if (!t) return;
  const off = !S.settings.codesOff;
  try { await api('PUT', '/api/settings', { codesOff: off }); S.settings.codesOff = off; toast(off ? 'Delivery codes off: no code checks will run' : 'Delivery codes on'); render(); } catch (err) { toast(err.message); }
});

// ---------- Invoices: sort Amazon's "Request your data" download (done in this browser; the zip isn't uploaded) ----------
const ISORT = () => (UI.isort ||= { stage: 'idle', hist: null, histAt: 0 });
async function isortHist(force) { const o = ISORT(); if (!force && Date.now() - o.histAt < 20000) return; o.histAt = Date.now(); try { o.hist = await api('GET', '/api/invoices/sorter'); } catch (e) { o.hist = o.hist || { accounts: [], cfg: {} }; } if (UI.view === 'invoices') render(); }
const loadJs = src => new Promise((ok, bad) => { if (document.querySelector('script[data-lib="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.dataset.lib = src; s.onload = ok; s.onerror = () => bad(new Error('Couldn\'t load ' + src)); document.head.appendChild(s); });
const yymmdd = iso => iso ? iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10) : '000000';
const monthName = ym => new Date(ym + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
function csvRows(text) { // small CSV reader (quoted fields, commas and newlines inside quotes)
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += ch; }
  if (f || row.length) { row.push(f); rows.push(row); } return rows;
}
const isProg = (t, n, of) => { const el = $('isProg'); if (el) el.innerHTML = '<div class="dim" style="margin-bottom:6px">' + t + '</div>' + (of ? '<div class="is-bar"><span style="width:' + Math.round(n / of * 100) + '%"></span></div><div class="dim num" style="font-size:12px;margin-top:4px">' + n.toLocaleString() + ' of ' + of.toLocaleString() + '</div>' : ''); };
async function isortRead(file) {
  const o = ISORT(); o.stage = 'reading'; o.err = ''; o.fileName = file.name; render(); await new Promise(r => setTimeout(r, 50));
  try {
    isProg('Loading the PDF reader…');
    await loadJs('/lib/fflate.min.js'); await loadJs('/lib/pdf.min.js'); await loadJs('/lib/invparse.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.min.js';
    isProg('Opening ' + esc(file.name) + ' (' + Math.round(file.size / 1048576) + ' MB)…'); await new Promise(r => setTimeout(r, 30));
    const zip = fflate.unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: f => /\.pdf$/i.test(f.name) || /Order History\.csv$/i.test(f.name) });
    const names = Object.keys(zip); const pdfs = names.filter(n => /\.pdf$/i.test(n));
    if (!pdfs.length) throw new Error('No invoice PDFs in this zip. On Amazon\'s Request your data page, choose "Your Orders", then drop the zip Amazon sends you here.');
    const od = {}; const csvName = names.find(n => /Order History\.csv$/i.test(n));
    if (csvName) { const rows = csvRows(new TextDecoder().decode(zip[csvName]).replace(/^﻿/, '')); const h = rows[0] || []; const iO = h.indexOf('Order ID'), iD = h.indexOf('Order Date'); if (iO >= 0 && iD >= 0) for (const r of rows.slice(1)) if (r[iO] && !od[r[iO]]) od[r[iO]] = String(r[iD] || '').slice(0, 10); }
    const byNum = new Map(); let read = 0, failed = 0; const worker = new pdfjsLib.PDFWorker(); // one reader for every file (a new one per file is very slow)
    for (const n of pdfs) {
      try {
        const doc = await pdfjsLib.getDocument({ data: zip[n].slice(), worker, isEvalSupported: false, disableFontFace: true, verbosity: 0 }).promise; const pages = [];
        for (let p = 1; p <= doc.numPages; p++) { const tc = await (await doc.getPage(p)).getTextContent(); pages.push(tc.items.map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5] }))); }
        doc.destroy();
        const v = INVPARSE.parseInvoice(pages); const key = v.number || ('?' + n);
        if (!byNum.has(key)) { v.orderDate = v.orderDate || od[v.orderId] || v.date || v.anyDate || null; v.bytes = zip[n]; byNum.set(key, v); }
      } catch (e) { failed++; }
      read++; if (read % 10 === 0 || read === pdfs.length) isProg('Reading invoices…', read, pdfs.length);
    }
    worker.destroy();
    o.list = [...byNum.values()]; o.found = pdfs.length; o.dupes = pdfs.length - failed - o.list.length; o.failed = failed;
    o.months = [...new Set(o.list.map(v => (v.orderDate || '').slice(0, 7)).filter(Boolean))].sort().reverse();
    isProg('Matching it to an account…');
    const m = await api('POST', '/api/invoices/match', { orderIds: [...new Set(o.list.map(v => v.orderId).filter(Boolean))] });
    o.accounts = m.accounts; o.accountId = m.accounts[0] && m.accounts[0].matches ? m.accounts[0].id : ''; o.matched = !!o.accountId;
    o.known = o.accountId ? new Set((await api('GET', '/api/invoices/known?account=' + encodeURIComponent(o.accountId))).numbers) : new Set();
    o.which = o.known.size ? 'new' : 'all'; o.stage = 'ready';
  } catch (e) { o.stage = 'idle'; o.err = e.message; }
  render();
}
function isortPick(o) { // the invoices the current choice covers
  return o.list.filter(v => o.which === 'all' ? true : o.which === 'new' ? !o.known.has(v.number) : (v.orderDate || '').startsWith(o.which));
}
function isortGroups(list) { // one file per ASIN (or ASIN set) per order date: all of that day's invoices joined, named ASIN-YYMMDD-units
  const g = new Map();
  for (const v of list) {
    const as = [...new Set(v.items.map(i => i.asin))]; const ak = as.length ? as.slice(0, 3).join('+') + (as.length > 3 ? '+' + (as.length - 3) + 'more' : '') : (v.orderId || v.number);
    const k = v.kind + '|' + ak + '|' + (v.orderDate || ''); if (!g.has(k)) g.set(k, { kind: v.kind, ak, orderDate: v.orderDate, list: [] }); g.get(k).list.push(v);
  }
  return [...g.values()].map(x => { x.list.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.number).localeCompare(String(b.number))); x.units = x.list.reduce((n, v) => n + (v.units || 0), 0); x.name = (x.kind === 'credit' ? 'CREDIT-' : '') + x.ak + '-' + yymmdd(x.orderDate) + '-' + x.units; return x; });
}
async function isortBuild() {
  const o = ISORT(); const acct = o.accounts.find(a => a.id === o.accountId); if (!acct) { o.err = 'Choose which account this download is for'; return render(); }
  const pick = isortPick(o); if (!pick.length) { o.err = 'Nothing to sort for that choice'; return render(); }
  o.stage = 'building'; o.err = ''; render(); await new Promise(r => setTimeout(r, 50));
  try {
    await loadJs('/lib/pdf-lib.min.js');
    const groups = isortGroups(pick); const rangeLbl = o.which === 'all' ? 'all' : o.which === 'new' ? 'new to ' + new Date().toISOString().slice(0, 10) : o.which;
    const root = (acct.label || 'Account').replace(/[\\/:*?"<>|]/g, '') + ' invoices ' + rangeLbl; const files = {}; const idx = [['File', 'Type', 'Invoice / credit note #', 'Original invoice #', 'Order #', 'Order date', 'Invoice date', 'ASINs', 'Units', 'Total £', 'Sold by']]; const rec = [];
    let i = 0;
    for (const gp of groups) {
      const out = await PDFLib.PDFDocument.create();
      for (const v of gp.list) { try { const src = await PDFLib.PDFDocument.load(v.bytes, { ignoreEncryption: true }); (await out.copyPages(src, src.getPageIndices())).forEach(pg => out.addPage(pg)); } catch (e) {} }
      out.setTitle(gp.name); out.setProducer('Accounts Hub');
      const path = root + '/' + (gp.orderDate ? gp.orderDate.slice(0, 7) : 'no date') + '/' + gp.name + '.pdf';
      files[path] = await out.save();
      for (const v of gp.list) { idx.push([path.slice(root.length + 1), v.kind === 'credit' ? 'Credit note' : 'Invoice', v.number, v.original || '', v.orderId || '', v.orderDate || '', v.date || '', [...new Set(v.items.map(x => x.asin))].join(' '), v.units, v.total ?? '', v.seller]); rec.push({ number: v.number, kind: v.kind, orderId: v.orderId, orderDate: v.orderDate, file: gp.name }); }
      i++; if (i % 5 === 0 || i === groups.length) isProg('Joining invoices into files…', i, groups.length);
    }
    files[root + '/index.csv'] = new TextEncoder().encode('﻿' + idx.map(r => r.map(c => /[",\n]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : String(c)).join(',')).join('\r\n'));
    isProg('Making the zip…'); await new Promise(r => setTimeout(r, 30));
    const blob = new Blob([fflate.zipSync(files, { level: 0 })], { type: 'application/zip' });
    if (o.url) URL.revokeObjectURL(o.url); o.url = URL.createObjectURL(blob); o.outName = root + '.zip'; o.outFiles = groups.length; o.outInv = pick.length; o.outMb = Math.round(blob.size / 1048576 * 10) / 10;
    await api('POST', '/api/invoices/record', { accountId: acct.id, invoices: rec, found: o.found, dupes: o.dupes, included: pick.length, files: groups.length, range: rangeLbl });
    rec.forEach(r => o.known.add(r.number)); o.stage = 'done'; ISORT().histAt = 0; isortHist(true);
    setTimeout(() => { const a = $('isDl'); if (a) a.click(); }, 300);
  } catch (e) { o.stage = 'ready'; o.err = 'Couldn\'t make the zip: ' + e.message; }
  render();
}
function isortPanel() {
  const o = ISORT();
  if (o.stage === 'reading' || o.stage === 'building') return '<div id="isProg" class="is-prog"><div class="dim">Working…</div></div><p class="hint">Keep this tab open. Everything happens in your browser; the download isn\'t uploaded anywhere.</p>';
  if (o.stage === 'ready' || o.stage === 'done') {
    const pick = isortPick(o); const g = isortGroups(pick); const inv = pick.filter(v => v.kind === 'invoice').length;
    const opts = [['new', 'New since my last sort (' + o.list.filter(v => !o.known.has(v.number)).length + ')'], ['all', 'Everything in this download (' + o.list.length + ')'], ...o.months.map(mn => [mn, monthName(mn) + ' (' + o.list.filter(v => (v.orderDate || '').startsWith(mn)).length + ')'])];
    return '<div class="is-sum"><div><b>' + esc(o.fileName) + '</b><div class="dim">' + o.found.toLocaleString() + ' PDFs · <b>' + o.list.length.toLocaleString() + '</b> unique invoices and credit notes · ' + o.dupes.toLocaleString() + ' duplicate copies removed' + (o.failed ? ' · <span class="hot-t">' + o.failed + ' couldn\'t be read</span>' : '') + '</div></div><button type="button" class="small ghost" data-isort="reset">Use a different file</button></div>' +
      '<div class="grid2"><div class="field"><label for="isAcct">Account</label><select id="isAcct">' + (o.matched ? '' : '<option value="">Choose the account…</option>') + o.accounts.map(a => '<option value="' + esc(a.id) + '"' + (a.id === o.accountId ? ' selected' : '') + '>' + esc(a.email || a.label) + (a.matches ? ' · ' + a.matches + ' matching orders' : '') + '</option>').join('') + '</select><span class="hint">' + (o.matched ? 'Picked from the order numbers in the download.' : 'None of these orders are in the hub yet, so choose it yourself.') + '</span></div>' +
      '<div class="field"><label for="isWhich">Which invoices</label><select id="isWhich">' + opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (o.which === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></div></div>' +
      '<p style="margin:4px 0 12px"><b>' + pick.length + '</b> to sort (' + inv + ' invoices, ' + (pick.length - inv) + ' credit notes) → <b>' + g.length + '</b> files named <span class="num">ASIN-YYMMDD-units</span>, every invoice for the same ASIN on the same order date joined into one PDF, in a folder per month.</p>' +
      (g.length ? '<div class="dim num" style="font-size:12.5px;margin-bottom:12px">e.g. ' + g.slice(0, 3).map(x => esc(x.name) + '.pdf').join(' · ') + '</div>' : '') +
      '<div class="row">' + (o.stage === 'done' ? '<a class="btn primary" id="isDl" href="' + o.url + '" download="' + esc(o.outName) + '">⬇ Download ' + esc(o.outName) + ' (' + o.outMb + ' MB)</a><button type="button" data-isort="build">Make it again</button>' : '<button type="button" class="primary" data-isort="build"' + (pick.length ? '' : ' disabled') + '>Make sorted zip</button>') + '</div>' +
      (o.stage === 'done' ? '<p class="hint">' + o.outInv + ' invoices in ' + o.outFiles + ' files, plus <b>index.csv</b> listing every invoice number. They\'re marked as sorted, so next month "New since my last sort" skips them.</p>' : '');
  }
  return '<label class="is-drop" id="isDrop"><input type="file" id="isFile" accept=".zip,application/zip" hidden><b>Drop Amazon\'s data download here</b><span class="dim">or click to choose the zip (e.g. Your_Orders.zip)</span></label>' + (o.err ? '<p class="err">' + esc(o.err) + '</p>' : '');
}
const INVC = { cov: null, at: 0, busy: false, q: '', res: null, t: null, err: '' };
async function invcLoad(force) { if (INVC.busy || (!force && Date.now() - INVC.at < 30000)) return; INVC.busy = true; INVC.at = Date.now(); try { INVC.cov = await api('GET', '/api/invoices/coverage'); } catch (e) { INVC.err = e.message; } INVC.busy = false; if (UI.view === 'invoices') render(); }
async function invcSearch() { const q = INVC.q.trim(); if (q.length < 2) { INVC.res = null; render(); return; } try { const r = await api('GET', '/api/invoices/search?q=' + encodeURIComponent(q)); if (INVC.q.trim() === q) { INVC.res = r; render(); const el = document.getElementById('invcQ'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } } catch (e) { toast(e.message); } }
function invcPanel() {
  invcLoad(); const v = INVC.cov; if (!v) return '<section class="panel" style="margin-bottom:16px"><div class="panel-bd dim">' + (INVC.err ? esc(INVC.err) : 'Checking every account…') + '</div></section>';
  const T = v.totals; const ok = T.missing === 0;
  const cov = '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>Every order, every account</h2><span class="' + (T.behind ? 'warn-t' : 'dim') + '" style="font-size:12.5px">' + (v.auto ? 'HubAIO collects each invoice on that account\'s syncs, newest first' : 'Automatic collection is off') + ' · orders from ' + fmtDay(v.from) + '</span></div><div class="panel-bd">' +
    '<p style="margin:0 0 10px"><b>' + T.got + '</b> of <b>' + T.orders + '</b> orders have their invoice in the hub' + (T.none ? ' · ' + T.none + ' Amazon has no invoice for' : '') + ' · ' + (ok ? '<span class="ok-t">nothing missing</span>' : '<b class="' + (T.behind ? 'warn-t' : '') + '">' + T.missing + ' still to collect</b>' + (T.behind ? ' (' + T.behind + ' over ' + v.lateDays + ' days old)' : '')) + ' · ' + v.stored.n + ' PDFs stored (' + (Math.round(v.stored.b / 1048576 * 10) / 10) + ' MB)</p>' +
    '<div class="tablewrap"><table class="pv-tbl" style="min-width:640px"><thead><tr><th>Account</th><th class="r">Orders</th><th class="r">Invoices</th><th class="r">To collect</th><th>Oldest missing</th><th class="r">Covered</th></tr></thead><tbody>' +
    v.accounts.map(a => '<tr><td><b>' + esc(a.email || a.label) + '</b></td><td class="r num">' + a.orders + '</td><td class="r num">' + a.got + (a.none ? ' <span class="dim">+' + a.none + ' none</span>' : '') + '</td><td class="r num' + (a.behind ? ' warn-t' : '') + '">' + a.missing + (a.behind ? ' <span style="font-size:12px">(' + a.behind + ' late)</span>' : '') + '</td><td>' + (a.oldestMissing ? fmtDay(a.oldestMissing) : '–') + '</td><td class="r num">' + a.pct + '%</td></tr>').join('') + '</tbody></table></div></div></section>';
  const R = INVC.res; const g = x => x == null ? '–' : gbp2(x);
  const rows = !R ? '' : !R.rows.length ? '<p class="dim">No purchases match “' + esc(R.q) + '”.</p>' : '<p class="dim" style="font-size:12.5px;margin:0 0 8px">' + R.rows.length + ' line' + (R.rows.length === 1 ? '' : 's') + ' · ' + R.totals.qty + ' units · ' + gbp2(R.totals.total) + ' (cancelled orders not counted)</p><div class="tablewrap"><table class="pv-tbl" style="min-width:860px"><thead><tr><th>Date</th><th>Account</th><th>Item</th><th class="r">Qty</th><th class="r">Total</th><th>Order</th><th>Invoice</th></tr></thead><tbody>' +
    R.rows.map(r => '<tr' + (r.cancelled ? ' class="dim"' : '') + '><td style="white-space:nowrap">' + (r.date ? fmtDay(r.date) : '–') + '</td><td>' + esc(r.email || r.account) + '</td><td><div class="pv-title">' + esc((r.title || '').slice(0, 90)) + '</div><span class="num dim">' + esc(r.asin) + '</span>' + (r.asin ? copyIco(r.asin) : '') + '</td><td class="r num">' + r.qty + (r.qtyCheck ? ' <span class="hot-t" title="Quantity needs checking">⚠</span>' : '') + '</td><td class="r num"><b>' + g(r.total) + '</b>' + (r.qty > 1 && r.unit != null ? '<div class="dim" style="font-size:12px">' + g(r.unit) + ' each</div>' : '') + '</td><td class="num" style="font-size:12.5px">' + esc(r.orderId) + (r.cancelled ? '<div class="dim">cancelled</div>' : r.returned ? '<div class="dim">returned</div>' : '') + '</td><td>' +
      (r.files.length ? r.files.map((id, i) => '<a class="btn small" href="/api/invoices/pdf?id=' + id + '" target="_blank" rel="noopener">PDF' + (r.files.length > 1 ? ' ' + (i + 1) : '') + '</a>').join(' ') : r.invoice === 'none' ? '<span class="dim">Amazon has none</span>' : r.cancelled ? '<span class="dim">–</span>' : '<span class="warn-t">Not collected yet</span>') + '</td></tr>').join('') + '</tbody></table></div>';
  const search = '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>Find an invoice</h2></div><div class="panel-bd"><input id="invcQ" type="search" placeholder="ASIN, title words or order number" value="' + esc(INVC.q) + '" style="width:100%;max-width:520px;margin-bottom:12px" autocomplete="off">' + rows + '</div></section>';
  return search + cov;
}
document.addEventListener('input', e => { if (e.target.id !== 'invcQ') return; INVC.q = e.target.value; clearTimeout(INVC.t); INVC.t = setTimeout(invcSearch, 350); });
function viewInvoices() {
  const o = ISORT(); isortHist(); const h = o.hist;
  const head = '<div class="page-head"><div><h1 class="page-title">Amazon invoices</h1><p class="dim" style="margin:6px 0 0;max-width:780px">Once a month, request each account\'s data from Amazon (Your Orders). When the download arrives, drop it here: duplicates are removed and every invoice is sorted into <b>ASIN-YYMMDD-units</b> files, one folder per account and month. The zip is read in this browser and never uploaded.</p></div><div class="row"><a class="btn" href="https://www.amazon.co.uk/hz/privacy-central/data-requests/preview.html" target="_blank" rel="noopener">Request your data on Amazon ↗</a><button type="button" data-inv="settings">Invoice settings</button></div></div>';
  const tool = '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>Sort a download</h2>' + (o.err && o.stage !== 'idle' ? '<span class="hot-t">' + esc(o.err) + '</span>' : '') + '</div><div class="panel-bd">' + isortPanel() + '</div></section>';
  const hist = !h ? '<p class="dim">Loading…</p>' : '<section class="panel"><div class="panel-hd"><h2>By account</h2><span class="dim" style="font-size:12.5px">' + (h.cfg && h.cfg.remind ? 'Discord reminds you on the last day of each month' : 'Month-end reminder is off') + '</span></div><div class="panel-bd"><div class="tablewrap"><table class="pv-tbl" style="min-width:560px"><thead><tr><th>Account</th><th>Last sorted</th><th class="r">Invoices sorted</th><th>Up to order date</th></tr></thead><tbody>' +
    h.accounts.map(a => '<tr><td><b>' + esc(a.label) + '</b>' + (a.email ? '<div class="dim">' + esc(a.email) + '</div>' : '') + '</td><td>' + (a.lastAt ? fmtAgo(a.lastAt) + '<div class="dim" style="font-size:12px">' + a.lastIncluded + ' new · ' + esc(a.lastRange) + '</div>' : '<span class="dim">not yet</span>') + '</td><td class="r num">' + a.total + '</td><td>' + (a.upto ? fmtDay(a.upto) : '–') + '</td></tr>').join('') + '</tbody></table></div></div></section>';
  return '<div class="page-head"><div><h1 class="page-title">Amazon invoices</h1><p class="dim" style="margin:6px 0 0;max-width:780px">Every order\'s VAT invoice is collected by HubAIO and stored on your hub (the VPS), one PDF per order, plus one joined PDF per account every 14 days. Search any item below.</p></div></div>' + invcPanel() + '<details style="margin-top:6px"><summary class="dim" style="cursor:pointer">Amazon data download (the old monthly way)</summary><div style="margin-top:12px">' + head + tool + hist + '</div></details>';
}
document.addEventListener('change', e => {
  const t = e.target; const o = ISORT();
  if (t.id === 'isFile' && t.files && t.files[0]) return isortRead(t.files[0]);
  if (t.id === 'isWhich') { o.which = t.value; return render(); }
  if (t.id === 'isAcct') { o.accountId = t.value; o.which = 'all'; (o.accountId ? api('GET', '/api/invoices/known?account=' + encodeURIComponent(o.accountId)) : Promise.resolve({ numbers: [] })).then(r => { o.known = new Set(r.numbers); if (o.known.size) o.which = 'new'; render(); }); }
});
document.addEventListener('click', e => { const t = e.target.closest('[data-isort]'); if (!t) return; const o = ISORT(); if (t.dataset.isort === 'build') isortBuild(); if (t.dataset.isort === 'reset') { o.stage = 'idle'; o.list = null; o.err = ''; render(); } });
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('#isDrop')) { e.preventDefault(); e.target.closest('#isDrop').classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('#isDrop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('#isDrop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) isortRead(f); });

// ---------- S&S tools for one ASIN: seller choice on every account, and orders to revise payment on ----------
const SNST = () => (UI.snst ||= { asin: '', data: null, opt: 'only', sel: {}, busy: false, err: '' });
const tldOf = d => (DOMS[d] || DOMS.uk).tld;
async function snsLookup(asin) {
  const o = SNST(); o.asin = String(asin || '').trim().toUpperCase(); o.err = '';
  if (!/^[A-Z0-9]{10}$/.test(o.asin)) { o.err = 'Enter a 10-character ASIN'; o.data = null; return render(); }
  o.busy = true; render();
  try { o.data = await api('GET', '/api/sns-tools?asin=' + encodeURIComponent(o.asin)); }
  catch (e) { o.err = e.message; }
  o.busy = false; render();
}
function snsToolsPanel() {
  const o = SNST(); const d = o.data;
  let body = '<div class="row" style="gap:8px;flex-wrap:wrap"><input id="snsAsin" placeholder="ASIN, e.g. B0CLVNPQ6X" value="' + esc(o.asin) + '" style="max-width:240px" class="num"><button type="button" class="primary" data-snst="look">' + (o.busy ? 'Looking…' : 'Look up') + '</button>' + (o.err ? '<span class="err" style="margin:0">' + esc(o.err) + '</span>' : '') + '</div>';
  if (d && d.asin) {
    const rev = '<div class="sns-tool"><p class="dim" style="margin:0 0 10px">Open orders with this ASIN on every account, payment problems first. <b>Open</b> loads Amazon\'s revise-payment page in its own tab, in a separate window in that account\'s profile; you choose the card and confirm.</p>' +
      (d.orders.length ? '<div class="tablewrap"><table class="pv-tbl" style="min-width:0"><tbody>' + d.orders.map(r => { const a = S.accounts.get(r.accountId); return '<tr><td>' + esc(a ? who(a) : r.accountId) + ' <span class="dim">.' + esc(tldOf(r.domain)) + '</span><div class="num dim" style="font-size:12px">' + esc(r.orderId) + ' · ' + fmtDay(r.date) + ' · ×' + r.qty + (r.sns ? ' · S&amp;S' : '') + '</div>' + (r.payIssue ? '<div class="hot-t" style="font-size:12px">' + esc(r.payIssue) + '</div>' : '') + '</td><td class="r"><a class="btn small' + (r.payIssue ? ' primary' : '') + '" data-acct="' + esc(r.accountId) + '" href="https://www.amazon.' + esc(tldOf(r.domain)) + '/cpe/revisepayments?orderId=' + encodeURIComponent(r.orderId) + '" target="_blank" rel="noopener">Open ↗</a></td></tr>'; }).join('') + '</tbody></table></div>' +
        '<div class="row" style="margin-top:10px"><button type="button" data-snst="openall">Open all ' + d.orders.length + '</button>' + (d.orders.some(r => r.payIssue) ? '<button type="button" data-snst="openbad">Open the ' + d.orders.filter(r => r.payIssue).length + ' with problems</button>' : '') + '</div>'
        : '<p class="dim" style="margin:0">No open orders with this ASIN in the last 60 days.</p>') + '</div>';
    body += '<div style="margin-top:16px">' + rev + '</div>';
  }
  return '<section class="panel" style="margin-bottom:16px"><div class="panel-hd"><h2>Revise payment for one ASIN</h2><span class="dim" style="font-size:12.5px">Each order opens in its own tab, in a separate window</span></div><div class="panel-bd">' + body + '</div></section>';
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-snst]'); if (!t) return; const o = SNST(); const k = t.dataset.snst;
  if (k === 'look') return snsLookup(($('snsAsin') || {}).value);
  if (k === 'openall' || k === 'openbad') {
    const list = o.data.orders.filter(r => k === 'openall' || r.payIssue); let n = 0;
    for (const r of list) { try { await api('POST', '/api/open-in-profile', { accountId: r.accountId, url: 'https://www.amazon.' + tldOf(r.domain) + '/cpe/revisepayments?orderId=' + encodeURIComponent(r.orderId) }); n++; } catch (err) {} }
    toast('Opening ' + plural(n, 'order') + ' in each account\'s profile (one a minute per profile)');
  }
});
document.addEventListener('keydown', e => { if (e.target && e.target.id === 'snsAsin' && e.key === 'Enter') snsLookup(e.target.value); });

// ---------- Mail: Emails, Orders placed, Invoices, Out for delivery (from your own mailboxes) ----------
const MAILD = () => (UI.maild ||= { data: null, at: 0, busy: false, err: '', kind: '', st: 'all', q: '', days: 60, invMonth: '', open: {} });
async function mailLoad(force) { const o = MAILD(); if (o.busy || (!force && Date.now() - o.at < 30000)) return; o.busy = true; o.at = Date.now();
  try { o.data = await api('GET', '/api/mail/overview?days=' + o.days + (o.kind ? '&kind=' + o.kind : '')); o.err = ''; S.mail = { ...(S.mail || {}), out: o.data.deliveries.out.length, followUp: o.data.followUp.length, failing: o.data.mailboxes.filter(m => m.enabled && m.error).length }; } catch (e) { o.err = e.message; }
  o.busy = false; if (['emails', 'morders', 'minv', 'mout'].includes(UI.view)) render(); }
const M_ST = { collect: ['Ready to collect', 'ok'], return: ['Return received', 'brass'], order: ['Placed', 'brass'], dispatched: ['Dispatched', 'brass'], out: ['Out for delivery', 'crit'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'crit'], refund: ['Refunded', 'ok'], invoice: ['Invoice', 'brass'], reply: ['Shop replied', 'ok'] };
const mChip = st => { const x = M_ST[st] || [st || '–', 'brass']; return '<span class="cal-p ' + x[1] + '">' + x[0] + '</span>'; };
const dShort = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }) : '';
const chaseTag = (id, c) => { if (!c) return ''; const b = (lbl, cls) => ' <button type="button" class="small ' + (cls || 'ghost') + '" data-chase="' + id + '">' + lbl + '</button>';
  if (c.state === 'wait') return '<div class="ch-tag dim">Chase from ' + dShort(c.due) + b('Chase', 'ghost') + '</div>';
  if (c.state === 'due') return '<div class="ch-tag"><span class="cal-p crit">Chase now</span>' + b('Chase', 'primary') + '</div>';
  if (c.state === 'chased') return '<div class="ch-tag"><span class="cal-p brass">Chased ' + dShort(c.at) + (c.n > 1 ? ' (×' + c.n + ')' : '') + '</span> <span class="dim">follow up ' + dShort(c.next) + '</span>' + b('Chase again') + '</div>';
  if (c.state === 'replied') return '<div class="ch-tag"><span class="cal-p ok">Shop replied ' + dShort(c.at) + '</span> <button type="button" class="linkish" data-msrcbtn="' + id + '">Read it</button>' + b('Chase again') + '</div>';
  return '<div class="ch-tag"><span class="cal-p crit">' + (c.replied ? 'Replied ' + dShort(c.replied) + ', still no refund' : 'No reply since ' + dShort(c.since)) + '</span>' + b('Chase again', 'primary') + '</div>'; };
const mWho = o => '<div>' + esc(o.to || '') + '</div>' + (o.mailbox ? '<div class="dim" style="font-size:12px">' + esc(o.mailbox) + '</div>' : '');
const mHead = (title, sub, extra) => '<div class="page-head"><div><h1 class="page-title">' + title + '</h1><p class="page-sub">' + sub + '</p></div><div class="row">' + (extra || '') + '<button type="button" class="small" data-mailrefresh>Refresh</button></div></div>';
function mailGate() { // nothing to show until a mailbox is added
  const d = MAILD().data; if (!d) return '<p class="dim">' + (MAILD().err ? esc(MAILD().err) : 'Loading…') + '</p>';
  if (!d.mailboxes.length) return '<section class="panel"><div class="panel-bd"><p style="margin-top:0"><b>No mailboxes yet.</b> Add your inboxes on the Emails page: the hub then reads order, dispatch and delivery emails from them every 5 minutes.</p><button type="button" class="primary" data-view="emails">Go to Emails</button></div></section>';
  return null;
}
// personal purchases: a whole mailbox, everything sent to one address, or one order. Left out of the Business overview only.
function isPersonal(x, d) {
  if (x.personal === true) return true; if (x.personal === false) return false; d = d || MAILD().data || {};
  return (d.mailboxes || []).some(m => m.personal && m.id === x.mailboxId) || (d.filters || []).some(f => f.kind === 'personal' && f.value === String(x.to || '').toLowerCase());
}
function viewEmails() {
  const o = MAILD(); mailLoad(); const d = o.data;
  const head = mHead('Mailboxes', 'Your mailboxes, and order emails that need a look. The hub reads new mail every 5 minutes, read-only, and only keeps order-related emails: newsletters are never downloaded.', '<button type="button" class="primary small" data-mbadd>Add mailbox</button>');
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const mbs = '<section class="panel"><div class="panel-hd"><h2>Mailboxes</h2><span class="dim" style="font-size:12.5px">' + plural(d.mailboxes.length, 'mailbox') + ' · app passwords are stored encrypted and never shown again</span></div><div class="panel-bd">' +
    (d.mailboxes.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Label</th><th>Email</th><th>Status</th><th class="r">Order emails</th><th></th></tr></thead><tbody>' + d.mailboxes.map(m => '<tr><td><b>' + esc(m.label) + '</b>' + (m.personal ? ' <span class="cal-p idle" title="Left out of the Business overview">Personal</span>' : '') + '<div class="dim" style="font-size:12px">' + esc(m.host) + '</div></td><td>' + esc(m.email) + '</td><td>' +
      (!m.enabled ? '<span class="cal-p brass">Paused</span>' : m.error ? '<span class="cal-p crit" title="' + esc(m.error) + '">Error</span> <span class="dim" style="font-size:12px">' + esc(m.error.slice(0, 90)) + '</span>' : m.okAt ? '<span class="cal-p ok">OK</span> <span class="dim" style="font-size:12px">checked ' + fmtAgo(m.checkedAt) + '</span>' : '<span class="dim">First check running…</span>') + '</td><td class="r num">' + m.msgs + '</td>' +
      '<td class="pv-act"><button type="button" class="small" data-mb="check" data-id="' + m.id + '">Check now</button><button type="button" class="small ghost" data-mbedit="' + m.id + '">Edit</button><button type="button" class="small ghost" data-mb="' + (m.personal ? 'business' : 'personal') + '" data-id="' + m.id + '" title="' + (m.personal ? 'Count this mailbox\'s orders in the Business overview again' : 'Leave this mailbox\'s orders out of the Business overview') + '">' + (m.personal ? 'Make business' : 'Make personal') + '</button><button type="button" class="small ghost" data-mb="reread" data-id="' + m.id + '" title="Forget what was read from this mailbox and read the last 30 days again">Re-read</button><button type="button" class="small ghost" data-mb="' + (m.enabled ? 'pause' : 'enable') + '" data-id="' + m.id + '">' + (m.enabled ? 'Pause' : 'Resume') + '</button><button type="button" class="small danger-ghost" data-mb="remove" data-id="' + m.id + '">Remove</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p style="margin:0">Add each inbox you get order emails in (Gmail, Yahoo, iCloud, Private Email or any IMAP mailbox). You\'ll need an <b>app password</b> for each: a separate password you create in the mailbox\'s security settings, so your real password is never stored here.</p>') + '</div></section>';
  const fu = d.followUp; const follow = '<section class="panel"><div class="panel-hd"><h2>Needs follow-up</h2><span class="dim" style="font-size:12.5px">Overdue deliveries, cancellations and refunds</span></div><div class="panel-bd">' + (fu.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Order</th><th>Account</th><th>Why</th><th></th></tr></thead><tbody>' + fu.map(x => '<tr><td><b>' + esc(x.retailer || '?') + '</b>' + (x.orderRef ? ' <span class="num dim">' + esc(x.orderRef) + '</span>' + copyIco(x.orderRef) : '') + '<div>' + mChip(x.status) + (x.total != null ? ' <span class="num">' + money(x.total, x.currency, 2) + '</span>' : '') + '</div></td><td>' + mWho(x) + '</td><td>' + esc(x.why) + (x.tracking ? ' · <a href="' + esc(x.tracking) + '" target="_blank" rel="noopener noreferrer">Track ↗</a>' : '') + chaseTag(x.id, x.chase) + '</td><td class="pv-act">' + (x.status === 'dispatched' || x.status === 'out' ? '<button type="button" class="small" data-mo="delivered" data-id="' + x.id + '">Delivered ✓</button>' : '') + '<button type="button" class="small ghost" data-mo="done" data-id="' + x.id + '">Sorted</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing needs a look.</p>') + '</div></section>';
  const kinds = [['', 'All'], ['order', 'Orders'], ['dispatched', 'Dispatched'], ['out', 'Out for delivery'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled'], ['refund', 'Refunds'], ['invoice', 'Invoices']];
  const msgs = '<section class="panel"><div class="panel-hd"><h2>Order emails</h2><span class="dim" style="font-size:12.5px">Latest 400 · click one to see the start of it</span></div><div class="panel-bd"><div class="cp-chips" style="margin:0 0 12px">' + kinds.map(([k, l]) => '<button type="button" class="cp-chip' + (o.kind === k ? ' on' : '') + '" data-mkind="' + k + '">' + l + '</button>').join('') + '</div>' +
    (d.messages.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>When</th><th>Mailbox</th><th>From</th><th>Subject</th><th>Order</th></tr></thead><tbody>' + d.messages.map(x => '<tr class="mrow" data-mopen="' + x.id + '"><td class="dim" style="white-space:nowrap">' + fmtAgo(x.at) + '</td><td>' + esc(x.mailbox) + '<div class="dim" style="font-size:12px">' + esc(x.to || '') + '</div></td><td>' + esc(x.retailer || x.from) + '<div class="dim" style="font-size:12px">' + esc(x.fromEmail) + '</div></td><td>' + mChip(x.kind) + ' ' + esc(x.subject) + (x.otp ? ' <span class="otp-mini">' + esc(x.otp) + '</span>' : '') +
      (o.open[x.id] ? '<div class="dim" style="font-size:12.5px;margin-top:6px;white-space:normal">' + esc(x.snippet) + '…</div><div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="small ghost" data-mhide="' + esc(x.retailer || '') + '" data-mbid="" data-mbl="">Hide shop ' + esc(x.retailer || '') + '</button><button type="button" class="small ghost" data-mhsend="' + esc(x.fromEmail) + '">Hide sender ' + esc(x.fromEmail) + '</button><button type="button" class="small ghost" data-mhsend="@' + esc((x.fromEmail || '').split('@')[1] || '') + '">Hide all from @' + esc((x.fromEmail || '').split('@')[1] || '') + '</button></div>' : '') + '</td><td>' + (x.orderRef ? '<span class="num">' + esc(x.orderRef) + '</span>' : '') + (x.amount != null ? '<div class="num dim">' + money(x.amount, x.currency || 'GBP', 2) + '</div>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">' + (d.mailboxes.length ? 'No order emails found yet.' : 'Add a mailbox to start.') + '</p>') + '</div></section>';
  const fl = (d.filters || []).filter(f => f.kind !== 'personal'); const pAddr = (d.filters || []).filter(f => f.kind === 'personal'); const pMb = d.mailboxes.filter(m => m.personal); const mbOpts = '<option value="">All mailboxes</option>' + d.mailboxes.map(m => '<option value="' + m.id + '">Only ' + esc(m.label) + '</option>').join('');
  const filt = '<section class="panel"><div class="panel-hd"><h2>Hidden shops &amp; senders</h2><span class="dim" style="font-size:12.5px">Left out of every Mail page, the overview and Discord codes. Nothing is deleted: remove a filter to bring them back.</span></div><div class="panel-bd">' +
    '<p class="dim" style="margin:0 0 10px;font-size:13px">Amazon Seller Central emails (your customers\' orders, returns, payments and buyer messages) are always left out automatically.</p>' +
    (fl.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Hidden</th><th>Where</th><th></th></tr></thead><tbody>' + fl.map(f => '<tr><td>' + (f.kind === 'shop' ? '<span class="cal-p brass">Shop</span> <b>' + esc(f.value) + '</b>' : '<span class="cal-p brass">Sender</span> <span class="num">' + esc(f.value) + '</span>') + '</td><td>' + (f.mailboxId ? 'Only ' + esc(f.mailbox) : 'All mailboxes') + '</td><td class="pv-act"><button type="button" class="small ghost" data-mfrm="' + f.id + '">Show again</button></td></tr>').join('') + '</tbody></table></div>' : '') +
    '<div class="row mf-add" style="gap:8px;flex-wrap:wrap;margin-top:12px"><select id="mfKind" style="width:auto"><option value="shop">Shop</option><option value="sender">Sender email or @domain</option></select><input id="mfVal" placeholder="e.g. Amazon, or orders@shop.co.uk, or @shop.co.uk" style="flex:1 1 240px"><select id="mfMb" style="width:auto">' + mbOpts + '</select><button type="button" class="small" data-mfadd>Hide</button></div><p class="err" id="mfErr"></p></div></section>';
  const pers = '<section class="panel"><div class="panel-hd"><h2>Personal purchases</h2><span class="dim" style="font-size:12.5px">Left out of the Business overview and the weekly summary. Still shown everywhere else, so codes and deliveries keep working.</span></div><div class="panel-bd">' +
    (() => { const n = (d.orders || []).filter(x => x.personal === true).length; return n ? '<p style="margin:0 0 10px;font-size:13px">' + plural(n, 'single order') + ' marked personal (shown with a <span class="cal-p idle">Personal</span> tag in Orders › Other shops).</p>' : ''; })() +
    (pMb.length || pAddr.length ? '<div class="tablewrap"><table class="pv-tbl pv-nofirst"><thead><tr><th>Personal</th><th></th></tr></thead><tbody>' +
      pMb.map(m => '<tr><td><span class="cal-p idle">Mailbox</span> <b>' + esc(m.label) + '</b> <span class="dim">' + esc(m.email) + '</span></td><td class="r"><button type="button" class="small ghost" data-mb="business" data-id="' + m.id + '">Make business</button></td></tr>').join('') +
      pAddr.map(f => '<tr><td><span class="cal-p idle">Sent to</span> <span class="num">' + esc(f.value) + '</span></td><td class="r"><button type="button" class="small ghost" data-mfrm="' + f.id + '">Remove</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="dim" style="margin:0;font-size:13px">Nothing marked personal. Use <b>Make personal</b> on a mailbox above, or open an order in Orders › Other shops and mark it (or everything sent to that address) as personal.</p>') + '</div></section>';
  return head + mbs + cleanPanel(d) + pers + filt + follow + msgs;
}
// ---------- Clean up: senders filling your inboxes, unsubscribe and move to Trash ----------
const CLN = () => (UI.cln ||= { data: null, at: 0, busy: false, scanning: new Set(), working: new Set(), q: '', all: false });
async function clnLoad(force) { const o = CLN(); if (o.busy || (!force && Date.now() - o.at < 60000)) return; o.busy = true; o.at = Date.now(); try { const r = await api('GET', '/api/mail/senders'); o.data = r.senders; o.log = r.autolog || []; } catch (e) { o.data = o.data || []; } o.busy = false; if (UI.view === 'emails') render(); }
function cleanPanel(d) {
  const o = CLN(); clnLoad(); const list = o.data || []; const q = o.q.trim().toLowerCase();
  const shown = list.filter(x => (o.all || x.count >= 3 || x.done) && (!q || (x.email + ' ' + x.name).toLowerCase().includes(q)));
  const scanned = list.length ? list.reduce((a, x) => x.scannedAt > a ? x.scannedAt : a, '') : null;
  const unsubCell = x => x.done.startsWith('unsubscribed') ? '<span class="ok-t">✓ Unsubscribed</span>' : x.unsub === 'oneclick' ? '<button type="button" class="small" data-cln="unsub" data-clmb="' + x.mailboxId + '" data-email="' + esc(x.email) + '"' + (o.working.has(x.email) ? ' disabled' : '') + '>Unsubscribe</button>'
    : x.unsub === 'page' ? '<a class="btn small ghost" href="' + esc(x.unsubUrl) + '" target="_blank" rel="noopener noreferrer" title="Opens their unsubscribe page">Unsubscribe page ↗</a>'
    : x.unsub === 'mail' ? '<a class="btn small ghost" href="' + esc(x.unsubMail) + '" title="Opens an unsubscribe email in your mail app">Unsubscribe by email</a>' : '<span class="dim" style="font-size:12.5px">No unsubscribe link</span>';
  const trashCell = x => x.done.startsWith('trashed') ? '<span class="ok-t">✓ Moved to Trash</span>' : '<button type="button" class="small danger-ghost" data-cln="trash" data-clmb="' + x.mailboxId + '" data-email="' + esc(x.email) + '" data-n="' + x.count + '" data-keep="' + x.orderEmails + '"' + (o.working.has(x.email) ? ' disabled' : '') + '>Move to Trash</button>';
  return '<section class="panel"><div class="panel-hd"><h2>Clean up</h2><span class="dim" style="font-size:12.5px">Who fills your inboxes, from the last 30 days. Nothing changes until you press a button.</span></div><div class="panel-bd">' +
    '<p style="margin:0 0 10px;font-size:13px"><b>Move to Trash</b> moves every email from that sender out of the inbox into the mailbox\'s own Trash, where you can get them back for about 30 days. <b>Order emails the hub kept</b> (confirmations, dispatch, delivery codes, invoices, refunds) <b>always stay</b>, whoever sent them. Move to Trash is a one-off; tick <b>Keep doing it</b> to deal with new ones as they arrive.</p>' +
    '<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px">' + d.mailboxes.map(m => '<button type="button" class="small" data-cln="scan" data-clmb="' + m.id + '"' + (o.scanning.has(m.id) ? ' disabled' : '') + '>' + (o.scanning.has(m.id) ? 'Scanning ' + esc(m.label) + '…' : 'Scan ' + esc(m.label)) + '</button>').join('') +
      (list.length ? '<input id="clnQ" placeholder="Find a sender" value="' + esc(o.q) + '" style="max-width:220px"><label class="check" style="margin:0"><input type="checkbox" id="clnAll"' + (o.all ? ' checked' : '') + '> <span>Include senders with 1–2 emails</span></label><span class="dim" style="font-size:12.5px">Scanned ' + fmtAgo(scanned) + '</span>' : '') + '</div>' +
    (!list.length ? '<p class="dim" style="margin:0">Press Scan on a mailbox to see who emails you most.</p>' : shown.length ?
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Sender</th><th class="r">Emails (30 days)</th><th>Unsubscribe</th><th>Inbox</th><th title="Move new marketing emails from this sender to Trash as they arrive">Keep doing it</th></tr></thead><tbody>' +
      shown.map(x => '<tr class="' + (x.done ? 'pv-done' : '') + '"><td><b>' + esc(x.name || x.email.split('@')[1]) + '</b><div class="num dim" style="font-size:12px">' + esc(x.email) + '</div><div class="dim" style="font-size:12px">' + esc(x.mailbox) + (x.orderEmails ? ' · <span class="ok-t">' + plural(x.orderEmails, 'order email') + ' kept safe</span>' : '') + '</div></td><td class="r num">' + x.count + '</td><td>' + unsubCell(x) + '</td><td>' + trashCell(x) + '</td><td><label class="check" style="margin:0"><input type="checkbox" data-clrule="' + esc(x.email) + '" data-clmb="' + x.mailboxId + '"' + (x.rule ? ' checked' : '') + '> <span style="font-size:12.5px">' + (x.rule ? 'On' : 'Off') + '</span></label></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="dim" style="margin:0">No senders match.</p>') +
    '<p class="dim" style="margin:12px 0 0;font-size:12.5px"><b>Keep doing it</b> checks each new email from that sender as it arrives and moves it to Trash only if all three checks agree it\'s marketing: the hub\'s order reader finds no order, delivery code, tracking, invoice or attachment in it; the subject has none of order, invoice, receipt, refund, return, delivery, dispatch, tracking, code, payment, account or similar; and it carries an unsubscribe link. If any check is unsure, it stays.</p></div></section>' + autoPanel(o);
}
function autoPanel(o) {
  const log = o.log || []; if (!log.length && !(o.data || []).some(x => x.rule)) return '';
  return '<section class="panel"><div class="panel-hd"><h2>Auto-cleaned</h2><span class="dim" style="font-size:12.5px">Every email Keep doing it moved. Restore puts it back in the inbox, and it won\'t be moved again.</span></div><div class="panel-bd">' +
    (log.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>When</th><th>From</th><th>Subject</th><th></th></tr></thead><tbody>' + log.map(x => '<tr class="' + (x.restoredAt ? 'pv-done' : '') + '"><td class="dim" style="white-space:nowrap">' + fmtAgo(x.at) + '</td><td><span class="num" style="font-size:12.5px">' + esc(x.email) + '</span><div class="dim" style="font-size:12px">' + esc(x.mailbox) + '</div></td><td>' + esc(x.subject || '(no subject)') + (x.result !== 'moved' ? '<div class="hot-t" style="font-size:12px">' + esc(x.result) + '</div>' : '') + '</td><td class="r">' +
      (x.restoredAt ? '<span class="ok-t">✓ Restored</span>' : x.result === 'moved' ? '<button type="button" class="small ghost" data-clrestore="' + x.id + '">Restore</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing moved yet. New emails from senders with Keep doing it on are checked every 5 minutes.</p>') + '</div></section>';
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-cln]'); if (!t) return; const o = CLN(); const act = t.dataset.cln; const mb = +t.dataset.clmb; const email = t.dataset.email;
  if (act === 'scan') { o.scanning.add(mb); render(); try { const r = await api('POST', '/api/mail/clean', { action: 'scan', mailboxId: mb }); toast('Scanned: ' + plural(r.senders, 'sender')); } catch (err) { toast(err.message); } o.scanning.delete(mb); o.at = 0; return clnLoad(true); }
  if (act === 'unsub') { o.working.add(email); render(); try { await api('POST', '/api/mail/clean', { action: 'unsub', mailboxId: mb, email }); toast('Unsubscribed from ' + email + '. Some senders take a few days to stop.'); } catch (err) { toast(err.message); } o.working.delete(email); o.at = 0; return clnLoad(true); }
  if (act === 'trash') {
    const keep = +t.dataset.keep;
    if (!confirm('Move every email from ' + email + ' in this inbox to Trash?' + (keep ? '\n\n' + keep + ' order email' + (keep === 1 ? '' : 's') + ' the hub kept will stay.' : '') + '\n\nYou can get them back from Trash for about 30 days.')) return;
    o.working.add(email); render();
    try { const r = await api('POST', '/api/mail/clean', { action: 'trash', mailboxId: mb, email }); toast(plural(r.moved, 'email') + ' moved to ' + r.folder + (r.kept ? ' · ' + r.kept + ' order email' + (r.kept === 1 ? '' : 's') + ' kept' : '')); } catch (err) { toast(err.message); }
    o.working.delete(email); o.at = 0; return clnLoad(true);
  }
});
document.addEventListener('input', e => { if (e.target.id === 'clnQ') { CLN().q = e.target.value; clearTimeout(UI.clnT); UI.clnT = setTimeout(() => { render(); const i = $('clnQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
document.addEventListener('change', async e => {
  if (e.target.id === 'clnAll') { CLN().all = e.target.checked; render(); }
  const t = e.target.closest('[data-clrule]'); if (!t) return; const on = t.checked;
  if (on && !confirm('Keep doing it for ' + t.dataset.clrule + '?\n\nNew emails from this sender will be moved to Trash as they arrive, but only when all three checks agree they\'re marketing. Order emails, delivery codes, invoices and anything unsure stay. Every one moved is listed under Auto-cleaned with a Restore button.')) { t.checked = false; return; }
  try { await api('POST', '/api/mail/clean', { action: 'rule', mailboxId: +t.dataset.clmb, email: t.dataset.clrule, on }); toast(on ? 'Keep doing it is on for ' + t.dataset.clrule : 'Keep doing it is off for ' + t.dataset.clrule); } catch (err) { toast(err.message); t.checked = !on; }
  CLN().at = 0; clnLoad(true);
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-clrestore]'); if (!b) return; b.disabled = true;
  try { await api('POST', '/api/mail/clean', { action: 'restore', id: +b.dataset.clrestore }); toast('Back in the inbox'); } catch (err) { toast(err.message); b.disabled = false; }
  CLN().at = 0; clnLoad(true);
});
function hideShop(name, mailboxId, mailboxLabel) { // from an order row: everywhere, or only this mailbox
  drawer('Hide ' + name, '<p style="margin-top:0">Leave <b>' + esc(name) + '</b> out of Orders placed, Out for delivery, Invoices, the overview and Discord codes?</p><label class="mf-opt"><input type="radio" name="mfWhere" value="" checked> Everywhere</label>' + (mailboxId ? '<label class="mf-opt"><input type="radio" name="mfWhere" value="' + mailboxId + '"> Only emails in <b>' + esc(mailboxLabel || 'this mailbox') + '</b></label>' : '') + '<p class="dim" style="font-size:13px">Nothing is deleted. You can bring it back from Emails › Hidden shops &amp; senders.</p><p class="err" id="mfErr2"></p>',
    '<button type="button" class="primary" id="mfGo">Hide</button>');
  $('mfGo').onclick = async () => { const w = document.querySelector('input[name="mfWhere"]:checked'); try { await api('POST', '/api/mail/filter', { kind: 'shop', value: name, mailboxId: w && w.value ? +w.value : null }); closeDrawer(); toast(name + ' hidden'); MAILD().at = 0; BIZ().at = 0; mailLoad(true); } catch (e) { $('mfErr2').textContent = e.message; } };
}
function mbDrawer(id) {
  const d = MAILD().data; const m = id ? d.mailboxes.find(x => x.id === +id) : null;
  api('GET', '/api/mail/mailboxes').then(r => {
    const P = r.providers; const pv = m ? m.provider : 'gmail';
    drawer(m ? 'Edit mailbox' : 'Add mailbox', '<div class="field"><label for="mbProv">Provider</label><select id="mbProv">' + Object.entries(P).map(([k, v]) => '<option value="' + k + '"' + (k === pv ? ' selected' : '') + '>' + esc(v.name) + '</option>').join('') + '</select><span class="hint" id="mbHelp"></span></div>' +
      '<div class="field"><label for="mbEmail">Email address</label><input id="mbEmail" type="email" autocomplete="off" value="' + esc(m ? m.email : '') + '" placeholder="testemail1@example.com"></div>' +
      '<div class="field"><label for="mbLabel">Label</label><input id="mbLabel" maxlength="60" value="' + esc(m ? m.label : '') + '" placeholder="e.g. Scott Stores, Amazon acc 3"><span class="hint">Shown next to every order from this inbox.</span></div>' +
      '<div class="field"><label for="mbPass">App password</label><input id="mbPass" type="password" autocomplete="new-password" placeholder="' + (m ? 'Leave empty to keep the saved one' : 'xxxx xxxx xxxx xxxx') + '"><span class="hint">Not your normal password: an app password you create in the mailbox\'s security settings. It only gives mail access, and you can revoke it there any time.</span></div>' +
      '<div id="mbMs" style="display:none"></div>' +
      '<details id="mbAdv"' + (pv === 'other' ? ' open' : '') + '><summary class="dim" style="cursor:pointer;font-size:13px">Server settings</summary><div style="display:grid;gap:12px;margin-top:10px"><div class="field"><label for="mbHost">IMAP server</label><input id="mbHost" value="' + esc(m ? m.host : P[pv].host) + '"></div><div class="field"><label for="mbPort">Port</label><input id="mbPort" type="number" value="' + (m ? m.port : 993) + '"></div><div class="field"><label for="mbLogin">Username</label><input id="mbLogin" value="' + esc(m ? m.login : '') + '" placeholder="Usually the email address"></div></div></details><p class="err" id="mbErr"></p>',
      '<button type="button" class="primary" id="mbSave">' + (m ? 'Save and test' : 'Add and test') + '</button>');
    const ms = r.ms; const isMs = () => $('mbProv').value === 'microsoft';
    const msBox = () => ms.configured ? '<p style="margin:0 0 8px">Outlook and Hotmail don\'t use app passwords. Press the button, log in on Microsoft\'s own page and allow mail access: you come straight back here and the mailbox is added.</p><button type="button" class="primary" id="msGo">Sign in with Microsoft</button><p class="hint" style="margin-top:8px">If it says IMAP is off: Outlook.com › Settings › Mail › Forwarding and IMAP › turn on "Let devices and apps use IMAP".</p>'
      : ms.admin ? msSetup() : '<p class="err" style="margin:0">Microsoft sign-in isn\'t set up on this hub yet. Ask the hub owner to set it up (Emails › Add mailbox › Outlook / Hotmail).</p>';
    const msSetup = () => '<p style="margin:0 0 8px"><b>One-time setup (hub owner only).</b> Microsoft needs a free "app registration" so the hub can ask you to sign in:</p><ol style="margin:0 0 10px 18px;padding:0;font-size:13.5px;line-height:1.55"><li>Go to <a href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" target="_blank" rel="noopener">Microsoft Entra › App registrations</a> (sign in with any Microsoft account) › <b>New registration</b>.</li><li>Name: <b>Accounts Hub</b>. Supported account types: <b>Accounts in any organizational directory and personal Microsoft accounts</b>.</li><li>Redirect URI: platform <b>Web</b>, address:<div class="feed-copy" style="margin:4px 0"><code>' + esc(ms.redirect) + '</code>' + copyIco(ms.redirect) + '</div></li><li>Press Register, copy the <b>Application (client) ID</b> into the box below.</li><li>Certificates &amp; secrets › <b>New client secret</b> › copy its <b>Value</b> into the box below.</li><li>API permissions › Add a permission › Microsoft Graph › Delegated › tick <b>IMAP.AccessAsUser.All</b>, <b>offline_access</b>, <b>email</b>, <b>openid</b> › Add.</li></ol>' +
      '<div class="field"><label for="msId">Application (client) ID</label><input id="msId" class="mono" value="' + esc(ms.clientId || '') + '" placeholder="00000000-0000-0000-0000-000000000000"></div><div class="field"><label for="msSecret">Client secret value</label><input id="msSecret" type="password" autocomplete="new-password" placeholder="' + (ms.clientId ? 'Leave empty to keep the saved one' : '') + '"><span class="hint">Stored encrypted on the hub. It expires (you choose 6–24 months in Microsoft): make a new one then and paste it here.</span></div><button type="button" class="primary" id="msSave">Save Microsoft setup</button>';
    const wire = () => { if ($('msGo')) $('msGo').onclick = async () => { $('msGo').disabled = true; try { const x = await api('POST', '/api/mail/ms/start', { label: $('mbLabel').value, id: m ? m.id : undefined }); location.href = x.url; } catch (e) { $('mbErr').textContent = e.message; $('msGo').disabled = false; } };
      if ($('msSave')) $('msSave').onclick = async () => { $('msSave').disabled = true; try { await api('POST', '/api/mail/ms/config', { clientId: $('msId').value.trim(), clientSecret: $('msSecret').value.trim() }); ms.configured = true; ms.clientId = $('msId').value.trim(); $('mbMs').innerHTML = msBox() + (ms.admin ? '<details style="margin-top:12px"><summary class="dim" style="cursor:pointer;font-size:13px">Microsoft app setup</summary>' + msSetup() + '</details>' : ''); wire(); toast('Saved. Now press Sign in with Microsoft.'); } catch (e) { $('mbErr').textContent = e.message; $('msSave').disabled = false; } }; };
    const help = () => { const v = P[$('mbProv').value]; const msOn = isMs();
      ['mbEmail', 'mbPass'].forEach(i => { $(i).closest('.field').style.display = msOn ? 'none' : ''; }); $('mbAdv').style.display = msOn ? 'none' : ''; $('mbSave').style.display = msOn ? 'none' : '';
      $('mbMs').style.display = msOn ? '' : 'none'; if (msOn) { $('mbMs').innerHTML = msBox() + (ms.configured && ms.admin ? '<details style="margin-top:12px"><summary class="dim" style="cursor:pointer;font-size:13px">Microsoft app setup</summary>' + msSetup() + '</details>' : ''); wire(); }
      $('mbHelp').textContent = msOn ? v.help : 'Where to make an app password: ' + v.help; if (!m || $('mbProv').value !== m.provider) $('mbHost').value = v.host; if ($('mbProv').value === 'other') $('mbAdv').open = true; };
    $('mbProv').onchange = help; help(); if (m) $('mbHost').value = m.host;
    $('mbSave').onclick = async () => { $('mbSave').disabled = true; $('mbErr').textContent = ''; $('mbSave').textContent = 'Testing…';
      try { const x = await api('POST', '/api/mail/mailboxes', { id: m ? m.id : undefined, provider: $('mbProv').value, email: $('mbEmail').value, label: $('mbLabel').value, pass: $('mbPass').value, host: $('mbHost').value, port: $('mbPort').value, login: $('mbLogin').value });
        closeDrawer(); toast('Signed in ✓ (' + x.messages + ' emails in the inbox). Reading the last 30 days now: order emails appear in a minute or two.'); MAILD().at = 0; mailLoad(true); setTimeout(() => { MAILD().at = 0; mailLoad(true); }, 45000);
      } catch (e) { $('mbErr').textContent = e.message; $('mbSave').disabled = false; $('mbSave').textContent = m ? 'Save and test' : 'Add and test'; } };
  }).catch(e => toast(e.message));
}
function viewMorders() {
  const o = MAILD(); mailLoad(); const head = mHead('Orders placed', 'Every order from your mailboxes, one row per order, moving from placed to dispatched to delivered as the emails arrive.');
  const g = mailGate(); if (g) return head + g; const d = o.data;
  const q = o.q.trim().toLowerCase(); const grp = { closed: ['cancelled', 'refund', 'return'], out: ['out', 'collect'] }; const inSt = (x, k) => k === 'all' || (grp[k] ? grp[k].includes(x.status) : x.status === k); const stOk = x => inSt(x, o.st);
  const rows = d.orders.filter(x => stOk(x) && (!q || [x.retailer, x.orderRef, x.to, x.mailbox, x.courier, x.trackNo].some(v => String(v || '').toLowerCase().includes(q))));
  const chips = '<div class="cp-chips" style="margin:0 0 10px">' + [['all', 'All'], ['order', 'Placed'], ['dispatched', 'Dispatched'], ['out', 'Out / to collect'], ['delivered', 'Delivered'], ['closed', 'Cancelled / returned']].map(([k, l]) => '<button type="button" class="cp-chip' + (o.st === k ? ' on' : '') + '" data-mst="' + k + '">' + l + ' <span class="dim">' + d.orders.filter(x => inSt(x, k)).length + '</span></button>').join('') + '</div>';
  const tools = '<div class="row" style="margin:0 0 12px;gap:8px"><input id="moQ" placeholder="Search retailer, order, email, tracking…" value="' + esc(o.q) + '" style="max-width:340px"><select id="moDays" style="width:auto">' + [30, 60, 90, 180, 365].map(n => '<option value="' + n + '"' + (o.days === n ? ' selected' : '') + '>Last ' + n + ' days</option>').join('') + '</select></div>';
  const tot = rows.filter(x => x.total != null && x.currency === 'GBP' && !['cancelled', 'refund'].includes(x.status)).reduce((t, x) => t + x.total, 0);
  return head + '<section class="figures" aria-label="Summary"><div class="figure lead"><span class="label">Orders</span><span class="big">' + rows.length + '</span><span class="note">' + money(tot, 'GBP', 2) + ' excl. cancelled</span></div><div class="figure"><span class="label">On the way</span><span class="big">' + d.orders.filter(x => x.status === 'dispatched' || x.status === 'out').length + '</span><span class="note">dispatched or out for delivery</span></div><div class="figure"><span class="label">Needs follow-up</span><span class="big' + (d.followUp.length ? ' hot' : '') + '">' + d.followUp.length + '</span><span class="note">see Emails</span></div></section>' +
    '<section class="panel"><div class="panel-bd">' + chips + tools + (rows.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Placed</th><th>Retailer</th><th>Order</th><th>Account</th><th class="r">Total</th><th>Status</th><th>Delivery</th><th></th></tr></thead><tbody>' +
      rows.map(x => '<tr class="mrow' + (x.done ? ' pv-done' : '') + '" data-msrc="' + x.id + '" title="Click to see the emails this order came from"><td class="dim" style="white-space:nowrap">' + (x.placedAt ? fmtDay(x.placedAt.slice(0, 10)) : '–') + '</td><td><b>' + esc(x.retailer || '?') + '</b>' + (isPersonal(x, d) ? ' <span class="cal-p idle" title="Left out of the Business overview">Personal</span>' : '') + (x.domain ? '<div class="dim" style="font-size:12px">' + esc(x.domain) + '</div>' : '') + '</td><td>' + (x.orderRef ? '<span class="num">' + esc(x.orderRef) + '</span>' + copyIco(x.orderRef) : '<span class="dim">' + esc(x.trackNo || '–') + '</span>') + '</td><td>' + mWho(x) + '</td><td class="r num">' + (x.total != null ? money(x.total, x.currency, 2) : '–') + '</td>' +
        '<td>' + mChip(x.status) + '<div class="dim" style="font-size:12px">' + fmtAgo(x.updatedAt) + '</div></td><td>' + (x.courier ? esc(x.courier) : '') + (x.tracking ? ' <a href="' + esc(x.tracking) + '" target="_blank" rel="noopener noreferrer">Track ↗</a>' : '') + (x.otp && x.status !== 'delivered' ? ' <span class="otp-mini">' + esc(x.otp) + '</span>' : '') + (x.files.length ? '<div>' + x.files.map(f => '<a href="/api/mail/file?id=' + f.id + '&view=1" target="_blank" rel="noopener">📄 ' + esc(f.name) + '</a>').join(' ') + '</div>' : '') + '</td>' +
        '<td class="pv-act">' + (['dispatched', 'out', 'order'].includes(x.status) ? '<button type="button" class="small ghost" data-mo="delivered" data-id="' + x.id + '">Delivered ✓</button>' : '') + '<button type="button" class="small ghost" data-mo="' + (x.done ? 'undone' : 'done') + '" data-id="' + x.id + '" title="' + (x.done ? 'Show this order again' : 'Hide just this order') + '">' + (x.done ? 'Show' : 'Hide') + '</button><button type="button" class="small ghost" data-mhide="' + esc(x.retailer || '') + '" data-mbid="' + (x.mailboxId || '') + '" data-mbl="' + esc(x.mailbox || '') + '" title="Leave every order from this shop out">Hide shop</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">No orders match.</p>') + '</div></section>';
}
function viewMinv() {
  const o = MAILD(); mailLoad(); const head = mHead('Invoices', 'Receipts and VAT invoices from your order emails, each linked to its order: PDFs attached to the emails, and order emails that state a total.', '<button type="button" class="small" data-mcsv>Download CSV</button>');
  const g = mailGate(); if (g) return head + g; const d = o.data.invoices;
  const months = [...new Set([...d.files, ...d.receipts].map(x => (x.at || '').slice(0, 7)).filter(Boolean))].sort().reverse(); const mon = o.invMonth && months.includes(o.invMonth) ? o.invMonth : '';
  const inM = x => !mon || (x.at || '').startsWith(mon);
  const sel = '<div class="row" style="margin:0 0 12px"><select id="miMonth" style="width:auto"><option value="">All months</option>' + months.map(m => '<option value="' + m + '"' + (m === mon ? ' selected' : '') + '>' + new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + '</option>').join('') + '</select></div>';
  const isAmz = x => /amazon/i.test(x.retailer || ''); // Amazon's VAT invoices are collected by HubAIO (Amazon › Invoices): this page is for shop (OA) invoices
  const fl = d.files.filter(x => inM(x) && (o.invAmz || !isAmz(x))), rc = d.receipts.filter(x => inM(x) && (o.invAmz || !isAmz(x))); const amzN = d.receipts.filter(isAmz).length + d.files.filter(isAmz).length;
  const miss = (d.missing || []).filter(inM); const byShop = {}; for (const x of miss) (byShop[x.retailer || '?'] = byShop[x.retailer || '?'] || []).push(x);
  const missBox = '<section class="panel"><div class="panel-hd"><h2>No invoice yet · ' + miss.length + '</h2><span class="dim" style="font-size:12.5px">Shop orders from your emails with no PDF or receipt total</span></div><div class="panel-bd">' +
    (d.deepDone === false ? '<p class="dim" style="margin:0 0 10px;font-size:13px">Reading older emails (up to 120 days back) once, to find confirmations and invoices for earlier orders. This list will shrink as it goes.</p>' : '') +
    (miss.length ? Object.entries(byShop).sort((a, b) => b[1].length - a[1].length).map(([shop, L]) => '<details style="margin:0 0 6px"><summary style="cursor:pointer"><b>' + esc(shop) + '</b> <span class="dim">· ' + plural(L.length, 'order') + (L.every(x => !x.placed) ? ' · only delivery emails found: the order confirmation never reached a connected inbox' : '') + '</span></summary><div class="tablewrap" style="margin-top:6px"><table class="pv-tbl"><thead><tr><th>Date</th><th>Order</th><th>Inbox</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>' +
      L.map(x => '<tr><td class="dim" style="white-space:nowrap">' + fmtDay((x.at || '').slice(0, 10)) + '</td><td>' + (x.orderRef ? '<span class="num">' + esc(x.orderRef) + '</span>' : '–') + '</td><td class="dim">' + esc(x.mailbox) + '</td><td class="dim">' + esc(x.status || '') + '</td><td class="r num">' + (x.total != null ? money(x.total, x.currency, 2) : '–') + '</td></tr>').join('') + '</tbody></table></div><p class="dim" style="font-size:12.5px;margin:6px 0 0">Get these from your ' + esc(shop) + ' account (Orders › invoice), or check the order confirmations reach one of your connected inboxes.</p></details>').join('') : '<p class="dim" style="margin:0">Every shop order has an invoice or receipt.</p>') + '</div></section>';
  return head + missBox + (amzN ? '<p class="dim" style="font-size:12.5px;margin:0 0 10px">' + (o.invAmz ? 'Showing' : 'Hiding') + ' ' + amzN + ' Amazon order emails (their VAT invoices are in Amazon › Invoices). <button type="button" class="linkbtn" id="miAmz">' + (o.invAmz ? 'Hide them' : 'Show them') + '</button></p>' : '') + '<section class="panel"><div class="panel-hd"><h2>PDF invoices</h2><span class="dim" style="font-size:12.5px">' + plural(fl.length, 'file') + '</span></div><div class="panel-bd">' + sel + (fl.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Date</th><th>Retailer</th><th>Order</th><th>Account</th><th class="r">Amount</th><th>File</th></tr></thead><tbody>' +
      fl.map(f => '<tr><td class="dim" style="white-space:nowrap">' + fmtDay((f.at || '').slice(0, 10)) + '</td><td><b>' + esc(f.retailer || '?') + '</b></td><td>' + (f.orderRef ? '<span class="num">' + esc(f.orderRef) + '</span>' : '–') + '</td><td>' + mWho(f) + '</td><td class="r num">' + (f.amount != null ? money(f.amount, f.currency, 2) : '–') + '</td><td><a href="/api/mail/file?id=' + f.id + '&view=1" target="_blank" rel="noopener">View</a> · <a href="/api/mail/file?id=' + f.id + '">Download</a> <span class="dim" style="font-size:12px">' + esc(f.name) + '</span></td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">No PDF invoices in this period.</p>') + '</div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>Receipts in the email itself</h2><span class="dim" style="font-size:12.5px">Order emails with a total but no PDF attached</span></div><div class="panel-bd">' + (rc.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Date</th><th>Retailer</th><th>Order</th><th>Account</th><th class="r">Total</th><th>Email</th></tr></thead><tbody>' +
      rc.map(r => '<tr><td class="dim" style="white-space:nowrap">' + fmtDay((r.at || '').slice(0, 10)) + '</td><td><b>' + esc(r.retailer || '?') + '</b></td><td>' + (r.orderRef ? '<span class="num">' + esc(r.orderRef) + '</span>' : '–') + '</td><td>' + mWho(r) + '</td><td class="r num">' + money(r.amount, r.currency, 2) + '</td><td class="dim">' + esc(r.subject) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">None in this period.</p>') + '</div></section>';
}
function viewMout() {
  const o = MAILD(); mailLoad(); const head = mHead('Out for delivery', 'Parcels arriving today and parcels ready to collect, with their delivery or collection codes taken from the emails, then everything else on the way. A new code also goes to your Discord.');
  const g = mailGate(); if (g) return head + g; const d = o.data.deliveries;
  const card = x => '<div class="mo-card"><div class="mo-big" data-copy="' + esc(x.otp || '') + '" title="' + (x.otp ? 'Click to copy' : '') + '">' + (x.otp ? esc(x.otp) : '<span class="mo-none">No code in the email</span>') + '</div><div class="mo-meta">' + (x.status === 'collect' ? '<div><span class="cal-p ok">Ready to collect</span></div>' : '') + '<div><b>' + esc(x.retailer || '?') + '</b>' + (x.orderRef ? ' <span class="num dim">' + esc(x.orderRef) + '</span>' : '') + '</div><div>' + esc(x.to || '') + (x.mailbox ? ' <span class="dim">(' + esc(x.mailbox) + ')</span>' : '') + '</div><div class="dim">' + (x.courier ? esc(x.courier) + ' · ' : '') + (x.otpAt ? 'code sent ' + fmtAgo(x.otpAt) : x.outAt ? 'out ' + fmtAgo(x.outAt) : '') + '</div></div><div class="mo-act">' + (x.tracking ? '<a class="btn small ghost" href="' + esc(x.tracking) + '" target="_blank" rel="noopener noreferrer">Track ↗</a>' : '') + '<button type="button" class="small" data-mo="delivered" data-id="' + x.id + '">Delivered ✓</button></div></div>';
  return head + '<section class="panel"><div class="panel-hd"><h2>Today</h2><span class="dim" style="font-size:12.5px">' + plural(d.out.length, 'parcel') + '</span></div><div class="panel-bd">' + (d.out.length ? '<div class="mo-grid">' + d.out.map(card).join('') + '</div>' : '<p class="dim" style="margin:0">Nothing out for delivery right now.</p>') + '</div></section>' +
    '<section class="panel"><div class="panel-hd"><h2>On the way</h2><span class="dim" style="font-size:12.5px">Dispatched in the last 3 weeks</span></div><div class="panel-bd">' + (d.coming.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Dispatched</th><th>Retailer</th><th>Order</th><th>Account</th><th>Courier</th><th></th></tr></thead><tbody>' +
      d.coming.map(x => '<tr><td class="dim" style="white-space:nowrap">' + (x.dispatchedAt ? fmtAgo(x.dispatchedAt) : '–') + '</td><td><b>' + esc(x.retailer || '?') + '</b></td><td>' + (x.orderRef ? '<span class="num">' + esc(x.orderRef) + '</span>' : '<span class="dim">' + esc(x.trackNo || '–') + '</span>') + '</td><td>' + mWho(x) + '</td><td>' + esc(x.courier || '') + (x.tracking ? ' <a href="' + esc(x.tracking) + '" target="_blank" rel="noopener noreferrer">Track ↗</a>' : '') + '</td><td class="pv-act"><button type="button" class="small ghost" data-mo="delivered" data-id="' + x.id + '">Delivered ✓</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing on the way.</p>') + '</div></section>';
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-mailrefresh],[data-mbadd],[data-mbedit],[data-mb],[data-mo],[data-mkind],[data-mst],[data-mopen],[data-mcsv]'); if (!t) return;
  const o = MAILD();
  if (t.dataset.mailrefresh !== undefined) { o.at = 0; return mailLoad(true); }
  if (t.dataset.mbadd !== undefined) return mbDrawer(null);
  if (t.dataset.mbedit) return mbDrawer(t.dataset.mbedit);
  if (t.dataset.mkind !== undefined) { o.kind = t.dataset.mkind; o.at = 0; return mailLoad(true); }
  if (t.dataset.mst) { o.st = t.dataset.mst; return render(); }
  if (t.dataset.mopen && !e.target.closest('a,button')) { o.open[t.dataset.mopen] = !o.open[t.dataset.mopen]; return render(); }
  if (t.dataset.mcsv !== undefined) { const d = o.data && o.data.invoices; if (!d) return; const rows = [['date', 'retailer', 'order', 'account', 'mailbox', 'amount', 'currency', 'source']].concat(d.files.map(f => [(f.at || '').slice(0, 10), f.retailer, f.orderRef, f.to, f.mailbox, f.amount, f.currency, 'PDF: ' + f.name]), d.receipts.map(r => [(r.at || '').slice(0, 10), r.retailer, r.orderRef, r.to, r.mailbox, r.amount, r.currency, 'Email: ' + r.subject]));
    const csv = rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'invoices-' + isoDay(new Date()) + '.csv'; a.click(); return; }
  if (t.dataset.mb) { const act = t.dataset.mb; if (act === 'reread' && !confirm('Read this mailbox again from scratch (last 30 days)? Orders you marked Delivered or hid one by one go back to how the emails say. Your hidden shops and senders stay.')) return; if (act === 'remove' && !confirm('Remove this mailbox, and the orders and invoices read from it, from the hub? Nothing changes in the mailbox itself.')) return; t.disabled = true;
    try { const r = await api('POST', '/api/mail/mailbox', { id: +t.dataset.id, action: act }); if (act === 'personal' || act === 'business') { BIZ().at = 0; toast(act === 'personal' ? 'Orders from this mailbox are now left out of the Business overview' : 'This mailbox counts in the Business overview again'); } if (act === 'check' || act === 'reread') toast(r.ok ? (act === 'reread' ? 'Read again: ' : 'Checked: ') + r.added + ' order email' + (r.added === 1 ? '' : 's') + (act === 'reread' ? ' kept' : ' new') : 'Couldn\'t check: ' + (r.error || '')); } catch (err) { toast(err.message); } o.at = 0; return mailLoad(true); }
  if (t.dataset.mo) { const act = t.dataset.mo; t.disabled = true; try { await api('POST', '/api/mail/order', act === 'delivered' ? { id: +t.dataset.id, status: 'delivered' } : { id: +t.dataset.id, done: act === 'done' }); } catch (err) { toast(err.message); } o.at = 0; return mailLoad(true); }
});
document.addEventListener('click', async e => {
  const h = e.target.closest('[data-mhide]'); if (h) { e.stopPropagation(); if (!h.dataset.mhide) return toast('No shop name on this one: hide its sender instead'); return hideShop(h.dataset.mhide, h.dataset.mbid ? +h.dataset.mbid : null, h.dataset.mbl); }
  const se = e.target.closest('[data-mhsend]'); if (se) { e.stopPropagation(); if (!confirm('Hide every email from ' + se.dataset.mhsend + ' in all mailboxes?')) return; try { await api('POST', '/api/mail/filter', { kind: 'sender', value: se.dataset.mhsend }); toast(se.dataset.mhsend + ' hidden'); MAILD().at = 0; BIZ().at = 0; mailLoad(true); } catch (err) { toast(err.message); } return; }
  const rm = e.target.closest('[data-mfrm]'); if (rm) { try { await api('POST', '/api/mail/filter', { action: 'remove', id: +rm.dataset.mfrm }); toast('Showing again'); MAILD().at = 0; BIZ().at = 0; mailLoad(true); } catch (err) { toast(err.message); } return; }
  const ad = e.target.closest('[data-mfadd]'); if (ad) { $('mfErr').textContent = ''; try { await api('POST', '/api/mail/filter', { kind: $('mfKind').value, value: $('mfVal').value, mailboxId: $('mfMb').value ? +$('mfMb').value : null }); toast('Hidden'); MAILD().at = 0; BIZ().at = 0; mailLoad(true); } catch (err) { $('mfErr').textContent = err.message; } return; }
}, true);
// ---------- chase a refund: a ready-written email you send yourself ----------
async function chaseOpen(id) {
  let d; try { d = await api('GET', '/api/mail/chase?id=' + id); } catch (e) { return toast(e.message); }
  UI.chase = d; const amt = d.total != null ? money(d.total, d.currency, 2) : '';
  const head = '<p style="margin-top:0"><b>' + esc(d.shop) + '</b>' + (d.orderRef ? ' <span class="num">' + esc(d.orderRef) + '</span>' : '') + (amt ? ' · ' + amt : '') + ' · ' + (d.status === 'return' ? 'return received' : 'cancelled') + (d.n ? ' · chased ' + plural(d.n, 'time') + ' before' : '') + '</p>';
  if (d.amazon) {
    return drawer('Chase refund', head + '<p>Amazon refunds are chased through Amazon itself, not by email. Open the order, check its refund status, then use <b>Problem with order</b> or Customer Service to ask about it. Sign in as <span class="num">' + esc(d.from || '') + '</span>.</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap">' + (d.amazon.order ? '<a class="btn small" href="' + esc(d.amazon.order) + '" target="_blank" rel="noopener noreferrer">Open the order ↗</a>' : '') + '<a class="btn small ghost" href="' + esc(d.amazon.contact) + '" target="_blank" rel="noopener noreferrer">Amazon Customer Service ↗</a></div>' +
      '<details style="margin-top:14px"><summary class="dim">What to say (copy it into the chat)</summary><textarea id="chBody" rows="9" style="width:100%;margin-top:8px">' + esc(d.body) + '</textarea></details>',
      '<button type="button" class="small ghost" data-chcopy>Copy message</button><button type="button" class="small primary" data-chmark>I\'ve chased it</button>');
  }
  const alias = d.from && d.mailboxEmail && d.from.toLowerCase() !== d.mailboxEmail.toLowerCase();
  const appName = { gmail: 'Gmail', yahoo: 'Yahoo Mail', outlook: 'Outlook' }[d.app];
  drawer('Chase refund', head +
    '<div class="field"><label for="chTo">To</label><input id="chTo" type="email" value="' + esc(d.to) + '" placeholder="the shop\'s customer service email"><span class="hint">' + (d.toSaved ? 'Saved for ' + esc(d.shop) + '.' : d.toGuess ? 'Taken from their emails to you: check it\'s their support address, not a sending-only one.' : 'Their emails come from a no-reply address. Find their customer service email on their website\'s Contact page: the hub remembers it for ' + esc(d.shop) + '.') + '</span></div>' +
    '<div class="field"><label for="chFrom">Send from</label><input id="chFrom" value="' + esc(d.from || '') + '" readonly>' + (alias ? '<span class="hint">The order was placed with <b>' + esc(d.from) + '</b>, which arrives in your <b>' + esc(d.mailbox) + '</b> mailbox. Send from that address if you can (pick it in the From box), so the shop can match you to the order.</span>' : '') + '</div>' +
    '<div class="field"><label for="chSub">Subject</label><input id="chSub" value="' + esc(d.subject) + '"></div>' +
    '<div class="field"><label for="chBody">Message</label><textarea id="chBody" rows="11" style="width:100%">' + esc(d.body) + '</textarea></div>' +
    '<p class="hint">Nothing is sent by the hub. The buttons open this email in your mail app for you to check and send. The hub then marks it <b>Chased</b>, watches for their reply, and flags it again after 5 days with no answer.</p>',
    (appName ? '<button type="button" class="small primary" data-chopen="' + d.app + '">Open in ' + appName + '</button>' : '') + '<button type="button" class="small' + (appName ? ' ghost' : ' primary') + '" data-chopen="mailto">Open in mail app</button><button type="button" class="small ghost" data-chcopy>Copy</button><button type="button" class="small ghost" data-chmark>Mark as chased</button>');
}
async function chaseDone(undoable) {
  const d = UI.chase; if (!d) return; const to = $('chTo') ? $('chTo').value.trim() : '';
  try { if (to && to.toLowerCase() !== String(d.to || '').toLowerCase()) await api('POST', '/api/mail/chase', { id: d.id, contact: to }); else if (to && !d.toSaved) await api('POST', '/api/mail/chase', { id: d.id, contact: to }); } catch (e) { return toast(e.message); }
  try { await api('POST', '/api/mail/chase', { id: d.id }); } catch (e) { return toast(e.message); }
  closeDrawer(); MAILD().at = 0; BIZ().at = 0; mailLoad(true); bizLoad(true);
  if (undoable) toast('Marked as chased. Didn\'t send it?', 'Undo', async () => { await api('POST', '/api/mail/chase', { id: d.id, undo: true }); MAILD().at = 0; BIZ().at = 0; mailLoad(true); bizLoad(true); }); else toast('Marked as chased');
}
document.addEventListener('click', async e => {
  const c = e.target.closest('[data-chase]'); if (c) { e.preventDefault(); e.stopPropagation(); return chaseOpen(c.dataset.chase); }
  const rd = e.target.closest('[data-msrcbtn]'); if (rd) { e.preventDefault(); e.stopPropagation(); const md = MAILD(); if (!md.data || !md.data.orders.find(o => o.id === +rd.dataset.msrcbtn)) { try { md.data = { ...(md.data || {}), ...(await api('GET', '/api/mail/overview?days=120')) }; } catch (err) { return toast(err.message); } } return orderSrc(rd.dataset.msrcbtn); }
  if (e.target.closest('[data-chcopy]')) { const d = UI.chase || {}; const sub = $('chSub') ? $('chSub').value : d.subject; return copyText(($('chTo') && $('chTo').value ? 'To: ' + $('chTo').value + '\n' : '') + 'Subject: ' + sub + '\n\n' + ($('chBody') ? $('chBody').value : d.body)); }
  if (e.target.closest('[data-chmark]')) return chaseDone(false);
  const op = e.target.closest('[data-chopen]'); if (op) {
    const d = UI.chase; if (!d) return; const to = $('chTo').value.trim(); if (!to) { $('chTo').focus(); return toast('Add the shop\'s email first'); }
    const sub = $('chSub').value, body = $('chBody').value, E = encodeURIComponent;
    const url = op.dataset.chopen === 'gmail' ? 'https://mail.google.com/mail/?authuser=' + E(d.mailboxEmail || '') + '&view=cm&fs=1&to=' + E(to) + '&su=' + E(sub) + '&body=' + E(body)
      : op.dataset.chopen === 'yahoo' ? 'https://compose.mail.yahoo.com/?to=' + E(to) + '&subject=' + E(sub) + '&body=' + E(body)
      : op.dataset.chopen === 'outlook' ? 'https://outlook.live.com/mail/0/deeplink/compose?to=' + E(to) + '&subject=' + E(sub) + '&body=' + E(body)
      : 'mailto:' + E(to) + '?subject=' + E(sub) + '&body=' + E(body.replace(/\r?\n/g, '\r\n'));
    if (url.startsWith('mailto:')) location.href = url; else window.open(url, '_blank', 'noopener');
    return chaseDone(true);
  }
}, true);
async function orderSrc(id) {
  const d = MAILD().data; const x = d && d.orders.find(o => o.id === +id); if (!x) return;
  let em = []; try { em = (await api('GET', '/api/mail/order-emails?id=' + id)).emails; } catch (e) { return toast(e.message); }
  drawer((x.retailer || 'Order') + (x.orderRef ? ' ' + x.orderRef : ''), '<p style="margin-top:0" class="dim">Built from ' + plural(em.length, 'email') + '. <b>Sent to</b> is the address on the email; <b>Mailbox</b> is the inbox the hub read it from.</p>' +
    em.map(m => '<div class="msrc"><div class="row" style="justify-content:space-between;gap:8px"><span>' + mChip(m.kind) + ' <b>' + esc(m.subject) + '</b></span><span class="dim" style="font-size:12px;white-space:nowrap">' + fmtAgo(m.at) + '</span></div><div style="font-size:13px;margin-top:4px">From <span class="num">' + esc(m.from ? m.from + ' <' + m.fromEmail + '>' : m.fromEmail) + '</span><br>Sent to <span class="num">' + esc(m.to || '?') + '</span> · Mailbox <b>' + esc(m.mailbox) + '</b></div><div class="dim" style="font-size:12.5px;margin-top:6px">' + esc(m.snippet) + '…</div><div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="small ghost" data-mhsend="' + esc(m.fromEmail) + '">Hide sender ' + esc(m.fromEmail) + '</button></div></div>').join('') +
    (() => { const P = isPersonal(x); return '<div class="msrc" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><span style="flex:1 1 220px"><b>' + (P ? 'Personal purchase' : 'Business purchase') + '</b><span class="dim" style="display:block;font-size:12.5px">' + (P ? 'Left out of the Business overview.' : 'Counts in the Business overview.') + '</span></span>' +
      (P ? '<button type="button" class="small" data-mpers="0" data-id="' + x.id + '">Count as business</button>' : '<button type="button" class="small" data-mpers="1" data-id="' + x.id + '">Personal</button>' + (x.to ? '<button type="button" class="small ghost" data-mpers="1" data-always="1" data-id="' + x.id + '" title="Every order sent to ' + esc(x.to) + ', now and in future">Everything sent to ' + esc(x.to) + '</button>' : '')) + '</div>'; })() +
    '<p class="dim" style="font-size:12.5px">Wrong order here? Copy the subject and sender above and send them to Claude so the rule can be fixed, and use Hide sender or Hide shop meanwhile.</p>', '<button type="button" class="small ghost" data-mhide="' + esc(x.retailer || '') + '" data-mbid="' + (x.mailboxId || '') + '" data-mbl="' + esc(x.mailbox || '') + '">Hide shop ' + esc(x.retailer || '') + '</button>');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-mpers]'); if (!b) return; b.disabled = true;
  try { await api('POST', '/api/mail/order', { id: +b.dataset.id, personal: b.dataset.mpers === '1', always: !!b.dataset.always }); closeDrawer(); toast(b.dataset.mpers === '1' ? (b.dataset.always ? 'Everything sent to that address is now personal' : 'Marked personal') : 'Counts as business again'); MAILD().at = 0; BIZ().at = 0; mailLoad(true); }
  catch (err) { toast(err.message); b.disabled = false; }
});
document.addEventListener('click', e => { const r = e.target.closest('tr[data-msrc]'); if (r && !e.target.closest('a,button')) orderSrc(r.dataset.msrc); });
document.addEventListener('input', e => { if (e.target.id === 'moQ') { MAILD().q = e.target.value; clearTimeout(UI.moT); UI.moT = setTimeout(() => { render(); const i = $('moQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });
document.addEventListener('change', e => { if (e.target.id === 'moDays') { MAILD().days = +e.target.value; MAILD().at = 0; mailLoad(true); } if (e.target.id === 'miMonth') { MAILD().invMonth = e.target.value; render(); } });
setInterval(() => { if (['emails', 'morders', 'minv', 'mout'].includes(UI.view) && !document.hidden) mailLoad(); if (UI.view === 'mover' && !document.hidden) bizLoad(); }, 30000);

// ---------- Business overview ----------
const BIZ = () => (UI.biz ||= { data: null, at: 0, busy: false, err: '' });
async function bizLoad(force) { const o = BIZ(); if (o.busy || (!force && Date.now() - o.at < 30000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/mail/business'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'mover' || UI.view === 'today') render(); }
function viewMover() {
  const o = BIZ(); bizLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Business overview</h1><p class="page-sub">What you\'ve spent and where, what\'s on its way, and money you\'re owed back: your mailboxes plus the Amazon orders HubAIO reads (each Amazon order counted once).</p></div><div class="row"><button type="button" class="small" data-bizrefresh>Refresh</button></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const gb = v => money(v || 0, 'GBP', 2); const mName = m => new Date(m + '-15T12:00:00').toLocaleDateString('en-GB', { month: 'short' });
  const diff = d.spendLastMonth ? Math.round((d.spendThisMonth / d.spendLastMonth - 1) * 100) : null;
  const figs = '<section class="figures ov-figs" aria-label="This month"><div class="figure lead"><span class="label">Spent this month</span><span class="big">' + gb(d.spendThisMonth) + '</span><span class="note">' + (diff == null ? 'nothing last month to compare' : (diff >= 0 ? '+' : '') + diff + '% vs ' + gb(d.spendLastMonth) + ' last month') + '</span></div>' +
    '<div class="figure"><span class="label">Orders this month</span><span class="big">' + d.ordersThisMonth + '</span><span class="note">' + (d.noTotal ? d.noTotal + ' without a total in the email' : 'all with a total') + '</span></div>' +
    '<div class="figure"><span class="label">Owed back</span><span class="big' + (d.owed.total ? ' hot' : '') + '">' + gb(d.owed.total) + '</span><span class="note">' + plural(d.owed.count, 'cancellation or return') + ' not refunded yet' + (d.owed.toChase ? ' · <b>' + d.owed.toChase + ' to chase</b>' : '') + '</span></div>' +
    '<div class="figure"><span class="label">Refunded this month</span><span class="big">' + gb(d.refunded) + '</span><span class="note">from refund emails</span></div></section>';
  const P = d.pipeline; const pipe = '<section class="panel"><div class="panel-hd"><h2>Orders in progress</h2><span class="dim" style="font-size:12.5px">From your mailboxes</span></div><div class="panel-bd ov-pipe">' +
    [['Awaiting dispatch', P.placed, 'morders', 'order'], ['On the way', P.onTheWay, 'morders', 'dispatched'], ['Out for delivery today', P.outToday, 'mout', ''], ['Ready to collect', P.toCollect, 'mout', ''], ['Delivered this week', P.deliveredWeek, 'morders', 'delivered']]
      .map(([l, n, v, st]) => '<button type="button" class="ov-step" data-ovgo="' + v + '" data-ovst="' + st + '"><span class="ov-n' + (n && (v === 'mout') ? ' hot' : '') + '">' + n + '</span><span class="ov-l">' + l + '</span></button>').join('<span class="ov-arrow" aria-hidden="true">›</span>') + '</div></section>';
  const max = Math.max(1, ...d.months.map(m => m.spend));
  const chart = '<section class="panel"><div class="panel-hd"><h2>Spend by month</h2><span class="ov-legend"><i class="sw-a"></i>Amazon <i class="sw-b"></i>Other shops</span></div><div class="panel-bd"><div class="ov-bars" role="img" aria-label="Spend by month, last 6 months">' +
    d.months.map(m => '<div class="ov-col' + (m.month === d.thisMonth ? ' now' : '') + '" title="' + esc(mName(m.month) + ': ' + gb(m.spend) + ' (Amazon ' + gb(m.amazon) + ', other shops ' + gb(m.other) + ') · ' + plural(m.orders, 'order')) + '"><span class="ov-val num">' + (m.spend ? money(m.spend, 'GBP', 0) : '–') + '</span><div class="ov-stack" style="height:' + Math.round(m.spend / max * 100) + '%"><div class="ov-b" style="flex:' + m.other + '"></div><div class="ov-a" style="flex:' + m.amazon + '"></div></div><span class="ov-m">' + mName(m.month) + '</span></div>').join('') + '</div></div></section>';
  const rmax = Math.max(1, ...d.retailers.map(r => Math.max(r.thisMonth, r.lastMonth)));
  const shops = '<section class="panel"><div class="panel-hd"><h2>Where the money went</h2><span class="dim" style="font-size:12.5px">This month, top shops</span></div><div class="panel-bd">' + (d.retailers.length ? '<div class="tablewrap"><table class="pv-tbl ov-tbl"><thead><tr><th>Shop</th><th class="r">Orders</th><th class="r">This month</th><th class="r">Last month</th><th style="width:38%"></th></tr></thead><tbody>' +
    d.retailers.map(r => '<tr><td><b>' + esc(r.retailer) + '</b></td><td class="r num">' + r.orders + '</td><td class="r num">' + gb(r.thisMonth) + '</td><td class="r num dim">' + gb(r.lastMonth) + '</td><td><div class="ov-hbar"><span style="width:' + Math.round(r.thisMonth / rmax * 100) + '%"></span></div></td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">No spend recorded this month or last yet.</p>') + '</div></section>';
  const accts = '<section class="panel"><div class="panel-hd"><h2>By account</h2><span class="dim" style="font-size:12.5px">This month, by the email each order went to</span></div><div class="panel-bd">' + (d.accounts.length ? '<div class="tablewrap"><table class="pv-tbl ov-tbl"><thead><tr><th>Account</th><th class="r">Orders</th><th class="r">Spent</th></tr></thead><tbody>' + d.accounts.map(a => '<tr><td>' + esc(a.account) + '</td><td class="r num">' + a.orders + '</td><td class="r num">' + gb(a.spend) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing this month yet.</p>') + '</div></section>';
  const att = []; if (d.followUp) att.push('<li><b>' + plural(d.followUp, 'order') + '</b> ' + (d.followUp === 1 ? 'needs' : 'need') + ' a follow-up (overdue, or a refund still to come) · <a href="#" data-ovgo="emails">Emails</a></li>');
  for (const f of d.failing) att.push('<li><b>' + esc(f.label) + '</b> mailbox can\'t be read: ' + esc(f.error) + ' · <a href="#" data-ovgo="emails">Fix</a></li>');
  for (const x of d.owed.items) att.push('<li><b>' + esc(x.retailer || '?') + '</b> ' + (x.orderRef ? '<span class="num">' + esc(x.orderRef) + '</span> ' : '') + money(x.total, x.currency, 2) + ' · ' + (x.status === 'return' ? 'return received' : 'cancelled') + ' ' + fmtAgo(x.at) + ', no refund email yet' + chaseTag(x.id, x.chase) + '</li>');
  if (!d.mailboxes) att.push('<li>No mailboxes yet: <a href="#" data-ovgo="emails">add your inboxes</a> to see other shops here.' + (d.amazonFromHub ? ' Amazon orders already show from HubAIO.' : '') + '</li>');
  const attention = '<section class="panel"><div class="panel-hd"><h2>Needs attention</h2></div><div class="panel-bd">' + (att.length ? '<ul class="ov-list">' + att.join('') + '</ul>' : '<p class="dim" style="margin:0">Nothing needs attention.</p>') + '</div></section>';
  const persNote = d.personal && d.personal.orders ? '<p class="dim" style="margin:-6px 0 14px;font-size:13px">Personal purchases left out: <b>' + gb(d.personal.spend) + '</b> this month (' + plural(d.personal.orders, 'order') + '). <button type="button" class="linkbtn" data-view="emails">Change what counts as personal</button></p>' : '';
  return head + figs + persNote + pipe + '<div class="ov-grid">' + chart + attention + '</div><div class="ov-grid">' + shops + accts + '</div>';
}
document.addEventListener('click', e => { const r = e.target.closest('[data-bizrefresh]'); if (r) { BIZ().at = 0; return bizLoad(true); }
  const g = e.target.closest('[data-ovgo]'); if (!g) return; e.preventDefault(); if (g.dataset.ovst !== undefined && g.dataset.ovst !== '') MAILD().st = g.dataset.ovst; else if (g.dataset.ovgo === 'morders') MAILD().st = 'all';
  UI.view = g.dataset.ovgo; location.hash = '#' + g.dataset.ovgo; render(); window.scrollTo(0, 0); });
// ---------- Prep run: your sheet's five steps (Review → Cancel → Needs adding → List → Finalise) ----------
const PRP = () => (UI.prp ||= { data: null, at: 0, busy: false, err: '', step: 1, when: 'all', accts: new Set(), sel: new Set(), pricing: false, final: null, finalBusy: false, listRes: {}, listBusy: false, t: null });
async function prpLoad(force) {
  const o = PRP(); if (o.busy || (!force && Date.now() - o.at < 20000)) return; o.busy = true; o.at = Date.now();
  try { o.data = await api('GET', '/api/prep'); o.err = ''; } catch (e) { o.err = e.message; }
  o.busy = false; if (UI.view === 'prep') render();
  clearTimeout(o.t); // cancels in flight: look again shortly
  if (o.data && o.data.lines.some(l => l.action && (l.action.status === 'queued' || l.action.status === 'working'))) o.t = setTimeout(() => { if (UI.view === 'prep') prpLoad(true); }, 20000);
}
const prpProfit = (d, l) => { // per unit, using your VAT setting
  const it = d.items[l.asin] || {}; if (it.price == null || it.fees == null || l.unit == null) return null;
  const v = d.vatReg ? 1.2 : 1; const cost = l.unit / v; const p = Math.round((it.price / v - it.fees - cost) * 100) / 100;
  return { p, roi: cost > 0 ? Math.round(p / cost * 1000) / 10 : 0, ok: p >= d.minProfit && (cost > 0 ? p / cost * 100 : 0) >= d.minRoi };
};
function prpScope(d, o) {
  o.accts ||= new Set(); return d.lines.filter(l => (!o.accts.size || o.accts.has(l.accountId)) && (o.when === 'all' || (o.when === 'day' ? l.arrive === o.day : o.when === 'tt' ? (!l.arrive || daysTo(l.arrive) <= 1) : (!l.arrive || daysTo(l.arrive) <= 3))));
}
function prpNeeds(d, o) { // kept, not listed: one row per ASIN, for the run you've picked on Review (arriving day / account)
  const by = {}; for (const l of (o ? prpScope(d, o) : d.lines)) if (l.decision === 'keep' && !(d.items[l.asin] || {}).listed) (by[l.asin] ||= []).push(l);
  return Object.entries(by).map(([asin, ls]) => { const it = d.items[asin] || {}; const qty = ls.reduce((n, l) => n + l.qty, 0); const costed = ls.filter(l => l.total != null);
    const last = ls.map(l => l.orderDate).filter(Boolean).sort().pop() || d.today;
    return { asin, title: ls.find(l => l.title)?.title || '', qty, cog: costed.length ? Math.round(costed.reduce((n, l) => n + l.total, 0) / costed.reduce((n, l) => n + l.qty, 0) * 100) / 100 : null,
      buybox: it.price, price: it.draft.price ?? it.price ?? null, sku: it.draft.sku || (last.slice(2, 4) + last.slice(5, 7) + last.slice(8, 10) + '-' + asin), dg: it.draft.dg || 'not_applicable', ptc: it.draft.ptc || 'A_GEN_STANDARD', batteries: it.draft.batteries || 'n', maxQty: it.draft.maxQty || '' }; });
}
function viewPrepRun() {
  const o = PRP(); prpLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Prep run</h1><p class="dim" style="margin:6px 0 0;max-width:760px">The same five steps as your sheet\'s Amazon Listing menu. Your sheet\'s tabs are never touched: the only thing written to it is step 5, which adds the finished rows to your Master Sheet.</p></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const RUN = prpScope(d, o); const undecided = RUN.filter(l => !l.decision).length; const toCancel = RUN.filter(l => l.decision === 'cancel');
  const cancelOpen = toCancel.filter(l => !l.action || ['queued', 'working'].includes(l.action.status)).length;
  const needs = prpNeeds(d, o); const kept = RUN.filter(l => l.decision === 'keep');
  const steps = [[1, 'Review', (undecided ? undecided + ' to decide' : 'all decided') + (RUN.some(l => l.changed) ? ' · ' + RUN.filter(l => l.changed).length + ' changed' : '')], [2, 'Cancel', toCancel.length ? (cancelOpen ? cancelOpen + ' to do' : 'done') : 'none'], [3, 'Needs adding', needs.length ? plural(needs.length, 'item') : 'nothing'], [4, 'List', needs.filter(n => n.price > 0).length + ' ready'], [5, 'Finalise', kept.length ? new Set(kept.map(l => l.asin)).size + ' to add' : 'nothing kept']];
  const bar = '<nav class="pr-steps" aria-label="Steps">' + steps.map(([n, l, s]) => '<button type="button" data-prstep="' + n + '" class="' + (o.step === n ? 'on' : '') + '"' + (o.step === n ? ' aria-current="step"' : '') + '><span class="pr-n">' + n + '</span><span><b>' + l + '</b><span class="dim">' + esc(s) + '</span></span></button>').join('') + '</nav>';
  const body = o.step === 1 ? prpReview(d, o) : o.step === 2 ? prpCancel(d, o, toCancel) : o.step === 3 ? prpNeedsView(d, o, needs) : o.step === 4 ? prpList(d, o, needs) : prpFinal(d, o);
  return head + prpRunBar(d, o) + bar + body;
}
const PR_STALE_H = 6; // order figures read longer ago than this may be out of date: re-read before cancelling on price
const prOld = t => !t || (Date.now() - Date.parse(t)) > PR_STALE_H * 3600e3;
const prStale = l => prOld(l.readAt) && prOld(l.acctReadAt); // blocks Cancel only until the account's orders are re-read
const prUnseen = l => prOld(l.readAt) && !prOld(l.acctReadAt); // account re-read, but Amazon's order list no longer shows this order: can't refresh its price
const agoTxt = t => { if (!t) return 'never'; const h = (Date.now() - Date.parse(t)) / 3600e3; return h < 1 ? Math.max(1, Math.round(h * 60)) + ' min ago' : h < 48 ? Math.round(h) + 'h ago' : Math.round(h / 24) + ' days ago'; };
function prpRunBar(d, o) { // pick the run once (a delivery day, or a window, and optionally one account): every step follows it
  const accts = [...new Map(d.lines.map(l => [l.accountId, l.email || l.account])).entries()];
  const dayN = {}; for (const l of d.lines) if (l.arrive && daysTo(l.arrive) >= 0 && (!o.accts.size || o.accts.has(l.accountId))) dayN[l.arrive] = (dayN[l.arrive] || 0) + 1;
  const days = Object.entries(dayN).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 7);
  return '<div class="row pr-run" style="gap:8px;flex-wrap:wrap;margin:0 0 12px"><span class="pr-run-l">This run:</span><div class="cp-chips">' + [['all', 'Everything in the run'], ['tt', 'Arriving today or tomorrow'], ['3', 'Next 3 days']].map(([k, l]) => '<button type="button" class="cp-chip' + (o.when === k ? ' on' : '') + '" data-prwhen="' + k + '">' + l + '</button>').join('') + '</div>' +
    '<div class="cp-chips" role="group" aria-label="Arriving on">' + days.map(([dy, n]) => '<button type="button" class="cp-chip' + (o.when === 'day' && o.day === dy ? ' on' : '') + '" data-prday="' + dy + '">Arriving ' + fmtDay(dy) + ' <span class="dim">' + n + '</span></button>').join('') + '<label class="sr" for="prDay">Arriving on a date</label><input type="date" id="prDay" value="' + (o.when === 'day' ? esc(o.day) : '') + '" title="Arriving on a date" style="max-width:150px"></div>' +
    '</div><div class="row" style="gap:8px;flex-wrap:wrap;margin:-4px 0 12px;align-items:center"><span class="pr-run-l">Accounts:</span><div class="cp-chips" role="group" aria-label="Accounts in this run"><button type="button" class="cp-chip' + (!o.accts.size ? ' on' : '') + '" data-pracct="" aria-pressed="' + !o.accts.size + '">All accounts</button>' +
      accts.map(([id, n]) => { const on = o.accts.has(id); return '<button type="button" class="cp-chip' + (on ? ' on' : '') + '" data-pracct="' + esc(id) + '" aria-pressed="' + on + '">' + esc(n) + ' <span class="dim">' + d.lines.filter(l => l.accountId === id).length + '</span></button>'; }).join('') + '</div>' + (o.accts.size ? '<span class="dim">' + plural(o.accts.size, 'account') + ' picked</span>' : '') + (() => { const sc = prpScope(d, o); const ids = [...new Set(sc.map(l => l.accountId))]; const old = sc.filter(prStale).length;
      return ids.length ? '<button type="button" class="small' + (old ? ' primary' : '') + '" data-prsync="' + esc(ids.join(',')) + '"' + (o.syncing ? ' disabled' : '') + ' title="Re-reads these orders on Amazon so COG is up to date">' + (o.syncing ? 'Re-reading orders…' : 'Re-read ' + plural(ids.length, 'account') + '\'s orders') + '</button>' + (old ? '<span class="warn-t" style="font-size:12.5px">' + plural(old, 'line') + ' read over ' + PR_STALE_H + 'h ago: re-read before cancelling on price</span>' : '') : ''; })() + '</div>';
}
function prpReview(d, o) {
  const L = prpScope(d, o);
  const old = d.lines.filter(l => !l.decision && l.arrive && daysTo(l.arrive) < -3);
  const chips = '<div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 12px">' +
    (o.sel.size ? '<span style="margin-left:auto" class="row"><b>' + o.sel.size + ' selected</b><button type="button" class="small" data-prbulk="keep">Keep</button><button type="button" class="small danger-ghost" data-prbulk="cancel">Cancel</button><button type="button" class="small ghost" data-prbulk="">Undecide</button><button type="button" class="small ghost" data-prclear="' + [...o.sel].join(',') + '" title="Takes these lines out of the prep run. Nothing changes on Amazon or in your sheet.">Clear from run</button></span>' : '') + '</div>';
  const oldBar = old.length ? '<div class="banner" style="margin:0 0 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center"><span style="flex:1 1 280px"><b>' + plural(old.length, 'line') + ' arrived over 3 days ago</b> and never went through a run. Already dealt with them in your sheet?</span><button type="button" class="small" data-prclear="' + old.map(l => l.key).join(',') + '">Clear them from the run</button></div>' : '';
  const sorted = L.slice().sort((a, b) => a.asin.localeCompare(b.asin) || String(a.arrive).localeCompare(String(b.arrive)));
  const allSel = sorted.length && sorted.every(l => o.sel.has(l.key));
  const sas = l => 'https://sas.selleramp.com/sas/lookup?search_term=' + l.asin + (l.unit != null ? '&sas_cost_price=' + l.unit.toFixed(2) : '');
  const row = l => { const st = l.action ? prpActTxt(l.action) : null;
    return '<tr class="' + (l.decision === 'cancel' ? 'pr-cx' : l.decision === 'keep' ? 'pr-kp' : '') + '"><td class="pr-cb"><input type="checkbox" data-prsel="' + l.key + '"' + (o.sel.has(l.key) ? ' checked' : '') + ' aria-label="Select ' + esc(l.asin) + '"></td>' +
      '<td><div class="pv-title">' + esc(l.title || 'Item') + '</div><span class="num dim">' + l.asin + '</span>' + copyIco(l.asin) + (l.changed ? (() => { const c = l.changed, bits = []; if (c.fromQty !== c.toQty) bits.push('qty ' + c.fromQty + ' → ' + c.toQty); if (c.fromUnit != null && c.toUnit != null && Math.abs(c.fromUnit - c.toUnit) > 0.001) bits.push('COG ' + gbp2(c.fromUnit) + ' → ' + gbp2(c.toUnit)); return '<div class="warn-t" style="font-size:12.5px;font-weight:600;margin-top:3px" title="This order changed after you marked it ' + (c.was === 'keep' ? 'Keep' : 'Cancel') + ', so it\'s back to undecided. Check it and choose again.">⚠ Changed since you chose ' + (c.was === 'keep' ? 'Keep' : 'Cancel') + ': ' + esc(bits.join(' · ') || 'figures updated') + '</div>'; })() : '') + '</td>' +
      '<td><a class="btn small" href="' + sas(l) + '" target="_blank" rel="noopener" title="Opens SellerAmp with this ASIN and its COG filled in">SAS ↗</a></td>' +
      '<td><div>' + esc(l.account) + ' <span class="dim">' + esc(DOMS[l.domain] ? DOMS[l.domain].name : l.domain) + '</span></div><div class="num dim" style="font-size:12px">' + esc(l.orderId) + '</div><div class="dim" style="font-size:12px">' + (l.arrive ? arrivingText(l.arrive) : 'no date yet') + (l.sns ? ' · S&amp;S' : '') + '</div></td>' +
      '<td class="r num">' + l.qty + (l.qtyCheck ? ' <span class="hot-t" title="Quantity needs checking">⚠</span>' : '') + '</td>' +
      '<td class="r num">' + (l.unit != null ? gbp2(l.unit) : '–') + '<div class="' + (prStale(l) || prUnseen(l) ? 'warn-t' : 'dim') + '" style="font-size:11.5px;font-family:inherit" title="' + (prUnseen(l) ? 'The account was re-read ' + agoTxt(l.acctReadAt) + ', but Amazon\'s order list didn\'t include this order, so its price couldn\'t be refreshed. Check it on Amazon before cancelling on price.' : 'When this order was last read on Amazon') + '">read ' + agoTxt(l.readAt) + (prUnseen(l) ? ' · check on Amazon' : '') + '</div></td>' +
      '<td class="pr-dec">' + (st ? '<span class="' + st[1] + '" style="font-size:12.5px">' + st[0] + '</span>' + (/hot/.test(st[1]) ? // a cancel that didn't go through: keep it after all, or try again
          '<div class="row pr-fixed"><button type="button" class="small" data-prdec="keep" data-key="' + l.key + '" title="The cancel didn\'t happen: keep this item in the run">Keep instead</button>' + (l.cancellable && ['unconfirmed', 'not_found', 'signed_out', 'blocked', 'error'].includes(l.action.status) ? '<button type="button" class="small ghost" data-prretry="' + l.key + '" title="Send the cancel to HubAIO again">Retry cancel</button>' : '') + '</div>' : '') :
        '<div class="seg pr-seg"><button type="button" data-prdec="keep" data-key="' + l.key + '" aria-pressed="' + (l.decision === 'keep') + '">Keep</button><button type="button" data-prdec="cancel" data-key="' + l.key + '" aria-pressed="' + (l.decision === 'cancel') + '"' + (!l.cancellable ? ' disabled title="Arrived or past its delivery date: too late to cancel"' : prStale(l) && l.decision !== 'cancel' ? ' disabled title="This order was last read ' + agoTxt(l.readAt) + ': its price may have changed. Press Re-read above first."' : '') + '>Cancel</button></div>') + '<button type="button" class="linkish pr-rm" data-prclear="' + l.key + '" title="Takes this line out of the prep run (business supplies, personal buys…). Nothing is cancelled on Amazon and nothing goes to your sheet.">Remove</button><div style="margin-top:6px">' + rbwBtn({ asin: l.asin, domain: l.domain, target: l.unit, title: l.title, accountId: l.accountId, bought: l.orderDate }) + '</div></td></tr>'; };
  const tbl = sorted.length ? '<div class="tablewrap"><table class="pv-tbl pv-nofirst pr-tbl"><thead><tr><th class="pr-cb"><input type="checkbox" data-prselall' + (allSel ? ' checked' : '') + ' aria-label="Select all"></th><th>Item</th><th>Check</th><th>Account · order</th><th class="r">Qty</th><th class="r">COG/unit</th><th>Keep / Cancel</th></tr></thead><tbody>' + sorted.map(row).join('') + '</tbody></table></div>'
    : '<p class="dim" style="margin:0">' + (d.lines.length ? 'Nothing arriving in this window. Try "Everything in the run".' : 'No Amazon orders in the run. Sync your accounts, then come back.') + '</p>';
  const nCx = prpScope(d, o).filter(l => l.decision === 'cancel' && !l.action).length;
  return '<section class="panel"><div class="panel-bd pr-body">' + oldBar + chips + tbl + '</div><div class="prep-foot"><span class="dim" style="font-size:12.5px">SAS opens with the COG per unit already filled in.</span><button type="button" class="primary" data-prstep="2">' + (nCx ? 'Next: cancel ' + plural(nCx, 'line') : 'Next: Cancel') + ' ›</button></div></section>';
}
function prpActTxt(a) {
  const m = { queued: ['Waiting for the profile to open', 'dim'], working: ['HubAIO is cancelling…', 'dim'], stalled: ['Stopped part-way · carries on when the profile next opens', 'brass'], done: ['✓ Cancelled', 'ok-t'], requested: ['✓ Cancel requested', 'ok-t'], unconfirmed: ['⚠ Couldn\'t confirm: check the order', 'hot-t'], not_cancellable: ['✗ Too late: already dispatched', 'hot-t'], not_found: ['✗ Item not found in that order', 'hot-t'], signed_out: ['✗ Profile signed out of Amazon', 'hot-t'], blocked: ['✗ Amazon asked for a check', 'hot-t'], error: ['✗ Failed', 'hot-t'] };
  const t = m[a.status] || [a.status, '']; return [t[0] + (a.message && /hot/.test(t[1]) ? ' <span class="dim">(' + esc(a.message.slice(0, 60)) + ')</span>' : ''), t[1]];
}
function prpCancel(d, o, list) {
  const fresh = list.filter(l => !l.action && l.cancellable); const late = list.filter(l => !l.action && !l.cancellable);
  const accts = new Set(fresh.map(l => l.accountId)).size; const failed = list.filter(l => l.action && /hot/.test(prpActTxt(l.action)[1])); const PR_RETRY = ['unconfirmed', 'not_found', 'signed_out', 'blocked', 'error']; const canRetry = l => l.cancellable && l.action && PR_RETRY.includes(l.action.status); const nRetry = list.filter(canRetry).length;
  const row = l => '<tr><td><div class="pv-title">' + esc(l.title || 'Item') + '</div><span class="num dim">' + l.asin + '</span></td><td>' + esc(l.account) + ' <span class="dim">' + esc(DOMS[l.domain] ? DOMS[l.domain].name : '') + '</span><div class="num dim" style="font-size:12px">' + esc(l.orderId) + '</div></td><td class="r num">' + l.qty + '</td><td class="r num">' + (l.total != null ? gbp2(l.total) : '–') + '</td><td>' +
    (l.action ? prpActTxt(l.action)[0] + (canRetry(l) ? ' <button type="button" class="small" data-prretry="' + l.key + '">Retry</button>' : '') + (/hot/.test(prpActTxt(l.action)[1]) ? ' <button type="button" class="small ghost" data-prdec="keep" data-key="' + l.key + '">Keep instead</button>' : '') : l.cancellable ? '<span class="dim">Not sent yet</span>' : '<span class="hot-t">Too late to cancel</span> <button type="button" class="small ghost" data-prdec="keep" data-key="' + l.key + '">Keep instead</button>') + '</td></tr>';
  return '<section class="panel"><div class="panel-bd pr-body">' +
    (list.length ? '<p style="margin-top:0">HubAIO cancels each line in that account\'s own browser profile: it opens Amazon\'s <b>Cancel items</b> page for that order number, ticks only that item, submits, then checks it worked. Each account\'s jobs run the next time its profile opens (your runner on the PC opens them for you).</p>' +
      (late.length ? '<div class="banner" style="margin:0 0 12px">' + plural(late.length, 'line') + ' marked Cancel ' + (late.length === 1 ? 'has' : 'have') + ' already arrived, so Amazon won\'t cancel ' + (late.length === 1 ? 'it' : 'them') + '. Keep, or return ' + (late.length === 1 ? 'it' : 'them') + ' yourself.</div>' : '') +
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>Account · order</th><th class="r">Qty</th><th class="r">Total</th><th>Status</th></tr></thead><tbody>' + list.map(row).join('') + '</tbody></table></div>'
      : '<p class="dim" style="margin:0">Nothing marked Cancel. Go back to Review to mark lines, or carry on.</p>') +
    (failed.length ? '<p class="hint">' + plural(failed.length, 'cancel') + ' didn\'t go through. <b>Retry</b> sends ' + (failed.length === 1 ? 'it' : 'them') + ' to HubAIO again (it checks first, so nothing is cancelled twice), or use <b>Keep instead</b> to carry ' + (failed.length === 1 ? 'it' : 'them') + ' forward, or sort ' + (failed.length === 1 ? 'it' : 'them') + ' on Amazon.</p>' : '') +
    '</div><div class="prep-foot"><button type="button" class="ghost" data-prstep="1">‹ Review</button>' + (nRetry ? '<button type="button" class="primary" data-prretry="all">Retry ' + plural(nRetry, 'failed cancel') + '</button>' : '') + (fresh.length ? '<button type="button" class="primary danger" data-prcancel>Cancel ' + plural(fresh.length, 'line') + ' on ' + plural(accts, 'account') + '…</button>' : '') + '<button type="button" class="' + (fresh.length ? '' : 'primary') + '" data-prstep="3">Next: Needs adding ›</button></div></section>';
}
function prpNeedsView(d, o, needs) {
  const opt = (map, v) => Object.entries(map || {}).map(([k, l]) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
  const keptAsins = new Set(prpScope(d, o).filter(l => l.decision === 'keep').map(l => l.asin)); const already = [...keptAsins].filter(a => (d.items[a] || {}).listed).length;
  const runName = (o.when === 'day' && o.day ? 'arriving ' + fmtDay(o.day) : o.when === 'tt' ? 'arriving today or tomorrow' : o.when === '3' ? 'arriving in the next 3 days' : 'everything in the run') + (o.accts.size === 1 ? ' · ' + esc((d.lines.find(l => o.accts.has(l.accountId)) || {}).account || 'one account') : o.accts.size ? ' · ' + o.accts.size + ' accounts' : '');
  return '<section class="panel"><div class="panel-bd pr-body"><p class="dim" style="margin:0 0 10px;font-size:12.5px">Kept items for this run: <b>' + runName + '</b>. (change it above)</p>' +
    '<p style="margin-top:0">Kept items you don\'t sell yet, one row per ASIN (repeat orders merged). Set the price, then go to <b>List</b>. ' + (already ? plural(already, 'kept item') + ' you already sell ' + (already === 1 ? 'goes' : 'go') + ' straight to Finalise with ' + (already === 1 ? 'its' : 'their') + ' live SKU.' : '') + '</p>' +
    (needs.length ? '<div class="tablewrap"><table class="pv-tbl pr-tbl"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">COG/unit</th><th class="r">Buy Box</th><th>List price</th><th>SKU</th><th>Batteries</th><th>Dangerous goods</th><th>VAT code</th><th>Max qty</th></tr></thead><tbody>' +
      needs.map(n => '<tr><td><div class="pv-title">' + esc(n.title || 'Item') + '</div><span class="num dim">' + n.asin + '</span></td><td class="r num">' + n.qty + '</td><td class="r num">' + (n.cog != null ? gbp2(n.cog) : '–') + '</td><td class="r num">' + (n.buybox != null ? gbp2(n.buybox) : '–') + '</td>' +
        '<td><label class="sr" for="pp' + n.asin + '">Price</label><input id="pp' + n.asin + '" class="num" style="width:90px" inputmode="decimal" data-prf="price" data-asin="' + n.asin + '" value="' + (n.price != null ? n.price : '') + '"></td>' +
        '<td><input class="num" style="width:170px" data-prf="sku" data-asin="' + n.asin + '" value="' + esc(n.sku) + '" aria-label="SKU"></td>' +
        '<td><select data-prf="batteries" data-asin="' + n.asin + '" aria-label="Batteries required"><option value="n"' + (n.batteries !== 'y' ? ' selected' : '') + '>No</option><option value="y"' + (n.batteries === 'y' ? ' selected' : '') + '>Yes</option></select></td>' +
        '<td><select data-prf="dg" data-asin="' + n.asin + '" aria-label="Dangerous goods">' + opt(d.dgOptions, n.dg) + '</select></td>' +
        '<td><select data-prf="ptc" data-asin="' + n.asin + '" aria-label="VAT code" style="max-width:190px">' + opt(d.ptcOptions, n.ptc) + '</select></td>' +
        '<td><input class="num" style="width:64px" data-prf="maxQty" data-asin="' + n.asin + '" value="' + esc(String(n.maxQty || '')) + '" aria-label="Max order quantity"></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="dim" style="margin:0">Nothing to add: every kept item is already listed.</p>') +
    '</div><div class="prep-foot"><button type="button" class="ghost" data-prstep="2">‹ Cancel</button><button type="button" class="primary" data-prstep="' + (needs.length ? 4 : 5) + '">Next: ' + (needs.length ? 'List' : 'Finalise') + ' ›</button></div></section>';
}
function prpList(d, o, needs) {
  const ready = needs.filter(n => n.price > 0); const res = o.listRes;
  const row = n => { const r = res[n.asin]; return '<tr><td><div class="pv-title">' + esc(n.title || 'Item') + '</div><span class="num dim">' + n.asin + '</span></td><td class="num">' + esc(n.sku) + '</td><td class="r num">' + gbp2(n.price) + '</td><td>' +
    (r ? (r.status === 'ACCEPTED' || r.status === 'VALID' ? '<span class="ok-t">' + (r.preview ? '✓ Amazon would accept it' : '✓ Listed') + '</span>' : '<span class="hot-t">✗ ' + esc(r.status) + '</span>') + (r.issues && r.issues.length ? '<div class="dim" style="font-size:12px">' + r.issues.slice(0, 3).map(esc).join('<br>') + '</div>' : '') : '<span class="dim">Not checked</span>') + '</td></tr>'; };
  const passed = ready.filter(n => res[n.asin] && res[n.asin].preview && ['ACCEPTED', 'VALID'].includes(res[n.asin].status));
  return '<section class="panel"><div class="panel-bd pr-body">' +
    (!d.spReady ? '<p class="err" style="margin-top:0">Connect your Seller API on the Listings page to list from here.</p>' : '') +
    '<p style="margin-top:0">The hub creates each FBA offer on Amazon with your price and SKU (new, Amazon-fulfilled). <b>Check with Amazon</b> first: it\'s a dry run that shows any problems without listing anything.</p>' +
    (needs.length > ready.length ? '<div class="banner" style="margin:0 0 12px">' + plural(needs.length - ready.length, 'item') + ' still need a price: set ' + (needs.length - ready.length === 1 ? 'it' : 'them') + ' in Needs adding.</div>' : '') +
    (ready.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Item</th><th>SKU</th><th class="r">Price</th><th>Amazon says</th></tr></thead><tbody>' + ready.map(row).join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing ready to list.</p>') +
    '</div><div class="prep-foot"><button type="button" class="ghost" data-prstep="3">‹ Needs adding</button>' +
    (ready.length && d.spReady ? '<button type="button" data-prlist="check"' + (o.listBusy ? ' disabled' : '') + '>Check with Amazon</button><button type="button" class="primary" data-prlist="go"' + (o.listBusy || !passed.length ? ' disabled title="Check with Amazon first"' : '') + '>' + (o.listBusy ? 'Working…' : passed.length && passed.length < ready.length ? 'List the ' + passed.length + ' that passed' : 'List ' + plural(passed.length || ready.length, 'item') + ' on Amazon') + '</button>' : '') +
    '<button type="button" data-prstep="5">Next: Finalise ›</button></div></section>';
}
function prpFinal(d, o) {
  if (!o.final && !o.finalBusy) { o.finalBusy = true; api('POST', '/api/prep/final', { keys: prpScope(o.data, o).filter(l => l.decision === 'keep').map(l => l.key) }).then(r => { o.final = r.rows; }).catch(e => { o.final = []; toast(e.message); }).finally(() => { o.finalBusy = false; if (UI.view === 'prep') render(); }); }
  const rows = o.final || []; const und = d.lines.filter(l => !l.decision).length; const noSku = rows.filter(r => r.listed === 'not listed yet').length;
  return '<section class="panel"><div class="panel-bd pr-body">' +
    '<p style="margin-top:0">One row per ASIN for everything you kept, ready for your Master Sheet: Date ordered, Amazon account(s), Product title, ASIN, SKU, Retailer, Quantity, Total. That\'s columns C to J, added at the first empty row of column C, the same as pasting from your Finalise tab.</p>' +
    (und ? '<div class="banner" style="margin:0 0 12px">' + plural(und, 'line') + ' still undecided ' + (und === 1 ? 'stays' : 'stay') + ' in the run for next time.</div>' : '') +
    (noSku ? '<div class="banner" style="margin:0 0 12px">' + plural(noSku, 'item') + ' ' + (noSku === 1 ? 'isn\'t' : 'aren\'t') + ' listed yet. ' + (noSku === 1 ? 'It goes' : 'They go') + ' in with the SKU from Needs adding, so list with that SKU.</div>' : '') +
    (o.final == null ? '<p class="dim">Loading…</p>' : rows.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Listed</th><th class="r">Orders</th><th>Date ordered</th><th>Account(s)</th><th>Product title</th><th>ASIN</th><th>SKU</th><th>Retailer</th><th class="r">Qty</th><th class="r">Total</th><th>Check</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td><span class="cal-p ' + (r.listed === 'NEW LISTING' ? 'ok' : r.listed === 'already selling' ? 'idle' : 'brass') + '">' + esc(r.listed) + '</span></td><td class="r num">' + r.orders + '</td><td>' + fmtDay(r.date) + '</td><td>' + esc(r.accounts) + '</td><td><div class="pv-title">' + esc(r.title) + '</div></td><td class="num">' + r.asin + '</td><td class="num">' + esc(r.sku) + '</td><td>' + esc(r.retailer) + '</td><td class="r num">' + r.qty + '</td><td class="r num">' + (r.total != null ? gbp2(r.total) : '–') + '</td><td><a class="btn small ghost" href="' + sasUrl({ asin: r.asin, cog: r.total != null && r.qty ? Math.round(r.total / r.qty * 100) / 100 : null }) + '" target="_blank" rel="noopener" title="Opens SellerAmp: Buy Box price, fees and profit at this COG">SAS ↗</a> <button type="button" class="small ghost" data-prclear="' + prpScope(d, o).filter(l => l.asin === r.asin && l.decision === 'keep').map(l => l.key).join(',') + '" title="Takes this item out of the run (business supplies, personal buys…). Nothing is cancelled on Amazon and it won\'t go to your sheet.">Remove</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="dim" style="margin:0">Nothing kept to finalise yet.</p>') +
    '<div class="row" style="gap:8px;align-items:center;margin-top:14px"><label for="prTab" class="dim" style="font-size:12.5px">Sheet tab</label><input id="prTab" value="' + esc(d.masterTab) + '" style="max-width:220px"></div>' +
    (!d.sheet ? '<p class="err">Your sheet isn\'t connected yet: menu › Sheet setup.</p>' : '') +
    '</div><div class="prep-foot"><button type="button" class="ghost" data-prstep="4">‹ List</button>' + (rows.length && d.sheet ? '<button type="button" class="primary" data-prfinal>Add ' + plural(rows.length, 'row') + ' to ' + esc(d.masterTab) + '</button>' : '') + '</div></section>';
}
document.addEventListener('click', async e => {
  const o = PRP(); const d = o.data; let t;
  if ((t = e.target.closest('[data-prstep]'))) { o.step = +t.dataset.prstep; if (o.step === 5) o.final = null; render(); window.scrollTo({ top: 0 }); return; }
  if ((t = e.target.closest('[data-prsync]'))) { const ids = t.dataset.prsync.split(',').filter(Boolean); o.syncing = true; render();
    try { await api('POST', '/api/sync-request', { accountIds: ids }); toast('Re-reading orders on ' + plural(ids.length, 'account') + '. The COG updates as each profile finishes.'); } catch (x) { o.syncing = false; toast(x.message); render(); return; }
    let n = 0; const iv = setInterval(async () => { n++; try { o.data = await api('GET', '/api/prep'); } catch (x) { } if (n >= 20) { clearInterval(iv); o.syncing = false; } if (UI.view === 'prep') render(); }, 15000); return; }
  if ((t = e.target.closest('[data-pracct]'))) { o.accts ||= new Set(); const id = t.dataset.pracct; if (!id) o.accts.clear(); else if (o.accts.has(id)) o.accts.delete(id); else o.accts.add(id); o.sel.clear(); o.final = null; render(); return; }
  if ((t = e.target.closest('[data-prwhen]'))) { o.when = t.dataset.prwhen; o.sel.clear(); o.final = null; render(); return; }
  if ((t = e.target.closest('[data-prday]'))) { o.when = 'day'; o.day = t.dataset.prday; o.sel.clear(); o.final = null; render(); return; }
  if ((t = e.target.closest('[data-prretry]'))) { // failed cancels go back to HubAIO
    const all = t.dataset.prretry === 'all'; t.disabled = true;
    try { const r = await api('POST', '/api/prep/retry', { keys: all ? [] : [t.dataset.prretry] }); toast(r.queued ? plural(r.queued, 'cancel') + ' sent to HubAIO again on ' + plural(r.accounts, 'account') + '. Each runs when that profile next opens.' : 'Nothing left to retry'); } catch (err) { toast(err.message); t.disabled = false; }
    prpLoad(true); return;
  }
  if ((t = e.target.closest('[data-prdec]'))) {
    const key = t.dataset.key; const dec = t.dataset.prdec; const l = d && d.lines.find(x => x.key === key); const next = l && l.decision === dec && !l.action ? null : dec;
    if (l) { l.decision = next; if (next !== 'cancel' && l.action && ['queued'].includes(l.action.status)) l.action = null; } render();
    try { await api('POST', '/api/prep/decide', { keys: [key], decision: next }); } catch (err) { toast(err.message); } prpLoad(true); return;
  }
  if ((t = e.target.closest('[data-prbulk]'))) {
    const keys = [...o.sel]; const dec = t.dataset.prbulk || null; o.sel.clear();
    try { await api('POST', '/api/prep/decide', { keys, decision: dec }); toast(plural(keys.length, 'line') + (dec ? ' marked ' + (dec === 'keep' ? 'Keep' : 'Cancel') : ' undecided')); } catch (err) { toast(err.message); } prpLoad(true); return;
  }
  if ((t = e.target.closest('[data-prclear]'))) {
    const keys = t.dataset.prclear.split(',').filter(Boolean); o.sel.clear(); o.final = null; try { const r = await api('POST', '/api/prep/clear', { keys }); toast(plural(r.cleared, 'line') + ' cleared from the run', 'Undo', async () => { try { await api('POST', '/api/prep/unclear', { keys }); toast('Put back in the run'); } catch (err) { toast(err.message); } prpLoad(true); }); } catch (err) { toast(err.message); } prpLoad(true); return;
  }
  if (e.target.closest('[data-prprices]')) {
    const asins = [...new Set(prpScope(d, o).map(l => l.asin))]; o.pricing = true; render();
    try { const r = await api('POST', '/api/prep/prices', { asins }); for (const [a, v] of Object.entries(r.items)) if (d.items[a]) Object.assign(d.items[a], v); toast('Prices and fees for ' + plural(Object.keys(r.items).length, 'item') + (r.feeErrors ? ' (' + r.feeErrors + ' without a fee estimate)' : '')); }
    catch (err) { toast(err.message); } o.pricing = false; render(); return;
  }
  if (e.target.closest('[data-prcancel]')) {
    const list = prpScope(d, o).filter(l => l.decision === 'cancel' && !l.action && l.cancellable); const by = {}; for (const l of list) (by[l.account || l.accountId] ||= []).push(l);
    drawer('Cancel ' + plural(list.length, 'line'), '<p style="margin-top:0">HubAIO will cancel these in each account\'s profile, one item per order, and check each one. Nothing else in those orders is touched.</p>' +
      Object.entries(by).map(([a, ls]) => '<h3 style="margin:14px 0 6px;font-size:14px">' + esc(a) + '</h3>' + ls.map(l => '<div style="font-size:13px;padding:6px 0;border-top:1px solid var(--line)"><span class="num">' + esc(l.orderId) + '</span> · ' + esc(l.asin) + ' ×' + l.qty + ' <span class="dim">' + esc(String(l.title).slice(0, 50)) + '</span></div>').join('')).join(''),
      '<button type="button" data-close>Back</button><button type="button" class="primary danger" id="prCancelGo">Cancel ' + plural(list.length, 'line') + '</button>');
    $('prCancelGo').onclick = async () => { $('prCancelGo').disabled = true; try { const r = await api('POST', '/api/prep/cancel', { keys: list.map(l => l.key) }); closeDrawer(); toast(plural(r.queued, 'cancel') + ' sent to HubAIO on ' + plural(r.accounts, 'account')); } catch (err) { toast(err.message); $('prCancelGo').disabled = false; } prpLoad(true); };
    return;
  }
  if ((t = e.target.closest('[data-prlist]'))) {
    const preview = t.dataset.prlist === 'check'; const items = prpNeeds(d, o).filter(n => n.price > 0 && (preview || (o.listRes[n.asin] && o.listRes[n.asin].preview && ['ACCEPTED', 'VALID'].includes(o.listRes[n.asin].status)))).map(n => ({ asin: n.asin, sku: n.sku, price: n.price, dg: n.dg, ptc: n.ptc, batteries: n.batteries, maxQty: n.maxQty || null, title: n.title }));
    if (!preview && !confirm('List ' + plural(items.length, 'item') + ' on Amazon now?')) return;
    o.listBusy = true; render();
    try { const r = await api('POST', '/api/sp/offers', { mkt: 'uk', preview, items }); for (const x of r.results) o.listRes[x.asin] = { ...x, preview }; const ok = r.results.filter(x => x.status === 'ACCEPTED' || x.status === 'VALID').length;
      toast(preview ? ok + ' of ' + r.results.length + ' would be accepted' : plural(ok, 'item') + ' listed' + (ok < r.results.length ? ', ' + (r.results.length - ok) + ' need a look' : '')); }
    catch (err) { toast(err.message); } o.listBusy = false; if (!preview) await prpLoad(true); else render(); return;
  }
  if (e.target.closest('[data-prfinal]')) {
    const b = e.target.closest('[data-prfinal]'); b.disabled = true; b.textContent = 'Adding…';
    try { const r = await api('POST', '/api/prep/finalise', { keys: prpScope(d, o).filter(l => l.decision === 'keep').map(l => l.key) }); toast(plural(r.added, 'row') + ' added to ' + r.tab + (r.skipped ? ' (' + r.skipped + ' already there)' : '')); o.final = null; o.step = 1; }
    catch (err) { toast(err.message); b.disabled = false; } prpLoad(true); return;
  }
});
document.addEventListener('change', async e => {
  const t = e.target; const o = PRP(); const d = o.data; if (!d) return;
  if (t.matches('[data-prsel]')) { if (t.checked) o.sel.add(t.dataset.prsel); else o.sel.delete(t.dataset.prsel); render(); }
  else if (t.matches('[data-prselall]')) { const L = prpScope(d, o); if (t.checked) L.forEach(l => o.sel.add(l.key)); else o.sel.clear(); render(); }

  else if (t.id === 'prDay') { if (t.value) { o.when = 'day'; o.day = t.value; } else o.when = 'all'; o.sel.clear(); o.final = null; render(); }
  else if (t.id === 'prVat') { d.vatReg = t.checked; render(); try { await api('POST', '/api/prep/opts', { vatReg: t.checked }); } catch (err) { toast(err.message); } }
  else if (t.id === 'prTab') { try { await api('POST', '/api/prep/opts', { masterTab: t.value }); d.masterTab = t.value.trim(); render(); } catch (err) { toast(err.message); } }
  else if (t.matches('[data-prf]')) {
    const asin = t.dataset.asin; const f = t.dataset.prf; const it = d.items[asin]; if (!it) return;
    const v = t.value.trim(); const body = { mkt: 'uk', asin }; body[f] = f === 'price' ? (v === '' ? '' : v.replace(/[£,]/g, '')) : v;
    try { await api('POST', '/api/sp/price', body); it.draft[f] = f === 'price' ? (v === '' ? null : +body.price) : f === 'maxQty' ? (v ? +v : null) : v; delete o.listRes[asin]; t.classList.remove('bad'); }
    catch (err) { toast(err.message); t.classList.add('bad'); }
  }
});

// ---------- Today: one list of everything to do today, from every part of the hub ----------
function dayItems() { // everything that needs you today, worst first: Today's list and the Today badge
  const items = []; const add = (sev, n, text, sub, view, btn, act) => { if (n) items.push({ sev, n, text, sub, view, btn, act }); };
  const mOut = S.mail ? (S.mail.out || 0) : 0; add('crit', mOut, plural(mOut, 'shop parcel') + ' out for delivery or ready to collect', 'codes and collection details', 'mout', 'Open');
  const lockSoon = rowsSns().filter(r => (r.subs || 0) > 0 && r.lock && daysTo(r.lock) >= 0 && daysTo(r.lock) <= 1);
  add('crit', lockSoon.length, plural(lockSoon.length, 'Subscribe & Save delivery') + ' to check before ' + (lockSoon.some(r => daysTo(r.lock) === 0) ? 'it locks today' : 'it locks tomorrow'), lockSoon.slice(0, 3).map(r => shortName(r.a) + ' .' + DOMS[r.k].tld).join(', '), 'sns', 'Review');
  if (S.me && !S.me.va) swLoad(); { const sa = SWT.data ? SWT.data.alerts || 0 : 0; add('warn', sa, plural(sa, 'product') + ' in stock with no sale in ' + (SWT.data ? SWT.data.noSaleDays : 14) + ' days', 'check the price is right', 'stockwatch', 'Review'); }
  const pd = S.prepDue || { orders: 0, total: 0 }; add('warn', pd.orders, plural(pd.orders, 'order') + ' arriving by tomorrow, not through a prep run yet', money(pd.total), 'prep', 'Prep run');
  add('warn', S.feedOpen || 0, plural(S.feedOpen || 0, 'price or promotion alert') + ' on your subscriptions', '', 'alerts', 'Alerts');
  const cogN = (S.cog || {}).pending || 0; add('warn', cogN, plural(cogN, 'COG') + ' waiting to go into STK', '', 'stk', 'STK COG');
  const fu = S.mail ? (S.mail.followUp || 0) : 0; add('warn', fu, plural(fu, 'shop order') + ' to follow up', 'overdue deliveries, cancellations and returns', 'emails', 'Follow up');
  if (S.mail && S.mail.owed) add('info', 1, money(S.mail.owed, 'GBP', 2) + ' owed back', plural(S.mail.owedN || 0, 'cancellation or return') + ' not refunded yet', 'morders', 'Orders');
  // arriving today with no delivery code found (codes come by category as well as value, so every order counts unless you've ticked "no code needed")
  const nc = noCodeToday(); add('crit', nc.length, plural(nc.length, 'order') + ' arriving today with no delivery code found', nc.slice(0, 3).map(p => shortName(S.accounts.get(p.accountId)) + ' .' + DOMS[p.domain].tld + ' · ' + String((p.items[0] || {}).title || p.orderId).slice(0, 28)).join(', '), null, 'Check', 'nocode');
  // auto-edits waiting because that account's browser profile isn't open: worst when the last day to edit is today or tomorrow
  const aew = (S.autoEditWait || []).filter(x => !x.seen || Date.now() - Date.parse(x.seen) > 10 * 60e3);
  const aewSoon = aew.filter(x => x.lock && daysTo(x.lock) <= 1);
  add(aewSoon.length ? 'crit' : 'warn', aew.length, plural(aew.reduce((t, x) => t + x.n, 0), 'auto-edit') + ' waiting: open ' + (aew.length === 1 ? 'this profile' : 'these profiles') + ' so HubAIO can do ' + (aew.reduce((t, x) => t + x.n, 0) === 1 ? 'it' : 'them'), aew.map(x => x.account + (x.lock ? ' (last day to edit ' + (daysTo(x.lock) === 0 ? 'TODAY' : daysTo(x.lock) === 1 ? 'tomorrow' : fmtDay(x.lock)) + ')' : '')).join(', '), 'accounts', 'Accounts');
  const aeb = S.autoEditBad || []; add('crit', aeb.length, plural(aeb.length, 'subscription') + ' to edit by hand (auto-edit couldn\'t)', [...new Set(aeb.map(x => x.account))].join(', '), null, 'Open', 'aebyhand');
  const accs = [...S.accounts.values()];
  const oldA = accs.filter(a => a.extVersion && verLt(a.extVersion, EXT_VERSION) && a.extSeen && Date.now() - Date.parse(a.extSeen) < 72 * 3600e3);
  add('warn', oldA.length, plural(oldA.length, 'profile') + ' on an older HubAIO: reload it to ' + EXT_VERSION, oldA.map(a => shortName(a) + ' v' + a.extVersion).join(', '), 'status', 'How');
  const soon = new Set(S.purchases.filter(p => !p.delivered && !p.cancelled && p.deliveryDate && daysTo(p.deliveryDate) >= 0 && daysTo(p.deliveryDate) <= 2).map(p => p.accountId + '|' + p.domain));
  const staleS = [...soon].map(k => { const [id, d] = k.split('|'); const a = S.accounts.get(id); const e = a && syncOf(a, d); const t = e && (e.ordersSyncedAt || e.syncedAt); return a && (!t || Date.now() - Date.parse(t) > 36 * 3600e3) ? { a, d, t } : null; }).filter(Boolean);
  add('warn', staleS.length, plural(staleS.length, 'account') + ' with deliveries due, not synced for over a day', staleS.slice(0, 4).map(x => shortName(x.a) + ' .' + DOMS[x.d].tld + (x.t ? ' ' + fmtAgo(x.t) : ' never')).join(', '), 'sns', 'Sync');
  const st = S.status; if (st && st.problems) add('crit', st.problems, plural(st.problems, 'problem') + ' to fix', 'something the hub depends on isn\'t working', 'status', 'Fix');
  if (!(S.me && S.me.va)) { dlLoad(); const held = DL.data ? (DL.data.heldTotal ?? (DL.data.held || []).length) : 0; add('warn', held, plural(held, 'OA deal') + ' held back: check the match', 'Claude wasn\'t sure it\'s the same item, so it didn\'t go to Discord', 'deals', 'Check'); }
  const order = { crit: 0, warn: 1, info: 2 }; return items.sort((a, b) => order[a.sev] - order[b.sev]);
}
function openByHand() { // the subscriptions auto-edit couldn't change: a link to each, and "Done" once you've edited it yourself
  const L = S.autoEditBad || [];
  const row = x => { const a = S.accounts.get(x.accountId); return '<div class="gs-row"><div class="gs-main"><div><b>' + esc(x.asin) + '</b> <span class="dim">· ' + esc(x.account || '') + ' · amazon.' + DOMS[x.domain || 'uk'].tld + '</span></div><div class="dim" style="font-size:12.5px">' + esc(x.message || x.status || '') + (x.lock ? ' · lock ' + esc(String(x.lock).slice(0, 10)) : '') + '</div></div>' +
    '<div class="gs-side"><a class="small btn ghost" href="' + snsUrl(x.domain || 'uk') + '" data-acct="' + esc(x.accountId) + '" target="_blank" rel="noopener noreferrer">Subscriptions ↗</a><button type="button" class="small ghost" data-handdone="' + x.id + '">Done</button></div></div>'; };
  drawer('Edit by hand · auto-edit couldn\'t', L.length ? '<p class="dim" style="margin:0 0 12px">Change the price on each yourself, then press Done to clear it.</p>' + L.map(row).join('') : '<p class="dim">Nothing left to edit by hand.</p>', L.length > 1 ? '<button type="button" class="primary" data-handdone="' + L.map(x => x.id).join(',') + '">All done</button>' : '');
}
function noCodeToday() { return (S.purchases || []).filter(p => S.accounts.has(p.accountId) && !p.cancelled && !p.delivered && !p.otp && !p.noCode && p.deliveryDate && daysTo(p.deliveryDate) === 0); }
function openNoCode() {
  const list = noCodeToday(); const AMZ = { uk: 'co.uk', de: 'de', fr: 'fr', it: 'it', es: 'es' };
  const row = p => { const a = S.accounts.get(p.accountId); const it = p.items[0] || {};
    return '<div class="gs-row"><div class="gs-main"><div><b>' + esc(String(it.title || 'Order').slice(0, 80)) + '</b>' + (p.items.length > 1 ? ' <span class="dim">+' + (p.items.length - 1) + ' more</span>' : '') + '</div><div class="dim" style="font-size:12.5px">' + esc(who(a)) + ' · amazon.' + AMZ[p.domain] + ' · ' + esc(p.orderId) + (p.total != null ? ' · ' + money(p.total, p.currency || 'GBP', 2) : '') + '</div></div>' +
      '<div class="gs-side"><a class="small btn ghost" href="https://www.amazon.' + AMZ[p.domain] + '/gp/your-account/order-details?orderID=' + encodeURIComponent(p.orderId) + '" data-acct="' + esc(p.accountId) + '" target="_blank" rel="noopener noreferrer">Open order ↗</a><button type="button" class="small ghost" data-nocode="' + p.id + '">No code needed</button></div></div>'; };
  drawer('Arriving today · no code found', list.length ? '<p class="dim" style="margin:0 0 12px">Amazon gives codes by category as well as value, so check each one. HubAIO looks for codes on every order arriving today or tomorrow; if one is listed here, it hasn\'t found one yet (profile closed, robot check, or the order doesn\'t get one).</p>' + list.map(row).join('') : '<p class="dim">Nothing left: every order arriving today has a code or is marked "no code needed".</p>', '<button type="button" class="primary" data-act="check-codes" data-today="1">Look for codes now</button>');
}
document.addEventListener('click', async e => {
  const y = e.target.closest('[data-ydact]'); if (y && y.dataset.ydact === 'nocode') { openNoCode(); return; }
  if (y && y.dataset.ydact === 'aebyhand') { openByHand(); return; }
  const bh = e.target.closest('[data-handdone]'); if (bh) { bh.disabled = true; const ids = bh.dataset.handdone.split(',').map(Number); await api('POST', '/api/sell/handdone', { ids }); S.autoEditBad = (S.autoEditBad || []).filter(x => !ids.includes(x.id)); toast(ids.length > 1 ? 'Cleared ' + ids.length : 'Cleared'); openByHand(); render(); return; }
  const b = e.target.closest('[data-nocode]'); if (!b) return; b.disabled = true;
  try { await api('POST', '/api/purchases/nocode', { id: +b.dataset.nocode, on: true }); const p = S.purchases.find(x => x.id === +b.dataset.nocode); if (p) p.noCode = true; toast('Marked: no code needed'); openNoCode(); render(); } catch (err) { toast(err.message); b.disabled = false; }
});
// a hub page broke in this browser: tell the hub (System status shows it), at most once per message per page load
(() => { const seen = new Set(); const rep = (msg, src) => { msg = String(msg || '').slice(0, 300); if (!msg || seen.has(msg) || !S.me || /ResizeObserver|Script error\.?$/i.test(msg)) return; seen.add(msg);
  fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ msg, src: String(src || '').slice(0, 200), view: UI.view, ver: HUB_VERSION }) }).catch(() => { }); };
  window.addEventListener('error', e => rep(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno));
  window.addEventListener('unhandledrejection', e => { const r = e.reason; if (r && r.status) return; rep(r && r.message ? r.message : r, 'promise'); }); })();
function yourDay() {
  const items = dayItems();
  return '<section class="panel yd"><div class="panel-hd"><h2>Do today</h2></div><div class="panel-bd">' +
    (items.length ? '<ul class="yd-list">' + items.map(x => '<li class="yd-' + x.sev + '"><span class="dot ' + (x.sev === 'info' ? 'idle' : x.sev) + '"></span><div class="yd-main"><b>' + x.text + '</b>' + (x.sub ? '<span class="dim">' + esc(x.sub) + '</span>' : '') + '</div><button type="button" class="small' + (x.sev === 'crit' ? ' primary' : '') + '" ' + (x.act ? 'data-ydact="' + x.act + '"' : 'data-view="' + x.view + '"') + '>' + x.btn + '</button></li>').join('') + '</ul>'
      : '<p class="dim" style="margin:0">Nothing else needs you right now.</p>') + '</div></section>';
}
function comingUp() { // the next 7 days from the calendar, one line per day
  const ev = calEvents(); const by = {}; for (const e of ev) { const d = daysTo(e.date); if (d >= 1 && d <= 7) (by[e.date] ||= []).push(e); }
  const days = Object.keys(by).sort();
  const line = l => { const locks = l.filter(e => e.type === 'lock'); const sns = l.filter(e => e.type === 'sns'); const del = l.filter(e => e.type === 'delivery' || e.type === 'code'); const codes = l.filter(e => e.type === 'code');
    return [locks.length ? '<span class="hot-t">S&amp;S locks · ' + esc(locks.map(e => shortName(e.a) + ' .' + DOMS[e.dom].tld).join(', ')) + '</span>' : '', del.length ? plural(del.reduce((n, e) => n + e.n, 0), 'delivery', 'deliveries') + (codes.length ? ' · ' + plural(codes.length, 'needs a code', 'need codes') : '') : '', sns.length ? plural(sns.length, 'S&S delivery', 'S&S deliveries') : ''].filter(Boolean).join('<br>'); };
  return '<section class="panel"><div class="panel-hd"><h2>Coming up this week</h2><button type="button" class="linkbtn" data-view="calendar">Calendar</button></div><div class="panel-bd">' +
    (days.length ? '<div class="cu-list">' + days.map(d => '<div class="cu-row"><span class="cu-d">' + new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short' }) + '<span class="dim">' + new Date(d + 'T12:00:00').getDate() + '</span></span><span>' + line(by[d]) + '</span></div>').join('') + '</div>' : '<p class="dim" style="margin:0">Nothing in the next 7 days yet.</p>') + '</div></section>';
}
function todayTiles() { // four numbers across the top of Today, each opens its page
  const dueToday = (S.purchases || []).filter(p => S.accounts.has(p.accountId) && !p.cancelled && !p.delivered && p.deliveryDate && daysTo(p.deliveryDate) === 0).length; const nc = noCodeToday().length;
  const held = DL.data ? (DL.data.heldTotal ?? (DL.data.held || []).length) : 0; const unl = RBO.data ? (RBO.data.unlogged || []).length : 0;
  const b = BIZ(); const mk = monthKey(); let amz = 0; for (const r of S.cardSpend || []) if (r.month === mk && S.accounts.has(r.acct)) amz += toGbp(r.total, r.currency); const spent = b.data ? b.data.spendThisMonth : amz;
  const t = (view, label, big, sub, cls) => '<button type="button" class="tt" data-view="' + view + '"><span class="dim">' + label + '</span><b>' + big + '</b><span class="tt-s ' + (cls || '') + '">' + sub + '</span></button>';
  return '<div class="today-tiles">' + t('codes', 'Deliveries today', dueToday, nc ? nc + ' with no code' : 'all have codes', nc ? 'crit-t' : 'ok-t') +
    t('alerts', 'Sub price drops', S.feedOpen || 0, (S.autoEditBad || []).length ? plural(S.autoEditBad.length, 'to edit by hand') : 'open alerts', (S.autoEditBad || []).length ? 'warn-t' : '') +
    t('deals', 'OA to check', held + unl, (held ? held + ' held' : '') + (held && unl ? ' · ' : '') + (unl ? plural(unl, 're-buy') + ' not logged' : '') || 'nothing waiting') +
    t('mover', 'Spent this month', money(spent), 'Overview') + '</div>';
}
function thisMonth() {
  const b = BIZ(); bizLoad(); const d = b.data;
  const mk = monthKey(); let amz = 0; for (const r of S.cardSpend || []) if (r.month === mk && S.accounts.has(r.acct)) amz += toGbp(r.total, r.currency);
  const spent = d ? d.spendThisMonth : amz; const owed = S.mail ? S.mail.owed || 0 : 0;
  return '<section class="panel"><div class="panel-hd"><h2>This month</h2><button type="button" class="linkbtn" data-view="mover">Overview</button></div><div class="panel-bd tm-figs">' +
    '<div><span class="dim">Spent</span><b>' + money(spent) + '</b></div><div><span class="dim">Owed back</span><b' + (owed ? ' class="warn-t"' : '') + '>' + money(owed, 'GBP', 2) + '</b></div></div></section>';
}

// ---------- search ----------
async function gSearch(q) {
  q = String(q || '').trim(); const body = r => '<form id="gsForm" class="row" style="gap:8px;margin:0 0 14px"><input id="gsQ" type="search" value="' + esc(q) + '" placeholder="ASIN, order no., tracking no., email, shop, SKU…" style="flex:1"><button type="submit" class="small primary">Search</button></form><div id="gsRes">' + r + '</div>';
  drawer('Search', body(q.length < 3 ? '<p class="dim">Type at least 3 characters.</p>' : '<p class="dim">Searching…</p>'), '<span class="dim" style="font-size:12.5px">Searches Amazon orders, other shops, Subscribe &amp; Save, OA, listings and accounts</span>');
  $('gsForm').onsubmit = e => { e.preventDefault(); gSearch($('gsQ').value); };
  if (q.length < 3) return; const i = $('gsQ'); i.focus(); i.setSelectionRange(q.length, q.length);
  let r; try { r = await api('GET', '/api/search?q=' + encodeURIComponent(q)); } catch (e) { $('gsRes').innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; }
  if (!$('gsRes') || $('gsQ').value.trim() !== q) return;
  $('gsRes').innerHTML = r.groups.length ? r.groups.map(g => '<div class="gs-group"><div class="gs-hd"><b>' + esc(g.title) + '</b> <span class="dim">' + g.rows.length + (g.rows.length >= 25 ? '+' : '') + '</span><button type="button" class="linkbtn" data-view="' + g.go + '" data-gsclose>Open page ›</button></div>' +
    g.rows.map(x => '<div class="gs-row"><div class="gs-main"><div><b>' + esc(x.title) + '</b></div><div class="dim" style="font-size:12.5px">' + esc(x.sub || '') + (x.date ? ' · ' + fmtDay(String(x.date).slice(0, 10)) : '') + '</div>' + (x.state || x.extra ? '<div style="font-size:12.5px">' + (x.state ? '<span class="cal-p brass">' + esc(x.state) + '</span> ' : '') + esc(x.extra || '') + '</div>' : '') + '</div>' +
      '<div class="gs-side">' + (x.total != null ? '<span class="num">' + money(x.total, x.currency || 'GBP', 2) + '</span>' : '') + (x.link ? '<a class="small btn ghost" href="' + esc(x.link) + '"' + (x.acct ? ' data-acct="' + esc(x.acct) + '"' : '') + ' target="_blank" rel="noopener noreferrer">Open ↗</a>' : '') + (x.mailOrder ? '<button type="button" class="small ghost" data-msrcgo="' + x.mailOrder + '">Emails</button>' : '') + '</div></div>').join('') + '</div>').join('')
    : '<p class="dim">Nothing found for “' + esc(q) + '”.</p>';
}
document.addEventListener('submit', e => { if (e.target.id === 'gSearchForm') { e.preventDefault(); gSearch($('gSearch').value); } });
document.addEventListener('click', async e => {
  if (e.target.closest('[data-gsearch]')) return gSearch('');
  if (e.target.closest('[data-gsclose]')) closeDrawer();
  const m = e.target.closest('[data-msrcgo]'); if (m) { closeDrawer(); MAILD().at = 0; await mailLoad(true); go('morders'); orderSrc(m.dataset.msrcgo); }
});
document.addEventListener('keydown', e => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !e.ctrlKey && !e.metaKey) { const i = $('gSearch'); if (i && i.offsetParent) { e.preventDefault(); i.focus(); } else { e.preventDefault(); gSearch(''); } } });

// ---------- Stock journey ----------
const JRN = () => (UI.jrn ||= { data: null, at: 0, busy: false, err: '', f: 'all', q: '' });
async function jrnLoad(force) { const o = JRN(); if (o.busy || (!force && Date.now() - o.at < 60000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/journey'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'journey') render(); }
function viewJourney() {
  const o = JRN(); jrnLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">Stock journey</h1><p class="page-sub">Everything you\'ve bought on Amazon in the last 60 days and where those units are now, from ordered to sold. Items sitting too long at one step are flagged so money tied up in stock is easy to spot.</p></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const T = d.totals; const q = o.q.trim().toLowerCase();
  const list = d.items.filter(i => (o.f === 'all' || (o.f === 'stuck' ? i.stuck.length : true)) && (!q || (i.title + ' ' + i.asin).toLowerCase().includes(q)));
  const figs = '<section class="figures" aria-label="Summary"><div class="figure lead"><span class="label">Bought (60 days)</span><span class="big">' + T.units + '</span><span class="note">units across ' + plural(T.asins, 'item') + '</span></div><div class="figure"><span class="label">Still on the way</span><span class="big">' + T.ordered + '</span><span class="note">' + T.arrived + ' arrived, waiting to log</span></div><div class="figure"><span class="label">Logged for prep</span><span class="big">' + T.prep + '</span><span class="note">' + (d.seller ? 'Amazon stock from the Seller API, ' + fmtAgo(d.sellerAt) : 'connect the Seller API for the last steps') + '</span></div><div class="figure"><span class="label">Stuck</span><span class="big' + (T.stuck ? ' hot' : '') + '">' + T.stuck + '</span><span class="note">' + (T.tied ? '≈ ' + money(T.tied) + ' tied up' : 'nothing stuck') + '</span></div></section>';
  const cell = (n, warn) => '<td class="r num' + (warn ? ' hot-t' : '') + '">' + (n == null ? '<span class="dim">–</span>' : n || '<span class="dim">0</span>') + '</td>';
  const tbl = '<div class="tablewrap"><table class="pv-tbl jr-tbl"><thead><tr><th>Item</th><th class="r" title="Units bought in the last 60 days">Bought</th><th class="r">On the way</th><th class="r" title="Delivered, not logged for prep yet">Arrived</th><th class="r" title="Logged for prep (sent to your prep sheet)">Prep</th><th class="r" title="Inbound to Amazon (Seller API)">At Amazon</th><th class="r" title="Available to buy (Seller API)">Live</th><th class="r" title="Units sold, last 30 days">Sold 30d</th><th class="r">Unit cost</th></tr></thead><tbody>' +
    list.map(i => '<tr><td><div class="pv-title">' + esc(i.title || 'Item') + '</div><a class="num dim" href="https://www.amazon.co.uk/dp/' + i.asin + '" target="_blank" rel="noopener">' + i.asin + '</a>' + copyIco(i.asin) + (i.stuck.length ? i.stuck.map(s => '<div class="jr-stuck">⚠ ' + esc(s.text) + '</div>').join('') : '') + '</td>' + cell(i.bought) + cell(i.ordered) + cell(i.arrived, i.stuck.some(s => s.step === 'arrived')) + cell(i.prep, i.stuck.some(s => s.step === 'prep')) + cell(i.inbound) + cell(i.live, i.stuck.some(s => s.step === 'live')) + cell(i.sold30) + '<td class="r num">' + (i.unitCost != null ? money(i.unitCost, 'GBP', 2) : '–') + '</td></tr>').join('') + '</tbody></table></div>';
  const chips = '<div class="row" style="gap:8px;margin:0 0 12px;flex-wrap:wrap"><div class="cp-chips">' + [['all', 'All'], ['stuck', 'Stuck only']].map(([k, l]) => '<button type="button" class="cp-chip' + (o.f === k ? ' on' : '') + '" data-jrf="' + k + '">' + l + ' <span class="dim">' + (k === 'all' ? d.items.length : T.stuck) + '</span></button>').join('') + '</div><input id="jrQ" placeholder="Filter by title or ASIN" value="' + esc(o.q) + '" style="max-width:280px"></div>';
  return head + figs + '<section class="panel"><div class="panel-bd">' + chips + (list.length ? tbl : '<p class="dim" style="margin:0">' + (d.items.length ? 'Nothing matches.' : 'No Amazon orders in the last 60 days yet.') + '</p>') + '</div></section>';
}
document.addEventListener('click', e => { const f = e.target.closest('[data-jrf]'); if (f) { JRN().f = f.dataset.jrf; render(); } });
document.addEventListener('input', e => { if (e.target.id === 'jrQ') { JRN().q = e.target.value; clearTimeout(UI.jrT); UI.jrT = setTimeout(() => { render(); const i = $('jrQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } });

// ---------- System status ----------
const STS = () => (UI.sts ||= { data: null, at: 0, busy: false, err: '' });
async function stsLoad(force) { const o = STS(); if (o.busy || (!force && Date.now() - o.at < 30000)) return; o.busy = true; o.at = Date.now(); try { o.data = await api('GET', '/api/status'); o.err = ''; } catch (e) { o.err = e.message; } o.busy = false; if (UI.view === 'status') render(); }
function viewStatus() {
  const o = STS(); stsLoad(); const d = o.data;
  const head = '<div class="page-head"><div><h1 class="page-title">System status</h1><p class="page-sub">Everything the hub depends on, checked continuously. Problems also show on Today and in the weekly Discord summary.</p></div><div class="row"><button type="button" class="small" data-stsweb>Check website now</button><button type="button" class="small" data-stsrefresh>Refresh</button></div></div>';
  if (!d) return head + '<p class="dim">' + (o.err ? esc(o.err) : 'Loading…') + '</p>';
  const lab = { ok: 'OK', warn: 'Check', crit: 'Problem', info: 'Info' }; const cls = { ok: 'ok', warn: 'brass', crit: 'crit', info: 'idle' };
  const bad = d.checks.filter(c => c.state === 'crit').length, warn = d.checks.filter(c => c.state === 'warn').length;
  const top = '<div class="st-top"><span class="dot ' + (bad ? 'crit' : warn ? 'warn' : 'ok') + '"></span><b>' + (bad ? plural(bad, 'problem') + ' to fix' : warn ? plural(warn, 'thing') + ' to check' : 'Everything is working') + '</b></div>';
  const rows = '<section class="panel"><div class="panel-bd"><ul class="st-list">' + d.checks.map(c => '<li><span class="cal-p ' + cls[c.state] + '">' + lab[c.state] + '</span><div class="st-main"><div><b>' + esc(c.area) + '</b> · ' + esc(c.title) + '</div>' + (c.detail ? '<div class="dim" style="font-size:12.5px">' + esc(c.detail) + '</div>' : '') + '</div>' + (c.go ? '<button type="button" class="small ghost" data-view="' + c.go + '">Open</button>' : '') + '</li>').join('') + '</ul></div></section>';
  const ups = Object.entries(d.updaters || {});
  const upd = '<section class="panel"><div class="panel-hd"><h2>Auto-update</h2><span class="dim" style="font-size:12.5px">Latest HubAIO: v' + esc(d.latest || '?') + '</span></div><div class="panel-bd"><p style="margin-top:0">Run this once on each computer with HubAIO (your PC and laptop). It adds a small task that checks the hub at sign-in and every 3 hours and updates every HubAIO copy on that computer: the Multilogin folder and every Chrome profile. Open profiles switch to the new version by themselves within a few minutes; Multilogin profiles on their next start.</p>' +
    '<a class="btn primary small" href="/api/updater-installer" download>Download HubAIO-auto-update.zip</a><p class="dim" style="margin:8px 0 0;font-size:12.5px">Unzip it, then double-click <b>Set up auto-update.bat</b> inside (not as administrator). The scripts are plain files you can open in Notepad first.</p>' +
    (ups.length ? '<div class="tablewrap" style="margin-top:12px"><table class="pv-tbl"><thead><tr><th>Computer</th><th>Last check</th><th>Version</th><th>HubAIO folders</th><th>Result</th></tr></thead><tbody>' + ups.map(([n, u]) => '<tr><td><b>' + esc(n) + '</b></td><td>' + fmtAgo(u.at) + '</td><td class="num">' + esc(u.v || '–') + '</td><td class="num">' + (u.folders ?? '–') + '</td><td>' + (u.err ? '<span class="hot-t">' + esc(u.err) + '</span>' : u.updated ? 'Updated ' + u.updated : 'Up to date') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:10px 0 0">Not set up on any computer yet.</p>') + '</div></section>';
  const wk = '<section class="panel"><div class="panel-hd"><h2>Weekly Discord summary</h2></div><div class="panel-bd"><p style="margin-top:0">Every Monday morning: what you spent, money owed back, parcels on the way, Subscribe &amp; Save last days that week, stuck stock and anything here that needs fixing.</p><button type="button" class="small" data-wktest>Send this week\'s summary now</button></div></section>';
  const hubUp = !S.me.isAdmin ? '' : '<section class="panel"><div class="panel-hd"><h2>Update the hub</h2><span class="dim" style="font-size:12.5px">Running hub ' + HUB_VERSION + ' · HubAIO ' + EXT_VERSION + '</span></div><div class="panel-bd">' +
    '<p style="margin-top:0">Pick the <b>amazon-hub.zip</b> Claude sent you. The hub backs itself up, installs it, updates HubAIO on this server, and restarts. It\'s offline for about half a minute, then this page reloads on the new version. No PowerShell needed.</p>' +
    '<div class="row" style="gap:10px;flex-wrap:wrap"><input type="file" id="huFile" accept=".zip,application/zip"><button type="button" class="primary" id="huGo">Install update</button></div><p class="dim" id="huMsg" style="margin:10px 0 0"></p>' +
    '<p class="dim" style="margin:10px 0 0;font-size:12.5px">HubAIO in each browser restarts itself into the new version once its files are updated: on this server straight away, on your PC when the auto-updater next runs (every 3 hours, or run it now). It waits until it isn\'t in the middle of a job.</p></div></section>';
  return head + top + rows + hubUp + upd + wk;
}
document.addEventListener('click', async e => {
  if (!e.target.closest('#huGo')) return; const f = $('huFile') && $('huFile').files[0]; const msg = $('huMsg');
  if (!f) { msg.textContent = 'Pick the amazon-hub.zip first.'; return; }
  if (!/\.zip$/i.test(f.name)) { msg.textContent = 'That isn\'t a zip file.'; return; }
  const b = $('huGo'); b.disabled = true; msg.textContent = 'Uploading and installing ' + f.name + '…';
  try {
    const r = await fetch('/api/admin/update', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/zip' }, body: f });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || ('Update failed (' + r.status + ')'));
    msg.innerHTML = 'Installed <b>' + esc(j.version) + '</b>' + (j.hubaio ? ' and HubAIO on this server' : '') + '. Restarting… <span class="pulse"></span>';
    const t0 = Date.now(); await new Promise(r2 => setTimeout(r2, 6000));
    for (;;) { try { const h = await fetch('/api/health', { cache: 'no-store' }).then(x => x.json()); if (h.version === j.version) { msg.textContent = 'Back on ' + j.version + '. Reloading…'; setTimeout(() => location.reload(), 800); return; } } catch (err) { }
      if (Date.now() - t0 > 150000) { msg.innerHTML = 'The hub hasn\'t come back after 2½ minutes. On the VPS, run <b>Start-ScheduledTask AmazonHub-App</b> in PowerShell, or use the usual update line.'; b.disabled = false; return; }
      await new Promise(r2 => setTimeout(r2, 3000)); }
  } catch (err) { msg.textContent = err.message; b.disabled = false; }
});
document.addEventListener('click', async e => {
  if (e.target.closest('[data-stsrefresh]')) { STS().at = 0; return stsLoad(true); }
  const w = e.target.closest('[data-stsweb]'); if (w) { w.disabled = true; try { const r = await api('POST', '/api/status/web'); toast(r && r.ok ? 'Website is up (' + r.ms + ' ms)' : 'Website check: ' + ((r && r.err) || 'not checked yet')); } catch (err) { toast(err.message); } STS().at = 0; return stsLoad(true); }
  const t = e.target.closest('[data-wktest]'); if (t) { t.disabled = true; try { const r = await api('POST', '/api/weekly/test'); toast(r.ok ? 'Sent to your Discord' : 'Not sent: ' + (r.error || '')); } catch (err) { toast(err.message); } t.disabled = false; }
});
// back from Microsoft's sign-in page
(() => { const q = new URLSearchParams(location.search); const r = q.get('ms'); if (!r) return; history.replaceState(null, '', '/#emails');
  setTimeout(() => { UI.view = 'emails'; if (r === 'ok') toast('Signed in with Microsoft ✓ ' + (q.get('e') || '') + ' added. Reading the last 30 days now.'); else toast('Microsoft sign-in didn\'t finish: ' + (q.get('m') || 'unknown error')); try { MAILD().at = 0; mailLoad(true); render(); } catch (e) { } }, 1200); })();
// prices, cash and the recommendation for a stock-alert row
const swGbp = n => n == null ? '–' : '£' + Number(n).toFixed(2);
const swPrices = r => '<div style="font-size:12.5px;margin-top:4px">Your price <b>' + swGbp(r.myPrice) + '</b> · Buy Box <b>' + swGbp(r.buybox) + '</b>' + (r.myPrice != null && r.buybox != null && r.myPrice > r.buybox + 0.01 ? ' <span class="hot-t">(+' + swGbp(r.myPrice - r.buybox) + ')</span>' : '') + (r.cash != null ? ' · <span class="dim">' + swGbp(r.cash) + ' tied up</span>' : '') + '</div>';
const swRec = r => r.rec ? '<div style="font-size:12.5px;margin-top:4px"><span class="chip ' + ({ fix: 'crit', match: 'brass', cut: 'brass', hold: '' }[r.rec.kind] || '') + '" style="margin-right:6px">' + ({ fix: 'Fix', match: 'Reprice', cut: 'Lower', hold: 'Hold' }[r.rec.kind] || 'Tip') + '</span>' + esc(r.rec.text) + '</div>' : '';
const swCashLine = D => D.cashTied ? ' · <b>' + swGbp(D.cashTied) + '</b> cash tied up' + (D.noCog ? ' (' + D.noCog + ' without a cost)' : '') : '';
// Today: products in stock with no sale in 14 days, so pricing problems get looked at quickly
const swSas = r => 'https://sas.selleramp.com/sas/lookup?SasLookup%5Bsearch_term%5D=' + encodeURIComponent(r.asin) + (r.cog != null ? '&sas_cost_price=' + (+r.cog).toFixed(2) : '') + ((r.buybox ?? r.myPrice) != null ? '&sas_sale_price=' + (+(r.buybox ?? r.myPrice)).toFixed(2) : ''); // SellerAmp with your COG and the Buy Box filled in
const swTools = r => copyIco(r.asin) + ' <a class="small" href="' + esc(swSas(r)) + '" target="_blank" rel="noopener noreferrer" title="Open in SellerAmp">SAS ↗</a>';
function stockAlertPanel() {
  const D = SWT.data; if (!D || !D.alerts) return ''; const list = D.rows.filter(r => r.alert).sort((a, b) => (b.cash ?? -1) - (a.cash ?? -1) || b.available - a.available); /* most cash tied up first */ const units = list.reduce((n, r) => n + r.available, 0);
  const row = r => '<div style="padding:12px 0;border-top:1px solid var(--line,rgba(255,255,255,.08))"><div class="pv-title">' + esc(String(r.title || 'Item').slice(0, 80)) + '</div><a class="num dim" href="https://www.amazon.co.uk/dp/' + esc(r.asin) + '" target="_blank" rel="noopener noreferrer">' + esc(r.asin) + '</a> ' + swTools(r) + ' · <a class="dim" href="https://sellercentral.amazon.co.uk/myinventory/inventory?searchField=all&amp;searchTerm=' + esc(r.asin) + '" target="_blank" rel="noopener noreferrer">Check price</a> · <b>' + r.available + '</b> in stock · last sale ' + (r.sinceSale != null ? r.sinceSale + ' days ago' : '30+ days ago') + swPrices(r) + swRec(r) + '<div class="row" style="gap:6px;align-items:center;margin-top:6px;font-size:12.5px"><span class="dim">Re-alert me in</span><input type="number" min="1" max="365" value="' + (r.snoozeDays || 7) + '" data-swdays="' + esc(r.mkt + '|' + r.asin) + '" style="width:52px" aria-label="Re-alert in days"><span class="dim">days if no sales</span><button type="button" class="small ghost" data-swsnooze="' + esc(r.mkt + '|' + r.asin) + '">Set</button></div></div>';
  const hd = '<div class="panel-hd"><button type="button" id="swFold" aria-expanded="' + !SWT.fold + '" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:8px"><span aria-hidden="true" style="display:inline-block;transition:transform .15s;transform:rotate(' + (SWT.fold ? '-90' : '0') + 'deg)">▾</span><h2 style="margin:0">🧊 Stock not selling · ' + list.length + '</h2>' + (SWT.fold ? '<span class="dim" style="font-size:12.5px">' + units.toLocaleString('en-GB') + ' units</span>' : '') + '</button><button type="button" class="linkbtn" data-view="stockwatch">Stock health</button></div>';
  if (SWT.fold) return '<section class="panel">' + hd + '</section>';
  return '<section class="panel">' + hd + '<div class="panel-bd">' +
    '<p class="dim" style="margin:0 0 8px;font-size:13px">' + plural(list.length, 'product') + ' (' + units.toLocaleString('en-GB') + ' units) with no sale in ' + D.noSaleDays + ' days' + swCashLine(D) + '. Most cash tied up first: fix the price, then set when to be reminded again.</p>' +
    '<div>' + list.slice(0, 8).map(row).join('') + '</div>' +
    (list.length > 8 ? '<p style="margin:8px 0 0"><button type="button" class="linkbtn" data-view="stockwatch">See all ' + list.length + '</button></p>' : '') + '</div></section>';
}
// ---------- Monitors: the watchlist's shop pages for the VA (its own page at /monitors, which a Monitors VA login can open and nothing else) ----------
const MONV = { data: null, at: 0, busy: false };
async function monLoad() { if (MONV.busy || Date.now() - MONV.at < 60000) return; MONV.busy = true; MONV.at = Date.now(); try { MONV.data = await api('GET', '/api/monitors'); } catch (e) { MONV.data = { error: e.message, counts: {} }; } MONV.busy = false; render(); }
function viewMonitors() {
  monLoad(); const D = MONV.data; const c = D ? D.counts || {} : {};
  return '<div class="page-head"><div><h1 class="page-title">Monitors</h1><p class="dim" style="margin:6px 0 0;max-width:680px">Shop pages from the watchlist to add to the price monitor, with the alert price for each. Your VA works through them on the same page (a VA login with "Monitors page only" can open nothing else). Pages saved in HubAIO tick themselves, keep their alert price in step and post restocks and price drops to Discord.</p></div><a class="btn primary" href="/monitors">Open Monitors</a></div>' +
    '<section class="panel"><div class="panel-bd">' + (!D ? '<p class="dim">Loading…</p>' : D.error ? '<p class="hot-t">' + esc(D.error) + '</p>' : '<p style="margin:0">To do <b>' + (c.todo || 0) + '</b> · Added <b>' + (c.added || 0) + '</b> · Problem <b>' + (c.problem || 0) + '</b>' + (D.importedAt ? ' <span class="dim">· watchlist read ' + fmtAgo(D.importedAt) + '</span>' : ' <span class="dim">· watchlist not read yet</span>') + '</p>') + '</div></section>';
}
// ---------- Shipments: every FBA inbound shipment, what's in it, and when it was created, shipped and received at Amazon ----------
// ---------- Reimbursements: what Amazon owes you, found from your own Amazon reports ----------
const RBS = { data: null, busy: false, at: 0, tab: 'claims' };
async function rbLoad(force) { if (RBS.busy || (!force && Date.now() - RBS.at < 60000)) return; RBS.busy = true; RBS.at = Date.now(); try { RBS.data = await api('GET', '/api/reimb'); RBS.err = null; } catch (e) { RBS.err = e.message; } RBS.busy = false; if (UI.view === 'reimb') render(); }
function rbInv(c) { // the orders and invoice PDFs that back this claim
  const v = c.inv; if (!v) return '';
  const head = '<div style="font-size:12px;margin-top:4px" class="' + (v.ready ? 'ok-t' : 'warn-t') + '">' + (v.ready ? '✓ Invoices ready: ' : '⚠ Invoices: ') + v.units + ' of ' + v.need + ' units' + (v.orders.length ? ' from ' + v.orders.length + ' order' + (v.orders.length === 1 ? '' : 's') : '') + (v.why ? ' · ' + esc(v.why) : '') + '</div>';
  return head + (v.orders.length ? '<details style="font-size:12px"><summary class="dim" style="cursor:pointer">Show orders</summary><table class="pv-tbl" style="font-size:12px;margin-top:4px"><tbody>' + v.orders.map(o => '<tr><td style="white-space:nowrap">' + fmtDay(o.date) + '</td><td>' + esc(o.email || o.account) + '</td><td class="num">' + esc(o.orderId) + '</td><td class="r num">' + o.qty + ' unit' + (o.qty === 1 ? '' : 's') + '</td><td>' + (o.files.length ? o.files.map((id, i) => '<a href="/api/invoices/pdf?id=' + id + '" target="_blank" rel="noopener">PDF' + (o.files.length > 1 ? ' ' + (i + 1) : '') + '</a>').join(' ') : '<span class="warn-t">' + (o.state === 'none' ? 'Amazon has none' : 'not collected yet') + '</span>') + '</td></tr>').join('') + '</tbody></table></details>' : '');
}
function viewReimb() {
  if (!RBS.data) { rbLoad(); return '<div class="page-head"><h1 class="page-title">Reimbursements</h1></div><p class="dim">' + (RBS.err ? esc(RBS.err) : 'Loading…') + '</p>'; } rbLoad();
  const d = RBS.data, T = d.totals || {}; const g = v => v == null ? '–' : gbp2(v);
  const kindL = { shipment: 'Shipment short', warehouse: 'Lost / damaged at Amazon', underpaid: 'Paid below your cost' };
  const head = '<div class="page-head"><div><h1 class="page-title">Reimbursements</h1><p class="dim" style="margin:6px 0 0;max-width:720px">Found automatically from your Amazon reports every day: units missing from shipments, units Amazon lost or damaged and hasn\'t paid for, and reimbursements paid below your sourcing cost' + (d.exVat ? ' (ex VAT)' : '') + '. Amazon has no way to open a claim from outside Seller Central, so each one has its claim text ready: copy it, open Seller Central, paste. Claims close themselves when Amazon pays.</p></div>' +
    '<button type="button" class="ghost" id="rbSync"' + (d.busy ? ' disabled' : '') + '>' + (d.busy ? 'Reading Amazon\'s reports…' : 'Check now') + '</button></div>';
  const cards = '<div class="kpis" style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px">' + [['To claim', g(T.openOwed), T.open + ' item' + (T.open === 1 ? '' : 's')], ['Deadline within 7 days', String(T.dueSoon || 0), 'claim these first'], ['Paid by Amazon, last 90 days', g(T.paid90), '']].map(([l, v, s2]) => '<div class="panel" style="padding:12px 16px;min-width:180px"><div class="dim" style="font-size:12.5px">' + l + '</div><div style="font-size:22px;font-weight:600">' + v + '</div><div class="dim" style="font-size:12px">' + s2 + '</div></div>').join('') + '</div>';
  const when = '<p class="dim" style="font-size:12.5px">Amazon\'s reports last read: reimbursements ' + (d.at.reimb ? fmtAgo(d.at.reimb) : 'not yet') + ' · inventory ledger ' + (d.at.ledger ? fmtAgo(d.at.ledger) : 'not yet') + (d.err ? ' · <span class="warn-t">' + esc(d.err) + '</span>' : '') + '</p>';
  const tabs = '<div class="cp-chips" role="tablist" style="margin-bottom:10px">' + [['claims', 'To claim (' + (d.claims || []).length + ')'], ['late', 'Too late (' + (d.late || []).length + ')'], ['done', 'Claimed / ignored (' + (d.done || []).length + ')'], ['paid', 'Paid by Amazon']].map(([k, l]) => '<button type="button" class="cp-chip' + (RBS.tab === k ? ' on' : '') + '" data-rbtab="' + k + '" aria-pressed="' + (RBS.tab === k) + '">' + l + '</button>').join('') + '</div>';
  const claimRow = c => '<tr><td>' + esc(kindL[c.kind] || c.kind) + '<div class="dim" style="font-size:12px">' + esc(c.ref || '') + '</div></td><td>' + (c.asin ? esc(c.asin) + ' ' + copyIco(c.asin) : '') + '<div class="dim" style="font-size:12px">' + esc((c.title || '').slice(0, 60)) + '</div>' + (c.check ? '<div class="warn-t" style="font-size:12px;font-weight:600">⚠ ' + esc(c.check) + '</div>' : '') + rbInv(c) + '</td><td class="r num">' + c.qty + '</td>' +
    '<td class="r num">' + (c.kind === 'underpaid' ? g(c.paid) + ' <span class="dim">vs</span> ' : '') + g(c.cost) + '</td><td class="r num"><b>' + g(c.owed) + '</b></td><td class="r num' + (c.left != null && c.left <= 7 ? ' warn-t' : '') + '">' + (c.left == null ? '–' : c.left <= 0 ? 'window passed' : c.left + ' days') + '</td>' +
    '<td class="r" style="white-space:nowrap">' + (RBS.tab === 'late' ? '' : RBS.tab === 'claims' ? '<button type="button" class="small primary" data-rbclaim="' + esc(c.k) + '">Copy claim &amp; open Seller Central</button> <button type="button" class="small ghost" data-rbset="ignored" data-rbk="' + esc(c.k) + '">Ignore</button>' : '<span class="dim">' + esc(c.state) + '</span> <button type="button" class="small ghost" data-rbset="open" data-rbk="' + esc(c.k) + '">Reopen</button>') + '</td></tr>';
  const table = list => list.length ? '<table class="tbl"><thead><tr><th>What</th><th>Item</th><th class="r">Units</th><th class="r">Your cost / unit</th><th class="r">Owed</th><th class="r">Time left</th><th></th></tr></thead><tbody>' + list.map(claimRow).join('') + '</tbody></table>' : '<p class="dim">Nothing here.</p>';
  let body;
  if (RBS.tab === 'paid') body = (d.paid || []).length ? '<table class="tbl"><thead><tr><th>Approved</th><th>Reason</th><th>Item</th><th class="r">Units</th><th class="r">Per unit</th><th class="r">Total</th><th>Case</th></tr></thead><tbody>' + d.paid.map(r => '<tr><td>' + esc(r.approval || '') + '</td><td>' + esc(r.reason || '') + '</td><td>' + esc(r.asin || r.sku || '') + '<div class="dim" style="font-size:12px">' + esc((r.title || '').slice(0, 60)) + '</div></td><td class="r num">' + r.qty + '</td><td class="r num">' + g(r.unit) + '</td><td class="r num">' + g(r.total) + '</td><td>' + esc(r.caseId || '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="dim">No reimbursements in Amazon\'s report yet.</p>';
  else body = (RBS.tab === 'late' ? '<p class="dim" style="font-size:12.5px">Past Amazon\'s 60-day claim window, so Seller Central no longer lets you reconcile them. Kept here so you can see the leak: mostly short-received shipments from before the hub watched them.</p>' : '') + table(RBS.tab === 'done' ? d.done || [] : RBS.tab === 'late' ? d.late || [] : d.claims || []);
  return head + cards + when + tabs + '<section class="panel" style="overflow-x:auto">' + body + '</section>' +
    '<p class="dim" style="font-size:12.5px;margin-top:10px">Lost or damaged units are only listed once Amazon has had 30 days to pay for them itself. Most claims must be opened within 60 days (Amazon UK). Your cost comes from your purchases in the hub, so keep COG right and the "paid below cost" check stays accurate.</p>';
}
const SHP = { data: null, busy: false, open: new Set(), filter: 'open', at: 0 };
const shpStatus = s => { const st = String(s || '').toUpperCase(); const lab = { WORKING: 'Being created', READY_TO_SHIP: 'Ready to ship', SHIPPED: 'Shipped', IN_TRANSIT: 'In transit', DELIVERED: 'Delivered to Amazon', CHECKED_IN: 'Checked in', RECEIVING: 'Receiving', CLOSED: 'Closed', CANCELLED: 'Cancelled', DELETED: 'Deleted', ERROR: 'Error' }[st] || st.replace(/_/g, ' ').toLowerCase();
  const cls = st === 'CLOSED' ? 'ok' : /DELIVERED|CHECKED_IN|RECEIVING/.test(st) ? 'brass' : /CANCELLED|DELETED|ERROR/.test(st) ? 'crit' : ''; return '<span class="chip ' + cls + '">' + esc(lab) + '</span>'; };
const shpWhen = iso => iso ? fmtDay(String(iso).slice(0, 10)) + (String(iso).length > 10 ? ' <span class="dim">' + esc(new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })) + '</span>' : '') : '<span class="dim">–</span>';
async function shpLoad(force) { if (SHP.busy || (!force && Date.now() - SHP.at < 60000)) return; SHP.busy = true; SHP.at = Date.now(); try { SHP.data = await api('GET', '/api/shipments'); SHP.err = null; } catch (e) { SHP.err = e.message; SHP.data = SHP.data || { status: { error: e.message }, shipments: [] }; } SHP.busy = false; render(); }
function viewShipments() {
  if (!SHP.data) { shpLoad(); return '<div class="page-head"><h1 class="page-title">Shipments</h1></div><p class="dim">Loading…</p>'; } shpLoad();
  const st = SHP.data.status || {}; const all = SHP.data.shipments || [];
  const closed = s => /CLOSED|CANCELLED|DELETED/.test(String(s.status).toUpperCase());
  const list = all.filter(s => SHP.filter === 'all' || (SHP.filter === 'open' ? !closed(s) : closed(s)));
  const head = '<div class="page-head"><div><h1 class="page-title">Shipments</h1><p class="dim" style="margin:6px 0 0;max-width:680px">Your FBA shipments from Amazon: when each was created, shipped, arrived at Amazon and was fully received, and what\'s in it. Checked every 30 minutes; new shipments and arrivals are posted to your Discord.</p></div>' +
    '<button type="button" class="ghost" id="shpSync">Check now</button></div>';
  const line = '<p class="dim" style="margin:0 0 12px;font-size:13px">' + (!st.set ? 'Add your Amazon seller app in Settings › Amazon Seller to read shipments.' : 'Last read ' + (st.at ? fmtAgo(st.at) : 'never') + (st.error ? ' · <span class="hot-t">' + esc(st.error) + '</span>' : '')) + '</p>';
  const seg = '<div class="seg" role="tablist" style="margin:0 0 12px">' + [['open', 'Open (' + all.filter(s => !closed(s)).length + ')'], ['closed', 'Closed'], ['all', 'All (' + all.length + ')']].map(([k, l]) => '<button type="button" data-shpf="' + k + '" class="' + (SHP.filter === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>';
  const rows = list.map(s => { const op = SHP.open.has(s.id); const units = s.unitsReceived != null ? '<span style="color:' + (s.unitsReceived < s.unitsShipped && /CLOSED/.test(s.status) ? 'var(--crit,#d9534f)' : 'inherit') + '">' + s.unitsReceived + '</span> / ' + s.unitsShipped : String(s.unitsShipped);
    return '<tr data-shpopen="' + esc(s.id) + '" style="cursor:pointer"><td><div class="pv-title">' + esc(s.name || s.id) + '</div><span class="num dim">' + esc(s.id) + (s.fc ? ' → ' + esc(s.fc) : '') + '</span></td><td>' + shpStatus(s.status) + '</td><td>' + shpWhen(s.created) + '</td><td>' + shpWhen(s.shippedAt) + '</td><td>' + shpWhen(s.arrivedAt) + '</td><td>' + shpWhen(s.closedAt) + '</td><td class="r num">' + s.skus + '</td><td class="r num" title="received / shipped">' + units + '</td><td class="dim">' + (op ? '▾' : '▸') + '</td></tr>' +
      (op ? '<tr><td colspan="9" style="background:var(--bg-2,rgba(255,255,255,.03))"><table class="pv-tbl"><thead><tr><th>Product</th><th>SKU</th><th class="r">Shipped</th><th class="r">Received</th></tr></thead><tbody>' + s.items.map(i => '<tr><td><div class="pv-title">' + esc(i.title || 'Item') + '</div>' + (i.asin ? '<a class="num dim" href="https://www.amazon.co.uk/dp/' + esc(i.asin) + '" target="_blank" rel="noopener noreferrer">' + esc(i.asin) + '</a>' : '') + '</td><td class="num dim">' + esc(i.sku) + '</td><td class="r num">' + i.shipped + '</td><td class="r num"' + (i.received != null && i.received < i.shipped && /CLOSED/.test(s.status) ? ' style="color:var(--crit,#d9534f)"' : '') + '>' + (i.received == null ? '–' : i.received) + '</td></tr>').join('') + '</tbody></table>' +
        (s.events.length ? '<p class="dim" style="font-size:12px;margin:8px 0 0">' + s.events.map(e => esc(e.status.replace(/_/g, ' ').toLowerCase()) + ' ' + esc(fmtDay(e.at.slice(0, 10))) + ' ' + esc(new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))).join(' → ') + '</p>' : '') + '</td></tr>' : ''); }).join('');
  return head + line + seg + '<section class="panel"><div class="panel-bd">' + (list.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Shipment</th><th>Status</th><th>Created</th><th>Shipped</th><th>Arrived at Amazon</th><th>Closed</th><th class="r">SKUs</th><th class="r">Units</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="dim" style="font-size:12px;margin:10px 0 0">Dates are when the hub first saw each status (it checks every 30 minutes). Shipments from before this update only show what was already known.</p>' : '<div class="empty"><strong>No shipments here</strong><span>Try All.</span></div>') + '</div></section>';
}
// ---------- Stock health: everything in FBA stock, and alerts for products with no sales in 14 days ----------
const SWT = { data: null, busy: false, at: 0, q: '', fold: (() => { try { return localStorage.getItem('hub_sw_fold') === '1'; } catch (e) { return false; } })() };
async function swLoad(force) { if (SWT.busy || (!force && Date.now() - SWT.at < 60000)) return; SWT.busy = true; SWT.at = Date.now(); try { SWT.data = await api('GET', '/api/stockwatch'); SWT.err = null; } catch (e) { SWT.err = e.message; SWT.data = SWT.data || { rows: [], alerts: 0, snoozed: 0, noSaleDays: 14, salesReady: false }; } SWT.busy = false; render(); }
function viewStockwatch() {
  if (!SWT.data) { swLoad(); return '<div class="page-head"><h1 class="page-title">Stock health</h1></div><p class="dim">Loading…</p>'; } swLoad();
  const D = SWT.data; const N = D.noSaleDays; const rows = D.rows;
  const prod = r => '<div class="pv-title">' + esc(r.title || 'Item') + '</div><a class="num dim" href="https://www.amazon.co.uk/dp/' + esc(r.asin) + '" target="_blank" rel="noopener noreferrer">' + esc(r.asin) + '</a> ' + swTools(r) + (r.mkt !== 'uk' ? ' <span class="dim">' + esc((DOMS[r.mkt] || {}).code || r.mkt) + '</span>' : '');
  const last = r => r.sinceSale != null ? (r.sinceSale === 0 ? 'today' : r.sinceSale + ' day' + (r.sinceSale === 1 ? '' : 's') + ' ago') : '<span class="dim">none in 30+ days</span>';
  const head = '<div class="page-head"><div><h1 class="page-title">Stock health</h1><p class="dim" style="margin:6px 0 0;max-width:680px">Everything you hold in FBA, with when it last sold. Products in stock for ' + N + '+ days with no sale in ' + N + ' days are flagged and posted to Discord once. Set "re-alert me in N days" to review them again later; a sale clears the alert.</p></div></div>';
  const line = (D.salesReady ? '' : '<p class="hot-t" style="margin:0 0 8px;font-size:13px">Waiting for the first sales sync from Amazon (hourly) before anything is flagged.</p>') + '<p class="dim" style="margin:0 0 12px;font-size:13px">Stock ' + (D.invAt ? fmtAgo(D.invAt) : '–') + ' · sales ' + (D.salesAt ? fmtAgo(D.salesAt) : '–') + ' · alert after <input id="swDays" type="number" min="3" max="90" value="' + N + '" style="width:60px" aria-label="Days with no sales before an alert"> days with no sales <button type="button" class="small ghost" id="swDaysSet">Set</button></p>';
  const alerts = rows.filter(r => r.alert), snoozed = rows.filter(r => r.snoozedUntil);
  const snoozeCell = r => '<div class="row" style="gap:6px;align-items:center;flex-wrap:nowrap"><span class="dim" style="font-size:12.5px;white-space:nowrap">Re-alert me in</span><input type="number" min="1" max="365" value="' + (r.snoozeDays || 7) + '" data-swdays="' + esc(r.mkt + '|' + r.asin) + '" style="width:56px" aria-label="Days"><span class="dim" style="font-size:12.5px;white-space:nowrap">days if no sales</span><button type="button" class="small" data-swsnooze="' + esc(r.mkt + '|' + r.asin) + '">Set</button></div>';
  const alertBox = '<section class="panel"><div class="panel-hd"><h2>🧊 Stock alerts' + (alerts.length ? ' · ' + alerts.length : '') + '</h2><span class="dim" style="font-size:12.5px">no sales in ' + N + ' days' + swCashLine(D) + '</span></div><div class="panel-bd">' +
    (alerts.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Product</th><th class="r">In stock</th><th class="r">Inbound</th><th>Last sale</th><th class="r">Sold 30d</th><th></th></tr></thead><tbody>' + alerts.slice().sort((a, b) => (b.cash ?? -1) - (a.cash ?? -1) || b.available - a.available).map(r => '<tr id="sw-' + esc(r.asin) + '"><td>' + prod(r) + swPrices(r) + swRec(r) + '</td><td class="r num"><b>' + r.available + '</b></td><td class="r num">' + (r.inbound || '–') + '</td><td>' + last(r) + '</td><td class="r num">' + r.sold30 + '</td><td>' + snoozeCell(r) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="dim" style="margin:0">Nothing flagged: everything in stock has sold in the last ' + N + ' days (or arrived recently).</p>') +
    (snoozed.length ? '<h3 style="font-size:13px;margin:16px 0 6px">Waiting to re-alert (' + snoozed.length + ')</h3>' + snoozed.map(r => '<div class="row" style="gap:8px;align-items:center;margin:4px 0;font-size:13px"><span style="flex:1">' + esc(String(r.title || r.asin).slice(0, 70)) + ' <span class="num dim">' + esc(r.asin) + '</span> · ' + r.available + ' in stock</span><span class="dim">re-alert ' + fmtDay(r.snoozedUntil.slice(0, 10)) + ' if no sales</span><button type="button" class="small ghost" data-swclear="' + esc(r.mkt + '|' + r.asin) + '">Cancel</button></div>').join('') : '') + '</div></section>';
  const q = SWT.q.trim().toLowerCase(); const shown = rows.filter(r => !q || (r.title + ' ' + r.asin + ' ' + r.skus.join(' ')).toLowerCase().includes(q));
  const chip = r => r.alert ? '<span class="chip crit">No sales ' + N + 'd</span>' : r.snoozedUntil ? '<span class="chip brass">Re-alert ' + fmtDay(r.snoozedUntil.slice(0, 10)) + '</span>' : r.available <= 0 ? '<span class="chip">Out of stock</span>' : r.sinceSale != null && r.sinceSale < N ? '<span class="chip ok">Selling</span>' : '<span class="chip">Recently arrived</span>';
  const allBox = '<section class="panel"><div class="panel-hd"><h2>All stock · ' + rows.length + '</h2><input id="swQ" value="' + esc(SWT.q) + '" placeholder="Filter by title, ASIN or SKU" style="max-width:260px" aria-label="Filter stock"></div><div class="panel-bd"><div class="tablewrap"><table class="pv-tbl"><thead><tr><th>Product</th><th class="r">In stock</th><th class="r">Inbound</th><th class="r">Sold 14d</th><th class="r">Sold 30d</th><th>Last sale</th><th>Status</th></tr></thead><tbody>' +
    shown.map(r => '<tr><td>' + prod(r) + '</td><td class="r num">' + r.available + '</td><td class="r num">' + (r.inbound || '–') + '</td><td class="r num">' + r.sold14 + '</td><td class="r num">' + r.sold30 + '</td><td>' + last(r) + '</td><td>' + chip(r) + '</td></tr>').join('') + '</tbody></table></div></div></section>';
  return head + line + alertBox + allBox;
}
document.addEventListener('click', async e => {
  let t;
  if (UI.view === 'reimb') {
    const t = e.target;
    if (t.closest('#rbSync')) { try { await api('POST', '/api/reimb/sync'); toast('Reading Amazon\'s reports. This can take a few minutes.'); RBS.data.busy = true; render(); let n = 0; const iv = setInterval(async () => { n++; await rbLoad(true); if ((RBS.data && !RBS.data.busy) || n > 40) clearInterval(iv); }, 15000); } catch (x) { toast(x.message); } return; }
    const tb = t.closest('[data-rbtab]'); if (tb) { RBS.tab = tb.dataset.rbtab; render(); return; }
    const cl = t.closest('[data-rbclaim]'); if (cl) { const c = (RBS.data.claims || []).find(x => x.k === cl.dataset.rbclaim); if (!c) return;
      try { await navigator.clipboard.writeText(c.text); } catch (x) { }
      window.open('https://sellercentral.amazon.co.uk/help/hub/support', '_blank', 'noopener');
      try { await api('POST', '/api/reimb/close', { k: c.k, state: 'claimed' }); } catch (x) { } toast('Claim text copied: paste it into the case in Seller Central. Marked as claimed.'); await rbLoad(true); return; }
    const sv = t.closest('[data-rbset]'); if (sv) { try { await api('POST', '/api/reimb/close', { k: sv.dataset.rbk, state: sv.dataset.rbset }); await rbLoad(true); } catch (x) { toast(x.message); } return; }
  }
  if (UI.view === 'shipments') {
    if (e.target.closest('#shpSync')) { const b = e.target.closest('#shpSync'); b.disabled = true; b.textContent = 'Checking…'; try { const r = await api('POST', '/api/cog/inbound-sync', {}); toast(plural(r.shipments || 0, 'shipment') + ' read from Amazon'); } catch (x) { toast(x.message); } shpLoad(true); return; }
    if ((t = e.target.closest('[data-shpf]'))) { SHP.filter = t.dataset.shpf; render(); return; }
    if ((t = e.target.closest('[data-shpopen]')) && !e.target.closest('a')) { const id = t.dataset.shpopen; if (SHP.open.has(id)) SHP.open.delete(id); else SHP.open.add(id); render(); return; }
  }
  if (UI.view === 'today' && e.target.closest('#swFold')) { SWT.fold = !SWT.fold; try { localStorage.setItem('hub_sw_fold', SWT.fold ? '1' : '0'); } catch (x) { } render(); return; }
  if (UI.view === 'stockwatch' || UI.view === 'today') {
    if ((t = e.target.closest('[data-swsnooze]'))) { const k = t.dataset.swsnooze; const [mkt, asin] = k.split('|'); const inp = document.querySelector('[data-swdays="' + k + '"]'); try { SWT.data = await api('POST', '/api/stockwatch/snooze', { mkt, asin, days: inp ? inp.value : 7 }); toast('Re-alert in ' + (inp ? inp.value : 7) + ' days if it doesn\'t sell'); } catch (x) { toast(x.message); } render(); return; }
    if ((t = e.target.closest('[data-swclear]'))) { const [mkt, asin] = t.dataset.swclear.split('|'); try { SWT.data = await api('POST', '/api/stockwatch/snooze', { mkt, asin, clear: true }); } catch (x) { toast(x.message); } render(); return; }
    if (e.target.closest('#swDaysSet')) { try { SWT.data = await api('POST', '/api/stockwatch/days', { days: $('swDays').value }); toast('Alerts after ' + SWT.data.noSaleDays + ' days with no sales'); } catch (x) { toast(x.message); } render(); return; }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'swQ') { SWT.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('swQ'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } } });
// ---------- Tracking: every order of one product (ASIN), and the parcels HubAIO reads for the ones you tick ----------
const TRK = { q: '', filter: 'all', data: null, sel: new Set(), busy: false, err: '', poll: null, modal: null };
const trkKey = o => o.accountId + '|' + o.domain + '|' + o.orderId;
function trkStatusHtml(t) {
  if (!t || t.state === 'none') return '<span class="dim">Not fetched</span>';
  if (t.state === 'waiting') return '<span class="chip brass">Waiting for the browser…</span>';
  if (t.state === 'noreply') return '<span class="chip crit">No reply — try again</span>';
  if (t.state === 'failed') return '<span class="chip crit">Failed: ' + esc(String(t.reason || 'unknown').replace(/_/g, ' ')) + '</span>';
  const units = '<b style="color:' + (t.match ? 'var(--ok,#3fa66b)' : 'var(--crit,#d9534f)') + '">' + t.inParcels + '/' + t.ordered + ' units</b>';
  return plural(t.parcels, 'parcel') + (t.lastDelivered ? ' · ' + esc(t.lastDelivered) : '') + ' · ' + units +
    (t.errors ? ' <span class="dim">(' + t.errors + ' couldn\'t be read)</span>' : '') + (t.parcelTotal > t.parcels ? ' <span class="dim">(only ' + t.parcels + ' of ' + t.parcelTotal + ' read — fetch again)</span>' : '');
}
function trkDelivPill(o) {
  if (o.cancelled) return '<span class="chip crit">Cancelled</span>';
  if (o.delivered) return '<span class="chip ok">Delivered</span>';
  return '<span class="chip brass">' + (o.deliveryDate ? 'Arriving ' + fmtDay(o.deliveryDate) : 'Not delivered') + '</span>';
}
function viewTracking() {
  const D = TRK.data; const os = D ? D.orders : [];
  const head = '<div class="page-head"><div><h1 class="page-title">Tracking</h1><p class="dim" style="margin:6px 0 0;max-width:680px">Every order of one product across your accounts. Tick orders and HubAIO reads their parcels from Amazon in each account\'s own profile: carrier, tracking number, update history and delivery time, and whether the units add up.</p></div></div>';
  const bar = '<section class="panel"><div class="panel-bd"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">' +
    '<input id="trkQ" value="' + esc(TRK.q) + '" placeholder="ASIN or Amazon product link" style="flex:1;min-width:260px" aria-label="ASIN or Amazon product link">' +
    '<select id="trkF" aria-label="Status filter">' + [['all', 'All'], ['undelivered', 'Undelivered only'], ['delivered', 'Delivered only']].map(([v, l]) => '<option value="' + v + '"' + (TRK.filter === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
    '<button type="button" class="primary" id="trkGo"' + (TRK.busy ? ' disabled' : '') + '>Find orders</button></div>' +
    (TRK.err ? '<p class="err" style="margin:8px 0 0">' + esc(TRK.err) + '</p>' : '') +
    (D ? '<p class="dim" style="margin:8px 0 0">' + plural(os.length, 'order') + ' for <span class="num">' + esc(D.asin) + '</span> · ' + D.withTracking + ' with saved tracking</p>' : '') + '</div></section>';
  if (!D) return head + bar;
  const nSel = os.filter(o => TRK.sel.has(trkKey(o))).length;
  const acts = '<div class="row" style="gap:8px;flex-wrap:wrap;margin:0 0 10px"><button type="button" class="primary" id="trkGet"' + (nSel ? '' : ' disabled') + '>Get tracking for ' + nSel + ' selected</button>' +
    '<button type="button" class="ghost" id="trkCopy">Copy results</button><button type="button" class="ghost" id="trkCsv">Download CSV</button></div>';
  const all = os.length && os.every(o => TRK.sel.has(trkKey(o)));
  const rows = os.map(o => { const a = S.accounts.get(o.accountId) || { label: '?' }; const k = trkKey(o);
    return '<tr><td><input type="checkbox" data-trksel="' + esc(k) + '"' + (TRK.sel.has(k) ? ' checked' : '') + ' aria-label="Select order ' + esc(o.orderId) + '"></td>' +
      '<td><span class="a-mail">' + esc(who(a)) + '</span> <span class="dim">' + esc((DOMS[o.domain] || {}).code || o.domain) + '</span></td><td class="num">' + esc(o.orderId) + '</td><td>' + (o.date ? fmtDay(String(o.date).slice(0, 10)) : '–') + '</td>' +
      '<td class="r num">' + o.qty + '</td><td>' + trkDelivPill(o) + '</td><td>' + trkStatusHtml(o.tracking) + (o.tracking.state === 'done' ? ' <a href="#" data-trkdet="' + esc(k) + '">details</a>' : '') + '</td>' +
      '<td><a class="btn small ghost" data-acct="' + esc(o.accountId) + '" href="https://www.amazon.' + (DOMS[o.domain] || DOMS.uk).tld + '/your-orders/order-details?orderID=' + encodeURIComponent(o.orderId) + '" target="_blank" rel="noopener noreferrer">Open</a></td></tr>'; }).join('');
  return head + bar + '<section class="panel"><div class="panel-bd">' + acts + (os.length ? '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th><input type="checkbox" id="trkAll"' + (all ? ' checked' : '') + ' aria-label="Select all"></th><th>Account</th><th>Order</th><th>Ordered</th><th class="r">Qty</th><th>Delivery</th><th>Tracking</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty"><strong>No orders of this product</strong><span>Try another ASIN, or set the filter to All.</span></div>') + '</div></section>';
}
async function trkFind(quiet) {
  if (!quiet) { TRK.busy = true; TRK.err = ''; render(); }
  try { const d = await api('GET', '/api/tracking?q=' + encodeURIComponent(TRK.q) + '&filter=' + TRK.filter); if (!quiet) TRK.sel = new Set([...TRK.sel].filter(k => d.orders.some(o => trkKey(o) === k))); TRK.data = d; TRK.err = ''; }
  catch (e) { if (!quiet) { TRK.err = e.message; TRK.data = null; } }
  TRK.busy = false; if (!(quiet && document.activeElement && document.activeElement.id === 'trkQ')) render(); trkPollMaybe(); // don't redraw under your typing
}
function trkPollMaybe() { // every 6 s while any order is waiting for its browser
  const waiting = TRK.data && TRK.data.orders.some(o => o.tracking.state === 'waiting');
  if (waiting && !TRK.poll) TRK.poll = setInterval(() => { if (UI.view !== 'tracking') { clearInterval(TRK.poll); TRK.poll = null; return; } trkFind(true); }, 6000);
  if (!waiting && TRK.poll) { clearInterval(TRK.poll); TRK.poll = null; }
}
async function trkGet() {
  const os = TRK.data.orders.filter(o => TRK.sel.has(trkKey(o)));
  if (os.length > 40) return toast('Up to 40 orders at a time: you picked ' + os.length + '. Untick some and try again.');
  try { const r = await api('POST', '/api/tracking/queue', { asin: TRK.data.asin, orders: os.map(o => ({ accountId: o.accountId, domain: o.domain, orderId: o.orderId })) });
    toast(plural(r.queued, 'order') + ' sent to the browser' + (r.already ? ' · ' + r.already + ' already waiting' : '')); } catch (e) { return toast(e.message); }
  trkFind(true);
}
// ---- the details pop-up ----
const trkWithTracking = () => (TRK.data ? TRK.data.orders : []).filter(o => o.tracking.state === 'done');
async function trkOpen(k) { TRK.modal = { k, d: null }; trkModalDraw(); await trkLoadModal(); }
async function trkLoadModal() { const o = (TRK.data.orders || []).find(x => trkKey(x) === TRK.modal.k); if (!o) return trkClose();
  try { TRK.modal.d = await api('GET', '/api/tracking/order?account=' + encodeURIComponent(o.accountId) + '&domain=' + o.domain + '&order=' + encodeURIComponent(o.orderId)); } catch (e) { TRK.modal.err = e.message; } trkModalDraw(); }
function trkClose() { TRK.modal = null; const m = $('trkModal'); if (m) m.remove(); document.removeEventListener('keydown', trkKeys); }
function trkStep(n) { const L = trkWithTracking(); const i = L.findIndex(o => trkKey(o) === TRK.modal.k); const j = i + n; if (j < 0 || j >= L.length) return; TRK.modal = { k: trkKey(L[j]), d: null }; trkModalDraw(); trkLoadModal(); }
function trkKeys(e) { if (!TRK.modal) return; if (e.key === 'Escape') trkClose(); else if (e.key === 'ArrowLeft') trkStep(-1); else if (e.key === 'ArrowRight') trkStep(1); }
function trkModalDraw() {
  if (!TRK.modal) return; const asin = TRK.data.asin; const L = trkWithTracking(); const o = TRK.data.orders.find(x => trkKey(x) === TRK.modal.k); if (!o) return trkClose();
  const pos = L.findIndex(x => trkKey(x) === TRK.modal.k); const a = S.accounts.get(o.accountId) || { label: '?' }; const d = TRK.modal.d;
  let body = '<p class="dim">Loading…</p>';
  if (TRK.modal.err) body = '<p class="err">' + esc(TRK.modal.err) + '</p>';
  else if (d) {
    const mine = p => (p.items || []).filter(i => i.asin === asin).reduce((s, i) => s + (i.quantity || 0), 0);
    const inP = d.parcels.reduce((s, p) => s + mine(p), 0); const del = d.parcels.filter(p => p.deliveredAt).reduce((s, p) => s + mine(p), 0);
    const allOrdered = d.items.reduce((s, i) => s + i.qty, 0); const allInP = d.parcels.reduce((s, p) => s + (p.items || []).reduce((t, i) => t + (i.quantity || 0), 0), 0);
    const diff = o.qty - inP;
    const check = (diff === 0 ? 'All ' + o.qty + ' units accounted for in the parcels' : diff > 0 ? diff + ' unit' + (diff === 1 ? '' : 's') + ' not in any parcel yet' : (-diff) + ' more unit' + (diff === -1 ? '' : 's') + ' in the parcels than ordered') +
      ' · ordered ' + o.qty + ' · in parcels ' + inP + ' · delivered ' + del + (d.items.some(i => i.asin !== asin) ? ' · whole order: ' + allInP + ' of ' + allOrdered + ' units in parcels' : '');
    const prow = p => {
      const items = (p.items || []).map(i => '<div' + (i.asin === asin ? ' style="font-weight:600;color:var(--brass,#c9a45c)"' : '') + '>' + i.quantity + '× ' + esc(i.title || i.asin || 'Item') + '</div>').join('') || '<span class="dim">–</span>';
      const when = p.deliveredAt ? esc([p.deliveredAt.date, p.deliveredAt.time].filter(Boolean).join(' ') || p.deliveredAt.line || 'Delivered') : esc(p.status || p.statusHeading || '–');
      const hist = (p.events || []).length ? '<details style="margin-top:4px"><summary class="dim" style="cursor:pointer">Update history (' + p.events.length + ')</summary>' + p.events.map(e => '<div class="dim" style="font-size:12px">' + esc([e.date, e.time].filter(Boolean).join(' ')) + ' — ' + esc(e.text || '') + '</div>').join('') + '</details>' : '';
      const extra = (p.error ? '<div class="err" style="font-size:12px">' + esc(p.error) + '</div>' : '') + (p.trackUrl ? '<a href="' + esc(p.trackUrl) + '" data-acct="' + esc(o.accountId) + '" target="_blank" rel="noopener noreferrer" style="font-size:12px">Amazon page</a> ' : '') + (p.pageText ? '<button type="button" class="small ghost" data-copy="' + esc(p.pageText) + '">copy page text</button>' : '');
      return '<tr><td class="num">' + p.index + '</td><td>' + items + '</td><td>' + esc(p.carrier || '–') + '</td><td>' + (p.trackingId ? '<span class="num">' + esc(p.trackingId) + '</span> <button type="button" class="small ghost" data-copy="' + esc(p.trackingId) + '" aria-label="Copy tracking number">copy</button>' : '–') + '</td><td>' + when + hist + '</td><td>' + extra + '</td></tr>'; };
    body = '<div class="row" style="gap:8px;align-items:center;margin:0 0 10px">' + trkDelivPill(o) + ' <a class="btn small ghost" data-acct="' + esc(o.accountId) + '" href="https://www.amazon.' + (DOMS[o.domain] || DOMS.uk).tld + '/your-orders/order-details?orderID=' + encodeURIComponent(o.orderId) + '" target="_blank" rel="noopener noreferrer">Open order</a></div>' +
      '<p style="margin:0 0 10px;color:' + (diff === 0 ? 'var(--ok,#3fa66b)' : 'var(--crit,#d9534f)') + '">' + esc(check) + '</p>' +
      '<div class="tablewrap"><table class="pv-tbl"><thead><tr><th>#</th><th>Items</th><th>Carrier</th><th>Tracking number</th><th>Delivered / status</th><th></th></tr></thead><tbody>' + d.parcels.map(prow).join('') +
      '<tr><td></td><td colspan="5"><b>Total ' + esc(asin) + ': ' + inP + ' of ' + o.qty + '</b> · ' + del + ' of those in parcels already delivered</td></tr></tbody></table></div>';
  }
  const html = '<div class="trk-box" role="dialog" aria-modal="true" aria-label="Tracking for order ' + esc(o.orderId) + '" style="background:var(--bg-1,#151a21);color:inherit;border-radius:12px;max-width:1100px;width:94vw;max-height:88vh;overflow:auto;padding:18px 20px;box-shadow:0 20px 60px rgba(0,0,0,.5)">' +
    '<div class="row" style="gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px"><span class="a-mail">' + esc(who(a)) + '</span><b class="num">' + esc(o.orderId) + '</b><span class="dim">' + (pos + 1) + ' of ' + L.length + '</span><span class="dim">' + (o.date ? fmtDay(String(o.date).slice(0, 10)) : '') + '</span><span>' + o.qty + ' × <span class="num">' + esc(asin) + '</span></span><span>' + trkStatusHtml(o.tracking) + '</span>' +
    '<span style="flex:1"></span><button type="button" class="ghost small" id="trkPrev"' + (pos > 0 ? '' : ' disabled') + ' aria-label="Previous order">‹</button><button type="button" class="ghost small" id="trkNext"' + (pos < L.length - 1 ? '' : ' disabled') + ' aria-label="Next order">›</button><button type="button" class="ghost small" id="trkX" aria-label="Close">✕</button></div>' + body + '</div>';
  let m = $('trkModal');
  if (!m) { m = document.createElement('div'); m.id = 'trkModal'; m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:1000';
    document.body.appendChild(m); document.addEventListener('keydown', trkKeys);
    m.addEventListener('click', e => { if (e.target === m || e.target.closest('#trkX')) trkClose(); else if (e.target.closest('#trkPrev')) trkStep(-1); else if (e.target.closest('#trkNext')) trkStep(1); }); }
  m.innerHTML = html;
}
// ---- copy and CSV: the ticked orders with tracking, or all with tracking if none ticked ----
async function trkRows() {
  const L0 = trkWithTracking(); const tick = L0.filter(o => TRK.sel.has(trkKey(o))); const L = tick.length ? tick : L0; const asin = TRK.data.asin; const out = [];
  for (const o of L) { let d; try { d = await api('GET', '/api/tracking/order?account=' + encodeURIComponent(o.accountId) + '&domain=' + o.domain + '&order=' + encodeURIComponent(o.orderId)); } catch (e) { continue; } out.push({ o, d }); }
  return { asin, out };
}
async function trkCsv() {
  const { asin, out } = await trkRows(); if (!out.length) return toast('No tracking to export yet');
  const cell = v => { const s = v == null ? '' : String(v); if (/^\d{9,}$/.test(s)) return '="' + s + '"'; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const cols = ['account', 'order_number', 'order_date', 'searched_asin', 'units_ordered', 'units_in_parcels', 'units_delivered', 'parcel', 'parcels_in_order', 'parcel_units', 'parcel_items', 'carrier', 'tracking_number', 'status', 'delivered_date', 'delivered_time', 'delivered_note', 'tracking_url', 'fetched_at'];
  const lines = [cols.join(',')];
  for (const { o, d } of out) { const a = S.accounts.get(o.accountId) || { label: '?' }; const mine = p => (p.items || []).filter(i => i.asin === asin).reduce((s, i) => s + (i.quantity || 0), 0);
    const inP = d.parcels.reduce((s, p) => s + mine(p), 0), del = d.parcels.filter(p => p.deliveredAt).reduce((s, p) => s + mine(p), 0);
    for (const p of d.parcels) lines.push([who(a), o.orderId, o.date, asin, o.qty, inP, del, p.index, d.parcels.length, (p.items || []).reduce((s, i) => s + (i.quantity || 0), 0), (p.items || []).map(i => i.quantity + 'x ' + (i.title || i.asin)).join(' | '), p.carrier, p.trackingId, p.status || p.statusHeading, p.deliveredAt && p.deliveredAt.date, p.deliveredAt && p.deliveredAt.time, p.deliveredAt && p.deliveredAt.line, p.trackUrl, d.fetchedAt].map(cell).join(',')); }
  const b = new Blob([lines.join('\r\n')], { type: 'text/csv' }); const u = URL.createObjectURL(b); const x = document.createElement('a'); x.href = u; x.download = 'tracking-' + asin + '.csv'; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
async function trkCopy() {
  const { asin, out } = await trkRows(); if (!out.length) return toast('No tracking to copy yet');
  const txt = out.map(({ o, d }) => { const a = S.accounts.get(o.accountId) || { label: '?' }; const mine = p => (p.items || []).filter(i => i.asin === asin).reduce((s, i) => s + (i.quantity || 0), 0); const inP = d.parcels.reduce((s, p) => s + mine(p), 0);
    return who(a) + ' · ' + o.orderId + ' · ' + (o.date || '') + ' · ' + inP + '/' + o.qty + ' units in ' + d.parcels.length + ' parcel' + (d.parcels.length === 1 ? '' : 's') + '\n' +
      d.parcels.map(p => '    ' + p.index + '. ' + (p.carrier || '?') + ' ' + (p.trackingId || '–') + ' · ' + (p.deliveredAt ? 'Delivered ' + [p.deliveredAt.date, p.deliveredAt.time].filter(Boolean).join(' ') : (p.status || p.statusHeading || '')) + ' · ' + (p.items || []).map(i => i.quantity + '× ' + (i.title || i.asin)).join(', ')).join('\n'); }).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('Copied ' + plural(out.length, 'order')); } catch (e) { toast('Couldn\'t copy: ' + e.message); }
}
document.addEventListener('click', e => {
  if (UI.view !== 'tracking') return; let t;
  if (e.target.closest('#trkGo')) { TRK.q = ($('trkQ') || {}).value || TRK.q; TRK.filter = ($('trkF') || {}).value || 'all'; trkFind(); return; }
  if (e.target.closest('#trkGet')) { trkGet(); return; }
  if (e.target.closest('#trkCopy')) { trkCopy(); return; }
  if (e.target.closest('#trkCsv')) { trkCsv(); return; }
  if ((t = e.target.closest('[data-trkdet]'))) { e.preventDefault(); trkOpen(t.dataset.trkdet); return; }
});
document.addEventListener('change', e => {
  if (UI.view !== 'tracking') return; const t = e.target;
  if (t.id === 'trkAll') { const os = TRK.data ? TRK.data.orders : []; if (t.checked) os.forEach(o => TRK.sel.add(trkKey(o))); else TRK.sel.clear(); render(); return; }
  if (t.dataset && t.dataset.trksel) { if (t.checked) TRK.sel.add(t.dataset.trksel); else TRK.sel.delete(t.dataset.trksel); render(); return; }
  if (t.id === 'trkF') { TRK.filter = t.value; if (TRK.data) trkFind(); }
});
document.addEventListener('input', e => { if (e.target.id === 'trkQ') TRK.q = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'trkQ') { TRK.q = e.target.value; trkFind(); } });

// ---------- boot ----------
showApp().catch(() => showAuth());
})();
