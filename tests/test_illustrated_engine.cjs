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
 const crossing=r.illustratedLane,old=r.lane,elapsed=crossing.elapsed;
 const expected=crossing.from+(crossing.target-crossing.from)*I.laneProgress(lib.lane_left,elapsed+10);
 r.lane=I.lane(r,.6,.01,actor,lib);
 assert.equal(r.illustratedLane,crossing);assert.ok(r.lane<=old);
 assert.ok(Math.abs(r.lane-expected)<1e-8,'replan must advance exactly along the original registered curve, even across two lanes');
});
test('only real impact owns supply and Inferno jump; only static fixtures suppress lift',()=>{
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

test('all eight run cels and gait lift advance on the gameplay clock',()=>{
 const r=runner(),p=new I.Player(actor,lib,0),ids=new Set();let peak=0;
 for(let t=0;t<=800;t+=10){const q=p.pose(t,r,'normal');ids.add(q.frame.celId);peak=Math.max(peak,q.lift)}
 assert.deepEqual([...ids],Array.from({length:8},(_,i)=>'run'+i));assert.ok(peak>9);
});
test('a changed lane request cannot restart the eight-cel crossing, including zero-progress entry and final frame',()=>{
 for(const sign of [-1,1]){
  const r=runner(),p=new I.Player(actor,lib,0),prefix=sign<0?'left':'right',ids=new Set();let q,previous=0;
  for(let i=1;i<=80;i++){
   const target=i===1?.6*sign:-.6*sign;
   r.lane=I.lane(r,target,.01,actor,lib);
   if(!q)q=r.illustratedLane;
   assert.equal(r.illustratedLane,q);assert.ok(sign*(r.lane-previous)>=-1e-8);previous=r.lane;
   const pose=p.pose(i*10,r,'normal');if(pose.name==='lane_'+prefix)ids.add(pose.frame.celId);
  }
  assert.equal(q.done,true);assert.ok(Math.abs(r.lane-.6*sign)<1e-8);
  assert.deepEqual([...ids],Array.from({length:8},(_,i)=>prefix+i));
  r.lane=I.lane(r,-.6*sign,.01,actor,lib);assert.notEqual(r.illustratedLane,q);assert.equal(r.illustratedLane.name,sign<0?'lane_right':'lane_left');
 }
});
test('static inspection is distinct from gameplay and does not consume phase',()=>{
 const r=runner(),p=new I.Player(actor,lib,2);
 const a=p.pose(0,r,'normal',true),b=p.pose(500,r,'normal',true);
 assert.equal(a.frame.celId,b.frame.celId);assert.equal(b.lift,0);
 const c=p.pose(700,r,'normal');assert.notEqual(c.frame.celId,b.frame.celId);
});

test('R14 depth curve matches endpoints, is monotonic and does not change gait cadence',()=>{
 const cfg={yRange:[205,700],far:.55,middle:1,near:1.6};
 assert.equal(I.perspectiveFactor(205,cfg),.55);assert.ok(Math.abs(I.perspectiveFactor(452.5,cfg)-1)<1e-10);assert.ok(Math.abs(I.perspectiveFactor(700,cfg)-1.6)<1e-10);
 let last=0;for(let y=100;y<800;y++){const q=I.perspectiveFactor(y,cfg);assert.ok(q>=last);last=q}
 const far=I.advanceDepth(205,32,.1,cfg)-205,near=I.advanceDepth(690,32,.1,cfg)-690;assert.ok(near>2.5*far);
 const a=runner(),b=runner();a.speed=17.6;b.speed=51.2;a.locomotionSpeed=b.locomotionSpeed=32;
 const p=new I.Player(actor,lib),q=new I.Player(actor,lib);
 for(let t=0;t<=1000;t+=25){const x=p.pose(t,a,'normal'),y=q.pose(t,b,'normal');assert.equal(x.frame.celId,y.frame.celId);assert.equal(x.period,y.period)}
 const speed=96,y=300;let stepped=y;for(let i=0;i<20;i++)stepped=I.advanceDepth(stepped,speed,.05,cfg);
 assert.ok(Math.abs(stepped-I.advanceDepth(y,speed,1,cfg))<1e-7);
});
test('passing encounters are cheaper than sustained bunching without changing travel',()=>{
 const c={overlapWeight:.08,minRelativeTravel:20};
 assert.equal(I.passingWeight(-50,70,c),.08);assert.equal(I.passingWeight(50,-70,c),.08);assert.equal(I.passingWeight(-50,-30,c),1);assert.equal(I.passingWeight(-5,4,c),1);
});
test('callout waits for true equal glyph height, fades over 250ms and reappears on occlusion',()=>{
 const c={fadeRatio:1,fadeOutMs:250,fadeInMs:120,restoreRatio:.93,minPrintCoverage:.62};
 let q=I.calloutOpacity(null,0,11,12,1,c);assert.equal(q.alpha,1);
 q=I.calloutOpacity(q,100,12,12,1,c);assert.equal(q.alpha,1);assert.equal(q.target,0);
 q=I.calloutOpacity(q,225,13,12,1,c);assert.equal(q.alpha,.5);
 q=I.calloutOpacity(q,350,15,12,1,c);assert.equal(q.alpha,0);
 q=I.calloutOpacity(q,400,15,12,.2,c);assert.equal(q.target,1);assert.equal(q.alpha,0);
 q=I.calloutOpacity(q,520,15,12,.2,c);assert.equal(q.alpha,1);
});
test('R14 impact cel remains planted for 175ms and a new throw cannot cancel it early',()=>{
 const cues=[0,305,410,585,675,790,910,1020,1150];
 const miss={...lib.miss,illustrated:{...lib.miss.illustrated,impactHoldMs:175},frames:cues.slice(1).map((end,i)=>({celId:'M'+String(i+1).padStart(2,'0'),durationMs:end-cues[i]}))};
 const p=new I.Player(actor,{...lib,miss}),r=runner();p.reach(false,0,'normal');p.impact(false,'normal',410,{number:5},40);
 for(let t=410;t<585;t+=5){if(t===480)p.reach(true,t,'normal');const q=p.pose(t,r,'normal');assert.equal(q.frame.celId,'M03');assert.equal(q.lift,0);assert.equal(q.impactHold,true);assert.equal(q.held,false)}
 assert.equal(p.pose(585,r,'normal').name,'catch');
 const q=new I.Player(actor,{...lib,miss});q.impact(false,'normal',410,null,40);assert.equal(q.pose(585,r,'normal').frame.celId,'M04');assert.equal(q.pose(1150,r,'normal').name,'run');
});

test('R15 stronger depth curve, continuous lane timing and proportional two-lane duration',()=>{
 const speed={yRange:[205,700],far:.35,middle:1,near:2},laneCfg={yRange:[205,700],far:.5,middle:1,near:800/620};
 assert.equal(I.perspectiveFactor(205,speed),.35);assert.ok(Math.abs(I.perspectiveFactor(700,speed)-2)<1e-9);
 const pass=(depth,span)=>{const r={...runner(),y:depth},ids=new Set();let last=0,n=0;
  while(!r.illustratedLane?.done&&n++<400){r.lane=I.lane(r,span,.01,actor,lib,laneCfg,1,depth);const q=r.illustratedLane;ids.add(I.sample(lib.lane_right,q.elapsed,false).frame.celId);assert.ok(r.lane>=last-1e-12&&r.lane<=span);last=r.lane}
  assert.equal(ids.size,8);assert.equal(r.lane,span);return r.illustratedLane.wallMs;};
 assert.ok(Math.abs(pass(205,1)-1600)<.001);assert.ok(Math.abs(pass(452.5,1)-800)<.001);assert.ok(Math.abs(pass(700,1)-620)<.001);assert.ok(Math.abs(pass(205,2)-3200)<.001);
 const seq=I.reviewSequences(actor,lib,laneCfg).find(s=>s.id==='fixture/full/lane_left-far-transition');assert.equal(seq.parts[1].end-seq.parts[1].start,1600);
 for(const c of [lib.lane_left,lib.lane_right]){let prior=-1;for(let t=0;t<=800;t++){const p=I.laneProgress(c,t);assert.ok(p>=prior-1e-12&&p>=0&&p<=1);prior=p}}
});
test('compact callout preserves ink and removes exactly two thirds of total padding',()=>{
 const b=I.compactCallout(30,24,50,48,1/3);assert.ok(Math.abs((b.w-30)-20/3)<1e-10);assert.equal(b.h,32);
});
test('foreground alpha silhouettes, not transparent bounding boxes, restore a covered large bib',()=>{
 const grid=(fn)=>{const cols=16,rows=16,bytes=new Uint8Array(32);for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(fn(x,y)){const i=y*cols+x;bytes[i>>3]|=1<<(i&7)}return {cols,rows,bits:Buffer.from(bytes).toString('base64')}};
 const back={bib:[50,50,46,38],frame:{shirtPrint:[0,0,0]}},front={x:0,y:0,w:100,h:100,frame:{silhouette:grid(()=>true)}};
 const hollow={...front,frame:{silhouette:grid((x,y)=>x<2||x>13||y<2||y>13)}};
 assert.equal(I.bibOcclusion(back,[front],123),1);assert.equal(I.bibOcclusion(back,[hollow],123),0);
 assert.equal(I.bibOcclusion(back,[{...front,x:200}],123),0);
 const c={fadeRatio:1,fadeOutMs:250,fadeInMs:120},hidden=I.calloutOpacity(null,0,30,12,1,c);assert.equal(hidden.alpha,0);
 const open=I.calloutOpacity(hidden,100,30,12,1,c,false,true);assert.equal(open.target,1);
 assert.equal(I.calloutOpacity(open,220,30,12,1,c,false,true).alpha,1);
});
test('successful C04 contact holds preserve real contact time, attached prop and delayed jump',()=>{
 for(const [name,hold] of [['catch',100],['fever',130],['inferno',150]]){
  const c0=lib[name],cues=[0,70,155,300,410+hold,510+hold,625+hold,745+hold,855+hold],meta={...c0.illustrated,impactHoldMs:hold};
  if(name==='inferno')meta.jump={start:410+hold+15,apex:410+hold+210,end:410+hold+440,height:80};
  const clip={...c0,illustrated:meta,frames:cues.slice(1).map((end,i)=>({celId:'C'+String(i+1).padStart(2,'0'),durationMs:end-cues[i]}))};
  const p=new I.Player(actor,{...lib,[name]:clip}),r=runner(),mode=name==='catch'?'normal':name;
  p.reach(true,0,mode);assert.equal(p.pose(409,r,mode).held,false);p.impact(true,mode,410,{number:3},40);
  for(let t=410;t<410+hold;t+=5){const q=p.pose(t,r,mode);assert.equal(q.frame.celId,'C04');assert.ok(q.held&&q.impactHold);assert.equal(q.lift,0);assert.equal(q.jump,0)}
  assert.equal(p.pose(410+hold,r,mode).frame.celId,'C05');
  if(name==='inferno')assert.equal(p.pose(meta.jump.apex,r,mode).jump,80);
 }
});

test('R16 halves the lateral rate at every depth, retaining perspective and all authored cels',()=>{
 const previous={yRange:[205,700],far:.5,middle:1,near:800/620},next={...previous,far:.25,middle:.5,near:400/620};
 for(let y=205;y<=700;y+=5)assert.ok(Math.abs(I.perspectiveFactor(y,next)-I.perspectiveFactor(y,previous)/2)<1e-10);
 for(const [y,ms] of [[205,3200],[452.5,1600],[700,1240]]){
  assert.ok(Math.abs(I.laneDuration(lib.lane_left,y,next)-ms)<1e-7);
  const r={...runner(),y},ids=new Set();
  for(let i=0;i<1000&&!r.illustratedLane?.done;i++){r.lane=I.lane(r,-1,.01,actor,lib,next,1,y);ids.add(I.sample(lib.lane_left,r.illustratedLane.elapsed,false).frame.celId)}
  assert.equal(ids.size,8);assert.ok(Math.abs(r.illustratedLane.wallMs-ms)<1e-6);
 }
});
test('overhead bubbles favor the center, slide continuously and stay within the 60-120 degree cone',()=>{
 const c={aboveCone:[60,120],angleStep:5,slideMs:180};
 const choices=I.aboveHeadCandidates(30,-150,150,90,c);
 assert.equal(choices[0].dx,0);assert.equal(choices[0].dy,-30);
 const right=choices.find(o=>o.dx>10),left=choices.find(o=>o.dx<-10);
 assert.ok(right&&left);let q=I.bubbleOffset(null,right,0,c.slideMs);
 for(let t=15;t<=300;t+=15){
  const old=q;q=I.bubbleOffset(q,left,t,c.slideMs);
  const angle=Math.atan2(-q.dy,q.dx)*180/Math.PI;
  assert.ok(angle>=60-1e-8&&angle<=120+1e-8);assert.ok(Math.abs(q.dx-old.dx)<Math.abs(left.dx-old.dx)+1e-10);
 }
 assert.ok(Math.abs(q.dx-left.dx)<1);
 assert.ok(I.aboveHeadCandidates(30,-150,150,90,c,false).every(o=>o.dx===0));
});
test('projectile grows or shrinks continuously and matches the held or impact scale',()=>{
 for(const end of [18,90]){let old=64;for(let i=0;i<=20;i++){const s=I.projectileSize(64,end,i/20);assert.ok(end<64?s<=old:s>=old);old=s}assert.equal(old,end)}
});
test('actual acceleration changes smoothly, uses fast cels and preserves phase at cruise',()=>{
 const c={riseMs:520,fallMs:320},depth={yRange:[205,700],far:.35,middle:1,near:2};
 let a=I.accelerationState(null,32,96,0,c);
 assert.equal(I.accelerationValue(a,0),32);assert.equal(I.accelerationValue(a,520),96);
 const r={...runner(),locomotionSpeed:32,acceleration:a},p=new I.Player(actor,lib,0,{normalFraction:.4625,fastFraction:.72,maxSpeedRatio:12,fastLiftScale:1.35});
 let previous=32,y=300,phase,frames=new Set();
 for(let t=0;t<=520;t+=20){r.locomotionSpeed=I.accelerationValue(a,t);const q=p.pose(t,r,'normal');assert.ok(r.locomotionSpeed>=previous);assert.equal(q.name,t<520?'accelerate':'fast_run');frames.add(q.frame.celId);previous=r.locomotionSpeed;if(t>0)y=I.integrateAcceleration(y,a,t-20,.02,depth);phase=q.phase}
 assert.ok(frames.size>=5);assert.ok(y>300);
 const again=I.accelerationState(a,96,115.2,520,c);assert.equal(I.accelerationValue(again,520),96);assert.equal(I.accelerationValue(again,1040),115.2);
 const retarget=I.accelerationState(again,0,32,780,c);assert.equal(I.accelerationValue(retarget,780),I.accelerationValue(again,780));
});
test('fast strides allocate more time and cels to flight, including above 5x locomotion speed',()=>{
 const c={normalFraction:.4625,fastFraction:.72,maxSpeedRatio:12,fastLiftScale:1.35};
 let last=0;for(const ratio of [1,2,3,5,8,12]){const f=I.airborneFraction(ratio,c);assert.ok(f>last);last=f;let count=0,previous=-1;for(let i=0;i<400;i++){const p=i/100,w=I.gaitCelPhase(p,ratio,c);assert.ok(w>=previous);assert.ok(Math.abs(I.physicalGaitPhase(w,ratio,c)-p)<1e-8);if(I.gaitLift(p,ratio,c)>1e-9)count++;previous=w}assert.ok(Math.abs(count/400-f)<.01)}
 assert.ok(I.gaitLift(2,8,c)>I.gaitLift(2,1,c));
 const seq=I.reviewSequences(actor,lib,{yRange:[205,700],far:.25,middle:.5,near:400/620},{riseMs:520}).find(s=>s.id==='fixture/full/lane_left-reaccelerate');
 assert.ok(seq&&seq.parts.some(p=>p.accelerate));const q=I.reviewSample(actor,lib,seq,seq.parts[2].start+250,false,c);assert.equal(q.name,'accelerate');
});
