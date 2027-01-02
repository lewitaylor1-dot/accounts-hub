// Amazon watch + basket: items get added to the basket once, a basket price move is checked straight away (ahead of the loop),
// items no longer watched are removed (only ones HubAIO added), sales-check items never go in, a robot check on the basket pauses
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../hub-sync/background.js'), 'utf8');
const body = src.slice(src.indexOf('const basketMine = async'), src.indexOf('const AMZ_SELLER ='));
async function run(o) {
  const S = { ...o, t: 1e12, posted: [], adds: [], removed: [], reads: 0, logs: [], lists: 0, store: { basketMine: o.mine || {} }, basket: new Map(Object.entries(o.basket || {})) };
  const RealDate = Date; class FD extends RealDate { static now() { return S.t; } }
  const ctx = { console, JSON, Math, Set, Map, Object, Array, String, Number, RegExp, encodeURIComponent, Promise, setInterval: () => 0, clearInterval: () => {}, Date: FD,
    TLD: { uk: 'co.uk' }, AMZ_SELLER: { uk: 'A3P5ROKL5A1OLE' }, watching: false,
    cfg: async () => ({ token: 't', key: 'portal', amazonWatch: S.lists <= (o.laps || 2), basketWatch: o.off ? false : undefined }),
    installId: async () => 'iid1', log: async m => { S.logs.push(m); }, sleepMs: async ms => { S.t += ms; }, jitter: async a => { S.t += a; },
    openWorker: async () => ({ tabId: 7 }), nav: async (tab, url) => { S.url = url; S.t += 3000; },
    hub: async (p, opt) => { if (!opt) { S.lists++; return { list: (typeof o.list === 'function' ? o.list(S.lists) : o.list).map(x => ({ domain: 'uk', ...x })), pace: o.pace || [5000, 5000] }; } S.posted.push(JSON.parse(opt.body)[0].asin); return {}; },
    call: async (tab, name, args) => {
      if (name === 'productInfo') { const a = /\/dp\/(\w+)/.exec(S.url)[1]; return { status: 'ok', asin: a, amazon: true, price: 5, inStock: true, from: 'buy box' }; }
      if (name === 'basketRead') { S.reads++; if (o.blockRead === S.reads) return { status: 'blocked' }; const f = o.prices ? o.prices(S.reads) : {}; return { status: 'ok', items: [...S.basket.keys()].map(a => ({ asin: a, price: f[a] ?? 5, avail: true })) }; }
      if (name === 'basketAdd') { const a = /\/dp\/(\w+)/.exec(S.url)[1]; S.adds.push(a); S.basket.set(a, 1); return { status: 'ok' }; }
      if (name === 'basketRemove') { for (const a of args[0]) { S.basket.delete(a); S.removed.push(a); } return { status: 'ok', removed: args[0].length }; }
    } };
  ctx.chrome = { runtime: { getPlatformInfo: () => {} }, tabs: { get: async id => ({ id, url: S.url || 'about:blank' }), remove: async () => {} }, windows: { remove: async () => {} },
    storage: { session: { get: async () => ({}), set: async () => {} }, local: { get: async k => ({ [k]: S.store[k] }), set: async v => Object.assign(S.store, v) } } };
  vm.createContext(ctx); vm.runInContext(body, ctx); await ctx.watchLoop(); return S;
}
(async () => {
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
  const L = [{ asin: 'A000000001' }, { asin: 'A000000002' }, { asin: 'A000000003' }, { asin: 'S000000009', salesOnly: true }];
  let S = await run({ list: L, laps: 2 });
  chk(S.adds.sort().join() === 'A000000001,A000000002,A000000003', 'each watched item added to the basket once (the sales-check item never)');
  chk(Object.keys(S.store.basketMine).length === 3 && S.reads >= 1, 'HubAIO remembers what it added; basket read');
  // a price moves in the basket: that item is checked next, ahead of the rest of the loop
  const L8 = [1, 2, 3, 4, 5, 6, 7, 8].map(n => ({ asin: 'A00000000' + n }));
  S = await run({ list: L8, laps: 1, basket: Object.fromEntries(L8.map(x => [x.asin, 1])), prices: n => n >= 2 ? { A000000008: 4.2 } : {}, pace: [30000, 30000] });
  const i8 = S.posted.indexOf('A000000008'); chk(i8 >= 0 && i8 < 6 && S.logs.some(l => /A000000008 £5\.00 → £4\.20, checking it now/.test(l)), 'basket price drop £5 → £4.20 on the last item: checked straight away, ahead of the loop (' + S.posted.join(' ') + ')');
  // dropped from the watch: removed, but only items HubAIO added
  S = await run({ list: n => n === 1 ? [{ asin: 'A000000001' }, { asin: 'A000000002' }] : [{ asin: 'A000000001' }], laps: 2, basket: { A000000001: 1, A000000002: 1, MINE000000: 1 }, mine: { A000000001: 1, A000000002: 1 } });
  chk(S.removed.join() === 'A000000002' && S.basket.has('MINE000000') && S.basket.has('A000000001'), 'item off the watch removed; your own basket item left alone');
  S = await run({ list: L, laps: 1, off: true }); chk(S.adds.length === 0 && S.reads === 0, 'basket watch switched off: loop only');
  S = await run({ list: L, laps: 1, blockRead: 1 }); chk(S.logs.some(l => /robot check/.test(l)), 'robot check on the basket: the watch pauses as usual');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
