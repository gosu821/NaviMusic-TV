"""Drives the app in Chromium with the keys of a remote, against test/fake.js.
   python3 test/ui.py [folder for screenshots]"""
import http.server
import pathlib
import subprocess
import sys
import tempfile
import threading
import time
import functools

from playwright.sync_api import sync_playwright

tv = pathlib.Path(__file__).resolve().parent.parent
shots = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
shots.mkdir(exist_ok=True)
song = shots / "song.mp4"
if not song.exists():
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "anoisesrc=d=180:a=0.05", "-c:a", "aac", "-b:a", "128k", "-frag_duration", "5000000", "-movflags", "+dash+global_sidx", str(song)], check=True)
service = subprocess.Popen(["node", "--no-deprecation", str(tv / "test/fake.js"), str(song)])
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tv))
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
web = http.server.ThreadingHTTPServer(("127.0.0.1", 8960), handler)
threading.Thread(target=web.serve_forever, daemon=True).start()
failed = []


def check(name, ok, got=""):
    print(("ok   " if ok else "FAIL ") + name, got)
    if not ok:
        failed.append(name)


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = b.new_page(viewport={"width": 1920, "height": 1080})
        page.on("pageerror", lambda e: check("page error", False, e))
        page.goto("http://127.0.0.1:8960/index.html")
        js = page.evaluate

        def key(code, n=1, wait=0.32, hold=0):
            for _ in range(n):
                js("c => { const e = new Event('keydown', {bubbles: true, cancelable: true}); e.keyCode = c; (document.activeElement || document).dispatchEvent(e); }", code)
                time.sleep(hold)
                js("c => { const e = new Event('keyup', {bubbles: true}); e.keyCode = c; document.dispatchEvent(e); }", code)
                time.sleep(wait)

        L, U, R, D, OK, BACK = 37, 38, 39, 40, 13, 10009
        at = lambda: js("() => { const f = NM.test.focused(); return f.className + '|' + f.textContent.slice(0, 60); }")
        has = lambda c: js("c => document.getElementById('app').classList.contains(c)", c)
        shot = lambda n: (time.sleep(1.7), page.screenshot(path=str(shots / (n + ".png"))))

        # Home
        page.wait_for_selector(".track", timeout=15000)
        time.sleep(0.4)
        check("starts in Home's page", "chip" in at(), at())
        shot("1-home")
        key(D)
        check("down reaches the songs", "track" in at() and "Nơi Này" in at(), at())
        key(D)
        check("down a column", "Thằng Điên" in at(), at())
        key(R)
        check("right to the next column", "track" in at() and "Chạy Ngay" in at(), at())
        key(L); key(U, 2)
        check("up to the shelf's button", "pill" in at(), at())
        key(D, 2)
        key(D, 3)
        check("on to the cards below", "card" in at(), at())
        key(R, 3)
        third = at()
        key(D); key(U)
        check("a row is where it was left", at() == third, at())
        shot("2-cards")
        key(D, 3)
        check("more shelves loaded", js("[].some.call(document.querySelectorAll('h2'), h => h.textContent === 'Thêm cho bạn')"), at())
        key(L, 8)
        check("left reaches the sidebar", "nav here" in at(), at())

        # a song from Home and its radio: the bar appears, the page stays
        key(R); key(U, 9)
        check("up ends in the search box", "search" in at(), at())
        key(D); key(D); key(OK)
        page.wait_for_function("NM.test.player.queue.length > 20 && NM.test.audio.currentTime > 1", timeout=20000)
        check("plays piece by piece", js("NM.test.player.mode") == "mse", js("NM.test.player.mode"))
        check("louder song turned down", abs(js("NM.test.audio.volume") - 0.501) < 0.01, js("NM.test.audio.volume"))
        check("the page stays, the bar is there", has("playing") and not has("open"))
        check("accent from the cover", js("document.documentElement.style.getPropertyValue('--accent')") != "255,48,72", js("document.documentElement.style.getPropertyValue('--accent')"))
        check("background in WebGL", js("NM.test.backdrop.kind") == "WebGL", js("NM.test.backdrop.kind"))
        shot("3-playing")
        key(OK, hold=0.8)
        check("holding OK opens the menu", js("!!document.querySelector('.menu')") and "Phát tiếp" in at(), at())
        shot("3b-menu")
        key(BACK)
        check("back closes it", "track" in at(), at())
        for _ in range(12):
            key(D, wait=0.15)
            if "disc" in at():
                break
        check("down ends in the player bar", "disc" in at(), at())
        key(U)
        check("up reaches the time line", "progress" in at(), at())
        t0 = js("NM.test.audio.currentTime")
        key(R, 3, 0.1)
        time.sleep(1)
        t1 = js("NM.test.audio.currentTime")
        check("seeks 30 s", 29 < t1 - t0 < 33, f"{t0:.1f} -> {t1:.1f}")
        js("NM.test.audio.currentTime = 34")
        key(D); key(R, 6)
        check("right along the bar", "tool" in at(), at())
        key(OK)
        check("the last button opens now playing", has("open"))
        shot("4-nowplaying")
        check("lyrics word by word", js("document.querySelectorAll('.now span').length") == 7, js("document.querySelectorAll('.now span').length"))
        js("NM.test.audio.currentTime = 24")
        time.sleep(1.2)
        check("dots in a break", js("!!document.querySelector('.lyrics .pause.now')"))
        key(U, 2)
        check("up into the lyrics", "l pause now" in at(), at())
        key(D, 2)
        key(OK)
        time.sleep(0.5)
        check("a line plays from there", 33 < js("NM.test.audio.currentTime") < 36, js("NM.test.audio.currentTime"))
        key(405)
        check("yellow: up next, on the song", "current" in at(), at())
        shot("5-upnext")
        key(D); key(OK)
        time.sleep(1.5)
        check("a queued song plays", js("NM.test.player.index") == 1, js("NM.test.player.index"))
        key(BACK)
        key(BACK)
        check("back leaves now playing", not has("open"), at())
        key(19)
        check("pause", js("NM.test.audio.paused"))
        key(415)
        time.sleep(0.5)
        check("play", not js("NM.test.audio.paused"))
        key(403)
        check("red likes", js("JSON.parse(localStorage['nm.liked']).length") == 1)
        order = js("NM.test.player.queue.map(s => s.id).join()")
        js("[].filter.call(document.querySelectorAll('.transport .tool'), t => t.icon === 'shuffle')[0].act()")
        check("shuffled", js("NM.test.player.queue.map(s => s.id).join()") != order)
        js("[].filter.call(document.querySelectorAll('.transport .tool'), t => t.icon === 'shuffle')[0].act()")
        check("and back in order", js("NM.test.player.queue.map(s => s.id).join()") == order)
        key(405)
        check("yellow: the queue drawer", has("queueing") and "current" in at(), at())
        shot("6-queue")
        key(L)
        check("left from it to the page", "track" in at() or "card" in at() or "chip" in at(), at())
        key(405)

        # seeking in what's fed piece by piece, and the end of a song
        key(10233)
        page.wait_for_function("NM.test.player.mode === 'mse' && NM.test.audio.currentTime > 0.5 && !NM.test.audio.paused", timeout=20000)
        js("NM.test.audio.currentTime = 120")
        time.sleep(2.5)
        check("plays piece by piece, seeks", 121 < js("NM.test.audio.currentTime") < 124, js("NM.test.audio.currentTime"))
        js("NM.test.audio.currentTime = 178.5")
        n = js("NM.test.player.index")
        time.sleep(4)
        check("the next song follows", js("NM.test.player.index") == n + 1, f"{n} -> {js('NM.test.player.index')}")
        # HLS has nothing here: the next way is tried by itself, and remembered
        js("localStorage['nm.way'] = '\"hls\"'")
        key(10233)
        page.wait_for_function("NM.test.player.mode !== 'hls' && NM.test.audio.currentTime > 0.5", timeout=30000)
        check("another way to play is found", js("localStorage['nm.way']") == '"mse"', js("localStorage['nm.way']"))
        # A Samsung TV: the plain file ends after its first piece
        js("""() => { localStorage['nm.way'] = '"file"'; const a = NM.test.audio;
            Object.defineProperty(a, 'duration', { configurable: true, get: function () {
                const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration').get.call(a);
                return NM.test.player.mode === 'file' ? 10.03 : d; } }); }""")
        key(10233)
        page.wait_for_function("NM.test.player.mode === 'mse' && NM.test.audio.currentTime > 0.5", timeout=30000)
        check("a file read only 10 s is played another way", js("NM.test.audio.duration") > 170 and js("localStorage['nm.way']") == '"mse"', js("NM.test.audio.duration"))

        # search
        js("NM.test.ui.search.act()")
        page.keyboard.type("son tung")
        time.sleep(1)
        check("suggestions", js("document.querySelectorAll('.hints .f').length") == 2)
        key(65376)
        page.wait_for_selector(".results .track")
        time.sleep(0.4)
        check("results take the focus", "best" in at(), at())
        shot("7-search")
        key(R)
        check("right to the songs", "track" in at() or "pill" in at(), at())
        key(BACK)
        time.sleep(0.4)
        check("back returns to Home", js("NM.test.ui.side.querySelector('.here').textContent").endswith("Trang chủ"), at())

        # the other pages
        key(L, 8)
        check("in the sidebar", "nav here" in at(), at())
        key(D); key(OK)
        page.wait_for_selector(".mood")
        time.sleep(0.4)
        check("a tab opens into its page", "card" in at(), at())
        shot("8-explore")
        key(OK)
        page.wait_for_selector(".head2")
        time.sleep(0.6)
        check("an album opens on Play", "primary" in at(), at())
        shot("9-album")
        js("JSON.parse(localStorage['nm.saved'] || '[]').length")
        key(R, 2); key(OK)
        check("saved, and in the sidebar", js("document.querySelectorAll('.mine .pl').length") == 2, js("document.querySelectorAll('.mine .pl').length"))
        key(BACK)
        check("back returns to where it was opened", "card" in at(), at())
        js("NM.test.go('artist:UC1', 'artist', 'UC1')")
        page.wait_for_selector(".hero")
        shot("10-artist")
        js("NM.test.go('playlist:PL1', 'playlist', 'PL1')")
        page.wait_for_selector(".head2 h1")
        time.sleep(0.8)
        js("NM.test.player.queue = []; NM.test.player.index = -1")
        key(D, 99, 0.02)
        time.sleep(1)
        check("a long list goes on", js("[].filter.call(document.querySelectorAll('.pages .page'), p => p.style.display !== 'none')[0].querySelectorAll('.track').length") == 130)
        shot("11-list")
        js("document.querySelectorAll('.side .nav')[2].act()")
        page.wait_for_selector("text=Thư viện")
        shot("12-library")
        js("document.querySelectorAll('.side .nav')[3].act()")
        time.sleep(0.4)
        check("settings open", "f" in at() and js("!!document.querySelector('.sheet')"), at())
        shot("13-settings")
        key(R)
        check("into the settings", "set" in at(), at())
        key(OK)
        check("a switch", js("localStorage['nm.similar']") == "false", js("localStorage['nm.similar']"))
        key(OK); key(L); key(D, 4); key(OK)
        time.sleep(0.6)
        shot("14-about")
        key(BACK)
        check("back closes settings", not js("!!document.querySelector('.sheet')"), at())
        print("notes:", js("NM.test.errors"))
        b.close()
finally:
    service.kill()
print(f"{len(failed)} failed" if failed else "all ok", shots)
sys.exit(bool(failed))
