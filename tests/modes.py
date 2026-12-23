"""Local mode flows using the offline artefact. No player information or network."""
from pathlib import Path
import os
from wait_state import wait_state
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    page=browser.new_page(viewport={'width':320,'height':568},offline=True,reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(6000)
    page.goto((Path(__file__).resolve().parents[1]/'dist/Snack_Dash.html').as_uri(),timeout=90000)
    panel=page.locator('#modePanel')

    def click(name):
        panel.get_by_role('button',name=name,exact=True).click()

    # The device requests reduced motion. A new player still starts with full lights.
    assert not page.evaluate('TourModes.calm()')
    page.locator('#profileBtn').click()
    lights=page.locator('#lightToggle')
    assert lights.get_attribute('aria-checked')=='false'
    lights.click()
    for avatar,dim in [('panda',False),('fox',True)]:
        page.locator(f'#avatars button[value="{avatar}"]').click()
        wait_state(page, f"window.SnackProfile && SnackProfile.id==='{avatar}' && typeof window.TourModes?.calm==='function'")
        page.locator('#profileBtn').click()
        assert page.evaluate('TourModes.calm()')==dim
        assert lights.get_attribute('aria-checked')==str(dim).lower()
    page.locator('#profiles form button').click()
    assert not page.locator('#moreBtn').count()
    page.locator('#endlessBtn').click()
    assert page.evaluate('!!SnackDashDebug.getGame().endless')
    assert not panel.is_visible()
    page.locator('#levelsBtn').click()
    page.locator('#dailyBtn').click()
    assert 'Daily Combo Puzzle' in panel.inner_text()
    assert page.evaluate('TourModes.calm()')
    assert panel.evaluate('p=>p.scrollWidth<=p.clientWidth && p.scrollHeight<=p.clientHeight')
    # Exercise a deterministic legal playthrough using only visible button labels.
    page.evaluate("""()=>{
      const all=sel=>Array.from(document.querySelectorAll('#modePanel '+sel));
      const values=sel=>all(sel).map(b=>Number(b.textContent));
      const check=(x,msg)=>{if(!x)throw Error(msg);};
      const D=DailyTour;
      for(let i=0;i<3;i++){
        const id=D.code(D.day(),i);
        let b=D.read(id).board;
        const start=all('.puzzleRunner b').map(e=>e.textContent);
        const clickAt=(s,r)=>{
          all('.puzzleSnack')[s].click();
          all('.puzzleRunner')[r].click();
        };
        const wrong=b.bibs.findIndex(n=>!GameMath.matches(b.slots[0],n));
        if(wrong>=0){
          clickAt(0,wrong);
          check(values('.puzzleRunner b').join()===start.join(),'invalid pair consumed snack');
        }
        while(D.moves(b).length){
          const bibs=values('.puzzleRunner b'),slots=values('.puzzleSnack b');
          check(slots.join()===b.slots.join()&&bibs.join()===b.bibs.join(),'different board');
          check(b.combo<36&&!all('.puzzleRunner')[0].disabled,'premature end');
          const [s,r]=D.moves(b)[0];
          clickAt(s,r);
          b=D.play(b,s,r);
          check(document.getElementById('modePanel').dataset.heat===(b.combo>=10?'inferno':b.combo>=5?'fever':'normal'),
            'lower light intensity keeps combo tiers');
          check(!all('.heatCall').length,'unexpected flash under reduced lights');
        }
        check(all('.puzzleRunner').every(e=>e.disabled),'round still open');
        check(SnackProfile.activities().scores[id]===b.combo,'saved score');
        all('.puzzleActions button')[0].click();
        check(start.join()===values('.puzzleRunner b').join(),'retry changed the puzzle');
        all('.puzzleTabs button')[(i+1)%3].click();
      }
    }""")
    click('Home')
    assert page.evaluate('SnackProfile.activities().days.length===1')
    page.locator('#profileBtn').click()
    page.locator('#skillToggle').click()
    assert page.locator('#skillToggle').get_attribute('aria-checked')=='true'
    page.locator('#profiles form button').click()
    assert page.evaluate('SnackProfile.activities().enabled && SnackProfile.lastRace()===null')
    page.reload()
    assert page.evaluate('SnackProfile.activities().enabled && Object.keys(SnackProfile.activities().scores).length===3')
    page.locator('#languageSelect').select_option('zh-Hans')
    page.locator('#dailyBtn').click()
    assert '每日三连击' in panel.inner_text()
    click('首页')
    page.locator('#profileBtn').click()
    assert '城市技巧挑战' in page.locator('#skillToggle').inner_text()
    assert not errors,errors
    page.close()
    # Run the same real race with and without the optional observer.
    def tour(enable):
        p=browser.new_page(viewport={'width':390,'height':844},offline=True)
        p.add_init_script("""window.requestAnimationFrame=()=>0;
          Math.random=()=>0;Date.now=()=>42;
          localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{},
            unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}));""")
        p.goto((Path(__file__).resolve().parents[1]/'dist/Snack_Dash.html').as_uri(),timeout=90000)
        results=p.evaluate("""enable=>{
          const click=id=>document.getElementById(id).click(),out=[];
          if(enable){
            click('profileBtn');click('skillToggle');document.querySelector('#profiles').close();
          }
          for(let c=0;c<5;c++){
            document.querySelectorAll('.city-stop')[c].click();click('startBtn');
            const g=SnackDashDebug.getGame();g.phase='playing';
            let last;
            const log=[];
            for(let i=0;i<500;i++){
              if(!g.throwing&&!g.pendingSupply){
                const a=g.runners.filter(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
                const target=a.find(r=>r===last)||a.find(r=>r.entered)||a[0];
                if(target){
                  log.push([g.supplies.held.number,target.number,target.id]);
                  g.launch(target);last=target;
                }
              }
              g.update(.05);
            }
            if(!!g.newSkill!==enable)throw Error('city goal '+c);
            out.push([g.score,log]);click('levelsBtn');
          }
          return out;
        }""",enable)
        p.close()
        return results
    assert tour(True)==tour(False)
    browser.close()
