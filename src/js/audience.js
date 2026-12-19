/* Street casts for races and puppet parades. Each row is a person, not an animation
   frame. Negative portraits refer to the four Regent Street adults. */
function SnackAudience(london,figure,drawing){
  'use strict';
  const {path,line,oval,ink,ivory,gold,clamp,ease}=drawing;
  const {sin,cos,PI}=Math;
  // Ground x/y, height, portrait, activity. Feet are sorted back to front.
  const casts=[
    [
      [339,367,46,4,'clap'],[371,395,59,8,'fan'],[63,382,59,1,'photo'],
      [20,451,66,2,'lantern'],[343,453,68,3,'drum'],[369,498,58,6,'clap'],
      [26,526,73,10,'fan'],[67,532,59,0,'jump'],[356,573,83,7,'lantern'],
      [29,600,81,11,'drum'],[359,659,93,5,'fan'],[61,660,81,9,'clap']
    ],[
      [371,375,52,8,'lantern'],[41,391,62,3,'ribbon'],[347,412,56,1,'photo'],
      [373,464,59,4,'clap'],[25,461,68,10,'drum'],[66,490,55,5,'lantern'],
      [356,537,75,7,'ribbon'],[27,545,73,6,'clap'],[361,611,84,11,'drum'],
      [324,650,69,0,'jump'],[28,620,88,9,'lantern'],[71,666,81,2,'ribbon']
    ],[
      [181,147,28,7,'clap'],[159,159,33,3,'flag'],[95,196,43,5,'jump'],[70,218,52,2,'photo'],
      [37,263,64,-1,'cheer'],[361,354,54,4,'clap'],[33,382,57,10,'jump'],
      [357,429,70,-4,'cheer'],[53,440,64,11,'drum'],[23,495,56,0,'flag'],
      [369,495,69,6,'photo'],[341,512,59,1,'clap'],[30,554,79,-3,'cheer'],
      [350,623,98,8,'horn'],[31,659,97,-2,'cheer'],[72,661,77,9,'flag']
    ],null,[
      [376,367,54,5,'flowers'],[346,392,56,4,'clap'],[65,415,57,2,'mill'],
      [26,437,69,1,'photo'],[373,474,73,3,'mill'],[349,502,60,9,'jump'],
      [20,527,68,7,'flowers'],[66,549,54,11,'clap'],[359,601,91,10,'guitar'],
      [26,618,91,6,'mill'],[68,639,65,0,'flowers'],[325,652,65,8,'clap']
    ]
  ];
  // Marathon pavements follow the actual kerbs, not the parade aisles.
  // x, y at the feet, height, role, optional flag width and first heat.
  // The numbered lanes and supply station are painted above this layer.
  const pavements=[
    [
      [226,94,22,'clap'],[213,110,27,'fan'],[193,130,32,'photo'],
      [50,352,50,'lantern'],[19,387,50,'fan'],
      [43,414,59,'drum'],[16,453,65,'clap']
    ],[
      [232,100,23,'jump'],[215,122,33,'lantern'],[197,134,30,'clap'],
      [380,161,37,'ribbon'],[381,202,38,'clap'],
      [50,358,57,'photo'],[23,390,54,'clap'],[46,412,58,'drum'],
      [17,457,66,'ribbon']
    ],[
      [208,133,22,'flag',13,2],[193,138,24,'clap'],[180,146,29,'flag',18,1],
      [165,154,34,'jump'],[149,161,39,'flag',23,2],[131,172,37,'photo'],
      [117,185,45,'clap'],[95,201,51,'flag',34,2],
      [378,156,34,'flag',26,2],[378,215,42,'photo'],
      [18,282,59,'drum'],[49,418,63,'horn']
    ],[
      [112,247,22,'clap'],[277,249,24,'jump'],[94,263,26,'scarf'],
      [299,268,28,'photo'],[72,277,32,'jump'],[321,290,34,'clap'],
      [48,300,39,'scarf'],[342,310,41,'scarf'],
      [19,321,42,'clap'],[372,338,46,'jump']
    ],[
      [214,243,22,'clap'],[196,250,28,'mill'],[178,265,29,'jump'],
      [153,279,39,'flowers'],[301,278,30,'clap'],[128,307,47,'photo'],
      [313,312,40,'photo'],[327,348,48,'jump'],[346,380,49,'mill']
    ]
  ];
  const hues=[
    ['#134d97','#e2475d','#743d9c','#15767a','#dd5529','#27609d'],
    ['#ee7089','#61c5c4','#f59c45','#9971d9','#d52c62','#4093ca'],
    ['#1d5f77','#bd3143','#93516e','#1b396d','#c48038','#087a7b'],
    ['#ac2d47','#193d64','#d89939','#237964','#6f4079','#cb542b'],
    ['#ec641b','#137fad','#f0831b','#298d86','#d84b26','#ea8528']
  ];
  const dress=(city,row,role)=>{
    const band=role==='horn'||(role==='drum'&&city===2);
    const color=band?'#d32443':hues[city][row%6];
    const trim=city===1?['#4e4797','#bd2857','#186999'][row%3]:
      city===2||city===3?['#eb4157','#ffce6d','#9fd6fc','#e6effc'][row%4]:city===4?'#193965':'#ffe5a1';
    const skirt=city===1||city===0&&role!=='drum'&&row%2===1;
    return {color,trim,band,skirt,role};
  };
  const cast=casts.map((rows,city)=>rows?.map(([x,y,h,row,role],i)=>({
    x,y,h,row,role,i,side:x<195?1:-1,
    suit:row<0?null:dress(city,row,role),
    phase:2*PI*((i*.618+city*.13)%1),
    pace:2.15+.48*cos(7.4*i)+.22*sin(3*i)
  })));
  function costume(c,city,row,suit,pulse){
    const {color,trim,skirt,band}=suit;
    // Hems move independently of the planted shoes and bent knees.
    c.save();c.rotate(pulse*.075);
    if(skirt){
      path(c,city===1?'M-21 -38Q-43 -12 -46 30Q0 50 46 30Q43 -12 21 -38Z':
        'M-25 -30L-32 36Q0 47 32 36L25 -30Z',city===1?trim:color);
      path(c,'M-17 -21L-24 34M0 -19L2 39M16 -18L24 34',null,'#381e5336',6);
      path(c,'M-30 30Q0 39 30 30',null,gold,3);
    }else{
      path(c,'M-26 -21L-31 17L-4 20L0 7L5 20L31 17L26 -21Z',color);
    }
    c.restore();
    path(c,'M-24 -64Q0 -70 24 -64L29 -11Q0 -3 -29 -11Z',color);
    path(c,'M-24 -56L-22 -15L17 -11L-12 -27Z','#3213344a',null);
    path(c,'M18 -59L23 -14L13 -10L9 -43Z','#ffffff29',null);
    path(c,'M-26 -11Q-6 -3 26 -11',null,'#00032647',4);
    if(city===0||city===1){
      path(c,'M-20 -64L12 -29M20 -64L-12 -29',null,ivory,8);
      path(c,'M-25 -28H25',null,city===0?'#221f4c':trim,15);
      path(c,'M-25 -28H25',null,gold,3);
      if(city===1){
        path(c,'M8 -37L29 -44L22 -28L12 -31L23 2L10 4L5 -22L-5 -2L-12 -6Z',gold,ink,2);
      }else{
        for(const x of [-19,19])oval(c,x,-43,4,4,ivory);
      }
    }else if(band){
      path(c,'M-18 -61L22 -12',null,ivory,10);
      path(c,'M-25 -23H25M-17 -46H19M-16 -36H19',null,gold,4);
    }else if(city===2||city===3){
      for(const y of [-32,-17,0])oval(c,3,y,3.3,3.3,gold);
      c.save();c.translate(-14,-48);c.rotate(.4+.32*pulse);
      path(c,'M-7 1L7 1L5 55L-1 50L-11 55Z',trim,ink,2);
      path(c,'M-9 38H5M-9 44H5',null,ivory,3);c.restore();
      path(c,'M-29 -63Q0 -52 28 -63L29 -47Q0 -35 -29 -48Z',trim,ink,2.5);
    }else{
      path(c,'M-16 -63L-10 -35M17 -63L11 -35',null,trim,9);
      path(c,'M-19 -41H19L23 -2H-23Z',trim,ink,2);
      path(c,'M-11 -23Q0 -20 11 -23L10 -12Q0 -5 -10 -12Z','#69a8bc',ivory,2);
      oval(c,0,-37,4,4,gold);
    }
  }
  // Hat origin is placed at the hairline on each portrait.
  function hat(c,city,row,suit,pulse){
    const {role,color,trim,band}=suit;
    if(band){
      path(c,'M-34 3L-38 -42Q0 -53 38 -42L35 3Z','#253051');
      path(c,'M-35 -7H34M-32 -35H32',null,gold,5);
      path(c,'M-31 2Q0 -3 31 2L47 9H-25Z',ink);
      path(c,'M-8 -26L0 -33L9 -26L0 -12Z',gold,null);
      c.rotate(.12*pulse);path(c,'M-9 -44Q-26 -87 -1 -86Q22 -84 4 -44Z','#ed3c55');
    }else if((city===2||city===3)&&(suit.race?row%4===0:row%3!==1)){
      path(c,'M-36 -1Q-34 -42 -1 -43Q33 -43 37 -1Z',color);
      oval(c,0,-43,11,11,trim);
      path(c,'M-39 -9Q0 -16 39 -9V4Q0 0 -39 4Z',trim,ink,2);
    }else if(suit.race&&city===2&&row%4===2){
      // Soft peaked cap. Other spectators leave their hair showing.
      path(c,'M-34 0Q-29 -28 -3 -27Q32 -26 36 2L48 10Q26 7 3 3Z',color);
      path(c,'M-22 -6Q4 -14 33 -3',null,trim,4);
    }else if(city===4&&row%3===0){
      path(c,'M-30 1L-40 -28L-12 -14L1 -37L14 -14L39 -28L31 2Z','#ff9029');
      path(c,'M-31 -6H32',null,gold,5);
    }else if(city===0&&(role==='drum'||row%3===0)){
      path(c,'M-33 1Q-5 -10 33 -2',null,ivory,12);oval(c,5,-4,6,6,'#ed2950');
      path(c,'M-31 -1L-52 -13L-45 6L-57 14L-32 8Z',ivory,ink,2);
    }else if(city===4||city===1||city===0&&role==='fan'){
      for(let i=0;i<5;i++)oval(c,-27+10*cos(i*1.257),-1+9*sin(i*1.257),6.7,6.3,city===4?'#ff9030':'#ff98b5');
      oval(c,-27,-1,6,6,gold);
    }
  }
  // Hands are targets for the elbow solver. A clap closes twice, a camera
  // rests against the chest between shots and the mallets alternate.
  function hands(role,d,p,w,reach,snap){
    switch(role){
      case 'drum':return [d*50,-53+30*d*sin(p*3)];
      case 'clap':return [d*(9+38*(1-Math.max(0,cos(p*4))**.55)),-42-6*w-16*reach];
      case 'photo':return [d*27+14,-35-snap*59];
      case 'horn':return [d>0?63:36,-68+d*4-6*w];
      case 'guitar':return d>0?[64,-42+8*w]:[-13,-15+16*sin(p*4)];
      case 'ribbon':return d>0?[60+18*w,-54-48*cos(p*1.6)]:[-51,-20-44*reach];
      case 'scarf':return [d*54,-131-10*w*d-12*reach];
      case 'jump':return [d*(55+15*cos(p+d)),-53-49*reach+9*sin(p+d)];
      case 'flowers':return [d*15+53,-19-12*reach-5*w];
      case 'lantern':return d>0?[74,-72-29*reach+7*w]:[-42,-18-21*reach];
      default:return d>0?[69+12*cos(p),-57-35*reach+20*w]:[-39,-14-46*reach];
    }
  }

  function prop(c,city,person,p,w,reach,snap,tools){
    const {role,i}=person;
    const [u,v]=hands(role,1,p,w,reach,snap);
    c.save();
    if(role==='scarf'){
      // Red and white Berlin supporters' scarf, stretched between hands.
      const [x,y]=hands(role,-1,p,w,reach,snap);
      c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
      const span=Math.hypot(u-x,v-y);
      line(c,-5,0,span+5,0,ink,26);line(c,-5,0,span+5,0,'#e1283e',22);
      line(c,-4,0,span+4,0,ivory,9);
      for(const x of [0,span]){
        line(c,x,1,x+8*w,28,'#d62741',15);line(c,x+6*w,22,x+8*w,29,ivory,14);
      }
    }else if(role==='drum'){
      const long=city===1;
      c.translate(0,-5);
      if(long){
        path(c,'M-51 -26Q0 2 51 -26V19Q0 -8 -51 19Z','#b23148');
        for(const d of [-1,1]){
          oval(c,49*d,-3,11,26,ink);oval(c,49*d,-3,8,22,ivory);
          line(c,d*42,14,d*11,-8,gold,4);line(c,d*41,-19,d*9,6,gold,4);
        }
      }else{
        path(c,'M-43 -16V18Q0 43 43 18V-16Z',city===2?'#152d6c':'#b51a32');
        path(c,'M-41 12L-23 -8L0 24L25 -8L41 13',null,gold,5);
        oval(c,0,-17,46,18,ink);oval(c,0,-17,42,14,ivory);
        oval(c,0,-17,22,7,city===2?'#e62b54':'#f6b24a');
      }
      for(const d of [-1,1]){
        const hit=d*sin(p*3),target=long?d*(87-27*hit):d*22;
        const end=long?-6:-52+36*hit;
        line(c,d*53,-48+30*hit,target,end,ink,8);
        line(c,d*53,-48+30*hit,target,end,gold,4);
        oval(c,target,end,6,6,long?ivory:'#c35724');
        if(hit>.87)for(let j=-1;j<=1;j++)line(c,target+j*8,end-9,target+j*15,end-24,gold,4);
      }
    }else if(role==='photo'){
      c.translate(u-27,v);
      path(c,'M-29 -17H-10L-4 -25H12L17 -17H29V18H-29Z','#394562');
      path(c,'M-27 -11H27',null,'#a2d4e9',6);
      oval(c,4,1,15,15,ivory);oval(c,4,1,11,11,ink);oval(c,7,-3,4,4,'#82edff');
      if(snap>.95&&snap<1)path(c,'M-16 -13L-28 -20L-20 -24L-21 -38L-12 -29L-4 -33L-9 -21Z',ivory,gold,2);
    }else if(role==='horn'){
      c.translate(17,-71);c.rotate(-.08-.16*w-.14*reach);
      path(c,'M0 0H61Q71 0 71 12Q71 22 59 22H32Q18 22 19 10H66',null,ink,11);
      path(c,'M0 0H61Q71 0 71 12Q71 22 59 22H32Q18 22 19 10H66',null,gold,6);
      path(c,'M52 1Q86 0 100 -24V36Q87 17 52 12Z',gold);
      oval(c,99,6,9,31,ink);oval(c,99,6,6,27,'#b04e2c');
      for(let j=0;j<3;j++)line(c,28+j*10,-7,28+j*10,9,ivory,4);
    }else if(role==='guitar'){
      c.translate(-14,-16);c.rotate(-.3+.09*w);
      path(c,'M5 -22Q33 -32 31 -2Q34 22 6 21C-47 55 -50 -54 5 -22Z','#d9742c');
      oval(c,4,0,13,13,gold);oval(c,4,0,10,10,ink);
      path(c,'M20 -6H90V6H20Z','#542b2b');
      line(c,-21,-1,90,-1,ivory,2);
      oval(c,93,0,10,8,gold);oval(c,-7,14*sin(4*p),9,9,'#ffca94');
    }else if(role==='ribbon'){
      c.translate(u,v);c.rotate(.58*w);line(c,0,2,5,-50,ink,6);
      // Sample older wrist positions along the trailing streamer.
      for(let j=0;j<2;j++){
        c.beginPath();c.moveTo(5,-50);
        for(let k=1;k<=15;k++)c.lineTo(5+k*4+sin(2*p-.4*k)*k*1.8,-50+k*6+sin(3*p-.37*k+j)*k*1.9);
        c.strokeStyle=j?'#ffdb5c':'#ef3567';c.lineWidth=7;c.stroke();
      }
    }else if(!['jump','clap'].includes(role)){
      c.translate(u,v);
      if(role==='flowers')c.translate(-16,0);
      c.rotate((role==='flag'?.48:.29)*sin(p-.32)+.08);
      c.scale(2.3,2.3);
      if(role==='mill')c.rotate(.42);
      if(role==='flowers'){c.rotate(.56);c.scale(.84,.84);}
      if(role==='lantern')c.rotate(.28);
      if(role==='fan')tools.fan();
      if(role==='flag'){
        if(person.width)tools.handFlag(c,person,p,tools.time,tools.heat);
        else tools.flag(p*2.6);
      }
      if(role==='mill')tools.pinwheel(p*.77);
      if(role==='lantern'){
        line(c,0,0,4,-25,ink,2.5);line(c,4,-25,15,-25,gold,2);
        tools.lantern(15,-25,.82,i);
      }
      if(role==='flowers')for(let n=-1;n<=1;n++){
        c.save();c.rotate(n*.46);tools.tulip(0,0,n===0?1.1:.94,i+n+1);c.restore();
      }
    }
    c.restore();
  }

  // Keep the cast stable throughout a race. Rotate portraits by event without
  // consuming any of the random stream used for supplies and runners.
  function raceCast(city,level){
    const offset=(((level-1)%10)*5+city*7)%12;
    return pavements[city].map(([x,y,h,role,width,flagHeat],i)=>{
      const row=(offset+i*7)%12;
      return {x,y,h,i,row,side:x<(city<3?300:195)?1:-1,role,width,flagHeat,
        suit:{...dress(city,row,role),race:true},phase:(row*2.4+i*1.65)%(2*PI),pace:2.3+.52*sin(row*1.83)};
    });
  }
  const groups=new WeakMap();
  function race(c,game,tools){
    const {cityIndex:city,level}=game.config;
    if(!pavements[city])return;
    if(!groups.has(game))groups.set(game,raceCast(city,level||1));
    const heat=game.inferno?2:game.fever?1:0;
    tools.time=game.sceneTime;tools.heat=heat;
    c.save();c.lineJoin='round';c.lineCap='round';
    paintGroup(c,city,game.sceneTime,heat,0,0,tools,false,groups.get(game),game.crowdCue);
    c.restore();
  }
  function paint(c,city,t,combo,cheer,ko,tools,photo){
    paintGroup(c,city,t,combo>=10?2:combo>=5?1:0,cheer,ko,tools,photo,cast[city]);
  }
  function paintGroup(c,city,t,heat,cheer,ko,tools,photo,rows,cue){
    const age=cue?t-cue.at:Infinity;
    const response=cue?(cue.hit?1:-1)*Math.max(0,.55-age):cheer;
    for(const person of rows){
      const {row,role,phase,pace,side,suit,i}=person;
      // The newspaper has a shorter viewport and room for four per side.
      const j=i-rows.length+8;
      if(photo&&j<0)continue;
      const facing=photo?(j%2===0?1:-1):side;
      const x=photo?195-facing*(78+(j>>1)*31):person.x;
      const y=photo?173+(j>>1)*24:person.y;
      const h=photo?58+(j>>1)*8:person.h;
      const p=t*pace+phase,w=sin(p*1.6);
      const musician=role==='horn'||role==='drum'||role==='guitar';
      // The closest spectators react first, then their neighbours follow.
      const travel=cue&&age<.55?Math.min(.16,Math.hypot(x-cue.x,y-cue.y)*.00036):.16*(1-y/700);
      const delay=travel+(cue?.022:.026)*(i%4);
      const reaction=response===0?0:sin(PI*clamp((.55-Math.abs(response)-delay)/.32));
      const wave=sin(PI*clamp((ko-delay*1.5)/.58));
      const recoil=response<0?reaction:0;
      const accent=Math.max(wave,response>0?reaction:0);
      const dancer=role==='jump'||role==='fan'||role==='ribbon';
      const reach=clamp(.12+.15*heat+.33*(1+sin(p))+.65*accent-.4*recoil);
      const snap=ease((sin(p*.78)-.07)*1.25);
      // A short crouch, ballistic hop, then absorb the landing. Most people
      // keep both feet down until their part of a cheer reaches them.
      const cycle=(t+phase)%(1.62+.35*sin(i*3.4));
      const hop=dancer||heat>0&&role==='clap'||heat===2&&role==='cheer';
      const air=clamp((cycle-.14)/.35);
      const impulse=hop?4*air*(1-air):0;
      const land=hop?(cycle<.14?sin(PI*cycle/.14):sin(PI*clamp((cycle-.49)/.13))):0;
      const jump=Math.max(impulse*(.08+.038*heat),wave*.16,accent*.078);
      const rock=(musician?.105:.055)*sin(p)+.043*w+.09*accent-.18*recoil;
      c.save();c.translate(x,y);c.scale(h*facing,h);
      oval(c,0,0,.245-jump*.38,.049,'#24142e55');
      c.translate(0,-jump);
      if(row<0){
        const pose=jump>.06?3:accent>.1||sin(p*1.1)>.66?2:sin(p*3)>-.19?1:0;
        c.rotate(rock);c.scale(1,1-.056*land);
        c.drawImage(london,pose*192+25,(-row-1)*192,142,192,-.365,-1,.73,1.03);
      }else{
        c.scale(1/216,1/216);c.translate(0,-69);
        // Follow the melody with short, alternating steps.
        const sway=.2+.21*heat;
        const bend=.16*(1-cos(2*p))+.54*land+.5*recoil;
        figure(c,row,city,p*1.6,dancer?sway+.35*impulse:musician?.34+.16*heat:.08,rock,bend,
          d=>hands(role,d,p,w,reach,snap),null,
          {suit,headTurn:.10*cos(p-.47)+.10*accent-.21*recoil,
           clothes:()=>costume(c,city,row,suit,w),
           headwear:()=>hat(c,city,row,suit,w),
           accessory:()=>prop(c,city,person,p,w,reach,snap,tools)});
      }
      c.restore();
    }
  }
  return {cast,paint,race,raceCast};
}
