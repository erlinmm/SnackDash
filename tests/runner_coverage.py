"""Measure playable frames in seeded, always-correct Tokyo 01 races."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    page=browser.new_page(viewport=dict(width=390,height=844))
    page.add_init_script("""window.requestAnimationFrame=()=>0; Math.random=()=>0;
      localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{1:1000}}))""")
    page.goto(Path(sys.argv[1]).resolve().as_uri())
    result=page.evaluate("""seeds=>{
      const totals={frames:0,empty:0,none:0,multiple:0,hits:0,entrants:0,bibs:{}};
      for(let i=0;i<seeds;i++){
        Date.now=()=>7300+i;
        document.querySelector('#startBtn').click();
        const g=SnackDashDebug.getGame();
        g.phase='playing';
        const make=g.makeRunner.bind(g);
        g.makeRunner=(n,y,lane)=>{
          totals.entrants++;totals.bibs[n]=(totals.bibs[n]||0)+1;
          return make(n,y,lane);
        };
        for(let step=0;step<1200;step++){
          if(!g.throwing){
            const choices=g.runners.filter(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
            if(choices.length)g.launch(choices[0]);
          }
          if(!g.throwing||g.throwing.reloaded){
            const count=g.visibleMatchCount(g.supplies.held.number);
            totals.frames++;
            if(g.supplies.queue.length<2)totals.empty++;
            if(!count)totals.none++;
            if(count>1)totals.multiple++;
          }
          g.update(.05);
        }
        totals.hits+=g.correct;
        document.querySelector('#levelsBtn').click();
      }
      return totals;
    }""",int(sys.argv[2]))
    bibs=result.pop("bibs")
    print(result,"distinct",len(bibs),"top",sorted(bibs.items(),key=lambda x:-x[1])[:5])
    browser.close()
