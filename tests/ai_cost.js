// Claude is only paid for leads that could pass the BSR drops rule
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT)');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
global.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '', headers: { get: () => null } });
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async () => ({ ok: true }) });
db.exec("INSERT OR IGNORE INTO deal_rules(user_id) VALUES(1)");
const R = { min_drops: 10, drops_days: 30, hp_profit: 10, hp_drops: 3 };
chk(D._dropsOk(R, { drops30: 12 }, 3), '12 drops, £3 profit: worth checking');
chk(!D._dropsOk(R, { drops30: 4 }, 3), '4 drops, £3 profit: no Claude call');
chk(D._dropsOk(R, { drops30: 4 }, 12), '4 drops, £12 profit: worth checking (big-profit exception)');
chk(!D._dropsOk(R, { drops30: 1 }, 12), '1 drop, £12 profit: no Claude call');
chk(D._dropsOk({ min_drops: null }, { drops30: 0 }, 1), 'drops rule off: always checked');
chk(!D._dropsOk(R, {}, 3), 'no sales data at all: no Claude call (it could never alert)');
chk(D._dropsOk(R, { drops30: 12 }, 3, true), 'Keepa 12 drops: match check paid for');
chk(!D._dropsOk(R, { rank: 500, rank_cat: 'Beauty' }, 3, true), 'only a rank estimate: match check not paid for');
chk(D._dropsOk({ ...R, ai_real_sales: 0 }, { rank: 500, rank_cat: 'Beauty' }, 3, true) === D._dropsOk({ ...R, ai_real_sales: 0 }, { rank: 500, rank_cat: 'Beauty' }, 3), 'setting off: estimates count again');
const src = require('fs').readFileSync('/home/claude/amazon-hub/deals.js', 'utf8');
chk(/const ask = parts => claudeCall\(uid, R, \{ model: 'claude-haiku-5-5'/.test(src), 'listing pick uses Haiku');
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
