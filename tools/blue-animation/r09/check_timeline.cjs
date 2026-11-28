const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),E=require('./effects.js');
const raw=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'index.html'),'utf8');
const script=raw.match(/<script>'use strict';const DATA=([\s\S]*?)<\/script>/)[1];
const cutoff=script.indexOf("let lightingConfig=null");assert.ok(cutoff>0);const source="'use strict';const DATA="+script.slice(0,cutoff)+"\ntimeline();globalThis.api={timeline,contact,bottleAt,printedNumber,isMiss,sample,position,liftAt,fadeState,get total(){return total},get hit(){return ACTION_START+HIT},get release(){return ACTION_START+RELEASE},pose,segments:()=>segments,hasInteraction};";
const nodes={case:{value:'237,4,237'},liftMode:{value:'1.7'},paceMode:{value:'1.5'},lighting:{value:'day'},scenario:{value:'interaction'}};const document={getElementById(id){return nodes[id]??(nodes[id]={style:{},replaceChildren(){},value:''})},createElement(){return {style:{},getContext(){return {}}}}};const ctx={document,BlueR09Effects:E,console,Math};vm.createContext(ctx);vm.runInContext(source,ctx);const q=ctx.api;
let count=0;for(const value of ['237,4,237','48,5,48','7,4,7','237,3,79','48,6,8','4,8,32']){nodes.case.value=value;q.timeline();const [n,m,after]=value.split(',').map(Number);assert.equal(q.printedNumber(q.hit-.001),n);assert.equal(q.printedNumber(q.hit),after);const c=q.contact(),a=q.bottleAt(q.hit-.001),b=q.bottleAt(q.hit);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.02);assert.equal(b.held,!q.isMiss());if(q.isMiss()){assert.equal(c.hit.f.id,'M03');assert.ok(c.center[0]<c.point[0]);assert.ok(q.bottleAt(q.hit+20).x<b.x);assert.equal(q.bottleAt(q.hit+320),null)}else{assert.equal(c.hit.f.id,'C04');const post=q.bottleAt(q.hit+100),hand=q.sample(q.hit+100).hand;assert.ok(Math.hypot(post.x-hand[0],post.y-hand[1])<1e-8)}for(let t=0;t<q.total-1;t+=10){assert.ok(q.position(t+1,0).foot>=q.position(t,0).foot);assert.ok(q.liftAt(t)>=0)}count++}console.log(count+' correct/incorrect cases: hit-time continuity, number, rebound/hand, monotonic travel');

for(const scenario of ['lanes','combined','run'])for(const lighting of ['day','fever','inferno']){
 nodes.scenario.value=scenario;nodes.lighting.value=lighting;q.timeline();
 const ids=new Set();let previous=null;
 for(let time=0;time<q.total;time+=5){const a=q.sample(time);ids.add(a.f.id[0]);const g=E.geometry(lighting,a);assert.ok(g.dx>0&&g.dy>0);assert.deepEqual(g.foot,[a.pos.cx,a.pos.foot]);if(previous)assert.ok(Math.abs(a.pos.cx-previous.pos.cx)<25,'lane continuity');previous=a}
 if(scenario!=='run'){assert.ok(ids.has('L')&&ids.has('R')&&ids.has('F'));for(const seg of q.segments().filter(s=>s.type==='left'||s.type==='right')){assert.ok(Math.abs(q.pose(seg.start-.001).lane-q.pose(seg.start).lane)<.001);assert.ok(Math.abs(q.pose(seg.end-.001).lane-q.pose(seg.end).lane)<.001)}}
 if(scenario==='combined'){const b=q.bottleAt(q.hit);assert.ok(b&&b.held)}
 else assert.equal(q.bottleAt(q.hit),null)
}
console.log('All three backgrounds: lane transitions, running, interaction and ground anchoring');
