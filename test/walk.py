"""Walks through the app on the real YouTube Music as a listener would, and says what looks
wrong: empty or odd titles, things sticking out, covers that don't load, a lost focus."""
import functools
import http.server
import os
import pathlib
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

tv = pathlib.Path(__file__).resolve().parent.parent
service = subprocess.Popen(["node", "--no-deprecation", str(tv / "service/service.js")], env=dict(os.environ, NM_NO_UPDATE="1"))
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
web = http.server.ThreadingHTTPServer(("127.0.0.1", 8960), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tv)))
threading.Thread(target=web.serve_forever, daemon=True).start()
LOOK = """() => {
    const p = [].filter.call(document.querySelectorAll('.pages .page'), e => e.style.display !== 'none')[0];
    const q = s => [].slice.call(p.querySelectorAll(s));
    const out = { heads: q('h1,h2').map(h => h.textContent).slice(0, 14), cards: q('.card').length, tracks: q('.track').length, pills: q('.pill').map(e => e.textContent.replace(/[\\ue000-\\uf8ff]/g, '')).slice(0, 6) };
    out.odd = q('.card b,.track b,h1,h2,.by,.info,.sub span,.names span').filter(e => /undefined|null|NaN|\\[object/.test(e.textContent)).map(e => e.textContent).slice(0, 5);
    out.untitled = q('.card b,.track .names b,h1,h2').filter(e => !e.textContent.trim()).length;
    out.bylineless = q('.track').filter(t => !t.item.sub).map(t => t.item.title).slice(0, 4);
    out.coverless = q('.card,.track').filter(t => !t.item.art).map(t => t.item.kind + ':' + t.item.title).slice(0, 4);
    out.broken = q('.cover').filter(c => c.offsetParent && c.getBoundingClientRect().top < innerHeight && c.getBoundingClientRect().left < innerWidth && !c.querySelector('img.on')).length;
    out.outside = q('.track,.card,.best,.head2 .about').filter(e => [].some.call(e.children, c => { const a = e.getBoundingClientRect(), b = c.getBoundingClientRect(); return b.width && (b.right > a.right + 2 || b.left < a.left - 2); })).length;
    const f = NM.test.focused();
    out.focus = f && f.offsetParent ? f.className : 'LOST';
    return out;
}"""
with sync_playwright() as p:
    page = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"]).new_page(viewport={"width": 1920, "height": 1080})
    page.on("pageerror", lambda e: print("PAGE ERROR", e))
    page.goto("http://127.0.0.1:8960/index.html")
    js = page.evaluate

    def look(name):
        page.wait_for_function("!document.querySelector('.bones') && document.querySelector('.pages .page')", timeout=40000)
        page.wait_for_timeout(2500)
        print("==", name, js(LOOK), flush=True)

    def search(q):
        js("q => { NM.test.ui.query.value = q; NM.test.ui.search.act(); }", q)
        page.keyboard.press("Enter")
        page.wait_for_timeout(600)
        look("search " + q)

    page.wait_for_selector(".pages .f", timeout=60000)
    look("home")
    for n in (1, 3):
        js("n => { const c = document.querySelectorAll('.chips .f')[n]; if (c) c.act(); }", n)
        look("home chip %d" % n)
    js("document.querySelectorAll('.side .nav')[1].act()")
    look("explore")
    js("document.querySelector('.mood').act()")
    look("mood")
    for q in ("glimpse of us", "sơn tùng m-tp", "chill lofi", "bolero trữ tình", "BTS", "nhạc thiếu nhi", "asdkjhqwe zzxxq"):
        search(q)
        for kind in ("artist", "album", "playlist"):
            i = js("k => { const c = [].filter.call(document.querySelectorAll('.pages .page'), e => e.style.display !== 'none')[0].querySelectorAll('.card'); for (let i = 0; i < c.length; i++) if (c[i].item.kind === k) { const t = c[i].item.title; c[i].act(); return t; } return null; }", kind)
            if i:
                page.wait_for_timeout(500)
                look("  %s %s" % (kind, i))
                js("document.querySelector('.top .f').act()")
                page.wait_for_timeout(500)
    print("== notes", js("NM.test.errors"))
service.kill()
