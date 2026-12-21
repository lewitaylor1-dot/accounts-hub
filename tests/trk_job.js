// HubAIO's tracking job (background.js trackingJob) with the browser stubbed out
const fs = require('fs'); const vm = require('vm');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
const src = fs.readFileSync('/home/claude/hub-sync/background.js', 'utf8'); const a = src.indexOf('const TRACK_MAX_PARCELS'), b = src.indexOf('// Selling review: cancels you confirmed');
const mk = (nav, call) => { const ctx = { navs: [], sleeps: [], stopNow: false, lastProgress: 0, Date, Promise, setTimeout, String, Object, Math, encodeURIComponent };
  ctx.nav = async (t, u) => { ctx.navs.push(u); return nav(u); }; ctx.call = async (t, n, args) => call(n, args, ctx.navs[ctx.navs.length - 1]); ctx.sleepMs = async ms => { ctx.sleeps.push(ms); };
  vm.createContext(ctx); vm.runInContext(src.slice(a, b) + '\nthis.trackingJob = trackingJob;', ctx); return ctx; };
const job = { orderId: '203-1111111-1111111' }; const base = 'https://www.amazon.co.uk';
const parcels = n => Array.from({ length: n }, (_, i) => ({ index: i + 1, items: [{ asin: 'B0F6LSBP6C', quantity: 6 }], trackUrl: base + '/progress-tracker/package?shipmentId=S' + i }));
(async () => {
  let c = mk(async () => true, async (n, args, url) => n === 'trackOrder' ? { success: true, parcels: [...parcels(2), { index: 3, items: [], trackUrl: null }] } : { success: true, carrier: 'DPD', trackingId: 'T' + url.slice(-1), status: 'Delivered', events: [{ date: 'x', time: '1:00', text: 'Delivered' }], deliveredAt: { date: '16 Dec', time: '14:40' }, pageText: 'RAW' });
  let r = await c.trackingJob(1, base, job);
  chk(r.status === 'done' && r.data.parcelCount === 3 && r.data.parcels.length === 3, 'reads the order then each parcel: ' + r.message);
  chk(r.data.parcels[0].carrier === 'DPD' && r.data.parcels[1].trackingId === 'T1' && /No tracking link/.test(r.data.parcels[2].error), 'parcel fields filled; parcel without a link reported');
  chk(r.data.parcels.filter(p => p.pageText).length === 1, 'raw page text kept for one parcel only');
  chk(c.navs[0] === base + '/your-orders/order-details?orderID=203-1111111-1111111' && c.navs.length === 3, 'one page at a time: order page, then 2 parcel pages');
  chk(c.sleeps.filter(s => s === 5000).length === 1, '5 s between parcel pages');
  c = mk(async () => true, async n => n === 'trackOrder' ? { success: true, parcels: parcels(160) } : { success: true, carrier: 'Royal Mail' });
  r = await c.trackingJob(1, base, job); chk(r.data.parcels.length === 150 && r.data.parcelCount === 160 && /first 150/.test(r.message), 'caps at 150 parcels and says so (' + r.message + ')');
  c = mk(async () => true, async () => ({ success: false, reason: 'not-logged-in', error: 'This profile is not logged in to Amazon' }));
  r = await c.trackingJob(1, base, job); chk(r.status === 'signed_out' && /not logged in/.test(r.message), 'not logged in → Failed: ' + r.message);
  c = mk(async () => { throw new Error('The order page took too long'); }, async () => null);
  r = await c.trackingJob(1, base, job); chk(r.status === 'error' && /didn't load/.test(r.message), 'page never loads → Failed: ' + r.message);
  c = mk(async () => true, async n => n === 'trackOrder' ? { success: false, reason: 'no-parcels', error: 'No parcels found on the order page' } : null);
  r = await c.trackingJob(1, base, job); chk(r.status === 'error' && /No parcels/.test(r.message), 'no tracking/parcels → Failed: ' + r.message);
  c = mk(async () => true, async n => n === 'trackOrder' ? { success: true, parcels: parcels(3) } : { success: false, reason: 'blocked', error: 'Amazon showed a robot check' });
  r = await c.trackingJob(1, base, job); chk(r.status === 'blocked' && c.navs.length === 2, 'robot check → stops at once: ' + r.message);
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
