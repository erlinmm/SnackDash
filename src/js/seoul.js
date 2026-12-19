// All measurements are in the shared 390 × 700 portrait world.
function createSeoulScene({ctx, images, firework, festivalTime, reducedMotion, prepared=image=>image}) {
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

  // Six hand-painted hanji envelopes on a transparent 3 by 2 sheet.
  const paper = images.seoul_lanterns;
  const bloom = document.createElement('canvas');
  bloom.width = bloom.height = 192;
  const lightCtx = bloom.getContext('2d');
  const halo = lightCtx.createRadialGradient(96,96,0,96,96,96);
  halo.addColorStop(0,'#fff9c7');
  halo.addColorStop(.24,'#ffdc67ee');
  halo.addColorStop(.40,'#ff942f99');
  halo.addColorStop(.7,'#ff521734');
  halo.addColorStop(1,'#ff390000');
  lightCtx.fillStyle = halo;
  lightCtx.fillRect(0,0,192,192);

  function pulse(t, seed) {
    return .77 + .17*Math.sin(3.7*t+seed) + .06*Math.sin(8.5*t+seed*2);
  }

  function lantern(x,y,size,tilt,variant,light,alpha=1) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(tilt);
    ctx.scale(size,size);
    ctx.globalAlpha *= alpha;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= light;
    const r = 1.18 + .45*light;
    ctx.drawImage(bloom,-r,.15-r,2*r,2*r);
    ctx.restore();
    if (paper?.naturalWidth) {
      const w=paper.naturalWidth/3, h=paper.naturalHeight/2;
      ctx.drawImage(paper,variant%3*w,Math.floor(variant/3)*h,w,h,-.5,-.5,1,1);
    } else {
      ctx.fillStyle='#ff9646';
      ctx.beginPath();
      ctx.ellipse(0,0,.39,.46,0,0,2*Math.PI);
      ctx.fill();
    }
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha *= .54*light;
    ctx.drawImage(bloom,-.36,-.05,.72,.76);
    ctx.restore();
  }

  // Three launches beyond the promenade. Group members share the wind
  // but leave at different times and separate as they rise.
  const launches = [[12,191,8.8,0],[66,182,10.1,3.6],[99,173,7.7,5.3]];
  const air = new Path2D('M0 63H188L74 226H0Z');
  function riverFlights(t,night) {
    ctx.save();
    ctx.clip(air);
    launches.forEach(([x,y,period,offset],group)=>{
      for (let i=0;i<(night?9:6);i++) {
        const seed = group*17+i*7;
        const age = ((t+offset+period*2-i*.55-.33*Math.sin(seed))%period)/period;
        const wind = (13+group*4)*age + 4*Math.sin(t*.8+group);
        const dx = wind + (9+age*14)*Math.sin(seed*2.5)+3*Math.sin(seed+age*5);
        const height = age*(y-57+9*Math.sin(seed*3));
        const fade = Math.min(1,age*14,(1-age)*5);
        lantern(x+dx,y-height,(11+3*Math.cos(seed))*(1-.43*age),
          .18*Math.sin(t+seed), (i+group)%6,pulse(t,seed),fade);
      }
    });
    ctx.restore();
  }

  // A staggered middle layer between the distant releases and the promenade.
  const midRiver = [[16,216,25,.14,5],[46,221,30,.52,3],[78,205,23,.83,2]];
  function riverLanterns(t) {
    ctx.save();
    ctx.clip(air);
    for (const [x,y,size,phase,kind] of midRiver) {
      const rise = (t/8.6+phase)%1;
      const drift = 5*Math.sin(.86*t+kind)+7*rise;
      const alpha = Math.min(1,rise*9,(1-rise)*6);
      lantern(x+drift,y-51*rise,size*(1-.22*rise),.14*Math.sin(t+phase*9),
        kind,pulse(t,x),alpha);
    }
    ctx.restore();
  }

  function riverside(t) {
    // Small loose groups lifting out of the trees and above the water.
    for (const [x,y,d,phase,kind] of [[18,340,31,.21,3],[38,302,16,.05,1],
      [8,263,19,.78,5],[68,240,24,.6,2],[50,226,13,.28,4],[115,171,14,.51,0]]) {
      const p=(t/(6+d*.15)+phase)%1;
      lantern(x+10*p+7*Math.sin(4*p+kind),y-p*87,d*(1-.44*p),
        .17*Math.sin(t*.92+kind),kind,pulse(t,x),Math.min(1,p*7,(1-p)*6));
    }
  }

  function reflections(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for(const [x,y] of launches) {
      const light = pulse(t,x);
      for(let j=0;j<14;j++) {
        const w = (15-j)*(.44+.3*Math.sin(4*t+j*3+x));
        ctx.globalAlpha = light*(1-j/14);
        ctx.fillStyle = j%3 ? '#ffb333' : '#fff8b5';
        ctx.fillRect(x+Math.sin(j+3*t)*3-w/2,y+1.6*j,w,1);
      }
    }
    ctx.restore();
  }

  // Near passes start below the camera and drift out through opposite
  // margins. Keep the large paper silhouette visible even near a bib.
  function foreground(game, motion, badges) {
    // Keep the road clear during Fever. Only Inferno gets near passes.
    if (!game.inferno || motion==='off') return;
    const t = festivalTime(game);
    const gentle = motion==='gentle';
    const count = gentle ? 3 : 7;
    for (let i=0;i<count;i++) {
      const close = i<2;
      const left = i%2===0;
      const cycle = t/(close ? 5.6 : 6.4+.46*i) + [.25,.75,.64,.35,.03,.94,.47][i];
      const p = cycle%1;
      const y = 810 - p*770;
      const swing = Math.sin(t*1.1+i*4)*(gentle ? .4 : 1);
      const inset = close ? 52 + 46*Math.sin(p*5.2) + 20*swing : 37+19*swing+18*Math.sin(p*4);
      const x = left ? inset : 390-inset;
      const nearSize = gentle ? 102-52*p : 154-94*p;
      const size = close ? nearSize : (i<4 ? 65 : 44)*(1-.56*p);
      const alpha = Math.min(1,(1-p)*7,p*12)*(gentle ? .72 : .96);
      let clearance = 1;
      for(const badge of badges) {
        const distance = Math.hypot(x-badge.x, (y-badge.y-8)*.85);
        clearance = Math.min(clearance,Math.max(close ? .43 : .24,(distance-size*.33)/44));
      }
      const kind = (i+3+Math.floor(cycle)*2)%6;
      lantern(x,y,size,.22*swing+.07*Math.sin(t*2+i),kind,pulse(t,i*7),alpha*clearance);
      if(gentle) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for(let j=0;j<7;j++) {
        const age = (t*.92+j/7)%1;
        const dx = (11+age*23)*Math.sin(j*13+i+t);
        const dy = .36*size + age*68;
        const r = (1-age)*6+2;
        ctx.globalAlpha = alpha*clearance*(1-age)*.9;
        ctx.drawImage(bloom,x+dx-r,y+dy-r,2*r,2*r);
      }
      ctx.restore();
    }
  }

  function street(game, fallback) {
    const mode = game.inferno ? 2 : game.fever ? 1 : 0;
    const t = mode ? festivalTime(game) : game.sceneTime;
    ctx.save();
    const plate = prepared(plates[mode]);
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
      if (game.feverImpact > 0 && t > 0) {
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
    if (mode) {
      riverFlights(t,mode===2);
      riverLanterns(t);
      riverside(t);
    }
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
    [[150,94],[54,93],[174,89],[168,151]], [[151,96],[54,91],[179,86],[167,151]]
  ];
  function palm(row,frame) {
    return grips[row][pose[frame]] || [166,139];
  }
  function volunteer(c,row,frame) {
    const sheet = prepared(costumes[Math.floor(row/2)]);
    const w = sheet.width/4;
    if (row >= 4) {
      // The gat extends above the halfway line. Split at the transparent
      // gutter and anchor each costume to its own shoe baseline.
      const [top, height, baseline] = row === 4 ? [0,432,427] : [432,455,444];
      c.drawImage(sheet,pose[frame]*w,top,w,height,-w/4,-baseline/2,w/2,height/2);
      return;
    }
    const h=sheet.height/2;
    c.drawImage(sheet,pose[frame]*w,(row%2)*h,w,h,-111,-215,222,222);
  }
  return {street, foreground, palm, volunteer};
}
