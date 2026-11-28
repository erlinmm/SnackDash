"""Browser regression and real transition evidence for the illustrated demo."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = Path(os.environ.get("SNACKDASH_DEMO_HTML", ROOT/"dist/SnackDash_DemoV2.html")).resolve()
OUT = ROOT/"dist/demov2-evidence"
OUT.mkdir(parents=True, exist_ok=True)
REPORT = {"status":"running","checks":[]}

def record(name, **details):
    REPORT["checks"].append({"check":name,**details})
    print("PASS",name,details,flush=True)
    (OUT/"report.json").write_text(json.dumps(REPORT,indent=2,ensure_ascii=False))

def verify_assets():
    text=HTML.read_text()
    start=text.index("window.SnackDashAssetPack=")+len("window.SnackDashAssetPack=")
    p,_=json.JSONDecoder().raw_decode(text[start:])
    m=p["manifest"]
    assert '<meta name="snackdash-renderer" content="landscape-v2">' in text, "Missing landscape build metadata"
    assert m["id"]=="tokyo-demo" and m["schemaVersion"]==2 and m["reviewStatus"] in ("review","approved")
    for mode in ("normal","fever","inferno"):
        key=next(n for n in m["world"]["nodes"] if n.get("role")=="street")["images"][mode]
        raw=base64.b64decode(p["images"][p["sprites"][key]["page"]].split(",",1)[1])
        src=m["sourceFiles"][key]
        assert hashlib.sha256(raw).hexdigest()==src["sha256"],mode
        if (ROOT/src["path"]).exists():assert raw==(ROOT/src["path"]).read_bytes(),mode
    for k,s in p["sprites"].items():
        x,y,w,h=s["rect"]; sw,sh=s["sourceSize"]; tx,ty=s["trimOffset"]
        assert s["page"] in p["images"] and min(x,y,tx,ty)>=0 and w>0 and h>0 and tx+w<=sw and ty+h<=sh,k
    assert all(not v.startswith("data:image/svg") for v in p["images"].values())
    direct = {}
    for key, sprite in p["sprites"].items():
        page = sprite["page"]
        if page.startswith("source/"):
            source = m["sourceFiles"][key]
            if page not in direct:
                direct[page] = hashlib.sha256(base64.b64decode(
                    p["images"][page].split(",", 1)[1])).hexdigest()
            assert direct[page] == source["sha256"] and page == "source/"+source["sha256"], key
    assert direct, "Illustrated game must preserve source WebP atlas pages"
    record("source-exact WebP atlases",preserved_pages=len(direct))
    record("source-exact street plates, raster atlas metadata",sprites=len(p["sprites"]),pages=len(p["images"]),bytes=HTML.stat().st_size,cast=len(m["actors"]["runners"]),source=m["sourceCommit"])

START="""race=>{
 const tile=document.querySelector('[data-race="'+race+'"]');if(!tile)throw Error('Race unavailable');
 tile.click();document.getElementById('startBtn').click();
 const g=SnackDashDebug.getGame();
 if(!g||g.config.event!==race)throw Error('Wrong race');
 for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
 g.goFlash=0;g.assertReady();g.draw();
 if(g.phase!=='playing')throw Error('Race did not start '+g.phase);
}"""

HIT="""correct=>{
 const g=SnackDashDebug.getGame(),m=GameMath,qa=SnackDashLandscapeQA;
 const step=()=>g.update(.02);
 for(let i=0;i<100&&g.throwing;i++)step();
 let chosen;
 for(let retry=0;retry<10&&!chosen;retry++){
  chosen=g.runners.filter(r=>g.onScreen(r)&&m.matches(g.supplies.held.number,r.number)===correct)
    .sort((a,b)=>Math.abs(a.y-365)-Math.abs(b.y-365)||a.id-b.id)[0];
  if(!chosen)for(let i=0;i<5;i++)step();
 }
 if(!chosen||!g.throwSupply(chosen.id))throw Error('No tappable target for '+correct);
 const supply=g.throwing.supply.number,bib=chosen.number,before=g.score,mode=g.inferno?'inferno':g.fever?'fever':'normal';
 const expected=m.resolveHit(g.combo,g.fever,chosen.successes,correct,g.debugRules),target=correct?m.transformRunnerNumber(bib,supply):bib;
 let flight=false,caught=false,miss=false,visibleAtImpact=false,retiredAtImpact=false,outcomeEvent=false,staff=new Set(),runnerFrames=new Set();
 for(let i=0;i<100&&g.throwing;i++){
   step();const t=qa.trace();staff.add(t.staff.frame.image);
   const r=t.runners.find(r=>r.id===chosen.id);
   if(r)runnerFrames.add(r.frame.image);
   if(g.throwing&&!g.throwing.hit&&t.events.some(e=>e.type==='throw.release'&&e.runnerId===chosen.id))flight=flight||t.assets.some(a=>a.key===SnackDashAssetPack.manifest.supplies[g.throwing.supply.type].flight);
   if(g.throwing?.hit){
     outcomeEvent=outcomeEvent||t.events.some(e=>e.type===(correct?'hit':'miss')&&e.runnerId===chosen.id);
     visibleAtImpact=visibleAtImpact||Boolean(r);
     // The existing canonical engine retires off-screen targets immediately
     // after impact and does not keep their sprite in the active roster.
     // Such a hit must still resolve correctly, but has no on-screen receipt.
     retiredAtImpact=retiredAtImpact||!r;
     if(r){
       const pilot=r.frame.image.includes('/pilot/');
       if(pilot){
         const after=expected.inferno?'inferno':expected.fever?'fever':'normal';
         const wanted=correct?(after==='normal'?'catch':after):'miss';
         if(r.action!==wanted||r.animationMode!==(correct?after:mode))throw Error('Pilot action/mode mismatch: '+r.action+'/'+r.animationMode);
         if(Boolean(r.attachItem)!==correct)throw Error('Pilot prop ownership mismatch');
         for(const k of ['bib','torso','head','forehead','hand','feet_left','feet_right'])if(!r.frame.anchors[k]?.every(Number.isFinite))throw Error('Invalid pilot anchor: '+k);
         if(!correct&&!t.deflections?.some(d=>d.item.number===supply))throw Error('Missing independent head-hit deflection');
         caught=caught||correct;
       }else caught=caught||r.action==='receive_supply';
       miss=miss||t.effects.some(e=>e.id==='miss'&&e.mode===mode);
     }
   }
 }
 if(g.throwing||g.score!==before+expected.delta||g.combo!==expected.combo||g.fever!==expected.fever||g.inferno!==expected.inferno||chosen.number!==target)throw Error('Canonical outcome mismatch');
 if(!flight||staff.size<2)throw Error('Throw did not render the independent physical item and multiple staff frames');
 if(!outcomeEvent)throw Error('Missing semantic outcome event');
 if(correct&&visibleAtImpact&&!caught)throw Error('Missing on-screen receipt animation');
 if(!correct&&visibleAtImpact&&!miss)throw Error('Wrong pre-hit miss effect');
 if(!visibleAtImpact&&!retiredAtImpact)throw Error('Impact not sampled');
 g.assertReady();
 return {combo:g.combo,score:g.score,mode:g.inferno?'inferno':g.fever?'fever':'normal',before:mode,correct,staffFrames:staff.size,runnerFrames:runnerFrames.size,visibleAtImpact,retiredAtImpact,caught,miss};
}"""

STEP="""dt=>{const g=SnackDashDebug.getGame();g.update(dt);g.draw();const t=SnackDashLandscapeQA.trace();return {mode:t.mode,transition:t.transition,staff:t.staff.action,staffClip:t.staff.clip,contact:t.staff.contact,objects:t.objects,nodes:t.nodes.map(n=>({id:n.id,key:n.key,clip:n.clip,index:n.index})),events:t.events};}"""

def capture_transition(page,name,steps=42,gender='female'):
    images=[];all_steps=[]
    for i in range(steps):
        t=page.evaluate(STEP,.05)
        all_steps.append(t)
        if i%2==0:
            im=Image.open(io.BytesIO(page.locator("#gameScreen").screenshot())).convert("RGB")
            im.thumbnail((960,540))
            images.append(im)
    assert all_steps[-1]["transition"]["done"],(name,all_steps[-1]["transition"])
    images[0].save(OUT/(gender+"-"+name.replace(">","-to-")+".gif"),save_all=True,append_images=images[1:],duration=100,loop=0,optimize=True)
    t=all_steps[-1];marks=[e for e in t["events"] if e.get("type")=="marker" and e.get("transition")==name]
    # Use the latest start of this transition; earlier races can use the same id.
    start=max(i for i,e in enumerate(t["events"]) if e.get("type")=="transition.start" and e.get("transition")==name)
    marks=[e for e in t["events"][start:] if e.get("type")=="marker" and e.get("transition")==name]
    mark=lambda n:next(e for e in marks if e.get("marker")==n)
    assert t["objects"]["staff"]["costume"]==name.split(">")[-1]
    assert t["objects"]["scroll"]["skinMode"]==name.split(">")[-1] and t["objects"]["scroll"]["reveal"]==1
    assert any(s["objects"]["scroll"]["reveal"]<1 for s in all_steps),"Scroll did not animate"
    if name=="fever>inferno":
        c,k=mark("table.contact"),mark("bottle.kick")
        assert c["time"]<=k["time"] and c["elevation"]==k["elevation"]==1
        assert all(v["atHome"] and v["visible"] for v in c["props"].values())
        assert any(s["staff"]=="kick" for s in all_steps)
        assert any(s["objects"]["bottle1"]["visible"] and not s["objects"]["bottle1"]["atHome"] for s in all_steps)
        assert all(not t["objects"][f"bottle{i}"]["visible"] for i in (1,2,3))
    if name=="inferno>normal":
        assert mark("ground.contact")["time"]<=mark("costume.changed")["time"]
        grabs=[e for e in marks if e["marker"]=="bottle.grab"]
        places=[e for e in marks if e["marker"]=="bottle.place"]
        assert len(grabs)==len(places)==3
        assert all(g["time"]>=mark("costume.changed")["time"] and g["time"]<p["time"] for g,p in zip(grabs,places))
        assert any(any(s["objects"][f"bottle{i}"]["attach"] for i in (1,2,3)) for s in all_steps)
        assert all(t["objects"][f"bottle{i}"]["visible"] and t["objects"][f"bottle{i}"]["atHome"] for i in (1,2,3))
    record("real "+name, markers=[{"name":e["marker"],"time":e["time"],"elevation":e["elevation"]} for e in marks])
    return t

def open_page(browser,viewport,manual=True,touch=False):
    ctx=browser.new_context(viewport=viewport,has_touch=touch,is_mobile=touch,device_scale_factor=1,offline=True)
    page=ctx.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
    if os.environ.get("SNACKDASH_SET_CONTENT")=="1":
        if manual:page.evaluate("window.requestAnimationFrame=()=>0")
        page.set_content(HTML.read_text(),wait_until="load")
    else:
        if manual:page.add_init_script("window.requestAnimationFrame=()=>0")
        page.goto(HTML.as_uri())
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=30000,polling=100)
    return ctx,page,errors

def run(browser):
    ctx,page,errors=open_page(browser,{"width":1280,"height":720})
    for gender in ("female","male"):
        page.locator("#tokyo"+gender.capitalize()).click()
        for mode in ("normal","fever","inferno"):
            page.evaluate("m=>SnackDashLandscapeQA.inspect(m)",mode)
            t=page.evaluate("SnackDashLandscapeQA.trace()")
            assert t["mode"]==mode and t["staff"]["frame"]["image"].startswith("demo/staff/")
            assert all(r["frame"]["image"].startswith("demo/runner/") for r in t["runners"])
            assert all(c["frame"]["image"].startswith("demo/crowd/") for c in t["crowds"])
            shadows={s["id"]:s for s in t["shadows"]}
            assert len(shadows)==len(t["runners"]), "Every fixture runner needs a projected shadow"
            for r in t["runners"]:
                s=shadows[r["id"]]
                assert s["frame"]==r["frame"]["image"] and s["dx"]>0 and s["dy"]>0
                assert abs(s["foot"][0]-(r["x"]+r["frame"]["pivot"][0]*r["s"]))<.01
            assert t["objects"]["staff"]["elevation"]==(1 if mode=="inferno" else 0)
            assert any(n["id"]=="street" and n["key"]=="bg/"+mode for n in t["nodes"])
            page.locator("#gameScreen").screenshot(path=str(OUT/(gender+"_"+mode+".png")))
            page.locator("#levelsBtn").click()
    record("all six mode/gender render inspections")
    # Validate the entire illustrated cast and its independent frame cels.
    cast=page.evaluate("""()=>{const m=SnackDashAssetPack.manifest;
      return m.actors.runners.map(a=>({id:a.id,slot:a.sourceSlot,
        modes:Object.entries(a.modes).map(([mode,actions])=>({mode,frames:m.clips[actions.run].frames.map(f=>f.image)}))}));}""")
    assert len(cast)==22 and len({a["slot"] for a in cast})==22
    assert all(len(set(v["frames"]))==8 for a in cast for v in a["modes"])
    # The dedicated pilot is a real eight-runner race, not the static QA fixture.
    # It must contain only the upgraded actors, including replacement runners.
    page.locator("#pilotQuiet").check()
    page.locator("#runnerPilotBtn").click()
    pilot_roster=r"""()=>{
      const g=SnackDashDebug.getGame(),actors=SnackDashAssetPack.manifest.actors.runners;
      const names=g.runners.map(r=>actors[r.artIndex]?.id);
      const t=SnackDashLandscapeQA.trace();
      if(!g.pilotReview||g.qaFixture||g.debugRules||!g.nonPersistent)throw Error('Not ordinary nonpersistent pilot');
      if(names.length!==8||names.filter(n=>n==='blue').length!==4||names.filter(n=>n==='sakura-visor').length!==4)
        throw Error('Pilot roster imbalance '+names);
      if(t.runners.length!==8||!t.runners.every(r=>/^demo\/runner\/(blue|sakura-visor)\/pilot\//.test(r.frame.image)))
        throw Error('Pilot rendered non-upgraded poses');
      return {spawned:g.nextId-1,combo:g.combo,mode:t.mode,quiet:g.pilotHideFeedback};
    }"""
    pilot_start="""()=>{const g=SnackDashDebug.getGame();
      for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
      g.goFlash=0;g.assertReady();g.draw();
      if(g.phase!=='playing')throw Error('Pilot did not start');
    }"""
    pilot_hit="""correct=>{const g=SnackDashDebug.getGame(),m=GameMath;let chosen;
      for(let tries=0;tries<50&&!chosen;tries++){
        chosen=g.runners.filter(r=>g.onScreen(r)&&m.matches(g.supplies.held.number,r.number)===correct)
          .sort((a,b)=>Math.abs(a.y-365)-Math.abs(b.y-365))[0];
        if(!chosen)g.update(.05);
      }
      if(!chosen||!g.throwSupply(chosen.id))throw Error('No pilot target');
      for(let i=0;i<100&&g.throwing;i++)g.update(.02);
      if(g.throwing)throw Error('Pilot throw never completed');
      g.assertReady();g.draw();
    }"""
    page.evaluate(pilot_start)
    assert page.evaluate(pilot_roster)["quiet"]
    for i in range(1,11):
        page.evaluate(pilot_hit,True)
        s=page.evaluate(pilot_roster)
        assert s["combo"]==i and s["mode"]==("inferno" if i>=10 else "fever" if i>=5 else "normal"),s
    page.evaluate(pilot_hit,False)
    assert page.evaluate(pilot_roster)["mode"]=="normal"
    new_runners=page.evaluate("""()=>{const g=SnackDashDebug.getGame(),a=SnackDashAssetPack.manifest.actors.runners;
      const initial=g.nextId;
      for(let n=0;n<1200&&g.nextId<initial+8;n++){
        g.update(.05);
        const ids=g.runners.map(r=>a[r.artIndex]?.id);
        if(ids.length!==8||ids.filter(id=>id==='blue').length!==4||ids.filter(id=>id==='sakura-visor').length!==4)
          throw Error('Pilot replacement imbalance '+ids);
      }
      return g.nextId-initial;
    }""")
    assert new_runners>=8
    page.locator("#restartBtn").click()
    page.evaluate(pilot_start)
    assert page.evaluate(pilot_roster)["spawned"]==8
    page.evaluate("""()=>{const g=SnackDashDebug.getGame();g.remaining=.001;g.update(.02);
      for(let i=0;i<80&&!g.resultsShown;i++)g.update(.05);g.draw();}""")
    page.locator("#resultPrimary").click()
    page.evaluate(pilot_start)
    s=page.evaluate(pilot_roster)
    assert s["spawned"]==8 and s["quiet"]
    page.locator("#levelsBtn").click()
    record("exclusive four Blue and four Sakura Visor pilot, ordinary modes, replacements, restart and replay",new_runners=new_runners)
    page.evaluate(START,1)
    assert page.evaluate("()=>{const g=SnackDashDebug.getGame();return !g.pilotReview&&g.runners.every(r=>!Number.isInteger(r.artIndex))}")
    motion=page.evaluate("""()=>{
      const g=SnackDashDebug.getGame(),qa=SnackDashLandscapeQA;
      const frames={},crowds={},natural=[],bubbles=[];
      for(let i=0;i<48;i++){
        g.update(.025);const t=qa.trace();
        for(const r of t.runners){
          (frames[r.id]??=new Set()).add(r.frame.image);
          const b=r.frame.anchors.bib;
          natural.push(Math.abs(r.bib[2]-b[2]*r.s)<.001&&Math.abs(r.bib[3]-b[3]*r.s)<.001);
        }
        for(const c of t.crowds)(crowds[c.id]??=new Set()).add(c.index);
        bubbles.push(t.callouts.length);
      }
      return {run:Object.values(frames).map(s=>s.size),crowd:Object.values(crowds).map(s=>s.size),natural:natural.every(Boolean),bubbles};
    }""")
    assert min(motion["run"])>=3 and min(motion["crowd"])>=2,motion
    assert motion["natural"] and max(motion["bubbles"])>0,motion
    page.locator("#levelsBtn").click()
    record("22 cast slots, distinct live gait/crowd frames and distance callouts",**motion)
    page.locator("#tokyoFemale").click()
    starts=page.evaluate("""()=>{
       let count=0;const rnd=Math.random,now=Date.now;
       try{
        Date.now=()=>0;
        for(let race=1;race<=10;race++)for(let seed=1;seed<=12;seed++){
         Math.random=()=>seed*10091/0xFFFFFFFF;
         document.querySelector('[data-race="'+race+'"]').click();document.getElementById('startBtn').click();
         const g=SnackDashDebug.getGame();g.assertReady();g.draw();count++;
         document.getElementById('levelsBtn').click();
        }
       }finally{Math.random=rnd;Date.now=now}
       return count;
    }""")
    assert starts==120
    record("deterministic geometry across 120 race starts",launches=starts)
    for gender in ("female","male"):
        page.locator("#tokyo"+gender.capitalize()).click()
        page.evaluate(START,1)
        for _ in range(5):page.evaluate(HIT,True)
        capture_transition(page,"normal>fever",16,gender)
        page.evaluate(HIT,False)
        capture_transition(page,"fever>normal",16,gender)
        for _ in range(5):page.evaluate(HIT,True)
        capture_transition(page,"normal>fever",16,gender)
        for _ in range(5):page.evaluate(HIT,True)
        capture_transition(page,"fever>inferno",34,gender)
        page.evaluate(HIT,False)
        capture_transition(page,"inferno>normal",54,gender)
        page.locator("#levelsBtn").click()
        record("complete real gameplay cycle",gender=gender)
    # The debug picker filters appearance only, not the number/scoring engine.
    page.locator("#playtestDebugBtn").click()
    dialog=page.locator("#debugRunnerDialog")
    boxes=page.locator("#debugRunnerGrid input")
    checked=page.locator("#debugRunnerGrid input:checked")
    assert dialog.is_visible() and boxes.count()==22 and checked.count()==22
    assert page.locator("#debugRunnerGrid canvas").count()==22
    # Portrait and name open QA, while checkboxes alone control the roster.
    review=page.locator("#runnerReviewDialog")
    before_review=page.evaluate("JSON.stringify(localStorage)")
    page.locator('[data-review-athlete-id="blue"]').click()
    assert review.is_visible() and checked.count()==22
    assert page.locator("#runnerReviewSequence option").count()>44
    assert page.locator('#runnerReviewSequence option[value^="blue/T-"]').count()>0
    assert page.locator("#runnerReviewSequence").input_value().startswith("blue/")
    page.locator("#runnerReviewPlay").click()
    page.locator("#runnerReviewSequence").select_option("blue/002")
    page.locator("#runnerReviewNextFrame").click()
    assert "blue/002" in page.locator("#runnerReviewRef").input_value()
    assert float(page.locator("#runnerReviewSeek").input_value())>0
    page.locator("#runnerReviewSequence").select_option("blue/004")
    page.locator("#runnerReviewSeek").evaluate("(el)=>{el.value=600;el.dispatchEvent(new Event('input',{bubbles:true}))}")
    assert "blue/004" in page.locator("#runnerReviewRef").input_value()
    for mode in ("normal","fever","inferno"):
        page.locator("#runnerReviewBackground").select_option(mode)
        assert "tokyo/"+mode in page.locator("#runnerReviewRef").input_value()
        page.screenshot(path=str(OUT/f"blue-animation-review-{mode}.png"))
    chain=page.locator('#runnerReviewSequence option[value^="blue/T-"]').first.get_attribute("value")
    page.locator("#runnerReviewSequence").select_option(chain)
    page.locator("#runnerReviewNextFrame").click()
    assert chain in page.locator("#runnerReviewRef").input_value()
    page.screenshot(path=str(OUT/"blue-animation-review.png"))
    page.locator("#runnerReviewClose").click()
    assert dialog.is_visible() and not review.is_visible() and checked.count()==22
    assert page.evaluate("JSON.stringify(localStorage)")==before_review
    page.locator("#debugRunnerNone").click()
    page.locator('[data-review-athlete-id="pink"]').click()
    assert review.is_visible() and checked.count()==0
    assert page.locator("#runnerReviewSequence option").count()>24
    assert page.locator("#runnerReviewSequence").input_value()=="pink/101"
    page.locator("#runnerReviewClose").click()
    assert dialog.is_visible() and not review.is_visible() and checked.count()==0
    assert checked.count()==0 and page.locator("#startBtn").is_disabled()
    page.locator("#debugRunnerDone").click()
    assert page.locator("#startBtn").is_disabled()
    page.locator("#debugRunnerBtn").click()
    page.locator("#debugRunnerUpgraded").click()
    assert checked.count()==2
    assert page.locator('[data-athlete-id="blue"]').is_checked()
    assert page.locator('[data-athlete-id="sakura-visor"]').is_checked()
    page.screenshot(path=str(OUT/"debug-runner-selection.png"))
    page.locator("#debugRunnerDone").click()
    page.evaluate(START,10)
    roster=r"""()=>{const g=SnackDashDebug.getGame(),a=SnackDashAssetPack.manifest.actors.runners;
      const names=g.runners.map(r=>a[r.artIndex]?.id);
      const t=SnackDashLandscapeQA.trace();
      return {names,upgraded:t.runners.every(r=>r.frame.image.includes('/pilot/')),mode:t.mode,combo:g.combo};}"""
    def assert_pair():
        s=page.evaluate(roster)
        assert s["names"].count("blue")==4 and s["names"].count("sakura-visor")==4 and s["upgraded"],s
        return s
    assert_pair()
    for i in range(1,5):
        page.evaluate(HIT,True)
        s=assert_pair()
        assert s["combo"]==i and s["mode"]==("inferno" if i==4 else "fever" if i>=2 else "normal"),s
    page.evaluate(HIT,False)
    assert assert_pair()["mode"]=="normal"
    replacements=page.evaluate("""()=>{const g=SnackDashDebug.getGame(),a=SnackDashAssetPack.manifest.actors.runners,first=g.nextId;
      for(let i=0;i<1200&&g.nextId<first+8;i++){
        g.update(.05);const ids=g.runners.map(r=>a[r.artIndex]?.id);
        if(ids.filter(x=>x==='blue').length!==4||ids.filter(x=>x==='sakura-visor').length!==4)throw Error('Debug roster imbalance '+ids);
      }return g.nextId-first;}""")
    assert replacements>=8
    page.locator("#restartBtn").click()
    page.evaluate("""()=>{const g=SnackDashDebug.getGame();for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);g.draw();}""")
    assert_pair()
    page.locator("#levelsBtn").click()
    page.locator("#debugRunnerBtn").click()
    assert checked.count()==2
    page.locator("#debugRunnerNone").click()
    page.locator('[data-athlete-id="pink"]').check()
    page.locator("#debugRunnerDone").click()
    page.evaluate(START,10)
    assert set(page.evaluate(roster)["names"])=={"pink"}
    page.locator("#levelsBtn").click()
    page.locator("#debugRunnerBtn").click()
    page.locator("#debugRunnerAll").click()
    assert checked.count()==22
    page.locator("#debugRunnerDone").click()
    page.locator("#playtestDebugBtn").click()
    assert not page.locator("#debugRunnerBtn").is_visible()
    record("debug runner selection, zero selection guard, single/paired roster, replacement and restart",replacements=replacements)
    # Playable debug survives return/restart, but static QA and normal races are separate.
    page.locator("#playtestDebugBtn").click()
    page.locator("#debugRunnerDone").click()
    page.evaluate(START,1)
    assert page.locator("#playtestDebugBadge").is_visible()
    saved=page.evaluate("JSON.stringify(localStorage)")
    for i in range(1,5):
        h=page.evaluate(HIT,True)
        assert h["mode"]==("inferno" if i>=4 else "fever" if i>=2 else "normal"),h
        assert page.evaluate("()=>{const g=SnackDashDebug.getGame();return g.runners.every(r=>g.traffic.speed(r)===r.baseSpeed)}")
    page.evaluate("()=>{const g=SnackDashDebug.getGame();g.remaining=.001;g.update(.02);for(let i=0;i<65&&!g.resultsShown;i++)g.update(.05);g.draw()}")
    assert page.evaluate("JSON.stringify(localStorage)")==saved,"Debug wrote progress or practice history"
    page.locator("#backBtn").click()
    assert page.evaluate("SnackDashDebug.isDebug()")
    page.evaluate("SnackDashLandscapeQA.inspect('inferno')")
    assert page.evaluate("SnackDashDebug.isDebug()&&SnackDashDebug.getGame().qaFixture")
    page.locator("#levelsBtn").click()
    page.evaluate(START,2)
    assert page.evaluate("Boolean(SnackDashDebug.getGame().debugRules)&&!SnackDashDebug.getGame().qaFixture")
    page.locator("#restartBtn").click()
    assert page.evaluate("Boolean(SnackDashDebug.getGame().debugRules)")
    page.locator("#levelsBtn").click()
    page.locator("#playtestDebugBtn").click()
    page.evaluate(START,1)
    assert page.evaluate("!SnackDashDebug.isDebug()&&!SnackDashDebug.getGame().debugRules")
    for i in range(1,5):assert page.evaluate(HIT,True)["mode"]=="normal"
    assert page.evaluate(HIT,True)["mode"]=="fever"
    assert page.evaluate("()=>{const g=SnackDashDebug.getGame();return g.traffic.speed({...g.runners[0],successes:1})>g.runners[0].baseSpeed}")
    page.locator("#levelsBtn").click()
    record("playable debug 2/4 and constant pace, isolated static QA, normal 5/10")
    # Film a real powered-up round without catch acceleration, and collect
    # the actual FX and sky animation frame indices from the renderer.
    page.locator("#playtestDebugBtn").click()
    page.locator("#debugRunnerDone").click()
    page.evaluate(START,1)
    observed={}
    for mode,threshold in (("fever",2),("inferno",4)):
        while page.evaluate("SnackDashDebug.getGame().combo")<threshold:
            page.evaluate(HIT,True)
        sample=page.evaluate("""()=>{
          const g=SnackDashDebug.getGame(),qa=SnackDashLandscapeQA,seen={},sky={},crowd={};
          for(let i=0;i<48;i++){
            g.update(.025);const t=qa.trace();
            for(const e of t.effects)(seen[e.id+'/'+e.mode]??=new Set()).add(e.frame);
            for(const n of t.nodes.filter(n=>n.id.startsWith('firework-')||n.id.startsWith('animated-petals-')))(sky[n.id]??=new Set()).add(n.index);
            for(const c of t.crowds)(crowd[c.id]??=new Set()).add(c.index);
          }
          const plain=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v.size]));
          return {seen:plain(seen),sky:plain(sky),crowd:plain(crowd)};
        }""")
        assert sample["seen"].get("mode_enter/"+mode,0)>=3,sample
        assert sample["seen"].get("receive/"+mode,0)>=2,sample
        assert min(sample["crowd"].values())>=3,sample
        if mode=="inferno":assert min(v for k,v in sample["sky"].items() if k.startswith("firework-"))>=3,sample
        else:assert min(v for k,v in sample["sky"].items() if k.startswith("animated-petals-"))>=3,sample
        observed[mode]=sample
        page.locator("#gameScreen").screenshot(path=str(OUT/("live_"+mode+"_polish.png")))
    page.locator("#levelsBtn").click()
    page.locator("#playtestDebugBtn").click()
    record("powered-up hit, entry, sky and crowd animation frames",**observed)
    # Ten race wins and actual result controls. Original storage API used on CI.
    for race in range(1,11):
        page.evaluate(START,race)
        hits=[page.evaluate(HIT,True) for _ in range(4)]
        record("race receipt sampling",race=race,visible=sum(h["visibleAtImpact"] for h in hits),retired=sum(h["retiredAtImpact"] for h in hits))
        page.evaluate("""()=>{
          const g=SnackDashDebug.getGame();if(g.score<10)throw Error('Goal not achieved');
          g.remaining=.001;g.update(.02);
          if(g.phase==='celebrate')for(let i=0;i<65&&!g.resultsShown;i++)g.update(.05);
          g.draw();
        }""")
        page.locator("#resultOverlay").wait_for(state="visible")
        page.locator("#backBtn").click()
    record("all ten actual race results")
    assert not errors,errors
    ctx.close()
    for name,w,h,touch in [("desktop",1280,720,False),("android-emulated",915,412,True),("iphone-emulated",844,390,True),("small-landscape",667,375,True)]:
        ctx,page,errors=open_page(browser,{"width":w,"height":h},manual=False,touch=touch)
        page.evaluate(START,1)
        page.evaluate("SnackDashDebug.getGame().goFlash=0;SnackDashDebug.getGame().draw()")
        def tap(x,y):
            bounds=page.locator("#scene").bounding_box()
            xx=bounds["x"]+x*bounds["width"]/1280;yy=bounds["y"]+y*bounds["height"]/720
            (page.touchscreen.tap if touch else page.mouse.click)(xx,yy)
        slot=page.evaluate("SnackDashLandscapeQA.geometry().slots[0]")
        expected=page.evaluate("SnackDashDebug.getGame().supplies.queue[0].number")
        tap(slot["x"]+slot["w"]/2,slot["y"]+slot["h"]/2)
        assert page.evaluate("SnackDashDebug.getGame().supplies.held.number")==expected
        target=page.evaluate("""()=>{const g=SnackDashDebug.getGame(),r=g.runners.filter(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number)).sort((a,b)=>Math.abs(a.y-365)-Math.abs(b.y-365))[0];return SnackDashLandscapeQA.trace().runners.find(x=>x.id===r.id).bib}""")
        tap(target[0],target[1]);page.wait_for_function("SnackDashDebug.getGame().correct===1",timeout=10000)
        page.wait_for_function("!SnackDashDebug.getGame().throwing")
        page.locator("#pauseBtn").click()
        assert page.evaluate("SnackDashDebug.getGame().phase")== "paused"
        page.locator("#pauseBtn").click()
        if touch:
            page.set_viewport_size({"width":h,"height":w})
            page.locator("#tokyoRotate").wait_for(state="visible")
            assert page.evaluate("SnackDashDebug.getGame().phase")=="paused"
            page.set_viewport_size({"width":w,"height":h})
            page.locator("#tokyoRotate").wait_for(state="hidden")
            page.locator("#pauseBtn").click()
        fps=page.evaluate("""()=>new Promise(resolve=>{let n=0,start=null;function next(t){if(start===null)start=t;n++;if(t-start>=1500)resolve(Math.round(n*1000/(t-start)));else requestAnimationFrame(next)}requestAnimationFrame(next)})""")
        page.locator("#gameScreen").screenshot(path=str(OUT/(name+".png")))
        record("actual pointer, responsive HUD and pause",viewport=name,fps=fps)
        assert not errors,errors
        ctx.close()

if __name__=="__main__":
    verify_assets()
    with sync_playwright() as p:
        exe=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
        browser=p.chromium.launch(headless=True,**({"executable_path":exe,"args":["--no-sandbox"]} if exe else {}))
        try:
            run(browser)
            REPORT["status"]="passed"
        finally:
            (OUT/"report.json").write_text(json.dumps(REPORT,indent=2,ensure_ascii=False))
            browser.close()
