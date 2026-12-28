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
  let opportunities=0,tries=0;
  while(!g.finished){
    if(g.phase==='playing'&&!g.throwing&&!g.pendingSupply){
      g.assertReady();
      const live=g.runners.filter(r=>!r.bibGone&&g.onScreen(r));
      let best=null;
      for(const [slot,s] of g.suppliesList().entries())for(const r of live){
        if(!GameMath.matches(s.number,r.number))continue;
        const center=GameMath.transformRunnerNumber(r.number,s.number);
        const count=SnackDraft.team(live,r,center,s.number,g.draft.current(g)).length;
        if(!best||count>best.count)best={slot,r,count};
      }
      if(best){
        if(best.slot)check(g.swapSlot(best.slot-1),'swap');
        if(best.count)opportunities++;
        check(g.selectRunner(best.r),'throw');
        tries++;
      }
    }
    g.advance(1);
    if(g.draft.total&&g.draft.total<=2)g.draw();
    check(g.clock.tick<3900,'timeout');
  }
  const tape=debug.exportReplay();
  check(tape.rulesVersion==='draft-v1','version');
  check(debug.simulateReplay(tape,30).matches,'replay');
  return [level,tries,opportunities,g.draft.total,g.draft.best];
}"""


# Exercise the rare full team in a real game, without relying on the random draw.
SEVEN = """()=>{
  levelsBtn.click();
  document.querySelectorAll('.city-stop')[0].click();
  document.querySelectorAll('.level-tile')[3].click();
  startBtn.click();
  const g=SnackDashDebug.getGame();
  g.advance(1.5);
  const index=g.supplies.queue.findIndex(s=>s.number===3);
  if(index>=0)g.swapSlot(index);
  else g.supplies.held.number=3;
  const bibs=[72,21,27,18,30,15,33];
  g.runners.forEach((r,i)=>r.number=bibs[i]);
  g.selectRunner(g.runners[0]);g.advance(.7);
  g.draw();
  if(g.draft.best!==7||g.score!==100||g.combo!==1||g.correct!==1||
     g.runners.some((r,i)=>r.number!==(i?bibs[i]:24)))throw Error('seven-runner team');
  g.pause();g.advance(8);g.pause();
  if(!g.draft.current(g))throw Error('board elapsed during pause');
  g.advance(4);
  if(g.draft.current(g))throw Error('expired board');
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
        page.evaluate(SEVEN)
        assert not errors,errors
        assert sum(v[3] for v in results)>0
        print(engine.name,'tour draft and replay passed',results)
        browser.close()
