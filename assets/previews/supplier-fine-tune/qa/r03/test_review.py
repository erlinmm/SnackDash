import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
p=Path(sys.argv[1])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage']); page=b.new_page(viewport={'width':1280,'height':900}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(p.read_text(),wait_until='load',timeout=60000);page.wait_for_function('state.ready',timeout=30000)
 count=0
 for sex in ['female','male']:
  page.locator('[data-sex='+sex+']').click()
  for scenario in ['N','T','F','NTF','NTFF','FF','interrupt','queued']:
   page.locator('#scenario').select_option(scenario);res=page.evaluate('''()=>({steps:state.steps.length,total:state.total,seq:state.seq.map(s=>[s.kind,s.start,s.end,s.hold]),events:state.events,flights:state.flights.length})''');assert res['total']>0;assert all(res['seq'][i][2]==res['seq'][i+1][1] for i in range(len(res['seq'])-1));
   # inspect every authored sample and verify image is decoded, props never held while dressing.
   q=page.evaluate('''()=>state.steps.map(v=>{const q=sample(v.t+.001);return {id:q.f.id,kind:q.s.kind,held:q.held,decoded:!!A[q.f.image]}})''');assert all(x['decoded'] and not(x['kind']=='T' and x['held']) for x in q); count+=len(q)
   for t in [0,res['total']/3,res['total']-0.01]:page.locator('#seek').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',t)
   print(sex,scenario,'ms',res['total'],'steps',res['steps'],'releases',res['flights'],flush=True)
  page.locator('#scenario').select_option('interrupt');page.locator('#policy').select_option('cut');page.locator('#beforeRelease').click();assert page.evaluate('state.flights.filter(x=>x.kind==="N").length')==0;page.locator('#afterRelease').click();assert page.evaluate('state.flights.filter(x=>x.kind==="N").length')==1;assert page.evaluate('state.flights[0].launch<state.seq.find(x=>x.kind==="T").start&&state.flights[0].hit>state.seq.find(x=>x.kind==="T").start');
  page.locator('#policy').select_option('finish');page.locator('#beforeRelease').click();assert page.evaluate('state.flights.filter(x=>x.kind==="N").length')==1;assert page.evaluate('state.seq.find(x=>x.kind==="T").start')==780
  page.locator('#scenario').select_option('queued');page.locator('#changeDuration').select_option('215');assert page.evaluate('state.seq.find(x=>x.kind==="F"&&!x.hold).start')==515;page.locator('#changeDuration').select_option('1040')
  page.locator('#scenario').select_option('F');page.locator('#seam').select_option('T8F1');page.locator('#jumpSeam').click();assert page.evaluate('sample().s.kind')=='F'
  for scene in ['r02_wood','r02','r17','neutral','old']:page.locator('#scene').select_option(scene)
  page.locator('#scene').select_option('r02_wood')
  for item in ['water','banana','bar','gel','apple','orange','juice','none']:page.locator('#item').select_option(item)
  page.locator('#item').select_option('water');page.locator('#guides').check();page.locator('#guides').uncheck();page.locator('#occlusion').uncheck();page.locator('#occlusion').check();page.locator('#mask').uncheck();page.locator('#mask').check();page.locator('#zoom').uncheck();assert page.locator('#canvas').evaluate('c=>c.width')==1280;page.locator('#zoom').check()
 page.locator('#scenario').select_option('NTF');page.locator('#speed').select_option('2');page.locator('#single').click();page.wait_for_function('!state.playing&&state.t===state.total',timeout=10000)
 page.locator('#restart').click();page.locator('#seam').select_option('T8F1');page.locator('#jumpSeam').click();assert not errors,errors;print('PASS',count,'sample checks; no JS errors')
 b.close()
