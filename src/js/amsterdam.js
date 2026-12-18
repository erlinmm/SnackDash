// Magere Brug. One set of road coordinates for all three light plates.
function createAmsterdamScene({ctx:c,images,berlin,festivalMotion,festivalTime,firework}){
  const {sin,cos,PI}=Math;
  const clamp=u=>Math.min(1,Math.max(0,u));
  // Enlarge the athletes without changing their travel time.
  const scale=y=>berlin.bodyScale(y)*(1+.32*clamp((y+48)/48));
  const groundY=y=>y<0?256+(y+48)*.92:300.16+y*.64;
  function runnerX(y,lane){
    const t=clamp((y-256)/208);
    const center=259-64*t*t*(3-2*t);
    const width=5+190*t;
    // Keep the inner lane clear of the volunteer until past the desk.
    const inset=clamp((y-285)/75)*clamp((424-y)/43);
    return center+lane*width+Math.max(0,-lane)*30*inset;
  }
  function depthRate(y,lane){
    const a=groundY(y),b=groundY(y+1);
    return 1.29*berlin.bodyScale(y)/Math.hypot(b-a,runnerX(b,lane)-runnerX(a,lane));
  }
  function bend(y,lane){
    return Math.tanh((runnerX(y+7,lane)-runnerX(y-7,lane))*.095);
  }
  function distant(pack){
    if(!pack)return;
    for(const {x,phase,row} of [...pack].reverse()){
      const u=clamp((x-36)/(berlin.gateX-36));
      const img=images['run'+row],w=img.naturalWidth/8,h=w*4/3;
      const z=(.045+.105*u*u)*112/236;
      c.save();c.globalAlpha*=u;
      c.translate(259+sin(PI*u)*(row%3-1)*11,239+17*u*u);
      c.scale(z,z);c.drawImage(img,Math.floor(phase*8)*w,2*h,w,h,-96,-249,192,256);c.restore();
    }
  }
  function halo(x,y,w,h,color,alpha){
    c.save();c.globalAlpha*=alpha;c.translate(x,y);c.scale(w,h);
    const grad=c.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
    c.fillStyle=grad;c.fillRect(-1,-1,2,2);c.restore();
  }
  // Chasing bridge bulbs lead into alternating sky and canal displays.
  function festival(t,heat,power){
    const beat=t*(.85+.18*heat);
    for(const [x,y,end] of [[116,117,246],[380,117,260]]){
      const u=beat%1;
      const px=x+(end-x)*u,py=y-29*u;
      halo(px,py,20,12,'#ffbe52',.75*power);
      halo(px,py,5,5,'#fffbe0',power);
    }
    const cycle=beat%6;
    const palette=['#ffb456','#ff65c8','#6beaff'];
    const group=Math.floor(beat/6);
    for(let i=0;i<3;i++){
      const phase=cycle-i*.52;
      if(phase>=0)firework([291,224,344][i],[45,75,67][i],37+heat*16,
        palette[(group+i)%3],phase);
    }
    const fan=sin(PI*clamp((cycle-2.3)/3.7));
    if(fan>0){
      c.save();
      for(let side of [-1,1]){
        const x=side<0?151:326;
        for(let j=0;j<(heat>.4?3:2);j++){
          const tx=x+side*(j*48-60+60*sin(beat*2+j*.35));
          const grad=c.createLinearGradient(x,210,tx,0);
          grad.addColorStop(0,palette[(group+j)%3]);
          grad.addColorStop(.6,palette[(group+j)%3]+'94');
          grad.addColorStop(1,'transparent');
          c.globalAlpha=power*fan*(.46+.34*heat);
          c.fillStyle=grad;c.beginPath();c.moveTo(x,210);
          c.lineTo(tx-23,0);c.lineTo(tx+23,0);c.fill();
        }
      }
      c.restore();
    }
    // Canal fountain arcs above the floating tulips; keep the race clear.
    for(let i=-2;i<=2;i++){
      const height=(24+heat*41)*(1-.11*Math.abs(i))*(.63+.34*sin(beat*3+i*.62));
      for(let k=0;k<12;k++){
        const u=((k/12+beat*.85)%1);
        halo(361+i*13*u,252-4*height*u*(1-u),2.8,3.5,
          palette[(i+3+group)%3],power*(1-u*.6));
      }
    }
    if(heat>.55){
      const phase=(beat+1)%3;
      firework(270,52,64,'#ffdf83',phase);
    }
  }
  function street(g){
    const mode=g.inferno?2:g.fever?1:0,t=festivalTime(g);
    const motion=festivalMotion(),power=motion==='full'?1:motion==='gentle' ? .35 : 0;
    const heat=clamp((g.combo-10)/25);
    c.save();
    c.drawImage(images.amsterdam_street,mode*512+1,0,510,1024,0,0,390,700);
    for(const lane of [-1/3,1/3]){
      c.beginPath();
      for(let y=266;y<=710;y+=1)c.lineTo(runnerX(y,lane),y);
      c.setLineDash([10,16]);c.lineWidth=1.6;
      c.strokeStyle=mode===2?'#ffcbed82':'#ffefd7b3';c.stroke();
    }
    c.setLineDash([]);
    if(!mode){
      // A small canal launch in the open water between the two railings.
      c.save();c.translate(361+power*9*sin(t*.38),283+power*1.3*sin(t*2));
      c.fillStyle='#21416170';c.beginPath();c.ellipse(0,6,17,2,0,0,2*PI);c.fill();
      c.fillStyle='#fff7d8';c.fillRect(-12,-6,24,7);
      c.fillStyle='#426277';
      for(let j=-10;j<=8;j+=6)c.fillRect(j,-5,4,5);
      c.fillStyle='#be5031';c.fillRect(-13,-8,26,2);
      c.beginPath();c.moveTo(-18,0);c.lineTo(18,0);c.lineTo(12,5);c.lineTo(-11,5);c.fill();
      c.fillStyle='#fff';c.fillRect(-16,1,32,1);c.restore();
    }
    if(power){
      c.save();c.globalCompositeOperation='screen';
      for(let i=0;i<46;i++){
        const y=299+(i*37)%43,x=332+((i*17+t*7)%57);
        halo(x,y,3+i%7,.8,'#ffecb4',power*(.22+.2*sin(i+t*3)));
      }
      if(mode===2){
        festival(t,heat,power);
        // Soft broken reflections confined to the road edges.
        for(let i=0;i<26;i++){
          const y=290+i*16,x=runnerX(y,i%2 ? .91 : -.91);
          halo(x+sin(t*2+i)*4,y,13+i*.56,9,
            i%2?'#ff56be':'#ffbc64',(.13+.08*sin(t*3+i*.55))*power*(1+heat));
        }
      }
      c.restore();
      if(mode===1){
        for(let i=0;i<30;i++){
          const y=(i*73+t*(24+i%17))%490;
          const x=(i*97+18*sin(t+i)+20)%390;
          if(y>238 && x>85 && x<325)continue;
          c.fillStyle=mode===1?['#ff7914','#fff2bb','#ffbb25'][i%3]:['#ff97d8','#81ebff','#fff6c6'][i%3];
          c.globalAlpha=.78*power;c.fillRect(x,y,3*cos(i+t*4),3);
        }
      }
    }
    c.restore();distant(g.entryPack);
  }
  const desk={x:0,top:260,ground:350};
  function station(g,row,elapsed,release,swap){
    const frame=Number(elapsed>=release*.62 && elapsed<.37);
    return {row,frame,swap,tilt:0,grip:{x:frame?80:76,y:desk.top+(frame?8:36)-(row%2)*2}};
  }
  function paint(g,row,frame){
    c.save();
    c.fillStyle='#39273e50';c.beginPath();c.ellipse(40,349,29,4,0,0,2*PI);c.fill();
    if(g.inferno){c.shadowColor='#fd51c9';c.shadowBlur=8;}
    c.imageSmoothingQuality="high";
    c.drawImage(images.amsterdam_team,frame*480,(row%2)*480,480,480,desk.x,desk.top,90,90);
    c.restore();
  }
  return {makePack:berlin.makePack,takeLeader:berlin.takeLeader,movePack:berlin.movePack,
    gateX:berlin.gateX,approachLength:48,bodyScale:scale,groundY,runnerX,depthRate,bend,street,desk,station,paint};
}
