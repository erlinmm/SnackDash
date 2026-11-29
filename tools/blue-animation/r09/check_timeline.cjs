const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),E=require('./effects.js');
const raw=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'index.html'),'utf8');
const script=raw.match(/<script>'use strict';const DATA=([\s\S]*?)<\/script>/)[1],cutoff=script.indexOf("let lightingConfig=null");
assert.ok(cutoff>0);
const source="'use strict';const DATA="+script.slice(0,cutoff)+"\ntimeline();globalThis.api={timeline,contact,bottleAt,printedNumber,isMiss,sample,position,liftAt,fadeState,get total(){return total},get hit(){return ACTION_START+HIT},pose,travel,segments:()=>segments,interactions:()=>interactions,hasInteraction};";
const nodes={case:{value:'237,4,237'},liftMode:{value:'1.7'},paceMode:{value:'1.5'},lighting:{value:'day'},scenario:{value:'interaction'}};
const document={getElementById(id){return nodes[id]??(nodes[id]={style:{},replaceChildren(){},value:''})},createElement(){return {style:{},getContext(){return {}}}}};
const ctx={document,BlueR09Effects:E,console,Math};vm.createContext(ctx);vm.runInContext(source,ctx);const q=ctx.api;
function verifyContact(seg){
 const hit=seg.start+410,[n,m,after]=seg.nums,miss=seg.type==='miss',c=q.contact(hit),a=q.bottleAt(hit-.001),b=q.bottleAt(hit);
 assert.equal(q.printedNumber(hit-.001),n);assert.equal(q.printedNumber(hit),after);
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.02);assert.equal(b.held,!miss);
 if(miss){assert.equal(c.hit.f.id,'M03');assert.equal(c.hit.f.artRevision,'r11-right-forehead-candidate');assert.ok(c.center[0]<c.point[0]);assert.ok(q.bottleAt(hit+20).x<b.x);assert.equal(q.bottleAt(hit+320),null);
  for(const ms of [0,75,165]){const f=q.sample(hit+ms).f;assert.ok(f.foreheadRight[0]<f.faceCenter[0]);assert.ok(f.rightHand[0]<f.faceCenter[0]);if(ms)assert.ok(Math.hypot(f.rightHand[0]-f.foreheadRight[0],f.rightHand[1]-f.foreheadRight[1])<30)}
 }else{assert.equal(c.hit.f.id,'C04');const post=q.bottleAt(hit+100),hand=q.sample(hit+100).hand;assert.ok(Math.hypot(post.x-hand[0],post.y-hand[1])<1e-8)}
}
let count=0;for(const value of ['237,4,237','48,5,48','7,4,7','237,3,79','48,6,8','4,8,32']){nodes.case.value=value;q.timeline();verifyContact(q.interactions()[0]);count++}
console.log(count+' custom supply cases passed');
for(const scenario of ['run','left','right','divide','multiply','miss','all','lanes','combined','boost','fever','inferno'])for(const lighting of ['day','fever','inferno']){
 nodes.scenario.value=scenario;nodes.lighting.value=lighting;q.timeline();
 const expected={run:[],left:[],right:[],divide:['catch'],multiply:['catch'],miss:['miss'],all:['catch','catch','miss','catch','catch'],lanes:[],combined:['catch'],boost:[],fever:['catch'],inferno:['catch']}[scenario];
 assert.equal(q.interactions().map(s=>s.type).join(','),expected.join(','));
 const ids=new Set();let previous=null;
 for(let time=0;time<q.total;time+=10){const a=q.sample(time);ids.add(a.f.id[0]);const g=E.geometry(lighting,a);assert.ok(g.dx>0&&g.dy>0);assert.deepEqual(g.foot,[a.pos.cx,a.pos.foot]);if(previous){assert.ok(Math.abs(a.pos.cx-previous.pos.cx)<35,'lane continuity');assert.ok(a.pos.foot>=previous.pos.foot,'monotonic travel')}previous=a}
 for(const seg of q.interactions())verifyContact(seg);
 for(const seg of q.segments().filter(s=>s.type==='left'||s.type==='right')){assert.ok(Math.abs(q.pose(seg.start-.001).lane-q.pose(seg.start).lane)<.001);assert.ok(Math.abs(q.pose(seg.end-.001).lane-q.pose(seg.end).lane)<.001)}
 if(['left','lanes','combined','all'].includes(scenario))assert.ok(ids.has('L'));if(['right','lanes','combined','all'].includes(scenario))assert.ok(ids.has('R'));assert.ok(ids.has('F'));
 if(scenario==='all'){assert.equal(q.printedNumber(0),48);assert.equal(q.printedNumber(q.total),32);assert.equal(q.interactions().map(s=>s.nums.join(':')).join(','),'48:12:4,4:8:32,32:5:32,32:8:4,4:8:32')}
 if(!expected.length)assert.equal(q.bottleAt(q.hit),null);
 for(const seg of q.interactions().filter(s=>s.variant==='fever'||s.variant==='inferno')){
  const prefix=seg.variant==='fever'?'V':'I',frames=new Set();for(let t=seg.start+440;t<seg.end;t+=5){const a=q.sample(t),b=q.bottleAt(t);frames.add(a.f.id);assert.ok(a.f.hand&&b?.held);assert.ok(Math.hypot(b.x-a.hand[0],b.y-a.hand[1])<1e-8);assert.ok(a.f.hand[0]<a.f.registrationX)}
  assert.deepEqual([...frames],[prefix+'05',prefix+'06',prefix+'07',prefix+'08']);assert.equal(q.bottleAt(seg.end),null);assert.equal(q.sample(seg.end).f.id,'F03');
  if(seg.variant==='inferno'){const first=q.sample(seg.start+450).f.hand,high=q.sample(seg.start+580).f.hand;assert.ok(high[1]<first[1]-40)}
 }
 if(scenario==='boost'||scenario==='all'){
  const strides=q.segments().filter(s=>s.stepMs),fast=strides.filter(s=>s.role==='boost');assert.equal(strides.length,32);assert.equal(fast.length,16);assert.ok(fast.every(s=>Math.abs(s.stepMs-67.5)<1e-8));
  for(let i=0;i<strides.length;i++){const s=strides[i],next=strides[i+1];assert.equal(q.pose(s.start+.001).f.id,'F'+String(s.phase+1).padStart(2,'0'));if(next){assert.equal(next.phase,(s.phase+1)%8);assert.ok(Math.abs(s.speedTo-next.speedFrom)<1e-8);assert.ok(Math.abs(q.travel(s.end-.001).baseRate-q.travel(s.end+.001).baseRate)<.00001)}}
  assert.ok(Math.abs(strides[0].speedFrom-1)<1e-8&&Math.abs(strides.at(-1).speedTo-1)<1e-8)
 }
}
console.log('36 mode/sequence checks: powered catches, continuous fast gait, all five events, lane changes, right-side landmarks and unchanged shadow geometry');
