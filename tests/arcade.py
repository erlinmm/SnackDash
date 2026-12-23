"""Packaged offline game. Exercise two simultaneous touches, bonus saves and the race freeze."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from wait_state import wait_state
from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().parents[1] / 'dist' / 'Snack_Dash.html'


def advance(page, ms):
    page.evaluate('''ms=>new Promise(resolve=>{
      window.testTime+=ms;
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)));
    })''', ms)


def duel(page, engine):
    page.locator('#duelBtn').tap()
    assert not page.locator('#arcade .arcMain').first.is_visible()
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
    advance(page,95)
    flights=page.locator('.duelEffects').evaluate_all("""a=>a.map(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return data.some((channel,i)=>i%4===3 && channel>0);
    })""")
    assert flights==[True,True],(engine,flights,page.evaluate('[performance.now(),TourModes.calm()]'))
    lanes.last.locator('.arcIcon').tap()
    advance(page, 62000)
    assert lanes.last.locator('.duelCard h2').inner_text()=='Paused'
    lanes.last.locator('.arcMain').tap()
    advance(page, 60000)
    assert 'wins!' in lanes.first.locator('.duelCard h2').inner_text()
    assert lanes.last.locator('.arcMain').inner_text()=='Play again'
    lanes.last.locator('.arcAlt').tap()
    assert not page.locator('#arcade').is_visible()


def heat(page):
    # The race seed in run() predates puzzle IDs. Freeze a real puzzle day
    # for the cards, then put the deterministic race seed back.
    page.evaluate("""()=>{
      window.raceSeedClock=Date.now;
      Date.now=()=>Date.UTC(2026,11,19);
      const D=DailyTour;
      function path(board){
        if(board.combo===11)return [];
        for(const [s,r] of D.moves(board)){
          const rest=path(D.play(board,s,r));
          if(rest)return [[s,r],...rest];
        }
      }
      window.movesLeft=path(D.read(D.code(D.day(),2)).board);
      document.getElementById('dailyBtn').click();
      document.querySelectorAll('.puzzleTabs button')[2].click();
    }""")
    panel=page.locator('#modePanel')
    def glowing(surface):
        # Read a strip where only the persistent fire / lightning can remain.
        return surface.evaluate("""c=>c.getContext('2d').getImageData(0,0,12,c.height)
          .data.some((v,i)=>i%4===3&&v>0)""")
    for n in [1,5,10]:
        page.evaluate("""n=>{
          while(11-movesLeft.length<n){
            window.testTime+=800;
            const [s,r]=movesLeft.shift();
            document.querySelectorAll('.puzzleSnack')[s].click();
            document.querySelectorAll('.puzzleRunner')[r].click();
          }
        }""",n)
        advance(page,220)
        assert panel.get_attribute('data-heat')=={1:'normal',5:'fever',10:'inferno'}[n]
        assert panel.locator('.puzzleEffects').evaluate("""c=>c.getContext('2d')
          .getImageData(0,0,c.width,c.height).data.some(v=>v)""")
        advance(page,900)
        assert glowing(panel.locator('.puzzleEffects'))==(n>=5)
    panel.locator('.puzzleActions button').first.tap()
    assert panel.get_attribute('data-heat')=='normal'
    panel.locator('.modeHead button').tap()
    page.evaluate('Date.now=window.raceSeedClock')
    page.locator('#duelBtn').tap()
    advance(page,2100)
    lanes=page.locator('.duelLane')
    def serve(team,count,hit=True):
        page.evaluate("""([team,count,hit])=>{
          const side=document.querySelectorAll('.duelLane')[team];
          const all=s=>Array.from(side.querySelectorAll(s));
          let total=0;
          for(let i=0;i<count;i++){
            window.testTime+=800;
            const snacks=all('.snack b').map(b=>+b.textContent);
            const bibs=all('.duelBib').map(b=>+b.textContent);
            const s=snacks.findIndex(n=>bibs.some(b=>GameMath.matches(n,b)===hit));
            if(s<0)throw Error('No suitable throw');
            const r=bibs.findIndex(b=>GameMath.matches(snacks[s],b)===hit);
            const owner=all('.duelRunner')[r].dataset.owner;
            const scale=owner===''?1:+owner===team?0.5:2;
            all('.snack')[s].click();all('.duelRunner')[r].click();
            if(hit){
              total+=scale*GameMath.resolveHit(i,i>=5,0,true).delta;
              if(scale===2&&!all('.duelRunner')[r].querySelector('.duelSteal'))throw Error('Missing steal burst');
              if(+all('.own')[0].textContent.split(' ').pop()!==total)throw Error('Wrong total');
            }
          }
        }""",[team,count,hit])
        advance(page,800)
    serve(0,5)
    assert lanes.first.get_attribute('data-heat')=='fever'
    assert glowing(lanes.first.locator('.duelEffects'))
    assert not glowing(lanes.last.locator('.duelEffects'))
    red=lanes.first.locator('.own').inner_text()
    serve(1,10)
    assert lanes.last.locator('.own').inner_text()==lanes.first.locator('.other').inner_text()
    assert lanes.first.get_attribute('data-heat')=='fever'
    assert lanes.last.get_attribute('data-heat')=='inferno'
    assert glowing(lanes.last.locator('.duelEffects'))
    serve(0,1,False)
    assert lanes.last.locator('.other').inner_text()==red
    assert lanes.first.get_attribute('data-heat')=='normal'
    assert not glowing(lanes.first.locator('.duelEffects'))
    assert lanes.last.get_attribute('data-heat')=='inferno'
    lanes.last.locator('.arcIcon').tap()
    lanes.last.locator('.arcAlt').tap()


def operator_animation(page):
    # Isolate the crew from the moving road and audience. At an identical game
    # time an impact may change head angle and expression even with lights dimmed.
    page.evaluate("""()=>{
      const canvas=document.createElement('canvas');
      canvas.width=390;canvas.height=700;
      const c=canvas.getContext('2d'), pins={};
      for(const sign of [-1,1])for(const joint of ['shoulder','belt','head','wrist'])
        pins[joint+sign]=[195+sign*41,290];
      const draw=c.drawImage.bind(c),ellipse=c.ellipse.bind(c);
      let heads,features;
      c.drawImage=(img,...args)=>{
        if(args.length===2&&img.width===164){
          heads.push(c.getTransform().b);
          features.push([]);
        }
        draw(img,...args);
      };
      c.ellipse=(x,y,rx,ry,...rest)=>{
        if(features.length&&rx<8)features.at(-1).push([rx,ry]);
        ellipse(x,y,rx,ry,...rest);
      };
      for(const city of [0,1,2,4]){
        const crew=TourModes.art.parade.team(city);
        function sample(t){
          heads=[];features=[];c.clearRect(0,0,390,700);
          crew.paint(c,t,195,400,1,pins,0,true);
          if(heads.length!==6||features.some(f=>!f.length))throw Error('missing crew portrait');
          return [JSON.stringify(heads),JSON.stringify(features)];
        }
        const idle=sample(440),step=sample(920),paused=sample(920);
        crew.impact(800,true,false,false);
        const hit=sample(920);
        for(const i of [0,1]){
          if(step[i]!==paused[i]||step[i]===idle[i]||step[i]===hit[i])
            throw Error('crew animation or pause failed in city '+city);
        }
      }
    }""")


def boss(page):
    badge=page.locator('#citySymbol')
    direct=page.locator('#bossBtn')
    direct.tap()
    assert not page.locator('.bossNotice').is_visible()
    assert 'PRACTICE' in page.locator('.bossName').inner_text()
    assert page.locator('.bossTarget').is_visible()
    hud=page.locator('.bossStage')
    assert hud.get_attribute('data-crew')=='6'
    value=int(page.locator('.bossNumber').text_content())
    hand=int(page.locator('.bossHeld').inner_text().split()[-1])
    if value%hand==0:
        options=page.locator('.bossSwap')
        supplies=options.evaluate_all('a=>a.map(b=>+b.dataset.number)')
        hand=next(n for n in supplies if value%n)
        options.nth(supplies.index(hand)).tap()
    page.locator('.bossTarget').tap()
    advance(page,1100)
    assert int(page.locator('.bossNumber').text_content())==value*hand
    assert hud.get_attribute('data-crew')=='8'
    page.locator('.bossHud button').first.tap()
    page.evaluate("""()=>{
      const prefs=SnackProfile.load();
      prefs.stamps=Array.from({length:50},(_,i)=>i+1);
      prefs.unlockedCities=5;prefs.invitationsAcknowledged=[1,2,3,4];
      if(!SnackProfile.save(prefs)||SnackProfile.load().stamps.length!==50)
        throw Error('Could not seed the test passport');
    }""")
    page.reload(timeout=90000)
    for city in range(5):
        assert page.evaluate("city=>TourModes.art.preload(city,'boss')",city)
        page.locator('.city-stop').nth(city).evaluate('e=>e.click()')
        badge.tap()
        assert page.locator('.edition').get_attribute('data-city')==str(city)
        assert not page.locator('#cityInvitationOverlay').is_visible()
        page.locator('.newsNext').tap()
        direct.tap()
        assert not page.locator('.bossNotice').is_visible()
        hud=page.locator('.bossStage')
        number=page.locator('.bossNumber')
        victim=page.locator('.bossTarget')
        def foot():
            return victim.evaluate("e=>[parseFloat(e.style.left),parseFloat(e.style.top)+parseFloat(e.style.height)]")
        original=victim.bounding_box()
        advance(page,4000)
        assert victim.bounding_box()['y']>original['y']
        assert hud.get_attribute('data-crew')==(None if city==3 else '6')
        rounds=0
        for k in range(24):
            title=page.locator('.bossName strong').inner_text()
            value=int(number.text_content())
            if value==1:
                break
            options=page.locator('.bossSwap')
            held=page.locator('.bossHeld')
            supplies=[int(held.inner_text().split()[-1])]+options.evaluate_all('a=>a.map(b=>+b.dataset.number)')
            assert len(set(supplies))==4
            n,i=max((n,i) for i,n in enumerate(supplies) if value%n==0)
            if i:
                options.nth(i-1).tap()
                assert held.inner_text()=='Hand '+str(n)
                assert int(number.text_content())==value
            if value==n and rounds==2 and city==0:
                # The final throw is valid at one millisecond before timeout.
                advance(page,34000-4000-700*k-1)
            victim.tap(force=True)
            advance(page,220)
            assert int(number.text_content())==value
            advance(page,480)
            if k==0 and city!=3:
                assert hud.get_attribute('data-crew')=='5'
            if value==n:
                rounds+=1
            if value==n and rounds<3:
                assert int(number.text_content())==1 and hud.get_attribute('data-action')=='ko'
                assert page.locator('.bossName strong').inner_text()==title
                position=foot()
                clock=page.locator('.bossClock').inner_text()
                if city==0 and rounds==1:
                    page.locator('.bossHud .pauseIcon').tap()
                    advance(page,5000)
                    page.locator('.bossNotice .arcMain').tap()
                    assert int(number.text_content())==1 and page.locator('.bossRoad').evaluate('e=>e.inert')
                advance(page,780)
                assert hud.get_attribute('data-action')=='revive'
                assert hud.get_attribute('data-crew')==(None if city==3 else '6')
                assert all(abs(a-b)<.002 for a,b in zip(position,foot()))
                assert page.locator('.bossClock').inner_text()==clock
                assert page.locator('.bossName strong').inner_text()[:-4]!=title[:-4]
                advance(page,350)
                assert all(abs(a-b)<.002 for a,b in zip(position,foot()))
                advance(page,520)
                assert foot()[1]>position[1]
                assert hud.get_attribute('data-action')=='run'
                assert 36<=int(number.text_content())<=140
                assert f'{rounds+1}/3' in page.locator('.bossName').inner_text()
            else:
                assert int(number.text_content())==value//n
            assert hud.get_attribute('data-mode')==('inferno' if k>=9 else 'fever' if k>=4 else 'normal')
        assert k>=12 and rounds==3
        advance(page,1200)
        assert page.locator('.bossNotice h2').inner_text()=='Boss defeated!'
        page.locator('.bossNotice .arcAlt').tap()
        assert '✓' in badge.inner_text()
    page.reload(timeout=90000)
    assert page.evaluate("TourModes.art.preload(4,'boss')")
    assert page.evaluate('()=>[0,1,2,3,4].every(i=>SnackProfile.bossWon(i))')
    assert page.evaluate("SnackProfile.load().stamps.length===50 && SnackProfile.lastRace()===null")
    direct.tap()
    page.locator('.bossHud .pauseIcon').tap()
    advance(page,46000)
    assert page.locator('.bossNotice h2').inner_text()=='Paused'
    page.locator('.bossNotice .arcMain').tap()
    advance(page,43000)
    assert 'through' in page.locator('.bossNotice h2').inner_text()
    page.locator('.bossNotice .arcAlt').tap()


def endless(page,engine):
    page.locator('#endlessBtn').tap()
    page.evaluate("""()=>{
      const g=SnackDashDebug.getGame();
      const check=(ok,msg)=>{if(!ok)throw Error(msg);};
      check(g.endless&&!g.rules.saveTour&&!g.rules.official,'isolated run');
      g.phase='playing';g.update(.01);
      const shoot=correct=>{
        const target=g.runners.find(r=>g.onScreen(r)&&!r.bibGone&&GameMath.matches(g.supplies.held.number,r.number)===correct);
        check(target,'throw target');
        g.launch(target);
        for(let i=0;i<19;i++){window.testTime+=50;g.update(.05);}
      };
      const now=g.endless.left;
      window.testTime+=2000;g.update(.01);
      check(g.endless.left===now-2,'uncapped clock');
      g.pause();window.testTime+=9000;g.update(.01);g.pause();g.update(.01);
      check(g.endless.left===now-2,'pause');
      shoot(true);
      check(g.combo===1&&g.endless.left===7.9,'free flight time');
      shoot(true);
      check(g.score>g.combo&&g.combo===2,'points exceed chain');
      check(document.querySelector('#hudScore').textContent===String(g.score),'live points');
      shoot(false);
      check(g.phase==='results'&&g.combo===2,'wrong throw');
      check(SnackProfile.activities().endlessPoints[4]===g.score,'record');
      check(document.querySelector('.endlessTotal').textContent===g.score+' points','points result');
      window.runPoints=g.score;
    }""")
    assert 'Missed!' in page.locator('#modePanel').inner_text()
    page.locator('#modePanel .primary').tap()
    page.evaluate("""()=>{
      const g=SnackDashDebug.getGame();
      if(!g.endless||g.combo!==0)throw Error('retry');
      g.phase='playing';g.update(.05);window.testTime+=8001;g.update(.05);
    }""")
    assert 'Time’s up!' in page.locator('#modePanel').inner_text()
    page.locator('#modePanel .modeHead button').tap()
    wait_state(page, '!SnackDashDebug.getGame()')
    assert page.evaluate('SnackProfile.activities().endlessPoints[4]===runPoints && SnackProfile.lastRace()===null')
    page.locator('#startBtn').tap()
    assert not page.evaluate('!!SnackDashDebug.getGame().endless')
    page.locator('#levelsBtn').tap()
    if engine!='chromium':
        return
    # Over two minutes of simulated racing per city. A 60-second tour must
    # never end an endless run, and no bonus result may unlock a tour race.
    page.evaluate("""()=>{
      SnackDashDebug.setDebug(true);
      for(let city=0;city<5;city++){
        document.querySelectorAll('.city-stop')[city].click();
        document.getElementById('endlessBtn').click();
        const g=SnackDashDebug.getGame();
        for(let j=0;j<6000&&g.combo<125;j++){
          window.testTime+=50;g.update(.05);
          if(g.phase==='results')throw Error('Unexpected end at '+g.combo);
          if(j%4===0&&!g.throwing&&!g.pendingSupply&&g.phase==='playing'){
            const r=g.runners.find(r=>g.onScreen(r)&&!r.bibGone&&GameMath.matches(g.supplies.held.number,r.number));
            if(r)g.launch(r);
          }
        }
        if(g.combo!==125||g.endless.left!==3||g.sceneTime<=60||g.rules.saveTour||g.canCast())
          throw Error('Unexpected endurance state for city '+city);
        document.getElementById('levelsBtn').click();
      }
    }""")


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


def reduced_characters(page):
    # An old device setting and system reduction must not freeze the cast.
    page.emulate_media(reduced_motion='reduce')
    assert page.evaluate("!TourModes.calm() && !document.querySelector('#festivalMotion')")
    page.locator('#profileBtn').tap()
    page.locator('#lightToggle').tap()
    assert page.locator('#lightToggle').get_attribute('aria-checked')=='true'
    page.locator('#profiles form button').tap()
    assert page.evaluate("TourModes.calm()")
    page.evaluate("""()=>{
      window.bossTimes=[];
      const draw=SnackBossArt;
      window.SnackBossArt=Object.assign(function(...args){
        bossTimes.push(args[2]);return draw(...args);
      },draw);
    }""")
    page.locator('#bossBtn').tap()
    advance(page,100)
    page.evaluate("""()=>{
      const c=document.querySelector('.bossCanvas').getContext('2d');
      window.crowdPixels=()=>c.getImageData(0,820,124,370).data;
      window.oldCrowd=crowdPixels();
    }""")
    advance(page,320)
    assert page.evaluate("new Set(bossTimes).size>1 && crowdPixels().some((v,i)=>oldCrowd[i]!==v)")
    page.locator('.bossHud button').first.tap()
    page.evaluate('window.savedSeed=Date.now;Date.now=()=>Date.UTC(2026,11,19)')
    for mode,selector in [('daily','.puzzleRunner canvas'),('duel','.duelSprite')]:
        page.locator('#'+mode+'Btn').tap()
        advance(page,2100)
        sprite=page.locator(selector).first
        before=sprite.evaluate('c=>c.toDataURL()')
        advance(page,230)
        assert sprite.evaluate('c=>c.toDataURL()')!=before,mode
        if mode=='daily':
            page.locator('#modePanel .modeHead button').tap()
        else:
            page.locator('.duelLane .arcIcon').last.tap()
            page.locator('.duelLane .arcAlt').last.tap()
    page.evaluate('Date.now=window.savedSeed')
    page.emulate_media(reduced_motion='no-preference')
    assert page.evaluate("TourModes.calm()")
    page.locator('#profileBtn').tap()
    page.locator('#lightToggle').tap()
    page.locator('#profiles form button').tap()
    assert page.evaluate("!TourModes.calm()")


def run(pw,engine,url):
    browser=getattr(pw,engine).launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.upper()+'_EXECUTABLE') or None)
    # These assertions sample animated pixels. Do not inherit the headless
    # host's accessibility defaults. modes.py exercises the reduced setting.
    page=browser.new_page(viewport={'width':768,'height':1024},has_touch=True,is_mobile=True,
                          reduced_motion='no-preference')
    page.set_default_timeout(10000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script('''window.testTime=10000;performance.now=()=>window.testTime;
       Math.random=()=>.875;Date.now=()=>((.875*0xffffffff)^42)>>>0;
       localStorage.setItem('snackDashSaveV3:settings',JSON.stringify({sound:false,festivalMotion:'off'}));
       localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{}}));
       for(const k of ['requestFullscreen','webkitRequestFullscreen'])Object.defineProperty(Element.prototype,k,{value:undefined});''')
    page.goto(url,timeout=90000)
    # The simulation steps its own clock and samples sprites synchronously.
    assert page.evaluate('TourModes.art.preload(0)')
    assert page.evaluate('!TourModes.calm()')
    reduced_characters(page)
    duel(page,engine)
    page.set_viewport_size({'width':390,'height':844})
    heat(page)
    operator_animation(page)
    boss(page)
    endless(page,engine)
    mega(page)
    assert not errors,errors
    print(engine,'daily and split-screen heat effects, five bosses, Endless Combo and Mega Hit passed.')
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
