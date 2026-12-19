/* The live city illustrations use the race's 390-unit lens. All stage motion
   is derived from the bonus clock, so it stops during a pause. */
(function(root){
  'use strict';
  const ink='#282039',white='#fff8e3',gold='#ffca47',red='#ea3546',navy='#244181';
  const outlines=new Map();
  const outfits=[
    ['#2b68b1','#da3945','#167e91','#f28537'],
    ['#ee6377','#2cb99c','#305cbf','#ffb02b'],
    [red,navy,red,'#217e8b'],
    ['#e2f349','#3264ad','#e2f349','#c8eb55'],
    ['#e25163','#138bac','#ff7b2c','#ee5897']
  ];
  function draw(c,city,t,cheer,combo,photo=false,knockout=0){
    const tokyo=city===0,seoul=city===1,london=city===2,berlin=city===3,ams=city===4;
    const beat=t*(combo>=10?7:combo>=5?5.7:4.1);
    const wave=Math.sin(beat);
    const at=(x,y,scale,fn,angle=0)=>{
      c.save();c.translate(x,y);c.scale(scale,scale);if(angle)c.rotate(angle);fn();c.restore();
    };
    function paint(p,fill,line,width){
      if(fill){c.fillStyle=fill;if(p)c.fill(p);else c.fill();}
      if(line){c.lineWidth=width;c.strokeStyle=line;if(p)c.stroke(p);else c.stroke();}
    }
    function path(d,f,s=ink,w=1.8){
      if(!outlines.has(d))outlines.set(d,new Path2D(d));
      paint(outlines.get(d),f,s,w);
    }
    function dot(x,y,a,b,f,s=ink,w=1.7){
      c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);paint(null,f,s,w);
    }
    function rect(x,y,w,h,r,f,s=ink,l=1.7){
      c.beginPath();c.roundRect(x,y,w,h,r);paint(null,f,s,l);
    }
    function line(x,y,u,v,color=ink,width=2){
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    function label(word,x,y,size,fill){
      c.font='1000 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=fill;c.fillText(word,x,y);
    }
    function light(x,y,r,color){
      const shine=c.createRadialGradient(x,y,0,x,y,r);
      shine.addColorStop(0,'#ffffff');shine.addColorStop(.16,color+'ee');shine.addColorStop(1,color+'00');
      dot(x,y,r,r,shine,null);
    }
    function lantern(x,y,s,i){
      at(x,y,s,()=>{
        line(0,0,0,7);
        rect(-6,5,12,31,3,ink);
        if(seoul){
          path('M-8 7H8L13 19L8 34H-8L-13 19Z',i%2?'#55d5ba':'#ff7997');
          path('M-11 19H11M-5 8L-7 19L-5 33M5 8L7 19L5 33',null,gold,1.3);
          dot(0,20,4,5,white,null);
          line(0,36,0,44,red,3);
        }else{
          rect(-12,7,24,26,9,i%2?'#e13b2b':'#ffcf76');
          for(let j=0;j<4;j++)line(-10,12+j*5,10,12+j*5,'#6f2b3066',1);
          rect(-6,8,5,23,3,'#ffffd454',null);
          dot(0,20,6,6,i%2?white:red,null);
        }
        c.globalAlpha=.46;light(0,21,24,'#ffa026');
      },.17*Math.sin(t*2.8+i));
    }
    function flag(){
      line(0,3,0,-30,ink,3);
      path('M0 -29H29V-10H0Z',navy);
      path('M1 -28L28 -11M1 -11L28 -28',null,white,4);
      path('M1 -28L28 -11M1 -11L28 -28',null,red,1.6);
      path('M0 -19.5H29M14.5 -29V-10',null,white,6.5);
      path('M0 -19.5H29M14.5 -29V-10',null,red,3.5);
    }
    function tulip(x,y,k,i){
      at(x,y,k,()=>{
        line(0,0,0,-15,'#166358',3);
        path('M0 0Q-12 -5 -11 -13Q-2 -11 0 -3Q3 -14 12 -10Q6 0 0 0','#56c865','#166358',1.2);
        path('M0 -14Q-10 -14 -8 -29L-3 -24L0 -30L4 -24L8 -29Q10 -14 0 -14Z',
          ['#ff5874','#ffbd2d','#f8233b','#ffedf3'][i%4],ink,1.3);
        path('M-5 -22L-4 -19',null,'#ffefd9',2);
      },.22*Math.sin(i+2*t));
    }
    function pinwheel(){
      line(0,1,0,-26,ink,3);
      at(0,-26,1,()=>{
        for(let i=0;i<4;i++){
          c.rotate(Math.PI/2);
          path('M0 0L-5 -15L6 -19L1 -3Z',[red,'#70fff7',gold,white][i],ink,1.5);
        }
        dot(0,0,3,3,gold);
      },t*3.8);
    }
    function fan(){
      line(0,0,0,-24,'#85332a',3);
      path('M0 -5L-17 -23Q0 -38 17 -23Z',white);
      path('M-15 -22Q0 -35 15 -22',null,red,5);
      path('M0 -6L-8 -22M0 -6V-24M0 -6L8 -22',null,'#e29b50',1.4);
      dot(0,-20,4,4,red,null);
    }
    function drum(i){
      rect(-15,-20,30,20,6,'#d53232');
      path('M-12 -14L-7 -2L0 -14L7 -2L12 -14',null,gold,2);
      dot(0,-17,16,6,white);
      const strike=Math.abs(Math.cos(beat*2+i));
      if(strike>.83)dot(0,-17,11*strike,3,'#ffdc56',null);
    }
    function person(x,y,k,i,facing=1){
      const skin=['#ffc599','#ffddaa','#b8734b','#efad75','#ca8056'][i%5];
      const coat=outfits[city][i%4],hair=[ink,'#753c31','#28203c','#593a2e'][i%4];
      const police=berlin,guard=london&&i%2===0,drummer=(seoul&&i%2===0)||(tokyo&&i%4===2)||guard;
      // Stagger reactions along each pavement, with a separate drum cadence.
      const rhythm=t*(3.5+.26*(i%4))+i*1.7+facing*.63;
      const pulse=Math.sin(rhythm);
      const wave=Math.max(0,Math.sin(Math.PI*Math.min(1,(knockout-(i%5)*.075)*1.52)));
      const leap=police||guard?0:Math.max(0,pulse)**2*(drummer?2:6)+cheer*5+wave*14;
      at(x,y,k,()=>{
        c.scale(facing,1);
        dot(0,1,21-leap*.26,5,'#281b4255',null);
        c.translate(0,-leap);
        for(const s of [-1,1]){
          c.save();c.translate(6*s,-12);
          c.rotate(-s*leap*.025);
          c.translate(-6*s,12);
          rect(6*s-4,-14,8,13,3,navy);
          rect(6*s-5,-5,12,6,3,guard||police?ink:white);
          c.restore();
        }
        c.translate(0,-12);
        c.rotate((police?.1:.16)*pulse+wave*.14);
        c.translate(0,12+Math.min(0,pulse)*1.8);
        path('M-13 -11L-11 -28Q0 -39 11 -28L14 -11Z',coat);
        path('M-7 -31L2 -21L7 -31M-10 -17H11',null,police?'#f5ffee':white,3);
        if(!police)rect(-4,-19,7,5,1,gold,ink,1);
        else path('M-8 -29L-6 -15M7 -29L6 -15',null,'#2574ba',3);
        if(drummer)at(0,1,.92,()=>drum(i));
        for(const s of [-1,1]){
          const beatArm=Math.cos(beat*2+i)*s;
          const a=police?(s<0?.3-.45*wave:.61*pulse-.72-wave*.46):
            drummer?.18+.36*beatArm:-.62-.67*pulse*s-cheer*.38-wave*.55;
          at(10*s,-26,1,()=>{
            c.scale(s,1);c.rotate(a);
            const cloth=guard?red:police?navy:coat;
            rect(-2,-5,13,10,4,cloth);
            c.translate(8,0);
            c.rotate(drummer?1.13:police?-.26:-.51+.4*Math.sin(rhythm*2+s));
            rect(-2,-4,12,8,4,cloth);
            c.translate(-6,0);
            dot(15,0,4.6,4.6,guard?white:skin);
            if(drummer){
              c.save();c.translate(15,0);
              c.rotate(1.65+.56*beatArm);
              line(0,0,14,0,'#714334',3);
              dot(14,0,2.6,2.6,gold,ink,1);c.restore();
            }
            if(police&&s>0){
              line(17,0,35,0,ink,7);line(21,0,34,0,'#ff4936',5);line(24,-1,33,-1,'#fff8aa',1.7);
            }else if(!drummer&&!police&&s>0){
              at(15,0,.87,()=>{
                if(tokyo)fan();
                if(london)flag();
                if(ams)i%2?pinwheel():tulip(0,0,1.1,i);
                if(seoul){
                  path('M0 0Q24 -5 10 -25Q9 -31 20 -32',null,gold,5);
                  path('M3 0Q28 -3 14 -25Q12 -28 21 -28',null,red,3);
                }
              },.52+.38*Math.sin(rhythm*2));
            }
          });
        }
        c.save();c.translate(0,-32);c.rotate(-pulse*.11+.1*wave);
        c.translate(0,32+Math.sin(rhythm*2)*1.6);
        if(!police&&!guard&&i%3===1)dot(-12,-59,7,8,hair);
        dot(0,-45,17,16,hair);
        dot(1,-42,15,13,skin);
        path('M-15 -46Q-16 -62 3 -59Q16 -57 16 -46L6 -51L4 -47L-2 -51L-8 -46L-9 -49Z',hair,null);
        if(police){
          path('M-17 -54L-19 -60Q0 -70 19 -60L16 -54Z',navy);
          rect(-17,-56,35,6,2,'#519de7');
          path('M-14 -51Q1 -44 19 -51Z',ink);
          dot(2,-57,4,4,gold);
        }else if(guard){
          rect(-16,-75,34,28,11,ink);
          path('M-11 -63Q-11 -72 -3 -71',null,'#5b5672',4);
          rect(-2,-55,7,6,2,gold);
        }else if(tokyo||seoul){
          path('M-16 -53Q0 -57 16 -53',null,white,5);
          dot(3,-54,3,3,tokyo?red:navy,null);
        }else if(ams)path('M-16 -49L-20 -60L-8 -57Q0 -70 12 -57L18 -61L16 -49Q0 -55 -16 -49Z',white);
        for(const s of [-1,1]){
          const u=2+s*6.7;
          if(!police&&(i%3===1||cheer>.24))path(s===1?'M6 -41Q9 -46 12 -41':'M-8 -41Q-5 -46 -2 -41',null,ink,1.9);
          else dot(u,-42,1.9,2.9,ink,null);
          dot(u+s*2,-37,3,1.7,'#ee6b6799',null);
        }
        if(police||wave>.35||pulse>.73)dot(2,-36,2.6,3.3,ink,null);
        else path('M-2 -37H6Q2 -29 -2 -37Z','#e54a58',ink,1.2);
        c.restore();
      });
    }
    function policeCar(x,y,k){
      at(x,y,k,()=>{
        dot(0,0,57,10,'#281f4166',null);
        for(const s of [-1,1])rect(37*s-8,-26,16,29,6,ink);
        rect(-54,-48,108,13,6,navy);
        path('M-47 -10L-45 -37L-32 -65Q0 -73 32 -65L45 -37L47 -10Z','#f9fdff');
        path('M-36 -40L-27 -61Q0 -65 27 -61L36 -40Z','#45628b');
        path('M-21 -42L-8 -60M-7 -42L4 -58',null,'#a6e8ff',4);
        rect(-47,-39,94,34,9,'#2867b7');
        rect(-48,-23,96,12,4,white);
        rect(-19,-20,38,9,3,'#252f42');rect(-21,-75,42,8,3,ink);
        for(const s of [-1,1]){
          rect(34*s-10,-32,20,11,4,'#fffbd6');
          rect(s*14-7,-78,14,9,2,'#50ceff');
          light(s*14,-74,15+s*9*Math.sin(t*6),'#198eff');
        }
        label('POLIZEI',0,-29,9,white);
      });
    }
    function barrier(x,y,k){
      at(x,y,k,()=>{
        for(const s of [-1,1]){
          rect(24*s-3,-32,6,32,2,'#b0b5c0');
          rect(24*s-8,-4,16,6,2,ink);
          dot(24*s,-32,5,5,gold);
          light(24*s,-32,8+wave*3,'#ffa617');
        }
        rect(-35,-26,70,14,2,white);
        for(let j=-3;j<3;j++)line(j*11+4,-15,j*11+10,-23,red,4);
      });
    }
    function cone(x,y,k){
      at(x,y,k,()=>{
        rect(-13,-4,26,7,3,'#f37926');
        path('M-9 -3L-3 -29H3L9 -3Z','#ff6c21');
        path('M-6 -12H6',null,white,5);
      });
    }
    function garland(){
      const length=photo?390:182,top=photo?-4:65,sag=photo?30:21;
      c.beginPath();c.moveTo(0,top);c.quadraticCurveTo(length/2,top+sag*2,length,top);
      c.strokeStyle=ink;c.lineWidth=2;c.stroke();
      const count=photo?11:7;
      for(let i=0;i<count;i++){
        const f=(i+.5)/count,x=f*length,y=top+4*sag*f*(1-f);
        if(tokyo||seoul)lantern(x,y,photo?.81:.67,i);
        else if(!berlin){
          at(x,y,.87,()=>{
            path('M-11 0H11L0 22Z',london?[red,white,navy][i%3]:['#ff7134',white,red,navy][i%4],ink,1.2);
          },Math.sin(i+t*2)*.19);
        }
      }
    }
    c.save();c.lineJoin='round';c.lineCap='round';
    if(photo){
      if(!berlin)garland();
      for(const side of [-1,1]){
        const right=side>0,base=right?390:0;
        if(berlin){
          if(!right)policeCar(58,208,1.04);
          else{person(334,186,1.04,3,-1);person(373,211,1.16,0,-1);barrier(346,238,1.24);}
        }else{
          for(let j=0;j<4;j++)person(base-side*(112-j*32),171+15*j,.76+.1*j,j+(right?4:0),-side);
        }
        person(base-side*(berlin?60:78),251,1.35,right?3:0,-side);
        if(ams)for(let j=0;j<7;j++)tulip(base-side*16*j,260-j%2*8,1.2,j);
      }
      if(berlin){cone(16,245,1.3);cone(105,234,1.08);}
    }else if(berlin){
      policeCar(341,483,.91);
      person(352,385,.86,2,-1);barrier(352,412,.9);
      person(315,530,1.07,1,-1);person(369,553,1.25,0,-1);
      barrier(342,579,1.08);cone(295,583,1.06);cone(363,636,1.35);
      person(32,507,1,3);person(72,541,.92,2);
      barrier(46,570,1.13);cone(95,584,1.06);
      person(38,650,1.3,0);cone(86,676,1.38);
    }else{
      garland();
      // Leave both the volunteer's grip and the tray clear on every street.
      for(const side of [-1,1]){
        const right=side>0;
        const base=right?390:0;
        // Tall street furniture sits behind the supporters.
        const high=right?282:307;
        if(tokyo||seoul){
          const pole=base-side*10;
          line(pole,high+120,pole,high,ink,5);
          line(pole,high,pole-side*34,high,ink,5);
          lantern(pole-side*20,high,1.1,right?1:0);
        }else if(london){
          at(base-side*12,high+28,1.23,()=>{
            c.scale(-side,1);line(0,0,0,53,ink,3);flag();
          },side*.11*wave);
        }
        for(let i=0;i<8;i++){
          const y=(right?365:ams?405:385)+39*i;
          const k=.65+i*.083;
          const offset=(i%2?13:46)+(right?0:Math.max(0,4-i)*5);
          person(base-side*offset,y,k,i+(right?0:3),-side);
        }
        if(ams){
          rect(base-(right?77:0),635,77,26,5,'#b8663e');
          for(let i=0;i<9;i++)tulip(base-side*9*i,641-(i%2)*10,1.28,i);
        }
      }
    }
    if(knockout>0&&!photo){
      // Confetti cannons on the sidewalks leave the central bib readable.
      for(let i=0;i<root.SnackHeat.particles(64);i++){
        const p=knockout,side=i%2?-1:1;
        const x=195+side*(190-p*(55+i*17%117));
        const y=576-(220+i*37%365)*p*2+570*p*p;
        at(x,y,1,()=>rect(-2,-5,4,10,1,[gold,red,white,'#4addeb'][i%4],null),i+p*14);
      }
    }
    if(!berlin){
      const h=photo?252:700;
      for(let i=0;i<root.SnackHeat.particles(photo?25:46);i++){
        const x=(i*79%393)+9*Math.sin(t*2+i);
        if(!photo&&x>86&&x<304)continue;
        const y=((i*137+t*(43+i%4*16))%h);
        at(x,y,.66+i%4*.16,()=>{
          if(ams)dot(0,0,3,6,i%2?'#ff4b70':white,null);
          else rect(-2,-4,4,9,1,[gold,'#ff785f',white,'#51fbfc'][i%4],null);
        },t*4+i*1.1);
      }
    }
    c.restore();
  }
  function photo(c,art,city,t){
    c.save();
    c.translate(0,-[121,128,87,88,53][city]);art.drawStreet(c,city);c.restore();
    const shade=c.createLinearGradient(0,0,0,252);
    shade.addColorStop(0,'#2c1c3444');shade.addColorStop(.45,'#30174700');shade.addColorStop(1,'#2c142788');
    c.fillStyle=shade;c.fillRect(0,0,390,252);
    draw(c,city,t,0,0,true);
    c.save();c.translate(195,238);c.scale(.87,.87);
    c.fillStyle='#240e3c77';c.beginPath();c.ellipse(0,0,77,11,0,0,Math.PI*2);c.fill();
    root.SnackBossArt(c,city,t);
    c.restore();
  }
  root.SnackBossEvents=Object.freeze({street:draw,photo});
})(globalThis);
