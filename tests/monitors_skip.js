// Monitors skips items you're gated on (Amazon's answer) and ones needing too big a price drop; both come back when that changes
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT PRIMARY KEY, discord_url TEXT, sheet_secret TEXT); CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1); INSERT INTO settings(user_id) VALUES(1)');
let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) ok = false; };
let T = Date.parse('2026-12-23T10:00:00Z'); const now = () => new Date(T).toISOString(); const meta = {};
const retailerOf = u => { try { const h = new URL(u).hostname.replace(/^www\./, ''); return { domain: h, name: h.split('.')[0] }; } catch (e) { return null; } };
const OA = require('/home/claude/amazon-hub/oa.js')({ db, now, metaGet: k => meta[k], metaSet: (k, v) => { meta[k] = v; }, discordPost: async () => ({ ok: true }), retailerOf });
const GATED = new Set(['B00000000G']); let asked = 0;
const MON = require('/home/claude/amazon-hub/monitors.js')({ db, now, addWatch: (u, b) => OA.captureLead(u, b), gateOf: async (u, a) => { asked++; return GATED.has(a) ? { gated: true, code: 'APPROVAL_REQUIRED', why: 'You need approval to list in this brand' } : { gated: false }; } });
const it = (asin, target, cost) => ({ asin, title: 'T ' + asin, target_cost: target, status: 'watching', shops: [{ retailer: 'Ryman', url: 'https://www.ryman.co.uk/' + asin, cost_now: cost }] });
const WL = { items: [it('B00000000A', 9.5, 10), it('B00000000G', 9.5, 10), it('B00000000F', 7, 10)] }; // A ok (5% drop), G gated, F needs 30%
(async () => {
  MON.importFile(1, WL); let v = MON.view(1);
  chk(v.rows.length === 2 && !v.rows.some(r => r.asin === 'B00000000F') && v.skipped.some(x => x.asin === 'B00000000F' && /30% price drop/.test(x.skip)), 'needs a 30% drop (limit 10%): not monitored, listed with why');
  chk(v.rows.some(r => r.asin === 'B00000000G' && r.state === 'added'), 'gating not known yet: watched for now');
  await MON.gatePass(1); v = MON.view(1); const L = a => db.prepare('SELECT paused FROM oa_leads WHERE url LIKE ?').get('%' + a);
  chk(asked === 3, 'asked Amazon once per ASIN (' + asked + ')');
  chk(!v.rows.some(r => r.asin === 'B00000000G') && v.skipped.some(x => x.asin === 'B00000000G' && /Gated/.test(x.skip)) && L('B00000000G').paused === 1, 'gated -> watch paused, shown under Not monitored');
  await MON.gatePass(1); chk(asked === 3, 'not asked again within a week');
  MON.setCfg(1, { maxDrop: 35 }); v = MON.view(1); chk(v.rows.some(r => r.asin === 'B00000000F' && r.state === 'added'), 'limit raised to 35%: the 30% one is monitored');
  MON.setCfg(1, { skipGated: false }); v = MON.view(1); chk(v.rows.some(r => r.asin === 'B00000000G' && r.state === 'added') && L('B00000000G').paused === 0, '"skip gated" off: gated one watched again');
  MON.setCfg(1, { skipGated: true, maxDrop: 10 }); GATED.delete('B00000000G'); T += 8 * 864e5; await MON.gatePass(1); v = MON.view(1);
  chk(v.rows.some(r => r.asin === 'B00000000G' && r.state === 'added'), 'ungated (re-asked after a week): monitored again');
  let bad = false; try { MON.setCfg(1, { maxDrop: 90 }); } catch (e) { bad = true; } chk(bad, 'a silly limit is refused');
  console.log(ok ? 'ALL OK' : 'SOME FAILED');
})();
