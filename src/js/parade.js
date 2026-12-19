/* The parade shares the original segmented athlete art with all five cities.
   Body coordinates are in atlas pixels, street coordinates in race units. */
function SnackParade(sheet,london,prepared){
  'use strict';
  const {sin,cos,PI}=Math;
  const ink='#352439',gold='#ffd96a',ivory='#fff4d5';
  const hip=[166,165,169,168,174,172,172,172,167,165,165,166];
  const capLine=[42,42,55,51,55,54,54,54,44,40,44,45];
  const coats=[
    ['#245698','#cc3840','#1c848d'],['#ed617f','#237faf','#1b9489'],
    ['#ac2144','#285289','#a84937'],['#194573','#173460','#164c77'],
    ['#db5a23','#157990','#ef7823']
  ];
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=n=>clamp(n)**2*(3-2*clamp(n));
  const shapes=new Map();
  function path(c,d,fill,stroke=ink,w=3){
    if(!shapes.has(d))shapes.set(d,new Path2D(d));
    const p=shapes.get(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p);}
  }
  function line(c,x,y,u,v,color,w){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function oval(c,x,y,w,h,col){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,2*PI);c.fill();
  }
  function jacket(c,city,id){
    const coat=coats[city][id%3],trim=city===3?'#dfff5f':ivory;
    path(c,'M-21 -56Q0 -43 21 -56L28 -4Q0 3 -28 -4Z',coat,'#4524419e',2);
    path(c,'M-23 -40L-20 -10L9 -7L-10 -19Z','#24063345',null);
    if(city===3){
      path(c,'M-23 -48L-16 -47L-14 -20H14L16 -47L23 -48L24 -13H-24Z',trim,null);
      path(c,'M-24 -15H24',null,ivory,3);
      path(c,'M-2 -41H10V-33L4 -29L-2 -33Z',gold,null);
    }else if(city===2){
      path(c,'M-17 -52L18 -12',null,trim,7);
      path(c,'M-21 -20H22',null,gold,5);
    }else{
      path(c,'M-17 -52L7 -26M17 -52L-9 -25',null,trim,5);
      path(c,'M-24 -21H24',null,city===4?'#254577':'#412656',9);
      path(c,'M-23 -21H24',null,gold,2);
      if(city===1)path(c,'M7 -31L18 -10L10 -7L5 -26L-1 -9L-7 -12Z','#ffd152',null);
      if(city===4)path(c,'M-19 -52L-2 -31L18 -52L0 -43Z','#ff493e',null);
    }
  }

  // Eye centres, mouth and complexion in each runner's own atlas frame.
  // Only crew members need a neutral face. Never paint back onto the shared sheet.
  const features=[
    [75,72,103,69,92,86,'#ffc98e'],[74,70,104,73,88,86,'#ffca97'],
    [80,74,97,73,89,84,'#bc7649'],[77,68,96,67,87,81,'#efae7d'],
    [83,67,99,67,91,80,'#cc8753'],[75,71,93,70,85,83,'#ffd1a0'],
    [76,73,93,72,86,85,'#ffd2a6'],[79,74,96,73,88,86,'#d78c5b'],
    [82,70,107,70,96,86,'#ffb771'],[75,76,103,74,92,90,'#ffcd96'],
    [78,70,102,70,91,85,'#ffc990'],[84,64,108,65,96,81,'#ae5b36']
  ];
  const chin=[98,98,94,90,91,92,93,95,98,100,97,93];
  const heads=[];
  function neutralHead(atlas,row){
    if(heads[row])return heads[row];
    const art=document.createElement('canvas');
    art.width=164;art.height=chin[row];
    const g=art.getContext('2d');
    g.drawImage(atlas,0,192*row,164,art.height,0,0,164,art.height);
    const [lx,ly,rx,ry,mx,my,skin]=features[row],s=(rx-lx)/24;
    g.globalCompositeOperation='source-atop';
    function soften(x,y,w,h){
      g.save();g.translate(x,y);g.scale(w,h);
      const tint=g.createRadialGradient(0,0,.69,0,0,1);
      tint.addColorStop(0,skin);tint.addColorStop(1,skin+'00');
      oval(g,0,0,1,1,tint);g.restore();
    }
    soften(lx,ly-3,12*s,16*s);soften(rx,ry-3,11*s,16*s);
    soften(mx,my,16*s,11*s);
    heads[row]=art;
    return art;
  }
  function operatorHead(c,atlas,row,pose){
    const [lx,ly,rx,ry,mx,my]=features[row],s=(rx-lx)/24;
    const {effort,startle,dazed,blink,smile,look,nod,call}=pose;
    c.save();c.translate(0,-61);c.rotate(nod);
    // Keep the chin on the collar even for the shorter portraits.
    const scale=1.16+(24-(rx-lx))*.014;
    c.scale(scale,scale);c.translate(-85,-chin[row]);
    c.drawImage(neutralHead(atlas,row),0,0);
    c.lineCap='round';
    const shut=clamp(blink+dazed+effort*.76),wide=1+.31*startle;
    const mouth=clamp(startle+call);
    // A little reflected light travels down the temple at peak effort.
    if(effort>.63&&row%3!==1){
      c.save();c.translate(lx-12*s,ly-9*s+14*pose.heave*s);
      c.scale(s,s);c.globalAlpha*=ease((effort-.63)/.37);
      path(c,'M0 -6Q-9 5 0 6Q8 5 0 -6Z','#71e6ff',ivory,1.4);
      c.restore();
    }
    for(const d of [-1,1]){
      c.save();c.translate(d<0?lx:rx,d<0?ly:ry);c.scale(s,s);
      oval(c,d*3,7,5,2.5,'#ef504672');
      if(dazed>.45){
        line(c,-5*d,0,5*d,-4,ink,3.2);line(c,-5*d,0,5*d,4,ink,3.2);
      }else if(shut>.68){
        c.rotate(-d*effort*.32);
        path(c,'M-5 1Q0 -3 5 1',null,ink,3.2);
      }else{
        c.save();c.scale(wide,(1-shut)*wide);
        oval(c,0,0,6,7.2,ivory);
        oval(c,1.4,-look,4.3,6,ink);
        oval(c,2,-2-look,1.65,1.65,'#fff');
        path(c,'M-6 -2Q-2 -10 5 -5',null,ink,2);
        c.restore();
      }
      c.translate(0,-9+3*effort-3*startle);
      c.rotate(-d*(.16+.52*effort-.5*startle));
      path(c,'M-5 0Q0 -2 5 0',null,'#4e2725',2.7);
      c.restore();
    }
    c.translate(mx,my);c.scale(s,s);
    if(mouth>.2){
      oval(c,0,.5,4+mouth,2+5*mouth,'#581c28');
      oval(c,0,4*mouth,3,2*mouth,'#ff8580');
    }else if(smile>.15){
      c.scale(1,.48+.52*smile);
      path(c,'M-8 -3Q0 0 8 -3Q7 6 0 6Q-7 6 -8 -3Z','#621b28',ink,1.5);
      path(c,'M-5 3Q0 0 5 3Q0 8 -5 3','#ff8476',null);
    }else{
      c.scale(.75+.32*effort,.29+.71*effort);
      path(c,'M-8 2Q-9 -4 1 -4Q9 -4 8 2Q0 1 -8 2Z',ivory,'#66232a',2.7);
    }
    c.restore();
  }

  // Mount the limbs on common pivots. Solve each elbow from its grip so
  // both hands stay on the shaft during the pull and the recovery.
  function figure(c,row,city,phase,run,lean,crouch,grip,prop,viewer,operator){
    const y0=192*row,atlas=prepared(sheet);
    const cut=(x,y,w,h,dx,dy,dw,dh)=>c.drawImage(atlas,x,y0+y,w,h,dx,dy,dw,dh);
    function segment(x,y,u,v,sx,sw,sy,sh,w){
      c.save();c.translate(x,y);c.rotate(-Math.atan2(u-x,v-y));
      cut(sx,sy,sw,sh,-w/2,-8,w,Math.hypot(u-x,v-y)+16);c.restore();
    }
    const cycle=sin(phase);
    const sink=crouch*21+(Math.abs(cycle)*6-4)*run+(operator?2.5*sin(phase*.53):0);
    for(const d of [-1,1]){
      const front=d*cycle,up=run*Math.max(0,front);
      const plant=operator?operator.lock*(1-operator.dash):0;
      const kx=d*16+up*17+crouch*d*12+plant*(crouch*17+4),ky=25+sink*.48-up*20;
      const ax=d*(17+(operator?plant*13:crouch*11))+run*(operator?19:9)*cos(phase)*d,ay=53-up*27;
      if(viewer){
        const boot=city===2;
        line(c,d*12,sink,kx,ky,ink,27);
        line(c,kx,ky,ax,ay,ink,22);
        const cloth=boot?'#384467':city===4?'#2e5b82':'#47395b';
        line(c,12*d,sink,kx,ky,cloth,22);
        line(c,kx,ky,ax,ay,boot?'#543949':cloth,17);
        line(c,kx+2,ky,ax+2,ay,'#fff4c845',4);
      }else{
        segment(12*d,sink,kx,ky,174,36,1,66,29);
        segment(kx,ky,ax,ay,218,28,4,59,23);
      }
      c.save();c.translate(ax,ay);c.rotate(.12*d+up*.48);
      if(viewer){
        path(c,'M-10 -3Q0 -10 10 1Q24 1 23 15L-11 15Z',city===4?'#fdb13b':city===2?'#513846':'#5c4553');
        line(c,-9,14,21,14,ivory,4);
        line(c,4,2,13,4,'#ffdc998c',3);
      }else cut(338,up>.48?132:70,40,49,-14,-11,29,31);
      c.restore();
    }
    c.save();c.translate(0,sink);c.rotate(lean);
    if(viewer){
      viewer.clothes();
      c.save();c.translate(0,-63);c.rotate(viewer.headTurn);c.translate(0,63);
      cut(0,0,164,101,-85,-hip[row],164,101);
      c.translate(row===9?-3:4,capLine[row]-hip[row]+6);viewer.headwear();
      c.restore();
    }else{
      if(operator){
        const coat=coats[city][row%3];
        path(c,'M-18 -59Q-33 -53 -27 -32L-30 6Q0 14 30 6L26 -32Q31 -55 16 -59Z',coat);
        path(c,'M-26 -36L-14 -1L24 3L24 7L-27 5Z','#230f3847',null);
        path(c,'M-20 -50Q-22 -33 -15 -28L-14 -42Z','#fff3bd66',null);
        path(c,'M-21 -57Q0 -69 20 -57L9 -42H-9Z',ivory);
        oval(c,0,-61,12,14,features[row][6]);
      }else cut(0,0,164,183,-85,-hip[row],164,183);
      jacket(c,city,row);
      if(operator)operatorHead(c,atlas,row,operator);
    }
    if(city===3&&!viewer){
      // Peaked navy cap, reflective band and brass shield.
      c.save();c.translate(row===9?-3:4,capLine[row]-hip[row]);c.rotate(-.09);
      path(c,'M-36 3L-44 -13Q-6 -42 43 -16L37 2Z','#213964');
      path(c,'M-35 3L-36 -6Q-3 -11 36 -6L36 3Z','#81b6ef');
      path(c,'M-35 4Q-8 -4 37 1L54 8Q40 14 6 9Z','#16213d');
      path(c,'M-3 -18L13 -18L12 -8L5 -4L-2 -9Z',gold,ink,1.5);
      c.restore();
    }
    for(const d of [-1,1]){
      const [u,v]=grip(d),x=19*d,y=-46;
      const dx=u-x,dy=v-y,l=Math.max(1,Math.hypot(dx,dy));
      const bend=Math.sqrt(Math.max(0,39*39-l*l/4));
      // Swing a free arm outwards and fold both elbows below the grip under load.
      const fold=operator?d+(1-d)*operator.lock:0;
      const kx=x+dx*.5+(operator?-fold*dy:d*(viewer?Math.abs(dy):-dy))*bend/l;
      const ky=y+dy*.5+(operator||viewer?Math.abs(dx):d*dx)*bend/l;
      const sleeve=viewer?.suit.color||coats[city][row%3];
      if(viewer){
        line(c,x,y,kx,ky,ink,26);line(c,kx,ky,u,v,ink,21);
        line(c,x,y,kx,ky,sleeve,22);
        line(c,x+3,y,kx+3,ky,'#ffffff40',6);
        line(c,kx,ky,u+(kx-u)*.18,v+(ky-v)*.18,sleeve,18);
        c.save();c.lineCap='butt';
        line(c,u+(kx-u)*.19,v+(ky-v)*.19,u+(kx-u)*.34,v+(ky-v)*.34,viewer.suit.band?gold:ivory,18);
        c.restore();
        oval(c,u,v,10.5,11,ink);
        oval(c,u,v,8,9,['#ffca96','#ffc293','#965334','#ffc998','#b36d42','#ffcc9a',
          '#ffd2a3','#ad6944','#e8a267','#ffcc99','#ffcb98','#904321'][row]);
      }else{
        if(operator){
          line(c,x,y,kx,ky,ink,25);
          line(c,kx,ky,u,v,ink,21);
          line(c,kx,ky,u,v,features[row][6],17);
          line(c,kx+2,ky-2,u+2,v-2,'#fff7db55',5);
        }else{
          segment(x,y,kx,ky,258,28,1,55,24);
          segment(kx,ky,u,v,298,28,5,53,25);
        }
        if(operator){
          line(c,x,y,kx,ky,sleeve,21);
          line(c,x+3,y,kx+3,ky,'#ffffff42',5);
          c.save();c.lineCap='butt';
          line(c,x+(kx-x)*.68,y+(ky-y)*.68,x+(kx-x)*.85,y+(ky-y)*.85,ivory,21);
          c.restore();
        }else{
          line(c,x,y,x+(kx-x)*.68,y+(ky-y)*.68,sleeve,21);
          line(c,x+(kx-x)*.57,y+(ky-y)*.57,x+(kx-x)*.64,y+(ky-y)*.64,ivory,21);
        }
      }
      if(operator){
        oval(c,u,v,10,10,ink);oval(c,u,v,8,8,features[row][6]);
      }
      prop?.(d,u,v);
    }
    viewer?.accessory();
    c.restore();
  }

  function officer(c,x,y,k,i,facing,t){
    const phase=t*(3.2+i%3*.39)+i*2.17+facing,pulse=sin(phase);
    const row=(i*5+9+(facing===1?2:0))%12;
    c.save();c.translate(x,y);c.scale(k*facing,k);
    oval(c,0,0,16,4,'#21143755');
    c.translate(0,-21);c.scale(.304,.304);
    figure(c,row,3,phase,0,.065*pulse,Math.max(0,-pulse)*.22,
      d=>d>0?[68,-54-39*pulse]:[-37,-8],(d,u,v)=>{
        if(d<0)return;
        c.save();c.translate(u,v);c.scale(3,3);c.rotate(.32*pulse);
        line(c,0,2,8,-21,ink,5);line(c,3,-6,8,-21,'#ff422e',4);line(c,5,-9,8,-20,'#ffebad',1);
        c.restore();
      });
    c.restore();
  }

  const stations=[
    [88,-37,'shoulder'],[112,5,'wrist'],[78,49,'belt'],[143,-37,'head'],[125,65,'belt']
  ];
  // A slow reach, a short drive and a held load. The shoulders follow the
  // planted foot, the head follows the shoulders, and the hands release last.
  function operatorPose(m,ms,arrive,exit,collapse,shock,boost){
    const pole=m.slot<2||m.slot===6||m.slot===7;
    const beat=ms/((pole?1270:1490)+37*(m.row%4))+m.slot*.133+m.row*.041;
    function load(t){
      const p=t-Math.floor(t);
      return ease((p-.29)/.23)*(1-ease((p-.67)/.33));
    }
    const lock=ease((arrive-.57)/.41)*(1-ease((exit-.025)/.15));
    const dash=1-ease((arrive-.39)/.57);
    const since=ms-shock-m.slot*18;
    const brace=ease(since/90)*(1-ease((since-120)/350));
    const help=m.help?ease((ms-m.start-240)/180)*(1-ease((ms-m.start-1120)/320)):0;
    const lift=help*(1-collapse);
    const tug=load(beat),set=load(beat+.105),heave=load(beat-.054);
    const effort=lock*clamp(tug*(1-help)+help*(.56+.44*sin(PI*collapse))+.48*brace);
    const fall=ease((exit-.1)/.57),flail=sin(PI*clamp(exit/.7));
    const startle=clamp(brace+ease(exit/.08)*(1-ease((exit-.18)/.19)));
    const dazed=ease((exit-.19)/.18);
    // The call travels down the line. Some answer, others keep hauling.
    const delay=(m.slot*47+m.row*21)%260;
    const response=ms-boost-delay;
    const rally=boost>=0?ease(response/130)*(1-ease((response-155)/330)):0;
    const answer=m.row%3===0?rally:0;
    const relax=ease((lift-.53-delay/1100)/.24);
    const smile=clamp((rally+relax)*(1-effort*.93)+dash*.8)*(1-startle)*(1-dazed);
    const blink=1-ease(Math.abs((ms+m.row*493)%(2670+77*m.row)-130)/83);
    const call=clamp(answer+(1-startle)*heave*lock*(m.slot%3===0?.85:0)*(1-help)
      +help*sin(PI*collapse)*(m.row%2?.85:.14));
    const kneel=clamp(lock*((1-help)*(.08+.71*load(beat+.22)-.18*set)+collapse*.92+.57*brace)+.13*dash);
    const lean=(.31*dash+lock*((pole?.29-.23*tug:.32-.68*tug)*(1-help)
      +help*(.47*collapse-(pole?.03:.33)*lift)-.29*brace))*(1-fall);
    const nod=-lean*.66-(pole?.2:.1)-.14*heave-.25*startle+.26*collapse
      +.06*sin(beat*2*PI)-.14*rally;
    return {pole,lock,dash,brace,heave,effort,fall,flail,startle,dazed,smile,blink,call,
      kneel,lean,nod,look:1.3+heave-2*collapse,help,lift,set};
  }

  function team(city){
    const members=[];
    let serial=0,shock=-2000,boost=-2000;
    function join(slot,start,help=false){
      const used=new Set(members.filter(m=>m.fall==null).map(m=>m.row));
      let row;
      do{row=(serial++*5+city*2)%12;}while(used.has(row));
      members.push({slot,start,help,row});
    }
    for(let i=0;i<6;i++)join(i,-2000);
    function impact(ms,hit,ko,won){
      const standing=members.filter(m=>m.fall==null);
      if(hit){
        boost=-2000;shock=ms;
        const victims=ko?standing:standing.slice(-1);
        for(const m of victims){
          m.fall=ms;
          m.release=ko?m.slot*14:0;
        }
        if(ko&&!won){
          for(let i=0;i<6;i++)join(i,ms+265+i*53,true);
        }else if(!ko&&standing.length===1)join(victims[0].slot,ms+380);
      }else{
        boost=ms;
        // A crowd is bounded even when a player repeatedly multiplies.
        for(let j=0;j<2;j++){
          const slot=Array.from({length:10},(_,i)=>i).find(i=>!members.some(m=>m.fall==null&&m.slot===i));
          if(slot==null)break;
          join(slot,ms+j*85);
        }
      }
    }
    function paint(c,ms,x,y,depth,pins,collapse,dim){
      const z=Math.min(1.04,.43+.59*depth);
      const group=[];
      for(let i=members.length-1;i>=0;i--){
        const m=members[i],age=ms-m.start;
        if(age<0)continue;
        const exit=m.fall==null?0:clamp((ms-m.fall-m.release)/710);
        if(exit>=1){members.splice(i,1);continue;}
        const side=m.slot%2?1:-1;
        const [offset,dy,key]=stations[m.slot>>1];
        const pace=ms*(.011+.00043*(m.row%5));
        const a=pace+m.slot*2.4,arrive=ease(age/(m.help?565:460));
        const pose=operatorPose(m,ms,arrive,exit,collapse,shock,boost);
        const offsetStep=pose.lock*((pose.pole?3:11)*pose.set-3+pose.brace*10);
        const edge=m.slot<6?320:362;
        const tx=Math.min(edge,Math.max(35,x+side*z*(offset+8+collapse*17+offsetStep)))+2*cos(a*.45);
        const ty=Math.min(680,y+(dy+(m.slot===3?5:0))*z);
        const lane=m.slot>>1;
        const origin=side<0?12+lane*9:378-lane*9;
        // Keep the tumble on the roadway, even at a crowded kerb.
        const room=side>0?336-tx:tx-54;
        const skid=Math.min(19,Math.max(-31,room-39*z));
        const u=origin+(tx-origin)*arrive+side*(12*pose.flail+skid*pose.fall);
        const v=ty+(1-arrive)*(Math.min(685,Math.max(335+lane*44,ty+44+lane*14))-ty)+exit*18;
        group.push({m,u,v,side,a,pose,arrive,exit,pin:pins[key+side]});
      }
      group.sort((a,b)=>a.v-b.v);
      for(const {m,u,v,side,a,pose,arrive,exit,pin} of group){
        const {pole,lock,brace,heave,fall,flail,kneel,lean,help,lift}=pose;
        const size=z*(m.slot<2?.294:.335);
        const attached=lock>0&&pin;
        const release=ease(exit/.21);
        const drive=heave*(1-help)+lift;
        const reach=(pole?-55-34*drive:-46+29*drive)+collapse*13-11*brace+3*sin(a*.74);
        const handX=(pole?67-6*drive:69-33*drive)-9*brace+2*cos(a*.74);
        function grip(d){
          let gx=handX,gy=reach;
          if(d<0&&pin&&arrive>.57&&release<1){
            // Project the second fist back along the loaded shaft or rope.
            const mat=c.getTransform().inverse();
            const px=pin[0]*c.canvas.width/390,py=pin[1]*c.canvas.height/700;
            const dx=mat.a*px+mat.c*py+mat.e-gx,dy=mat.b*px+mat.d*py+mat.f-gy;
            const k=(pole?34:27)/Math.max(1,Math.hypot(dx,dy));
            gx-=dx*k;gy-=dy*k;
          }
          const sx=d*(39+14*cos(a)),sy=-30+d*32*sin(a);
          const hold=ease((arrive-.57)/.39);
          const fx=d*(65-24*fall),fy=-51+fall*23+d*flail*51;
          return [(sx+(gx-sx)*hold)*(1-release)+fx*release,
                  (sy+(gy-sy)*hold)*(1-release)+fy*release];
        }
        c.save();c.globalAlpha=1-ease((exit-.71)/.29);
        c.lineCap='round';c.lineJoin='round';
        oval(c,u,v,22*z,4*z,'#160f315e');
        c.save();c.translate(u,v);
        c.scale(-side*size,size);
        c.translate(0,-68+29*fall-42*flail-10*fall*sin(PI*ease((exit-.62)/.24)));
        c.rotate(-1.42*fall-.22*flail);
        const stride=((1-.86*kneel)*(1-.87*pose.set*lock)*(1-.95*help)+flail)*(1-fall);
        let hand,lower;
        figure(c,m.row,city,a,stride,lean,kneel,grip,
          (d,gx,gy)=>{
            if(!attached)return;
            const f=c.getTransform();
            const point=[(f.a*gx+f.c*gy+f.e)*390/c.canvas.width,(f.b*gx+f.d*gy+f.f)*700/c.canvas.height];
            if(d>0)hand=point;else lower=point;
          },null,pose);
        c.restore();
        if(hand&&pin){
          const [hx,hy]=hand,[px,py]=pin;
          c.save();c.globalAlpha*=lock;
          if(pole){
            const dx=px-hx,dy=py-hy,len=Math.max(1,Math.hypot(dx,dy));
            const bx=hx-18*z*dx/len,by=hy-18*z*dy/len;
            line(c,bx,by,px,py,'#40253a',5*z);
            line(c,bx,by,px,py,'#d48642',3.2*z);
            line(c,bx,by-1,px,py-1,'#ffdb96',1.1*z);
          }else{
            const mx=(px+hx)*.5,my=(py+hy)*.5+z*(1+19*(1-drive))*(1-help);
            // The loose end trails behind the pulling hand.
            if(lower){
              const [bx,by]=lower;
              line(c,hx,hy,bx,by,'#421e27',3.7*z);
              line(c,hx,hy,bx,by,'#ffc766',1.9*z);
              c.beginPath();c.moveTo(bx,by);
              c.quadraticCurveTo(bx+side*7*z,by+10*z,bx+side*(13+5*sin(a))*z,by+11*z);
              c.strokeStyle='#ac582c';c.lineWidth=2.8*z;c.stroke();
            }
            c.beginPath();c.moveTo(hx,hy);c.quadraticCurveTo(mx,my,px,py);
            c.strokeStyle='#421e27';c.lineWidth=3.7*z;c.stroke();
            c.strokeStyle='#ffc766';c.lineWidth=1.9*z;c.stroke();
          }
          oval(c,px,py,4*z,4*z,ink);oval(c,px,py,2.7*z,2.7*z,gold);
          for(const [fx,fy] of [hand,lower]){
            oval(c,fx,fy,3.7*z,3.7*z,ink);oval(c,fx,fy,3*z,3*z,features[m.row][6]);
            oval(c,fx-z,fy-z,1.4*z,.9*z,'#fff4cb9a');
          }
          c.restore();
        }
        if(exit&&!dim){
          c.fillStyle=gold;
          for(let j=0;j<3;j++){
            const theta=a*.42+j*PI*2/3;
            c.save();c.translate(u+side*35*z+cos(theta)*13*z,v-28*z+sin(theta)*5);
            c.rotate(theta);c.fillRect(-2,-2,5,5);c.restore();
          }
        }
        c.restore();
      }
    }
    return {impact,paint,count:ms=>members.filter(m=>m.fall==null&&ms>=m.start).length};
  }
  const audience=SnackAudience(london,figure,{path,line,oval,ink,ivory,gold,clamp,ease});
  return {team,officer,audience};
}
