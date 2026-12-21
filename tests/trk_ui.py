# The Tracking page in Chromium, on the page-test hub (tester login, one order with a seeded tracking result)
import asyncio, subprocess, time
from playwright.async_api import async_playwright
H = '/tmp/claude-0/hubt'
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2.5)
C = [l.split('\t')[6].strip() for l in open(H + '/cj.txt') if 'hub_s' in l][0]
ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and c
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 900}, accept_downloads=True)
        await ctx.add_cookies([{'name': 'hub_s', 'value': C, 'url': 'http://127.0.0.1:3999/'}]); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto('http://127.0.0.1:3999/'); await pg.wait_for_selector('[data-view="tracking"]', state='attached', timeout=15000); await pg.wait_for_timeout(1500); print('     me:', await pg.evaluate("fetch('/api/me').then(async r => r.status + ' ' + (await r.text()).slice(0,120))"), await ctx.cookies())
        await pg.locator('[data-view="tracking"]:visible').first.click(); await pg.wait_for_selector('#trkQ', timeout=10000)
        await pg.fill('#trkQ', 'https://www.amazon.co.uk/Maybelline/dp/B0DGQVHF9S/ref=x'); await pg.click('#trkGo'); await pg.wait_for_timeout(1500)
        txt = await pg.inner_text('#page')
        chk('1 order for B0DGQVHF9S · 1 with saved tracking' in txt, 'summary line')
        chk('2 parcels' in txt and '5/6 units' in txt, 'tracking status: 2 parcels · 5/6 units')
        await pg.screenshot(path='/tmp/claude-0/sec/trk_page.png')
        await pg.click('[data-trkdet]'); await pg.wait_for_timeout(1200)
        m = await pg.inner_text('#trkModal')
        chk('1 unit not in any parcel yet' in m and 'ordered 6 · in parcels 5 · delivered 4' in m and 'whole order: 11 of 18 units' in m, 'units check line')
        chk('AB123456789GB' in m and 'Update history (8)' in m and 'Total B0DGQVHF9S: 5 of 6' in m, 'parcels table, history, footer')
        chk(await pg.locator('#trkModal b:text("Evri")').count() == 0 and '<b>Evri</b>' in m, 'carrier text from Amazon shown as text, not HTML')
        await pg.screenshot(path='/tmp/claude-0/sec/trk_modal.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300); chk(await pg.locator('#trkModal').count() == 0, 'Esc closes the pop-up')
        await pg.click('[data-trkdet]'); await pg.wait_for_timeout(600); await pg.mouse.click(10, 10); await pg.wait_for_timeout(300); chk(await pg.locator('#trkModal').count() == 0, 'click outside closes it')
        async with pg.expect_download() as dl: await pg.click('#trkCsv')
        csv = open(await (await dl.value).path()).read().splitlines(); print('     csv:', csv[0][:100]); print('     row:', csv[2][:160])
        chk(csv[0].startswith('account,order_number,order_date,searched_asin,units_ordered') and len(csv) == 3 and '="5070570350"' in csv[2], 'CSV: header, one row per parcel, long digit number kept as text')
        await pg.check('#trkAll'); await pg.wait_for_timeout(300); chk('Get tracking for 1 selected' in await pg.inner_text('#page'), 'select all')
        chk(not errs, 'no page errors ' + str(errs[:2]))
        await b.close()
asyncio.run(main()); srv.terminate(); print('ALL OK' if ok else 'SOME FAILED')
