/* The parade shares the original segmented athlete art with all five cities.
   Body coordinates are in atlas pixels, street coordinates in race units. */
function SnackParade(sheet,london,prepared,locals,visitors,heightAt){
  'use strict';
  const {sin,cos,PI}=Math;
  const ink='#352439',gold='#ffd96a',ivory='#fff4d5';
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
  // Wardrobes are bound to a portrait, so the same costume follows a
  // performer through a run-in, a tumble and a lift, even with lights dimmed.
  const wardrobes=[
    ['#234a9a','#d13a38','#087a88','#423f95'],
    ['#56caf1','#fd899c','#ffd258','#7cdfc8'],
    ['#e72840','#cb1838','#ed3838','#dd1e31'],
    null, // Berlin's bear has no operators.
    ['#e85319','#275193','#e16b17','#197f91']
  ].map((colors,city)=>colors&&Array.from({length:12},(_,row)=>({
    city,row,color:colors[row%4],trim:['#244da0','#af245c','#64439b','#1b8085'][row%4],
    skirt:city===1&&[2,5,6,7,8,9].includes(row),
    bonnet:city===4&&[2,5,6,8,9].includes(row)
  })));

  // Anchor to the brow, not the top of each hair sprite. Leave room for
  // the expressive eyes when the performer flinches or calls out.
  function crewHat(c,suit,pose){
    const {city,row,color,trim,skirt,bonnet}=suit;
    const [lx,ly,rx,ry]=features[row],s=(rx-lx)/24;
    c.save();
    c.translate((lx+rx)/2-4*s,Math.min(ly,ry)-15*s+(row===4?2:0));
    c.scale(.45+.55*s,.45+.55*s);
    c.rotate(-.035+.05*pose.nod);
    if(city===0){
      // Knotted festival headcloth.
      c.save();c.translate(-30,0);c.rotate(.22*pose.heave-.32*pose.dash);
      path(c,'M2 -4Q-9 -18 -23 -12L-12 -2L-24 9Q-11 15 2 2Z',ivory,ink,1.8);
      c.restore();
      path(c,'M-33 -7Q0 -18 34 -8L35 3Q0 -6 -33 5Z',ivory,ink,1.8);
      path(c,'M-30 -2Q-16 -7 -5 -7M13 -7L30 -4',null,color,3);
      oval(c,4,-6,5,5,'#ed3840');
    }else if(city===1){
      if(skirt){
        path(c,'M-31 -3Q-9 -20 27 -11',null,trim,5);
        c.translate(-23,-8);
        for(let i=0;i<5;i++){
          c.rotate(PI*.4);oval(c,0,-7,5,7,'#9e2856');oval(c,0,-7,4,6,'#ff8eb3');
        }
        oval(c,0,0,5,5,gold);
      }else{
        path(c,'M-24 -7L-19 -28Q-2 -36 19 -28L24 -7Z','#213359');
        path(c,'M-23 -16Q0 -21 22 -15V-8H-23Z','#da2847',null);
        path(c,'M-46 -3Q-24 -16 29 -10L45 -3Q39 1 -1 0Q-38 3 -46 -3Z','#18253d');
        path(c,'M-17 -31Q-28 -49 -36 -40L-25 -26Z','#fc6564',ink,2);
        oval(c,-18,-29,4,4,gold);
      }
    }else if(city===2){
      if(row%3===2){
        path(c,'M-31 0L-37 -19Q-11 -35 37 -21L31 -1Z','#1e2a4b');
        path(c,'M-31 -6Q0 -12 32 -7',null,color,6);
        path(c,'M-14 -2L31 -5L43 1Q27 6 -14 -2Z','#15152c');
        oval(c,7,-11,4,5,gold);
      }else{
        // Rounded guards' caps with a side plume and brass band.
        path(c,'M-33 1Q-46 -41 -25 -49Q-10 -58 15 -53Q43 -50 34 -3Q8 -6 -33 1Z','#151727');
        path(c,'M-29 -7Q-39 -45 -10 -47L-16 -40L-5 -41Q-23 -30 -22 -10Z','#383951',null);
        path(c,'M-31 -6Q-3 -1 32 -8',null,gold,2.8);
        path(c,'M-32 -10Q-45 -24 -34 -36Q-24 -29 -32 -10Z',row%2?ivory:'#ff424d',null);
      }
    }else if(bonnet){
      path(c,'M-35 6L-46 -14L-32 -13Q-21 -49 4 -38Q24 -38 34 -15L45 -19L37 5Q4 -17 -35 6Z','#fff8e5');
      path(c,'M-34 1L-30 -13Q-24 -23 -15 -24L-23 -8L6 -8Z','#b8d8e9',null);
      path(c,'M-24 -6Q0 -15 30 -5',null,'#ff8319',4);
    }else{
      path(c,'M-31 0Q-48 -24 -16 -30Q20 -38 35 -11L27 -2Z',row%2?'#214d88':'#ff7e11');
      path(c,'M-25 -3Q-2 -12 33 -9L43 -3Q26 2 -25 -3Z','#172648');
      path(c,'M-26 -16Q-17 -25 1 -24',null,'#ffffff68',4);
      oval(c,12,-12,4,4,gold);
    }
    c.restore();
  }

  function crewBody(c,suit,pose,phase,lean){
    const {city,row,color,trim,skirt,bonnet}=suit;
    const sway=.1*sin(phase+.5)+.18*pose.dash-.25*pose.heave;
    oval(c,0,-60,12,14,features[row][6]);
    if(city===0){
      path(c,'M-23 -56H22L34 15L6 18L0 6L-6 18L-33 15Z',color);
      path(c,'M-17 -56L-7 -16H7L16 -56Z',ivory,null);
      path(c,'M-17 -57L-8 -22M16 -57L7 -22',null,'#172449',8);
      path(c,'M-28 -21H28V-9H-28Z','#222443',ink,2);
      path(c,'M-27 -15H27M-29 7H-7M7 7H29',null,ivory,3);
      for(const x of [-24,-14,14,24])oval(c,x,1,3,3,ivory);
    }else if(city===1){
      c.save();c.rotate(-lean*.68+sway*.3);
      if(skirt){
        path(c,'M-21 -34Q-40 -15 -43 29Q0 44 43 29Q39 -17 20 -34Z',trim);
        path(c,'M-12 -25L-27 26M0 -27L1 32M14 -26L24 28',null,'#ffffff49',5);
        path(c,'M-40 22Q-2 36 40 22',null,gold,4);
      }else{
        path(c,'M-24 -39H24L31 6Q0 16 -31 6Z',trim);
        path(c,'M-26 -4Q0 3 26 -4',null,ivory,4);
      }
      c.restore();
      path(c,'M-22 -56L22 -56L29 -25Q-2 -19 -29 -25Z',color);
      path(c,'M16 -57L-1 -46M-16 -57L10 -35',null,ivory,7);
      c.save();c.translate(5,-36);c.rotate(sway);
      path(c,'M0 0Q19 -14 21 -4Q22 3 9 3L17 28L9 30L2 6L-9 22L-15 17Z','#cc2857',ink,1.5);
      oval(c,1,0,4,4,gold);c.restore();
    }else if(city===2){
      path(c,'M-26 -55L26 -55L30 13L-30 13Z',color);
      path(c,'M-18 -56L17 -56V-48H-18Z','#203050',ink,2);
      path(c,'M-24 -50H-15M15 -50H24M0 -46V-17',null,gold,4);
      for(const y of [-42,-32,-22])for(const x of [-9,9])oval(c,x,y,3,3,gold);
      path(c,'M-28 -15H28V-5H-28Z',ivory,ink,2);
      path(c,'M-7 -16H7V-4H-7Z',gold,ink,2);
    }else{
      path(c,'M-24 -56H24L26 7H-26Z',ivory);
      path(c,'M-22 -43H22M-22 -33H22M-21 -23H21',null,'#216299',5);
      path(c,'M-20 -54L-12 -26M20 -54L12 -26',null,color,10);
      path(c,'M-21 -30H21L28 8H-28Z',row%3===1?'#c54c15':'#255386');
      path(c,'M-11 -16Q0 -13 11 -16V-9Q0 2 -11 -9Z',row%3===1?'#fa9732':'#5a96c9',ivory,2);
      for(const x of [-13,13])oval(c,x,-24,3.5,3.5,gold);
      c.save();c.rotate(sway*.4);
      path(c,'M-19 -56Q0 -49 20 -56L7 -44L18 -31L4 -33L0 -42L-10 -33L-13 -39L-6 -45Z',bonnet?'#ed3835':'#ff8a17',ink,2);
      c.restore();
    }
  }

  function crewLeg(c,suit,x,y,kx,ky,ax,ay){
    const {city,trim}=suit;
    const cloth=city===0?'#202d57':city===1?'#fff2d5':city===2?'#293353':'#254877';
    const width=city===1?31:city===4?27:21;
    line(c,x,y,kx,ky,ink,width+5);line(c,kx,ky,ax,ay,ink,23);
    line(c,x,y,kx,ky,cloth,width);
    line(c,kx,ky,ax,ay,city===2?'#161a2b':city===0?ivory:cloth,18);
    if(city===2){
      line(c,x-5,y,kx-5,ky,'#f3404b',4);
      line(c,kx-7,ky,kx+7,ky,'#474969',5);
    }else if(city===1){
      line(c,ax-8,ay-5,ax+8,ay-5,trim,5);
    }else if(city===0){
      line(c,kx,ky,kx+(ax-kx)*.48,ky+(ay-ky)*.48,cloth,18);
    }
    line(c,kx+4,ky,ax+4,ay,'#ffffff38',4);
  }
  function crewShoe(c,city){
    if(city===4){
      path(c,'M-13 -3Q-9 -9 2 -6Q14 2 27 -3Q29 16 7 16H-9Q-17 13 -13 -3Z','#ffb124');
      path(c,'M-11 10Q8 15 24 6Q17 17 -9 14Z','#c36519',null);
      path(c,'M0 1L12 5',null,ivory,4);
    }else{
      path(c,'M-11 -4Q-4 -8 9 -4L13 2Q27 3 22 15H-11Z',city===0?ivory:city===1?'#5b314d':'#17192c');
      path(c,'M-10 13H21',null,city===1?'#ffbc85':ink,3);
      path(c,'M5 2L13 5',null,city===0?'#29476b':'#ffffff82',4);
      if(city===0)line(c,16,11,20,8,ink,2);
    }
  }

  // Draw bands in limb space, keeping the cuffs behind the gripping fingers.
  function crewArm(c,suit,x,y,kx,ky,u,v){
    const {city,color,row}=suit,skin=features[row][6];
    const top=city===4?ivory:color,width=city===1?25:22;
    const cuff=city===2?'#20284a':city===4?'#225a8b':ivory;
    line(c,x,y,kx,ky,ink,width+5);
    line(c,kx,ky,u,v,ink,22);
    line(c,x,y,kx,ky,top,width);
    line(c,kx,ky,u,v,city===0?skin:top,18);
    c.save();c.lineCap='butt';
    function stripe(a,b,fill,lower=false){
      const [sx,sy,dx,dy]=lower?[kx,ky,u-kx,v-ky]:[x,y,kx-x,ky-y];
      line(c,sx+dx*a,sy+dy*a,sx+dx*b,sy+dy*b,fill,lower?18:width);
    }
    if(city===1){
      stripe(.32,.55,'#f63f5f');stripe(.55,.79,gold);stripe(.79,1,'#23948a');
      stripe(0,.29,'#365eb4',true);stripe(.29,.55,'#fa7a93',true);
      stripe(.55,.82,ivory,true);
    }else if(city===2){
      stripe(0,.23,gold);stripe(.39,.82,cuff,true);stripe(.43,.52,gold,true);
    }else if(city===4){
      stripe(.18,.37,cuff);stripe(.62,.81,cuff);
      stripe(.1,.28,cuff,true);stripe(.52,.7,cuff,true);
    }else{
      stripe(.6,.85,ivory);stripe(.85,1,'#172449');
    }
    line(c,x+4,y,kx+4,ky,'#ffffff3a',4);
    c.restore();
    oval(c,u,v,10,10,ink);oval(c,u,v,8,8,skin);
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
  function operatorHead(c,atlas,row,pose,suit){
    const [lx,ly,rx,ry,mx,my]=features[row],s=(rx-lx)/24;
    const {effort,startle,dazed,blink,smile,look,nod,call}=pose;
    c.save();c.translate(0,-58);c.rotate(nod);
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
    crewHat(c,suit,pose);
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
  function figure(c,row,city,phase,run,lean,crouch,grip,prop,operator){
    const atlas=prepared(sheet),suit=wardrobes[city][row];
    const cycle=sin(phase),sink=crouch*21+(Math.abs(cycle)*6-4)*run+2.5*sin(phase*.53);
    for(const d of [-1,1]){
      const up=run*Math.max(0,d*cycle),plant=operator.lock*(1-operator.dash);
      const kx=d*16+up*17+crouch*d*12+plant*(crouch*17+4),ky=25+sink*.48-up*20;
      const ax=d*(17+plant*13)+run*19*cos(phase)*d,ay=53-up*27;
      crewLeg(c,suit,12*d,sink,kx,ky,ax,ay);
      c.save();c.translate(ax,ay);c.rotate(.12*d+up*.48);crewShoe(c,city);c.restore();
    }
    c.save();c.translate(0,sink);c.rotate(lean);
    crewBody(c,suit,operator,phase,lean);
    operatorHead(c,atlas,row,operator,suit);
    for(const d of [-1,1]){
      const [u,v]=grip(d),x=19*d,y=-46;
      const dx=u-x,dy=v-y,l=Math.max(1,Math.hypot(dx,dy));
      const bend=Math.sqrt(Math.max(0,39*39-l*l/4));
      const fold=d+(1-d)*operator.lock;
      const kx=x+dx*.5-fold*dy*bend/l,ky=y+dy*.5+Math.abs(dx)*bend/l;
      crewArm(c,suit,x,y,kx,ky,u,v);
      prop(d,u,v);
    }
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
        // Fan the rows apart so the taller caps don't obscure the next face.
        const clearance=city===2?14:city===1?9:5;
        const stagger=m.slot<2?-clearance:m.slot===4||m.slot===5?clearance:0;
        const pace=ms*(.011+.00043*(m.row%5));
        const a=pace+m.slot*2.4,arrive=ease(age/(m.help?565:460));
        const pose=operatorPose(m,ms,arrive,exit,collapse,shock,boost);
        const offsetStep=pose.lock*((pose.pole?3:11)*pose.set-3+pose.brace*10);
        const edge=m.slot<6? (m.slot===3?326:314):362;
        const tx=Math.min(edge,Math.max(35,x+side*z*(offset+8+collapse*17+offsetStep)))+2*cos(a*.45);
        const ty=Math.min(680,y+(dy+stagger)*z);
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
          },pose);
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
  const audience=SnackAudience(london,locals,visitors,heightAt);
  return {team,officer:audience.officer,audience};
}
