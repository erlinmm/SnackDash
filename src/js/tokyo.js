// Portrait Tokyo uses V1 world coordinates throughout. All draws are cosmetic.
function createTokyoRenderer({
  ctx, roundedRect, label, runnerScale, runnerVisualOffset, reducedMotion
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
    ctx.drawImage(images.station, u, 6 * cellH + v, w, h, -w / 2, -h / 2, w, h);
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
    if (inferno || fever) {
      // Keep the street lights behind the volunteer subdued.
      const strength = inferno ? .63 : .32;
      const shade = ctx.createRadialGradient(stationX, 202, 12, stationX, 202, 76);
      shade.addColorStop(0, 'rgba(12,19,43,' + strength + ')');
      shade.addColorStop(.5, 'rgba(14,22,48,' + strength * .8 + ')');
      shade.addColorStop(1, 'rgba(14,22,48,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(stationX - 76, 126, 152, 152);
    }
    const count = inferno ? 80 : fever ? 54 : 19;
    for (let i = 0; i < count; i++) {
      const phase = i * 1.618 + time * 2;
      const x = (i * 117.3 + time * (12 + i % 17)) % 435 - 22 + Math.sin(phase) * 14;
      const y = (i * 193.6 + time * (26 + i % 11)) % 734 - 17;
      if (x < 80 && y < 205) continue; // Keep the skyline clear of foreground petals.
      if ((inferno || fever) && (x - stationX) ** 2 + (y - 202) ** 2 < 48 ** 2) continue;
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
  const stationX = 139, stationY = 252;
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

  // Tray order runs from the near (lower left) end up the curb.
  // Use the same projected positions for drawing and touch selection.
  const tableSlots = [
    {x:86, y:281, scale:1.05},
    {x:98, y:268, scale:1},
    {x:111, y:255, scale:.95}
  ];
  function tableSlot(x, y) {
    let nearest = -1, best = 1;
    tableSlots.forEach((slot, index) => {
      const distance = ((x - slot.x) / 16) ** 2 + ((y - slot.y + 9) / 16) ** 2;
      if (distance < best) { best = distance; nearest = index; }
    });
    return nearest;
  }
  function table(queue) {
    ctx.drawImage(images.table, 58, 235, 92, 101);
    for (let i = tableSlots.length - 1; i >= 0; i--) {
      const supply = queue[i];
      if (!supply) continue;
      const {x, y, scale} = tableSlots[i];
      const tall = supply.type === 'water' || supply.type === 'juice';
      const size = (tall ? 22 : 18) * scale;
      ctx.beginPath();
      ctx.ellipse(x+2, y, (tall ? 6 : 8)*scale, 2.8*scale, 0, 0, tau);
      ctx.fillStyle = 'rgba(85,39,21,.36)';
      ctx.fill();
      item(supply, x, y - size / 2, size);
    }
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
  // R15 rows alternate female/male in Normal, Fever and Inferno order.
  // The menu samples the same ready cel as the race, independently of Blue.
  const cellW = 224, cellH = 256;
  for (const button of choices) {
    const canvas = button.querySelector('canvas');
    const row = Number(button.value === 'male');
    const paint = () => canvas.getContext('2d').drawImage(images.station,
      52, row * cellH + 12, 106, 106, 0, 0, canvas.width, canvas.height);
    if (images.station.complete && images.station.naturalWidth) paint();
    else images.station.addEventListener('load', paint, {once: true});
  }

  // Palm centres at half resolution. All costumes share the foot pivot
  // (111,231). Leave clearance between a large fruit and the face.
  const hands = [
    [[138,94],[140,99],[155,96],[170,91],[168,91],[153,96],[139,95],[138,96]],
    [[138,92],[140,96],[151,96],[170,93],[163,96],[155,97],[142,96],[140,92]],
    [[69,81],[38,87],[118,88],[199,81],[202,73],[178,136],[104,88],[71,77]],
    [[97,107],[61,71],[117,104],[191,91],[195,83],[181,144],[95,102],[75,91]],
    [[65,98],[59,90],[46,90],[64,89],[174,102],[172,107],[63,96],[66,98]],
    [[82,104],[67,89],[69,94],[167,126],[193,97],[197,101],[59,108],[84,105]]
  ];
  const releaseFor = game => !male && !game.fever && !game.inferno ? .15 : .105;

  function staffPose(game, elapsed) {
    const mode = game.inferno ? 2 : game.fever ? 1 : 0;
    const row = mode * 2 + Number(male);
    const swap = game.swapCue && !game.throwing ?
      Math.sin(Math.PI * game.swapCue.age / game.swapCue.duration) : 0;
    const still = reducedMotion();
    const release = releaseFor(game);
    let frame = 0, lift = 0, tilt = 0;
    if (elapsed < .41) {
      // Retain the portrait throw clock. The palm opens on cel five.
      if (still) frame = elapsed < release ? 0 : 4;
      else if (elapsed < release) frame = Math.floor(elapsed / release * 4);
      else {
        const follow = (elapsed - release) / (.41 - release);
        frame = follow < .26 ? 4 : follow < .54 ? 5 : follow < .78 ? 6 : 7;
      }
    } else if (!still) {
      if (elapsed < .6 || swap > 0) {
        frame = 7;
        tilt = .045 * (swap || Math.sin(Math.PI * (elapsed - .41) / .19));
      } else if (mode === 0) {
        // Still feet, both palms together, a small shift toward the road.
        const beat = game.sceneTime % 2.8;
        frame = beat < 1.65 ? 0 : beat < 1.98 ? 7 : beat < 2.43 ? 6 : 7;
      } else if (mode === 1) {
        // Wide stance, gathering the throwing arm under the festival sleeve.
        const beat = game.sceneTime % 1.6;
        frame = beat < .72 ? 0 : beat < .98 ? 7 : beat < 1.28 ? 6 : 7;
      } else {
        // Open arms, an accented skip, then settle on the planted feet.
        const beat = game.sceneTime % 1.2;
        frame = beat < .15 ? 7 : beat < .34 ? 1 : beat < .52 ? 2 :
          beat < .68 ? 1 : beat < .90 ? 0 : beat < 1.06 ? 6 : 7;
        const t = Math.max(0, Math.min(1, (beat - .16) / .46));
        lift = 10 * 4 * t * (1 - t);
        tilt = -.055 * Math.sin(tau * beat / 1.2);
      }
      if (game.phase === 'celebrate') lift = Math.max(lift, 12 * Math.abs(Math.sin(game.sceneTime * 10)));
    }
    const x = stationX, y = stationY - lift;
    const scale = row === 4 ? .46 : .405;
    const [u, v] = hands[row][frame];
    const dx = (u - 111) * scale, dy = (v - 231) * scale;
    return {x, y, scale, row, frame, tilt, swap,
      grip: {x: x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
             y: y + dx * Math.sin(tilt) + dy * Math.cos(tilt)}};
  }

  function launch(game) {
    const time = releaseFor(game);
    return {time, hand: staffPose(game, time).grip};
  }

  // Bake the front light once per festival pose, in sprite space so
  // the lit area follows the jump and throw. Leave the shadow unlit.
  const litPoses = new Map();
  function frontLitPose(row, frame) {
    const key = row * 8 + frame;
    if (litPoses.has(key)) return litPoses.get(key);
    const cel = document.createElement('canvas');
    cel.width = cellW;
    cel.height = cellH;
    const c = cel.getContext('2d', {willReadFrequently: true});
    c.drawImage(images.station, frame * cellW, row * cellH, cellW, cellH, 0, 0, cellW, cellH);
    const pixels = c.getImageData(0, 0, cellW, cellH);
    const data = pixels.data;
    // Lift midtones most on the face and chest. Preserve dark ink,
    // skin highlights and the purple fabric's colour separation.
    const power = row >= 4 ? 1.16 : .61;
    for (let y = 0, i = 0; y < cellH; y++) {
      const dy = ((y - 89) / 156) ** 2;
      for (let x = 0; x < cellW; x++, i += 4) {
        if (!data[i + 3]) continue;
        const falloff = Math.max(0, 1 - dy - ((x - 119) / 137) ** 2);
        const light = power * (.25 + .75 * falloff);
        const value = Math.max(data[i], data[i+1], data[i+2]) / 255;
        const gain = light * Math.min(1, value * value * 10) * (1 - value);
        data[i] *= 1 + gain;
        data[i+1] *= 1 + gain * .95;
        data[i+2] *= 1 + gain * .86;
      }
    }
    c.putImageData(pixels, 0, 0);
    litPoses.set(key, cel);
    return cel;
  }

  function staff(game) {
    const elapsed = game.throwing?.elapsed ?? Infinity;
    const releaseTime = releaseFor(game);
    const {x, y, scale, row, frame, tilt, swap, grip} = staffPose(game, elapsed);
    function paintStaff(c) {
      c.save();
      c.translate(x, y);
      c.rotate(tilt);
      c.scale(scale, scale);
      if (row >= 2 && c === ctx) {
        const pose = frontLitPose(row, frame);
        c.shadowColor = row >= 4 ? '#ffe099ef' : '#ffe8ab99';
        c.shadowBlur = 2.4 * c.canvas.width / 390;
        c.drawImage(pose, -111, -231, cellW, cellH);
      } else {
        c.drawImage(images.station, frame * cellW, row * cellH, cellW, cellH,
          -111, -231, cellW, cellH);
      }
      c.restore();
    }
    castShadow(x, stationY, .92, y < stationY - 1, paintStaff);
    paintStaff(ctx);
    table(game.supplies.queue);
    // Keep the value stable while the hand moves through the exchange.
    if (elapsed < releaseTime || game.throwing?.hit || !game.throwing) {
      const supply = elapsed < releaseTime ? game.throwing.supply : game.supplies.held;
      const pickup = game.throwing?.hit && !reducedMotion() ? Math.max(0, Math.min(1, (elapsed - .41) / .19)) : 1;
      const fruit = supply.type === 'orange' || supply.type === 'apple';
      const size = ((fruit ? 19 : 22) + 3 * swap) * Math.sqrt(pickup);
      if (size > 0) {
        item(supply, grip.x, grip.y + 9 * (1 - pickup), size, tilt - .12);
        // The original R15 fingers sit in front of the held supply.
        if (row < 4 && (frame < 4 || frame >= 6) && pickup > .65) {
          // The two recovery poses return to the same cupped grip.
          const fingers = frame >= 6 ? 0 : frame;
          ctx.drawImage(images.station, 600 + fingers * 64, 6 * cellH + row * 40, 64, 40,
            grip.x - 16 * scale, grip.y + (row < 2 ? 5 * scale : 0), 32 * scale, 20 * scale);
        }
      }
      const cx = stationX + 36, cy = stationY - 104;
      roundedRect(cx - 21, cy - 17, 42, 34, 9, '#fff9dc', '#a62a4d', 2.6);
      label(supply.number, cx, cy, 28 + 2 * swap, ink);
    }
  }

  return {ready: () => imageCount > 0 && loaded === imageCount, street, athletes, tray, trayHitY, tableSlot, hand: game => staffPose(game, game.throwing?.elapsed ?? Infinity).grip, staff, item, launch, reach, target, impact};
}
