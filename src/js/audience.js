// Match a planted runner at the spectator's shoe line. The road is
// parameterised by race depth, not by screen y. Only fixed kerb positions
// enter this cache; jumps, speed and catch bonuses never affect perspective.
function createCrowdHeight(runnerScale,tracks){
  const neutral={look:{height:1},successes:0};
  // Shoe line and visible height in the standing volunteer artwork. The
  // volunteer is slightly taller than a runner in mid-stride. Blend in a
  // third of that difference near the desk, fading back to the runner scale at a distance.
  const stations=[[252,84],[252,83],[252,65],[tracks[3].desk.ground,80],[313,78]];
  const heights=tracks.map(()=>new Map());
  function runnerHeight(track,ground){
    // London projects the runner's centre. The gate and bridge project
    // the feet directly. All three have a separate distant approach.
    const scale=z=>track && (track.groundY || z<0)
      ? track.bodyScale(z) : runnerScale(neutral,z,false);
    let lo=track?-track.approachLength:0,hi=700;
    for(let i=0;i<17;i++){
      const z=(lo+hi)*.5;
      const foot=track?.groundY ? track.groundY(z) : (track?track.projectY(z):z)+42*scale(z);
      if(foot<ground)lo=z;
      else hi=z;
    }
    // Same visible head-to-shoe span as strideSprite.
    return 112*scale((lo+hi)*.5);
  }
  const bias=stations.map(([y,h],city)=>(h/runnerHeight(tracks[city],y)-1)/3);
  return function heightAt(city,ground){
    const cache=heights[city];
    if(!cache.has(ground)){
      const [y,h]=stations[city];
      const blend=Math.max(0,1-((ground-y)/(1.5*h))**2)**2;
      cache.set(ground,runnerHeight(tracks[city],ground)*(1+bias[city]*blend));
    }
    return cache.get(ground);
  };
}

/* Whole illustrated cels, registered at the shoes. Rows 0..3 belong to this
   city, 4..11 travel with the tour. Regent Street's original locals use -1..-4. */
function SnackAudience(london,locals,visitors,heightAt){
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

  // Stature follows the character, not their position in the line.
  const stature=[1.02,.98,.89,.97,.91,1.01,1.04,.96];
  // x, shoe line, actor. Stagger the two sides of the bonus course.
  // The newspaper has its own framing for the last eight cast members.
  const aisles=[
    [[322,374,9],[367,416,11],[62,403,4],[20,457,5],
     [324,479,8],[366,526,10],[25,559,0],[67,511,6],
     [317,588,2],[70,615,1],[361,664,3],[25,671,7]],
    [[365,377,7],[51,405,4],[320,434,2],[370,484,5],
     [24,474,1],[71,516,8],[323,544,0],[23,572,10],
     [366,594,11],[318,663,6],[70,622,9],[23,673,3]],
    [[190,145,7],[157,163,3],[100,197,5],[70,222,2],
     [37,268,-1],[360,398,4],[77,402,10],[313,460,-4],
     [27,459,1],[68,507,8],[368,506,6],[323,562,11],
     [25,561,-3],[360,650,0],[72,618,-2],[26,675,9]],
    null,
    [[289,266,5],[313,345,4],[165,284,9],[136,299,3],
     [362,407,7],[320,491,8],[69,428,10],[23,498,11],
     [359,555,1],[77,563,2],[30,657,0],[316,658,6]]
  ];
  // x, shoe line, optional local actor, flag width and first heat.
  const stops=[
    [[250,67,3],[233,94],[215,121],[198,148],
     [55,351,2],[48,394,0],[26,430,1]],
    [[243,92],[222,120],[202,148],[380,108],[376,178],[378,253,2],
     [52,355,3],[43,403,1],[20,452,0]],
    [[248,109,null,13,2],[232,115],[217,121,null,18,1],
     [202,131],[185,144,null,23,2],[166,160,2],
     [151,175],[123,196,null,34,2],
     [378,158,3],[379,225,null,26,2],
     [40,280,1],[53,427,0]],
    [[110,249],[278,254],[94,269],[298,277],
     [73,294],[320,300],[48,317],[344,321,0],
     [17,332,1],[374,345]],
    [[218,258],[201,266],[183,274],[162,285,0],
     [289,266],[138,305,3],[300,312],[316,350,1],[347,393,2]]
  ];
  function person(city,i,x,y,row,width,flagHeat){
    const role=row<0?'cheer':row<4?acts[city][row]:
      city===1&&row===8?'lantern':guests[row-4];
    return {x,y,i,row,role,width,flagHeat,stature:row<4?1.04:stature[row-4],
      side:x<(city<3?300:city===4?260:195)?1:-1,
      suit:row<0?'regent':row<4?'local':'visitor',
      phase:(Math.abs(row)*2.41+i*1.63+city*.6)%(2*PI),
      pace:1.75+.39*cos(row*3.8+i*.79)};
  }
  const cast=aisles.map((group,city)=>group?.map(([x,y,row],i)=>person(city,i,x,y,row)));
  // Preserve the editor's photo order while painting street figures back to front.
  const byDepth=(a,b)=>a.y-b.y;
  const streetCast=cast.map(rows=>rows?.slice().sort(byDepth));
  function raceCast(city,level){
    // Eight rotated permutations and two reversed lineups. No gameplay RNG.
    const day=(level-1)%10;
    let start=day+city*5;
    return stops[city].map(([x,y,star,width,heat],i)=>{
      const row=star??(4+((start++*(day<8?3:5))%8));
      return person(city,i,x,y,row,width,heat);
    }).sort(byDepth);
  }
  const groups=new WeakMap();
  function race(c,game,tools,aspect=1){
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
    draw(c,city,game.sceneTime,heat,0,0,tools,false,groups.get(game),game.crowdCue,aspect);
    c.restore();
  }
  function paint(c,city,t,combo,cheer,ko,tools,photo){
    draw(c,city,t,combo>=10?2:combo>=5?1:0,cheer,ko,tools,photo,(photo?cast:streetCast)[city]);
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
  function officer(c,x,y,i,facing,t,portraitScale){
    const wave=scores.officer,clock=t*(2.12+.2*i)+i*1.7;
    const h=portraitScale?67*portraitScale:heightAt(3,y);
    c.save();c.translate(x,y);c.scale(facing,1);
    shadow(c,h,0);
    c.rotate(.02*sin(clock));cel(c,3,2+(i%2),wave[Math.floor(clock)%wave.length],h);
    c.restore();
  }
  function shadow(c,h,air){
    c.save();c.scale(h,h);
    c.fillStyle='#27172d38';c.beginPath();c.ellipse(-.045,0,.245,.045,-.08,0,2*PI);c.fill();
    c.fillStyle='#24142869';c.beginPath();c.ellipse(0,-.008,.162-air*.55,.024,0,0,2*PI);c.fill();
    c.restore();
  }
  function draw(c,city,t,heat,cheer,ko,tools,photo,rows,cue,aspect=1){
    const age=cue?t-cue.at:Infinity;
    for(const actor of rows){
      const {row,role,phase,pace,i}=actor;
      const j=i-rows.length+8;
      if(photo&&j<0)continue;
      const facing=photo?(j%2===0?1:-1):actor.side;
      const x=photo?195-facing*(78+(j>>1)*31):actor.x;
      const y=photo?173+(j>>1)*24:actor.y;
      const h=photo?58+(j>>1)*8:heightAt(city,y)*actor.stature;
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
        c.save();c.translate(x-facing*h*.13*aspect,y-h*.54);c.scale(facing,1);
        tools.handFlag(c,actor,p,t,heat);c.restore();
      }
      const jump=role==='jump'||role==='cheer'||role==='wave';
      const cycle=(t+phase)%(1.83+.39*cos(i));
      const air=clamp((cycle-.12)/.28);
      const hop=jump&&heat>0?4*air*(1-air):0;
      const lift=jump?Math.max(hop*(.035+.023*heat),wave*.135,accent*.063):0;
      if(lift>.018)frame=3;
      const bend=(jump&&heat>0?sin(PI*clamp(cycle/.12))+sin(PI*clamp((cycle-.4)/.12)):0);
      c.save();c.translate(x,y);c.scale(facing*aspect,1);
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
