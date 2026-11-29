/* Full-cel runner engine. No procedural layers or legacy fallbacks. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SnackDashIllustrated=factory()})(typeof window==='undefined'?globalThis:window,function(){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,mod=(x,n)=>(x%n+n)%n;
  const duration=c=>c.frames.reduce((n,f)=>n+f.durationMs,0);
  // Quadratic through the declared far/middle/near factors. Validation
  // enforces a positive monotonic curve, so there is no speed discontinuity.
  function perspectiveFactor(y,c){
    if(!c)return 1;
    const u=clamp((y-c.yRange[0])/(c.yRange[1]-c.yRange[0]),0,1);
    const a=2*(c.near+c.far-2*c.middle),b=c.near-c.far-a;
    return c.far+b*u+a*u*u;
  }
  function advanceDepth(y,speed,dt,c){
    if(!c)return y+speed*dt;
    // Same midpoint integrator for physics and traffic forecast. Small
    // steps also keep long predictions accurate when approaching the camera.
    const steps=Math.max(1,Math.ceil(dt/.05)),h=dt/steps;
    for(let i=0;i<steps;i++){const mid=y+speed*perspectiveFactor(y,c)*h/2;y+=speed*perspectiveFactor(mid,c)*h}
    return y;
  }
  function passingWeight(gap0,gapEnd,c){
    if(!c)return 1;
    return gap0*gapEnd<=0&&Math.abs(gapEnd-gap0)>=c.minRelativeTravel?c.overlapWeight:1;
  }
  function calloutOpacity(previous,time,bibGlyph,bubbleGlyph,coverage,c,staticFixture=false,forceShow=false){
    const ratio=c.fadeRatio??1,restore=previous?.target===0?(c.restoreRatio??.93):1;
    const target=forceShow||coverage<(c.minPrintCoverage??.62)||bibGlyph<bubbleGlyph*ratio*restore?1:0;
    const value=q=>mix(q.from,q.target,clamp((time-q.start)/(q.target?(c.fadeInMs??120):(c.fadeOutMs??250)),0,1));
    if(!previous||staticFixture)return {from:target,target,start:time,alpha:target};
    const alpha=value(previous);
    if(target!==previous.target)return {from:alpha,target,start:time,alpha};
    return {...previous,alpha};
  }
  function compactCallout(inkWidth,inkHeight,oldWidth,oldHeight,marginScale=1){
    return {w:inkWidth+(Math.max(inkWidth,oldWidth)-inkWidth)*marginScale,h:inkHeight+(Math.max(inkHeight,oldHeight)-inkHeight)*marginScale};
  }
  const silhouetteCache=new WeakMap();
  function silhouetteGrid(pose){
    const grid=pose.frame?.silhouette;if(!grid)return null;
    let bits=silhouetteCache.get(grid);
    if(!bits){bits=Uint8Array.from(atob(grid.bits),c=>c.charCodeAt(0));silhouetteCache.set(grid,bits)}
    return {grid,bits};
  }
  function silhouetteContains(pose,x,y,decoded=silhouetteGrid(pose)){
    if(!decoded||x<pose.x||y<pose.y||x>=pose.x+pose.w||y>=pose.y+pose.h)return false;
    const {grid,bits}=decoded,col=Math.floor((x-pose.x)*grid.cols/pose.w),row=Math.floor((y-pose.y)*grid.rows/pose.h);
    const i=row*grid.cols+col;return !!(bits[i>>3]&(1<<(i&7)));
  }
  // Test the actual rotated digit area against the union of silhouettes
  // drawn in front of it. Transparent margins and gaps do not count.
  function bibOcclusion(pose,front,number){
    const [bx,by,bw,bh]=pose.bib,n=String(number),w=([29,42,46,50][Math.min(3,n.length-1)]/46)*bw;
    const rad=(pose.frame.shirtPrint?.[2]||0)*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad),rx=(Math.abs(cs)*w+Math.abs(sn)*bh)/2,ry=(Math.abs(sn)*w+Math.abs(cs)*bh)/2;
    const candidates=front.filter(q=>q.x<bx+rx&&q.x+q.w>bx-rx&&q.y<by+ry&&q.y+q.h>by-ry).map(q=>({pose:q,decoded:silhouetteGrid(q)})).filter(q=>q.decoded);
    if(!candidates.length)return 0;
    let blocked=0;const nx=11,ny=9;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const x=((i+.5)/nx-.5)*w,y=((j+.5)/ny-.5)*bh,px=bx+cs*x-sn*y,py=by+sn*x+cs*y;
      if(candidates.some(q=>silhouetteContains(q.pose,px,py,q.decoded)))blocked++;
    }
    return blocked/(nx*ny);
  }
  function clip(actor,lib,name){const c=lib[actor.illustrated.actions[name]];if(!c?.illustrated)throw Error('Missing full-cel action '+actor.id+'/'+name);return c}
  function sample(c,time,loop=c.playback==='loop'){
    const length=duration(c),t=loop?mod(time,length):clamp(time,0,length-.000001);
    let at=0;for(let i=0;i<c.frames.length;i++){const f=c.frames[i];if(t<at+f.durationMs||i===c.frames.length-1)return {frame:f,index:i,local:t,inFrame:(t-at)/f.durationMs};at+=f.durationMs}
  }
  function laneProgress(c,time){
    // Monotonic cubic interpolation preserves authored lane positions and
    // avoids velocity jumps at the boundaries between cels.
    const q=sample(c,time,false),f=c.frames,i=q.index,a=f[i].laneProgress,b=f[Math.min(i+1,f.length-1)].laneProgress;
    const sec=j=>j>=0&&j<f.length-1?(f[j+1].laneProgress-f[j].laneProgress)/f[j].durationMs:0;
    const slope=(x,y)=>x>0&&y>0?2*x*y/(x+y):0,h=f[i].durationMs,t=q.inFrame,t2=t*t,t3=t2*t;
    return clamp((2*t3-3*t2+1)*a+(t3-2*t2+t)*h*slope(sec(i-1),sec(i))+(-2*t3+3*t2)*b+(t3-t2)*h*slope(sec(i),sec(i+1)),a,b);
  }
  function laneDuration(c,y,config,spanFactor=1){return duration(c)*spanFactor/perspectiveFactor(y,config)}
  function lane(r,target,dt,actor,lib,config=null,laneSpan=1,depth=r.y){
    const old=r.illustratedLane;
    // Finish the authored crossing even if traffic requests another target
    // mid-clip. In particular, the first two cels have zero lane progress;
    // neither equal lane coordinates nor a new request may reset their clock.
    // The most recent request becomes eligible after the current crossing.
    let q=old;
    if(!q||q.done){
      if(Math.abs(r.lane-target)<.003){r.illustratedLane=null;return target}
      const name=target<r.lane?'lane_left':'lane_right';
      const spanFactor=config?Math.max(1,Math.abs(target-r.lane)/Math.max(.001,laneSpan)):1;
      q=r.illustratedLane={name,from:r.lane,target,elapsed:0,wallMs:0,spanFactor,done:false};
    }
    const c=clip(actor,lib,q.name),end=duration(c);
    const step=Math.max(0,dt)*1000,rate=perspectiveFactor(depth,config)/q.spanFactor;
    q.wallMs+=Math.min(step,(end-q.elapsed)/rate);
    q.elapsed=Math.min(end,q.elapsed+step*rate);q.done=q.elapsed>=end;
    return q.done?q.target:mix(q.from,q.target,laneProgress(c,q.elapsed));
  }
  function gaitLift(phase){const u=mod(phase,4);return u>2.15?11.05*Math.sin(Math.PI*(u-2.15)/(4-2.15))**2:0}
  function laneLift(c,t){const u=clamp(t/duration(c)*8,0,8),f=(a,b)=>u>a&&u<b?Math.sin(Math.PI*(u-a)/(b-a))**2:0;return 1.7*(5.5*f(2.7,4.15)+3.5*f(5.7,7.2))}
  function jumpLift(c,t){const j=c.illustrated.jump;if(!j||t<=j.start||t>=j.end)return 0;const q=t<=j.apex?(t-j.start)/(j.apex-j.start):(j.end-t)/(j.end-j.apex);return j.height*Math.sin(Math.PI*q/2)**2}
  // Static fixtures intentionally do not move. OS reduced-motion preferences
  // are not a clock/pose input to this gameplay animation engine.
  function makePose(c,t,phase,staticFixture=false){
    const q=sample(c,t),m=c.illustrated;
    const impactHold=!!m.impactHoldMs&&q.local>=m.contactMs&&q.local<m.contactMs+m.impactHoldMs;
    // Keep the struck silhouette and its ground projection still while the
    // runner's forward position and the independent rebound continue moving.
    const lift=staticFixture||impactHold?0:Math.max(m.direction?laneLift(c,q.local):gaitLift(phase),jumpLift(c,q.local));
    return {...q,lift,impactHold,jump:staticFixture?0:jumpLift(c,q.local),held:!!m.held&&q.local>=m.contactMs,heldAlpha:m.held?clamp((duration(c)-q.local)/120,0,1):0};
  }
  class Player{
    constructor(actor,lib,seed=0){this.actor=actor;this.lib=lib;this.phase=mod(seed*1.273,8);this.period=actor.illustrated.normalPeriodMs;this.clock=null;this.action=null;this.pendingReach=null;this.laneRef=null}
    get(name){return clip(this.actor,this.lib,name)}
    advance(now,r,staticFixture){
      const dt=this.clock===null?0:Math.max(0,now-this.clock);this.clock=now;
      if(!staticFixture){
        const a=this.actor.illustrated,target=mix(a.normalPeriodMs,a.fastPeriodMs,clamp(((r.locomotionSpeed??r.speed)/Math.max(1,r.baseSpeed)-1)/4,0,1)),old=this.period;
        this.period=mix(old,target,1-Math.exp(-dt/220));this.phase=mod(this.phase+dt*16/(old+this.period),8);
      }
      const q=r.illustratedLane;
      if(q&&q!==this.laneRef){this.laneRef=q;this.phase=this.get(q.name).illustrated.entryPhase??this.phase;}
      if(this.laneRef?.done&&!this.laneRef.exitApplied){this.phase=this.get(this.laneRef.name).illustrated.exitPhase??this.phase;this.laneRef.exitApplied=true;}
      if(this.action?.committed&&now-this.action.start>=duration(this.get(this.action.name))){
        this.phase=this.get(this.action.name).illustrated.exitPhase??this.phase;this.action=null;
      }
      if(this.pendingReach&&now>=this.pendingReach.after){this.action=this.pendingReach.action;this.pendingReach=null;}
      return this.phase;
    }
    reach(correct,now,mode){
      const name=correct?(mode==='normal'?'catch':mode):'miss',action={name,start:now,mode,committed:false,item:null,dim:null};
      const old=this.action,m=old?.committed?this.get(old.name).illustrated:null,after=m?.impactHoldMs?old.start+m.contactMs+m.impactHoldMs:now;
      // A new throw is never blocked by a visual hit hold. Delay only the
      // reach pose until the held impact frame has completed.
      if(now<after){this.pendingReach={after,action};return}
      this.pendingReach=null;this.action=action;
    }
    impact(correct,mode,now,item,dim){const name=correct?(mode==='normal'?'catch':mode):'miss',c=this.get(name);this.pendingReach=null;this.action={name,start:now-c.illustrated.contactMs,mode,committed:true,item:correct?item:null,dim};}
    contact(correct,mode,staticFixture=false){const name=correct?(mode==='normal'?'catch':mode):'miss',c=this.get(name);return {...makePose(c,c.illustrated.contactMs,this.phase,staticFixture),name,mode,held:false};}
    pose(now,r,mode,staticFixture=false){
      const phase=this.advance(now,r,staticFixture),a=this.action;
      if(a){
        const c=this.get(a.name),t=clamp(now-a.start,0,a.committed?duration(c)-.000001:c.illustrated.contactMs-.000001);
        // A miss does not freeze the gait during the long incoming flight.
        if(a.committed||a.name!=='miss'||t>=305){const q=makePose(c,t,phase,staticFixture);return {...q,name:a.name,mode:a.mode,held:q.held&&a.committed,item:a.item,dim:a.dim,phase,period:this.period}}
      }
      const lane=r.illustratedLane;
      if(lane&&!lane.done){const c=this.get(lane.name);return {...makePose(c,lane.elapsed,phase,staticFixture),name:lane.name,mode,phase,period:this.period}}
      const c=this.get('run'),q=makePose(c,phase/8*duration(c),phase,staticFixture);
      return {...q,name:'run',mode,phase,period:this.period};
    }
  }
  // Review and game sample the same full-cel clips, anchors and lift curves.
  // Every newly registered action gets an isolated sequence and an entry/exit chain.
  function reviewSequences(actor,lib,laneConfig=null){
    const out=[],names=Object.keys(actor.illustrated.actions),add=(name,parts,suffix='',depthY=null)=>{
      let at=0,lane=0;const times=[0];
      const list=parts.map(p=>{
        const c=clip(actor,lib,p.name),ms=p.ms??duration(c),direction=c.illustrated.direction||0;
        const part={...p,start:at,end:at+ms,from:lane,to:lane+direction};
        let t=at;for(const f of c.frames){times.push(t);t+=f.durationMs*ms/duration(c)}
        at+=ms;lane+=direction;times.push(at);return part;
      });
      const id=actor.id+'/full/'+name+suffix;out.push({id,number:'R15-'+name+suffix,kind:'illustrated',source:'illustrated',mode:['fever','inferno'].includes(name)?name:'all',action:name,depthY,parts:list,boundaries:[...new Set(times)].sort((a,b)=>a-b),durationMs:at,loop:false});
    };
    for(const name of names){
      add(name,[{name}]);
      const c=clip(actor,lib,name);
      if(name!=='run')add(name,[{name:'run',phase:c.illustrated.entryPhase??0},{name},{name:'run',phase:c.illustrated.exitPhase??0}],'-transition');
      if(laneConfig&&c.illustrated.direction)for(const [tag,y] of [['far',laneConfig.yRange[0]],['near',laneConfig.yRange[1]]]){
        add(name,[{name:'run',phase:c.illustrated.entryPhase??0},{name,ms:laneDuration(c,y,laneConfig)},{name:'run',phase:c.illustrated.exitPhase??0}],'-'+tag+'-transition',y);
      }
    }
    return out;
  }
  function reviewSample(actor,lib,seq,time,staticFixture=false){
    const t=clamp(time,0,seq.durationMs-.000001),part=seq.parts.find(p=>t<p.end)||seq.parts.at(-1),c=clip(actor,lib,part.name);
    const local=(t-part.start)/(part.end-part.start)*duration(c),phase=mod((part.phase||0)+local/duration(c)*8,8);
    const q=makePose(c,c.playback==='loop'?phase/8*duration(c):local,phase,staticFixture);
    return {...q,name:part.name,mode:seq.mode,lane:c.illustrated.direction?mix(part.from,part.to,laneProgress(c,local)):part.from,time:t,phase};
  }
  return {Player,clip,sample,duration,lane,laneProgress,laneDuration,gaitLift,jumpLift,perspectiveFactor,advanceDepth,passingWeight,calloutOpacity,compactCallout,silhouetteContains,bibOcclusion,reviewSequences,reviewSample};
});
