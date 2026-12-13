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
    image.onload = () => {
      loaded++;
    };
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
    ctx.drawImage(images.station, u, 1368 + v, w, h, -w / 2, -h / 2, w, h);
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
        const y = 315 + 104 * i + 45 * Math.sin(time * 2 + i);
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
      if (x < 80 && y < 205) continue; // Keep the skyline clear of foreground petals.
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + i % 4, 1.6 + Math.sin(phase), phase, 0, tau);
      ctx.fillStyle = inferno && i % 2 ? '#fff196e6' : i % 3 ? '#ffb9d7da' : '#fff6fae8';
      ctx.fill();
    }
    ctx.restore();
  }

  // Stable appearance per runner. Blue (0) and Sakura Visor (12) lead their pools.
  const cast = [[12, 2, 5, 6, 7, 8, 9], [0, 1, 3, 4, 10, 11]];
  const motion = new WeakMap();
  const rebounds = new WeakMap();

  function castRunners(runners) {
    const used = new Set(runners.map(r => motion.get(r)?.row));
    for (const r of runners) {
      if (motion.has(r)) continue;
      const gender = r.look.genderPresentation;
      const pool = gender < 2 ? cast[gender] : cast[r.id % 2];
      const free = pool.filter(row => !used.has(row));
      const choices = free.length ? free : pool;
      // Prioritize one of each authored character in their respective pools.
      const row = free.find(id => id === 0 || id === 12) ??
        choices[Math.floor(r.seed * 173.731 + r.id) % choices.length];
      used.add(row);
      motion.set(r, {row, view: {}, player: new Full.Player(actors[row], clips, r.seed)});
    }
  }

  // main2 full-cel-v1, R13. The portrait simulation owns position and time.
  const Full = window.SnackDashIllustrated;
  const spec = /* BLUE_SPEC */ {};
  const clips = {}, actions = {};
  for (const [name, meta] of Object.entries(spec.actions)) {
    const cells = spec.frames[name];
    const cues = meta.cues;
    actions[name] = name;
    clips[name] = {
      illustrated: meta, playback: meta.loop ? 'loop' : 'once',
      frames: cells.map((cell, i) => ({...cell, celId: cell.id,
        durationMs: cues ? cues[i + 1] - cues[i] : meta.durationMs / cells.length}))
    };
  }
  const actors = Array.from({length: 13}, (_, row) => ({
    id: row === 0 ? 'blue' : row === 12 ? 'sakura-visor' : 'tokyo-' + row,
    illustrated: {...spec, actions}
  }));

  // Palm centres in the six 180px rear-reception cells. The same point
  // guides the projectile and the held object across the 410ms contact.
  const rearHands = [[74, 91], [42, 82], [43, 74], [40, 64], [47, 74], [44, 85]];
  function rearFrame(cel) {
    switch (cel.frame.cell) {
      case 25: return 0;
      case 26: return cel.local < 230 ? 1 : 2;
      case 27: return 3;
      case 28: return cel.local < 558 ? 4 : 5;
      default: return -1;
    }
  }

  function poseFor(game, r) {
    const state = motion.get(r);
    if (!state) return null;
    const now = game.sceneTime * 1000;
    const {player, view} = state;
    view.speed = r.speed;
    view.baseSpeed = r.baseSpeed;
    // Allow a short follow-through after the 134 ms V1 sidestep. Never
    // write main2 lane physics or recovery timers into a V1 runner.
    const dir = Math.sign(r.lateralVelocity || 0);
    if (dir && dir !== state.dir) {
      view.illustratedLane = {name: dir < 0 ? 'lane_left' : 'lane_right', start: now};
    }
    state.dir = dir;
    const lane = view.illustratedLane;
    if (lane) {
      const duration = clips[lane.name].illustrated.durationMs;
      lane.elapsed = (now - lane.start) * duration / 280;
      lane.done = lane.elapsed >= duration;
    }
    if (!game.throwing && !player.action?.committed) {
      player.action = null;
      player.pendingReach = null;
    }
    const mode = game.inferno ? 'inferno' : game.fever ? 'fever' : 'normal';
    let cel = player.pose(now, view, mode);
    // Keep striding during the incoming miss, then show the anticipation
    // frame for one beat before M02 instead of holding M01 for 305 ms.
    if (player.action?.name === 'miss' && !player.action.committed) {
      const t = now - player.action.start;
      if (t >= spec.actions.miss.cues[1] - 75 && t < spec.actions.miss.cues[1]) {
        cel = {...cel, name: 'miss', frame: clips.miss.frames[0]};
      }
    }
    const scale = runnerScale(r), cx = game.runnerX(r);
    const running = cel.name === 'run' || cel.name === 'fast_run';
    const camera = running && state.row === 0 && mode === 'normal';
    const directional = running && state.row !== 0;
    const s = scale * 112 / 296;
    // V1 also lifts the whole target on high scores. Do not stack jumps.
    // The directional cycles already include compression and takeoff.
    // Keep the essential gait in reduced motion and never double the lift.
    // Settle the final stride before the palm closes. Keep the powered
    // jump intact so Inferno still takes the pass at the apex.
    const settle = player.action?.rearSide && cel.frame.cell === 27
      ? Math.max(0, (410 - cel.local) / 110) : 1;
    const height = Math.max(cel.jump || 0, cel.lift * settle);
    const lift = directional || reducedMotion() ? 0 : Math.max(0, height * s + runnerVisualOffset(r));
    const y = r.y + runnerVisualOffset(r) - lift;
    const side = player.action?.rearSide || 0;
    const rear = side ? rearFrame(cel) : -1;
    const mirror = side === 1 && cel.frame.cell >= 24 && cel.frame.cell <= 31;
    // R13 source coordinates, registered to the centre of each 326×334 cel.
    function anchor(key) {
      if (rear >= 0 && key === 'hand') {
        const [hx, hy] = rearHands[rear];
        return {x: cx + side * (90 - hx) * 336 / 180 * s,
                y: y + (hy * 336 / 180 - 201) * s};
      }
      const [u, v] = cel.frame[key] || [135, 95];
      return {x: cx + (mirror ? -1 : 1) * (u - 163) * s, y: y + (v - 200) * s};
    }
    return {row: state.row, camera, directional, x: cx, y, s, cel, anchor, lift, rear, mirror};
  }

  // Match the volunteer's ground plane without following the throwing hand.
  const stationY = 252;
  function glance(game, r, scale) {
    const state = motion.get(r);
    const remaining = stationY - (r.y + 42 * scale);
    if (remaining <= 0 || reducedMotion()) return 0;
    if (state.glanceStart == null) {
      const duration = [.72, .64, .56][r.laneIndex];
      const lead = Math.min(64, Math.max(17, r.speed * duration));
      if (remaining > lead || remaining < r.speed * .38) return 0;
      state.glanceStart = game.sceneTime;
      state.glanceDuration = Math.min(duration, remaining / Math.max(1, r.speed));
    }
    const progress = (game.sceneTime - state.glanceStart) / state.glanceDuration;
    // Ease back a little more slowly. End even if traffic stops the runner.
    const t = Math.max(0, Math.min(1, progress / .36, (1 - progress) / .46,
      remaining / Math.max(5, r.speed * .23)));
    return t * t * (3 - 2 * t);
  }

  function strideSprite(game, r, pose, scale) {
    const {camera, row, cel, x, y} = pose;

    const sheet = camera ? images.camera : row === 12 ? images.sakura : images['run' + row];
    const w = sheet.naturalWidth / 8, h = w * 4 / 3;
    const front = camera && r.laneIndex === 2;
    const z = scale * 112 / (front ? 194 : 236);
    const dx = x - 96 * z, dy = y - (front ? 141 : 159) * z;
    const amount = glance(game, r, scale);
    // Each group of three strips keeps the same lane, body and footfall.
    // The farther lanes spend less time at the full turn.
    const stage = amount < .16 ? 0 : amount < [.58, .71, .83][r.laneIndex] ? 1 : 2;
    const strip = r.laneIndex + 3 * stage;
    return [sheet, cel.index * w, strip * h, w, h, dx, dy, 192 * z, 256 * z];
  }

  function athleteSprite(game, r, pose, scale) {
    const {camera, x, y, s, cel, rear} = pose;
    const frame = cel.frame.cell;
    if (pose.directional || camera) return strideSprite(game, r, pose, scale);
    if (rear >= 0) return [images.rear, rear * 180, pose.row * 180, 180, 180,
      x - 168 * s, y - 201 * s, 336 * s, 336 * s];
    if (pose.row) {
      const index = pose.row - 1;
      const page = images['team' + Math.floor(index / 3)];
      const line = (index % 3) * 7 + Math.floor(frame / 8);
      return [page, frame % 8 * 136, line * 136, 136, 136,
        x - 168 * s, y - 201 * s, 336 * s, 336 * s];
    }
    return [images.blue, frame % 8 * 216, Math.floor(frame / 8) * 224,
      216, 224, x - 163 * s, y - 201 * s, 326 * s, 336 * s];
  }

  // Project the current silhouette onto the road from the planted foot.
  // One small shared mask keeps the cost independent of phone pixel density.
  const mask = document.createElement('canvas');
  mask.width = 216;
  mask.height = 100;
  const shade = mask.getContext('2d');
  function castShadow(x, ground, scale, airborne, paint) {
    shade.clearRect(0, 0, mask.width, mask.height);
    shade.save();
    shade.translate(72, 24);
    shade.scale(1.25 / scale, 1.25 / scale);
    shade.transform(1, 0, -.39, -.20, 0, 0);
    shade.translate(-x, -ground);
    paint(shade);
    shade.restore();
    shade.save();
    shade.globalCompositeOperation = 'source-in';
    shade.fillStyle = '#211638';
    shade.fillRect(0, 0, mask.width, mask.height);
    shade.restore();

    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= airborne ? .21 : .32;
    ctx.drawImage(mask, -57.6, -19.2, 172.8, 80);
    ctx.scale(1, .24);
    const contact = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
    contact.addColorStop(0, airborne ? '#25173c77' : '#25173cee');
    contact.addColorStop(1, '#25173c00');
    ctx.fillStyle = contact;
    ctx.fillRect(-22, -22, 44, 44);
    ctx.restore();
  }

  function paintRunner(c, pose) {
    c.save();
    if (pose.mirror) {
      c.translate(2 * pose.x, 0);
      c.scale(-1, 1);
    }
    c.drawImage(...pose.sprite);
    c.restore();
  }

  function drawAthlete(pose, scale, bibWidth) {
    const {x, y, cel, anchor, lift, mirror} = pose;
    paintRunner(ctx, pose);
    ctx.save();
    if (cel.held && cel.item) {
      const hand = anchor('hand'), size = Math.max(12, 19 * scale);
      if (Math.abs(hand.y - y) < 20 * scale) {
        const gap = bibWidth / 2 + size * .35;
        hand.x = mirror ? Math.max(hand.x, x + gap) : Math.min(hand.x, x - gap);
      }
      ctx.globalAlpha *= cel.heldAlpha;
      item(cel.item, hand.x, hand.y, size, -.18);
    }
    ctx.restore();
    return lift;
  }


  function reach(game, runner, correct) {
    castRunners(game.runners);
    const next = window.GameMath.resolveHit(game.combo, game.fever, runner.successes, correct);
    const player = motion.get(runner).player;
    player.reach(correct, game.sceneTime * 1000,
      next.inferno ? 'inferno' : next.fever ? 'fever' : 'normal');
    // Lock the receiving shoulder once. A lane change or crossing the
    // volunteer's x coordinate mid-flight must not flip an extended arm.
    const action = player.pendingReach?.action || player.action;
    if (correct && runner.y + 42 * runnerScale(runner) > stationY) {
      action.rearSide = game.runnerX(runner) < launch(game).hand.x ? 1 : -1;
    }
  }

  function target(game, runner, correct) {
    const pose = poseFor(game, runner);
    if (!pose) return null;
    const size = correct ? Math.max(12, 19 * runnerScale(runner)) : 35;
    return {...pose.anchor(correct ? 'hand' : 'forehead'), size};
  }

  function impact(game, runner, correct, supply) {
    const player = motion.get(runner)?.player;
    if (!player) return false;
    if (!correct && !reducedMotion()) {
      const point = target(game, runner, false);
      rebounds.set(game, {...point, start: game.sceneTime, supply});
    }
    const mode = game.inferno ? 'inferno' : game.fever ? 'fever' : 'normal';
    const side = (player.pendingReach?.action || player.action)?.rearSide;
    player.impact(correct, mode, game.sceneTime * 1000, supply);
    if (correct && side) player.action.rearSide = side;
    return true;
  }

  function drawRebound(game) {
    const bounce = rebounds.get(game);
    if (!bounce) return;
    const q = (game.sceneTime - bounce.start) / .31;
    if (q >= 1) { rebounds.delete(game); return; }
    ctx.save();
    ctx.globalAlpha = 1 - q;
    item(bounce.supply, bounce.x + q * 90, bounce.y - 45 * Math.sin(Math.PI * q) + q * 24, 35, q * 5);
    ctx.restore();
  }

  function athletes(game, runners) {
    // A moving athlete always strides. Only optional effects use reduced motion.
    const cssScale = ctx.canvas.clientHeight / 700 || 1;
    castRunners(runners);
    const badges = [];
    ctx.save();
    // Draw all shadows before any bodies or bibs, even during overtakes.
    const runnerPoses = runners.map(r => {
      const pose = poseFor(game, r);
      const scale = runnerScale(r);
      pose.sprite = athleteSprite(game, r, pose, scale);
      const airborne = pose.directional ? pose.cel.index % 4 >= 2 : pose.lift > 1;
      const foot = pose.directional ? 42 * scale : pose.camera && r.laneIndex !== 2
        ? 40 * scale : (spec.groundY - 200) * pose.s;
      castShadow(pose.x, r.y + foot, scale, airborne, c => paintRunner(c, pose));
      return pose;
    });
    for (const [i, runner] of runners.entries()) {
      const x = runnerPoses[i].x;
      const y = runner.y + runnerVisualOffset(runner);
      const scale = runnerScale(runner);
      const text = String(runner.number);
      const base = text.length >= 4 ? 19 : text.length === 3 ? 22 : 26;
      const font = Math.max(14 / cssScale, base * scale);
      ctx.font = '1000 ' + font + 'px system-ui,-apple-system,sans-serif';
      const width = Math.max(36 * scale, ctx.measureText(text).width + 8, font * 1.55);
      const height = Math.max(29 * scale, font + 5);
      const lift = drawAthlete(runnerPoses[i], scale, width);
      badges.push({x, y: y - lift, width, height, font, text, boosted: runner.successes > 0});
    }
    drawRebound(game);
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

  // V1 slot centres and a lower touch margin keep quick swaps comfortable.
  const trayTop = 6;
  const trayHeight = 59;
  function trayHitY(y) {
    return y >= trayTop - 3 && y <= trayTop + trayHeight + 25;
  }

  function tray(queue) {
    ctx.save();
    ctx.translate(0, trayTop);
    ctx.shadowColor = '#22153377';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    roundedRect(13, 0, 218, trayHeight, 10, '#922643', '#60213b', 2);
    ctx.shadowColor = 'transparent';
    for (let i = 0; i < 3; i++) {
      const x = 50 + i * 72;
      const supply = queue[i];
      roundedRect(x - 33, 3, 66, trayHeight - 7, 7,
        i === 0 ? '#ffe9a9' : '#fff6e3', '#ecab72', 1.5);
      if (!supply) {
        label('↻', x, 29, 25, ink);
        continue;
      }
      item(supply, x, 42, 26);
      label(supply.number, x, 16, 23, ink);
    }
    ctx.restore();
  }

  // Match the V2 preference, independent of language and race progress.
  const preference = 'snackDashTokyoPreviewStaffV1';
  const choices = [...document.querySelectorAll('#tokyoStaff button')];
  let male = false;
  try { male = localStorage.getItem(preference) === 'male'; } catch (_) {}
  function selectStaff(value) {
    male = value === 'male';
    for (const button of choices) button.setAttribute('aria-pressed', String(button.value === value));
  }
  selectStaff(male ? 'male' : 'female');
  for (const button of choices) button.addEventListener('click', () => {
    selectStaff(button.value);
    try { localStorage.setItem(preference, button.value); } catch (_) {}
  });
  for (const button of choices) {
    const canvas = button.querySelector('canvas');
    const isMale = button.value === 'male';
    const image = isMale ? images.station : images.camera;
    const crop = isMale ? [65, 233, 108, 108] : [44, 770, 104, 104];
    const paint = () => canvas.getContext('2d').drawImage(image, ...crop, 0, 0, canvas.width, canvas.height);
    if (image.complete && image.naturalWidth) paint();
    else image.addEventListener('load', paint, {once: true});
  }

  // Each costume has its own foot pivot and grip for ready, load, release,
  // follow-through and pickup. Coordinates are measured in half-size cels.
  const poses = [
    null, // Normal female uses the full-body camera row.
    [44, [96, -55], [88, -44], [90, -62], [96, -55], [87, -43]],
    [45, [71, -52], [71, -52], [98, -66], [98, -66], [71, -52]],
    [45, [90, -43], [90, -44], [90, -62], [90, -62], [90, -44]],
    [44, [99, -65], [82, -69], [99, -65], [99, -65], [82, -69]],
    [37, [99, -47], [91, -34], [93, -57], [98, -47], [89, -39]]
  ];
  // Frame 4 is the first open palm. Drawing and flight share this exact
  // sample, including when the display skips over the release timestamp.
  const throwTimes = [0, .03, .07, .11, .15, .215, .305, .43];
  const palms = [[144,135], [89,139], [53,149], [144,149],
                 [159,126], [160,120], [138,153], [127,148]];
  const releaseFor = game => !male && !game.fever && !game.inferno ? throwTimes[4] : .105;
  function volunteerPose(elapsed, swap, still, y) {
    let frame = 0;
    if (still) frame = elapsed >= throwTimes[4] && elapsed < .41 ? 4 : 0;
    else if (elapsed < .61) {
      while (frame + 1 < throwTimes.length && elapsed >= throwTimes[frame + 1]) frame++;
    } else if (swap > .4) frame = 7;
    const x = 121, scale = .37;
    const foot = frame === 5 ? 87 : 85, base = frame === 5 ? 240 : 237;
    const [u, v] = palms[frame];
    return {x, y, scale, row: 0, foot, base, frame, tilt: 0, dip: 0, swap,
      grip: {x: x + (u - foot) * scale + 1, y: y + (v - base) * scale - 6}};
  }
  function staffPose(game, elapsed) {
    const row = (game.inferno ? 4 : game.fever ? 2 : 0) + Number(male);
    const swap = game.swapCue && !game.throwing ?
      Math.sin(Math.PI * game.swapCue.age / game.swapCue.duration) : 0;
    const still = reducedMotion();
    const lift = game.phase === 'celebrate' && !still ? 12 * Math.abs(Math.sin(game.sceneTime * 10)) : 0;
    if (row === 0) return volunteerPose(elapsed, swap, still, stationY - lift);
    const releaseTime = releaseFor(game);
    const [foot, ...grips] = poses[row];
    let frame = 0, tilt = still ? 0 : .018 * Math.sin(game.sceneTime * 3), dip = 0;
    if (elapsed < releaseTime) {
      const p = elapsed / releaseTime;
      frame = p < .70 ? 1 : 2;
      tilt = -.16 * Math.sin(p * Math.PI) + .045 * p;
      dip = .06 * Math.sin(p * Math.PI);
    } else if (elapsed < .44) {
      const p = (elapsed - releaseTime) / (.44 - releaseTime);
      frame = p < .26 ? 2 : 3;
      tilt = .045 * (1 - p) + .093 * Math.sin(p * Math.PI);
    } else if (elapsed < .88 || swap) {
      const bend = swap || Math.sin(Math.PI * (elapsed - .44) / .44);
      frame = bend > .42 ? 4 : 0;
      tilt = .065 * bend;
      dip = (male ? .17 : .10) * bend;
    }
    if (still) { tilt = 0; dip = 0; }
    const x = 121, y = stationY - lift, scale = .80;
    const dx = (grips[frame][0] - foot) * scale, dy = grips[frame][1] * scale * (1 - dip);
    return {
      x, y, scale, row, foot, frame, tilt, dip, swap,
      grip: {x: x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
             y: y + dx * Math.sin(tilt) + dy * Math.cos(tilt) - 4}
    };
  }

  function launch(game) {
    const time = releaseFor(game);
    return {time, hand: staffPose(game, time).grip};
  }

  function staff(game) {
    const elapsed = game.throwing?.elapsed ?? Infinity;
    const releaseTime = releaseFor(game);
    const {x, y, scale, row, foot, base, frame, tilt, dip, swap, grip} = staffPose(game, elapsed);
    function paintStaff(c) {
      c.save();
      c.translate(x, y);
      c.rotate(tilt);
      c.scale(scale, scale * (1 - dip));
      if (row === 0) c.drawImage(images.camera, frame * 192, 9 * 256, 192, 256, -foot, -base, 192, 256);
      else c.drawImage(images.station, frame * 210, row * 228, 210, 228, -foot, -109, 105, 114);
      c.restore();
    }
    castShadow(x, stationY, .92, y < stationY - 1, paintStaff);
    paintStaff(ctx);
    // Keep the value stable while the hand moves through the exchange.
    if (elapsed < releaseTime || game.throwing?.hit || !game.throwing) {
      const supply = elapsed < releaseTime ? game.throwing.supply : game.supplies.held;
      const pickup = game.throwing?.hit && !reducedMotion() ? Math.max(0, Math.min(1, (elapsed - .41) / .19)) : 1;
      const size = (26 + 3 * swap) * Math.sqrt(pickup);
      if (size > 0) item(supply, grip.x, grip.y + 9 * (1 - pickup), size, tilt - .12);
      const hand = volunteerHandPoint(0);
      const cx = hand.x + 17, cy = hand.y - 41;
      roundedRect(cx - 21, cy - 17, 42, 34, 9, '#fff9dc', '#a62a4d', 2.6);
      label(supply.number, cx, cy, 28 + 2 * swap, ink);
    }
  }

  return {ready: () => imageCount > 0 && loaded === imageCount, street, athletes, tray, trayHitY, staff, item, launch, reach, target, impact};
}
