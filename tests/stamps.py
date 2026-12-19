"""Exercise the same seed, grade upgrades and rollback on one storage origin."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

dist=Path(__file__).resolve().parents[1]/'dist'
handler=partial(SimpleHTTPRequestHandler,directory=str(dist))
with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as p:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser=p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    for width,height,language in [(320,568,'en-GB'),(390,844,'zh-Hans'),(768,1024,'en-GB')]:
        page=browser.new_page(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""window.requestAnimationFrame=()=>0;Math.random=()=>0;Date.now=()=>7301;""")
        # Use one web origin across files so isolation cannot rely on file:// behaviour.
        def load(name):
            page.goto(f'http://127.0.0.1:{server.server_port}/{name}.html',wait_until='load',timeout=90000)
            page.select_option('#languageSelect',language)
        def start(n):
            return page.evaluate("""n=>{
              document.querySelectorAll('.level-tile')[n-1].click();
              document.querySelector('#startBtn').click();
              const g=SnackDashDebug.getGame();
              return [g.rules.seed,g.activeNumbers(),g.suppliesList().map(s=>s.number)];
            }""",n)
        def finish(score,hits,misses):
            return page.evaluate("""([score,correct,wrong])=>{
              const g=SnackDashDebug.getGame();
              // Fixture for results layout with a repeat recap and a completed streak.
              Object.assign(g,{phase:'playing',score,correct,wrong,maxCombo:5,
                highlight:{path:[30,15,3],repeat:true,comboPoints:3,factor:2,delta:6}});
              g.syncHUD();
              g.finish();
              if(g.phase==='celebrate')g.showResults(true);
              const data=SnackProfile.load();
              return [g.award,data.stamps,data.regularStamps,data.best];
            }""",[score,hits,misses])
        def menu():
            page.evaluate("document.querySelector('#levelsBtn').click()")
        load('Snack_Dash')
        control=start(1)
        assert finish(420,12,5)==['regular',[1],[1],{'1':420}]
        load('stamps')
        assert page.evaluate("SnackProfile.load().best")=={}
        assert start(1)==control
        assert finish(420,12,5)==['regular',[1],[1],{'1':420}]
        assert page.get_attribute('#resultPrimary','data-next')=='2'
        page.wait_for_timeout(400)
        assert page.evaluate("""()=>{
          const card=document.querySelector('.result-card');
          return card.scrollWidth<=card.clientWidth+1 &&
            document.querySelector('#resultPrimary').getBoundingClientRect().bottom<=innerHeight;
        }""")
        page.screenshot(path=dist/f'stamp-{width}-result.png')
        page.evaluate("document.querySelector('#resultPrimary').click()")
        assert finish(380,12,6)==[None,[1],[1],{'1':420,'2':380}]
        menu()
        assert page.locator('.level-tile.regular').count()==1
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && document.querySelector('#startBtn').getBoundingClientRect().bottom<=innerHeight+1")
        page.screenshot(path=dist/f'stamp-{width}-menu.png')
        start(4)
        assert finish(900,14,6)[0]=='regular'
        load('stamps-rollback')
        assert page.locator('.level-tile.regular').count()==2
        start(2)
        assert finish(700,14,6)[:3]==[None,[1,4],[1,4]]
        menu()
        start(1)
        assert finish(1000,11,0)[:3]==['bronze',[1,4],[4]]
        load('stamps')
        assert page.locator('.level-tile.bronze').count()==1
        start(1)
        assert finish(420,12,5)[1:]==[[1,4],[4],{'1':1000,'2':700,'4':900}]
        assert page.evaluate('SnackProfile.counters()') is None
        load('Snack_Dash')
        assert page.evaluate('SnackProfile.load().stamps')==[1]
        # Clear Tokyo with flowers only, then verify the same throws in Seoul.
        for n in range(2,11):
            start(n)
            assert finish(400,12,5)[0]=='regular'
            menu()
        assert page.evaluate('SnackDashDebug.getUnlockedCities()')==2
        assert page.locator('.edition').get_attribute('data-city')=='0'
        assert page.locator('#cityInvitationOverlay').is_hidden()
        page.evaluate("document.querySelector('.newsNext').click()")
        page.evaluate("document.querySelector('#cityInvitationVisit').click()")
        start(1)
        assert finish(999,12,5)[0] is None
        assert page.get_attribute('#resultPrimary','data-action')=='retry'
        assert page.inner_text('#resultMascot')=='🌺'
        assert page.evaluate('SnackProfile.load().souvenirs.includes(11) && !SnackProfile.load().stamps.includes(11)')
        menu()
        start(1)
        assert finish(500000,14,6)[0]=='gold'
        assert page.inner_text('#resultMascot')=='🌺🥇'
        assert not errors,errors
        print('Stamp flows passed',width,language,flush=True)
        page.close()
    browser.close()
    server.shutdown()
