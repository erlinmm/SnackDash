"""Packaged offline game. Exercise two simultaneous touches, bonus saves and the race freeze."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().parents[1] / 'dist' / 'Snack_Dash.html'


def advance(page, ms):
    page.evaluate('''ms=>new Promise(resolve=>{
      window.testTime+=ms;
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)));
    })''', ms)


def duel(page, engine):
    page.locator('#duelBtn').tap()
    for ready in page.locator('#arcade .arcMain').all():
        ready.tap()
    advance(page, 2030)
    lanes=page.locator('.duelLane')
    assert lanes.count()==2
    assert lanes.first.evaluate("e=>getComputedStyle(e).transform.startsWith('matrix(-1')")
    bibs=lanes.first.locator('.duelBib').all_text_contents()
    assert len(bibs)==7 and lanes.last.locator('.duelBib').all_text_contents()==bibs
    n=int(lanes.first.locator('[aria-pressed=true] b').text_content())
    i=next(i for i,s in enumerate(bibs) if int(s)%n==0 or n%int(s)==0)
    points=[]
    for side in lanes.all():
        box=side.locator('.duelRunner').nth(i).bounding_box()
        points.append(dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2,id=len(points)))
    if engine=='chromium':
        # A single hardware-style touch event with two distinct pointer IDs.
        devtools=page.context.new_cdp_session(page)
        devtools.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=points))
        devtools.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    else:
        # WebKit has no CDP. Hold the game clock constant across two taps.
        for lane in lanes.all():
            lane.locator('.duelRunner').nth(i).tap()
    owner=lanes.first.locator('.duelRunner').nth(i).get_attribute('data-owner')
    assert owner in ['0','1']
    assert lanes.last.locator('.duelRunner').nth(i).get_attribute('data-owner')==owner
    assert lanes.first.locator('.duelBib').all_text_contents()==lanes.last.locator('.duelBib').all_text_contents()
    assert 'Too late' in lanes.nth(1-int(owner)).locator('.duelInfo').inner_text()
    lanes.last.locator('.arcIcon').tap()
    advance(page, 62000)
    assert lanes.last.locator('.duelCard h2').inner_text()=='Paused'
    lanes.last.locator('.arcMain').tap()
    advance(page, 60000)
    assert 'wins!' in lanes.first.locator('.duelCard h2').inner_text()
    lanes.last.locator('.arcAlt').tap()
    assert not page.locator('#arcade').is_visible()


def boss(page):
    badge=page.locator('#citySymbol')
    badge.tap()
    assert not page.locator('.bossNotice .arcMain').is_visible()
    page.locator('.bossNotice .arcAlt').tap()
    page.evaluate("""()=>{
      const prefs=SnackProfile.load();
      prefs.stamps=Array.from({length:50},(_,i)=>i+1);
      prefs.unlockedCities=5;prefs.invitationsAcknowledged=[1,2,3,4];
      if(!SnackProfile.save(prefs)||SnackProfile.load().stamps.length!==50)
        throw Error('Could not seed the test passport');
    }""")
    page.reload(timeout=90000)
    for city in range(5):
        page.locator('.city-stop').nth(city).evaluate('e=>e.click()')
        badge.tap()
        page.locator('.bossNotice .arcMain').tap()
        for _ in range(18):
            value=int(page.locator('.bossNumber').text_content())
            if value==1:
                break
            options=page.locator('.bossTable .snack')
            n,i=max((int(s),i) for i,s in enumerate(options.all_text_contents()) if value%int(s)==0)
            options.nth(i).tap()
            advance(page,450)
            assert int(page.locator('.bossNumber').text_content())==value//n
        advance(page,600)
        assert page.locator('.bossNotice h2').inner_text()=='Boss defeated!'
        page.locator('.bossNotice .arcAlt').tap()
        assert '✓' in badge.inner_text()
    page.reload(timeout=90000)
    assert page.evaluate('()=>[0,1,2,3,4].every(i=>SnackProfile.bossWon(i))')
    assert page.evaluate("SnackProfile.load().stamps.length===50 && SnackProfile.lastRace()===null")
    badge.tap()
    page.locator('.bossNotice .arcMain').tap()
    advance(page,23000)
    assert 'through' in page.locator('.bossNotice h2').inner_text()
    page.locator('.bossNotice .arcAlt').tap()


def mega(page):
    page.evaluate("""()=>{
      SnackDashDebug.setDebug(true);
      document.getElementById('debugModeSelect').value='10';
      const byId=id=>document.getElementById(id);
      const assert=(v,msg)=>{if(!v)throw Error(msg);};
      for(let city=0;city<5;city++) for(const miss of [false,true]){
        document.querySelectorAll('.city-stop')[city].click();
        byId('startBtn').click();
        const g=SnackDashDebug.getGame();
        g.phase='playing';g.goFlash=.8;
        const [a,b]=g.runners.filter(r=>g.onScreen(r)&&!r.bibGone).sort((r,s)=>s.y-r.y);
        const n=g.supplies.held.number;
        a.number=3*n;b.number=miss?17:4*n;
        g.score=555;g.syncHUD();g.draw();
        byId('megaBtn').click();
        assert(g.mega.cast&&!g.goFlash,'opening cue');
        const snapshot=()=>JSON.stringify([g.remaining,g.sceneTime,g.runners.map(r=>[r.number,r.y]),g.handVersion]);
        const before=snapshot();
        const tap=r=>{
          const c=byId('scene'),box=c.getBoundingClientRect();
          c.dispatchEvent(new PointerEvent('pointerdown',{isPrimary:true,button:0,
            clientX:box.left+g.runnerX(r)*box.width/390,clientY:box.top+g.runnerY(r)*box.height/700}));
        };
        tap(a);tap(b);tap(b);
        assert(g.mega.cast.targets.size===1,'deselect');
        tap(b);
        assert(g.mega.cast.targets.size===2,'select two '+city);
        window.testTime+=900;g.update(.05);g.draw();
        g.pause();window.testTime+=3000;g.update(.05);g.pause();
        window.testTime+=1099;g.update(.05);
        assert(snapshot()===before&&g.mega.cast.left===1,'frozen clock');
        window.testTime++;g.update(.05);g.draw();
        assert(!g.mega.cast&&!g.mega.ready&&g.mega.charge===0,'cast spent once');
        assert(g.usedSupplies.length===1&&g.remaining===g.config.seconds,'single serving');
        if(miss){
          assert(g.score===555&&g.combo===0&&!g.fever&&!g.inferno&&g.wrong===1&&
            g.correct===0&&a.number===3*n&&b.number===17,'atomic miss');
        }else{
          assert(g.score===555+242+432&&g.combo===12&&g.inferno&&g.correct===2&&
            a.number===3&&b.number===4,'all catches scored');
          for(let i=1;i<=5;i++){
            const target=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
            g.launch(target);g.tickThrow(.9);
            assert(g.mega.ready===(i===5),'recharge '+i);
          }
        }
        byId('levelsBtn').click();
      }
    }""")


def run(pw,engine,url):
    browser=getattr(pw,engine).launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.upper()+'_EXECUTABLE') or None)
    page=browser.new_page(viewport={'width':768,'height':1024},has_touch=True,is_mobile=True)
    page.set_default_timeout(10000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script('''window.testTime=10000;performance.now=()=>window.testTime;
       Math.random=()=>.875;Date.now=()=>((.875*0xffffffff)^42)>>>0;
       localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{}}));
       for(const k of ['requestFullscreen','webkitRequestFullscreen'])Object.defineProperty(Element.prototype,k,{value:undefined});''')
    page.goto(url,timeout=90000)
    duel(page,engine)
    page.set_viewport_size({'width':390,'height':844})
    boss(page)
    mega(page)
    assert not errors,errors
    print(engine,'split screen, five bosses and Mega Hit passed.')
    browser.close()


# Use one stable local origin for the passport across all three navigations.
if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=str(HTML.parent))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            for engine in ('chromium','webkit'):
                run(pw,engine,f'http://127.0.0.1:{server.server_port}/{HTML.name}')
        finally:
            server.shutdown()
