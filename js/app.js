// NaviMusic TV: ytm-rs's screens (GPL-3.0, github.com/grapedjuice/ytm-rs, src/ui/) for a TV
// and its remote. Runs on 2018 TVs (Chromium 56): no `?.`, no object spread. What the pointer
// does there, the focus does here. The songs come from service/core.js.
(function () {
'use strict';

const BASE = window.NM.base;
const TV = window.NM.tv;
const KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413,
    FF: 417, RW: 412, NEXT: 10233, PREV: 10232, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, IME_DONE: 65376, IME_CANCEL: 65385
};

// ---------------------------------------------------------------- small helpers

function el(tag, cls, kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    (Array.isArray(kids) ? kids : kids === undefined || kids === null ? [] : [kids]).forEach(function (k) {
        if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k);
    });
    return e;
}
function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function up(e, cls) { while (e && e !== document && !e.classList.contains(cls)) e = e.parentNode; return e && e !== document ? e : null; }
function rem(v) { return v * window.innerWidth / 144; }
function time(s) {
    s = Math.max(0, Math.floor(s || 0));
    const m = Math.floor(s / 60);
    const two = function (n) { return (n < 10 ? '0' : '') + n; };
    return m >= 60 ? Math.floor(m / 60) + ':' + two(m % 60) + ':' + two(s % 60) : m + ':' + two(s % 60);
}

// The address of a cover at the size it's drawn.
function sized(url, px) {
    if (!url) return '';
    if (/=w\d+-h\d+/.test(url)) return url.replace(/=w\d+-h\d+[^?]*/, '=w' + px + '-h' + px + '-l90-rj');
    if (/=s\d+/.test(url)) return url.replace(/=s\d+[^?]*/, '=s' + px);
    return url;
}
function wide(url) { // an artist's banner keeps its shape
    const m = /=w(\d+)-h(\d+)/.exec(url || '');
    return m ? url.replace(/=w\d+-h\d+[^?]*/, '=w1560-h' + Math.round(1560 * m[2] / m[1]) + '-p-l90-rj') : url;
}
function cover(url, px, kids) {
    const box = el('div', 'cover');
    if (url) {
        const img = el('img');
        img.onload = function () { img.className = 'on'; };
        img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); };
        img.src = px ? sized(url, px) : url;
        box.appendChild(img);
    }
    (kids || []).forEach(function (k) { box.appendChild(k); });
    return box;
}

const ICONS = { // the Lucide font ytm-rs uses (src/theme.rs, mod icon)
    home: 0xe0f5, explore: 0xe09b, library: 0xe100, search: 0xe151, left: 0xe06e, right: 0xe06f, up: 0xe070, down: 0xe06d, prev: 0xe15f, next: 0xe160,
    shuffle: 0xe15e, repeat: 0xe146, repeat1: 0xe1fd, loud: 0xe1ab, quiet: 0xe1aa, mute: 0xe1ac, heart: 0xe0f2, dislike: 0xe189, queue: 0xe2e0, mic: 0xe349,
    x: 0xe1b2, history: 0xe1f5, trash: 0xe18e, dots: 0xe0b7, add: 0xe23f, minus: 0xe23e, radio: 0xe142, disc: 0xe494, user: 0xe19f, settings: 0xe154,
    music: 0xe122, sparkles: 0xe412, check: 0xe06c, play: 0xe13c, clock: 0xe1f5
};
function icon(name) { return el('i', 'ic', String.fromCharCode(ICONS[name])); }
function refreshIcon() { return drawn('M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5', 20); }
function shape(d, size, box, fill) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    const p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', box);
    s.style.width = s.style.height = size / 10 + 'rem';
    p.setAttribute('d', d);
    p.setAttribute('fill', fill ? 'currentColor' : 'none');
    if (!fill) { p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); }
    s.appendChild(p);
    return s;
}
function drawn(d, size) { return shape(d, size, '0 0 24 24'); }
const HEART = 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z';
function triangle(size) { const t = shape('M6.5 3.6v16.8c0 .9 1 1.4 1.7.9l12-8.4c.6-.4.6-1.4 0-1.8l-12-8.4c-.7-.5-1.7 0-1.7.9z', size, '0 0 24 24', true); t.setAttribute('class', 'tri'); return t; }
function bars(size) { return shape('M7.5 4h1a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5v-13a1.5 1.5 0 0 1 1.5-1.5zM15.5 4h1a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5v-13a1.5 1.5 0 0 1 1.5-1.5z', size, '0 0 24 24', true); }
function equalizer() { return el('div', 'eq', [el('u'), el('u'), el('u')]); }

// What's kept on the TV.
function keep(name, value) { try { localStorage.setItem('nm.' + name, JSON.stringify(value)); } catch (e) { /* full or off */ } }
function kept(name, or) { try { const v = JSON.parse(localStorage.getItem('nm.' + name)); return v === null ? or : v; } catch (e) { return or; } }

const errors = []; // the last few, for Cài đặt › Giới thiệu
function note(what) {
    errors.push(new Date().toTimeString().slice(0, 8) + ' ' + what);
    if (errors.length > 12) errors.shift();
    console.log('[nm] ' + what);
}
window.onerror = function (m, src, line) { note(m + ' @' + line); };

// The TV may have stopped the background service while the app was away: start it again,
// and give it the sign-in back.
let reviving = null;
function ping(path) {
    return new Promise(function (ok, no) {
        const x = new XMLHttpRequest();
        x.open('GET', BASE + path);
        x.timeout = 12000;
        x.onload = ok;
        x.onerror = x.ontimeout = function () { no(new Error('Dịch vụ nền trên TV không trả lời')); };
        x.send();
    });
}
function relaunch() {
    if (window.NM.relaunch) return window.NM.relaunch();
    if (!TV) return;
    const pkg = tizen.application.getCurrentApplication().appInfo.packageId;
    tizen.application.launchAppControl(new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/service'), pkg + '.Service',
        function () {}, function (e) { note('dịch vụ nền: ' + e.message); });
}
function revive() {
    if (reviving) return reviving;
    note('bật lại dịch vụ nền');
    try { relaunch(); } catch (e) { note('dịch vụ nền: ' + e.message); }
    let left = 12;
    const wait = function () {
        // app.css is given out once it has settled which version it runs.
        return ping('/app.css').catch(function (e) {
            if (--left <= 0) throw e;
            return new Promise(function (ok) { setTimeout(ok, 800); }).then(wait);
        });
    };
    reviving = wait().then(restore);
    const over = function () { reviving = null; };
    reviving.then(over, over);
    return reviving;
}

function api(op, params, again) {
    if (me && !(params && params.k)) { params = Object.assign({}, params); params.k = me.key; }
    const q = Object.keys(params || {}).filter(function (k) { return params[k] !== undefined && params[k] !== null; })
        .map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return new Promise(function (ok, no) {
        const x = new XMLHttpRequest();
        x.open('GET', BASE + '/api/' + op + (q ? '?' + q : ''));
        x.timeout = 40000;
        x.onload = function () {
            let v = null;
            try { v = JSON.parse(x.responseText); } catch (e) { /* below */ }
            if (x.status === 200 && v) ok(v);
            else { const e = new Error(v && v.error || 'HTTP ' + x.status); e.net = !!(v && v.net); no(e); }
        };
        x.onerror = function () { const e = new Error('Dịch vụ nền trên TV không trả lời'); e.net = e.gone = true; no(e); };
        x.ontimeout = function () { const e = new Error('YouTube Music trả lời quá lâu'); e.net = true; no(e); };
        x.send();
    }).catch(function (e) {
        if (!e.gone || again) { note(op + ': ' + e.message); throw e; }
        return revive().then(function () { return api(op, params, true); });
    });
}

// The Google account (service/core.js holds the session while the app runs; it's kept here,
// in the app's own storage on the TV). me: {key, name, photo, out}
let me = null;
function mine(name) { return me ? 'me.' + name : name; } // the account's lists, or this TV's

let toastTimer = 0;
function toast(t) {
    ui.toast.textContent = t;
    ui.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.remove('on'); }, 3200);
}

// ---------------------------------------------------------------- moving with the remote
//
// Whatever can be chosen has the class `f`; its `act` runs on Enter, and holding Enter on
// something with an `item` opens its ⋮ menu. An arrow goes to the nearest one that way
// within the same zone (an element with a `zone`), and from a zone's edge to the next zone.

let focused = null;
let content = null; // the zone above the player bar the listener was last in

function visible(e) { return e.offsetParent !== null; }
function zoneOf(e) { while (e && e !== document && !e.zone) e = e.parentNode; return e && e !== document ? e : null; }

function focus(e, quiet) {
    if (!e) return;
    if (focused) focused.classList.remove('focus');
    focused = e;
    e.classList.add('focus');
    const z = zoneOf(e);
    if (z) {
        z.last = e;
        if (z !== ui.bar && z !== ui.progress && !up(z, 'over')) content = z;
    }
    const row = up(e, 'row');
    if (row) row.last = e;
    ui.panel.classList.toggle('held', z === ui.lyrics);
    if (!quiet) reveal(e);
}

// Scroll what's around `e` so it's in view: sideways in its row, up and down in its page.
function reveal(e) {
    if (up(e, 'lyrics')) return glide(ui.lyrics, 'scrollTop', e.offsetTop + e.offsetHeight / 2 - ui.lyrics.clientHeight * 0.45, 260);
    const row = up(e, 'row');
    if (row) {
        const part = e.parentNode === row ? e : up(e, 'col') || e;
        const now = row.scrollLeft;
        const left = part.offsetLeft - row.offsetLeft - rem(6);
        const right = part.offsetLeft - row.offsetLeft + part.offsetWidth + rem(8) - row.clientWidth;
        if (now > left) glide(row, 'scrollLeft', left, 260);
        else if (now < right) glide(row, 'scrollLeft', right, 260);
    }
    const page = up(e, 'page') || up(e, 'mine');
    if (!page) return;
    const at = { height: e.offsetHeight };
    const box = { height: page.clientHeight };
    const top = depth(e, page);
    const now = page.scrollTop;
    const section = up(e, 'section') || (up(e, 'row') || e).parentNode;
    let head = section.tagName === 'SECTION' && page.contains(section) ? depth(section, page) : top;
    if (top + at.height - head > box.height * 0.8) head = top;
    // The first things on a page bring its head back into view.
    if (top + at.height < box.height * 0.6) return glide(page, 'scrollTop', 0, 260);
    if (head - rem(1) < now) glide(page, 'scrollTop', top - box.height * 0.35 < head ? head - rem(1) : top - box.height * 0.35, 260);
    else if (top + at.height + rem(3) > now + box.height) glide(page, 'scrollTop', Math.min(head - rem(1), top + at.height / 2 - box.height * 0.4) > now ? Math.max(top + at.height + rem(3) - box.height, Math.min(head - rem(1), top + at.height / 2 - box.height * 0.4)) : top + at.height + rem(3) - box.height, 260);
}

// Scrolling frame by frame repaints everything on screen, which a TV can't keep up with. So the
// box jumps there at once and what's in it slides from where it was: the graphics chip's work.
let sliding = 0; // until when something is sliding
function settle(e) { e.style.transition = ''; e.style.transform = ''; }
function stop(box) { // -> how far its content still is from its place, which it's then put in
    const moved = box.moved || [];
    const m = moved.length && /matrix\(([^)]+)\)/.exec(getComputedStyle(moved[0]).transform);
    moved.forEach(settle);
    box.moved = null;
    clearTimeout(box.rest);
    return m ? Number(m[1].split(',')[box.sideways ? 4 : 5]) : 0;
}
function glide(box, prop, to, ms) {
    const side = prop === 'scrollLeft';
    const off = stop(box);
    box.sideways = side;
    const size = side ? box.clientWidth : box.clientHeight;
    const from = box[prop] - off; // what's seen now
    box[prop] = clamp(to, 0, Math.max(0, (side ? box.scrollWidth : box.scrollHeight) - size));
    let t = box[prop] - from;
    if (Math.abs(t) < 1 || !box.firstElementChild) return;
    t = clamp(t, -size, size);
    // Only what is seen on the way.
    const start = side ? box.firstElementChild.offsetLeft : box.firstElementChild.offsetTop;
    const low = Math.min(box[prop], box[prop] - t) - size / 2;
    const high = Math.max(box[prop], box[prop] - t) + size * 1.5;
    const kids = Array.prototype.filter.call(box.children, function (k) {
        const a = (side ? k.offsetLeft : k.offsetTop) - start;
        return a < high && a + (side ? k.offsetWidth : k.offsetHeight) > low;
    });
    const at = function (v) { return 'translate3d(' + (side ? v + 'px,0' : '0,' + v + 'px') + ',0)'; };
    kids.forEach(function (k) { k.style.transition = 'none'; k.style.transform = at(t); });
    box.offsetWidth; // it starts from there
    kids.forEach(function (k) { k.style.transition = 'transform ' + ms + 'ms cubic-bezier(.25,1,.5,1)'; k.style.transform = at(0); });
    box.moved = kids;
    box.rest = setTimeout(function () { kids.forEach(settle); box.moved = null; }, ms + 300);
    sliding = Math.max(sliding, performance.now() + ms);
}
// How far down `box`'s content `e` is, whatever is sliding.
function depth(e, box) {
    let y = 0;
    while (e && e !== box) { y += e.offsetTop; e = e.offsetParent; }
    return y;
}

function nearest(dir, zone) {
    const from = focused.getBoundingClientRect();
    const level = dir === KEY.LEFT || dir === KEY.RIGHT;
    const fx = (from.left + from.right) / 2;
    const inRow = up(focused, 'row');
    const all = zone.querySelectorAll('.f');
    let best = null;
    let score = Infinity;
    for (let i = 0; i < all.length; i++) {
        const e = all[i];
        if (e === focused || !visible(e)) continue;
        const r = e.getBoundingClientRect();
        const row = up(e, 'row');
        let along, across;
        if (level) {
            along = dir === KEY.RIGHT ? r.left - from.right : from.left - r.right;
            // Sideways stays on the same line; a row's own neighbours may be off screen.
            if (r.top > from.bottom - 8 || r.bottom < from.top + 8 || (inRow && row !== inRow)) continue;
            across = Math.abs(r.top - from.top) * 0.5;
        } else {
            along = dir === KEY.DOWN ? r.top - from.bottom : from.top - r.bottom;
            // A song grid's columns go up and down within it; other rows are one line.
            if (row && row === inRow && !up(e, 'col')) continue;
            across = Math.max(0, r.left - from.right, from.left - r.right) + Math.abs((r.left + r.right) / 2 - fx) * 0.1;
        }
        if (along < -10) continue;
        const s = Math.max(0, along) + across * 1.2;
        if (s < score) { score = s; best = e; }
    }
    const into = best && !level && up(best, 'row');
    // Into another row: where it was left.
    if (into && into !== inRow && into.last && into.contains(into.last) && into.last.parentNode === into) best = into.last;
    return best;
}
function first(zone) {
    const all = zone.querySelectorAll('.f');
    for (let i = 0; i < all.length; i++) if (visible(all[i])) return all[i];
    return null;
}
function enter(zone) {
    if (!zone || !visible(zone)) return false;
    let e = zone.last && zone.contains(zone.last) && visible(zone.last) ? zone.last : null;
    if (zone === ui.side) e = zone.querySelector('.here') || e;
    if (zone === ui.queue || zone === ui.next) e = zone.querySelector('.current') || e;
    if (zone === ui.lyrics) e = song.nodes[Math.max(0, song.active)];
    if (zone.classList.contains('progress')) e = zone;
    e = e || first(zone);
    if (!e) return false;
    focus(e);
    return true;
}
function pageZone() { return here() ? here().el : ui.top; }

function move(dir) {
    const zone = focused && document.contains(focused) && visible(focused) ? zoneOf(focused) : null;
    if (!zone) return void (enter(ui.app.classList.contains('open') ? ui.bar : pageZone()) || enter(ui.side));
    if (zone === ui.progress) {
        if (dir === KEY.LEFT || dir === KEY.RIGHT) return seekBy(dir === KEY.LEFT ? -10 : 10);
        if (dir === KEY.DOWN) return void enter(ui.bar);
        if (ui.app.classList.contains('open')) return void enter(ui.app.classList.contains('upnext') ? ui.next : ui.lyrics);
        return void ((content && document.contains(content) && enter(content)) || enter(pageZone()) || enter(ui.side));
    }
    if (focused === ui.volume && focused.held && (dir === KEY.LEFT || dir === KEY.RIGHT)) return setVolume(volume + (dir === KEY.LEFT ? -5 : 5));
    const e = nearest(dir, zone);
    if (e) return focus(e);
    if (up(zone, 'over')) return void (zone.beside && (dir === KEY.LEFT || dir === KEY.RIGHT) && (dir === KEY.LEFT) === (zone !== zone.beside.left) && enter(zone === zone.beside.left ? zone.beside.right : zone.beside.left));
    switch (dir) {
        case KEY.UP:
            if (zone === ui.bar) enter(ui.progress);
            else if (zone !== ui.side && zone !== ui.queue && zone !== ui.top && !up(zone, 'np')) focus(ui.search);
            break;
        case KEY.DOWN:
            if (zone === ui.top) { ui.hints.classList.remove('on'); enter(pageZone()); } else if (zone !== ui.bar && player.now()) focus(ui.controls.play);
            break;
        case KEY.LEFT:
            if (zone === ui.queue) enter(pageZone()) || enter(ui.top);
            else if (zone !== ui.side && zone !== ui.bar && !up(zone, 'np')) enter(ui.side);
            break;
        case KEY.RIGHT:
            if (zone === ui.side) enter(pageZone()) || focus(ui.search);
            else if (zone !== ui.bar && zone !== ui.queue && !up(zone, 'np') && ui.app.classList.contains('queueing')) enter(ui.queue);
            break;
    }
}
function button(cls, kids, act) {
    const b = el('div', 'f ' + cls, kids);
    b.act = act;
    b.onclick = function () { focus(b, true); act(); };
    b.oncontextmenu = function (e) { e.preventDefault(); if (b.item) { focus(b, true); menu(b); } };
    return b;
}

// ---------------------------------------------------------------- playing

const audio = document.createElement('audio');
audio.preload = 'auto';

const player = {
    queue: [], index: -1, more: null, radioOf: null, repeat: kept('repeat', 0), shuffled: null, want: false, info: null, mode: '', failures: 0, ticket: 0, loading: false,
    now: function () { return this.queue[this.index] || null; }
};

// `radio`: carry on with songs like it when the queue ends.
function playList(songs, at, more, from) {
    if (!songs.length) return toast('Không có bài nào để phát');
    player.from = from || null;
    player.queue = songs.slice();
    player.shuffled = null;
    player.radioOf = null;
    player.coming = player.hungry = false;
    player.more = more || null;
    player.failures = 0;
    playAt(at || 0);
}
function playSong(s) { // a song on its own starts its radio
    playList([s], 0);
    addRadio();
}
function playRadio(list, title) {
    toast('Đang bắt đầu phát lại…');
    api('radio', { list: list }).then(function (r) { playList(r.songs, 0, { op: 'radio', more: r.more }, title); }).catch(function (e) { toast(e.message); });
}

function playAt(i) {
    if (!player.queue[i]) return;
    player.index = i;
    player.hiccups = 0;
    player.want = true;
    const s = player.now();
    remember(s);
    drawNow();
    load(s, 0, way());
    if (player.queue.length - i < 4) addMore();
}

function addMore() {
    const m = player.more;
    if (m && m.more) {
        player.more = null;
        api(m.op, m.op === 'playlist' ? { id: m.id, more: m.more } : { more: m.more }).then(function (r) {
            append(r.songs);
            player.more = { op: m.op, id: m.id, more: r.more };
        }).catch(function () { player.more = m; });
    } else if (player.index >= player.queue.length - 1 && player.repeat === 0 && kept('similar', true)) addRadio();
}
function addRadio() {
    const s = player.queue[player.queue.length - 1];
    if (!s || player.radioOf === s.id) return;
    player.radioOf = s.id;
    const queue = player.queue;
    player.coming = true;
    api('radio', { id: s.id }).then(function (r) {
        if (player.queue !== queue) return; // something else plays now
        player.coming = false;
        append(r.songs);
        player.more = { op: 'radio', more: r.more };
        fedUp();
    }).catch(function () { if (player.queue === queue) { player.radioOf = null; player.coming = false; fedUp(); } });
}
function fedUp() { // the queue had run out before its radio came
    if (!player.hungry) return;
    player.hungry = false;
    next(true);
}
function append(songs) {
    const had = {};
    player.queue.concat(kept('disliked', [])).forEach(function (s) { had[s.id] = true; });
    songs.forEach(function (s) { if (!had[s.id]) { had[s.id] = true; player.queue.push(s); } });
    drawQueue();
}

// Three ways to play a song's file, the next one when one doesn't work on this TV or
// network: `mse` (fed piece by piece, as YouTube's own page does), `hls`, and `file` (the
// TV's own player on the whole file: Samsung's reads only its first piece, 10 seconds).
const MODES = ['mse', 'hls', 'file'];
function way() { return kept('way', window.MediaSource ? 'mse' : 'hls'); }
let watchdog = 0;
let stuck = 0;

function load(s, at, mode, tried) {
    const ticket = ++player.ticket;
    tried = tried || [];
    unload();
    player.loading = true;
    player.info = null;
    drawState();
    api('stream', { id: s.id }).then(function (info) {
        if (ticket !== player.ticket) return;
        player.info = info;
        if (info.dur && !s.dur) s.dur = info.dur;
        if (info.cut && info.hls) mode = 'hls';
        else if (mode === 'hls' && !info.hls) mode = window.MediaSource && tried.indexOf('mse') < 0 ? 'mse' : 'file';
        player.mode = mode;
        setVolume(volume, true);
        const failed = function (why, net) {
            if (ticket !== player.ticket || ended) return;
            ended = true;
            clearTimeout(watchdog);
            clearInterval(stuck);
            note(s.title + ' (' + mode + '): ' + why);
            const spot = audio.currentTime || at;
            whenOnline(ticket, function (waited) {
                if (waited || net && ++player.hiccups < 4) return load(s, spot, mode, tried);
                another(why, spot);
            });
        };
        let ended = false;
        const another = function (why, spot) {
            const again = MODES.filter(function (m) { return m !== mode && tried.indexOf(m) < 0 && (m !== 'hls' || info.hls) && (m !== 'mse' || window.MediaSource); });
            if (again.length) return load(s, spot, again[0], tried.concat(mode));
            cannotPlay(s, why);
        };
        // The TV takes the first piece of the file for all of it.
        const short = function () { return mode !== 'mse' && isFinite(audio.duration) && audio.duration > 0 && info.dur > 15 && audio.duration < info.dur * 0.9 - 2; };
        player.cutShort = function () {
            if (ticket !== player.ticket || !info.dur || audio.currentTime > info.dur * 0.9 - 2 || info.dur <= 15) return false;
            failed('dừng ở ' + time(audio.currentTime) + ' của ' + time(info.dur));
            return true;
        };
        audio.onerror = function () { failed('lỗi ' + (audio.error ? audio.error.code + ' ' + (audio.error.message || '') : '?'), audio.error && audio.error.code === 2); };
        audio.onplaying = function () {
            clearTimeout(watchdog);
            player.loading = false;
            player.failures = 0;
            if (short()) return failed('TV chỉ đọc được ' + time(audio.duration) + ' của ' + time(info.dur));
            if (!info.cut && way() !== mode) keep('way', mode); // start with what works
            drawState();
        };
        // Pausing or a slow network isn't a failure; not having started at all is.
        clearTimeout(watchdog);
        watchdog = setTimeout(function check() {
            if (ticket !== player.ticket) return;
            if (!player.want) { watchdog = setTimeout(check, 5000); return; }
            if (audio.readyState < 3) failed('không bắt đầu phát sau 15 giây');
        }, 15000);
        // Stuck half-way: the same, from where it stopped.
        clearInterval(stuck);
        let last = -1;
        let still = 0;
        stuck = setInterval(function () {
            if (ticket !== player.ticket) return clearInterval(stuck);
            still = player.want && !audio.paused && audio.currentTime > 0 && audio.currentTime === last ? still + 1 : 0;
            last = audio.currentTime;
            if (still >= 6) { still = 0; failed('đứng ở ' + time(last)); }
        }, 3000);
        if (mode === 'mse') feed(s, info, at, ticket, failed);
        else {
            audio.src = BASE + '/' + (mode === 'hls' ? 'hls' : 'audio') + '?id=' + encodeURIComponent(s.id);
            if (at > 1) audio.addEventListener('loadedmetadata', function go() { audio.removeEventListener('loadedmetadata', go); audio.currentTime = at; });
        }
        if (player.want) start();
    }).catch(function (e) {
        if (ticket !== player.ticket) return;
        if (!e.net) return cannotPlay(s, e.message);
        whenOnline(ticket, function (waited) {
            if (waited || ++player.hiccups < 4) return load(s, at, mode, tried);
            cannotPlay(s, e.message);
        });
    });
}

// A song isn't given up for the network: wait for it, then go on where it was.
function whenOnline(ticket, go) {
    let waited = false;
    player.loading = true;
    drawState();
    (function look() {
        if (ticket !== player.ticket) return;
        const off = function () {
            if (ticket !== player.ticket) return;
            if (!waited) toast('Mất mạng, sẽ phát tiếp khi có lại');
            waited = true;
            setTimeout(look, 3000);
        };
        api('online').then(function (o) { if (!o.online) off(); else if (ticket === player.ticket) go(waited); }, off);
    })();
}

function cannotPlay(s, why) {
    player.loading = false;
    drawState();
    toast('Không phát được "' + s.title + '": ' + why);
    if (++player.failures >= 4) { player.want = false; return drawState(); }
    const ticket = player.ticket;
    setTimeout(function () { if (ticket === player.ticket && player.want) next(true); }, 1500);
}

function start() {
    const p = audio.play();
    if (p && p.catch) p.catch(function (e) { if (e.name === 'NotAllowedError') { player.want = false; drawState(); } });
}
function unload() {
    audio.onerror = audio.onplaying = null;
    clearTimeout(watchdog);
    feeding = null;
    if (audio.src) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
}

// Media Source: the file's head and index say which bytes hold which second.
let feeding = null;
function bytes(id, from, to) {
    return new Promise(function (ok, no) {
        const x = new XMLHttpRequest();
        x.open('GET', BASE + '/audio?id=' + encodeURIComponent(id));
        x.setRequestHeader('Range', 'bytes=' + from + '-' + to);
        x.responseType = 'arraybuffer';
        x.timeout = 40000;
        x.onload = function () { if (x.status === 206) ok(x.response); else { const e = new Error('HTTP ' + x.status); e.net = true; no(e); } };
        x.onerror = x.ontimeout = function () { const e = new Error('không tải được'); e.net = true; no(e); };
        x.send();
    });
}
function index(buf) { // the sidx box: [{at, dur, from, to}]
    const v = new DataView(buf);
    let p = 0;
    while (p + 8 <= buf.byteLength) {
        const size = v.getUint32(p);
        if (v.getUint32(p + 4) === 0x73696478) {
            const wide = v.getUint8(p + 8) > 0;
            const scale = v.getUint32(p + 16);
            let q = p + 20;
            let at = wide ? v.getUint32(q) * 4294967296 + v.getUint32(q + 4) : v.getUint32(q);
            let from = p + size + (wide ? v.getUint32(q + 12) : v.getUint32(q + 4));
            q += wide ? 16 : 8;
            const n = v.getUint16(q + 2);
            q += 4;
            const out = [];
            for (let i = 0; i < n; i++, q += 12) {
                const len = v.getUint32(q) & 0x7fffffff;
                const dur = v.getUint32(q + 4);
                out.push({ at: at / scale, dur: dur / scale, from: from, to: from + len - 1 });
                at += dur;
                from += len;
            }
            return { head: p, parts: out };
        }
        if (size < 8) break;
        p += size;
    }
    throw new Error('tệp không có mục lục');
}
function feed(s, info, at, ticket, failed) {
    const ms = new MediaSource();
    const me = feeding = {};
    const alive = function () { return feeding === me && ticket === player.ticket; };
    audio.src = URL.createObjectURL(ms);
    ms.addEventListener('sourceopen', function () {
        URL.revokeObjectURL(audio.src);
        let sb;
        try { sb = ms.addSourceBuffer(info.mime + '; codecs="' + info.codecs + '"'); } catch (e) { return failed('MSE: ' + e.message); }
        const put = function (data) {
            return new Promise(function (ok, no) {
                sb.onupdateend = ok;
                sb.onerror = function () { no(new Error('dữ liệu bị từ chối')); };
                sb.appendBuffer(data);
            });
        };
        bytes(s.id, 0, Math.min(65535, info.size - 1)).then(function (head) {
            const ix = index(head);
            ms.duration = info.dur || ix.parts.reduce(function (t, p) { return t + p.dur; }, 0);
            const done = {};
            let busy = false;
            const step = function () {
                if (!alive() || busy || ms.readyState === 'closed') return;
                const t = audio.currentTime;
                let i = ix.parts.length - 1;
                while (i > 0 && ix.parts[i].at > t) i--;
                while (i < ix.parts.length && done[i]) i++;
                if (i >= ix.parts.length) { if (ms.readyState === 'open' && !sb.updating) ms.endOfStream(); return; }
                if (ix.parts[i].at > t + 60) return;
                let last = i;
                while (last + 1 < ix.parts.length && !done[last + 1] && ix.parts[last + 1].at < ix.parts[i].at + 20) last++;
                busy = true;
                bytes(s.id, ix.parts[i].from, ix.parts[last].to).then(function (d) { return alive() ? put(d) : null; }).then(function () {
                    for (let k = i; k <= last; k++) done[k] = true;
                    busy = false;
                    step();
                }).catch(function (e) { busy = false; if (alive()) failed('MSE: ' + e.message, e.net); });
            };
            return put(head.slice(0, ix.head)).then(function () {
                if (!alive()) return;
                if (at > 1) audio.currentTime = at;
                step();
                const every = setInterval(function () { if (alive()) step(); else clearInterval(every); }, 1000);
                audio.onseeking = step;
            });
        }).catch(function (e) { if (alive()) failed('MSE: ' + e.message, e.net); });
    });
}

audio.addEventListener('ended', function () {
    if (player.cutShort && player.cutShort()) return;
    if (player.repeat === 2) { audio.currentTime = 0; return start(); }
    next(true);
});
audio.addEventListener('pause', function () { drawState(); });
audio.addEventListener('waiting', function () { if (player.want) { player.loading = true; drawState(); } });
audio.addEventListener('playing', function () { player.loading = false; drawState(); });

function toggle() {
    if (!player.now()) return;
    if (player.want && (!audio.paused || player.loading)) { player.want = false; audio.pause(); }
    else {
        player.want = true;
        if (audio.src) start(); else load(player.now(), 0, way());
    }
    drawState();
}
function pause() { if (player.want) toggle(); }
function resume() { if (!player.want) toggle(); }
function next(auto) {
    if (player.index + 1 < player.queue.length) return playAt(player.index + 1);
    if (player.repeat === 1) return playAt(0);
    if (auto && player.coming) { player.hungry = true; player.loading = true; return drawState(); }
    if (auto) { player.want = false; drawState(); } else toast('Đang là bài cuối');
}
function prev() {
    if (audio.currentTime > 4 || player.index === 0) return seek(0);
    playAt(player.index - 1);
}
function duration() { const s = player.now(); return (isFinite(audio.duration) && audio.duration) || player.info && player.info.dur || s && s.dur || 0; }
let seekTo = null;
let seekTimer = 0;
function seek(t) { audio.currentTime = clamp(t, 0, Math.max(0, duration() - 1)); drawTime(); }
function seekBy(d) { // several presses make one jump
    seekTo = clamp((seekTo === null ? audio.currentTime : seekTo) + d, 0, Math.max(0, duration() - 1));
    drawTime();
    clearTimeout(seekTimer);
    seekTimer = setTimeout(function () { const t = seekTo; seekTo = null; seek(t); }, 450);
}
// On, the songs after this one in another order; off, back in the order they had.
function shuffle() {
    const now = player.now();
    if (!now) return;
    if (player.shuffled) {
        const order = player.shuffled;
        const place = function (s) { const i = order.indexOf(s); return i < 0 ? order.length : i; };
        player.queue = player.queue.slice().sort(function (a, b) { return place(a) - place(b) || player.queue.indexOf(a) - player.queue.indexOf(b); });
        player.index = player.queue.indexOf(now);
        player.shuffled = null;
    } else {
        player.shuffled = player.queue.slice();
        const rest = player.queue.filter(function (s) { return s !== now; });
        for (let i = rest.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = rest[i]; rest[i] = rest[j]; rest[j] = t;
        }
        player.queue = [now].concat(rest);
        player.index = 0;
    }
    drawState();
    drawQueue();
}
function cycleRepeat() {
    player.repeat = (player.repeat + 1) % 3;
    keep('repeat', player.repeat);
    toast(['Tắt lặp lại', 'Lặp lại tất cả', 'Lặp lại bài hát này'][player.repeat]);
    drawState();
}
function enqueue(s, last) {
    if (!player.now()) return playSong(s);
    player.queue.splice(last ? player.queue.length : player.index + 1, 0, s);
    toast(last ? 'Đã thêm vào hàng đợi' : 'Đang phát tiếp theo');
    drawQueue();
}
function dequeue(i) {
    if (i === player.index) return next(true);
    player.queue.splice(i, 1);
    if (i < player.index) player.index--;
    toast('Đã xóa khỏi hàng đợi');
    drawQueue();
}
function clearQueue() {
    player.queue = player.now() ? [player.now()] : [];
    player.index = player.queue.length - 1;
    player.more = player.radioOf = null;
    player.coming = false;
    toast('Đã xóa hàng đợi');
    drawQueue();
    if (player.now()) addMore(); // what follows is similar songs again
}

// The app's own volume, under the TV's.
let volume = kept('volume', 100);
function setVolume(v, quiet) {
    volume = clamp(v, 0, 100);
    const gain = player.info && kept('level', true) ? player.info.gain || 1 : 1;
    audio.volume = clamp(gain * Math.pow(volume / 100, 2), 0, 1);
    if (quiet) return;
    keep('volume', volume);
    drawVolume();
}

// ---------------------------------------------------------------- what's kept of the listener's

function slim(i) { return { kind: i.kind, id: i.id, title: i.title, sub: i.sub, art: i.art, artists: i.artists, album: i.album, dur: i.dur, plays: i.plays, explicit: i.explicit }; }
function same(i) { return function (o) { return o.id !== i.id; }; }
function liked(s) { return kept(mine('liked'), []).some(function (o) { return o.id === s.id; }); }
function like(s) {
    if (!s || s.kind !== 'song') return;
    const had = liked(s);
    const set = function (on) {
        const rest = kept(mine('liked'), []).filter(same(s));
        keep(mine('liked'), on ? [slim(s)].concat(rest).slice(0, 2000) : rest);
        drawState();
        drawMine();
    };
    set(!had);
    toast(had ? 'Đã xóa khỏi Nhạc đã thích' : 'Đã thêm vào Nhạc đã thích');
    if (me) api('like', { id: s.id, on: had ? 0 : 1 }).catch(function (e) { set(had); toast('Chưa lưu được lên tài khoản: ' + e.message); });
}
function disliked(s) { return kept('disliked', []).some(function (o) { return o.id === s.id; }); }
function dislike(s) { // it no longer comes up in what's added by itself
    if (!s) return;
    const had = disliked(s);
    const rest = kept('disliked', []).filter(same(s));
    keep('disliked', had ? rest : [slim(s)].concat(rest).slice(0, 1000));
    toast(had ? 'Đã xóa lượt không thích' : 'Bài hát không thích');
    if (!had && liked(s)) like(s);
    else if (me) api('like', { id: s.id, on: had ? 0 : -1 }).catch(function () { /* still disliked on this TV */ });
    drawState();
    if (!had && s === player.now()) next(true);
}
function isSaved(i) { return kept(mine('saved'), []).some(function (o) { return o.id === i.id; }); }
function save(i) {
    const had = isSaved(i);
    const set = function (on) {
        const rest = kept(mine('saved'), []).filter(same(i));
        keep(mine('saved'), on ? [slim(i)].concat(rest).slice(0, 1000) : rest);
        drawMine();
    };
    set(!had);
    toast(had ? 'Đã xóa khỏi thư viện' : 'Đã lưu vào thư viện');
    if (me) api('save', { kind: i.kind, id: i.id, on: had ? 0 : 1 }).catch(function (e) { set(had); toast('Chưa lưu được lên tài khoản: ' + e.message); });
}
function remember(s) { keep('recent', [slim(s)].concat(kept('recent', []).filter(same(s))).slice(0, 60)); }

// ---------------------------------------------------------------- the Google account

function post(path, v) {
    return new Promise(function (ok, no) {
        const x = new XMLHttpRequest();
        x.open('POST', BASE + path); // as plain text: nothing to ask leave for first
        x.onload = function () { if (x.status === 200) ok(JSON.parse(x.responseText)); else no(new Error('HTTP ' + x.status)); };
        x.onerror = function () { no(new Error('Dịch vụ nền trên TV không trả lời')); };
        x.send(JSON.stringify(v));
    });
}
function restore() { // at start: hand the kept sign-in to the service
    const a = kept('account', null);
    if (!a) return Promise.resolve();
    return post('/account', a).then(function () { me = { key: a.key, name: a.name, photo: a.photo }; }).catch(function (e) { note('đăng nhập: ' + e.message); });
}
function keepAccount() { // its cookies change as they're used
    if (!me) return;
    api('account').then(function (a) {
        if (!a.cookie) return;
        keep('account', a);
        if (a.out && !me.out) toast('Phiên đăng nhập Google đã hết hạn, hãy đăng nhập lại');
        me.out = a.out;
        drawAccount();
    }).catch(function () { /* the next time */ });
}
function sync() { // the account's library, into the lists the pages show
    if (!me) return Promise.resolve();
    const who = me;
    const lists = api('library').then(function (l) {
        if (me !== who) return;
        const old = kept('me.saved', []);
        const part = function (kind, now) { return now || old.filter(function (i) { return i.kind === kind; }); };
        keep('me.saved', part('playlist', l.playlists).concat(part('album', l.albums), part('artist', l.artists)).map(slim));
        drawMine();
    });
    const songs = [];
    const more = function (r) {
        if (me !== who) return null;
        r.songs.forEach(function (s) { songs.push(slim(s)); });
        if (r.more && songs.length < 1000) return api('playlist', { id: 'LM', more: r.more }).then(more);
        keep('me.liked', songs);
        drawMine();
        drawState();
        return null;
    };
    const likes = api('playlist', { id: 'LM' }).then(more);
    return Promise.all([lists, likes].map(function (p) { return p.catch(function (e) { note('thư viện: ' + e.message); }); }));
}
function changed() { // signed in or out: everything is someone else's
    drawAccount();
    drawMine();
    drawState();
    while (trail.length) drop(trail.pop());
    spot = -1;
    go('home', homePage);
}
function signedIn(a) {
    me = { key: a.key, name: a.name, photo: a.photo };
    keep('account', a);
    if (ui.over) closeOver();
    toast('Đã đăng nhập: ' + a.name);
    changed();
    sync().then(function () { if (here() && /^library/.test(here().key)) refresh(); });
}
function signOut() {
    api('signout').catch(function () {});
    me = null;
    ['account', 'me.saved', 'me.liked'].forEach(function (n) { try { localStorage.removeItem('nm.' + n); } catch (e) { /* off */ } });
    if (ui.over) closeOver();
    toast('Đã đăng xuất trên TV này');
    changed();
}
function drawAccount() {
    clear(ui.account);
    if (me) {
        const face = cover(me.photo, 90);
        ui.account.appendChild(face);
        if (!me.photo) face.appendChild(icon('user'));
    } else ui.account.appendChild(icon('user'));
    ui.account.appendChild(document.createTextNode(me ? me.out ? 'Đăng nhập lại' : me.name : 'Đăng nhập'));
}
function accountBox() {
    if (!me || me.out) return signIn();
    const box = el('div', 'dialog', [el('h2', '', me.name), el('p', '', 'Trang chủ, thư viện, bài đã thích trên TV là của tài khoản này.'), el('div', 'row buttons', [
        button('pill', 'Đồng bộ thư viện', function () { closeOver(); toast('Đang đồng bộ…'); sync().then(function () { toast('Đã đồng bộ thư viện'); if (here() && /^library/.test(here().key)) refresh(); }); }),
        button('pill', 'Đăng xuất', signOut), button('pill', 'Đóng', closeOver)
    ])]);
    box.zone = true;
    openOver('dark', box, box);
}
function signIn() {
    let key = '';
    window.crypto.getRandomValues(new Uint8Array(24)).forEach(function (b) { key += ('0' + b.toString(16)).slice(-2); });
    const code = el('div', 'code', '········');
    const at = el('p', '', '');
    const say = el('p', 'say', 'Đang tạo mã…');
    const box = el('div', 'dialog', [
        el('h2', '', 'Đăng nhập Google bằng điện thoại'),
        el('ol', '', [
            el('li', '', 'Điện thoại dùng cùng Wi-Fi với TV, mở app NaviMusic YTM (bản 0.3.2 trở lên).'),
            el('li', '', 'Vào Cài đặt, mục NaviMusic TV, nhập mã này:')
        ]), code,
        el('p', '', 'Đăng nhập trên trang của Google hiện ra. Mật khẩu không gửi sang TV.'), at, say,
        el('div', 'row buttons', [button('pill', 'Đóng', closeOver), button('pill', 'Mã mới', signIn)])
    ]);
    box.zone = true;
    openOver('dark', box, box);
    const over = ui.over;
    const ask = function (op) { return api(op, { k: key }); };
    over.gone = function () { clearInterval(timer); ask('unpair').catch(function () {}); };
    const timer = setInterval(function () {
        ask('paired').then(function (p) {
            if (ui.over !== over) return;
            if (p.state === 'done') { clearInterval(timer); return signedIn(p.account); }
            if (p.state === 'expired' && code.set) { say.textContent = 'Mã đã hết hạn, bấm Mã mới.'; code.textContent = '········'; return; }
            say.textContent = p.note ? p.note : p.state === 'phone' ? 'Điện thoại đã kết nối, chờ bạn đăng nhập trên điện thoại…' : p.state === 'checking' ? 'Đang kiểm tra tài khoản…' : 'Đang chờ điện thoại…';
        }).catch(function () { /* asked again in a moment */ });
    }, 1500);
    ask('pair').then(function (p) {
        if (ui.over !== over) return;
        code.set = true;
        code.textContent = p.code.slice(0, 4) + ' ' + p.code.slice(4);
        at.textContent = p.ips.length ? 'Địa chỉ TV: ' + p.ips.join(', ') : 'TV chưa có mạng';
        say.textContent = 'Đang chờ điện thoại…';
    }).catch(function (e) { say.textContent = e.message; });
}

// ---------------------------------------------------------------- pages

const trail = []; // [{key, build, el, ready}]: where the listener has been, back and forward
let spot = -1;
function here() { return trail[spot] || null; }

function open(i) { // what an item opens
    if (i.kind === 'song') return playSong(i);
    if (i.kind === 'playlist' && /^RD/.test(i.id)) return playRadio(i.id, i.title);
    if (i.kind === 'mood') return go('mood:' + i.id, function (p) { return moodPage(p, i); });
    if (i.kind === 'artist') return go('artist:' + i.id, function (p) { return artistPage(p, i.id); });
    go(i.kind + ':' + i.id, function (p) { return listPage(p, i); });
}

function go(key, build) {
    if (here() && here().key === key) return refresh();
    while (trail.length > spot + 1) drop(trail.pop());
    if (here()) here().el.style.display = 'none';
    // Only the last few stay drawn; the ones before are drawn again on the way back.
    if (trail.length > 7) { const old = trail[trail.length - 8]; if (old.el) drop(old); }
    trail.push({ key: key, build: build, el: null });
    spot = trail.length - 1;
    show();
}
function drop(p) { if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el); p.el = null; }
function refresh() { if (here()) { drop(here()); show(); } }
function step(d) { // back and forward
    if (!trail[spot + d]) return;
    if (here().el) here().el.style.display = 'none';
    spot += d;
    show();
}
function show() {
    const me = here();
    const fresh = !me.el;
    if (fresh) {
        me.el = el('div', 'page');
        me.el.zone = true;
        ui.pages.appendChild(me.el);
    }
    me.el.style.display = '';
    ui.query.value = /^search:/.test(me.key) ? me.key.slice(7) : '';
    const old = ui.side.querySelectorAll('.here');
    for (let i = 0; i < old.length; i++) old[i].classList.remove('here');
    const all = ui.side.querySelectorAll('.f');
    for (let i = 0; i < all.length; i++) if (all[i].key === me.key.replace(/^library:.*/, 'library')) all[i].classList.add('here');
    ui.backward.classList.toggle('off', spot === 0);
    ui.forward.classList.toggle('off', spot === trail.length - 1);
    const page = me.el;
    // Into the page once it's there, unless the listener has gone elsewhere meanwhile.
    const arrive = function () {
        mark();
        if (here() !== me || ui.over || ui.app.classList.contains('open')) return;
        const z = focused && document.contains(focused) && visible(focused) ? zoneOf(focused) : null;
        if (!z || z === ui.top || me.wanted) enter(page);
        me.wanted = false;
    };
    if (!fresh) { me.wanted = true; return arrive(); }
    me.wanted = !focused || zoneOf(focused) !== ui.side || focused.key !== undefined;
    const draw = function () {
        clear(page).appendChild(bones(3));
        me.build(page).then(function () {
            const l = page.querySelector('.bones');
            if (l) page.removeChild(l);
            arrive();
        }).catch(function (e) {
            clear(page).appendChild(el('div', 'empty', [el('b', '', 'Không thể tải trang này'), el('p', '', e.message), button('pill', 'Thử lại', draw)]));
            arrive();
        });
    };
    draw();
}
function bones(n) {
    const b = el('div', 'bones');
    for (let i = 0; i < n; i++) { const r = el('div'); for (let k = 0; k < 7; k++) r.appendChild(el('u')); b.appendChild(r); }
    return b;
}
let exitAt = 0;
function back() {
    if (ui.over) return closeOver();
    if (ui.app.classList.contains('open')) {
        if (zoneOf(focused) === ui.lyrics || zoneOf(focused) === ui.next) return focus(ui.controls.play);
        return closeNow();
    }
    if (ui.app.classList.contains('queueing')) return toggleQueue();
    if (spot > 0) return step(-1);
    if (focused && zoneOf(focused) !== ui.side) return void enter(ui.side);
    if (Date.now() - exitAt < 3000) { if (TV) tizen.application.getCurrentApplication().exit(); return; }
    exitAt = Date.now();
    toast('Nhấn Quay lại lần nữa để thoát');
}

const KINDS = { album: 'Album', playlist: 'Danh sách phát', artist: 'Nghệ sĩ' };
function badge(i) { return i.explicit ? el('i', 'e', 'E') : null; }
function dots() { return el('i', 'ic dots', String.fromCharCode(ICONS.dots)); }
function byline(s) { return [s.sub, s.plays].filter(Boolean).join(' • '); }

function card(i, act) {
    const c = button('card' + (i.kind === 'artist' ? ' round' : ''), [
        cover(i.art, 360, [el('div', 'go', triangle(22))]), el('b', '', i.title),
        el('div', 'sub', [el('span', 'cut', i.sub || KINDS[i.kind] || ''), badge(i), dots()])
    ], act || function () { open(i); });
    c.item = i;
    return c;
}
// A song's row (widgets.rs, track_row). o: n = its number in place of the cover, album and
// plays = a column of their own.
function track(s, act, o) {
    o = o || {};
    const veil = el('div', 'veil', [triangle(16), equalizer()]);
    const t = button('track', [
        o.n ? el('em', '', [String(o.n), veil]) : cover(s.art, 120, [veil]),
        el('div', 'names', [el('div', 'title', [el('b', 'cut', s.title), badge(s)]), el('span', 'cut', o.plays ? s.sub : byline(s))]),
        o.album ? el('div', 'in album cut', s.album ? s.album.name : '') : null, o.plays ? el('div', 'in plays cut', s.plays || '') : null,
        s.dur ? el('time', '', time(s.dur)) : o.n || o.album || o.plays ? el('time') : null, dots()
    ], act);
    t.item = s;
    return t;
}
function mark() { // the song that plays, wherever it's listed
    const now = player.now();
    const all = ui.app.querySelectorAll('.track');
    for (let i = 0; i < all.length; i++) {
        const t = all[i];
        t.classList.toggle('current', !!now && (t.at === undefined ? t.item.id === now.id : t.at === player.index));
    }
}

function shelfHead(title, strap, row, extra) {
    const kids = [el('h2', '', title)].concat(extra || []).concat([el('div', 'sp')]);
    if (row) {
        const l = icon('left');
        const r = icon('right');
        const look = function () { l.classList.toggle('off', row.scrollLeft < 2); r.classList.toggle('off', row.scrollLeft + row.clientWidth > row.scrollWidth - 2); };
        row.addEventListener('scroll', look);
        setTimeout(look, 0);
        kids.push(el('div', 'arrows', [l, r]));
    }
    return el('div', '', [strap ? el('div', 'strap', strap) : null, el('div', 'shelfhead', kids)]);
}
function cardShelf(title, items, strap) {
    const row = el('div', 'row', items.map(function (i) { return card(i); }));
    return el('section', '', [shelfHead(title, strap, row), row]);
}
function songGrid(title, songs, strap) { // columns of four, going sideways
    const row = el('div', 'row songs');
    const only = songs.filter(function (s) { return s.kind === 'song'; });
    for (let c = 0; c < songs.length; c += 4) {
        row.appendChild(el('div', 'col', songs.slice(c, c + 4).map(function (s) {
            return track(s, s.kind === 'song' ? function () { playSong(s); } : function () { open(s); });
        })));
    }
    const all = only.length ? button('pill', [triangle(15), 'Phát tất cả'], function () { playList(only, 0, null, title); }) : null;
    return el('section', '', [shelfHead(title, strap, row, all), row]);
}
function addShelves(page, list) {
    list.forEach(function (s) { page.appendChild(s.rows ? songGrid(s.title, s.items, s.strap) : cardShelf(s.title, s.items, s.strap)); });
    mark();
}
function endless(page, fetchMore) { // more as the end comes near
    let busy = false;
    const more = function () {
        if (busy || page.scrollTop + page.clientHeight * 2 < page.scrollHeight) return;
        const job = fetchMore();
        if (!job) return;
        busy = true;
        job.then(function () { busy = false; more(); }).catch(function () { busy = false; });
    };
    page.addEventListener('scroll', more);
    more();
}
function pageTitle(page, t) { page.appendChild(el('h1', '', t)); }

function homePage(page) {
    const chips = el('div', 'row chips');
    const body = el('div');
    let token = '';
    let chosen = null;
    let ticket = 0;
    page.appendChild(chips);
    page.appendChild(body);
    const load = function (params) {
        const mine = ++ticket;
        token = '';
        clear(body);
        if (chips.firstChild) body.appendChild(bones(3));
        return api('home', { params: params }).then(function (h) {
            if (mine !== ticket) return;
            clear(body);
            if (!chips.firstChild) h.chips.forEach(function (c) {
                const b = button('chip', c.title, function () {
                    const on = chosen !== b;
                    if (chosen) chosen.classList.remove('here');
                    chosen = on ? b : null;
                    b.classList.toggle('here', on);
                    load(on ? c.params : null).catch(function (e) { clear(body).appendChild(el('div', 'empty', e.message)); });
                });
                chips.appendChild(b);
            });
            const recent = params || me ? [] : kept('recent', []); // the account's Home has its own
            if (recent.length > 3) body.appendChild(cardShelf('Nghe lại', recent.slice(0, 20)));
            addShelves(body, h.shelves);
            token = h.more;
        });
    };
    return load(null).then(function () {
        endless(page, function () {
            if (!token) return null;
            const mine = ticket;
            const t = token;
            token = '';
            return api('home', { more: t }).then(function (h) { if (mine !== ticket) return; addShelves(body, h.shelves); token = h.more; });
        });
    });
}

function explorePage(page) {
    return api('explore').then(function (x) {
        pageTitle(page, 'Khám phá');
        addShelves(page, x.shelves);
        x.moods.forEach(function (g) {
            page.appendChild(el('section', '', [shelfHead(g.title), el('div', 'wrap moods', g.moods.map(function (m) {
                const b = button('mood cut', m.title, function () { open(m); });
                b.style.borderLeftColor = m.color;
                return b;
            }))]));
        });
    });
}
function moodPage(page, m) {
    return api('mood', { id: m.id }).then(function (x) { pageTitle(page, x.title || m.title); addShelves(page, x.shelves); });
}

function saveButton(i) {
    const b = button('pill', '', function () { save(i); label(); });
    const label = function () { b.textContent = isSaved(i) ? 'Xóa khỏi thư viện' : 'Lưu vào thư viện'; };
    label();
    return b;
}
function shuffled(songs, more, from) {
    if (!songs.length) return;
    playList(songs, Math.floor(Math.random() * songs.length), more, from);
    shuffle();
}

function artistPage(page, id) {
    return api('artist', { id: id }).then(function (a) {
        const songs = a.songs;
        const hero = el('div', 'hero', [cover(wide(a.art), 0), el('div', 'wash'), el('h1', 'cut', a.title), el('p', '', a.sub || '')]);
        page.appendChild(hero);
        page.appendChild(el('div', 'row buttons', [
            songs.length ? button('pill primary', [triangle(17), 'Phát'], function () { playList(songs, 0, null, a.title); }) : null,
            songs.length ? button('pill', [icon('shuffle'), 'Phát ngẫu nhiên'], function () { shuffled(songs, null, a.title); }) : null,
            a.mix ? button('pill', [icon('radio'), 'Đài phát'], function () { playRadio(a.mix, a.title); }) : null,
            saveButton(a)
        ]));
        page.lastChild.style.marginTop = '1.1rem';
        if (songs.length) {
            const plays = songs.some(function (s) { return s.plays; });
            const all = a.allSongs ? button('pill', 'Hiển thị tất cả', function () { open({ kind: 'playlist', id: a.allSongs, title: a.title }); }) : null;
            const head = el('div', 'shelfhead', [el('h2', '', 'Những bài hát hàng đầu'), el('div', 'sp'), all]);
            page.appendChild(el('section', '', [head].concat(songs.slice(0, 5).map(function (s, n) {
                return track(s, function () { playList(songs, n, null, a.title); }, { plays: plays });
            }))));
        }
        addShelves(page, a.shelves);
        if (a.about) page.appendChild(el('section', '', [shelfHead('Giới thiệu'), el('p', 'words', a.about)]));
    });
}

function listPage(page, i) {
    return api(i.kind, { id: i.id }).then(function (c) {
        const songs = c.songs;
        const album = c.kind === 'album';
        const more = function () { return { op: 'playlist', id: c.id, more: c.more }; };
        page.appendChild(el('div', 'head2', [cover(c.art, 480), el('div', 'about', [
            el('div', 'kind', c.type || KINDS[c.kind]), el('h1', 'cut', c.title), c.by ? el('div', 'by cut', c.by) : null, c.info ? el('div', 'info', c.info) : null,
            c.about ? el('div', 'text', c.about) : null,
            el('div', 'row buttons', [
                button('pill primary', [triangle(17), 'Phát'], function () { playList(songs, 0, more(), c.title); }),
                button('pill', [icon('shuffle'), 'Phát ngẫu nhiên'], function () { shuffled(songs, more(), c.title); }),
                c.mix ? button('pill', [icon('radio'), 'Đài phát'], function () { playRadio(c.mix, c.title); }) : null,
                saveButton(c)
            ])
        ])]));
        const plays = album && songs.some(function (s) { return s.plays; });
        const albums = !album && songs.some(function (s) { return s.album; });
        let n = 0;
        const add = function (some) {
            const part = document.createDocumentFragment();
            some.forEach(function (s) {
                const at = n++;
                part.appendChild(track(s, function () { playList(songs, at, more(), c.title); }, { n: album ? at + 1 : 0, plays: plays, album: albums }));
            });
            page.appendChild(part);
            mark();
        };
        add(songs);
        if (!songs.length) page.appendChild(el('div', 'empty', 'Chưa có gì ở đây'));
        endless(page, function () {
            return c.more ? api('playlist', { id: c.id, more: c.more }).then(function (m) {
                add(m.songs);
                m.songs.forEach(function (s) { songs.push(s); });
                c.more = m.more;
            }) : null;
        });
    });
}

// ---- search: its box is in the top bar

function runSearch() {
    const q = ui.query.value.trim();
    ui.query.blur();
    ui.hints.classList.remove('on');
    if (!q) return;
    // A link opens what it's to, as in ytm-rs.
    const list = /[?&]list=([\w-]+)/.exec(q) || /^((?:PL|OL|RD|VL)[\w-]{10,})$/.exec(q);
    const video = /(?:[?&]v=|youtu\.be\/)([\w-]{11})/.exec(q);
    if (list) return open({ kind: 'playlist', id: list[1].replace(/^VL/, ''), title: 'danh sách' });
    if (video) return api('radio', { id: video[1] }).then(function (r) { playList(r.songs, 0, { op: 'radio', more: r.more }); }).catch(function (e) { toast(e.message); });
    keep('searches', [q].concat(kept('searches', []).filter(function (o) { return o !== q; })).slice(0, 10));
    focus(ui.search, true);
    go('search:' + q, function (p) { return searchPage(p, q); });
}
function suggest(list, old) {
    clear(ui.hints);
    list.slice(0, 8).forEach(function (t) {
        ui.hints.appendChild(button('row1', [icon(old ? 'history' : 'search'), t], function () { ui.query.value = t; runSearch(); }));
    });
    ui.hints.classList.toggle('on', !!list.length);
}
let typing = 0;
function typed() {
    clearTimeout(typing);
    typing = setTimeout(function () {
        const q = ui.query.value.trim();
        if (!q) return suggest(kept('searches', []), true);
        api('suggest', { q: q }).then(function (l) { if (ui.query.value.trim() === q && ui.query === document.activeElement) suggest(l); }).catch(function () {});
    }, 250);
}

function searchPage(page, q) {
    return api('search', { q: q }).then(function (r) {
        const top = r.top || r.songs[0];
        const songs = r.songs;
        if (!top && !r.artists.length && !r.albums.length && !r.playlists.length) return pageTitle(page, 'Không có kết quả');
        if (top) {
            const best = button('best' + (top.kind === 'artist' ? ' round' : ''), [
                cover(top.art, 240), el('b', 'cut', top.title), el('span', 'cut', top.kind === 'song' ? 'Bài hát • ' + top.sub : top.sub), el('div', 'disc', triangle(24))
            ], function () { open(top); });
            best.querySelector('.disc').style.color = '#0c0a0e';
            best.item = top;
            const plays = songs.slice(0, 4).some(function (s) { return s.plays; });
            page.appendChild(el('div', 'results', [
                el('div', '', [el('div', 'shelfhead', el('h2', '', 'Kết quả hàng đầu')), best]),
                songs.length ? el('div', '', [el('div', 'shelfhead', [el('h2', '', 'Bài hát'), button('pill primary', [triangle(17), 'Phát'], function () { playList(songs, 0, null, q); })])]
                    .concat(songs.slice(0, 4).map(function (s) { return track(s, function () { playSong(s); }, { plays: plays }); }))) : null
            ]));
        }
        if (r.artists.length) page.appendChild(cardShelf('Nghệ sĩ', r.artists));
        if (r.albums.length) page.appendChild(cardShelf('Album', r.albums));
        if (songs.length > 4) {
            const plays = songs.some(function (s) { return s.plays; });
            const albums = songs.some(function (s) { return s.album; });
            page.appendChild(el('section', '', [shelfHead('Thêm bài hát')].concat(songs.slice(4).map(function (s) { return track(s, function () { playSong(s); }, { album: albums, plays: plays }); }))));
        }
        if (r.playlists.length) page.appendChild(cardShelf('Danh sách phát', r.playlists));
    });
}

// ---- library: what's kept on this TV

const TABS = [['playlists', 'Danh sách phát'], ['liked', 'Bài hát đã thích'], ['albums', 'Album'], ['artists', 'Nghệ sĩ'], ['history', 'Nhật ký']];
function library(tab) { go('library:' + tab, function (p) { return libraryPage(p, tab); }); }
function libraryPage(page, tab) {
    pageTitle(page, 'Thư viện');
    const chips = el('div', 'row chips', TABS.map(function (t) {
        const b = button('chip' + (t[0] === tab ? ' here' : ''), t[1], function () { library(t[0]); });
        if (t[0] === tab) setTimeout(function () { chips.last = b; }, 0);
        return b;
    }));
    chips.style.marginTop = '.5rem';
    page.appendChild(chips);
    const songs = tab === 'liked' ? kept(mine('liked'), []) : tab === 'history' ? kept('recent', []) : null;
    const cards = songs ? [] : kept(mine('saved'), []).filter(function (i) { return i.kind + 's' === tab; });
    if (songs && songs.length) {
        const box = el('section');
        box.style.marginTop = '1.2rem';
        if (tab === 'liked') {
            box.appendChild(el('div', 'row buttons', [
                button('pill primary', [triangle(17), 'Phát'], function () { playList(songs, 0, null, 'Bài hát đã thích'); }),
                button('pill', [icon('shuffle'), 'Phát ngẫu nhiên'], function () { shuffled(songs, null, 'Bài hát đã thích'); })
            ]));
            box.lastChild.style.marginBottom = '.6rem';
        }
        songs.forEach(function (s, n) { box.appendChild(track(s, function () { playList(songs, n, null, tab === 'liked' ? 'Bài hát đã thích' : 'Nhật ký'); }, { album: true })); });
        page.appendChild(box);
    } else if (cards.length) {
        const grid = el('div', 'wrap', cards.map(function (i) { return card(i); }));
        grid.style.marginTop = '1.9rem';
        page.appendChild(grid);
    } else {
        page.appendChild(el('div', 'empty', [el('b', '', 'Chưa có gì ở đây'), el('p', '', me ? 'Giữ nút OK trên một bài, album hoặc danh sách để thích hoặc lưu vào thư viện.' : 'Đăng nhập để thấy thư viện của bạn, hoặc giữ nút OK trên một bài, album, danh sách để lưu trên TV này.')]));
    }
    return Promise.resolve();
}
function drawMine() { // the sidebar's playlists
    const items = kept(mine('saved'), []).filter(function (i) { return i.kind !== 'artist'; });
    const had = focused && ui.mine.contains(focused);
    clear(ui.mine);
    const add = function (art, title, sub, key, act, item) {
        const b = button('pl', [art, el('div', '', [el('b', 'cut', title), el('span', 'cut', sub)])], act);
        b.key = key;
        b.item = item;
        if (here() && here().key === key) b.classList.add('here');
        ui.mine.appendChild(b);
    };
    const heart = cover('', 0, [shape(HEART, 18, '0 0 24 24', true)]);
    heart.style.display = 'flex';
    heart.style.alignItems = heart.style.justifyContent = 'center';
    const n = kept(mine('liked'), []).length;
    add(heart, 'Bài hát đã thích', n + ' bài hát', 'liked', function () { library('liked'); });
    items.slice(0, 30).forEach(function (i) { add(cover(i.art, 90), i.title, i.sub || KINDS[i.kind], i.kind + ':' + i.id, function () { open(i); }, i); });
    if (had) enter(ui.side);
}

// ---------------------------------------------------------------- what's over it all: ⋮ menus, settings

function openOver(cls, inner, start) {
    if (ui.over) closeOver();
    ui.over = el('div', 'over ' + cls, inner);
    ui.under = focused;
    ui.app.appendChild(ui.over);
    enter(start);
}
function closeOver() {
    if (!ui.over) return;
    if (ui.over.gone) ui.over.gone();
    ui.app.removeChild(ui.over);
    ui.over = null;
    if (ui.under && document.contains(ui.under) && visible(ui.under)) focus(ui.under, true);
    else if (!enter(pageZone())) enter(ui.side);
}
function menu(of) {
    const i = of.item;
    const box = el('div', 'menu');
    box.zone = true;
    const add = function (ic, label, act) {
        if (act) box.appendChild(button('', [typeof ic === 'string' ? icon(ic) : ic, label], function () { closeOver(); act(); }));
    };
    const artist = (i.artists || []).filter(function (a) { return a.id; })[0];
    if (i.kind === 'song') {
        add('next', 'Phát tiếp', function () { enqueue(i); });
        add('queue', 'Thêm vào hàng đợi', function () { enqueue(i, true); });
        add('radio', 'Bắt đầu đài', function () { playSong(i); });
        add('heart', liked(i) ? 'Bỏ thích' : 'Thích', function () { like(i); });
        add('dislike', disliked(i) ? 'Xóa lượt không thích' : 'Không thích', function () { dislike(i); });
        if (of.at !== undefined) add('minus', 'Xóa khỏi hàng đợi', function () { dequeue(of.at); });
    } else {
        const all = function (then) {
            if (i.kind === 'playlist' && /^RD/.test(i.id)) return playRadio(i.id, i.title);
            api(i.kind, { id: i.id }).then(function (c) { then(c.songs, i.kind === 'playlist' ? { op: 'playlist', id: c.id, more: c.more } : null); }).catch(function (e) { toast(e.message); });
        };
        add('play', 'Phát', function () { all(function (s, more) { playList(s, 0, more, i.title); }); });
        add('shuffle', 'Phát ngẫu nhiên', function () { all(function (s, more) { shuffled(s, more, i.title); }); });
        add(isSaved(i) ? 'minus' : 'add', isSaved(i) ? 'Xóa khỏi thư viện' : 'Lưu vào thư viện', function () { save(i); if (here() && /^library/.test(here().key)) refresh(); });
    }
    if (artist) add('user', 'Đi tới nghệ sĩ', function () { closeNow(true); open({ kind: 'artist', id: artist.id }); });
    if (i.album && i.album.id) add('disc', 'Đi tới album', function () { closeNow(true); open({ kind: 'album', id: i.album.id }); });
    const at = of.getBoundingClientRect();
    openOver('', box, box);
    // Beside what it's for, inside the screen.
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const x = at.width > rem(40) ? at.right - w - rem(2) : at.left + Math.min(at.width, rem(14));
    const y = at.bottom - rem(1) + h > window.innerHeight ? at.top + rem(1) - h : at.bottom - rem(1);
    box.style.left = clamp(x, rem(1), window.innerWidth - w - rem(1)) + 'px';
    box.style.top = clamp(y, rem(1), window.innerHeight - h - rem(1)) + 'px';
}

const SETTINGS = [['Nghe nhạc', [['play', 'Phát nhạc', setPlayback], ['sparkles', 'Nội dung', setContent]]], ['Giao diện', [['disc', 'Giao diện', setLook], ['mic', 'Lời bài hát', setLyrics]]], ['Ứng dụng', [['user', 'Tài khoản', setAccount], ['music', 'Giới thiệu', setAbout]]]];
function settings() {
    const nav = el('div', 'tabs');
    const crumb = el('b');
    const body = el('div', 'page');
    nav.zone = body.zone = true;
    nav.beside = body.beside = { left: nav, right: body };
    let start = null;
    SETTINGS.forEach(function (g) {
        nav.appendChild(el('p', '', g[0]));
        g[1].forEach(function (t) {
            const pick = function () {
                const old = nav.querySelector('.here');
                if (old) old.classList.remove('here');
                b.classList.add('here');
                crumb.textContent = t[1];
                clear(body).scrollTop = 0;
                body.last = null;
                t[2](body);
            };
            const b = button('', [icon(t[0]), t[1]], function () { pick(); enter(body); });
            b.pick = pick;
            nav.appendChild(b);
            if (!start) start = b;
        });
    });
    start.pick();
    openOver('dark', el('div', 'sheet', [nav, el('div', 'crumbs', ['Cài đặt', icon('right'), crumb]), body]), nav);
}
function section(body, title, rows) {
    if (title) body.appendChild(el('h2', '', title));
    body.appendChild(el('div', 'box', rows));
}
function setRow(title, desc, control, act) { return button('set', [el('div', '', [el('b', '', title), desc ? el('span', '', desc) : null]), control], act); }
function toggleRow(title, desc, name, or, then) {
    const s = el('s', kept(name, or) ? 'on' : '');
    return setRow(title, desc, s, function () { const on = !kept(name, or); keep(name, on); s.classList.toggle('on', on); if (then) then(on); });
}
const HOW = { file: 'Trình phát của TV', mse: 'Từng đoạn (MSE)', hls: 'HLS' };
function setPlayback(body) {
    const how = el('em', '', HOW[way()]);
    section(body, '', [
        toggleRow('Tự động phát các bài hát tương tự', 'Khi hết hàng đợi, phát tiếp các bài giống bài cuối.', 'similar', true),
        toggleRow('Cân bằng âm lượng', 'Giảm các bài to để mọi bài nghe đều nhau.', 'level', true, function () { setVolume(volume, true); }),
        setRow('Cách phát', 'Tự đổi khi một cách không chạy trên TV này.', how, function () {
            const m = MODES[(MODES.indexOf(way()) + 1) % MODES.length];
            keep('way', m);
            how.textContent = HOW[m];
        })
    ]);
}
function setContent(body) {
    section(body, '', [
        setRow('Xóa nhật ký nghe', 'Danh sách Nghe lại và Nhật ký trên TV này.', el('em', '', 'Xóa'), function () { keep('recent', []); toast('Đã xóa'); }),
        setRow('Xóa các tìm kiếm gần đây', '', el('em', '', 'Xóa'), function () { keep('searches', []); toast('Đã xóa'); }),
        setRow('Bỏ hết lượt không thích', 'Các bài đó lại có thể được tự động phát.', el('em', '', 'Xóa'), function () { keep('disliked', []); drawState(); toast('Đã xóa'); })
    ]);
}
function setLook(body) {
    section(body, '', [
        toggleRow('Nền hoạt hình', 'Hình ảnh album trôi chậm phía sau mọi thứ. Tắt nếu TV bị chậm.', 'moving', true),
        toggleRow('Làm tối bìa sáng', 'Làm tối nền khi ảnh bìa sáng, để chữ luôn dễ đọc.', 'readable', true, function () { backdrop.dirty = true; }),
        toggleRow('Thu gọn thanh bên', '', 'narrow', false, function (on) { ui.app.classList.toggle('narrow', on); })
    ]);
}
function setLyrics(body) {
    const at = el('em');
    const label = function () { const v = kept('late', 0); at.textContent = (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) / 10).toFixed(1).replace('.', ',') + ' s'; };
    label();
    const by = function (d) { return function () { keep('late', clamp(kept('late', 0) + d, -30, 30)); label(); }; };
    section(body, 'Đồng bộ lời bài hát', [
        setRow('Lời bài hát sau (+0,1 s)', 'Khi lời chạy trước giọng hát.', at, by(1)), setRow('Lời bài hát trước đó (−0,1 s)', 'Khi lời chạy sau giọng hát.', null, by(-1))
    ]);
}
function setAccount(body) {
    section(body, '', [setRow(me ? me.name : 'Đăng nhập Google', me ? me.out ? 'Phiên đã hết hạn' : 'Đã đăng nhập trên TV này' : 'Lấy thư viện, bài đã thích và gợi ý của bạn', el('em', '', me && !me.out ? 'Quản lý' : 'Đăng nhập'), accountBox)]);
}
function setAbout(body) {
    const x = new XMLHttpRequest();
    x.open('GET', BASE + '/ping');
    x.onload = x.onerror = function () {
        let v = {};
        try { v = JSON.parse(x.responseText); } catch (e) { /* shown as unknown */ }
        let model = 'không phải TV';
        if (TV) try { model = tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version') + ' / ' + tizen.systeminfo.getCapability('http://tizen.org/system/model_name'); } catch (e) { model = e.message; }
        section(body, '', [
            setRow('NaviMusic TV ' + v.version, v.source === 'GitHub' ? 'Tự cập nhật từ bản cài ' + v.installed : 'Bản đã cài. ' + (v.note || ''), null, function () {}),
            setRow('ytm-rs', 'Giao diện và lõi viết theo ytm-rs của grapedjuice, GPL-3.0', null, function () {}),
            setRow('Nền Kawarp', 'MIT © Better Lyrics', null, function () {}),
            setRow('Lời bài hát', 'Unison (betterlyrics.org), LRCLIB', null, function () {}),
            setRow('Phông chữ', 'Inter (SIL OFL 1.1) • Lucide (ISC)', null, function () {})
        ]);
        const lines = ['Tizen ' + model + ', Node ' + v.node, navigator.userAgent, 'Đang phát bằng: ' + (HOW[player.mode] || 'chưa phát') + ', nền ' + backdrop.kind]
            .concat(errors.length ? errors.slice().reverse() : ['Chưa có lỗi nào']);
        body.appendChild(el('h2', '', 'Chẩn đoán (chụp phần này khi báo lỗi)'));
        body.appendChild(el('div', 'box diag', lines.map(function (l) { return el('p', '', l); })));
        body.appendChild(button('pill', 'Lên đầu', function () { body.last = null; enter(body); }));
        body.lastChild.style.marginTop = '1.6rem';
    };
    x.send();
}

// ---------------------------------------------------------------- the player bar, now playing, the queue

function openNow(upnext) {
    if (!player.now()) return;
    ui.app.classList.toggle('upnext', !!upnext);
    if (!ui.app.classList.contains('open')) ui.app.classList.add('open');
    drawState();
    drawQueue();
    backdrop.dirty = true;
    song.active = -2;
    if (zoneOf(focused) !== ui.bar) focus(ui.controls.play, true);
}
function closeNow(quiet) {
    if (!ui.app.classList.contains('open')) return;
    ui.app.classList.remove('open');
    backdrop.dirty = true;
    drawState();
    if (!quiet && !up(focused, 'bar')) focus(ui.controls.up);
}
function toggleQueue() { // a drawer over the pages, a panel in now playing
    if (ui.app.classList.contains('open')) {
        openNow(!ui.app.classList.contains('upnext'));
        if (ui.app.classList.contains('upnext')) enter(ui.next);
        return;
    }
    const on = ui.app.classList.toggle('queueing');
    drawQueue();
    drawState();
    if (on) enter(ui.queue); else if (!focused || !visible(focused)) focus(ui.controls.queue);
}
function showLyrics() {
    if (ui.app.classList.contains('open') && !ui.app.classList.contains('upnext')) return closeNow();
    openNow(false);
}

function fill(e, kids) { clear(e); kids.forEach(function (k) { if (k) e.appendChild(k); }); }
function drawNow() {
    const s = player.now();
    if (!s) return;
    ui.app.classList.add('playing');
    const name = function () { return el('b', 'cut', [s.title, badge(s)]); };
    fill(ui.song, [cover(s.art, 180), el('div', '', [name(), el('span', 'cut', s.sub + (s.album ? ' • ' + s.album.name : ''))])]);
    fill(ui.sleeve, [cover(s.art, 720), name(), el('span', 'cut', s.sub)]);
    ui.controls.more.item = s;
    drawState();
    drawQueue();
    drawTime();
    mark();
    backdrop.show(s.art);
    findLyrics(s);
    if (!focused || !visible(focused)) focus(ui.controls.play);
}
function setIcon(b, name, on) {
    if (b.icon !== name) {
        clear(b).appendChild(name === 'pause' ? bars(20) : name === 'play' ? triangle(20) : name === 'liked' ? shape(HEART, 19, '0 0 24 24', true) : name === 'heart' ? shape(HEART, 19, '0 0 24 24') : icon(name));
        b.icon = name;
    }
    b.classList.toggle('on', !!on);
}
function drawState() {
    const s = player.now();
    const c = ui.controls;
    const np = ui.app.classList.contains('open');
    const upnext = ui.app.classList.contains('upnext');
    setIcon(c.play, player.want ? 'pause' : 'play');
    c.play.classList.toggle('busy', player.loading && player.want);
    setIcon(c.shuffle, 'shuffle', player.shuffled);
    setIcon(c.repeat, player.repeat === 2 ? 'repeat1' : 'repeat', player.repeat > 0);
    setIcon(c.like, s && liked(s) ? 'liked' : 'heart');
    c.like.classList.toggle('fill', !!s && liked(s));
    setIcon(c.dislike, 'dislike', s && disliked(s));
    setIcon(c.mic, 'mic', np && !upnext);
    setIcon(c.queue, 'queue', np ? upnext : ui.app.classList.contains('queueing'));
    setIcon(c.up, np ? 'down' : 'up', np);
    ui.app.classList.toggle('sounding', player.want && !player.loading);
    screenOn(player.want);
}
function drawVolume() {
    ui.volume.firstChild.textContent = String.fromCharCode(ICONS[volume === 0 ? 'mute' : volume < 50 ? 'quiet' : 'loud']);
    ui.volume.lastChild.firstChild.style.width = volume + '%';
}
function drawTime() {
    const d = duration();
    const t = seekTo === null ? audio.currentTime : seekTo;
    ui.fill.style.width = (d ? clamp(t / d * 100, 0, 100) : 0) + '%';
    ui.clock.textContent = time(t) + ' / ' + time(d);
}
function drawQueue() {
    const pane = ui.app.classList.contains('open') ? ui.app.classList.contains('upnext') ? ui.next : null : ui.app.classList.contains('queueing') ? ui.queue : null;
    if (!pane) return;
    const list = pane.querySelector('.page');
    const had = focused && list.contains(focused) ? focused.item : null;
    clear(list);
    if (player.from) list.appendChild(el('div', 'from cut', 'Đang phát từ ' + player.from));
    if (!player.queue.length) list.appendChild(el('div', 'empty', 'Chưa có gì được xếp hàng'));
    let again = null;
    // Only the part around the song: a long queue is slow to draw.
    const from = Math.max(0, player.index - 10);
    player.queue.slice(from, from + 90).forEach(function (s, k) {
        const t = track(s, function () { playAt(from + k); });
        t.at = from + k;
        list.appendChild(t);
        if (had && had === s) again = t;
    });
    mark();
    if (had) focus(again || list.querySelector('.current') || first(pane));
    else if (list.querySelector('.current')) list.scrollTop = Math.max(0, list.querySelector('.current').offsetTop - rem(6));
}
function queuePane(cls) {
    const pane = el('div', cls, [
        el('div', 'panelhead', [el('b', '', 'Tiếp theo'), button('tool', icon('trash'), clearQueue), button('tool', icon('x'), toggleQueue)]), el('div', 'page')
    ]);
    pane.zone = true;
    return pane;
}

let saver = null;
function screenOn(on) { // no screen saver while music plays
    if (!TV || saver === on || typeof webapis === 'undefined') return;
    saver = on;
    try {
        const S = webapis.appcommon.AppCommonScreenSaverState;
        webapis.appcommon.setScreenSaver(on ? S.SCREEN_SAVER_OFF : S.SCREEN_SAVER_ON);
    } catch (e) { note('màn hình chờ: ' + e.message); }
}

// ---------------------------------------------------------------- lyrics

const song = { id: null, lines: [], nodes: [], active: -1, synced: false, worded: false };

function clock(t) { // "1:02.345", "62.3s"
    if (!t) return NaN;
    return t.replace(/s$/, '').split(':').reduce(function (all, n) { return all * 60 + Number(n); }, 0);
}
function parseLrc(src) {
    const out = [];
    src.split('\n').forEach(function (l) {
        const stamps = l.match(/\[\d+:\d+(?:[.:]\d+)?\]/g);
        if (!stamps) return;
        const rest = l.replace(/\[[^\]]*\]/g, '').trim();
        const words = [];
        const re = /<(\d+:\d+(?:\.\d+)?)>([^<]*)/g;
        let m;
        while ((m = re.exec(rest))) if (m[2]) words.push({ t: clock(m[1]), text: m[2] });
        words.forEach(function (w, i) { w.end = words[i + 1] ? words[i + 1].t : w.t + 0.6; });
        stamps.forEach(function (st) { out.push({ t: clock(st.slice(1, -1).replace(/^(\d+:\d+):/, '$1.')), text: rest.replace(/<[^>]*>/g, '').trim(), words: words }); });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    out.forEach(function (l, i) { l.end = out[i + 1] ? out[i + 1].t : l.t + 8; });
    return out;
}
function parseTtml(src) {
    const doc = new DOMParser().parseFromString(src, 'text/xml');
    const out = [];
    // The singers, numbered as ytm-rs does: v1, v2, …; anyone else is everyone (v1000).
    const agents = {};
    let people = 0;
    Array.prototype.forEach.call(doc.getElementsByTagNameNS('*', 'agent'), function (a) {
        const id = a.getAttribute('xml:id');
        if (id) agents[id] = /^(person|character)$/.test(a.getAttribute('type')) ? 'v' + ++people : 'v1000';
    });
    const ps = doc.getElementsByTagNameNS('*', 'p');
    for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        const words = [];
        const walk = function (n, background) {
            for (let k = n.firstChild; k; k = k.nextSibling) {
                if (k.nodeType === 3) { // the space between two words
                    if (/^\s+$/.test(k.nodeValue) && words.length && !/\s$/.test(words[words.length - 1].text)) words[words.length - 1].text += ' ';
                } else if (k.nodeType === 1) {
                    const role = k.getAttribute('ttm:role') || '';
                    if (/x-(translation|roman)/.test(role)) continue;
                    if (k.getElementsByTagNameNS('*', 'span').length) walk(k, background || role === 'x-bg');
                    else if (k.getAttribute('begin')) words.push({ t: clock(k.getAttribute('begin')), end: clock(k.getAttribute('end')), text: k.textContent, bg: background || role === 'x-bg' });
                }
            }
        };
        walk(p, false);
        const text = words.length ? words.map(function (w) { return w.text; }).join('') : p.textContent.trim();
        const t = clock(p.getAttribute('begin'));
        const agent = p.getAttribute('ttm:agent');
        if (text && !isNaN(t)) out.push({ t: t, end: clock(p.getAttribute('end')) || t + 8, text: text, words: words, agent: agents[agent] || agent });
    }
    return out.sort(function (a, b) { return a.t - b.t; });
}

function findLyrics(s) {
    song.id = s.id;
    song.lines = [];
    song.nodes = [];
    song.active = -2;
    song.synced = false;
    if (zoneOf(focused) === ui.lyrics) focus(ui.controls.play);
    stop(ui.lyrics);
    clear(ui.lyrics);
    ui.lyrics.scrollTop = 0;
    ui.quiet.textContent = '';
    const q = { id: s.id, title: s.title, artist: s.sub, album: s.album && s.album.name, dur: s.dur };
    api('lyrics', q).then(function (l) {
        if (!l.unreached) return l;
        // 2018 TVs' Node.js may not know the site's certificate; the page's browser does.
        return new Promise(function (ok) {
            const x = new XMLHttpRequest();
            x.open('GET', 'https://lrclib.net/api/search?track_name=' + encodeURIComponent(s.title) + '&artist_name=' + encodeURIComponent((s.sub || '').split(',')[0]));
            x.timeout = 8000;
            x.onload = function () {
                let hits = [];
                try { hits = JSON.parse(x.responseText); } catch (e) { /* none */ }
                const h = hits.filter(function (o) { return o.syncedLyrics && (!s.dur || Math.abs(o.duration - s.dur) <= 3); })[0];
                ok(h ? { format: 'lrc', text: h.syncedLyrics, source: 'LRCLIB' } : l);
            };
            x.onerror = x.ontimeout = function () { ok(l); };
            x.send();
        });
    }).then(function (l) {
        if (song.id !== s.id) return;
        if (!l.text) { ui.quiet.textContent = 'Không có lời cho bài hát này'; return; }
        const lines = l.format === 'ttml' ? parseTtml(l.text) : l.format === 'lrc' ? parseLrc(l.text) : l.format === 'json' ? JSON.parse(l.text) : [];
        song.synced = lines.length > 0;
        song.worded = lines.some(function (o) { return o.words.length; });
        song.lines = song.synced ? withBreaks(lines) : l.text.split('\n').map(function (t) { return { text: t, words: [] }; });
        const box = el('div');
        if (!song.synced) box.appendChild(el('div', 'note', 'Những lời bài hát này chưa được đồng bộ hóa'));
        song.nodes = song.lines.map(function (line) {
            const p = button('l' + (line.pause ? ' pause' : ''), [], function () { if (song.synced) { seek(line.t); focus(ui.controls.play, true); song.active = -2; } });
            if (line.pause) [0, 1, 2].forEach(function () { p.appendChild(el('u')); });
            else if (song.synced) buildLine(p, line);
            else p.textContent = line.text || ' ';
            box.appendChild(p);
            return p;
        });
        box.appendChild(el('small', '', 'Nguồn lời bài hát: ' + l.source));
        ui.lyrics.classList.toggle('synced', song.synced);
        ui.lyrics.appendChild(box);
    }).catch(function (e) {
        if (song.id !== s.id) return;
        ui.quiet.textContent = e.net ? 'Chưa tải được lời' : 'Không có lời cho bài hát này';
        if (e.net) setTimeout(function () { if (song.id === s.id && !song.lines.length) findLyrics(s); }, 10000);
    });
}
function withBreaks(lines) { // three dots for long stretches without singing
    const out = [];
    let at = 0;
    lines.forEach(function (l) {
        if (!l.text) return;
        if (l.t - at > 5) out.push({ t: at, end: l.t, pause: true, words: [], text: '' });
        out.push(l);
        at = Math.max(at, l.end);
    });
    return out;
}

// ---------------------------------------------------------------- word by word (src/ui/karaoke.rs)
//
// A line is words; a word without a space before the next stays with it (.g). Each lit piece
// (a word, or a letter of a long held one) is swept by its own gradient.

// A timed part with spaces in it: its words share its time by their letters.
function pieces(w) {
    const chunks = w.text.match(/\s+|\S+/g) || [];
    const total = chunks.reduce(function (n, c) { return n + (/\s/.test(c) ? 0 : c.length); }, 0);
    let before = 0;
    return chunks.map(function (c) {
        if (/\s/.test(c)) return { space: true, bg: w.bg };
        const d = w.end - w.t;
        const piece = { text: c, t: w.t + d * before / total, end: w.t + d * (before + c.length) / total, bg: w.bg };
        before += c.length;
        return piece;
    });
}
// planLetterWave: when each letter of a held word starts to rise, and for how long.
function wave(i, n, d) {
    const sweep = d * 1.6;
    const begin = clamp(sweep * (i / n + 0.1) / 1.6, 0, sweep);
    const finish = clamp(sweep * ((i + 1) / n + 0.2) / 1.6, 0, sweep);
    const span = Math.max(0.001, finish - begin);
    const touched = begin - d * 0.1;
    return touched + span - 0.36 > touched ? [touched, span / 0.4] : [touched + span - 0.36, 0.9];
}
function buildLine(p, line) {
    line.units = [];
    if (line.agent === 'v2' || line.agent === 'v3') p.classList.add('duet');
    if (line.agent === 'v1000') p.classList.add('choir');
    const timed = line.words.length > 0;
    // Timed by the line only: its words light one after another, 50 ms apart.
    const words = timed ? line.words : (line.text.match(/\s+|\S+/g) || [' ']).map(function (text) { return { text: text }; });
    let order = 0;
    let bg = null;
    let group = null;
    words.forEach(function (w) {
        const list = timed ? pieces(w) : /^\s+$/.test(w.text) ? [{ space: true }] : [{ text: w.text, t: line.t + order++ * 0.05, end: 0 }];
        list.forEach(function (piece) {
            const box = piece.bg ? bg || (bg = el('div', 'bg')) : p;
            if (piece.space) { group = null; box.appendChild(document.createTextNode(' ')); return; }
            if (!group || group.parentNode !== box || group.textContent.length + piece.text.length > 20) box.appendChild(group = el('span', 'g'));
            const first = !group.firstChild;
            const d = timed ? Math.max(0, piece.end - piece.t) : 0;
            // Letters apart break scripts that join or stack them: those stay whole.
            const held = d > 1.5 && piece.text.length <= 14 && !/[\u0600-\u08ff\u0900-\u0dff\u0e00-\u0eff\ud800-\udfff]/.test(piece.text);
            // The sweep is painted on an inner span (.ink): what moves or glows around it would
            // otherwise break its clip to the letters.
            const word = el('span', 'w' + (timed ? '' : ' ls') + (first ? ' first' : '') + (held ? ' held' : ''));
            group.appendChild(word);
            if (!held) {
                const ink = el('span', 'ink', piece.text);
                word.appendChild(ink);
                if (timed) word.setAttribute('data-t', piece.text);
                line.units.push({ node: word, ink: ink, t: piece.t, d: d, i: 0, n: 1 });
                return;
            }
            const letters = piece.text.normalize('NFC').split('');
            letters.forEach(function (c, i) {
                const ink = el('span', 'ink', c);
                const node = el('span', 'c', [ink]);
                node.setAttribute('data-t', c);
                const rise = wave(i, letters.length, d);
                node.style.animationDelay = rise[0].toFixed(2) + 's';
                node.style.animationDuration = rise[1].toFixed(2) + 's';
                word.appendChild(node);
                line.units.push({ node: node, ink: ink, word: word, t: piece.t, d: d, i: i, n: letters.length });
            });
        });
    });
    if (bg) p.appendChild(bg);
}
const DIM = 'rgba(255,255,255,.3)';
function lightLine(l, t) {
    (l.units || []).forEach(function (u) {
        const e = t - u.t;
        const p = e < 0 ? 0 : u.d <= 0 ? 1 : clamp((e + u.d * 0.1) / (u.d * 1.6), 0, 1);
        const step = e < 0 ? -1 : Math.round(p * 80);
        if (u.step === step) return;
        u.step = step;
        u.node.classList.toggle('lit', step >= 0);
        const whole = u.word || u.node;
        if (whole.classList.contains('first') && !u.i) whole.parentNode.classList.toggle('pop', step >= 0);
        if (u.word) u.word.classList.toggle('lit', step >= 0);
        if (u.node.classList.contains('ls')) return;
        const q = step < 0 ? 0 : step / 80;
        const from = ((-0.2 + 1.6 * q) * u.n - u.i) * 100;
        const to = ((-0.1 + 1.6 * q) * u.n - u.i) * 100;
        u.ink.style.backgroundImage = step < 0 ? '' : 'linear-gradient(90deg, #fff ' + from.toFixed(1) + '%, ' + DIM + ' ' + to.toFixed(1) + '%)';
    });
}
function leaveLine(l) { // what was sung fades, the rest was never lit
    (l.units || []).forEach(function (u) {
        u.node.classList.toggle('was', u.step >= 0);
        u.node.classList.remove('lit');
        (u.word || u.node).parentNode.classList.remove('pop');
        if (u.word) u.word.classList.remove('lit');
        u.ink.style.backgroundImage = '';
        u.step = undefined;
    });
}

// ---------------------------------------------------------------- the moving background
//
// ytm-rs's port of Kawarp (MIT, Better Lyrics): src/art.rs makes the cover a soft 64 x 64
// picture and an accent colour, src/shader.rs drifts it about while music plays.

const SIZE = 64;
function smooth(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function luma(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }

function analyse(d) { // {accent, colour}
    const n = d.length / 4;
    const sum = [0, 0, 0];
    const bins = [];
    let chroma = 0;
    let vividN = 0;
    for (let i = 0; i < 12; i++) bins.push([0, 0, 0, 0, 0]);
    for (let i = 0; i < d.length; i += 4) {
        const c = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
        const max = Math.max(c[0], c[1], c[2]);
        const min = Math.min(c[0], c[1], c[2]);
        const range = max - min;
        for (let k = 0; k < 3; k++) sum[k] += c[k];
        chroma += range;
        if (max <= 0.45 || !range) continue;
        const sat = range / max;
        const score = sat * sat * (1 - Math.abs(max - 0.75)) * smooth(0.45, 0.6, max);
        if (score <= 0.05) continue;
        const h = max === c[0] ? ((c[1] - c[2]) / range + 6) % 6 : max === c[1] ? (c[2] - c[0]) / range + 2 : (c[0] - c[1]) / range + 4;
        const bin = bins[Math.min(11, Math.floor(h * 2))];
        for (let k = 0; k < 3; k++) bin[k] += c[k] * score;
        bin[3] += score;
        bin[4]++;
        vividN++;
    }
    const mean = sum.map(function (v) { return v / n; });
    const colour = smooth(0.05, 0.26, clamp(chroma / n + vividN / n * 0.35, 0, 1));
    const neutral = luma(mean[0], mean[1], mean[2]) > 0.6 ? 140 : 210;
    let best = null;
    bins.forEach(function (b, i) {
        const g = [0, 0, 0, 0, 0];
        [11, 0, 1].forEach(function (o) { bins[(i + o) % 12].forEach(function (v, k) { g[k] += v; }); });
        if (b[3] * 4 >= g[3] && g[4] / n >= 0.015 && (!best || g[3] >= best[3])) best = g;
    });
    const lift = function (c, cap) {
        const k = clamp(220 / Math.max(c[0], c[1], c[2], 1), 1, cap);
        return c.map(function (v) { return Math.floor(Math.min(255, v * k)); });
    };
    let accent;
    if (best) accent = lift([0, 1, 2].map(function (k) { return best[k] / best[3] * 255; }), 3.5);
    else if (colour <= 0) accent = [neutral, neutral, neutral];
    else {
        const stay = Math.min(1, colour * 2);
        accent = lift(mean.map(function (v) { return v * 255; }), 3).map(function (v) { return Math.floor(neutral + (v - neutral) * stay); });
    }
    return { accent: accent, colour: colour };
}
function blur(px, r) { // one box pass each way, edges held
    const out = new Float32Array(px.length);
    const pass = function (from, to, along, across) {
        for (let a = 0; a < SIZE; a++) for (let k = 0; k < 3; k++) {
            let s = 0;
            for (let i = -r; i <= r; i++) s += from[(a * across + clamp(i, 0, SIZE - 1) * along) * 3 + k];
            for (let i = 0; i < SIZE; i++) {
                to[(a * across + i * along) * 3 + k] = s / (2 * r + 1);
                s += from[(a * across + Math.min(SIZE - 1, i + r + 1) * along) * 3 + k] - from[(a * across + Math.max(0, i - r) * along) * 3 + k];
            }
        }
    };
    const mid = new Float32Array(px.length);
    pass(px, mid, 1, SIZE);
    pass(mid, out, SIZE, 1);
    return out;
}
function soften(d) { // the cover's pixels to {rgba, accent, brightness}
    const look = analyse(d);
    const n = SIZE * SIZE;
    let brightness = 0;
    let level = 0;
    for (let i = 0; i < d.length; i += 4) {
        brightness += luma(d[i], d[i + 1], d[i + 2]) / 255 / n;
        level += Math.max(d[i], d[i + 1], d[i + 2]) / n;
    }
    const a = look.accent;
    const k = Math.min(110 / Math.max(1, luma(a[0], a[1], a[2])), level / Math.max(1, a[0], a[1], a[2]), 1);
    let px = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        const pull = (1 - smooth(0, 0.5, luma(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255)) * 0.45 * look.colour;
        for (let c = 0; c < 3; c++) {
            const v = (d[i * 4 + c] + (a[c] * k - d[i * 4 + c]) * pull) / 255;
            px[i * 3 + c] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        }
    }
    for (let i = 0; i < 3; i++) px = blur(px, 6);
    const rgba = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) {
            const v = clamp(px[i * 3 + c], 0, 1);
            rgba[i * 4 + c] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
        }
        rgba[i * 4 + 3] = 255;
    }
    // The accent as the UI shows it: washed toward white until it can be read.
    const l = luma(a[0], a[1], a[2]);
    const t = clamp((90 - l) / (255 - l), 0, 1);
    return { rgba: rgba, accent: a.map(function (v) { return Math.floor(v + (255 - v) * t); }), brightness: brightness };
}
function idle() {
    const rgba = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        rgba.set([40 + 70 * (1 - y / SIZE) * x / SIZE, 18 + 10 * y / SIZE, 46 + 60 * y / SIZE * (1 - x / SIZE), 255], (y * SIZE + x) * 4);
    }
    return { rgba: rgba, accent: [255, 48, 72], brightness: 0 };
}
function readableDim(shown) {
    if (shown <= 0.2 || !kept('readable', true)) return 1;
    return (0.2 + 0.1 * (1 - Math.exp(-(shown - 0.2) / 0.1))) / shown;
}

const VERTEX = [
    'attribute vec2 p; uniform float u_time, u_intensity, u_scale; varying vec2 v_uv, v_warp;',
    'vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }',
    'vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }',
    'vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }',
    'float snoise(vec2 v) {',
    '  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);',
    '  vec2 i = floor(v + dot(v, C.yy)); vec2 x0 = v - i + dot(i, C.xx);',
    '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);',
    '  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);',
    '  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));',
    '  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);',
    '  m = m * m; m = m * m; vec3 x = 2.0 * fract(p * C.www) - 1.0; vec3 h = abs(x) - 0.5;',
    '  vec3 ox = floor(x + 0.5); vec3 a0 = x - ox; m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);',
    '  vec3 g; g.x = a0.x * x0.x + h.x * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw; return 130.0 * dot(m, g);',
    '}',
    'void main() {',
    '  v_uv = vec2(p.x, 1.0 - p.y); vec2 uv = (v_uv - 0.5) / u_scale + 0.5; float t = u_time * 0.05;',
    '  float w = 1.0 - smoothstep(0.0, 0.7, length(uv - 0.5));',
    '  float n1 = snoise(uv * 0.35 + vec2(t, t * 0.7)); float n2 = snoise(uv * 0.35 + vec2(-t * 0.8, t * 0.5) + vec2(50.0, 50.0));',
    '  float n3 = snoise(uv * 0.9 + vec2(t * 1.2, -t) + vec2(100.0, 0.0)); float n4 = snoise(uv * 0.9 + vec2(-t, t * 1.1) + vec2(0.0, 100.0));',
    '  v_warp = vec2(n1 * 0.65 + n3 * 0.35, n2 * 0.65 + n4 * 0.35) * w * u_intensity;',
    '  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);',
    '}'
].join('\n');
const FRAGMENT = [
    'precision highp float; uniform sampler2D u_a, u_b; uniform float u_blend, u_time, u_scale, u_saturation, u_dim, u_dim_b; uniform vec2 u_resolution;',
    'varying vec2 v_uv, v_warp;',
    'float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }',
    'vec3 grade(vec3 c, float v) { c *= v; return mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, u_saturation); }',
    'void main() {',
    '  vec2 w = clamp((v_uv - 0.5) / u_scale + 0.5 + v_warp, 0.0, 1.0); vec2 c = v_uv - 0.5; float v = 1.0 - dot(c, c) * 0.3;',
    '  vec3 color = mix(grade(texture2D(u_b, w).rgb, v) * u_dim_b, grade(texture2D(u_a, w).rgb, v) * u_dim, u_blend);',
    '  color += (hash(vec3(floor(v_uv * u_resolution), 7.0)) - 0.5) * 0.006; gl_FragColor = vec4(color, 1.0);',
    '}'
].join('\n');

const backdrop = {
    kind: '', dirty: true, a: idle(), b: idle(), blend: 1, clock: 0, sheet: 0, last: 0, wanted: '',
    show: function (art) {
        const me = this;
        me.wanted = art || '';
        if (!art) return me.use(idle());
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
            if (me.wanted !== art) return;
            try {
                const c = el('canvas');
                c.width = c.height = SIZE;
                const g = c.getContext('2d');
                const side = Math.min(img.naturalWidth, img.naturalHeight) || SIZE;
                g.drawImage(img, ((img.naturalWidth || side) - side) / 2, ((img.naturalHeight || side) - side) / 2, side, side, 0, 0, SIZE, SIZE);
                me.use(soften(g.getImageData(0, 0, SIZE, SIZE).data));
            } catch (e) { note('nền: ' + e.message); me.use(idle()); }
        };
        img.onerror = function () { if (me.wanted === art) me.use(idle()); };
        img.src = BASE + '/art?u=' + encodeURIComponent(sized(art, 120));
    },
    use: function (art) {
        this.b = this.a;
        this.a = art;
        this.blend = 0;
        this.fresh = this.dirty = true;
        document.documentElement.style.setProperty('--accent', art.accent.join(','));
    },
    start: function (canvas) {
        const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false }) || canvas.getContext('experimental-webgl', { alpha: false });
        document.documentElement.style.setProperty('--accent', this.a.accent.join(','));
        this.canvas = canvas;
        this.gl = null;
        if (!gl) { this.kind = 'tĩnh (không có WebGL)'; return; }
        const program = gl.createProgram();
        [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (s) {
            const sh = gl.createShader(s[0]);
            gl.shaderSource(sh, s[1]);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) note('shader: ' + gl.getShaderInfoLog(sh));
            gl.attachShader(program, sh);
        });
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { this.kind = 'tĩnh (lỗi shader)'; return; }
        gl.useProgram(program);
        const N = 48; // squares each way the drift is worked out on
        const points = [];
        const index = [];
        for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) points.push(x / N, y / N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * (N + 1) + x; index.push(i, i + 1, i + N + 1, i + N + 1, i + 1, i + N + 2); }
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
        const at = gl.getAttribLocation(program, 'p');
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
        this.count = index.length;
        this.at = {};
        'u_a u_b u_blend u_time u_intensity u_scale u_saturation u_dim u_dim_b u_resolution'.split(' ').forEach(function (n) { this.at[n] = gl.getUniformLocation(program, n); }, this);
        this.textures = [gl.createTexture(), gl.createTexture()];
        this.gl = gl;
        this.kind = 'WebGL';
        this.fresh = true;
    },
    draw: function (now) {
        const moving = player.want && !player.loading && kept.moving;
        const to = ui.app.classList.contains('open') ? 1 : 0;
        if (!this.dirty && !moving && this.blend >= 1 && this.sheet === to) { this.last = now; return; }
        if (now < sliding && !this.fresh) return;
        // Slow by nature: 24 a second is plenty, and a TV has other things to draw.
        if (now - this.last < 41) return;
        const dt = Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        this.dirty = false;
        if (moving) this.clock += dt;
        this.blend = Math.min(1, this.blend + dt / 1.4);
        this.sheet = clamp(this.sheet + (to ? dt : -dt) / 0.35, 0, 1);
        const s = this.sheet;
        const dim = function (a) { return (0.5 * readableDim(a.brightness * 0.5 * 0.665)) * (1 - s) + 0.85 * readableDim(a.brightness * 0.85 * 0.7) * s; };
        if (!this.gl) { // the still picture, stretched
            if (!this.fresh) return;
            this.fresh = false;
            const c = this.canvas;
            c.width = c.height = SIZE;
            const g = c.getContext('2d');
            const d = g.createImageData(SIZE, SIZE);
            const k = dim(this.a);
            for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : this.a.rgba[i] * k;
            g.putImageData(d, 0, 0);
            return;
        }
        const gl = this.gl;
        const at = this.at;
        if (this.fresh) {
            this.fresh = false;
            [this.a, this.b].forEach(function (art, i) {
                gl.activeTexture(gl.TEXTURE0 + i);
                gl.bindTexture(gl.TEXTURE_2D, this.textures[i]);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, art.rgba);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            }, this);
        }
        gl.uniform1i(at.u_a, 0);
        gl.uniform1i(at.u_b, 1);
        gl.uniform1f(at.u_blend, smooth(0, 1, this.blend));
        gl.uniform1f(at.u_time, this.clock);
        gl.uniform1f(at.u_intensity, 0.9 + 0.1 * s);
        gl.uniform1f(at.u_scale, 1.12 + 0.08 * s);
        gl.uniform1f(at.u_saturation, 1.35 + 0.15 * s);
        gl.uniform1f(at.u_dim, dim(this.a));
        gl.uniform1f(at.u_dim_b, dim(this.b));
        gl.uniform2f(at.u_resolution, this.canvas.width, this.canvas.height);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }
};

let touched = 0; // when a key was last pressed
function drawLyrics() {
    // Left alone among the lines, or done there: back to following the song.
    if (zoneOf(focused) === ui.lyrics) { song.away = true; if (Date.now() - touched > 12000 && player.want) focus(ui.controls.play, true); }
    else if (song.away) { song.away = false; const n = song.nodes[Math.max(0, song.active)]; if (n && song.synced) glide(ui.lyrics, 'scrollTop', n.offsetTop + n.offsetHeight / 2 - ui.lyrics.clientHeight * 0.4, 500); }
    if (!ui.app.classList.contains('open') || ui.app.classList.contains('upnext') || !song.synced) return;
    // ytm-rs starts words 0.15 s and lines 0.115 s early.
    const t = audio.currentTime - kept.late / 10 + (song.worded ? 0.15 : 0.115);
    let i = song.lines.length - 1;
    while (i >= 0 && song.lines[i].t > t) i--;
    if (i !== song.active) {
        if (song.nodes[song.active]) {
            song.nodes[song.active].classList.remove('now');
            leaveLine(song.lines[song.active]);
        }
        const jump = song.active === -2;
        song.active = i;
        const n = song.nodes[Math.max(0, i)];
        if (i >= 0) n.classList.add('now');
        if (zoneOf(focused) !== ui.lyrics) {
            const to = n.offsetTop + n.offsetHeight / 2 - ui.lyrics.clientHeight * 0.4;
            if (jump) { stop(ui.lyrics); ui.lyrics.scrollTop = to; } else glide(ui.lyrics, 'scrollTop', to, 750);
        }
    }
    const l = song.lines[i];
    if (!l) return;
    lightLine(l, t);
    if (l.pause) {
        const k = song.nodes[i].children;
        for (let n = 0; n < 3; n++) k[n].style.opacity = 0.25 + 0.75 * clamp((t - l.t) / (l.end - l.t) * 3 - n, 0, 1);
    }
}

function frame(now) {
    drawLyrics();
    backdrop.draw(now);
    requestAnimationFrame(frame);
}
setInterval(function () { kept.moving = kept('moving', true); kept.late = kept('late', 0); if (player.want) drawTime(); }, 250);
kept.moving = kept('moving', true);
kept.late = kept('late', 0);

// ---------------------------------------------------------------- the remote's keys

let holding = 0;
function pressed() { // Enter: at once, or for something with a menu, once it's let go
    const e = focused;
    if (!e || !e.act) return;
    if (!e.item) return e.act();
    if (holding) return; // the key repeating
    holding = setTimeout(function () { holding = -1; if (e === focused) menu(e); }, 550);
    pressed.on = e;
}
document.addEventListener('keyup', function (e) {
    if (e.keyCode !== KEY.ENTER || !holding) return;
    const short = holding !== -1;
    clearTimeout(holding);
    holding = 0;
    if (short && pressed.on === focused && !ui.over) focused.act();
});
document.addEventListener('keydown', function (e) {
    const k = e.keyCode;
    touched = Date.now();
    if (document.activeElement === ui.query) {
        if (k === KEY.ENTER || k === KEY.IME_DONE) { e.preventDefault(); return runSearch(); }
        if (k === KEY.IME_CANCEL || k === KEY.BACK || k === KEY.ESC || k === KEY.UP || k === KEY.DOWN) {
            e.preventDefault();
            ui.query.blur();
            focus(ui.search, true);
            if (k === KEY.DOWN && ui.hints.classList.contains('on')) focus(first(ui.hints)); else if (k !== KEY.DOWN) ui.hints.classList.remove('on');
        }
        return;
    }
    switch (k) {
        case KEY.LEFT: case KEY.RIGHT: case KEY.UP: case KEY.DOWN: move(k); break;
        case KEY.ENTER: pressed(); break;
        case KEY.BACK: case KEY.ESC:
            if (ui.hints.classList.contains('on')) { ui.hints.classList.remove('on'); focus(ui.search); } else if (ui.volume.held) holdVolume(false); else back();
            break;
        case KEY.PLAY: resume(); break;
        case KEY.PAUSE: pause(); break;
        case KEY.PLAYPAUSE: case 32: toggle(); break;
        case KEY.STOP: pause(); seek(0); break;
        case KEY.NEXT: next(); break;
        case KEY.PREV: prev(); break;
        case KEY.FF: seekBy(10); break;
        case KEY.RW: seekBy(-10); break;
        case KEY.RED: like(focused && focused.item && focused.item.kind === 'song' ? focused.item : player.now()); break;
        case KEY.GREEN: if (focused && focused.item && focused.item.kind === 'song') enqueue(focused.item); break;
        case KEY.YELLOW: if (player.now() && !ui.over) toggleQueue(); break;
        case KEY.BLUE: if (player.now() && !ui.over) { if (ui.app.classList.contains('open')) closeNow(); else openNow(); } break;
        default: return;
    }
    e.preventDefault();
});
function holdVolume(on) { // Enter takes hold of the slider, left and right move it
    ui.volume.held = on;
    if (on) toast('Trái / phải để chỉnh âm lượng, OK để xong');
}

// ---------------------------------------------------------------- the frame around it all

const ui = { over: null };
function build() {
    const app = ui.app = document.getElementById('app');
    const nav = function (ic, label, key, act) { const b = button('nav', [icon(ic), label], act); b.key = key; return b; };
    const canvas = el('canvas');
    canvas.id = 'bg';
    canvas.width = 480;
    canvas.height = 270;
    if (kept('narrow', false)) app.classList.add('narrow');

    const logo = el('img');
    logo.src = 'icon.png';
    ui.mine = el('div', 'mine page0');
    ui.side = el('div', 'side', [
        el('div', 'head', [button('burger', [el('u'), el('u'), el('u')], function () { keep('narrow', app.classList.toggle('narrow')); }), logo, el('b', '', 'NaviMusic')]),
        ui.start = nav('home', 'Trang chủ', 'home', function () { go('home', homePage); }),
        nav('explore', 'Khám phá', 'explore', function () { go('explore', explorePage); }),
        nav('library', 'Thư viện', 'library', function () { library('playlists'); }),
        el('div', 'line'), el('div', 'label', 'Danh sách phát'), ui.mine,
        nav('settings', 'Cài đặt', 'settings', settings)
    ]);
    ui.query = el('input');
    ui.query.type = 'text';
    ui.query.placeholder = 'Tìm bài hát, album hoặc nghệ sĩ';
    ui.query.oninput = typed;
    ui.search = button('search', [icon('search'), ui.query], function () { ui.query.focus(); if (!ui.query.value) suggest(kept('searches', []), true); });
    ui.hints = el('div', 'hints');
    ui.top = el('div', 'top', [
        ui.backward = button('tool', icon('left'), function () { step(-1); }), ui.forward = button('tool', icon('right'), function () { step(1); }),
        button('tool', refreshIcon(), refresh), ui.search, el('div', 'sp'), ui.account = button('who2', [], accountBox), ui.hints
    ]);
    ui.pages = el('div', 'pages');
    ui.queue = queuePane('queue');
    const main = el('div', 'main', [ui.side, ui.pages, ui.top, ui.queue]);

    ui.sleeve = el('div', 'sleeve');
    ui.lyrics = el('div', 'lyrics');
    ui.quiet = el('div', 'quiet');
    ui.next = queuePane('next');
    ui.panel = el('div', 'panel', [ui.lyrics, ui.quiet, ui.next]);
    const np = el('div', 'np', [ui.sleeve, ui.panel]);

    const tool = function (cls, act) { return button('tool ' + cls, [], act); };
    const c = ui.controls = {
        like: tool('', function () { like(player.now()); }), dislike: tool('', function () { dislike(player.now()); }), more: tool('', function () { menu(c.more); }),
        shuffle: tool('', shuffle), prev: tool('skip', prev), play: button('disc', [], toggle), next: tool('skip', function () { next(); }), repeat: tool('', cycleRepeat),
        mic: tool('', showLyrics), queue: tool('', toggleQueue), up: tool('', function () { if (app.classList.contains('open')) closeNow(); else openNow(); })
    };
    setIcon(c.more, 'dots'); setIcon(c.prev, 'prev'); setIcon(c.next, 'next');
    ui.song = button('song', [], function () { if (app.classList.contains('open')) closeNow(); else openNow(); });
    ui.fill = el('i');
    ui.progress = button('progress', ui.fill, toggle);
    ui.clock = el('time');
    ui.volume = button('volume', [icon('loud'), el('div', '', el('i'))], function () { holdVolume(!ui.volume.held); });
    ui.bar = el('div', 'bar', [
        el('div', 'who', [ui.song, el('div', 'group', [c.like, c.dislike, c.more])]), el('div', 'group transport', [c.shuffle, c.prev, c.play, c.next, c.repeat]),
        el('div', 'group right', [ui.clock, ui.volume, c.mic, c.queue, c.up]), ui.progress
    ]);
    [ui.side, ui.top, ui.queue, ui.lyrics, ui.next, ui.bar, ui.progress].forEach(function (z) { z.zone = true; });
    ui.toast = el('div', 'toast');
    [canvas, el('div', 'shade'), el('div', 'shade np'), main, np, ui.bar, ui.toast].forEach(function (e) { app.appendChild(e); });

    backdrop.start(canvas);
    drawState();
    drawVolume();
    drawAccount();
    focus(ui.start);
    restore().then(function () {
        drawAccount();
        drawMine();
        go('home', homePage);
        here().wanted = true;
        sync();
        setTimeout(keepAccount, 20000);
        setInterval(keepAccount, 5 * 60000);
    });

    if (TV) {
        ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaFastForward', 'MediaRewind', 'MediaTrackNext', 'MediaTrackPrevious',
            'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue'].forEach(function (k) {
            try { tizen.tvinputdevice.registerKey(k); } catch (e) { note('phím ' + k + ': ' + e.message); }
        });
    }
    // Back from another app: the TV stopped the sound itself.
    document.addEventListener('visibilitychange', function () { if (!document.hidden && player.want && audio.paused && audio.src) start(); });
    requestAnimationFrame(frame);
    window.NM.ready();
    window.NM.test = { player: player, audio: audio, song: song, parseTtml: parseTtml, parseLrc: parseLrc, index: index, focused: function () { return focused; }, errors: errors, backdrop: backdrop, ui: ui, like: like, signOut: signOut, go: function (key, kind, id) { open({ kind: kind, id: id }); } };
}

if (!window.NM.started) { window.NM.started = true; build(); }
})();
