"""Sample 60-second logic runs, without rendering or human input."""
import csv
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    page=browser.new_page(viewport=dict(width=390,height=844))
    page.add_init_script("""window.requestAnimationFrame=()=>0; Math.random=()=>0;
        for(const prefix of ['', 'curve-v2:'])localStorage.setItem(prefix+'snackDashSaveV2',JSON.stringify({sound:false,best:{1:1000},
          unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}))""")
    page.goto(Path(sys.argv[1]).resolve().as_uri())
    out=csv.writer(sys.stdout,lineterminator='\n')
    out.writerow(['level','seed','hits','misses','ready_checks','no_target','pending','D1','D2','D3','D4','D5'])
    for level in range(1,51):
        for seed in range(7300,7300+int(sys.argv[2])):
            row=page.evaluate("""([level,seed])=>{
              Date.now=()=>seed;
              const select=(q,i=0)=>document.querySelectorAll(q)[i].click();
              select('.city-stop',Math.floor((level-1)/10));
              select('.level-tile',(level-1)%10);
              select('#startBtn');
              const g=SnackDashDebug.getGame();
              if(g.config.level!==level)throw Error('Wrong level');
              g.phase='playing';
              const hist=[0,0,0,0,0];
              let checks=0,empty=0,pending=0;
              for(let i=0;i<1200;i++){
                if(!g.throwing){
                  if(g.pendingSupply)pending++;
                  else{
                    checks++;
                    const s=g.supplies.held.number;
                    const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(s,r.number));
                    if(r){hist[GameMath.pairDifficultyScore(s,r.number).level-1]++;g.launch(r)}
                    else empty++;
                  }
                }
                g.update(.05);
              }
              while(g.phase==='settling')g.update(.05);
              select('#levelsBtn');
              return [level,seed,g.correct,g.wrong,checks,empty,pending,...hist];
            }""",[level,seed])
            out.writerow(row)
            sys.stdout.flush()
    browser.close()
