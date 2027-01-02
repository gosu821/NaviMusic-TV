// The order lyrics are taken in, and what is read from each place, against made-up services.
//   node test/lyrics.js
'use strict';
var assert = require('assert');
var http = require('http');
var core = require('../service/core.js');

var YAML = ["version: '1.0'", 'metadata:', '  title: Song', 'lines:', "- text: I've been tryna call", '  start_ms: 27100', '  end_ms: 28198', '  words:',
    "  - text: 'I''ve '", '    start_ms: 27139', "  - text: 'been '", '    start_ms: 27528', '    end_ms: 27700', '  - text: "tryna "', '    start_ms: 27819',
    '  - text: call', '    start_ms: 28130', '- text: ooh', '  start_ms: 29000', 'plain: |', "  I've been tryna call", '  ooh', ''].join('\n');
var unison = null; // what Unison has
var hits = []; // what LRCLIB has
var timed = []; // what YouTube Music has, line by line

function answer(req, res, body) {
    var send = function (v) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
    if (req.url.indexOf('/lyrics?') === 0) return unison ? send({ data: unison }) : (res.writeHead(404), res.end('{}'));
    if (req.url.indexOf('/api/search') === 0) return send(hits);
    if (req.url.indexOf('/youtubei/v1/next') === 0) return send({ contents: { singleColumnMusicWatchNextResultsRenderer: { tabbedRenderer: { watchNextTabbedResultsRenderer: { tabs: [{ tabRenderer: {} }, { tabRenderer: { endpoint: { browseEndpoint: { browseId: 'MPLYt_x' } } } }] } } } } });
    if (req.url.indexOf('/youtubei/v1/browse') === 0) {
        if (JSON.parse(body).context.client.clientName === 'ANDROID_MUSIC') return send({ contents: { elementRenderer: { newElement: { type: { componentType: { model: { timedLyricsModel: { lyricsData: { timedLyricsData: timed } } } } } } } } });
        return send({ contents: { sectionListRenderer: { contents: [{ musicDescriptionShelfRenderer: { description: { runs: [{ text: 'chữ trơn' }] } } }] } } });
    }
    send({});
}

var server = http.createServer(function (req, res) {
    var body = '';
    req.on('data', function (d) { body += d; });
    req.on('end', function () { if (req.url.indexOf('/api/lyrics') === 0) core.handle(req, res); else answer(req, res, body); }); // /api/search is LRCLIB's here
});
server.listen(0, '127.0.0.1', function () {
    var at = 'http://127.0.0.1:' + server.address().port;
    Object.keys(core.hosts).forEach(function (k) { core.hosts[k] = at; });
    function ask(done) {
        http.get(at + '/api/lyrics?id=abc&title=Song&artist=Artist&dur=180', function (res) {
            var s = '';
            res.on('data', function (d) { s += d; });
            res.on('end', function () { done(JSON.parse(s)); });
        });
    }
    var cases = [
        ['LRCLIB word by word beats a line-timed Unison', function () {
            unison = { format: 'lrc', syncType: 'linesync', lyrics: '[00:01.00]u' };
            hits = [{ duration: 180, trackName: 'Song', hasWordSync: true, syncedLyrics: '[00:01.00]l', lyricsfile: YAML }];
        }, function (v) {
            assert.strictEqual(v.format, 'json');
            var l = JSON.parse(v.text);
            assert.deepStrictEqual(l[0].words, [{ t: 27.139, end: 27.528, text: "I've " }, { t: 27.528, end: 27.7, text: 'been ' }, { t: 27.819, end: 28.13, text: 'tryna ' }, { t: 28.13, end: 28.198, text: 'call' }]);
            assert.strictEqual(l[1].text, 'ooh');
            assert.strictEqual(l[1].words.length, 0);
        }],
        ['word-timed Unison beats LRCLIB', function () {
            unison = { format: 'ttml', syncType: 'richsync', lyrics: '<span begin="1s">a</span>' };
        }, function (v) { assert.strictEqual(v.source, 'Unison'); }],
        ['LRCLIB synced when Unison has nothing', function () {
            unison = null; hits = [{ duration: 180, trackName: 'Song', syncedLyrics: '[00:01.00]l' }];
        }, function (v) { assert.strictEqual(v.format, 'lrc'); }],
        ['YouTube Music timed lines', function () {
            hits = []; timed = [{ lyricLine: 'một', cueRange: { startTimeMilliseconds: '1000', endTimeMilliseconds: '2500' } }, { lyricLine: '♪', cueRange: { startTimeMilliseconds: '2500', endTimeMilliseconds: '3000' } }];
        }, function (v) {
            assert.strictEqual(v.source, 'YouTube Music');
            assert.deepStrictEqual(JSON.parse(v.text), [{ t: 1, end: 2.5, text: 'một', words: [] }]);
        }],
        ['YouTube Music plain text last', function () { timed = []; }, function (v) { assert.deepStrictEqual([v.format, v.text], ['plain', 'chữ trơn']); }]
    ];
    (function next(i) {
        if (i === cases.length) { console.log('all ok'); process.exit(0); }
        cases[i][1]();
        ask(function (v) { cases[i][2](v); console.log('ok  ', cases[i][0]); next(i + 1); });
    })(0);
});
