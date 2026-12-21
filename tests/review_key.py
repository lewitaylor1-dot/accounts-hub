# Review-only key: held leads in, verdicts out, every other API route refused; the page works with it and no cookie
import json, re, subprocess, time, urllib.request, urllib.error, asyncio
H = '/tmp/claude-0/hubt'; BASE = 'http://127.0.0.1:3999'
ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and bool(c)
OWNER = [l.split('\t')[6].strip() for l in open(H + '/cj.txt') if 'hub_s' in l][0]
def req(method, path, cookie=None, body=None, bearer=None):
    h = {'Content-Type': 'application/json'} if body is not None else {}
    if cookie: h['Cookie'] = 'hub_s=' + cookie
    if bearer: h['Authorization'] = 'Bearer ' + bearer
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else (b'' if method != 'GET' else None), headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=20) as x: d = x.read(); return x.status, (json.loads(d) if d[:1] in (b'{', b'[') else d)
    except urllib.error.HTTPError as e:
        d = e.read(); return e.code, (json.loads(d) if d[:1] in (b'{', b'[') else d)
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=open(H + '/rk_srv.log', 'w'), stderr=subprocess.STDOUT); time.sleep(3)
try:
    s, b = req('POST', '/api/deals/review-key', OWNER, {}); K = b.get('token', ''); chk(s == 200 and K.startswith('hub_'), 'owner makes a review key')
    s, b = req('GET', '/api/deals/review?n=3', bearer=K); chk(s == 200 and 'items' in b and 'left' in b, 'key: GET held leads (%s waiting)' % b.get('left'))
    s, b = req('POST', '/api/deals/review', body={'items': []}, bearer=K); chk(s == 200, 'key: POST verdicts')
    src = open('/home/claude/amazon-hub/server.js').read()
    routes = sorted(set(re.findall(r"'(/api/[A-Za-z0-9/_.-]*)'", src)) | {'/api/accounts/x', '/api/connections/1', '/api/nope', '/api/feed/x', '/api/runner/x', '/api/deals/hook/x'})
    bad = []; n = 0
    for p in routes:
        for m in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE'):
            if p == '/api/deals/review' and m in ('GET', 'POST'): continue
            s, b = req(m, p, body={} if m != 'GET' else None, bearer=K); n += 1
            if s in (200, 201, 204): bad.append((m, p, s))
            if p == '/api/deals/review-key' and s != 403: bad.append((m, p, s))
    chk(not bad, 'all %d other API requests with the key refused %s' % (n, bad[:8]))
    s, b = req('GET', '/api/connections', OWNER); chk(any(c['label'] == 'Claude review key (held leads only)' for c in b.get('connections', [])), 'shows in Connections with its own label')
    # the page itself, signed out, with the key in the address fragment
    from playwright.async_api import async_playwright
    async def page():
        async with async_playwright() as pw:
            br = await pw.chromium.launch(); pg = await br.new_page()
            await pg.goto(BASE + '/review.html?n=4#k=' + K); await pg.wait_for_function("document.getElementById('hd').textContent.length > 0 && !/Loading/i.test(document.getElementById('hd').textContent)", timeout=10000)
            hd = await pg.text_content('#hd'); d = await pg.evaluate('HubReview.data()'); r = await pg.evaluate('HubReview.submit([])')
            await pg.goto(BASE + '/review.html?n=5#k=hub_wrongwrongwrongwrongwrongwrong'); await pg.wait_for_timeout(1500); bad_hd = await pg.text_content('#hd')
            await pg.goto(BASE + '/review.html?n=4'); await pg.wait_for_timeout(1500); none_hd = await pg.text_content('#hd')
            await br.close(); return hd, d, r, bad_hd, none_hd
    hd, d, r, bad_hd, none_hd = asyncio.run(page())
    chk('Held leads' in hd and isinstance(d, list), 'page loads leads with the key, no sign-in: ' + hd)
    chk(isinstance(r, dict), 'page submits with the key')
    chk('not accepted' in bad_hd, 'wrong key: ' + bad_hd); chk('Not signed in' in none_hd, 'no key, no cookie: ' + none_hd)
    s, b = req('DELETE', '/api/deals/review-key', OWNER); s, b = req('GET', '/api/deals/review?n=1', bearer=K); chk(s == 401, 'switched off: key refused (%d)' % s)
finally:
    srv.terminate()
print('ALL OK' if ok else 'SOME FAILED')
