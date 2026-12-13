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
      if (key === 'pilots') loadPilots(image);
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

  // Portrait atlas: one 384×192 row per athlete. Torso, thigh, calf,
  // upper arm, fist/forearm and three shoe views share one costume palette.
  const cast = [[12, 2, 5, 6, 7, 8, 9], [0, 1, 3, 4, 10, 11]];
  const waist = [145, 144, 148, 147, 153, 151, 151, 151, 146, 145, 145, 149];
  const motion = new WeakMap();
  // Sakura still uses the earlier pilot. Blue uses the R13 player below.
  // The packed portraits are their r03/run/00 frames, restored to source size.
  const Pilot = window.SnackDashRunnerPilot;
  const specialized = new Map([
    [0, {id: 'blue', height: 262}],
    [12, {id: 'sakura-visor', height: 293}]
  ]);
  const rebounds = new WeakMap();
  let art;
  function loadPilots(image) {
    const sources = new Map([['demo/runner/blue/r03/run/00', 0],
                             ['demo/runner/sakura-visor/r03/run/00', 258]]);
    art = Pilot.create(null, (c, key, x, y, w, h) => {
      if (!sources.has(key)) throw Error('Unknown runner portrait ' + key);
      c.drawImage(image, sources.get(key), 0, 258, 334, x, y, w, h);
    });
  }

  function castRunners(runners, time) {
    const used = new Set(runners.map(r => motion.get(r)?.row));
    for (const r of runners) {
      if (motion.has(r)) continue;
      const gender = r.look.genderPresentation;
      const pool = gender < 2 ? cast[gender] : cast[r.id % 2];
      const free = pool.filter(row => !used.has(row));
      const choices = free.length ? free : pool;
      // Prioritize one of each authored character in their respective pools.
      const row = free.find(id => specialized.has(id)) ??
        choices[Math.floor(r.seed * 173.731 + r.id) % choices.length];
      used.add(row);
      const rig = specialized.get(row);
      if (row === 0) {
        motion.set(r, {row, rig, view: {}, player: new Full.Player(blueActor, clips, r.seed)});
        continue;
      }
      motion.set(r, rig ? {row, rig, player: new Pilot.Player(r.seed)} :
        {row, time, phase: (r.seed / tau + r.id * .381966) % 1, lean: 0});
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
  const blueActor = {id: 'blue', illustrated: {...spec, actions}};

  function bluePose(game, r, state, now) {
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
    const camera = mode === 'normal' && (cel.name === 'run' || cel.name === 'fast_run');
    const s = scale * 112 / 296;
    // V1 also lifts the whole target on high scores. Do not stack jumps.
    const lift = reducedMotion() ? 0 : Math.max(0, cel.lift * s + runnerVisualOffset(r));
    const y = r.y + runnerVisualOffset(r) - lift;
    // R13 source coordinates, registered to the centre of each 326×334 cel.
    function anchor(key) {
      const [u, v] = cel.frame[key] || [135, 95];
      return {x: cx + (u - 163) * s, y: y + (v - 200) * s};
    }
    return {blue: true, camera, x: cx, y, s, cel, anchor, lift};
  }

  function drawBlue(game, r, pose, scale, bibWidth) {
    const {camera, x, y, s, cel, anchor, lift} = pose;
    const frame = cel.frame.cell;
    ctx.save();
    ctx.fillStyle = lift > 1 ? 'rgba(35,28,66,.17)' : 'rgba(35,28,66,.26)';
    ctx.beginPath();
    const ground = camera && r.laneIndex !== 2 ? 40 * scale : (spec.groundY - 200) * s;
    ctx.ellipse(x, r.y + ground, (lift > 1 ? 14 : 16) * scale, 3 * scale, 0, 0, tau);
    ctx.fill();
    if (camera) {
      const front = r.laneIndex === 2;
      const z = scale * 112 / (front ? 194 : 236);
      cameraCel(r.laneIndex, cel.index, x - 96 * z, y - (front ? 141 : 159) * z, z);
    } else {
      ctx.drawImage(images.blue, frame % 8 * 216, Math.floor(frame / 8) * 224,
        216, 224, x - 163 * s, y - 201 * s, 326 * s, 336 * s);
    }
    if (cel.held && cel.item) {
      const hand = anchor('hand'), size = Math.max(12, 19 * scale);
      if (Math.abs(hand.y - y) < 20 * scale) hand.x = Math.min(hand.x, x - bibWidth / 2 - size * .35);
      ctx.globalAlpha *= cel.heldAlpha;
      item(cel.item, hand.x, hand.y, size, -.18);
    }
    ctx.restore();
    return lift;
  }


  function poseFor(game, r) {
    const state = motion.get(r);
    if (!state?.player || !art) return null;
    const {player, rig} = state;
    const now = game.sceneTime * 1000;
    if (state.view) return bluePose(game, r, state, now);
    const phase = player.advance(now, r.speed, r.baseSpeed, false);
    // V1 remains responsible for lane timing, position and tap geometry.
    const dir = Math.abs(r.lateralVelocity || 0) < .07 ? 0 : Math.sign(r.lateralVelocity);
    // A race can finish before a pending throw reaches its target.
    if (!game.throwing && player.action === 'reach') player.reach(false, now);
    const {action, elapsed, item} = player.current(now);
    const cel = art.pose(rig.id, phase, dir, action, elapsed, item);
    const s = runnerScale(r) * 112 / rig.height;
    const [px, py] = cel.frame.pivot;
    const x = game.runnerX(r) - px * s;
    const y = r.y + runnerVisualOffset(r) - py * s;
    function anchor(key) {
      const [u, v] = cel.frame.anchors[key];
      return {x: x + u * s, y: y + v * s};
    }
    return {x, y, s, cel, anchor};
  }

  function reach(game, runner, correct) {
    castRunners(game.runners, game.sceneTime);
    const state = motion.get(runner);
    if (state.view) {
      const next = window.GameMath.resolveHit(game.combo, game.fever, runner.successes, correct);
      state.player.reach(correct, game.sceneTime * 1000,
        next.inferno ? 'inferno' : next.fever ? 'fever' : 'normal');
    } else state.player?.reach(correct, game.sceneTime * 1000);
  }

  function target(game, runner, correct) {
    const pose = poseFor(game, runner);
    if (!pose) return null;
    const size = correct ? Math.max(12, 19 * runnerScale(runner)) : 35;
    return {...pose.anchor(correct ? 'hand' : 'forehead'), size};
  }

  function impact(game, runner, correct, supply) {
    const player = motion.get(runner)?.player;
    if (!player || !art) return false;
    if (!correct && !reducedMotion()) {
      const point = target(game, runner, false);
      rebounds.set(game, {...point, start: game.sceneTime, supply});
    }
    const mode = game.inferno ? 'inferno' : game.fever ? 'fever' : 'normal';
    player.impact(correct, mode, game.sceneTime * 1000, supply);
    return true;
  }

  // Eight 192×256 cells per row. Left and centre are oblique, right is
  // the front-facing main2 cycle. The final row is the volunteer.
  function cameraCel(row, frame, x, y, scale) {
    ctx.drawImage(images.camera, frame * 192, row * 256, 192, 256,
      x, y, 192 * scale, 256 * scale);
  }

  function drawPilot(game, runner, scale, bibWidth) {
    const pose = poseFor(game, runner);
    if (pose.blue) return drawBlue(game, runner, pose, scale, bibWidth);
    const {x, y, s, cel, anchor} = pose;
    const [w, h] = cel.frame.sourceSize;
    const cx = game.runnerX(runner), ground = y + cel.ground * s - runnerVisualOffset(runner);
    ctx.save();
    ctx.fillStyle = 'rgba(35,28,66,.25)';
    ctx.beginPath();
    ctx.ellipse(cx, ground, s * 36, s * 7, 0, 0, tau);
    ctx.fill();
    if (cel.image) ctx.drawImage(cel.image, x, y, w * s, h * s);
    else {
      ctx.drawImage(cel.lower, x, y, w * s, h * s);
      ctx.drawImage(cel.upper, x + cel.offset[0] * s, y + (cel.offset[1] - cel.upperTop) * s,
        w * s, (h + cel.upperTop) * s);
    }
    ctx.restore();
    if (cel.held) {
      const hand = anchor('hand');
      // The portrait number plate is wider than the V2 vest. Keep the
      // prop visible at its edge when the wrist folds in behind the bib.
      const size = Math.max(12, 19 * scale);
      const gripX = Math.abs(hand.y - runner.y - runnerVisualOffset(runner)) < 19 * scale
        ? Math.min(hand.x, cx - bibWidth / 2 - size * .30) : hand.x;
      item(cel.held, gripX, hand.y, size, -.18);
    }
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

  // A complete right foot cycle seen from the front. Screen Y is relative
  // to the hip. The support foot stays on the ground through compression.
  // Knee X/Y, ankle X/Y, shoe pitch and perspective scale.
  const stride = [
    [10, 28,  7, 64,  .04, 1.10], // contact
    [12, 28,  7, 61,  .03, 1.02],
    [14, 32, 11, 60, -.04,  .96],
    [15, 34, 16, 60, -.12,  .91], // toe-off
    [15, 35, 21, 50, -.20,  .84],
    [16, 32, 24, 34, -.32,  .77],
    [17, 28, 25, 22, -.40,  .73],
    [17, 24, 23, 15, -.47,  .72], // heel recovery
    [16, 19, 20, 15, -.39,  .76],
    [15, 13, 16, 22, -.28,  .84],
    [13,  7, 12, 32, -.17,  .92],
    [11,  5,  9, 37, -.08, 1.02], // knee drive
    [10,  8,  7, 41,  .04, 1.12],
    [ 9, 14,  6, 46,  .10, 1.17],
    [ 9, 20,  5, 52,  .12, 1.19], // reach
    [ 9, 25,  6, 59,  .09, 1.16]
  ];

  function limb(row, u, length, x, y, endX, endY, width) {
    const dx = endX - x, dy = endY - y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.scale(width, Math.max(.34, Math.hypot(dx, dy) / length));
    ctx.drawImage(images.runners, u, row * 192, 40, 72, -20, -16, 40, 72);
    ctx.restore();
  }

  function leg(row, side, phase, near, steer) {
    const frame = phase * stride.length, i = Math.floor(frame);
    const a = stride[i], b = stride[(i + 1) % stride.length];
    const [kx, ky, ax, ay, angle, size] = a.map((v, j) => v + (b[j] - v) * (frame - i));
    // Mirror about the hip. The trailing foot passes behind the thigh.
    const knee = side * kx + steer * .4, ankle = side * ax + steer;
    const heelUp = phase > .31 && phase < .55;
    function shin() {
      limb(row, 212, 40, knee, ky, ankle, ay, near ? 1 : .88);
      const view = heelUp ? 2 : phase >= .72 || phase < .045 ? 0 : 1;
      ctx.save();
      ctx.translate(ankle, ay);
      ctx.rotate(side * angle);
      ctx.scale(side * size * .86, size * .76);
      ctx.drawImage(images.runners, 332, row * 192 + view * 64, 50, 64, -25, -20, 50, 64);
      ctx.restore();
    }
    if (phase > .27 && phase < .68) shin();
    limb(row, 172, 40, side * 12, 0, knee, ky, near ? 1.03 : .87);
    if (phase <= .27 || phase >= .68) shin();
  }

  function arm(row, side, drive, reach, cheer) {
    const elbow = side * (52 - 7 * drive + reach * 5);
    const elbowY = -17 + drive * 6 - reach * 16 - cheer * 20;
    const fist = side * (42 - drive * 1.5 + reach * 13 + cheer * 12);
    const fistY = -29 - drive * 25 - reach * 15 - cheer * 36;
    limb(row, 252, 30, side * 23, -42, elbow, elbowY, 1);
    limb(row, 292, 30, elbow, elbowY, fist, fistY, 1 + drive * .1);
  }

  function athlete(game, runner, x, y, scale, time, bibWidth) {
    const state = motion.get(runner);
    if (state.player) return drawPilot(game, runner, scale, bibWidth);
    const {row} = state;
    // Integrate cadence instead of multiplying an absolute clock by the
    // latest speed. A catch, pause or lane change never resets the stride.
    const dt = Math.max(0, time - state.time);
    state.time = time;
    const rate = Math.min(2.23, 1.22 + runner.baseSpeed * .006 + .26 *
      Math.log2(Math.max(1, runner.speed / runner.baseSpeed)));
    state.phase = (state.phase + dt * rate) % 1;
    const turn = Math.max(-1, Math.min(1, (runner.lateralVelocity || 0) / 5));
    state.lean += (turn - state.lean) * (1 - Math.exp(-dt * 13));
    const phase = state.phase, lean = time ? state.lean : 0;
    const bounce = Math.cos(tau * (2 * phase - .18));
    const drive = Math.cos(tau * (phase - .36));
    const shot = game.throwing;
    const reach = shot && shot.runnerId === runner.id ?
      Math.max(0, 1 - Math.abs(shot.elapsed - .41) / .17) : 0;
    const cheer = Math.max(0, 1 - Math.abs(runner.cheerTimer - (game.fever ? 1.10 : .55)) / .30);
    const recoil = runner.mood === 'angry' ? Math.max(0, (runner.moodTimer - .97) / .28) : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale / 2, scale / 2);
    ctx.translate(-86, -134);
    ctx.save();
    ctx.translate(86, waist[row] + 95 - 2 * runnerVisualOffset(runner) / scale);
    ctx.scale(1 + .12 * bounce, .18);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 38);
    shadow.addColorStop(0, '#281b3e99');
    shadow.addColorStop(1, '#281b3e00');
    ctx.fillStyle = shadow;
    ctx.fillRect(-38, -38, 76, 76);
    ctx.restore();
    if (runner.successes) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = game.inferno ? '#80eeff' : '#ffea98';
      for (let i = 0; i < Math.min(runner.successes + 1, 5); i++) {
        ctx.beginPath();
        ctx.moveTo(40 + 20 * i, 204);
        ctx.lineTo(52 + 20 * i, 164 - 8 * i);
        ctx.stroke();
      }
    }
    ctx.translate(86 + 2 * drive, waist[row] + 8 + 4 * bounce);
    const front = phase > .20 && phase < .70 ? -1 : 1;
    const otherPhase = (phase + .5) % 1;
    leg(row, -front, front === 1 ? otherPhase : phase, false, -lean * 8);
    const angle = lean * .145 + drive * .026 - .11 * recoil;
    ctx.rotate(angle);
    const frontArm = cheer > 0 || drive > 0 ? 1 : -1;
    arm(row, -frontArm, -frontArm * drive, reach, 0);
    ctx.drawImage(images.runners, 0, row * 192, 172, 180, -86, -waist[row] - 8, 172, 180);
    ctx.save();
    ctx.rotate(-angle);
    leg(row, front, front === 1 ? phase : otherPhase, true, lean * 9);
    ctx.restore();
    arm(row, frontArm, frontArm * drive, reach, cheer);
    ctx.restore();
  }

  function athletes(game, runners) {
    // A moving athlete always strides. Only optional effects use reduced motion.
    const time = game.sceneTime;
    const cssScale = ctx.canvas.clientHeight / 700 || 1;
    castRunners(runners, time);
    const badges = [];
    ctx.save();
    for (const runner of runners) {
      const x = game.runnerX(runner);
      const y = runner.y + runnerVisualOffset(runner);
      const scale = runnerScale(runner);
      const text = String(runner.number);
      const base = text.length >= 4 ? 19 : text.length === 3 ? 22 : 26;
      const font = Math.max(14 / cssScale, base * scale);
      ctx.font = '1000 ' + font + 'px system-ui,-apple-system,sans-serif';
      const width = Math.max(36 * scale, ctx.measureText(text).width + 8, font * 1.55);
      const height = Math.max(29 * scale, font + 5);
      const lift = athlete(game, runner, x, y, scale, time, width) || 0;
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
    if (row === 0) return volunteerPose(elapsed, swap, still, 252 - lift);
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
    const x = 121, y = 252 - lift, scale = .80;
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
    ctx.save();
    ctx.translate(x, 252);
    ctx.scale(1, .21);
    const shadow = ctx.createRadialGradient(0, 0, 3, 0, 0, 29);
    shadow.addColorStop(0, '#341c41a8');
    shadow.addColorStop(1, '#341c4100');
    ctx.fillStyle = shadow;
    ctx.fillRect(-29, -29, 58, 58);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(scale, scale * (1 - dip));
    if (row === 0) cameraCel(3, frame, -foot, -base, 1);
    else ctx.drawImage(images.station, frame * 210, row * 228, 210, 228, -foot, -109, 105, 114);
    ctx.restore();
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
