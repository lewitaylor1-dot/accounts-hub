const M = require('/home/claude/amazon-hub/mail.js'); const { DatabaseSync } = require('node:sqlite');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
chk(M.isEbaySale('ebay@ebay.co.uk', 'You made the sale for Philips Lumea IPL 7000 BRI923/00'), '"You made the sale for…" from eBay → a sale');
chk(M.isEbaySale('ebay@ebay.com', 'Your eBay item sold! Shark Hydro Refill 1L'), '"Your eBay item sold!" → a sale');
chk(!M.isEbaySale('ebay@ebay.co.uk', 'Order confirmed: Lego 77072'), 'your own eBay purchase ("Order confirmed") → not a sale');
chk(!M.isEbaySale('deals@someshop.co.uk', 'You made the sale for x'), 'not from eBay → ignored');
const t1 = `You made the sale for Philips Lumea IPL 7000 BRI923/00
Sold: £219.99
Quantity sold: 2
Buyer: jsmith123
Order number: 12-14012-55871
Item number: 405123456789
Custom label (SKU): 251214-B08WK68Y3V
Postage service: Royal Mail Tracked 48
Post by: Wed, 17 Dec`;
const a = M.parseEbaySale('You made the sale for Philips Lumea IPL 7000 BRI923/00', t1);
chk(a.items[0].title === 'Philips Lumea IPL 7000 BRI923/00' && a.items[0].qty === 2 && a.orderNo === '12-14012-55871' && a.itemNo === '405123456789' && a.label === '251214-B08WK68Y3V' && a.service === 'Royal Mail Tracked 48' && a.postBy === 'Wed, 17 Dec', 'reads item, qty 2, order, item no., SKU, postage, post-by');
const b = M.parseEbaySale('Your eBay item sold! Shark Hydro Refill 1L', 'Congratulations! Your item sold.\nOrder no. 23-11111-22222\nDispatch by 18 Dec');
chk(b.items[0].title === 'Shark Hydro Refill 1L' && b.items[0].qty === 1 && b.orderNo === '23-11111-22222' && b.postBy === '18 Dec', 'older wording: title from subject, qty 1, order, dispatch-by');
// posting: no price, no buyer
const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INTEGER PRIMARY KEY, discord_url TEXT); INSERT INTO settings(user_id) VALUES(1); CREATE TABLE users(id INTEGER PRIMARY KEY)');
const posts = []; const mail = M({ db, now: () => new Date().toISOString(), dataDir: '/tmp/claude-0/rt', discordPost: async (u, body) => { posts.push(body); return { ok: true }; }, retailerOf: () => null, metaGet: () => null, metaSet: () => { } });
db.prepare("INSERT INTO ebay_sales(user_id,k,order_no,item_no,title,qty,label,service,post_by,at) VALUES(1,'k1',?,?,?,?,?,?,?,?)").run(a.orderNo, a.itemNo, a.items[0].title, a.items[0].qty, a.label, a.service, a.postBy, new Date().toISOString());
(async () => {
  chk(await mail.postEbaySales(1) === 0 && posts.length === 0, 'no eBay webhook set → kept, nothing posted');
  db.exec("UPDATE settings SET ebay_url='https://discord.com/api/webhooks/1/x'");
  chk(await mail.postEbaySales(1) === 1, 'webhook set → posted');
  const e = posts[0].embeds[0], all = JSON.stringify(posts[0]);
  chk(e.title === '🛒 eBay sale · 2 × Philips Lumea IPL 7000 BRI923/00' && /251214-B08WK68Y3V/.test(e.description) && /12-14012-55871/.test(e.description) && /Royal Mail Tracked 48/.test(e.description) && /Wed, 17 Dec/.test(e.description), 'post: title with qty, SKU, order, postage, dispatch-by');
  chk(!/219|£|jsmith/.test(all), 'no price and no buyer in the post');
  chk(await mail.postEbaySales(1) === 0, 'not posted twice');
  console.log(ok ? 'PASS' : 'FAIL');
})();
