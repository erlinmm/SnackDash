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

  function street(game) {
    const mode = game.inferno ? 2 : game.fever ? 1 : 0;
    const t = mode ? festivalTime(game) : reducedMotion() ? 0 : game.sceneTime;
    ctx.save();
    ctx.drawImage(plates[mode],0,0,390,700);
    // Keep the crown below the fixed tray. Only remap the skyline above
    // the bridge, leaving the road and rail at their original coordinates.
    ctx.save();
    ctx.clip(sky);
    ctx.drawImage(plates[mode],0,0,plates[mode].width,298,0,55,390,75);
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
    ferry(t,mode===2);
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
    ctx.fillStyle = ['#fffef6','#ffefd9','#f5eaff'][mode];
    ctx.fill(marks);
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
  return {street, palm, volunteer};
}
