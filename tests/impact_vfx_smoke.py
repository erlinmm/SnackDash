from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,os
game,lab=map(lambda p:Path(p).resolve(),sys.argv[1:3])
out=game.parent/'impact-evidence';out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,**({'executable_path':os.environ['CHROMIUM']} if os.environ.get('CHROMIUM') else {}),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=b.new_page(viewport={'width':1440,'height':900},reduced_motion='no-preference');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(lab.as_uri(),wait_until='load',timeout=90000)
    page.wait_for_function('window.SnackDashVfxQA?.ready===true',timeout=90000)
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
    page=b.new_page(viewport={'width':1280,'height':720},reduced_motion='no-preference')
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.evaluate('window.requestAnimationFrame=()=>0')
    page.set_content(game.read_text(),wait_until='load',timeout=90000)
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=90000)
    page.locator('#runnerPilotBtn').click()
    game_results=page.evaluate('''()=>{
      const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,M=GameMath;
      for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
      const records=[];
      for(let n=0;n<11;n++){
        for(let j=0;j<300&&(g.throwing||Q.geometry().staffBusy||g.supplierQueued);j++)g.update(.015);
        let r;for(let j=0;j<100&&!r;j++){r=g.runners.filter(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number)).sort((a,b)=>a.successes-b.successes||a.y-b.y)[0];if(!r)g.update(.025)}
        if(!r)throw Error('no valid target');
        const score=g.score,expected=M.resolveHit(g.combo,g.fever,r.successes,true,g.debugRules);
        if(!g.throwSupply(r.id)||!g.throwing)throw Error('throw start');
        for(let j=0;j<50&&g.throwing&&!g.throwing.hit;j++)g.update(.01);
        if(g.score!==score+expected.delta||g.combo!==expected.combo)throw Error('score transaction');
        const s=Q.trace().impact,mode=g.inferno?'inferno':g.fever?'fever':'normal';
        if(!s||s.last.mode!==mode||s.last.tier!==Math.min(4,r.successes)||s.scheduled>s.cap)throw Error('missing impact '+n);
        if(mode!=='normal'){
          if(g.hitstopRemaining<.02)throw Error('missing hitstop');
          const before=g.sceneTime,time=g.remaining,clock=g.impactClock,elapsed=g.throwing?.elapsed;
          g.update(.01);
          if(Math.abs(g.sceneTime-before)>1e-8||Math.abs(g.remaining-time+.01)>1e-7||g.impactClock<=clock)throw Error('clock split');
          if(elapsed!==undefined&&g.throwing&&g.throwing.elapsed<=elapsed)throw Error('throw recovery delayed');
          Q.trace();
          for(const p of Q.targetPoints())if(Q.pickAt(...p.point)!==p.id)throw Error('shake target mismatch');
        }
        records.push({n,combo:g.combo,mode,stop:s.last.stopMs,count:s.scheduled,tier:s.last.tier});
        for(let j=0;j<100&&g.throwing;j++)g.update(.015);
        if(g.throwing)throw Error('throw recovery');
      }
      if(!records.some(x=>x.mode==='fever')||!records.some(x=>x.mode==='inferno'))throw Error('missing modes');
      g.assertReady();return records;
    }''')
    assert not errors,errors
    (out/'impact-lab.json').write_text(json.dumps(results,indent=2))
    (out/'live-hitstop.json').write_text(json.dumps(game_results,indent=2))
    print('Live impact events',game_results,flush=True)
    b.close()
