// All measurements are in the shared 390 × 700 portrait world.
function createSeoulScene({ctx, images, firework, festivalTime, reducedMotion}) {
  const plates = [images.seoul_normal, images.seoul_fever, images.seoul_inferno];
  const costumes = [images.seoul_summer, images.seoul_sunset, images.seoul_night];
  // Match the two Tokyo dash trajectories. Perspective scales both paint
  // width and spacing. Start and finish with a visible partial dash.
  const marks = new Path2D();
  for (const [top, bottom] of [[316, 44], [350, 228]]) {
    const x = y => top + (bottom - top) * y / 700;
    const depth = n => 700 * (Math.pow(3, n / 20) - 1) / 2;
    for (let n = 0; n <= 20; n++) {
      const a = depth(n - .24), b = depth(n + .24);
      const w = .72 + depth(n) / 590;
      marks.moveTo(x(a)-w, a);
      marks.lineTo(x(a)+w, a);
      marks.lineTo(x(b)+w, b);
      marks.lineTo(x(b)-w, b);
      marks.closePath();
    }
  }

  const river = new Path2D('M0 167 L124 167 L69 230 L0 230 Z');
  const sky = new Path2D('M0 55 H215 L150 130 H0 Z');
  function ferry(t, night) {
    const x = 136 - (t * 6 + 98) % 165;
    ctx.save();
    ctx.translate(x, 192 + .7 * Math.sin(t * 2));
    for (let i=0; i<16; i++) {
      ctx.fillStyle = 'rgba(236,255,255,' + (.64-i*.038) + ')';
      ctx.fillRect(13+i*2, 2 + Math.sin(i+4*t)*.6 + i*.17, 4,.7);
      ctx.fillRect(13+i*2, 1 + Math.cos(i+3*t)*.4 - i*.18, 3,.5);
    }
    ctx.fillStyle = night ? '#9fc3e3' : '#fff9ea';
    ctx.fill(new Path2D('M-19 -2H18L15 2H-13Z M-15 -3L-12 -8H13V-3Z M-9 -9V-12H8L11 -9Z'));
    ctx.fillStyle = night ? '#ffcd68' : '#224b72';
    for(let j=-4;j<5;j++) {
      ctx.fillRect(j*2.8,-7,2,2.7);
      if(Math.abs(j)<3) ctx.fillRect(j*2.8,-11,2,1.6);
      if(night) ctx.fillRect(j*3,4+Math.cos(t*3+j),2,.9);
    }
    ctx.restore();
  }

  // Paint the silk, brass frame and halo once at double resolution.
  let silk, bloom;
  function pulse(t, seed) {
    return .77 + .17*Math.sin(3.7*t+seed) + .06*Math.sin(8.5*t+seed*2);
  }
  function lantern(x, y, scale, tilt, light, alpha = 1) {
    if (!silk) {
      silk = document.createElement('canvas');
      silk.width = silk.height = 256;
      const c = silk.getContext('2d');
      c.setTransform(2,0,0,2,128,128);
      bloom = document.createElement('canvas');
      bloom.width = bloom.height = 192;
      const lightCtx = bloom.getContext('2d');
      const halo = lightCtx.createRadialGradient(96,96,0,96,96,96);
      halo.addColorStop(0,'#fff9c7');
      halo.addColorStop(.24,'#ffdc67f5');
      halo.addColorStop(.40,'#ff942fac');
      halo.addColorStop(.7,'#ff521742');
      halo.addColorStop(1,'#ff390000');
      lightCtx.fillStyle = halo;
      lightCtx.fillRect(0,0,192,192);
      function fabric(d, colors) {
        const g = c.createLinearGradient(-20,0,20,0);
        colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
        c.fillStyle = g;
        c.fill(new Path2D(d));
      }
      c.strokeStyle='#ffdc87';
      c.lineWidth=1.6;
      c.stroke(new Path2D('M-9 -24Q0 -43 9 -24'));
      fabric('M-15 -23H15Q21 -17 20 -7Q0 -3 -20 -7Q-21 -17 -15 -23Z',
        ['#192e7f','#298bc9','#86ecff','#298bc9','#192e7f']);
      fabric('M-20 -7Q0 -3 20 -7Q22 12 15 23Q0 27 -15 23Q-22 12 -20 -7Z',
        ['#ae123f','#ff413a','#ffac41','#fff4a1','#ffac41','#ff413a','#ae123f']);
      c.lineWidth=.8;
      c.strokeStyle='#fff5bd99';
      c.stroke(new Path2D('M-10 -22Q-17 0 -10 23M10 -22Q17 0 10 23M0 -22V24M-20 -7Q0 -3 20 -7'));
      for (const y of [-25,22]) {
        c.fillStyle='#762644';
        c.fillRect(-16,y,32,5);
        c.fillStyle='#ffde76';
        c.fillRect(-15,y+1,30,2);
      }
      c.fillStyle='#ffbd45';
      c.fill(new Path2D('M0 26L4 31L1 35L5 48L-5 48L-1 35L-4 31Z'));
      c.fillStyle='#eb3944';
      c.fillRect(-2,36,4,13);
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(tilt);
    ctx.globalAlpha *= alpha;
    ctx.scale(scale,scale);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= light;
    const r = 64 + 32*light;
    ctx.drawImage(bloom,-r,4-r,r*2,r*2);
    ctx.restore();
    ctx.drawImage(silk,-64,-64,128,128);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= .64*light;
    ctx.drawImage(bloom,-23,-17,46,48);
    ctx.restore();
  }

  const rail = [[14,310,.62],[46,258,.52],[76,212,.43],[103,174,.35],
    [128,142,.29],[150,114,.24],[169,90,.2],[185,70,.16]];
  function riverside(t) {
    for (const [x,y,s] of rail) {
      lantern(x,y,s,.12*Math.sin(t*1.7+x),pulse(t,x));
    }
  }

  function reflections(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for(const [x,y] of rail.slice(2,5)) {
      const light = pulse(t,x);
      for(let j=0;j<14;j++) {
        const w = (15-j)*(.44+.3*Math.sin(4*t+j*3+x));
        ctx.globalAlpha = light*(1-j/14);
        ctx.fillStyle = j%3 ? '#ffb333' : '#fff8b5';
        ctx.fillRect(x-18+Math.sin(j+3*t)*3-w/2,Math.max(170,y+5)+1.6*j,w,1);
      }
    }
    ctx.restore();
  }

  // Each pair rises at a different depth, with a warm trail of drifting sparks.
  function foreground(game, motion, badges) {
    if (!(game.fever || game.inferno) || motion==='off' || reducedMotion()) return;
    const t = festivalTime(game);
    const gentle = motion==='gentle';
    const count = gentle ? 3 : game.inferno ? 8 : 6;
    for (let i=0;i<count;i++) {
      const left = i%2===0;
      const p = (t/(5.1+i*.48) + [.16,.39,.54,.78,.86,.06,.35,.61][i])%1;
      const y = 775 - p*705;
      const swing = Math.sin(t*1.5+i*4);
      const inset = 35 + 17*swing + (i<2 ? 22 : 6)*Math.sin(p*Math.PI);
      const x = left ? inset : 390-inset;
      const scale = (i<2 ? 1.52 : i<4 ? 1.08 : .74)*(1-.52*p);
      const alpha = Math.min(1,(1-p)*8,p*14)*(gentle ? .7 : .98);
      let clearance = 1;
      for (const badge of badges) {
        const d = Math.hypot(x-badge.x, (y-badge.y-8)*.72);
        clearance = Math.min(clearance, Math.max(.16, (d-28)/40));
      }
      const light = pulse(t,i*7);
      lantern(x,y,scale,.16*swing,light,alpha*clearance);
      if (gentle) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let j=0;j<7;j++) {
        const age = (t*.92+j/7)%1;
        const dx = (11+age*23)*Math.sin(j*13+i+t);
        const dy = (29+age*77)*scale;
        const r = (1-age)*6+2;
        ctx.globalAlpha = alpha*clearance*(1-age)*.9;
        ctx.drawImage(bloom,x+dx-r,y+dy-r,2*r,2*r);
      }
      ctx.restore();
    }
  }

  function street(game, fallback) {
    const mode = game.inferno ? 2 : game.fever ? 1 : 0;
    const t = mode ? festivalTime(game) : reducedMotion() ? 0 : game.sceneTime;
    ctx.save();
    const plate = plates[mode];
    const available = plate && (plate.naturalWidth ?? plate.width) > 0 && plate.complete !== false;
    if (available) ctx.drawImage(plate,0,0,390,700);
    else fallback();
    // Keep the crown below the fixed tray. Only remap the skyline above
    // the bridge, leaving the road and rail at their original coordinates.
    ctx.save();
    ctx.clip(sky);
    if (available) ctx.drawImage(plate,0,0,plate.width,298,0,55,390,75);
    if (mode===2) {
      ctx.fillStyle = '#8cefff';
      ctx.fillRect(44, 75 + (t*16)%48, 7, 1.2);
      firework(115,88,29,'#ffbd58',(t+.85)%2.45);
      firework(22,97,15,'#ff5987',(t+1.34)%2.6);
      firework(155,78,15,'#67ffed',(t+1.04)%2.3);
      if (game.feverImpact > 0 && t > 0 && !reducedMotion()) {
        firework(game.combo % 2 ? 80 : 140, 96, 16, "#ff83ca", .4 + (.68-game.feverImpact)*2.12);
      }
    }
    ctx.restore();
    ctx.save();
    ctx.clip(river);
    const glint = ['#edffff','#ffe092','#ff9ea8'][mode];
    ctx.fillStyle = glint;
    for(let i=0;i<76;i++) {
      ctx.globalAlpha = .3 + .29*Math.sin(3*t+i*13);
      ctx.fillRect(i*43%122+Math.sin(t+i)*2,169+i*17%54,1+i%6,.6);
    }
    ctx.globalAlpha = 1;
    if (mode) reflections(t);
    if (available) ferry(t,mode===2);
    ctx.restore();
    // Slender foreground willow shoots, anchored at the left edge.
    for(let i=0;i<5;i++) {
      ctx.save();
      ctx.translate(-4,210+i*11);
      ctx.rotate(.055*Math.sin(t*1.5+i*.42)+i*.09);
      ctx.strokeStyle = ['#7eb01b','#c58428','#317866'][mode];
      ctx.lineWidth = .9;
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.quadraticCurveTo(28,1,24,37);
      ctx.stroke();
      for(let j=0;j<6;j++) {
        ctx.fillStyle = ['#d0e943','#ffcd4b','#75ad70'][mode];
        ctx.beginPath();
        ctx.ellipse(19+j,10+j*5,1,5,j%2?.4:-.42,0,Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (mode) riverside(t);
    ctx.fillStyle = ['#fffef6','#ffefd9','#f5eaff'][mode];
    if (available) ctx.fill(marks);
    ctx.restore();
  }

  // Source sheets have four poses per row. Use Tokyo's release clock
  // and foot pivot, with grip positions measured in Seoul's own artwork.
  const pose = [0,1,1,2,2,3,0,0];
  const grips = [
    [[149,102],[70,99],[187,96]], [[148,102],[65,93],[191,96]],
    [[151,102],[81,101],[187,96]], [[151,102],[80,101],[187,96]],
    [[146,101],[55,94],[184,91]], [[146,101],[53,91],[190,91]]
  ];
  function palm(row,frame) {
    return grips[row][pose[frame]] || [166,139];
  }
  function volunteer(c,row,frame) {
    const sheet = costumes[Math.floor(row/2)];
    const w=sheet.width/4, h=sheet.height/2;
    c.drawImage(sheet,pose[frame]*w,(row%2)*h,w,h,-111,-215,222,222);
  }
  return {street, foreground, palm, volunteer};
}
