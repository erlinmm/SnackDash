#!/usr/bin/env python3
"""Offline actual R13 gameplay and in-game full-cel review."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML=Path(sys.argv[1]).resolve()
OUT=HTML.parent/"r13-evidence"
OUT.mkdir(exist_ok=True)

def run(browser):
    context=browser.new_context(viewport={"width":1280,"height":720},device_scale_factor=1,offline=True)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
    page.add_init_script("window.requestAnimationFrame=()=>0")
    page.goto(HTML.as_uri())
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=60000)
    contract=page.evaluate("""()=>{
      const p=SnackDashAssetPack,m=p.manifest,a=m.actors.runners;
      return {engine:m.illustratedEngine,pilot:!!window.SnackDashRunnerPilot,actors:a.map(x=>x.id),
        old:Object.keys(p.sprites).filter(k=>k.startsWith('demo/runner/')&&!k.includes('/illustrated/')),
        frames:a.map(x=>new Set(Object.values(x.illustrated.actions).flatMap(id=>m.clips[id].frames.map(f=>f.image))).size)};
    }""")
    assert contract=={"engine":"full-cel-v1","pilot":False,"actors":["blue","blue-adapted"],"old":[],"frames":[48,48]},contract
    # Real city art + profile on the actual renderer for each mode and staff.
    for mode in ("normal","fever","inferno"):
        page.evaluate("mode=>SnackDashLandscapeQA.inspect(mode)",mode)
        data=page.evaluate("""()=>{
          const t=SnackDashLandscapeQA.trace();return {mode:t.mode,runners:t.runners.map(r=>({id:r.id,athlete:r.athleteId,frame:r.frame.celId,full:r.illustrated,ground:r.ground})),shadows:t.shadows,street:t.nodes.find(n=>n.id==='street').key};
        }""")
        assert data["mode"]==mode and data["street"]=="bg/"+mode
        assert {r["athlete"] for r in data["runners"]}=={"blue","blue-adapted"}
        assert all(r["full"] for r in data["runners"])
        for r in data["runners"]:
            s=next(s for s in data["shadows"] if s["id"]==r["id"])
            assert s["dx"]>0 and s["dy"]>0 and abs(s["foot"][1]-r["ground"][1])<.001
        page.locator("#gameScreen").screenshot(path=str(OUT/f"scene-{mode}.png"))
        page.locator("#levelsBtn").click()
    page.locator("#pilotQuiet").check()
    page.locator("#runnerPilotBtn").click()
    start="""()=>{const g=SnackDashDebug.getGame();for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
      g.goFlash=0;g.assertReady();g.draw();if(g.phase!=='playing'||!g.pilotReview||!g.nonPersistent||g.debugRules)throw Error('Not real review race')}"""
    page.evaluate(start)
    check_roster="""()=>{const g=SnackDashDebug.getGame(),a=SnackDashAssetPack.manifest.actors.runners,t=SnackDashLandscapeQA.trace();
      const names=g.runners.map(r=>a[r.artIndex].id);if(names.length!==8||names.filter(n=>n==='blue').length!==4||names.filter(n=>n==='blue-adapted').length!==4)throw Error('Roster '+names);
      if(!t.runners.every(r=>r.illustrated&&!r.pilot&&r.frame.image.includes('/illustrated/')))throw Error('Mixed engines');
      return {combo:g.combo,mode:t.mode,spawned:g.nextId-1}}"""
    assert page.evaluate(check_roster)["spawned"]==8
    # Drive ordinary rules through 5/10 combos, not artificial visual flags.
    hit="""correct=>{
      const g=SnackDashDebug.getGame(),M=GameMath,Q=SnackDashLandscapeQA;
      for(let i=0;i<120&&g.throwing;i++)g.update(.02);
      let r;
      for(let i=0;i<60&&!r;i++){r=g.runners.filter(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number)===correct).sort((a,b)=>a.successes-b.successes||a.y-b.y)[0];if(!r)g.update(.03)}
      if(!r||!g.throwSupply(r.id))throw Error('No real target '+correct);
      const before=g.score,bib=r.number,supply=g.throwing.supply.number,expected=M.resolveHit(g.combo,g.fever,r.successes,correct,g.debugRules),after=expected.inferno?'inferno':expected.fever?'fever':'normal';
      const frames=new Set(),modes=new Set(),wanted=correct?(after==='normal'?'catch':after):'miss';
      let attached=false,rebound=false,jump=0,shadow=false,flight=false,observed=false,contact=false,hitFrame=null;
      for(let i=0;i<100&&(g.throwing||i<45);i++){
        g.update(.02);
        const t=Q.trace(),pose=t.runners.find(x=>x.id===r.id);
        if(t.projectile)flight=true;
        if(t.events.some(e=>e.type===(correct?'hit':'miss')&&e.runnerId===r.id))contact=true;
        if(pose?.action===wanted&&contact){observed=true;frames.add(pose.frame.celId);modes.add(pose.animationMode);
          if(!hitFrame)hitFrame=pose.frame.celId;
          attached ||= !!pose.payload?.item&&pose.attachItem==='hand';jump=Math.max(jump,pose.jump||0);
          const s=t.shadows.find(s=>s.id===r.id);if(s&&Math.abs(s.foot[1]-pose.ground[1])<.001&&s.dx>0){shadow=true;if(pose.jump>5&&!(s.air>0))throw Error('Jump shadow failed')}
          if(!correct&&pose.payload)throw Error('Miss incorrectly held supply');
        }
        if(t.deflections.some(d=>d.item.number===supply&&d.direction===-1&&d.x<d.forehead.x))rebound=true;
      }
      if(g.throwing||g.score!==before+expected.delta||g.combo!==expected.combo||r.number!==(correct?M.transformRunnerNumber(bib,supply):bib))throw Error('Gameplay transaction changed');
      if(!contact||!flight)throw Error('No real flight/contact');
      if(observed&&(!shadow||(correct&&!attached)||(!correct&&!rebound)))throw Error('Bad visible reaction '+JSON.stringify({wanted,attached,rebound,shadow}));
      g.assertReady();return {after,observed,frames:[...frames],attached,rebound,jump,hitFrame,modes:[...modes],athlete:SnackDashAssetPack.manifest.actors.runners[r.artIndex].id}
    }"""
    results=[]
    for i in range(1,12):
        result=page.evaluate(hit,True)
        results.append(result)
        state=page.evaluate(check_roster)
        assert state["combo"]==i and state["mode"]==("inferno" if i>=10 else "fever" if i>=5 else "normal"),state
        if i in (1,5,10,11):
            page.locator("#gameScreen").screenshot(path=str(OUT/f"real-hit-{i}.png"))
    assert any(x["after"]=="normal" and x["attached"] for x in results),results
    assert any(x["after"]=="fever" and any(f.startswith("V") for f in x["frames"]) for x in results),results
    assert any(x["after"]=="inferno" and x["jump"]>5 and any(f.startswith("I") for f in x["frames"]) for x in results),results
    miss=page.evaluate(hit,False)
    assert miss["after"]=="normal",miss
    assert miss["observed"] and miss["rebound"] and miss["hitFrame"]=="M03",miss
    assert page.evaluate(check_roster)["mode"]=="normal"
    page.locator("#gameScreen").screenshot(path=str(OUT/"real-miss.png"))
    # Spawn replacements under real traffic.
    arrivals=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),first=g.nextId;let lanes=new Set();
      for(let i=0;i<1400&&g.nextId<first+8;i++){g.update(.05);for(const r of g.runners)if(r.illustratedLane)lanes.add(r.illustratedLane.name)}
      return {new:g.nextId-first,lanes:[...lanes]};
    }""")
    assert arrivals["new"]>=8,arrivals
    page.evaluate(check_roster)
    page.locator("#restartBtn").click()
    page.evaluate(start)
    assert page.evaluate(check_roster)["spawned"]==8
    page.locator("#levelsBtn").click()
    # Both athletes' independent sequence/transition inspector.
    page.locator("#playtestDebugBtn").click()
    assert page.locator("#debugRunnerGrid input").count()==2
    for athlete in ("blue","blue-adapted"):
        page.locator(f'[data-review-athlete-id="{athlete}"]').click()
        assert page.locator("#runnerReviewDialog").is_visible()
        assert page.locator("#runnerReviewSequence option").count()==15
        page.locator("#runnerReviewSequence").select_option(athlete+"/full/inferno-transition")
        for mode in ("normal","fever","inferno"):
            page.locator("#runnerReviewBackground").select_option(mode)
            page.locator("#runnerReviewSeek").evaluate("(el)=>{el.value=1350;el.dispatchEvent(new Event('input',{bubbles:true}))}")
            assert "tokyo/"+mode in page.locator("#runnerReviewRef").input_value()
            page.locator("#runnerReviewCanvas").screenshot(path=str(OUT/f"{athlete}-{mode}-jump.png"))
        page.locator("#runnerReviewNextFrame").click()
        page.locator("#runnerReviewClose").click()
    page.locator("#debugRunnerDone").click()
    assert not errors,errors
    (OUT/"results.json").write_text(json.dumps({"contract":contract,"hits":results,"miss":miss,"arrivals":arrivals},indent=2))
    print("PASS: only 2 full-cel athletes, 48 exact registered cels each; real hit/miss, modes, Inferno jump, ground shadows, replacement and review")
    context.close()

def mobile(browser, preference):
    """Use the real animation clock on a phone-sized, high-DPI Chromium page,
    then sample every drawn cel using deterministic game updates.
    """
    c=browser.new_context(viewport={"width":915,"height":412},device_scale_factor=3.5,
                          is_mobile=True,has_touch=True,offline=True,reduced_motion=preference)
    page=c.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
    page.goto(HTML.as_uri())
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=60000)
    assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")==(preference=="reduce")
    page.locator("#runnerPilotBtn").click()
    page.wait_for_function("SnackDashDebug.getGame()?.phase==='playing'",timeout=20000)
    # Observe a single runner's changing cel IDs in the actual requestAnimationFrame
    # loop. Counting screen refreshes alone used to accept completely frozen runners.
    live=page.evaluate("""()=>new Promise((resolve,reject)=>{
      let start=null,n=0,last=-Infinity,frames=new Map(),initial=SnackDashDebug.getGame().sceneTime;
      function tick(t){try{
        if(start===null)start=t;n++;
        if(t-last>=45){
          last=t;const trace=SnackDashLandscapeQA.trace();
          for(const r of trace.runners)if(r.action==='run'&&trace.assets.some(a=>a.key===r.frame.image)){
            let row=frames.get(r.id);if(!row)frames.set(r.id,row={athlete:r.athleteId,frames:new Set()});
            row.frames.add(r.frame.celId);
          }
        }
        const best={blue:0,'blue-adapted':0};
        for(const r of frames.values())best[r.athlete]=Math.max(best[r.athlete]||0,r.frames.size);
        if((t-start>=1500&&Object.values(best).every(n=>n>=4))||t-start>=6000)
          resolve({fps:Math.round(n*1000/Math.max(1,t-start)),count:SnackDashDebug.getGame().runners.length,advanced:SnackDashDebug.getGame().sceneTime-initial,best});
        else requestAnimationFrame(tick);
      }catch(e){reject(e)}}
      requestAnimationFrame(tick);
    })""")
    assert live["count"]==8 and live["fps"]>0 and live["advanced"]>0.4 and min(live["best"].values())>=4,(preference,live)
    page.locator("#gameScreen").screenshot(path=str(OUT/f"mobile-{preference}-live.png"))

    # The same page, real game/renderer, deterministic 25ms steps. Select
    # two visible athletes and explicitly exercise the traffic planner.
    # A forced replan requests the opposite lane during each crossing.
    # There is no fake animation or custom pose sampler in this test.
    gait=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),qa=SnackDashLandscapeQA,pack=SnackDashAssetPack;
      const actors=pack.manifest.actors.runners;
      const chosen=actors.map(a=>g.runners.filter(r=>actors[r.artIndex].id===a.id).sort((a,b)=>a.y-b.y)[0]);
      const desired=new Map(),originalCost=g.traffic.laneCost;
      for(let i=0;i<chosen.length;i++){
        const r=chosen[i];if(!r)throw Error('Missing variant');
        // Arrange visible, low-depth targets; not changing scoring or mode.
        r.y=290+35*i;r.laneIndex=r.targetLaneIndex=1;r.lane=g.traffic.laneOffset(r,1);
        r.illustratedLane=null;desired.set(r.id,1);
      }
      g.traffic.laneCost=(r,index)=>index===(desired.get(r.id)??r.targetLaneIndex)?0:100;
      const rows=chosen.map(r=>({athlete:actors[r.artIndex].id,run:[],left:[],right:[],lift:0,shadow:0,runSprites:new Set(),leftSprites:new Set(),rightSprites:new Set()}));
      function collect(trace,r,row,key,prefix){
        const p=trace.runners.find(p=>p.id===r.id);if(!p)throw Error('Test target retired');
        if(!p.frame.celId.startsWith(prefix))return;
        if(!trace.assets.some(a=>a.key===p.frame.image))throw Error('Pose not actually drawn');
        if(!row[key].includes(p.frame.celId))row[key].push(p.frame.celId);
        const sprite=pack.sprites[p.frame.image];row[key+'Sprites'].add(sprite.page+':'+sprite.rect.join(','));
        const shadow=trace.shadows.find(s=>s.id===r.id);
        if(!shadow||shadow.frame!==p.frame.image||Math.abs(shadow.foot[1]-p.ground[1])>.001||shadow.dx<=0)throw Error('Cel/shadow registration mismatch');
        row.lift=Math.max(row.lift,p.lift);row.shadow=Math.max(row.shadow,shadow.air);
      }
      try{
        for(let i=0;i<40;i++){g.update(.025);const trace=qa.trace();chosen.forEach((r,j)=>collect(trace,r,rows[j],'run','F'))}
        for(let j=0;j<chosen.length;j++)desired.set(chosen[j].id,j===0?0:2);
        function crossing(indices,keys){
          g.traffic.plan(true);
          const old=chosen.map(r=>r.lane),active=[];
          for(let i=0;i<32;i++){
            if(i>0){g.traffic.plan(true);chosen.forEach((r,j)=>{if(r.targetLaneIndex!==indices[j])throw Error('Mid-crossing target changed')})}
            g.update(.025);const trace=qa.trace();
            chosen.forEach((r,j)=>{
              const lane=r.illustratedLane;if(i===0)active[j]=lane;
              if(lane!==active[j])throw Error('Lane action restarted');
              const direction=g.traffic.laneOffset(r,indices[j])<old[j]?-1:1;
              if(direction*(r.lane-old[j])<-.0001)throw Error('Wrong lane movement');
              collect(trace,r,rows[j],keys[j],keys[j]==='left'?'L':'R');
            });
            // Demand reversal while entry cels still have zero progress.
            if(i===0)chosen.forEach((r,j)=>desired.set(r.id,indices[j]===1?(j===0?0:2):1));
          }
          chosen.forEach((r,j)=>{if(!active[j].done||Math.abs(r.lane-g.traffic.laneOffset(r,indices[j]))>.003)throw Error('Crossing incomplete')});
        }
        crossing([0,2],['left','right']);
        crossing([1,1],['right','left']);
      }finally{g.traffic.laneCost=originalCost}
      return rows.map(r=>({...r,runSprites:r.runSprites.size,leftSprites:r.leftSprites.size,rightSprites:r.rightSprites.size}));
    }""")
    expected=lambda prefix: {prefix+str(i).zfill(2) for i in range(1,9)}
    for row in gait:
        assert set(row["run"])==expected("F") and set(row["left"])==expected("L") and set(row["right"])==expected("R"),(preference,row)
        assert row["runSprites"]==row["leftSprites"]==row["rightSprites"]==8 and row["lift"]>0 and row["shadow"]>0,(preference,row)
        assert row["left"]==sorted(row["left"]) and row["right"]==sorted(row["right"]),(preference,row)
    page.locator("#restartBtn").click()
    page.wait_for_function("SnackDashDebug.getGame()?.phase==='playing'",timeout=20000)
    # Activate Inferno through genuine successful throws (ordinary thresholds).
    # No directly assigned mode flags or fake impact calls.
    jump=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),M=GameMath,Q=SnackDashLandscapeQA;
      function choose(){
        let r;for(let i=0;i<60&&!r;i++){
          r=g.runners.filter(r=>g.onScreen(r)&&M.matches(g.supplies.held.number,r.number)).sort((a,b)=>a.successes-b.successes||a.y-b.y)[0];
          if(!r)g.update(.03);
        }
        if(!r||!g.throwSupply(r.id))throw Error('No correct real target');return r;
      }
      for(let i=1;i<=9;i++){choose();for(let k=0;k<100&&g.throwing;k++)g.update(.02);if(g.combo!==i||g.throwing)throw Error('Incorrect combo '+g.combo)}
      const attempts=[];
      for(let i=10;i<=12;i++){
        const r=choose(),id=r.id,frames=new Set();let peak=0,landed=false,air=0,attached=false,shadowAligned=true,highFrame=null;
        for(let k=0;k<60;k++){
          g.update(.02);const t=Q.trace(),p=t.runners.find(p=>p.id===id);
          if(!p||p.action!=='inferno')continue;
          if(!t.assets.some(a=>a.key===p.frame.image))throw Error('Inferno pose not drawn');
          frames.add(p.frame.celId);
          if(p.jump>peak){peak=p.jump;highFrame=p.frame.celId}
          if(peak>0&&p.jump===0)landed=true;
          attached ||= !!p.payload?.item&&p.attachItem==='hand';
          const s=t.shadows.find(s=>s.id===id);
          if(!s||Math.abs(s.foot[1]-p.ground[1])>.001||s.dx<=0)shadowAligned=false;else if(p.jump>0)air=Math.max(air,s.air);
        }
        if(g.combo!==i||!g.inferno||g.throwing)throw Error('Inferno transaction changed');
        attempts.push({frames:[...frames],peak,landed,air,attached,shadowAligned,highFrame});
        if(attempts.some(a=>a.peak>5&&a.landed&&a.attached&&a.air>0&&a.shadowAligned&&a.frames.includes('I06')&&a.frames.includes('I08')))break;
      }
      g.assertReady();return attempts;
    }""")
    assert any(a["peak"]>5 and a["landed"] and a["attached"] and a["air"]>0 and a["shadowAligned"] and "I06" in a["frames"] and "I08" in a["frames"] for a in jump),(preference,jump)
    page.locator("#gameScreen").screenshot(path=str(OUT/f"mobile-{preference}-inferno.png"))
    (OUT/f"mobile-{preference}-motion.json").write_text(json.dumps({"preference":preference,"live":live,"gait":gait,"jump":jump},indent=2))
    assert not errors,(preference,errors)
    print("PASS mobile motion",preference,": live cel progression; both athletes F01-F08/L01-L08/R01-R08; forced replan; real Inferno takeoff/landing and ground shadow",flush=True)
    c.close()

with sync_playwright() as p:
    browser=p.chromium.launch()
    run(browser)
    for preference in ('reduce','no-preference'):
        mobile(browser,preference)
    browser.close()
