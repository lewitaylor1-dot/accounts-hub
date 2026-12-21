const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE settings(user_id INT, discord_url TEXT)');
let V = 'different'; global.fetch = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: JSON.stringify({ verdict: V, why: 'Amazon is the vanilla one, shop is chocolate.', variant_word: V === 'different' ? 'vanilla' : null }) }] }) });
const D = require('/home/claude/amazon-hub/deals.js')({ db, now: () => new Date().toISOString(), sp: () => ({}), discordPost: async () => ({ ok: true }) });
D.rules(1); db.prepare("UPDATE deal_rules SET ai_key='k', ai_budget=3 WHERE user_id=1").run();
const ins = (t, a, conf) => db.prepare("INSERT INTO deal_items(user_id,url,title,amz_title,asin,match,price,bb,profit,roi,status,conf,conf_why) VALUES(1,?,?,?,?,'name',5,12,3,40,'new',?,?)").run('https://shop.test/' + Math.random(), t, a, 'B0' + Math.random().toString(36).slice(2, 10).toUpperCase(), conf, 'Name match');
ins('Whey Protein Chocolate 900g', 'Whey Protein Vanilla 900g', 80); ins('Lego 60312 Police Car', 'LEGO City 60312 Police Car', 70); ins('Shampoo 400ml', 'Shampoo 400ml Twin', 70);
(async () => {
  let ok = true; const g = id => db.prepare('SELECT status, reason, conf, conf_why, ai_check, wrong_ai FROM deal_items WHERE id=?').get(id);
  V = 'different'; await D.aiCheck(1, 1); let r = g(1); console.log(1, JSON.stringify(r)); ok = ok && r.status === 'wrong' && r.reason === 'claude' && /Self-review/.test(r.wrong_ai);
  ok = ok && !!db.prepare("SELECT 1 FROM deal_learn WHERE value='vanilla'").get();
  V = 'same'; await D.aiCheck(1, 2); r = g(2); console.log(2, JSON.stringify(r)); ok = ok && r.status === 'new' && r.conf === 85 && /Claude checked/.test(r.conf_why);
  V = 'unsure'; await D.aiCheck(1, 3); r = g(3); console.log(3, JSON.stringify(r)); ok = ok && r.status === 'new' && r.conf <= 64;
  ok = ok && D.unwrong(1, 1) && g(1).status === 'new' && !db.prepare("SELECT 1 FROM deal_skip WHERE kind='pair'").get();
  V = 'different'; await D.aiCheck(1, 1); ok = ok && g(1).status === 'new'; // a person put it back: not re-rejected
  D.aiAuto(1, false); db.prepare("UPDATE deal_items SET ai_check=NULL WHERE id=3").run(); await D.aiCheck(1, 3); ok = ok && g(3).ai_check === null;
  const v = D.view(1); ok = ok && v.selfChk && v.wrong.length === 0 && v.rules.ai_auto === 0;
  console.log(ok ? 'PASS' : 'FAIL');
})();
