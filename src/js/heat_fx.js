/* One effect surface per player. Everything is painted in the local player's
   coordinates, independent of touch targets, the puzzle solver and race RNG. */
(function(root){
  'use strict';
  // Repeated missed frames lower the backing resolution on dense displays.
  // Ignore isolated stalls. Restore after two healthy one-second windows.
  let span=0,frames=0,healthy=0,limited=false;
  let late=0,scaled=false;
  function sampleFrame(ms){
    if(ms<=0||ms>500){span=frames=healthy=late=0;return;}
    late=ms>24?Math.min(6,late+1):Math.max(0,late-1);
    if(late===6){scaled=true;healthy=0;}
    span+=ms;frames++;
    if(span<1000)return;
    const average=span/frames;
    if(average>28)limited=true;
    healthy=average<21?healthy+1:0;
    if(healthy>=2)limited=scaled=false;
    span=frames=0;
  }
  const rasterRatio=ratio=>scaled?Math.min(1.4,ratio):ratio;
  const particles=count=>limited?Math.ceil(count/2):count;
  const TAU=Math.PI*2;
  const tier=n=>n>=10?'inferno':n>=5?'fever':'normal';
  const colors={
    normal:['#ff9632','#ffe454','#fffcd3'],
    fever:['#ff4331','#ffbf26','#fff8a5'],
    inferno:['#c135ff','#54f7ff','#fff6ff']
  };
  const diamond=new Path2D('M0 -8Q1 -1 6 0Q1 1 0 8Q-1 1 -6 0Q-1 -1 0 -8Z');
  const flame=new Path2D('M0 0Q-6 -13 6 -32Q4 -19 12 -16Q21 -10 10 0Z');
  function spark(c,x,y,k,fill){
    c.save();c.translate(x,y);c.scale(k,k);c.fillStyle=fill;c.fill(diamond);c.restore();
  }
  // Leave the centre clear for new bibs and the next touch, even during a surge.
  function edges(c,w,h,ms,n){
    if(n<5)return;
    const neon=n>=10,t=ms/1000,ink=colors[tier(n)];
    c.save();
    for(let side=0;side<2;side++){
      c.save();
      if(side){c.translate(w,h);c.scale(-1,-1);}
      const glow=c.createLinearGradient(0,0,32,0);
      glow.addColorStop(0,ink[1]+'ee');glow.addColorStop(.17,ink[0]+'bb');glow.addColorStop(1,ink[0]+'00');
      c.fillStyle=glow;c.fillRect(0,0,32,h);
      if(neon){
        for(let j=0;j<3;j++){
          const start=((t*.51+side*.27+j/3)%1)*1.34-.34;
          const bolt=new Path2D();
          for(let k=0;k<=14;k++){
            const x=5+Math.sin(9*k+j*5+Math.floor(t*11))*4+(k%2)*9;
            bolt.lineTo(x,h*(start+k*.021));
          }
          c.lineWidth=5;c.strokeStyle=ink[j%2]+'bb';c.stroke(bolt);
          c.lineWidth=1.7;c.strokeStyle='#eeffff';c.stroke(bolt);
        }
      }else{
        for(let j=0;j<16;j++){
          c.save();c.translate(-6,(j+.5)*h/16);c.rotate(.32+.29*Math.sin(6*t+j*2.3));
          c.scale(.85+.24*Math.cos(7*t+j*3.7),1.2);
          c.fillStyle='#ff773cbd';c.fill(flame);c.scale(.8,.72);c.fillStyle='#ffe555d9';c.fill(flame);c.restore();
        }
      }
      c.restore();
      for(let j=0;j<particles(22);j++){
        const k=(j*.618+side*.27+t*(.35+(j%4)/11))%1;
        const x=6+((j*37)%25)+Math.sin(j*13+t*4)*7;
        c.globalAlpha=Math.sin(Math.PI*k);
        spark(c,side?w-x:x,(1-k)*h,.3+.48*(j%3)/2,ink[(j+side)%3]);
      }
      c.globalAlpha=1;
    }
    c.restore();
  }
  function burst(c,age,combo,accent){
    const neon=combo>=10,heat=combo>=5;
    const ink=colors[tier(combo)],p=Math.min(1,Math.max(0,age/450));
    const q=1-(1-p)**3;
    c.save();c.rotate(.7*combo);
    const radius=heat?68:52;
    // A hot core collapses quickly. Two rings, splinters and glints outlive it.
    if(p<.23){
      c.globalAlpha=(1-p/.23)*.87;c.fillStyle=ink[2];c.beginPath();
      for(let j=0;j<24;j++){
        const r=(j%2?21:42)*(1+p);
        c.lineTo(r*Math.cos(j*TAU/24),r*Math.sin(j*TAU/24));
      }
      c.closePath();c.fill();
    }
    c.globalAlpha=1-p;
    for(let i=0;i<(heat?2:1);i++){
      c.strokeStyle=i?ink[2]:accent;c.lineWidth=(i?2:5)*(1-p);
      c.beginPath();c.arc(0,0,16+q*radius*(i?.54:.85),0,TAU);c.stroke();
    }
    const count=particles(neon?24:heat?18:12);
    for(let j=0;j<count;j++){
      c.rotate(TAU/count);
      const r=17+q*radius*(.55+j%4*.2);
      const len=(1-p)*(j%3?19:32);
      c.fillStyle=j%3===0?accent:ink[1+j%2];
      c.beginPath();c.moveTo(-3,r);c.lineTo(j%2?6:-6,r+len);c.lineTo(3,r);c.fill();
      if(j%3===0)spark(c,7,r+len+6,(1-p)*1.15,ink[2]);
    }
    c.restore();
  }
  function create(host,team,calm){
    const puzzle=team===null;
    const surface=document.createElement('canvas');
    surface.className=puzzle?'puzzleEffects':'duelEffects';
    surface.setAttribute('aria-hidden','true');
    surface.width=780;surface.height=puzzle?1180:800;
    host.append(surface);
    const c=surface.getContext('2d'),shots=[];
    let dirty=false;
    const point=(node,field)=>{
      const rect=node.getBoundingClientRect();
      const x=(rect.left+rect.width/2-field.left)/field.width;
      const y=(rect.top+rect.height/2-field.top)/field.height;
      return team===0?[1-x,1-y]:[x,y];
    };
    function toss(from,to,player,answer,streak,ms){
      const field=surface.getBoundingClientRect();
      const [x,y]=point(from,field),[u,v]=point(to,field);
      const own=team===player;
      if(shots.length>=8)shots.shift();
      shots.push({x:own?x:1-x,y:own?y:.06,u,v,art:from.querySelector('canvas'),
        player,answer,streak,ms,own});
      if(own){
        // Keep slots and hit boxes stationary. Recoil only on the artwork.
        from.querySelector('canvas').animate([{transform:'scale(1)'},{transform:'scale(.62,1.22) translateY(-13%)'},
          {transform:'scale(1.25,.79)'},{transform:'none'}],{duration:280});
        if(answer==='miss'&&!puzzle)host.querySelector('.heatCall')?.remove();
        if(!calm()&&answer==='hit'&&(streak===5||streak===10)){
          host.querySelector('.heatCall')?.remove();
          const tag=document.createElement('span');
          if(puzzle){
            const strip=host.querySelector('.puzzleStatus');
            tag.style.top=strip.offsetTop+'px';
            tag.style.height=strip.offsetHeight+'px';
          }
          tag.className='heatCall '+tier(streak);tag.textContent=tier(streak).toUpperCase();
          tag.setAttribute('aria-hidden','true');host.append(tag);
          tag.animate([{transform:'translateX(-85%) scale(.65) skew(-12deg)',opacity:0},
            {transform:'translateX(3%) scale(1.15) skew(-10deg)',opacity:1,offset:.19},
            {transform:'scale(1) skew(-10deg)',opacity:1,offset:.31},
            {transform:'scale(1.03) skew(-10deg)',opacity:1,offset:.74},
            {transform:'translateX(80%) scale(.8) skew(-10deg)',opacity:0}],
          {duration:860,delay:155,fill:'both'}).onfinish=()=>tag.remove();
        }
      }
    }
    function paint(ms,n){
      const light=!calm()&&n>=5;
      if(!dirty&&!light&&!shots.length)return;
      const w=390,h=w*surface.clientHeight/Math.max(1,surface.clientWidth);
      if(!h)return;
      c.setTransform(2,0,0,surface.height/h,0,0);c.clearRect(0,0,w,h);
      c.lineCap='round';c.lineJoin='round';
      if(light)edges(c,w,h,ms,n);
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i],age=ms-shot.ms;
        if(age>640){shots.splice(i,1);continue;}
        const sx=shot.x*w,sy=shot.y*h,tx=shot.u*w,ty=shot.v*h;
        const q=Math.max(0,Math.min(1,age/160));
        const color=puzzle?'#14daae':shot.player?'#4abbff':'#ff567a';
        const ink=colors[tier(shot.streak)];
        const accent=shot.streak>=5?ink[1]:color;
        c.save();
        const pos=p=>[sx+(tx-sx)*p+Math.sin(p*Math.PI)*(sx<tx?-19:19),
          sy+(ty-sy)*p-Math.sin(p*Math.PI)*Math.min(45,h*.11)];
        if(q<1){
          for(let j=calm()?0:10;j>=1;j--){
            c.globalAlpha=1-j/11;c.lineWidth=(11-j)*(shot.streak>=5?1.9:1.25);
            c.strokeStyle=j<3?ink[2]:j<6?accent:ink[0];
            c.beginPath();c.moveTo(...pos(Math.max(0,q-j*.038)));
            c.lineTo(...pos(Math.max(0,q-(j-1)*.038)));c.stroke();
          }
          c.translate(...pos(q));c.rotate(q*4);
          c.globalAlpha=1;c.shadowColor=accent;c.shadowBlur=calm()?0:16;
          const size=29+15*Math.sin(q*Math.PI);
          c.drawImage(shot.art,-size/2,-size/2,size,size);
        }else{
          const p=(age-160)/480;
          c.translate(tx,ty);
          if(shot.answer==='hit'){
            if(!calm())burst(c,age-160,shot.streak,accent);
            if(!calm()&&shot.own&&(shot.streak===5||shot.streak===10)){
              // A brief fan of speed lines radiates from the actual impact.
              c.save();c.globalAlpha=(1-p)**2;
              for(let j=0;j<24;j++){
                c.rotate(TAU/24);
                const start=55+36*(j%3)+130*p;
                c.fillStyle=ink[j%3];
                c.beginPath();c.moveTo(0,start);c.lineTo(4,start+63);c.lineTo(-2,start+98);c.fill();
              }
              c.restore();
            }
            if(shot.own&&shot.streak>1){
              c.translate(tx>w*.7?-18:18,-21-36*Math.sqrt(p));c.rotate(-.14);
              c.globalAlpha=Math.min(1,(1-p)*2.5);c.textAlign='center';
              c.font='1000 italic 24px system-ui';c.lineWidth=5;
              c.strokeStyle='#231735';c.fillStyle=shot.streak>=5?ink[1]:'#fff8ba';
              c.strokeText('×'+shot.streak,0,0);c.fillText('×'+shot.streak,0,0);
            }
          }else{
            const late=shot.answer==='late';
            c.globalAlpha=1-p;c.strokeStyle=late?'#9bffef':'#ff503e';c.lineWidth=5;
            if(late){c.beginPath();c.arc(0,0,22+10*p,0,TAU);c.stroke();}
            else{c.beginPath();c.moveTo(-11,-11);c.lineTo(11,11);
              c.moveTo(11,-11);c.lineTo(-11,11);c.stroke();}
            c.translate(40*p*(sx<tx?-1:1),89*p-48*Math.sin(p*Math.PI));
            c.rotate(p*10);c.drawImage(shot.art,-15,-15,30,30);
          }
        }
        c.restore();
      }
      dirty=shots.length>0||light;
    }
    return {toss,paint};
  }
  root.SnackHeat=Object.freeze({create,tier,edges,sampleFrame,rasterRatio,particles});
})(globalThis);
