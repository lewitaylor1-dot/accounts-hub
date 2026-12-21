// Open an encrypted off-server backup (hub-YYYY-MM-DD.db.gz.enc) with your backup key.
// Usage:  node C:\AmazonHub\tools\decrypt-backup.js <backup file> <backup key>
// Writes hub-YYYY-MM-DD.db next to it. To restore: stop the hub, copy that file over C:\AmazonHub\data\hub.db, start the hub.
'use strict';
const fs = require('fs'); const zlib = require('zlib'); const crypto = require('crypto');
const [file, hex] = process.argv.slice(2);
if (!file || !hex) { console.log('Usage: node decrypt-backup.js <backup file> <backup key>'); process.exit(1); }
const buf = fs.readFileSync(file); const key = Buffer.from(hex.trim(), 'hex');
if (key.length !== 32) { console.log('That key is not right: it should be 64 letters and numbers'); process.exit(1); }
if (buf.slice(0, 6).toString() !== 'HUBBK1') { console.log('This is not an encrypted hub backup'); process.exit(1); }
try {
  const iv = buf.slice(6, 18), tag = buf.slice(18, 34), ct = buf.slice(34);
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
  const db = zlib.gunzipSync(Buffer.concat([d.update(ct), d.final()]));
  const out = file.replace(/\.gz\.enc$/, '').replace(/\.enc$/, '') + (/\.db$/.test(file.replace(/\.gz\.enc$/, '')) ? '' : '.db');
  fs.writeFileSync(out, db); console.log('Done: ' + out);
} catch (e) { console.log('Could not open it: wrong key, or the file is damaged'); process.exit(1); }
