/* Original city guardians. Feet pivot at (0,0), with separate tracks for
   the stride, shoulders, head, accessories and reactions. */
(function(root){
  'use strict';
  const ink='#27223b',gold='#ffbf46',ivory='#fff4cf',steel='#394769';
  const paths=new Map();
  function stride(city,t){return t*[4.5,6.7,6,5,4.8][city];}
  function guardian(c,city,t,angry=false,rank=1,fall=0,flinch=0,pins){
    if(city===3)return root.SnackBear(c,t,angry,rank,fall,flinch);
    // The joint's current matrix includes sway, elbow pitch and the fall.
    function anchor(key){
      if(!pins)return;
      const m=c.getTransform();
      pins[key]=[m.e*390/c.canvas.width,m.f*700/c.canvas.height];
    }
    const sumo=city===0,tiger=city===1,guard=city===2,mill=city===4;
    const hide=[['#ffd399','#ffbd83','#de895a'],['#fff8ef','#f3f5ff','#def4ff'],
      ['#eb3950','#284b99','#ac1536'],null,['#3998d1','#229b9d','#633aa1']][city][rank];
    const shade=['#d77759','#a4bbd6','#af2449',null,'#186080'][city];
    const skin=guard?'#bb6841':mill?'#ffcf85':hide;
    const cycle=stride(city,t),step=Math.sin(cycle)*(1-fall),bounce=Math.abs(step);
    const spring=Math.pow(bounce,tiger?2:1.35);
    const lift=spring*[12,28,7,14,19][city];
    const lean=step*[.15,.085,.03,.13,.12][city];
    const swipe=Math.max(0,Math.sin(cycle*2-.6))**3;
    const trim=['#069987','#315ec6','#c71e40'][rank];
    c.save();c.lineCap='round';c.lineJoin='round';
    function paint(path,fill,stroke,width){
      if(fill){c.fillStyle=fill;c.fill(path);}
      if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(path);}
    }
    function path(d,f,s=ink,w=3){
      if(!paths.has(d))paths.set(d,new Path2D(d));
      paint(paths.get(d),f,s,w);
    }
    function oval(x,y,a,b,f,s=ink,w=3){
      const p=new Path2D();p.ellipse(x,y,a,b,0,0,Math.PI*2);paint(p,f,s,w);
    }
    function band(x,y,w,h,r,f,s=ink,l=3){
      const p=new Path2D();p.roundRect(x,y,w,h,r);paint(p,f,s,l);
    }
    function both(fn){
      for(const dir of [-1,1]){c.save();c.scale(dir,1);fn(dir);c.restore();}
    }
    function stud(x,y,r=4){
      oval(x,y,r,r,gold,ink,1.6);oval(x-1,y-1,r*.46,r*.39,'#fff5af',null);
    }

    // The tail follows the pelvis with a delayed flick at the tip.
    if(tiger){
      c.save();c.translate(38,-60-lift);c.rotate(.36*Math.sin(cycle-1)+fall*.8);c.translate(-38,60);
      path('M38 -60 Q93 -45 92 -100 Q88 -134 103 -113 Q121 -37 44 -46Z',hide);
      path('M94 -96L105 -104M93 -76L102 -73M78 -56L83 -49',null,steel,6);c.restore();
    }
    if(guard){
      // A winding key rising from the back of the scarlet tunic.
      c.save();c.translate(46,-107);c.rotate(.53+step*.07);
      band(-5,-57,10,62,3,gold);band(-11,-18,22,12,3,'#db8039');
      both(()=>{oval(11,-61,13,14,gold);oval(12,-62,5,6,steel,ink,2);});
      stud(0,-49,6);c.restore();
    }
    if(mill&&rank>0){
      c.save();c.translate(0,-111-lift);c.rotate(.72+t*(rank===2?2.1:1.45));
      for(let i=0;i<4;i++){
        c.rotate(Math.PI/2);
        path('M-6 -52L-21 -103L6 -112L6 -52Z','#fff1bc');
        path('M-16 -94L5 -100M-13 -83L5 -87M-10 -72L5 -75M-7 -61L5 -63M-8 -107L1 -54',null,'#c66831',2);
        band(3,-113,7,111,3,'#cb6946',ink,2);
      }
      c.restore();
    }
    // Each leg has a hip, bent knee and independently pitched ankle.
    // Contact is flat. The returning shoe swings out, then shows its sole.
    function limb(x,y,u,v,w,color){
      for(const [width,paint] of [[w+5,ink],[w,color]]){
        c.lineWidth=width;c.strokeStyle=paint;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
      }
    }
    both(dir=>{
      const up=Math.max(0,step*dir),front=-Math.cos(cycle)*dir*(1-fall);
      const boot=guard||mill,cloth=boot?steel:hide;
      const hip=sumo?29:20;
      const knee=hip+5+up*(sumo?26:guard?3:13)+fall*17;
      const ky=-29-up*(sumo?37:guard?35:22)-lift*.55+fall*9;
      const ankle=hip+4+up*(sumo?31:guard?2:14)+fall*25;
      const ay=-8-up*[44,28,41,27,31][city]-spring*(tiger?11:mill?5:0)-fall*7;
      limb(hip+dir*step*7,-49-lift+fall*12,knee,ky,29,cloth);
      limb(knee,ky,ankle,ay,24,cloth);
      if(boot)limb(knee+6,ky,ankle+6,ay-3,4,guard?gold:'#8ac0df');
      c.translate(ankle,ay);
      c.rotate(up*(front*.35-(guard?.12:.48))+fall*.65);
      c.scale(1+front*.19,1+up*.32);
      if(mill){
        path('M-18 -13Q3 -7 29 -18Q38 -11 24 3Q5 12 -18 4Z',gold);
        path('M-14 -1Q10 5 28 -8',null,'#d46e28',3);
        path('M-4 -8L1 -3L8 -9',null,'#ed4645',3);
      }else{
        band(-19,-14,guard?45:40,21,9,guard?ink:hide);
        if(guard){
          path('M-14 2H21',null,'#a76d45',3);oval(14,-9,6,2,'#afb8d2',null);
        }else{
          path('M-13 -2Q0 4 15 0',null,shade,4);
          for(let i=0;i<3;i++)oval(12-i*8,2,2.7,3,tiger?ivory:skin,ink,1.4);
        }
      }
    });

    c.translate(step*(sumo?13:8),-4-lift+fall*25+flinch*6);
    c.rotate(lean-.18*flinch+.22*fall);
    if(pins)both(dir=>{
      c.save();c.translate(34,-54);anchor('belt'+dir);c.restore();
      c.translate(36,-101);anchor('shoulder'+dir);
    });
    // Arms swing out of phase with the feet.
    both(dir=>{
      const swing=-step*dir;
      const thrust=Math.max(0,swing),reach=tiger?swipe:thrust;
      c.save();c.translate(sumo?46:38,-91);
      // Sumo pushes open palms, tiger pounces, guard pumps fists.
      const arm=(tiger?-.76:-.52)-swing*(guard?.84:.67)-reach*.38-fall*1.28-flinch*.9;
      c.rotate(arm);
      limb(0,0,0,25,27,hide);
      c.translate(0,24);
      c.rotate((guard?-.25:-.45)-reach*(sumo?1.17:.78)+.25*dir*step);
      limb(0,0,0,22,25,hide);
      if(tiger)path('M-13 0L5 4L-13 9M-12 11L1 15L-12 19',steel,null);
      if(guard||mill){
        band(-15,10,30,11,4,guard?ink:'#f5f2d5');
        if(guard)path('M-12 14H12',null,gold,3);
      }
      c.translate(0,25);anchor('wrist'+dir);
      c.scale(1+.39*thrust+.18*reach,1+.39*thrust+.18*reach);
      if(sumo){
        c.rotate(2.35+swing*.55);
        path('M-13 9L-21 0Q-25 -13 -12 -6L-10 -17Q-8 -23 -1 -20Q5 -25 10 -20Q22 -19 18 -3L14 9Q1 20 -13 9Z',skin);
        path('M-9 -16L-9 -10M0 -19L0 -11M9 -18V-10M-12 -6Q-4 -5 -5 1',null,shade,2);
      }else{
        oval(0,3,tiger?19:15,tiger?18:14,guard?ivory:skin);
        if(tiger){
          oval(1,8,9,6,'#e79797',null);
          for(let j=-1;j<=1;j++)oval(10*j,-4-Math.cos(j)*3,3.3,3.9,'#edaaa0',null);
        }else oval(-9,0,6,7,guard?ivory:skin,ink,1.8);
      }
      c.restore();
    });
    if(sumo){
      path('M-42 -98Q-76 -43 -42 -23Q0 -5 42 -23Q76 -43 42 -98Q16 -121 -42 -98Z',hide);
      path('M-52 -52Q-45 -28 0 -31Q45 -28 52 -52Q50 -17 0 -20Q-50 -17 -52 -52Z',shade,null);
      path('M-57 -46Q0 -25 57 -46L50 -29L23 -20L15 -9H-15L-23 -20L-50 -29Z',trim);
      path('M-51 -39Q0 -22 51 -39',null,gold,3);
      for(let i=-2;i<=2;i++){
        c.save();c.translate(i*9,-32-Math.abs(i));c.rotate(-i*.16+step*.3);band(-2,-2,4,17,2,gold,ink,1.3);c.restore();
      }
      path('M-37 -78Q-25 -73 -8 -79M8 -79Q25 -73 37 -78M-3 -53Q0 -51 3 -53',null,shade,2.3);
      oval(-38,-62,5,8,'#ffdb99',null);
      if(rank===2){
        path('M-51 -49Q0 -30 51 -49',null,ivory,10);
        for(const x of [-35,-18,0,18,35]){
          c.save();c.translate(x,-42-x*x*.006);c.rotate(step*.22);
          path('M-6 0H6L3 9H8L-2 22L-1 13H-7Z','#fffef2',ink,1.5);c.restore();
        }
      }
    }else if(tiger){
      oval(0,-66,47,49,hide);
      oval(0,-60,32,35,'#fffaf0',null);
      both(()=>{path('M42 -76L22 -70L45 -65L30 -58L45 -54',steel,null);});
      if(rank===1){
        path('M-42 -88L-45 -43L-7 -31L0 -57L7 -31L45 -43L42 -88Z','#2a5db4');
        path('M-36 -90L0 -56L34 -89',null,ivory,5);
      }
      c.save();c.translate(23,-91);c.rotate(step*.23);c.translate(-23,91);
      path('M18 -101L81 -88L68 -78L73 -66L20 -80Z',trim);c.restore();
      path('M-41 -101Q0 -80 41 -101L38 -80Q4 -59 -38 -80Z',trim);
      path('M-36 -90Q0 -72 36 -90',null,ivory,3);
      oval(0,-78,11,11,'#f14650',ink,2);
      path('M-10 -78Q-5 -68 0 -78Q5 -88 10 -78A10 10 0 0 1 -10 -78','#2862b3',null);
    }else{
      band(-39,-111,78,88,17,hide);
      band(-38,-46,76,13,3,ink);
      band(-11,-48,22,17,4,gold);band(-5,-44,10,9,2,steel,null);
      if(guard){
        both(()=>{band(24,-105,28,12,4,gold);for(let i=0;i<4;i++)band(30+5*i,-97,3,9,1,'#d77a33',null);});
        for(const y of [-86,-70,-55]){
          both(()=>stud(13,y));
        }
        path('M-34 -99L23 -47L33 -47L-21 -104Z',ivory,ink,2);
        path('M-29 -96L27 -47',null,'#e2b671',1.5);
      }else{
        both(()=>{band(13,-98,11,51,4,'#ffba39');stud(18,-71);});
        band(-32,-70,64,32,8,'#3269a2');
        path('M-16 -63H16V-51Q0 -41 -16 -51Z','#5792bd',ink,2);
        path('M-9 -60L0 -55L9 -60',null,ivory,2);
      }
    }
    c.translate(0,-133+(guard?11:0)+Math.sin(cycle*2)*1.6);
    c.rotate(-lean*.72+Math.sin(cycle*2-.5)*.06+flinch*.18);
    if(pins)both(dir=>{c.translate(39,-7);anchor('head'+dir);});
    if(tiger){
      both(()=>{
        oval(32,-24,17,18,hide);oval(33,-24,10,11,'#ea968e',ink,2);
      });
      path('M-41 -16Q0 -52 41 -16L44 6L51 14L43 16L49 25L33 25Q0 55 -33 25L-49 25L-43 16L-51 14L-44 6Z',hide);
      both(()=>{
        path('M45 -6L27 -2L44 4M46 11L34 15L45 19M26 -21L21 -10L34 -18',steel,null);
        oval(26,14,10,5,'#ffa597',null);
      });
      path('M-11 -24L0 -8L11 -24',steel,null);
      if(rank===1){
        // Traditional wide-brimmed black gat with a translucent blue rim.
        path('M-21 -29L-16 -62Q0 -68 16 -62L21 -29Z','#26233c');
        path('M-16 -57L-11 -58L-13 -35H-18Z','#4b567b',null);
        oval(0,-28,56,8,'#282744');
        path('M-47 -28Q0 -22 47 -28',null,'#8295b9',2);
        for(const s of [-1,1])for(let i=0;i<5;i++)stud(s*(40+2*i),-24+6*i,2.6);
      }
      oval(0,18,24,17,'#fffaf0',null);
      path('M-10 9Q0 3 10 9Q10 16 0 17Q-10 16 -10 9Z',ink,null);
      oval(-3,10,3,1.6,'#908294',null);
      if(angry){
        oval(0,25,13,9,'#532037',ink,2);
        oval(0,29,7,3,'#f86a72',null);
        both(()=>path('M5 18H11L7 25Z',ivory,null));
      }else path('M-11 22Q-5 26 0 19Q5 26 11 22',null,ink,2.6);
    }else{
      both(()=>oval(38,4,9,11,skin));
      if(sumo){
        oval(0,-9,43,40,ink);
        band(-9,-57,18,21,6,'#372b41');oval(0,-56,20,11,'#382e48');
        path('M-9 -58L-6 -53M3 -60L4 -55',null,'#705878',2);
        band(-12,-51,24,6,2,gold,ink,1);
      }
      band(-40,-31,80,70,29,skin);
      path('M-36 18Q0 44 36 18Q30 37 0 37Q-30 37 -36 18Z',guard?'#8b3e38':'#e78b5e',null);
      if(sumo){
        path('M-39 1L-42 -25L-26 -40L0 -43L26 -40L42 -25L39 1L31 -15L0 -23L-31 -15Z',ink,null);
        path('M-11 27Q0 21 11 27',null,ink,3);
      }
      if(guard){
        if(rank===1){
          path('M-41 -18Q-40 -68 0 -67Q40 -68 41 -18Z',gold);
          path('M-9 -65Q-12 -91 21 -83Q41 -79 30 -52Q21 -68 9 -56Z','#d51e41');
          band(-44,-30,88,14,6,ink);stud(0,-25,8);
        }else{
        band(-44,-78,88,66,25,'#28263e');
        both(()=>{oval(40,-36,7,18,'#28263e',null);});
        path('M-37 -36Q-38 -78 0 -71L-12 -64L-8 -59L-24 -54L-21 -49Z','#494660',null);
        path('M-38 -16Q0 -10 38 -16',null,gold,3.6);
        path('M-12 -41L-6 -35L0 -46L6 -35L12 -41L9 -28H-9Z',gold,ink,2);
        stud(0,-23,4);
        if(rank===2)path('M30 -60Q60 -85 45 -37L35 -28Z',ivory);
        }
        path('M-37 0Q0 59 37 0',null,gold,2.7);
        path('M0 16Q-8 12 -17 21L-24 16Q-22 31 0 23Q22 31 24 16L17 21Q8 12 0 16Z',ink,null);
      }
      if(mill){
        both(()=>{oval(31,-13,11,14,'#b6542d');oval(38,-4,7,11,'#e67935');});
        path('M-43 -21Q-48 -58 -8 -58Q47 -58 43 -21Z','#214b6d');
        band(-45,-31,90,13,5,'#4ca7bd');stud(0,-24,6);
        path('M-14 21Q0 34 14 21',null,ink,3);
      }
      both(()=>oval(27,13,9,5,guard?'#de684f':'#fa8360',null));
      oval(0,11,6,4,guard?'#ec8953':'#e77c55',null);
    }
    if(rank===2&&(tiger||mill)){
      c.save();c.translate(0,mill?-51:-29);c.rotate(.09*step);
      path('M-28 -29L-13 -16L0 -36L13 -16L28 -29L22 2H-22Z',gold);
      band(-24,-6,48,10,4,'#ff972b');oval(0,-10,5,7,'#da1751');c.restore();
    }
    both(()=>{
      if(fall>.18)path('M10 -3L22 7M10 7L22 -3',null,ink,3.5);
      else if((t+city*.47)%3.25<.11)path('M10 3Q16 6 22 3',null,ink,3);
      else if(flinch>.4)path('M23 -3L10 2L23 6',null,ink,3.5);
      else if(sumo&&!angry)path('M9 4Q16 -1 24 3',null,ink,3.5);
      else{
        oval(16,2,5.5,7.5,ink,null);oval(14,0,1.9,2.4,'#fff',null);
      }
      path(angry?'M7 -3L27 -13':'M8 -7L25 -12',null,ink,4.6);
    });
    c.restore();
  }
  guardian.stride=stride;
  root.SnackBossArt=guardian;
})(globalThis);
