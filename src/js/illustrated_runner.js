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
    if(c.farSlope!=null){
      const b=c.farSlope,a=8*(c.middle-c.far)-3*b-(c.near-c.far),d=c.near-c.far-b-a;
      return c.far+b*u+a*u*u+d*u*u*u;
    }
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
  // The velocity ramp is shared by the game and the traffic forecast. It
  // approaches the same earned multiplier, never steps instantly on impact.
  const smoothstep=q=>q*q*(3-2*q);
  function accelerationValue(a,now){return a?mix(a.from,a.to,smoothstep(clamp((now-a.start)/a.ms,0,1))):0}
  function accelerationState(previous,current,target,now,c){
    if(!previous||Math.abs(previous.to-target)>.000001){
      const from=previous?accelerationValue(previous,now):current;
      return {from,to:target,start:now,ms:target>=from?c.riseMs:c.fallMs};
    }
    return previous;
  }
  function integrateAcceleration(y,a,now,dt,depth){
    if(dt<=0)return y;
    const n=Math.max(1,Math.ceil(dt/.025)),h=dt/n;
    for(let i=0;i<n;i++)y=advanceDepth(y,accelerationValue(a,now+(i+.5)*h*1000),h,depth);
    return y;
  }
  function bubbleOffset(previous,target,now,ms=180){
    if(!previous)return {...target,at:now};
    const dt=Math.max(0,now-previous.at),k=1-Math.exp(-dt/Math.max(1,ms/3));
    return {dx:mix(previous.dx,target.dx,k),dy:mix(previous.dy,target.dy,k),at:now};
  }
  // Offsets are from the head center, with positive rise measured upward.
  // The two vectors and every interpolated point stay in the convex cone.
  function aboveHeadCandidates(rise,minX,maxX,maxRise,c,allowSide=true){
    if(c.aboveCone?.[0]===0&&c.aboveCone?.[1]===180){
      if(maxRise<0)return [];
      const result=[],maxRadius=rise+120;
      const radii=[rise];for(let r=rise+12;r<maxRadius;r+=12)radii.push(r);radii.push(maxRadius);
      // Prefer the shortest near-head placement, then widen the angular search.
      for(let a=0;a<=90;a+=c.angleStep||5){
        for(const r of radii)for(const angle of a?[90-a,90+a]:[90]){
          const dx=r*Math.cos(angle*Math.PI/180),dy=-r*Math.sin(angle*Math.PI/180);
          if(dx>=minX&&dx<=maxX&&-dy<=maxRise+.0001)result.push({dx:Math.abs(dx)<1e-8?0:dx,dy:Math.abs(dy)<1e-8?0:dy});
        }
      }
      return result;
    }
    if(rise>maxRise)return [];
    const result=[],step=Math.max(6,(maxRise-rise)/5),rises=[rise];
    for(let y=rise+step;y<maxRise-.001;y+=step)rises.push(y);
    if(maxRise>rise+.001)rises.push(maxRise);
    const put=(y,angle)=>{const dx=y/Math.tan(angle*Math.PI/180);if(dx>=minX&&dx<=maxX)result.push({dx:Math.abs(dx)<1e-8?0:dx,dy:-y})};
    for(const y of rises)put(y,90);
    if(allowSide){const [lo,hi]=c.aboveCone||[60,120];for(let a=c.angleStep||5;a<=Math.max(90-lo,hi-90)+.001;a+=c.angleStep||5){
      for(const y of rises){if(90-a>=lo)put(y,90-a);if(90+a<=hi)put(y,90+a)}
    }}
    return result;
  }
  function projectileSize(start,end,q){return mix(start,end,clamp(q,0,1))}
  function passingWeight(gap0,gapEnd,c){
    if(!c)return 1;
    return gap0*gapEnd<=0&&Math.abs(gapEnd-gap0)>=c.minRelativeTravel?c.overlapWeight:1;
  }
  function calloutOpacity(previous,time,bibGlyph,bubbleGlyph,coverage,c,staticFixture=false,forceShow=false){
    const ratio=c.fadeRatio??1,restore=previous?.target===0?(c.restoreRatio??.93):1;
    const needed=forceShow||coverage<(c.minPrintCoverage??.62)||bibGlyph<bubbleGlyph*ratio*restore;
    const holdUntil=needed?time+(c.readableHoldMs??0):(previous?.holdUntil??-Infinity);
    const target=needed||(!staticFixture&&time<holdUntil)?1:0;
    const value=q=>mix(q.from,q.target,clamp((time-q.start)/(q.target?(c.fadeInMs??120):(c.fadeOutMs??250)),0,1));
    if(!previous||staticFixture)return {from:target,target,start:time,alpha:target,holdUntil};
    const alpha=value(previous);
    if(target!==previous.target)return {from:alpha,target,start:time,alpha,holdUntil};
    return {...previous,alpha,holdUntil};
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
  function adjacentLaneChoice(current,costs,policy){
    const base=costs[current];let best=current,bestCost=base;
    for(const j of [current-1,current+1]){
      if(j<0||j>=costs.length)continue;
      if(costs[j]<bestCost-policy.minImprovement){best=j;bestCost=costs[j]}
    }
    if(best!==current)return best;
    // A much better opposite lane may justify the first adjacent leg.
    // Re-evaluate after a full ordinary running cycle at the middle lane.
    for(const far of [current-2,current+2]){
      if(far<0||far>=costs.length)continue;
      const mid=(far+current)/2;
      if(base-costs[far]>=policy.twoStepImprovement&&costs[mid]<=base+policy.middleCostAllowance)return mid;
    }
    return current;
  }
  function entrySpacing(candidate,others,c){
    let cost=0,safe=true;
    for(const other of others){
      const dy=Math.abs(other.y-candidate.y),dx=Math.abs(other.x-candidate.x);
      const same=other.lane===candidate.lane||other.targetLane===candidate.lane;
      const gap=same?c.sameLaneGap:dx<c.nearLaneScreenGap?c.nearLaneDepthGap:0;
      const short=Math.max(0,gap-dy);
      if(short>0)safe=false;
      cost+=short*short+Math.max(0,120-dy)*.025;
    }
    return {safe,cost};
  }
  function canAdmitEntry(lastAt,now,intervalMs,emergency=false){
    // A recovery entry may protect solvability, but cannot create a batch.
    return now>lastAt+1e-6&&(emergency||now-lastAt>=intervalMs-1e-6);
  }
  function touchClearance(a,b){
    const dx=Math.abs(a.x+a.w/2-b.x-b.w/2)-(a.tapW+b.tapW)/2;
    const dy=Math.abs(a.y+a.h/2-b.y-b.h/2)-(a.tapH+b.tapH)/2;
    return Math.max(dx,dy);
  }
  function lane(r,target,dt,actor,lib,config=null,laneSpan=1,depth=r.y){
    const old=r.illustratedLane;
    // Finish the authored crossing even if traffic requests another target
    // mid-clip. In particular, the first two cels have zero lane progress;
    // neither equal lane coordinates nor a new request may reset their clock.
    // The most recent request becomes eligible after the current crossing.
    let q=old;
    if(!q||q.done){
      if(Math.abs(r.lane-target)<.003){r.illustratedLane=null;return target}
      if(config?.adjacentOnly)target=r.lane+clamp(target-r.lane,-laneSpan,laneSpan);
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
  function airborneAmount(speedRatio,c){return Math.sqrt(clamp((speedRatio-1)/((c?.maxSpeedRatio??12)-1),0,1))}
  function airborneFraction(speedRatio=1,c){return c?mix(c.normalFraction,c.fastFraction,airborneAmount(speedRatio,c)):.4625}
  // Retiming the original cels as well as root lift makes the airborne part
  // of each half-stride longer without dropping or synthesizing any frame.
  function gaitCelPhase(phase,speedRatio=1,c){
    const cycle=Math.floor(phase/4)*4,u=mod(phase,4),start=4*(1-airborneFraction(speedRatio,c)),normal=2.15;
    return cycle+(u<=start?u*normal/start:normal+(u-start)*(4-normal)/(4-start));
  }
  function physicalGaitPhase(celPhase,speedRatio=1,c){
    const cycle=Math.floor(celPhase/4)*4,u=mod(celPhase,4),start=4*(1-airborneFraction(speedRatio,c)),normal=2.15;
    return cycle+(u<=normal?u*start/normal:start+(u-normal)*(4-start)/(4-normal));
  }
  function gaitLift(phase,speedRatio=1,c){
    const air=airborneFraction(speedRatio,c),u=mod(phase,4),start=4*(1-air);
    const height=11.05*(c?mix(1,c.fastLiftScale,airborneAmount(speedRatio,c)):1);
    return u>start?height*Math.sin(Math.PI*(u-start)/(4-start))**2:0;
  }
  function laneLift(c,t){const u=clamp(t/duration(c)*8,0,8),f=(a,b)=>u>a&&u<b?Math.sin(Math.PI*(u-a)/(b-a))**2:0;return 1.7*(5.5*f(2.7,4.15)+3.5*f(5.7,7.2))}
  function jumpLift(c,t){
    const m=c.illustrated,j=m.jump;if(!j||t<=j.start||t>=j.end)return 0;
    const release=j.apex+(m.catchAtApex?(m.impactHoldMs||0):0);
    if(t>=j.apex&&t<=release)return j.height;
    const q=t<j.apex?(t-j.start)/(j.apex-j.start):(j.end-t)/(j.end-release);
    return j.height*Math.sin(Math.PI*clamp(q,0,1)/2)**2;
  }
  // Static fixtures intentionally do not move. OS reduced-motion preferences
  // are not a clock/pose input to this gameplay animation engine.
  function makePose(c,t,phase,staticFixture=false,speedRatio=1,airborne=null){
    const q=sample(c,t),m=c.illustrated;
    const impactHold=!!m.impactHoldMs&&q.local>=m.contactMs&&q.local<m.contactMs+m.impactHoldMs;
    // Keep the struck silhouette and its ground projection still while the
    // runner's forward position and the independent rebound continue moving.
    const jump=staticFixture?0:jumpLift(c,q.local);
    const lift=staticFixture?0:impactHold?(m.catchAtApex?jump:0):Math.max(m.direction?laneLift(c,q.local):gaitLift(phase,speedRatio,airborne),jump);
    return {...q,lift,impactHold,jump,held:!!m.held&&q.local>=m.contactMs,heldAlpha:m.held?clamp((duration(c)-q.local)/120,0,1):0};
  }
  class Player{
    constructor(actor,lib,seed=0,airborne=null){this.actor=actor;this.lib=lib;this.phase=mod(seed*1.273,8);this.period=actor.illustrated.normalPeriodMs;this.clock=null;this.action=null;this.pendingReach=null;this.laneRef=null;this.airborne=airborne;this.speedRatio=1}
    get(name){return clip(this.actor,this.lib,name)}
    advance(now,r,staticFixture){
      const dt=this.clock===null?0:Math.max(0,now-this.clock);this.clock=now;
      let steps=0;
      if(!staticFixture){
        this.speedRatio=(r.locomotionSpeed??r.speed)/Math.max(1,r.baseSpeed);
        const a=this.actor.illustrated,target=mix(a.normalPeriodMs,a.fastPeriodMs,clamp((this.speedRatio-1)/4,0,1)),old=this.period;
        this.period=mix(old,target,1-Math.exp(-dt/220));steps=dt*16/(old+this.period);this.phase=mod(this.phase+steps,8);
      }
      const q=r.illustratedLane;
      if(q&&q!==this.laneRef){this.laneRef=q;this.phase=physicalGaitPhase(this.get(q.name).illustrated.entryPhase??this.phase,this.speedRatio,this.airborne);}
      if(this.laneRef?.done&&!this.laneRef.exitApplied){this.phase=physicalGaitPhase(this.get(this.laneRef.name).illustrated.exitPhase??this.phase,this.speedRatio,this.airborne);this.laneRef.exitApplied=true;}
      if(this.action?.committed&&now-this.action.start>=duration(this.get(this.action.name))){
        this.phase=physicalGaitPhase(this.get(this.action.name).illustrated.exitPhase??this.phase,this.speedRatio,this.airborne);this.action=null;
      }
      if(this.pendingReach&&now>=this.pendingReach.after){this.action=this.pendingReach.action;this.pendingReach=null;}
      // Only actual ordinary running counts toward the inter-lane rest.
      // A catch, jump or acceleration cannot silently consume the cycle.
      const aSpeed=r.acceleration,accelerating=aSpeed&&aSpeed.to>aSpeed.from+.001&&now<aSpeed.start+aSpeed.ms;
      if(!staticFixture&&r.laneRunRemaining>0&&now>=(r.laneRecoveryUntil??0)&&(!q||q.done)){
        if(this.action||accelerating)r.laneRunRemaining=r.laneRunRequired??8;
        else r.laneRunRemaining=Math.max(0,r.laneRunRemaining-steps);
      }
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
    contact(correct,mode,staticFixture=false){const name=correct?(mode==='normal'?'catch':mode):'miss',c=this.get(name);return {...makePose(c,c.illustrated.contactMs,this.phase,staticFixture,this.speedRatio,this.airborne),name,mode,held:false};}
    pose(now,r,mode,staticFixture=false,flight=null){
      const phase=this.advance(now,r,staticFixture),a=this.action;
      // A powered receiver follows the actual projectile clock, even while
      // a previous impact freezes the locomotion clock. No early ownership.
      if(flight){
        const c=this.get(flight.mode),m=c.illustrated;
        if(m.catchAtApex||flight.retime){
          const progress=clamp(flight.progress,0,1),local=Math.min(m.contactMs-.000001,m.contactMs*progress);
          const q=makePose(c,local,phase,staticFixture,this.speedRatio,this.airborne);
          if(!staticFixture)q.lift=Math.max(q.lift,(flight.initialLift||0)*(1-progress)**2);
          return {...q,name:flight.mode,mode:flight.mode==='catch'?'normal':flight.mode,held:false,item:null,dim:null,phase,period:this.period};
        }
      }
      if(a){
        const c=this.get(a.name),t=clamp(now-a.start,0,a.committed?duration(c)-.000001:c.illustrated.contactMs-.000001);
        // A miss does not freeze the gait during the long incoming flight.
        if(a.committed||a.name!=='miss'||t>=305){const q=makePose(c,t,phase,staticFixture,this.speedRatio,this.airborne);return {...q,name:a.name,mode:a.mode,held:q.held&&a.committed,item:a.item,dim:a.dim,phase,period:this.period}}
      }
      const lane=r.illustratedLane;
      if(lane&&!lane.done){const c=this.get(lane.name);return {...makePose(c,lane.elapsed,phase,staticFixture,this.speedRatio,this.airborne),name:lane.name,mode,phase,period:this.period}}
      const aSpeed=r.acceleration,accelerating=!!aSpeed&&aSpeed.to>aSpeed.from+.001&&now<aSpeed.start+aSpeed.ms;
      const name=accelerating?'accelerate':this.speedRatio>1.05?'fast_run':'run';
      const c=this.get(name==='run'?'run':'fast_run'),q=makePose(c,gaitCelPhase(phase,this.speedRatio,this.airborne)/8*duration(c),phase,staticFixture,this.speedRatio,this.airborne);
      return {...q,name,mode,phase,period:this.period,speedRatio:this.speedRatio,airborneFraction:airborneFraction(this.speedRatio,this.airborne)};
    }
  }
  // Review and game sample the same full-cel clips, anchors and lift curves.
  // Every newly registered action gets an isolated sequence and an entry/exit chain.
  function reviewSequences(actor,lib,laneConfig=null,accelConfig=null,lanePolicy=null){
    const out=[],names=Object.keys(actor.illustrated.actions),add=(name,parts,suffix='',depthY=null,startLane=0)=>{
      let at=0,lane=startLane;const times=[0];
      const list=parts.map(p=>{
        const c=clip(actor,lib,p.name),ms=p.ms??duration(c),direction=c.illustrated.direction||0;
        const part={...p,start:at,end:at+ms,from:lane,to:lane+direction};
        let t=at;for(const f of c.frames){times.push(t);t+=f.durationMs*ms/duration(c)}
        at+=ms;lane+=direction;times.push(at);return part;
      });
      const id=actor.id+'/full/'+name+suffix;out.push({id,number:'R17-'+name+suffix,kind:'illustrated',source:'illustrated',mode:['fever','inferno'].includes(name)?name:'all',action:name,depthY,parts:list,boundaries:[...new Set(times)].sort((a,b)=>a-b),durationMs:at,loop:false});
    };
    for(const name of names){
      add(name,[{name}]);
      const c=clip(actor,lib,name);
      if(name!=='run')add(name,[{name:'run',phase:c.illustrated.entryPhase??0},{name},{name:'run',phase:c.illustrated.exitPhase??0}],'-transition');
      if(laneConfig&&c.illustrated.direction)for(const [tag,y] of [['far',laneConfig.yRange[0]],['near',laneConfig.yRange[1]]]){
        add(name,[{name:'run',phase:c.illustrated.entryPhase??0},{name,ms:laneDuration(c,y,laneConfig)},{name:'run',phase:c.illustrated.exitPhase??0}],'-'+tag+'-transition',y);
      }
    }
    if(accelConfig){
      // Use the approved running cels in a phase-continuous ramp, then fast
      // steady running. Lane-exit chains include the same acceleration part.
      const ramp={name:'fast_run',ms:accelConfig.riseMs,accelerate:true,phase:0};
      const rampSteps=8*accelConfig.riseMs*(.5/actor.illustrated.normalPeriodMs+.5/actor.illustrated.fastPeriodMs);
      add('fast_run',[{name:'run'},{...ramp},{name:'fast_run',ms:1080,speedRatio:5,phase:rampSteps}],'-acceleration');
      for(const name of ['lane_left','lane_right']){
        const exit=clip(actor,lib,name).illustrated.exitPhase??0;
        add(name,[{name:'run'},{name,ms:laneDuration(clip(actor,lib,name),laneConfig?.yRange?.[0]??0,laneConfig)},{...ramp,phase:exit},{name:'fast_run',ms:1080,speedRatio:5,phase:exit+rampSteps}],'-reaccelerate');
      }
    }
    if(lanePolicy){
      for(const name of ['lane_left','lane_right']){
        const c=clip(actor,lib,name),exit=c.illustrated.exitPhase??0,ms=laneDuration(c,laneConfig.yRange[0],laneConfig);
        add(name,[{name:'run'},{name,ms},{name:'run',ms:actor.illustrated.normalPeriodMs*lanePolicy.runCycles,phase:exit},{name,ms},{name:'run',phase:exit}],'-two-leg',laneConfig.yRange[0],-c.illustrated.direction);
      }
    }
    return out;
  }
  function reviewSample(actor,lib,seq,time,staticFixture=false,airborne=null){
    const t=clamp(time,0,seq.durationMs-.000001),part=seq.parts.find(p=>t<p.end)||seq.parts.at(-1),c=clip(actor,lib,part.name);
    const elapsed=t-part.start,ratio=clamp(elapsed/(part.end-part.start),0,1),local=ratio*duration(c);
    const speedRatio=part.accelerate?mix(1,5,smoothstep(ratio)):(part.speedRatio??(part.name==='fast_run'?5:1));
    // Integrate a rising stride rate across the ramp (analytic smoothstep
    // integral), rather than restarting at the faster cycle.
    const normal=actor.illustrated.normalPeriodMs,fast=actor.illustrated.fastPeriodMs;
    const steps=part.accelerate?8*(elapsed/normal+(1/fast-1/normal)*(part.end-part.start)*(ratio**3-.5*ratio**4)):c.playback==='loop'?elapsed/duration(c)*8:local/duration(c)*8;
    const phase=mod((part.phase||0)+steps,8);
    const q=makePose(c,c.playback==='loop'?gaitCelPhase(phase,speedRatio,airborne)/8*duration(c):local,phase,staticFixture,speedRatio,airborne);
    return {...q,name:part.accelerate?'accelerate':part.name,mode:seq.mode,lane:c.illustrated.direction?mix(part.from,part.to,laneProgress(c,local)):part.from,time:t,phase,speedRatio,airborneFraction:airborneFraction(speedRatio,airborne)};
  }
  return {Player,clip,sample,duration,lane,laneProgress,laneDuration,adjacentLaneChoice,entrySpacing,canAdmitEntry,touchClearance,gaitLift,airborneFraction,gaitCelPhase,physicalGaitPhase,jumpLift,perspectiveFactor,advanceDepth,accelerationValue,accelerationState,integrateAcceleration,bubbleOffset,aboveHeadCandidates,projectileSize,passingWeight,calloutOpacity,compactCallout,silhouetteContains,bibOcclusion,reviewSequences,reviewSample};
});
