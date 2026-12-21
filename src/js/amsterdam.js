// Shared with the Node verifier. Track construction must not load images or canvas.
function createAmsterdamTrack(berlin){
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
  return {clamp,bodyScale:scale,groundY,runnerX,depthRate,bend,makePack:berlin.makePack,
    takeLeader:berlin.takeLeader,movePack:berlin.movePack,gateX:berlin.gateX,approachLength:48};
}
if(typeof module!=='undefined' && module.exports)module.exports=createAmsterdamTrack;

// Magere Brug. One set of road coordinates for all three light plates.
function createAmsterdamScene({ctx:c,images,berlin,festivalMotion,festivalTime,firework}){
  const {sin,cos,PI}=Math;
  const track=createAmsterdamTrack(berlin);
  const {clamp,runnerX}=track;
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
  const halos=new Map();
  function halo(x,y,w,h,color,alpha){
    let tile=halos.get(color);
    if(!tile){
      tile=document.createElement('canvas');
      tile.width=tile.height=128;
      const b=tile.getContext('2d'),grad=b.createRadialGradient(64,64,0,64,64,64);
      grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
      b.fillStyle=grad;b.fillRect(0,0,128,128);
      halos.set(color,tile);
    }
    c.save();c.globalAlpha*=alpha;c.drawImage(tile,x-w,y-h,2*w,2*h);c.restore();
  }
  // Local show clock starts with the first Inferno frame, independent of race time.
  const shows=new WeakMap();
  function festival(g,heat,power){
    const now=g.sceneTime;
    let s=shows.get(g);
    if(!s || now<s.last){
      s={last:now,time:0,hit:0,salute:0,combo:g.combo};
      shows.set(g,s);
    }
    s.time+=(now-s.last)*(power===1?1:.4);
    s.last=now;
    const t=s.time;
    if(g.combo>s.combo){
      s.hit=t;
      if(Math.floor(g.combo/5)>Math.floor(s.combo/5))s.salute=t;
    }
    s.combo=g.combo;
    const age=t-s.salute,hit=t-s.hit,beat=t/.39;
    const surge=Math.exp(-hit*3),pulse=.5+.5*cos(PI*beat);
    const colors=['#ff479e','#49eaff','#ffb430'];
    c.save();
    c.globalAlpha=power;
    // Beams pivot around the two bridge towers.
    for(const side of [-1,1]){
      const x=side<0?181:330;
      for(let i=-1;i<=1;i++){
        const dx=-side*(60+63*sin(t*1.7)+i*(42+surge*25));
        const tx=x+dx, color=colors[i+1];
        const grad=c.createLinearGradient(x,196,tx,-12);
        grad.addColorStop(0,color+'bd');grad.addColorStop(.65,color+'89');grad.addColorStop(1,color+'16');
        c.globalAlpha=power*(.47+heat*.17+pulse*.19+surge*.16);
        c.fillStyle=grad;c.beginPath();c.moveTo(x,196);c.lineTo(tx-19,-12);c.lineTo(tx+19,-12);c.fill();
      }
      c.globalAlpha=power;
      for(let j=0;j<3;j++){
        const u=(beat*.45+j/3)%1;
        const px=side<0?119+127*u:387-125*u,py=117-30*u;
        halo(px,py,22,13,colors[j],.8);
        halo(px,py,5,5,'#fff9ce',1);
      }
    }
    // A travelling reflection follows the canal banks without crossing the bibs.
    for(let j=0;j<2;j++){
      const u=(t/1.56+j*.5)%1;
      const y=265+450*u*u;
      for(const side of [-1,1]){
        const x=side<0?Math.max(0,224-(y-252)*.96):Math.min(390,287+(y-252)*.47);
        const tint=colors[(j+(side+1)/2)%3];
        halo(x,y,24+80*u,10+68*u,tint,(.57+.22*heat)*sin(PI*u));
        halo(x,y,16+28*u,3+8*u,'#ffedcf',.55*sin(PI*u));
      }
    }
    // Bridge-side golden spark fountains. Follow ballistic paths with short tails.
    c.lineCap='round';
    for(const [x,y,side,scale,delay] of [[207,259,-1,.68,0],[305,259,1,.68,0],[138,308,-1,1,.32],[353,342,1,1,.32]]){
      const q=Math.max(0,age-delay);
      const lift=Math.max(age>=delay?Math.exp(-q*1.8):0,Math.max(0,cos((t-delay)*PI/1.56))**4);
      const h=scale*(24+heat*22+lift*62+surge*17);
      halo(x,y-5,20,32,'#ff8c21',.65+.35*lift);
      halo(x,y,7,12,'#fff5ad',1);
      for(let k=0;k<32;k++){
        const u=(t*1.7+k*.618034)%1;
        const vx=(sin(k*17)*.24+side*.09)*h;
        const vy=h*(.54+.46*cos(k*8)**2);
        const v=Math.max(0,u-.055);
        c.strokeStyle=k%3?'#ffce54':'#fffbe7';
        c.lineWidth=k%4?1:1.65;c.globalAlpha=power*(1-u*u);
        c.beginPath();c.moveTo(x+vx*v,y-vy*v*(2.8-2*v));
        c.lineTo(x+vx*u,y-vy*u*(2.8-2*u));c.stroke();
      }
      c.globalAlpha=power;
    }
    // Animated jets in the canal catch the changing light.
    for(let i=-2;i<=2;i++){
      const height=(38+heat*26+surge*14)*(1-.13*Math.abs(i))*(.8+.2*sin(beat*1.6+i*.62));
      const color=colors[(i+3)%3];
      c.strokeStyle=color;c.lineWidth=1.4;c.globalAlpha=.6*power;
      c.beginPath();c.moveTo(361,253);c.quadraticCurveTo(361+i*6,253-2*height,361+i*12,253);c.stroke();
      c.globalAlpha=power;
      for(let k=0;k<8;k++){
        const u=(k/8+t*1.25)%1;
        halo(361+i*12*u,253-4*height*u*(1-u),3,4,color,.85);
      }
    }
    c.restore();
    if(power===1){
      if(age<2){
        firework(288,43,65,'#ffb02d',age+.48);
        if(age>.13)firework(349,72,43,'#ff56b4',age+.29);
        if(age>.32)firework(219,80,40,'#49ebff',age+.09);
      }
      if(age>.65){
        for(let i=0;i<3;i++){
          const phase=(age-.65+i*.78)%2.34;
          if(phase<1.85)firework([311,244,350][i],[36,70,61][i],44+heat*15,
            colors[(i+Math.floor((age-.65+i*.78)/2.34))%3],phase);
        }
      }
    }
  }
  // Receding running bond. Only the faces catch light, no dark grout.
  const pavers=new Path2D();
  for(let y=277,row=0;y<700;row++){
    const u=(y-245)/455,h=3+16*u,w=14+32*u;
    const a=259-64*clamp((y-256)/208),b=259-64*clamp((y+h-256)/208);
    for(let i=-8;i<8;i++){
      const j=i+(row%2)*.5;
      const x=a+j*w,xx=b+j*(w+h*32/455);
      const left=Math.max(0,203-(y-255)*.98),right=Math.min(390,282+(y-255)*.43);
      if(x<left||x+w>right)continue;
      pavers.moveTo(x,y);pavers.lineTo(x+w,y);pavers.moveTo(x,y);pavers.lineTo(xx,y+h);
    }
    y+=h;
  }
  function cityDetails(mode,t){
    c.save();
    c.strokeStyle=['#fff4da42','#fff0d33a','#f0deff26'][mode];c.lineWidth=.8;c.stroke(pavers);
    // Amsterdam's three St Andrew's crosses, flown from the canal houses.
    function flag(x,y,w,phase,dutch){
      c.save();c.translate(x,y);c.scale(w,w);
      c.strokeStyle='#39232a';c.lineWidth=.038;c.beginPath();c.moveTo(0,1);c.lineTo(0,-.08);c.stroke();
      const wave=u=>u*(.095*sin(6*u-t*3+phase)-.08);
      const bands=dutch?['#bb2334','#fffcf4','#174da0']:['#e82338','#171521','#e82338'];
      for(let i=0;i<3;i++){
        c.fillStyle=bands[i];c.beginPath();
        for(let j=0;j<=20;j++)c.lineTo(j/20,i*.22+wave(j/20));
        for(let j=20;j>=0;j--)c.lineTo(j/20,(i+1)*.22+.009+wave(j/20));
        c.fill();
      }
      if(!dutch){
        c.strokeStyle='#fff';c.lineWidth=.045;c.beginPath();
        for(const u of [.21,.5,.79]){
          const v=.33+wave(u);
          for(const sign of [-1,1]){c.moveTo(u-.067,v-.067*sign);c.lineTo(u+.067,v+.067*sign);}
        }
        c.stroke();
      }
      c.restore();
    }
    flag(36,125,40,0,false);
    flag(84,151,30,2,true);
    flag(120,173,20,1,false);
    c.restore();
  }
  // The launch emerges from behind the bridge, then passes the camera.
  // The hull and the wake share the same projected waterline in all modes.
  function canalBoat(mode,t){
    const phase=((t+6.2)%15)/15;
    const depth=phase/(1.75-.75*phase);
    const x=291+161*depth;
    if(x+39*(.59+.97*depth)<333)return;
    const night=mode===2;
    const y=268+(x-291)*.36+.48*sin(2.1*t);
    const light=['#fff8da','#ffad39','#ff68dd'][mode];
    const trim=['#f7f3dc','#ff7915','#65faff'][mode];
    c.save();
    // Near ironwork and the bridge pier occlude both the boat and its reflection.
    c.beginPath();c.moveTo(334,226);c.lineTo(390,226);c.lineTo(390,341);
    c.lineTo(333,303);c.lineTo(333,286);c.lineTo(334,283);c.closePath();c.clip();
    c.translate(x,y);
    const size=.59+.97*depth;
    c.scale(size,size);
    c.lineJoin='round';c.lineCap='round';
    function shape(fill,...points){
      c.beginPath();c.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
      c.closePath();c.fillStyle=fill;c.fill();
    }
    function line(color,w,a,b,d,e){
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke();
    }
    // Broken bands of reflected window light and foam stream astern.
    for(let i=0;i<42;i++){
      const u=(i*.618+t*.13)%1,dx=65*u-32;
      const v=(i%7)/7;
      c.globalAlpha=(1-v)*(night ? .85 : .55);
      line(i%3?light:trim,1.25,dx,dx*.36+5+15*v,dx+3+4*v,dx*.36+5+15*v);
    }
    for(let i=0;i<18;i++){
      const u=(i/18+t*.42)%1,dx=-21-u*43;
      c.globalAlpha=.72*(1-u);
      line('#ebffff',1,dx,dx*.36+4+u*12,dx+6,dx*.36+5+u*12);
    }
    c.globalAlpha=1;
    if(night)halo(4,4,47,17,light,.55);
    // Flared bow, varnished gunwale and a low, faceted glass canopy.
    shape('#112748',-35,-18,24,3,39,1,34,9,23,13,-30,-7);
    shape('#ae4827',-35,-18,-22,-22,39,1,25,5);
    line(trim,1.6,-34,-16,25,6);line(trim,1.6,25,6,38,2);
    line(light,.85,-31,-10,24,11);
    const glass=c.createLinearGradient(0,-23,-5,-9);
    glass.addColorStop(0,night?'#7f39a4':mode?'#f49d51':'#76ccee');
    glass.addColorStop(1,night?'#382357':mode?'#993f25':'#23557a');
    shape(glass,-30,-17,-29,-26,-24,-30,-16,-30,23,-16,26,-11,26,2);
    c.fillStyle=night?'#e07beb':mode?'#ffe5aa':'#c4f4ff';
    c.beginPath();c.moveTo(-29,-26);c.quadraticCurveTo(-26,-33,-16,-31);
    c.lineTo(24,-17);c.quadraticCurveTo(18,-17,17,-10);c.closePath();c.fill();
    shape('#19395b',17,-11,24,-17,27,-13,27,1,17,0);
    for(let i=0;i<7;i++){
      const a=-29+i*6.55,b=-26+i*2.31;
      if(mode){
        c.fillStyle=night?'#ffcc70':'#ff7511';
        c.beginPath();c.arc(a+3,b+5,1.65,0,2*PI);c.fill();
        line('#68303b',2.7,a+3,b+7,a+3,b+8);
      }
      line('#fff3dc',.93,a,b,a,b+9);
      c.strokeStyle=trim;c.lineWidth=.86;c.beginPath();c.moveTo(a,b);
      c.quadraticCurveTo(a+1,b-5,a+7,b-5);c.stroke();
    }
    line(trim,1.2,-29,-26,17,-10);line(trim,1.1,-29,-17,26,2);
    line(trim,1,17,-10,17,0);line(trim,1,17,-10,24,-16);
    if(mode===1){
      for(let i=0;i<7;i++){
        const a=i*6-24,b=i*2.1-32;
        shape(i%2?'#ff7620':'#fff2b2',a,b,a+6,b+2,a+2,b+5+sin(t*4+i));
      }
    }
    if(night){
      for(let i=0;i<3;i++){
        const a=-14+i*14,b=-31+i*5;
        halo(a,b,9,8,light,.88);
        line(trim,1,a,b,a,b+5);
        shape(light,a-4,b-5,a-1,b-3,a,b-6,a+2,b-3,a+4,b-5,a+3,b,a,b+1,a-3,b);
      }
    }
    line('#57322a',1,-31,-17,-31,-35);
    for(let i=0;i<3;i++){
      const b=-35+i*2.1,dy=1.4*sin(t*3);
      shape(['#c52636','#fff','#214688'][i],-31,b,-41,b+dy,-41,b+dy+2.2,-31,b+2.2);
    }
    c.restore();
  }
  function street(g){
    const mode=g.inferno?2:g.fever?1:0,t=festivalTime(g);
    const motion=festivalMotion(),power=motion==='full'?1:motion==='gentle' ? .35 : 0;
    const heat=clamp((g.combo-10)/25);
    c.save();
    c.drawImage(images.amsterdam_street,mode*512+1,0,510,1024,0,0,390,700);
    if(mode!==2 || !power)shows.delete(g);
    cityDetails(mode,t);
    canalBoat(mode,t);
    if(power){
      c.save();c.globalCompositeOperation='screen';
      for(let i=0;i<46;i++){
        const y=299+(i*37)%43,x=332+((i*17+t*7)%57);
        halo(x,y,3+i%7,.8,'#ffecb4',power*(.22+.2*sin(i+t*3)));
      }
      if(mode===2){
        festival(g,heat,power);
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
  const desk={x:-45,y:22};
  // Foot centre, sleeve pivot, palm centre in the six original cel coordinates.
  const anchors=[
    [281,502,366,198,420,165],[277,1018,370,703,423,671],
    [750,502,827,196,884,165],[750,1018,844,704,895,672],
    [1245,502,1320,198,1375,165],[1247,1018,1340,705,1392,674]
  ];
  function station(g,row,elapsed,release,swap){
    const [fx,fy,px,py,hx,hy]=anchors[row];
    const scale=92/505,x=97,y=313;
    const motion=festivalMotion();
    const lift=elapsed<release?sin(PI*elapsed/(release*2)):clamp(1-(elapsed-release)/.28)**2;
    const angle=motion==='off'?0:-.64*lift+.42*swap;
    const lean=motion==='off'?0:.063*lift-.035*swap;
    const dx=(hx-px)*cos(angle)-(hy-py)*sin(angle)+px-fx;
    const dy=(hx-px)*sin(angle)+(hy-py)*cos(angle)+py-fy;
    const grip={x:x+scale*(dx*cos(lean)-dy*sin(lean)),y:y+scale*(dx*sin(lean)+dy*cos(lean))-6};
    return {row,frame:{fx,fy,px,py,x,y,scale,angle,lean},swap,tilt:0,grip};
  }
  function paint(g,row,frame){
    const {fx,fy,px,py,x,y,scale,angle,lean}=frame;
    c.save();
    c.fillStyle='#391e4060';c.beginPath();c.ellipse(x,y,19,3.4,0,0,2*PI);c.fill();
    c.translate(x,y);c.rotate(lean);c.scale(scale,scale);c.translate(-fx,-fy);
    const sx=Math.floor(row/2)*512,sy=row%2?506:0;
    const cel=()=>c.drawImage(images.amsterdam_team,sx,sy,512,sy?518:506,sx,sy,512,sy?518:506);
    c.imageSmoothingQuality='high';
    if(!angle)cel();
    else{
      // Move the forearm from its cuff, leaving the trailing cape in place.
      function arm(pad){
        c.moveTo(px-pad,py-48);c.lineTo(px+116,py-85);
        c.lineTo(px+116,py+18);c.lineTo(px-pad,py+19);c.closePath();
      }
      c.save();c.beginPath();c.rect(sx,sy,512,518);arm(-1);c.clip('evenodd');cel();c.restore();
      c.translate(px,py);c.rotate(angle);c.translate(-px,-py);
      c.beginPath();arm(4);c.clip();cel();
    }
    c.restore();
  }
  return {...track,street,desk,station,paint};
}
