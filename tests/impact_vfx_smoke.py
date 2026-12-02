from pathlib import Path
from playwright.sync_api import sync_playwright
from startup_test_helpers import wait_for_startup
import json,sys,os,base64,math
game,lab=map(lambda p:Path(p).resolve(),sys.argv[1:3])
out=game.parent/'impact-evidence';out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,**({'executable_path':os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':900},reduced_motion='no-preference');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(lab.as_uri(),wait_until='load',timeout=90000)
    wait_for_startup(page)
    assert page.evaluate('window.SnackDashVfxQA?.ready===true'),errors
    results=[]
    for mode in ['normal','fever','inferno']:
        page.locator('#mode').select_option(mode)
        for tier in ['1','4']:
            page.locator('#tier').select_option(tier)
            page.evaluate('SnackDashVfxQA.fire()')
            page.evaluate('SnackDashVfxQA.seek(90)')
            stats=page.evaluate('SnackDashVfxQA.stats()')
            assert stats['last']['tier']==int(tier) and stats['last']['mode']==mode and stats['scheduled']<=stats['cap']
            assert stats['particles']>0
            results.append({'mode':mode,'tier':tier,'stats':stats})
            page.locator('#canvas').screenshot(path=str(out/f'{mode}-{tier}-90ms.png'))
    # A smaller viewport must not shrink the actual on-screen kick.
    page.set_viewport_size({'width':844,'height':390})
    page.locator('#mode').select_option('inferno')
    page.locator('#tier').select_option('4')
    page.locator('#depth').select_option('far')
    page.locator('#intensity').select_option('heavy')
    page.evaluate('SnackDashVfxQA.fire()')
    heavy=page.evaluate('SnackDashVfxQA.stats()')
    assert heavy['cssScale']<.8 and heavy['last']['radiusCss']>=71,heavy
    assert math.hypot(*heavy['appliedCameraCss'].values())>=14,heavy
    page.locator('#intensity').select_option('extreme')
    page.evaluate('SnackDashVfxQA.fire()')
    extreme=page.evaluate('SnackDashVfxQA.stats()')
    assert extreme['last']['shake']>heavy['last']['shake'] and extreme['last']['stopMs']>heavy['last']['stopMs']
    page.locator('#intensity').select_option('heavy')
    page.evaluate('SnackDashVfxQA.chain();SnackDashVfxQA.seek(1440)')
    chain=page.evaluate('SnackDashVfxQA.stats()')
    assert chain['eventCount']==4 and chain['last']['tier']==4 and chain['scheduled']<=chain['cap'],chain
    page.evaluate('SnackDashVfxQA.seek(1540)')
    page.locator('#canvas').screenshot(path=str(out/'mobile-four-hit-chain.png'))
    # Reset to one impact for the original layer and decay tests.
    page.evaluate('SnackDashVfxQA.fire()')
    page.locator('#background').select_option('checker')
    page.locator('#athlete').uncheck()
    page.evaluate('SnackDashVfxQA.seek(220)')
    page.locator('#canvas').screenshot(path=str(out/'inferno-alpha-220ms.png'))
    page.locator('#reduced').check()
    page.evaluate('SnackDashVfxQA.seek(30)')
    assert page.evaluate('SnackDashVfxQA.profile().stopMs')==0
    assert page.evaluate('SnackDashVfxQA.profile().shake')==0
    page.evaluate('SnackDashVfxQA.seek(1800)')
    assert page.evaluate('SnackDashVfxQA.stats().scheduled')==0
    assert not errors,errors
    page.close()
    page=b.new_page(viewport={'width':844,'height':390},device_scale_factor=2.5,is_mobile=True,has_touch=True,reduced_motion='no-preference')
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.evaluate('window.requestAnimationFrame=()=>0')
    page.set_content(game.read_text(),wait_until='load',timeout=90000)
    wait_for_startup(page)
    assert page.locator('#impactIntensity').input_value()=='heavy'
    page.locator('#runnerPilotBtn').click()
    game_results=page.evaluate('''()=>{
      const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,M=GameMath;
      for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
      const records=[],captures={};
      let recoveryDuringHold=false;
      for(let n=0;n<11;n++){
        for(let j=0;j<300&&(g.throwing||Q.geometry().staffBusy||g.supplierQueued);j++)g.update(.015);
        let r;for(let j=0;j<100&&!r;j++){r=g.runners.filter(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number)).sort((a,b)=>a.successes-b.successes||a.y-b.y)[0];if(!r)g.update(.025)}
        if(!r)throw Error('no valid target');
        // Seed a three-hit runner only in this non-persistent QA race.
        // The fourth hit still uses the actual throw, math and render path.
        if(n===10)r.successes=3;
        const score=g.score,expected=M.resolveHit(g.combo,g.fever,r.successes,true,g.debugRules);
        if(!g.throwSupply(r.id)||!g.throwing)throw Error('throw start');
        const throwInfo={hitAt:g.throwing.hitAt,windup:g.throwing.windupMs,before:g.inferno?'inferno':g.fever?'fever':'normal'};
        let ascent=null,charge=null,flight=null;
        for(let j=0;j<90&&g.throwing&&!g.throwing.hit;j++){
          g.update(.01);
          const t=g.throwing;if(!t||t.hit)break;
          if(t.windupMs&&t.elapsed>.13&&t.elapsed<.23&&!charge){const q=Q.trace();charge={frame:q.staff.frame.celId,value:q.staff.charge};}
          if(t.elapsed>t.hitAt*.85&&!ascent){const q=Q.trace();ascent=q.runners.find(x=>x.id===r.id);flight=q.projectile;}
        }
        if(g.score!==score+expected.delta||g.combo!==expected.combo)throw Error('score transaction');
        const trace=Q.trace(),s=trace.impact,mode=g.inferno?'inferno':g.fever?'fever':'normal';
        if(mode!=='normal'){
          const at=trace.runners.find(x=>x.id===r.id);
          const expectedJump=mode==='inferno';
          if(!ascent||!at||ascent.action!==mode||(expectedJump?(ascent.jump<=0||at.jump<=0):(ascent.jump!==0||at.jump!==0))||ascent.attachItem||at.attachItem!=='hand'||!at.impactHold)throw Error('V4 catch timing/ownership '+JSON.stringify({mode,ascent:ascent&&{action:ascent.action,jump:ascent.jump,attach:ascent.attachItem},at:at&&{jump:at.jump,action:at.action,attach:at.attachItem,hold:at.impactHold}}));
          const a=at.frame.anchors.hand;
          if(Math.hypot(at.x+a[0]*at.s-s.last.x,at.y+a[1]*at.s-s.last.y)>1)throw Error('burst not registered to apex hand');
          if(!flight||Math.abs((flight.hitAt-flight.releaseAt)*1000-({normal:180,fever:165,inferno:150}[throwInfo.before]))>1e-5)throw Error('flight duration '+JSON.stringify({flight,throwInfo}));
          if(n===10&&(!charge||charge.frame!=='I03'||charge.value==null||!flight||throwInfo.windup!==150||s.appliedFlashAlpha<=0))throw Error('missing charged throw / DOM flash '+JSON.stringify({charge,flight,throwInfo,flash:s.appliedFlashAlpha}));
        }
        if(!s||s.last.mode!==mode||s.last.tier!==Math.min(4,r.successes)||s.scheduled>s.cap)throw Error('missing impact '+n);
        if(mode!=='normal'){
          const minStop=mode==='inferno'?85:65,minShake=mode==='inferno'?12:7;
          const applied=Math.hypot(s.appliedCameraCss.x,s.appliedCameraCss.y);
          if(s.compositor!=='dom'||s.last.stopMs<minStop||g.hitstopRemaining*1000<minStop-1||applied<minShake-.5||s.cssScale>=.85)throw Error('weak actual mobile impact '+JSON.stringify(s));
          if(s.last.radiusCss<(mode==='inferno'?71:45))throw Error('tiny far impact');
          if(n===4||n===9||n===10)captures[mode+'-'+n+'-contact']=document.getElementById('scene').toDataURL('image/png').split(',')[1];
          const before=g.sceneTime,time=g.remaining,clock=g.impactClock,elapsed=g.throwing?.elapsed;
          g.update(.01);
          if(Math.abs(g.sceneTime-before)>1e-8||Math.abs(g.remaining-time+.01)>1e-7||g.impactClock<=clock)throw Error('clock split');
          if(elapsed!==undefined&&g.throwing&&g.throwing.elapsed<=elapsed)throw Error('throw recovery delayed');
          // Verify actual directional rebound while the world clock is held.
          for(let k=0;k<5;k++)g.update(.01);
          if(Math.abs(g.sceneTime-before)>1e-8)throw Error('hold too short');
          const rebound=Q.trace().impact.appliedCameraCss;
          if(Math.hypot(rebound.x-s.appliedCameraCss.x,rebound.y-s.appliedCameraCss.y)<minShake)throw Error('camera has no visible recoil');
          if(n===9||n===10)captures[mode+'-'+n+'-recoil']=document.getElementById('scene').toDataURL('image/png').split(',')[1];
          for(const p of Q.targetPoints())if(Q.pickAt(...p.point)!==p.id)throw Error('shake target mismatch');
        }
        if(n===10&&(s.last.tier!==4||s.last.stopMs<125||s.bursts<4))throw Error('missing fourth-hit escalation');
        records.push({n,combo:g.combo,mode,stop:s.last.stopMs,count:s.scheduled,tier:s.last.tier,shakeCss:Math.hypot(s.appliedCameraCss.x,s.appliedCameraCss.y),radiusCss:s.last.radiusCss,windup:throwInfo.windup,apexJump:trace.runners.find(x=>x.id===r.id)?.jump??0,flashAlpha:s.appliedFlashAlpha,flightMs:flight?(flight.hitAt-flight.releaseAt)*1000:null});
        for(let j=0;j<100&&g.throwing;j++)g.update(.015);
        if(g.throwing)throw Error('throw recovery');
        if(n===10){
          if(g.hitstopRemaining<.02||Q.geometry().staffBusy)throw Error('no recovery window in heavy hold');
          const next=g.runners.find(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number));
          if(!next||!g.throwSupply(next.id)||!g.throwing)throw Error('next throw not accepted during hold');
          const scene=g.sceneTime;g.update(.01);
          if(g.throwing.elapsed<.009||Math.abs(g.sceneTime-scene)>1e-8)throw Error('next throw clock was frozen');
          recoveryDuringHold=true;
          for(let j=0;j<100&&g.throwing;j++)g.update(.015);
          if(g.throwing)throw Error('next throw recovery');
        }
      }
      if(!records.some(x=>x.mode==='fever')||!records.some(x=>x.mode==='inferno'))throw Error('missing modes');
      if(!recoveryDuringHold)throw Error('missing rapid recovery test');
      g.assertReady();return {records,captures,recoveryDuringHold};
    }''')
    assert not errors,errors
    (out/'impact-lab.json').write_text(json.dumps(results,indent=2))
    for name,data in game_results.pop('captures').items():(out/f'mobile-{name}.png').write_bytes(base64.b64decode(data))
    (out/'live-hitstop.json').write_text(json.dumps(game_results,indent=2))
    print('Live mobile impact events',game_results,flush=True)
    page.locator('#levelsBtn').click()
    page.emulate_media(reduced_motion='reduce')
    page.locator('#impactReducedNotice').wait_for(state='visible',timeout=5000)
    assert page.evaluate("SnackDashLandscapeQA.cameraSettings().reduced")
    page.locator('#impactMotion').select_option('on')
    assert page.evaluate("!SnackDashLandscapeQA.cameraSettings().reduced && SnackDashLandscapeQA.cameraSettings().flash")
    page.locator('#impactFlash').uncheck()
    assert page.evaluate("!SnackDashLandscapeQA.cameraSettings().flash")
    page.locator('#impactFlash').check()
    page.locator('#impactTestBtn').click()
    camera=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA;
      g.cameraPreviewAt=null;g.impactClock=0;
      const a=Q.trace().impact;g.impactClock=.065;const b=Q.trace().impact;
      return {a,b,typography:[8,88,888,8888].map(Q.calloutTypography)};
    }""")
    assert math.hypot(*camera['a']['appliedCameraCss'].values())>=14,camera
    assert math.hypot(camera['b']['appliedCameraCss']['x']-camera['a']['appliedCameraCss']['x'],camera['b']['appliedCameraCss']['y']-camera['a']['appliedCameraCss']['y'])>=14
    sizes=camera['typography']
    assert all(abs(t['glyphCss']-sizes[0]['glyphCss'])<.01 and abs(t['scaleX']-t['scaleY'])<1e-6 for t in sizes),sizes
    assert sizes[2]['inkWidthCss']>2.6*sizes[0]['inkWidthCss'],sizes
    assert all(t['padXCss']>=3.999 and t['padYCss']>=2.999 for t in sizes),sizes
    assert camera['a']['appliedFlashAlpha']>=.55,camera
    (out/'camera-diagnostic.json').write_text(json.dumps(camera,indent=2))
    page.locator('#levelsBtn').click()
    page.locator('#impactMotion').select_option('off')
    page.locator('#impactTestBtn').click()
    assert page.evaluate("Math.hypot(...Object.values(SnackDashLandscapeQA.trace().impact.appliedCameraCss))===0")
    assert not errors,errors
    b.close()
