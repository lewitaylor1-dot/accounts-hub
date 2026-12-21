# Runs HubAIO's tracking readers (page-lib.js) in Chromium against the test pages.
import asyncio, json, subprocess, sys, time, os
from playwright.async_api import async_playwright
FIX = '/home/claude/tests/fixtures/trk'; LIB = open('/home/claude/hub-sync/page-lib.js').read()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=FIX, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and c
async def run(pg, f, fn, arg=None):
    await pg.goto('http://127.0.0.1:8765/' + f); await pg.add_script_tag(content=LIB)
    return await pg.evaluate('a => globalThis.HUBLIB[a[0]](...(a[1] ? [a[1]] : []))', [fn, arg])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        r = await run(pg, 'order_match.html', 'trackOrder')
        A = 'B0F6LSBP6C'; units = sum(i['quantity'] for x in r['parcels'] for i in x['items'] if i['asin'] == A)
        chk(r['success'] and len(r['parcels']) == 3 and units == 30, 'multi-parcel order: 3 parcels, 30/30 units of the searched ASIN')
        chk(r['parcels'][0]['items'][1] == {'asin': 'B0OTHER123', 'title': 'Other thing', 'quantity': 2}, 'second product on a parcel paired with its own quantity')
        chk(r['parcels'][0]['statusHeading'] == 'Delivered 16 December' and 'front door' in r['parcels'][0]['statusDetail'], 'status heading and detail')
        chk(all('/progress-tracker/package?' in x['trackUrl'] for x in r['parcels']), 'each parcel has its own Track package link')
        print('     parcel 1:', json.dumps(r['parcels'][0])[:300])
        r = await run(pg, 'order_mismatch.html', 'trackOrder'); u = sum(i['quantity'] for x in r['parcels'] for i in x['items'])
        chk(r['success'] and u == 20 and r['parcels'][1]['trackUrl'] is None, 'Business order: 20 of 30 units in parcels; parcel without a link (preship cancel link skipped)')
        r = await run(pg, 'order_fallback.html', 'trackOrder'); chk(r['success'] and len(r['parcels']) == 2 and r['parcels'][0]['items'] == [], 'no component markup: distinct tracking links only')
        r = await run(pg, 'order_none.html', 'trackOrder'); chk(not r['success'] and r['reason'] == 'no-parcels', 'no parcels: clear failure (' + r['error'] + ')')
        r = await run(pg, 'signin.html', 'trackOrder'); chk(not r['success'] and r['reason'] == 'not-logged-in', 'signed out: ' + r['error'])
        r = await run(pg, 'signin.html', 'trackPackage', '203-1'); chk(not r['success'] and r['reason'] == 'not-logged-in', 'signed out on a tracking page too')
        r = await run(pg, 'track_delivered.html', 'trackPackage', '203-1111111-1111111')
        print('     delivered:', json.dumps({k: r[k] for k in ['carrier', 'trackingId', 'status', 'deliveredAt', 'popupFound']}), '| events', json.dumps(r['events']))
        chk(r['popupFound'] and r['carrier'] == 'Royal Mail' and r['trackingId'] == 'AB123456789GB', 'pop-up opened, carrier and tracking number')
        chk(r['deliveredAt'] == {'date': 'Tuesday, 16 December', 'time': '14:40', 'line': 'Delivered'}, 'delivered at Tue 16 Dec 14:40 (not "Out for delivery")')
        chk(len(r['events']) == 4 and r['events'][2] == {'date': 'Monday, 15 December', 'time': '21:03', 'text': 'Package arrived at the carrier facility'}, 'all 4 update events with dates')
        chk(r['pageText'].startswith('[SEE ALL UPDATES POP-UP]'), 'raw text sent back, pop-up first')
        r = await run(pg, 'track_transit.html', 'trackPackage', 'x')
        print('     transit:', json.dumps({k: r[k] for k in ['carrier', 'trackingId', 'status', 'deliveredAt', 'popupFound']}), '| events', len(r['events']))
        chk(r['carrier'] == 'DPD' and r['trackingId'] == '15501234567890' and r['deliveredAt'] is None and r['status'].startswith('Arriving') and len(r['events']) == 2, 'in transit: DPD, 14-digit number, not delivered, inline history')
        r = await run(pg, 'track_de.html', 'trackPackage', 'x')
        print('     amazon.de:', json.dumps({k: r[k] for k in ['carrier', 'trackingId', 'status', 'deliveredAt']}))
        chk(r['carrier'] == 'DHL' and r['trackingId'] == '00340434161234567890' and r['deliveredAt'] and r['deliveredAt']['time'] == '13:05', 'German page: DHL, Sendungsnummer, Zugestellt 13:05')
        await b.close()
asyncio.run(main()); srv.terminate(); print('ALL OK' if ok else 'SOME FAILED')
