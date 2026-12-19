/* Original city guardians. Feet pivot at (0,0), with separate tracks for
   the stride, shoulders, head, accessories and reactions. */
(function(root){
  'use strict';
  const ink='#27223b',gold='#ffbf46',ivory='#fff4cf',steel='#394769';
  const paths=new Map();
  function stride(city,t){return t*[4.5,6.7,6,5,4.8][city];}
  function guardian(c,city,t,angry=false){
    const sumo=city===0,tiger=city===1,guard=city===2,bear=city===3,mill=city===4;
    const hide=['#ffbd83','#f3f5ff','#eb3950','#97512f','#229b9d'][city];
    const shade=['#d77759','#a4bbd6','#af2449','#663038','#186080'][city];
    const skin=guard?'#bb6841':mill?'#ffcf85':hide;
    const fur=tiger||bear;
    const cycle=stride(city,t),step=Math.sin(cycle),bounce=Math.abs(step);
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

    if(tiger){
      path('M38 -60 Q93 -45 92 -100 Q88 -134 103 -113 Q121 -37 44 -46Z',hide);
      path('M94 -96L105 -104M93 -76L102 -73M78 -56L83 -49',null,steel,6);
    }
    if(guard){
      // A winding key rising from the back of the scarlet tunic.
      c.save();c.translate(46,-107);c.rotate(.53+step*.07);
      band(-5,-57,10,62,3,gold);band(-11,-18,22,12,3,'#db8039');
      both(()=>{oval(11,-61,13,14,gold);oval(12,-62,5,6,steel,ink,2);});
      stud(0,-49,6);c.restore();
    }
    if(mill){
      c.save();c.translate(0,-111);c.rotate(.72+t*1.45);
      for(let i=0;i<4;i++){
        c.rotate(Math.PI/2);
        path('M-6 -52L-21 -103L6 -112L6 -52Z','#fff1bc');
        path('M-16 -94L5 -100M-13 -83L5 -87M-10 -72L5 -75M-7 -61L5 -63M-8 -107L1 -54',null,'#c66831',2);
        band(3,-113,7,111,3,'#cb6946',ink,2);
      }
      c.restore();
    }
    // Feet lift on alternating half cycles. The planted foot stays on the road.
    both(dir=>{
      const up=Math.max(0,step*dir);
      const plant=Math.cos(cycle)*dir;
      // Rotate around the hip, then bring the raised knee towards the viewer.
      c.translate(sumo?34+up*21:23+up*10,-9-up*(sumo?34:guard?27:21)+plant*4);
      c.rotate(-up*(guard?.54:sumo?.46:.34));
      c.scale(1+plant*.13,1+plant*.12);
      const boot=guard||mill;
      band(-16,-42,32,43,12,boot?steel:hide);
      if(boot)band(-15,-32,5,26,2,guard?gold:'#8ac0df',null);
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
          for(let i=0;i<3;i++)oval(12-i*8,2,2.7,3,fur?ivory:skin,ink,1.4);
        }
      }
    });

    c.translate(step*(sumo?10:6),-4-bounce*(tiger?15:guard?8:10));
    c.rotate((sumo?.09:.055)*step);
    // Arms swing out of phase with the feet.
    both(dir=>{
      const swing=-step*dir;
      c.save();c.translate(sumo?46:38,-91);
      c.rotate((fur?-.7:-.42)+(sumo?.82:.95)*swing);
      band(-16,-10,34,61,16,hide);
      path('M13 3V25',null,shade,6);
      if(tiger)path('M-15 6L4 10L-16 15M-14 20L0 24L-15 30',steel,null);
      if(guard||mill){
        band(-18,20,38,13,4,guard?ink:'#f5f2d5');
        if(guard){path('M-15 23H15',null,gold,3);stud(11,27,3);}
      }
      c.translate(2,38+swing*4);
      c.scale(1+.25*swing,1+.25*swing);
      if(sumo){
        c.rotate(2.35+swing*.55);
        path('M-13 9L-21 0Q-25 -13 -12 -6L-10 -17Q-8 -23 -1 -20Q5 -25 10 -20Q22 -19 18 -3L14 9Q1 20 -13 9Z',skin);
        path('M-9 -16L-9 -10M0 -19L0 -11M9 -18V-10M-12 -6Q-4 -5 -5 1',null,shade,2);
      }else{
        oval(0,3,fur?19:15,fur?18:14,guard?ivory:skin);
        if(fur){
          oval(1,8,9,6,tiger?'#e79797':shade,null);
          for(let j=-1;j<=1;j++)oval(10*j,-4-Math.cos(j)*3,3.3,3.9,tiger?'#edaaa0':'#54283b',null);
        }else oval(-9,0,6,7,guard?ivory:skin,ink,1.8);
      }
      c.restore();
    });
    if(sumo){
      path('M-42 -98Q-76 -43 -42 -23Q0 -5 42 -23Q76 -43 42 -98Q16 -121 -42 -98Z',hide);
      path('M-52 -52Q-45 -28 0 -31Q45 -28 52 -52Q50 -17 0 -20Q-50 -17 -52 -52Z',shade,null);
      path('M-57 -46Q0 -25 57 -46L50 -29L23 -20L15 -9H-15L-23 -20L-50 -29Z','#45295f');
      path('M-51 -39Q0 -22 51 -39',null,gold,3);
      for(let i=-2;i<=2;i++){
        c.save();c.translate(i*9,-32-Math.abs(i));c.rotate(-i*.16);band(-2,-2,4,17,2,gold,ink,1.3);c.restore();
      }
      path('M-37 -78Q-25 -73 -8 -79M8 -79Q25 -73 37 -78M-3 -53Q0 -51 3 -53',null,shade,2.3);
      oval(-38,-62,5,8,'#ffdb99',null);
    }else if(fur){
      oval(0,-66,47,49,hide);
      oval(0,-60,32,35,bear?'#e8a25c':'#fffaf0',null);
      both(()=>{if(tiger)path('M42 -76L22 -70L45 -65L30 -58L45 -54',steel,null);});
      path('M18 -101L81 -88L68 -78L73 -66L20 -80Z',tiger?'#285099':'#db2444');
      path('M-41 -101Q0 -80 41 -101L38 -80Q4 -59 -38 -80Z',tiger?'#386fb6':'#f23449');
      path('M-36 -90Q0 -72 36 -90',null,ivory,3);
      if(tiger){
        oval(0,-78,11,11,'#f14650',ink,2);
        path('M-10 -78Q-5 -68 0 -78Q5 -88 10 -78A10 10 0 0 1 -10 -78','#2862b3',null);
      }else{
        oval(0,-77,13,13,gold,ink,2);
        path('M-8 -82L-4 -78L0 -84L4 -78L8 -82L6 -73H-6Z','#9d3d31',null);
      }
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
    c.rotate(-step*.04);
    if(fur){
      both(()=>{
        oval(32,-24,17,18,hide);oval(33,-24,10,11,bear?'#643037':'#ea968e',ink,2);
      });
      if(tiger)path('M-41 -16Q0 -52 41 -16L44 6L51 14L43 16L49 25L33 25Q0 55 -33 25L-49 25L-43 16L-51 14L-44 6Z',hide);
      else oval(0,0,45,41,hide);
      both(()=>{
        if(tiger)path('M45 -6L27 -2L44 4M46 11L34 15L45 19M26 -21L21 -10L34 -18',steel,null);
        oval(26,14,10,5,bear?'#ce6950':'#ffa597',null);
      });
      if(tiger){
        path('M-11 -24L0 -8L11 -24',steel,null);
        // Traditional wide-brimmed black gat with a translucent blue rim.
        path('M-21 -29L-16 -62Q0 -68 16 -62L21 -29Z','#26233c');
        path('M-16 -57L-11 -58L-13 -35H-18Z','#4b567b',null);
        oval(0,-28,56,8,'#282744');
        path('M-47 -28Q0 -22 47 -28',null,'#8295b9',2);
        for(const s of [-1,1])for(let i=0;i<5;i++)stud(s*(40+2*i),-24+6*i,2.6);
      }
      oval(0,18,24,17,bear?'#ffd193':'#fffaf0',null);
      path('M-10 9Q0 3 10 9Q10 16 0 17Q-10 16 -10 9Z',ink,null);
      oval(-3,10,3,1.6,'#908294',null);
      if(angry||bear&&step>.67){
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
        band(-44,-78,88,66,25,'#28263e');
        both(()=>{oval(40,-36,7,18,'#28263e',null);});
        path('M-37 -36Q-38 -78 0 -71L-12 -64L-8 -59L-24 -54L-21 -49Z','#494660',null);
        path('M-38 -16Q0 -10 38 -16',null,gold,3.6);
        path('M-12 -41L-6 -35L0 -46L6 -35L12 -41L9 -28H-9Z',gold,ink,2);
        stud(0,-23,4);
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
    both(()=>{
      if(sumo&&!angry)path('M9 4Q16 -1 24 3',null,ink,3.5);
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
