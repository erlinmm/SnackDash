// Portrait Tokyo uses V1 world coordinates throughout. All draws are cosmetic.
function createTokyoRenderer({
  ctx, roundedRect, label, runnerScale, runnerVisualOffset, volunteerHandPoint, reducedMotion
}) {
  const sources = /* TOKYO_IMAGES */ {};
  const images = {};
  let loaded = 0;
  const imageCount = Object.keys(sources).length;
  for (const [key, url] of Object.entries(sources)) {
    const image = new Image();
    image.onload = () => loaded++;
    image.src = url;
    images[key] = image;
  }

  const ink = '#182046';
  const tau = 2 * Math.PI;
  const icons = {
    apple: [1, 1, 102, 110], banana: [105, 1, 109, 88], bar: [216, 1, 110, 108],
    juice: [328, 1, 72, 110], orange: [402, 1, 108, 110], water: [512, 1, 43, 104]
  };

  function item(supply, x, y, size, angle = 0) {
    if (!supply) return;
    const [u, v, w, h] = icons[supply.type];
    const scale = size / Math.max(w, h);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.drawImage(images.station, u, 240 + v, w, h, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function street(game) {
    const {inferno, fever, sceneTime} = game;
    const plate = inferno ? images.inferno : fever ? images.fever : images.normal;
    ctx.drawImage(plate, 0, 0, 390, 700);
    const time = reducedMotion() ? 0 : sceneTime;
    ctx.save();
    if (fever) {
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 4; i++) {
        const x = i % 2 ? 402 : -12;
        const y = 120 + 160 * i + 45 * Math.sin(time * 2 + i);
        const glow = ctx.createRadialGradient(x, y, 2, x, y, 145);
        const cool = i % 2 ? '#239cffac' : '#eb38ffbc';
        glow.addColorStop(0, inferno ? cool : '#ff9d39ab');
        glow.addColorStop(1, '#ff508000');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 145, y - 145, 290, 290);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    const count = inferno ? 80 : fever ? 54 : 19;
    for (let i = 0; i < count; i++) {
      const phase = i * 1.618 + time * 2;
      const x = (i * 117.3 + time * (12 + i % 17)) % 435 - 22 + Math.sin(phase) * 14;
      const y = (i * 193.6 + time * (26 + i % 11)) % 734 - 17;
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + i % 4, 1.6 + Math.sin(phase), phase, 0, tau);
      ctx.fillStyle = inferno && i % 2 ? '#fff196e6' : i % 3 ? '#ffb9d7da' : '#fff6fae8';
      ctx.fill();
    }
    ctx.restore();
  }

  // Atlas rows follow the cast. Columns 0–7 are the stride, then catch, thanks and pain.
  // Every frame is registered to the chest at (86,128), with 224px of body height.
  function athlete(game, runner, x, y, scale, time) {
    const row = (runner.id - 1) % 12;
    const cadence = Math.min(19, 10 + runner.baseSpeed * .07 + runner.successes * 1.4);
    let column = Math.floor(time * cadence + runner.seed * 8) % 8;
    if (runner.mood === 'angry' && runner.moodTimer > .92) column = 10;
    if (runner.cheerTimer > (game.fever ? 1.6 : 1.05)) column = 9;
    const shot = game.throwing;
    if (shot && shot.runnerId === runner.id && !shot.hit && shot.elapsed > .29) column = 8;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    if (runner.successes) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = game.inferno ? '#80eeff' : '#ffea98';
      for (let i = 0; i < Math.min(runner.successes + 1, 5); i++) {
        const dx = -23 + 10 * i;
        ctx.beginPath();
        ctx.moveTo(dx, 38);
        ctx.lineTo(dx + 6, 18 - 4 * i);
        ctx.stroke();
      }
    }
    ctx.rotate(Math.max(-.12, Math.min(.12, (runner.lateralVelocity || 0) * .06)));
    ctx.drawImage(images.runners, column * 172, row * 276, 172, 276, -43, -64, 86, 138);
    ctx.restore();
  }

  function athletes(game, runners) {
    const time = reducedMotion() ? 0 : game.sceneTime;
    const cssScale = ctx.canvas.clientHeight / 700 || 1;
    const badges = [];
    ctx.save();
    for (const runner of runners) {
      const x = game.runnerX(runner);
      const y = runner.y + runnerVisualOffset(runner);
      const scale = runnerScale(runner);
      athlete(game, runner, x, y, scale, time);
      const text = String(runner.number);
      const base = text.length >= 4 ? 19 : text.length === 3 ? 22 : 26;
      const font = Math.max(14 / cssScale, base * scale);
      ctx.font = '1000 ' + font + 'px system-ui,-apple-system,sans-serif';
      const width = Math.max(36 * scale, ctx.measureText(text).width + 8, font * 1.55);
      const height = Math.max(29 * scale, font + 5);
      badges.push({x, y, width, height, font, text, boosted: runner.successes > 0});
    }
    // Resolve crowded arrivals in screen space. A bib stays within its runner's tap area.
    const placed = [];
    for (const badge of badges.reverse()) {
      const {x, y, width, height, font, text, boosted} = badge;
      if (y < 0 || y > 700 + height / 2 || x < -width / 2 || x > 390 + width / 2) continue;
      const margin = width / 2 + 2;
      const inset = Math.max(margin, Math.min(390 - margin, x));
      const cx = x + Math.max(-15, Math.min(15, inset - x));
      const cy = Math.max(height / 2 + 2, y);
      const offset = Math.min(26, height + 3);
      const candidates = [cy, cy - offset, cy + offset];
      const free = candidates.find(center => center >= height / 2 && center <= 700 &&
        !placed.some(b => Math.abs(b.cx - cx) < (b.width + width) / 2 + 2 &&
          Math.abs(b.cy - center) < (b.height + height) / 2 + 2));
      const pos = free ?? cy;
      placed.push({cx, cy: pos, width, height});
      roundedRect(cx - width / 2, pos - height / 2, width, height, 5,
        boosted ? '#fff3be' : '#fffef8', ink, 1.6);
      label(text, cx, pos, font, ink);
    }
    ctx.restore();
  }

  function tray(queue) {
    ctx.save();
    roundedRect(7, 17, 230, 118, 11, '#602039', '#401d3a', 3);
    roundedRect(11, 22, 222, 107, 8, '#bf4958', '#ffa36b', 2);
    for (let i = 0; i < 3; i++) {
      const x = 50 + i * 72;
      const supply = queue[i];
      roundedRect(x - 33, 35, 66, 88, 9, i === 0 ? '#ffe49a' : '#fff1dc', '#762443', 2);
      if (!supply) {
        label('↻', x, 80, 29, ink);
        continue;
      }
      item(supply, x, 97, 43);
      label(supply.number, x, 58, 25, ink);
    }
    // Scalloped festival awning, clear of the queue's original hit rectangles.
    for (let i = 0; i < 11; i++) {
      const x = 6 + i * 21;
      roundedRect(x, 15, 22, 22, 8, i % 2 ? '#f4b990' : '#992344', '#621c37', 1);
      roundedRect(x, 11, 22, 21, 7, i % 2 ? '#fff8de' : '#f44659', null);
    }
    roundedRect(5, 8, 234, 7, 3, '#ffbb68', '#722135', 1.5);
    ctx.restore();
  }

  function staff(game) {
    const {throwing, swapCue, sceneTime, supplies} = game;
    // The station projects out over the riverside promenade.
    ctx.save();
    for (const x of [12, 117]) {
      roundedRect(x, 250, 9, 22, 3, '#7c3746', '#471e3c', 1.5);
      roundedRect(x - 1, 260, 11, 4, 1, '#ffc26b', '#471e3c', 1);
    }
    roundedRect(-6, 245, 142, 15, 4, '#712e3d', '#471e3c', 2);
    for (let i = 0; i < 4; i++) {
      roundedRect(-5, 229 + i * 5, 147 - i * 2, 5, 1,
        game.inferno ? '#aa6380' : '#e59663', '#8a4444', 1);
    }
    roundedRect(-8, 249, 145, 5, 2, '#ffcd80', null);
    ctx.restore();
    const hand = volunteerHandPoint(0);
    const pulse = swapCue && !throwing ? Math.sin(Math.PI * swapCue.age / swapCue.duration) : 0;
    const celebrating = game.phase === 'celebrate';
    const lift = celebrating && !reducedMotion() ? 12 * Math.abs(Math.sin(sceneTime * 10)) : 0;
    let frame = 0;
    if (throwing && throwing.elapsed < .45) frame = 4;
    else if (throwing && throwing.elapsed < .72) frame = 2;
    else if (pulse > .1) frame = 3;
    ctx.save();
    ctx.translate(hand.x, hand.y - lift);
    ctx.fillStyle = '#452b6580';
    ctx.beginPath();
    ctx.ellipse(-32, 47 + lift, 32, 6, 0, 0, tau);
    ctx.fill();
    const sway = reducedMotion() ? 0 : Math.sin(sceneTime * 3) * .018;
    ctx.save();
    ctx.translate(-34, 46);
    ctx.rotate(sway);
    ctx.drawImage(images.station, frame * 200, 0, 200, 238, -39, -91, 82, 98);
    ctx.restore();
    if (!throwing || throwing.hit) {
      item(supplies.held, 0, -5 - 6 * pulse, 29 + 5 * pulse, -.15);
      const size = 28 + 3 * pulse;
      roundedRect(-21, 7, 42, 33, 9, '#fff9dc', '#a62a4d', 2.6);
      label(supplies.held.number, 0, 23, size, ink);
    }
    ctx.restore();
  }

  return {ready: () => imageCount > 0 && loaded === imageCount, street, athletes, tray, staff, item};
}
