// NaviMusic TV: YouTube Music, with or without an account, on the TV's own Node.js.
// A port of the parts of ytm-rs (GPL-3.0) that fetch and read YouTube Music: src/ytmapi.rs,
// src/ytm.rs, src/innertube.rs, src/lyrics.rs. When YouTube changes, update them together.
// Plain ES5: 2018 TVs run Node.js 4.
'use strict';

var http = require('http');
var https = require('https');
var urls = require('url');
var zlib = require('zlib');
var crypto = require('crypto');
var os = require('os');

var MUSIC = 'https://music.youtube.com';
var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
var ABOUT = 'NaviMusicTV (https://github.com/gosu821/NaviMusic-TV)';
var FALLBACK_VERSION = '1.20260707.12.00';
var CONSENT = 'SOCS=CAISAiAD';
var CHUNK = 512 * 1024;

// src/innertube.rs: clients whose stream URLs need neither a signature nor a PO token.
var VISIONOS = {
    name: 'VISIONOS', id: '101', version: '1.02', model: 'RealityDevice17,1', os: 'visionOS', osVersion: '26.5.23O471',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
};
var IOS_PRODUCER = {
    name: 'IOS_PRODUCER', id: '92', version: '0.147.945', model: 'iPhone16,2', os: 'iPhone', osVersion: '18.3.2.22D82',
    ua: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'
};

// Where YouTube is reached; the tests put a fake one here.
var hosts = { music: MUSIC, youtube: 'https://www.youtube.com', accounts: 'https://accounts.youtube.com', unison: 'https://unison.betterlyrics.org', lrclib: 'https://lrclib.net' };

// ------------------------------------------------------------------ HTTP

function Failure(message, status) {
    this.name = 'Failure';
    this.message = message;
    this.status = status || 0;
}
Failure.prototype = Object.create(Error.prototype);

// One request. done(err, {status, headers, body: Buffer}). Follows redirects of GETs.
function request(opts, done) {
    var over = false;
    var hops = 0;
    var timer = null;
    var current = null;
    function finish(err, res) {
        if (over) return;
        over = true;
        clearTimeout(timer);
        if (err && current) current.abort();
        if (err) err.net = true; // not refused: never reached
        done(err, res);
    }
    timer = setTimeout(function () { finish(new Failure('Quá thời gian chờ ' + urls.parse(opts.url).hostname)); }, opts.timeout || 15000);
    function go(url) {
        var u = urls.parse(url);
        var headers = {};
        var k;
        for (k in opts.headers) headers[k] = opts.headers[k];
        if (!headers['User-Agent']) headers['User-Agent'] = UA;
        if (!headers.Range) headers['Accept-Encoding'] = 'gzip';
        var body = opts.body === undefined ? null : new Buffer(typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body), 'utf8');
        if (body) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = body.length;
        }
        current = (u.protocol === 'http:' ? http : https).request({
            hostname: u.hostname, port: u.port, path: u.path, method: body ? 'POST' : 'GET', headers: headers
        }, function (res) {
            if (!body && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 6) {
                hops++;
                res.resume();
                return go(urls.resolve(url, res.headers.location));
            }
            if (opts.cookies && res.headers['set-cookie']) opts.cookies(res.headers['set-cookie']);
            var parts = [];
            res.on('data', function (d) { parts.push(d); });
            res.on('error', finish);
            res.on('aborted', function () { finish(new Failure('Mất kết nối ' + u.hostname)); });
            res.on('end', function () {
                var buf = Buffer.concat(parts);
                var out = { status: res.statusCode, headers: res.headers, body: buf };
                if (res.headers['content-encoding'] !== 'gzip') return finish(null, out);
                zlib.gunzip(buf, function (err, plain) {
                    out.body = plain;
                    finish(err, out);
                });
            });
        });
        current.on('error', function (e) { finish(new Failure(u.hostname + ': ' + e.message + (e.code ? ' (' + e.code + ')' : ''))); });
        if (body) current.write(body);
        current.end();
    }
    go(opts.url);
}

function getJson(opts, done) {
    request(opts, function (err, res) {
        if (err) return done(err);
        var v = null;
        try { v = JSON.parse(res.body.toString('utf8')); } catch (e) { /* not JSON */ }
        if (res.status < 200 || res.status > 299) {
            var said = v && v.error && v.error.message ? ': ' + v.error.message : '';
            return done(new Failure('HTTP ' + res.status + said, res.status));
        }
        if (!v) return done(new Failure('Trả lời không đọc được'));
        done(null, v);
    });
}

// ------------------------------------------------------------------ YouTube Music's API

var web = null; // {version, visitor, at}
var waiting = null;

function between(s, a, b) {
    var i = s.indexOf(a);
    if (i < 0) return '';
    var j = s.indexOf(b, i + a.length);
    return j < 0 ? '' : s.slice(i + a.length, j);
}

// The site's client version and an anonymous visitor ID, read from its page once a day.
function session(done) {
    if (web && Date.now() - web.at < 24 * 3600 * 1000) return done(web);
    if (waiting) return waiting.push(done);
    waiting = [done];
    request({ url: hosts.music + '/', headers: { Cookie: CONSENT, 'Accept-Language': 'en' }, timeout: 12000 }, function (err, res) {
        var html = err ? '' : res.body.toString('utf8');
        var visitor = between(html, '"VISITOR_DATA":"', '"');
        try { visitor = JSON.parse('"' + visitor + '"'); } catch (e) { visitor = ''; }
        web = {
            version: between(html, '"INNERTUBE_CLIENT_VERSION":"', '"') || FALLBACK_VERSION,
            visitor: visitor,
            // Without the page, try it again in a minute.
            at: visitor ? Date.now() : Date.now() - 24 * 3600 * 1000 + 60000
        };
        var all = waiting;
        waiting = null;
        all.forEach(function (f) { f(web); });
    });
}

var locale = { hl: 'vi', gl: 'VN' };

function call(endpoint, body, done) { send(endpoint, body, null, done); }

function send(endpoint, body, who, done) {
    session(function (s) {
        var payload = {};
        var visitor = who && who.visitor || s.visitor;
        var k;
        for (k in body) payload[k] = body[k];
        payload.context = {
            client: {
                clientName: 'WEB_REMIX', clientVersion: s.version, platform: 'DESKTOP', originalUrl: MUSIC,
                visitorData: visitor, hl: locale.hl, gl: locale.gl
            },
            request: { useSsl: true },
            user: { lockedSafetyMode: false }
        };
        var headers = {
            Origin: MUSIC, 'X-Origin': MUSIC, Referer: MUSIC, Cookie: CONSENT,
            'X-YouTube-Client-Name': '67', 'X-YouTube-Client-Version': s.version
        };
        if (visitor) headers['X-Goog-Visitor-Id'] = visitor;
        if (who) sign(who, headers);
        var opts = { url: hosts.music + '/youtubei/v1/' + endpoint + '?prettyPrint=false', headers: headers, body: payload };
        if (who) opts.cookies = function (lines) { renew(who, lines); };
        getJson(opts, function (err, v) {
            if (!err && !who && !s.visitor) s.visitor = dig(v, 'responseContext.visitorData') || '';
            done(err, v);
        });
    });
}

// ------------------------------------------------------------------ the Google account
//
// The session cookies of a sign-in made for this TV (src/webmusic.rs, Session). They live
// here while the app runs and in the app's own storage on the TV, go only to YouTube, and
// are given out only to who knows `key`, which the app made up: any page open in the TV's
// browser can reach this server too.

var account = null; // {key, cookie, index, page, visitor, name, photo, out}
var rotated = 0;

function jar(cookie) {
    return cookie.split(';').map(function (kv) {
        var i = kv.indexOf('=');
        return i < 0 ? null : [kv.slice(0, i).trim(), kv.slice(i + 1).trim()];
    }).filter(Boolean);
}
function cookieOf(who, name) {
    return some(jar(who.cookie), function (c) { return c[0] === name ? c[1] : ''; }) || '';
}
function sign(who, headers) {
    var now = Math.floor(Date.now() / 1000);
    headers.Cookie = who.cookie;
    headers.Authorization = [['SAPISIDHASH', 'SAPISID'], ['SAPISID1PHASH', '__Secure-1PAPISID'], ['SAPISID3PHASH', '__Secure-3PAPISID']].map(function (p) {
        var sid = cookieOf(who, p[1]);
        return sid ? p[0] + ' ' + now + '_' + crypto.createHash('sha1').update(now + ' ' + sid + ' ' + MUSIC).digest('hex') : '';
    }).filter(Boolean).join(' ');
    headers['X-Goog-AuthUser'] = String(who.index || 0);
    if (who.page) headers['X-Goog-PageId'] = who.page;
}
// Google replaces the cookies as they're used, and takes a copy that doesn't follow for stolen.
function renew(who, lines) {
    var all = jar(who.cookie);
    arr(lines).forEach(function (line) {
        var parts = line.split(';');
        var c = jar(parts[0])[0];
        if (!c || !c[1]) return;
        var at = {};
        parts.slice(1).forEach(function (a) { var i = a.indexOf('='); if (i > 0) at[a.slice(0, i).trim().toLowerCase()] = a.slice(i + 1).trim(); });
        if (String(at.domain || '').replace(/^\./, '').toLowerCase() !== 'youtube.com') return;
        if (at['max-age'] !== undefined ? Number(at['max-age']) <= 0 : at.expires && Date.parse(at.expires.replace(/-/g, ' ')) < Date.now()) return;
        var old = some(all, function (o) { return o[0] === c[0] ? o : null; });
        if (old) old[1] = c[1]; else all.push(c);
    });
    who.cookie = all.map(function (c) { return c[0] + '=' + c[1]; }).join('; ');
}
function rotate() {
    var who = account;
    if (!who || Date.now() - rotated < 60000) return;
    rotated = Date.now();
    request({
        url: hosts.accounts + '/RotateCookies', body: '[000,"-0000000000000000000"]',
        headers: { Origin: 'https://accounts.youtube.com', Cookie: who.cookie }, cookies: function (l) { renew(who, l); }
    }, function (err, res) { if (!err && res.status === 401) who.out = true; });
}
setInterval(rotate, 10 * 60 * 1000).unref();

// As the signed-in account. YouTube refuses the odd request and takes it a moment later.
function signed(endpoint, body, done) {
    var who = account;
    var waits = [700, 2000, 4000];
    if (!who) return done(new Failure('Chưa đăng nhập', 401));
    (function again() {
        send(endpoint, body, who, function (err, v) {
            if (err && [403, 502, 503, 504].indexOf(err.status) >= 0 && waits.length) return setTimeout(again, waits.shift());
            if (!err) arr(dig(v, 'responseContext.serviceTrackingParams')).forEach(function (s) {
                arr(s.params).forEach(function (p) { if (p.key === 'logged_in') who.out = p.value === '0'; });
            });
            done(err, v);
        });
    })();
}
function as(q) { return q.me ? signed : call; }

// Cookies to an account: YouTube's own page says whose they are. A TV whose old Node.js
// can't read that page ("Parse Error") asks the account menu instead, and then acts as
// the Google account's first channel.
function enter(cookie, key, done) {
    var who = { key: key, cookie: cookie, index: 0, page: '', visitor: '', name: '', photo: '', out: false };
    if (!cookieOf(who, 'SAPISID') && !cookieOf(who, '__Secure-1PAPISID')) return done(new Failure('Phiên đăng nhập thiếu cookie'));
    request({ url: hosts.youtube + '/results?search_query=', headers: { Cookie: cookie }, cookies: function (l) { renew(who, l); } }, function (pageError, res) {
        if (!pageError) {
            var html = res.body.toString('utf8');
            if (html.indexOf('"USER_SESSION_ID":"') < 0) return done(new Failure('YouTube không nhận phiên đăng nhập này'));
            var sync = between(html, '"datasyncId":"', '"').split('||');
            who.page = sync[1] ? sync[0] : '';
            who.index = Number(between(html, '"SESSION_INDEX":"', '"')) || 0;
            who.visitor = between(html, '"VISITOR_DATA":"', '"');
            try { who.visitor = JSON.parse('"' + who.visitor + '"'); } catch (e) { who.visitor = ''; }
        }
        send('account/account_menu', {}, who, function (err, v) {
            var h = err ? null : find(v, 'activeAccountHeaderRenderer');
            if (pageError && !h) return done(err || pageError);
            who.name = text(h && h.accountName) || 'Đã đăng nhập';
            who.photo = thumb(dig(h, 'accountPhoto.thumbnails'));
            account = who;
            rotated = 0;
            done(null, who);
        });
    });
}
function find(v, key) {
    if (!v || typeof v !== 'object') return null;
    if (v[key]) return v[key];
    return some(Object.keys(v), function (k) { return find(v[k], key); });
}

// Signing in: a phone on the same Wi-Fi, where the listener signs in on Google's page, sends
// the cookies here, sealed with the code this TV shows (AES-256-GCM, the key by PBKDF2).
// It listens only while that code is on screen.

var PAIR_PORT = Number(process.env.NM_PAIR_PORT) || 8932;
var LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // none that look alike
var pairing = null; // {key, code, state, note, tries, server, timer}

function stopPairing() {
    if (!pairing) return;
    clearTimeout(pairing.timer);
    try { pairing.server.close(); } catch (e) { /* never opened */ }
    pairing.open = false;
}
function startPairing(key, done) {
    stopPairing();
    var code = '';
    while (code.length < 8) {
        var b = crypto.randomBytes(1)[0];
        if (b < LETTERS.length * 8) code += LETTERS[b % LETTERS.length];
    }
    var me = pairing = { key: key, code: code, state: 'waiting', note: '', tries: 0, open: true };
    me.server = http.createServer(function (req, res) { paired(me, req, res); });
    me.server.on('error', function (e) { me.state = 'failed'; me.note = e.message; done(new Failure('Không mở được cổng nhận đăng nhập: ' + e.message)); done = function () {}; });
    me.server.listen(PAIR_PORT, '0.0.0.0', function () {
        var ips = [];
        var nets = os.networkInterfaces();
        Object.keys(nets).forEach(function (n) { nets[n].forEach(function (a) { if (a.family === 'IPv4' && !a.internal) ips.push(a.address); }); });
        done(null, { code: code, ips: ips });
        done = function () {};
    });
    me.timer = setTimeout(function () { if (me.state === 'waiting') me.state = 'expired'; if (pairing === me) stopPairing(); }, 10 * 60 * 1000);
}
function paired(me, req, res) {
    function say(status, body) { body = new Buffer(body, 'utf8'); res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, Connection: 'close' }); res.end(body); }
    if (!me.open) return say(410, 'expired');
    if (req.method === 'GET') return say(req.url === '/hello' ? 200 : 404, 'navimusic-tv');
    // A web page can't send this: only the app does.
    if (req.url !== '/signin' || req.headers.origin) return say(404, 'no');
    read(req, 256 * 1024, function (err, body) {
        if (err) return say(413, 'too big');
        var raw = new Buffer(body, 'base64');
        if (raw.length < 45) return say(400, 'bad');
        if (++me.tries > 12) { me.state = 'expired'; stopPairing(); return say(410, 'expired'); }
        crypto.pbkdf2(me.code, raw.slice(0, 16), 100000, 32, 'sha256', function (err, secret) {
            var v = null;
            try {
                var d = crypto.createDecipheriv('aes-256-gcm', secret, raw.slice(16, 28));
                d.setAuthTag(raw.slice(raw.length - 16));
                v = JSON.parse(Buffer.concat([d.update(raw.slice(28, raw.length - 16)), d.final()]).toString('utf8'));
            } catch (e) { return say(403, 'wrong code'); }
            if (!v.cookie) { me.state = 'phone'; return say(200, 'ok'); }
            me.state = 'checking';
            enter(String(v.cookie), me.key, function (err, who) {
                me.state = err ? 'waiting' : 'done';
                me.note = err ? err.message : '';
                if (err) return say(422, err.message);
                say(200, who.name);
                stopPairing();
            });
        });
    });
}
function read(req, most, done) {
    var parts = [];
    var size = 0;
    req.on('data', function (d) { size += d.length; if (size <= most) parts.push(d); });
    req.on('end', function () { done(size > most ? new Failure('quá lớn', 413) : null, Buffer.concat(parts).toString('utf8')); });
}
function shown(who) { return who ? { name: who.name, photo: who.photo, out: who.out } : null; }

// ------------------------------------------------------------------ reading answers

// dig(v, 'a.b.0.c'): undefined when anything on the way is missing.
function dig(v, path) {
    var keys = path.split('.');
    for (var i = 0; i < keys.length; i++) {
        if (v === null || v === undefined) return undefined;
        v = v[keys[i]];
    }
    return v === null ? undefined : v;
}

function arr(v) { return Array.isArray(v) ? v : []; }
function some(list, f) { // the first truthy f(item)
    for (var i = 0; i < list.length; i++) {
        var r = f(list[i], i);
        if (r) return r;
    }
    return null;
}
function runs(v) { return arr(v && v.runs); }
function text(v) {
    if (!v) return '';
    if (typeof v.simpleText === 'string') return v.simpleText;
    return runs(v).map(function (r) { return r.text || ''; }).join('');
}

function thumb(list) { // the largest one's address; the UI asks for the size it draws
    var best = null;
    arr(list).forEach(function (t) { if (t && t.url && (!best || (t.width || 0) >= (best.width || 0))) best = t; });
    return best ? best.url.replace(/^\/\//, 'https://') : '';
}
function musicThumb(r) { return thumb(dig(r, 'musicThumbnailRenderer.thumbnail.thumbnails')); }

function pageType(nav) {
    return dig(nav, 'browseEndpoint.browseEndpointContextSupportedConfigs.browseEndpointContextMusicConfig.pageType') || '';
}

function target(nav) { // {kind, id}
    var video = dig(nav, 'watchEndpoint.videoId');
    if (video) return { kind: 'song', id: video };
    var list = dig(nav, 'watchPlaylistEndpoint.playlistId');
    if (list) return { kind: 'playlist', id: list };
    var id = dig(nav, 'browseEndpoint.browseId');
    if (!id) return null;
    switch (pageType(nav)) {
        case 'MUSIC_PAGE_TYPE_ALBUM':
        case 'MUSIC_PAGE_TYPE_AUDIOBOOK': return { kind: 'album', id: id };
        case 'MUSIC_PAGE_TYPE_ARTIST':
        case 'MUSIC_PAGE_TYPE_USER_CHANNEL': return { kind: 'artist', id: id };
        case 'MUSIC_PAGE_TYPE_PLAYLIST': return { kind: 'playlist', id: id.replace(/^VL/, '') };
    }
    return null;
}

function seconds(s) {
    if (!/^\d+(:\d\d){1,2}$/.test(s || '')) return 0;
    return s.split(':').reduce(function (all, n) { return all * 60 + Number(n); }, 0);
}

function isPlays(s) { return /^[\d.,]+\s*\S*\s*(lượt|plays?|views?)/i.test(s.trim()); }
function playsIn(line) { return some(text(line).split(' • '), function (p) { return isPlays(p) ? p.trim() : null; }) || ''; }
function explicit(badges) {
    return arr(badges).some(function (b) { return dig(b, 'musicInlineBadgeRenderer.icon.iconType') === 'MUSIC_EXPLICIT_BADGE'; });
}

// The artists in a line of runs: the linked ones, else the first part that's no kind,
// length or count ("Bài hát • Tên • 3:45").
function credits(line, skipKind) {
    var out = { artists: [], album: null, dur: 0 };
    runs(line).forEach(function (r) {
        var t = target(r.navigationEndpoint);
        if (t && t.kind === 'artist') out.artists.push({ name: r.text, id: t.id });
        else if (t && t.kind === 'album') out.album = { name: r.text, id: t.id };
        else if (seconds((r.text || '').trim())) out.dur = seconds(r.text.trim());
    });
    if (!out.artists.length) {
        var parts = text(line).split(' • ').filter(function (p) { return p && !seconds(p.trim()) && !isPlays(p); });
        if (skipKind && parts.length > 1) parts.shift();
        if (parts[0]) out.artists.push({ name: parts[0], id: null });
    }
    return out;
}

function song(id, title, art, c, video) {
    return {
        kind: 'song', id: id, title: title, art: art, artists: c.artists,
        sub: c.artists.map(function (a) { return a.name; }).join(', '),
        album: c.album, dur: c.dur, video: !!video
    };
}

function marked(i, plays, bad) {
    if (plays) i.plays = plays;
    if (bad) i.explicit = true;
    return i;
}

function musicVideo(nav) {
    var t = dig(nav, 'watchEndpoint.watchEndpointMusicSupportedConfigs.watchEndpointMusicConfig.musicVideoType');
    return !!t && t !== 'MUSIC_VIDEO_TYPE_ATV';
}

function twoRow(r) { // a square card
    var title = text(r && r.title);
    var t = target(r && r.navigationEndpoint);
    if (!title || !t) return null;
    var art = musicThumb(r.thumbnailRenderer);
    if (t.kind === 'song') return marked(song(t.id, title, art, credits(r.subtitle), musicVideo(r.navigationEndpoint)), playsIn(r.subtitle), explicit(r.subtitleBadges));
    return marked({ kind: t.kind, id: t.id, title: title, sub: text(r.subtitle), art: art }, '', explicit(r.subtitleBadges));
}

function column(r, i) { return dig(r, 'flexColumns.' + i + '.musicResponsiveListItemFlexColumnRenderer.text'); }

function row(r, inSearch) { // a list row: a song, or a page to open
    if (!r || r.musicItemRendererDisplayPolicy === 'MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT') return null;
    var title = text(column(r, 0));
    if (!title) return null;
    var art = musicThumb(r.thumbnail);
    var t = target(r.navigationEndpoint);
    if (t && t.kind !== 'song') return { kind: t.kind, id: t.id, title: title, sub: text(column(r, 1)), art: art };
    var nav = dig(column(r, 0), 'runs.0.navigationEndpoint');
    var play = dig(r, 'overlay.musicItemThumbnailOverlayRenderer.content.musicPlayButtonRenderer.playNavigationEndpoint');
    var id = dig(r, 'playlistItemData.videoId') || dig(nav, 'watchEndpoint.videoId') || dig(play, 'watchEndpoint.videoId') || (t && t.id);
    if (!id) return null;
    var c = credits(column(r, 1), inSearch);
    for (var i = 2; i < arr(r.flexColumns).length; i++) {
        if (!c.album) c.album = credits(column(r, i)).album;
    }
    var fixed = seconds(text(dig(r, 'fixedColumns.0.musicResponsiveListItemFixedColumnRenderer.text')).trim());
    if (fixed) c.dur = fixed;
    var plays = some(arr(r.flexColumns).slice(1), function (_, i) { return playsIn(column(r, i + 1)); });
    return marked(song(id, title, art, c, musicVideo(nav) || musicVideo(play)), plays, explicit(r.badges));
}

function lockup(r) { // the newer card
    var meta = dig(r, 'metadata.lockupMetadataViewModel');
    var title = dig(meta, 'title.content');
    var tap = dig(r, 'rendererContext.commandContext.onTap.innertubeCommand');
    var t = target(tap);
    if (!title || !t) return null;
    var parts = [];
    arr(dig(meta, 'metadata.contentMetadataViewModel.metadataRows')).forEach(function (m) {
        arr(m.metadataParts).forEach(function (p) { if (dig(p, 'text.content')) parts.push(p.text.content); });
    });
    var image = dig(r, 'contentImage.thumbnailViewModel') || dig(r, 'contentImage.collectionThumbnailViewModel.primaryThumbnail.thumbnailViewModel');
    var art = thumb(dig(image, 'image.sources'));
    if (t.kind === 'song') return song(t.id, title, art, { artists: parts.length ? [{ name: parts[0], id: null }] : [], album: null, dur: 0 }, musicVideo(tap));
    return { kind: t.kind, id: t.id, title: title, sub: parts.join(' • '), art: art };
}

function item(i, inSearch) {
    if (i.musicTwoRowItemRenderer) return twoRow(i.musicTwoRowItemRenderer);
    if (i.musicResponsiveListItemRenderer) return row(i.musicResponsiveListItemRenderer, inSearch);
    if (i.lockupViewModel) return lockup(i.lockupViewModel);
    return null;
}

function present(list) { return list.filter(function (x) { return !!x; }); }

function shelves(contents) {
    return present(arr(contents).map(function (s) {
        var c = s.musicCarouselShelfRenderer;
        var g = s.musicGridCarouselShelfViewModel;
        var title, items;
        var strap = '';
        if (c) {
            strap = text(dig(c, 'header.musicCarouselShelfBasicHeaderRenderer.strapline'));
            title = text(dig(c, 'header.musicCarouselShelfBasicHeaderRenderer.title'));
            items = arr(c.contents);
        } else if (g) {
            title = dig(g, 'header.sectionHeaderViewModel.headline.content');
            items = arr(g.contents);
        } else if (s.gridRenderer) {
            title = text(dig(s.gridRenderer, 'header.gridHeaderRenderer.title'));
            items = arr(s.gridRenderer.items);
        } else return null;
        var list = present(items.map(function (i) { return item(i); }));
        if (!list.length) return null;
        // Rows of songs are drawn as a grid of lines, cards as cards.
        return { title: title || '', strap: strap, rows: !!(items[0] && items[0].musicResponsiveListItemRenderer), items: list };
    }));
}

function continuation(sec) { return dig(sec, 'continuations.0.nextContinuationData.continuation') || ''; }
function itemToken(items) {
    return some(items, function (i) {
        var more = dig(i, 'continuationItemRenderer.continuationEndpoint');
        return more ? some([more].concat(arr(dig(more, 'commandExecutorCommand.commands'))), function (c) { return dig(c, 'continuationCommand.token'); }) : null;
    }) || '';
}
function sections(v) { return dig(v, 'contents.singleColumnBrowseResultsRenderer.tabs.0.tabRenderer.content.sectionListRenderer'); }

function parseHome(v) {
    var more = dig(v, 'continuationContents.sectionListContinuation');
    var sec = more || sections(v);
    var chips = more ? [] : present(arr(dig(sec, 'header.chipCloudRenderer.chips')).map(function (c) {
        c = c.chipCloudChipRenderer;
        var params = dig(c, 'navigationEndpoint.browseEndpoint.params');
        return params && text(c.text) ? { title: text(c.text), params: params } : null;
    }));
    return { chips: chips, shelves: shelves(sec && sec.contents), more: continuation(sec) };
}

function parseMoods(v) {
    return present(arr(dig(sections(v), 'contents')).map(function (s) {
        var moods = present(arr(dig(s, 'gridRenderer.items')).map(function (i) {
            var b = i.musicNavigationButtonRenderer;
            var params = dig(b, 'clickCommand.browseEndpoint.params');
            if (!params) return null;
            var color = Number(dig(b, 'solid.leftStripeColor') || 0) & 0xffffff;
            return { kind: 'mood', id: params, title: text(b.buttonText), color: '#' + ('000000' + color.toString(16)).slice(-6) };
        }));
        return moods.length ? { title: text(dig(s, 'gridRenderer.header.gridHeaderRenderer.title')), moods: moods } : null;
    }));
}

function parseSearchAll(v) { // the unfiltered search: its top result, artists, albums, playlists
    var out = { top: null, songs: [], artists: [], albums: [], playlists: [] };
    var tabs = arr(dig(v, 'contents.tabbedSearchResultsRenderer.tabs'));
    var tab = some(tabs, function (t) { return dig(t, 'tabRenderer.selected') ? t : null; }) || tabs[0];
    arr(dig(tab, 'tabRenderer.content.sectionListRenderer.contents')).forEach(function (s) {
        var card = s.musicCardShelfRenderer;
        if (card && !out.top) {
            var nav = dig(card, 'title.runs.0.navigationEndpoint') || card.onTap;
            var t = target(nav);
            if (t && t.kind === 'song') out.top = song(t.id, text(card.title), musicThumb(card.thumbnail), credits(card.subtitle, true), musicVideo(nav));
            else if (t) out.top = { kind: t.kind, id: t.id, title: text(card.title), sub: text(card.subtitle), art: musicThumb(card.thumbnail) };
        }
        var lines = arr(dig(s, 'itemSectionRenderer.contents')).concat(arr(dig(s, 'musicShelfRenderer.contents')), arr(card && card.contents));
        lines.forEach(function (i) {
            var r = item(i, true);
            if (r) out[r.kind + 's'].push(r);
        });
    });
    return out;
}

function parseSearchRows(v) {
    var out = [];
    arr(dig(v, 'contents.tabbedSearchResultsRenderer.tabs.0.tabRenderer.content.sectionListRenderer.contents')).forEach(function (s) {
        arr(dig(s, 'musicShelfRenderer.contents')).forEach(function (i) { out.push(item(i, true)); });
    });
    return present(out);
}

function parseSuggest(v) {
    var out = [];
    arr(v.contents).forEach(function (s) {
        arr(dig(s, 'searchSuggestionsSectionRenderer.contents')).forEach(function (i) {
            var t = text(dig(i, 'searchSuggestionRenderer.suggestion'));
            if (t) out.push(t);
        });
    });
    return out;
}

function pageHeader(two) {
    var c = dig(two, 'tabs.0.tabRenderer.content.sectionListRenderer.contents.0');
    return dig(c, 'musicResponsiveHeaderRenderer') || dig(c, 'musicEditablePlaylistDetailHeaderRenderer.header.musicResponsiveHeaderRenderer');
}

function tracks(items) { return present(arr(items).map(function (i) { return item(i); })).filter(function (i) { return i.kind === 'song'; }); }

// The list's own radio, from its header's menu.
function mix(h) {
    return some(arr(h.buttons), function (b) {
        return some(arr(dig(b, 'menuRenderer.items')), function (i) {
            var id = dig(i, 'menuNavigationItemRenderer.navigationEndpoint.watchPlaylistEndpoint.playlistId') || '';
            return id.indexOf('RDAMPL') === 0 ? id : null;
        });
    }) || '';
}

function about(h) { return text(dig(h, 'description.musicDescriptionShelfRenderer.description')); }

function parseAlbum(v, id) {
    var two = dig(v, 'contents.twoColumnBrowseResultsRenderer');
    var h = pageHeader(two);
    if (!h) throw new Failure('Không đọc được album');
    var art = musicThumb(h.thumbnail);
    var by = credits(h.straplineTextOne).artists;
    var title = text(h.title);
    var list = [];
    arr(dig(two, 'secondaryContents.sectionListRenderer.contents')).forEach(function (s) { list = list.concat(tracks(dig(s, 'musicShelfRenderer.contents'))); });
    list.forEach(function (t) { // the header already says these
        t.art = art;
        t.album = { name: title, id: id };
        // The rows' second column is empty or a play count when the artist is the album's.
        if (!t.artists.length || !t.artists[0].id) t.artists = by;
        t.sub = t.artists.map(function (a) { return a.name; }).join(', ');
    });
    var names = by.map(function (a) { return a.name; }).join(', ');
    return { kind: 'album', id: id, title: title, sub: [names, text(h.subtitle)].filter(Boolean).join(' • '), art: art, artists: by, songs: list, more: '',
        type: text(h.subtitle).split(' • ')[0], by: [names, text(h.subtitle).split(' • ').slice(1).join(' • ')].filter(Boolean).join(' • '),
        info: text(h.secondSubtitle), about: about(h), mix: mix(h) };
}

function parsePlaylist(v, id) {
    var two = dig(v, 'contents.twoColumnBrowseResultsRenderer');
    var h = pageHeader(two);
    if (!h) throw new Failure('Không đọc được danh sách phát (riêng tư hoặc đã xóa)');
    var first = dig(two, 'secondaryContents.sectionListRenderer.contents.0') || {};
    var shelf = first.musicPlaylistShelfRenderer || first.musicShelfRenderer || {};
    var owner = dig(h, 'facepile.avatarStackViewModel.text.content') || text(h.straplineTextOne);
    return {
        kind: 'playlist', id: id, title: text(h.title), sub: [owner, text(h.secondSubtitle)].filter(Boolean).join(' • '),
        type: 'Danh sách phát', by: owner, info: text(h.secondSubtitle), about: about(h), mix: mix(h),
        art: musicThumb(h.thumbnail) || thumb(dig(h, 'thumbnail.croppedSquareThumbnailRenderer.thumbnail.thumbnails')),
        artists: [], songs: tracks(shelf.contents), more: itemToken(arr(shelf.contents)) || continuation(shelf)
    };
}

function parsePlaylistMore(v) {
    var items = dig(v, 'onResponseReceivedActions.0.appendContinuationItemsAction.continuationItems');
    if (items) return { songs: tracks(items), more: itemToken(items) };
    var c = dig(v, 'continuationContents') || {};
    var shelf = c.musicPlaylistShelfContinuation || c.musicShelfContinuation || {};
    return { songs: tracks(shelf.contents), more: itemToken(arr(shelf.contents)) || continuation(shelf) };
}

function parseArtist(v, id) {
    var h = dig(v, 'header.musicImmersiveHeaderRenderer') || dig(v, 'header.musicVisualHeaderRenderer');
    if (!h) throw new Failure('Không đọc được trang nghệ sĩ');
    var contents = arr(dig(sections(v), 'contents'));
    var top = some(contents, function (s) { return s.musicShelfRenderer; });
    var audience = text(h.monthlyListenerCount);
    var fans = text(dig(h, 'subscriptionButton.subscribeButtonRenderer.subscriberCountText'));
    if (fans && !/đăng ký|subscriber/i.test(fans)) fans += ' người đăng ký';
    var ep = dig(top, 'bottomEndpoint') || dig(top, 'title.runs.0.navigationEndpoint');
    var all = dig(ep, 'browseEndpoint.browseId') || '';
    return {
        kind: 'artist', id: id, title: text(h.title), sub: [fans, audience].filter(Boolean).join(' • '), about: text(h.description), art: musicThumb(h.thumbnail), songs: tracks(top && top.contents),
        allSongs: /^VL/.test(all) ? all.slice(2) : '', mix: dig(h, 'startRadioButton.buttonRenderer.navigationEndpoint.watchEndpoint.playlistId') || '',
        shelves: shelves(contents)
    };
}

function parsePanel(panel) {
    var list = present(arr(panel && panel.contents).map(function (i) {
        var r = dig(i, 'playlistPanelVideoWrapperRenderer.primaryRenderer.playlistPanelVideoRenderer') || i.playlistPanelVideoRenderer;
        if (!r || !r.videoId) return null;
        var c = credits(r.longBylineText);
        c.dur = seconds(text(r.lengthText).trim());
        return song(r.videoId, text(r.title), thumb(dig(r, 'thumbnail.thumbnails')), c, musicVideo(r.navigationEndpoint));
    }));
    // A radio's songs without its videos, unless it's all videos.
    var songs = list.filter(function (t) { return !t.video; });
    return { songs: songs.length ? songs : list, more: dig(panel, 'continuations.0.nextRadioContinuationData.continuation') || continuation(panel) };
}

// ------------------------------------------------------------------ streams

var streams = {}; // by video id

function ask(client, id, done) {
    session(function (s) {
        getJson({
            url: hosts.youtube + '/youtubei/v1/player?prettyPrint=false',
            headers: {
                'User-Agent': client.ua, 'X-YouTube-Client-Name': client.id, 'X-YouTube-Client-Version': client.version,
                'X-Goog-Visitor-Id': s.visitor, Origin: 'https://www.youtube.com'
            },
            timeout: 10000,
            body: {
                context: {
                    client: {
                        clientName: client.name, clientVersion: client.version, deviceMake: 'Apple', deviceModel: client.model, userAgent: client.ua,
                        osName: client.os, osVersion: client.osVersion, hl: 'en', gl: 'US', visitorData: s.visitor
                    }
                },
                videoId: id, contentCheckOk: true, racyCheckOk: true
            }
        }, function (err, v) {
            if (err) return done(err);
            var st = v.playabilityStatus || {};
            if (st.status !== 'OK') return done(new Failure(st.reason || st.status || 'Không phát được'));
            var f = pickAudio(arr(dig(v, 'streamingData.adaptiveFormats')));
            if (!f) return done(new Failure('Không có luồng âm thanh'));
            var db = Number(f.loudnessDb);
            if (isNaN(db)) db = Number(dig(v, 'playerConfig.audioConfig.perceptualLoudnessDb') || -14) + 14;
            done(null, {
                url: f.url, ua: client.ua, size: Number(f.contentLength), itag: f.itag, mime: String(f.mimeType || 'audio/mp4').split(';')[0],
                codecs: between(String(f.mimeType), 'codecs="', '"') || 'mp4a.40.2', dur: Number(f.approxDurationMs || 0) / 1000,
                // Louder songs are turned down to YouTube's level; quieter ones stay.
                gain: db > 0 ? Math.pow(10, -db / 20) : 1, track: dig(f, 'audioTrack.id') || '',
                hls: dig(v, 'streamingData.hlsManifestUrl') || '', cut: false,
                until: Math.min(Number(dig(urls.parse(f.url, true), 'query.expire') || 0) * 1000 - 600000, Date.now() + 5 * 3600 * 1000)
            });
        });
    });
}

// xtags: base64 of key/value pairs, with acont=original for a video's original audio.
function original(xtags) {
    return !!xtags && new Buffer(String(xtags).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('binary').indexOf('\x05acont\x12\x08original') >= 0;
}

// AAC only: every Samsung TV plays it. The song's own language where it has dubs.
function pickAudio(formats) {
    return some([140, 139], function (itag) {
        var same = formats.filter(function (f) { return f.itag === itag && f.url && f.contentLength; });
        return some(same, function (f) { return original(f.xtags) ? f : null; }) ||
            some(same, function (f) { return dig(f, 'audioTrack.audioIsDefault') ? f : null; }) || same[0];
    });
}

function stream(id, fresh, done, again) {
    var had = streams[id];
    if (had && !fresh && had.until > Date.now()) return done(null, had);
    ask(VISIONOS, id, function (err, s) {
        if (!err) return checked(s);
        ask(IOS_PRODUCER, id, function (err2, s2) { // Made for Kids songs
            if (err2 && !again && /not a bot/i.test(err.message)) { // that visitor is worn out: another one
                web = null;
                return stream(id, fresh, done, true);
            }
            if (err2) return done(err);
            checked(s2);
        });
    });
    // Some networks get files that end after 1 MiB: ask for the last byte, once.
    function checked(s) {
        request({ url: s.url, headers: { 'User-Agent': s.ua, Range: 'bytes=' + (s.size - 1) + '-' + (s.size - 1) }, timeout: 4000 }, function (err, res) {
            s.cut = !err && res.status >= 400 && !!s.hls;
            var ids = Object.keys(streams);
            if (ids.length > 60) delete streams[ids[0]];
            streams[id] = s;
            done(null, s);
        });
    }
}

// The song's file for the player, in pieces, with a fresh address when one stops working.
function sendAudio(id, req, res) {
    stream(id, false, function (err, s) {
        if (err) return fail(res, err);
        var m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
        var from = m ? Number(m[1]) : 0;
        var to = m && m[2] ? Math.min(Number(m[2]), s.size - 1) : s.size - 1;
        if (from > to) {
            res.writeHead(416, { 'Content-Range': 'bytes */' + s.size, 'Access-Control-Allow-Origin': '*' });
            return res.end();
        }
        var head = { 'Content-Type': s.mime, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
        if (m) head['Content-Range'] = 'bytes ' + from + '-' + to + '/' + s.size;
        var gone = false;
        var started = false;
        var tries = 0;
        res.on('close', function () { gone = true; });
        next();
        function next() {
            if (gone) return;
            if (from > to) return res.end();
            var last = Math.min(from + CHUNK - 1, to);
            request({ url: s.url, headers: { 'User-Agent': s.ua, Range: 'bytes=' + from + '-' + last }, timeout: 20000 }, function (err, part) {
                if (gone) return;
                if (err || part.status !== 206 || !part.body.length) {
                    if (++tries > 3) return started ? res.destroy() : fail(res, err || new Failure('YouTube từ chối tệp (HTTP ' + part.status + ')', 502));
                    return setTimeout(function () {
                        stream(id, tries > 1 || (part && part.status === 403), function (err, again) {
                            if (!err && again.size === s.size) s = again;
                            next();
                        });
                    }, 400 * tries);
                }
                tries = 0;
                if (!started) res.writeHead(m ? 206 : 200, head);
                started = true;
                from += part.body.length;
                if (res.write(part.body)) next();
                else res.once('drain', next);
            });
        }
    });
}

// The song as an HLS playlist whose pieces come through here too.
function sendHls(id, base, res) {
    stream(id, false, function (err, s) {
        if (err || !s.hls) return fail(res, err || new Failure('Không có HLS'));
        get(s.hls, function (err, master) {
            if (err) return fail(res, err);
            var found = master.split('\n').filter(function (l) { return /^#EXT-X-MEDIA:/.test(l) && /TYPE=AUDIO/.test(l) && /URI="/.test(l); });
            var line = some(['234', '233'], function (g) {
                var group = found.filter(function (l) { return l.indexOf('GROUP-ID="' + g + '"') >= 0; });
                return some(group, function (l) { return s.track && l.indexOf('YT-EXT-AUDIO-CONTENT-ID="' + s.track + '"') >= 0 ? l : null; }) || group[0];
            });
            if (!line) return fail(res, new Failure('Không có âm thanh HLS'));
            var uri = urls.resolve(s.hls, between(line, 'URI="', '"'));
            get(uri, function (err, media) {
                if (err) return fail(res, err);
                var out = media.split('\n').map(function (l) {
                    l = l.trim();
                    return l && l[0] !== '#' ? base + '/seg?u=' + encodeURIComponent(urls.resolve(uri, l)) : l;
                }).join('\n');
                res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Access-Control-Allow-Origin': '*' });
                res.end(out);
            });
        });
        function get(url, done) {
            request({ url: url, headers: { 'User-Agent': s.ua }, timeout: 10000 }, function (err, r) {
                if (!err && r.status !== 200) err = new Failure('HLS HTTP ' + r.status);
                done(err, err ? '' : r.body.toString('utf8'));
            });
        }
    });
}

function sendSegment(url, res) {
    var u = urls.parse(url || '');
    // Only YouTube's own media servers: this isn't a proxy for anything else.
    if (u.protocol !== 'https:' || !/(^|\.)googlevideo\.com$/.test(u.hostname || '')) return fail(res, new Failure('Địa chỉ không hợp lệ', 400));
    request({ url: url, headers: { 'User-Agent': VISIONOS.ua }, timeout: 20000 }, function (err, r) {
        if (err || r.status >= 400) return fail(res, err || new Failure('HTTP ' + r.status));
        res.writeHead(200, { 'Content-Type': r.headers['content-type'] || 'application/octet-stream', 'Content-Length': r.body.length, 'Access-Control-Allow-Origin': '*' });
        res.end(r.body);
    });
}

// A cover for the page to read the colours of: the picture servers don't all allow that.
function sendArt(url, res) {
    var u = urls.parse(url || '');
    var known = u.protocol === 'https:' && /(^|\.)(googleusercontent\.com|ggpht\.com|ytimg\.com)$/.test(u.hostname || '');
    if (!known && String(url).indexOf(hosts.music + '/art/') !== 0) return fail(res, new Failure('Địa chỉ không hợp lệ', 400));
    request({ url: url, timeout: 10000 }, function (err, r) {
        if (err || r.status !== 200) return fail(res, err || new Failure('HTTP ' + r.status));
        res.writeHead(200, { 'Content-Type': r.headers['content-type'] || 'image/jpeg', 'Content-Length': r.body.length, 'Access-Control-Allow-Origin': '*' });
        res.end(r.body);
    });
}

// ------------------------------------------------------------------ lyrics

function query(o) {
    return Object.keys(o).filter(function (k) { return o[k]; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&');
}

// Title without "(feat. …)", "(Official Video)" and the like, for LRCLIB's search.
function bare(title) { return title.replace(/\s*[(\[][^)\]]*(feat|ft\.|official|video|audio|lyric|mv|remaster|live)[^)\]]*[)\]]/gi, '').replace(/\s+(feat\.|ft\.).*$/i, '').trim() || title; }

// LRCLIB's word-timed "Lyricsfile" (a small, fixed shape of YAML) to timed lines, in seconds.
function scalar(v) {
    v = v.trim();
    if (v[0] === "'") return v.slice(1, v.lastIndexOf("'")).replace(/''/g, "'");
    if (v[0] === '"') { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
    return v;
}
function lyricsfile(text) {
    var lines = [];
    var line = null;
    var word = null;
    var inside = false;
    var edge = 0; // the indent of a line's dash; a word's is deeper
    String(text || '').split('\n').some(function (raw) {
        if (/^lines:/.test(raw)) { inside = true; return false; }
        if (!inside) return false;
        if (/^[a-z_]+:/.test(raw)) return true; // the next top-level part ("plain:")
        var m = /^( *)(- )?([a-z_]+):(.*)$/.exec(raw);
        if (!m) return false;
        if (m[2]) {
            if (!line) edge = m[1].length;
            if (m[1].length <= edge) { lines.push(line = { words: [] }); word = null; }
            else if (line) line.words.push(word = {});
        }
        if (!line || m[3] === 'words') return false;
        var at = word && m[1].length > edge + 2 - (m[2] ? 2 : 0) ? word : line;
        at[m[3]] = m[3] === 'text' ? scalar(m[4]) : Number(m[4]) / 1000;
        return false;
    });
    lines = lines.filter(function (l) { return l.start_ms >= 0 && String(l.text || '').trim(); });
    lines.sort(function (a, b) { return a.start_ms - b.start_ms; });
    var out = lines.map(function (l, i) {
        var end = l.end_ms !== undefined ? l.end_ms : lines[i + 1] ? lines[i + 1].start_ms : l.start_ms + 8;
        return {
            t: l.start_ms, end: end, text: l.text.trim(),
            words: l.words.filter(function (w) { return w.start_ms >= 0 && w.text; }).map(function (w, j, all) {
                return { t: w.start_ms, end: w.end_ms !== undefined ? w.end_ms : all[j + 1] ? all[j + 1].start_ms : end, text: w.text };
            })
        };
    });
    return out.some(function (l) { return l.words.length; }) ? out : null;
}

// YouTube Music's own Lyrics tab: timed lines from the mobile app's answer, else the text.
var MOBILE = '9.50.51'; // src/innertube.rs, timed_lyrics
function youtubeLyrics(id, done) {
    var nothing = { synced: null, plain: '' };
    if (!id) return done(nothing);
    call('next', { videoId: id }, function (err, watch) {
        var tabs = arr(dig(watch, 'contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer.tabs'));
        var tab = some(tabs, function (t) {
            var b = dig(t, 'tabRenderer.endpoint.browseEndpoint.browseId');
            return b && b.indexOf('MPLY') === 0 ? b : null;
        });
        if (!tab) return done(nothing);
        getJson({
            url: hosts.music + '/youtubei/v1/browse?prettyPrint=false', timeout: 8000,
            headers: { 'User-Agent': 'com.google.android.apps.youtube.music/' + MOBILE + ' (Linux; U; Android 14) gzip', 'X-YouTube-Client-Name': '21', 'X-YouTube-Client-Version': MOBILE },
            body: { context: { client: { clientName: 'ANDROID_MUSIC', clientVersion: MOBILE, hl: 'en', gl: 'US' } }, browseId: tab }
        }, function (err, v) {
            var timed = arr(dig(v, 'contents.elementRenderer.newElement.type.componentType.model.timedLyricsModel.lyricsData.timedLyricsData')).map(function (l) {
                var r = l.cueRange || {};
                return { t: Number(r.startTimeMilliseconds) / 1000, end: Number(r.endTimeMilliseconds) / 1000, text: String(l.lyricLine || '').trim(), words: [] };
            }).filter(function (l) { return l.text && l.text !== '♪' && l.t >= 0; });
            if (timed.length) return done({ synced: timed, plain: '' });
            call('browse', { browseId: tab }, function (err, page) {
                var text = arr(dig(page, 'contents.sectionListRenderer.contents')).map(function (x) {
                    return arr(dig(x, 'musicDescriptionShelfRenderer.description.runs')).map(function (r) { return r.text || ''; }).join('');
                }).join('');
                done({ synced: null, plain: text });
            });
        });
    });
}

// A title as LRCLIB's hits are compared: its letters and digits only.
function plainName(t) { return bare(String(t || '')).toLowerCase().replace(/[\s!-\/:-@\[-`{-~’“”]+/g, ''); }

// {format: ttml|lrc|json|plain, text, source}, in ytm-rs's order: timed word by word (Unison,
// LRCLIB), then line by line (Unison, LRCLIB, YouTube Music), then the bare text.
function lyrics(q, done) {
    var dur = Math.round(Number(q.dur) || 0);
    var ask = hosts.unison + '/lyrics?' + query({ v: q.id, song: q.title, artist: q.artist, duration: dur, album: q.album });
    getJson({ url: ask, headers: { 'User-Agent': ABOUT }, timeout: 8000 }, function (err, v) {
        var d = v && v.data;
        var by = dig(d, 'submitter.displayName');
        var unison = d && d.lyrics ? { format: d.format, text: d.lyrics, source: 'Unison' + (by ? ' (' + by + ')' : '') } : null;
        var timed = unison && unison.format !== 'plain' ? unison : null;
        if (timed && (d.syncType === 'richsync' || /<span[^>]*\sbegin=|<\d+:\d+/.test(timed.text))) return done(null, timed);
        var artist = String(q.artist || '').split(',')[0].trim();
        getJson({ url: hosts.lrclib + '/api/search?' + query({ track_name: bare(q.title || ''), artist_name: artist }), headers: { 'User-Agent': ABOUT }, timeout: 8000 }, function (err2, hits) {
            hits = arr(hits).filter(function (h) { return !h.instrumental && (!dur || Math.abs(h.duration - dur) <= 3); });
            hits.sort(function (a, b) { return (b.syncedLyrics ? 1 : 0) - (a.syncedLyrics ? 1 : 0) || Math.abs(a.duration - dur) - Math.abs(b.duration - dur); });
            var words = some(hits, function (h) { return h.hasWordSync && plainName(h.trackName) === plainName(q.title) ? lyricsfile(h.lyricsfile) : null; });
            if (words) return done(null, { format: 'json', text: JSON.stringify(words), source: 'LRCLIB' });
            if (timed) return done(null, timed);
            var h = hits[0];
            if (h && h.syncedLyrics) return done(null, { format: 'lrc', text: h.syncedLyrics, source: 'LRCLIB' });
            youtubeLyrics(q.id, function (yt) {
                if (yt.synced) return done(null, { format: 'json', text: JSON.stringify(yt.synced), source: 'YouTube Music' });
                if (unison) return done(null, unison);
                if (h && h.plainLyrics) return done(null, { format: 'plain', text: h.plainLyrics, source: 'LRCLIB' });
                if (yt.plain) return done(null, { format: 'plain', text: yt.plain, source: 'YouTube Music' });
                // Neither service answered: the app may ask LRCLIB itself.
                done(null, { format: '', text: '', source: '', unreached: !!(err2 && !err2.status) });
            });
        });
    });
}

// ------------------------------------------------------------------ what the app asks

var SONGS = 'EgWKAQIIAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D'; // src/ytm.rs, Filter::params
var ALBUMS = 'EgWKAQIYAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D';
var ARTISTS = 'EgWKAQIgAWoQEAMQBBAJEAoQBRAREBAQFQ%3D%3D';
var PLAYLISTS = 'EgeKAQQoAEABahIQAxAEEAkQDhAKEAUQERAQEBU%3D';

function through(parse, done, id) {
    return function (err, v) {
        if (err) return done(err);
        var out;
        try { out = parse(v, id); } catch (e) { return done(e); }
        done(null, out);
    };
}

// Several at once; one that fails is empty, all failing is an error.
function together(jobs, done) {
    var names = Object.keys(jobs);
    var left = names.length;
    var out = {};
    var failed = null;
    var ok = 0;
    names.forEach(function (n) {
        jobs[n](function (err, v) {
            if (err) failed = err; else { out[n] = v; ok++; }
            if (--left === 0) done(ok ? null : failed, out);
        });
    });
}

var ops = {
    home: function (q, done) {
        as(q)('browse', q.more ? { continuation: q.more } : q.params ? { browseId: 'FEmusic_home', params: q.params } : { browseId: 'FEmusic_home' }, through(parseHome, done));
    },
    explore: function (q, done) {
        together({
            charts: function (d) {
                as(q)('browse', { browseId: 'FEmusic_charts', params: 'sgYPRkVtdXNpY19leHBsb3Jl', formData: { selectedValues: [locale.gl] } }, through(function (v) { return shelves(dig(sections(v), 'contents')); }, d));
            },
            albums: function (d) { as(q)('browse', { browseId: 'FEmusic_new_releases_albums' }, through(function (v) { return shelves(dig(sections(v), 'contents')); }, d)); },
            moods: function (d) { as(q)('browse', { browseId: 'FEmusic_moods_and_genres' }, through(parseMoods, d)); }
        }, function (err, r) {
            if (err) return done(err);
            var fresh = r.albums || [];
            fresh.forEach(function (s) { if (!s.title) s.title = 'Album và đĩa đơn mới'; });
            done(null, { shelves: fresh.concat(r.charts || []), moods: r.moods || [] });
        });
    },
    mood: function (q, done) {
        as(q)('browse', { browseId: 'FEmusic_moods_and_genres_category', params: q.id }, through(function (v) {
            return { title: text(dig(v, 'header.musicHeaderRenderer.title')), shelves: shelves(dig(sections(v), 'contents')) };
        }, done));
    },
    suggest: function (q, done) { as(q)('music/get_search_suggestions', { input: q.q }, through(parseSuggest, done)); },
    search: function (q, done) {
        function only(params) { return function (d) { as(q)('search', { query: q.q, params: params }, through(parseSearchRows, d)); }; }
        together({
            all: function (d) { as(q)('search', { query: q.q }, through(parseSearchAll, d)); },
            songs: only(SONGS), albums: only(ALBUMS), artists: only(ARTISTS), playlists: only(PLAYLISTS)
        }, function (err, r) {
            if (err) return done(err);
            var all = r.all || {};
            function list(kind, one) {
                return (r[kind] && r[kind].length ? r[kind] : all[kind] || []).filter(function (i) { return i.kind === one; });
            }
            done(null, { top: all.top || null, songs: list('songs', 'song'), albums: list('albums', 'album'), artists: list('artists', 'artist'), playlists: list('playlists', 'playlist') });
        });
    },
    album: function (q, done) { as(q)('browse', { browseId: q.id }, through(parseAlbum, done, q.id)); },
    playlist: function (q, done) {
        if (q.more) return as(q)('browse', { continuation: q.more }, through(parsePlaylistMore, done));
        as(q)('browse', { browseId: 'VL' + q.id }, through(parsePlaylist, done, q.id));
    },
    artist: function (q, done) { as(q)('browse', { browseId: q.id }, through(parseArtist, done, q.id)); },
    radio: function (q, done) {
        var body = q.more ? { continuation: q.more }
            : q.list ? { playlistId: q.list, params: 'wAEB' }
                : { playlistId: 'RDAMVM' + q.id, params: 'wAEB8gECeAE%3D', tunerSettingValue: 'AUTOMIX_SETTING_NORMAL' };
        body.enablePersistentPlaylistPanel = true;
        body.isAudioOnly = true;
        as(q)('next', body, through(function (v) {
            var at = 'contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer.tabs.0.tabRenderer.content.musicQueueRenderer.content.playlistPanelRenderer';
            return parsePanel(q.more ? dig(v, 'continuationContents.playlistPanelContinuation') : dig(v, at));
        }, done));
    },
    stream: function (q, done) {
        stream(q.id, q.fresh === '1', function (err, s) {
            if (err) return done(err);
            done(null, { size: s.size, mime: s.mime, codecs: s.codecs, dur: s.dur, gain: s.gain, cut: s.cut, hls: !!s.hls });
        });
    },
    lyrics: lyrics,
    online: function (q, done) { request({ url: hosts.music + '/generate_204', timeout: 6000 }, function (err) { done(null, { online: !err }); }); },

    // ---- the account
    pair: function (q, done) { if (!q.k || String(q.k).length < 24) return done(new Failure('Thiếu khóa', 400)); startPairing(String(q.k), done); },
    paired: function (q, done) { // how signing in goes; once done, what to keep
        if (!pairing || pairing.key !== q.k) return done(null, { state: 'expired' });
        done(null, { state: pairing.state, note: pairing.note, account: pairing.state === 'done' ? account : null });
    },
    unpair: function (q, done) { if (pairing && pairing.key === q.k) stopPairing(); done(null, {}); },
    account: function (q, done) { done(null, q.me ? account : {}); }, // with the cookies as they are now
    signout: function (q, done) { if (q.me) account = null; done(null, {}); },
    library: function (q, done) {
        together({
            playlists: function (d) { saved('4qmFsgIrEhdGRW11c2ljX2xpa2VkX3BsYXlsaXN0cxoQZ2dNR0tnUUlBQkFCb0FZQg%3D%3D', d); },
            albums: function (d) { saved('4qmFsgIoEhRGRW11c2ljX2xpa2VkX2FsYnVtcxoQZ2dNR0tnUUlBQkFCb0FZQg%3D%3D', d); },
            artists: function (d) {
                signed('browse', { browseId: 'FEmusic_library_corpus_artists' }, function (err, v) {
                    if (err) return d(err);
                    var shelf = some(arr(dig(sections(v), 'contents')), function (s) { return s.musicShelfRenderer; }) || {};
                    pages(cards(shelf.contents), continuation(shelf) || itemToken(arr(shelf.contents)), d);
                });
            }
        }, function (err, r) {
            if (err) return done(err);
            // One part missing isn't an empty one: the app keeps what it had.
            done(null, { playlists: r.playlists && r.playlists.filter(function (i) { return i.id !== 'LM'; }), albums: r.albums, artists: r.artists, me: shown(account) });
        });
    },
    like: function (q, done) { signed(q.on === '1' ? 'like/like' : q.on === '-1' ? 'like/dislike' : 'like/removelike', { target: { videoId: q.id } }, done1(done)); },
    save: function (q, done) {
        var on = q.on === '1';
        if (q.kind === 'artist') return signed(on ? 'subscription/subscribe' : 'subscription/unsubscribe', { channelIds: [q.id] }, done1(done));
        function list(id) { signed(on ? 'like/like' : 'like/removelike', { target: { playlistId: id } }, done1(done)); }
        if (q.kind !== 'album') return list(q.id);
        call('browse', { browseId: q.id }, function (err, v) { // an album is saved by its playlist
            if (err) return done(err);
            var id = (/[?&]list=(OLAK[\w-]+)/.exec(dig(v, 'microformat.microformatDataRenderer.urlCanonical') || '') || /"(OLAK5uy_[\w-]+)"/.exec(JSON.stringify(v)) || [])[1];
            if (!id) return done(new Failure('Không lưu được album này'));
            list(id);
        });
    }
};
function done1(done) {
    return function (err, v) {
        if (!err && v.status && String(v.status).indexOf('SUCCEEDED') < 0) err = new Failure('YouTube Music không nhận thay đổi này');
        done(err, {});
    };
}

// The library's grids and lists, every page of them.
function cards(items) { return present(arr(items).map(function (i) { return item(i); })).filter(function (i) { return i.kind !== 'song'; }); }
function pages(list, token, done, n) {
    if (!token || (n || 0) >= 20) return done(null, list);
    signed('browse', { continuation: token }, function (err, v) {
        if (err) return done(null, list); // keeps the pages it has
        var items = dig(v, 'onResponseReceivedActions.0.appendContinuationItemsAction.continuationItems');
        var c = dig(v, 'continuationContents.gridContinuation') || dig(v, 'continuationContents.musicShelfContinuation') || {};
        items = arr(items || c.items || c.contents);
        if (!items.length) return done(null, list);
        pages(list.concat(cards(items)), continuation(c) || itemToken(items), done, (n || 0) + 1);
    });
}
function saved(token, done) {
    signed('browse', { continuation: token }, function (err, v) {
        if (err) return done(err);
        var grid = some(arr(dig(v, 'continuationContents.sectionListContinuation.contents')), function (s) { return s.gridRenderer; }) || {};
        pages(cards(grid.items), continuation(grid) || itemToken(arr(grid.items)), done);
    });
}


function fail(res, err) {
    if (res.headersSent) return res.destroy();
    var body = new Buffer(JSON.stringify({ error: err.message || String(err), net: !!err.net }), 'utf8');
    res.writeHead(err.status >= 400 ? err.status : 502, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Access-Control-Allow-Origin': '*' });
    res.end(body);
}

// Whether this file answers `req`.
function handle(req, res) {
    var u = urls.parse(req.url, true);
    var q = u.query;
    if (u.pathname === '/audio') { sendAudio(String(q.id), req, res); return true; }
    if (u.pathname === '/hls') { sendHls(String(q.id), 'http://' + req.headers.host, res); return true; }
    if (u.pathname === '/art') { sendArt(q.u, res); return true; }
    if (u.pathname === '/seg') { sendSegment(q.u, res); return true; }
    if (u.pathname === '/account' && req.method === 'POST') { // the app starting: the sign-in it kept
        read(req, 256 * 1024, function (err, body) {
            var v = null;
            try { v = JSON.parse(body); } catch (e) { /* refused below */ }
            if (err || !v || !v.key || !v.cookie || (account && account.key !== v.key)) return fail(res, new Failure('Không hợp lệ', 400));
            // Its own copy is newer when this service outlived the page.
            if (!account) { account = v; rotated = 0; rotate(); }
            res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify(shown(account)));
        });
        return true;
    }
    var m = /^\/api\/([a-z]+)$/.exec(u.pathname);
    if (!m || !Object.prototype.hasOwnProperty.call(ops, m[1])) return false;
    q.me = !!account && q.k === account.key;
    if (!q.me && /^(library|like|save)$/.test(m[1])) { fail(res, new Failure('Chưa đăng nhập', 401)); return true; }
    ops[m[1]](q, function (err, v) {
        if (err) return fail(res, err);
        var body = new Buffer(JSON.stringify(v), 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Access-Control-Allow-Origin': '*' });
        res.end(body);
    });
    return true;
}

module.exports = {
    handle: handle, request: request, hosts: hosts,
    _: { home: parseHome, all: parseSearchAll, rows: parseSearchRows, album: parseAlbum, playlist: parsePlaylist, artist: parseArtist, panel: parsePanel, pickAudio: pickAudio, seconds: seconds, bare: bare }
};
