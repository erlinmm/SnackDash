"""Capture 5 cities x 2 volunteers x 3 effects and exercise all openings."""
async def matrix(browser, html):
    out = html.parent / 'matrix'
    out.mkdir(exist_ok=True)
    page = await browser.new_page(viewport={'width':390, 'height':844})
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    await page.add_init_script("""
      window.requestAnimationFrame=()=>0;
      Math.random=()=>.875;
      Date.now=()=>((.875*0xffffffff)^42)>>>0;
      const best=Object.fromEntries(Array.from({length:39},(_,i)=>[i+1,1000]));
      localStorage.setItem('snackDashSaveV2', JSON.stringify({best,selectedCity:3,
        sound:false,unlockedCities:4,invitationsAcknowledged:[1,2,3]}));
    """)
    await page.goto(html.as_uri())
    assert await page.evaluate('SnackDashDebug.getUnlockedCities()') == 4
    await page.evaluate("""() => {
      document.querySelectorAll('.level-tile')[9].click();
      document.querySelector('#startBtn').click();
      const g=SnackDashDebug.getGame();
      if(g.config.level!==40) throw Error('Expected race 40');
      g.score=1000;g.finish();g.showResults(true);
      document.querySelector('#backBtn').click();
      if(SnackDashDebug.getPendingInvitation()!==null || document.querySelector('.edition')?.dataset.city!=='3')
        throw Error('Berlin bear report should precede Amsterdam');
      document.querySelector('.newsNext').click();
      if(SnackDashDebug.getPendingInvitation()!==4) throw Error('Missing Amsterdam invitation');
      document.querySelector('#cityInvitationVisit').click();
    }""")
    assert await page.evaluate('SnackDashDebug.getSelectedCity()') == 4
    for city in (4,0,1,2,3):
        assert await page.evaluate('i=>TourModes.art.preload(i)',city)
        for event in range(10):
            level = city*10 + event + 1
            await page.evaluate("""([city,event,level])=>{
              document.querySelectorAll('.city-stop')[city].click();
              document.querySelectorAll('#tokyoStaff button')[event%2].click();
              document.querySelectorAll('.level-tile')[event].click();
              document.querySelector('#startBtn').click();
              const g=SnackDashDebug.getGame();
              if(g.config.level!==level || (city===4 && !g.entryPack)) throw Error('Opening '+level);
              Object.assign(g,{phase:'playing',sceneTime:3,goFlash:0});
              g.assertReady();
              if(g.pendingSupply || !g.supplies.held || g.suppliesList().length!==g.config.slots) throw Error('No hand '+level);
              for(const [i,item] of [...g.supplies.queue].entries()){
                const [x,y]=city===4?[[41,294],[53,281],[66,268]][i]:[50+72*i,30];
                if(!g.trySwap(x,y)||g.supplies.held!==item||!g.trySwap(x,y))throw Error('Slot '+i);
              }
              g.swapCue=null;
            }""", [city,event,level])
            if event < 2:
                for combo in (0,5,10):
                    await page.evaluate("""combo=>{
                      const g=SnackDashDebug.getGame();
                      Object.assign(g,{combo,fever:combo>=5,inferno:combo>=10});
                      g.syncHUD();g.draw();
                    }""", combo)
                    await page.screenshot(path=out/f'{city}-{event}-{combo}.png')
            await page.evaluate("""() => {
              const g=SnackDashDebug.getGame();
              g.draw();
              const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
              g.tryThrow(g.runnerX(r),g.runnerY(r));
              if(!g.throwing||!GameMath.matches(g.supplies.held.number,
                g.runners.find(r=>r.id===g.throwing.runnerId).number))throw Error('Throw '+g.config.level);
              document.querySelector('#levelsBtn').click();
            }""")
    assert not errors,errors
    await page.close()
