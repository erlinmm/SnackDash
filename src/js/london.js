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

  // In the 390 x 700 portrait view the street crests below the angel.
  // Let the last stride continue past the edge at the regular exit speed.
  const horizon=130;
  const projectY=y=>y+(horizon+22)*Math.max(0,1-y/700);

  // Cache just the skyline. The angel and bulbs animate independently.
  const skylines=[];
  function skyline(mode) {
    if (skylines[mode]) return skylines[mode];
    const c=surface(780,340);
    c.scale(2,2);
    const sky=c.createLinearGradient(0,0,0,160);
    sky.addColorStop(0,['#4d87b4','#382344','#080e29'][mode]);
    sky.addColorStop(.78,['#fde6c6','#ef945d','#362458'][mode]);
    sky.addColorStop(1,'#906cad00');
    c.fillStyle=sky;
    c.beginPath();
    c.moveTo(169,0);
    c.bezierCurveTo(198,36,222,87,219,115);
    c.lineTo(198,160);
    c.lineTo(390,160);
    c.lineTo(390,0);
    c.fill();
    // Reuse the painted stone, windows and shop lights at a diminishing
    // scale around the bend. The horizon is lit by a receding line of lamps.
    c.save();
    c.clip();
    const haze=['#f7dfc7','#b86764','#151337'][mode];
    for (let x=205;x<390;x+=.5) {
      const d=Math.abs(309-x)/99;
      const h=12+d*d*63+4*sin(x*.18)+1.4*sin(x*.48);
      const u=16+(Math.sqrt(d)*720)%192;
      c.drawImage(streetArt,u,0,3,490-.62*u,x,horizon-h,.6,h);
      c.fillStyle=haze;
      c.globalAlpha=Math.max(.26,(mode===2 ? .91 : .83)-d*.45);
      c.fillRect(x,horizon-h,.6,h+1);
      c.globalAlpha=1;
    }
    const mist=c.createLinearGradient(0,90,0,157);
    mist.addColorStop(0,haze+'00');
    mist.addColorStop(.54,haze+'b0');
    mist.addColorStop(1,haze+'00');
    c.fillStyle=mist;
    c.fillRect(205,90,185,67);
    for (let i=-15;i<=14;i++) {
      if (Math.abs(i)<4) continue;
      const d=Math.abs(i)/15;
      const x=307+i*(2.1+4.7*d), y=horizon-3-21*d*d+1.4*sin(i*13.6);
      const r=.44+d*.91;
      line(c,x,y,x,horizon,'#26193799',r*.7);
      const glow=c.createRadialGradient(x,y,0,x,y,7*r);
      glow.addColorStop(0,'#ffb55188');
      glow.addColorStop(1,'#f55d2200');
      c.fillStyle=glow;
      c.fillRect(x-7*r,y-7*r,14*r,14*r);
      c.beginPath();
      c.arc(x,y,r,0,2*PI);
      c.fillStyle='#fff4c1';
      c.fill();
    }
    c.restore();
    skylines[mode]=c.canvas;
    return c.canvas;
  }

  // Register the painted kerb to the lanes once, not on every frame.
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
    ctx.drawImage(skyline(mode),0,0,390,170);
    ctx.fillStyle = '#fff7eb';
    ctx.fill(dashes);
  }

  const dashes = new Path2D();
  for (const [a,b] of [[316,44],[350,228]]) {
    const depth = i => 350*(3**(i/20)-1);
    for (let n=0; n<=20; n++) {
      const y = depth(n-.24), z = depth(n+.24);
      if (y<horizon) continue;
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

  // A flag further up the street receives less of the warm shop light.
  // Tint the texture once, then reuse it through all of the cloth bends.
  const clothAtDepth=[.55,.36,.18,0].map(shade=>{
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

  // [feet x, feet y, height, atlas row, cloth width, arrives in Normal].
  // Deliberate gaps keep the phone box, staff's palm and table visible.
  const crowd = [
    [211,132,22,1,16],[202,136,25,2,0],[192,139,28,0,29,true],
    [184,145,32,3,0],[176,150,35,1,23,true],[165,156,40,0,0],
    [151,165,43,2,34],[140,174,47,3,0,true],[119,186,51,1,57],
    [91,203,54,0,0,true],[74,220,60,3,33],[60,238,63,1,0,true],
    [42,261,69,0,72,true],[17,285,78,2,0],
    [104,192,51,3,32,true]
  ];
  const backRow = [
    [187,130,25,3,16],[166,139,34,2,22],[149,149,41,1,49],
    [136,161,48,0,0],[99,177,52,3,31],[73,196,60,2,68],
    [44,227,58,1,22],[22,247,63,0,56]
  ];

  // The booth is baked into the pavement. Leave its footprint empty.
  // Interleave both rows by ground contact, independent of the jump cycle.
  const leftFan=[19,462,86,2,102];
  const rows = crowd.map((person,i)=>({person,i}))
    .concat(backRow.map((person,j)=>({person,i:crowd.length+1+j})))
    .sort((a,b)=>a.person[1]-b.person[1]);
  const feverFlags=new Set([4,8,12,14]);
  function fan(ctx,i,person,mode,t,amp,hit) {
    const [x,y,h,row,size] = person;
    const phase = t*(2.3+.64*cos(3.94*i))+i*2.39;
    const waving = mode===2 ? size>0 : mode===1 && (person===leftFan || feverFlags.has(i));
    const beat = (t*(.88+.06*sin(i*4))-y*.002+2)%2;
    const jump = mode===2 && amp && person!==leftFan ? Math.max(0,sin(PI*Math.min(1,beat*2))) : 0;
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
  const beams=new Map();
  // Use the same boundary as the backdrop scanlines.
  const road = new Path2D('M'+(284-.51*horizon)+' '+horizon+'H390V700H0V557Z');
  function lights(t,amp,hit,shafts) {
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
    return {texture,halo:halo.canvas,banks};
  }

  const lanterns=new Map();
  function lantern(ctx,image,x,y,w,h,t,hit) {
    if (!lanterns.has(image)) lanterns.set(image,wireLights(image));
    const {texture,halo,banks}=lanterns.get(image);
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(w/image.width,h/image.height);
    ctx.globalAlpha=image===fish ? 1 : .94;
    ctx.drawImage(texture,0,0);
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=.59+.11*sin(t*2)+.12*hit;
    ctx.drawImage(halo,0,0,image.width,image.height);
    ctx.globalAlpha=(image===fish ? .21 : .46)+.09*sin(t*2);
    ctx.drawImage(texture,0,0);
    ctx.fillStyle='#fff8cb';
    banks.forEach((bank,i)=>{
      ctx.globalAlpha=.3+.7*(.5+.5*cos(t*4-i*PI/3))**3;
      ctx.fill(bank);
    });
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
    if (mode===2) {
      canopy(t,amp,hit);
      lights(t,amp,hit,false);
    }
    for (const {person,i} of rows) {
      if (mode===2 || (i<crowd.length && (mode || person[5]))) fan(ctx,i,person,mode,t,amp,hit);
    }
    if (!mode) fan(ctx,crowd.length,leftFan,mode,t,amp,hit);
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
    fan(front,crowd.length,leftFan,mode,t,amp,hit);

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
  return {street,foreground,volunteer,palm,projectY};
}
