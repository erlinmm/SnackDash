/* SnackDash Impact VFX V4. A bounded, analytic, layered particle system.
 * Presentation-only clocks and RNG. Camera strength is in CSS screen pixels.
 * The same profiles, emitter and compositor run in the game and Impact Lab.
 */
(function(root){
  'use strict';
  const TAU=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
  const MODES=['normal','fever','inferno'];
  const INTENSITIES={standard:{stop:.66,shake:.65,count:.75,radius:.83,life:.92,audio:.78},
    heavy:{stop:1,shake:1,count:1,radius:1,life:1,audio:1},
    extreme:{stop:1.18,shake:1.25,count:1.2,radius:1.13,life:1.05,audio:1.08}};
  const defaults={
    normal:{stop:[8,22],shake:[.7,1.9],shakeMs:[85,120],count:[12,22],life:330,rings:1,radius:52,minRadiusCss:16,palette:['#fffce0','#50e9b5','#caffdf','#ffdc76']},
    fever:{stop:[85,125],shake:[5,9],shakeMs:[220,310],count:[64,108],life:850,rings:2,radius:150,minRadiusCss:46,palette:['#fffce0','#ffba36','#ff7138','#ff4d7a','#ff9fd9']},
    inferno:{stop:[125,185],shake:[9,16],shakeMs:[350,450],count:[120,220],life:1280,rings:3,radius:216,minRadiusCss:72,palette:['#fffbd5','#ffcf37','#ff7b25','#ff3939','#f95bc3','#a78bff']}
  };
  const intensityName=(name,config={})=>Object.hasOwn(INTENSITIES,name)?name:Object.hasOwn(INTENSITIES,config.defaultIntensity)?config.defaultIntensity:'heavy';
  function profile(mode,combo=0,hits=1,reduced=false,config={},intensity){
    if(!MODES.includes(mode))throw Error('Unknown impact mode');
    const p={...defaults[mode],...config[mode]},tier=clamp(Math.floor(Number(hits)||1),1,4);
    const c=clamp((Number(combo)||0)/(mode==='inferno'?25:mode==='fever'?15:10),0,1);
    const q=clamp((tier-1)/3*.76+c*.24,0,1),name=intensityName(intensity,config),f=INTENSITIES[name];
    const range=a=>Array.isArray(a)?lerp(a[0],a[1],q):a;
    const high=mode!=='normal',strength=high?f:INTENSITIES.heavy;
    const count=Math.round(range(p.count)*strength.count*(reduced?.25:1));
    return {mode,tier,combo,weight:q,intensity:name,stopMs:reduced?0:Math.min(220,Math.round(range(p.stop)*strength.stop)),
      shake:reduced?0:range(p.shake)*strength.shake,shakeMs:Math.round(range(p.shakeMs)),
      count:clamp(count,4,265),life:p.life*(.84+.16*q)*strength.life*(reduced?.72:1),rings:reduced?1:p.rings,
      radius:p.radius*(.9+.25*q)*strength.radius*(reduced?.63:1),minRadiusCss:p.minRadiusCss*strength.radius*(reduced?.55:1),
      palette:p.palette.slice(),reduced,entry:false,audioGain:strength.audio};
  }
  function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
  function viewScale(value){return Number.isFinite(value)&&value>0?Math.max(.05,value):1}
  function create(config={}){
    const cap=clamp(Math.floor(config.maxParticles??560),32,800),bursts=[],particles=[],trails=[],shakes=[],accents=[],flashes=[];
    let serial=0,last=null,lastFlashAt=-Infinity;const textures=new Map();
    function prune(t){
      for(const list of [bursts,particles,trails,shakes,accents,flashes])for(let i=list.length-1;i>=0;i--)if(t>=list[i].end)list.splice(i,1);
    }
    function append(p){
      if(particles.length>=cap)particles.shift();
      particles.push(p);
    }
    function spawn(b,kind,at,x,y,vx,vy,size,life,color,spin=0){
      append({kind,start:at,end:at+life,life,x,y,vx,vy,size,color,spin,seed:b.seed});
    }
    function travel(u){return (1-Math.exp(-u*3.3))/3.3}
    function gravity(kind){return kind==='spark'||kind==='shard'?125:kind==='ember'?48:kind==='petal'?22:kind==='smoke'?-30:-42}
    function particlePosition(p,u){const d=travel(u);return {x:p.x+p.vx*d,y:p.y+p.vy*d+gravity(p.kind)*u*u}}
    function burst(x,y,scale,p,t,seed,secondary=false){
      const r=rng(seed),b={x,y,scale,p,start:t,end:t+p.life,seed,secondary};
      bursts.push(b);if(bursts.length>18)bursts.shift();
      const hot=p.mode!=='normal',inferno=p.mode==='inferno',R=p.radius*scale;
      for(let i=0;i<p.count;i++){
        const a=r()*TAU,v=(.38+r()*.96)*R*(hot?4.1:3.1);
        const kind=i%13===0&&inferno?'smoke':hot&&i%4===0?'flame':hot&&i%9===0?'shard':i%7===0?'ember':p.mode==='fever'&&config.city==='tokyo'&&i%6===0?'petal':'spark';
        const life=p.life*(.34+r()*.61)*(kind==='flame'?.66:1);
        const size=(kind==='flame'?20+r()*42:kind==='smoke'?30+r()*46:kind==='ember'?3+r()*5:kind==='petal'?5+r()*7:kind==='shard'?3+r()*4:2+r()*3.7)*scale;
        const color=p.palette[Math.floor(r()*p.palette.length)],at=t+(i%3===0?0:r()*(kind==='smoke'?65:32));
        const vx=Math.cos(a)*v,vy=Math.sin(a)*v*.82;
        spawn(b,kind,at,x,y,vx,vy,size,life,color,(r()-.5)*10);
        // A delayed firework daughter starts at the analytic parent position.
        if(!p.reduced&&inferno&&kind==='spark'&&i%10===1){
          const delay=145+r()*175,u=delay/1000,px=x+vx*travel(u),py=y+vy*travel(u)+gravity(kind)*u*u;
          for(let j=0;j<6;j++){const d=j*TAU/6+r()*.32;spawn(b,'spark',at+delay,px,py,Math.cos(d)*v*.42,Math.sin(d)*v*.42,size*.72,310+r()*320,color)}
        }
      }
      return b;
    }
    function pulse(t,p,angle,weight=1,duration=p.shakeMs){
      if(p.shake<=0)return;
      shakes.push({start:t,end:t+duration,duration,amplitude:p.shake*weight,angle});if(shakes.length>14)shakes.shift();
    }
    function trigger(e,t,reduced=false){
      if(!Number.isFinite(t)||!Number.isFinite(e.x)||!Number.isFinite(e.y))return null;
      prune(t);
      const p=profile(e.mode,e.combo,e.successes,reduced,config,e.intensity),css=viewScale(e.cssScale),height=e.height||720;
      // Scale by rendered body height, not by the source image's pixel density.
      // A near/far distinction remains, but a far hit cannot disappear.
      const nominal=clamp(e.scale||1,.78,1.42),radius=Math.min(height*.46,Math.max(p.radius*nominal,p.minRadiusCss/css));
      const scale=radius/p.radius,angle=Number.isFinite(e.angle)?e.angle:-.35,seed=(e.seed??(++serial*2654435761))>>>0;
      p.entry=!!e.entry;
      last={...p,at:t,x:e.x,y:e.y,radiusLogical:radius,radiusCss:radius*css,cssScale:css};
      burst(e.x,e.y,scale,p,t,seed);
      pulse(t,p,angle);
      // Single, brief, warm full-canvas accent on repeated Inferno catches.
      // No strobe; throttle independent of the hit rate or particle effects.
      const allowFlash=config.version>=4?(e.flash??!reduced):!reduced&&e.flash!==false;
      if(config.fullScreenFlash&&allowFlash&&p.mode==='inferno'&&p.tier>=2&&t-lastFlashAt>=(config.flashIntervalMs??550)){
        lastFlashAt=t;const life=config.flashMs??125,peak=config.flashPeaks?.[p.tier-2]??(p.tier===4?.48:p.tier===3?.39:.30);
        flashes.push({start:t,end:t+life,life,peak,width:e.width||1280,height});
      }
      if(!reduced&&p.mode!=='normal'){
        // Repeat hits are distinct choreography: off-axis follow-up blasts,
        // widening shock fronts and a second camera impulse, not just a resize.
        const secondary=(dx,dy,s,n,life,delay,tag,weight)=>{
          const a=angle+Math.atan2(dy,dx);
          burst(e.x+dx*scale,e.y+dy*scale,scale*s,{...p,count:Math.ceil(p.count*n),life:p.life*life,rings:p.tier===4?2:1},t+delay,seed^tag,true);
          pulse(t+delay,p,a,weight,Math.min(220,p.shakeMs*.55));
        };
        if(p.tier>=2)secondary(25,-18,.78,.27,.72,105,21,.28);
        if(p.tier>=3)secondary(-49,29,.66,.22,.66,210,59,.36);
        if(p.tier===4)secondary(48,34,.86,.29,.73,315,73,.49);
        if(p.entry){
          const w=e.width||1280,h=height;
          for(let i=0;i<2;i++)burst(w*(i?.78:.28),h*.25,.91,{...p,count:Math.ceil(p.count*.24),rings:1,life:p.life*.72},t+140+i*130,seed^(102+i),true);
        }
        if(p.entry||p.tier>=3){
          accents.push({start:t,end:t+370,life:370,p,width:e.width||1280,height});
          if(accents.length>5)accents.shift();
        }
      }
      return p;
    }
    function trail(x,y,t,mode,scale,seed){
      if(mode==='normal'||!Number.isFinite(x+y+t))return;
      prune(t);const r=rng(seed>>>0),palette=(config[mode]?.palette||defaults[mode].palette);
      if(trails.length>=84)trails.shift();
      const sz=clamp(scale,.65,1.5);
      for(let i=0;i<2;i++){
        if(trails.length>=84)trails.shift();
        const life=360+r()*250;
        trails.push({kind:i?'spark':'ember',x:x+(r()-.5)*14,y:y+(r()-.5)*9,vx:-80-r()*100,vy:-30-r()*55,start:t,end:t+life,life,size:sz*(3+r()*5),color:palette[Math.abs(seed+i)%palette.length]||palette[0],spin:0});
      }
    }
    function cameraCss(t){
      let x=0,y=0;
      for(const s of shakes){
        const a=t-s.start;if(a<0||a>=s.duration)continue;
        // Broad alternating kicks survive 30/60 fps sampling. A slower
        // damped directional oscillator is much more legible than jitter.
        const held=config.version>=4?Math.min(28,s.duration*.12):0,age=Math.max(0,a-held);
        const q=age/Math.max(1,s.duration-held),d=(1-q)**1.25*s.amplitude;
        const u=Math.cos(age*(config.version>=4?.062:.047))*d,v=Math.sin(age*.063)*d*.34;
        x+=u*Math.cos(s.angle)-v*Math.sin(s.angle);y+=u*Math.sin(s.angle)+v*Math.cos(s.angle);
      }
      const length=Math.hypot(x,y),limit=clamp(config.maxShakeCss??22,1,24);
      if(length>limit){x*=limit/length;y*=limit/length}
      return {x,y};
    }
    function camera(t,cssScale=1){const p=cameraCss(t),s=viewScale(cssScale);return {x:p.x/s,y:p.y/s}}
    function canvas(w,h){
      let c;
      try{if(typeof OffscreenCanvas!=='undefined')c=new OffscreenCanvas(w,h)}catch(_){}
      if(!c){c=document.createElement('canvas');c.width=w;c.height=h}
      return c;
    }
    function texture(color,kind){
      const key=color+'/'+kind;if(textures.has(key))return textures.get(key);
      const n=96,c=canvas(n,n),g=c.getContext('2d');
      const radial=(x,y,r,stops)=>{
        const grad=g.createRadialGradient(x,y,0,x,y,r);
        for(const [at,ink] of stops)grad.addColorStop(at,ink);
        g.fillStyle=grad;g.fillRect(0,0,n,n);
      };
      if(kind==='smoke'){
        // Overlapping soft lobes form a turbulent, translucent cloud.
        for(const [x,y,r] of [[32,54,30],[52,34,31],[63,61,32],[45,66,26]])radial(x,y,r,[[0,'rgba(68,37,47,.42)'],[.48,'rgba(87,48,59,.22)'],[1,'rgba(66,32,45,0)']]);
      }else if(kind==='flame'){
        // A tapered, uneven flame tongue rather than a blurred circle.
        g.save();g.beginPath();g.moveTo(47,4);g.bezierCurveTo(51,25,71,35,67,53);
        g.bezierCurveTo(79,46,83,61,74,77);g.bezierCurveTo(61,98,27,91,19,70);
        g.bezierCurveTo(12,51,30,46,30,30);g.bezierCurveTo(39,43,48,26,47,4);g.closePath();g.clip();
        radial(48,62,50,[[0,'#fffbd8'],[.22,'#fff2a2'],[.48,color+'e6'],[.74,color+'88'],[1,color+'00']]);
        radial(42,74,22,[[0,'#fffef1'],[.43,'#ffcd68b0'],[1,color+'00']]);g.restore();
      }else{
        radial(48,48,46,[[0,'#fffef2'],[.14,'#fff5c6'],[.34,color+'ee'],[.62,color+'57'],[1,color+'00']]);
      }
      if(textures.size>=64)textures.delete(textures.keys().next().value);textures.set(key,c);return c;
    }
    function disk(ctx,x,y,r,color,alpha,kind='glow'){
      if(r<=0||alpha<=0)return;ctx.globalAlpha=clamp(alpha,0,1);ctx.drawImage(texture(color,kind),x-r,y-r,r*2,r*2);
    }
    function drawParticle(ctx,p,t){
      const a=t-p.start;if(a<0||t>=p.end)return;
      const q=a/p.life,u=a/1000,alpha=(1-q)**1.2*Math.min(1,(a+18)/23),pos=particlePosition(p,u),x=pos.x,y=pos.y;
      if(p.kind==='spark'){
        const velocity=Math.exp(-u*3.3),d=(.019+.036*(1-q))*velocity;
        ctx.globalAlpha=alpha*.94;ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(1,p.size*(1-q)*.91);ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(x-p.vx*d,y-p.vy*d);ctx.lineTo(x,y);ctx.stroke();
        if(p.size>2.5)disk(ctx,x,y,p.size*1.8,p.color,alpha*.68);
      }else if(p.kind==='shard'){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(p.vy,p.vx)+p.spin*u*.36);
        ctx.globalAlpha=alpha*.85;ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(p.size*2.5,0);ctx.lineTo(-p.size,-p.size*.55);ctx.lineTo(-p.size*.55,p.size*.75);ctx.closePath();ctx.fill();ctx.restore();
      }else if(p.kind==='petal'){
        ctx.save();ctx.translate(x,y);ctx.rotate(p.spin*u);ctx.globalAlpha=alpha*.85;ctx.fillStyle='#ffadd5';ctx.beginPath();ctx.ellipse(0,0,p.size,p.size*.48,0,0,TAU);ctx.fill();ctx.restore();
      }else if(p.kind==='flame'){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(p.vy,p.vx)+Math.PI/2+p.spin*u*.11);ctx.scale(.8,1.48);
        disk(ctx,0,0,p.size*(.78+q*.68),p.color,alpha*.78,'flame');ctx.restore();
      }else disk(ctx,x,y,p.size*(p.kind==='smoke'?(1+q*1.65):1),p.color,alpha*(p.kind==='smoke'?.74:.8),p.kind==='smoke'?'smoke':'glow');
    }
    function ring(ctx,b,t){
      const a=t-b.start,r=b.p.radius*b.scale;
      for(let i=0;i<b.p.rings;i++){
        const q=(a-i*47)/(225+i*83);if(q<0||q>=1)continue;
        const k=.1+.99*(1-(1-q)**2.4),rx=r*k,ry=rx*.77,alpha=(1-q)**1.35*(b.p.reduced?.36:.9);
        // The dark pressure rim keeps the bright wave legible even over
        // daytime pavement. The luminous inner edge is translucent.
        ctx.globalCompositeOperation='source-over';ctx.globalAlpha=alpha*.35;ctx.strokeStyle='#743b48';ctx.lineWidth=(6.4-i)*b.scale*(1-q)+1;
        ctx.beginPath();ctx.ellipse(b.x,b.y,rx,ry,0,0,TAU);ctx.stroke();
        ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;ctx.strokeStyle=b.p.palette[i%b.p.palette.length];ctx.lineWidth=Math.max(1,(4.8-i*.7)*b.scale*(1-q));
        ctx.beginPath();ctx.ellipse(b.x,b.y,rx,ry,0,0,TAU);ctx.stroke();
      }
    }
    function core(ctx,b,t){
      const a=t-b.start;if(a<0||a>165)return;
      const r=b.p.radius*b.scale,hot=b.p.mode!=='normal',q=a/165,white=Math.max(0,1-a/92);
      const s=r*(hot?.24:.18)*(1+.72*Math.min(1,a/70)),fade=(1-q)**1.55;
      // A warm, opaque-enough combustion body, with a glowing white core.
      ctx.globalCompositeOperation='source-over';disk(ctx,b.x,b.y,s*1.45,b.p.palette[2],fade*.9,'flame');
      if(!b.p.reduced&&hot){
        const random=rng(b.seed^0xaabbccdd),rays=b.p.mode==='inferno'?14:9;
        ctx.save();ctx.translate(b.x,b.y);
        ctx.globalAlpha=fade*.87;
        for(let i=0;i<rays;i++){
          const angle=i*TAU/rays+(random()-.5)*.36,len=r*(.42+random()*.43)*(.64+q*.56),w=(3+random()*8)*b.scale*(1-q*.7);
          ctx.save();ctx.rotate(angle);ctx.fillStyle=b.p.palette[2+i%(b.p.palette.length-2)];
          ctx.beginPath();ctx.moveTo(s*.23,-w*.22);ctx.quadraticCurveTo(len*.54,-w,len,0);ctx.quadraticCurveTo(len*.48,w,s*.23,w*.16);ctx.closePath();ctx.fill();ctx.restore();
        }
        ctx.restore();
      }
      ctx.globalCompositeOperation='lighter';disk(ctx,b.x,b.y,s*1.08,b.p.palette[1],fade*.82);
      if(white>0){
        disk(ctx,b.x,b.y,s*.62,b.p.palette[0],white*.94);
        ctx.globalAlpha=white*.92;ctx.fillStyle='#fffce5';ctx.beginPath();ctx.ellipse(b.x,b.y,s*.22,s*.17,0,0,TAU);ctx.fill();
      }
    }
    function edgeTexture(color){
      const key='edge/'+color;if(textures.has(key))return textures.get(key);
      const c=canvas(160,90),g=c.getContext('2d');g.save();g.translate(80,45);g.scale(80,45);
      const grad=g.createRadialGradient(0,0,.61,0,0,1.36);
      grad.addColorStop(0,color+'00');grad.addColorStop(.76,color+'0a');grad.addColorStop(1,color+'9c');g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
      if(textures.size>=64)textures.delete(textures.keys().next().value);textures.set(key,c);return c;
    }
    function flashAlpha(t){
      return flashes.reduce((a,f)=>{const age=t-f.start,held=config.version>=4?Math.min(40,f.life*.25):0;return age>=0&&age<f.life?Math.max(a,f.peak*(1-Math.max(0,age-held)/Math.max(1,f.life-held))**1.5):a},0);
    }
    function draw(ctx,t,layer='front',options={}){
      prune(t);ctx.save();
      if(layer==='screen'){
        if(options.glow!==false){
          ctx.globalCompositeOperation='source-over';
          for(const a of accents){const age=t-a.start;if(age<0||age>=a.life)continue;ctx.globalAlpha=.58*(1-age/a.life)**1.7;ctx.drawImage(edgeTexture(a.p.palette[2]),0,0,a.width,a.height)}
          if(options.flash!==false){const alpha=flashAlpha(t),f=flashes.at(-1);if(f&&alpha>0){ctx.globalAlpha=alpha;ctx.fillStyle='#fff2d4';ctx.fillRect(0,0,f.width,f.height);}}
        }
      }else if(layer==='back'){
        ctx.globalCompositeOperation='source-over';
        if(options.smoke!==false)for(const p of particles)if(p.kind==='smoke')drawParticle(ctx,p,t);
        if(options.glow!==false){for(const b of bursts){
          const a=t-b.start;if(a<0||a>=b.p.life)continue;const q=a/b.p.life,r=b.p.radius*b.scale;
          // An ember-colored halo under the runner with a clear alpha falloff.
          ctx.globalCompositeOperation='source-over';disk(ctx,b.x,b.y,r*(.38+q*.52),b.p.palette[2],.25*(1-q)**2);
          ctx.globalCompositeOperation='lighter';disk(ctx,b.x,b.y,r*(.35+q*.58),b.p.palette[1],.34*(1-q)**2);
        }}
      }else{
        if(options.particles!==false){
          ctx.globalCompositeOperation='source-over';
          for(const p of particles)if(p.kind==='flame'||p.kind==='shard'||p.kind==='petal')drawParticle(ctx,p,t);
          ctx.globalCompositeOperation='lighter';
          for(const p of particles)if(p.kind==='spark'||p.kind==='ember')drawParticle(ctx,p,t);
          for(const p of trails)drawParticle(ctx,p,t);
        }
        if(options.rings!==false)for(const b of bursts)ring(ctx,b,t);
        if(options.glow!==false)for(const b of bursts)core(ctx,b,t);
      }
      ctx.restore();
    }
    return {trigger,trail,camera,cameraCss,flashAlpha,draw,profile:(mode,combo,hits,reduced=false,intensity)=>profile(mode,combo,hits,reduced,config,intensity),
      clear(){bursts.length=particles.length=shakes.length=trails.length=accents.length=flashes.length=0;last=null;serial=0;lastFlashAt=-Infinity},
      stats(t,cssScale=1){prune(t);return {particles:particles.filter(p=>t>=p.start).length,scheduled:particles.length,trails:trails.length,bursts:bursts.length,cap,last:last&&{...last},camera:camera(t,cssScale),cameraCss:cameraCss(t),flashAlpha:flashAlpha(t)}}};
  }
  // Original synthesized audio. A bounded compressor keeps the stronger
  // attack and layered low/mid-frequency punch from clipping phone speakers.
  const noiseBuffers=new WeakMap();
  function audio(ac,p){
    if(!ac||!p)return;
    const t=ac.currentTime+.004,heavy=p.mode==='inferno',fever=p.mode==='fever',w=p.weight;
    const master=ac.createGain(),compressor=ac.createDynamicsCompressor();
    master.gain.value=.68*(p.audioGain||1);compressor.threshold.value=-14;compressor.knee.value=12;compressor.ratio.value=5;compressor.attack.value=.003;compressor.release.value=.13;
    master.connect(compressor);compressor.connect(ac.destination);
    const voice=(at,f,to,dur,vol,wave)=>{
      const osc=ac.createOscillator(),g=ac.createGain();osc.type=wave;osc.frequency.setValueAtTime(f,at);osc.frequency.exponentialRampToValueAtTime(to,at+dur);
      g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.003);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
      osc.connect(g);g.connect(master);osc.start(at);osc.stop(at+dur+.01);
    };
    if(!noiseBuffers.has(ac)){const b=ac.createBuffer(1,Math.ceil(ac.sampleRate*.65),ac.sampleRate),d=b.getChannelData(0),r=rng(9287);for(let i=0;i<d.length;i++)d[i]=r()*2-1;noiseBuffers.set(ac,b)}
    function noise(at,dur,frequency,vol){
      const n=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();n.buffer=noiseBuffers.get(ac);
      f.type='lowpass';f.frequency.setValueAtTime(frequency,at);f.frequency.exponentialRampToValueAtTime(180,at+dur);
      g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.004);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
      n.connect(f);f.connect(g);g.connect(master);n.start(at);n.stop(at+dur);
    }
    voice(t,heavy?220:fever?350:690,heavy?62:fever?140:360,heavy?.29:.13,.19+w*.1,'sine');
    voice(t,heavy?415:fever?590:1450,heavy?120:fever?250:690,heavy?.14:.065,.13,'triangle');
    voice(t,1680+w*370,520,.065,.095,'triangle');
    if(heavy||fever){
      noise(t,heavy?.37:.23,heavy?6700:4200,.31+w*.11);
      const delays=[.105,.21,.315];
      for(let i=0;i<p.tier-1;i++){
        const at=t+delays[i];voice(at,heavy?290+i*50:760+i*130,heavy?87:260,.14,.12,'triangle');noise(at,.12,5200+i*650,.115);
      }
    }
    const end=ac.createOscillator();const silent=ac.createGain();silent.gain.value=0;end.connect(silent);silent.connect(master);
    end.onended=()=>{master.disconnect();compressor.disconnect();silent.disconnect()};end.start(t);end.stop(t+.79);
  }
  const api={create,profile,defaults,intensityName,INTENSITIES};
  api.audio=audio;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SnackDashVfx=api;
})(typeof window!=='undefined'?window:globalThis);
