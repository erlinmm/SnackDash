#!/usr/bin/env python3
"""R17 real game stress: burst exits, two-leg lane transitions, complete races.
All clicks are resolved from the completed displayed frame in mobile-sized
Chromium. Deterministic game time permits complete races without sleeping.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML=Path(sys.argv[1]).resolve()
OUT=HTML.parent/"r17-evidence"
OUT.mkdir(exist_ok=True)

START="""()=>{
 const g=SnackDashDebug.getGame();
 for(let i=0;i<100&&g.phase==='countdown';i++)g.update(.05);
 if(g.phase!=='playing'||!g.pilotReview||!g.nonPersistent)throw Error('Expected nonpersistent race');
 g.goFlash=0;g.assertReady();g.draw();
}"""

BURST="""()=>{
 const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,M=GameMath,c=SnackDashAssetPack.manifest.scene.traffic.entrySchedule;
 const removed=g.runners.slice(0,5);removed.forEach(r=>r.y=800);
 const at=g.sceneTime*1000,oldIds=new Set(removed.map(r=>r.id));
 g.retireExitedRunners();g.assertReady();
 const initial={active:g.runners.length,queued:g.entryQueue.length,admitted:g.entryLog.length};
 if(initial.queued<4||initial.admitted>1)throw Error('Batch replacement '+JSON.stringify(initial));
 g.retireExitedRunners();
 if(g.entryLog.length!==initial.admitted)throw Error('Second admission at same timestamp');
 if(g.runners.some(r=>oldIds.has(r.id)))throw Error('Retired runner still active');
 if(g.entryQueue.some(q=>!oldIds.has(q.old.id)))throw Error('Unexpected queue entry');
 let lowest=g.runners.length,steps=0;
 for(;steps<650&&g.entryLog.length<5;steps++){
   g.update(.05);g.assertReady();lowest=Math.min(lowest,g.runners.length);
 }
 if(g.entryLog.length<5)throw Error('Queue never drains '+JSON.stringify(g.entryLog));
 const entries=g.entryLog.slice(0,5);
 for(let i=0;i<entries.length;i++){
   const e=entries[i];
   if(e.at<at||e.y<205||e.y>240)throw Error('Invalid entry band');
   if(!e.emergency&&!e.safe)throw Error('Unsafe ordinary admission');
   if(i>0&&(e.at<=entries[i-1].at||(!e.emergency&&e.at-entries[i-1].at<c.intervalMs-.001)))throw Error('Burst release');
 }
 return {initial,lowest,steps,entries};
}"""

LANES="""()=>{
 const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,actors=SnackDashAssetPack.manifest.actors.runners;
 const runners=actors.map(a=>g.runners.filter(r=>actors[r.artIndex].id===a.id).sort((a,b)=>a.y-b.y)[0]);
 const originalCost=g.traffic.laneCost;
 const rows=runners.map((r,i)=>({id:r.id,start:i===0?0:2,middle:1,end:i===0?2:0,crossings:[],gapFrames:new Set(),gapStart:null,gapEnd:null,done:false}));
 runners.forEach((r,i)=>{
   const row=rows[i];r.y=235+45*i;r.baseSpeed=r.locomotionSpeed=10;r.acceleration=null;r.accelerationGate=null;
   r.laneIndex=r.targetLaneIndex=row.start;r.lane=g.traffic.laneOffset(r,row.start);
   r.illustratedLane=null;r.laneChangeCooldown=0;r.laneRunRemaining=r.laneRestUntil=r.laneRecoveryUntil=r.laneBoostUntil=0;
 });
 g.traffic.laneCost=(r,index)=>{
   const row=rows.find(q=>q.id===r.id);if(!row)return index===r.targetLaneIndex?0:100;
   return index===row.end?0:index===1?3.2:3;
 };
 try{
   g.traffic.plan(true);
   if(runners.some(r=>r.targetLaneIndex!==1))throw Error('Opposite request bypassed middle');
   for(let k=0;k<450&&!rows.every(r=>r.done);k++){
     g.traffic.plan(true);g.update(.025);g.draw();const f=Q.lastFrame();
     runners.forEach((r,i)=>{
       const row=rows[i],p=f.runners.find(p=>p.id===r.id),q=r.illustratedLane;if(row.done)return;
       if(!p)throw Error('Lane audit runner disappeared');
       if(q&&!q.done){
         if(Math.abs(q.target-q.from)>.671)throw Error('Two-lane crossing in one clip');
         if(row.lastCross!==q){
           row.lastCross=q;row.crossings.push({from:q.from,to:q.target,start:g.sceneTime,frames:new Set()});
           if(row.crossings.length===2)row.gapEnd=g.sceneTime;
           if(row.crossings.length>2)throw Error('Unexpected third crossing');
         }
         if(p.action.startsWith('lane_'))row.crossings.at(-1).frames.add(p.frameId);
       }else if(row.crossings.length===1){
         if(row.gapStart===null)row.gapStart=g.sceneTime;
         if(p.action==='run'||p.action==='fast_run')row.gapFrames.add(p.frameId);
       }else if(row.crossings.length===2&&r.laneIndex===row.end)row.done=true;
     });
   }
 }finally{g.traffic.laneCost=originalCost}
 return rows.map(({lastCross,gapFrames,crossings,...r})=>({...r,gapFrames:[...gapFrames],crossings:crossings.map(c=>({...c,frames:[...c.frames]}))}));
}"""

RACE="""policy=>{
 const g=SnackDashDebug.getGame(),Q=SnackDashLandscapeQA,I=SnackDashIllustrated,M=GameMath;
 const canvas=document.getElementById('scene'),config=SnackDashAssetPack.manifest.scene.bib.callout;
 const entry=SnackDashAssetPack.manifest.scene.traffic.entrySchedule;
 const stats={policy,samples:0,touchChecks:0,clicks:0,wrongIntent:0,actualWrong:0,correct:0,
   minActive:8,maxQueued:0,sumActive:0,maxEntrance:0,sumEntrance:0,maxOverlapPairs:0,sumOverlapPairs:0,
   minTouchGap:null,maxCombo:0,modes:[],maxActive:0,visibleFrames:0,targetsAvailable:0,maxRequestedBubbles:0};
 let nextClick=g.sceneTime+.3,modes=new Set(),samples=0;
 function assertEntries(){
   for(let i=0;i<g.entryLog.length;i++){
     const e=g.entryLog[i],prev=g.entryLog[i-1];
     if(e.y<205||e.y>240||(!e.emergency&&!e.safe))throw Error('Illegal entry '+JSON.stringify(e));
     if(prev&&(e.at<=prev.at||(!e.emergency&&e.at-prev.at<entry.intervalMs-.001)))throw Error('Entry burst '+JSON.stringify([prev,e]));
   }
 }
 for(let step=0;step<5000&&g.phase==='playing';step++){
   g.update(.05);if(g.phase!=='playing')break;
   g.assertReady();
   if(step%5!==0)continue;
   g.draw();const f=Q.lastFrame(),points=Q.targetPoints(),bounds=canvas.getBoundingClientRect(),sx=bounds.width/1280;
   stats.samples++;stats.minActive=Math.min(stats.minActive,g.runners.length);stats.maxActive=Math.max(stats.maxActive,g.runners.length);
   stats.sumActive+=g.runners.length;stats.maxQueued=Math.max(stats.maxQueued,g.entryQueue.length);
   const entrance=g.runners.filter(r=>r.y<=275).length,overlaps=g.traffic.overlaps().length;
   stats.maxEntrance=Math.max(stats.maxEntrance,entrance);stats.sumEntrance+=entrance;
   stats.maxOverlapPairs=Math.max(stats.maxOverlapPairs,overlaps);stats.sumOverlapPairs+=overlaps;
   stats.maxCombo=Math.max(stats.maxCombo,g.combo);modes.add(g.inferno?'inferno':g.fever?'fever':'normal');
   if(f.callouts.length)stats.visibleFrames++;
   const bubbles=f.callouts.filter(b=>(b.alpha??1)>=.2);
   for(let i=0;i<bubbles.length;i++){
     const a=bubbles[i],cx=a.x+a.w/2,cy=a.y+a.h/2;
     if(a.angle<60-1e-6||a.angle>120+1e-6)throw Error('Bubble outside cone');
     for(const [dx,dy] of [[0,0],[-.4,0],[.4,0],[0,-.4],[0,.4]]){
       const x=cx+dx*a.tapW,y=cy+dy*a.tapH;if(x<0||x>1280||y<0||y>720)continue;
       if(Q.pickAt(x,y)!==a.id)throw Error('Wrong cached bubble target '+JSON.stringify({id:a.id,x,y,actual:Q.pickAt(x,y)}));
       stats.touchChecks++;
     }
     for(let j=i+1;j<bubbles.length;j++){
       const gap=I.touchClearance(a,bubbles[j])*sx;
       stats.minTouchGap=stats.minTouchGap===null?gap:Math.min(stats.minTouchGap,gap);
       if(gap<config.tapGapCssPx-1e-5)throw Error('Unsafe touch gap '+gap);
     }
   }
   if(g.throwing)continue;
   const match=points.filter(p=>g.runners.some(r=>r.id===p.id&&M.matches(g.supplies.held.number,r.number)));
   if(!match.length)throw Error('No actual selectable hand match '+JSON.stringify({held:g.supplies.held.number,points,active:g.runners.map(r=>[r.id,r.number]),queue:g.entryQueue.length}));
   stats.targetsAvailable++;
   if(g.sceneTime<nextClick)continue;
   const miss=policy===2&&stats.clicks%9===8;
   const eligible=miss?points.filter(p=>g.runners.some(r=>r.id===p.id&&!M.matches(g.supplies.held.number,r.number))):match;
   const candidates=eligible.length?eligible:match;
   const chosen=candidates.slice().sort((a,b)=>{
     const ra=g.runners.find(r=>r.id===a.id),rb=g.runners.find(r=>r.id===b.id);
     return policy===1?rb.y-ra.y:ra.y-rb.y;
   })[0];
   const [x,y]=chosen.point;
   if(Q.pickAt(x,y)!==chosen.id)throw Error('Selection changed without a new draw');
   const r=g.runners.find(r=>r.id===chosen.id),correct=M.matches(g.supplies.held.number,r.number);
   if(!correct)stats.wrongIntent++;
   canvas.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:bounds.left+x/1280*bounds.width,clientY:bounds.top+y/720*bounds.height,pointerType:'touch'}));
   if(g.throwing?.runnerId!==chosen.id)throw Error('Real pointer selected wrong runner '+JSON.stringify({want:chosen.id,actual:g.throwing?.runnerId}));
   stats.clicks++;
   nextClick=g.sceneTime+(policy===0?.85:policy===1?.65:1.05);
 }
 assertEntries();
 if(g.phase==='playing')throw Error('Full race did not finish');
 stats.phase=g.phase;stats.correct=g.correct;stats.actualWrong=g.wrong;stats.score=g.score;stats.modes=[...modes];
 stats.meanActive=stats.sumActive/Math.max(1,stats.samples);stats.meanEntrance=stats.sumEntrance/Math.max(1,stats.samples);
 stats.meanOverlapPairs=stats.sumOverlapPairs/Math.max(1,stats.samples);
 stats.entries=g.entryLog.length;stats.emergencyEntries=g.entryLog.filter(e=>e.emergency).length;
 stats.unsafeEmergencyEntries=g.entryLog.filter(e=>e.emergency&&!e.safe).length;
 stats.handRescues=g.targetRescues||0;
 stats.minOrdinaryInterval=g.entryLog.reduce((min,e,i)=>i&&!e.emergency?Math.min(min,e.at-g.entryLog[i-1].at):min,Infinity);
 if(!Number.isFinite(stats.minOrdinaryInterval))stats.minOrdinaryInterval=null;
 return stats;
}"""

with sync_playwright() as p:
    browser=p.chromium.launch()
    context=browser.new_context(viewport={"width":915,"height":412},device_scale_factor=3.5,is_mobile=True,has_touch=True,offline=True,reduced_motion="reduce")
    page=context.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda msg:errors.append(msg.text) if msg.type=="error" else None)
    page.add_init_script("window.requestAnimationFrame=()=>0")
    page.goto(HTML.as_uri())
    page.wait_for_function("document.documentElement.dataset.tokyoAssets==='ready'",timeout=60000)
    page.locator("#pilotQuiet").check()
    page.locator("#runnerPilotBtn").click()
    page.evaluate(START)
    burst=page.evaluate(BURST)
    print("R17 five-runner exit burst",json.dumps(burst),flush=True)
    assert burst["initial"]["queued"]>=4 and burst["initial"]["admitted"]<=1
    page.locator("#restartBtn").click();page.evaluate(START)
    lanes=page.evaluate(LANES)
    print("R17 two-leg lane transitions",json.dumps(lanes),flush=True)
    for row in lanes:
        assert row["done"] and len(row["crossings"])==2 and len(row["gapFrames"])==8,row
        assert row["gapEnd"]-row["gapStart"]>=1.2,row
        assert all(len(c["frames"])==8 for c in row["crossings"]),row
    races=[]
    for policy in range(3):
        # Restart through the actual UI, including from the results overlay.
        page.evaluate("()=>{const b=document.getElementById('restartBtn');b.click()}")
        page.evaluate(START)
        row=page.evaluate(RACE,policy);races.append(row)
        print("R17 full race",json.dumps(row),flush=True)
        assert row["clicks"]>=10 and row["touchChecks"]>100 and row["entries"]>=5,row
        assert row["minActive"]>=1 and row["maxActive"]<=8 and row["meanActive"]>=3,row
        assert row["minTouchGap"] is None or row["minTouchGap"]>=8-1e-5,row
        assert row["actualWrong"]<=row["wrongIntent"],row
        assert row["minOrdinaryInterval"] is None or row["minOrdinaryInterval"]>=800-.001,row
    assert any("inferno" in r["modes"] for r in races),races
    assert not errors,errors
    (OUT/"r17-traffic-stress.json").write_text(json.dumps({"burst":burst,"lanes":lanes,"races":races},indent=2))
    print("PASS R17 full-race traffic and displayed-frame targeting stress",flush=True)
    context.close();browser.close()
