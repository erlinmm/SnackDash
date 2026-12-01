/* SnackDash impact VFX V1. Shared by the game and the offline QA lab.
 * Analytic particles use an independent presentation clock (milliseconds).
 * No gameplay RNG, physics, scores or DOM mutation. */
(function(root){
  'use strict';
  const TAU=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
  const MODES=['normal','fever','inferno'];
  const defaults={
    normal:{stop:[0,12],shake:[0,1],shakeMs:65,count:[8,14],life:280,rings:1,radius:46,palette:['#e0fff7','#72e6bb','#fff4bd']},
    fever:{stop:[35,65],shake:[2,5],shakeMs:170,count:[30,60],life:720,rings:2,radius:105,palette:['#fff6c6','#ffc34b','#ff785b','#ff91c7']},
    inferno:{stop:[65,110],shake:[5,12],shakeMs:270,count:[60,120],life:1150,rings:3,radius:155,palette:['#fffbd4','#ffd34e','#ff7437','#ff375d','#bb91ff']}
  };
  function profile(mode,combo=0,hits=1,reduced=false,config={}){
    if(!MODES.includes(mode))throw Error('Unknown impact mode');
    const p={...defaults[mode],...config[mode]},tier=clamp(Math.floor(Number(hits)||1),1,4);
    const c=clamp((Number(combo)||0)/(mode==='inferno'?25:mode==='fever'?15:10),0,1);
    const q=clamp((tier-1)/3*.76+c*.24,0,1);
    const mixRange=a=>lerp(a[0],a[1],q);
    return {mode,tier,combo,weight:q,stopMs:reduced?0:Math.round(mixRange(p.stop)),shake:reduced?0:mixRange(p.shake),
      shakeMs:p.shakeMs,count:Math.round(mixRange(p.count)*(reduced?.32:1)),life:p.life*(.8+.2*q),rings:reduced?1:p.rings,
      radius:p.radius*(.85+.25*q),palette:p.palette.slice(),reduced,entry:false};
  }
  function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
  function create(config={}){
    const cap=clamp(Math.floor(config.maxParticles??480),32,800),bursts=[],particles=[],trails=[],shakes=[];
    let serial=0,last=null;
    const textures=new Map();
    function prune(t){
      for(const list of [bursts,particles,trails,shakes])for(let i=list.length-1;i>=0;i--)if(t>=list[i].end)list.splice(i,1);
    }
    function append(p){if(particles.length>=cap)particles.shift();particles.push(p)}
    function spawn(b,kind,at,x,y,vx,vy,size,life,color,spin=0){
      append({kind,start:at,end:at+life,life,x,y,vx,vy,size,color,spin,seed:b.seed});
    }
    function burst(x,y,scale,p,t,seed,secondary=false){
      const r=rng(seed),b={x,y,scale,p,start:t,end:t+p.life,seed,secondary};bursts.push(b);
      if(bursts.length>16)bursts.shift();
      for(let i=0;i<p.count;i++){
        const a=r()*TAU,v=(.35+r()*.65)*p.radius*scale,kind=i%7===0?'ember':p.mode!=='normal'&&i%5===0?'flame':p.mode==='inferno'&&i%11===0?'smoke':p.mode==='fever'&&config.city==='tokyo'&&i%6===0?'petal':'spark';
        const life=p.life*(.3+r()*.68),sz=(kind==='flame'?18+r()*31:kind==='smoke'?32+r()*38:kind==='ember'?2+r()*4:kind==='petal'?5+r()*5:1.5+r()*2.8)*scale;
        const color=p.palette[Math.floor(r()*p.palette.length)];
        spawn(b,kind,t+r()*38,x,y,Math.cos(a)*v,Math.sin(a)*v*.72,sz,life,color,(r()-.5)*9);
        // Firework daughters are born at the parent's actual flight endpoint.
        if(!p.reduced&&p.mode==='inferno'&&i%12===0){
          const delay=180+r()*110,tt=delay/1000,px=x+Math.cos(a)*v*tt*2.4,py=y+Math.sin(a)*v*.72*tt*2.4;
          for(let j=0;j<5;j++){const d=j*TAU/5+r()*.4;spawn(b,'spark',t+delay,px,py,Math.cos(d)*v*.57,Math.sin(d)*v*.57,sz*.6,330+r()*230,color)}
        }
      }
      return b;
    }
    function trigger(e,t,reduced=false){
      if(!Number.isFinite(t)||!Number.isFinite(e.x)||!Number.isFinite(e.y))return null;
      prune(t);const p=profile(e.mode,e.combo,e.successes,reduced,config),scale=clamp(e.scale||1,.48,1.65);
      p.entry=!!e.entry;last={...p,at:t,x:e.x,y:e.y};
      const seed=(e.seed??(++serial*2654435761))>>>0;
      burst(e.x,e.y,scale,p,t,seed);
      if(!reduced&&p.mode!=='normal'){
        // Repeated hits change the shape and timing, not just the size.
        if(p.tier>=2)burst(e.x+16*scale,e.y-11*scale,scale*.7,{...p,count:Math.ceil(p.count*.23),life:p.life*.72,rings:1,shake:0},t+82,seed^21,true);
        if(p.tier>=3)burst(e.x-33*scale,e.y+18*scale,scale*.54,{...p,count:Math.ceil(p.count*.18),life:p.life*.65,rings:1,shake:0},t+150,seed^59,true);
        if(p.tier===4)burst(e.x+35*scale,e.y+27*scale,scale*.64,{...p,count:Math.ceil(p.count*.22),life:p.life*.72,rings:2,shake:0},t+220,seed^73,true);
        if(p.entry){
          const w=e.width||1280,h=e.height||720;
          for(let i=0;i<2;i++)burst(w*(i?.78:.28),h*.24,1.05,{...p,count:Math.ceil(p.count*.35),rings:1,life:p.life*.8},t+140+i*125,seed^(102+i),true);
        }
      }
      if(p.shake>0){const angle=Number.isFinite(e.angle)?e.angle:-.35;shakes.push({start:t,end:t+p.shakeMs,p,angle});if(shakes.length>6)shakes.shift()}
      return p;
    }
    function trail(x,y,t,mode,scale,seed){
      if(mode==='normal'||!Number.isFinite(x+y+t))return;
      prune(t);const r=rng(seed>>>0),palette=(config[mode]?.palette||defaults[mode].palette);
      if(trails.length>=96)trails.shift();
      trails.push({kind:'ember',x,y,vx:-28-r()*50,vy:-18-r()*28,start:t,end:t+380,life:380,size:clamp(scale,.5,1.6)*(3+r()*5),color:palette[seed%palette.length]||palette[0],spin:0});
    }
    function camera(t){
      let x=0,y=0;
      for(const s of shakes){const a=t-s.start;if(a<0||t>=s.end)continue;const q=a/s.p.shakeMs,d=(1-q)**2*s.p.shake;
        const u=Math.cos(a*.095)*d,v=Math.sin(a*.137)*d*.48;
        x+=u*Math.cos(s.angle)-v*Math.sin(s.angle);y+=u*Math.sin(s.angle)+v*Math.cos(s.angle)}
      return {x:clamp(x,-14,14),y:clamp(y,-10,10)};
    }
    function texture(color,kind){
      const key=color+'/'+kind;if(textures.has(key))return textures.get(key);
      // Small cached soft-alpha textures; no per-particle canvas blur.
      const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(64,64):document.createElement('canvas');
      c.width=c.height=64;const g=c.getContext('2d'),grad=g.createRadialGradient(32,32,0,32,32,31);
      grad.addColorStop(0,kind==='smoke'?'rgba(97,67,93,.45)':'#fffde9');
      grad.addColorStop(.22,kind==='smoke'?'rgba(84,62,90,.34)':color);
      grad.addColorStop(.58,kind==='smoke'?'rgba(72,50,77,.12)':color+'55');
      grad.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=grad;g.fillRect(0,0,64,64);
      if(textures.size>=48)textures.delete(textures.keys().next().value);textures.set(key,c);return c;
    }
    function disk(ctx,x,y,r,color,alpha,kind='glow'){
      if(r<=0||alpha<=0)return;ctx.globalAlpha=clamp(alpha,0,1);ctx.drawImage(texture(color,kind),x-r,y-r,r*2,r*2);
    }
    function renderParticle(ctx,p,t){
      const a=t-p.start;if(a<0||t>=p.end)return;
      const q=a/p.life,u=a/1000,alpha=(1-q)**1.6*Math.min(1,(a+12)/30),travel=2.4*(1-Math.exp(-u*2.2))/2.2;
      const x=p.x+p.vx*travel,y=p.y+p.vy*travel+(p.kind==='spark'?80: p.kind==='ember'?32:p.kind==='petal'?15:-18)*u*u;
      if(p.kind==='spark'){
        ctx.globalAlpha=alpha*.92;ctx.strokeStyle=p.color;ctx.lineWidth=Math.max(.65,p.size*(1-q)*.8);ctx.lineCap='round';
        const d=.022+.035*(1-q);ctx.beginPath();ctx.moveTo(x-p.vx*d,y-p.vy*d);ctx.lineTo(x,y);ctx.stroke();
        disk(ctx,x,y,p.size*2.2,p.color,alpha*.72);
      }else if(p.kind==='petal'){
        ctx.save();ctx.translate(x,y);ctx.rotate(p.spin*u);ctx.globalAlpha=alpha*.9;ctx.fillStyle='#ffb5d8';ctx.beginPath();ctx.ellipse(0,0,p.size,p.size*.46,0,0,TAU);ctx.fill();ctx.restore();
      }else if(p.kind==='flame'){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(p.vy,p.vx)+Math.PI/2+p.spin*u*.12);ctx.scale(.62,1.45);
        disk(ctx,0,0,p.size*(.7+q*.9),p.color,alpha*.42);ctx.restore();
      }else disk(ctx,x,y,p.size*(p.kind==='smoke'?(1+q*1.6):1),p.color,alpha*(p.kind==='smoke'?.54:.68),p.kind==='smoke'?'smoke':'glow');
    }
    function draw(ctx,t,layer='front',options={}){
      prune(t);ctx.save();
      if(layer==='back'){
        ctx.globalCompositeOperation='source-over';
        if(options.smoke!==false)for(const p of particles)if(p.kind==='smoke')renderParticle(ctx,p,t);
        if(options.glow!==false){ctx.globalCompositeOperation='lighter';for(const b of bursts){
          const a=t-b.start;if(a<0||a>=b.p.life)continue;const q=a/b.p.life,r=b.p.radius*b.scale;
          disk(ctx,b.x,b.y,r*(.38+q*.85),b.p.palette[1],.22*(1-q)**2);
          if(a<65)disk(ctx,b.x,b.y,r*.44,b.p.palette[0],.72*(1-a/65));
        }}
      }else{
        ctx.globalCompositeOperation='lighter';
        if(options.rings!==false)for(const b of bursts){
          const a=t-b.start,r=b.p.radius*b.scale;
          for(let i=0;i<b.p.rings;i++){
            const q=(a-i*38)/(220+i*65);if(q<0||q>=1)continue;
            ctx.globalAlpha=(1-q)**1.65*(b.p.reduced?.42:.82);ctx.strokeStyle=b.p.palette[i%b.p.palette.length];ctx.lineWidth=Math.max(.65,(4-i)*b.scale*(1-q));ctx.beginPath();
            ctx.ellipse(b.x,b.y,r*(.09+.94*(1-(1-q)**2)),r*(.07+.73*(1-(1-q)**2)),0,0,TAU);ctx.stroke();
          }
          if(options.glow!==false&&a>=0&&a<85)disk(ctx,b.x,b.y,r*.19*(.65+a/85),b.p.palette[0],.7*(1-a/85));
        }
        if(options.particles!==false){
          for(const p of particles)if(p.kind!=='smoke'&&p.kind!=='petal')renderParticle(ctx,p,t);
          for(const p of trails)renderParticle(ctx,p,t);
          ctx.globalCompositeOperation='source-over';for(const p of particles)if(p.kind==='petal')renderParticle(ctx,p,t);
        }
      }
      ctx.restore();
    }
    return {trigger,trail,camera,draw,profile:(...args)=>profile(...args,config),clear(){bursts.length=particles.length=shakes.length=trails.length=0;last=null;serial=0},
      stats(t){prune(t);return {particles:particles.filter(p=>t>=p.start).length,scheduled:particles.length,trails:trails.length,bursts:bursts.length,cap,last:last&&{...last},camera:camera(t)}}};
  }
  // Short, original layered synthesis. No downloads or decoded samples needed.
  const noiseBuffers=new WeakMap();
  function audio(ac,p){
    if(!ac||!p)return;
    const t=ac.currentTime+.004,heavy=p.mode==='inferno',fever=p.mode==='fever',w=p.weight;
    const master=ac.createGain();master.gain.value=.55;master.connect(ac.destination);
    const voice=(at,f,to,dur,vol,wave)=>{
      const osc=ac.createOscillator(),g=ac.createGain();osc.type=wave;osc.frequency.setValueAtTime(f,at);osc.frequency.exponentialRampToValueAtTime(to,at+dur);
      g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(vol,at+.004);g.gain.exponentialRampToValueAtTime(.0001,at+dur);
      osc.connect(g);g.connect(master);osc.start(at);osc.stop(at+dur+.01);
    };
    voice(t,heavy?184:fever?290:620,heavy?53:fever?125:350,heavy?.23:.105,.15+w*.07,'sine');
    voice(t,1250+w*320,520,.075,.085,'triangle');
    if(heavy||fever){
      if(!noiseBuffers.has(ac)){const b=ac.createBuffer(1,Math.ceil(ac.sampleRate*.48),ac.sampleRate),d=b.getChannelData(0),r=rng(9287);for(let i=0;i<d.length;i++)d[i]=r()*2-1;noiseBuffers.set(ac,b)}
      const n=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),dur=heavy?.36:.19;
      n.buffer=noiseBuffers.get(ac);f.type='lowpass';f.frequency.setValueAtTime(heavy?4200:2900,t);f.frequency.exponentialRampToValueAtTime(240,t+dur);
      g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.21+w*.08,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      n.connect(f);f.connect(g);g.connect(master);n.start(t);n.stop(t+dur);
      for(let i=0;i<p.tier-1;i++)voice(t+.085+i*.066,1100+i*210,380+i*90,.09,.035,'triangle');
    }
    // Disconnect when all envelopes and delayed crackles have expired.
    const end=ac.createOscillator();end.connect(ac.createGain());end.onended=()=>master.disconnect();end.start(t);end.stop(t+.65);
  }
  const api={create,profile,defaults,audio};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SnackDashVfx=api;
})(typeof window!=='undefined'?window:globalThis);
