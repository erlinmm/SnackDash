const test=require('node:test'),assert=require('node:assert/strict'),V=require('../src/landscape/vfx.js');
test('impact levels are ordered and clamped',()=>{
 for(const mode of ['normal','fever','inferno']){
  const first=V.profile(mode,10,1),last=V.profile(mode,10,4),huge=V.profile(mode,10,100);
  assert.ok(last.count>first.count);assert.ok(last.stopMs>=first.stopMs);assert.equal(huge.tier,4);
  assert.equal(V.profile(mode,10,1e4).count,last.count);
 }
 assert.ok(V.profile('inferno',10,4).shake>V.profile('fever',10,4).shake);
 assert.ok(V.profile('inferno',100,4).stopMs<=110);
});
test('reduced motion removes hitstop and shake',()=>{
 const p=V.profile('inferno',25,4,true);assert.equal(p.stopMs,0);assert.equal(p.shake,0);assert.equal(p.rings,1);assert.ok(p.count<40);
});
test('particle cap, decay, deterministic camera, and reset',()=>{
 const v=V.create({maxParticles:160,city:'tokyo'});
 for(let i=0;i<20;i++)v.trigger({x:700,y:400,mode:'inferno',combo:30,successes:4,entry:true,seed:i},i*20);
 const s=v.stats(400);assert.ok(s.scheduled<=160);assert.ok(s.bursts<=16);assert.ok(Math.abs(s.camera.x)<=14&&Math.abs(s.camera.y)<=10);
 assert.deepEqual(v.camera(400),v.camera(400));assert.equal(v.stats(2500).scheduled,0);assert.deepEqual(v.camera(2500),{x:0,y:0});
 v.clear();assert.equal(v.stats(0).last,null);
});
test('tiers add secondary bursts, and entry adds distinct fireworks',()=>{
 const v=V.create(),event={x:600,y:400,mode:'inferno',combo:12,successes:1,seed:6};
 v.trigger(event,0);assert.equal(v.stats(0).bursts,1);v.clear();
 v.trigger({...event,successes:4,entry:true},0);assert.equal(v.stats(0).bursts,6);assert.ok(v.stats(0).scheduled>80);
});
