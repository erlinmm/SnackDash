/* Whole illustrated cels, registered at the shoes. Rows 0..3 belong to this
   city, 4..11 travel with the tour. Regent Street's original locals use -1..-4. */
function SnackAudience(london,locals,visitors){
  'use strict';
  const {sin,cos,PI}=Math;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const acts=[
    ['fan','drum','lantern','clap'],
    ['ribbon','drum','photo','cheer'],
    ['horn','drum','photo','flag'],
    ['scarf','cheer','officer','officer'],
    ['flowers','guitar','mill','photo']
  ];
  const guests=['photo','clap','jump','wave','jump','cheer','clap','wave'];

  // x, shoe line, height, actor. Boss aisles are deliberately wider than
  // the race pavement. A newspaper uses the nearest eight of the same cast.
  const aisles=[
    [[339,367,46,9],[371,395,54,11],[63,382,56,4],[22,451,61,5],
     [343,453,68,8],[369,498,56,10],[28,526,72,0],[67,532,56,6],
     [346,573,81,2],[32,603,81,1],[357,659,85,3],[65,664,74,7]],
    [[371,375,52,7],[41,391,57,4],[347,412,56,2],[373,464,55,5],
     [25,461,63,1],[66,490,55,8],[346,537,75,0],[26,545,70,10],
     [361,613,79,11],[320,650,64,6],[27,620,77,9],[69,668,76,3]],
    [[181,147,28,7],[159,159,33,3],[95,196,43,5],[70,218,52,2],
     [37,263,64,-1],[361,354,54,4],[33,382,57,10],[357,429,70,-4],
     [47,440,64,1],[23,499,56,8],[369,495,69,6],[337,512,59,11],
     [30,554,79,-3],[355,623,92,0],[31,659,93,-2],[74,661,73,9]],
    null,
    [[371,367,51,5],[343,392,53,4],[65,415,57,9],[26,437,67,3],
     [371,474,67,7],[345,502,58,8],[24,527,66,10],[66,549,54,11],
     [354,601,88,1],[27,618,84,2],[68,646,65,0],[325,664,62,6]]
  ];
  // x, ground, height, fixed performer or a visiting supporter, optional
  // kerbside flag width and first heat. Keep the roadway clear for bibs.
  const stops=[
    [[226,94,22],[216,114,27],[201,136,32],[54,345,46,2],
     [41,379,49,0],[23,415,55,1],[10,457,57,3]],
    [[235,97,22],[221,118,29],[202,140,31],[380,162,35],[381,204,39],
     [65,353,49,2],[42,382,50,3],[33,417,54,1],[16,458,59,0]],
    [[217,129,21,null,13,2],[197,137,24],[182,151,28,null,18,1],
     [168,162,31],[153,177,34,null,23,2],[136,193,36,2],
     [126,200,37],[117,215,38,null,34,2],
     [379,161,30,3],[379,224,37,null,26,2],
     [44,290,57,1],[48,425,62,0]],
    [[110,249,22],[278,254,24],[94,269,27],[298,277,28],
     [73,294,32],[320,300,35],[48,317,39],[344,321,42,0],
     [17,332,43,1],[374,345,48]],
    [[219,252,21],[203,263,25],[188,273,28],[166,282,30,0],
     [292,280,23],[134,298,43,3],[299,314,29],[309,347,32,1],[329,384,40,2]]
  ];
  function person(city,i,x,y,h,row,width,flagHeat){
    const role=row<0?'cheer':row<4?acts[city][row]:
      city===1&&row===8?'lantern':guests[row-4];
    return {x,y,h,i,row,role,width,flagHeat,side:x<(city<3?300:city===4?260:195)?1:-1,
      suit:row<0?'regent':row<4?'local':'visitor',
      phase:(Math.abs(row)*2.41+i*1.63+city*.6)%(2*PI),
      pace:1.75+.39*cos(row*3.8+i*.79)};
  }
  const cast=aisles.map((group,city)=>group?.map(([x,y,h,row],i)=>person(city,i,x,y,h,row)));
  function raceCast(city,level){
    // Eight rotated permutations and two reversed lineups. No gameplay RNG.
    const day=(level-1)%10;
    let start=day+city*5;
    return stops[city].map(([x,y,h,star,width,heat],i)=>{
      const row=star??(4+((start++*(day<8?3:5))%8));
      return person(city,i,x,y,h,row,width,heat);
    });
  }
  const groups=new WeakMap();
  function race(c,game,tools){
    const {cityIndex:city,level}=game.config;
    if(!stops[city])return;
    if(!groups.has(game))groups.set(game,raceCast(city,level||1));
    const heat=game.inferno?2:game.fever?1:0;
    c.save();
    if(city===3){
      // The rail already exists in the street painting. Clip at its top
      // edge so the original posts, shadows and feet stay in front.
      c.beginPath();c.moveTo(0,320);c.bezierCurveTo(41,305,100,267,118,241);
      c.lineTo(270,240);c.bezierCurveTo(287,264,359,319,390,332);
      c.lineTo(390,0);c.lineTo(0,0);c.closePath();c.clip();
    }
    draw(c,city,game.sceneTime,heat,0,0,tools,false,groups.get(game),game.crowdCue);
    c.restore();
  }
  function paint(c,city,t,combo,cheer,ko,tools,photo){
    draw(c,city,t,combo>=10?2:combo>=5?1:0,cheer,ko,tools,photo,cast[city]);
  }
  // Anatomical motion and the moving props live in the same painted cel.
  // Hold the camera at eye level and put a rest between bursts of applause.
  const scores={
    drum:[0,1,2,1,0,1,3,1], guitar:[0,1,2,3,2,1], horn:[0,0,1,2,2,2,3,2,2,1],
    photo:[0,0,0,0,1,2,2,2,1,0,0,0], clap:[0,1,2,1,0,1,2,1,0,0,0,0,0],
    ribbon:[0,1,2,3,0,0],officer:[0,0,1,2,3,3,2,1],
    cheer:[0,0,0,1,1,2,1,0,0,0],wave:[0,0,1,0,1,0,0,0],
    jump:[0,0,0,0,1,2,1,0,0],scarf:[0,0,1,2,2,3,2,1,0,0],
    fan:[0,1,1,2,3,2,3,2,1,1], flag:[0,1,2,2,3,2,1],
    lantern:[0,0,1,2,2,1],flowers:[0,0,1,2,1,0],mill:[0,1,2,3,2,1]
  };
  // Bake the ambient cast once per used cel. Both day and night use the
  // exact silhouette, so the pavement never receives a rectangular tint.
  let lit=new WeakMap(),localSheet;
  function release(){lit=new WeakMap();localSheet=null;}
  function lighting(sheet,heat,col,row){
    if(!heat)return sheet;
    if(sheet!==visitors&&sheet!==localSheet){
      if(localSheet)lit.delete(localSheet);
      localSheet=sheet;
    }
    let states=lit.get(sheet);
    if(!states){states=[];lit.set(sheet,states);}
    if(!states[heat]){
      const cv=document.createElement('canvas');
      cv.width=sheet.width;cv.height=sheet.height;
      states[heat]={ink:cv.getContext('2d'),seen:new Set()};
    }
    const {ink,seen}=states[heat],key=row*4+col;
    if(!seen.has(key)){
      const x=col*180,y=row*200;
      ink.drawImage(sheet,x,y,180,200,x,y,180,200);
      const light=ink.createLinearGradient(x,y,x+30,y+200);
      light.addColorStop(0,heat===2?'#ffcf843b':'#ffcd8024');
      light.addColorStop(.52,heat===2?'#cc648513':'#f2754c0d');
      light.addColorStop(1,heat===2?'#37287861':'#94275228');
      ink.save();ink.globalCompositeOperation='source-atop';ink.fillStyle=light;
      ink.fillRect(x,y,180,200);ink.restore();seen.add(key);
    }
    return ink.canvas;
  }
  const offsets=[[0,0,-2,-6],[0,0,0,0],[0,0,-4,-9],[0,0,0,0]];
  function cel(c,city,row,frame,h,heat=0){
    if(row<0){
      c.drawImage(london,frame*192+25,(-row-1)*192,142,192,-h*.366,-h,h*.732,h*1.03);
      return;
    }
    const sheet=row<4?locals[city]:visitors;
    const dx=city===0&&row<4?offsets[row][frame]:city===1&&row===0&&frame===1?-4:0;
    const k=h/184;
    const index=row<4?row:row-4;
    c.drawImage(lighting(sheet,heat,frame,index),frame*180,index*200,180,200,
      (-90-dx)*k,-194*k,180*k,200*k);
  }
  function officer(c,x,y,k,i,facing,t){
    const wave=scores.officer,clock=t*(2.12+.2*i)+i*1.7;
    c.save();c.translate(x,y);c.scale(k*facing,k);
    shadow(c,67,0);
    c.rotate(.02*sin(clock));cel(c,3,2+(i%2),wave[Math.floor(clock)%wave.length],67);
    c.restore();
  }
  function shadow(c,h,air){
    c.save();c.scale(h,h);
    c.fillStyle='#27172d38';c.beginPath();c.ellipse(-.045,0,.245,.045,-.08,0,2*PI);c.fill();
    c.fillStyle='#24142869';c.beginPath();c.ellipse(0,-.008,.162-air*.55,.024,0,0,2*PI);c.fill();
    c.restore();
  }
  function draw(c,city,t,heat,cheer,ko,tools,photo,rows,cue){
    const age=cue?t-cue.at:Infinity;
    for(const actor of rows){
      const {row,role,phase,pace,i}=actor;
      const j=i-rows.length+8;
      if(photo&&j<0)continue;
      const facing=photo?(j%2===0?1:-1):actor.side;
      const x=photo?195-facing*(78+(j>>1)*31):actor.x;
      const y=photo?173+(j>>1)*24:actor.y;
      const h=photo?58+(j>>1)*8:actor.h;
      const distance=cue?Math.hypot(x-cue.x,y-cue.y):0;
      const delay=Math.min(.145,distance*.00038)+.018*(i%4);
      const beat=sin(PI*clamp(((cue?age:.55-cheer)-delay)/.33));
      const answer=(cue?ease((255+heat*85-distance)/145):cheer?1:0)*beat;
      const wave=sin(PI*clamp((ko-delay)/.58));
      const recoil=cue&&!cue.hit?answer:0;
      const accent=Math.max(wave,recoil?0:answer);
      const p=t*pace+phase,score=scores[role];
      const rate=role==='drum'||role==='clap'?2.25:role==='guitar'?2.9:1.25;
      const tick=Math.floor(t*pace*rate+phase*2+heat*.6*sin(p));
      let frame=score[tick%score.length];
      if(accent>.42)frame=role==='photo'?2:3;
      if(recoil>.3)frame=0;
      // In Seoul the left fist holds the lantern. The other hand cheers.
      if(role==='lantern'&&city===1)frame=Math.min(frame,1);
      if(actor.width&&heat>=actor.flagHeat){
        c.save();c.translate(x-facing*h*.13,y-h*.54);c.scale(facing,1);
        tools.handFlag(c,actor,p,t,heat);c.restore();
      }
      const jump=role==='jump'||role==='cheer'||role==='wave';
      const cycle=(t+phase)%(1.83+.39*cos(i));
      const air=clamp((cycle-.12)/.28);
      const hop=jump&&heat>0?4*air*(1-air):0;
      const lift=jump?Math.max(hop*(.035+.023*heat),wave*.135,accent*.063):0;
      if(lift>.018)frame=3;
      const bend=(jump&&heat>0?sin(PI*clamp(cycle/.12))+sin(PI*clamp((cycle-.4)/.12)):0);
      c.save();c.translate(x,y);c.scale(facing,1);
      if(city!==3)shadow(c,h,lift);
      c.translate(0,-h*lift);
      c.rotate((role==='drum'||role==='guitar' ? .033 : .017)*sin(p)+.034*accent-.065*recoil);
      c.scale(1,1+.009*sin(p*1.25)-.036*bend-.027*recoil);
      cel(c,city,row,frame,h,heat);
      if(role==='lantern'&&city===1){
        const k=h/184;
        c.save();c.translate((frame?-28:-25)*k,(frame?-62:-57)*k);c.scale(k,k);
        c.rotate(.08*sin(p-.3));tools.lantern(0,0,1,i);c.restore();
      }
      c.restore();
    }
  }
  return {cast,paint,race,raceCast,officer,release};
}
