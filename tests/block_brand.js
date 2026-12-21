const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)'); db.exec("INSERT INTO settings VALUES(1,NULL,NULL)");
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let catCalls = 0; const S = { catalog: async (uid, q) => { catCalls++; return [{ asin: 'B0DYSONXXX', title: 'Dyson V8 Cordless Vacuum', brand: 'Dyson', specs: {} }]; }, buyBox: async (u, m, a) => ({ prices: Object.fromEntries(a.map(x => [x, 300])) }), fees: async (u, m, l) => Object.fromEntries(l.map(x => [x.asin, 40])), offerCount: async () => ({ total: 3, fba: 2 }) };
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => S, discordPost: async () => ({ ok: true }) });
global.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '', headers: { get: () => null } });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)");
const add = (t, st = 'new', ab = null) => { db.prepare("INSERT INTO deal_items(user_id,url,title,price,status,amz_brand,seen_at) VALUES(1,?,?,150,?,?,?)").run('https://shop.test/' + Math.random(), t, st, ab, new Date().toISOString()); return Number(db.prepare('SELECT max(id) i FROM deal_items').get().i); };
const row = id => db.prepare('SELECT * FROM deal_items WHERE id=?').get(id);
(async () => {
  const w = add('Dyson V8 Cordless Vacuum Cleaner'), w2 = add('Cordless vacuum V8', 'new', 'Dyson'), keep = add('Shark Anti Hair Wrap');
  const r = D.brandBlock(1, { add: ['Dyson', 'Bosch'] });
  chk(r.brands.join() === 'bosch,dyson' && r.hidden === 2 && row(w).status === 'no' && row(w2).status === 'no' && row(keep).status === 'new', 'blocking hides waiting Dyson leads (title or Amazon brand), keeps Shark');
  const n = add('Dyson V15 Detect'); await D.matchPub(1, n); chk(row(n).status === 'no' && row(n).reason === 'blocked brand' && catCalls === 0, 'new Dyson drop: blocked before any Amazon lookup');
  const m = add('V8 Cordless Vacuum (Dyson)'); await D.matchPub(1, m); chk(row(m).status === 'no' && /blocked brand/.test(row(m).reason || ''), 'shop title without the brand, Amazon brand Dyson: blocked after the match');
  chk(D.blockedBy(1, 'Applebee bowl', null) == null && D.blockedBy(1, 'Bosch Router', null) === 'bosch', 'whole word at the start only');
  D.brandBlock(1, { remove: ['dyson'] }); chk(D.brandBlock(1, {}).brands.join() === 'bosch', 'unblock');
  // suggestions from your passes
  const mk = (t, ab, st = 'new') => add(t, st, ab);
  for (let i = 0; i < 3; i++) D.mark(1, mk('Tefal Pan ' + i, 'Tefal'), 'no', 'price');
  for (let i = 0; i < 3; i++) D.mark(1, mk('Ninja Blender ' + i, 'Ninja'), 'no', 'price');
  for (let i = 0; i < 4; i++) D.mark(1, mk('Lego Set ' + i, 'LEGO'), 'no', 'gated');
  for (let i = 0; i < 3; i++) D.mark(1, mk('Russell Kettle ' + i, 'Russell Hobbs'), 'no', 'slow'); D.mark(1, mk('Russell Toaster', 'Russell Hobbs'), 'bought');
  D.mark(1, mk('Oral-B Brush 1', 'Oral-B'), 'no'); D.mark(1, mk('Oral-B Brush 2', 'Oral-B'), 'no');
  const sg = D.brandSuggest(1).map(x => x.brand);
  chk(sg.includes('tefal') && !sg.includes('lego') && !sg.includes('russell hobbs') && !sg.includes('oral b'), 'suggests Tefal (3 passes); not gated LEGO, not bought Russell Hobbs, not 2-pass Oral-B: ' + sg.join(','));
  D.brandBlock(1, { keep: ['tefal'] }); chk(!D.brandSuggest(1).some(x => x.brand === 'tefal'), '"Not this one" stops the suggestion');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
