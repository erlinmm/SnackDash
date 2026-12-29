// Local units are a 224 x 256 costume cell. The shoe line, waist and
// throwing shoulder are registered independently of the delivery clock.
function createVolunteerMotion(){
  'use strict';
  const {sin,cos,PI}=Math;
  const rad=PI/180,clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const blend=(a,b,t)=>a+(b-a)*t;
  const wave=x=>sin(PI*clamp(x));
  // shoulder x/y, belt y, upper and lower arm lengths. The final two
  // coordinates bound the cut under the sleeve seam on the source plate.
  const mounts=[
    [[102,101,129,29,30,124,92],[101,103,130,29,31,124,95],
     [130,100,125,26,26,134,78],[130,103,132,26,27,134,80],
     [131,114,135,23,24,136,101],[133,107,133,25,27,136,94]],
    [[130,101,135,25,27,134,92],[130,101,134,26,28,134,89],
     [111,102,127,30,31,122,90],[113,101,126,30,31,122,89],
     [122,99,113,27,28,125,84],[122,96,121,28,28,125,81]],
    [[133,81,106,24,25,136,55],[132,80,109,24,26,135,54],
     [133,83,108,25,25,136,55],[133,83,109,24,26,136,57],
     [132,82,107,24,26,135,58],[134,81,109,24,26,138,56]],
    [[121,89,130,23,25,124,63],[121,91,130,24,25,124,63],
     [120,91,130,23,24,124,62],[119,90,130,24,26,123,62],
     [112,94,130,24,25,117,62],[119,92,130,24,25,124,65]],
    [[133,94,126,25,26,137,69],[132,92,124,26,28,136,68],
     [134,97,123,24,26,139,67],[134,95,125,25,27,139,69],
     [132,96,128,25,26,136,70],[133,96,126,26,27,138,67]]
  ];
  // Cloth, shadow, cuff braid. Broad hanging sleeves retain their
  // silhouette as the wrist changes direction.
  const swatches=[
    ['#fcf4ff #c0c7eb #3860cc','#344d9e #15265c #f9f8ec',
     '#f28b94 #b84061 #ffe3b5','#ffd0bb #b85374 #f57c9d',
     '#664071 #281739 #ffc460','#303563 #1c1537 #ffd775'],
    ['#fcf7ef #b4dbdf #1e9f9c','#fffaf2 #b6d1d6 #229598',
     '#fff2d5 #c38775 #ef938e','#ffecd3 #b98b71 #ea9365',
     '#a41b36 #4b101e #fbd780','#921a29 #430f19 #ffe19c'],
    ['#204839 #0d2421 #ffca6a','#79685c #3e3234 #c1ab8e',
     '#cc2029 #6b1428 #ffd366','#cf1827 #6d1121 #ffe297',
     '#d21922 #780c21 #fff8ed','#d81b23 #7a1427 #fff9ec'],
    ['#fff5dd #c09070 #fae5bc','#f9eacb #b18268 #ffffdd',
     '#a45723 #572912 #faebcb','#353139 #17131f #fdf1d3',
     '#403646 #161521 #f2bd7a','#a01533 #430f21 #fff3e7'],
    ['#302636 #100f17 #fff5d5','#202955 #0e102b #e9ab58',
     '#db4b0e #702313 #ffcf5e','#e65211 #762313 #ffd665',
     '#224b98 #321660 #ff71dd','#2b1c54 #160e29 #52ebfa']
  ].map(city=>city.map(s=>s.split(' ')));
  function size(city,supply){
    return (supply?.type==='orange'||supply?.type==='apple'?19:22)*(city>=2 ? .86 : 1);
  }
  // Latch the target on input. Overtakes can change lanes during the throw.
  const shots=new WeakMap(),lastPaint=new WeakMap(),interruptions=new WeakMap();
  function aim(game,runner){
    const shot=game.throwing;
    if(!shot||shots.has(shot))return;
    const previous=lastPaint.get(game);
    if(previous?.swap)interruptions.set(shot,previous);
    const x=runner?game.runnerX(runner):220;
    const y=runner?(game.runnerY?.(runner)??runner.y):310;
    shots.set(shot,{range:clamp((440-y)/315),side:clamp((x-70)/245),
      mode:game.inferno?2:game.fever?1:0,at:(game.sceneTime??0)-(shot.elapsed??0)});
  }
  function pose(game,male,elapsed,place,paint=false){
    const city=game.config?.cityIndex??0;
    const shot=game.throwing;
    if(shot&&!shots.has(shot))aim(game,game.runners?.find(r=>r.id===shot.runnerId));
    const mark=shots.get(shot);
    const heat=game.inferno?2:game.fever?1:0;
    const mode=mark&&elapsed<.41?mark.mode:heat;
    const row=mode*2+Number(male),release=(mark?.mode??mode)===0&&!male ? .15 : .105;
    const {x,y,scale,aspect}=place;
    const original=(mark?.mode??mode)*2+Number(male);
    const incoming=mounts[city][row];
    // The charged costume changes at impact. Blend the joint registration
    // from the previous outfit as the new sleeve gathers the next supply.
    const [sx,sy,waist,a,b]=original===row?incoming:incoming.map((n,i)=>
      blend(mounts[city][original][i],n,ease((elapsed-.41)/.14)));
    const t=game.sceneTime||0,range=mark?.range??.45,side=mark?.side??.6;
    const energy=blend(mark?.mode??mode,mode,ease((elapsed-.41)/.14));
    const power=1+.19*energy;
    const start=mark?.at??t;
    const idleClock=Number.isFinite(elapsed)?start+elapsed:t;
    const breath=sin(idleClock*3.05+.3*city),watch=sin(idleClock*1.63+row);
    const swap=game.swapCue?wave(game.swapCue.age/game.swapCue.duration):0;
    // The two bones drive the wrist, not vice versa. Lead with the shoulder,
    // let the forearm trail, then decelerate the empty hand past contact.
    const u=clamp(elapsed/release),after=Math.max(0,elapsed-release);
    const wind=wave(u/.68),step=ease((u-.26)/.95)*(1-ease((after-.052)/.24));
    const unwind=ease((u-.36)/.82);
    const finish=ease((after-.015)/.135);
    const reset=ease((elapsed-.235)/.17);
    const gather=game.bonus ? .658 : .716;
    const pick=ease((elapsed-.398)/(gather-.398));
    const recovery=wave((elapsed-.25)/(gather-.25));
    const out=ease((u-.31)/.69)*(1-reset);
    const rest=1-ease(u/.7)+pick;
    const body=wave((elapsed-.02)/.36);
    const lift=.85*energy;
    const sweep=swap*(shot?pick:1);
    let shift=power*(-3.7*wind+5.6*step)+2.3*body-2.4*sweep;
    let drop=power*(5*wind-3.1*step)+recovery*(city===3?4:10)
      +rest*(1.1+lift)*breath+3*sweep;
    let lean=rad*((1.2*watch+.8*breath)*rest+power*(-5*wind+8*step+3*body)
      -4.5*sweep+recovery*(city===3?3.5:6));
    const reach=18+range*12+side*5+mode*3;
    const upperRest=45+4*breath+3*watch+13*sweep;
    const lowerRest=-49-5*breath-3*mode+16*sweep;
    let upper=blend(upperRest,5-range*12-mode*2,ease((u-.22)/.88))+19*wind*power;
    let lower=blend(lowerRest,-reach,unwind)+24*wind*power;
    // A low pass to the near lane finishes lower than an upfield pass.
    upper=blend(upper,29+(1-range)*18,finish);
    lower=blend(lower,15+(1-range)*16,ease(after/.142));
    const desk=city===3;
    // Reach across to the near corner of the table, without replacing
    // any of the independently selectable supplies in the queue.
    upper=blend(upper,desk?71:city===2?94:city===4?140:124,reset);
    lower=blend(lower,desk?30:city===2?61:city===4?125:102,reset);
    upper=blend(upper,upperRest,pick)*rad;
    lower=blend(lower,lowerRest,pick)*rad;
    // A swap can interrupt recovery or a previous swap. Resume at the last
    // painted pose and finish the transition before the next release.
    const cue=game.swapCue;
    if(paint&&cue&&!interruptions.has(cue)){
      const last=lastPaint.get(game);
      if(last)interruptions.set(cue,last);
    }
    const prior=interruptions.get(cue||shot);
    const weight=prior?1-ease(cue?cue.age/.135:elapsed/.067):0;
    if(weight){
      shift=blend(shift,prior.shift,weight);drop=blend(drop,prior.drop,weight);
      lean=blend(lean,prior.lean,weight);
      upper=blend(upper,prior.upper,weight);lower=blend(lower,prior.lower,weight);
    }
    const hx=desk?106:111,hy=waist+drop;
    const jointX=hx+shift+(sx-hx)*cos(lean)-(sy-waist)*sin(lean);
    const jointY=hy+(sx-hx)*sin(lean)+(sy-waist)*cos(lean);
    const ex=jointX+a*cos(upper),ey=jointY+a*sin(upper);
    const wx=ex+b*cos(lower),wy=ey+b*sin(lower);
    const open=ease(after/.041)*(1-ease((elapsed-.358)/.052));
    let wrist=rad*(-8+13*wind-14*out+29*finish*(1-reset)+recovery*(desk?13:55)-7*sweep);
    if(weight)wrist=blend(wrist,prior.wrist,weight);
    if(paint)lastPaint.set(game,{shift,drop,lean,upper,lower,wrist,swap:!!cue});
    const palmX=wx+9*cos(wrist),palmY=wy+9*sin(wrist);
    const grip={x:x+(palmX-place.ox)*scale*aspect,y:y+(palmY-place.oy)*scale-5.4};
    return {city,row,mode,release,x,y,scale,aspect,waist,hx,hy,shift,lean,drop,swap,
      jointX,jointY,ex,ey,wx,wy,upper,lower,wrist,open,a,b,grip,
      angle:-.12+.15*wind-.135*out+.12*recovery-.09*sweep,
      size:size(city,elapsed<release?shot?.supply:game.supplies?.held),
      held:elapsed<release||!shot||shot.hit,pick,origin:place};
  }
  const paths=new Map(),tones=new Map();
  function path(d){
    if(!paths.has(d))paths.set(d,new Path2D(d));
    return paths.get(d);
  }
  function fill(c,d,color,edge='#492533',width=1.65){
    const shape=path(d);
    c.fillStyle=color;c.fill(shape);
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(shape);}
  }
  const glove=['#46354c','#221d33','#f5c982'],white=['#fff5ea','#d3b7bf','#fffefd'];
  const natural=['#ffd4a6','#e39266','#fff1ce'];
  function skin(p){
    if(p.city===3&&p.row===4)return glove;
    if(p.city===3&&p.row>=3)return white;
    return natural;
  }
  function bone(c,x,y,angle,length,colors,lower,broad,bare,flutter){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(length/27,1);
    const [cloth,shade,trim]=colors;
    c.lineJoin='round';
    if(bare){
      fill(c,'M-2 -7Q12 -8 27 -5L28 5Q10 8 -2 8Q-10 0 -2 -7Z',cloth);
      fill(c,'M-2 5Q14 4 27 2L27 5L0 8Z',shade,null);
    }else{
      const outer=lower?'M-3 -9Q12 -10 25 -8L26 8Q9 11 -3 9Q-10 2 -3 -9Z':
        'M0 -11Q15 -12 30 -9L32 9Q11 13 -1 10Q-13 2 0 -11Z';
      let tone=tones.get(colors);
      if(!tone){
        tone=c.createLinearGradient(0,-10,0,10);
        tone.addColorStop(0,cloth);tone.addColorStop(.38,cloth);tone.addColorStop(1,shade);
        tones.set(colors,tone);
      }
      fill(c,outer,tone,shade,2.1);
      fill(c,'M-2 4Q9 9 20 2L16 6L26 3L25 8Q7 11 -2 8Z',shade,null);
      fill(c,'M-2 -7Q4 -11 12 -9L9 -7L18 -8Q8 -6 3 -3Z','#fff4d460',null);
      fill(c,'M21 -7Q16 -3 17 1L14 -4Z','#37193644',null);
      fill(c,'M0 1Q5 5 13 4Q4 9 0 6Z','#3515372b',null);
      if(lower||broad){
        fill(c,'M20 -9L26 -9L27 9L20 10Z',trim,shade,1.1);
        fill(c,'M21 -6L24 -6L25 7L23 7Z','#fffde9a1',null);
      }
      if(!lower&&broad){
        fill(c,'M-1 -1Q0 -6 4 -3Q7 -8 9 -3Q15 -4 12 1Q14 5 8 4Q3 8 3 3Z',trim,null);
        fill(c,'M4 0L7 -2L9 1L7 3Z',shade,null);
      }
      if(lower&&broad){
        c.save();c.translate(12,0);c.rotate(-angle+flutter);
        fill(c,'M-13 1L12 1Q10 23 -3 29Q-12 30 -13 1Z',cloth,shade);
        fill(c,'M-12 4L-5 23L5 18Q-9 42 -12 4Z',shade,null);
        fill(c,'M-5 11L-1 10L1 6L3 10L7 11L4 14L5 18L1 16L-3 18L-2 14Z',trim,null);
        c.restore();
      }
    }
    c.restore();
  }
  function hand(c,p,front){
    const [base,shadow,shine]=skin(p);
    c.save();c.translate(p.wx,p.wy);c.rotate(p.wrist);
    c.lineCap='round';c.lineJoin='round';
    if(!front){
      fill(c,'M-3 -4Q3 -6 5 -10Q8 -14 10 -10L9 -6L16 -7Q23 -6 20 -1Q15 7 7 6L-3 5Z',base);
      fill(c,'M-1 2Q8 5 17 0Q14 7 6 5L-1 4Z',shadow,null);
    }
    if(front&&p.open<.6){
      fill(c,'M-1 -3Q0 -7 5 -10Q9 -13 10 -9L6 -4L5 -2',base,'#803f2c',1.3);
    }
    // Fingertips form the foreground layer over the single held object.
    if(front||!p.held){
      for(let j=0;j<3;j++){
        const len=blend(11-j,19-j*2,p.open);
        c.save();c.translate(4,2-j*2.85);c.rotate(-.23+(.24-.16*j)*p.open);
        c.scale(len/12,1);
        fill(c,'M-1 1Q2 2 11 1Q15 0 12 -2Q10 -3 2 -2',base,'#864534',1.25);
        fill(c,'M1 -1L11 -2L10 -1L2 0Z',shine,null);
        c.restore();
      }
    }
    c.restore();
  }
  function arm(c,p){
    const {city,row}=p;
    const fabric=swatches[city][row];
    const broad=city<2&&row>=2;
    const short=(city<2&&row<2)||(city===3&&row<3)||city===4&&row%2===0;
    bone(c,p.jointX,p.jointY,p.upper,p.a,fabric,false,broad||short,false,0);
    bone(c,p.ex,p.ey,p.lower,p.b,short?skin(p):fabric,true,broad,short,-p.lean*.85);
    hand(c,p,false);
  }
  // Paint the planted hem separately. Hold the belt seam across the weight
  // transfer. A cell-specific matte covers only the old throwing sleeve.
  function body(c,p,source){
    const {city,row,hx,hy,waist,lean,shift,drop}=p;
    const [,,,,,seam,top]=mounts[city][row];
    const floor=p.origin.oy;
    c.save();
    if(city!==3){
      c.save();c.translate(0,floor);
      c.transform(1,0,-shift/(floor-waist),1-drop/(floor-waist),0,0);
      c.translate(0,-floor);
      c.beginPath();c.rect(-20,waist-6,280,260-waist);c.clip();
      if(city<2){
        // On wide robes the original sleeve hangs below the belt. Trace
        // the side seam down to the hem instead of slicing across it.
        const edge=city===0?
          [[123,137,149],[123,135,149],[130,146,160],[132,143,153],[131,154,194],[135,161,194]]:
          [[130,141,148],[128,137,149],[123,133,145],[122,131,148],[119,163,201],[122,146,164]];
        const [beltX,hemX,hemY]=edge[row];
        c.beginPath();c.moveTo(-16,0);c.lineTo(beltX,0);c.lineTo(beltX,waist-5);
        c.lineTo(hemX,hemY);c.lineTo(250,hemY);c.lineTo(250,260);c.lineTo(-16,260);
        c.closePath();c.clip();
      }
      source(c);c.restore();
    }
    c.save();c.translate(hx+shift,hy);c.rotate(lean);c.translate(-hx,-waist);
    c.beginPath();c.rect(-20,-16,274,waist+20);c.clip();
    c.beginPath();c.rect(-20,-16,274,282);
    const bottom=waist+8;
    c.moveTo(seam,top);c.lineTo(seam+27,top);c.lineTo(seam+28,top-21);
    c.lineTo(248,top-21);c.lineTo(248,bottom);c.lineTo(seam,bottom);c.closePath();
    c.clip('evenodd');source(c);
    if(city===0&&row<2){
      fill(c,'M100 101Q110 103 121 96L125 117L122 128L103 128Z',row?'#284286':'#3359a4',null);
      fill(c,'M111 101L121 96L121 103L114 111Z','#edf2fd',null);
      fill(c,'M112 112L117 104L120 123L115 125Z','#1d286b',null);
    }
    c.restore();
    arm(c,p);c.restore();
  }
  return {pose,aim,body,hand,size};
}
