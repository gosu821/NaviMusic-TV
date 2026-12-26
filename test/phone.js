// The phone's half of signing in (NaviMusic-Android, TvLink.kt), for the test:
// node test/phone.js <code> <cookie or nothing>
'use strict';
const crypto = require('crypto');
const http = require('http');
const [code, cookie] = process.argv.slice(2);
const salt = crypto.randomBytes(16);
const iv = crypto.randomBytes(12);
const c = crypto.createCipheriv('aes-256-gcm', crypto.pbkdf2Sync(code, salt, 100000, 32, 'sha256'), iv);
const sealed = Buffer.concat([c.update(JSON.stringify(cookie ? { cookie } : { check: true })), c.final()]);
const req = http.request({ port: process.env.NM_PAIR_PORT || 8932, path: '/signin', method: 'POST' }, (res) => {
    let s = '';
    res.on('data', (d) => { s += d; });
    res.on('end', () => console.log(res.statusCode, s));
});
req.end(Buffer.concat([salt, iv, sealed, c.getAuthTag()]).toString('base64'));
