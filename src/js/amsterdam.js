// Magere Brug. One set of road coordinates for all three light plates.
function createAmsterdamScene({ctx:c,images,berlin,festivalMotion,festivalTime,firework}){
  const {sin,cos,PI}=Math;
  const clamp=u=>Math.min(1,Math.max(0,u));
  const scale=berlin.bodyScale;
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
    return 1.29*scale(y)/Math.hypot(b-a,runnerX(b,lane)-runnerX(a,lane));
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
        for(let i=0;i<55;i++){
          const y=274+i*8,x=runnerX(y,i%2 ? .85 : -.86);
          halo(x+sin(t*2+i)*8,y,12+i*.52,3+i*.12,
            i%2?(i%4===1?'#28dfff':'#ff39cc'):'#ffad4d',
            (.19+.12*sin(t*3+i*.51))*power*(1+heat));
        }
        for(let i=0;i<3+Math.floor(heat*3);i++)
          firework(60+i*57,76+i%3*21,28+i*4,['#ff9edf','#ffe087','#69edff'][i%3],(t+i*.79)%3.8);
      }
      c.restore();
      if(mode){
        for(let i=0;i<55;i++){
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
  const desk={x:-28,top:266,ground:388};
  function station(g,row,elapsed,release,swap){
    const frame=Number(elapsed>=release*.62 && elapsed<.37);
    return {row,frame,swap,tilt:0,grip:{x:frame?91:101,y:desk.top+(frame?11:28)-(row%2)*3}};
  }
  function paint(g,row,frame){
    c.save();
    if(g.inferno){c.shadowColor='#fd51c9';c.shadowBlur=8;}
    c.drawImage(images.amsterdam_team,frame*480,(row%2)*320,480,320,desk.x+frame*7,desk.top,182,122);
    c.restore();
  }
  return {makePack:berlin.makePack,takeLeader:berlin.takeLeader,movePack:berlin.movePack,
    gateX:berlin.gateX,approachLength:48,bodyScale:scale,groundY,runnerX,depthRate,bend,street,desk,station,paint};
}
