"""Replay real offline World Tour games in a second browser without rendering."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parents[1] / 'dist' / 'Snack_Dash.html').as_uri()

SETUP = """window.requestAnimationFrame=fn=>{
    if(fn.name==='frame')window.raceFrame=fn;
    return 0;
  };
  Math.random=()=>.875;
  Date.now=()=>((.875*0xffffffff)^42)>>>0;
  localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{},
    unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}));
  window.check=(condition,msg)=>{if(!condition)throw Error(msg);};
"""

CONNECT = """async()=>{
  const gate={telemetry:true,cloudSave:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  const profile=SnackProfile;
  window.events=[];
  window.saved=[];
  let data=SnackCloudProgress.snapshot(profile), version=0;
  const request=async({op,ids,patch,account,generation})=>{
    if(op==='write'){
      if(patch)data=SnackCloudProgress.merge(data,patch);
      saved.push(...ids);version++;
    }
    return {status:'ok',data,version,account,generation};
  };
  check(await SnackCloudSave.connect({profile,account:'test',generation:1,confirmed:true,
    policy,request}),'cloud connect');
  check(SnackResearch.connect({profile,policy,environment:'test',binding:'test',queueDays:1,
    version:'1',region:'test',channel:'local',write:async({Events})=>{
      events.push(...Events.map(e=>e.Payload.kind));return {accepted:true};
    }}),'analytics connect');
  await SnackResearch.flush();
}"""

RECORD = """level=>{
  const debug=SnackDashDebug;
  if(debug.getGame())document.querySelector('#levelsBtn').click();
  const city=Math.floor((level-1)/10);
  document.querySelectorAll('.city-stop')[city].click();
  document.querySelectorAll('.level-tile')[(level-1)%10].click();
  document.querySelector('#startBtn').click();
  const g=debug.getGame();
  check(g.config.level===level && g.rules.official && !debug.exportReplay(),'race setup');
  const step=ticks=>g.advance(ticks/60);
  const pick=(correct=true)=>g.runners.find(r=>g.onScreen(r)&&
    GameMath.matches(g.supplies.held.number,r.number)===correct);
  // A slow display must still consume the whole elapsed interval.
  raceFrame(1000);raceFrame(1500);raceFrame(2500);
  check(g.phase==='playing' && g.remaining===60,'countdown');
  g.draw();
  check(g.trySwap(...(city===4?[41,294]:[50,30])),'tray tap');
  const target=pick();
  g.tryThrow(g.runnerX(target),g.runnerY(target));
  check(g.throwing,'tap');
  step(45);
  check(g.selectRunner(pick())&&g.buffered,'buffer');
  g.pause();step(600);
  check(!g.buffered && g.clock.tick===135,'paused time');
  g.pause();
  g.selectRunner(pick());
  step(10);
  check(g.throwing && !g.buffered,'buffer released');
  let casts=0,missed=false;
  while(g.remaining>.98){
    if(!g.throwing && !g.pendingSupply){
      const miss=casts===1 && !missed && pick(false);
      if(g.canCast() && casts<2){
        const r=pick(),before=g.remaining;
        check(g.startMega(),'mega start');
        g.selectRunner(r);g.selectRunner(r);g.selectRunner(r);
        step(40);g.pause();step(200);g.pause();step(79);
        check(g.mega.cast && g.remaining===before,'frozen turn');
        step(1);
        check(!g.mega.cast && g.remaining===before,'two seconds');
        casts++;
      }else{
        if(miss)missed=true;
        const r=miss||pick();
        if(r)g.selectRunner(r);
      }
    }
    step(3);
    if(g.clock.tick%180===0)g.draw();
    check(g.clock.tick<5000,'timeout');
  }
  step(Math.round(g.remaining*60)-1);
  if(!g.pendingSupply && !g.throwing)g.selectRunner(pick());
  step(1);
  check(g.phase==='settling','last throw');
  step(30);
  const tape=debug.exportReplay();
  check(g.finished && tape && casts===2 && missed && g.maxCombo>=10,'race coverage');
  check(tape.result.ticks===90+3600+240+24,'finish tick '+tape.result.ticks);
  check(tape.result.correct===g.correct && tape.result.score===g.score,'snapshot');
  return tape;
}"""

IDLE = """()=>{
  document.querySelector('#levelsBtn').click();
  document.querySelectorAll('.city-stop')[4].click();
  document.querySelectorAll('.level-tile')[9].click();
  document.querySelector('#startBtn').click();
  const g=SnackDashDebug.getGame();
  for(let i=0;i<123;i++)g.advance(.5);
  const tape=SnackDashDebug.exportReplay();
  check(tape.level===50 && !tape.result.award && tape.result.ticks===3690 &&
    !tape.actions.length && !tape.result.score,'idle');
  return tape;
}"""

REPLAY = """async tapes=>{
  await SnackCloudSave.flush();
  await SnackResearch.flush();
  const real=SnackDashDebug.getGame()?tapes.length:0;
  check(saved.length===real && events.filter(k=>k==='finish').length===real,'one real write per race');
  const previous=JSON.stringify([events,saved]);
  const debug=SnackDashDebug;
  SnackProfile.savePractice({facts:{'7x4':{successes:200}},swaps:{'7':50}});
  const live=debug.getGame(),before=JSON.stringify([localStorage,debug.exportReplay()]);
  const observer=new MutationObserver(()=>{});
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});
  const writes=[];
  for(const method of ['setItem','clear','removeItem']){
    const original=Storage.prototype[method];
    Storage.prototype[method]=function(...args){
      writes.push(args[0]);return original.apply(this,args);
    };
  }
  for(const tape of tapes)for(const hz of [12,30,60,120]){
    const report=debug.simulateReplay(tape,hz);
    check(report.matches,'diverged '+tape.level+' @ '+hz+' '+JSON.stringify(report));
  }
  const t=tapes[0];
  check(!debug.simulateReplay({...t,result:{...t.result,score:t.result.score+1}}).matches,'claimed score');
  for(const bad of [{version:99},{seed:-1},{level:51},{rulesVersion:'unknown'},
    {bufferInput:!t.bufferInput},{actions:[[90,'target',99999]]},{actions:[[90,'mega',0]]},
    {actions:[[91,'swap',0],[90,'swap',1]]},{actions:[[1,'unknown',0]]},
    {actions:[[1,'target',1]]},{actions:[...t.actions,[5000,'swap',0]]},
    {actions:Array(4097).fill([90,'swap',0])}]){
    let rejected=false;
    try{debug.simulateReplay({...t,...bad});}catch(e){rejected=/Invalid or incompatible/.test(e.message);}
    check(rejected,'invalid tape accepted');
  }
  check(!writes.length && before===JSON.stringify([localStorage,debug.exportReplay()]),'storage');
  check(live===debug.getGame() && !observer.takeRecords().length,'UI changed');
  observer.disconnect();
  await SnackCloudSave.flush();
  await SnackResearch.flush();
  check(previous===JSON.stringify([events,saved]),'replay emitted an event or cloud write');
}"""

def run(pw):
    for engine, size in [(pw.chromium, (390, 844)), (pw.webkit, (768, 1024))]:
        browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
        page = browser.new_page(viewport=dict(width=size[0], height=size[1]), has_touch=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(SETUP)
        page.goto(URL, timeout=90000)
        page.evaluate(CONNECT)
        if engine == pw.chromium:
            assert page.evaluate('async()=> (await Promise.all([0,1,2,3,4].map(i=>TourModes.art.preload(i)))).every(Boolean)')
            tapes = []
            for level in [1, 17, 23, 35, 49]:
                tape = page.evaluate(RECORD, level)
                print('Recorded', level, tape['result']['score'], len(tape['actions']), flush=True)
                tapes.append(tape)
            tapes.append(page.evaluate(IDLE))
        page.evaluate(REPLAY, tapes)
        assert not errors, errors
        print(engine.name, 'verified five cities at 12/30/60/120 fps', flush=True)
        browser.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        run(pw)
