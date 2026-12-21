# Monitors page in Chromium as the VA, phone size: lands on /monitors from anywhere, marks, survives reload
import asyncio, subprocess, time
from playwright.async_api import async_playwright
H = '/tmp/claude-0/hubt'; ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and bool(c)
VA = open(H + '/va_cookie.txt').read().strip()
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin='http://127.0.0.1:3999')
        await ctx.add_cookies([{'name': 'hub_s', 'value': VA, 'url': 'http://127.0.0.1:3999/'}]); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        for path in ['/', '/#accounts', '/#settings', '/index.html#deals']:
            await pg.goto('http://127.0.0.1:3999' + path); await pg.wait_for_timeout(800)
            chk(pg.url.split('#')[0].endswith('/monitors'), path + ' -> ' + pg.url)
        await pg.goto('http://127.0.0.1:3999/review.html'); chk('Not available on this login' in await pg.inner_text('body'), '/review.html refused in the browser')
        await pg.goto('http://127.0.0.1:3999/monitors'); await pg.wait_for_timeout(1500)
        t = await pg.inner_text('main'); chk('To do (' in t and 'Alert at or below' in t and 'Set up HubAIO' in t, 'page shows tabs, alert prices and HubAIO set-up')
        chk(await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'fits a phone screen (no sideways scroll)')
        await pg.screenshot(path='/tmp/claude-0/sec/monitors_phone.png', full_page=False)
        first = pg.locator('article').first; title = await first.locator('.title').inner_text()
        await first.locator('[data-copy][data-what="Alert price"]').click(); await pg.wait_for_timeout(300)
        clip = await pg.evaluate('navigator.clipboard.readText()'); chk(clip and clip.replace('.', '').isdigit(), 'Copy puts the alert price on the clipboard: ' + clip)
        await first.locator('[data-act="added"]').click(); await pg.wait_for_timeout(1000)
        await pg.reload(); await pg.wait_for_timeout(1500); await pg.click('[data-tab="added"]'); await pg.wait_for_timeout(300)
        chk(title in await pg.inner_text('main'), 'marked as added, still there after a refresh: ' + title)
        await pg.click('[data-tab="todo"]'); await pg.wait_for_timeout(300); f2 = pg.locator('article').first
        await f2.locator('[data-problem]').click(); await pg.click('[data-act="problem"]'); await pg.wait_for_timeout(600)
        chk('Say what the problem is' in await pg.inner_text('#toast'), 'Problem without a note is refused')
        await pg.fill('#pn', 'Page gone'); await pg.click('[data-act="problem"]'); await pg.wait_for_timeout(800); await pg.click('[data-tab="problem"]')
        chk('Problem: Page gone' in await pg.inner_text('main'), 'Problem saved with its note')
        await pg.evaluate("document.querySelector('details.card').open = true"); await pg.click('#mkCode'); await pg.wait_for_timeout(800); chk('HUBAIO1:' in await pg.inner_text('#codeBox'), 'HubAIO code shown')
        chk(not errs, 'no page errors ' + str(errs[:2]))
        await b.close()
asyncio.run(main()); srv.terminate(); print('ALL OK' if ok else 'SOME FAILED')
