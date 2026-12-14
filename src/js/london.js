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

  // Register the painted kerb to the Tokyo lanes once, not on every frame.
  let pavement;
  function backdrop(mode) {
    if (!pavement) {
      pavement = document.createElement('canvas');
      pavement.width = 780;
      pavement.height = 1400;
      const c = pavement.getContext('2d');
      for (let y=0; y<1400; y++) {
        const edge = Math.max(0, Math.round(720 - y * .68));
        const kerb = Math.max(0, Math.round(568 - y * .51));
        if (kerb) c.drawImage(streetArt,0,y,Math.max(1,edge),1,0,y,kerb,1);
        c.drawImage(streetArt,edge,y,780-edge,1,kerb,y,780-kerb,1);
      }
    }
    ctx.drawImage(pavement,0,0,390,700);
    ctx.fillStyle = ['#d2edff1f','#fa657226','#08073498'][mode];
    ctx.fillRect(0,0,390,700);
    if (mode) {
      const wash = ctx.createLinearGradient(0,0,220,112);
      wash.addColorStop(0,mode===2?'#ff8a3899':'#ffb24291');
      wash.addColorStop(1,'#ff6f5000');
      ctx.fillStyle = wash;
      ctx.fillRect(0,0,390,540);
    }
    ctx.fillStyle = '#fff7eb';
    ctx.fill(dashes);
  }

  const dashes = new Path2D();
  for (const [a,b] of [[316,44],[350,228]]) {
    const depth = i => 350*(3**(i/20)-1);
    for (let n=0; n<=20; n++) {
      const y = depth(n-.24), z = depth(n+.24);
      const x = a+(b-a)*y/700, u = a+(b-a)*z/700;
      const w = .72+y/590;
      dashes.moveTo(x-w,y);
      dashes.lineTo(x+w,y);
      dashes.lineTo(u+w,z);
      dashes.lineTo(u-w,z);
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

  // The pole and the fly have different periods. A shared breeze runs down
  // the street while each spectator chooses their own reach and cadence.
  function flag(ctx,x,y,width,phase,amp,id,t) {
    // The near poles have to clear the table and stay in the spectators' hands.
    const pole = id===15 ? 44 : id===16 ? 118 : width*(.86+.21*cos(id*5.3));
    const angle = id===15 ? .13+.19*amp*sin(phase*.83) :
      id===16 ? .31+.28*amp*sin(phase*.84) :
      .17+.36*sin(id*3.51)+amp*(.31*sin(phase)+.15*sin(phase*.63));
    const wind = phase*1.36+.53*sin(t*2.4-id*.34);
    const h = width*.51;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    line(ctx,0,3,0,-pole,'#78401f',width*.029);
    line(ctx,-.4,3,-.4,-pole,'#ffd88f',width*.014);
    ctx.translate(0,-pole);
    // Let the cloth trail the pole instead of rotating the entire flag.
    ctx.transform(1,-.56*sin(angle),0,1,0,0);
    const count = width>70 ? 32 : 15;
    const span = width*(.85+.13*amp*cos(phase-.8));
    const dx = span/count;
    const heightAt = u => h*u*(.12+amp*(.26*sin(wind-u*7.8)+.42*sin(phase-u*2)));
    let dy = 0;
    for (let i=0; i<count; i++) {
      const u = i/count;
      const p = wind-u*7.8;
      const next = heightAt((i+1)/count);
      ctx.save();
      ctx.transform(1,(next-dy)/dx,0,1,i*dx,dy);
      ctx.drawImage(cloth,i*240/count,0,240/count,120,0,0,dx+.45,h);
      ctx.fillStyle = cos(p)>0 ? 'rgba(255,231,178,'+.24*cos(p)+')' :
        'rgba(27,7,48,'+(-.36*cos(p))+')';
      ctx.fillRect(0,0,dx+.1,h);
      ctx.restore();
      dy = next;
    }
    ctx.restore();
  }

  // [feet x, feet y, height, atlas row, cloth width, arrives in Normal].
  // Deliberate gaps keep the phone box, staff's palm and table visible.
  const crowd = [
    [237,75,35,1,21],[226,89,39,2,0],[219,107,41,0,43,true],
    [202,124,43,3,0],[196,141,50,1,26,true],[177,156,49,0,0],
    [158,169,51,2,38],[144,183,53,3,0,true],[122,199,58,1,81],
    [92,207,60,0,0,true],[74,221,61,3,33],[59,242,67,1,0,true],
    [39,266,73,0,77,true],[17,285,78,2,0],
    [111,184,49,3,29,true]
  ];
  const backRow = [
    [215,94,34,3,13],[180,117,41,2,23],[158,136,46,1,61],
    [136,161,48,0,0],[99,177,52,3,31],[73,196,60,2,68],
    [44,227,58,1,22],[22,247,63,0,56]
  ];

  // The booth is baked into the pavement. Leave its footprint empty.
  // Interleave both rows by ground contact, independent of the jump cycle.
  const leftFan=[21,475,89,2,72];
  const rightFan=[373,735,136,1,134];
  const rows = crowd.map((person,i)=>({person,i}))
    .concat(backRow.map((person,j)=>({person,i:17+j})))
    .sort((a,b)=>a.person[1]-b.person[1]);
  const feverFlags=new Set([4,8,12,14,15]);
  function fan(ctx,i,person,mode,t,amp,hit,side=1) {
    const [x,y,h,row,size] = person;
    const phase = t*(2.3+.64*cos(3.94*i))+i*2.39;
    const waving = mode===2 ? size>0 : mode===1 && feverFlags.has(i);
    const beat = (t*(.88+.06*sin(i*4))-y*.002+2)%2;
    const jump = mode===2 && amp ? Math.max(0,sin(PI*Math.min(1,beat*2))) : 0;
    const cheer = hit>.1+(i%5)*.13;
    const clap = sin(phase*2.4);
    // Hands down -> clap -> arms up -> clap. Avoid a static row of
    // raised arms during a long combo, including on reduced-motion phones.
    const cycle=(t*(.77+.19*cos(i*4.1))+i*1.63)%4;
    let col;
    if (!mode) {
      col = cycle<.84 ? 0 : cycle<2.2 ? (clap>-.42?1:0) : cycle<3.1 ? 2 : 1;
      if (cheer && i%3!==0) col=2;
    } else {
      col = clap>.18 || (cheer && sin(phase)>0) ? 2 : 1;
      if (jump>.48) col=3;
    }
    if (waving) col=2;
    const feet = y-h*.105*jump;
    const height = h*(1+amp*(.024*cos(phase*2)+.035*hit));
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
    ctx.scale(side,1);
    ctx.rotate(amp*(i>=15 && i<=16 ? .055 : waving ? .13 : .075)*sin(phase));
    ctx.drawImage(fans,col*192+27,row*192,138,192,-height*.36,-height,height*.72,height*1.04);
    if (waving) {
      const width = mode===1 ? size*.76 : size;
      flag(ctx,height*.18,-height*.91,width,phase,amp,i,t);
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
      c.globalAlpha=(1-.62*v)*Math.min(1,v*25,(1-v)*6);
      c.fillRect(0,y,160,1);
    }
    return c.canvas;
  }

  // Brackets are fixed on the façades. Only the illuminated footprint moves.
  const lamps=[
    [398,65,257,198,'#4de2ff'],[25,108,218,287,'#ff4d97'],
    [402,176,197,382,'#ffbc63'],[-5,225,166,478,'#897aff'],
    [410,300,241,565,'#18ebce'],[-8,386,131,640,'#f356fc']
  ];
  const beams=new Map();
  // Use the same boundary as the backdrop scanlines.
  const road = new Path2D('M284 0H390V700H0V557Z');
  function lights(t,amp,hit) {
    ctx.save();
    ctx.clip(road);
    ctx.globalCompositeOperation='screen';
    lamps.forEach((lamp,i)=>{
      const [from,top,mx,my,color]=lamp;
      const p=t*(.79+i*.062)+i*2.6;
      const x=mx+amp*(32+my*.096)*cos(p);
      const y=my+amp*50*sin(p*1.41);
      const r=42+my*.069;
      const distance=Math.hypot(x-from,y-top);
      const intensity=.82+.1*sin(p)+.08*hit;
      ctx.save();
      ctx.translate(from,top);
      ctx.rotate(Math.atan2(from-x,y-top));
      ctx.globalAlpha=.69*intensity;
      if (!beams.has(color)) beams.set(color,shaft(color));
      ctx.drawImage(beams.get(color),-r,0,r*2,distance);
      ctx.restore();

      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.12*amp*sin(p));
      ctx.scale(1,.34+amp*.08*sin(p));
      const pool=ctx.createRadialGradient(0,0,0,0,0,r);
      pool.addColorStop(0,color+'fa');
      pool.addColorStop(.33,color+'c4');
      pool.addColorStop(.63,color+'55');
      pool.addColorStop(1,color+'00');
      ctx.globalAlpha=intensity;
      ctx.fillStyle=pool;
      ctx.fillRect(-r,-r,2*r,2*r);
      ctx.globalAlpha=.24*intensity;
      ctx.scale(1.45,2.2);
      ctx.fillRect(-r,-r,2*r,2*r);
      ctx.restore();
    });
    ctx.restore();
  }

  // Find actual illuminated wire and scale highlights on the transparent
  // artwork. Cache them as a low-resolution bloom and chasing LED banks.
  function wireLights(image) {
    const w=image.width, h=image.height;
    const art=surface(w,h);
    art.drawImage(image,0,0);
    const pixels=art.getImageData(0,0,w,h).data;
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
    return {halo:halo.canvas,banks};
  }

  const lanterns=new Map();
  function lantern(ctx,image,x,y,w,h,t,hit) {
    if (!lanterns.has(image)) lanterns.set(image,wireLights(image));
    const {halo,banks}=lanterns.get(image);
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w/image.width,h/image.height);
    ctx.globalAlpha=image===fish ? .36 : .94;
    ctx.drawImage(image,0,0);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=.59+.11*sin(t*2)+.12*hit;
    ctx.drawImage(halo,0,0,image.width,image.height);
    ctx.globalAlpha=(image===fish ? .12 : .46)+.09*sin(t*2);
    ctx.drawImage(image,0,0);
    ctx.fillStyle='#fff8cb';
    banks.forEach((bank,i)=>{
      ctx.globalAlpha=.3+.7*(.5+.5*cos(t*4-i*PI/3))**3;
      ctx.fill(bank);
    });
    ctx.restore();
  }

  function canopy(ctx,t,amp,hit) {
    ctx.save();
    const sway=amp*sin(t*1.35);
    const x=68+15*sway, y=395+amp*16*cos(t*1.11);
    // Warm festoons and the angel occupy the far end of Regent Street.
    for (const start of [58,87]) {
      ctx.beginPath();
      ctx.moveTo(0,start);
      ctx.quadraticCurveTo(180,start+37,390,start-37);
      ctx.strokeStyle='#efbb7888';
      ctx.lineWidth=.8;
      ctx.stroke();
      for(let j=0;j<=46;j++) {
        const u=j/46;
        ctx.fillStyle=sin(t*3-j*.5)>.3?'#fff5ba':'#ffad4b';
        ctx.beginPath();
        ctx.arc(360*u+30*u*u,start+74*u-111*u*u,1.2,0,2*PI);
        ctx.fill();
      }
    }
    lantern(ctx,images.london_angel,45,35+2*sway,344,113,t,hit);
    for (let i=0;i<3;i++) {
      ctx.save();
      ctx.translate(256+i*50,24+6*sin(i*4+t));
      ctx.rotate(.45*sin(t+i));
      ctx.scale(.78+.21*cos(3*t+i),1);
      ctx.fillStyle=['#ff68ad','#65ecff','#ffa643'][i];
      for (let j=0;j<2;j++) {
        ctx.scale(-1,1);
        ctx.beginPath();
        ctx.ellipse(4,-3,3,6,.85,0,2*PI);
        ctx.ellipse(3,3,2,4,-.7,0,2*PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // The nearer, life-size wire sculpture swings gently on its anchors.
    ctx.translate(x,y);
    ctx.rotate(-.28+.055*sway);
    line(ctx,74,43,-220,-245,'#ffd9973b',.65);
    line(ctx,295,22,515,-74,'#ffd9973b',.65);
    lantern(ctx,fish,0,0,383,163,t,hit);
    ctx.restore();
  }

  function flecks(mode,t) {
    ctx.save();
    for (let i=0; i<(mode===2?68:28); i++) {
      const y=(i*59+t*(27+i%7*5))%640;
      const x=280-.51*y+(i%5)*12+12*sin(t*2+i);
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
    if (mode===2) lights(t,amp,hit);
    for (const {person,i} of rows) {
      if (mode===2 || (i<crowd.length && (mode || person[5]))) fan(ctx,i,person,mode,t,amp,hit);
    }
    if (!mode) fan(ctx,15,leftFan,mode,t,amp,hit);
    if (mode && amp) flecks(mode,t);
    ctx.restore();
  }

  // Isolate the suspended lights and the two kerbside flag bearers. Only
  // this layer can fade over an athlete. The road and runner stay opaque.
  let front;
  function foreground(game,poses,aspect) {
    const {mode,t,amp,hit}=festival(game);
    if (!mode) return;
    if (!front) front=surface(780,1400);
    front.setTransform(2,0,0,2,0,0);
    front.clearRect(0,0,390,700);
    if (mode===2) canopy(front,t,amp,hit);
    fan(front,15,leftFan,mode,t,amp,hit);
    if (mode===2) fan(front,16,rightFan,mode,t,amp,hit,-1);

    front.save();
    front.globalCompositeOperation='destination-out';
    for (const {x,y,scale} of poses) {
      // Use the actual airborne pose, including overtakes and departures.
      front.save();
      // Shield the face and chest. Let the cloth actually sweep across
      // the shins so a runner cannot appear to be riding the flag.
      front.translate(x,y-28*scale);
      front.scale(53*scale*aspect+9,61*scale+10);
      const fade=front.createRadialGradient(0,0,0,0,0,1);
      fade.addColorStop(0,'#000');
      fade.addColorStop(.48,'#000');
      fade.addColorStop(.73,'#0008');
      fade.addColorStop(1,'#0000');
      front.fillStyle=fade;
      front.fillRect(-1,-1,2,2);
      front.restore();
    }
    front.restore();
    ctx.drawImage(front.canvas,0,0,390,700);
  }

  // Atlas source is 75% of the painted 1536x1024 master. Crop each
  // extended forearm separately and rotate it at the elbow. The held
  // supply follows the very same rotation through the release frame.
  const turn = [0,-.12,-.28,-.16,.19,.33,.14,0];
  function palm(row,frame) {
    const a=turn[frame];
    const dx = row%2 ? 17 : 16;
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
  return {street,foreground,volunteer,palm};
}
