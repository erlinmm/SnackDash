// Berlin: project the race onto the plaza without changing simulation time.
function createBerlinScene({ctx:c, images, festivalMotion, festivalTime, firework, glow}) {
  const {sin,cos,PI}=Math;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const projectY=y=>y+246*Math.max(0,1-y/700);
  // Screen y, inside curb, outer playable limit. The last lane stays in view.
  const curve=[[238,104,273],[251,143,323],[270,163,365],[302,171,389],
    [345,161,392],[393,130,396],[450,85,400],[515,39,401],[560,7,403],[700,-24,405]];
  function projectX(y,lane) {
    let i=1;
    while(i<curve.length-1 && y>curve[i][0]) i++;
    const a=curve[i-1],b=curve[i],u=clamp((y-a[0])/(b[0]-a[0]));
    const left=a[1]+(b[1]-a[1])*u, right=a[2]+(b[2]-a[2])*u;
    return left+(right-left)*(1+lane)/2;
  }
  const levels=[[5,.35],[9,.50],[10,.70],[15,.80],[20,.90],[30,1]];
  function charge(combo) {
    if(combo<5) return 0;
    for(let i=1;i<levels.length;i++){
      const [a,x]=levels[i-1], [b,y]=levels[i];
      if(combo<=b) return x+(y-x)*(combo-a)/(b-a);
    }
    return 1;
  }
  const states=new WeakMap();
  function state(g) {
    const mode=g.inferno?2:g.fever?1:0;
    let s=states.get(g);
    if(!s){
      s={mode,blend:[0,0,0],time:g.sceneTime,combo:g.combo,celebrate:-10};
      s.blend[mode]=1;
      states.set(g,s);
    }
    if(g.combo!==s.combo){
      if(g.combo===9) s.launch=g.sceneTime;
      if(g.combo===10) s.burst=g.sceneTime;
      if(g.combo===0) {s.burst=s.launch=undefined;s.celebrate=-10;}
      if(g.combo>=50 && g.combo%10===0) s.celebrate=g.sceneTime;
      s.combo=g.combo;
    }
    const step=festivalMotion()==='off'?1:clamp((g.sceneTime-s.time)/(mode===0?.6:.8));
    s.time=g.sceneTime;
    s.mode=mode;
    for(let i=0;i<3;i++) if(i!==mode) s.blend[i]=Math.max(0,s.blend[i]-step);
    s.blend[mode]=1-s.blend[(mode+1)%3]-s.blend[(mode+2)%3];
    return s;
  }
  function stripe(lane,color,width,start=245,end=701,offset=0) {
    c.beginPath();
    for(let y=start;y<=end;y+=4)c.lineTo(projectX(y,lane)+offset,y);
    c.strokeStyle=color;
    c.lineWidth=width;
    c.stroke();
  }
  function road(t,n,power) {
    c.save();
    c.lineCap='round';
    c.setLineDash([13,20]);
    for(const lane of [-1/3,1/3]) stripe(lane,'#fffdeaad',1.65);
    c.setLineDash([]);
    if(n>=8){
      c.globalAlpha=power;
      c.shadowBlur=6;
      c.shadowColor=n<10?'#ff9220':'#00eaff';
      stripe(-.99,n<10?'#ffdc76':'#64ffff',2.4);
      if(n>=10){
        c.setLineDash([24,9]);
        c.lineDashOffset=-t*80;
        for(const lane of [-1/3,1/3]) stripe(lane,'#6cefff',2);
        c.setLineDash([]);
      }
    }
    if(n>=12){
      for(let i=0;i<10;i++){
        const u=((i/10+t*.21)%1),y=250+460*u*u;
        const lane=[0,-.67,.67][i%3],x=projectX(y,lane);
        c.save();
        c.translate(x,y);
        c.scale(.25+u,.2+u);
        c.globalAlpha=power*clamp(u*6);
        for(let j=0;j<2;j++){
          c.translate(0,11);
          c.beginPath();c.moveTo(-23,0);c.lineTo(0,9);c.lineTo(23,0);
          c.shadowColor=c.strokeStyle=j?'#ff36e5':'#16edff';
          c.lineWidth=6;c.stroke();
          c.strokeStyle='#f4ffff';c.lineWidth=1.3;c.stroke();
        }
        c.restore();
      }
    }
    if(n>=20){
      c.shadowColor='#ff7e29';
      for(let j=0;j<(n>=28?2:1);j++){
        c.beginPath();
        for(let y=255;y<710;y+=4){
          c.lineTo(projectX(y,-.97+j*.04)+sin(y*.07-t*5+j*3)*4+sin(y*5+t*14)*1.6,y);
        }
        c.strokeStyle=j?'#ff4cbb':'#ffdd56';c.lineWidth=1.8;c.stroke();
      }
    }
    if(n>=30){
      const y=260+(t%2)*230;
      c.shadowColor='#ffb822';
      c.strokeStyle=n>=35?'#ffd97a':'#74ecff';
      c.beginPath();c.ellipse(projectX(y,0),y,45+(y-260)*.35,9,0,0,2*PI);c.stroke();
    }
    c.restore();
  }
  function sky(t,n,power,encore) {
    c.save();
    c.globalCompositeOperation='screen';
    if(n>=6 && n<10){
      glow(106,198,45,'#ffac50cc');
      for(let i=0;i<n-5;i++)glow(54+i*27,189,26,'#ffc45388');
      if(n>=7)for(const x of [8,309])glow(x,178,16,'#ffd660cc');
    }
    if(n>=10){
      c.save();
      c.globalAlpha=power*.72;
      for(let i=0;i<(n>=25?6:4);i++){
        const x=45+i*26,phase=t*4-i*.8;
        c.fillStyle='hsl('+((t*45+45*i)%360)+',95%,52%)';
        c.fillRect(x,165,6,68*clamp(.6+.4*sin(phase)));
        glow(x,163,19,'#ff9ae599');
      }
      c.restore();
    }
    if(n>=10){
      const beams=n>=30?6:n>=15?4:2;
      for(let i=0;i<beams;i++){
        const side=i%2?1:-1, pair=Math.floor(i/2);
        c.save();c.translate(215+side*(26+pair*45),228);
        c.globalAlpha=power;
        c.rotate(side*(.35+.38*sin(t*2.2+pair*2)));
        const beam=c.createLinearGradient(0,0,0,-230);
        beam.addColorStop(0,side<0?'#ff48daaa':'#52deffbb');beam.addColorStop(1,'#ab65fa00');
        c.fillStyle=beam;c.beginPath();c.moveTo(0,0);c.lineTo(-32,-230);c.lineTo(32,-230);c.fill();c.restore();
      }
    }
    if(n>=18){
      const count=encore?6:n>=35?4:n>=25?2:1;
      for(let i=0;i<count;i++){
        firework(225+(i*71)%129,52+(i*57)%88,33+14*power,
          ['#ffd155','#ff60c0','#61e7ff'][i%3],(t+i*.83)%(n>=35?2.4:4));
      }
    }
    c.restore();
  }
  const neon=['#52ffff','#ff61df','#ffda57','#b69aff'];
  function confetti(t,n,p,age){
    const count=35+Math.round(15*clamp((n-10)/20));
    c.save();
    for(let i=0;i<count;i++){
      const u=(i*.618+t*.31)%1,y=72+490*u;
      const x=y<240?195+180*sin(i*17+u*5):projectX(y,-1)-14+12*sin(i+t*4);
      c.globalAlpha=p*(.8+.2*sin(t*6+i));
      c.fillStyle=neon[i%4];
      c.fillRect(x,y,3,6);
    }
    if(age>=0 && age<.5){
      const u=age*2;
      c.globalAlpha=1-u;
      for(let i=0;i<24;i++){
        const a=i*PI/12,r=12+82*u;
        glow(252+r*cos(a),71+r*.7*sin(a),7,neon[i%4]);
      }
    }
    c.restore();
  }
  function autumn(t,n){
    c.save();
    for(let i=0;i<(n<5?8:23);i++){
      const u=(i*.618+t*(n<5?.11:.23))%1, y=80+489*u;
      const x=y<240?340+43*sin(i+u*5):projectX(y,-1)+13*sin(i+t*3)-10;
      c.save();c.translate(x,y);c.rotate(t*2+i);
      c.fillStyle=i%2?'#ffb027':'#ffe469';
      if(n>=7){c.shadowColor='#ffab13';c.shadowBlur=6;}
      c.beginPath();c.ellipse(0,0,1.8,4,0,0,2*PI);c.fill();c.restore();
      if(n>=8)glow(x+9,y-14,5,'#fff392c9');
    }
    c.restore();
  }
  function street(g){
    const s=state(g),t=festivalTime(g),motion=festivalMotion();
    c.save();
    let total=0;
    for(let i=0;i<3;i++){
      const w=s.blend[i];
      if(w<=0)continue;
      total+=w;c.globalAlpha=w/total;
      c.drawImage(images.berlin_street,[0,560,1119][i],0,551,940,0,0,390,700);
    }
    c.globalAlpha=1;
    const p=charge(g.combo)*(motion==='gentle'?.8:1);
    if(motion!=='off'){
      sky(t,g.combo,p,g.sceneTime-s.celebrate<2);
      if(g.combo===9 && s.launch!==undefined){
        firework(252,71,50,'#ffd756',Math.min(.399,g.sceneTime-s.launch));
      }
      if(g.inferno && s.burst!==undefined) firework(252,71,50,'#ffd756',.4+g.sceneTime-s.burst);
      if(!g.inferno)autumn(t,g.combo);
      else confetti(t,g.combo,p,motion==='full'?g.sceneTime-s.burst:-1);
    }
    // Fade the live runway back into the daytime plate on a broken streak.
    if(g.inferno) s.peak=g.combo;
    const residual=!g.inferno && s.blend[2]>0 && s.peak;
    road(t,residual || g.combo,residual?charge(residual)*s.blend[2]:p);
    c.restore();
  }
  const catches=new WeakMap();
  function reward(g,runner){
    catches.set(runner,g.sceneTime);
  }
  function footlights(g,poses,runners){
    if(g.combo<6 || festivalMotion()==='off')return;
    const n=g.combo,t=festivalTime(g),p=charge(n);
    c.save();c.globalCompositeOperation='screen';
    for(const [i,pose] of poses.entries()){
      const r=runners[i],x=pose.x,y=pose.baseY+42*pose.scale;
      const u=(t*2+i*.37)%1;
      c.save();c.translate(x,y);c.scale(pose.scale,pose.scale);
      {
        const boosted=n>=23 && r?.successes;
        for(let j=0;j<(boosted?12:n>=28?7:n>=10?5:3);j++){
          const a=(u+j*.27)%1;
          glow(sin(i+j*19)*a*30,-a*(boosted?54:18),3+p*2,n>=10?neon[j%4]:'#ffc143da');
        }
      }
      const age=(g.sceneTime-(catches.get(r)??-1))/.55;
      if(age<1 && n>=7){
        c.globalAlpha=1-age;
        for(let j=0;j<14;j++){
          const a=j*PI/7;
          glow(cos(a)*age*51,sin(a)*age*22-8,5,n>=10?neon[j%4]:'#ffdc69fa');
        }
        c.strokeStyle=n>=10?'#68ffff':'#ffd658';c.lineWidth=n>=10?3:2;
        c.beginPath();c.ellipse(0,0,12+age*50,5+age*16,0,0,2*PI);c.stroke();
      }
      if(n>=20){
        c.globalAlpha=p*(1-u*.8);c.strokeStyle='#ffe16a';c.lineWidth=2;
        c.beginPath();c.ellipse(0,0,16+u*20,5+u*7,0,0,PI*2);c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  // Row order is shared with the other cities. Rotate the cropped sleeve
  // and open palm about the elbow. The launch point uses the same transform.
  const palms=[[236,109],[238,111],[230,108],[233,114],[225,108],[235,119]];
  function station(g,row,elapsed,release,swap){
    const t=festivalTime(g);
    const tilt=festivalMotion()==='off'?0:elapsed<release ? .32*sin(PI*elapsed/release) :
      elapsed<.41?-.35*sin(PI*(elapsed-release)/(.41-release)):.035*sin(t*3)-.14*swap;
    const [x,y]=palms[row],dx=x-194,dy=y-136;
    return {row,swap,tilt,grip:{x:-5+.46*(194+dx*cos(tilt)-dy*sin(tilt)),
      y:215+.46*(136+dy*cos(tilt)+dx*sin(tilt))-9}};
  }
  function paint(g,row,tilt){
    c.save();c.translate(-5,215);c.scale(.46,.46);
    const draw=()=>c.drawImage(images.berlin_team,Math.floor(row/2)*320,(row%2)*320,320,320,0,0,320,320);
    c.save();c.beginPath();c.rect(0,0,320,320);c.rect(193,75,127,81);c.clip('evenodd');draw();c.restore();
    c.translate(194,136);c.rotate(tilt);c.translate(-194,-136);
    c.beginPath();c.rect(192,75,128,81);c.clip();draw();c.restore();
  }
  return {projectX,projectY,street,footlights,station,paint,reward};
}
