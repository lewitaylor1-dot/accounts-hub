// Close-but-not-profitable sellers go to Monitors with the price that makes them a buy
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT, sheet_secret TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1)');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
global.fetch = async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => '', headers: { get: () => null } });
const now = () => new Date().toISOString(); const MON = require('/home/claude/amazon-hub/monitors.js')({ db, now }); MON.setCfg(1, { maxDrop: 60 });
const D = require('/home/claude/amazon-hub/deals.js')({ db, now, sp: () => ({}), discordPost: async () => ({ ok: true }), onNearMiss: (u, n) => MON.addNear(u, n) });
D.rules(1); db.exec("UPDATE deal_rules SET min_profit=1, min_roi=15, min_drops=10, vat_reg=1 WHERE user_id=1");
const R = D.rules(1);
const it = (o) => ({ asin: 'B0NEAR0001', title: 'Shop title', amz_title: 'Philips OneBlade QP2724', url: 'https://www.example-shop.co.uk/p/oneblade', shop: 'Spidey Bot · webhook', price: 30, bb: 39.99, fees: 9.5, profit: -0.6, roi: -2, drops30: 22, conf: 90, status: 'new', ...o });
chk(D._nearMiss(1, it({}), R), 'losing 60p, 22 Keepa drops: goes to Monitors');
let r = MON.view(1).rows[0];
// alert price: the most you can pay for £1 profit AND 15% ROI with VAT (sale 39.99, fees 9.50)
const byRoi = (39.99 / 1.2 - 9.5) / (0.15 + 1 / 1.2), byProfit = (39.99 / 1.2 - 9.5 - 1) * 1.2; const want = Math.floor(Math.min(byRoi, byProfit) * 100) / 100;
chk(r && r.state === 'add' && r.src === 'hub' && r.alertPrice === want && r.pagePrice === 30 && r.amazonNow === 39.99, 'To add, alert £' + (r && r.alertPrice) + ' (expected £' + want + '), price now £30');
chk(r.retailer === 'example-shop.co.uk' && /losing £0.60/.test(r.why) && /22 drops/.test(r.why), 'shop name from the page, why it was picked: ' + r.why);
chk(!D._nearMiss(1, it({ asin: 'B0NEAR0002', url: 'https://x.co.uk/2', drops30: null, rank: 900, rank_cat: 'Beauty' }), R), 'only a rank estimate: not added');
chk(!D._nearMiss(1, it({ asin: 'B0NEAR0003', url: 'https://x.co.uk/3', drops30: 4 }), R), 'only 4 drops: not added');
chk(!D._nearMiss(1, it({ asin: 'B0NEAR0004', url: 'https://x.co.uk/4', profit: -5.2 }), R), 'losing £5.20: too far off');
chk(!D._nearMiss(1, it({ asin: 'B0NEAR0005', url: 'https://x.co.uk/5', conf: 45 }), R), 'unclear match: not added');
chk(D._nearMiss(1, it({ asin: 'B0NEAR0006', url: 'https://x.co.uk/6', price: 26, profit: 1.2, roi: 8 }), R), 'profitable but 8% ROI: added');
D._nearMiss(1, it({ price: 29 })); chk(MON.view(1).rows.filter(x => x.asin === 'B0NEAR0001').length === 1 && MON.view(1).rows.find(x => x.asin === 'B0NEAR0001').pagePrice === 30, 'seen again: one row, refreshed');
// the watchlist file wins for the same page
MON.importFile(1, { items: [{ asin: 'B0NEAR0001', title: 'File title', target_cost: 25, amazon_now: 39.99, status: 'watching', shops: [{ retailer: 'Example', url: 'https://www.example-shop.co.uk/p/oneblade', cost_now: 30, delivery_per_unit: 0 }] }] });
r = MON.view(1).rows.find(x => x.asin === 'B0NEAR0001'); chk(r.src === 'file' && r.alertPrice === 25, 'same page in watchlist.json: the file\'s alert price is used');
chk(!MON.addNear(1, { asin: 'B0NEAR0001', url: 'https://www.example-shop.co.uk/p/oneblade', alert: 20 }) && MON.view(1).rows.find(x => x.asin === 'B0NEAR0001').alertPrice === 25, '...and the hub doesn\'t overwrite it');
MON.importFile(1, { items: [] }); chk(!MON.view(1).rows.find(x => x.asin === 'B0NEAR0006') === false, 'a watchlist import doesn\'t remove the hub\'s own items');
db.exec("UPDATE mon_items SET seen_at='2026-01-01T00:00:00Z' WHERE asin='B0NEAR0006'"); chk(!MON.view(1).rows.find(x => x.asin === 'B0NEAR0006'), 'not seen as close for 14 days: dropped');
db.exec('UPDATE deal_rules SET near_miss=0'); chk(!D._nearMiss(1, it({ asin: 'B0NEAR0007', url: 'https://x.co.uk/7' }), D.rules(1)), 'switched off: nothing added');
console.log(ok ? 'ALL OK' : 'SOME FAILED'); process.exit(ok ? 0 : 1);
