"""Optional Chromium smoke tests. CI installs Playwright and Chromium."""
import asyncio
import os
from pathlib import Path
from wait_state import wait_state_async
from playwright.async_api import async_playwright

HTML = Path(__file__).resolve().parents[1] / 'dist/Snack_Dash.html'


async def check(browser, width, height):
    page = await browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    await page.set_content(HTML.read_text(encoding='utf-8'), wait_until='load')
    # The selection screen fills the viewport without clipping short phones.
    menu_dims=await page.evaluate("""() => {
      const app=document.querySelector('#app');
      const first=app.querySelector('.topbar').getBoundingClientRect();
      const last=document.querySelector('#menuScreen').getBoundingClientRect();
      const rect=app.getBoundingClientRect();
      const style=getComputedStyle(app);
      return {top:first.top-rect.top-parseFloat(style.paddingTop),
        bottom:rect.bottom-last.bottom-parseFloat(style.paddingBottom),
        height:app.getBoundingClientRect().height,
        viewport:window.visualViewport.height};
    }""")
    assert menu_dims['top']>=-2,(width,height,menu_dims)
    if menu_dims['height']<=menu_dims['viewport']+2:
        assert abs(menu_dims['top']-menu_dims['bottom'])<=4,(width,height,menu_dims)
    assert await page.locator('#menuFullscreenBtn').count()==0
    assert await page.locator('#gameFullscreenBtn').count()==0
    await assert_selection_fits(page, width, height)
    # Exercise offline locale switching without altering scoring or save-state.
    assert await page.locator('#languageSelect').input_value() == 'en-GB'
    assert await page.locator('#languageSelect option[value="zh-Hans"]').text_content() == '简体中文'
    await page.locator('#languageSelect').select_option('zh-Hans')
    assert await page.locator('#cityDetail').get_attribute('aria-label') == '选择比赛'
    assert await page.locator('[data-i18n="intro.pickRace"]').text_content() == '🌸 0/10 · 命中 12 次 · ≥70%'
    assert await page.locator('#cityEventRange').text_content() == '🌸 或 🥉 通关'
    assert await page.evaluate("document.documentElement.lang") == 'zh-Hans'
    assert await page.locator('.city-stop').first.locator('.city-name').text_content() == '东京'
    assert await page.locator('.city-stop').first.locator('.city-skyline').text_content() == '东京塔'
    assert await page.locator('#cityTitle').text_content() == '东京'
    assert '日本' in await page.locator('#cityCaption').text_content()
    assert '印章' in await page.locator('#cityStamp').text_content()
    assert '东京' in await page.locator('#selectedTitle').text_content()
    assert '运动员' in await page.locator('#selectedMeta').text_content()
    await assert_selection_fits(page,width,height)
    font=await page.evaluate("""() => {
      const card=document.querySelector('.city-stop');
      const sz=selector=>parseFloat(getComputedStyle(card.querySelector(selector)).fontSize);
      const nr=card.querySelector('.city-name').getBoundingClientRect();
      return {name:sz('.city-name'),landmark:sz('.city-skyline'),
        status:sz('.city-status'),nameBottom:nr.bottom,cardBottom:card.getBoundingClientRect().bottom};
    }""")
    assert font['name']>=15 and font['landmark']>=10 and font['status']>=10,(width,height,font)
    assert font['nameBottom']<=font['cardBottom']+2,(width,height,font)
    assert await page.locator('#howToPlayBtn').text_content()=='玩法说明'
    await page.locator('#howToPlayBtn').click()
    assert await page.locator('#howToPlayDialog').is_visible()
    help_text=await page.locator('#howToPlayDialog').inner_text()
    assert '整除' in help_text and '保持 Combo！' in help_text
    assert '12 ÷ 3 = 4' in help_text and '3 × 12 = 36' in help_text
    assert 'FEVER' not in help_text and 'INFERNO' not in help_text
    await page.locator('#howToPlayClose').click()
    assert not await page.locator('#howToPlayDialog').is_visible()
    await page.locator('#languageSelect').select_option('en-GB')
    assert await page.locator('#cityDetail').get_attribute('aria-label') == 'CHOOSE YOUR RACE'
    assert await page.locator('[data-i18n="intro.pickRace"]').text_content() == '🌸 0/10 · 12 hits · ≥70%'
    assert await page.locator('#cityEventRange').text_content() == '🌸 or 🥉 to pass'
    assert await page.locator('.city-stop').first.locator('.city-name').text_content() == 'TOKYO'
    assert await page.locator('#howToPlayBtn').text_content()=='How to play'
    await page.locator('#howToPlayBtn').click()
    help_text=await page.locator('#howToPlayDialog').inner_text()
    assert 'World Marathon Tour team!' in help_text and 'Keep your combo growing!' in help_text
    assert '12 ÷ 3 = 4' in help_text and '3 × 12 = 36' in help_text
    assert 'FEVER' not in help_text and 'INFERNO' not in help_text
    await page.locator('#howToPlayClose').click()
    await page.locator('#startBtn').click()
    await page.wait_for_timeout(1900)
    dims=await page.evaluate('''() => ({
      tray:document.querySelector('.game-control-strip').getBoundingClientRect().bottom,
      viewport:window.visualViewport.height,
      width:document.querySelector('#sceneShell').getBoundingClientRect().width,
      time:document.querySelector('#hudTime').textContent
    })''')
    # Canvas object is not serializable; only inspect the primitive values.
    assert not errors, (width,height,errors)
    assert dims['width']>0
    assert dims['tray']<=dims['viewport']+3,(width,height,dims)
    hud=await page.evaluate("""() => {
      const b=document.querySelector('.scoreboard');
      const pause=document.querySelector('#pauseBtn');
      const restart=document.querySelector('#restartBtn');
      const bb=b.getBoundingClientRect(),p=pause.getBoundingClientRect(),r=restart.getBoundingClientRect();
      return {scroll:b.scrollWidth,client:b.clientWidth,right:p.right,edge:bb.right,
        pauseWidth:p.width,restartWidth:r.width};
    }""")
    assert hud['scroll']<=hud['client']+2,(width,height,hud)
    assert hud['right']<=hud['edge']+2,(width,height,hud)
    assert hud['pauseWidth']>=38 and hud['restartWidth']>=38,(width,height,hud)

    # Without changing the canvas size, the complete in-game stack should
    # share any leftover height between its top and bottom margins.
    margins=await page.evaluate("""() => {
      const screen=document.querySelector('#gameScreen');
      const parts=[screen.querySelector('.scoreboard'),
                   document.querySelector('#comboPanel'),
                   document.querySelector('#sceneShell'),
                   screen.querySelector('.game-control-strip')];
      const bounds=screen.getBoundingClientRect();
      const first=parts[0].getBoundingClientRect();
      const last=parts[parts.length-1].getBoundingClientRect();
      return {top:first.top-bounds.top,bottom:bounds.bottom-last.bottom,
              align:getComputedStyle(screen).justifyContent};
    }""")
    assert margins['align']=='center',(width,height,margins)
    if width <= height and (margins['top']>3 or margins['bottom']>3):
        assert abs(margins['top']-margins['bottom'])<=4,(width,height,margins)

    speeds=await page.evaluate('''() => {
      const g=window.SnackDashDebug.getGame(), old=[g.fever,g.inferno];
      const out=[ [false,false], [true,false], [true,true] ].map(([f,i])=>{
        g.fever=f;g.inferno=i;
        return [0,1,2,3,4,5].map(successes=>g.traffic.speed({baseSpeed:1,successes}));
      });
      [g.fever,g.inferno]=old;return out;
    }''')
    assert speeds==[[1,3,5,8,10,10],[2,4,6,9,11,11],[3,6,8,10,12,12]],speeds

    # Regression: the tray tap changes the hand immediately and confirms the
    # swap AT THE VOLUNTEER'S HAND, without a SWAPPED text effect. The view
    # and touch zones remain identical on narrow and tall phones.
    before=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      return {held:g.supplies.held.number,tray:g.supplies.queue[0].number,
              phase:g.phase};
    }""")
    assert before['phase']=='playing',(width,height,before)
    scene=await page.locator('#scene').bounding_box()
    await page.mouse.click(scene['x']+scene['width']*(50/390),
                           scene['y']+scene['height']*(89/700))
    after=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      return {held:g.supplies.held.number,tray:g.supplies.queue[0].number,
              cue:g.swapCue && {...g.swapCue},
              swapLabel:g.effects.some(e=>e.text==='SWAPPED!')};
    }""")
    assert after['held']==before['tray'],(width,height,before,after)
    assert after['tray']==before['held'],(width,height,before,after)
    assert after['cue'] is not None and after['cue']['number']==before['tray'],after
    assert not after['swapLabel'],after

    # A second tap during the cue resets it instead of queuing a long effect.
    await page.mouse.click(scene['x']+scene['width']*(122/390),
                           scene['y']+scene['height']*(89/700))
    next_cue=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      return {cue:g.swapCue && {...g.swapCue},held:g.supplies.held.number};
    }""")
    assert next_cue['cue'] and next_cue['cue']['number']==next_cue['held'],next_cue
    assert next_cue['cue']['mode']=='normal',next_cue

    # The same hand-centered visual burst switches its theme in Fever/Inferno.
    # Force only the mode flags; all actual swap and touch logic stays intact.
    for mode in ('fever','inferno'):
        effect=await page.evaluate("""(mode) => {
          const g=window.SnackDashDebug.getGame();
          g.fever=true;g.inferno=mode==='inferno';
          const swapOk=g.trySwap(50,89);
          if(swapOk)g.draw(); // Exercise all Canvas burst paths.
          return {swapOk,mode:g.swapCue && g.swapCue.mode,number:g.supplies.held.number};
        }""",mode)
        assert effect['swapOk'] and effect['mode']==mode,(width,height,effect)
    assert not errors,(width,height,errors)

    # Immediate throw is allowed: the visual cue cannot lock input.
    can_throw=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      const r=g.runners.find(r=>g.onScreen(r) && r.y>120 && r.y<600);
      if(!r)return false;
      g.tryThrow(g.runnerX(r), r.y+5);
      return !!g.throwing && g.swapCue===null;
    }""")
    assert can_throw,(width,height,"swap cue blocked an immediate throw")
    assert not errors,(width,height,errors)
    await page.close()


async def check_fullscreen_flow(browser):
    """Automatic fullscreen keeps portrait orientation without manual buttons."""
    page=await browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
    await page.evaluate("""() => {
      const state={requests:0,active:false};
      window.__portraitCalls=[];
      Object.defineProperty(screen.orientation,'lock',{configurable:true,
        value:mode=>{window.__portraitCalls.push(mode);return Promise.resolve();}
      });
      Object.defineProperty(document,'fullscreenElement',{
        configurable:true,get:()=>state.active?document.documentElement:null
      });
      document.documentElement.requestFullscreen=()=>{
        state.requests++;state.active=true;
        document.dispatchEvent(new Event('fullscreenchange'));
        return Promise.resolve();
      };
      window.__fullscreenTest=state;
    }""")
    assert await page.locator('#menuFullscreenBtn').count()==0
    assert await page.locator('#gameFullscreenBtn').count()==0
    await page.locator('#startBtn').click()
    state=await page.evaluate("({...window.__fullscreenTest})")
    assert state=={'requests':1,'active':True},state
    assert 'portrait' in await page.evaluate('window.__portraitCalls')
    await page.locator('#restartBtn').click()
    assert await page.evaluate("({...window.__fullscreenTest})")==state
    await page.locator('#levelsBtn').click()
    assert await page.evaluate("({...window.__fullscreenTest})")==state
    assert await page.locator('#menuScreen').is_visible()
    await page.locator('#startBtn').click()
    assert await page.evaluate("({...window.__fullscreenTest})")==state
    assert not errors,errors
    await page.close()


def full_tour_fixture():
    """Keep exercising future-city gameplay and invitations separately."""
    return HTML.with_name('full-tour.html').read_text(encoding='utf-8')


async def check_seoul(browser):
    """Play all ten Seoul races with real matches on a ten-stamp Tokyo save."""
    page = await browser.new_page(viewport={'width':420, 'height':912})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    await page.goto(HTML.as_uri())
    await page.evaluate("""Object.keys(localStorage).filter(k=>k.startsWith('snackDashSaveV3:')).forEach(k=>localStorage.removeItem(k));
      localStorage.setItem('snackDashSaveV2',JSON.stringify({
        best:Object.fromEntries(Array.from({length:10},(_,i)=>[i+1,1000])),sound:false
    }))""")
    await page.reload()
    assert await page.evaluate('i=>TourModes.art.preload(i)', 1)
    assert await page.locator('#cityInvitationName').inner_text()=='SEOUL'
    await page.locator('#cityInvitationVisit').click()
    # Sample both dashes before runners or UI can obscure the road.
    await page.evaluate("""() => {
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.canvas.width=780;ctx.canvas.height=1400;ctx.scale(2,2);
      const plate=document.createElement('canvas');
      plate.width=979;plate.height=1606;
      const images={seoul_normal:plate,seoul_fever:plate,seoul_inferno:plate};
      let bursts=0, reduced=false;
      const scene=createSeoulScene({ctx,images,firework:()=>bursts++,festivalTime:g=>g.sceneTime||0,reducedMotion:()=>reduced});
      const foreground=(combo,motion,seconds)=>{
        ctx.clearRect(0,0,390,700);
        scene.foreground({fever:combo>=5,inferno:combo>=10,sceneTime:seconds},motion,[]);
        return ctx.canvas.toDataURL();
      };
      // A missing plate must leave the lights and fireworks independent
      // of both the illustration and the generic city spotlights.
      // Drifting envelopes cannot be tested at one fixed pixel.
      const litBank=()=>ctx.getImageData(0,600,112,100).data.some((v,i)=>i%4===3 && v>90);
      const degraded=createSeoulScene({ctx,images:{},firework:()=>bursts++,festivalTime:()=>1,reducedMotion:()=>false});
      let roads=0;
      degraded.street({inferno:true},()=>roads++);
      if(roads!==1 || !bursts || !litBank())
        throw Error('Missing Seoul fallback lights');
      bursts=0;
      const points=[];
      // Track only glowing paper sprites, excluding the ferry and willow.
      const draw=ctx.drawImage.bind(ctx);
      ctx.drawImage=(image,...args)=>{
        if(image.width===192 && ctx.globalCompositeOperation==='screen'){
          const m=ctx.getTransform();
          points.push([m.e/2,m.f/2]);
        }
        draw(image,...args);
      };
      const flights=time=>{
        points.length=0;
        scene.street({fever:true,sceneTime:time});
        return points.slice(0,18);
      };
      const a=flights(0), b=flights(1);
      for(let i=0;i<18;i+=6){
        if(a.slice(i,i+6).filter((v,j)=>b[i+j][1]<v[1]-5).length<4)
          throw Error('River lantern group did not rise');
      }
      ctx.drawImage=draw;
      const clear=foreground(0,'full',0);
      for (reduced of [false,true]) {
        for (const mode of ['gentle','full','off']) {
          for (const combo of [5,7,9]) {
            if(foreground(combo,mode,0)!==clear || foreground(combo,mode,1)!==clear)
              throw Error('Fever must keep the road clear');
          }
          const frame=foreground(10,mode,0);
          if(mode==='off' ? frame!==clear : frame===clear || frame===foreground(10,mode,1))
            throw Error('Wrong Inferno foreground for '+mode);
        }
      }
      for (const combo of [0,5,10]) {
        ctx.clearRect(0,0,390,700);
        scene.street({combo,fever:combo>=5,inferno:combo>=10});
        if((bursts>0)!==(combo>=10)) throw Error('Wrong firework mode');
        const lamp=litBank();
        if(lamp!==(combo>=5)) throw Error('Wrong riverside lantern mode');
        for (let n=0;n<=20;n++){
          const y=350*(3**(n/20)-1);
          for(const [a,b] of [[316,44],[350,228]]){
            const x=a+(b-a)*y/700;
            const alpha=ctx.getImageData(Math.floor(x*2),Math.min(1399,Math.floor(y*2)),1,1).data[3];
            if(alpha<100) throw Error('Missing divider at '+x+','+y);
          }
        }
      }
    }""")
    await page.emulate_media(reduced_motion='reduce')
    for event in range(1,11):
        await page.locator('#profileBtn').click()
        await page.locator('#tokyoStaff button').nth(event%2).click()
        await page.locator('#profiles form button').click()
        await page.locator('.level-tile').nth(event-1).click()
        await page.locator('#startBtn').click()
        if event == 1:
            await page.locator('#pauseBtn').click()
            assert await page.locator('#festivalMotion').count()==0
            await page.locator('#pauseBtn').click()
            await page.emulate_media(reduced_motion='no-preference')
        await page.evaluate("""event=>{
          const g=SnackDashDebug.getGame();
          if(g.config.level!==10+event) throw Error('Wrong Seoul race');
          g.phase='playing'; g.draw();
          if(event===1){
            g.fever=g.inferno=true;
            g.sceneTime=1; // First firework reaches its exact end phase (1.85).
            g.draw();
            g.fever=g.inferno=false;
          }
          const first=g.supplies.queue[0];
          if(!g.trySwap(50,30)||g.supplies.held!==first)throw Error('Tray exchange');
          for(let k=1;k<=12;k++){
            const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
            if(!r) throw Error('No match');
            g.tryThrow(g.runnerX(r),r.y);
            if(g.throwing?.runnerId!==r.id)throw Error('Missed target');
            for(const dt of [.06,.13,.25,.47]){
              g.sceneTime+=dt; g.tickThrow(dt); g.draw();
            }
            if(g.combo!==k || !!g.fever!==(k>=5) || !!g.inferno!==(k>=10))throw Error('Combo '+k);
          }
          g.finish();g.showResults(true);
        }""",event)
        assert await page.locator('#resultPrimary').get_attribute('data-next') == (str(11+event) if event<10 else '')
        await page.locator('#backBtn').click()
        if event == 9:
            assert await page.locator('#cityInvitationOverlay').is_hidden()
        if event == 10:
            assert await page.locator('#cityInvitationOverlay').is_hidden()
            assert await page.locator('.edition').get_attribute('data-city')=='1'
            await page.locator('.newsNext').click()
            assert await page.locator('#cityInvitationName').inner_text()=='LONDON'
            await page.locator('#cityInvitationVisit').click()
            await page.locator('.city-stop').nth(1).click()
    await page.reload()
    assert await page.evaluate('SnackDashDebug.getSelectedCity()') == 1
    assert await page.locator('#progressBadge').inner_text()=='20 / 50'
    assert await page.locator('.city-stop').nth(2).is_enabled()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert not errors,errors
    await page.close()


async def check_london(browser):
    """A real 10+10 save opens Regent Street. Exercise cels, cloth and spotlights."""
    page=await browser.new_page(viewport={'width':390,'height':844})
    await page.add_init_script("window.requestAnimationFrame=()=>0")
    await page.goto(HTML.as_uri())
    await page.evaluate("""() => {
      const best={};
      for(let i=1;i<=10;i++) best[i]=best[i+10]=1000;
      Object.keys(localStorage).filter(k=>k.startsWith('snackDashSaveV3:')).forEach(k=>localStorage.removeItem(k));
      localStorage.setItem('snackDashSaveV2',JSON.stringify({
        best, invitationsAcknowledged:[1], sound:false
      }));
    }""")
    await page.reload()
    assert await page.evaluate('i=>TourModes.art.preload(i)', 2)
    assert await page.locator('#cityInvitationName').inner_text()=='LONDON'
    await page.evaluate("document.querySelector('#cityInvitationVisit').click()")
    for event in range(10):
        # Device settings must not alter crowd movement or the throw.
        await page.emulate_media(reduced_motion='reduce' if event==1 else 'no-preference')
        await page.evaluate("""event=>{
          document.querySelectorAll('#tokyoStaff button')[event%2].click();
          document.querySelectorAll('.level-tile')[event].click();
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();
          if(g.config.level!==21+event)throw Error('London race selection');
          g.phase='playing';g.goFlash=0;
          const c=document.querySelector('#scene').getContext('2d');
          // Inspect the foreground canvas as well as the final screen. A
          // runner sprite also appears in the shadow mask before its body.
          const proto=CanvasRenderingContext2D.prototype;
          const draw=proto.drawImage, text=c.fillText;
          const normalGestures=new Set(), flagSizes=new Set(), athletes=new Set();
          const adults=new Set(), children=new Set();
          let portraits;
          let poses, flags, lamps, fish, angel, front, fishLayer, mesh, layers, flightX, beamLayer;
          const fabrics=new Set();
          const footTracks=new Map([[65,[]],[84,[]],[105,[]]]);
          let staffHeight, neighbourHeight, frontFans, overTable;
          const unit=c.canvas.width/390;
          const feverGestures=new Set();
          let feverFlags=0;
          proto.drawImage=function(img,...a){
            if(img.width===768 && img.height===768){
              poses.push(a[0]);
              adults.add(a[1]);
              const m=this.getTransform();
              if(this===c){
                if(a[1]===384 && m.f/unit>220 && m.f/unit<400)throw Error('Duplicate purple spectator near booth');
                footTracks.get(Math.round(m.e/unit))?.push(m.f/unit);
              }
              if(this!==c){
                front=this.canvas;
                frontFans++;
                if(m.e>this.canvas.width*.2)throw Error('Unexpected near right flag bearer');
              } else if(m.f/unit>223 && m.f/unit<275) {
                neighbourHeight=Math.hypot(m.c,m.d)*a[7]/unit;
              }
            }
            if(this===c && img.width===720 && [800,1600].includes(img.height) && a[2]===180 && a[3]===200){
              portraits++;
              children.add(img.height+':'+a[1]);
            }
            if(img.width===240 && img.height===120){
              const m=this.getTransform();
              flags.push(m.b);
              fabrics.add(img);
              if(this!==c){
                // The foreground flag should cross the table apron.
                const k=this.canvas.width/390;
                const top=m.f/k, bottom=top+m.d*a[7]/k;
                if(m.e/k>=75 && m.e/k<=108 && top<309 && bottom>286)overTable=true;
              }
              flagSizes.add(Math.round(a[7]));
            }
            const span=()=>this.getTransform().a*img.width/this.canvas.width;
            if(img.width===960 && img.height===320 && this===c){
              const m=this.getTransform();
              if((m.f+m.d*img.height)/unit>108)throw Error('Angel outside sky');
              angel=Math.max(angel,span());
            }
            if(img.width===600 && img.height<300 && this.canvas.width!==600){
              fishLayer=this.canvas;
              mesh=img;
              const m=this.getTransform();
              if(m.f*390/this.canvas.width<410)throw Error('Fish outside near field');
              fish=Math.max(fish,span());
            }
            if(this.canvas.width===216 && this.canvas.height===100 && img.width!==1152)
              athletes.add(img);
            if(img.width===160 && img.height===160 && a[2]>60 && a[2]<180)lamps++;
            if(img.width===160 && img.height===256)beamLayer=this.canvas;
            if(this===c){
              if(img===beamLayer){layers.push('shaft');beamLayer=null;}
              if(img.width===1152 && img.height===768){
                const m=c.getTransform();
                if(!layers.includes('staff'))staffHeight=Math.hypot(m.c,m.d)*a[7]/unit;
                layers.push('staff');
              }
              if(a[0]===58 && a[1]===235 && a[2]===92 && a[3]===101)layers.push('table');
              if(athletes.has(img))layers.push('runner');
              if(img.width===1792 && a[1]>=1536){
                const m=c.getTransform(), unit=c.canvas.width/390;
                if(Math.hypot(m.a,m.b)*Math.max(a[2],a[3])/unit>40){
                  layers.push('flight');
                  flightX=m.e/unit;
                }
              }
              if(img===front)layers.push('front');
            }
            draw.call(this,img,...a);
          };
          c.fillText=function(value,x,y,...args){
            if(value==='Layer check')layers.push('reply');
            if(c.textBaseline==='alphabetic' && x===0 && /^[0-9]+$/.test(value)){
              if(c.getTransform().f/unit<110)throw Error('Bib above skyline');
              layers.push('bib');
            }
            text.call(c,value,x,y,...args);
          };

          try {
            for(let k=0;k<=10;k++){
              const samples=[], gestures=[];
              for(const dt of [.07,.36]){
                g.sceneTime+=dt;
                adults.clear();children.clear();portraits=0;
                fabrics.clear();frontFans=0;overTable=false;staffHeight=neighbourHeight=0;
                poses=[];flags=[];lamps=fish=angel=0;flagSizes.clear();layers=[];athletes.clear();
                g.draw();
                if(poses.length!==4 || adults.size!==4 || portraits!==12 || children.size!==12)
                  throw Error('Expected sixteen different London spectators '+[poses.length,adults.size,children.size]);
                if(!poses.length || !!flags.length!==(k>=5) || !!fish!==(k>=10))
                  throw Error('Unexpected crowd, flags or lantern at '+k);
                if(!neighbourHeight || staffHeight<neighbourHeight || staffHeight>1.21*neighbourHeight)
                  throw Error('London staff scale '+staffHeight+'/'+neighbourHeight);
                if(k>=5 && (frontFans!==1 || !overTable))
                  throw Error('Foreground flag misses table '+frontFans+' '+overTable);
                const order=['staff','table','runner',...(k===10?['shaft']:[]),...(k>=5?['front']:[]),'bib'];
                if(order.some((name,i)=>!layers.includes(name) ||
                   (i && layers.lastIndexOf(order[i-1])>=layers.indexOf(name))))
                  throw Error('London layer order at '+k+' '+layers.join(','));
                if(k<5)normalGestures.add(poses.join(','));
                if(k===5 && normalGestures.size<3)throw Error('Static Normal spectators');
                if(k===10 && fishLayer!==front)throw Error('Fish outside foreground');
                if(k===10 && lamps<12)throw Error('Missing light pools');
                if(k===10 && (fish<.8 || angel<.5))
                  throw Error('Lanterns must span the street');
                if(k===10 && (fabrics.size<4 || flagSizes.size<7))throw Error('Uniform flag sizes');
                if(k>=5 && k<10){
                  feverGestures.add(poses.join(','));
                  feverFlags=flags.length;
                }
                if(k===10 && (flags.length<=feverFlags || feverGestures.size<2))
                  throw Error('Missing flag escalation or static Fever spectators');
                gestures.push(poses.join(','));
                samples.push(JSON.stringify(flags));
              }
              if(k===10 && gestures[0]===gestures[1])throw Error('Static crowd');
              if(k>=5 && samples[0]===samples[1])throw Error('Static flag cloth');
              if(k===10)break;
              const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
              g.tryThrow(g.runnerX(r),g.runnerY(r));
              for(const dt of [.06,.13,.25,.47]){g.sceneTime+=dt;g.tickThrow(dt)}
              if(g.combo!==k+1)throw Error('London combo '+k);
            }
            if(event===0){
              // Track independent hops in the nearest three active spectators.
              for(const track of footTracks.values())track.length=0;
              const savedTime=g.sceneTime;
              for(let frame=0;frame<48;frame++){
                g.sceneTime=savedTime+frame/20;
                g.draw();
              }
              g.sceneTime=savedTime;
              const starts=new Set();
              for(const track of footTracks.values()){
                const floor=Math.max(...track);
                const hops=track.map(y=>floor-y>.3?'1':'0').join('');
                if(track.length!==48 || !/01{3,6}0/.test(hops) || hops.includes('1111111'))
                  throw Error('Unexpected hop timing '+hops);
                starts.add(hops.indexOf('01'));
              }
              if(starts.size<2)throw Error('Synchronized crowd');
              // Sample the cached fish, avoiding its transparent outer border.
              // The orange mesh should transmit more light towards the tail.
              const tex=mesh.getContext('2d').getImageData(0,0,mesh.width,mesh.height).data;
              const opacity=(left,right)=>{
                const alpha=[];
                for(let i=3;i<tex.length;i+=4){
                  const x=Math.floor(i/4)%mesh.width;
                  if(x>=left && x<right && tex[i])alpha.push(tex[i]);
                }
                alpha.sort((a,b)=>a-b);
                if(alpha.length<500 || alpha.at(-1)<225)throw Error('Missing bright wire');
                return alpha[Math.floor(alpha.length/2)];
              };
              const body=opacity(110,235), tail=opacity(360,540);
              if(!(tail>0 && tail<body*.7 && body<125))throw Error('Fish opacity '+body+'/'+tail);

              // Freeze the festival clock and move an athlete through the
              // lamp. No pixels of the lamp should follow the runner's jump.
              const runner=g.runners[0];
              const sample=()=>front.getContext('2d').getImageData(420,780,330,370).data;
              Object.assign(runner,{laneIndex:2,targetLaneIndex:2,lane:.67,y:455});
              g.draw();
              const grounded=sample();
              runner.joyJumpTimer=.42;
              runner.joyJumpHeight=54;
              g.draw();
              if(!grounded.some(v=>v) || sample().some((v,i)=>v!==grounded[i]))
                throw Error('Jump changes foreground lantern');
              runner.joyJumpTimer=0;
            }
            // A near left-lane throw must clear the face on its way out,
            // then travel under the flag and every number plate.
            const target=g.runners[0];
            Object.assign(target,{laneIndex:0,targetLaneIndex:0,lane:-.67,y:540,number:g.supplies.held.number});
            g.draw();
            g.tryThrow(g.runnerX(target),g.runnerY(target));
            g.sceneTime+=.20;
            g.tickThrow(.20);
            g.effects.push({kind:'athleteReaction',reaction:{text:'Layer check',nativeLanguage:'en'},
              x:g.runnerX(target),y:g.runnerY(target),runnerId:target.id,age:.55,life:1.12});
            layers=[];
            g.draw();
            if(layers.indexOf('flight')<=layers.lastIndexOf('runner') ||
               layers.lastIndexOf('flight')>=layers.indexOf('front') || flightX<137)
              throw Error('London flight '+flightX+' '+layers.join(','));
            if(layers.indexOf('reply')<0 || layers.indexOf('reply')>=layers.indexOf('bib'))
              throw Error('Speech over bib '+layers.join(','));
          } finally {proto.drawImage=draw;c.fillText=text}
          // Complete the flight and follow an individual around Regent Street.
          g.tickThrow(.8);
          g.fever=event%3>0;g.inferno=event%3===2;
          const seen=new Set(g.runners);
          let lead, row, prev, numbered=false;
          for(let step=0;step<420;step++){
            g.sceneTime+=.05;
            g.tickRunners(.05);
            if(g.approach.length>2 || g.runners.some(r=>!seen.has(r)))
              throw Error('London runner bypassed the bend');
            for(const r of g.approach){
              if(!seen.has(r) && (r.number!=null || g.runnerX(r)<330 || g.runnerY(r)>106))
                throw Error('London runner appeared too close');
              seen.add(r);
            }
            if(!lead && g.approach.length){
              lead=g.approach[0];row=lead.gateRow;
              g.draw();
            }
            if(!lead)continue;
            const point=[g.runnerX(lead),g.runnerY(lead)];
            if(prev && (point[1]<=prev[1] || Math.hypot(point[0]-prev[0],point[1]-prev[1])>12))
              throw Error('London runner stalled or jumped');
            prev=point;
            if(lead.y<0 && lead.number!=null && !numbered){
              if(g.onScreen(lead))throw Error('London distant bib is already selectable');
              numbered=true;g.draw();
            }
            if(g.runners.includes(lead))break;
          }
          if(!numbered || !g.runners.includes(lead) || lead.gateRow!==row || !g.onScreen(lead))
            throw Error('London bend handoff failed');
          g.draw();
          document.querySelector('#levelsBtn').click();
        }""",event)
    await page.close()


async def check_berlin(browser):
    """Ten London stamps unlock Berlin. Check both wardrobes and race controls."""
    page=await browser.new_page(viewport={'width':390,'height':844})
    await page.add_init_script("window.requestAnimationFrame=()=>0")
    await page.goto(HTML.as_uri())
    await page.evaluate("""() => {
      const best={};
      for(let i=21;i<=29;i++)best[i]=1000;
      Object.keys(localStorage).filter(k=>k.startsWith('snackDashSaveV3:')).forEach(k=>localStorage.removeItem(k));
      localStorage.setItem('snackDashSaveV2',JSON.stringify({
        best,unlockedCities:3,invitationsAcknowledged:[1,2],sound:false
      }));
    }""")
    await page.reload()
    assert await page.locator("#cityInvitationOverlay").is_hidden()
    await page.evaluate("""() => {
      const save=SnackProfile.load();
      save.best[30]=1000;save.stamps.push(30);
      SnackProfile.save(save);
    }""")
    await page.reload()
    assert await page.evaluate('i=>TourModes.art.preload(i)', 3)
    assert await page.locator('#cityInvitationName').inner_text()=='BERLIN'
    await page.evaluate("document.querySelector('#cityInvitationVisit').click()")
    for event in range(10):
        await page.evaluate("""event=>{
          document.querySelectorAll('#tokyoStaff button')[event%2].click();
          document.querySelectorAll('.level-tile')[event].click();
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();
          if(g.config.level!==31+event)throw Error('Berlin race selection');
          // Draw after the first update so the negative-ID gate runner is cast.
          g.update(1/60);
          for(let i=0;i<360 && !g.approach.length;i++)g.update(.05);
          const lead=g.approach[0];
          if(!lead || lead.id>=0 || lead.y>-45 || lead.number!=null)
            throw Error('Berlin must start behind the gate without a bib');
          const canvas=document.querySelector('#scene').getContext('2d');
          const measure=canvas.measureText;
          canvas.measureText=function(text){
            if(String(text)==='undefined')throw Error('Unassigned Berlin bib measured');
            return measure.call(this,text);
          };
          try {g.draw()} finally {canvas.measureText=measure}
          // Force an early exit before a number is available.
          const seen=new Set(g.runners),row=lead.gateRow;
          g.runners[0].bibGone=true;
          g.retireExitedRunners();
          for(let step=0;step<360 && !g.runners.includes(lead);step++){
            const y=lead.y;
            for(const r of g.approach)seen.add(r);
            g.update(.05);
            if(g.approach.length>2 || g.runners.some(r=>!seen.has(r)))
              throw Error('Berlin bypassed approach');
            if(lead.y<=y || lead.y-y>6 || lead.gateRow!==row)
              throw Error('Berlin gate discontinuity');
          }
          if(!g.runners.includes(lead)||!Number.isFinite(lead.number)||lead.y<0)
            throw Error('Berlin gate handoff');
          g.draw();
          g.phase='playing';
          const c=document.querySelector('#scene').getContext('2d'),draw=c.drawImage;
          const rows=new Set(),plates=new Set();
          c.drawImage=function(img,...a){
            if(img.width===960 && img.height===640)rows.add(a[0]+','+a[1]);
            if(img.width===1671 && img.height===941)plates.add(a[0]);
            return draw.call(this,img,...a);
          };
          try {
            for(const combo of [0,5,8,9,10,15,20,25,30,40,50,0]){
              Object.assign(g,{combo,fever:combo>=5,inferno:combo>=10});
              g.sceneTime+=1;g.draw();
            }
            if(plates.size!==3 || ![0,320,640].every(x=>rows.has(x+','+320*(event%2))))
              throw Error('Berlin scene or costume missing');
            if(!g.trySwap(50,25))throw Error('Berlin tray');
            // The gate exercise advances the whole field. Keep the centre
            // tap unambiguous: a visible bib wins over a departing head.
            const r=g.runners[0];
            for(const other of g.runners.slice(1))other.y=Math.min(other.y,440);
            for(const other of g.departing)other.lane=-.67;
            r.y=645;r.lane=0;r.laneIndex=r.targetLaneIndex=1;
            g.draw();
            if(event%2)g.tryThrow(g.runnerX(r),g.runnerY(r));
            r.y=740;g.retireExitedRunners();g.draw();
            if(g.runners.includes(r)||!g.departing.includes(r)||!g.onScreen(r))
              throw Error('Berlin bib must release its slot before the body exits');
            if(!(event%2))g.tryThrow(g.runnerX(r),688);
            if(g.throwing?.runnerId!==r.id)throw Error(`Berlin race ${event+1}: expected ${r.id}, selected ${g.throwing?.runnerId}`);
            g.tickThrow(.2);g.draw();g.tickThrow(.23);g.draw();
            if(!g.throwing.hit)throw Error('Berlin impact');
          } finally {c.drawImage=draw}
          document.querySelector('#levelsBtn').click();
        }""",event)
    await page.close()


async def check_five_city_release(browser):
    page = await browser.new_page(viewport={'width':390,'height':844})
    await page.goto(HTML.as_uri())
    assert await page.locator('.city-stop:enabled').count()==1
    assert await page.locator('.city-stop.upcoming .city-status').all_text_contents()==['COMING SOON']*5
    await page.locator('#languageSelect').select_option('zh-Hans')
    assert await page.locator('.city-stop.upcoming .city-status').all_text_contents()==['即将开放']*5
    await page.evaluate("""() => {
      const best = {11:1042};
      for (let n=1;n<=9;n++) best[n]=1000;
      Object.keys(localStorage).filter(k=>k.startsWith('snackDashSaveV3:')).forEach(k=>localStorage.removeItem(k));
      localStorage.setItem('snackDashSaveV2', JSON.stringify({
        selectedCity:4,unlockedCities:5,best,invitationsAcknowledged:[1,2,3,4]
      }));
    }""")
    await page.reload()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.evaluate('SnackDashDebug.getSelectedCity()') == 4
    await page.locator('.city-stop').nth(1).click()
    assert await page.locator('#progressBadge').inner_text()=='10 / 50'
    await page.locator('.level-tile').nth(9).click()
    await page.locator('#startBtn').click()
    await page.evaluate("""() => {
      const g=SnackDashDebug.getGame();
      g.score=1000;g.finish();g.showResults(true);
    }""")
    # Clearing Seoul 10 first gives the paper without unlocking another city.
    assert await page.locator('#resultPrimary').get_attribute('data-action')=='passport'
    await page.locator('#resultPrimary').click()
    assert await page.locator('.edition').get_attribute('data-city')=='1'
    await page.locator('.newsNext').click()
    await page.locator('#startBtn').click()
    await page.evaluate('''() => {
      const g=SnackDashDebug.getGame();
      g.score=1000;g.finish();g.showResults(true);
    }''')
    assert await page.locator('#resultPrimary').get_attribute('data-next')=='12'
    await page.locator('#backBtn').click()
    assert await page.locator('.edition').count()==0
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.locator('#progressBadge').inner_text()=='11 / 50'
    saved = await page.evaluate("SnackProfile.load()")
    assert saved['best']['11']==1042 and saved['unlockedCities']==5
    assert saved['invitationsAcknowledged']==[1,2,3,4]
    await page.evaluate('SnackDashDebug.setDebug(true)')
    assert await page.locator('.city-stop:disabled').count()==5
    await page.locator('.city-stop').nth(4).click()
    await page.locator('#startBtn').click()
    await page.evaluate("""() => {
      const g=SnackDashDebug.getGame();
      if(g.config.level!==41 || !g.entryPack)throw Error('Amsterdam bridge missing');
      for(const combo of [0,5,15]){
        Object.assign(g,{combo,fever:combo>=5,inferno:combo>=10});
        g.draw();
      }
      if(g.runners.some(r=>!Number.isFinite(g.runnerX(r)+g.runnerY(r))))
        throw Error('Amsterdam projection');
    }""")
    await page.close()


async def check_city_invitation(browser):
    # Give the otherwise self-contained HTML a stable localStorage origin
    # without hosting or making any network request.
    context=await browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1)
    await context.route('https://snackdash.example/**',lambda route: route.fulfill(
        status=200,content_type='text/html',body=full_tour_fixture()))
    page=await context.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.goto('https://snackdash.example/')
    assert await page.locator('#cityInvitationOverlay').is_hidden()

    # Nine wins should never make the next city available.
    await page.evaluate("""() => {
      const saved=window.SnackDashDebug.getPrefs();
      for(let i=2;i<=10;i++){saved.best[i]=1000;saved.stamps.push(i);}
      window.SnackDashDebug.reconcileCityUnlocks();
    }""")
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==1
    assert await page.locator('#cityInvitationOverlay').is_hidden()

    # The tenth win is recorded during gameplay, but the result is about the
    # race alone. The new city is committed and announced on menu entry.
    await page.locator('#startBtn').click()
    await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      g.score=1000;
      g.finish();
      g.showResults(true);
    }""")
    assert 'CITY UNLOCKED' not in await page.locator('#resultHeading').inner_text()
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==1
    await page.locator('#backBtn').click()
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==2
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert 'Sumo' in await page.locator('.edition h2').inner_text()
    assert await page.evaluate('window.SnackDashDebug.getPendingInvitation()') is None
    await page.reload()
    assert await page.locator('.edition').is_visible()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    await page.locator('.newsPlay').click()
    assert await page.locator('.bossStage').is_visible()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    await page.locator('.bossHud button').first.click()
    assert await page.locator('#cityInvitationOverlay').is_visible()
    assert await page.locator('#cityInvitationName').inner_text()=='SEOUL'
    assert 'Seoul Marathon Organising Committee' in await page.locator('#cityInvitationText').inner_text()
    assert await page.evaluate('window.SnackDashDebug.getPendingInvitation()')==1
    await page.locator('#cityInvitationLater').click()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==2
    state=await page.evaluate("""() => SnackProfile.load()""")
    assert state['unlockedCities']==2 and 1 in state['invitationsAcknowledged'],state
    assert all(state['best'][str(i)]>=1000 for i in range(1,11))

    # Reload keeps the city unlocked but does not repeat a read postcard.
    await page.reload()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==2
    # Save the last win without returning to the menu.
    await page.evaluate('''() => {
      const d=SnackProfile.load();
      for(let i=11;i<=20;i++){d.best[i]=1000;d.stamps.push(i);}
      d.selectedCity=1;
      if(!SnackProfile.save(d))throw Error('Failed to seed second city');
    }''')
    await page.close()
    page=await context.new_page()
    await page.goto('https://snackdash.example/')
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==3
    assert await page.locator('#cityInvitationOverlay').is_visible()
    assert await page.locator('#cityInvitationName').inner_text()=='LONDON'
    await page.reload()
    assert await page.locator('#cityInvitationOverlay').is_visible(), 'unacknowledged invitation should survive reopening'
    await page.locator('#cityInvitationVisit').click()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.locator('#cityTitle').inner_text()=='LONDON'
    await page.reload()
    assert await page.locator('#cityInvitationOverlay').is_hidden()
    assert await page.evaluate('window.SnackDashDebug.getUnlockedCities()')==3
    assert not errors,errors
    await context.close()



async def check_city_mode_rendering(browser):
    """Exercise every city with normal / Fever / Inferno Canvas paths."""
    page=await browser.new_page(viewport={'width':414,'height':896},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(full_tour_fixture(),wait_until='load')
    mode_picker=page.locator('#debugModeSelect')
    assert not await mode_picker.is_visible()
    # The built-in debug code opens all city choices without changing saves.
    for race in [1,9,8,6]:
        await page.locator('.level-tile').nth(race-1).click()
    assert await page.locator('.city-stop.open').count()==10
    assert await mode_picker.is_visible()
    assert await mode_picker.input_value()=='0'
    paints=[]
    for city in range(10):
        combo=(5,10,0)[city%3]
        await mode_picker.select_option(str(combo))
        await page.locator('.city-stop').nth(city).click()
        assert not await page.locator('#tokyoStaff').is_visible()
        await page.locator('#startBtn').click()
        assert await page.evaluate("() => {const g=SnackDashDebug.getGame();return [g.combo,g.maxCombo,g.fever,g.inferno]}")==[combo,combo,combo>=5,combo>=10]
        await wait_state_async(page, "TourModes.art.ready()")
        result=await page.evaluate("""(city) => {
          const g=window.SnackDashDebug.getGame();
          if(g.config.cityIndex!==city)throw Error('Wrong city scene');
          g.phase='playing';g.goFlash=0;g.sceneTime=5;
          const colors=[];
          for(const mode of ['normal','fever','inferno']){
            g.fever=mode!=='normal';g.inferno=mode==='inferno';
            g.combo=mode==='normal'?0:mode==='fever'?7:12;
            g.effects=[];
            if(mode!=='normal'){
              g.popEffect({kind:'hitBurst',x:275,y:430,tier:3,mode,life:.5});
              g.popEffect({kind:'score',x:275,y:385,text:'+49',size:34,color:'#ffdd74',life:.5});
            }
            g.syncHUD();g.draw();
            const pix=document.querySelector('#scene').getContext('2d').getImageData(20,340,1,1).data;
            colors.push([...pix]);
          }
          return colors;
        }""",city)
        assert len(result)==3,(city,result)
        paints.append(tuple(result[0]))
        await page.locator('#levelsBtn').click()
    assert not errors,errors
    await page.locator('#exitDebugBtn').click()
    assert not await mode_picker.is_visible()
    assert await mode_picker.input_value()=='0'
    # Verify city-specific character placements and distinct outfit palettes.
    actor_scenes=await page.evaluate("() => [...Array(10)].map((_,i)=>window.SnackDashDebug.getVolunteerScene(i))")
    assert len({c['shirt'] for c in actor_scenes})==10,actor_scenes
    assert len({(c['x'],c['y']) for c in actor_scenes})>=5,actor_scenes
    assert all(abs(c['hand']['x']-(c['x']+38*.64))<.01 for c in actor_scenes)
    assert all(abs(c['hand']['y']-(c['y']-26*.64))<.01 for c in actor_scenes)
    # A wide sample of pavements should not all look identical.
    assert len(set(paints))>=5,paints
    # The player's lower-light setting also suppresses the stage shake.
    await page.locator('#profileBtn').click()
    await page.locator('#lightToggle').click()
    await page.locator('#profiles form button').click()
    await page.locator('.city-stop').nth(0).click()
    await page.locator('#startBtn').click()
    await page.emulate_media(reduced_motion='reduce')
    calm=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      g.phase='playing';g.fever=true;g.inferno=true;
      g.shakeRemaining=.12;g.shakePower=2.7;g.draw();
      return document.getElementById('sceneShell').style.transform;
    }""")
    assert calm=='',calm
    assert not errors,errors
    await page.close()


async def check_athlete_reactions(browser):
    """Athlete speech is native-only, independent of player UI language."""
    page=await browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
    await page.locator('#languageSelect').select_option('zh-Hans')
    await page.locator('#startBtn').click()
    outcome=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame(),matches=window.GameMath.matches;
      const count=()=>g.effects.filter(f=>f.kind==='athleteReaction').length;
      g.phase='playing';
      const before=count();
      g.tryThrow(-40,-40);
      const afterEmptyTap=count();
      const good=g.runners.find(r=>g.onScreen(r)&&matches(g.supplies.held.number,r.number));
      if(!good)throw Error('Missing correct target');
      good.identity={nationality:'KE',nativeLanguage:'sw-KE'};
      g.throwing={runnerId:good.id,supply:g.supplies.held,elapsed:0,hit:false,reloaded:false,feverAtRelease:false};
      g.tickThrow(.42);
      const received=g.effects.filter(f=>f.kind==='athleteReaction').at(-1);
      const thanksCount=g.correct;
      g.throwing=null;
      const bad=g.runners.find(r=>g.onScreen(r)&&!matches(g.supplies.held.number,r.number));
      if(!bad)throw Error('Missing incorrect target');
      bad.identity={nationality:'JP',nativeLanguage:'ja-JP'};
      g.throwing={runnerId:bad.id,supply:g.supplies.held,elapsed:0,hit:false,reloaded:false,feverAtRelease:false};
      g.tickThrow(.42);
      const collided=g.effects.filter(f=>f.kind==='athleteReaction').at(-1);
      g.draw(); // Rendering CJK native speech without translated captions must work.
      const accessible=document.getElementById('runnerReactionText').textContent;
      
      return {
        before,afterEmptyTap,thanksCount,wrongCount:g.wrong,
        thanksEvent:received.reaction.event,thanksNative:received.reaction.text,
        painEvent:collided.reaction.event,painNative:collided.reaction.text,
        nationality:bad.identity.nationality,accessible
      };
    }""")
    assert outcome['before']==outcome['afterEmptyTap']==0,outcome
    assert outcome['thanksCount']==1,outcome
    assert outcome['thanksEvent']=='thanks' and outcome['thanksNative'].startswith('Asante'),outcome
    assert outcome['wrongCount']==1 and outcome['painEvent']=='pain',outcome
    assert outcome['painNative'] in ('痛い！','いたっ！'),outcome
    assert outcome['accessible']==outcome['painNative'],outcome
    assert '哎哟！' not in outcome['accessible'],outcome
    assert not errors,errors
    await page.close()


async def check_localized_canvas(browser):
    """Canvas messages use the UI locale and fit into their fixed panels."""
    page=await browser.new_page(viewport={'width':390,'height':844})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
    await page.locator('#languageSelect').select_option('zh-Hans')
    await page.locator('#startBtn').click()
    observed=await page.evaluate("""() => {
      const g=window.SnackDashDebug.getGame();
      const ctx=document.querySelector('#scene').getContext('2d');
      const original=ctx.fillText.bind(ctx);
      const render=fn=>{
        const drawn=[];
        ctx.fillText=(content,x,y,...rest)=>{
          const text=String(content);
          drawn.push({text,font:ctx.font,
            width:ctx.measureText(text).width*Math.abs(ctx.getTransform().a)});
          original(content,x,y,...rest);
        };
        try{fn();}finally{ctx.fillText=original;}
        return drawn;
      };
      g.phase='playing';g.goFlash=.7;
      const go=render(()=>g.draw()).find(v=>v.text==='开始！');
      g.goFlash=0;g.effects=[];
      g.popEffect({kind:'feverEntry',mode:'fever',textKey:'mode.fever.short',x:195,y:308,life:.6});
      const fever=render(()=>g.draw());
      g.effects=[];
      g.popEffect({kind:'feverEntry',mode:'inferno',textKey:'mode.inferno.short',x:195,y:308,life:.6});
      const inferno=render(()=>g.draw());
      g.effects=[];g.phase='celebrate';g.celebrationTime=.8;
      const celebration=render(()=>g.draw());
      g.score=1000;g.showResults(true);
      return {go,fever:fever.map(v=>v.text),inferno:inferno.map(v=>v.text),
        celebration:celebration.map(v=>v.text),
        result:document.querySelector('#resultKicker').textContent,
        heading:document.querySelector('#resultHeading').textContent,
        staff:window.GameI18n.t('role.staff')};
    }""")
    assert observed['go'] is not None,observed
    assert observed['go']['width']<=170,observed
    assert 'FEVER！' in observed['fever'],observed
    assert 'INFERNO！' in observed['inferno'],observed
    assert '补给站之星！' in observed['celebration'],observed
    assert '补给成功！' in observed['celebration'],observed
    assert observed['result']=='补给成功！',observed
    assert observed['heading']=='优秀补给员！',observed
    assert observed['staff']=='补给员',observed
    assert not errors,errors
    await page.close()


async def assert_selection_fits(page, width, height):
    """No document scrolling or clipped race controls on supported screens."""
    bounds=await page.evaluate("""() => {
      const viewport=window.visualViewport?.height||window.innerHeight;
      const app=document.querySelector('#app'),passport=document.querySelector('#cityDetail');
      const button=document.querySelector('#startBtn').getBoundingClientRect();
      const grid=document.querySelector('#levelGrid').getBoundingClientRect();
      const map=document.querySelector('#cityMap').getBoundingClientRect();
      return {
        viewport,documentHeight:document.documentElement.scrollHeight,
        documentWidth:document.documentElement.scrollWidth,
        width:document.documentElement.clientWidth,
        appHeight:app.scrollHeight,appClientHeight:app.clientHeight,
        top:document.querySelector('.topbar').getBoundingClientRect().top,
        passportBottom:passport.getBoundingClientRect().bottom,
        gridBottom:grid.bottom,startBottom:button.bottom,
        mapBottom:map.bottom,
        cityCount:document.querySelectorAll('#cityMap .city-stop').length
      };
    }""")
    assert bounds['cityCount']==10,(width,height,bounds)
    assert bounds['documentHeight']<=bounds['viewport']+3,(width,height,bounds)
    assert bounds['documentWidth']<=bounds['width']+3,(width,height,bounds)
    assert bounds['appHeight']<=bounds['appClientHeight']+3,(width,height,bounds)
    assert bounds['top']>=-2,(width,height,bounds)
    assert bounds['mapBottom']<=bounds['viewport']+2,(width,height,bounds)
    assert bounds['passportBottom']<=bounds['viewport']+2,(width,height,bounds)
    assert bounds['gridBottom']<=bounds['viewport']+2,(width,height,bounds)
    assert bounds['startBottom']<=bounds['viewport']+2,(width,height,bounds)


async def check_selection_only(browser, width, height):
    page=await browser.new_page(viewport={'width':width,'height':height})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
    await assert_selection_fits(page,width,height)
    assert not errors,(width,height,errors)
    await page.close()


async def check_landscape_fallback(browser, width, height):
    """A mouse-only desktop can display the upright game in a wide window.

    Installed PWA and supported fullscreen browsers request portrait orientation.
    Desktop/unsupported browsers may still open the HTML in a wide viewport:
    exercise initialization and starting a race without imposing portrait fit.
    """
    assert width > height
    page=await browser.new_page(viewport={'width':width,'height':height})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
    assert await page.locator('#startBtn').count()==1
    assert await page.locator('#menuFullscreenBtn').count()==0
    assert await page.locator('#gameFullscreenBtn').count()==0
    # Dispatch through the app without requiring a landscape-visible tap target.
    await page.evaluate("document.querySelector('#startBtn').click()")
    assert await page.locator('#gameScreen').is_visible(),(width,height)
    assert await page.evaluate("window.SnackDashDebug.getGame() !== null"),(width,height)
    assert not errors,(width,height,errors)
    await page.close()


async def check_installed_controls(browser):
    """Installed PWA requests portrait without visible fullscreen controls."""
    for width,height in [(320,568),(390,844),(844,390)]:
        page=await browser.new_page(viewport={'width':width,'height':height})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        await page.set_content(HTML.read_text(encoding='utf-8'),wait_until='load')
        await page.evaluate("""() => {
          window.__portraitCalls=[];
          Object.defineProperty(screen.orientation,'lock',{configurable:true,
            value:mode=>{
              window.__portraitCalls.push(mode);
              // Some browsers expose the API but disallow orientation locking.
              // The rejected promise must not break the game.
              return Promise.reject(new Error('orientation lock unavailable'));
            }
          });
          const realMatchMedia=window.matchMedia.bind(window);
          window.matchMedia=query=>
            /display-mode:\\s*(standalone|fullscreen)/.test(query)
              ? {matches:true} : realMatchMedia(query);
          document.dispatchEvent(new Event('fullscreenchange'));
        }""")
        assert await page.locator('#menuFullscreenBtn').count()==0,(width,height)
        assert 'portrait' in await page.evaluate("window.__portraitCalls"),(width,height)
        await page.locator('#startBtn').click()
        assert await page.locator('#gameFullscreenBtn').count()==0,(width,height)
        widths=await page.evaluate("""() => {
          const restart=document.getElementById('restartBtn').getBoundingClientRect();
          const pause=document.getElementById('pauseBtn').getBoundingClientRect();
          const hud=document.querySelector('.scoreboard');
          return {restart:restart.width,pause:pause.width,
                  scroll:hud.scrollWidth,client:hud.clientWidth};
        }""")
        assert abs(widths['restart']-widths['pause'])<=2,(width,height,widths)
        assert widths['restart']>38,(width,height,widths)
        assert widths['scroll']<=widths['client']+3,(width,height,widths)
        await page.locator('#levelsBtn').click()
        assert await page.locator('#menuFullscreenBtn').count()==0,(width,height)
        assert not errors,(width,height,errors)
        await page.close()


async def check_tokyo_staff(browser):
    page = await browser.new_page(viewport={'width': 360, 'height': 740})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    await page.goto(HTML.as_uri())
    assert not await page.locator('#tokyoStaff').is_visible()
    await page.locator('#profileBtn').click()
    staff = page.locator('#profiles #tokyoStaff')
    active = staff.locator('[aria-pressed="true"]')
    assert await active.get_attribute('value') == 'female'
    await staff.locator('[value="male"]').click()
    await page.reload()
    await page.locator('#languageSelect').select_option('zh-Hans')
    await page.locator('#profileBtn').click()
    assert await active.get_attribute('aria-label') == '男补给员'
    assert await staff.locator('canvas').evaluate_all("""portraits => portraits.every(c =>
      c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v => v))""")
    await staff.locator('[value="female"]').click()
    await page.reload()
    assert await page.evaluate('i=>TourModes.art.preload(i)', 0)
    assert await active.get_attribute('value') == 'female'
    assert await page.locator('.city-stop').nth(1).is_disabled()
    assert not await staff.is_visible()
    await page.evaluate("""() => {
      const buttons = [...document.querySelectorAll('#tokyoStaff button')];
      const ctx = document.getElementById('scene').getContext('2d');
      // Follow each lit canvas back to its source atlas cell.
      const cells = new WeakMap();
      const paintCell = CanvasRenderingContext2D.prototype.drawImage;
      let strip, frame, sheet;
      CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
        if ((this === ctx || this.canvas.width === 224) && args.length === 8 && args[2] === 224 && args[3] === 256) {
          sheet = image;
          cells.set(this.canvas, [args[1] / 256, args[0] / 224]);
        }
        if (this === ctx && (cells.has(image) || image === sheet && args[2] === 224)) {
          [strip, frame] = cells.get(image) || cells.get(this.canvas);
          if (this.shadowBlur || this.shadowColor !== 'rgba(0, 0, 0, 0)') throw Error('Staff halo');
          if ((strip >= 2) !== cells.has(image)) throw Error('Wrong staff lighting');
        }
        paintCell.call(this,image,...args);
      };
      document.querySelector('#startBtn').click();
      const g = SnackDashDebug.getGame();
      g.phase='playing';
      for (const [sex, button] of buttons.entries()) {
        button.click();
        for (let mode=0;mode<3;mode++) {
          g.fever = mode > 0;
          g.inferno = mode === 2;
          const idle = new Set();
          for (let i=0;i<60;i++) {
            g.sceneTime = i / 20;
            g.draw();
            if (strip !== mode*2+sex) throw Error('Wrong staff costume');
            // The body now breathes at the belt and shoulder. Measure
            // the actual palm trajectory rather than a source cel change.
            const palm=TourModes.art.hand(g);
            idle.add([palm.x.toFixed(1),palm.y.toFixed(1)].join(','));
          }
          if (idle.size < 3) throw Error('Missing staff stance cycle');
        }
        const expected = document.createElement('canvas');
        expected.width = expected.height = 100;
        expected.getContext('2d').drawImage(sheet,52,sex*256+12,106,106,0,0,100,100);
        if (expected.toDataURL() !== button.querySelector('canvas').toDataURL())
          throw Error('Portrait does not match the ready pose');
      }
      CanvasRenderingContext2D.prototype.drawImage = paintCell;
      // Match each icon to the corresponding tray slot, regardless of
      // depth ordering. Only the top tray should draw numbers.
      const slots = [[86,281],[98,268],[111,255]];
      const trayIcons = [], tableIcons = [], numbers = [];
      const paint = ctx.drawImage.bind(ctx), write = ctx.fillText.bind(ctx);
      ctx.drawImage = (image,...args) => {
        if (image === sheet && args[1] >= 1536 && args[0] < 600) {
          const t = ctx.getTransform(), k = ctx.canvas.width / 390;
          const x = Math.round(t.e / k), y = Math.round(t.f / k);
          const crop = args.slice(0,4).join();
          if (y < 65 && [50,122,194].includes(x)) {
            const bottom = (t.f + t.d * args[7] / 2) / k;
            if (bottom > 56.6) throw Error('Tray icon lacks bottom padding');
            trayIcons[[50,122,194].indexOf(x)] = crop;
          }
          const index = slots.findIndex(([u,v])=>x===u && y>=v-12 && y<=v-8);
          if (index >= 0) tableIcons[index] = crop;
        }
        paint(image,...args);
      };
      ctx.fillText = (value,x,y,...args) => {
        if (y === 16 && [50,122,194].includes(x)) numbers.push(Number(value));
        if (x>=40 && x<=130 && y>=245 && y<=346 && /^[0-9]+$/.test(value))
          throw Error('Unexpected table number');
        write(value,x,y,...args);
      };
      function verifyStock() {
        trayIcons.length = tableIcons.length = numbers.length = 0;
        g.draw();
        const queue = g.supplies.queue;
        if (tableIcons.length !== queue.length ||
            queue.some((item,i)=>!tableIcons[i] || tableIcons[i]!==trayIcons[i] || numbers[i]!==item.number))
          throw Error(JSON.stringify({queue,trayIcons,tableIcons,numbers}));
      }
      g.fever = g.inferno = false;
      verifyStock();
      for (let i=0;i<g.supplies.queue.length;i++) {
        const held = g.supplies.held, stock = g.supplies.queue[i];
        if (!g.trySwap(slots[i][0],slots[i][1]-10) || g.supplies.held !== stock || g.supplies.queue[i] !== held)
          throw Error('Wrong table slot');
        verifyStock();
        if (!g.trySwap(50+72*i,42) || g.supplies.held !== held) throw Error('Tray swap failed');
        verifyStock();
      }
      if (g.trySwap(150,270)) throw Error('Table extends onto road');
      const target = g.runners.find(r=>g.onScreen(r));
      g.tryThrow(g.runnerX(target), target.y);
      if (!g.throwing || g.trySwap(86,271)) throw Error('Table input during flight');
      g.sceneTime += .42;
      g.tickThrow(.42);
      if (!g.throwing.reloaded) throw Error('Missing reload');
      verifyStock();
    }""")
    assert not errors, errors
    await page.close()


async def check_illustrated_bibs(browser, city=0):
    """Phone-scale legibility and the original full-body tap target."""
    for width,height in [(320,640),(390,844),(420,912)]:
        page = await browser.new_page(viewport={'width':width,'height':height},
                                     is_mobile=True,has_touch=True,device_scale_factor=2)
        await page.add_init_script("window.requestAnimationFrame=()=>0; Math.random=()=>.875;")
        await page.goto(HTML.as_uri())
        assert await page.evaluate('i=>TourModes.art.preload(i)', city)
        if city:
            await page.evaluate("i=>{SnackDashDebug.setDebug(true);document.querySelectorAll('.city-stop')[i].click()}", city)
        await page.evaluate("""() => {
          document.querySelector('#startBtn').click();
          const g = SnackDashDebug.getGame();
          g.phase = 'playing';
          g.goFlash = 0;
          const ctx = document.querySelector('#scene').getContext('2d');
          const k = ctx.canvas.width / 390;
          if (innerWidth === 420) {
            document.querySelector('#app').style.cssText += ';padding-top:62px;padding-bottom:34px';
            window.dispatchEvent(new Event('resize'));
          }
          const road = ctx.canvas.getBoundingClientRect();
          if (road.width < innerWidth - 11) throw Error('Portrait road has side bars');
          if(g.config.cityIndex===2){
            // Sample all three lines against measured kerbs in the painted plate.
            const probe={...g.runners[0],sway:0};
            for(const [y,left,right] of [[145,199,371],[200,159,368],[295,123,370],[445,60,374]]){
              probe.y=(y-132)*700/568;
              for(const lane of [-.67,0,.67]){
                probe.lane=lane;
                const expected=left+(right-left)*(1+lane)/2;
                if(Math.abs(g.runnerX(probe)-expected)>3 || Math.abs(g.runnerY(probe)-y)>1)
                  throw Error('Runner left the painted London bend '+lane+' at '+y);
              }
            }
          }
          const css = ctx.canvas.clientHeight / 700;
          const draw = ctx.fillText.bind(ctx);
          const seen = new Map();
          const rect = ctx.roundRect.bind(ctx);
          let box;
          ctx.roundRect = (x,y,w,h,...args) => {
            box = {x,y,w,h};
            rect(x,y,w,h,...args);
          };
          ctx.fillText = (value,x,y,...args) => {
            const m = ctx.getTransform();
            if (ctx.textBaseline === 'alphabetic' && x===0 && m.a < k && /^[0-9]+$/.test(value)) {
              const ink = ctx.measureText(value);
              const font = parseFloat(ctx.font.split('px')[0].split(' ').pop());
              if (font*css < 17.99 || ink.width*m.a/k > box.w - 2 ||
                  y - ink.actualBoundingBoxAscent < box.y ||
                  y + ink.actualBoundingBoxDescent > box.y + box.h)
                throw Error('Clipped or small number ' + value);
              if (g.config.cityIndex===2 && (m.e/k<box.w/2 || m.e/k+box.w/2>390))
                throw Error('London bib outside viewport');
              seen.set(Number(value),{x:m.e/k,y:m.f/k});
            }
            draw(value,x,y,...args);
          };
          const values = [8,36,108,1000];
          g.runners = g.runners.slice(0,4);
          for (let frame=0; frame<24; frame++) {
            g.inferno = frame>=16;
            g.fever = frame>=8;
            g.syncHUD();
            window.dispatchEvent(new Event('resize'));
            if (ctx.canvas.getBoundingClientRect().height !== road.height)
              throw Error('Combo mode moved the road');
            g.sceneTime = frame / 12;
            g.runners.forEach((r,i)=>{
              r.number=values[(i+frame)%4];
              r.y=g.config.cityIndex===2 && i===0 ? 8 : 95+158*i;
              r.laneIndex=r.targetLaneIndex=(i+frame)%3;
              r.lane=(r.laneIndex-1)*.67;
            });
            seen.clear();
            g.draw();
            if (seen.size!==4) throw Error('Missing bib');
            if (g.config.cityIndex===2) {
              const entrant=g.runners[0], plate=seen.get(entrant.number);
              if (plate.y<130 || Math.abs(plate.y-g.runnerY(entrant))>20)
                throw Error('New entrant detached from road');
            }
          }
          const target = g.runners[g.config.cityIndex===2 && innerWidth===390 ? 0 : 2], b = seen.get(target.number);
          g.tryThrow(b.x,b.y);
          if (g.throwing?.runnerId!==target.id) throw Error('Bib tap missed its runner');
        }""")
        await page.close()


async def check_tokyo_festival(browser, preference):
    """Sample the rendered sky independently of running poses and petals."""
    page = await browser.new_page(viewport={'width': 390, 'height': 844},
                                  is_mobile=True, has_touch=True, reduced_motion=preference)
    await page.add_init_script("window.requestAnimationFrame=()=>0; Math.random=()=>.875;")
    await page.goto(HTML.as_uri())
    assert await page.evaluate('i=>TourModes.art.preload(i)', 0)
    result = await page.evaluate("""() => {
      document.querySelector('#startBtn').click();
      const g = SnackDashDebug.getGame();
      g.phase = 'playing';
      g.goFlash = 0;
      const ctx = document.querySelector('#scene').getContext('2d');
      const k = ctx.canvas.width / 390;
      // Verify that the cone actually reaches the road, not just the skyline.
      const paint = ctx.drawImage.bind(ctx);
      let beamDepth = 0, cityLights = 0, overheadLights = 0;
      ctx.drawImage = (image,...args) => {
        if (image instanceof HTMLCanvasElement && image.width === 256 &&
            image.height === 384 && ctx.globalCompositeOperation === 'screen') {
          const m = ctx.getTransform();
          const depth = m.f/k + args[3];
          if (m.f < 0) {
            overheadLights++;
            beamDepth = Math.max(beamDepth, depth);
          } else {
            cityLights++;
            if (depth > 205) throw Error('Distant gondola reaches the road');
          }
        }
        paint(image,...args);
      };
      function sample() {
        beamDepth = cityLights = overheadLights = 0;
        g.draw();
        const crop = (x,y,w,h) => ctx.getImageData(x*k,y*k,w*k,h*k).data;
        return [crop(70,75,66,21), crop(72,123,35,31),
                crop(120,115,5,32), crop(20,10,72*(g.config.slots-1)-18,48)];
      }
      function moving(night) {
        g.fever = true;
        g.inferno = night;
        const a = sample();
        for (let i = 0; i < 24; i++) g.update(1/30);
        const b = sample();
        if (!night && (overheadLights || cityLights)) throw Error('Unexpected Fever light');
        if (beamDepth && (overheadLights !== 2 || !cityLights || beamDepth < 320))
          throw Error('Missing independent light layers');
        return a.map((region,i) => region.some((c,j) => Math.abs(c-b[i][j]) > 3));
      }
      const button = document.querySelector('#festivalMotion');
      const defaults = [moving(false), moving(true)];
      if (!beamDepth) throw Error('Missing default spotlight');
      g.pause();
      if (button || document.querySelector('#festivalMotion')) throw Error('Obsolete motion setting');
      return defaults;
    }""")
    assert result == [[True, True, False, False], [True, True, True, False]], result
    await page.close()


async def check_tokyo_camera(browser, preference):
    """Check all eight running cels and continuous volunteer motion at 60 Hz."""
    page = await browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion=preference)
    await page.add_init_script("""window.requestAnimationFrame=()=>0;
        Math.random=()=>.875; Date.now=()=>17290982012;""")
    await page.goto(HTML.as_uri())
    assert await page.evaluate('i=>TourModes.art.preload(i)', 0)
    frames = await page.evaluate("""() => {
      const ctx = document.querySelector('#scene').getContext('2d');
      const draw = ctx.drawImage.bind(ctx);
      const rows = Array.from({length:10}, () => new Set());
      ctx.drawImage = (image, ...args) => {
        const [x, y, w, h] = args;
        if (image.naturalHeight === 2560 && w === 192 && h === 256) {
          rows[y / h].add(x / w);
        }
        draw(image, ...args);
      };
      document.querySelector('#startBtn').click();
      const g = SnackDashDebug.getGame();
      g.phase = 'playing';
      const r = g.runners.slice().sort((a,b) => a.y - b.y)[0];
      r.look.genderPresentation = 1;
      r.y = 205;
      for (let i = 0; i < 3; i++) {
        r.laneIndex = r.targetLaneIndex = i;
        r.lane = (i - 1) * .67;
        for (let j = 0; j < 20; j++) {
          g.sceneTime += .05;
          g.draw();
        }
      }
      r.number = g.supplies.held.number * 2;
      g.tryThrow(g.runnerX(r), r.y);
      for (let j = 0; j < 40; j++) {
        g.sceneTime += 1/60;
        g.tickThrow(1/60);
        g.draw();
        const palm = TourModes.art.hand(g);
        rows[9].add([palm.x.toFixed(2),palm.y.toFixed(2)].join(','));
      }
      if (g.correct !== 1) throw Error('Camera throw did not complete');
      return rows.map(row => [...row].sort());
    }""")
    assert frames[1:3] == [list(range(8))] * 2, frames
    # The left lane returns to its forward-facing cycle after the glance.
    assert len(frames[0]) >= 2, frames
    assert len(frames[9]) >= 32, frames
    await page.close()


async def check_tokyo_roster(browser):
    """Exercise every packed pose through the Tokyo renderer, including reduced motion."""
    page = await browser.new_page(is_mobile=True, has_touch=True, reduced_motion='reduce')
    await page.goto(HTML.as_uri())
    counts = await page.evaluate("""async () => {
      const ctx = document.createElement('canvas').getContext('2d');
      const noop = () => {};
      let reduced = true;
      const renderer = createTokyoRenderer({ctx, roundedRect:noop, label:noop,
        runnerScale:()=>1, runnerVisualOffset:()=>0, reducedMotion:()=>reduced,
        festivalMotion:()=>reduced?'gentle':'full'});
      if(!await renderer.preload(0))throw Error('Roster artwork unavailable');
      const runners = Array.from({length:13}, (_, id) => ({
        id, seed:id / 4, look:{genderPresentation:id<7?0:1}, speed:32, baseSpeed:32,
        laneIndex:0, y:200, number:24, successes:0
      }));
      const g = {runners, sceneTime:0, runnerX:()=>120, combo:0};
      const pages = new Map(), strides = new Map();
      ctx.drawImage = (image,x,y,w,h) => {
        if (([2304,2560].includes(image.naturalHeight) && w === 192 && h === 256) ||
            (image.naturalHeight === 1728 && w === 144 && h === 192)) {
          if (!reduced) {
            const strip = y / h;
            if (!turns.has(image)) turns.set(image, []);
            const history = turns.get(image);
            if (history.at(-1) !== strip) history.push(strip);
            return;
          }
          if (!strides.has(image)) strides.set(image, new Set());
          strides.get(image).add(y / h * 8 + x / w);
        }
        if (w !== 136 || h !== 136) return;
        if (!pages.has(image)) pages.set(image, new Set());
        pages.get(image).add(y / h * 8 + x / w);
      };
      function play(n) {
        for (let i=0;i<n;i++) {
          renderer.athletes(g, runners);
          g.sceneTime += 1/60;
        }
      }
      const turns = new Map();
      play(48);
      // A runner delayed at the station must still return to facing forward.
      reduced = false;
      for (const lane of [0,1,2]) {
        turns.clear();
        const group = runners.map(r=>({...r, laneIndex:lane, y:194}));
        g.runners = group;
        for (let i=0;i<70;i++) {
          renderer.athletes(g, group);
          g.sceneTime += 1/60;
        }
        const expected = [0,3,6,3,0].map(n=>lane+n).join();
        if (turns.size !== 13 || [...turns.values()].some(seq=>seq.join() !== expected))
          throw Error('Unexpected glance sequence ' + JSON.stringify([...turns.values()]));
      }
      g.runners = runners;
      reduced = true;

      runners.forEach(r=>{r.laneIndex=1});
      play(48);
      runners.forEach(r=>{r.laneIndex=2; r.speed=160});
      play(48);
      for (const d of [-1,1,0]) {
        runners.forEach(r=>r.lateralVelocity=d*5);
        play(20);
      }
      for (const combo of [0,-1,4,9]) {
        const correct = combo >= 0;
        g.combo=Math.max(0,combo); g.fever=combo>=5; g.inferno=false; g.throwing={};
        runners.forEach(r=>renderer.reach(g,r,correct));
        play(25);
        g.fever=combo>=4; g.inferno=combo===9;
        runners.forEach(r=>renderer.impact(g,r,correct,{number:8,type:'water'}));
        g.throwing=null;
        play(50);
      }
      // Check both receiving shoulders, including powered catches. Keep
      // the flight endpoint and the first held frame in the same palm.
      const rearRows = new Set();
      let projected = 0;
      ctx.drawImage = (image, x, y, w) => {
        if (image instanceof HTMLCanvasElement) projected++;
        if (w === 180) rearRows.add(y / 180);
      };
      reduced = false;
      for (const x of [70, 290]) {
        for (const combo of [0, 4, 9]) {
          const group = runners.map(r=>({...r, y:440, speed:32}));
          const trial = {runners:group, combo, fever:combo>=5, sceneTime:0,
                         runnerX:()=>x, throwing:{elapsed:0}};
          for (const r of group) renderer.reach(trial, r, true);
          const poses = [];
          for (const t of [.08,.17,.25,.31,.409]) {
            trial.sceneTime = trial.throwing.elapsed = t;
            renderer.athletes(trial, group);
            poses.push(renderer.target(trial, group[0], true));
          }
          const hand = poses.at(-1);
          if (hand.y > 420 || (hand.x - x) * Math.sign(150 - x) < 28)
            throw Error('Rear catch did not reach up on the incoming side');
          trial.sceneTime = .41;
          trial.fever = combo >= 4;
          trial.inferno = combo === 9;
          for (const r of group) {
            const before = renderer.target(trial, r, true);
            renderer.impact(trial, r, true, {type:'water',number:8});
            const after = renderer.target(trial, r, true);
            if (Math.hypot(before.x-after.x, before.y-after.y) > 1)
              throw Error('Palm moved at contact');
          }
          renderer.athletes(trial, group);
        }
      }
      if (rearRows.size !== 13 || !projected) throw Error('Missing rear catch or shadow');
      // Thirteen directional cycles and four pages of three actors x 40 action poses.
      return [...strides.values(), ...pages.values()].map(cells=>cells.size);
    }""")
    assert counts == [24]*13 + [120]*4, counts
    await page.close()



async def check_tokyo_runner_actions(browser):
    """Exercise Blue and Sakura through real portrait throw events."""
    page = await browser.new_page(viewport={'width': 390, 'height': 844})
    await page.add_init_script("""window.requestAnimationFrame=()=>0;
        Math.random=()=>.875; Date.now=()=>17290982012;""")
    await page.goto(HTML.as_uri())
    assert await page.evaluate('i=>TourModes.art.preload(i)', 0)
    actions = await page.evaluate("""() => {
      const seen = [];
      const cells = new Set(), names = new Set();
      const ctx = document.querySelector('#scene').getContext('2d');
      const draw = ctx.drawImage.bind(ctx);
      ctx.drawImage = (image, ...args) => {
        const [x,y,w,h] = args;
        if (image.width === 1728 && w === 216 && h === 224)
          cells.add(y / h * 8 + x / w);
        draw(image, ...args);
      };
      const full = SnackDashIllustrated.Player.prototype, pose = full.pose;
      full.pose = function(...args) {
        const result = pose.apply(this, args);
        names.add(result.name);
        if (this.actor.id === 'sakura-visor' && result.name === 'catch' && !seen.includes(result.held))
          seen.push(result.held);
        if (result.impactHold && result.name === 'inferno' && result.jump !== 80)
          throw Error('Inferno did not catch at apex');
        if (result.impactHold && result.name === 'fever' && result.jump !== 0)
          throw Error('Fever caught off the ground');
        return result;
      };
      for (const [gender, combo, correct] of [[1,0,true],[1,0,false],[1,4,true],[1,9,true],[0,0,true]]) {
        document.querySelector('#startBtn').click();
        const g = SnackDashDebug.getGame();
        g.phase='playing'; g.fever=combo>=5; g.combo=combo;
        const r = g.runners.slice().sort((a,b)=>a.y-b.y)[0];
        r.look.genderPresentation=gender;
        r.number=correct ? g.supplies.held.number*2 : g.supplies.held.number+1;
        g.draw();
        if (gender && combo === 0 && correct) {
          for (const dir of [-1, 1, 0]) {
            r.lateralVelocity = dir * 5;
            for (let j=0;j<21;j++) { g.sceneTime += 1/60; g.draw(); }
          }
          r.speed = 3 * r.baseSpeed;
          g.sceneTime += .1; g.draw();
        }
        g.tryThrow(g.runnerX(r), r.y);
        if (g.throwing?.runnerId !== r.id) throw Error('Pilot throw did not select its target');
        for (let j=0; j<100; j++) {
          g.sceneTime+=1/60; g.tickThrow(1/60); g.draw();
        }
        if (g.correct !== Number(correct)) throw Error('Unexpected throw outcome');
        document.querySelector('#levelsBtn').click();
      }
      return {seen, names:[...names], cells:[...cells]};
    }""")
    assert actions['seen'] == [False, True], actions
    assert set(actions['names']) == {'run','fast_run','lane_left','lane_right','catch','miss','fever','inferno'}, actions
    assert sorted(actions['cells']) == list(range(48)), actions
    await page.close()


async def check_home_resume(browser):
    page=await browser.new_page(viewport={'width':320,'height':568},reduced_motion='reduce')
    await page.context.set_offline(True)
    await page.add_init_script("Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined})")
    await page.goto(HTML.as_uri())
    label=page.locator('#launchText')
    assert await label.text_content()=='Play'
    await page.locator('.level-tile').nth(6).click()
    await page.locator('#startBtn').click()
    assert await page.evaluate("SnackProfile.lastRace()") == 7
    await page.locator('#levelsBtn').click()
    await page.locator('.level-tile').nth(2).click()
    assert await label.text_content()=='Play'
    await page.reload()
    assert await label.text_content()=='Continue'
    assert await page.locator('.level-tile').nth(6).get_attribute('aria-pressed')=='true'
    await page.locator('#languageSelect').select_option('zh-Hans')
    assert await label.text_content()=='继续巡回'
    await assert_selection_fits(page,320,568)
    for slot,event in [('panda',1),('fox',7)]:
        await page.locator('#profileBtn').click()
        async with page.expect_navigation():
            await page.locator(f'#avatars button[value="{slot}"]').click()
        assert await page.locator('.level-tile').nth(event-1).get_attribute('aria-pressed')=='true'
    await page.close()


async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True, executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None, args=['--no-sandbox'])
        # The installed app is portrait-only; geometry checks cover supported
        # portrait sizes. Wide-window fallback is checked separately below.
        for dims in [(320,568),(360,740),(390,844),(414,896),(430,932),(768,1024),(820,1180)]:
            await check(browser,*dims)
            print('Portrait smoke passed:',dims)
        for dims in [(360,640),(390,700)]:
            await check_selection_only(browser,*dims)
            print('Portrait selection fit passed:',dims)
        for dims in [(568,320),(844,390),(914,411),(1024,768)]:
            await check_landscape_fallback(browser,*dims)
            print('Landscape fallback passed:',dims)
        for pref in ('reduce', 'no-preference'):
            await check_tokyo_camera(browser, pref)
            await check_tokyo_festival(browser, pref)
        print('Tokyo Blue stride and volunteer camera frames passed')
        await check_illustrated_bibs(browser)
        await check_illustrated_bibs(browser, city=1)
        await check_illustrated_bibs(browser, city=2)
        await check_illustrated_bibs(browser, city=3)
        await check_illustrated_bibs(browser, city=4)
        from five_city import matrix
        await matrix(browser, HTML)
        await check_tokyo_roster(browser)
        await check_tokyo_runner_actions(browser)
        print('Tokyo runner reach, catch, miss, Fever and Inferno passed')
        await check_tokyo_staff(browser)
        print('Tokyo staff portraits, persistence, localization and city scope passed')
        await check_installed_controls(browser)
        print('Installed app passed: portrait lock, no fullscreen buttons, Restart/Pause width')
        await check_home_resume(browser)
        await check_fullscreen_flow(browser)
        print('Fullscreen flow passed: auto Serve fullscreen, portrait lock, level return')
        await check_five_city_release(browser)
        await check_berlin(browser)
        await check_london(browser)
        print('London 21–30, combos, flags and festive lights passed')
        await check_seoul(browser)
        print('Seoul races 11–20, combos, outfits and saves passed')
        await check_city_invitation(browser)
        print('City invitations passed: 9/10, 10/10, restart, and acknowledgment')
        await check_athlete_reactions(browser)
        print('Athlete native thanks and pain reactions without translations passed')
        await check_localized_canvas(browser)
        print('Localized Canvas transitions, celebrations and glyph fitting passed')
        await check_city_mode_rendering(browser)
        print('Ten city / three-mode rendering and player light setting passed')
        await browser.close()


if __name__=='__main__':
    asyncio.run(main())
