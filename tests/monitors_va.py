# Monitors VA login on the page-test hub: every other page and API route refused, on the server
import json, re, subprocess, time, urllib.request, urllib.error, http.cookiejar, asyncio, os
H = '/tmp/claude-0/hubt'; BASE = 'http://127.0.0.1:3999'
ok = True
def chk(c, m):
    global ok; print(('ok   ' if c else 'FAIL ') + m); ok = ok and bool(c)
OWNER = [l.split('\t')[6].strip() for l in open(H + '/cj.txt') if 'hub_s' in l][0]
class NoRedir(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
op = urllib.request.build_opener(NoRedir)
def req(method, path, cookie=None, body=None, bearer=None, raw=False):
    h = {'Content-Type': 'application/json'} if body is not None else {}
    if cookie: h['Cookie'] = 'hub_s=' + cookie
    if bearer: h['Authorization'] = 'Bearer ' + bearer
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else (b'' if method in ('POST', 'PUT', 'PATCH', 'DELETE') else None), headers=h, method=method)
    try:
        with op.open(r, timeout=20) as x: data = x.read(); return x.status, dict(x.headers), data if raw else (json.loads(data) if data[:1] in (b'{', b'[') else data)
    except urllib.error.HTTPError as e:
        data = e.read(); return e.code, dict(e.headers), (json.loads(data) if data[:1] in (b'{', b'[') else data)
def login(u, p):
    s, h, b = req('POST', '/api/login', body={'username': u, 'password': p})
    c = re.search(r'hub_s=([A-Za-z0-9_-]+)', h.get('Set-Cookie', '') or '')
    return s, (c.group(1) if c else None), b
srv = subprocess.Popen(['node', 'server.js'], cwd=H + '/amazon-hub', stdout=open(H + '/mon_srv.log', 'w'), stderr=subprocess.STDOUT); time.sleep(3)
try:
    s, _, me = req('GET', '/api/me', OWNER); uid_name = me['username']
    req('GET', '/api/monitors', OWNER)  # creates the tables
    # load the real watchlist into the test hub's database, the way the 30-minute read does
    subprocess.run(['node', '-e', """
const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('%s/data/hub.db');
const uid = db.prepare('SELECT id FROM users WHERE username=?').get('%s').id;
db.exec('DELETE FROM mon_items; DELETE FROM mon_state; DELETE FROM mon_log'); try { db.exec(\"DELETE FROM oa_leads WHERE url LIKE 'https://www.ryman.co.uk/%%'\"); } catch (e) { }
const M = require('%s/amazon-hub/monitors.js')({ db, now: () => new Date().toISOString() });
console.log(M.importFile(uid, JSON.parse(require('fs').readFileSync('/home/claude/oa-leads/watchlist.json','utf8'))));""" % (H, uid_name, H)], check=True)
    s, _, v = req('GET', '/api/monitors', OWNER); chk(s == 200 and v['counts']['todo'] == 9, 'owner sees 9 To add')
    # make the VA logins (owner API)
    for u in ('va-mon-test', 'va-deals-test', 'va-both-test'):
        st, _, _ = req('GET', '/api/va', OWNER)
        lst = req('GET', '/api/va', OWNER)[2]['list']
        for x in lst:
            if x['username'] == u: req('DELETE', '/api/va?id=%d' % x['id'], OWNER)
    s, _, b = req('POST', '/api/va', OWNER, {'username': 'va-mon-test', 'password': 'monitor-pass-123', 'role': 'monitors'}); chk(s == 200, 'owner adds a Monitors VA login')
    s, _, b = req('POST', '/api/va', OWNER, {'username': 'va-deals-test', 'password': 'deals-pass-1234', 'role': 'deals'}); chk(s == 200, 'owner adds a Deals VA login')
    L = {x['username']: x for x in req('GET', '/api/va', OWNER)[2]['list']}
    chk(L['va-mon-test']['role'] == 'monitors' and L['va-deals-test']['role'] == 'deals', 'roles stored')
    s, VA, _ = login('va-mon-test', 'monitor-pass-123'); chk(s == 200 and VA, 'VA signs in')
    s, _, me = req('GET', '/api/me', VA); chk(me.get('va') and me.get('vaRole') == 'monitors', '/api/me: VA, monitors role')
    s, _, v = req('GET', '/api/monitors', VA); chk(s == 200 and v['counts']['todo'] == 9 and v['va'], 'VA sees the 9 To add')
    # every API route in server.js, GET and POST: refused unless it's one of the Monitors ones
    src = open('/home/claude/amazon-hub/server.js').read()
    routes = sorted(set(re.findall(r"'(/api/[A-Za-z0-9/_.-]*)'", src)) | {'/api/prep/' + 'a' * 24, '/api/prep/' + 'a' * 24 + '/status', '/api/feed/x', '/api/deals/hook/x', '/api/runner/x', '/api/accounts/x', '/api/admin/x', '/api/connections/1', '/api/nope'})
    allowed = {('GET', '/api/me'), ('GET', '/api/monitors'), ('POST', '/api/monitors/mark'), ('POST', '/api/monitors/connect'), ('POST', '/api/logout')}
    bad = []; n = 0
    for p in routes:
        for m in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE'):
            if (m, p) in allowed or p == '/api/logout': continue
            s, _, b = req(m, p, VA, {} if m != 'GET' else None); n += 1
            if s != 403: bad.append((m, p, s))
    chk(not bad, 'all %d other API requests (%d routes x 5 methods) refused with 403 %s' % (n, len(routes), bad[:8]))
    s, _, me2 = req('GET', '/api/me', VA); chk(s == 200, 'VA session still fine after all that (no lock-out)')
    # every other page / file
    pages = ['/', '/index.html', '/app.js', '/styles.css?x', '/review.html', '/review.js', '/lib/pdf.min.js', '/runner/runner.js', '/runner/install-runner.ps1', '/monitors.html', '/accounts', '/settings', '/anything/else', '/icon.svg']
    res = {p: req('GET', p, VA, raw=True) for p in pages}
    chk(res['/'][0] == 302 and res['/'][1].get('Location') == '/monitors' and res['/index.html'][0] == 302, '/ sends the VA to /monitors')
    chk(all(res[p][0] == 403 for p in ['/app.js', '/review.html', '/review.js', '/lib/pdf.min.js', '/runner/runner.js', '/runner/install-runner.ps1', '/monitors.html', '/accounts', '/settings', '/anything/else']), 'every other page and file refused: ' + str({p: res[p][0] for p in pages}))
    chk(req('GET', '/monitors', VA, raw=True)[0] == 200 and req('GET', '/monitors.js', VA, raw=True)[0] == 200 and req('GET', '/downloads/HubAIO.zip', VA, raw=True)[0] == 200, '/monitors, its script and the HubAIO download open')
    # the owner and a Deals VA are unaffected
    chk(req('GET', '/app.js', OWNER, raw=True)[0] == 200 and req('GET', '/api/state', OWNER)[0] == 200 and req('GET', '/api/va', OWNER)[0] == 200, 'owner: everything still opens')
    s, DV, _ = login('va-deals-test', 'deals-pass-1234'); chk(req('GET', '/api/deals', DV)[0] == 200 and req('GET', '/api/monitors', DV)[0] == 403 and req('GET', '/api/state', DV)[0] == 403, 'Deals VA: Deals only, as before')
    # mark as added and the owner sees who
    key = v['rows'][0]['key']; s, _, v2 = req('POST', '/api/monitors/mark', VA, {'key': key, 'action': 'added'})
    chk(s == 200 and [r for r in v2['rows'] if r['key'] == key][0]['state'] == 'added', 'VA marks one as added')
    s, _, vo = req('GET', '/api/monitors', OWNER); r = [r for r in vo['rows'] if r['key'] == key][0]; chk(r['by'] == 'va-mon-test' and vo['log'][0]['by'] == 'va-mon-test', 'owner sees what the VA marked and when')
    # the VA's HubAIO code: watch pages from the list only
    s, _, c = req('POST', '/api/monitors/connect', VA); TOK = c.get('token'); chk(s == 200 and TOK and c.get('key') == 'sourcing', 'VA gets a HubAIO code')
    # the code as the Monitors page builds it must pass HubAIO's own check (options.js parseCode), and its Connect test must succeed
    import base64
    code = 'HUBAIO1:' + base64.b64encode(json.dumps({'u': 'https://hub.taylorcrest.co.uk', 't': TOK, 'k': c['key']}, separators=(',', ':')).encode()).decode()
    pc = subprocess.run(['node', '-e', "const src=require('fs').readFileSync('/home/claude/hub-sync/options.js','utf8'); const f=src.slice(src.indexOf('function parseCode'), src.indexOf('$(\\'connect\\')')); global.atob=s=>Buffer.from(s,'base64').toString('binary'); eval(f); console.log(JSON.stringify(parseCode(process.argv[1])))", code], capture_output=True, text=True)
    chk(TOK.startswith('hub_') and '"k":"sourcing"' in pc.stdout, 'HubAIO accepts the code (its own parseCode): ' + (pc.stdout.strip()[:60] or pc.stderr[:200]))
    s, _, cf = req('GET', '/api/sync/config?key=sourcing', None, bearer=TOK); chk(s == 200 and cf['account']['label'] == 'Monitors (va-mon-test)' and cf['account']['domains'] == [] and set(cf) == {'account', 'sourcing'}, 'HubAIO Connect test succeeds and gives away nothing (%s)' % s)
    item = [r for r in v['rows'] if r['key'] != key][0]
    s, _, b = req('POST', '/api/oa/capture', None, {'url': item['url'], 'unitPrice': 5, 'qty': 1, 'title': 'x'}, bearer=TOK); chk(s == 403, 'HubAIO code: an OA buy is refused (%s)' % s)
    s, _, b = req('POST', '/api/oa/capture', None, {'lead': True, 'url': 'https://www.ryman.co.uk/something-else', 'target': 5, 'title': 'x'}, bearer=TOK); chk(s == 403, 'HubAIO code: a page not on the list is refused')
    s, _, b = req('POST', '/api/oa/capture', None, {'lead': True, 'url': item['url'], 'target': item['alertPrice'], 'title': item['title'], 'asin': item['asin'], 'price': item['pagePrice']}, bearer=TOK)
    chk(s == 200 and b.get('ok'), 'HubAIO code: a list page saves as a watch (%s %s)' % (s, b))
    r = [r for r in req('GET', '/api/monitors', OWNER)[2]['rows'] if r['key'] == item['key']][0]; chk(r['state'] == 'added' and r['by'] == 'va-mon-test', 'saved in HubAIO: ticked as added by the VA automatically')
    bad = [p for p in ['/api/accounts', '/api/sync/config?key=acc1', '/api/sync/pending', '/api/sell/actions', '/api/oa/check', '/api/deals/tiles', '/api/invoices/want'] if req('GET' if p != '/api/oa/check' else 'POST', p, None, {} if p == '/api/oa/check' else None, bearer=TOK)[0] not in (401, 403)]
    chk(not bad, 'HubAIO code can\'t reach anything else ' + str(bad))
    # switch the login off: signed out, can't sign in, HubAIO code dead
    s, _, _ = req('PATCH', '/api/va', OWNER, {'id': L['va-mon-test']['id'], 'disabled': True}); chk(s == 200, 'owner switches the VA off')
    chk(req('GET', '/api/monitors', VA)[0] == 401, 'switched off: the open session is signed out')
    s, c2, b = login('va-mon-test', 'monitor-pass-123'); chk(s == 403 and not c2, 'switched off: can\'t sign in (%s)' % s)
    chk(req('POST', '/api/oa/capture', None, {'lead': True, 'url': item['url'], 'target': 1}, bearer=TOK)[0] in (401, 403), 'switched off: HubAIO code no longer works')
    req('PATCH', '/api/va', OWNER, {'id': L['va-mon-test']['id'], 'disabled': False}); s, VA, _ = login('va-mon-test', 'monitor-pass-123'); chk(s == 200, 'switched back on: can sign in again')
    # Deals + Monitors in one login (Jasmine's): both pages, nothing else
    s, _, b = req('POST', '/api/va', OWNER, {'username': 'va-both-test', 'password': 'both-pass-12345', 'role': 'both'}); chk(s == 200, 'owner adds a Deals + Monitors login')
    s, BV, _ = login('va-both-test', 'both-pass-12345')
    chk(req('GET', '/api/deals', BV)[0] == 200 and req('GET', '/api/monitors', BV)[0] == 200 and req('POST', '/api/monitors/mark', BV, {'key': 'x', 'action': 'added'})[0] == 400, 'Deals + Monitors: both open')
    chk(req('GET', '/api/state', BV)[0] == 403 and req('GET', '/api/va', BV)[0] == 403 and req('GET', '/api/stockwatch', BV)[0] == 403 and req('GET', '/api/accounts/x', BV)[0] == 403, 'Deals + Monitors: everything else refused')
    chk(req('GET', '/api/me', BV)[2].get('vaRole') == 'both' and req('GET', '/', BV, raw=True)[0] == 200 and req('GET', '/monitors', BV, raw=True)[0] == 200, 'Deals + Monitors: hub page (Deals found) and Monitors page open')
    # role change from Settings
    bid = [x for x in req('GET', '/api/va', OWNER)[2]['list'] if x['username'] == 'va-deals-test'][0]['id']
    s, _, _ = req('PATCH', '/api/va', OWNER, {'id': bid, 'role': 'both'}); s2, DV2, _ = login('va-deals-test', 'deals-pass-1234')
    chk(s == 200 and req('GET', '/api/monitors', DV2)[0] == 200 and req('GET', '/api/deals', DV2)[0] == 200, 'owner changes a login to Deals + Monitors')
    open(H + '/va_cookie.txt', 'w').write(VA)
finally:
    srv.terminate()
print('ALL OK' if ok else 'SOME FAILED')
