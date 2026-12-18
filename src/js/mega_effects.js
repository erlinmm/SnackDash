/* World coordinates match the 390 x 700 race canvas. The border never captures input. */
(function(root){
  'use strict';
  const tau=Math.PI*2,W=390,H=700;
  const runes=[
    'M0 8V-8M-5 -3L0 -8L5 -3M-4 1L4 5',
    'M-5 -7L5 3L0 8L-5 3L5 -7M0 -6V3',
    'M0 -8L5 -2L0 3L-5 -2ZM0 3V8M-3 6H3',
    'M-5 6L0 -7L5 6L-5 1H5M0 4V8',
    'M-5 -7L0 -2L5 -7M0 -2V8M-4 1H4',
    'M-4 -7V7L4 0ZM4 -7V7L-4 0Z',
    'M-5 -6L5 -1L-5 4L5 7M0 -8V6'
  ].map(d=>new Path2D(d));
  const ring=(c,r)=>{c.beginPath();c.arc(0,0,r,0,tau);c.stroke();};
  function seal(c,x,y,a){
    c.save();
    c.translate(x,y);
    c.rotate(a);
    c.strokeStyle='#9cffffcc';c.lineWidth=1.1;
    for(const r of [23,28,45,48])ring(c,r);
    for(let i=0;i<8;i++){
      c.rotate(tau/8);
      c.beginPath();c.moveTo(-16,-16);c.lineTo(0,-40);c.lineTo(16,-16);c.stroke();
      c.fillStyle='#fff2b8';c.fillRect(-1.6,-45,3.2,3.2);
    }
    c.restore();
  }
  function curtain(c,now,still){
    c.save();
    const t=still?0:now;
    c.lineJoin='round';c.lineCap='round';
    c.fillStyle='#24166826';c.fillRect(0,0,W,H);
    for(let i=0;i<4;i++){
      c.save();
      c.translate(i===1||i===2?W:0,i>=2?H:0);
      c.rotate(i*tau/4);
      const w=i%2?H:W;
      const g=c.createLinearGradient(0,0,0,52);
      g.addColorStop(0,'#110744cf');g.addColorStop(.35,'#4826b36b');g.addColorStop(1,'#4a3aa900');
      c.fillStyle=g;c.fillRect(0,0,w,52);
      c.fillStyle='#87f9ffad';c.fillRect(0,2,w,1.2);
      c.strokeStyle='#c2b1ff88';c.lineWidth=1;
      c.beginPath();c.moveTo(0,25);c.lineTo(w,25);c.stroke();
      const n=Math.floor((w-100)/29);
      for(let j=0;j<n;j++){
        const wave=.5+.5*Math.sin(t*4.6-j*.88);
        c.save();c.translate(50+(j+.5)*(w-100)/n,14);
        c.strokeStyle=j%3?'#abffff':'#ffed9c';c.lineWidth=1.7;
        c.globalAlpha=still?.87:.58+.42*wave;
        c.shadowBlur=6;c.shadowColor='#47e9ff';
        c.stroke(runes[(i*3+j)%runes.length]);
        c.rotate(.785);c.fillStyle='#f6f5ff';c.fillRect(8,-11,2.4,2.4);
        c.restore();
      }
      seal(c,4,4,t*.62);
      c.restore();
    }
    c.restore();
  }
  function freeze(c,snapshot,cast,still){
    c.drawImage(snapshot,0,0,W,H);
    const t=(root.SnackArcadeRules.FREEZE_MS-cast.left)/1000;
    // Leave the final on-screen number plates clear, including at the kerb.
    c.save();
    const safe=new Path2D();
    safe.rect(0,0,W,H);
    for(const {cx,cy,width,height} of cast.bibs){
      safe.rect(cx-width/2,cy-height/2,width,height);
    }
    c.clip(safe,'evenodd');
    curtain(c,t,still);
    for(const {x,y,width,height} of cast.targets.values()){
      c.save();c.translate(x,y);
      const r=Math.max(width,height)*.58+7;
      c.strokeStyle='#052d49';c.lineWidth=6;ring(c,r);
      c.strokeStyle='#72fffd';c.lineWidth=3;ring(c,r);
      c.rotate(still?0:t*2.4);
      for(let j=0;j<4;j++){
        c.rotate(tau/4);c.beginPath();c.moveTo(0,-r-2);
        c.lineTo(-5,-r-10);c.lineTo(5,-r-10);c.closePath();
        c.fillStyle='#ffefab';c.fill();c.strokeStyle='#472f70';c.lineWidth=1;c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  function volley(c,fx,item,still){
    const q=Math.min(1,fx.age/fx.life);
    const {hand,supply,targets,miss}=fx;
    for(const p of targets){
      c.save();
      c.globalAlpha=1-q*q;
      const col=miss?'#ff8e76':'#7bfff5';
      if(!still){
        c.lineCap='round';
        const u=Math.min(1,q*1.6);
        const point=v=>[hand.x+(p.x-hand.x)*v,hand.y+(p.y-hand.y)*v-Math.sin(v*Math.PI)*52];
        c.beginPath();
        for(let i=0;i<=10;i++)c.lineTo(...point(Math.max(0,u-(10-i)*.05)));
        c.strokeStyle='#4625a8aa';c.lineWidth=8;c.stroke();
        c.strokeStyle=col;c.lineWidth=3;c.stroke();
        if(u<1)item(supply,...point(u),29,u*4);
      }
      c.translate(p.x,p.y);c.strokeStyle=col;c.lineWidth=3;
      ring(c,still?24:14+q*38);
      c.restore();
    }
  }
  root.MegaEffects={freeze,volley};
})(globalThis);
