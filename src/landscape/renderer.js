/* Common landscape compositor. Art and choreography are pack data. */
(function(root){
  'use strict';
  const A=root.SnackDashAnimation,L=root.SnackDashLighting;
  root.SnackDashCreateRenderer=function(ports,pack,getStaff){
    const {W,H,TAU,ctx,clamp,mix,randInt,runnerVisualOffset,reducedMotion,fitLabel,roundedRect,throwTiming}=ports;
    const manifest=pack.manifest,scene=manifest.scene,lib=manifest.clips,actors=manifest.actors;
    const p=scene.perspective,traffic=scene.traffic,order=scene.order;
    const pages=new Map(),sessions=new WeakMap(),cast=new WeakMap();
    let ready=false,tracing=null,pilotArt=null,lastFrame=null,frameSerial=0;
    const lighting=manifest.lighting?L.valid(manifest.lighting):null,shadows=L.createPainter(undefined,192,scene.performance?.projectedShadowCache??0);
    const Pilot=root.SnackDashRunnerPilot,pilotEnabled=!!manifest.runnerAnimationModule&&!!Pilot;
    const I=root.SnackDashIllustrated,illustrated=manifest.illustratedEngine==='full-cel-v1';
    if(illustrated&&(!I||pilotEnabled||actors.runners.some(a=>a.engine!=='full-cel-v1')))throw Error('Mixed or missing full-cel runner engine');
    const mode=g=>g.inferno?'inferno':g.fever?'fever':'normal';
    const supplierR15=scene.staff.animationRevision==='r15';
    const motion=()=>reducedMotion()?'reduced':'normal';
    const impactConfig=scene.impactVfx?.enabled?scene.impactVfx:null;
    const impactNow=g=>g.impactClock*1000;
    const stableSceneBounds=()=>ports.sceneBounds?.()||ports.canvas.getBoundingClientRect();
    const impactCssScale=()=>Math.max(.05,stableSceneBounds().width/W);
    const domCamera=impactConfig?.compositor==='dom'&&typeof ports.applyImpactCamera==='function';
    const impactIntensity=()=>ports.impactIntensity?.()||'heavy';
    const impactReduced=()=>ports.impactReducedMotion?.()??reducedMotion();
    // Reduced motion continues to control decorative presentation, never
    // the core full-cel athlete gait, lane, receive or celebration animation.
    const staticAthleteFixture=g=>g.qaFixture===true;
    const now=g=>g.sceneTime*1000;
    function loadPage(key,uri){
      return new Promise((resolve,reject)=>{
        const image=new Image();
        image.onload=()=>{pages.set(key,image);resolve()};
        image.onerror=()=>reject(Error('Asset page failed to load: '+key));
        image.src=uri;
      });
    }
    // Give small menu portraits and Normal gameplay assets first priority.
    // Every declared page still has to be decoded before play, including the
    // modes that may be reached within seconds. Never draw missing sprites.
    function orderedPages(){
      const priority=new Set(),visited=new Set();
      function visit(value){
        if(typeof value==='string'){
          const sprite=pack.sprites[value];if(sprite){priority.add(sprite.page);return}
          if(lib[value]&&!visited.has(value)){visited.add(value);visit(lib[value].frames)}
        }else if(Array.isArray(value))value.forEach(visit);
        else if(value&&typeof value==='object')Object.values(value).forEach(visit);
      }
      visit(manifest.ui);visit(manifest.supplies);
      for(const n of manifest.world.nodes){visit(n.images?.normal);visit(n.clips?.normal)}
      for(const a of [...actors.runners,...Object.values(actors.staff),...actors.crowds])visit(a.modes?.normal);
      for(const a of actors.runners){visit(a.illustrated?.actions?.run);visit(a.illustrated?.actions?.catch)}
      visit(manifest.hud);
      return [...priority,...Object.keys(pack.images).filter(k=>!priority.has(k))];
    }
    const loadArtwork=root.SnackDashStartup
      ?root.SnackDashStartup.loadPages(orderedPages(),key=>pack.images[key],(key,img)=>{pages.set(key,img);ports.assetPageReady?.(key,img)})
      :Promise.all(Object.entries(pack.images).map(([key,uri])=>loadPage(key,uri)));
    const loaded=loadArtwork.then(()=>{if(pilotEnabled)pilotArt=Pilot.create(pack,drawAsset);ready=true});
    function imageURL(key){
      const s=pack.sprites[key];
      if(!s||!s.page.startsWith('single/'))throw Error('Standalone image required: '+key);
      return pack.images[s.page];
    }
    function drawAsset(c,key,x,y,w,h,record=true){
      const s=pack.sprites[key];
      if(!s||!pages.has(s.page))throw Error('Missing decoded sprite: '+key);
      const [sx,sy,sw,sh]=s.rect,[ow,oh]=s.sourceSize,[tx,ty]=s.trimOffset;
      c.drawImage(pages.get(s.page),sx,sy,sw,sh,x+tx*w/ow,y+ty*h/oh,sw*w/ow,sh*h/oh);
      if(tracing&&record)tracing.assets.push({key,rect:[x,y,w,h],page:s.page,source:manifest.sourceFiles[key]});
    }
    function bodyHeight(y){
      const foot=(y+p.baseHeight*p.bibToFoot)/(1-p.heightPerFoot*p.bibToFoot);
      return clamp(p.baseHeight+p.heightPerFoot*foot,p.minHeight,p.maxHeight);
    }
    function roadAt(y){
      const c=scene.camera,ys=c.yControlPoints;
      const foot=clamp((y+p.baseHeight*p.bibToFoot)/(1-p.heightPerFoot*p.bibToFoot),ys[0],ys.at(-1));
      let i=0;while(i<ys.length-2&&foot>ys[i+1])i++;
      const q=(foot-ys[i])/(ys[i+1]-ys[i]);
      return {left:mix(c.leftX[i],c.leftX[i+1],q),right:mix(c.rightX[i],c.rightX[i+1],q)};
    }
    function roadCenter(y){const r=roadAt(y);return (r.left+r.right)/2}
    function roadHalfWidth(y){const r=roadAt(y);return (r.right-r.left)/2}
    function runnerScale(r,y=r.y){
      return bodyHeight(y)/p.scaleUnit*clamp(r.look.height,...p.lookRange)*(1+Math.min(p.boostCap,(r.sizeBoost??r.successes)*p.boostStep));
    }
    function trafficFootprint(r,y=r.y,lane=r.lane){
      const h=runnerScale(r,y)*p.scaleUnit,x=ports.runnerXAt(r,y,lane);
      const [hw,top,bottom]=p.trafficBox;
      const left=Math.max(0,x-h*hw),right=Math.min(W,x+h*hw),a=Math.max(0,y-h*top),b=Math.min(H,y+h*bottom);
      return left<right&&a<b?{left,right,top:a,bottom:b}:null;
    }
    function visible(g,r){
      const [x,y,w,h]=traffic.visibleRect,px=g.runnerX(r),py=r.y+runnerVisualOffset(r);
      return px>=x&&px<=x+w&&py>=y&&py<=y+h;
    }
    function populate(g,numbers){
      const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=randInt(g.rng,0,i);[b[i],b[j]]=[b[j],b[i]]}return b};
      let cells;
      if(traffic.entrySchedule&&!g.qaFixture){
        const [far,near]=traffic.entrySchedule.startDepth,lanes=shuffle(ports.LANES);
        // Stagger longitudinal positions instead of starting in packed rows.
        cells=numbers.map((_,i)=>({lane:lanes[i%lanes.length],y:mix(far,near,i/Math.max(1,numbers.length-1))}));
      }else{
        cells=traffic.startBands.flatMap(b=>shuffle(ports.LANES).slice(0,b.count).map((lane,i)=>({lane,y:b.y+i*b.step})));
        if(numbers.length===6&&traffic.removeCellForSix!=null)cells.splice(traffic.removeCellForSix,1);
      }
      if(cells.length<numbers.length)throw Error('Not enough configured starting positions');
      for(const [i,n] of shuffle(numbers).entries()){
        const c=cells[i];g.runners.push(g.makeRunner(n,c.y+g.rand(-traffic.jitter,traffic.jitter),c.lane));
      }
    }
    function nodeDefaults(n,m){
      const [x,y,w,h]=n.rect;
      return {position:[x+w/2,y+h/2],rotation:0,scale:1,opacity:1,visible:true,reveal:1,skinMode:null,attach:null,
        ...A.clone(n.state||{}),...A.clone(n.modeState?.[m]||{})};
    }
    function initialView(m){
      const v={staff:{...A.clone(manifest.world.staffState),...A.clone(manifest.world.staffModeState[m])}};
      for(const n of manifest.world.nodes)v[n.id]=nodeDefaults(n,m);
      return v;
    }
    function reset(g,m=mode(g)){
      const s={view:initialView(m),players:new WeakMap(),crowds:new Map(),
        staff:new A.ActorPlayer(lib,actors.staff[getStaff()],'idle','staff/'+getStaff()),
        effects:[],reactions:[],events:[],throws:new WeakMap(),pilots:new WeakMap(),illustratedPlayers:new WeakMap(),bubbles:new WeakMap(),bubblePositions:new WeakMap(),hitFrame:null,deflections:[],light:lighting?L.controller(lighting,m,now(g)):null,transition:null,transitionId:null,desired:m,settled:m,transitionTo:null};
      for(const c of actors.crowds)s.crowds.set(c.id,new A.ActorPlayer(lib,c,'idle',c.id));
      s.vfx=impactConfig?root.SnackDashVfx.create(impactConfig):null;s.vfxTrails=new Map();
      sessions.set(g,s);return s;
    }
    function state(g){return sessions.get(g)||reset(g)}
    function runnerArt(r){
      if(Number.isInteger(r.artIndex))return actors.runners[r.artIndex%actors.runners.length];
      if(!cast.has(r)){
        const gender=r.look.genderPresentation;
        const pool=actors.runners.filter(a=>gender===2||a.gender===(gender===0?'female':'male'));
        const choices=pool.length?pool:actors.runners;
        cast.set(r,choices[Math.floor(Math.abs(r.seed*173.731))%choices.length]);
      }
      return cast.get(r);
    }
    function runnerPlayer(g,r){
      const s=state(g),set=runnerArt(r);
      if(!s.players.has(r)||s.players.get(r).set!==set)s.players.set(r,new A.ActorPlayer(lib,set,'run',r.id+'/'+r.seed));
      return s.players.get(r);
    }
    function pilotPlayer(g,r){
      if(!pilotArt||g.qaFixture||!pilotArt.has(runnerArt(r).id))return null;
      const s=state(g);if(!s.pilots.has(r))s.pilots.set(r,new Pilot.Player(r.seed));return s.pilots.get(r);
    }
    function pilotPose(g,r,player){
      const phase=player.advance(now(g),r.speed,r.baseSpeed,reducedMotion()),dir=Math.abs(r.lateralVelocity||0)>.07?Math.sign(r.lateralVelocity):0;
      const {action,elapsed,item,actionMode}=player.current(now(g)),cel=pilotArt.pose(runnerArt(r).id,phase,dir,action,elapsed,item);
      const f=cel.frame,h=runnerScale(r)*p.scaleUnit,[sw,sh]=f.sourceSize,sc=h/sh,[ax,ay]=f.pivot,[bx,by,bw,bh]=f.anchors.bib;
      const x=g.runnerX(r)-ax*sc,y=r.y-ay*sc;
      return {frame:f,clip:f.image,action:cel.action,animationMode:actionMode||mode(g),attachItem:cel.held?'hand':null,payload:cel.held?{item:cel.held}:null,index:cel.index,stage:cel.stage,x,y,w:sw*sc,h,s:sc,bib:[x+bx*sc,y+by*sc,bw*sc,bh*sc],pilot:cel};
    }
    function illustratedPlayer(g,r){
      if(!illustrated)return null;
      const s=state(g),actor=runnerArt(r);
      if(actor.engine!=='full-cel-v1')throw Error('Unexpected runner engine: '+actor.id);
      if(!s.illustratedPlayers.has(r))s.illustratedPlayers.set(r,new I.Player(actor,lib,r.seed,scene.animation?.airborne));
      return s.illustratedPlayers.get(r);
    }
    function illustratedPose(g,r,q){
      const f=q.frame,h=runnerScale(r)*p.scaleUnit,[sw,sh]=f.sourceSize,sc=h/sh,[ax,ay]=f.pivot;
      const [bx,by,bw,bh]=f.anchors.bib,lift=q.lift*sc;
      const x=g.runnerX(r)-ax*sc,y=r.y-ay*sc-lift;
      return {illustrated:true,athleteId:runnerArt(r).id,frame:f,clip:runnerArt(r).illustrated.actions[q.name==='accelerate'?'fast_run':q.name],
        action:q.name,animationMode:q.mode,index:q.index,stage:q.index,phase:q.phase,period:q.period,
        lift,jump:q.jump*sc,impactHold:!!q.impactHold,speedRatio:q.speedRatio,airborneFraction:q.airborneFraction,ground:[g.runnerX(r),y+f.groundY*sc+lift],
        attachItem:q.held?'hand':null,payload:q.held&&q.item?{item:q.item,dim:scene.perspective.projectile?runnerSupplySize(r,q.dim):q.dim,alpha:q.heldAlpha}:null,
        x,y,w:sw*sc,h,s:sc,bib:[x+bx*sc,y+by*sc,bw*sc,bh*sc]};
    }
    function runnerPose(g,r,forced=null,forcedMode=mode(g)){
      const full=illustratedPlayer(g,r);if(full){
        const t=g.throwing,v=t&&!t.hit&&t.runnerId===r.id?throwVisual(g,t):null;
        const retime=impactConfig?.version>=4;
        const powered=v?.correct&&(retime||v.receiveMode!=='normal'&&full.get(v.receiveMode).illustrated.catchAtApex);
        const windup=(t?.windupMs||0)/1000;
        let flight=null;
        if(powered){
          // Look/reach during windup; use the fast actual flight for the leap.
          // An Inferno leap begins just after release and reaches its apex
          // exactly when the projectile transaction resolves.
          const progress=retime?(t.elapsed<v.releaseAt?.2*t.elapsed/Math.max(.001,v.releaseAt):.2+.8*clamp((t.elapsed-v.releaseAt)/((t.hitAt??throwTiming.hit)-v.releaseAt),0,1)):clamp((t.elapsed-windup)/((t.hitAt??throwTiming.hit)-windup),0,1);
          flight={mode:v.receiveMode==='normal'?'catch':v.receiveMode,progress,initialLift:v.initialLift||0,retime};
        }
        return illustratedPose(g,r,full.pose(now(g),r,mode(g),staticAthleteFixture(g),flight));
      }
      const pilot=pilotPlayer(g,r);if(pilot)return pilotPose(g,r,pilot);
      const player=runnerPlayer(g,r);
      const selected=forced?player.select(forcedMode,forced,'target',motion()):player.pose(mode(g),now(g),{
        motion:motion(),freeze:g.qaFixture||reducedMotion(),rate:clamp(r.speed/(scene.animation?.runnerReferenceSpeed??35),scene.animation?.runnerMinRate??.8,scene.animation?.runnerMaxRate??2),phase:r.seed*113
      });
      const f=forced?A.sample(selected.clip,0).frame:selected.frame,h=runnerScale(r)*p.scaleUnit,[sw,sh]=f.sourceSize,s=h/sh;
      const [ax,ay]=f.pivot,[bx,by,bw,bh]=f.anchors.bib;
      const x=g.runnerX(r)-ax*s,y=r.y+runnerVisualOffset(r)-ay*s;
      return {frame:f,clip:selected.id,action:selected.action,animationMode:selected.mode,index:selected.index??0,payload:selected.payload,
        attachItem:!forced&&selected.clip.attachItem,x,y,w:sw*s,h,s,bib:[x+bx*s,y+by*s,bw*s,bh*s]};
    }
    function anchor(pose,name){
      const a=pose.frame.anchors[name];
      if(!a)throw Error('Missing anchor '+name+' in '+pose.frame.image);
      return {x:pose.x+a[0]*pose.s,y:pose.y+a[1]*pose.s};
    }
    function rect(x,y,w,h,r,fill,stroke){
      ctx.beginPath();ctx.roundRect(x,y,w,h,Math.min(r,w/2,h/2));ctx.fillStyle=fill;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke()}
    }
    function bibSize(r,pose){
      const n=String(r.number),i=clamp(n.length-1,0,scene.bib.minimumWidth.length-1),[, ,nw,nh]=pose.bib;
      if(scene.bib.callout)return {n,w:nw,h:nh};
      return {n,w:Math.max(scene.bib.minimumWidth[i],nw),h:Math.max(scene.bib.minimumHeight[i],nh)};
    }
    function drawBib(r,pose){
      if(pose.illustrated)return;
      const [x,y,nw,nh]=pose.bib,{n,w,h}=bibSize(r,pose);
      if(w>nw+.2||h>nh+.2)rect(x-w/2,y-h/2,w,h,Math.max(2,h*.09),scene.bib.background||'#fffdf6',scene.bib.border||'#1e3051');
      // Artwork owns the natural bib shape. Do not enlarge distant bibs
      // to compensate for small screens; a separate number callout does that.
      const natural=Boolean(scene.bib.callout),font=Math.min(scene.bib.maxFont,h*.8);
      fitLabel(n,x,y,font,Math.max(1,w-(natural?Math.min(4,w*.12):5)),scene.uiText.ink,natural?Math.max(3,Math.min(font,6)):scene.bib.minFont);
    }
    // R20: the actual head envelope is registered from the authored cel.
    // Move on its local perimeter, never search a remote ring.
    function calloutHeadBox(pose,head){
      const b=pose.frame.calloutHeadBounds;
      if(b)return {x:pose.x+b[0]*pose.s,y:pose.y+b[1]*pose.s,w:(b[2]-b[0])*pose.s,h:(b[3]-b[1])*pose.s};
      return {x:head.x-pose.w*.23,y:head.y-pose.h*.15,w:pose.w*.46,h:Math.max(18,pose.h*.27)};
    }
    function nearHeadOffset(head,box,w,h,angle,gap){
      const a=clamp(angle,0,180)*Math.PI/180,ux=Math.cos(a),uy=-Math.sin(a);
      const side=ux>=0?box.x+box.w-head.x:head.x-box.x,up=head.y-box.y;
      const rx=Math.abs(ux)>1e-8?(side+w/2+gap)/Math.abs(ux):Infinity;
      const ry=-uy>1e-8?(up+h/2+gap)/(-uy):Infinity;
      const r=Math.min(rx,ry);
      return {dx:Math.abs(ux)<1e-8?0:r*ux,dy:Math.abs(uy)<1e-8?0:r*uy,angle,gap};
    }
    function nearHeadCandidates(head,box,w,h,c,preferred=90){
      const [lo,hi]=c.aboveCone??[0,180],angles=[];
      for(let a=lo;a<hi;a+=c.angleStep||5)angles.push(a);angles.push(hi);
      angles.sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred)||Math.abs(a-90)-Math.abs(b-90)||a-b);
      const gap=Math.min(c.headGap??4,(c.maxHeadGap??8)/Math.SQRT2);
      const gaps=[gap,Math.min(gap+1.5,(c.maxHeadGap??8)/Math.SQRT2)];
      return angles.flatMap(a=>gaps.map(g=>nearHeadOffset(head,box,w,h,a,g)));
    }
    function headEdgeDistance(a,b){
      return Math.hypot(Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w),Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h));
    }
    function calloutLayout(g,poses){
      const c=scene.bib.callout;
      if(!c)return [];
      const sx=Math.max(.1,stableSceneBounds().width/W);
      const result=[],reserved=[];
      const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
      const active=poses.filter(({r})=>g.runners.includes(r)&&visible(g,r));
      // The runner queue is sorted by depth, with stable insertion order
      // at equal depths. Use that same ordering for alpha occlusion.
      const depthOrdered=poses.slice().sort((a,b)=>a.r.y-b.r.y),frontByRunner=new Map();
      depthOrdered.forEach(({r},i)=>frontByRunner.set(r,depthOrdered.slice(i+1).map(q=>q.pose)));
      const obstructions=poses.flatMap(({r,pose})=>{
        const [x,y,w,h]=pose.bib;
        const hd=anchor(pose,'head');
        // Protect the face and number. Use a head-relative face box rather
        // than the top of a raised-arm cel, which would make bubbles jump.
        const hb=calloutHeadBox(pose,hd);
        return [{id:r.id,x:x-w/2-3,y:y-h/2-3,w:w+6,h:h+6},{id:r.id,...hb}];
      });
      const b=scene.staff.bubble;
      obstructions.push({id:-1,x:b.xRange[0]-6,y:b.yRange[0]-6,w:b.xRange[1]-b.xRange[0]+b.size[0]+12,h:b.yRange[1]-b.yRange[0]+b.size[1]+12});
      // Protect the staff, reserve controls and top HUD area as well.
      for(const s of scene.slots)obstructions.push({id:-1,x:s.rect[0],y:s.rect[1],w:s.rect[2],h:s.rect[3]});
      const ranked=active.map(({r,pose})=>{
        const store=state(g).bubbles,prev=store.get(r);
        const occlusion=pose.illustrated&&c.occlusionThreshold?I.bibOcclusion(pose,frontByRunner.get(r)||[],r.number):0;
        const covered=!!c.occlusionThreshold&&occlusion>=(prev?.covered?(c.occlusionRestoreThreshold??c.occlusionThreshold):c.occlusionThreshold);
        const matching=c.tapGapCssPx&&g.supplies.held&&root.GameMath.matches(g.supplies.held.number,r.number);
        return {r,pose,occlusion,covered,matching};
      }).sort((a,b)=>Number(!!b.matching)-Number(!!a.matching)||Number(b.covered)-Number(a.covered)||a.r.y-b.r.y||a.r.id-b.r.id);
      for(const {r,pose,occlusion,covered} of ranked){
        const [bx,by,bw,bh]=pose.bib,n=String(r.number);
        const glyph=pose.illustrated?bh:Math.min(scene.bib.maxFont,bh*.8,(bw*.88)/(n.length*.66));
        const head=anchor(pose,'head'),font=Math.min(c.maxFont??32,Math.max(c.minFont??20,c.minGlyphPx/sx+1));
        let alpha=1,bubbleGlyph=null,inkWidth=null;
        if(pose.illustrated&&c.fadeOutMs){
          // Same actual ink height used for the shirt and bubble, in CSS
          // pixels. The build-time print mask coverage detects occlusion.
          const dimensions=calloutInk(n,font,sx,c);
          bubbleGlyph=dimensions.h;inkWidth=dimensions.w;
          const coverage=pose.frame.printCoverage?.[Math.min(3,n.length-1)]??1;
          const store=state(g).bubbles,fade=I.calloutOpacity(store.get(r),now(g),glyph*sx,bubbleGlyph*sx,coverage,c,staticAthleteFixture(g),covered);
          store.set(r,{...fade,covered});alpha=fade.alpha;
          if(tracing)tracing.bubbleStates.push({id:r.id,bibGlyphPx:glyph*sx,bubbleGlyphPx:bubbleGlyph*sx,coverage,occlusion,covered,alpha,target:fade.target});
          if(alpha<=.001)continue;
        }else if(glyph*sx>=c.minGlyphPx)continue;
        const oldWidth=Math.max(c.minWidth??46,(inkWidth??(n.length*font*.68))+20),oldHeight=Math.max(font*1.43,(bubbleGlyph??0)+10);
        const compact=pose.illustrated&&c.marginScale&&bubbleGlyph?calloutBox(inkWidth,bubbleGlyph,oldWidth,oldHeight,sx,c):{w:oldWidth,h:oldHeight};
        const {w,h}=compact,top=pose.y-5,right=head.x+pose.w*.24+6,left=head.x-pose.w*.24-6-w;
        if(c.aboveCone&&pose.illustrated){
          const positionStore=state(g).bubblePositions,old=positionStore.get(r),hb=calloutHeadBox(pose,head);
          const boxAt=offset=>({id:r.id,x:head.x+offset.dx-w/2,y:head.y+offset.dy-h/2,w,h,font,n,head,alpha,bubbleGlyph,inkWidth,covered,occlusion,oldWidth,oldHeight,
            tapW:Math.max(w,oldWidth,(c.minTapCssPx??0)/sx),tapH:Math.max(h,oldHeight,(c.minTapCssPx??0)/sx),
            offset:[offset.dx,offset.dy],angle:offset.angle,headBox:hb,headGap:offset.gap});
          const tapGap=(c.tapGapCssPx??0)/sx;
          const fits=b=>b.x>=3&&b.x+b.w<=W-3&&b.y>=c.topClearance&&b.y+b.h<=H-3&&headEdgeDistance(b,hb)<=(c.maxHeadGap??8)+1e-6&&!obstructions.some(o=>overlap(b,o))&&
            ![...result,...reserved].some(o=>tapGap?I.touchClearance(b,o)<tapGap-1e-7:overlap(b,o));
          const previous=old?.goal?nearHeadOffset(head,hb,w,h,old.goal.angle,old.goal.gap):null;
          const target=previous&&fits(boxAt(previous))?previous:nearHeadCandidates(head,hb,w,h,c,old?.angle??90).find(o=>fits(boxAt(o)));
          const dt=Math.max(0,now(g)-(old?.at??now(g))),k=1-Math.exp(-dt/Math.max(1,(c.slideMs??240)/3));
          if(target){
            // Angle is smoothed; radius is recomputed for the *current* head
            // and bubble geometry every draw. Thus resizing or lane motion
            // never leaves the number behind, nor sends it through the face.
            const angle=old?mix(old.angle,target.angle,k):target.angle,gap=old?mix(old.gap,target.gap,k):target.gap;
            const next=nearHeadOffset(head,hb,w,h,angle,gap);
            positionStore.set(r,{...next,at:now(g),goal:target});
            const box=boxAt(next);box.distanceToHead=headEdgeDistance(box,hb);
            if(fits(box))result.push(box);
            reserved.push(boxAt(target));
          }else if(old){
            const next=nearHeadOffset(head,hb,w,h,old.angle,old.gap);
            positionStore.set(r,{...next,at:now(g),goal:null});
          }
          continue;
        }
        const raw=[[head.x-w/2,top-h],[right,head.y-h*.85],[left,head.y-h*.85],
          [right,by-h/2],[left,by-h/2],[head.x-w/2,top-h*1.8]];
        // Covered bibs take priority. Search nearby positions first, then
        // expand a deterministic ring around the head if necessary.
        if(covered)for(let ring=1;ring<=5;ring++){
          const dx=ring*(w+8),dy=ring*(h+8);
          for(const sign of [-1,1]){
            raw.push([head.x-w/2+sign*dx,head.y-h/2],[head.x-w/2+sign*dx,head.y-h/2-dy],[head.x-w/2+sign*dx,head.y-h/2+dy]);
          }
          raw.push([head.x-w/2,head.y-h/2-dy],[head.x-w/2,head.y-h/2+dy]);
        }
        let chosen=null;
        for(const [x,y] of raw){
          const box={id:r.id,x:clamp(x,4,W-w-4),y:clamp(y,c.topClearance??142,H-h-6),w,h,font,n,head,alpha,bubbleGlyph,inkWidth,covered,occlusion,oldWidth,oldHeight,
            tapW:Math.max(w,oldWidth,(c.minTapCssPx??0)/sx),tapH:Math.max(h,oldHeight,(c.minTapCssPx??0)/sx)};
          if(obstructions.some(o=>overlap(box,o))||result.some(o=>overlap(box,o)))continue;
          chosen=box;break;
        }
        // Never cover another number just to force placement. Try again on
        // the next frame if even the expanded search cannot fit.
        if(chosen)result.push(chosen);
      }
      return result;
    }
    function entryBubbleCheck(g){
      const c=scene.bib.callout;if(!illustrated||!c?.entryGuard)return ()=>({safe:true,cost:0});
      const sx=Math.max(.1,stableSceneBounds().width/W),gap=(c.tapGapCssPx??0)/sx,buf=c.entryBufferPx??8;
      const frame=state(g).hitFrame,bubbles=[],obstacles=[];
      const overlap=(a,b,pad=0)=>a.x<b.x+b.w+pad&&a.x+a.w+pad>b.x&&a.y<b.y+b.h+pad&&a.y+a.h+pad>b.y;
      const faceBib=(q,head)=>{const [x,y,w,h]=q.bib;return [{x:x-w/2-3,y:y-h/2-3,w:w+6,h:h+6},calloutHeadBox(q,head)]};
      for(const r of g.runners){
        if(!visible(g,r))continue;
        const q=runnerPose(g,r),head=anchor(q,'head');obstacles.push(...faceBib(q,head));
        const last=frame?.callouts.find(b=>b.id===r.id),pos=state(g).bubblePositions.get(r),opacity=state(g).bubbles.get(r)?.alpha??0;
        if(last){
          // Offset is relative to the current head, not a stale screen position.
          const hb=calloutHeadBox(q,head),o=nearHeadOffset(head,hb,last.w,last.h,pos?.angle??last.angle??90,pos?.gap??c.headGap??4);
          bubbles.push({...last,x:head.x+o.dx-last.w/2,y:head.y+o.dy-last.h/2,lane:r.laneIndex,targetLane:r.targetLaneIndex});
          if(pos?.goal){const goal=nearHeadOffset(head,hb,last.w,last.h,pos.goal.angle,pos.goal.gap);if(Math.hypot(goal.dx-o.dx,goal.dy-o.dy)>3)bubbles.push({...last,x:head.x+goal.dx-last.w/2,y:head.y+goal.dy-last.h/2,lane:r.laneIndex,targetLane:r.targetLaneIndex});}
        }else if(pos?.goal&&opacity>=.2){
          // Reserve a temporarily occluded but still-live label too.
          const font=Math.min(c.maxFont,Math.max(c.minFont,c.minGlyphPx/sx+1)),n=String(r.number),{h:glyph,w:ink}=calloutInk(n,font,sx,c);
          const ow=Math.max(c.minWidth,ink+20),oh=Math.max(font*1.43,glyph+10),sz=calloutBox(ink,glyph,ow,oh,sx,c);
          const o=nearHeadOffset(head,calloutHeadBox(q,head),sz.w,sz.h,pos.goal.angle,pos.goal.gap);
          bubbles.push({x:head.x+o.dx-sz.w/2,y:head.y+o.dy-sz.h/2,...sz,tapW:Math.max(sz.w,ow,c.minTapCssPx/sx),tapH:Math.max(sz.h,oh,c.minTapCssPx/sx),lane:r.laneIndex,targetLane:r.targetLaneIndex});
        }
      }
      const f=lib[actors.runners[0].illustrated.actions.run].frames[0],n='8'.repeat(String(g.config.runnerMax).length),font=Math.min(c.maxFont,Math.max(c.minFont,c.minGlyphPx/sx+1)),{h:glyph,w:ink}=calloutInk(n,font,sx,c);
      const ow=Math.max(c.minWidth,ink+20),oh=Math.max(font*1.43,glyph+10),sz=calloutBox(ink,glyph,ow,oh,sx,c),tapW=Math.max(sz.w,ow,c.minTapCssPx/sx),tapH=Math.max(sz.h,oh,c.minTapCssPx/sx);
      const sb=scene.staff.bubble;obstacles.push({x:sb.xRange[0]-6,y:sb.yRange[0]-6,w:sb.xRange[1]-sb.xRange[0]+sb.size[0]+12,h:sb.yRange[1]-sb.yRange[0]+sb.size[1]+12});
      for(const s of scene.slots)obstacles.push({x:s.rect[0],y:s.rect[1],w:s.rect[2],h:s.rect[3]});
      return candidate=>{
        const h=bodyHeight(candidate.y)*p.lookRange[1],sc=h/f.sourceSize[1],q={frame:f,x:candidate.x-f.pivot[0]*sc,y:candidate.y-f.pivot[1]*sc,w:f.sourceSize[0]*sc,h,s:sc};q.bib=[q.x+f.anchors.bib[0]*sc,q.y+f.anchors.bib[1]*sc,f.anchors.bib[2]*sc,f.anchors.bib[3]*sc];
        const head=anchor(q,'head'),own=faceBib(q,head),body={x:candidate.x-h*p.trafficBox[0],y:candidate.y-h*p.trafficBox[1],w:h*p.trafficBox[0]*2,h:h*(p.trafficBox[1]+p.trafficBox[2])};
        if(bubbles.some(b=>overlap(body,b,buf)))return {safe:false,cost:Infinity};
        const hb=calloutHeadBox(q,head),offsets=nearHeadCandidates(head,hb,sz.w,sz.h,c);
        const target=offsets.find(o=>{const b={x:head.x+o.dx-sz.w/2,y:head.y+o.dy-sz.h/2,...sz,tapW,tapH};return b.x>=3&&b.x+b.w<=W-3&&b.y>=c.topClearance&&b.y+b.h<=H-3&&headEdgeDistance(b,hb)<=(c.maxHeadGap??8)+1e-6&&![...own,...obstacles].some(a=>overlap(b,a,2))&&!bubbles.some(a=>I.touchClearance(b,a)<gap+buf);});
        if(!target)return {safe:false,cost:Infinity};
        // Prefer lanes that have no nearby active speech bubbles, even when
        // multiple candidates fit. More space is better than a later shift.
        const cost=bubbles.reduce((v,b)=>v+((b.lane===candidate.lane||b.targetLane===candidate.lane)?1:0)*Math.max(0,1-Math.abs(b.y+b.h/2-head.y)/140)*2,0);
        return {safe:true,cost};
      };
    }
    function drawCallout(b){
      const {x,y,w,h,font,n,head}=b;
      const c=scene.bib.callout;
      ctx.save();ctx.globalAlpha*=b.alpha??1;
      const ink=c.ink||scene.uiText.ink,base=c.background||'#fffefa';
      ctx.beginPath();
      if(c.marginScale&&b.bubbleGlyph){
        // Point from the nearest bubble edge toward the owning runner, not
        // straight down when the compact bubble sits beside the head.
        const cx=x+w/2,cy=y+h/2,dx=head.x-cx,dy=head.y-cy,vertical=Math.abs(dy)/Math.max(1,h)>Math.abs(dx)/Math.max(1,w);
        const half=Math.min(4,w*.16,h*.2),tip=b.distanceToHead==null?7:Math.min(7,Math.max(3,b.distanceToHead+.75));
        if(vertical){
          const sign=dy>=0?1:-1,edge=cy+sign*h/2,tx=clamp(head.x,x+half+1,x+w-half-1);
          ctx.moveTo(tx-half,edge-sign);ctx.lineTo(tx+clamp(dx,-tip,tip),edge+sign*tip);ctx.lineTo(tx+half,edge-sign);
        }else{
          const sign=dx>=0?1:-1,edge=cx+sign*w/2,ty=clamp(head.y,y+half+1,y+h-half-1);
          ctx.moveTo(edge-sign,ty-half);ctx.lineTo(edge+sign*tip,ty+clamp(dy,-tip,tip));ctx.lineTo(edge-sign,ty+half);
        }
      }else{
        const tx=clamp(head.x,x+10,x+w-10);
        ctx.moveTo(tx-6,y+h-2);ctx.lineTo(clamp(head.x,x-8,x+w+8),y+h+10);ctx.lineTo(tx+7,y+h-2);
      }
      ctx.closePath();ctx.fillStyle=base;ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();
      rect(x,y,w,h,h*.44,base,ink);
      if(b.bubbleGlyph)drawNumberInk(ctx,n,x+w/2,y+h*.5,0,b.inkWidth,b.bubbleGlyph,ink);
      else fitLabel(n,x+w/2,y+h*.5,font,w-12,ink,10);ctx.restore();
    }
    function pickDisplayed(frame,x,y){
      if(!frame)return null;
      const contains=(b,w,h)=>Math.abs(x-b.x-b.w/2)<=w/2&&Math.abs(y-b.y-b.h/2)<=h/2;
      // No second layout pass at tap time. These are the exact displayed
      // labels and their separated touch regions from the completed draw.
      const direct=frame.callouts.find(b=>contains(b,b.w,b.h));
      if(direct)return direct.id;
      const expanded=frame.callouts.find(b=>contains(b,b.tapW,b.tapH));
      if(expanded)return expanded.id;
      // Actual silhouette in front wins over a rear rectangular margin.
      const front=frame.runners.find(({pose})=>I.silhouetteContains(pose,x,y));
      if(front)return front.id;
      const pad=traffic.hitPadding;
      const nearby=frame.runners.filter(({pose,left,top,width,height})=>x>=left-pad&&x<=left+width+pad&&y>=top-pad&&y<=top+height+pad);
      nearby.sort((a,b)=>Math.hypot(x-a.pose.bib[0],y-a.pose.bib[1])-Math.hypot(x-b.pose.bib[0],y-b.pose.bib[1])||b.depth-a.depth);
      return nearby[0]?.id??null;
    }
    function displayedTargets(g,runnerPoses,callouts){
      const runners=runnerPoses.filter(({r})=>g.runners.includes(r)&&visible(g,r)).map(({r,pose})=>{
        const sprite=pack.sprites[pose.frame.image];
        const [left,top,width,height]=sprite?[pose.x+sprite.trimOffset[0]*pose.s,pose.y+sprite.trimOffset[1]*pose.s,sprite.rect[2]*pose.s,sprite.rect[3]*pose.s]:[pose.x,pose.y,pose.w,pose.h];
        return {id:r.id,depth:r.y,pose,left,top,width,height};
      }).sort((a,b)=>b.depth-a.depth||b.id-a.id);
      return {callouts:callouts.filter(b=>(b.alpha??1)>=.2).map(b=>({...b})),runners};
    }
    function targetPoint(frame,id){
      const b=frame.callouts.find(b=>b.id===id);
      const shake=frame.shake||{x:0,y:0};
      const within=(x,y)=>x+shake.x>=1&&x+shake.x<W-1&&y+shake.y>=1&&y+shake.y<H-1;
      if(b){const x=clamp(b.x+b.w/2,1-shake.x,W-2-shake.x),y=clamp(b.y+b.h/2,1-shake.y,H-2-shake.y);
        if(within(x,y)&&pickDisplayed(frame,x,y)===id)return [x,y];}
      const r=frame.runners.find(r=>r.id===id);if(!r)return null;
      const {pose,left,top,width,height}=r;
      const head=anchor(pose,'head'),points=[pose.bib.slice(0,2),[head.x,head.y]];
      // Probe real opaque body regions, never count a transparent margin
      // as a playable target. Check front-to-back using the actual picker.
      for(let j=1;j<=6;j++)for(let i=1;i<=4;i++)points.push([left+width*i/5,top+height*j/7]);
      return points.find(([x,y])=>within(x,y)&&I.silhouetteContains(pose,x,y)&&pickDisplayed(frame,x,y)===id)||null;
    }
    function pickRunner(g,x,y){
      if(scene.bib.callout?.tapGapCssPx&&illustrated){
        const frame=state(g).hitFrame,shake=frame?.shake||{x:0,y:0};
        const id=pickDisplayed(frame,x-shake.x,y-shake.y);
        // If a tapped runner has just retired, ignore it rather than
        // redirecting the throw to someone who replaced their pixels.
        return g.runners.some(r=>r.id===id&&visible(g,r))?id:null;
      }
      const pad=traffic.hitPadding,candidates=[];
      let expanded=[];
      if(scene.bib.callout){
        const poses=[...g.runners,...g.departing].map(r=>({r,pose:runnerPose(g,r)}));
        const bubbles=calloutLayout(g,poses).filter(b=>(b.alpha??1)>=.2);
        const b=bubbles.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
        if(b)return b.id;
        expanded=bubbles.filter(b=>Math.abs(x-b.x-b.w/2)<=b.tapW/2&&Math.abs(y-b.y-b.h/2)<=b.tapH/2);
      }
      for(const r of g.runners){
        if(!visible(g,r))continue;
        const b=runnerPose(g,r),[bx,by]=b.bib,{w:bw,h:bh}=bibSize(r,b);
        const sprite=b.illustrated?pack.sprites[b.frame.image]:null;
        const [left,top,width,height]=sprite?[b.x+sprite.trimOffset[0]*b.s,b.y+sprite.trimOffset[1]*b.s,sprite.rect[2]*b.s,sprite.rect[3]*b.s]:[b.x,b.y,b.w,b.h];
        const body=x>=left-pad&&x<=left+width+pad&&y>=top-pad&&y<=Math.min(H,top+height)+pad;
        const bib=x>=bx-bw/2-pad&&x<=bx+bw/2+pad&&y>=by-bh/2-pad&&y<=by+bh/2+pad;
        if(body||bib)candidates.push({id:r.id,d:Math.hypot(x-bx,y-by),depth:r.y});
      }
      // Actual visible bubble/body takes precedence over invisible touch
      // padding. If only padding was tapped, use the nearest bubble.
      candidates.sort((a,b)=>a.d-b.d||b.depth-a.depth);
      expanded.sort((a,b)=>Math.hypot(x-a.x-a.w/2,y-a.y-a.h/2)-Math.hypot(x-b.x-b.w/2,y-b.y-b.h/2));
      return candidates[0]?.id??expanded[0]?.id??null;
    }
    function pickSlot(x,y,g){
      // The entire canvas, including reserve slots, is translated in V4.
      if(domCamera&&g){const shake=state(g).hitFrame?.shake||{x:0,y:0};x-=shake.x;y-=shake.y;}
      const i=scene.slots.findIndex(({rect:[l,t,w,h]})=>x>=l&&x<=l+w&&y>=t&&y<=t+h);
      return i<0?null:i;
    }
    function supply(item,x,y,dim,rotation=0,placement='hand',numbered=false){
      if(!item)return;
      const key=manifest.supplies[item.type]?.[placement];
      if(!key)throw Error('No declared physical item: '+item.type+'/'+placement);
      const [sw,sh]=pack.sprites[key].sourceSize,w=dim*sw/Math.max(sw,sh),h=dim*sh/Math.max(sw,sh);
      ctx.save();ctx.translate(x,y);ctx.rotate(rotation);drawAsset(ctx,key,-w/2,-h/2,w,h);
      if(numbered){fitLabel(String(item.number),0,0,Math.min(h*.36,w*.7),Math.max(3,w*.85),'#10284a',3)}ctx.restore();
    }
    // Render shirt-local digits through the authored print mask.
    const printed=new Map(),glyphMetrics=new Map(),printMeasure=document.createElement('canvas').getContext('2d');
    const inkFont='900 100px "Arial Black", Arial, sans-serif',inkStroke=3.2;
    const inkBoxWidth=n=>[29,42,46,50][Math.min(3,n.length-1)]||50;
    function inkMetrics(n){
      if(glyphMetrics.has(n))return glyphMetrics.get(n);
      printMeasure.font=inkFont;printMeasure.textAlign='left';printMeasure.textBaseline='alphabetic';
      const m=printMeasure.measureText(n),q={mw:Math.max(1,m.actualBoundingBoxLeft+m.actualBoundingBoxRight+inkStroke),mh:Math.max(1,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent+inkStroke),
        x:(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,y:(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2};
      if(glyphMetrics.size>=256)glyphMetrics.delete(glyphMetrics.keys().next().value);glyphMetrics.set(n,q);return q;
    }
    function calloutInk(n,font,sx,c){
      const m=inkMetrics(n),height=Math.max(c.minGlyphPx/sx,font*inkMetrics(c.equalGlyphWidth?'8':n).mh/100);
      // Shirt numbers retain the authored narrow mask; speech bubbles instead
      // preserve the natural typeface proportions for every number of digits.
      return {h:height,w:c.equalGlyphWidth?height*m.mw/m.mh:height*inkBoxWidth(n)/38};
    }
    function calloutBox(inkWidth,inkHeight,oldWidth,oldHeight,sx,c){
      const compact=I.compactCallout(inkWidth,inkHeight,oldWidth,oldHeight,c.marginScale);
      // Margins are measured in displayed CSS pixels, not shrinking
      // source-art pixels. Include the two-pixel outline in this allowance.
      return {w:Math.max(compact.w,inkWidth+2*(c.minPaddingXCss??0)/sx+2),h:Math.max(compact.h,inkHeight+2*(c.minPaddingYCss??0)/sx+2)};
    }
    function calloutTypography(n){
      const c=scene.bib.callout,sx=impactCssScale(),font=Math.min(c.maxFont,Math.max(c.minFont,c.minGlyphPx/sx+1));
      const ink=calloutInk(String(n),font,sx,c),m=inkMetrics(String(n)),box=calloutBox(ink.w,ink.h,Math.max(c.minWidth,ink.w+20),Math.max(font*1.43,ink.h+10),sx,c);
      return {number:String(n),glyphCss:ink.h*sx,inkWidthCss:ink.w*sx,scaleX:ink.w/m.mw,scaleY:ink.h/m.mh,padXCss:(box.w-ink.w-2)*sx/2,padYCss:(box.h-ink.h-2)*sx/2};
    }
    function drawNumberInk(g,n,x,y,angle,w,h,color){
      const m=inkMetrics(n);g.save();g.translate(x,y);g.rotate(angle*Math.PI/180);g.scale(w/m.mw,h/m.mh);
      g.font=inkFont;g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle=color;g.strokeStyle=color;g.lineJoin='round';g.lineWidth=inkStroke;
      g.strokeText(n,m.x,m.y);g.fillText(n,m.x,m.y);g.restore();
    }
    function printLayer(f,number){
      const n=String(number),sprite=pack.sprites[f.printMask];
      const key=[sprite.page,...sprite.rect,...sprite.trimOffset,...f.sourceSize,...f.shirtPrint,...(f.printScale||[1,1]),n].join(':');
      if(printed.has(key)){const value=printed.get(key);printed.delete(key);printed.set(key,value);return value}
      const [w,h]=f.sourceSize,[bx,by,angle]=f.shirtPrint,[px,py]=f.printScale||[1,1],ww=inkBoxWidth(n)*px,hh=38*py;
      const rad=angle*Math.PI/180,rx=(Math.abs(Math.cos(rad))*ww+Math.abs(Math.sin(rad))*hh)/2+3,ry=(Math.abs(Math.sin(rad))*ww+Math.abs(Math.cos(rad))*hh)/2+3;
      const left=Math.floor(bx-rx),top=Math.floor(by-ry),width=Math.ceil(bx+rx)-left,height=Math.ceil(by+ry)-top;
      const c=document.createElement('canvas');c.width=width;c.height=height;const g=c.getContext('2d');
      drawNumberInk(g,n,bx-left,by-top,angle,ww,hh,'#071325');g.globalCompositeOperation='destination-in';
      drawAsset(g,f.printMask,-left,-top,w,h,false);g.globalCompositeOperation='source-over';
      const value={canvas:c,left,top,width,height},limit=scene.performance?.printCache??64;
      if(printed.size>=limit)printed.delete(printed.keys().next().value);printed.set(key,value);return value;
    }
    function drawFullCel(c,pose,number,showBib=true){
      drawAsset(c,pose.frame.image,pose.x,pose.y,pose.w,pose.h);
      if(showBib){const q=printLayer(pose.frame,number);c.drawImage(q.canvas,pose.x+q.left*pose.s,pose.y+q.top*pose.s,q.width*pose.s,q.height*pose.s)}
    }
    function runnerSupplySize(r,nominal){
      const c=scene.perspective.projectile;if(!c)return nominal;
      // Calibrate the old mode-specific size at middle depth. Use the same
      // body perspective as the actual runner, including their small size
      // variation, so flight, contact, held and rebound sizes match.
      const factor=clamp(runnerScale(r,r.y)*p.scaleUnit/bodyHeight(c.referenceY),c.minScale,c.maxScale);
      return nominal*factor;
    }
    function itemDimensions(item,dim){
      const key=manifest.supplies[item.type]?.flight,s=pack.sprites[key];if(!s)throw Error('Missing illustrated supply '+item.type);
      const [w,h]=s.sourceSize,scale=dim/Math.max(w,h);return {key,w:w*scale,h:h*scale};
    }
    function illustratedContact(g,r,correct,m,item,dim){
      const player=illustratedPlayer(g,r),q=player.contact(correct,m,staticAthleteFixture(g)),pose=illustratedPose(g,r,q);
      const point=anchor(pose,correct?'hand':'forehead'),w=itemDimensions(item,dim).w;
      return {point,center:{x:point.x-(correct?0:w/2),y:point.y},scale:pose.s};
    }
    function shadowSource(f,cel){
      const [w,h]=f.sourceSize;
      // Layered reaction cels can extend outside the canonical running frame.
      // Preserve the same visible bounds as drawRunner(), including raised arms.
      const split=cel&&!cel.image,ux=split?cel.offset[0]:0,uy=split?cel.offset[1]-cel.upperTop:0,
        uh=split?h+cel.upperTop:h,ox=Math.min(0,ux),oy=Math.min(0,uy),
        width=Math.max(w,ux+w)-ox,height=Math.max(h,uy+uh)-oy;
      // Palette variants retain identical source alpha by compiler contract.
      const key=illustrated&&f.printMask?manifest.sourceFiles[f.image].sha256:f.image;
      return {key,width,height,originX:ox,originY:oy,paint:g=>{
        if(cel?.image)g.drawImage(cel.image,0,0,w,h);
        else if(split){g.drawImage(cel.lower,-ox,-oy,w,h);g.drawImage(cel.upper,ux-ox,uy-oy,w,uh)}
        else drawAsset(g,f.image,0,0,w,h,false);
      }};
    }
    function shadowGround(f,cel){
      // Registered ground is invariant across gait/reaction frames. Atlas
      // fallback uses the same bib-to-ground calibration as roadAt().
      return cel?.ground??f.groundY??(f.pivot[1]+p.bibToFoot*f.sourceSize[1]);
    }
    function shadowSample(pose,groundX,lift=0){
      const f=pose.frame,groundY=shadowGround(f,pose.pilot);
      return {s:pose.s,registrationX:f.pivot[0],groundY,lift,foot:[groundX,pose.y+groundY*pose.s+lift]};
    }
    function drawRunnerShadow(g,r,pose,profile){
      const a=shadowSample(pose,g.runnerX(r),pose.illustrated?pose.lift:pose.pilot?0:Math.max(0,-runnerVisualOffset(r)));
      const projected=shadows.draw(ctx,profile,a,shadowSource(pose.frame,pose.pilot));
      if(tracing&&projected)tracing.shadows.push({id:r.id,frame:pose.frame.image,foot:projected.foot,dx:projected.dx,dy:projected.dy,matrix:projected.matrix,air:projected.air});
      return projected;
    }
    function drawRunner(g,r,pose){
      if(pose.illustrated){drawFullCel(ctx,pose,r.number);if(pose.payload?.item){const point=anchor(pose,'hand');ctx.save();ctx.globalAlpha=pose.payload.alpha;supply(pose.payload.item,point.x,point.y,pose.payload.dim??47*pose.s,0,'flight',true);ctx.restore()}return;}
      if(pose.pilot){const a=pose.pilot;
        if(a.image)ctx.drawImage(a.image,pose.x,pose.y,pose.w,pose.h);else{ctx.drawImage(a.lower,pose.x,pose.y,pose.w,pose.h);ctx.drawImage(a.upper,pose.x+a.offset[0]*pose.s,pose.y+(a.offset[1]-a.upperTop)*pose.s,pose.w,pose.h+a.upperTop*pose.s)}
        if(a.held){const point=anchor(pose,'hand');supply(a.held,point.x,point.y,Math.max(16,pose.h*.125),-.18,'flight')}
        if(tracing)tracing.assets.push({key:pose.frame.image,rect:[pose.x,pose.y,pose.w,pose.h],page:'pilot/generated',source:manifest.runnerAnimationModule});return;
      }
      if(pose.attachItem&&pose.payload?.item){
        const a=anchor(pose,pose.attachItem);
        supply(pose.payload.item,a.x,a.y,Math.max(25,pose.h*.17),0,'flight');
      }
      drawAsset(ctx,pose.frame.image,pose.x,pose.y,pose.w,pose.h);
    }
    function drawSlots(g){
      for(const [i,b] of scene.slots.entries()){
        const [x,y,w,h]=b.rect,item=g.supplies.queue[i];
        drawAsset(ctx,manifest.ui.slot,x,y,w,h);
        if(item){
          const [ix,iy,size]=b.icon,[nx,ny,nw]=b.number;
          supply(item,x+w*ix,y+h*iy,h*size,0,'slot');
          fitLabel(String(item.number),x+w*nx,y+h*ny,b.fontSize,w*nw,scene.uiText.ink,21);
        }else fitLabel('↻',x+w*b.number[0],y+h*b.number[1],28,w*b.number[2],scene.uiText.ink);
      }
    }
    function staffContact(g){
      const v=state(g).view.staff,a=scene.staff.ground,b=scene.staff.table,t=clamp(v.elevation,0,1),o=v.offset||[0,0];
      return {x:mix(a[0],b[0],t)+o[0],y:mix(a[1],b[1],t)+o[1]};
    }
    function staffPoseFrom(g,selected){
      const f=selected.frame,contact=staffContact(g),[sw,sh]=f.sourceSize,base=scene.staff.height/sh,[px,py]=f.pivot;
      const [z,dx,dy]=f.renderTransform||[1,0,0],s=base*z;
      const pose={frame:f,clip:selected.id,action:selected.action,animationMode:selected.mode,index:selected.index??0,
        x:contact.x+(dx-px)*base,y:contact.y+(dy-py)*base,w:sw*s,h:sh*s,s,contact};
      pose.hand=anchor(pose,'hand');return pose;
    }
    function throwVisual(g,t){
      const s=state(g);
      let v=s.throws.get(t);
      if(!v){
        const chosen=s.staff.select(s.view.staff.costume,'throw','throw/'+t.runnerId+'/'+now(g),motion());
        const length=A.duration(chosen.clip),scale=throwTiming.recovery*1000/length,marker=A.markerTime(chosen.clip,'release');
        const chargeMs=t.windupMs||0,chargeAt=chosen.clip.frames.slice(0,2).reduce((sum,f)=>sum+f.durationMs,0)*scale;
        const releaseAt=(marker*scale+chargeMs)/1000,logicalMode=mode(g),path=scene.projectile[logicalMode];
        // Retime only the post-release section of the supplier clip. All
        // authored hand poses and release markers retain their registration.
        if(impactConfig?.version>=4&&path.flightMs){
          t.hitAt=releaseAt+path.flightMs/1000;
          t.recoveryAt=t.hitAt+(path.recoveryMs??70)/1000;
        }
        const postScale=(t.recoveryAt-releaseAt)*1000/(length-marker);
        if(releaseAt>=(t.hitAt??throwTiming.hit)||!(postScale>0))throw Error('Invalid throw timeline');
        const target=g.runners.find(r=>r.id===t.runnerId),correct=target?root.GameMath.matches(t.supply.number,target.number):false;
        const outcome=correct&&root.GameMath.resolveHit(g.combo,g.fever,target.successes,true,g.debugRules);
        const receiveMode=impactConfig?.version>=3&&correct?(outcome.inferno?'inferno':outcome.fever?'fever':'normal'):logicalMode;
        v={...chosen,scale,marker,postScale,releaseAt,chargeMs,chargeAt,origin:null,released:false,logicalMode,receiveMode,correct,initialLift:0};
        s.throws.set(t,v);
      }
      return v;
    }
    function staffPose(g){
      const s=state(g),m=s.view.staff.costume;
      if(g.throwing){
        const v=throwVisual(g,g.throwing),real=g.throwing.elapsed*1000;
        // Reuse the authored I03 backswing cel as a deliberate charge hold.
        // Keep the original hand registration and release marker unchanged.
        const held=clamp(real-v.chargeAt,0,v.chargeMs),elapsed=real>=v.releaseAt*1000?v.marker+(real-v.releaseAt*1000)/v.postScale:(real-held)/v.scale;
        const pose=staffPoseFrom(g,{...v,...A.sample(v.clip,elapsed,false)});
        pose.charge=v.chargeMs&&real>=v.chargeAt&&real<v.chargeAt+v.chargeMs?clamp((real-v.chargeAt)/v.chargeMs,0,1):null;
        return pose;
      }
      const selected=s.staff.active?s.staff.pose(m,now(g),{motion:motion()}):
        s.transition?.pose('staff')||s.staff.pose(m,now(g),{motion:motion(),freeze:g.qaFixture||reducedMotion()});
      return staffPoseFrom(g,selected);
    }
    function drawCharge(g,staff){
      if(staff.charge==null||impactReduced()||g.pilotHideFeedback)return;
      const q=staff.charge,x=staff.hand.x,y=staff.hand.y,r=18+39*q;
      ctx.save();ctx.globalCompositeOperation='lighter';
      const glow=ctx.createRadialGradient(x,y,1,x,y,r*1.7);glow.addColorStop(0,'rgba(255,249,192,.9)');glow.addColorStop(.27,'rgba(255,147,47,.65)');glow.addColorStop(1,'rgba(255,56,30,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-r*1.7,y-r*1.7,r*3.4,r*3.4);
      ctx.lineCap='round';ctx.lineWidth=2.2;ctx.strokeStyle='#ffd784';ctx.globalAlpha=.65+.25*q;
      for(let i=0;i<12;i++){const a=i*TAU/12+q*2.7,d=(1-q)*28+12;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*(r+d),y+Math.sin(a)*(r+d));ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);ctx.stroke()}
      ctx.restore();
    }
    function handPoint(g){return g?staffPose(g).hand:{x:scene.staff.ground[0],y:scene.staff.ground[1]}}
    function staffBusy(g){
      if(!supplierR15||!g)return false;const s=state(g);return Boolean(s.transition&&!s.transition.done||s.desired!==s.settled);
    }
    function holding(g){
      return g.supplies.held&&(!g.throwing||g.throwing.hit||g.throwing.elapsed<throwVisual(g,g.throwing).releaseAt);
    }
    function staffItemDimension(modeName){
      return scene.staff.heldItemSizeByMode?.[modeName]??scene.staff.itemSize;
    }
    function staffItemPose(pose,item,modeName){
      const dim=staffItemDimension(modeName),key=manifest.supplies[item.type]?.hand;
      const [sw,sh]=pack.sprites[key].sourceSize,w=dim*sw/Math.max(sw,sh),h=dim*sh/Math.max(sw,sh);
      const padding=scene.staff.heldItemEdgePadding??0;
      // Only move the prop as much as necessary. Do not shift or scale the character,
      // nor change its authored anchor. Keep the entire item inside the logical canvas.
      const x=clamp(pose.hand.x,w/2+padding,W-w/2-padding),y=clamp(pose.hand.y,h/2+padding,H-h/2-padding);
      return {x,y,dim,w,h,anchor:{...pose.hand},edgeAdjusted:Math.abs(x-pose.hand.x)>.01||Math.abs(y-pose.hand.y)>.01};
    }
    function drawStaff(g,pose){
      if(!supplierR15){if(holding(g))supply(g.supplies.held,pose.hand.x,pose.hand.y,scene.staff.itemSize,0,'hand');drawAsset(ctx,pose.frame.image,pose.x,pose.y,pose.w,pose.h);return;}
      drawAsset(ctx,pose.frame.image,pose.x,pose.y,pose.w,pose.h);
      if(holding(g)&&(!staffBusy(g)||g.throwing)){
        const itemPose=staffItemPose(pose,g.supplies.held,state(g).view.staff.costume);
        supply(g.supplies.held,itemPose.x,itemPose.y,itemPose.dim,0,'hand');
        if(tracing)tracing.heldSupply={...itemPose,item:{...g.supplies.held}};
        if(pose.frame.handMask)drawAsset(ctx,pose.frame.handMask,pose.x,pose.y,pose.w,pose.h);
      }
    }
    function drawNumberBubble(g,pose){
      if(!holding(g))return;
      // During physical wardrobe / climbing gestures keep the number readable,
      // but don't attach a gameplay item to an occupied hand.
      const hand=staffBusy(g)&&!g.throwing?{x:210,y:380}:pose.hand,b=scene.staff.bubble,[w,h]=b.size;
      const x=clamp(hand.x+b.offset[0]-w/2,...b.xRange),y=clamp(hand.y+b.offset[1],...b.yRange);
      drawAsset(ctx,manifest.ui.bubble,x,y,w,h);
      fitLabel(String(g.supplies.held.number),x+w*b.text[0],y+h*b.text[1],b.fontSize,w*.65,scene.uiText.ink,25);
      if(supplierR15&&g.supplierQueued){ctx.save();ctx.fillStyle='#d8b64e';ctx.beginPath();ctx.arc(x+w*.82,y+h*.21,5,0,TAU);ctx.fill();ctx.restore()}
    }
    function crowdPose(g,c){
      return state(g).crowds.get(c.id).pose(mode(g),now(g),{motion:motion(),freeze:g.qaFixture||reducedMotion(),phase:A.hash(c.id)%500,rate:c.rateByMode?.[mode(g)]??1});
    }
    function drawCrowd(g,c,pose){
      const road=scene.camera,side=c.side;
      ctx.save();
      if(side==='left'||side==='right'){
        ctx.beginPath();ctx.moveTo(side==='left'?0:W,road.yControlPoints[0]);
        for(let i=0;i<road.yControlPoints.length;i++){
          const x=side==='left'?Math.max(0,road.leftX[i]-scene.crowd.clipMargin.left):Math.min(W,road.rightX[i]+scene.crowd.clipMargin.right);
          ctx.lineTo(x,road.yControlPoints[i]);
        }
        ctx.lineTo(side==='left'?0:W,H);ctx.closePath();ctx.clip();
      }
      const [x,y,w,h]=c.rect;
      ctx.translate(x,y);ctx.transform(1,c.skew||0,0,1,0,0);drawAsset(ctx,pose.frame.image,0,0,w,h);ctx.restore();
    }
    function modeRef(mapping,m){
      const value=mapping?.[m];
      return value&&typeof value==='object'?value[motion()]:value;
    }
    function nodePose(g,node,staff){
      const s=state(g),v=s.view[node.id],m=v.skinMode||mode(g);
      if(!v.visible||v.opacity<=0||v.reveal<=0)return null;
      let image=modeRef(node.images,m);
      let selected=s.transition?.pose(node.id);
      if(!selected&&node.clips){
        const id=modeRef(node.clips,m);
        if(id)selected={id,clip:lib[id],...A.sample(lib[id],g.qaFixture||reducedMotion()?0:now(g)+(node.phaseMs??0))};
      }
      if(selected)image=selected.frame.image;
      if(!image)throw Error('Missing object artwork: '+node.id+'/'+m);
      let [x,y]=v.position;
      if(v.attach){
        let a;
        if(v.attach.target==='staff')a=anchor(staff,v.attach.anchor);
        else{const o=s.view[v.attach.target];a={x:o.position[0],y:o.position[1]}}
        x=a.x+(v.attach.offset?.[0]||0);y=a.y+(v.attach.offset?.[1]||0);
      }
      const w=node.rect[2]*v.scale,h=node.rect[3]*v.scale;
      const z=v.attach||supplierR15&&node.role==='decorative'&&!v.atHome?node.attachedZ??order.staffTable+.5:node.z;
      return {key:image,x,y,w,h,z,state:v,clip:selected?.id,index:selected?.index};
    }
    function drawNode(node,pose){
      const v=pose.state;
      ctx.save();ctx.globalAlpha=v.opacity;ctx.translate(pose.x,pose.y);ctx.rotate(v.rotation*Math.PI/180);
      if(node.revealRect&&v.reveal<1){
        const [x,y,w,h]=node.revealRect;
        const k=v.scale;ctx.beginPath();ctx.rect((x-node.rect[0]-node.rect[2]/2)*k,(y-node.rect[1]-node.rect[3]/2)*k,w*k,h*k*v.reveal);ctx.clip();
      }
      drawAsset(ctx,pose.key,-pose.w/2,-pose.h/2,pose.w,pose.h);ctx.restore();
      if(tracing)tracing.nodes.push({id:node.id,key:pose.key,position:[pose.x,pose.y],clip:pose.clip,index:pose.index,rotation:v.rotation,reveal:v.reveal});
    }
    function releaseFrame(v){
      const t=A.markerTime(v.clip,'release');
      // R15 Normal/Fever launch from the last held cel; Inferno from the
      // open-hand release cel. These are the accepted QA launch conventions.
      return A.sample(v.clip,supplierR15&&v.mode!=='inferno'?Math.max(0,t-.001):t,false);
    }
    function projectile(g){
      const t=g.throwing;
      if(!t||t.hit)return null;
      const v=throwVisual(g,t);
      if(t.elapsed<v.releaseAt)return null;
      const r=g.runners.find(a=>a.id===t.runnerId);if(!r)return null;
      const f=releaseFrame(v).frame;
      const launchPose=staffPoseFrom(g,{...v,frame:f});
      const launchItem=supplierR15?staffItemPose(launchPose,t.supply,v.mode):null;
      const start=v.origin||(launchItem?{x:launchItem.x,y:launchItem.y}:launchPose.hand);
      const hitAt=t.hitAt??throwTiming.hit,q=clamp((t.elapsed-v.releaseAt)/(hitAt-v.releaseAt),0,1);
      const path=scene.projectile[v.logicalMode],full=illustratedPlayer(g,r),pilot=pilotPlayer(g,r);
      const endSize=full&&scene.perspective.projectile?runnerSupplySize(r,path.size):path.size,startSize=supplierR15?staffItemDimension(v.mode):full&&scene.perspective.projectile?scene.staff.itemSize:path.size;
      const end=full?illustratedContact(g,r,v.correct,v.receiveMode,t.supply,endSize).center:pilot?anchor(runnerPose(g,r),v.correct?'hand':'forehead'):anchor(runnerPose(g,r,'receive_supply',v.logicalMode),'hand');
      const dramatic=impactConfig?.version>=3&&v.logicalMode==='inferno';
      // Keep the high parabola on the visible canvas even for distant catches.
      const arc=dramatic?Math.min(path.arc,(Math.sqrt(Math.max(0,start.y-24))+Math.sqrt(Math.max(0,end.y-24)))**2/4):path.arc;
      return {x:mix(start.x,end.x,q),y:mix(start.y,end.y,q)-(dramatic?4*q*(1-q):Math.sin(Math.PI*q))*arc,arc,releaseAt:v.releaseAt,hitAt,receiveMode:v.receiveMode,
        size:full?I.projectileSize(startSize,endSize,q):path.size,startSize,endSize,progress:q,rotation:full?-(1-q)*TAU*path.turns:q*TAU*path.turns,item:t.supply};
    }
    function effectAnchor(g,e,staff,projectilePose){
      const a=e.spec.anchor;
      let point;
      if(a.type==='screen')point={x:a.position[0],y:a.position[1]};
      else if(a.type==='projectile')point=projectilePose;
      else if(a.type.startsWith('staff.'))point=anchor(staff,a.type.split('.')[1]);
      else if(a.type.startsWith('runner.')){
        const r=g.runners.find(r=>r.id===e.event.runnerId)||g.departing.find(r=>r.id===e.event.runnerId);
        if(r)point=anchor(runnerPose(g,r),illustrated&&e.event.type==='miss'&&a.type==='runner.head'?'forehead':a.type.split('.')[1]);
      }else if(a.type==='hud.binding'||a.type==='hud.score')point=ports.hudAnchor?.(a.binding||'score.current');
      else if(a.type==='object'){
        const o=state(g).view[a.target];if(o)point={x:o.position[0],y:o.position[1]};
      }
      if(!point)return e.lastPoint;
      const out={x:point.x+(a.offset?.[0]||0),y:point.y+(a.offset?.[1]||0)};
      if(e.spec.follow===false&&e.lastPoint)return e.lastPoint;
      e.lastPoint=out;return out;
    }
    function enqueueEffects(g,event){
      const s=state(g);
      for(const spec of manifest.fx.bindings){
        // The new engine owns successful impact and entry bursts. Keep the
        // existing swap, projectile, score, miss and exit choreography.
        if(s.vfx&&(spec.id==='receive'||spec.id==='mode_enter'))continue;
        if(!A.matches(spec,event,s.view.staff.costume))continue;
        const m=A.eventMode(spec,event,s.view.staff.costume),id=modeRef(spec.clips,m),clip=lib[id];
        if(!clip)throw Error('Missing effect clip '+id);
        const length=spec.durationMs??A.duration(clip)/(spec.speed||1);
        const effect={spec,id,clip,mode:m,event,start:now(g),length,lastPoint:null};
        // Resolve a stationary impact at the instant of the event, before a
        // fast runner can leave the active roster. A moving effect continues
        // to follow its declared anchor while the target exists.
        if(spec.follow===false&&spec.anchor.type.startsWith('runner.'))effectAnchor(g,effect,null,null);
        s.effects.push(effect);
      }
    }
    function drawEffect(g,e,staff,projectilePose){
      const elapsed=now(g)-e.start;
      if(elapsed<0||elapsed>=e.length)return;
      if(e.spec.anchor.type==='projectile'&&!projectilePose)return;
      const point=effectAnchor(g,e,staff,projectilePose);if(!point)return;
      const pose=A.sample(e.clip,e.spec.fitDuration?elapsed/e.length*A.duration(e.clip):elapsed*(e.spec.speed||1),e.clip.playback==='loop');
      const w=(e.spec.widthByMode?.[e.mode]??e.spec.width)*A.strength(e.spec.scaleBy,e.event),h=e.spec.height??w*e.clip.size[1]/e.clip.size[0];
      ctx.save();ctx.globalAlpha=e.spec.opacity??1;
      drawAsset(ctx,pose.frame.image,point.x-w/2,point.y-h/2,w,h);ctx.restore();
      if(e.spec.label&&e.event.delta!=null){
        const l=e.spec.label,n=e.event.delta;
        fitLabel(n>0?'+'+n:String(n),point.x+(l.offset?.[0]||0),point.y+(l.offset?.[1]||0),l.fontSize,l.width,l.color,l.minFont);
      }
      if(tracing)tracing.effects.push({id:e.spec.id,mode:e.mode,clip:e.id,frame:pose.index,event:e.event.type,point});
    }
    function drawReaction(g,e){
      const r=g.runners.find(r=>r.id===e.runnerId)||g.departing.find(r=>r.id===e.runnerId);
      if(!r||now(g)<e.start)return;
      const c=scene.reaction,a=anchor(runnerPose(g,r),'head'),x=clamp(a.x+c.offset[0],c.width/2,W-c.width/2),y=clamp(a.y+c.offset[1],c.height/2,H-c.height/2);
      ctx.save();ctx.globalAlpha=clamp(1-(now(g)-e.start)/c.durationMs*.5,0,1);
      roundedRect(x-c.width/2,y-c.height/2,c.width,c.height,c.radius,c.background,c.border,1.5);
      fitLabel(e.text,x,y,c.fontSize,c.width-12,c.color,c.minFont);ctx.restore();
    }
    function record(s,e){
      s.events.push(A.clone(e));
      if(s.events.length>256)s.events.splice(0,s.events.length-256);
    }
    function publishVisual(g,event){
      const s=state(g),e={modeBefore:mode(g),modeAfter:mode(g),combo:g.combo,at:now(g),...event};
      record(s,e);enqueueEffects(g,e);ports.visualEvent?.(g,e);
    }
    function release(g,t){
      const v=throwVisual(g,t);
      if(v.released)return;
      v.released=true;
      const selected={...v,...releaseFrame(v)};
      const releasePose=staffPoseFrom(g,selected);
      if(supplierR15){const item=staffItemPose(releasePose,t.supply,v.mode);v.origin={x:item.x,y:item.y};}
      else v.origin=releasePose.hand;
      publishVisual(g,{type:'throw.release',runnerId:t.runnerId,item:{...t.supply},modeBefore:v.logicalMode,modeAfter:v.logicalMode,origin:v.origin});
    }
    function route(from,to){
      if(from===to)return null;
      const queue=[[from,[]]],seen=new Set([from]);
      while(queue.length){
        const [m,path]=queue.shift();
        for(const id of Object.keys(manifest.transitions)){
          const [a,b]=id.split('>');
          if(a!==m||seen.has(b))continue;
          const next=[...path,id];if(b===to)return next[0];
          seen.add(b);queue.push([b,next]);
        }
      }
      throw Error('No transition route from '+from+' to '+to);
    }
    function beginTransition(g,id){
      const s=state(g),[from,to]=id.split('>'),spec=manifest.transitions[id];
      s.transitionId=id;s.transitionTo=to;
      const controlled=new Set(spec.tracks.map(t=>t.target));
      for(const n of manifest.world.nodes)if(!controlled.has(n.id))s.view[n.id]=nodeDefaults(n,to);
      const resolveTrack=t=>{
        if(t.clip)return {id:t.clip,clip:lib[t.clip]};
        if(t.target==='staff')return s.staff.select(t.mode,t.action,'transition/'+id+'/'+t.id,motion());
        const player=s.crowds.get(t.target);
        if(player)return player.select(t.mode,t.action,'transition/'+id+'/'+t.id,motion());
        throw Error('Unresolved actor track '+t.target);
      };
      publishVisual(g,{type:'transition.start',transition:id,from,to,modeBefore:from,modeAfter:to});
      s.transition=new A.Timeline(spec,resolveTrack,s.view,e=>{
        publishVisual(g,{...e,transition:id,from,to,modeBefore:from,modeAfter:to,
          contact:staffContact(g),elevation:s.view.staff.elevation,costume:s.view.staff.costume,
          props:Object.fromEntries(manifest.world.nodes.filter(n=>n.role==='decorative').map(n=>[n.id,A.clone(s.view[n.id])]))});
      },(target,attachment)=>{
        if(attachment.target==='staff'){
          const point=anchor(staffPose(g),attachment.anchor);
          return [point.x+(attachment.offset?.[0]||0),point.y+(attachment.offset?.[1]||0)];
        }
        return s.view[attachment.target]?.position;
      });
    }
    function requestTransition(g,event){
      const s=state(g);s.desired=event.to;
      // R15 transitions are physical actions, not interruptible costume morphs.
      // Finish an in-flight throw or the current transition, then follow the latest requested mode.
      if(supplierR15&&(g.throwing||s.staff.active||s.transition&&!s.transition.done))return;
      if(s.transition&&!s.transition.done){
        // Coalesce rapid changes. Entry transitions can declare an explicit
        // recovery route; recovery starts from the actual current transforms.
        const recovery=manifest.transitions[s.transitionId].interruptions?.[s.desired];
        if(recovery&&s.transitionTo!==s.desired){
          publishVisual(g,{type:'transition.cancel',transition:s.transitionId,to:s.desired});
          s.transition.cancel();beginTransition(g,recovery);
        }
        return;
      }
      const id=route(s.settled,s.desired);
      if(id)beginTransition(g,id);
    }
    function event(g,e){
      const s=state(g);
      const target=g.runners.find(r=>r.id===e.runnerId),full=target&&illustratedPlayer(g,target),pilot=target&&pilotPlayer(g,target);
      if(e.type==='throw.start'&&g.throwing){
        const v=throwVisual(g,g.throwing);
        if(full){v.initialLift=full.pose(now(g),target,mode(g),staticAthleteFixture(g)).lift;full.reach(v.correct,now(g),v.receiveMode);}
        else if(pilot)pilot.reach(v.correct,now(g));
      }
      if(s.vfx&&target&&e.type==='hit'&&!g.pilotHideFeedback){
        const m=e.modeAfter,dim=scene.projectile[e.modeBefore].size;
        const p=full?illustratedContact(g,target,true,m,e.item,runnerSupplySize(target,dim)):null;
        const pose=runnerPose(g,target),a=p?.center||anchor(pose,'hand');
        const origin=g.throwing?throwVisual(g,g.throwing).origin:null;
        const profile=s.vfx.trigger({mode:m,combo:e.combo,successes:e.successes,x:a.x,y:a.y,scale:clamp(pose.h/210,.78,1.42),cssScale:impactCssScale(),intensity:impactIntensity(),angle:origin?Math.atan2(a.y-origin.y,a.x-origin.x):0,entry:e.modeBefore!==m,width:W,height:H,flash:ports.impactFlashEnabled?.()??true},impactNow(g),impactReduced());
        if(profile){g.hitstopRemaining=Math.max(g.hitstopRemaining,profile.stopMs/1000);if(profile.tier>=3&&m!=='normal'&&!impactReduced())s.vfxTrails.set(target.id,{mode:m,until:impactNow(g)+1050,last:-1e6});}
      }
      if(full&&(e.type==='hit'||e.type==='miss')){
        const correct=e.type==='hit',m=correct?e.modeAfter:e.modeBefore,dim=scene.projectile[e.modeBefore].size;
        if(!correct){const size=runnerSupplySize(target,dim),a=illustratedContact(g,target,false,m,e.item,size);s.deflections.push({x:a.center.x,y:a.center.y,start:now(g),item:e.item,size,scale:a.scale,direction:-1,forehead:a.point});}
        full.impact(correct,m,now(g),e.item,dim);
        if(correct&&scene.perspective.acceleration&&!g.debugRules?.noAcceleration){
          const clip=full.get(m==='normal'?'catch':m),current=target.locomotionSpeed??target.baseSpeed,earned=g.traffic.locomotionSpeed(target);
          // An initial part of the speed gain is visible during receipt;
          // reserve the rest for a distinct acceleration after recovery.
          if(earned>current)target.accelerationGate={until:now(g)+I.duration(clip)-clip.illustrated.contactMs,cap:current+(earned-current)*.35};
        }
      }
      if(pilot&&(e.type==='hit'||e.type==='miss')){
        if(e.type==='miss'){const a=anchor(runnerPose(g,target),'forehead');s.deflections.push({x:a.x,y:a.y,start:now(g),item:e.item});}
        pilot.impact(e.type==='hit',e.type==='miss'?e.modeBefore:e.modeAfter,now(g),e.item);
      }
      if((e.type==='hit'||e.type==='miss')&&g.throwing)release(g,g.throwing);
      record(s,e);
      for(const r of g.runners)if(e.runnerId===r.id||e.type==='mode.change'){
        if(!illustrated&&!pilotPlayer(g,r))runnerPlayer(g,r).trigger(manifest.bindings.runner,e,now(g),s.view.staff.costume,motion());
      }
      if(!supplierR15||!staffBusy(g))s.staff.trigger(manifest.bindings.staff,e,now(g),s.view.staff.costume,motion());
      for(const c of actors.crowds)s.crowds.get(c.id).trigger(manifest.bindings.crowd,e,now(g),s.view.staff.costume,motion());
      if(e.type==='mode.change')requestTransition(g,e);
      if(e.type==='runner.reaction'){
        s.reactions=s.reactions.filter(x=>x.runnerId!==e.runnerId);
        s.reactions.push({...e,start:now(g)+((full||pilot)?(e.reaction==='pain'?210:170):0)});
      }
      enqueueEffects(g,e);
      ports.visualEvent?.(g,e);
    }
    function advanceFrozenThrow(g){const t=g.throwing;if(t&&t.elapsed>=throwVisual(g,t).releaseAt)release(g,t);}
    function update(g,dt){
      const s=state(g),t=g.throwing;
      advanceFrozenThrow(g);
      const emitFor=target=>e=>publishVisual(g,{type:'marker',target,marker:e.name,clip:e.clip,frame:e.index,modeBefore:e.mode,modeAfter:e.mode});
      s.staff.update(now(g),emitFor('staff'));
      for(const r of [...g.runners,...g.departing]){const full=illustratedPlayer(g,r);if(full){full.advance(now(g),r,staticAthleteFixture(g));continue}const player=pilotPlayer(g,r);if(player)player.advance(now(g),r.speed,r.baseSpeed,reducedMotion());else runnerPlayer(g,r).update(now(g),emitFor('runner/'+r.id));}
      s.deflections=s.deflections.filter(x=>now(g)-x.start<310);
      for(const c of actors.crowds)s.crowds.get(c.id).update(now(g),emitFor(c.id));
      if(s.transition&&!s.transition.done&&!g.throwing&&!s.staff.active){
        s.transition.advance(dt*1000);
        if(s.transition.done){
          // Terminal reconciliation is a safety net for interrupted tracks,
          // never a mutation of logical supplies or game outcomes.
          const final=initialView(s.transitionTo);
          for(const [id,value] of Object.entries(final))Object.assign(s.view[id],value);
          s.settled=s.transitionTo;
          publishVisual(g,{type:'transition.complete',transition:s.transitionId,to:s.settled});
          const next=route(s.settled,s.desired);
          if(next)beginTransition(g,next);
        }
      }
      if(supplierR15&&(!s.transition||s.transition.done)&&!g.throwing&&!s.staff.active&&s.settled!==s.desired){const next=route(s.settled,s.desired);if(next)beginTransition(g,next)}
      if(s.vfx){const t=impactNow(g);for(const [id,trail] of s.vfxTrails){
        const r=g.runners.find(r=>r.id===id);if(!r||t>=trail.until||impactReduced()){s.vfxTrails.delete(id);continue}
        if(t-trail.last>=45){trail.last=t;const pose=runnerPose(g,r);s.vfx.trail(pose.bib[0],pose.ground?.[1]??pose.bib[1],t,trail.mode,pose.h/210,Math.floor(t)+id);}
      }}
      s.effects=s.effects.filter(x=>now(g)-x.start<x.length);
      s.reactions=s.reactions.filter(x=>now(g)-x.start<scene.reaction.durationMs);
    }
    function bottleKickAccent(g,staff){
      const s=state(g),t=s.transition;
      if(scene.staff.bottleHandlingRevision!=='r18'||s.transitionId!=='fever>inferno'||!t||t.done||reducedMotion())return;
      const kick=t.schedule.records.get('kick');if(!kick)return;
      const elapsed=t.time-kick.start;if(elapsed<0||elapsed>190)return;
      ctx.save();ctx.lineCap='round';
      for(const n of manifest.world.nodes){
        if(n.role!=='decorative')continue;
        const v=s.view[n.id];if(!v.visible||v.atHome)continue;
        const [x,y]=v.position,[hx,hy]=n.state.position;
        const dx=x-hx,dy=y-hy,len=Math.hypot(dx,dy);if(len<8)continue;
        const ux=dx/len,uy=dy/len,L=clamp(14+len*.12,18,48);
        ctx.globalAlpha=.68*Math.max(0,1-elapsed/205);ctx.strokeStyle='#fff5d5';ctx.lineWidth=2.8;
        for(const off of [-6,4]){ctx.beginPath();ctx.moveTo(x-ux*12-uy*off,y-uy*12+ux*off);ctx.lineTo(x-ux*(12+L)-uy*off,y-uy*(12+L)+ux*off);ctx.stroke();}
      }
      // Brief localized impact at the original group; no sustained flash or scene-wide movement.
      if(elapsed<80){const q=elapsed/80;ctx.globalAlpha=(1-q)*.76;ctx.strokeStyle='#ffe5a6';ctx.lineWidth=2.5;
        for(let a=0;a<3;a++){const x=126+a*8,y=492-a*8;ctx.beginPath();ctx.moveTo(x+8*q,y-5*q);ctx.lineTo(x+17+21*q,y-12-13*q);ctx.stroke();}}
      ctx.restore();
    }
    function draw(g){
      if(!ready)return;
      const started=performance.now(),drawn=[],ratio=ports.getPixelRatio();
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);
      const s=state(g),staff=staffPose(g),shot=projectile(g),queue=[],vfxTime=impactNow(g);
      const cssScale=impactCssScale();
      const activeImpact=(g.phase==='playing'||g.phase==='celebrate')&&!g.pilotHideFeedback;
      let shake=s.vfx&&activeImpact&&!impactReduced()?s.vfx.camera(vfxTime,cssScale):{x:0,y:0};
      const flashAlpha=s.vfx&&activeImpact&&(ports.impactFlashEnabled?.()??!impactReduced())?s.vfx.flashAlpha(vfxTime):0;
      let appliedCameraCss={x:0,y:0},appliedFlashAlpha=0;
      const add=(z,fn,fixed=false)=>queue.push({z,fn,fixed});
      const runnerPoses=[...g.runners,...g.departing].map(r=>({r,pose:runnerPose(g,r)}));
      let callouts=calloutLayout(g,runnerPoses),hitFrame=null;
      if(illustrated&&scene.bib.callout?.tapGapCssPx){
        hitFrame=displayedTargets(g,runnerPoses,callouts);
        hitFrame.shake=shake;
        // Do not let a cosmetic camera kick alone force a supply replacement.
        // Attenuate only if it would hide the last otherwise playable target.
        if(!g.qaFixture&&g.phase==='playing'&&!g.throwing&&g.supplies.held&&(shake.x||shake.y)){
          const matches=g.runners.filter(r=>root.GameMath.matches(g.supplies.held.number,r.number));
          if(!matches.some(r=>targetPoint(hitFrame,r.id))){
            const original=shake;
            // Preserve the largest safe impulse rather than abruptly cancel
            // the entire shake when a matching runner approaches an edge.
            for(const q of [.75,.5,.25,0]){
              hitFrame.shake={x:original.x*q,y:original.y*q};
              if(matches.some(r=>targetPoint(hitFrame,r.id))){shake=hitFrame.shake;break;}
            }
            hitFrame.shake=shake;
          }
        }
        if(!g.qaFixture&&g.phase==='playing'&&!g.throwing&&g.supplies.held){
          const matching=g.runners.filter(r=>root.GameMath.matches(g.supplies.held.number,r.number));
          if(!matching.some(r=>targetPoint(hitFrame,r.id))){
            const available=hitFrame.runners.filter(r=>targetPoint(hitFrame,r.id)).map(r=>r.id);
            // Exceptional visual dead-hand recovery; keep the already
            // laid-out targets stable for this frame.
            g.ensureTouchableHand(available);
          }
        }
      }
      const crowdPoses=actors.crowds.map(c=>({c,pose:crowdPose(g,c)}));
      for(const n of manifest.world.nodes){
        const pose=nodePose(g,n,staff);if(pose){
          // A stationary street under the displaced world avoids empty edges.
          if(!domCamera&&n.role==='street'&&(shake.x||shake.y))drawNode(n,pose);
          add(pose.z,()=>drawNode(n,pose));
        }
      }
      if(s.vfx&&!g.pilotHideFeedback){
        add(order.runner-.05,()=>s.vfx.draw(ctx,vfxTime,'back'));
        add(order.bib-1.1,()=>s.vfx.draw(ctx,vfxTime,'front'));
        if(!impactReduced())add(order.bib-1.05,()=>s.vfx.draw(ctx,vfxTime,'screen',{flash:!domCamera&&(ports.impactFlashEnabled?.()??true)}),true);
      }
      for(const {c,pose} of crowdPoses)add(c.z,()=>drawCrowd(g,c,pose));
      if(s.light){const light=s.light.select(mode(g),now(g));const streetZ=manifest.world.nodes.find(n=>n.role==='street')?.z??0;add(streetZ+.1,()=>{ctx.save();L.clipRoad(ctx,scene.camera);for(const {r,pose} of runnerPoses)drawRunnerShadow(g,r,pose,light);ctx.restore()})}
      for(const {r,pose} of runnerPoses){
        add(order.runner+r.y/H,()=>{
          drawRunner(g,r,pose);
          if(illustrated)drawn.push({id:r.id,athleteId:pose.athleteId,action:pose.action,frameId:pose.frame.celId,image:pose.frame.image,depth:r.y,lift:pose.lift,jump:pose.jump,speed:r.locomotionSpeed,speedRatio:pose.speedRatio,airborneFraction:pose.airborneFraction});
        });
        add(order.bib+r.y/H,()=>drawBib(r,pose));
      }
      const staffAbove=s.view.staff.elevation>scene.staff.layerThreshold;
      if(supplierR15){
        // A local contact shadow belongs to the support surface. No perspective
        // scaling with vertical elevation; airborne movement only fades contact.
        const e=s.view.staff.elevation,contact=staff.contact;
        add(staffAbove?order.staffTable-.2:order.staffGround-.2,()=>{ctx.save();if(staffAbove&&scene.staff.tableTop){ctx.beginPath();scene.staff.tableTop.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip()}
          ctx.globalAlpha=.15*(1-.7*Math.sin(Math.PI*clamp(e,0,1)));ctx.fillStyle='#312334';ctx.beginPath();ctx.ellipse(contact.x,contact.y,38,7,0,0,TAU);ctx.fill();ctx.restore()});
      }
      add(staffAbove?order.staffTable:order.staffGround,()=>drawStaff(g,staff));
      if(staff.charge!=null)add(order.staffTable+.6,()=>drawCharge(g,staff));
      if(scene.staff.bottleHandlingRevision==='r18')add(order.staffTable+.5,()=>bottleKickAccent(g,staff));
      if(shot)add(order.projectile??100,()=>supply(shot.item,shot.x,shot.y,shot.size,shot.rotation,'flight',illustrated));
      for(const d of s.deflections)add(order.projectile??100,()=>{const q=clamp((now(g)-d.start)/310,0,1);ctx.save();ctx.globalAlpha=1-q;if(d.direction===-1)supply(d.item,d.x-130*q*d.scale,d.y-105*q*d.scale+178*q*q*d.scale,d.size,-q*5.2,'flight',true);else supply(d.item,d.x+q*90,d.y-45*Math.sin(Math.PI*q)+q*24,35,q*5,'flight');ctx.restore()});
      for(const e of s.effects)if(!g.pilotHideFeedback)add(e.spec.z,()=>drawEffect(g,e,staff,shot),e.spec.anchor.type.startsWith('hud.'));
      for(const e of s.reactions)if(!g.pilotHideFeedback)add(order.feedback,()=>drawReaction(g,e));
      for(const b of callouts)add(order.bubble-.5,()=>drawCallout(b));
      add(order.slots,()=>drawSlots(g),true);add(order.bubble,()=>drawNumberBubble(g,staff),true);
      queue.sort((a,b)=>a.z-b.z);
      for(const q of queue){if(!domCamera&&!q.fixed&&(shake.x||shake.y)){ctx.save();ctx.translate(shake.x,shake.y);
        const matrix=ctx.getTransform();appliedCameraCss={x:matrix.e/ratio*cssScale,y:matrix.f/ratio*cssScale};
        q.fn();ctx.restore()}else q.fn()}
      if(domCamera){
        // One composited translation of the complete finished scene, no
        // per-sprite transforms. Flash is a separate topmost DOM surface.
        const applied=ports.applyImpactCamera(shake.x*cssScale,shake.y*cssScale,flashAlpha);
        appliedCameraCss={x:applied.x,y:applied.y};appliedFlashAlpha=applied.flash;
        shake={x:applied.x/cssScale,y:applied.y/cssScale};
      }
      if(hitFrame){hitFrame.shake=shake;s.hitFrame=hitFrame;}
      const cameraFrame={appliedCameraCss,appliedFlashAlpha,compositor:domCamera?'dom':'canvas',cssScale,clock:vfxTime};
      if(illustrated)lastFrame={serial:++frameSerial,gameTime:g.sceneTime,drawMs:performance.now()-started,backing:[ports.canvas.width,ports.canvas.height],runners:drawn,callouts:callouts.map(({head,...b})=>b),camera:cameraFrame,entryQueue:g.entryQueue?.length??0,shadowCache:shadows.stats(),printCache:printed.size};
      if(tracing){
        tracing.impact=s.vfx?{...s.vfx.stats(vfxTime,cssScale),...cameraFrame,hitstopMs:g.hitstopRemaining*1000,reducedMotion:impactReduced(),systemReducedMotion:reducedMotion(),intensity:impactIntensity()}:null;tracing.staff=staff;tracing.projectile=shot;tracing.deflections=s.deflections.map(d=>({...d}));
        tracing.callouts=callouts.map(({head,...b})=>b);
        tracing.runners=runnerPoses.filter(x=>g.runners.includes(x.r)).map(({r,pose})=>({id:r.id,...pose}));
        tracing.crowds=crowdPoses.map(({c,pose})=>({id:c.id,clip:pose.id,action:pose.action,mode:pose.mode,index:pose.index,frame:pose.frame}));
        tracing.objects=A.clone(s.view);tracing.events=A.clone(s.events);
        tracing.transition=s.transition?{id:s.transitionId,time:s.transition.time,length:s.transition.schedule.length,done:s.transition.done}:null;
      }
    }

    // Review the same decoded art as gameplay, without creating a Game or a
    // runner session. Never select an old atlas in place of an active pilot.
    function runnerReviewSequences(actor){
      if(illustrated)return I.reviewSequences(actor,lib,scene.perspective.laneSpeed,scene.perspective.acceleration,scene.traffic.lanePolicy);
      return root.SnackDashRunnerReview.withTransitions(root.SnackDashRunnerReview.enumerate(actor,lib,pilotArt?.has(actor.id)?Pilot.review:null));
    }
    function drawIllustratedReview(g,id,seq,time,scale,showBib,showAnchors,background,shadowStyle){
      const actor=actors.runners.find(a=>a.id===id),q=I.reviewSample(actor,lib,seq,time,false,scene.animation?.airborne),f=q.frame,[sw,sh]=f.sourceSize,[ax,ay]=f.pivot;
      const w=g.canvas.width,h=g.canvas.height,street=manifest.world.nodes.find(n=>n.role==='street');
      const lightMode=background==='neutral'?(seq.mode==='all'?'normal':seq.mode):background,bgKey=background==='neutral'?null:modeRef(street?.images,background);
      const c=scene.camera,i=c.yControlPoints.length-2,foot=c.yControlPoints[i],roadMid=(c.leftX[i]+c.rightX[i])/2,span=(c.rightX[i]-c.leftX[i])/3;
      const k=bgKey?Math.min(w/W,h/H):1,ox=bgKey?(w-W*k)/2:0,oy=bgKey?(h-H*k)/2:0;
      scale=Math.min(scale,bgKey?Math.max(.1,foot*k/(f.groundY+44)*.93):Math.max(.1,h*.77/(f.groundY+44)));
      const center=bgKey?ox+(roadMid+q.lane*span)*k:w/2+q.lane*86,footY=bgKey?oy+foot*k:h*.82,lift=q.lift*scale;
      const pose={frame:f,x:center-ax*scale,y:footY-f.groundY*scale-lift,w:sw*scale,h:sh*scale,s:scale,illustrated:true};
      g.save();g.clearRect(0,0,w,h);g.fillStyle='#304359';g.fillRect(0,0,w,h);
      if(bgKey)drawAsset(g,bgKey,ox,oy,W*k,H*k);
      if(lighting){g.save();if(bgKey)L.clipRoad(g,{ys:c.yControlPoints.map(v=>oy+v*k),left:c.leftX.map(v=>ox+v*k),right:c.rightX.map(v=>ox+v*k)});
        shadows.draw(g,L.profile(lighting,lightMode),{s:scale,registrationX:ax,groundY:f.groundY,lift,foot:[center,footY]},shadowSource(f,null),shadowStyle);g.restore()}
      drawFullCel(g,pose,48,showBib);
      if(q.held){const a=anchor(pose,'hand'),item={type:'water',number:8},d=itemDimensions(item,47*scale);g.save();g.globalAlpha=q.heldAlpha;drawAsset(g,d.key,a.x-d.w/2,a.y-d.h/2,d.w,d.h);g.fillStyle='#10284a';g.font='bold '+Math.max(5,d.w*.6)+'px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('8',a.x,a.y);g.restore()}
      if(showAnchors){g.font='10px system-ui';g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle='#fff397';for(const [name,a] of Object.entries(f.anchors)){const xx=pose.x+a[0]*scale,yy=pose.y+a[1]*scale;g.beginPath();g.arc(xx,yy,2.5,0,TAU);g.fill();g.fillText(name,xx+4,yy-4)}}
      g.restore();return {index:q.index,stage:q.index,time:q.time,segment:seq.id+'/'+q.name,lighting:lightMode,background:bgKey};
    }
    function drawRunnerReview(g,id,seq,time,scale,showBib,showAnchors,background='neutral',shadowStyle='cast'){
      if(illustrated)return drawIllustratedReview(g,id,seq,time,scale,showBib,showAnchors,background,shadowStyle);
      const q=root.SnackDashRunnerReview.sample(seq,time),w=g.canvas.width,h=g.canvas.height;
      seq=q.sequence||seq;
      let f,index,stage=null,cel=null,lane=0;
      if(seq.kind==='atlas'){f=q.frame;index=q.index}
      else{
        let dir=seq.dir;
        if(seq.kind==='transition'){
          const elapsed=Math.max(0,Math.min(800,q.time-200)),span=Math.abs(ports.LANES[1]-ports.LANES[0]);
          const target=seq.dir*span,old=Math.max(0,elapsed-1000/60);
          const position=ms=>Pilot.lane({lane:0},target,ms/1000,span);
          const current=position(elapsed),prior=position(old);
          lane=current/span;
          dir=elapsed>old&&Math.abs((current-prior)/((elapsed-old)/1000))>.07?seq.dir:0;
        }
        const action=seq.kind==='transition'||seq.action==='run'?null:seq.action;
        cel=pilotArt.pose(id,q.phase,dir,action,q.time,{number:48,type:'water'});
        f=cel.frame;index=cel.index;stage=action?cel.stage:null;
      }
      const [sw,sh]=f.sourceSize,[ax,ay]=f.pivot;
      const street=manifest.world.nodes.find(n=>n.role==='street'),bgKey=background==='neutral'?null:modeRef(street?.images,background);
      const lightMode=background==='neutral'?(L.modes.includes(seq.mode)?seq.mode:'normal'):background;
      const roadFoot=scene.camera.yControlPoints.at(-2),i=scene.camera.yControlPoints.length-2;
      const roadMid=(scene.camera.leftX[i]+scene.camera.rightX[i])/2,roadSpan=(scene.camera.rightX[i]-scene.camera.leftX[i])/3;
      const k=bgKey?Math.min(w/W,h/H):1,ox=bgKey?(w-W*k)/2:0,oy=bgKey?(h-H*k)/2:0;
      const ground=shadowGround(f,cel);
      // Preserve the large/gameplay/far controls while fitting actual scene
      // art into the landscape preview. Ground stays fixed while cels change.
      scale=Math.min(scale,bgKey?Math.max(.1,roadFoot*k/Math.max(1,ground)*.91):Math.max(.1,h*.77/Math.max(1,ground)));
      const center=bgKey?ox+(roadMid+lane*roadSpan)*k:w/2+lane*86;
      const footY=bgKey?oy+roadFoot*k:h*.82;
      const x=center-ax*scale,y=footY-ground*scale;
      g.save();g.clearRect(0,0,w,h);g.fillStyle='#304359';g.fillRect(0,0,w,h);
      if(bgKey)drawAsset(g,bgKey,ox,oy,W*k,H*k);
      else{g.fillStyle='#293848';g.fillRect(25,0,w-50,h);g.strokeStyle='#7a8da0';g.lineWidth=1;g.setLineDash([10,10]);
      for(const xx of [w/2-43,w/2+43]){g.beginPath();g.moveTo(xx,0);g.lineTo(xx,h);g.stroke()}g.setLineDash([])}
      if(lighting){
        g.save();if(bgKey){const c=scene.camera;L.clipRoad(g,{ys:c.yControlPoints.map(v=>oy+v*k),left:c.leftX.map(v=>ox+v*k),right:c.rightX.map(v=>ox+v*k)})}
        shadows.draw(g,L.profile(lighting,lightMode),{s:scale,registrationX:ax,groundY:ground,lift:0,foot:[center,footY]},shadowSource(f,cel),shadowStyle);g.restore();
      }
      const item=(point,dim,rotation)=>{
        const key=manifest.supplies.water?.flight;if(!key||!point)return;
        const [iw,ih]=pack.sprites[key].sourceSize,ww=dim*iw/Math.max(iw,ih),hh=dim*ih/Math.max(iw,ih);
        g.save();g.translate(x+point[0]*scale,y+point[1]*scale);g.rotate(rotation);drawAsset(g,key,-ww/2,-hh/2,ww,hh);g.restore();
      };
      if(cel){
        if(cel.image)g.drawImage(cel.image,x,y,sw*scale,sh*scale);
        else{g.drawImage(cel.lower,x,y,sw*scale,sh*scale);g.drawImage(cel.upper,x+cel.offset[0]*scale,y+(cel.offset[1]-cel.upperTop)*scale,sw*scale,(sh+cel.upperTop)*scale)}
        if(cel.held)item(f.anchors.hand,Math.max(16,sh*scale*.125),-.18);
      }else{
        if(seq.clip.attachItem)item(f.anchors[seq.clip.attachItem],Math.max(25,sh*scale*.17),0);
        drawAsset(g,f.image,x,y,sw*scale,sh*scale);
      }
      if(showBib&&f.anchors.bib){const [bx,by,bw,bh]=f.anchors.bib;g.fillStyle='#1e3051';g.font='bold '+Math.max(8,bh*scale*.65)+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText('48',x+bx*scale,y+by*scale,bw*scale)}
      if(showAnchors){g.font='10px system-ui';g.textAlign='left';g.textBaseline='alphabetic';g.fillStyle='#fff397';for(const [name,a] of Object.entries(f.anchors)){const xx=x+a[0]*scale,yy=y+a[1]*scale;g.beginPath();g.arc(xx,yy,2.5,0,TAU);g.fill();g.fillText(name,xx+4,yy-4)}}
      g.restore();return {index,stage,time:q.globalTime??q.time,segment:seq.id,lighting:lightMode,background:bgKey};
    }

    // User-visible diagnostic uses this exact game compositor, never a
    // separate fake shake or simulated CSS transform. No score is changed.
    function previewImpact(g){
      if(!g.qaFixture||!state(g).vfx)return;
      const r=g.runners.find(r=>visible(g,r));if(!r)return;
      const pose=runnerPose(g,r),a=anchor(pose,'hand');
      g.impactClock=0;state(g).vfx.clear();
      state(g).vfx.trigger({mode:'inferno',combo:25,successes:4,x:a.x,y:a.y,scale:1,cssScale:impactCssScale(),intensity:impactIntensity(),angle:0,width:W,height:H,flash:ports.impactFlashEnabled?.()??true},0,impactReduced());
    }
    function trace(g){
      tracing={mode:mode(g),assets:[],effects:[],nodes:[],shadows:[],bubbleStates:[]};
      try{draw(g);return tracing}
      finally{tracing=null}
    }
    return {loaded,ready:()=>ready,mode,imageURL,drawAsset,draw,update,advanceFrozenThrow,event,reset,populate,roadCenter,roadHalfWidth,runnerScale,trafficFootprint,visible,pickSlot,pickRunner,handPoint,staffContact,staffBusy,entryBubbleCheck,trace,
      runnerReviewSequences,drawRunnerReview,previewImpact,calloutTypography,lastFrame:()=>lastFrame,targetPoints:g=>{const f=state(g).hitFrame;return f?f.runners.map(r=>({id:r.id,point:(()=>{const p=targetPoint(f,r.id);return p?[p[0]+(f.shake?.x||0),p[1]+(f.shake?.y||0)]:null})()})).filter(r=>r.point):[]},pilotExport:()=>pilotArt?.exportCels(),slotRects:()=>scene.slots.map(({rect:[x,y,w,h]})=>({x,y,w,h}))};
  };
})(window);
