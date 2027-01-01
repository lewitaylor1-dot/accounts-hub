// six orders of one item in one delivery: every subscription is switched and every order gets checked
const fs = require('fs'), vm = require('vm'), path = require('path'); const R = path.join(__dirname, '..');
const head = fs.readFileSync(path.join(R, 'tests/ae.js'), 'utf8').split('\n').slice(0, 11).join('\n').split('/home/claude/amazon-hub/').join(R + '/amazon-hub/');
const bg = fs.readFileSync(R + '/hub-sync/background.js', 'utf8'); const code = bg.slice(bg.indexOf('async function findSubs('), bg.indexOf('async function setSeller('));
async function ext(job, list, fail = {}, did = new Set()) { const hit = [];
  const ctx = { SNS_PATHS: ['/a', '/b'], stopNow: false, lastProgress: 0, nav: async () => { }, settle: async () => { }, jitter: async () => { }, call: async () => ({ status: 'ok', list, listComplete: true }),
    setSeller: async (t, b, a) => { hit.push(a.sid); return fail[a.sid] || { status: 'done', message: 'x back to Amazon only' }; } };
  vm.createContext(ctx); vm.runInContext(code, ctx); return { r: await ctx.setSellers(1, '', job, did), hit }; }
const t = `(async () => { let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
  const d = new Date().toISOString().slice(0, 10), day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), lock = day(4), arrive = day(9);
  const A = 'B000SIXSUB'; for (const [acc, known] of [['a1', 0], ['a2', 3], ['a3', 6]]) {
    for (let i = 1; i <= 6; i++) db.prepare("INSERT INTO purchases(user_id,account_id,domain,order_id,order_date,first_seen,total,currency,items,kind,delivery_date) VALUES(1,?,'uk',?,?,?,100,'GBP',?,'sns',?)").run(acc, acc + '-o' + i, d, d, JSON.stringify([{ asin: A, qty: 150, unitPrice: 15.75, soldBy: 'Amazon.co.uk' }]), arrive);
    db.prepare("INSERT INTO sns_deliveries VALUES(?,?,?,?,?)").run(acc, 'uk', lock, arrive, JSON.stringify([A]));
    for (let i = 1; i <= known; i++) db.prepare("INSERT INTO sns_items(account_id,domain,sid,asin,qty,lock,arrive,seen_at) VALUES(?,'uk',?,?,150,?,?,?)").run(acc, acc + 'SUB' + i, A, lock, arrive, d); f.autoEditSet(1, { accountId: acc, on: true }); }
  const read = p => f.fromProfile(1, [{ asin: A, domain: 'uk', status: 'ok', amazon: true, price: p, inStock: true, promos: [] }]); read(15.75); read(14);
  await new Promise(r => setTimeout(r, 50));
  for (const [acc, jobsN] of [['a1', 1], ['a2', 4], ['a3', 6]]) { const jobs = S.pendingFor(1, acc); chk(jobs.length === jobsN, acc + ': ' + jobs.length + ' jobs');
    const list = [1, 2, 3, 4, 5, 6].map(i => ({ sid: acc + 'SUB' + i, asin: A, next: arrive })).concat({ sid: 'other', asin: 'B000000000', next: arrive }); const did = new Set(); let hit = [];
    for (const j of jobs) { const e = await ext(j, list, {}, did); hit = hit.concat(e.hit); await S.result(1, acc, { id: j.id, ...e.r }); }
    chk(hit.length === 6 && new Set(hit).size === 6 && !hit.includes('other'), acc + ': all 6 subscriptions switched, once each');
    const oc = db.prepare("SELECT DISTINCT order_id FROM sell_actions WHERE account_id=? AND kind='order_check'").all(acc).length; chk(oc === 6, acc + ': ' + oc + ' of 6 orders booked for a price check'); }
  const job = { sid: 'find-' + A, asin: A, arrive, expect: 2 }; const two = [{ sid: 'S1', asin: A, next: arrive }, { sid: 'S2', asin: A, next: arrive }, { sid: 'S3', asin: A, next: day(40) }];
  let e = await ext(job, two); chk(e.hit.join() === 'S1,S2', 'subscription for a later delivery left alone when this delivery is fully matched');
  e = await ext({ ...job, expect: 6 }, two); chk(e.r.status === 'unconfirmed' && /6 orders are open/.test(e.r.message), 'fewer subscriptions than orders is reported: ' + e.r.message);
  e = await ext(job, two, { S1: { status: 'unconfirmed', message: 'MAY BE LEFT ON TOP-RATED' } }); chk(e.r.status === 'unconfirmed' && e.hit.length === 2, 'one failure: the other is still switched: ' + e.r.message);
  e = await ext(job, two, { S1: { status: 'signed_out', message: 'x' } }); chk(e.r.status === 'signed_out' && e.hit.length === 1, 'signed out: stops');
  console.log(posts.filter(p => p.embeds && /Auto-edit ·/.test(p.embeds[0].title)).map(p => p.embeds[0].title + '\\n' + p.embeds[0].description.slice(0, 420)).join('\\n'));
  chk(posts.some(p => p.embeds && /18 of 18 subscriptions switched/.test(p.embeds[0].title)), 'Discord counts all 18 subscriptions once');
  console.log(ok ? 'PASS' : 'FAIL'); })();`;
new Function('require', 'ext', head + ';\nconst S = require(' + JSON.stringify(R + '/amazon-hub/sell.js') + ')({ db, now: () => new Date().toISOString(), discordPost, shortN, cogQueue: () => { }, autoDone: (u, id) => f.done(u, id) });\ndb.exec("INSERT INTO users(id) VALUES(1); INSERT INTO accounts(id,user_id,email,label,sort) VALUES(\'a1\',1,\'testemail1@example.com\',\'A1\',1),(\'a2\',1,\'testemail2@example.com\',\'A2\',2),(\'a3\',1,\'testemail3@example.com\',\'A3\',3); INSERT INTO settings(user_id,discord_url) VALUES(1,\'https://discord.test/x\')");\n' + t)(require, ext);
