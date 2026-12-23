"""Real touch input in the standalone guide, including the transition into the tour."""
import os
import time
from pathlib import Path
from wait_state import wait_state
from playwright.sync_api import sync_playwright

URL=(Path(__file__).resolve().parents[1]/'dist'/'tutorial.html').as_uri()
with sync_playwright() as p:
    for engine,sizes in [(p.chromium,[(320,568),(800,1280)]),(p.webkit,[(390,844),(768,1024)])]:
        binary=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None
        browser=engine.launch(executable_path=binary)
        for w,h in sizes:
            page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=True,has_touch=True)
            page.set_default_timeout(20000)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
            page.add_init_script("""for(const n of ['requestFullscreen','webkitRequestFullscreen'])
                Object.defineProperty(Element.prototype,n,{value:undefined});""")
            # Match the full offline load budget in portrait.py. Keep the
            # 20-second action timeout for all teaching and replay checks.
            started=time.monotonic()
            page.goto(URL,wait_until='load',timeout=90000)
            print(f'{engine.name} {w} tutorial loaded in {time.monotonic()-started:.2f}s',flush=True)
            if w in (320,768):
                page.select_option('#languageSelect','zh-Hans')
            def tap(selector):
                page.locator('#'+selector).tap()
            def save():
                return page.evaluate('[SnackProfile.load(),SnackProfile.practice(),SnackProfile.counters()]')
            prior=save()
            tap('startBtn')
            assert page.is_visible('#guideBar'),errors
            def focus():
                box=page.locator('#guideFocus').bounding_box()
                page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
            for i in range(3):
                page.locator('#guideFocus').wait_for(state='visible')
                assert page.evaluate("""['guideBar','guideCard','guideFocus','heldNumber'].every(id=>{
                  const b=document.getElementById(id).getBoundingClientRect();
                  return b.height>0&&b.top>=0&&b.bottom<=innerHeight+1&&b.left>=0&&b.right<=innerWidth+1;
                })"""),errors
                page.screenshot(path=str(Path(__file__).resolve().parents[1]/'dist'/f'guide-{w}-{i}.png'))
                focus()
                expected=['30 ÷ 2 = 15','15 ÷ 5 = ?','15 ÷ 5 = 3'][i]
                wait_state(page, "s=>document.querySelector('#guideMath').textContent===s",arg=expected)
                assert page.inner_text('#heldNumber')==['10','5','5'][i]
            assert save()==prior,errors
            tap('guideNext')
            assert page.evaluate("""()=>{const g=SnackDashDebug.getGame();
              return g.phase==='countdown'&&g.remaining===60&&g.score===0&&g.rules.saveTour&&
                g.runners.some(r=>r.number===40)&&g.supplies.held.number===2}"""),errors
            wait_state(page, "SnackDashDebug.getGame().phase==='playing'")
            page.evaluate("""()=>{
              const g=SnackDashDebug.getGame(),r=g.runners.find(r=>r.number===40);
              g.launch(r);g.tickThrow(.9);
              if(r.number!==20)throw Error('first');
              if(g.supplies.held.number!==5){
                const slot=g.supplies.queue.findIndex(s=>s.number===5);
                if(slot<0||!g.trySwap(50+72*slot,30))throw Error('swap');
              }
              g.launch(r);g.tickThrow(.5);
              if(r.number!==4||!g.followup.independent)throw Error('follow-up');
            }""")
            tap('levelsBtn')
            before=save()
            tap('howToPlayBtn');tap('guideReplay');tap('guideExit')
            assert save()==before
            tap('howToPlayBtn');tap('guideReplay');tap('guideNext')
            assert save()==before
            tap('levelsBtn');tap('startBtn')
            assert not page.is_visible('#guideBar')
            assert not errors,errors
            print(engine.name,w,'passed',flush=True)
            page.close()
        browser.close()
