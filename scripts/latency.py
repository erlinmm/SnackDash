"""Local frame pacing probe for the five-city HTML preview (requires Playwright).
Run python scripts/latency.py old-preview.html new-preview.html
Use the same engine, device scale, seed and frame count for both files.
Each city includes Normal, Fever and Inferno with one launch attempted
at the start of each tier. Check the throws field before comparing runs.
Intervals between browser callbacks include rendering stalls, but are not
hardware present timestamps. Never run this side by side with other benchmarks.
"""
from time import monotonic
import argparse
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

RUN = """async ({count,cities}) => {
  const $=id=>document.getElementById(id), clock=()=>performance.now();
  const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(clock())));
  const samples={},out=[];
  function record(key,dt){(samples[key]??=[]).push(dt);}
  function stat(a){
    const v=a.slice().sort((x,y)=>x-y),at=q=>+v[Math.ceil(q*v.length)-1].toFixed(1);
    return {n:v.length,median:at(.5),p95:at(.95),max:at(1),over33:v.filter(t=>t>1000/30).length,
            over50:v.filter(t=>t>50).length,over100:v.filter(t=>t>100).length};
  }
  const ready=clock();
  for(const city of cities){
    const frames=[];
    document.querySelectorAll('.city-stop')[city].click();
    await next();
    const start=clock();
    $('startBtn').click();
    const g=SnackDashDebug.getGame();
    if(g.config.cityIndex!==city)throw Error('Use a five-city preview');
    let last=await next();
    const first=last-start;
    record('first',first);
    let worst=0,throws=0;
    while(g.phase==='countdown'&&clock()-start<15000){
      const now=await next(),dt=now-last;
      record('countdown',dt);worst=Math.max(worst,dt);last=now;
    }
    if(g.phase!=='playing')throw Error('No active race');
    let minScale=$('scene').width/390;
    for(const combo of [0,5,10]){
      Object.assign(g,{combo,fever:combo>=5,inferno:combo>=10});
      for(let j=0;j<count;j++){
        if(j===2&&!g.throwing){
          const r=g.runners.find(a=>g.onScreen(a)&&GameMath.matches(g.supplies.held.number,a.number));
          if(r){g.launch(r);throws++;}
        }
        const now=await next(),dt=now-last;
        if(g.phase!=='playing')throw Error('Race interrupted during frame capture');
        minScale=Math.min(minScale,$('scene').width/390);
        record('race',dt);frames.push(dt);
        record(['normal','fever','inferno'][combo/5],dt);
        last=now;
      }
    }
    out.push({city,throws,minScale,first:Math.round(first),worstCountdown:Math.round(worst),...stat(frames)});
    $('levelsBtn').click();
    await next();
  }
  for(const id of ['boss','duel']){
    $(id+'Btn').click();
    let last=await next();
    if(id==='duel'){
      const start=last;
      while(last-start<2050)last=await next();
    }
    for(let i=0;i<count*2;i++){
      const now=await next();record(id,now-last);last=now;
    }
    document.querySelector('#arcade .arcIcon').click();
    if(id==='duel')document.querySelector('#arcade .arcAlt').click();
    await next();
  }
  const summary={assetsReadyMs:Math.round(ready),cities:out};
  for(const [key,values] of Object.entries(samples))summary[key]=stat(values);
  return summary;
}"""


def compare(args):
    with sync_playwright() as pw:
        for engine in ([args.engine] if args.engine else ['chromium','webkit']):
            browser = getattr(pw, engine).launch(
                executable_path=os.getenv('PLAYWRIGHT_'+engine.upper()+'_EXECUTABLE') or None)
            for file in args.files:
                page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True,
                                        has_touch=True,device_scale_factor=args.dpr,
                                        reduced_motion='no-preference')
                errors=[]
                page.on('pageerror',lambda e:errors.append(str(e)))
                page.on('console', lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
                page.add_init_script("""Math.random=()=>.875;Date.now=()=>((.875*0xffffffff)^42)>>>0;
                    for(const k of ['requestFullscreen','webkitRequestFullscreen'])
                      Object.defineProperty(Element.prototype,k,{value:undefined});""")
                page.goto(file.resolve().as_uri(), timeout=90000)
                deadline=monotonic()+30
                while not page.evaluate('TourModes.art.ready()'):
                    if monotonic()>=deadline:
                        raise TimeoutError('Tour artwork did not load')
                    page.wait_for_timeout(50)
                if page.evaluate('TourModes.calm()'):
                    raise RuntimeError('Expected full light effects')
                stats=page.evaluate(RUN,dict(count=args.frames,cities=args.cities))
                if errors:
                    raise RuntimeError(errors)
                print(json.dumps(dict(engine=engine,build=file.name,dpr=args.dpr,**stats)),flush=True)
                page.close()
            browser.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files',type=Path,nargs='+')
    parser.add_argument('--engine',choices=['chromium','webkit'])
    parser.add_argument('--dpr',type=float,default=2)
    parser.add_argument('--frames',type=int,default=60,help='frames per race tier')
    parser.add_argument('--cities',type=int,nargs='+',default=list(range(5)))
    args=parser.parse_args()
    if args.frames<3 or args.dpr<=0 or any(i not in range(5) for i in args.cities):
        parser.error('Use at least 3 frames, positive DPR and city indices 0 to 4')
    compare(args)
