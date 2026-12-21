#!/bin/bash
# Full check before an update goes out: syntax of every file, unit tests, then every page on desktop and phone
cd /home/claude || exit 1
fail=0
for f in amazon-hub/*.js amazon-hub/public/app.js hub-sync/*.js; do node --check "$f" 2>/dev/null || { echo "SYNTAX $f"; fail=1; }; done
for t in tests/*.js; do out=$(cd /tmp/claude-0/t && timeout 60 node "/home/claude/$t" 2>&1); echo "$out" | grep -qE "^FAIL|FAIL$|Error:" && { echo "UNIT FAIL $t"; echo "$out" | grep -E "FAIL|Error" | head -3; fail=1; } || echo "unit ok $t"; done
H=/tmp/claude-0/hubt
cp -r amazon-hub/* $H/amazon-hub/
node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('$H/data/hub.db');d.exec(\"UPDATE users SET totp_secret='JBSWY3DPEHPK3PXP' WHERE is_admin=1 AND totp_secret IS NULL\");d.exec('UPDATE sessions SET last_seen=NULL')" 2>/dev/null # test admin has 2FA on, sessions fresh
pkill -f "node server.js" 2>/dev/null; (cd $H/amazon-hub && node server.js > $H/log.txt 2>&1 &); sleep 4
pkill -f "node server.js"; python3 tests/monitors_va.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1; python3 tests/monitors_ui.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1; python3 tests/replen_ui.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1; python3 tests/sw_ui.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1; python3 tests/review_key.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1; (cd $H/amazon-hub && node server.js > $H/log.txt 2>&1 &); sleep 4
python3 tests/trk_readers.py 2>&1 | grep -E "FAIL|ALL OK|SOME" || fail=1
python3 tests/pages.py $H/cj.txt 2>&1 | grep -v "agent-proxy\|googleapis\|If you need\|Allowed domains\|Use the Read" || fail=1
pkill -f "node server.js" 2>/dev/null
grep -iE "error|exception" $H/log.txt | grep -v "discord\|fetch failed\|ENOTFOUND\|getaddrinfo" | head -5
exit $fail
