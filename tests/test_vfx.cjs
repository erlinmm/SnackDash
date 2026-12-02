const test=require('node:test'),assert=require('node:assert/strict'),V=require('../src/landscape/vfx.js');
test('heavy is the default and mode/tier intensity is ordered and bounded',()=>{
 for(const mode of ['normal','fever','inferno']){
  const first=V.profile(mode,10,1),last=V.profile(mode,10,4),huge=V.profile(mode,10,100);
  assert.equal(first.intensity,'heavy');assert.ok(last.count>first.count);assert.ok(last.stopMs>=first.stopMs);
  assert.equal(huge.tier,4);assert.equal(huge.count,last.count);
 }
 const f=V.profile('fever',0,1),i=V.profile('inferno',0,1),max=V.profile('inferno',100,4);
 assert.equal(f.stopMs,85);assert.equal(f.shake,5);assert.equal(i.stopMs,125);assert.equal(i.shake,9);
 assert.equal(max.stopMs,185);assert.equal(max.shake,16);assert.equal(max.count,220);
 assert.ok(V.profile('inferno',10,4,false,{},'standard').shake<max.shake);
 assert.ok(V.profile('inferno',100,4,false,{},'extreme').shake>max.shake);
 assert.ok(V.profile('inferno',100,4,false,{},'extreme').stopMs<=220);
});
test('reduced motion removes hitstop and camera shake, and bounds particle count',()=>{
 const p=V.profile('inferno',25,4,true,{},'extreme');assert.equal(p.stopMs,0);assert.equal(p.shake,0);
 assert.equal(p.rings,1);assert.ok(p.count<=66);
 const v=V.create();v.trigger({x:640,y:360,mode:'inferno',combo:25,successes:4,entry:true},0,true);
 assert.deepEqual(v.cameraCss(0),{x:0,y:0});assert.equal(v.stats(0).bursts,1);
});
test('screen-space camera has the same visible kick at phone and desktop sizes',()=>{
 const v=V.create(),e={x:700,y:400,mode:'inferno',combo:25,successes:4,angle:0,scale:.25,cssScale:.5};
 v.trigger(e,0);
 for(const scale of [.28,.5,1,1.7]){
  const logical=v.camera(0,scale);assert.ok(Math.abs(logical.x*scale-16)<1e-8);
  assert.equal(logical.y,0);
 }
 const initial=v.cameraCss(0),rebound=v.cameraCss(65);
 assert.ok(initial.x>=16-1e-8&&rebound.x< -8);
 assert.ok(v.stats(0,.5).last.radiusCss>=72);
});
test('particle cap, decay, deterministic camera, and reset',()=>{
 const v=V.create({maxParticles:160,city:'tokyo'});
 for(let i=0;i<20;i++)v.trigger({x:700,y:400,mode:'inferno',combo:30,successes:4,entry:true,seed:i},i*20);
 const s=v.stats(400);assert.ok(s.scheduled<=160);assert.ok(s.bursts<=18);
 assert.ok(Math.hypot(s.cameraCss.x,s.cameraCss.y)<=22.000001);
 assert.deepEqual(v.camera(400),v.camera(400));assert.equal(v.stats(2500).scheduled,0);assert.deepEqual(v.camera(2500),{x:0,y:0});
 v.clear();assert.equal(v.stats(0).last,null);
});
test('tiers add independent bursts and secondary camera impulses',()=>{
 const v=V.create(),event={x:600,y:400,mode:'inferno',combo:12,successes:1,seed:6,angle:0};
 v.trigger(event,0);assert.equal(v.stats(0).bursts,1);const one=v.cameraCss(330);v.clear();
 v.trigger({...event,successes:4,entry:true},0);assert.equal(v.stats(0).bursts,6);assert.ok(v.stats(0).scheduled>220);
 assert.notDeepEqual(v.cameraCss(330),one);
});

test('V3 repeat-hit Inferno flash is single, bounded, optional and throttled',()=>{
 const config={fullScreenFlash:true},v=V.create(config),event={mode:'inferno',combo:20,x:640,y:360,successes:2};
 v.trigger(event,0);assert.equal(v.stats(0).flashAlpha,.30);assert.ok(v.stats(60).flashAlpha>0&&v.stats(60).flashAlpha<.30);
 assert.equal(v.stats(126).flashAlpha,0);
 v.trigger({...event,successes:3},400);assert.equal(v.stats(400).flashAlpha,0);
 v.trigger({...event,successes:4},660);assert.equal(v.stats(660).flashAlpha,.48);
 v.trigger({...event,successes:4,flash:false},1320);assert.equal(v.stats(1320).flashAlpha,0);
 v.trigger({...event,successes:4},2000,true);assert.equal(v.stats(2000).flashAlpha,0);
 v.clear();v.trigger({...event,successes:1},0);assert.equal(v.stats(0).flashAlpha,0);
});

test('V4 compositor flash is independent of camera choice and throttled',()=>{
 const config={version:4,fullScreenFlash:true,flashMs:160,flashPeaks:[.36,.46,.56],flashIntervalMs:650};
 const v=V.create(config),event={mode:'inferno',combo:20,x:640,y:360,successes:4,flash:true};
 v.trigger(event,0,true);assert.equal(v.flashAlpha(0),.56);assert.equal(v.flashAlpha(40),.56);
 assert.equal(v.cameraCss(0).x,0);assert.equal(v.flashAlpha(161),0);
 v.trigger(event,500,true);assert.equal(v.flashAlpha(500),0);
 v.trigger({...event,flash:false},700);assert.equal(v.flashAlpha(700),0);
 v.trigger(event,800);assert.equal(v.flashAlpha(800),.56);
});
