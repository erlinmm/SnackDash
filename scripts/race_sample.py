"""Sample 60-second logic runs, without rendering or human input."""
import argparse
import csv
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html',type=Path)
parser.add_argument('races',type=int)
parser.add_argument('--rate-curve-v2',action='store_true',
                    help='Classify throws with the curve-v2 rubric, leaving the running game unchanged')
args=parser.parse_args()

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    page=browser.new_page(viewport=dict(width=390,height=844))
    page.add_init_script("""window.requestAnimationFrame=()=>0; Math.random=()=>0;
        for(const prefix of ['', 'curve-v2:'])localStorage.setItem(prefix+'snackDashSaveV2',JSON.stringify({sound:false,best:{1:1000},
          unlockedCities:5,invitationsAcknowledged:[1,2,3,4]}))""")
    page.goto(args.html.resolve().as_uri())
    if args.rate_curve_v2:
        # Load the same scorer for both builds in a private scope. Never change
        # the game's SnackBuild, number generator, random stream or hit rules.
        source=(Path(__file__).resolve().parents[1]/'src/js/math.js').read_text(encoding='utf-8')
        page.evaluate("""() => {
          const globalThis={SnackBuild:{options:{curveV2:true}}};
        """+source+"""
          window.ratePair=globalThis.GameMath.pairDifficultyScore;
        }""")
    else:
        page.evaluate("() => {window.ratePair=GameMath.pairDifficultyScore}")
    out=csv.writer(sys.stdout,lineterminator='\n')
    out.writerow(['level','seed','hits','misses','ready_checks','no_target','pending','D1','D2','D3','D4','D5'])
    for level in range(1,51):
        for seed in range(7300,7300+args.races):
            row=page.evaluate("""([level,seed])=>{
              Date.now=()=>seed;
              const select=(q,i=0)=>document.querySelectorAll(q)[i].click();
              select('.city-stop',Math.floor((level-1)/10));
              select('.level-tile',(level-1)%10);
              select('#startBtn');
              const g=SnackDashDebug.getGame();
              if(g.config.level!==level)throw Error('Wrong level');
              if(g.clock)g.advance(1.5);else g.phase='playing';
              const hist=[0,0,0,0,0];
              let checks=0,empty=0,pending=0;
              for(let i=0;i<1200;i++){
                if(!g.throwing){
                  if(g.pendingSupply)pending++;
                  else{
                    checks++;
                    const s=g.supplies.held.number;
                    const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(s,r.number));
                    if(r){hist[window.ratePair(s,r.number).level-1]++;g.selectRunner(r)}
                    else empty++;
                  }
                }
                g.advance(.05);
              }
              while(g.phase==='settling')g.advance(.05);
              if(g.clock && !SnackDashDebug.simulateReplay(SnackDashDebug.exportReplay(),30).matches)
                throw Error('Replay diverged at level '+level+' seed '+seed);
              select('#levelsBtn');
              return [level,seed,g.correct,g.wrong,checks,empty,pending,...hist];
            }""",[level,seed])
            out.writerow(row)
            sys.stdout.flush()
    browser.close()
