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

def mobile(browser):
    c=browser.new_context(viewport={"width":915,"height":412},device_scale_factor=1,is_mobile=True,has_touch=True,offline=True)
    page=c.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(HTML.as_uri())
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=60000)
    page.locator("#runnerPilotBtn").click()
    page.wait_for_function("SnackDashDebug.getGame()?.phase==='playing'",timeout=15000)
    result=page.evaluate("""()=>new Promise(resolve=>{let n=0,start=null;function frame(t){if(start===null)start=t;n++;if(t-start>=1500)resolve({fps:Math.round(n*1000/(t-start)),count:SnackDashDebug.getGame().runners.length});else requestAnimationFrame(frame)}requestAnimationFrame(frame)})""")
    assert result["count"]==8 and result["fps"]>0,result
    page.locator("#gameScreen").screenshot(path=str(OUT/"mobile-landscape.png"))
    (OUT/"mobile-fps.json").write_text(json.dumps(result))
    assert not errors,errors
    print("Mobile emulation frame callback rate (not real-device performance):",result)
    c.close()

with sync_playwright() as p:
    browser=p.chromium.launch()
    run(browser)
    mobile(browser)
    browser.close()
