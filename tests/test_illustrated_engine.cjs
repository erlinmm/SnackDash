const test=require('node:test'),assert=require('node:assert/strict'),I=require('../src/landscape/illustrated_runner.js');
const actor={id:'fixture',engine:'full-cel-v1',illustrated:{normalPeriodMs:700,fastPeriodMs:540,actions:{run:'run',fast_run:'fast_run',lane_left:'lane_left',lane_right:'lane_right',catch:'catch',miss:'miss',fever:'fever',inferno:'inferno'}}};
const make=(name,ms,meta={},loop=false)=>({playback:loop?'loop':'once',illustrated:meta,frames:Array.from({length:8},(_,i)=>({celId:name+i,durationMs:ms/8,laneProgress:[0,0,.08,.26,.56,.83,.97,1][i]}))});
const lib={run:make('run',700,{entryPhase:0,exitPhase:0},true),fast_run:make('fast_run',540,{entryPhase:0,exitPhase:0},true),lane_left:make('left',800,{direction:-1,entryPhase:0,exitPhase:1}),lane_right:make('right',800,{direction:1,entryPhase:4,exitPhase:5}),catch:make('catch',875,{contactMs:410,held:true,exitPhase:2}),miss:make('miss',1050,{contactMs:410,exitPhase:0}),fever:make('fever',875,{contactMs:410,held:true,exitPhase:2}),inferno:make('inferno',960,{contactMs:410,held:true,exitPhase:2,jump:{start:475,apex:650,end:915,height:44}})};
const runner=()=>({lane:0,speed:32,baseSpeed:32});
test('real cadence changes continuously and returns to normal',()=>{
 const r=runner(),p=new I.Player(actor,lib,1);p.advance(0,r,false);let last=p.period;
 r.speed=160;
 for(let t=20;t<=2000;t+=20){p.advance(t,r,false);assert.ok(p.period<=last&&p.period>=540);last=p.period}
 assert.ok(p.period<541);r.speed=32;
 for(let t=2020;t<=4000;t+=20){p.advance(t,r,false);assert.ok(p.period>=last&&p.period<=700);last=p.period}
 assert.ok(p.period>699);
});
test('lane trajectory remains continuous and retargets without teleporting',()=>{
 const r=runner();let previous=0;
 for(let t=0;t<80;t++){r.lane=I.lane(r,.6,.01,actor,lib);assert.ok(r.lane>=previous&&r.lane<=.6);assert.ok(r.lane-previous<.03);previous=r.lane}
 assert.ok(Math.abs(r.lane-.6)<1e-7);
 for(let t=0;t<30;t++)r.lane=I.lane(r,-.6,.01,actor,lib);
 const old=r.lane;r.lane=I.lane(r,.6,.01,actor,lib);assert.ok(Math.abs(r.lane-old)<.03);
});
test('only real impact owns supply and Inferno jump, reduced motion suppresses jump',()=>{
 const r=runner(),p=new I.Player(actor,lib);p.advance(0,r,false);p.reach(true,0,'normal');
 assert.equal(p.pose(405,r,'normal').held,false);p.impact(true,'inferno',410,{number:8,type:'water'},61);
 const at=p.pose(410,r,'inferno');assert.equal(at.name,'inferno');assert.equal(at.held,true);assert.equal(at.jump,0);
 const top=p.pose(650,r,'inferno');assert.equal(top.jump,44);assert.equal(top.lift,44);assert.equal(top.held,true);
 assert.equal(p.pose(650,r,'inferno',true).lift,0);
 assert.equal(p.pose(960,r,'inferno').name,'run');
 p.reach(false,1000,'inferno');assert.equal(p.pose(1200,r,'inferno').name,'run');p.impact(false,'inferno',1410,{number:5},61);assert.equal(p.pose(1410,r,'normal').held,false);assert.equal(p.pose(1410,r,'normal').name,'miss');
});
test('every registered action generates isolated and transition review, including future actions',()=>{
 const extended={...actor,illustrated:{...actor.illustrated,actions:{...actor.illustrated.actions,celebrate:'catch'}}};
 const sequences=I.reviewSequences(extended,lib);
 assert.equal(sequences.length,17);assert.ok(sequences.some(s=>s.id==='fixture/full/celebrate-transition'));
 for(const s of sequences){assert.ok(s.durationMs>0&&s.boundaries[0]===0&&s.boundaries.at(-1)===s.durationMs);for(const t of s.boundaries){const p=I.reviewSample(extended,lib,s,t);assert.ok(p.frame&&Number.isFinite(p.lift))}}
 const s=sequences.find(s=>s.id==='fixture/full/inferno-transition');assert.equal(I.reviewSample(extended,lib,s,700+650).jump,44);
});
