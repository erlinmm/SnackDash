#!/usr/bin/env python3
"""Offline R17 integration: real gameplay, full-cel motion and passive mobile measurements."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML=Path(sys.argv[1]).resolve()
OUT=HTML.parent/"r17-evidence"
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
      const names=[...g.runners,...g.entryQueue.map(q=>q.old)].map(r=>a[r.artIndex].id);if(names.length!==8||names.filter(n=>n==='blue').length!==4||names.filter(n=>n==='blue-adapted').length!==4)throw Error('Active + queued roster '+names);
      if(!t.runners.every(r=>r.illustrated&&!r.pilot&&r.frame.image.includes('/illustrated/')))throw Error('Mixed engines');
      return {combo:g.combo,mode:t.mode,spawned:g.nextId-1}}"""
    assert page.evaluate(check_roster)["spawned"]==8
    # Isolate two actual game runners to test the traffic planner/renderer
    # under a controlled same-lane pass. Do not change the production
    # scoring path; restart this nonpersistent review race afterward.
    motion=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),qa=SnackDashLandscapeQA,I=SnackDashIllustrated,c=SnackDashAssetPack.manifest.scene.perspective.speed;
      const roster=g.runners.slice(),[fast,slow]=roster;
      fast.y=330;slow.y=360;fast.baseSpeed=40;slow.baseSpeed=30;fast.successes=1;slow.successes=0;
      for(const r of [fast,slow]){r.laneIndex=r.targetLaneIndex=1;r.laneJitter=0;r.lane=g.traffic.laneOffset(r,1);r.illustratedLane=null;r.laneChangeCooldown=0;r.acceleration=null;r.accelerationGate=null;r.laneBoostUntil=r.laneRecoveryUntil=r.laneRestUntil=r.laneRunRemaining=0;r.locomotionSpeed=g.traffic.locomotionSpeed(r)}
      g.runners=[fast,slow];
      const factors=[205,452.5,700].map(y=>g.traffic.speed(slow,y)/g.traffic.locomotionSpeed(slow));
      const before=qa.trace().runners.map(r=>r.id);
      const drawn=()=>qa.lastFrame().runners.map(r=>r.id);
      const oldOrder=drawn();
      let crossed=false,orderChanged=false,stayed=true,maxError=0;
      for(let i=0;i<70;i++){
        const expect=g.traffic.predictY(fast,.025),old=fast.y;
        g.traffic.move(.025);g.sceneTime+=.025;
        maxError=Math.max(maxError,Math.abs(fast.y-expect));
        if(fast.y<=old)throw Error('Unwanted braking');
        stayed&&=fast.targetLaneIndex===1&&slow.targetLaneIndex===1;
        if(fast.y>slow.y){crossed=true;qa.trace();orderChanged=drawn().at(-1)===fast.id;break}
      }
      // One runner, actual glyph sizes and mask coverage, real canvas alpha.
      g.runners=[slow];slow.y=220;slow.illustratedLane=null;slow.speed=slow.baseSpeed;slow.locomotionSpeed=slow.baseSpeed;
      const bubble=()=>qa.trace().bubbleStates.find(x=>x.id===slow.id);
      let far=bubble();
      // This is a deliberate near-to-far fixture reposition. Give the
      // real fade-in time to settle, rather than expecting instant opacity.
      for(let i=0;i<8;i++){g.sceneTime+=.025;far=bubble()}
      if(!far||far.alpha<.999)throw Error('Far bubble not visible '+JSON.stringify(far));
      const compact=qa.trace().callouts.find(b=>b.id===slow.id);
      if(!compact)throw Error('Missing rendered compact bubble');
      const margins={x:(compact.w-compact.inkWidth)/(compact.oldWidth-compact.inkWidth),y:(compact.h-compact.bubbleGlyph)/(compact.oldHeight-compact.bubbleGlyph),tapW:compact.tapW,oldWidth:compact.oldWidth,angle:compact.angle};
      slow.y=585;let fade=null,hidden=null,threshold=null;
      for(let i=0;i<100;i++){
        g.sceneTime+=.025;const q=bubble();
        if(!q)throw Error('Near bubble state unavailable');
        if(q.target===0&&!threshold)threshold=q;
        if(q.alpha>.001&&q.alpha<.999&&q.target===0)fade=q;
        if(q.target===0&&q.alpha<=.001){hidden=q;break}
      }
      // Find an actual foreground body that covers the rear bib. No
      // synthetic opacity and no direct manipulation of the bubble state.
      g.runners=[slow,fast];slow.y=585;slow.lane=g.traffic.laneOffset(slow,1);slow.illustratedLane=null;
      fast.lane=g.traffic.laneOffset(fast,1);fast.illustratedLane=null;
      let covered=null,rendered=null,found=null;
      for(let y=595;y<=695;y+=5){
        fast.y=y;const trace=qa.trace(),q=trace.bubbleStates.find(b=>b.id===slow.id);
        if(q?.covered&&q.occlusion>.35&&q.bibGlyphPx>=q.bubbleGlyphPx){found=y;break}
      }
      if(found===null)throw Error('No occlusion fixture from actual rendered alpha silhouettes');
      fast.y=found;
      for(let i=0;i<8;i++){
        g.sceneTime+=.025;const trace=qa.trace();
        covered=trace.bubbleStates.find(b=>b.id===slow.id);rendered=trace.callouts.find(b=>b.id===slow.id);
      }
      if(!covered?.covered||covered.alpha<.99||!rendered)throw Error('Occluded bib did not produce visible bubble '+JSON.stringify({covered,rendered,found}));
      // Moving the front runner sideways makes the large rear bib readable
      // again; its restored bubble must use the original fade-out.
      fast.lane=g.traffic.laneOffset(fast,2);
      let cleared=null;
      for(let i=0;i<15;i++){g.sceneTime+=.025;const q=bubble();if(q&&!q.covered&&q.target===0&&q.alpha<=.001){cleared=q;break}}
      g.runners=roster;
      return {factors,maxError,crossed,stayed,oldOrder,orderChanged,far,threshold,fade,hidden,margins,covered,rendered,cleared};
    }""")
    assert all(abs(x-y)<1e-8 for x,y in zip(motion["factors"],[.35,1.15,2.8])),motion
    assert motion["crossed"] and motion["stayed"] and motion["orderChanged"] and motion["maxError"]<1e-8,motion
    assert motion["far"]["bibGlyphPx"]<motion["far"]["bubbleGlyphPx"],motion
    assert motion["threshold"] and motion["threshold"]["bibGlyphPx"]>=motion["threshold"]["bubbleGlyphPx"],motion
    assert motion["fade"] and motion["hidden"],motion
    assert abs(motion["margins"]["x"]-1/3)<1e-8 and abs(motion["margins"]["y"]-1/3)<1e-8,motion
    assert motion["margins"]["tapW"]>=motion["margins"]["oldWidth"],motion
    assert abs(motion["margins"]["angle"]-90)<.1 and 60-1e-6<=motion["rendered"]["angle"]<=120+1e-6,motion
    assert motion["covered"]["alpha"]>=.99 and motion["covered"]["occlusion"]>=.12 and motion["rendered"]["covered"] and motion["cleared"],motion
    (OUT/"r17-motion-and-bubble.json").write_text(json.dumps(motion,indent=2))
    page.locator("#restartBtn").click()
    page.evaluate(start)
    # Real throw at two controlled depths. Preserve the actual contact
    # transaction and compare the rendered flight size to the held item.
    flights=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,M=GameMath;
      const rows=[];
      for(const depth of [240,625]){
        for(let i=0;i<100&&g.throwing;i++)g.update(.02);
        const r=g.runners.find(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number));
        if(!r)throw Error('No real match');
        r.y=depth;r.baseSpeed=12;r.locomotionSpeed=12;r.acceleration=null;r.accelerationGate=null;r.laneBoostUntil=r.laneRecoveryUntil=r.laneRestUntil=r.laneRunRemaining=0;
        r.illustratedLane=null;r.laneIndex=r.targetLaneIndex=1;r.lane=g.traffic.laneOffset(r,1);r.laneChangeCooldown=20;
        if(!g.throwSupply(r.id))throw Error('Could not throw');
        let shots=[],held=null,first=null;
        for(let i=0;i<55;i++){
          g.update(.01);const trace=Q.trace(),p=trace.runners.find(p=>p.id===r.id);
          if(trace.projectile){const q=trace.projectile;shots.push({size:q.size,progress:q.progress,start:q.startSize,end:q.endSize});if(Math.abs(q.size-(q.startSize+(q.endSize-q.startSize)*q.progress))>1e-7)throw Error('Flight scale discontinuity')}
          if(!held&&p?.payload?.item){held=p.payload.dim;first=p.frame.celId;}
        }
        if(shots.length<8||held===null)throw Error('Missing flight/contact');
        rows.push({depth,shots,held,first});
      }
      return rows;
    }""")
    assert flights[0]["shots"][-1]["end"]<flights[0]["shots"][0]["start"],flights
    assert flights[1]["shots"][-1]["end"]>flights[1]["shots"][0]["start"],flights
    for row in flights:
        assert row["first"]=="C04" and abs(row["held"]-row["shots"][-1]["end"])<5,row
    (OUT/"r17-projectile-perspective.json").write_text(json.dumps(flights,indent=2))
    page.locator("#restartBtn").click()
    page.evaluate(start)
    # Drive ordinary rules through 5/10 combos, not artificial visual flags.
    hit="""correct=>{
      const g=SnackDashDebug.getGame(),M=GameMath,Q=SnackDashLandscapeQA;
      for(let i=0;i<120&&g.throwing;i++)g.update(.02);
      let r;
      for(let i=0;i<60&&!r;i++){r=g.runners.filter(x=>g.onScreen(x)&&M.matches(g.supplies.held.number,x.number)===correct).sort((a,b)=>a.successes-b.successes||a.y-b.y)[0];if(!r)g.update(.03)}
      if(!r||!g.throwSupply(r.id))throw Error('No real target '+correct);
      const before=g.score,bib=r.number,supply=g.throwing.supply.number,expected=M.resolveHit(g.combo,g.fever,r.successes,correct,g.debugRules),after=expected.inferno?'inferno':expected.fever?'fever':'normal';
      const frames=new Set(),modes=new Set(),wanted=correct?(after==='normal'?'catch':after):'miss';
      let attached=false,rebound=false,jump=0,jumpSource=0,shadow=false,flight=false,observed=false,contact=false,hitFrame=null,holdSamples=0,holdMoving=false,lastHoldY=null,accelSeen=false,cruiseSeen=false;
      for(let i=0;i<100&&(g.throwing||i<85);i++){
        g.update(.02);
        const t=Q.trace(),pose=t.runners.find(x=>x.id===r.id);
        if(t.projectile)flight=true;
        if(pose?.action==='accelerate'&&contact)accelSeen=true;
        if(pose?.action==='fast_run'&&accelSeen)cruiseSeen=true;
        if(t.events.some(e=>e.type===(correct?'hit':'miss')&&e.runnerId===r.id))contact=true;
        if(pose?.action===wanted&&contact){observed=true;frames.add(pose.frame.celId);modes.add(pose.animationMode);
          if(!hitFrame)hitFrame=pose.frame.celId;
          attached ||= !!pose.payload?.item&&pose.attachItem==='hand';jump=Math.max(jump,pose.jump||0);jumpSource=Math.max(jumpSource,(pose.jump||0)/pose.s);
          if(pose.impactHold){if(pose.frame.celId!==(correct?'C04':'M03')||pose.lift!==0||Boolean(pose.payload?.item)!==correct)throw Error('Impact hold changed pose');holdSamples++;if(lastHoldY!==null&&pose.ground[1]>lastHoldY)holdMoving=true;lastHoldY=pose.ground[1]}
          const s=t.shadows.find(s=>s.id===r.id);if(s&&Math.abs(s.foot[1]-pose.ground[1])<.001&&s.dx>0){shadow=true;if(pose.jump>5&&!(s.air>0))throw Error('Jump shadow failed')}
          if(!correct&&pose.payload)throw Error('Miss incorrectly held supply');
        }
        if(t.deflections.some(d=>d.item.number===supply&&d.direction===-1&&d.x<d.forehead.x))rebound=true;
      }
      if(g.throwing||g.score!==before+expected.delta||g.combo!==expected.combo||r.number!==(correct?M.transformRunnerNumber(bib,supply):bib))throw Error('Gameplay transaction changed');
      if(!contact||!flight)throw Error('No real flight/contact');
      if(observed&&(!shadow||(correct&&!attached)||(!correct&&!rebound)))throw Error('Bad visible reaction '+JSON.stringify({wanted,attached,rebound,shadow}));
      g.assertReady();return {after,observed,frames:[...frames],attached,rebound,jump,jumpSource,holdSamples,holdMoving,hitFrame,accelSeen,cruiseSeen,modes:[...modes],athlete:SnackDashAssetPack.manifest.actors.runners[r.artIndex].id}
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
    assert any(x["after"]=="fever" and x["jumpSource"]>38 and any(f.startswith("V") for f in x["frames"]) for x in results),results
    assert any(x["after"]=="normal" and x["accelSeen"] for x in results),results
    assert any(x["after"]=="inferno" and x["jumpSource"]>75 and any(f.startswith("I") for f in x["frames"]) for x in results),results
    for mode,hold in (("normal",100),("fever",130),("inferno",150)):
        assert any(x["after"]==mode and x["attached"] and x["hitFrame"]=="C04" and x["holdSamples"]>=hold//20 and x["holdMoving"] for x in results),results
    miss=page.evaluate(hit,False)
    assert miss["after"]=="normal",miss
    assert miss["observed"] and miss["rebound"] and miss["hitFrame"]=="M03" and miss["holdSamples"]>=8 and miss["holdMoving"],miss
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
        assert page.locator("#runnerReviewSequence option").count()==24
        for direction in ("left","right"):
            page.locator("#runnerReviewSequence").select_option(athlete+"/full/lane_"+direction+"-two-leg")
        for action in ("fast_run-acceleration","lane_left-reaccelerate","lane_right-reaccelerate"):
            page.locator("#runnerReviewSequence").select_option(athlete+"/full/"+action)
        for depth in ("far","near"):
            page.locator("#runnerReviewSequence").select_option(athlete+"/full/lane_left-"+depth+"-transition")
            assert depth in page.locator("#runnerReviewRef").input_value()
        page.locator("#runnerReviewSequence").select_option(athlete+"/full/inferno-transition")
        for mode in ("normal","fever","inferno"):
            page.locator("#runnerReviewBackground").select_option(mode)
            page.locator("#runnerReviewSeek").evaluate("(el)=>{el.value=1470;el.dispatchEvent(new Event('input',{bubbles:true}))}")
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
    # Passive inspection of the already drawn frame. Calling trace() in the
    # requestAnimationFrame loop previously forced a second full scene render.
    # Measure distinct completed draws and CPU submission time; do not
    # confuse headless Chromium callback rate with real-device frame rate.
    live=page.evaluate("""()=>new Promise((resolve,reject)=>{
      let start=null,n=0,serial=-1,frames=new Map(),costs=[],initial=SnackDashDebug.getGame().sceneTime,last=null;
      function tick(t){try{
        if(start===null)start=t;
        const f=SnackDashLandscapeQA.lastFrame();
        if(f&&f.serial!==serial){
          n++;serial=f.serial;last=f;costs.push(f.drawMs);
          for(const r of f.runners)if(['run','accelerate','fast_run'].includes(r.action)&&r.frameId.startsWith('F')){
            let row=frames.get(r.id);if(!row)frames.set(r.id,row={athlete:r.athleteId,frames:new Set()});
            row.frames.add(r.frameId);
          }
        }
        const best={blue:0,'blue-adapted':0};
        for(const r of frames.values())best[r.athlete]=Math.max(best[r.athlete]||0,r.frames.size);
        if((t-start>=3000&&Object.values(best).every(n=>n>=8))||t-start>=8000){
          costs.sort((a,b)=>a-b);
          resolve({fps:Math.round(n*1000/Math.max(1,t-start)),frames:n,advanced:SnackDashDebug.getGame().sceneTime-initial,best,
            count:SnackDashDebug.getGame().runners.length,queued:SnackDashDebug.getGame().entryQueue.length,backing:last?.backing,drawMsMedian:costs[Math.floor(costs.length*.5)],drawMsP95:costs[Math.min(costs.length-1,Math.floor(costs.length*.95))],shadowCache:last?.shadowCache,printCache:last?.printCache});
        }else requestAnimationFrame(tick);
      }catch(e){reject(e)}}
      requestAnimationFrame(tick);
    })""")
    print("R17 passive mobile performance",preference,json.dumps(live),flush=True)
    (OUT/f"mobile-{preference}-performance.json").write_text(json.dumps(live,indent=2))
    assert live["count"]+live["queued"]==8 and live["count"]>=1 and live["fps"]>=8 and live["advanced"]>=1 and min(live["best"].values())>=6,(preference,live)
    assert live["backing"][0]<=1600 and live["shadowCache"]["hits"]>0 and live["shadowCache"]["projections"]<=192,(preference,live)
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
        r.y=225+55*i;r.laneIndex=r.targetLaneIndex=1;r.lane=g.traffic.laneOffset(r,1);
        r.baseSpeed=r.locomotionSpeed=12;r.acceleration=null;r.accelerationGate=null;r.laneBoostUntil=r.laneRecoveryUntil=r.laneRestUntil=r.laneRunRemaining=0;
        r.illustratedLane=null;desired.set(r.id,1);
      }
      g.traffic.laneCost=(r,index)=>index===(desired.get(r.id)??r.targetLaneIndex)?0:100;
      const rows=chosen.map(r=>({athlete:actors[r.artIndex].id,run:[],left:[],right:[],laneMs:{},reaccel:false,fastCruise:false,lift:0,shadow:0,runSprites:new Set(),leftSprites:new Set(),rightSprites:new Set()}));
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
          chosen.forEach((r,j)=>desired.set(r.id,indices[j]));
          g.traffic.plan(true);
          const old=chosen.map(r=>r.lane),active=[],finished=[false,false];
          for(let i=0;i<145&&!finished.every(Boolean);i++){
            if(i>0){g.traffic.plan(true);chosen.forEach((r,j)=>{if(!finished[j]&&r.targetLaneIndex!==indices[j])throw Error('Mid-crossing target changed')})}
            g.update(.025);const trace=qa.trace();
            chosen.forEach((r,j)=>{
              if(finished[j])return;
              const lane=r.illustratedLane;if(i===0)active[j]=lane;
              if(lane!==active[j])throw Error('Lane action restarted');
              const direction=g.traffic.laneOffset(r,indices[j])<old[j]?-1:1;
              if(direction*(r.lane-old[j])<-.0001)throw Error('Wrong lane movement');
              collect(trace,r,rows[j],keys[j],keys[j]==='left'?'L':'R');
              if(lane.done){finished[j]=true;desired.set(r.id,indices[j]);rows[j].laneMs[keys[j]]=lane.wallMs}
            });
            // Demand reversal while entry cels still have zero progress.
            if(i===0)chosen.forEach((r,j)=>desired.set(r.id,indices[j]===1?(j===0?0:2):1));
          }
          chosen.forEach((r,j)=>{if(!active[j].done||Math.abs(r.lane-g.traffic.laneOffset(r,indices[j]))>.003)throw Error('Crossing incomplete')});
        }
        function recovery(){
          for(let i=0;i<70;i++){g.update(.025);const trace=qa.trace();chosen.forEach((r,j)=>{
            const q=trace.runners.find(p=>p.id===r.id);
            if(q?.action==='accelerate')rows[j].reaccel=true;
            if(q?.action==='fast_run'&&rows[j].reaccel)rows[j].fastCruise=true;
          })}
        }
        crossing([0,2],['left','right']);
        recovery();
        crossing([1,1],['right','left']);
        recovery();
      }finally{g.traffic.laneCost=originalCost}
      return rows.map(r=>({...r,runSprites:r.runSprites.size,leftSprites:r.leftSprites.size,rightSprites:r.rightSprites.size}));
    }""")
    expected=lambda prefix: {prefix+str(i).zfill(2) for i in range(1,9)}
    for row in gait:
        assert set(row["run"])==expected("F") and set(row["left"])==expected("L") and set(row["right"])==expected("R"),(preference,row)
        assert row["runSprites"]==row["leftSprites"]==row["rightSprites"]==8 and row["lift"]>0 and row["shadow"]>0,(preference,row)
        assert row["left"]==sorted(row["left"]) and row["right"]==sorted(row["right"]),(preference,row)
        assert min(row["laneMs"].values())>1600 and max(row["laneMs"].values())<=3200,(preference,row)
        assert row["reaccel"] and row["fastCruise"],(preference,row)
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
        for(let k=0;k<65;k++){
          g.update(.02);const t=Q.trace(),p=t.runners.find(p=>p.id===id);
          if(!p||p.action!=='inferno')continue;
          if(!t.assets.some(a=>a.key===p.frame.image))throw Error('Inferno pose not drawn');
          frames.add(p.frame.celId);
          if(p.jump/p.s>peak){peak=p.jump/p.s;highFrame=p.frame.celId}
          if(peak>0&&p.jump===0)landed=true;
          attached ||= !!p.payload?.item&&p.attachItem==='hand';
          const s=t.shadows.find(s=>s.id===id);
          if(!s||Math.abs(s.foot[1]-p.ground[1])>.001||s.dx<=0)shadowAligned=false;else if(p.jump>0)air=Math.max(air,s.air);
        }
        if(g.combo!==i||!g.inferno||g.throwing)throw Error('Inferno transaction changed');
        attempts.push({frames:[...frames],peak,landed,air,attached,shadowAligned,highFrame});
        if(attempts.some(a=>a.peak>75&&a.landed&&a.attached&&a.air>0&&a.shadowAligned&&a.frames.includes('I06')&&a.frames.includes('I08')))break;
      }
      g.assertReady();return attempts;
    }""")
    assert any(a["peak"]>75 and a["landed"] and a["attached"] and a["air"]>0 and a["shadowAligned"] and "I06" in a["frames"] and "I08" in a["frames"] for a in jump),(preference,jump)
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
