"""Check the single-camera game, target editor and gallery on the same origin."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

BASE = "https://yunfeixie233.github.io/code_as_casuality/"
OUT = Path(__file__).resolve().parents[1] / ".build/pusht-review"
READY = "[data-pusht][data-ready=true]"
MEMORY = "code-as-causality.pusht.target.1"


def look(page, width, height, editor=False):
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_timeout(80)
    assert page.evaluate("""() => {
        if (document.documentElement.scrollWidth>innerWidth) return false;
        const parent=document.querySelector('[data-pusht]').getBoundingClientRect();
        const items = [...document.querySelectorAll('[data-pusht] button, [data-pusht] canvas')];
        const boxes = items.map(e=>e.getBoundingClientRect()).filter(b=>b.width);
        if(boxes.some(b=>b.x<parent.left-1 || b.right>parent.right+1)) return false;
        return boxes.every((b,i)=>boxes.slice(i+1).every(a=>
          b.right<=a.left+1||a.right<=b.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1));
    }"""), (width, height, editor)
    box = page.locator("canvas").bounding_box()
    assert abs(box["width"] / box["height"] - 7 / 6) < 0.01
    for name in ["left", "right"]:
        keys = page.locator(".pt-" + name)
        if editor and width <= 660:
            assert keys.is_hidden()
            continue
        r = keys.bounding_box()
        if width > 660:
            assert (
                r["x"] + r["width"] <= box["x"] + 1
                if name == "left"
                else r["x"] >= box["x"] + box["width"] - 1
            )
        else:
            assert r["y"] >= box["y"] + box["height"]
    if width in [320, 390, 768, 1280, 1440]:
        page.screenshot(path=OUT / f"window-{width}-edit-{editor}.png")


def frame(page):
    return page.locator("canvas").evaluate("""c => {
        const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let h=0;
        for(let i=0;i<a.length;i+=32) h=(h*31+a[i]+17*a[i+1]+63*a[i+2])|0;
        return h;
    }""")


def editor(page):
    before = frame(page)
    page.click("[data-edit]")
    assert page.locator("#pt-settings").is_visible()
    assert page.locator("[type=range]").input_value() == "36"
    sizes = [
        (320, 660),
        (355, 730),
        (380, 740),
        (390, 844),
        (500, 900),
        (620, 875),
        (660, 820),
        (661, 810),
        (700, 700),
        (768, 1024),
        (940, 720),
        (941, 920),
        (1024, 820),
        (1200, 720),
        (1320, 768),
        (1440, 900),
        (1920, 1080),
        (1280, 720),
    ]
    for w, h in sizes:
        look(page, w, h, True)
    page.keyboard.press("Escape")
    assert frame(page) == before
    page.click("[data-edit]")
    r = page.locator("canvas").bounding_box()
    page.mouse.move(r["x"] + r["width"] * 620 / 896, r["y"] + r["height"] * 160 / 768)
    page.mouse.down()
    page.mouse.move(r["x"] + r["width"] * 0.45, r["y"] + r["height"] * 0.5, steps=5)
    page.mouse.up()
    page.keyboard.press("ArrowLeft")
    page.locator("[type=range]").press("ArrowLeft")
    page.click("[data-done]")
    cfg = json.loads(page.evaluate("(k)=>localStorage.getItem(k)", MEMORY))
    assert cfg["degrees"] == 35 and 390 < cfg["x"] < 405 and 380 < cfg["y"] < 388, cfg
    placed = frame(page)
    assert before != placed
    page.reload()
    page.wait_for_selector(READY)
    assert frame(page) == placed
    page.click("[data-edit]")
    page.locator("[type=checkbox]").uncheck()
    page.click("[data-done]")
    assert "Free play" in page.locator("#pt-guide").inner_text()
    assert frame(page) != placed
    page.click("[data-edit]")
    page.click(".pt-default")
    page.click("[data-done]")
    assert frame(page) == before
    for w, h in sizes:
        look(page, w, h)


def keys(page):
    start = frame(page)
    for key in "wasdijkl":
        page.keyboard.down(key)
        page.wait_for_selector(f'[data-key="{key}"].is-held', timeout=2500)
        page.wait_for_timeout(115)
        page.keyboard.up(key)
        page.wait_for_timeout(200)
        assert frame(page) != start, key
        page.keyboard.press("r")
        assert frame(page) == start
    page.click('[data-key="a"]')
    page.wait_for_timeout(300)
    assert frame(page) != start
    page.click("[data-reset]")
    assert frame(page) == start
    rect = page.locator("canvas").bounding_box()
    x = rect["x"] + rect["width"] * 0.31
    y = rect["y"] + rect["height"] * 0.57
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + rect["width"] * 0.2, y)
    page.wait_for_timeout(600)
    page.mouse.up()
    assert frame(page) != start
    page.click("[data-reset]")
    # Push diagonally until the simulation pauses at the first successful tick.
    page.evaluate("""() => {
      for(const key of ['w','d']) document.body.dispatchEvent(
        new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),bubbles:true}));
    }""")
    page.wait_for_selector(".pt-success:visible", timeout=8000)
    page.wait_for_timeout(450)
    assert page.locator(".pt-success").is_visible(), "Goal failed to hold after the push"
    page.screenshot(path=OUT / "solved.png")
    frozen = frame(page)
    page.wait_for_timeout(250)
    assert frame(page) == frozen
    page.keyboard.press("l")
    page.wait_for_timeout(450)
    assert frame(page) != frozen
    page.click("[data-reset]")
    assert frame(page) == start


def touch(page):
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(120)
    original = frame(page)
    client = page.context.new_cdp_session(page)
    points = []
    for i, k in enumerate("dj"):
        rect = page.locator(f"[data-key={k}]").bounding_box()
        points.append(
            {"id": i, "x": rect["x"] + rect["width"] / 2, "y": rect["y"] + rect["height"] / 2}
        )
    client.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": points})
    page.wait_for_function("document.querySelectorAll('.pt-key.is-held').length===2")
    page.wait_for_timeout(470)
    client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_timeout(480)
    assert page.locator(".pt-key.is-held").count() == 0 and frame(page) != original
    page.tap("[data-reset]")
    assert frame(page) == original
    page.tap("[data-edit]")
    page.tap("canvas")
    page.tap("[data-done]")
    assert frame(page) != original
    page.tap("[data-edit]")
    page.tap(".pt-default")
    page.tap("[data-done]")
    assert frame(page) == original
    client.detach()


def review(browser, base):
    context = browser.new_context(viewport={"width": 1280, "height": 720}, has_touch=True)
    page = context.new_page()
    errors = []
    requests = []
    page.on("request", lambda req: requests.append(req.url))
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.goto(base + "pusht/")
    page.wait_for_selector(READY)
    assert page.locator("canvas").count() == 1 and page.locator("video,aside,dialog").count() == 0
    assert "".join(page.locator(".pt-key").all_inner_texts()) == "WASDIJKL"
    assert all(
        urlsplit(u).netloc == urlsplit(base).netloc for u in requests if u.startswith("http")
    )
    assert not any(
        s in u for u in requests for s in ("/api/", "source.png", "detection.png", ".mp4")
    )
    assert not errors, errors
    print("Standalone, single camera, same origin", len(requests), flush=True)
    keys(page)
    print("Eight directions, gripper drag, default goal and reset passed", flush=True)
    editor(page)
    print("Target editor, persistence and 18 layout sizes passed", flush=True)
    touch(page)
    print("Two-finger control and touch editor passed", flush=True)
    page.set_viewport_size({"width": 1280, "height": 720})
    page.goto(base + "#interactive-demo")
    page.wait_for_selector(READY)
    page.wait_for_selector("video")
    assert page.locator("video").count() == 5
    assert page.evaluate("Array.from(document.querySelectorAll('video')).every(v=>v.paused)")
    page.screenshot(path=OUT / "gallery.png")
    before = frame(page)
    page.keyboard.press("d")
    page.wait_for_timeout(300)
    assert frame(page) != before
    page.keyboard.press("r")
    assert frame(page) == before
    page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    context.set_offline(True)
    page.goto(base + "pusht/")
    page.wait_for_selector(READY, timeout=8000)
    assert page.locator("video").count() == 0
    page.goto(base)
    page.wait_for_selector(READY, timeout=8000)
    page.wait_for_selector("video", timeout=8000)
    assert page.locator("video").count() == 5
    print("Gallery embed, keyboard, service worker, offline documents passed", flush=True)
    context.set_offline(False)
    page.goto(base + "?teasers#T13")
    page.wait_for_selector("section[data-case=T13] video")
    page.wait_for_function(
        """() => Array.from(document.querySelectorAll('video')).some(v=>
        v.currentSrc.includes('T13') && !v.paused && v.currentTime>0)""",
        timeout=16000,
    )
    assert not page.locator("[data-pusht]").is_visible()
    assert not errors, errors
    print("Earlier teaser deep link and playback passed", flush=True)
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=BASE)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        review(browser, args.url)
        browser.close()
