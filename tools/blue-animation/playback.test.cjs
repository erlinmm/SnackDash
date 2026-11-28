const test=require('node:test'),assert=require('node:assert/strict'),P=require('./playback.js');
test('baseline is continuous through the shuttle and closes in the centre',()=>{
 const c=P.baseline(),t=P.timeline(c,'alternate');
 assert.equal(P.pose(c,t,0).lane,0);assert.equal(P.pose(c,t,t.duration).phase,0);
 for(const s of t.segments){if(s.start>0)assert.ok(Math.abs(P.pose(c,t,s.start-.001).lane-P.pose(c,t,s.start).lane)<.001);}
});
test('lane change has anticipation, movement, recovery and end hold',()=>{
 const c=P.baseline(),t=P.timeline(c,'left'),s=t.segments.find(x=>x.id==='change_left');
 assert.equal(P.pose(c,t,s.start+50).dir,0);assert.equal(P.pose(c,t,s.start+400).dir,-1);assert.equal(P.pose(c,t,s.end-1).dir,0);
 assert.equal(P.pose(c,t,t.duration+1).lane,-1);
});
test('phase matching and single-frame stepping',()=>{
 const c=P.baseline();c.change_left.entryPhase=.5;c.change_left.exitPhase=.25;
 const t=P.timeline(c,'left'),s=t.segments.find(x=>x.id==='change_left');
 assert.ok(Math.abs(P.pose(c,t,s.start-.001).phase-.5)<.001);assert.equal(P.pose(c,t,s.end).phase,.25);
 const b=P.boundaries(c,t);assert.ok(b.every((n,i)=>!i||n>b[i-1]));
 assert.ok(P.step(c,t,0,1)>0);assert.ok(P.step(c,t,t.duration,-1)<t.duration);
});
test('malformed manifests are rejected',()=>{
 assert.throws(()=>P.validate({schemaVersion:1,actor:'blue'}),/logical size/);
 assert.throws(()=>P.validate({schemaVersion:1,actor:'other'}),/Blue/);
});
