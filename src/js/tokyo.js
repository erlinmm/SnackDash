// Portrait Tokyo uses V1 world coordinates throughout. All draws are cosmetic.
function createTokyoRenderer({
  ctx, roundedRect, label, runnerScale, runnerVisualOffset, reducedMotion, festivalMotion, highContrast=()=>false, drawThrownSupply, drawFeedback
}) {
  // The offline pack follows the executable code. On the web the very same
  // keys map to cacheable, content-addressed WebPs instead.
  const sources = /* TOKYO_IMAGES */ {};
  const images = Object.fromEntries(Object.keys(sources).map(key=>[key,new Image()]));
  const pending=new Map(), complete=new Set(), failed=new Set();
  const streets=['normal','seoul_normal','london_street','berlin_street','amsterdam_street'];
  const staffKeys=['station','seoul_summer','london_team','berlin_team','amsterdam_team'];
  const citySheets=[
    ['normal','fever','inferno'],
    ['seoul_normal','seoul_fever','seoul_inferno','seoul_summer','seoul_sunset','seoul_night','seoul_lanterns'],
    ['london_street','london_team','london_crowd','london_fish','london_angel'],
    ['berlin_street','berlin_team'],['amsterdam_street','amsterdam_team']
  ];
  const teams=['team0','team1','team2','team3'];
  const strides=Array.from({length:11},(_,i)=>'run'+(i+1));
  function sheets(city,mode){
    if(mode==='cards')return ['station','run1','run5','run8','run10',...teams];
    if(mode==='duel')return [streets[city],'station','run1','run3','run5','run6','run8','run9','run11',...teams];
    if(mode==='news')return [streets[city],'runners',...(city===2?['london_crowd']:[])];
    if(!streets[city])return [];
    if(mode==='home')return [streets[city],staffKeys[city]];
    const scene=[...citySheets[city],'station','runners'];
    if(city!==3)scene.push('table');
    if(mode==='race')scene.push(...strides,'camera','sakura','rear','blue',...teams);
    return scene;
  }
  let current=[],currentMode,warmTimer;
  let available=true;
  const ready=()=>available||(available=current.every(key=>complete.has(key)));
  const missing=()=>current.some(key=>failed.has(key));
  function load(key){
    if(pending.has(key))return pending.get(key);
    const image=images[key];
    const task=new Promise(resolve=>{
      failed.delete(key);
      let retries=0;
      function start(){
        const node=document.getElementById('sheet-'+key);
        if(!sources[key]&&!node?.nextSibling&&document.readyState==='loading'){
          document.addEventListener('DOMContentLoaded',start,{once:true});
          return;
        }
        const url=sources[key]||node?.textContent;
        if(!url){failed.add(key);resolve(false);return;}
        image.onload=()=>{complete.add(key);resolve(true);};
        image.onerror=()=>{
          if(sources[key]&&retries++<1){setTimeout(start,300);return;}
          failed.add(key);resolve(false);
        };
        image.src=url;
      }
      start();
    });
    pending.set(key,task);
    task.then(ok=>{if(!ok)pending.delete(key);});
    return task;
  }
  function preload(city,mode='race'){
    return Promise.all(sheets(city,mode).map(load)).then(results=>results.every(Boolean));
  }
  function select(city,mode){
    clearTimeout(warmTimer);
    currentMode=mode;
    current=sheets(city,mode);
    available=false;
    return preload(city,mode);
  }
  // Warm the selected race only after the menu has had time to paint. Leave
  // foreground taps free to promote the needed sheets immediately.
  function menu(city){
    const done=select(city,'home'),selection=current;
    if(!selection.length)return;
    const queue=sheets(city,'race');
    function next(){
      if(current!==selection||!queue.length)return;
      const key=queue.shift();
      load(key).then(()=>{if(current===selection)warmTimer=setTimeout(next,18);});
    }
    done.then(ok=>{
      if(ok&&current===selection&&!navigator.connection?.saveData)
        warmTimer=setTimeout(next,200);
    });
  }
  // Ask the browser to decode upcoming action sheets one at a time.
  // Use the embedded images directly so file: builds work offline in WebKit.
  // Drawing never waits for the queue and falls back to the original image.
  const decoded = new Map();
  const prepared = image => decoded.get(image) || image;
  let wanted=new Set(), decoding=false, releaseTimer;
  async function decodeNext() {
    if (decoding) return;
    decoding=true;
    try {
      while (wanted.size) {
        const image=[...wanted].find(img=>!decoded.has(img));
        if (!image) break;
        try {
          await image.decode();
          if (!wanted.has(image)) continue;
          const bitmap=await createImageBitmap(image);
          if (wanted.has(image)) decoded.set(image,bitmap);
          else bitmap.close();
        } catch {
          wanted.delete(image);
        }
      }
    } finally {
      decoding=false;
    }
  }
  // Keep sheets across instant retries but free native memory on the menu.
  let statusTimer;
  function clearStatus(){
    clearTimeout(statusTimer);
    document.getElementById('artStatus')?.remove();
    document.getElementById('scene').style.visibility='';
  }
  function loadingStatus(mode,selection,onReady){
    clearStatus();
    if(ready())return;
    if(mode==='race')document.getElementById('scene').style.visibility='hidden';
    statusTimer=setTimeout(()=>{
      if(current!==selection||ready())return;
      const panel=mode==='race'?document.getElementById('sceneShell'):document.querySelector('dialog[open]');
      if(!panel)return;
      const status=document.createElement('div');
      status.id='artStatus';status.setAttribute('role','status');
      const zh=document.documentElement.lang.startsWith('zh');
      function refresh(){
        if(current!==selection||ready()){clearStatus();return;}
        status.textContent=zh?'准备画面中…':'Loading artwork…';
        if(missing()){
          const retry=document.createElement('button');
          retry.textContent=zh?'重试':'Retry';
          retry.onclick=()=>{
            Promise.all(selection.map(load)).then(results=>onReady(results.every(Boolean)));
            refresh();
          };
          status.replaceChildren(retry);
        }else statusTimer=setTimeout(refresh,180);
      }
      panel.appendChild(status);
      refresh();
    },160);
  }
  function releaseLater(mode) {
    if(mode&&mode!==currentMode)return;
    currentMode=null;
    clearStatus();
    current=[];available=true;
    clearTimeout(releaseTimer);
    releaseTimer=setTimeout(()=>{
      wanted.clear();
      for (const bitmap of decoded.values()) bitmap.close();
      decoded.clear();
    },10000);
  }
  function prepare(city, mode='race') {
    clearTimeout(releaseTimer);
    const done=select(city,mode), selection=current;
    function onReady(ok){
      if(selection!==current||!ok)return;
      clearStatus();
      if(city===2&&(mode==='race'||mode==='boss'))london.prepare();
      prepareDecoded(city,mode);
    }
    loadingStatus(mode,selection,onReady);
    done.then(onReady);
    return done;
  }
  function prepareDecoded(city,mode) {
    if(mode==='news'||!streets[city]&&mode!=='cards')return;
    if (typeof createImageBitmap==='undefined' || !images.rear?.decode) return;
    const lights = city===0 ? ['fever','inferno'] :
      city===1 ? ['seoul_fever','seoul_sunset','seoul_inferno','seoul_night'] : [];
    const keys = (mode==='cards'||mode==='duel') ? teams : mode==='boss' ? ['runners',...lights] : ['rear','blue',...teams,...lights,'runners'];
    wanted = new Set(keys.map(key=>images[key]));
    for (const [image,bitmap] of decoded) {
      if (!wanted.has(image)) {
        bitmap.close();
        decoded.delete(image);
      }
    }
    decodeNext();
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

  // All festival positions use the same portrait coordinates as the street.
  function dot(x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function glow(x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  const paths = new Map();
  function path(d, fill, stroke, width = .6) {
    if (!paths.has(d)) paths.set(d, new Path2D(d));
    const shape = paths.get(d);
    if (fill) { ctx.fillStyle = fill; ctx.fill(shape); }
    if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(shape); }
  }

  function skytree(t, night) {
    ctx.save();
    ctx.translate(122, 8);
    const steel = night ? '#394575' : '#94617c';
    const edge = night ? '#9ddfff' : '#ffdaae';
    const body = ctx.createLinearGradient(-5, 0, 5, 0);
    body.addColorStop(0, edge);
    body.addColorStop(.45, steel);
    body.addColorStop(1, night ? '#25265d' : '#643d66');
    path('M-5 168 Q-1 144 -1 117 H1 Q1 144 5 168Z', body, edge, .45);
    path('M0 119V102 M-1 120V111H1V120', null, edge, .9);
    for (let i = 0; i < 9; i++) {
      const y = 165 - 4.6 * i, w = 4.2 - .36 * i;
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(w - .36, y - 4.6);
      ctx.moveTo(w, y);
      ctx.lineTo(.36 - w, y - 4.6);
      ctx.strokeStyle = night ? '#aeaaff' : '#e7a585';
      ctx.lineWidth = .45;
      ctx.stroke();
    }
    path('M-6 133H6L3 138H-3Z M-3.6 122H3.6L2 126H-2Z', steel, edge);
    path('M-5 134.5H5 M-3 123.5H3 M-4 132H4', null, night ? '#fffcd8' : '#ffe1a4', 1.1);
    if (night) {
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 15; i++) {
        const y = 165 - 4 * i;
        const k = .5 + .5 * Math.cos(t * 4.7 - i * .65);
        const w = Math.max(0, (y - 118) * .103);
        const color = i % 3 ? '#68ddff' : '#ea86ff';
        ctx.globalAlpha = .12 + .88 * k * k;
        glow(0, y, 5 + k * 5, color + 'aa');
        dot((i % 2 ? w : -w), y, .7 + 1.25 * k, i % 3 ? "#c7ffff" : "#ffc9ff");
      }
      ctx.globalAlpha = .55 + .45 * Math.cos(t * 3);
      glow(0, 102, 6, '#ff4168');
      dot(0, 102, 1, '#fff0cb');
    }
    ctx.restore();
  }

  // Expand and slow each trail independently, then let the embers fall.
  function firework(x, y, radius, color, phase) {
    if (phase >= 1.85) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (phase < .4) {
      const h = y + (165 - y) * (1 - phase / .4) ** 2;
      glow(x, h, 5, '#ffb758');
      ctx.fillStyle = '#ffe89c';
      ctx.fillRect(x, h, .65, 5);
    } else {
      const age = (phase - .4) / 1.45;
      const r = radius * (1 - (1 - age) ** 3);
      ctx.globalAlpha = Math.min(1, (1 - age) ** 1.2 * 1.45);
      glow(x, y, 8 + r * .76, color + '66');
      glow(x, y, 15 * (1-age), '#fff1a2a8');
      ctx.lineCap = 'round';
      for (let i = 0; i < 82; i++) {
        const a = i * 2.39996;
        const size = r * (.33 + .67 * Math.abs(Math.sin(i * 17)));
        const dx = size * Math.cos(a), dy = size * Math.sin(a);
        const drop = (24 + 9 * Math.cos(i*11)) * age * age;
        ctx.strokeStyle = i % 3 ? color : '#fff1bc';
        ctx.lineWidth = (i % 3 ? 1.1 : .85) * (1 - .65 * age);
        ctx.beginPath();
        ctx.moveTo(x + dx * (.24 + age * .73), y + dy * (.24 + age * .73) + drop * .55);
        ctx.quadraticCurveTo(x + dx * (.65 + .35 * age), y + dy * (.65 + .35 * age) + drop * .6,
          x + dx, y + dy + drop);
        ctx.stroke();
        dot(x + dx, y + dy + drop, .85 + .34 * Math.sin(i + 13 * age), '#fff9c7');
      }
    }
    ctx.restore();
  }

  // Stagger the offscreen legs. Each ship keeps its own altitude,
  // projected size, speed and heading over a complete forty-second cycle.
  const fleet = [
    {altitude:75, scale:.39, period:40, lead:20.3, span:226, left:-15,
      colors:['#deddf8','#9096c5','#555889','#292b55'], trim:'#bafffc'},
    {altitude:109, scale:.63, period:20, lead:10.9, span:229, left:-24, reverse:true,
      colors:['#fff0ca','#f9b788','#c44436','#622a46'], trim:'#ffe4a1'},
    {altitude:90, scale:1, period:10, lead:4.6, span:262, left:-34,
      colors:['#b9e2e5','#3885a2','#174466','#101637'], trim:'#ffd881'}
  ];

  function flight(t, ship) {
    const u = ((t + ship.lead) % ship.period) / ship.period;
    const x = ship.left + ship.span * (ship.reverse ? 1-u : u);
    const y = ship.altitude + ship.scale * 1.65 * Math.sin(x * .064);
    return {x,y};
  }

  function airship(ship, night, t) {
    const {x,y} = flight(t,ship);
    if (x < -33 * ship.scale || x > 212 + 33 * ship.scale) return;
    const {scale, colors, trim} = ship;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(ship.reverse ? -scale : scale, scale);
    ctx.globalAlpha = .68 + .32 * scale;
    const enamel = ctx.createLinearGradient(0,-10,0,10);
    colors.forEach((color,i) => enamel.addColorStop([0,.24,.54,1][i],color));

    // Twin stabilizers and a suspended observation cabin.
    path('M-18 -3L-28 -11H-33L-30 0L-33 9H-28L-18 3Z',colors[2],colors[3],1);
    path('M-32 -9L-24 -5 M-32 7L-23 3',null,trim,1.2);
    path('M-10 6L-6 12H8L13 6Z',colors[3],trim,.8);
    ctx.fillStyle = night ? '#fff3b6' : '#b1deec';
    for (let i=-5; i<8; i+=3) ctx.fillRect(i,9,1.9,2);

    const hull = 'M-30 0C-10 -12 17 -14 26 -5C35 7 12 16 -30 0Z';
    path(hull,enamel,colors[3],.95);
    ctx.save();
    ctx.clip(paths.get(hull));
    path('M-28 -1Q0 -9 24 -5Q8 -13 -28 -1Z','#fff4ce85');
    path('M-29 0Q-1 12 30 2V13H-29Z',colors[3]);
    path('M-29 0Q-3 9 29 1 M-28 -1Q2 -5 28 -2',null,trim,.78);
    path('M-15 -7Q-22 0 -15 7 M-4 -10Q-10 0 -4 10 M17 -10Q24 0 17 10',null,'#fff4c459',.55);
    path('M21 -9Q29 -1 22 7L33 6V-10Z',trim);
    // Ivory eight-point compass inlay.
    path('M8 -7L9 -3L12 -5L10 -2L15 -1L10 0L12 3L9 1L8 5L7 1L4 3L6 0L1 -1L6 -2L4 -5L7 -3Z',trim);
    dot(8,-1,1.25,colors[2]);
    ctx.restore();
    path('M-34 0L-25 -2L-15 0L-25 2Z',colors[1],trim,.62);
    if (night) {
      for (let i=0; i<9; i++) {
        const lit = .5 + .5 * Math.cos(t * 5 - i * .8);
        dot(-17+i*4,6.6-(i-5)**2*.135,.48 + lit*.62,lit > .6 ? '#fff9ce' : trim);
      }
      glow(0,13,6,'#98eaff');
      dot(0,13,1.4,'#fff');
      glow(-30,-9,4,'#ff6052');
    }
    ctx.restore();
  }

  // A travelling wave bends the spine and the scale pattern together.
  function carp(t, y, length, color, dark) {
    ctx.save();
    ctx.translate(9,y);
    ctx.rotate(.084 * Math.sin(t * 3.3));
    ctx.scale(length/58,length/58);
    const wave = u => Math.sin(u * .14 - t * 5.6) * (1 + .137 * u) - .085 * u;
    const width = u => 7.4 - .076*u + Math.max(0,u-43)*.32;
    const fabric = ctx.createLinearGradient(0,-10,0,7);
    fabric.addColorStop(0,dark);
    fabric.addColorStop(.36,color);
    fabric.addColorStop(.8,color);
    fabric.addColorStop(1,'#ffd8a6');
    ctx.beginPath();
    for (let u = 0; u <= 58; u+=2) ctx.lineTo(u,wave(u)-width(u));
    ctx.lineTo(51,wave(51));
    for (let u = 58; u >= 0; u-=2) ctx.lineTo(u,wave(u)+width(u));
    ctx.closePath();
    ctx.fillStyle = fabric;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = .9;
    ctx.stroke();
    ctx.clip();
    ctx.strokeStyle = '#ffeac2';
    ctx.lineWidth = 1;
    for (let u = 15; u < 47; u+=6) {
      for (let j = -1; j <= 1; j++) {
        const x = u + (j ? 0 : 3), h = wave(x) + j * 4;
        ctx.beginPath();
        ctx.arc(x,h,2.65,-1.36,1.36);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffe5aa';
    ctx.fillRect(1,-11,2.2,23);
    dot(9,wave(9)-1,4.8,'#fff3ce');
    dot(9,wave(9)-1,3.4,'#231b39');
    dot(8,wave(9)-2,1.25,'white');
    ctx.restore();
  }

  function festivalSky(t, night) {
    ctx.save();
    // Clip the skyline at the riverside railing.
    ctx.clip(new Path2D('M0 66H213L127 175H0Z'));
    skytree(t,night);
    ctx.restore();
    // The shells burst in front of both landmarks, behind the race.
    if (night) {
      firework(40,122,61,'#ff72a6',(t+.73)%2.95);
      firework(129,116,58,'#ffd269',(t+2.2)%2.95);
      firework(82,105,34,'#75e7ff',(t+1.52)%3.9);
    }
    ctx.save();
    ctx.clip(new Path2D('M0 66H213L127 175H0Z'));
    ctx.translate(57,6);
    path('M5 175V110',null,'#633355',2.6);
    path('M5 175V110',null,'#ffca71',1);
    dot(5,110,2.4,'#ffce62');
    path('M5 122L10 115V129Z M5 144L10 138V150Z',null,'#ffebac');
    carp(t,122,51,'#ef314a','#8a1a40');
    carp(t+.7,144,44,'#1482b8','#123465');
    ctx.restore();
  }

  // Build once. Each pass projects this soft cone from the gondola
  // to the road without blurring an entire mobile canvas per frame.
  let beam;
  function beamTexture() {
    if (beam) return beam;
    beam = document.createElement('canvas');
    beam.width = 256;
    beam.height = 384;
    const c = beam.getContext('2d');
    for (let row = 0; row < beam.height; row++) {
      const depth = row / (beam.height - 1);
      const half = 3 + 125 * depth;
      const fade = (1 - .38 * depth) * Math.min(1, (1-depth)*10);
      const band = c.createLinearGradient(128-half, 0, 128+half, 0);
      band.addColorStop(0, '#8fdcff00');
      band.addColorStop(.16, '#86cbff12');
      band.addColorStop(.23, '#76caff97');
      band.addColorStop(.27, '#94e6ffab');
      band.addColorStop(.5, '#e5fbffcf');
      band.addColorStop(.73, '#94e6ffab');
      band.addColorStop(.77, '#76caff97');
      band.addColorStop(.84, '#86cbff12');
      band.addColorStop(1, '#8fdcff00');
      c.globalAlpha = fade;
      c.fillStyle = band;
      c.fillRect(0, row, 256, 1);
    }
    return beam;
  }

  // A distant gondola illuminates only the river skyline behind the rail.
  const skyline = new Path2D('M0 66H211L125 175L86 222H0Z');
  function cityLights(t) {
    ctx.save();
    ctx.clip(skyline);
    ctx.globalCompositeOperation = 'screen';
    for (const ship of fleet) {
      const {x,y} = flight(t,ship);
      if (x < 0 || x > 178) continue;
      const start = y + 13 * ship.scale;
      const endX = Math.min(101, x + 19 * Math.sin(t * .9 + ship.lead));
      const endY = 184 + 12 * Math.cos(t + ship.lead);
      ctx.globalAlpha = .28 + .38 * ship.scale;
      shaft(x,start,endX,endY,9 + ship.scale * 11);
      glow(x,start,6,'#d8faff');
      glow(endX,endY,15,'#ffdfa982');
    }
    ctx.restore();
  }

  function shaft(x, y, targetX, targetY, width) {
    ctx.save();
    ctx.transform(1, 0, (targetX-x)/(targetY-y), 1, x, y);
    ctx.drawImage(beamTexture(), -width, 0, width * 2, targetY-y);
    ctx.restore();
  }

  // The race lights hang outside the frame. Land the pools on the asphalt
  // before casting runner shadows, then pass the shafts over the runners.
  function overhead(t, gentle, floor) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let side = 0; side < 2; side++) {
      const a = t * (side ? .94 : 1.21) + (side ? 3.7 : 0);
      const depth = .5 - .5 * Math.cos(a);
      const x = (side ? 272 : 173) + (gentle ? 42 : 89) * Math.sin(a);
      const y = (side ? 237 : 362) + (gentle ? 171 : 338) * depth;
      const w = 54 + y * .084;
      ctx.save();
      ctx.globalAlpha = (gentle ? .42 : .77) * (side ? .75 : 1);
      if (floor) {
        ctx.translate(x,y);
        ctx.scale(1,.43 + .18 * depth);
        glow(0,0,w*1.47,side ? '#ffc1a8ce' : '#84d9ffe0');
        glow(0,0,w,'#fff7cebc');
        glow(0,0,w*.59,'#fffef481');
      } else {
        shaft(side ? 532 : 269, side ? -225 : -145, x,y,w*.94);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Only the falling, cooling trails enter the shot. The burst is above it.
  function embers(t) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    for (let i = 0; i < SnackHeat.particles(57); i++) {
      const group = i % 3;
      const seed = (i * .618034) % 1;
      const age = (t + group * 1.24 + seed * .34) % 3.72;
      const p = age / (1.95 + seed * .82);
      if (p >= 1) continue;
      const drift = Math.sin(i * 93.07);
      const x = [321,118,235][group] + drift * (72 + 147 * p) + 24 * Math.sin(i + age);
      const y = -25 + (245 + 376 * seed) * (.58 * p + .42 * p*p);
      if (x < -10 || x > 400 || y < 0) continue;
      const heat = Math.sin(Math.PI * Math.pow(p,.72));
      ctx.globalAlpha = heat * (.79 + .19 * Math.sin(15*t + i));
      ctx.strokeStyle = group === 1 ? '#ffac59' : '#ffe186';
      ctx.lineWidth = .52 + seed * .65;
      ctx.beginPath();
      ctx.moveTo(x - drift * 3, y - 5 - 14 * seed);
      ctx.quadraticCurveTo(x - drift * 2,y - 6,x,y);
      ctx.stroke();
      dot(x,y,1.25,'#fff4bd');
      dot(x - drift * 4,y - 11 - 17 * seed,.65,'#ffc364');
      if (i % 3 !== 0) glow(x,y,5.4,'#ffb949b0');
    }
    ctx.restore();
  }

  const paperColors = ['#ff4763','#ffdb39','#5bf3a0','#50caff','#cf85ff'];
  const petal = new Path2D('M-5 0Q-2 -4 4 -2L3 0L5 1Q0 5 -5 0Z');
  function streetBreeze(t, night) {
    // Nearby petals lift, roll and settle. The shadow stays on the road.
    const count = night ? 100 : 52;
    for (let i = 0; i < count; i++) {
      const paper = i >= 52;
      const phase = i * 2.4 + t * (1.3 + i % 7 * .21);
      const y = (i * 173.3 + t * (14 + i % 11)) % 760 - 26;
      const x = (i * 97.7 + t * (27 + i % 17)) % 480 - 45 + 13 * Math.sin(phase);
      if (x < 291 - y * .55 || x < -12 || x > 402) continue;
      const z = .45 + .85 * y/700;
      const lift = z * (3 + 24 * Math.max(0,Math.sin(phase)) ** 2);
      ctx.save();
      ctx.fillStyle = 'rgba(26,11,51,.25)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y, 4*z, 1.35*z, 0, 0, tau);
      ctx.fill();
      ctx.translate(x,y-lift);
      ctx.rotate(phase * .91);
      ctx.scale(z, z * (.16 + .84 * Math.abs(Math.cos(phase * 1.6))));
      if (paper) {
        ctx.fillStyle = paperColors[i%5];
        ctx.fillRect(-4.5,-2.1,9,4.2);
        ctx.fillStyle = '#ffffff60';
        ctx.fillRect(-4.5,-2.1,3,4.2);
      } else {
        ctx.fillStyle = i % 3 ? '#ffadd1' : '#ffe2eb';
        ctx.fill(petal);
      }
      ctx.restore();
    }
  }

  function festivalTime(game) {
    return game.sceneTime;
  }

  const seoul = createSeoulScene({ctx, images, firework, festivalTime, reducedMotion, prepared});
  const london = createLondonScene({ctx, images, festivalMotion, festivalTime});
  const berlin = createBerlinScene({ctx, images, festivalMotion, festivalTime, firework, glow});
  const amsterdam=createAmsterdamScene({ctx,images,berlin,festivalMotion,festivalTime,firework});
  function street(game) {
    if(game.bonus)aspectCorrection=1;
    backdrop(game);
    if(!game.bonus&&game.config){
      const tools=SnackStreetProps(ctx,game.config.cityIndex,game.sceneTime);
      tools.handFlag=london.handFlag;
      parade.audience.race(ctx,game,tools);
    }
  }
  function backdrop(game) {
    if(game.config?.cityIndex===4)return amsterdam.street(game);
    if (game.config?.cityIndex === 3) return berlin.street(game);
    if (game.config?.cityIndex === 2) return london.street(game);
    if (game.config?.cityIndex === 1) return seoul.street(game);
    const {inferno, fever, sceneTime} = game;
    const plate = inferno ? images.inferno : fever ? images.fever : images.normal;
    ctx.drawImage(prepared(plate), 0, 0, 390, 700);
    const time = fever || inferno ? festivalTime(game) : sceneTime;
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
      const mode = festivalMotion();
      const skyTime = time;
      festivalSky(skyTime, inferno);
      if (inferno && mode !== 'off') {
        cityLights(skyTime);
        overhead(skyTime, mode === 'gentle', true);
      }
      streetBreeze(skyTime, inferno);

      ctx.save();
      ctx.clip(new Path2D('M0 66H212L164 128H0Z'));
      for (const ship of fleet) airship(ship, inferno, skyTime);
      ctx.restore();
      // Keep the street lights behind the volunteer subdued.
      const strength = inferno ? .63 : .32;
      const shade = ctx.createRadialGradient(stationX, 202, 12, stationX, 202, 76);
      shade.addColorStop(0, 'rgba(12,19,43,' + strength + ')');
      shade.addColorStop(.5, 'rgba(14,22,48,' + strength * .8 + ')');
      shade.addColorStop(1, 'rgba(14,22,48,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(stationX - 76, 126, 152, 152);
    }
    if (inferno && festivalMotion() === 'full') embers(sceneTime);
    const count = inferno || fever ? 24 : 19;
    for (let i = 0; i < count; i++) {
      const phase = i * 1.618 + time * 2;
      const x = (i * 117.3 + time * (12 + i % 17)) % 435 - 22 + Math.sin(phase) * 14;
      const y = (i * 193.6 + time * (26 + i % 11)) % 734 - 17;
      if ((x < 80 && y < 205) || ((fever || inferno) && x < 181 && y < 162)) continue; // Keep the skyline clear of foreground petals.
      if ((inferno || fever) && (x - stationX) ** 2 + (y - 202) ** 2 < 48 ** 2) continue;
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + i % 4, 1.6 + Math.sin(phase), phase, 0, tau);
      ctx.fillStyle = i % 3 ? '#ffb9d7da' : '#fff6fae8';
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
      // Approach runners already have a costume. Their negative IDs and
      // partial look records must never index the regular character pools.
      let row = r.gateRow;
      if (row == null) {
        const gender = r.look.genderPresentation;
        const pool = gender < 2 ? cast[gender] : cast[Math.abs(r.id) % 2];
        const free = pool.filter(id => !used.has(id));
        const choices = free.length ? free : pool;
        row = free.find(id => id === 0 || id === 12) ??
          choices[Math.floor(r.seed * 173.731 + Math.abs(r.id)) % choices.length];
      }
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
    // Depth is not distance: drive leg cadence with race pace, not projection.
    view.speed = game.entryScene && game.traffic ? (r.stridePace ?? game.traffic.racePace(r)) : r.speed;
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
    const camera = running && state.row === 0 && (mode === 'normal' || r.projection);
    const directional = running && state.row !== 0;
    const s = scale * 112 / 296;
    // V1 also lifts the whole target on high scores. Do not stack jumps.
    // The directional cycles already include compression and takeoff.
    // Preserve the authored stride without doubling the lift.
    // Settle the final stride before the palm closes. Keep the powered
    // jump intact so Inferno still takes the pass at the apex.
    const settle = player.action?.rearSide && cel.frame.cell === 27
      ? Math.max(0, (410 - cel.local) / 110) : 1;
    const height = Math.max(cel.jump || 0, cel.lift * settle);
    const lift = directional ? 0 : Math.max(0, height * s + runnerVisualOffset(r));
    const baseY = game.runnerY?.(r) ?? r.y;
    const y = baseY + runnerVisualOffset(r) - lift;
    const side = player.action?.rearSide || 0;
    const rear = side ? rearFrame(cel) : -1;
    const mirror = side === 1 && cel.frame.cell >= 24 && cel.frame.cell <= 31;
    // R13 source coordinates, registered to the centre of each 326×334 cel.
    function anchor(key) {
      if (rear >= 0 && key === 'hand') {
        const [hx, hy] = rearHands[rear];
        return {x: cx + side * (90 - hx) * 336 / 180 * s * aspectCorrection,
                y: y + (hy * 336 / 180 - 201) * s};
      }
      const [u, v] = cel.frame[key] || [135, 95];
      return {x: cx + (mirror ? -1 : 1) * (u - 163) * s * aspectCorrection, y: y + (v - 200) * s};
    }
    return {row: state.row, camera, directional, x: cx, y, baseY, s, cel, anchor, lift, rear, mirror};
  }

  // Match the volunteer's ground plane without following the throwing hand.
  const stationX = 139, stationY = 252;
  const stationGround=game=>game.config?.cityIndex===3?berlin.desk.ground:stationY;
  function glance(game, r, scale) {
    const state = motion.get(r);
    const remaining = stationGround(game) - ((game.runnerY?.(r) ?? r.y) + 42 * scale);
    if (remaining <= 0) return 0;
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
    const turn=r.projection?r.projection.bend(pose.baseY+42*scale,r.lane):0;
    const curve=r.london?Math.abs(london.runnerX(r.y+4,r.lane)-london.runnerX(r.y,r.lane))/4:0;
    const viewLane=r.london && r.gateRow?(curve>.94?0:curve>.3?1:2):r.projection?(Math.abs(turn)<.24?2:Math.abs(turn)<.65?1:0):r.laneIndex;
    pose.viewLane=viewLane;
    pose.lean=turn*.072;
    const front = camera && viewLane === 2;
    const z = scale * 112 / (front ? 194 : 236);
    // Register the planted shoe, leaving the airborne frames' lift intact.
    const dy = r.projection ? y+42*scale-(front?221:249)*z : y-(front?141:159)*z;
    const dx = x - 96*z;
    const amount = glance(game, r, scale);
    // Each group of three strips keeps the same lane, body and footfall.
    // The farther lanes spend less time at the full turn.
    const stage = amount < .16 ? 0 : amount < [.58, .71, .83][r.laneIndex] ? 1 : 2;
    const strip = viewLane + 3 * stage;
    if(r.projection && turn>.24 && !stage)pose.mirror=true;
    return [sheet, cel.index * w, strip * h, w, h, dx, dy, 192 * z, 256 * z];
  }

  function athleteSprite(game, r, pose, scale) {
    const {camera, x, y, s, cel, rear} = pose;
    const frame = cel.frame.cell;
    if (pose.directional || camera) return strideSprite(game, r, pose, scale);
    if (rear >= 0) return [prepared(images.rear), rear * 180, pose.row * 180, 180, 180,
      x - 168 * s, y - 201 * s, 336 * s, 336 * s];
    if (pose.row) {
      const index = pose.row - 1;
      const page = images['team' + Math.floor(index / 3)];
      const line = (index % 3) * 7 + Math.floor(frame / 8);
      return [prepared(page), frame % 8 * 136, line * 136, 136, 136,
        x - 168 * s, y - 201 * s, 336 * s, 336 * s];
    }
    return [prepared(images.blue), frame % 8 * 216, Math.floor(frame / 8) * 224,
      216, 224, x - 163 * s, y - 201 * s, 326 * s, 336 * s];
  }

  // Project the current silhouette onto the road from the planted foot.
  // One small shared mask keeps the cost independent of phone pixel density.
  const mask = document.createElement('canvas');
  mask.width = 216;
  mask.height = 100;
  const shade = mask.getContext('2d');
  function castShadow(x, ground, scale, airborne, paint, opacity = airborne ? .21 : .32) {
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
    ctx.globalAlpha *= opacity;
    ctx.drawImage(mask, -57.6, -19.2, 172.8, 80);
    ctx.scale(1, .24);
    const contact = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
    contact.addColorStop(0, airborne ? '#25173c77' : '#25173cee');
    contact.addColorStop(1, '#25173c00');
    ctx.fillStyle = contact;
    ctx.fillRect(-22, -22, 44, 44);
    ctx.restore();
  }

  // Project positions across the wider road, but preserve local sprite proportions.
  let aspectCorrection = 1;
  const placed = [];
  function bibAt(x,y) {
    return placed.findLast(b => Math.abs(x-b.cx)<=b.width/2 && Math.abs(y-b.cy)<=b.height/2)?.runner;
  }

  function paintRunner(c, pose) {
    c.save();
    c.translate(pose.x,0);
    c.scale(aspectCorrection,1);
    c.translate(-pose.x,0);
    if (pose.lean) c.transform(1,0,-pose.lean,1,pose.lean*(pose.y+42*pose.scale),0);
    if (pose.mirror) {
      c.translate(2 * pose.x, 0);
      c.scale(-1, 1);
    }
    c.drawImage(...pose.sprite);
    c.restore();
  }

  // A short glint follows the item instead of expanding across the lane.
  function glint(x, y, size, progress) {
    if (!(progress > 0 && progress < 1) || reducedMotion()) return;
    ctx.save();
    ctx.globalAlpha *= Math.sin(Math.PI * progress);
    ctx.translate(x + size * (.24 + .29 * progress), y - size * (.28 + .26 * progress));
    ctx.scale(.8,1);
    glow(0, 0, 9, '#ffe990b0');
    path('M0 -5 Q.4 -.4 4 0 Q.4 .4 0 5 Q-.4 .4 -4 0 Q-.4 -.4 0 -5Z', '#fffbe1');
    dot(-6, 3 - 6 * progress, 1.1, '#ffdc82');
    ctx.restore();
  }

  function drawAthlete(pose, scale, badge) {
    const {cel, anchor, mirror} = pose;
    const {x, y, width: bibWidth} = badge;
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
      glint(hand.x, hand.y, size, (cel.local - clips[cel.name].illustrated.contactMs) / 280);
    }
    ctx.restore();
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
    if (correct && (game.runnerY?.(runner) ?? runner.y) + 42 * runnerScale(runner) > stationGround(game)) {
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
    if (correct && game.config?.cityIndex === 3) berlin.reward(game,runner);
    const player = motion.get(runner)?.player;
    if (!player) return false;
    if (!correct) {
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

  // Chest centres measured on the unnumbered vests, in world units
  // at scale 1. The camera and action sheets have different origins.
  const strideChest = [[2,-11],[0,-8],[-1,-11],[-4,-14],[-3,-11],[1,-7],[1,-11],[2,-13]];
  const actionChest = [
    [2,-3],[1,-4],[0,-4],[0,-4],[1,-4],[1,-5],[2,-4],[3,-5],
    [2,-3],[-1,-4],[-1,-3],[-2,-3],[3,-5],[1,-4],[0,-4],[-1,-3],
    [-2,-3],[0,-3],[2,-2],[6,-2],[12,-2],[5,-3],[0,-4],[-1,-3],
    [3,-3],[2,-3],[-1,-3],[-1,-3],[1,-3],[3,-2],[2,-3],[3,-3],
    [2,-5],[6,-6],[1,-10],[2,-10],[1,-9],[3,-3],[0,-5],[4,-4],
    [1,-11],[2,-9],[1,-8],[1,-11],[1,-11],[2,-9],[-1,-8],[1,-9]
  ];
  function chest(pose, runner) {
    if (pose.rear >= 0) return [0,-3];
    if (pose.camera && pose.viewLane === 2) return [1,-3];
    if (pose.directional || pose.camera) return strideChest[pose.cel.index];
    return actionChest[pose.cel.frame.cell] || [0,-4];
  }

  // Measuring on the live scene can flush pending canvas draws. Keep glyph
  // layout on an independent context and reuse quarter-pixel bib sizes.
  const ruler = document.createElement('canvas').getContext('2d');
  ruler.canvas.width = ruler.canvas.height = 1;
  const bibMetrics = new Map();
  function measureBib(text, font) {
    const key = font + ':' + text;
    let metrics = bibMetrics.get(key);
    if (!metrics) {
      ruler.font = '900 ' + font + 'px system-ui,-apple-system,sans-serif';
      metrics = ruler.measureText(text);
      if (bibMetrics.size >= 512) bibMetrics.clear();
      bibMetrics.set(key, metrics);
    }
    return metrics;
  }

  function drawBib(badge, cx, cy, guide) {
    const {width, height, font, text, boosted, squeeze, baseline} = badge;
    ctx.save();
    ctx.translate(cx,cy);
    const left = -width/2, top = -height/2;
    roundedRect(left,top+.8,width,height,1.7,'#10142d55');
    // Solid double edge marks a prior catch. The queued throw has a dashed ring.
    if(!guide && badge.runner.successes>0){
      roundedRect(left-2.5,top-2.5,width+5,height+5,4,'#ffce47','#261841',1.5);
    }
    if(highContrast())roundedRect(left,top,width,height,2,'#080b14','#fff',1.8);
    else roundedRect(left,top,width,height,1.7,boosted ? '#fff2bc' : '#fffef8','#222639b8',.8);
    ctx.fillStyle = boosted ? '#d79b39' : '#c64c50';
    ctx.fillRect(left+1,top+.5,width-2,1.15);
    ctx.scale(squeeze,1);
    ctx.font = '900 ' + font + 'px system-ui,-apple-system,sans-serif';
    ctx.fillStyle = highContrast()?'#fff':'#111931';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text,0,baseline);
    ctx.restore();
  }

  function athletes(game, runners) {
    // A moving athlete always strides, independent of light intensity.
    const cssScale = ctx.canvas.clientHeight / 700 || 1;
    aspectCorrection = cssScale / (ctx.canvas.clientWidth / 390 || 1);
    castRunners(runners);
    const badges = [];
    ctx.save();
    // Draw all shadows before any bodies or bibs, even during overtakes.
    const runnerPoses = runners.map(r => {
      const pose = poseFor(game, r);
      const scale = runnerScale(r);
      pose.scale = scale;
      pose.sprite = athleteSprite(game, r, pose, scale);
      const airborne = pose.directional || (r.projection && pose.camera) ? pose.cel.index % 4 >= 2 : pose.lift > 1;
      const foot = (r.projection || pose.directional) ? 42 * scale : pose.camera && r.laneIndex !== 2
        ? 40 * scale : (spec.groundY - 200) * pose.s;
      castShadow(pose.x, pose.baseY + foot, scale, airborne, c => paintRunner(c, pose));
      return pose;
    });
    // The London supply station sits on the far pavement, behind the lanes.
    if (game.config?.cityIndex === 3) berlin.footlights(game, runnerPoses, runners);
    if ([2,3,4].includes(game.config?.cityIndex)) staff(game);
    if(game.entryScene===london)london.drawPack(game.entryPack);
    for (const [i, runner] of runners.entries()) {
      const pose = runnerPoses[i];
      const scale = pose.scale;
      const [dx,dy] = chest(pose,runner);
      const text = runner.number == null ? '' : String(runner.number);
      const base = text.length >= 4 ? 19 : text.length === 3 ? 22 : 24;
      const font = Math.ceil(Math.max(18 / cssScale, base * scale) * 4) / 4;
      const metrics = measureBib(text, font);
      const squeeze = .95 * aspectCorrection;
      const pad = Math.max(2 / cssScale, 2.4 * scale);
      const width = Math.max(23 * scale, 15.5 / cssScale, metrics.width * squeeze + 2 * pad);
      const ascent = metrics.actualBoundingBoxAscent || font * .76;
      const descent = metrics.actualBoundingBoxDescent || 0;
      const height = ascent + descent + 2 * pad + 1;
      const baseline = (ascent - descent) / 2 + .6;
      // Lower the plate when the phone's minimum type size exceeds the vest.
      const clearance = Math.max(0, height * .5 - 7.6 * scale);
      const chestX=runner.projection && pose.lean ? (pose.mirror?-dx:dx)+pose.lean*(42-dy) : dx;
      const badge = {runner, x:pose.x + chestX * scale * aspectCorrection, y:pose.y + dy * scale + clearance,
        width, height, font, text, squeeze, baseline, boosted:runner.successes > 0};
      drawAthlete(pose, scale, badge);
      if(runner.projection && game.inferno && festivalMotion()!=='off'){
        // Reflect the lane lights only inside the lower leg and shoe pixels.
        shade.clearRect(0,0,mask.width,mask.height);
        shade.save();
        shade.translate(72,74);shade.scale(1/scale,1/scale);
        shade.translate(-pose.x,-pose.y-42*scale);
        paintRunner(shade,pose);
        shade.globalCompositeOperation='source-in';
        shade.setTransform(1,0,0,1,0,0);
        const light=shade.createLinearGradient(0,43,0,76);
        light.addColorStop(0,'#52dfff00');
        light.addColorStop(1,runner.lane<0?'#69faff88':'#ff78e788');
        shade.fillStyle=light;shade.fillRect(0,0,144,96);shade.restore();
        ctx.save();ctx.globalCompositeOperation='screen';
        ctx.drawImage(mask,0,0,144,96,pose.x-72*scale,pose.y-32*scale,144*scale,96*scale);
        ctx.restore();
      }
      if(game.entryScene){
        if(runner.bibGone)continue;
        if(runner.id<0){
          // Plate and ink share one transform and one opacity.
          if(!text)continue;
          const t=Math.max(0,Math.min(1,1+runner.y/24));
          const fade=t*t*(3-2*t);
          const fit=Math.min(1,45*scale/width);
          const zoom=fit+(1-fit)*fade;
          ctx.save();ctx.translate(badge.x,badge.y-clearance*(1-zoom));
          ctx.scale(zoom,zoom);ctx.globalAlpha*=fade;
          drawBib(badge,0,0);
          ctx.restore();
          continue;
        }
        // Only the top edge passing the canvas bottom releases a slot.
        if(badge.y-height/2>=700){runner.bibGone=true;continue;}
      }
      badges.push(badge);
    }
    drawRebound(game);
    // Foreground effects pass in front of bodies but behind every bib.
    if ([2,3,4].includes(game.config?.cityIndex)) {
      if (game.throwing) drawThrownSupply(game.throwing, game.runners, game);
      if (game.config.cityIndex === 2) london.foreground(game, runnerPoses, aspectCorrection);
      // A passing score or speech bubble must never hide a tap target.
      drawFeedback(game);
    } else if (game.config?.cityIndex === 1) {
      seoul.foreground(game, festivalMotion(), badges);
    } else if (game.config?.cityIndex === 0 && game.inferno && festivalMotion() !== 'off') {
      overhead(festivalTime(game), festivalMotion() === 'gentle', false);
    }
    if(game.config?.cityIndex<2){
      if(game.throwing)drawThrownSupply(game.throwing,game.runners,game);
      drawFeedback(game);
    }
    // Resolve crowded arrivals in screen space. A bib stays within its runner's tap area.
    placed.length = 0;
    for (const badge of badges.reverse()) {
      const {x, y, width, height} = badge;
      if (y < 0 || y > 700 + height / 2 || x < -width / 2 || x > 390 + width / 2) continue;
      const margin = width / 2 + 2;
      const inset = Math.max(margin, Math.min(390 - margin, x));
      // A four-digit plate near the right kerb can require more than
      // 15 world units on narrow screens. bibAt uses the final centre.
      const cx = game.config?.cityIndex === 2 ? inset : x + Math.max(-15, Math.min(15, inset - x));
      const cy = Math.max(height / 2 + 2, y);
      const offset = Math.min(26, height + 3);
      const candidates = [cy, cy - offset, cy + offset];
      const free = candidates.find(center => center >= height / 2 && center <= 700 &&
        !placed.some(b => Math.abs(b.cx - cx) < (b.width + width) / 2 + 2 &&
          Math.abs(b.cy - center) < (b.height + height) / 2 + 2));
      const pos = free ?? cy;
      placed.push({runner:badge.runner, cx, cy: pos, width, height});
      if(game.buffered?.id===badge.runner.id){
        ctx.save();
        const ring=()=>ctx.strokeRect(cx-width/2-3,pos-height/2-3,width+6,height+6);
        ctx.lineWidth=5;ctx.strokeStyle='#102337';ring();
        ctx.lineWidth=2.5;ctx.strokeStyle='#65ffed';ctx.setLineDash([6,2]);ring();ctx.restore();
      }
      drawBib(badge, cx, pos, game.phase==='guide');
    }
    ctx.restore();
  }

  // V1 slot centres and a lower touch margin keep quick swaps comfortable.
  const trayTop = 6;
  const trayHeight = 59;
  function trayHitY(y) {
    return y >= trayTop - 3 && y <= trayTop + trayHeight + 25;
  }

  function tray(queue, slots=3) {
    ctx.save();
    ctx.translate(0, trayTop);
    ctx.shadowColor = '#22153377';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    roundedRect(13, 0, 2+72*slots, trayHeight, 10, '#922643', '#60213b', 2);
    ctx.shadowColor = 'transparent';
    for (let i = 0; i < slots; i++) {
      const x = 50 + i * 72;
      const supply = queue[i];
      roundedRect(x - 33, 3, 66, trayHeight - 7, 7,
        i === 0 ? '#ffe9a9' : '#fff6e3', '#ecab72', 1.5);
      if (!supply) {
        label('↻', x, 29, 25, ink);
        continue;
      }
      item(supply, x, 39.5, 22);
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
  function tableSlot(x, y, city) {
    if(city===4){x-=amsterdam.desk.x;y-=amsterdam.desk.y;}
    if (city === 3) return -1; // Berlin bottles are scenery. Swap in the tray.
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

  const choices = [...document.querySelectorAll('#tokyoStaff button')];
  let male = window.SnackProfile.staff()==='male';
  function selectStaff(value) {
    male = value === 'male';
    for (const button of choices) button.setAttribute('aria-pressed', String(button.value === value));
  }
  selectStaff(male ? 'male' : 'female');
  for (const button of choices) button.addEventListener('click', () => {
    selectStaff(button.value);
    window.SnackProfile.setStaff(button.value);
  });
  // R15 rows alternate female/male in Normal, Fever and Inferno order.
  // The menu samples the same ready cel as the race, independently of Blue.
  const cellW = 224, cellH = 256;
  let previewCity;
  function previewStaff(city) {
    if(previewCity===city&&current.length&&!missing())return;
    previewCity = city;
    menu(city);
    const sheet=images[staffKeys[city]]||images.station;
    if(!staffKeys[city])load('station');
    for (const button of choices) {
      const canvas = button.querySelector('canvas');
      const row = Number(button.value === 'male');
      const paint = () => {
        if (previewCity !== city) return;
        const c = canvas.getContext('2d');
        c.clearRect(0, 0, canvas.width, canvas.height);
        const source = city === 4 ? [118,row*508,302,302] : city === 3 ? [52,row*320+4,160,160] : city === 2 ? [132, row*384+6, 160, 160] : city === 1 ? [116, row*444+6, 216, 216] : [52, row*cellH+12, 106, 106];
        c.drawImage(sheet, ...source, 0, 0, canvas.width, canvas.height);
      };
      if (sheet.complete && sheet.naturalWidth) paint();
      else sheet.addEventListener('load', paint, {once: true});
    }
  }


  // Reuse the race's own street plate, including the daytime crop for atlases.
  // Share the decoded atlases with both halves of the local duel.
  function drawSnack(c,type){
    const [x,y,w,h]=icons[type],scale=65/Math.max(w,h);
    if(!images.station.naturalWidth)return;
    c.clearRect(0,0,72,72);
    c.drawImage(images.station,x,6*cellH+y,w,h,36-w*scale/2,36-h*scale/2,w*scale,h*scale);
  }
  const sash=new Path2D('M49 89L60 82Q72 95 84 82L95 89L91 103L90 132H54L53 103Z');
  function drawRacer(c,index,frame,owner,action,cel){
    const sheet=images['run'+(index+1)],w=sheet.naturalWidth/8,h=w*4/3;
    if(!w)return;
    if(action){
      const image=prepared(images['team'+Math.floor(index/3)]);
      const cell=spec.frames[action][cel].cell;
      const line=(index%3)*7+Math.floor(cell/8);
      c.drawImage(image,cell%8*136,line*136,136,136,-32,-12,208,208);
      return;
    }
    c.drawImage(sheet,frame*w,0,w,h,0,0,144,192);
    if(owner===null)return;
    c.save();
    c.globalCompositeOperation='source-atop';
    c.translate(0,[0,-1,-3,-2,0,-1,-3,-2][frame]);
    c.fillStyle=owner?'#226aeb':'#ed2350';c.fill(sash);
    c.strokeStyle='#fff6d9';c.lineWidth=2;c.stroke(sash);
    c.restore();
  }
  function drawStreet(c,city){
    const plate=images[streets[city]];
    if(!plate?.naturalWidth)return false;
    const crop=[[0,0,plate.width,plate.height],[0,0,plate.width,plate.height],
      [0,235,841,1475],[40,0,515,941],[1,0,510,1024]][city];
    c.drawImage(plate,...crop,0,0,390,700);
    return true;
  }
  function previewRunner(canvas,index){
    load('run'+(index+1));
    const sheet=images['run'+(index+1)];
    function paint(){
      const w=sheet.naturalWidth/8,h=w*4/3;
      if(w)canvas.getContext('2d').drawImage(sheet,2*w,2*h,w,h,0,0,144,192);
    }
    if(sheet.complete&&sheet.naturalWidth)paint();
    else sheet.addEventListener('load',paint,{once:true});
  }
  let tourCity;
  function previewTour(city){
    if(tourCity===city&&complete.has(streets[city]))return;
    tourCity=city;
    const canvas=document.getElementById('tourArt'),c=canvas.getContext('2d');
    canvas.style.transform=city===0?"scaleX(-1)":"";
    c.clearRect(0,0,canvas.width,canvas.height);
    const plate=images[streets[city]];
    if(!plate)return;
    const draw=()=>{
      if(tourCity!==city||!plate.naturalWidth)return;
      const [x,y,w]=[[0,0,plate.naturalWidth],[0,0,plate.naturalWidth],
        [0,235,841],[40,0,515],[1,0,510]][city];
      c.drawImage(plate,x,y+w*.12,w,w*canvas.height/canvas.width,0,0,canvas.width,canvas.height);
    };
    if(plate.complete&&plate.naturalWidth)draw();
    else plate.addEventListener('load',draw,{once:true});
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
    const release = releaseFor(game);
    let frame = 0, lift = 0, tilt = 0;
    if (elapsed < .41) {
      // Retain the portrait throw clock. The palm opens on cel five.
      if (elapsed < release) frame = Math.floor(elapsed / release * 4);
      else {
        const follow = (elapsed - release) / (.41 - release);
        frame = follow < .26 ? 4 : follow < .54 ? 5 : follow < .78 ? 6 : 7;
      }
    } else {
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
        lift = (game.config?.cityIndex === 2 ? 1.5 : 10) * 4 * t * (1 - t);
        tilt = -.055 * Math.sin(tau * beat / 1.2);
      }
      if (game.phase === 'celebrate') lift = Math.max(lift, 12 * Math.abs(Math.sin(game.sceneTime * 10)));
    }
    if(game.config?.cityIndex===4)return amsterdam.station(game,row,elapsed,release,swap);
    if (game.config?.cityIndex === 3) return berlin.station(game,row,elapsed,release,swap);
    const londonStation = game.config?.cityIndex === 2;
    // Leave a narrow gap between the leading shoe and the painted kerb.
    const x = londonStation ? london.projectX(stationY, -1) - 2 - 13 * aspectCorrection : stationX;
    const y = stationY - lift;
    // Same scale for both volunteers and all three sets of clothes.
    // The station is just in front of the nearest cheering row.
    const scale = londonStation ? .33 : row === 4 ? .46 : .405;
    const [u, v] = game.config?.cityIndex === 2 ? london.palm(row, frame) : game.config?.cityIndex === 1 ? seoul.palm(row, frame) : hands[row][frame];
    const dx = (u - 111) * scale, dy = (v - 231) * scale;
    return {x, y, scale, row, frame, tilt, swap,
      grip: {x: x + aspectCorrection * (dx * Math.cos(tilt) - dy * Math.sin(tilt)),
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
    // Small diffuse fill on warm skin tones in the upper body.
    // Keep the alpha channel, ink, fabric and existing highlights intact.
    const fill = row >= 4 ? .32 : .19;
    for (let i = 0; i < 158 * cellW * 4; i += 4) {
      const r = data[i], g = data[i+1], b = data[i+2];
      if (data[i+3] < 220 || r < 100 || r <= g || g <= b) continue;
      const warmth = Math.min(1, (r-g) / 30, (g-b) / 22);
      const lift = fill * warmth * (r - 100) * (255 - r) / 155;
      data[i] += lift;
      data[i+1] += lift;
      data[i+2] += lift * .85;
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
      c.scale(aspectCorrection, 1);
      c.rotate(tilt);
      c.scale(scale, scale);
      if (game.config?.cityIndex === 2) {
        london.volunteer(c, row, frame);
      } else if (game.config?.cityIndex === 1) {
        seoul.volunteer(c, row, frame);
      } else if (row >= 2 && c === ctx) {
        const pose = frontLitPose(row, frame);
        c.drawImage(pose, -111, -231, cellW, cellH);
      } else {
        c.drawImage(images.station, frame * cellW, row * cellH, cellW, cellH,
          -111, -231, cellW, cellH);
      }
      c.restore();
    }
    // Keep the shadow on the pavement and soften it through the jump.
    const jump = Math.min(1, (stationY - y) / 10);
    const grounded = row >= 4 ? .55 : row >= 2 ? .49 : .41;
    const inLondon = game.config?.cityIndex === 2;
    const inBerlin = game.config?.cityIndex === 3;
    const inAmsterdam=game.config?.cityIndex===4;
    if(inAmsterdam){
      amsterdam.paint(game,row,frame);
      ctx.save();ctx.translate(amsterdam.desk.x,amsterdam.desk.y);
      ctx.fillStyle="#43233a52";ctx.beginPath();ctx.moveTo(67,319);ctx.lineTo(107,322);ctx.lineTo(137,278);ctx.lineTo(98,276);ctx.closePath();ctx.fill();
      table(game.supplies.queue);ctx.restore();
    }
    else if (inBerlin) berlin.paint(game, row, tilt);
    else {
      castShadow(x, stationY, inLondon ? .77 : .92, jump > .1, paintStaff, grounded + (.22 - grounded) * jump);
      paintStaff(ctx);
      table(game.supplies.queue);
    }
    // Keep the value stable while the hand moves through the exchange.
    if (elapsed < releaseTime || game.throwing?.hit || !game.throwing) {
      const supply = elapsed < releaseTime ? game.throwing.supply : game.supplies.held;
      const pickup = game.throwing?.hit ? Math.max(0, Math.min(1, (elapsed - .41) / .19)) : 1;
      const fruit = supply.type === 'orange' || supply.type === 'apple';
      const size = ((fruit ? 19 : 22) + 3 * swap) * Math.sqrt(pickup) * (inLondon || inBerlin || inAmsterdam ? .86 : 1);
      if (size > 0) {
        item(supply, grip.x, grip.y + 9 * (1 - pickup), size, tilt - .12);
        // The original R15 fingers sit in front of the held supply.
        if (game.config?.cityIndex === 0 && row < 4 && (frame < 4 || frame >= 6) && pickup > .65) {
          // The two recovery poses return to the same cupped grip.
          const fingers = frame >= 6 ? 0 : frame;
          ctx.drawImage(images.station, 600 + fingers * 64, 6 * cellH + row * 40, 64, 40,
            grip.x - 16 * scale, grip.y + (row < 2 ? 5 * scale : 0), 32 * scale, 20 * scale);
        }
      }
      if (game.swapCue) glint(grip.x, grip.y, size, game.swapCue.age / game.swapCue.duration);
      const cx = inAmsterdam ? 137 : inBerlin ? berlin.desk.x+berlin.desk.scale*280 : x + (inLondon ? 30 : 36), cy = inAmsterdam ? 212 : inBerlin ? berlin.desk.top+5 : stationY - (inLondon ? 86 : 104);
      const w = inLondon ? 17 : 21, h = inLondon ? 14 : 17;
      roundedRect(cx - w, cy - h, 2*w, 2*h, 9, '#fff9dc', '#a62a4d', 2.6);
      label(supply.number, cx, cy, (inLondon ? 22 : 28) + 2 * swap, ink);
    }
  }

  function seoulFallback(game, road) {
    seoul.street(game, road);
    // The simplified runners are painted afterwards, above all lights.
    seoul.foreground(game, festivalMotion(), []);
  }

  const parade=SnackParade(images.runners,images.london_crowd,prepared);
  return {parade, prepare, releaseLater, berlin, amsterdam, london, seoulFallback, previewStaff, previewTour, previewRunner, drawSnack, drawRacer, drawStreet, bibAt, plateFor:r=>placed.find(b=>b.runner===r), ready, missing, preload, street, athletes, tray, trayHitY, tableSlot, hand: game => staffPose(game, game.throwing?.elapsed ?? Infinity).grip, staff, item, launch, reach, target, impact};
}
