# Every hub page, desktop and phone: any page error, any request that failed, any table running off a phone screen
import asyncio, sys
from playwright.async_api import async_playwright
BASE = 'http://127.0.0.1:3999'
VIEWS = "today calendar sns codes prep settings purchases alerts spend invoices mout morders minv listings stk journey prepsheet accounts emails status mover oa rebuy deals selling tracking shipments stockwatch monitors".split()
def ck(f):
    return [{'name':x[5],'value':x[6],'domain':'127.0.0.1','path':'/'} for x in (l.strip().split('\t') for l in open(f) if '\t' in l)]
async def main():
    bad = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, vw in [('desktop', {'width':1300,'height':900}), ('phone', {'width':390,'height':844})]:
            c = await b.new_context(viewport=vw); await c.add_cookies(ck(sys.argv[1])); pg = await c.new_page()
            errs = []; fails = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
            pg.on('response', lambda r: fails.append(r.url.replace(BASE, '') + ' ' + str(r.status)) if r.status >= 500 and '127.0.0.1' in r.url else None)
            await pg.goto(BASE + '/#today'); await pg.wait_for_timeout(2500)
            for v in VIEWS:
                errs.clear(); fails.clear()
                await pg.evaluate("v => { location.hash = v; }", v); await pg.wait_for_timeout(1300)
                wide = await pg.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
                if errs or fails or (name == 'phone' and wide):
                    bad += 1; print('FAIL', name, v, errs[:2], fails[:2], 'page wider than screen' if wide and name == 'phone' else '')
            # every menu drawer opens without errors
            if name == 'desktop':
                for m in await pg.evaluate("[...new Set([...document.querySelectorAll('[data-menu]')].map(x => x.dataset.menu))].filter(x => x !== 'logout' && x !== 'theme')"):
                    errs.clear(); await pg.evaluate("m => { const b = document.querySelector('[data-menu=\"' + m + '\"]'); b && b.click(); }", m); await pg.wait_for_timeout(700)
                    if errs: bad += 1; print('FAIL drawer', m, errs[:2])
                    await pg.keyboard.press('Escape')
        await b.close()
    print('PAGES PASS' if not bad else 'PAGES: %d problem(s)' % bad)
asyncio.run(main())
