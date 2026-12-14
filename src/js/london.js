// Regent Street. All anchors are in the existing 390 x 700 race coordinates.
// Render the festival before the athletes so even an entering four-digit bib
// is opaque, with no dependency on the position of a flag or light.
function createLondonScene({ctx, images, festivalMotion, festivalTime, reducedMotion}) {
  const {sin, cos, PI} = Math;
  const streetArt = images.london_street;
  const team = images.london_team;
  const fans = images.london_crowd;
  const fish = images.london_fish;

  function line(x, y, u, v, color, width) {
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

  // Rotate about the spectator's fist. Each strip responds later than
  // the preceding one. The free edge travels further than the hoist.
  function flag(x,y,length,phase,amplitude,side,opacity) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(side,1);
    ctx.rotate(.16 + .32*amplitude*sin(phase));
    const h = length*.5;
    line(0,7,0,-length,'#774223',length*.036);
    line(-.4,7,-.4,-length,'#ffd583',length*.019);
    ctx.translate(0,-length);
    ctx.globalAlpha=opacity;
    const count = length>65 ? 26 : 14;
    const span = length*(.84+.14*amplitude*cos(phase-.8));
    const dx = span/count;
    const heightAt = u => h*u*(.13+amplitude*(.23*sin(phase*1.65-u*7.8)+.39*sin(phase-u*2)));
    let dy = 0;
    for (let i=0; i<count; i++) {
      const u = i/count;
      const p = phase*1.65-u*7.8;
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

  // [feet x, feet y, height, spectator row, flag length]. The booth,
  // table and staff each have a gap in the line of spectators.
  const crowd = [
    [237,75,35,1,28],[225,91,38,2,0],[216,106,41,0,32],
    [207,122,44,3,0],[195,137,47,1,44],[183,155,50,0,0],
    [166,170,51,2,30],[149,181,51,3,0],[129,195,58,1,50],
    [110,210,60,0,0],[90,227,63,3,51],[69,242,68,1,0],
    [48,261,72,0,67],[23,282,78,2,0],[61,390,68,3,47],
    [15,464,92,2,79]
  ];
  function fan(i,x,y,h,row,size,mode,t,amp,hit,side=1,opacity=1) {
    const phase = t*(2.6+(i%5)*.23)+i*2.39;
    const waving = mode===2 ? size>0 : mode===1 && size>=50 && i%3!==1;
    const wave = (t*1.1-i*.055+2)%2;
    const jump = mode===2 && amp ? Math.max(0,sin(PI*Math.min(1,wave*2))) : 0;
    const cheering = hit>.08+(i%5)*.14 && (mode ? sin(phase)>0 : i%4===1);
    const clap = sin(phase*2.7);
    let col = mode===0 ? (clap>.84?1:0) : (clap>.15?2:1);
    if (cheering || waving) col=2;
    if (jump>.48 && !waving) col=3;
    const feet = y-h*amp*(.1*jump+.025*hit+.014*(1+sin(phase)));
    const lean = h*amp*.038*sin(phase);
    const height = h*(1+.028*amp*cos(phase*2));
    const cx = x+lean;
    ctx.save();
    ctx.translate(cx,feet);
    ctx.scale(side,1);
    ctx.drawImage(fans,col*192+27,row*192,138,192,-height*.36,-height,height*.72,height*1.04);
    ctx.restore();
    if (waving) {
      const grip = cx+side*height*.18;
      flag(grip,feet-height*.91,size,phase,amp,side,opacity);
    }
  }

  function lights(t,amp,hit) {
    ctx.save();
    ctx.globalCompositeOperation='screen';
    const colors=['#26d5ff','#ff269c','#ffb235','#5b47ff','#11e9b8','#ec43ff'];
    colors.forEach((color,i)=>{
      const p = t*(1.1+i*.09)+i*2.6;
      const y = 140+93*i+amp*48*sin(p);
      const x = 332-.29*y+amp*(32+y*.16)*cos(p*.83);
      const from = i%2 ? 404 : Math.max(-8,159-.37*y);
      const top = y-168;
      const r = 32+y*.068;
      const beam = ctx.createLinearGradient(from,top,x,y);
      beam.addColorStop(0,color+'b0');
      beam.addColorStop(1,color+'14');
      ctx.fillStyle=beam;
      ctx.beginPath();
      ctx.moveTo(from-2,top);
      ctx.lineTo(from+2,top);
      ctx.lineTo(x+r,y);
      ctx.lineTo(x-r,y);
      ctx.fill();
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(1,.28+amp*.09*sin(p));
      const pool = ctx.createRadialGradient(0,0,0,0,0,r);
      pool.addColorStop(0,color+'ed');
      pool.addColorStop(.73,color+'99');
      pool.addColorStop(1,color+'00');
      ctx.globalAlpha=.72+.25*hit;
      ctx.fillStyle=pool;
      ctx.fillRect(-r,-r,2*r,2*r);
      ctx.restore();
    });
    ctx.restore();
  }

  // Suspended wire angels and stained-glass butterflies above the far lane.
  function ornaments(t) {
    ctx.save();
    ctx.translate(315,19);
    ctx.fillStyle='#fff3be';
    ctx.beginPath();
    ctx.arc(0,-5,3,0,2*PI);
    ctx.fill();
    for (const side of [-1,1]) {
      ctx.scale(-1,1);
      for (let n=0;n<5;n++) {
        ctx.beginPath();
        ctx.moveTo(0,0);
        ctx.bezierCurveTo(19,-10+n*4,39,12+n*3,68-n*6,-12+n*4);
        ctx.strokeStyle=n%2?'#ffb043':'#fff1b7';
        ctx.lineWidth=1;
        ctx.setLineDash([1.8,1.2]);
        ctx.stroke();
      }
      line(0,0,4,15,'#ffe696',3);
      ctx.setLineDash([]);
    }
    ctx.restore();
    for (let i=0;i<3;i++) {
      ctx.save();
      ctx.translate(250+i*53,48+5*sin(i*4+t));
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

  function canopy(t,amp,hit) {
    const y = 54+amp*3*sin(t*1.7);
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ornaments(t);
    for (let i=0;i<2;i++) {
      const a=32+i*34;
      line(0,a,390,a-20,'#f5c18785',.7);
      for (let x=8;x<390;x+=10) {
        ctx.fillStyle = sin(x*.2-t*4)>.1?'#ffe594':'#ffb335';
        ctx.fillRect(x,a-x/19.5,2,2);
      }
    }
    for (const x of [201,259,332]) line(x,66-x/19.5,x,y+32,'#ffe2a7a0',.65);
    ctx.globalAlpha=.94+.06*hit;
    ctx.drawImage(fish,174,y,212,90);
    // A moving chase of amber lights along the rig.
    for (let j=0;j<28;j++) {
      const x=182+j*7;
      const r=1.1+.7*sin(j*.64-5*t);
      ctx.fillStyle='#ffe3a2';
      ctx.beginPath();
      ctx.arc(x,y+5+6*sin(j*PI/27),r,0,2*PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function street(game) {
    const mode=game.inferno?2:game.fever?1:0;
    const motion=festivalMotion();
    const amp=motion==='off'||(!mode && reducedMotion()) ? 0 : motion==='gentle' ? .36 : 1;
    const t=amp ? festivalTime(game) : 0;
    const hit=amp*Math.min(1,(game.cheerFlash||0)*1.4);
    ctx.save();
    backdrop(mode);
    if (mode===2) lights(t,amp,hit);
    // Stagger the second rank to keep the cheer wave out of lockstep.
    if (mode===2) {
      for (let j=0;j<8;j++) {
        const y=100+18*j;
        fan(24-j,237-y*.85,y,35+j*3,j%4,28+j*3,mode,t,amp,hit);
      }
    }
    crowd.forEach(([x,y,h,row,size],i)=>{
      if (mode || i%3===0 || i===15) fan(i,x,y,h,row,size,mode,t,amp,hit);
    });
    if (mode && amp) flecks(mode,t);
    if (mode===2) {
      canopy(t,amp,hit);
      // Preserve the body silhouette when a runner enters the near flag.
      let opacity=1;
      for (const runner of game.runners) {
        const distance=Math.hypot((game.runnerX(runner)-285)*.8,runner.y-476);
        opacity=Math.min(opacity,Math.max(.32,(distance-40)/90));
      }
      fan(16,375,711,138,1,116,mode,t,amp,hit,-1,opacity);
    }
    ctx.restore();
  }

  // Atlas source is 75% of the painted 1536x1024 master. Crop each
  // extended forearm separately and rotate it at the elbow. The held
  // supply follows the very same rotation through the release frame.
  const turn = [0,-.22,-.64,-.38,.19,.33,.14,0];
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
  return {street,volunteer,palm};
}
