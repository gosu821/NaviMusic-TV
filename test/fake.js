// The TV's service with a made-up YouTube Music behind it, for test/ui.py: the answers have
// the shape of the real ones (see test/live.js), the song is a few minutes of tones.
//   node test/fake.js song.mp4        CUT=1: files end after 1 MiB
'use strict';
process.env.NM_NO_UPDATE = '1';
const fs = require('fs');
const http = require('http');
const core = require('../service/core.js');
const file = fs.readFileSync(process.argv[2]);
const at = 'http://127.0.0.1:8950';
Object.keys(core.hosts).forEach((k) => { core.hosts[k] = at; });

const T = (s) => ({ runs: [{ text: s }] });
const page = (id, type) => ({ browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_' + type } } } });
const art = (n) => ({ musicThumbnailRenderer: { thumbnail: { thumbnails: [{ url: at + '/art/' + n, width: 226, height: 226 }] } } });
const NAMES = ['Nơi Này Có Anh', 'Thằng Điên', 'Có Chàng Trai Viết Lên Cây', 'Hãy Trao Cho Anh', 'Lạc Trôi', 'Chạy Ngay Đi', 'Một Nhà', 'Bước Qua Nhau', 'Tháng Tư Là Lời Nói Dối Của Em', 'See Tình', 'Waiting For You', 'Nắng Ấm Xa Dần'];
const BY = ['Sơn Tùng M-TP', 'JustaTee', 'Phan Mạnh Quỳnh', 'Da LAB', 'Vũ.', 'Hoàng Thùy Linh', 'MONO'];
const name = (n) => NAMES[n % NAMES.length];
const by = (n) => BY[n % BY.length];
const row = (n) => ({ musicResponsiveListItemRenderer: {
    thumbnail: art(n), playlistItemData: { videoId: 'song' + n },
    flexColumns: [{ runs: [{ text: name(n), navigationEndpoint: { watchEndpoint: { videoId: 'song' + n } } }] }, { runs: [{ text: by(n), navigationEndpoint: page('UC' + n, 'ARTIST') }, { text: ' • ' }, { text: (n * 7 % 90 + 3) + ' Tr lượt phát' }] }]
        .map((text) => ({ musicResponsiveListItemFlexColumnRenderer: { text } })),
    badges: n % 5 === 2 ? [{ musicInlineBadgeRenderer: { icon: { iconType: 'MUSIC_EXPLICIT_BADGE' } } }] : [],
    fixedColumns: [{ musicResponsiveListItemFixedColumnRenderer: { text: T('3:0' + n % 10) } }] } });
const card = (n, kind) => ({ musicTwoRowItemRenderer: { title: T(kind === 'ARTIST' ? by(n) : 'Tuyển tập ' + name(n)), subtitle: T(by(n) + ' • 2026'), thumbnailRenderer: art(n + 20), navigationEndpoint: page({ PLAYLIST: 'VLPL', ALBUM: 'MPRE', ARTIST: 'UC' }[kind] + n, kind) } });
const some = (n, f, from) => Array.from({ length: n }, (_, i) => f((from || 0) + i));
const shelf = (title, contents, strap) => ({ musicCarouselShelfRenderer: { header: { musicCarouselShelfBasicHeaderRenderer: { title: T(title), strapline: strap && T(strap) } }, contents } });
const one = (contents, extra) => ({ contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: Object.assign({ contents }, extra) } } }] } } });
const two = (h, contents) => ({ contents: { twoColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ musicResponsiveHeaderRenderer: h }] } } } }], secondaryContents: { sectionListRenderer: { contents } } } } });
const more = (token) => ({ continuations: [{ nextContinuationData: { continuation: token } }] });

// A signed-in request carries the cookies as last renewed, and their hash.
let sidts = 'one';
const writes = [];
function isSigned(h) {
    const m = /SAPISIDHASH (\d+)_(\w+)/.exec(h.authorization || '');
    return !!m && /SAPISID=abc/.test(h.cookie) && h.cookie.includes('__Secure-1PSIDTS=' + sidts)
        && m[2] === require('crypto').createHash('sha1').update(m[1] + ' abc https://music.youtube.com').digest('hex');
}

function browse(b, signed) {
    if (signed && b.browseId === 'VLLM') return two({ title: T('Nhạc đã thích') }, [{ musicPlaylistShelfRenderer: { contents: some(7, row) } }]);
    if (signed && b.browseId === 'FEmusic_library_corpus_artists') return one([{ musicShelfRenderer: { contents: [] } }]);
    if (signed && /^4qmFsgIrEhdGRW11c2lj/.test(b.continuation)) return { continuationContents: { sectionListContinuation: { contents: [{ gridRenderer: Object.assign({ items: some(3, (n) => card(n, 'PLAYLIST')) }, more('grid2')) }] } } };
    if (signed && b.continuation === 'grid2') return { continuationContents: { gridContinuation: { items: some(2, (n) => card(n, 'PLAYLIST'), 40) } } };
    if (signed && /^4qmFsgIoEhRGRW11c2lj/.test(b.continuation)) return { continuationContents: { sectionListContinuation: { contents: [{ gridRenderer: { items: some(4, (n) => card(n, 'ALBUM')) } }] } } };
    if (b.continuation === 'home2') return { continuationContents: { sectionListContinuation: { contents: [shelf('Thêm cho bạn', some(10, (n) => card(n, 'ALBUM')))] } } };
    if (b.continuation === 'list2') return { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: some(30, row, 100) } }] };
    switch (b.browseId) {
        case 'FEmusic_home': return one([shelf('Chọn nhanh', some(20, row)), shelf('Danh sách nổi bật', some(12, (n) => card(n, 'PLAYLIST')), 'Dành cho bạn'), shelf('Album', some(12, (n) => card(n, 'ALBUM'))), shelf('Nghệ sĩ', some(12, (n) => card(n, 'ARTIST')))],
            Object.assign({ header: { chipCloudRenderer: { chips: ['Thư giãn', 'Tập luyện', 'Tập trung', 'Tiệc tùng', 'Buồn'].map((t) => ({ chipCloudChipRenderer: { text: T(t), navigationEndpoint: { browseEndpoint: { params: t } } } })) } } }, more('home2')));
        case 'FEmusic_charts': return one([shelf('Nghệ sĩ hàng đầu', some(12, (n) => card(n, 'ARTIST')))]);
        case 'FEmusic_new_releases_albums': return one([{ gridRenderer: { items: some(12, (n) => card(n, 'ALBUM')) } }]);
        case 'FEmusic_moods_and_genres': return one([{ gridRenderer: { header: { gridHeaderRenderer: { title: T('Dòng nhạc') } }, items: ['Nhạc Việt', 'K-Pop', 'Pop', 'Rock', 'Jazz', 'Hip hop'].map((t, i) => ({ musicNavigationButtonRenderer: { buttonText: T(t), solid: { leftStripeColor: 0xff000000 + i * 2500000 + 9000 }, clickCommand: { browseEndpoint: { params: t } } } })) } }]);
        case 'FEmusic_moods_and_genres_category': return one([shelf('Danh sách', some(8, (n) => card(n, 'PLAYLIST')))]);
    }
    if (/^VL/.test(b.browseId)) return two({ title: T('Những ca khúc hay nhất'), thumbnail: art(31), straplineTextOne: T('NaviMusic'), secondSubtitle: T('130 bài hát • 8 giờ') }, [{ musicPlaylistShelfRenderer: { contents: some(100, row).concat({ continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'list2' } } } }) } }]);
    if (/^UC/.test(b.browseId)) return Object.assign(one([{ musicShelfRenderer: { contents: some(5, row) } }, shelf('Album', some(9, (n) => card(n, 'ALBUM')))]), { header: { musicImmersiveHeaderRenderer: { title: T('Sơn Tùng M-TP'), thumbnail: art(9), monthlyListenerCount: T('12,6 Tr khán thính giả/tháng'), subscriptionButton: { subscribeButtonRenderer: { subscriberCountText: T('11,4 Tr') } }, description: T('Ca sĩ, nhạc sĩ người Việt Nam.'), startRadioButton: { buttonRenderer: { navigationEndpoint: { watchEndpoint: { playlistId: 'RDEM1' } } } } } } });
    return two({ title: T('Tuyển tập Thằng Điên'), subtitle: T('Album • 2026'), secondSubtitle: T('12 bài hát • 38 phút'), description: { musicDescriptionShelfRenderer: { description: T('Album phòng thu của JustaTee, với 12 bài hát được viết trong hai năm.') } }, thumbnail: art(21), straplineTextOne: { runs: [{ text: 'JustaTee', navigationEndpoint: page('UC1', 'ARTIST') }] } }, [{ musicShelfRenderer: { contents: some(12, row) } }]);
}
const panel = (n) => ({ playlistPanelVideoRenderer: { videoId: 'song' + n, title: T(name(n)), longBylineText: { runs: [{ text: by(n), navigationEndpoint: page('UC' + n, 'ARTIST') }] }, lengthText: T('3:12'), thumbnail: { thumbnails: [{ url: at + '/art/' + n, width: 500 }] } } });

function lines() { // word by word for the first 60 s, a break at 20-30 s
    const words = 'Em là ai từ đâu bước đến nơi đây dịu dàng chân phương'.split(' ');
    let out = '';
    for (let t = 2; t < 60; t += 4) {
        if (t > 18 && t < 30) continue;
        out += `<p begin="${t}.0s" end="${t + 3.6}s">` + words.slice(0, 7).map((w, i) => `<span begin="0:${('0' + (t + i * 0.5).toFixed(3)).slice(-6)}" end="0:${('0' + (t + i * 0.5 + 0.5).toFixed(3)).slice(-6)}">${w}</span>`).join(' ') + '</p>\n';
    }
    // a second singer with a long held word and voices behind
    out += `<p begin="62s" end="70s" ttm:agent="v2"><span begin="62s" end="63s">Giữ</span> <span begin="63s" end="67s">mãi</span> <span ttm:role="x-bg"><span begin="67s" end="68s">(mãi</span> <span begin="68s" end="69s">thôi)</span></span></p>\n`;
    return `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><head><metadata><ttm:agent type="person" xml:id="v1"/><ttm:agent type="person" xml:id="v2"/></metadata></head><body><div>${out}</div></body></tt>`;
}

http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
        const u = new URL(req.url, at);
        const b = body && body[0] === '{' ? JSON.parse(body) : {};
        const signed = isSigned(req.headers);
        const json = (v) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };
        const p = u.pathname;
        if (p === '/') return res.end('{"INNERTUBE_CLIENT_VERSION":"1.2","VISITOR_DATA":"Cgt4eXo%3D"}');
        if (p === '/results') return res.end(/SAPISID=abc/.test(req.headers.cookie) ? '{"USER_SESSION_ID":"9","datasyncId":"9||","SESSION_INDEX":"0","VISITOR_DATA":"Cgt4eXo%3D"}' : '{}');
        if (p === '/RotateCookies') {
            sidts = 'two';
            res.writeHead(200, { 'Set-Cookie': ['__Secure-1PSIDTS=two; expires=Fri, 01-Jan-2038 00:00:00 GMT; path=/; domain=.youtube.com; Secure', 'YSC=no; domain=other.com'] });
            return res.end('[]');
        }
        if (p === '/writes') return json(writes);
        if (p.endsWith('/account_menu')) return json(signed ? { a: [{ activeAccountHeaderRenderer: { accountName: T('Lan'), accountPhoto: { thumbnails: [{ url: at + '/art/5' }] } } }] } : {});
        if (/\/like\/\w+$/.test(p)) { if (!signed) { res.writeHead(401); return res.end('{}'); } writes.push(p.split('/').pop() + ' ' + (b.target.videoId || b.target.playlistId)); return json({}); }
        if (p.startsWith('/art/')) {
            const h = Number(p.slice(5)) * 47 % 360;
            res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
            return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${h},75%,55%)"/><stop offset="1" stop-color="hsl(${(h + 70) % 360},70%,25%)"/></linearGradient></defs><rect width="500" height="500" fill="url(#g)"/><circle cx="330" cy="190" r="110" fill="rgba(255,255,255,.18)"/></svg>`);
        }
        if (p.endsWith('/browse')) return json(browse(b, signed));
        if (p.endsWith('/next')) return json(b.continuation ? { continuationContents: { playlistPanelContinuation: { contents: some(20, panel, 300) } } }
            : { contents: { singleColumnMusicWatchNextResultsRenderer: { tabbedRenderer: { watchNextTabbedResultsRenderer: { tabs: [{ tabRenderer: { content: { musicQueueRenderer: { content: { playlistPanelRenderer: { contents: some(25, panel, 200), continuations: [{ nextRadioContinuationData: { continuation: 'r2' } }] } } } } } }] } } } } });
        if (p.endsWith('/get_search_suggestions')) return json({ contents: [{ searchSuggestionsSectionRenderer: { contents: ['sơn tùng', 'sơn tùng m-tp'].map((t) => ({ searchSuggestionRenderer: { suggestion: T(t) } })) } }] });
        if (p.endsWith('/v1/search')) return json({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { selected: true, content: { sectionListRenderer: { contents: [{ musicShelfRenderer: { contents: some(12, row) } }] } } } }] } } });
        if (p.endsWith('/player')) {
            if (process.env.BUSY && Math.random() < 0.3) return res.socket.destroy();
            if (b.videoId === 'song3') return json({ playabilityStatus: { status: 'UNPLAYABLE', reason: 'Video unavailable' } });
            return json({ playabilityStatus: { status: 'OK' }, streamingData: { hlsManifestUrl: at + '/master', adaptiveFormats: [{ itag: 140, url: at + '/file?expire=' + (Math.floor(Date.now() / 1000) + 20000), mimeType: 'audio/mp4; codecs="mp4a.40.2"', contentLength: String(file.length), approxDurationMs: '180000', loudnessDb: 6 }] } });
        }
        if (p === '/file') {
            const m = /bytes=(\d+)-(\d+)/.exec(req.headers.range);
            if (process.env.CUT && Number(m[2]) > 1048576) { res.writeHead(403); return res.end(); }
            const part = file.subarray(Number(m[1]), Number(m[2]) + 1);
            res.writeHead(206, { 'Content-Length': part.length });
            return res.end(part);
        }
        if (p === '/lyrics') return u.searchParams.get('v') === 'song1' ? (res.writeHead(404), res.end('{}')) : json({ data: { format: 'ttml', lyrics: lines(), submitter: { displayName: 'boidu' } } });
        if (p === '/api/search') return json([{ duration: 180, syncedLyrics: '[00:01.50]Dòng một\n[00:05.00]Dòng hai\n[00:09.00]Dòng ba' }]);
        res.writeHead(404);
        res.end();
    });
}).listen(8950, '127.0.0.1');
require('../service/service.js').onStart();
