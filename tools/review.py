"""Cycle the live gallery, test playback and capture the return state for visual review."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.build' / 'review'
TITLE = 'Code as Causality: Language Model Programs for Video World Modeling'
URL = 'https://yunfeixie233.github.io/code_as_casuality/'

def playing(page, key):
    page.wait_for_function("""key => {
        const videos = [...document.querySelectorAll('video')].filter(v => !v.paused);
        if (videos.length !== 1) return false;
        const v = videos[0], s = v.closest('section');
        return s.dataset.case === key && v.currentSrc && ['.mp4','-fast.mp4'].some(ext=>new URL(v.currentSrc).pathname.endsWith('/'+key+ext))
          && v.currentTime > 0.08 && !v.error && v.readyState >= 2
          && [1280,1920].includes(v.videoWidth) && v.videoHeight*16 === v.videoWidth*9 && v.muted && v.loop
          && s.querySelectorAll('.choice[aria-pressed=true]').length === 1;
    }""", arg=key, timeout=12000)

def layout(page):
    issues = page.evaluate("""() => {
      const bad = [];
      if (document.documentElement.scrollWidth > innerWidth) bad.push('overflow');
      for (const s of document.querySelectorAll('section:not(.placeholder)')) {
        const r = s.querySelector('video').getBoundingClientRect();
        if (Math.abs(r.x + r.width/2 - innerWidth/2) > 1) bad.push('center '+s.id);
        let last = 0;
        for (const b of s.querySelectorAll('.picker button')) {
          const x = b.getBoundingClientRect();
          if (x.width < 30 || x.left < last || x.right > innerWidth) bad.push('control '+s.id);
          last = x.right;
        }
      }
      return bad;
    }""")
    assert not issues, (page.viewport_size, issues)

def swipe(page):
    client = page.context.new_cdp_session(page)
    r = page.locator('video').first.bounding_box()
    for i in range(7):
        page.wait_for_timeout(55)
        point = dict(x=r['x']+r['width']*(.78-.09*i), y=r['y']+r['height']*.34)
        client.send('Input.dispatchTouchEvent', dict(type='touchMove' if i else 'touchStart',touchPoints=[point]))
    client.send('Input.dispatchTouchEvent', dict(type='touchEnd',touchPoints=[]))
    client.detach()

def cycle(browser, url, width, height, number, partial):
    mobile = width < 500
    page = browser.new_page(viewport=dict(width=width,height=height),is_mobile=mobile,has_touch=mobile)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('response', lambda r: errors.append((r.status,r.url)) if r.status>=400 else None)
    page.goto(url)
    page.wait_for_selector('video')
    assert page.locator(".saved, .playback, [data-quality]").count() == 0
    groups = page.evaluate("carousels.map(item=>[item.section.id, item.clips.map(c=>c.id)])")
    if not partial:
        assert page.locator('.placeholder').count()==0
        assert ''.join(k for k,_ in groups) == 'GPRSA' and all(len(ids)==5 for _,ids in groups), groups
    if partial and groups[0][0] != 'G':
        assert page.locator('.placeholder h2').inner_text().startswith('General Editing')
    assert page.locator('h1').inner_text().replace('\n',' ').split() == TITLE.split()
    first = groups[0][1][0]
    game = page.locator('[data-pusht]')
    if game.is_visible():
        page.wait_for_selector('[data-pusht][data-ready=true]')
        assert game.locator('canvas').count() == 1
        assert page.evaluate("Array.from(document.querySelectorAll('video')).every(v=>v.paused)")
        page.locator("video").first.evaluate("v=>v.scrollIntoView({block:'center'})")
    playing(page,first)
    page.wait_for_function('Array.from(document.images).every(img=>img.complete && img.naturalWidth)')
    layout(page)
    r = page.locator('.picker').first.bounding_box()
    assert r['y']+r['height']+5 <= height, r
    prefix = OUT / f'{number}-{width}'
    page.wait_for_timeout(2750)
    page.screenshot(path=f'{prefix}-top.jpg',quality=92)
    page.locator("video").first.evaluate("v=>v.currentTime=v.duration-.25")
    page.wait_for_function("() => document.querySelector('video').currentTime < 1.5",timeout=5000)
    playing(page,first)
    if mobile:
        swipe(page)
        playing(page,groups[0][1][1])
        page.wait_for_timeout(550)
        page.locator('.prev').first.tap()
        playing(page,first)
    for gid,keys in groups:
        if len(keys)<5 and partial:
            continue
        section = page.locator('#'+gid)
        video = section.locator('video')
        video.evaluate("v=>v.scrollIntoView({block:'center'})")
        playing(page,keys[0])
        for key in keys[1:] + keys[:1]:
            section.locator('.next').click()
            playing(page,key)
            assert page.url.endswith('#'+key)
        layout(page)
        page.mouse.move(1,1)
        page.wait_for_function("id=>document.querySelector('#'+id+' video').currentTime>5.05",arg=gid)
        page.screenshot(path=f'{prefix}-{gid}.jpg',quality=90)
        section.locator('.prev').click()
        playing(page,keys[-1])
        buttons = section.locator('.choice')
        buttons.nth(2).click()
        playing(page,keys[2])
        buttons.nth(2).press('ArrowLeft')
        playing(page,keys[1])
        assert buttons.nth(1).evaluate('b=>b===document.activeElement')
        page.keyboard.press('End')
        playing(page,keys[-1])
        page.keyboard.press('Home')
        playing(page,keys[0])
        print(width, gid, 'wrapped and checked', *keys,flush=True)
    video = page.locator('video').last
    page.evaluate('window.scrollTo(0,document.body.scrollHeight)')
    page.wait_for_timeout(250)
    playing(page,video.evaluate('v=>v.closest("section").dataset.case'))
    video.evaluate('v=>v.pause()')
    page.wait_for_timeout(120)
    page.evaluate('window.scrollTo(0,0)')
    if game.is_visible():
        page.wait_for_function("Array.from(document.querySelectorAll('video')).every(v=>v.paused)")
        page.locator('video').first.evaluate("v=>v.scrollIntoView({block:'center'})")
    playing(page,first)
    page.evaluate('window.scrollTo(0,document.body.scrollHeight)')
    page.wait_for_timeout(280)
    assert video.evaluate('v=>v.paused')
    key=groups[1][1][-1]
    page.goto(url+'#'+key)
    playing(page,key)
    page.reload()
    playing(page,key)
    assert not errors, errors
    if not mobile:
        for w,h in [(320,640),(375,667),(640,400),(650,810),(651,810),(768,1024),
                    (1024,768),(1280,720),(1440,900),(1920,1080)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(120)
            layout(page)
    page.close()

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--url',default=URL)
    ap.add_argument('--loops',type=int,default=2)
    ap.add_argument('--partial',action='store_true',help='Skip groups that are still rendering')
    opts = ap.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        for n in range(1,opts.loops+1):
            cycle(browser,opts.url,1280,720,n,opts.partial)
            cycle(browser,opts.url,390,844,n,opts.partial)
        browser.close()
