# Replen alert settings on the Alerts page
import asyncio, subprocess, time
from playwright.async_api import async_playwright
H = '/tmp/claude-0/hubt'; ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and bool(c)
C = [l.split('\t')[6].strip() for l in open(H + '/cj.txt') if 'hub_s' in l][0]
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1300, 'height': 900}); await ctx.add_cookies([{'name': 'hub_s', 'value': C, 'url': 'http://127.0.0.1:3999/'}]); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto('http://127.0.0.1:3999/#alerts'); await pg.wait_for_timeout(2500)
        await pg.click('[data-fa="replen"]'); await pg.wait_for_timeout(1200)
        chk(await pg.locator('#rp_days').count() == 1 and await pg.locator('#rp_morning').is_checked(), 'Replen tab shows Morning / Afternoon / Evening and Days')
        await pg.fill('#rp_days', '8'); await pg.uncheck('#rp_afternoon'); await pg.click('#rpSave'); await pg.wait_for_timeout(1000)
        chk('8 days' in await pg.inner_text('body'), 'saved')
        await pg.reload(); await pg.wait_for_timeout(2500); await pg.click('[data-fa="replen"]'); await pg.wait_for_timeout(1200)
        chk(await pg.input_value('#rp_days') == '8' and not await pg.locator('#rp_afternoon').is_checked() and await pg.locator('#rp_evening').is_checked(), 'kept after a reload: 8 days, afternoon off')
        await pg.screenshot(path='/tmp/claude-0/sec/replen.png')
        await pg.fill('#rp_days', '0'); await pg.click('#rpSave'); await pg.wait_for_timeout(800); chk('1 to 60' in await pg.inner_text('body'), '0 days refused')
        await pg.fill('#rp_days', '7'); await pg.check('#rp_afternoon'); await pg.click('#rpSave'); await pg.wait_for_timeout(600)
        chk(not errs, 'no page errors ' + str(errs[:2])); await b.close()
asyncio.run(main()); srv.terminate(); print('ALL OK' if ok else 'SOME FAILED')
