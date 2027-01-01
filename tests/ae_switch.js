// setSeller against a simulated edit page: slow form, Save greyed out, saves that don't stick, sign-out part-way
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../hub-sync/background.js'), 'utf8');
const body = src.slice(src.indexOf('async function setSeller('), src.indexOf('// Tracking tab: read one order'));
async function go(o) {
  const S = { cur: 'existingSeller', saves: 0, opens: 0, t: 0, ...o }; let form, pick, born;
  const btn = { getAttribute: () => null, closest: () => S.grey && S.t - S.pickedAt < S.grey ? {} : null, click() { S.saves++; if (S.log) S.log.push(pick); if (!(S.drop || []).includes(S.saves)) S.cur = pick; } };
  const radio = v => ({ value: v, get checked() { return pick === v; }, click() { pick = v; S.pickedAt = S.t; } });
  form = { querySelector: q => /checked/.test(q) ? { value: pick } : /allowSwitching/.test(q) ? radio(/value="(\w+)"/.exec(q)[1]) : btn };
  const doc = { title: '', querySelector: q => q === '#seller-preference-form' && !S.never && S.t - born >= (S.slow || 0) ? form : null };
  const ctx = { encodeURIComponent, String, document: doc, get location() { return { pathname: S.outAfter && S.saves >= S.outAfter ? '/ap/signin' : '/edit' }; },
    sleepMs: async ms => { S.t += ms; }, jitter: async a => { S.t += a; }, settle: async () => { }, findSub: async () => ({}),
    nav: async () => { S.opens++; if ((S.navFail || []).includes(S.opens)) throw new Error('Amazon didn\'t load'); pick = S.cur; born = S.t; } };
  ctx.chrome = { scripting: { executeScript: async ({ func, args }) => [{ result: vm.runInContext('(' + func + ')', ctx)(...args) }] } };
  vm.createContext(ctx); vm.runInContext(body, ctx);
  const r = await ctx.setSeller(1, 'https://www.amazon.co.uk', { sid: 'SNST0_A', asin: 'B000TEST00', opt: 'reprice' }); return { ...r, cur: S.cur, saves: S.saves };
}
(async () => {
  let ok = true; const chk = (n, r, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n + ' → ' + r.status + ' / ' + r.cur + ' / ' + r.saves + ' saves' + (c ? '' : ' ' + r.message)); if (!c) ok = false; };
  let r;
  r = await go({}); chk('normal flip and back', r, r.status === 'done' && r.cur === 'existingSeller' && r.saves === 2);
  r = await go({ cur: 'bestOffer' }); chk('on top-rated: one switch', r, r.status === 'done' && r.cur === 'existingSeller' && r.saves === 1);
  r = await go({ slow: 9000 }); chk('form 9 s late', r, r.status === 'done' && r.cur === 'existingSeller');
  r = await go({ grey: 2000 }); chk('Save greyed out for 2 s', r, r.status === 'done' && r.cur === 'existingSeller');
  r = await go({ drop: [2, 3] }); chk('switch back ignored twice', r, r.status === 'done' && r.cur === 'existingSeller');
  r = await go({ navFail: [2, 3] }); chk('page fails to open after first save', r, r.cur === 'existingSeller');
  r = await go({ drop: [1, 2, 3, 4, 5, 6, 7, 8] }); chk('no save ever sticks: reported, still Amazon only', r, r.status === 'unconfirmed' && r.cur === 'existingSeller');
  r = await go({ outAfter: 1 }); chk('signed out part-way: says it may be on top-rated', r, r.status === 'signed_out' && /TOP-RATED/.test(r.message));
  r = await go({ never: true }); chk('no form at all', r, r.status === 'not_found' && r.saves === 0);
  console.log(ok ? 'PASS' : 'FAIL');
})();
