const test=require('node:test'),assert=require('node:assert/strict'),R=require('../src/landscape/runner_review.js');
const clip={playback:'loop',frames:[{image:'a',durationMs:70},{image:'b',durationMs:90}]},lib={a:clip,b:clip};
const actor={id:'blue',modes:{inferno:{selected:'a'},normal:{run:'a',thanks:{normal:['a','b'],reduced:'b'}},fever:{pain:'a'}}};
const pilot={periodMs:710,actions:{reach:[450],catch:[85,175,285,420,580],fever:[65,145,275,420,560],inferno:[65,175,310,470,610,750],miss:[75,180,330,510,640]}};
test('enumerate pilot, transitions, actions, atlas and variants with stable codes',()=>{
 const s=R.enumerate(actor,lib,pilot);
 assert.equal(s.length,25);
 assert.equal(s[0].id,'blue/001');
 assert.equal(s[3].id,'blue/004');
 assert.equal(s[4].id,'blue/005');
 assert.equal(s[5].id,'blue/011');
 assert.equal(s.find(x=>x.id==='blue/101').source,'fallback');
 assert.equal(R.enumerate(actor,lib,null)[0].source,'atlas');
 assert.equal(s.filter(x=>x.id.startsWith('blue/103-')).length,2);
 const reordered={...actor,modes:{...actor.modes,normal:{thanks:{reduced:'b',normal:['b','a']},run:'a'}}};
 assert.deepEqual(R.enumerate(reordered,lib,pilot).map(x=>x.id),s.map(x=>x.id));
});
test('sample and step the original authored timing, including final frame',()=>{
 const s=R.enumerate(actor,lib,pilot);
 assert.equal(R.sample(s[0],89).index,1);
 assert.equal(R.step(s[0],0,1),88.75);
 assert.equal(R.sample(s[5],449).stage,0);
 assert.equal(R.displayDuration(s[0]),1420);
 assert.equal(R.sample(s.find(x=>x.id==='blue/101'),320).index,1);
});

test('new actions automatically include entry and exit and declared next links',()=>{
 const once={...clip,playback:'once',next:'run'},middle={...once,next:'thanks'},a={id:'qa',modes:{normal:{run:'a',receive_supply:'c',thanks:'d',new_action:'d'}}};
 const singles=R.enumerate(a,{a:clip,c:middle,d:once},null),all=R.withTransitions(singles);
 const receive=all.find(s=>s.kind==='chain'&&s.action==='receive_supply');assert.deepEqual(receive.parts.map(p=>p.sequence.action),['run','receive_supply','thanks','run']);
 assert.ok(all.some(s=>s.kind==='chain'&&s.action==='new_action'));assert.equal(R.sample(receive,160).sequence.action,'receive_supply');assert.ok(R.boundaries(receive).includes(receive.durationMs));
 const pilotAll=R.withTransitions(R.enumerate(a,{a:clip,c:middle,d:once},{...pilot,actions:{...pilot.actions,new_action:[100,200]}}));assert.ok(pilotAll.some(s=>s.kind==='chain'&&s.source==='pilot'&&s.action==='new_action'));assert.equal(new Set(pilotAll.map(s=>s.id)).size,pilotAll.length);
});

test('pilot successful supply uses reach entry and preserves the gait clock and stepping',()=>{
 const a={id:'qa',modes:{normal:{run:'a'}}},p={...pilot,entries:{catch:'reach',fever:'reach',inferno:'reach',miss:'run'}};
 const all=R.withTransitions(R.enumerate(a,lib,p));
 for(const action of ['catch','fever','inferno','miss'])for(const direction of ['front','left','right']){
  const s=all.find(x=>x.kind==='chain'&&x.action===action&&x.direction===direction);assert.ok(s);
  assert.deepEqual(s.parts.map(p=>p.sequence.action),action==='miss'?['run','miss','run']:['run','reach',action,'run']);
  const edge=s.parts[0].ms+s.parts[1].ms;
  const before=R.sample(s,edge-.001),after=R.sample(s,edge);
  assert.ok(Math.abs(after.phase-before.phase)<.00001 || Math.abs(after.phase-before.phase)>.99999);
  assert.ok(R.boundaries(s).includes(edge));
 }
});
