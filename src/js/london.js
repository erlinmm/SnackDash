// Shared with the Node verifier. Track construction must not load images or canvas.
function createLondonTrack(){
  // Regent Street plate, cropped to the playable portion of the portrait.
  // Survey points [screen y, left kerb, right kerb]. Continue the left
  // edge beyond the frame so runners can leave through the lower left.
  const kerbs=[
    [90,352,390],[94,308,386],[101,272,381],[112,244,377],
    [125,222,374],[145,199,371],[168,180,369],[200,159,368],
    [245,139,368],[295,123,370],[340,110,371],[390,89,373],
    [445,60,374],[500,30,375],[550,0,376],[700,-82,379]
  ];
  const horizon=kerbs[0][0];
  // The bus marks the far end of Regent Street. Negative depth covers
  // the bend before the existing playable track starts at screen y=132.
  const approachLength=48, gateX=0;
  const progress=y=>Math.max(0,Math.min(1,1+y/approachLength));
  const bodyScale=y=>.44-.30*(1-progress(y))**1.35;
  const projectY=y=>y<0 ? 102+30*progress(y) : y+132*Math.max(0,1-y/700);
  // Cubic interpolation shares a tangent at each join. Sample at quarter
  // pixels once for the lane markings, moving targets and light masks.
  function edge(y,k) {
    let i=0;
    while(i<kerbs.length-2 && y>kerbs[i+1][0])i++;
    const a=kerbs[i], b=kerbs[i+1], prev=kerbs[i-1]||a, next=kerbs[i+2]||b;
    const dy=b[0]-a[0], u=(y-a[0])/dy;
    const start=(b[k]-prev[k])/(b[0]-prev[0]);
    const end=(next[k]-a[k])/(next[0]-a[0]);
    return a[k]+(b[k]-a[k])*u*u*(3-2*u)+dy*u*(1-u)*((1-u)*start-u*end);
  }
  const samples=Array.from({length:2801},(_,i)=>{
    const y=Math.max(horizon,i/4);
    return [edge(y,1),edge(y,2)];
  });
  function projectX(y,lane) {
    const [left,right]=samples[Math.max(0,Math.min(2800,Math.round(y*4)))];
    return left+(right-left)*(.5+lane*.5);
  }
  function runnerX(y,lane){
    if(y>=0)return projectX(projectY(y),lane);
    const u=progress(y),end=projectX(132,lane);
    // Join the surveyed kerb tangent, fanning out from one distant turn.
    const control=end+24*(end-projectX(136,lane))/4;
    return 348*(1-u)**2+2*control*u*(1-u)+end*u*u;
  }
  function depthRate(y,lane){
    if(y>=0)return .71+.68*Math.min(1,y/700);
    // Normalize by the length of the projected stride including foot height.
    const dx=runnerX(y+1,lane)-runnerX(y,lane);
    const dy=projectY(y+1)-projectY(y)+42*(bodyScale(y+1)-bodyScale(y));
    const rate=(.30+.44*progress(y))/Math.hypot(dx,dy);
    const join=Math.min(1,-y/8);
    return .71+(rate-.71)*join;
  }
  // Distance in race-pace units. The outside lane sweeps much farther
  // across the screen than the inside lane at the same world depth.
  const approachCost=new Map();
  function travelCost(lane){
    if(!approachCost.has(lane)){
      let cost=0;
      for(let y=-approachLength;y<0;y++)cost+=1/depthRate(y,lane);
      approachCost.set(lane,cost);
    }
    return approachCost.get(lane);
  }
  function makePack(){
    return Array.from({length:6},(_,i)=>({x:-3-i*11,row:1+(7*i)%11,phase:i/6}));
  }
  function movePack(pack,dt,pace,open){
    for(const [i,a] of pack.entries()){
      const room=Math.max(0,(i?pack[i-1].x-8:gateX)-a.x);
      const dx=Math.min(room,dt*pace*(open ? .42 : Math.min(.34,room*.025)));
      a.x+=dx;
      a.phase=(a.phase+dx/8+dt*.62)%1;
    }
  }
  function takeLeader(pack){
    const first=pack.shift();
    pack.push({...first,x:Math.min(-60,pack[pack.length-1].x-10)});
    return first.row;
  }
  return {horizon,bodyScale,projectY,projectX,runnerX,depthRate,travelCost,makePack,movePack,takeLeader,gateX,approachLength};
}
if(typeof module!=='undefined' && module.exports)module.exports=createLondonTrack;

// Regent Street. All anchors are in the existing 390 x 700 race coordinates.
function createLondonScene({ctx, images, festivalMotion, festivalTime}) {
  const {sin, cos, PI} = Math;
  const streetArt = images.london_street;
  const team = images.london_team;
  const fans = images.london_crowd;
  const fish = images.london_fish;

  function line(ctx,x, y, u, v, color, width) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(u,v);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  const {horizon,bodyScale,projectY,projectX,runnerX,depthRate,travelCost,makePack,movePack,takeLeader,gateX,approachLength}=createLondonTrack();
  function drawPack(pack){
    if(!pack)return;
    for(let i=pack.length-1;i>=0;i--){
      const {row,x,phase}=pack[i],u=Math.max(0,1+x/60);
      const sheet=images['run'+row],w=sheet.naturalWidth/8,h=w*4/3;
      const z=(.052+.088*u*u)*112/236;
      ctx.save();
      ctx.globalAlpha*=Math.min(1,3*u);
      ctx.translate(396-48*u,92+16*u*u+Math.sin(PI*u)*((row%3)-1)*3);
      ctx.scale(z,z);
      ctx.drawImage(sheet,Math.floor(phase*8)*w,0,w,h,-96,-249,192,256);
      ctx.restore();
    }
  }
  // Keep only the current sky wash. All flags, spectators and lanterns
  // still move independently over this static full-resolution plate.
  let plate,plateMode;
  function backdrop(mode) {
    const {width,height}=ctx.canvas;
    if (!plate || plate.canvas.width!==width || plate.canvas.height!==height) {
      plate=surface(width,height);
      plate.setTransform(width/390,0,0,height/700,0,0);
      plateMode=null;
    }
    if (plateMode!==mode) {
      paintBackdrop(plate,mode);
      plateMode=mode;
    }
    ctx.drawImage(plate.canvas,0,0,390,700);
  }
  function paintBackdrop(ctx,mode) {
    ctx.drawImage(streetArt,0,235,841,1475,0,0,390,700);
    ctx.fillStyle = ['#d2edff1f','#fa657226','#08073498'][mode];
    ctx.fillRect(0,0,390,700);
    if (mode) {
      const wash = ctx.createLinearGradient(0,0,220,112);
      wash.addColorStop(0,mode===2?'#ff8a3899':'#ffb24291');
      wash.addColorStop(1,'#ff6f5000');
      ctx.fillStyle = wash;
      ctx.fillRect(0,0,390,540);
    }
    if(mode) {
      const sky=ctx.createLinearGradient(0,0,0,132);
      sky.addColorStop(0,mode===2?'#080b2dea':'#54245094');
      sky.addColorStop(1,'transparent');
      ctx.fillStyle=sky;
      ctx.fillRect(0,0,390,132);
    }
    ctx.fillStyle = '#fff7eb';
    ctx.fill(dashes);
  }

  const dashes = new Path2D();
  for(const lane of [-1/3,1/3]) {
    const depth=n=>horizon+79*(Math.pow(1.115,n)-1);
    for(let n=1;depth(n-.23)<700;n++) {
      const y=depth(n-.23), z=depth(n+.23);
      const w=.48+Math.sqrt((y-horizon)/610)*1.25;
      dashes.moveTo(projectX(y,lane)-w,y);
      for(let j=1;j<=6;j++){
        const v=y+(z-y)*j/6;
        dashes.lineTo(projectX(v,lane)-w,v);
      }
      for(let j=6;j>=0;j--){
        const v=y+(z-y)*j/6;
        dashes.lineTo(projectX(v,lane)+w,v);
      }
      dashes.closePath();
    }
  }

  // Construct a 2:1 Union Flag with counterchanged saltires.
  const cloth = document.createElement('canvas');
  cloth.width = 240;
  cloth.height = 120;
  const f = cloth.getContext('2d');
  f.fillStyle = '#122e75';
  f.fillRect(0,0,240,120);
  const red = '#e7193b';
  for (const [color,width] of [['white',24],[red,8]]) {
    f.strokeStyle = color;
    f.lineWidth = width;
    for (const [x,y] of [[0,0],[0,120],[240,0],[240,120]]) {
      const offset = color===red ? (x===0?4.47:-4.47) : 0;
      f.beginPath();
      f.moveTo(x,y+offset);
      f.lineTo(120,60+offset);
      f.stroke();
    }
  }
  for (const [color,w] of [['white',20],[red,12]]) {
    f.fillStyle = color;
    f.fillRect(120-w,0,2*w,120);
    f.fillRect(0,60-w,240,2*w);
  }

  // A flag further up the street receives less of the warm shop light.
  // Tint the texture once, then reuse it through all of the cloth bends.
  const clothAtDepth=[.38,.27,.14,0].map(shade=>{
    const c=surface(240,120);
    c.drawImage(cloth,0,0);
    const tint=c.createLinearGradient(0,0,0,120);
    tint.addColorStop(0,'rgba(255,195,118,.18)');
    tint.addColorStop(.45,'rgba(70,20,48,.06)');
    tint.addColorStop(1,'rgba(29,8,42,.35)');
    c.fillStyle=tint;
    c.fillRect(0,0,240,120);
    c.fillStyle='rgba(16,17,54,'+shade+')';
    c.fillRect(0,0,240,120);
    return c.canvas;
  });

  // The pole and the fly have different periods. A shared breeze runs down
  // the street while each spectator chooses their own reach and cadence.
  function flag(ctx,x,y,width,phase,amp,depth,t,near) {
    // The foreground pole rises from the grandmother's hand to the
    // front of the supply table. Its fly passes over the apron and legs.
    const pole = near ? 91 : width*(.86+.21*cos(depth*3.7));
    const angle = near ? .22+.102*amp*sin(phase*.83) :
      -.15+.25*sin(depth*.61)+amp*(.24*sin(phase)+.13*sin(phase*.63));
    const wind = phase*1.36+.53*sin(t*2.4-depth*.024);
    const h = width*(near ? .61 : .53);
    const fabric=clothAtDepth[near?3:depth>210?2:depth>162?1:0];
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    line(ctx,0,3,0,-pole,'#78401f',width*.029);
    line(ctx,-.4,3,-.4,-pole,'#ffd88f',width*.014);
    ctx.translate(0,-pole);
    // Let the cloth trail the pole instead of rotating the entire flag.
    if (near) {
      ctx.fillStyle='#ffdf91';
      ctx.beginPath();
      ctx.arc(0,-1,2.1,0,2*PI);
      ctx.fill();
    }
    ctx.transform(1,near ? -.54 : -.56*sin(angle),0,1,0,0);
    const count = width>70 ? 32 : 15;
    const span = width*(.85+.13*amp*cos(phase-.8));
    const dx = span/count;
    const heightAt = u => h*u*(near ?
      amp*(.12*sin(wind-u*7.8)+.115*sin(phase-u*2)) :
      .12+amp*(.26*sin(wind-u*7.8)+.42*sin(phase-u*2)));
    let dy = 0;
    for (let i=0; i<count; i++) {
      const u = i/count;
      const p = wind-u*7.8;
      const next = heightAt((i+1)/count);
      ctx.save();
      ctx.transform(1,(next-dy)/dx,0,1,i*dx,dy);
      ctx.drawImage(fabric,i*240/count,0,240/count,120,0,0,dx+.45,h);
      ctx.fillStyle = cos(p)>0 ? 'rgba(255,231,178,'+(near ? .33 : .15)*cos(p)+')' :
        'rgba(27,7,48,'+(-.43*cos(p))+')';
      ctx.fillRect(0,0,dx+.1,h);
      ctx.restore();
      dy = next;
    }
    ctx.restore();
  }

  // The four illustrated adults appear once each. Keep the foreground
  // flag bearer separate for the moving runner mask and table overlap.
  const neighbours=[[74,220,60,3,29],[60,238,63,1,0],[42,261,69,0,0]];
  const leftFan=[19,462,86,2,102];

  // The small flags share the large flag's fabric and light falloff.
  // Undo the hand scale so the cloth width is measured in street pixels.
  function handFlag(c,person,phase,t,heat){
    if(heat<person.flagHeat)return;
    c.save();
    const unit=216/(person.h*2.3);
    c.scale(unit,unit);
    flag(c,0,0,person.width,phase,1,person.y,t,false);
    c.restore();
  }
  function fan(ctx,i,person,mode,t,amp,hit) {
    const [x,y,h,row,size] = person;
    const phase = t*(2.3+.64*cos(3.94*i))+i*2.39;
    const waving = mode===2 ? size>0 : mode===1 && (person===leftFan || row===3);
    // Independent bursts, with a planted pause between hops.
    const period=1.31+.53*sin(19.3*i+1);
    const air=.255+.034*cos(8.2*i);
    let elapsed=(t+period*(.5+.49*sin(73.7*i+4)))%period;
    if (i%3===1 && elapsed>air+.13) elapsed-=air+.13;
    const active=mode===2 && person!==leftFan && i%5!==3;
    const u=active ? Math.min(1,elapsed/air) : 1;
    const jump=amp*4*u*(1-u);
    const land=active && elapsed>=air && elapsed<air+.08 ?
      sin(PI*(elapsed-air)/.08) : 0;
    const cheer = hit>.1+(i%5)*.13;
    const clap = sin(phase*2.4);
    const beat = (t*(1.48+.09*row)+i*.29)%1;
    // Hands down -> clap -> arms up -> clap. Avoid a static row of
    // raised arms during a long combo at either light level.
    const cycle=(t*(.77+.19*cos(i*4.1))+i*1.63)%4;
    let col;
    if (!mode) {
      col = cycle<.84 ? 0 : cycle<2.2 ? (clap>-.42?1:0) : cycle<3.1 ? 2 : 1;
      if (cheer && i%3!==0) col=2;
    } else {
      // Alternate claps and a wider arm sweep instead of holding the
      // same cheer pose throughout a fast string of hits.
      col = beat<.42 ? 1 : beat<.79 || cheer ? 2 : 0;
      if (jump>.48) col=3;
    }
    if (waving) col=2;
    const feet = y-h*(.103+.023*sin(i*5))*jump;
    const height = h*(1+amp*(.012*cos(phase*2)-.042*land));
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(h,h*.23);
    ctx.fillStyle = 'rgba(28,14,41,'+(.38-.21*jump)+')';
    ctx.beginPath();
    ctx.arc(0,0,.19,0,2*PI);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(x,feet);
    ctx.rotate(amp*(person===leftFan ? .038 : waving ? .13 : .075)*sin(phase));
    ctx.drawImage(fans,col*192+27,row*192,138,192,-height*.36,-height,height*.72,height*1.04);
    if (waving) {
      const width = mode===1 ? size*(person===leftFan ? .90 : .76) : size;
      flag(ctx,height*.18,-height*.91,width,phase,amp,y,t,person===leftFan);
    }
    ctx.restore();
  }

  function surface(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas.getContext('2d');
  }

  // Bake a soft transverse falloff into each shaft once. Both ends also
  // fade along its length so the shaft merges into the pool without a seam.
  function shaft(color) {
    const c=surface(160,256);
    for (let y=0;y<256;y++) {
      const v=y/256;
      const r=4+76*v;
      const g=c.createLinearGradient(80-r,0,80+r,0);
      g.addColorStop(0,color+'00');
      g.addColorStop(.22,color+'49');
      g.addColorStop(.5,color+'ed');
      g.addColorStop(.78,color+'49');
      g.addColorStop(1,color+'00');
      c.fillStyle=g;
      c.globalAlpha=(1-.44*v)*Math.min(1,v*25,(1-v)*6);
      c.fillRect(0,y,160,1);
    }
    return c.canvas;
  }

  // Brackets are fixed on the façades. Only the illuminated footprint moves.
  const lamps=[
    [398,65,257,198,'#4de2ff'],[25,108,218,287,'#ff4d97'],
    [402,176,197,382,'#ffbc63'],[390,288,110,508,'#897aff'],
    [18,373,138,507,'#18ebce'],[410,300,71,617,'#ff56bc']
  ];
  const beams=new Map(),pools=new Map();
  function poolTexture(color) {
    if (!pools.has(color)) {
      const c=surface(160,160);
      const pool=c.createRadialGradient(80,80,0,80,80,80);
      pool.addColorStop(0,color+'fa');
      pool.addColorStop(.33,color+'c4');
      pool.addColorStop(.63,color+'55');
      pool.addColorStop(1,color+'00');
      c.fillStyle=pool;
      c.fillRect(0,0,160,160);
      pools.set(color,c.canvas);
    }
    return pools.get(color);
  }
  // Use the same boundary as the backdrop scanlines.
  const road=new Path2D();
  for(let y=horizon;y<=700;y++)road.lineTo(projectX(y,-1),y);
  for(let y=700;y>=horizon;y--)road.lineTo(projectX(y,1),y);
  road.closePath();
  // Blend broad, soft beams at logical resolution. Each depth layer now
  // needs a single screen blend on the high-DPI surface.
  let wash;
  function lights(t,amp,hit,shafts) {
    if (!wash) wash=surface(390,700);
    wash.clearRect(0,0,390,700);
    paintLights(wash,t,amp,hit,shafts);
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=amp<1?.45:1;
    ctx.drawImage(wash.canvas,0,0,390,700);
    ctx.restore();
  }
  function paintLights(ctx,t,amp,hit,shafts) {
    ctx.save();
    if (!shafts) ctx.clip(road);
    ctx.globalCompositeOperation='screen';
    lamps.forEach((lamp,i)=>{
      const [from,top,mx,my,color]=lamp;
      const p=t*(.79+i*.062)+i*2.6;
      const x=mx+amp*(32+my*.096)*cos(p);
      const y=my+amp*50*sin(p*1.41);
      const r=42+my*.069;
      const intensity=.82+.1*sin(p)+.08*hit;
      if (shafts) {
        const distance=Math.hypot(x-from,y-top);
        ctx.save();
        ctx.translate(from,top);
        ctx.rotate(Math.atan2(from-x,y-top));
        ctx.globalAlpha=.59*intensity;
        if (!beams.has(color)) beams.set(color,shaft(color));
        ctx.drawImage(beams.get(color),-r,0,r*2,distance);
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.12*amp*sin(p));
      ctx.scale(1,.34+amp*.08*sin(p));
      const pool=poolTexture(color);
      ctx.globalAlpha=intensity;
      ctx.drawImage(pool,-r,-r,2*r,2*r);
      ctx.globalAlpha=.24*intensity;
      ctx.scale(1.45,2.2);
      ctx.drawImage(pool,-r,-r,2*r,2*r);
      ctx.restore();
    });
    ctx.restore();
  }

  // The painted fish is almost solid, including its gauze tail. Build the
  // transmission map in fish coordinates once, independent of passing runners.
  function fishMesh(art,frame) {
    const {width,data}=frame;
    for (let x=0;x<width;x++) {
      // The mesh opens up at the narrow root of the tail.
      const tail=Math.max(0,Math.min(1,(x/width-.44)/.14));
      const head=Math.max(0,Math.min(1,(.24-x/width)/.12));
      const base=.26+.12*head-.17*tail;
      for (let i=x*4;i<data.length;i+=width*4) {
        const light=data[i+1]+data[i+2]*.55;
        const glow=Math.max(0,Math.min(1,(light-162-38*tail)/134));
        // Leave the original feathered edges intact. Bright wire and LEDs
        // can obscure a runner even where the surrounding silk is sheer.
        data[i+3]*=base+(1-base)*glow*glow;
      }
    }
    art.putImageData(frame,0,0);
    return art.canvas;
  }

  // Find actual illuminated wire and scale highlights on the transparent
  // artwork. Cache them as a low-resolution bloom and chasing LED banks.
  function wireLights(image) {
    const w=image.width, h=image.height;
    const art=surface(w,h);
    art.drawImage(image,0,0);
    const frame=art.getImageData(0,0,w,h);
    const pixels=frame.data;
    const halo=surface(Math.ceil(w/8),Math.ceil(h/8));
    const banks=Array.from({length:6},()=>new Path2D());
    const spacing=image===fish ? 7 : 10;
    for (let y=0;y<h;y+=spacing) {
      for (let x=0;x<w;x+=spacing) {
        let best=0, sx=0, sy=0;
        for (let b=y;b<Math.min(y+spacing,h);b++) {
          for (let a=x;a<Math.min(x+spacing,w);a++) {
            const i=(b*w+a)*4;
            const value=(pixels[i+1]+pixels[i+2]*.55)*pixels[i+3]/255;
            if (value>best) {best=value;sx=a;sy=b;}
          }
        }
        if (best<286) continue;
        const bank=banks[Math.floor((image===fish?sx:Math.abs(sx-w/2))/34)%6];
        const radius=spacing*(best>365 ? .23 : .147);
        bank.moveTo(sx+radius,sy);
        bank.arc(sx,sy,radius,0,2*PI);
        halo.fillStyle='#ff7d1522';
        halo.beginPath();
        halo.arc(sx/8,sy/8,1.65,0,2*PI);
        halo.fill();
      }
    }
    const texture=image===fish ? fishMesh(art,frame) : image;
    // Rasterise these thousands of tiny bulbs once. Only the brightness
    // of each circuit changes while the lantern moves.
    const circuits=banks.map(bank=>{
      const c=surface(Math.ceil(w/2),Math.ceil(h/2));
      c.scale(c.canvas.width/w,c.canvas.height/h);
      c.fillStyle='#fff8cb';
      c.fill(bank);
      return c.canvas;
    });
    const light=surface(circuits[0].width,circuits[0].height);
    return {texture,halo:halo.canvas,circuits,light};
  }

  const lanterns=new Map();
  // Run expensive wire detection separately for each lantern before
  // Inferno. An immediate start still uses the same lazy path below.
  let warming=false;
  function prepare() {
    if (warming || lanterns.size===2) return;
    warming=true;
    const pending=[images.london_angel,fish];
    const next=()=>{
      const image=pending.shift();
      if (image.naturalWidth && !lanterns.has(image)) lanterns.set(image,wireLights(image));
      if (pending.length) schedule();
      else warming=false;
    };
    const schedule=()=>window.requestIdleCallback ? requestIdleCallback(next,{timeout:500}) : setTimeout(next,100);
    schedule();
  }
  function lantern(ctx,image,x,y,w,h,t,hit) {
    if (!lanterns.has(image)) lanterns.set(image,wireLights(image));
    const {texture,halo,circuits,light}=lanterns.get(image);
    // Combine the six LED circuits before rotating the lantern. Blending
    // six large rotated masks over the near crowd is costly on phones.
    light.clearRect(0,0,light.canvas.width,light.canvas.height);
    light.globalCompositeOperation='lighter';
    light.globalAlpha=.59+.11*sin(t*2)+.12*hit;
    light.drawImage(halo,0,0,light.canvas.width,light.canvas.height);
    circuits.forEach((bank,i)=>{
      light.globalAlpha=.3+.7*(.5+.5*cos(t*4-i*PI/3))**3;
      light.drawImage(bank,0,0);
    });
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w/image.width,h/image.height);
    ctx.globalAlpha=image===fish ? 1 : .94;
    ctx.drawImage(texture,0,0);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=1;
    ctx.drawImage(light.canvas,0,0,image.width,image.height);
    ctx.globalAlpha=(image===fish ? .21 : .46)+.09*sin(t*2);
    ctx.drawImage(texture,0,0);
    ctx.restore();
  }

  function canopy(t,amp,hit) {
    ctx.save();
    const sway=amp*sin(t*1.35);

    // Warm festoons and the angel occupy the far end of Regent Street.
    for (const start of [18,44]) {
      ctx.beginPath();
      ctx.moveTo(175,start-19);
      ctx.quadraticCurveTo(283,start+36,390,start-19);
      ctx.strokeStyle='#efbb7888';
      ctx.lineWidth=.8;
      ctx.stroke();
      for(let j=0;j<=46;j++) {
        const u=j/46;
        ctx.fillStyle=sin(t*3-j*.5)>.3?'#fff5ba':'#ffad4b';
        ctx.beginPath();
        ctx.arc(175+215*u,start-19+110*u*(1-u),.85,0,2*PI);
        ctx.fill();
      }
    }
    lantern(ctx,images.london_angel,179,12+2*sway,219,89,t,hit);
    ctx.restore();
  }

  function goldfish(ctx,t,amp,hit) {
    // Near the lens: the head glides low over the centre lane. The long
    // translucent tail sweeps out past the right edge of the screen.
    const sway=amp*sin(t*.98);
    ctx.save();
    ctx.translate(24+16*sway,452+amp*16*cos(t*1.11));
    ctx.rotate(-.43+.053*sway);
    lantern(ctx,fish,0,0,402,222,t,hit);
    ctx.restore();
  }

  function flecks(mode,t) {
    ctx.save();
    for (let i=0; i<(mode===2?68:28); i++) {
      const y=(i*59+t*(27+i%7*5))%640;
      const x=projectX(y,-1)-4+(i%5)*12+12*sin(t*2+i);
      ctx.fillStyle=mode===2 ? (i%2?'#ffda74':'#fffefa') : ['#e82845','#ffcf67','#3ae3ef'][i%3];
      ctx.fillRect(x,y,1.8,mode===2?1.8:3.8*cos(i+t*5));
    }
    ctx.restore();
  }

  function festival(game) {
    const mode=game.inferno?2:game.fever?1:0;
    const motion=festivalMotion();
    const amp=motion==='off' ? 0 : (motion==='gentle' ? .36 : 1);
    const t=amp ? festivalTime(game) : 0;
    const hit=amp*Math.min(1,(game.cheerFlash||0)*1.4);
    return {mode,t,amp,hit};
  }

  function street(game) {
    const {mode,t,amp,hit}=festival(game);
    ctx.save();
    backdrop(mode);
    if (mode===2) {
      canopy(t,amp,hit);
      lights(t,amp,hit,false);
    }
    if (!game.bonus) {
      for (let i=0;i<neighbours.length;i++)fan(ctx,i+10,neighbours[i],mode,t,1,hit);
      if (!mode) fan(ctx,15,leftFan,mode,t,1,hit);
    }
    if (mode && amp) flecks(mode,t);
    ctx.restore();
  }

  // Only the opaque flag needs clearance around faces. Finish its mask
  // before painting the translucent lantern, then draw bibs above both.
  let front;
  function foreground(game,poses,aspect) {
    const {mode,t,amp,hit}=festival(game);
    if (!mode) return;
    if (mode===2) lights(t,amp,hit,true);
    if (!front) front=surface(780,1400);
    front.setTransform(2,0,0,2,0,0);
    front.clearRect(0,0,390,700);
    fan(front,15,leftFan,mode,t,1,hit);

    front.save();
    front.globalCompositeOperation='destination-out';
    for (const {x,y,scale} of poses) {
      front.save();
      // Shield the face and chest. Let the cloth actually sweep across
      // the shins so a runner cannot appear to be riding the flag.
      front.translate(x,y-28*scale);
      front.scale(53*scale*aspect+9,61*scale+10);
      const fade=front.createRadialGradient(0,0,0,0,0,1);
      fade.addColorStop(0,'#000e');
      fade.addColorStop(.48,'#000d');
      fade.addColorStop(.73,'#0008');
      fade.addColorStop(1,'#0000');
      front.fillStyle=fade;
      front.fillRect(-1,-1,2,2);
      front.restore();
    }
    front.restore();
    if (mode===2) goldfish(front,t,amp,hit);
    ctx.drawImage(front.canvas,0,0,390,700);
  }

  // Atlas source is 75% of the painted 1536x1024 master. Crop each
  // extended forearm separately and rotate it at the elbow. The held
  // supply follows the very same rotation through the release frame.
  const turn = [0,-.12,-.28,-.16,.19,.33,.14,0];
  function palm(row,frame) {
    const a=turn[frame];
    const dx = row%2 ? 22 : 21;
    return [148+dx*cos(a)+32*sin(a),90+dx*sin(a)-32*cos(a)];
  }
  function volunteer(c,row,frame) {
    const x=[0,450,916][row>>1]*.75;
    const y=(row%2)*384;
    c.save();
    c.translate(-135,-231);
    c.scale(.45,.45);
    const draw = () => c.drawImage(team,x,y,372,384,0,0,496,512);
    if (!turn[frame]) {
      draw();
    } else {
      const arm = new Path2D('M369 209L382 145L469 122L465 203L398 216Z');
      const body = new Path2D(arm);
      body.rect(0,0,496,512);
      c.save();
      c.clip(body,'evenodd');
      draw();
      c.restore();
      c.translate(382,201);
      c.rotate(turn[frame]);
      c.translate(-382,-201);
      c.clip(arm);
      draw();
    }
    c.restore();
  }
  return {prepare,street,handFlag,foreground,volunteer,palm,projectX,projectY,runnerX,bodyScale,depthRate,travelCost,approachLength,gateX,makePack,movePack,takeLeader,drawPack};
}
