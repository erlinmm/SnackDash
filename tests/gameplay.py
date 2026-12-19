"""Exercise the packaged game with a controlled clock and real canvas."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().parents[1]/'dist'/'Snack_Dash.html'

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None,
                              args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""window.requestAnimationFrame=()=>0;
        Math.random=()=>.875;Date.now=()=>((.875*0xffffffff)^42)>>>0;
        localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{},
          unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}));""")
    page.goto(HTML.as_uri())
    # Each city is drawn and hit-tested within one synchronous simulation.
    assert page.evaluate('async()=> (await Promise.all([0,1,2,3,4].map(i=>TourModes.art.preload(i)))).every(Boolean)')
    page.evaluate("""() => {
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      const click=id=>document.getElementById(id).click();
      function fresh(city){
        if(SnackDashDebug.getGame())click('levelsBtn');
        document.querySelectorAll('.city-stop')[city].click();
        click('startBtn');
        const g=SnackDashDebug.getGame();
        check(g.config.cityIndex===city,'city');
        g.phase='playing';g.goFlash=0;g.draw();return g;
      }
      function tap(g){
        const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
        check(r,'target');g.tryThrow(g.runnerX(r),g.runnerY(r));return r;
      }
      for(let city=0;city<5;city++){
        const traffic=fresh(city);
        const initial=traffic.nextId;
        const writes=new MutationObserver(()=>{});
        writes.observe(document.getElementById('gameScreen'),{subtree:true,attributes:true,childList:true,characterData:true});
        traffic.syncHUD();
        writes.takeRecords();
        for(let i=0;i<60;i++)traffic.syncHUD();
        check(!writes.takeRecords().length,'unchanged HUD modified the DOM');
        writes.disconnect();
        for(let i=0;i<500;i++){
          if(!traffic.throwing&&!traffic.pendingSupply){
            const r=traffic.runners.find(r=>traffic.onScreen(r)&&GameMath.matches(traffic.supplies.held.number,r.number));
            if(r)traffic.launch(r);
          }
          traffic.update(.05);
          if(i%20===0)traffic.draw();
        }
        check(traffic.nextId>initial,'no entrants '+city);
        const g=fresh(city);
        g.pause();check(!document.querySelector('#festivalMotion'),'motion');
        g.pause();g.score=999;g.remaining=1/60;tap(g);g.update(1/60);
        check(g.phase==='settling' && !g.finished,'early finish');
        const last=g.throwing;
        g.pause();check(g.phase==='settling','pause interrupted final flight');
        tap(g);check(last===g.throwing&&!g.trySwap(50,30),'late input');
        for(let i=0;i<10;i++)g.update(.05);
        check(g.finished&&g.score===1000&&g.correct===1,'last catch '+city);
        const before=JSON.stringify(SnackProfile.counters());
        g.finish();check(before===JSON.stringify(SnackProfile.counters()),'duplicate');
        check(SnackProfile.load().stamps.includes(city*10+1),'missing stamp');
        const late=fresh(city);late.remaining=0;tap(late);check(!late.throwing,'at zero');
        const h=fresh(city);tap(h);h.tickThrow(.5);
        h.hitstopRemaining=.04;h.remaining=.01;h.update(.016);
        check(h.finished&&h.correct===1&&h.score===1,'hitstop');
        const q=fresh(city);tap(q);q.tickThrow(.5);
        check(q.trySwap(...(city===4?[41,294]:[50,30])),'swap '+city);
        tap(q);check(!q.buffered&&document.querySelector('#matchHint').textContent.includes('ready'),'early');
        q.tickThrow(.25);q.draw();tap(q);tap(q);
        check(q.buffered,'queue');
        const id=q.buffered.id;q.draw();q.tickThrow(.14);
        check(!q.buffered&&q.throwing?.runnerId===id,'release');
        q.tickThrow(.9);check(!q.throwing&&q.correct===2,'extra throw');
      }
      const slow=fresh(4);slow.remaining=.001;tap(slow);
      slow.update(.2);slow.update(.5);
      check(slow.finished&&slow.correct===1,'slow frame');
      const paused=fresh(0);tap(paused);paused.remaining=.01;
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      paused.update(.5);check(paused.phase==='paused'&&!paused.finished,'background');
      paused.pause();paused.update(.05);paused.update(.5);
      check(paused.finished&&paused.correct===1,'resume');
      const off=fresh(0);off.rules={...off.rules,bufferInput:false};
      tap(off);off.tickThrow(.75);tap(off);off.tickThrow(.2);
      check(!off.throwing&&!off.buffered,'disabled buffer');
      for(const reason of ['pause','swap','exit','bib','hand','expiry']){
        const g=fresh(0);tap(g);g.tickThrow(.75);g.draw();tap(g);
        const r=g.runners.find(x=>x.id===g.buffered.id);
        if(reason==='pause'){g.pause();g.pause();}
        if(reason==='swap')g.trySwap(50,30);
        if(reason==='exit')r.bibGone=true;
        if(reason==='bib')r.number*=2;
        if(reason==='hand')g.handVersion++;
        if(reason==='expiry')g.remaining=0;
        g.tickThrow(.14);check(!g.throwing&&!g.buffered,'stale '+reason);
      }
      click('levelsBtn');click('contrastBtn');click('lightToggle');
      check(SnackProfile.load().contrast,'contrast');
      const final=fresh(4);
      for(let combo of [0,5,10]){
        Object.assign(final,{combo,fever:combo>=5,inferno:combo>=10,shakeRemaining:.1,shakePower:3});
        final.draw();check(!document.querySelector('#sceneShell').style.transform,'shake');
      }
    }""")
    assert not errors,errors
    page.close()
    for missing in [2,50]:
        page=browser.new_page(viewport={'width':390,'height':844})
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""window.requestAnimationFrame=()=>0;
          if(!localStorage.getItem('snackDashSaveV2')){
            const n=%d,city=Math.floor((n-1)/10),best={};
            for(let i=1;i<=(city+1)*10;i++)if(i!==n)best[i]=1000;
            localStorage.setItem('snackDashSaveV2',JSON.stringify({best,selectedCity:city,
              unlockedCities:city+1,sound:false,invitationsAcknowledged:city?[1,2,3,4]:[]}));
          }"""%missing)
        page.goto(HTML.as_uri())
        page.evaluate("""n=>{
          document.querySelectorAll('.level-tile')[(n-1)%10].click();
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();g.score=1000;g.finish();g.showResults(true);
        }""",missing)
        assert page.locator('#resultPrimary').get_attribute('data-action')=='passport'
        if missing==50:
            assert 'FIVE CITIES' in page.locator('#resultHeading').inner_text()
        page.evaluate("document.querySelector('#resultPrimary').click()")
        assert page.evaluate('SnackDashDebug.getPendingInvitation()') is None
        assert page.locator('.edition').get_attribute('data-city')==('0' if missing==2 else '4')
        page.evaluate("document.querySelector('.newsNext').click()")
        assert page.evaluate('SnackDashDebug.getPendingInvitation()')==(1 if missing==2 else None)
        if missing==2:
            page.evaluate("document.querySelector('#cityInvitationLater').click()")
            page.reload()
            assert page.evaluate('SnackDashDebug.getPendingInvitation()') is None
        else:
            assert page.locator('.city-stop').nth(5).is_disabled()
        page.close()
    assert not errors,errors
    browser.close()
    print('Five-city buzzer, recovery, cancellation, accessibility and passport checks passed')
