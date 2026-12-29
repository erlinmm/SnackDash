"""Exercise actual 60-second beta tour races, including seeded replacements and replays."""
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

SETUP = """window.requestAnimationFrame=()=>0;
localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{},
  unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}));
Math.random=()=>.875;
"""
RACE = """([level,seed])=>{
  const check=(x,msg)=>{if(!x)throw Error(msg+' at level '+level+' seed '+seed)};
  const debug=SnackDashDebug;
  if(debug.getGame())levelsBtn.click();
  Date.now=()=>((.875*0xffffffff)^seed)>>>0;
  document.querySelectorAll('.city-stop')[Math.floor((level-1)/10)].click();
  document.querySelectorAll('.level-tile')[(level-1)%10].click();
  startBtn.click();
  const g=debug.getGame();
  check(g.config.level===level&&g.draft&&g.rules.official,'setup');
  g.advance(1.5);
  check(g.phase==='playing','start');
  g.advance(.9);
  let opportunities=0,tries=0;
  while(!g.finished){
    if(g.phase==='playing'&&!g.throwing&&!g.pendingSupply){
      g.assertReady();
      const live=g.runners.filter(r=>!r.bibGone&&g.onScreen(r));
      const q=g.draft.current(g);
      let best=null;
      if(q){
        check(live.includes(q.lead)&&q.lead.number===q.center,'lost midpoint');
        const slot=g.suppliesList().findIndex(s=>GameMath.matches(s.number,q.center));
        best={slot:Math.max(slot,0),r:q.lead};
        opportunities++;
      }else{
        const r=live.find(r=>GameMath.matches(g.supplies.held.number,r.number));
        if(r)best={slot:0,r};
      }
      if(best){
        if(best.slot)check(g.swapSlot(best.slot-1),'swap');
        check(g.selectRunner(best.r),'throw');
        tries++;
      }
    }
    g.advance(1);
    if(g.draft.total&&g.draft.total<=2)g.draw();
    check(g.clock.tick<3900,'timeout');
  }
  const tape=debug.exportReplay();
  check(tape.rulesVersion==='draft-v2','version');
  for(const fps of [30,120])check(debug.simulateReplay(tape,fps).matches,'replay '+fps);
  check(opportunities===g.draft.total,'lost throw');
  return [level,tries,opportunities,g.draft.total,g.draft.best];
}"""


# Exercise exact race-clock boundaries and scoring without relying on random draws.
SCENARIOS = """()=>{
  const check=(x,msg)=>{if(!x)throw Error(msg)};
  function setup(seven=false){
    levelsBtn.click();
    document.querySelectorAll('.city-stop')[0].click();
    document.querySelectorAll('.level-tile')[3].click();
    startBtn.click();
    const g=SnackDashDebug.getGame();
    g.advance(1.5);g.goFlash=0;
    const bibs=seven?[24,21,27,18,30,15,33]:[24,21,27,50,55,77,79];
    g.runners.forEach((r,i)=>{r.y=115+42*i;r.number=bibs[i];r.baseSpeed=9});
    g.suppliesList().forEach((s,i)=>s.number=[5,3,2,10][i]);
    g.assertReady();
    check(g.draft.tick(g)&&g.draft.current(g).center===24,'fixture');
    g.draw();
    return g;
  }
  // Inspect the transparent draft layers separately from city art and name plates.
  // The overlay may paint the timer, never a line or ring on the road.
  {
    const g=setup(),d=g.draft,q=d.current(g);
    const canvas=document.createElement('canvas');
    canvas.width=390;canvas.height=700;
    const c=canvas.getContext('2d',{willReadFrequently:true});
    const painted=(x,y,w,h)=>c.getImageData(x,y,w,h).data.some(v=>v!==0);
    function checkOverlay(){
      c.clearRect(0,0,390,700);
      d.draw(c,g);
      check(painted(0,0,150,160)&&!painted(0,160,390,540)&&!painted(150,0,240,160),'HUD only');
    }
    const others=g.runners.filter(r=>r!==q.lead&&!q.members.includes(r));
    function rearLayer(calm=false){
      const list=[q.lead,...q.members,others[0]];
      const poses=list.map((r,i)=>({x:195,y:135+i*155,scale:1}));
      c.clearRect(0,0,390,700);
      d.drawWake(c,g,list,poses,1,calm);
      return poses.map(p=>painted(100,p.y-105,190,145)).join();
    }
    const empty='false,false,false,false';
    checkOverlay();
    check(rearLayer()===empty&&d.waving(q.members[0])&&!d.waving(q.lead),'wave before impact');
    check(g.selectRunner(q.lead),'visual throw');
    g.advance(.71);g.draw();
    checkOverlay();
    for(const calm of [false,true])check(rearLayer(calm)==='true,true,true,false','team-only wings');
    g.advance(1.4);g.draw();
    check(rearLayer()===empty,'wake cleared');
  }
  {
    const g=setup(true),q=g.draft.current(g);
    check(g.swapSlot(0),'bonus swap');
    check(g.selectRunner(q.lead),'seven');
    g.advance(.7);g.draw();
    check(g.draft.best===7&&g.score===200&&g.combo===1&&g.correct===1&&
      q.lead.number===8&&q.members.every((r,i)=>r.number===q.numbers[i]),'perfect seven');
  }
  {
    const g=setup(),q=g.draft.current(g);
    g.pause();g.advance(8);g.pause();
    check(q.start===g.remaining,'paused timer');
    g.advance(299/60);
    check(g.draft.current(g)===q,'last active frame');
    check(g.selectRunner(q.lead),'last throw');
    g.advance(.7);g.draw();
    check(g.draft.best===3&&g.score===5&&g.combo===1&&g.correct===1&&
      !g.wrong&&q.lead.number===24,'midpoint only, late impact');
  }
  {
    const g=setup(),q=g.draft.current(g);
    g.advance(5);
    check(!g.draft.current(g),'expiry at five seconds');
    g.selectRunner(q.lead);g.advance(.7);
    check(g.wrong===1&&!g.draft.total,'late throw');
  }
  {
    const g=setup(),q=g.draft.current(g);
    g.inferno=g.fever=true;g.combo=10;
    for(const r of [q.lead,...q.members]){r.successes=4;r.baseSpeed=85}
    g.advance(299/60);g.draw();
    for(const r of [q.lead,...q.members]){
      check(g.runners.includes(r)&&!r.bibGone&&g.onScreen(r),'Inferno left early');
    }
    check(g.selectRunner(q.lead),'Inferno input');
    g.advance(.7);
    check(g.draft.total===1&&g.combo===11,'Inferno scoring');
  }
  {
    const g=setup(),q=g.draft.current(g);
    g.advance(4.2);
    check(g.selectRunner(g.runners[3]),'ordinary throw');
    g.advance(.77);
    check(g.selectRunner(q.lead)&&g.buffered?.invitation===q,'queue just before expiry');
    g.advance(.75);
    check(g.draft.total===1&&g.correct===2,'buffered throw after expiry');
  }
}"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    for engine in [pw.chromium,pw.webkit]:
        browser=engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True)
        page.add_init_script(SETUP)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/dist/aliyun/')
        page.evaluate('guestBack.click();SnackProfile.markGuide()')
        assert 'Draft Link' in page.text_content('#draftHelp')
        levels=range(1,51) if os.getenv('DRAFT_ALL') else [1,13,26,37,50]
        results=[page.evaluate(RACE,[level,109+level]) for level in levels]
        page.evaluate(SCENARIOS)
        assert not errors,errors
        assert sum(v[3] for v in results)>0
        print(engine.name,len(results),'tour races, replays and timing checks passed, drafts',sum(v[3] for v in results))
        browser.close()
