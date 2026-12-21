# Today page stock card + Stock health page + Shipments page in Chromium on the page-test hub
import asyncio, subprocess, time, sqlite3, datetime
from playwright.async_api import async_playwright
H = '/tmp/claude-0/hubt'
# make sure tables exist (server creates them), then seed
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
C = [l.split('\t')[6].strip() for l in open(H + '/cj.txt') if 'hub_s' in l][0]
ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and c
def iso(days): return (datetime.datetime.now(datetime.UTC).replace(tzinfo=None) - datetime.timedelta(days=days)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900})
        await ctx.add_cookies([{'name': 'hub_s', 'value': C, 'url': 'http://127.0.0.1:3999/'}]); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto('http://127.0.0.1:3999/'); await pg.wait_for_timeout(2500)
        un = await pg.evaluate("fetch('/api/me').then(r=>r.json()).then(j=>j.username)")
        d = sqlite3.connect(H + '/data/hub.db'); x = d.execute; uid = x('SELECT id FROM users WHERE username=?', (un,)).fetchone()[0]
        x('CREATE TABLE IF NOT EXISTS sp_stockwatch(user_id INTEGER NOT NULL, mkt TEXT NOT NULL, asin TEXT NOT NULL, first_stock_at TEXT, alerted_at TEXT, snooze_until TEXT, snooze_set_at TEXT, snooze_days INTEGER, PRIMARY KEY(user_id, mkt, asin))')
        for t in ['sp_inventory', 'sp_lastsale', 'sp_sales', 'sp_stockwatch']: x('DELETE FROM ' + t + ' WHERE user_id=?', (uid,))
        x("INSERT INTO sp_inventory(user_id,mkt,sku,asin,title,available,inbound,reserved,total) VALUES(?,?,?,?,?,?,?,?,?)", (uid, 'uk', 'SKU-K', 'B0CKHW95HJ', 'Kalms Day 168 Tablets <b>x</b>', 536, 0, 0, 536))
        x("INSERT INTO sp_inventory(user_id,mkt,sku,asin,title,available,inbound,reserved,total) VALUES(?,?,?,?,?,?,?,?,?)", (uid, 'uk', 'SKU-S', 'B0GR9QVPDX', 'Solgar Magnesium', 40, 0, 0, 40))
        x("INSERT INTO sp_lastsale(user_id,mkt,asin,last_at,units14) VALUES(?,?,?,?,?)", (uid, 'uk', 'B0CKHW95HJ', iso(19), 0))
        x("INSERT INTO sp_lastsale(user_id,mkt,asin,last_at,units14) VALUES(?,?,?,?,?)", (uid, 'uk', 'B0GR9QVPDX', iso(1), 5))
        x("INSERT INTO sp_stockwatch(user_id,mkt,asin,first_stock_at) VALUES(?,?,?,?)", (uid, 'uk', 'B0CKHW95HJ', iso(60))); x("INSERT INTO sp_stockwatch(user_id,mkt,asin,first_stock_at) VALUES(?,?,?,?)", (uid, 'uk', 'B0GR9QVPDX', iso(60)))
        x('DELETE FROM sp_listings WHERE user_id=?', (uid,)); x('DELETE FROM sp_prices WHERE user_id=?', (uid,))
        x("INSERT INTO sp_listings(user_id,mkt,sku,asin,title,price,qty,status) VALUES(?,?,?,?,?,?,?,?)", (uid, 'uk', 'SKU-K', 'B0CKHW95HJ', 'Kalms', 12.99, 536, 'Active'))
        x("INSERT INTO sp_prices(user_id,mkt,asin,buybox,buybox_at) VALUES(?,?,?,?,?)", (uid, 'uk', 'B0CKHW95HJ', 9.49, iso(0)))
        d.commit(); d.close()
        await pg.goto('http://127.0.0.1:3999/#today'); await pg.reload(); await pg.wait_for_timeout(3000)
        txt = await pg.inner_text('#page')
        chk('Stock not selling · 1' in txt and 'with no sale in 14 days' in txt and 'B0CKHW95HJ' in txt and '536' in txt and '19 days ago' in txt, 'Today: card with ASIN, qty and last sale')
        chk('B0GR9QVPDX' not in txt, 'Today: selling item not on the card')
        chk('Your price £12.99' in txt and 'Buy Box £9.49' in txt and '(+£3.50)' in txt and 'pricing error' in txt, 'Today: your price, Buy Box and a recommendation')
        chk('Tablets <b>x</b>' in txt, 'title shown as text, not HTML')
        await pg.screenshot(path='/tmp/claude-0/sec/today_stock.png', full_page=True)
        await pg.click('#swFold'); await pg.wait_for_timeout(400); tf = await pg.inner_text('#page'); chk('Stock not selling · 1' in tf and '536 units' in tf and 'Re-alert me in' not in tf, 'collapse: header only')
        await pg.reload(); await pg.wait_for_timeout(2500); chk('Re-alert me in' not in await pg.inner_text('#page'), 'stays collapsed after reload')
        await pg.click('#swFold'); await pg.wait_for_timeout(400); chk('Re-alert me in' in await pg.inner_text('#page'), 'expand again')
        await pg.fill('[data-swdays="uk|B0CKHW95HJ"]', '10'); await pg.click('[data-swsnooze="uk|B0CKHW95HJ"]'); await pg.wait_for_timeout(1500)
        chk('Stock not selling' not in await pg.inner_text('#page'), 'Today: re-alert in 10 days takes it off the card')
        await pg.locator('[data-view="stockwatch"]').first.evaluate('e=>e.click()'); await pg.wait_for_timeout(2000)
        t2 = await pg.inner_text('#page'); chk('Waiting to re-alert (1)' in t2 and 'All stock · 2' in t2, 'Stock health: snoozed list and all stock')
        await pg.screenshot(path='/tmp/claude-0/sec/stockhealth.png', full_page=True)
        await pg.click('[data-swclear="uk|B0CKHW95HJ"]'); await pg.wait_for_timeout(1200); chk('Stock alerts · 1' in await pg.inner_text('#page'), 'cancel re-alert: back on the alert list')
        await pg.goto('http://127.0.0.1:3999/#shipments'); await pg.wait_for_timeout(2500); chk('Shipments' in await pg.inner_text('#page'), 'Shipments page opens')
        chk(not errs, 'no page errors ' + str(errs[:2]))
        await b.close()
asyncio.run(main()); srv.terminate(); print('ALL OK' if ok else 'SOME FAILED')
