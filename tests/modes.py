"""Local mode flows using the offline artefact. No player information or network."""
from pathlib import Path
import os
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

    def mode(i):
        page.locator('#moreBtn').click()
        panel.locator('.menuItem').nth(i).click()

    mode(0)
    click('2 · 5 · 10')
    click('Try it')
    click('Hint')
    panel.locator('.choice').first.click()
    click('Next')
    page.reload()
    mode(0)
    assert '2 / 6' in panel.inner_text()
    click('Guess')
    panel.locator('.choice').first.click()
    click('Next')
    for _ in range(4):
        click('Skip')
        click('Next')
    assert 'Skip 4' in panel.inner_text()
    assert page.evaluate('SnackProfile.activities().answers.map(a=>a.category)')==[1,2,3,3,3,3]
    click('Home')
    mode(1)
    page.locator('#modePanel .choice').first.press('Enter')
    click('Undo')
    click('Text size 24')
    click('Text size 32')
    click('Pause')
    page.reload()
    mode(1)
    click('Resume')
    page.evaluate("document.documentElement.style.fontSize='200%'")
    assert panel.evaluate('p=>p.scrollWidth<=p.clientWidth')
    page.evaluate("document.documentElement.style.fontSize=''")
    for _ in range(5):
        panel.locator('.choice').first.click()
        click('Repeat')
        click('Next')
    assert 'Five throws complete' in panel.inner_text()
    click('Home')
    for _ in range(2):
        page.locator('#dailyBtn').click()
        for v in range(3):
            n=page.evaluate('v=>DailyTour.solutions(DailyTour.read(DailyTour.code(DailyTour.day(),v)))[0]',v)
            click(str(n))
            if v<2:
                panel.locator('.primary').click()
        click('Home')
    assert page.evaluate('SnackProfile.activities().days.length')==1
    mode(2)
    before=panel.locator('.choice').all_text_contents()
    panel.locator('.choice').first.click()
    assert not panel.locator('.choice,.status,.equation').count()
    click('Player 2 ready')
    assert before==panel.locator('.choice').all_text_contents()
    panel.locator('.choice').last.click()
    assert len(panel.locator('.status').text_content().splitlines())==3
    assert not panel.get_by_text('Share',exact=True).count()
    click('Home')
    mode(3)
    click('Enable goals')
    click('Home')
    assert page.evaluate('SnackProfile.activities().enabled && SnackProfile.lastRace()===null')
    page.locator('#languageSelect').select_option('zh-Hans')
    page.locator('#dailyBtn').click()
    assert '每日三投' in panel.inner_text()
    click('首页')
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
            click('moreBtn');document.querySelectorAll('.menuItem')[3].click();
            document.querySelector('#modePanel .primary').click();document.querySelector('#modePanel').close();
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
