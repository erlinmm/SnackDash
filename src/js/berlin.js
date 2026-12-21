// Shared with the Node verifier. Track construction must not load images or canvas.
function createBerlinTrack(){
  const clamp=x=>Math.max(0,Math.min(1,x));
  const projectY=y=>y+268*Math.max(0,1-y/700);
  // Negative depth belongs to the approach from the Brandenburg Gate.
  // At depth zero both the foot position and size join the playable track.
  const approachLength=48;
  const progress=y=>clamp(1+y/approachLength);
  // Grow with distance below the horizon. A constant slope at the
  // opening keeps the head moving forward even as the feet spread out.
  function bodyScale(y){
    if(y<0)return .15+.24*progress(y);
    const d=clamp(y/700);
    return .39+d*(.79-.04*d);
  }
  const groundY=y=>y<0 ? 234+(268+42*.39-234)*progress(y) : projectY(y)+42*bodyScale(y);
  const desk={x:-4,scale:.34,ground:407};
  desk.top=desk.ground-303*desk.scale;
  function bend(ground,lane){
    const slope=(runnerX(ground+14,lane)-runnerX(ground-14,lane))/28;
    return Math.tanh(slope*1.7);
  }
  // A single sightline through the central opening. Pack positions are
  // distances along the avenue, not screen x coordinates.
  const gateX=184;
  function runnerX(y,lane) {
    if(y>=groundY(0))return projectX(y,lane);
    const u=clamp((y-234)/(groundY(0)-234));
    return 195+lane*(u*(projectX(groundY(0),1)-195));
  }
  // Convert screen distance to track depth using the local arc length.
  // A wide horizontal bend must not make distant runners race across the sky.
  function depthRate(y,lane){
    const a=groundY(y),b=groundY(y+1);
    const distance=Math.hypot(b-a,runnerX(b,lane)-runnerX(a,lane));
    const fraction=clamp(bodyScale(y)/1.14);
    return 1.45*fraction/Math.max(.5,distance);
  }
  // Each slot represents a real sprite. The front sprite transfers to the
  // race when a bib is needed. The pack never consumes gameplay RNG.
  function makePack(){
    return Array.from({length:10},(_,i)=>({x:gateX-i*13,row:1+(i*7)%11,phase:(i*.31)%1}));
  }
  function movePack(pack,dt,pace,open){
    for(let i=0;i<pack.length;i++){
      const a=pack[i],limit=i?pack[i-1].x-9:gateX;
      const space=Math.max(0,limit-a.x);
      const speed=pace*Math.min(.54,.28+space*.024);
      const dx=Math.min(space,speed*dt*(open?1:Math.min(1,space/14)));
      a.x+=dx;
      a.phase=(a.phase+dx/9+dt*.52)%1;
    }
  }
  function takeLeader(pack){
    const first=pack.shift();
    pack.push({x:Math.max(22,pack[pack.length-1].x-11),row:first.row,phase:first.phase});
    return first.row;
  }
  function projectX(y,lane){
    return 195+lane*(28+clamp((y-234)/466)*197);
  }
  return {clamp,depthRate,makePack,movePack,takeLeader,gateX,runnerX,approachLength,projectX,projectY,bodyScale,groundY,bend,desk};
}
if(typeof module!=='undefined' && module.exports)module.exports=createBerlinTrack;

// Berlin: project the race onto the plaza without changing simulation time.
function createBerlinScene({ctx:c, images, festivalMotion, festivalTime, firework, glow}) {
  const {sin,cos,PI}=Math;
  const {clamp,depthRate,makePack,movePack,takeLeader,gateX,runnerX,approachLength,projectX,projectY,bodyScale,groundY,bend,desk}=createBerlinTrack();
  function drawPack(pack){
    if(!pack)return;
    c.save();
    // The two column edges occlude the runners on the avenue.
    c.beginPath();c.rect(181,191,28,45);c.clip();
    for(let i=pack.length-1;i>=0;i--){
      const {x,row,phase}=pack[i],image=images['run'+row];
      const u=clamp((x-35)/(gateX-35)),w=image.naturalWidth/8,h=w*4/3;
      const scale=(.032+.118*u*u)*112/236;
      c.save();
      c.globalAlpha*=.58+.42*u;
      c.translate(195+((row%3)-1)*9*sin(PI*u),206+28*u*u);
      c.scale(scale,scale);
      c.drawImage(image,Math.floor(phase*8)*w,2*h,w,h,-96,-249,192,256);
      c.restore();
    }
    c.restore();
  }
  const levels=[[5,.35],[9,.50],[10,.70],[15,.80],[20,.90],[30,1]];
  function charge(combo) {
    if(combo<5) return 0;
    for(let i=1;i<levels.length;i++){
      const [a,x]=levels[i-1], [b,y]=levels[i];
      if(combo<=b) return x+(y-x)*(combo-a)/(b-a);
    }
    return 1;
  }
  const states=new WeakMap();
  function state(g) {
    const mode=g.inferno?2:g.fever?1:0;
    let s=states.get(g);
    if(!s){
      s={mode,blend:[0,0,0],time:g.sceneTime,combo:g.combo,celebrate:-10};
      s.blend[mode]=1;
      states.set(g,s);
    }
    if(g.combo!==s.combo){
      if(g.combo===9) s.launch=g.sceneTime;
      if(g.combo===10) s.burst=g.sceneTime;
      if(g.combo===0) {s.burst=s.launch=undefined;s.celebrate=-10;}
      if(g.combo>=50 && g.combo%10===0) s.celebrate=g.sceneTime;
      s.combo=g.combo;
    }
    const step=festivalMotion()==='off'?1:clamp((g.sceneTime-s.time)/(mode===0?.6:.8));
    s.time=g.sceneTime;
    s.mode=mode;
    for(let i=0;i<3;i++) if(i!==mode) s.blend[i]=Math.max(0,s.blend[i]-step);
    s.blend[mode]=1-s.blend[(mode+1)%3]-s.blend[(mode+2)%3];
    return s;
  }
  const stripes=new Map();
  function stripe(lane,color,width) {
    if(!stripes.has(lane)){
      const path=new Path2D();
      for(let y=236;y<=701;y+=4)path.lineTo(projectX(y,lane),y);
      stripes.set(lane,path);
    }
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke(stripes.get(lane));
  }
  // Use the gate uplights and barrier lamps as shared anchors for the
  // atmospheric scattering and the corresponding streaks on the asphalt.
  const lamps=[[105,233,'#ff43cd'],[139,233,'#25bdff'],[173,233,'#dd57ff'],
    [217,233,'#54eaff'],[251,233,'#ff55c9'],[285,233,'#48beff']];
  // Each hue shares one soft sprite, including the tiny road glints.
  const halos=new Map();
  function halo(color){
    if(halos.has(color))return halos.get(color);
    const tile=document.createElement('canvas');
    tile.width=tile.height=128;
    const brush=tile.getContext('2d');
    const gradient=brush.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,color);gradient.addColorStop(.24,color+'a0');
    gradient.addColorStop(.58,color+'36');gradient.addColorStop(1,color+'00');
    brush.fillStyle=gradient;brush.fillRect(0,0,128,128);
    halos.set(color,tile);
    return tile;
  }
  function pool(x,y,w,h,color,alpha,angle=0){
    c.save();c.translate(x,y);c.rotate(angle);
    c.globalAlpha*=alpha;
    c.drawImage(halo(color),-w,-h,w*2,h*2);c.restore();
  }
  function lighting(t,p){
    c.save();c.globalCompositeOperation='screen';c.globalAlpha=p;
    for(const [i,[x,y,color]] of lamps.entries()){
      const pulse=.84+.16*sin(t*3-i);
      pool(x,y,48,23,color,.76*pulse);
      pool(x,y,13,6,color,1);
      pool(x,y,5,2,'#fffaff',pulse);
      if(i<3)pool(x,y-37,18,65,color,.5*pulse);
    }
    for(let i=0;i<6;i++){
      const side=i%2?1:-1,k=i>>1;
      const intensity=k===0?1:clamp((p-.7-(k-1)*.15)/.15);
      if(!intensity)continue;
      const [,,color]=lamps[side<0?4:3];
      c.save();c.translate(195+side*84,232);
      c.rotate(side*(.27+.32*sin(t*1.35+k*.8)+k*.23));
      c.globalAlpha*=intensity*.77;
      for(let j=0;j<8;j++){
        const d=36+j*32;
        pool(0,-d,10+d*.12,52,color,.43*(1-j*.09));
        pool(0,-d,3+d*.045,48,'#d7eaff',.16*(1-j*.1));
      }
      c.restore();
    }
    c.restore();
  }
  function reflections(t,p){
    c.save();c.globalCompositeOperation='screen';c.globalAlpha=p;
    c.beginPath();
    for(let y=245;y<=705;y+=4)c.lineTo(projectX(y,-1),y);
    for(let y=705;y>=245;y-=4)c.lineTo(projectX(y,1),y);
    c.closePath();c.clip();
    for(const [i,[x,y,color]] of lamps.entries()){
      const angle=(195-x)*.00085;
      const pulse=.84+.16*sin(t*3-i);
      pool(x,y,85,216,color,.56*pulse,angle);
      pool(x,y,22,130,color,.8*pulse,angle);
      // Broken specular highlights, fixed to the road texture.
      for(let j=1;j<=32;j++){
        const dy=12+j*j*.18;
        const dx=sin(i*19+j*71)*(6+dy*.09)-dy*angle;
        pool(x+dx,y+dy,6+12*sin(j*8)**2,.6+dy*.007,color,.64*pulse*(1-j/33));
      }
    }
    for(let i=0;i<4;i++){
      const u=(t*.19+i*.25)%1,y=254+470*u*u;
      const x=projectX(y,.64*sin(t*1.4+i*PI));
      const color=i%2?'#ff42ba':'#27caff';
      const a=sin(PI*u)*(.5+clamp((p-.7)/.3)*.42);
      pool(x,y,62+u*155,19+u*84,color,a*.62);
      pool(x,y,28+u*76,7+u*28,color,a*.52);
    }
    c.restore();
  }
  // Pre-render one translucent light footprint per hue at double resolution.
  const arrows=new Map();
  function arrowLight(tint){
    if(arrows.has(tint))return arrows.get(tint);
    const tile=document.createElement('canvas');
    tile.width=240;tile.height=160;
    const b=tile.getContext('2d');
    b.scale(2,2);b.translate(60,40);
    b.lineCap=b.lineJoin='round';
    b.beginPath();b.moveTo(-25,-6);b.lineTo(0,7);b.lineTo(25,-6);
    for(let width=48;width>=2;width-=2){
      b.strokeStyle=tint;b.lineWidth=width;
      b.globalAlpha=.26*Math.exp(-width/12);
      b.stroke();
    }
    b.globalAlpha=.78;b.strokeStyle='#f5ffff';b.lineWidth=2.3;b.stroke();
    arrows.set(tint,tile);
    return tile;
  }
  function projectedArrows(t,n,p){
    const waves=n>=20?3:2;
    const colors=['#00deff','#ff25b9','#815bff'];
    c.save();c.globalCompositeOperation='screen';
    for(let wave=0;wave<waves;wave++){
      for(let laneIndex=0;laneIndex<3;laneIndex++){
        if(n<20 && laneIndex!==wave*2)continue;
        const phase=t*.22+wave/waves-(n>=30?.047:n>=20?.112:0)*laneIndex+1;
        const u=phase%1,y=249+470*u*u,lane=(laneIndex-1)*2/3;
        const x=projectX(y,lane);
        const slope=(projectX(y+4,lane)-projectX(y-4,lane))/8;
        const scale=(projectX(y,1)-projectX(y,-1))/390;
        const tint=colors[n>=30?(Math.floor(phase)*waves-wave+laneIndex)%3:n>=15?(wave+laneIndex)%2:0];
        c.save();
        c.globalAlpha=p*clamp((y-251)/44)*clamp((704-y)/85);
        c.translate(x,y);
        const depth=scale*(.36+.7*u);
        c.transform(scale,0,slope*depth,depth,0,0);
        const tile=arrowLight(tint);
        c.drawImage(tile,-60,-40,120,80);
        if(n>=15)c.drawImage(tile,-60,-57,120,80);
        c.restore();
      }
    }
    c.restore();
  }
  function road(t,n,power) {
    c.save();
    if(n>=10){
      reflections(t,power);
      if(festivalMotion()!=='off')projectedArrows(t,n,power);
    }
    c.lineCap='round';
    c.setLineDash([13,20]);
    for(const lane of [-1/3,1/3]) stripe(lane,n>=10?'#c3dbff60':n>=5?'#fff1c0b0':'#347cb6a0',1.65);
    c.setLineDash([]);
    if(n>=8){
      c.globalAlpha=power;
      c.shadowBlur=6;
      c.shadowColor=n<10?'#ff9220':'#00eaff';
      if(n>=10){
        c.globalCompositeOperation='screen';c.shadowBlur=0;
        for(const [width,tint] of [[25,'#4b43ff18'],[11,'#198aff38'],[4,'#28dfff68'],[1.4,'#bcffffcc']])
          for(const side of [-1,1])stripe(side,tint,width);
      }else for(const side of [-1,1])stripe(side,'#ffdc76',2.4);
    }
    c.restore();
  }
  function sky(t,n,power,encore) {
    c.save();
    c.globalCompositeOperation='screen';
    if(n>=6 && n<10){
      glow(195,204,55,'#ffb249aa');
      for(const x of [40,352])glow(x,252,25,'#ffd660cc');
    }
    if(n>=10)lighting(t,power);
    if(n>=18){
      const count=encore?6:n>=35?4:n>=25?2:1;
      for(let i=0;i<count;i++){
        firework(225+(i*71)%129,52+(i*57)%88,33+14*power,
          ['#ffd155','#ff60c0','#61e7ff'][i%3],(t+i*.83)%(n>=35?2.4:4));
      }
    }
    c.restore();
  }
  const neon=['#52ffff','#ff61df','#ffda57','#b69aff'];
  function confetti(t,n,p,age){
    const count=35+Math.round(15*clamp((n-10)/20));
    c.save();
    for(let i=0;i<count;i++){
      const u=(i*.618+t*.31)%1,y=72+490*u;
      const edge=projectX(y,-1)-14+12*sin(i+t*4);
      const x=edge+(195+180*sin(i*17+u*5)-edge)*clamp((240-y)/90);
      c.globalAlpha=p*(.8+.2*sin(t*6+i));
      glow(x,y,3+i%4,neon[i%4]);
    }
    if(age>=0 && age<.5){
      const u=age*2;
      c.globalAlpha=1-u;
      for(let i=0;i<24;i++){
        const a=i*PI/12,r=12+82*u;
        glow(252+r*cos(a),71+r*.7*sin(a),7,neon[i%4]);
      }
    }
    c.restore();
  }
  function autumn(t,n){
    c.save();
    for(let i=0;i<(n<5?8:23);i++){
      const u=(i*.618+t*(n<5?.11:.23))%1, y=80+489*u;
      const x=y<240?340+43*sin(i+u*5):projectX(y,-1)+13*sin(i+t*3)-10;
      c.save();c.translate(x,y);c.rotate(t*2+i);
      c.fillStyle=i%2?'#ffb027':'#ffe469';
      if(n>=7){c.shadowColor='#ffab13';c.shadowBlur=6;}
      c.beginPath();c.ellipse(0,0,1.8,4,0,0,2*PI);c.fill();c.restore();
      if(n>=8)glow(x+9,y-14,5,'#fff392c9');
    }
    c.restore();
  }
  // Hand positions follow both lawns; flags fly away from the route.
  const stands=[
    [119,237,22,16,-1,2,true],[269,236,22,16,1,2,false],
    [97,246,29,21,1,1,false],[293,248,33,23,1,0,false],
    [72,260,28,21,-1,2,true],[319,263,27,18,1,1,true],
    [52,276,35,24,-1,0,false],[343,289,62,46,1,0,false],
    [19,301,43,30,2,1,true],[376,309,37,27,2,2,true]
  ];
  // Profile in local cloth coordinates, with raised paws and separated legs.
  function bearMark(point){
    const outline=[[27,6],[33,6],[36,3],[39,5],[43,4],[47,7],[46,11],
      [51,17],[54,24],[53,31],[56,35],[52,35],[53,42],[50,45],
      [52,51],[43,51],[42,49],[46,47],[44,40],[40,37],[37,43],
      [32,46],[31,51],[23,51],[23,48],[27,46],[28,41],[34,35],
      [36,29],[35,25],[30,28],[23,24],[21,19],[25,20],[30,23],
      [34,19],[30,18],[25,13],[24,10],[28,11],[32,14],[37,14],
      [37,11],[30,11]];
    c.beginPath();
    for(const [x,y] of outline)c.lineTo(...point(1-x/80,y/54));
    c.closePath();c.fillStyle='#151326';c.fill();
  }
  function flags(t,s,n,motion){
    const night=s.blend[2],warm=s.blend[1];
    const amplitude=motion==='off'?0:motion==='gentle'?.35:1;
    for(const [i,[x,y,h,w,lean,mode,german]] of stands.entries()){
      const opacity=mode===0?1:mode===1?warm+night:night;
      if(opacity<=0)continue;
      const phase=t*(2.2+24/w)+i*2.4;
      const wave=n>=30?sin(t*4-i*.68):sin(phase);
      const lift=amplitude*(.035+.035*night)*wave;
      const height=h*(1+lift)*(i===7?1-.26*s.blend[0]-.13*warm:1);
      const width=w*(i===7?1-.35*s.blend[0]-.18*warm:1);
      const dx=lean+lift*h*1.15;
      c.save();c.globalAlpha=clamp(opacity);
      c.translate(x,y);
      if(x>195)c.scale(-1,1);
      c.beginPath();c.moveTo(0,0);c.lineTo(dx,-height-2);
      c.lineWidth=w>35?2.4:1.3;c.strokeStyle='#422637';c.stroke();
      c.beginPath();c.arc(dx,-height-2,w>35?1.9:1,0,2*PI);
      c.fillStyle='#ffcf71';c.fill();
      c.translate(dx,-height);
      const ripple=phase*1.35;
      const point=(u,v)=>{
        const fold=sin(u*7-ripple);
        return [-width*u*(.96+.035*fold)-dx*v*width*.62/height,
          width*(v*.61+u*(.18+.09*fold+.045*sin(phase)+.04*v*cos(u*8-ripple)))];
      };
      function band(top,bottom,color){
        c.beginPath();
        for(let k=0;k<=16;k++)c.lineTo(...point(k/16,top));
        for(let k=16;k>=0;k--)c.lineTo(...point(k/16,bottom));
        c.closePath();c.fillStyle=color;c.fill();
      }
      band(0,1,german?'#e51c2b':'#e41032');
      if(german){
        band(0,1/3,'#151324');band(2/3,1,'#ffc829');
      }else{
        band(.16,.84,'#fffaf0');bearMark((u,v)=>point(u,.17+.66*v));
      }
      const shade=c.createLinearGradient(0,0,-width,0);
      for(let k=0;k<=12;k++){
        const light=cos(k*7/12-ripple);
        const highlight=night>.5?(k<6?'90eeff':'ff98ef'):'fff3c4';
        shade.addColorStop(k/12,'#'+(light>0?highlight:'230d39')+
          Math.round(Math.abs(light)*(light>0?46+night*55:78)).toString(16).padStart(2,'0'));
      }
      band(0,1,shade);
      c.lineWidth=.65;c.strokeStyle=night>.5?'#ffb3ee':'#59233199';c.stroke();
      c.restore();
    }
  }
  function street(g){
    const s=state(g),t=festivalTime(g),motion=festivalMotion();
    c.save();
    let total=0;
    for(let i=0;i<3;i++){
      const w=s.blend[i];
      if(w<=0)continue;
      total+=w;c.globalAlpha=w/total;
      c.drawImage(images.berlin_street,[40,597,1154][i],0,515,941,0,0,390,700);
    }
    c.globalAlpha=1;
    const p=charge(g.combo)*(motion==='gentle'?.8:1);
    if(motion!=='off'){
      sky(t,g.combo,p,g.sceneTime-s.celebrate<2);
      if(g.combo===9 && s.launch!==undefined){
        firework(252,71,50,'#ffd756',Math.min(.399,g.sceneTime-s.launch));
      }
      if(g.inferno && s.burst!==undefined) firework(252,71,50,'#ffd756',.4+g.sceneTime-s.burst);
      if(!g.inferno)autumn(t,g.combo);
      else confetti(t,g.combo,p,motion==='full'?g.sceneTime-s.burst:-1);
    }
    flags(t,s,g.combo,motion);
    drawPack(g.entryPack);
    // Fade the live runway back into the daytime plate on a broken streak.
    if(g.inferno) s.peak=g.combo;
    const residual=!g.inferno && s.blend[2]>0 && s.peak;
    road(t,residual || g.combo,residual?charge(residual)*s.blend[2]:p);
    c.restore();
  }
  const catches=new WeakMap();
  function reward(g,runner){
    catches.set(runner,g.sceneTime);
  }
  function footlights(g,poses,runners){
    if(g.combo<6 || festivalMotion()==='off')return;
    const n=g.combo,t=festivalTime(g),p=charge(n);
    c.save();c.globalCompositeOperation='screen';
    for(const [i,pose] of poses.entries()){
      if(runners[i].y<0)continue;
      const r=runners[i],x=pose.x,y=pose.baseY+42*pose.scale;
      const u=(t*2+i*.37)%1;
      c.save();c.translate(x,y);c.scale(pose.scale,pose.scale);
      {
        const boosted=n>=23 && r?.successes;
        for(let j=0;j<(boosted?12:n>=28?7:n>=10?5:3);j++){
          const a=(u+j*.27)%1;
          glow(sin(i+j*19)*a*30,-a*(boosted?54:18),3+p*2,n>=10?neon[j%4]:'#ffc143da');
        }
      }
      const age=(g.sceneTime-(catches.get(r)??-1))/.55;
      if(age<1 && n>=7){
        c.globalAlpha=1-age;
        for(let j=0;j<14;j++){
          const a=j*PI/7;
          glow(cos(a)*age*51,sin(a)*age*22-8,5,n>=10?neon[j%4]:'#ffdc69fa');
        }
        c.strokeStyle=n>=10?'#68ffff':'#ffd658';c.lineWidth=n>=10?3:2;
        c.beginPath();c.ellipse(0,0,12+age*50,5+age*16,0,0,2*PI);c.stroke();
      }
      if(n>=20){
        c.globalAlpha=p*(1-u*.8);c.strokeStyle='#ffe16a';c.lineWidth=2;
        c.beginPath();c.ellipse(0,0,16+u*20,5+u*7,0,0,PI*2);c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  // Row order is shared with the other cities. Rotate the cropped sleeve
  // and open palm about the elbow. The launch point uses the same transform.
  const palms=[[236,109],[238,111],[230,108],[233,114],[225,108],[235,119]];
  function station(g,row,elapsed,release,swap){
    const t=festivalTime(g);
    const tilt=festivalMotion()==='off'?0:elapsed<release ? .32*sin(PI*elapsed/release) :
      elapsed<.41?-.35*sin(PI*(elapsed-release)/(.41-release)):.035*sin(t*3)-.14*swap;
    const [x,y]=palms[row],dx=x-194,dy=y-136;
    return {row,swap,tilt,grip:{x:desk.x+desk.scale*(194+dx*cos(tilt)-dy*sin(tilt)),
      y:desk.top+desk.scale*(136+dy*cos(tilt)+dx*sin(tilt))-8}};
  }
  function paint(g,row,tilt){
    c.save();c.translate(desk.x,desk.top);c.scale(desk.scale,desk.scale);
    pool(158,298,156,36,'#211438',g.inferno?.68:.42,.025);
    for(const [x,y] of [[73,305],[244,305],[38,297],[281,297]])
      pool(x,y,26,9,'#201230',.74);
    const draw=()=>c.drawImage(images.berlin_team,Math.floor(row/2)*320,(row%2)*320,320,320,0,0,320,320);
    c.save();c.beginPath();c.rect(0,0,320,320);c.rect(193,75,127,81);c.clip('evenodd');draw();c.restore();
    c.translate(194,136);c.rotate(tilt);c.translate(-194,-136);
    c.beginPath();c.rect(192,75,128,81);c.clip();draw();c.restore();
  }
  return {depthRate,makePack,movePack,takeLeader,gateX,runnerX,approachLength,projectX,projectY,bodyScale,groundY,bend,desk,street,footlights,station,paint,reward};
}
