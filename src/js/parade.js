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

  // Mount the limbs on common pivots. Solve each elbow from its grip so
  // both hands stay on the shaft during the pull and the recovery.
  function figure(c,row,city,phase,run,lean,crouch,grip,prop){
    const y0=192*row,atlas=prepared(sheet);
    const cut=(x,y,w,h,dx,dy,dw,dh)=>c.drawImage(atlas,x,y0+y,w,h,dx,dy,dw,dh);
    function segment(x,y,u,v,sx,sw,sy,sh,w){
      c.save();c.translate(x,y);c.rotate(-Math.atan2(u-x,v-y));
      cut(sx,sy,sw,sh,-w/2,-8,w,Math.hypot(u-x,v-y)+16);c.restore();
    }
    const cycle=sin(phase),sink=crouch*21+(Math.abs(cycle)*6-4)*run;
    for(const d of [-1,1]){
      const front=d*cycle,up=run*Math.max(0,front);
      const kx=d*16+up*17+crouch*d*12,ky=25+sink*.48-up*20;
      const ax=d*(17+crouch*11)+run*9*cos(phase)*d,ay=53-up*27;
      segment(12*d,sink,kx,ky,174,36,1,66,29);
      segment(kx,ky,ax,ay,218,28,4,59,23);
      c.save();c.translate(ax,ay);c.rotate(.12*d+up*.48);
      cut(338,up>.48?132:70,40,49,-14,-11,29,31);c.restore();
    }
    c.save();c.translate(0,sink);c.rotate(lean);
    cut(0,0,164,183,-85,-hip[row],164,183);
    jacket(c,city,row);
    if(city===3){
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
      const kx=x+dx*.5-d*dy/l*bend,ky=y+dy*.5+d*dx/l*bend;
      segment(x,y,kx,ky,258,28,1,55,24);
      segment(kx,ky,u,v,298,28,5,53,25);
      line(c,x,y,x+(kx-x)*.68,y+(ky-y)*.68,coats[city][row%3],21);
      line(c,x+(kx-x)*.57,y+(ky-y)*.57,x+(kx-x)*.64,y+(ky-y)*.64,ivory,21);
      prop?.(d,u,v);
    }
    c.restore();
  }

  function spectator(c,city,x,y,k,i,facing,t,beat,cheer,wave,props){
    const phase=t*(3.2+i%3*.39)+i*2.17+facing, pulse=sin(phase);
    const jump=city===3?0:Math.max(0,pulse)**3*4+wave*13+cheer*4;
    const row=(i*5+city*3+(facing===1?2:0))%12;
    c.save();c.translate(x,y);c.scale(k*facing,k);
    oval(c,0,0,16,4,'#21143755');
    c.translate(0,-jump);
    if(city===2){
      // The spectators already lining Regent Street have four cheering cels.
      const pose=jump>4?3:pulse>.22?2:pulse>-.45?1:0;
      c.drawImage(london,pose*192+25,(i%4)*192,142,192,-27,-77,55,79);
      if(i%3===0){c.translate(13,-32);c.rotate(.36*pulse);props.flag();}
    }else{
      const drum=(city===0||city===1)&&i%4===1;
      const police=city===3,raised=Math.min(1,(pulse+1)*.46+wave*.6);
      c.translate(0,-21);c.scale(.304,.304);
      figure(c,row,city,phase,0,.065*pulse,Math.max(0,-pulse)*.22,d=>{
        if(drum)return [d*48,-45+17*sin(beat*2+i)*d];
        if(police)return d>0?[68,-54-39*pulse]:[-37,-8];
        return [d*(55+16*cos(phase+d)), -30-68*raised+15*sin(phase+d)];
      },(d,u,v)=>{
        c.save();c.translate(u,v);c.scale(3,3);
        if(drum){
          line(c,0,0,-d*9,11,'#67271a',2);
          oval(c,-d*9,11,2.3,2.3,ivory);
        }else if(d>0){
          c.rotate(.32*pulse);
          if(police){
            line(c,0,2,8,-21,ink,5);line(c,3,-6,8,-21,'#ff422e',4);line(c,5,-9,8,-20,'#ffebad',1);
          }else if(city===0)props.fan();
          else if(city===4)i%2?props.pinwheel():props.tulip(0,0,1,i);
          else props.lantern(6,0,.6,i);
        }
        c.restore();
      });
      if(drum){c.translate(0,21);c.scale(2.5,2.5);props.drum(i);}
    }
    c.restore();
  }

  const stations=[
    [88,-37,'shoulder'],[112,5,'wrist'],[78,49,'belt'],[143,-37,'head'],[125,65,'belt']
  ];
  function team(city){
    const members=[];
    let serial=0;
    function join(slot,start,help=false){
      members.push({slot,start,help,row:(serial++*5+city*2)%12});
    }
    for(let i=0;i<6;i++)join(i,-2000);
    function impact(ms,hit,ko,won){
      const standing=members.filter(m=>m.fall==null);
      if(hit){
        const victims=ko?standing:standing.slice(-1);
        for(const m of victims)m.fall=ms;
        if(ko&&!won){
          for(let i=0;i<6;i++)join(i,ms+265+i*53,true);
        }else if(!ko&&standing.length===1)join(victims[0].slot,ms+380);
      }else{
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
        const exit=m.fall==null?0:clamp((ms-m.fall)/670);
        if(exit>=1){members.splice(i,1);continue;}
        const side=m.slot%2?1:-1;
        const [offset,dy,key]=stations[m.slot>>1];
        const a=ms*.012+m.slot*2.4,arrive=ease(age/(m.help?565:460));
        const tx=Math.min(368,Math.max(22,x+side*z*(offset+collapse*21)))+2*cos(a*.45);
        const ty=Math.min(680,y+dy*z);
        const lane=m.slot>>1;
        const origin=side<0?12+lane*9:378-lane*9;
        const u=origin+(tx-origin)*arrive+side*22*ease(exit*2);
        const v=ty+(1-arrive)*(Math.min(685,Math.max(335+lane*44,ty+44+lane*14))-ty)+exit*18;
        group.push({m,u,v,side,a,arrive,exit,pin:pins[key+side]});
      }
      group.sort((a,b)=>a.v-b.v);
      for(const {m,u,v,side,a,arrive,exit,pin} of group){
        const lean=collapse*.29+.09*sin(a)*arrive+.16*(1-arrive)-.12;
        const fall=ease(exit*2.1);
        const kneel=collapse*arrive;
        const reach=-62-20*collapse+7*sin(a*.7);
        const pole=m.slot<2||m.slot===6||m.slot===7;
        function grip(d){
          if(d>0)return [62,reach-8];
          if(!pole||!pin)return [30,reach+20];
          // Convert the joint to the leaning operator's local space.
          const m=c.getTransform().inverse();
          const px=pin[0]*c.canvas.width/390,py=pin[1]*c.canvas.height/700;
          const dx=m.a*px+m.c*py+m.e-62,dy=m.b*px+m.d*py+m.f-reach+8;
          const k=33/Math.max(1,Math.hypot(dx,dy));
          return [62-dx*k,reach-8-dy*k];
        }
        const size=z*(m.slot<2?.249:.285);
        const attached=arrive>.83&&exit<.2;
        c.save();c.globalAlpha=1-ease((exit-.65)/.35);
        oval(c,u,v,19*z,4*z,'#160f315e');
        c.save();c.translate(u,v);
        c.scale(-side*size,size);
        c.translate(0,-68+47*fall);c.rotate(-1.47*fall);
        let hand,lower;
        figure(c,m.row,city,a,1-kneel,lean,kneel,
          d=>fall?[d*68,-47-fall*32]:arrive<.83?[d*(39+18*cos(a)), -28+d*36*sin(a)]:grip(d),
          (d,gx,gy)=>{
            if(!attached||d<0&&!pole)return;
            const f=c.getTransform();
            const point=[(f.a*gx+f.c*gy+f.e)*390/c.canvas.width,(f.b*gx+f.d*gy+f.f)*700/c.canvas.height];
            if(d>0)hand=point;else lower=point;
          });
        c.restore();
        if(hand&&pin){
          const [hx,hy]=hand,[px,py]=pin;
          const pull=ease((arrive-.83)/.17)*(1-exit*5);
          c.save();c.globalAlpha*=pull;
          if(pole){
            const dx=px-hx,dy=py-hy,len=Math.max(1,Math.hypot(dx,dy));
            const bx=hx-18*z*dx/len,by=hy-18*z*dy/len;
            line(c,bx,by,px,py,'#40253a',5*z);
            line(c,bx,by,px,py,'#d48642',3.2*z);
            line(c,bx,by-1,px,py-1,'#ffdb96',1.1*z);
          }else{
            const mx=(px+hx)*.5,my=(py+hy)*.5+z*(4+7*(1+sin(a*.51)))*(1-collapse);
            c.beginPath();c.moveTo(hx,hy);c.quadraticCurveTo(mx,my,px,py);
            c.strokeStyle='#421e27';c.lineWidth=3.7*z;c.stroke();
            c.strokeStyle='#ffc766';c.lineWidth=1.9*z;c.stroke();
          }
          oval(c,px,py,4*z,4*z,ink);oval(c,px,py,2.7*z,2.7*z,gold);
          if(lower)oval(c,lower[0],lower[1],3*z,3*z,'#fcb778');
          oval(c,hx,hy,3*z,3*z,'#fcb778');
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
  return {team,spectator};
}
