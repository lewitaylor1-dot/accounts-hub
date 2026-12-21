// A small read-only IMAP client (no dependencies): sign in with an app password, open INBOX read-only (EXAMINE),
// list message UIDs since a date, fetch headers, then fetch whole messages. Nothing is ever marked read, moved or deleted.
'use strict';
const tls = require('node:tls');

function quote(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }

class Imap {
  constructor({ host, port = 993, user, pass, token, timeout = +process.env.HUB_IMAP_TIMEOUT || 45000 }) { Object.assign(this, { host, port, user, pass, token, timeout }); this.n = 0; this.buf = Buffer.alloc(0); this.waiters = []; this.untagged = []; this.cur = null; }
  connect() {
    return new Promise((resolve, reject) => {
      const sock = tls.connect({ host: this.host, port: this.port, servername: this.host, timeout: this.timeout }, () => {});
      this.sock = sock; let greeted = false;
      sock.on('data', d => { this.buf = Buffer.concat([this.buf, d]); if (!greeted) { const i = this.buf.indexOf('\r\n'); if (i >= 0) { const line = this.buf.slice(0, i).toString('latin1'); this.buf = this.buf.slice(i + 2); greeted = true; if (/^\* (OK|PREAUTH)/i.test(line)) resolve(); else reject(new Error('Server said: ' + line.slice(0, 120))); } } this.pump(); });
      sock.on('timeout', () => { sock.destroy(new Error('The mail server stopped answering')); });
      sock.on('error', e => { if (!greeted) reject(e); this.fail(e); });
      sock.on('close', () => { this.closed = true; this.fail(new Error('The mail server closed the connection')); });
    });
  }
  fail(e) { const w = this.waiters.splice(0); for (const x of w) x.reject(e); }
  // turn the byte stream into responses: each is a list of text pieces and literal Buffers
  pump() {
    for (;;) {
      if (!this.cur) this.cur = [];
      const i = this.buf.indexOf('\r\n'); if (i < 0) return;
      const line = this.buf.slice(0, i).toString('latin1'); const m = /\{(\d+)\}$/.exec(line);
      if (m) { const n = +m[1]; if (this.buf.length < i + 2 + n) return; this.cur.push(line); this.cur.push(this.buf.slice(i + 2, i + 2 + n)); this.buf = this.buf.slice(i + 2 + n); continue; }
      this.buf = this.buf.slice(i + 2); this.cur.push(line); const resp = this.cur; this.cur = null;
      const first = typeof resp[0] === 'string' ? resp[0] : '';
      const w = this.waiters[0];
      if (w && first.startsWith(w.tag + ' ')) { this.waiters.shift(); const ok = /^\S+ OK/i.test(first); const got = this.untagged; this.untagged = []; ok ? w.resolve({ status: first, untagged: got }) : w.reject(new Error(first.replace(/^\S+ (NO|BAD) ?/i, '').replace(/^\[[^\]]*\] ?/, '').slice(0, 200) || 'Command refused')); }
      else if (first.startsWith('+')) { if (this.sock) this.sock.write('\r\n'); } // a failed XOAUTH2 sends its error as a continuation: answer with an empty line to get the NO
      else this.untagged.push(resp);
    }
  }
  cmd(text) { const tag = 'h' + (++this.n); return new Promise((resolve, reject) => { if (this.closed || !this.sock || this.sock.destroyed) return reject(new Error('The mail server closed the connection')); this.waiters.push({ tag, resolve, reject }); this.sock.write(tag + ' ' + text + '\r\n'); }); }
  async login() { if (this.token) return this.cmd('AUTHENTICATE XOAUTH2 ' + Buffer.from('user=' + this.user + '\x01auth=Bearer ' + this.token + '\x01\x01').toString('base64')); await this.cmd('LOGIN ' + quote(this.user) + ' ' + quote(this.pass)); }
  async examine(box = 'INBOX') { const r = await this.cmd('EXAMINE ' + quote(box)); let uidValidity = null, exists = 0; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); const a = /UIDVALIDITY (\d+)/i.exec(t); if (a) uidValidity = a[1]; const b = /^\* (\d+) EXISTS/i.exec(t); if (b) exists = +b[1]; } return { uidValidity, exists }; }
  async searchSince(date) { const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getUTCMonth()]; const r = await this.cmd('UID SEARCH SINCE ' + date.getUTCDate() + '-' + mon + '-' + date.getUTCFullYear());
    const out = []; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); const m = /^\* SEARCH ?(.*)$/i.exec(t); if (m) out.push(...m[1].trim().split(/\s+/).filter(Boolean).map(Number)); } return out.sort((a, b) => a - b); }
  async headers(uids) { // headers + size for a batch of UIDs
    if (!uids.length) return []; const r = await this.cmd('UID FETCH ' + uids.join(',') + ' (UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM TO DELIVERED-TO SUBJECT DATE MESSAGE-ID CONTENT-TYPE LIST-UNSUBSCRIBE)])');
    const out = []; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); if (!/ FETCH /i.test(t)) continue; const uid = +((/UID (\d+)/i.exec(t) || [])[1] || 0); const size = +((/RFC822\.SIZE (\d+)/i.exec(t) || [])[1] || 0); const lit = u.find(x => Buffer.isBuffer(x)); if (uid) out.push({ uid, size, head: lit || Buffer.alloc(0) }); } return out;
  }
  async body(uid, max) { // the whole message, or its first `max` bytes for very large ones
    const r = await this.cmd('UID FETCH ' + uid + ' (UID BODY.PEEK[]' + (max ? '<0.' + max + '>' : '') + ')');
    for (const u of r.untagged) { const lit = u.find(x => Buffer.isBuffer(x)); if (lit) return lit; } return null;
  }
  // ---- clean-up only (Mailboxes › Clean up): everything above is read-only ----
  async headerFields(uids, fields) {
    if (!uids.length) return []; const r = await this.cmd('UID FETCH ' + uids.join(',') + ' (UID BODY.PEEK[HEADER.FIELDS (' + fields.join(' ') + ')])');
    const out = []; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); if (!/ FETCH /i.test(t)) continue; const uid = +((/UID (\d+)/i.exec(t) || [])[1] || 0); const lit = u.find(x => Buffer.isBuffer(x)); if (uid) out.push({ uid, head: lit || Buffer.alloc(0) }); } return out;
  }
  async caps() { const r = await this.cmd('CAPABILITY'); const t = r.untagged.map(u => u.filter(x => typeof x === 'string').join(' ')).join(' ').toUpperCase(); return new Set(t.replace(/^\* CAPABILITY /, '').split(/\s+/)); }
  async trashFolder() { // the mailbox's own Trash / Bin / Deleted Items, by its special-use flag first, then by name
    const r = await this.cmd('LIST "" "*"'); const boxes = [];
    for (const u of r.untagged) { const parts = u.filter(x => typeof x === 'string'); const t = parts.join(' '); const m = /^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.*)$/i.exec(t); if (!m) continue;
      let name = m[2].trim(); const lit = u.find(x => Buffer.isBuffer(x)); if (/^\{\d+\}$/.test(name) && lit) name = lit.toString('utf8'); name = name.replace(/^"(.*)"$/, '$1').replace(/\\(["\\])/g, '$1'); boxes.push({ flags: m[1], name }); }
    const flagged = boxes.find(b => /\\Trash/i.test(b.flags)); if (flagged) return flagged.name;
    const byName = boxes.find(b => /^(\[Gmail\]\/(Bin|Trash)|\[Google Mail\]\/(Bin|Trash)|Trash|Bin|Deleted Messages|Deleted Items|INBOX\.Trash)$/i.test(b.name)); return byName ? byName.name : null;
  }
  async selectRW(box = 'INBOX') { const r = await this.cmd('SELECT ' + quote(box)); let uidValidity = null; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); const a = /UIDVALIDITY (\d+)/i.exec(t); if (a) uidValidity = a[1]; } return { uidValidity }; }
  async searchFrom(email) { const r = await this.cmd('UID SEARCH FROM ' + quote(email)); const out = []; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); const m = /^\* SEARCH ?(.*)$/i.exec(t); if (m) out.push(...m[1].trim().split(/\s+/).filter(Boolean).map(Number)); } return out; }
  async searchHeader(name, value) { const r = await this.cmd('UID SEARCH HEADER ' + name + ' ' + quote(value)); const out = []; for (const u of r.untagged) { const t = u.filter(x => typeof x === 'string').join(' '); const m = /^\* SEARCH ?(.*)$/i.exec(t); if (m) out.push(...m[1].trim().split(/\s+/).filter(Boolean).map(Number)); } return out; }
  async moveTo(uids, box, caps) { // MOVE where the server has it; otherwise copy, then flag only these messages (never a bare EXPUNGE)
    for (let i = 0; i < uids.length; i += 200) {
      const set = uids.slice(i, i + 200).join(',');
      if (caps.has('MOVE')) { await this.cmd('UID MOVE ' + set + ' ' + quote(box)); continue; }
      await this.cmd('UID COPY ' + set + ' ' + quote(box)); await this.cmd('UID STORE ' + set + ' +FLAGS.SILENT (\\Deleted)');
      if (caps.has('UIDPLUS')) await this.cmd('UID EXPUNGE ' + set);
    }
  }
  async logout() { if (this.closed || !this.sock || this.sock.destroyed) return; try { await Promise.race([this.cmd('LOGOUT'), new Promise(r => setTimeout(r, 3000))]); } catch (e) { } try { this.sock.end(); } catch (e) { } }
}

// ---------- MIME ----------
function decodeWords(s) { // =?utf-8?B?...?= / =?iso-8859-1?Q?...?=
  return String(s || '').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (all, cs, enc, txt) => {
    try { const b = /b/i.test(enc) ? Buffer.from(txt, 'base64') : Buffer.from(txt.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1'); return dec(b, cs); } catch (e) { return all; } });
}
function dec(buf, cs) { cs = String(cs || 'utf-8').toLowerCase().replace(/^(us-ascii|ascii)$/, 'utf-8'); try { return new TextDecoder(cs).decode(buf); } catch (e) { return buf.toString('utf8'); } }
// headers are meant to be ASCII, but some senders put raw UTF-8 in them: use UTF-8 when it decodes cleanly, Latin-1 otherwise
const hdrText = buf => { const u = buf.toString('utf8'); return u.includes('\ufffd') ? buf.toString('latin1') : u; };
function parseHeaders(text) {
  const h = {}; const lines = String(text).replace(/\r\n[ \t]+/g, ' ').split(/\r?\n/);
  for (const l of lines) { const i = l.indexOf(':'); if (i <= 0) continue; const k = l.slice(0, i).trim().toLowerCase(); const v = l.slice(i + 1).trim(); if (!(k in h)) h[k] = v; }
  return h;
}
function param(v, name) { const m = new RegExp('(?:^|;)\\s*' + name + '\\*?=\\s*(?:"([^"]*)"|([^;\\s]*))', 'i').exec(v || ''); if (!m) return ''; let x = m[1] ?? m[2] ?? ''; if (/^[\w-]+''/.test(x)) { try { x = decodeURIComponent(x.replace(/^[\w-]+''/, '')); } catch (e) { } } return decodeWords(x); }
function qp(s) { return Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1'); }
function parse(buf, depth = 0) { // -> { headers, text, html, attachments:[{name, type, data}] }
  const raw = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf));
  let i = raw.indexOf('\r\n\r\n'); let sep = 4; if (i < 0) { i = raw.indexOf('\n\n'); sep = 2; } if (i < 0) { i = raw.length; sep = 0; }
  const headers = parseHeaders(hdrText(raw.slice(0, i))); const bodyBuf = raw.slice(i + sep);
  const ctype = headers['content-type'] || 'text/plain'; const type = ctype.split(';')[0].trim().toLowerCase(); const cte = (headers['content-transfer-encoding'] || '').toLowerCase();
  const out = { headers, text: '', html: '', attachments: [] };
  if (type.startsWith('multipart/') && depth < 8) {
    const b = param(ctype, 'boundary'); if (!b) return out;
    const parts = bodyBuf.toString('latin1').split('--' + b); parts.shift();
    for (const p of parts) { if (p.startsWith('--')) break; const sub = parse(Buffer.from(p.replace(/^\r?\n/, ''), 'latin1'), depth + 1); if (!out.text && sub.text) out.text = sub.text; if (!out.html && sub.html) out.html = sub.html; out.attachments.push(...sub.attachments); }
    return out;
  }
  let data = bodyBuf; if (cte === 'base64') data = Buffer.from(bodyBuf.toString('latin1').replace(/\s+/g, ''), 'base64'); else if (cte === 'quoted-printable') data = qp(bodyBuf.toString('latin1'));
  const disp = headers['content-disposition'] || ''; const name = param(disp, 'filename') || param(ctype, 'name');
  if (type === 'text/plain' && !/attachment/i.test(disp)) out.text = dec(data, param(ctype, 'charset'));
  else if (type === 'text/html' && !/attachment/i.test(disp)) out.html = dec(data, param(ctype, 'charset'));
  else if (type === 'message/rfc822' && depth < 8) { const sub = parse(data, depth + 1); out.text = sub.text; out.html = sub.html; out.attachments = sub.attachments; }
  else if (name || /attachment/i.test(disp)) out.attachments.push({ name: name || 'attachment', type, data });
  return out;
}
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", pound: '£', euro: '€', middot: '·', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', hellip: '…', copy: '©', reg: '®', trade: '™' };
function htmlText(h) {
  return String(h || '').replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table|td)>/gi, m => /td/i.test(m) ? ' \t ' : '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m)
    .replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function links(h) { const out = []; const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi; let m; while ((m = re.exec(h || '')) && out.length < 300) out.push({ href: m[1].replace(/&amp;/g, '&'), text: htmlText(m[2]).slice(0, 80) }); return out; }
function addr(v) { const s = decodeWords(v || ''); const m = /<([^>]+)>/.exec(s); const email = (m ? m[1] : s).trim().toLowerCase().replace(/^.*\s/, ''); const name = (m ? s.slice(0, m.index) : '').replace(/["']/g, '').trim(); return { email, name }; }

module.exports = { hdrText, Imap, parse, parseHeaders, decodeWords, htmlText, links, addr };
