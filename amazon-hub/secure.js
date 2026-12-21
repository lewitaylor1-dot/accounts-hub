// Shared security helpers.
// 1) seal/open: AES-256-GCM for keys stored in the database (API keys, tokens, webhook addresses).
//    The key lives in the data folder (hub.key), never in the database, so a copied database or backup
//    does not reveal them. Values written before this existed are plain text: open() passes them through.
// 2) publicUrl: before the server fetches an address that came from outside (a monitor's link, a shop page),
//    check it resolves only to public internet addresses: never this machine, the local network or a cloud metadata address.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');

module.exports = ({ dataDir }) => {
  const KEY_FILE = path.join(dataDir, 'hub.key');
  let KEY = null;
  const key = () => {
    if (KEY) return KEY;
    try { KEY = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex'); if (KEY.length !== 32) throw new Error('bad key'); }
    catch (e) { KEY = crypto.randomBytes(32); fs.writeFileSync(KEY_FILE, KEY.toString('hex'), { mode: 0o600 }); }
    return KEY;
  };
  const PRE = 'enc1:';
  const sealed = s => typeof s === 'string' && s.startsWith(PRE);
  function seal(s) {
    if (s == null || s === '' || sealed(s)) return s;
    const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const ct = Buffer.concat([c.update(String(s), 'utf8'), c.final()]);
    return PRE + [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.');
  }
  function open(s) {
    if (!sealed(s)) return s;
    try { const [iv, tag, ct] = s.slice(PRE.length).split('.').map(x => Buffer.from(x, 'base64'));
      const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(ct), d.final()]).toString('utf8'); }
    catch (e) { return null; } // wrong key (hub.key replaced): treated as not set
  }
  // whole-file encryption for off-server backups (a separate key, so you can keep it somewhere safe)
  const BK_FILE = path.join(dataDir, 'backup.key');
  const backupKey = () => { try { const k = Buffer.from(fs.readFileSync(BK_FILE, 'utf8').trim(), 'hex'); if (k.length === 32) return k; } catch (e) { }
    const k = crypto.randomBytes(32); fs.writeFileSync(BK_FILE, k.toString('hex'), { mode: 0o600 }); return k; };
  function sealFile(buf) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', backupKey(), iv);
    const ct = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([Buffer.from('HUBBK1'), iv, c.getAuthTag(), ct]); }

  // ---- addresses the server may fetch ----
  function privateIp(ip) {
    if (net.isIPv4(ip)) { const [a, b] = ip.split('.').map(Number);
      return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224 || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)); }
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return true;
    const m4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v); if (m4) return privateIp(m4[1]);
    const h4 = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v); if (h4) { const a = parseInt(h4[1], 16), b = parseInt(h4[2], 16); return privateIp([a >> 8, a & 255, b >> 8, b & 255].join('.')); } // ::ffff:7f00:1 = 127.0.0.1
    if (/^(64:ff9b::|2002:)/.test(v)) return true; // address translation forms: refuse rather than decode
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v);
  }
  async function publicUrl(u) {
    let x; try { x = new URL(u); } catch (e) { return false; }
    if (!['http:', 'https:'].includes(x.protocol)) return false;
    if (x.port && !['80', '443', ''].includes(x.port)) return false;
    const host = x.hostname.replace(/^\[|\]$/g, '');
    if (/^localhost$|\.local$|\.internal$|\.localhost$/i.test(host)) return false;
    if (net.isIP(host)) return !privateIp(host);
    try { const all = await dns.lookup(host, { all: true }); return all.length > 0 && all.every(a => !privateIp(a.address)); } catch (e) { return false; }
  }
  return { seal, open, sealed, sealFile, backupKey, publicUrl, privateIp };
};
