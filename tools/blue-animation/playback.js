/* Blue-only baked review playback; pure timing, no game logic. */
(function(root){const api=(function playbackFactory(){
  'use strict';
  const mod=(n,d)=>((n%d)+d)%d;
  const required=['run_front','change_left','change_right'];
  const sum=c=>c.frames.reduce((n,f)=>n+f.durationMs,0);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const finite=n=>typeof n==='number'&&Number.isFinite(n);
  const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(finite);
  function validate(p){
    const check=(ok,msg)=>{if(!ok)throw new Error(msg)};
    check(p?.schemaVersion===1&&p.actor==='blue','Expected Blue bake manifest v1');
    check(vec(p.sourceSize,2)&&p.sourceSize[0]===258&&p.sourceSize[1]===334,'Expected logical size 258×334');
    check(vec(p.pivot,2)&&vec(p.ground,2),'Missing fixed pivot/ground');
    check(p.provenance?.master&&p.provenance?.motion&&p.provenance?.rights,'Missing provenance');
    check(p.pages&&Object.keys(p.pages).length,'Missing atlas pages');
    for(const [name,page] of Object.entries(p.pages)){
      check(/^atlas-[0-9]+\.webp$/.test(name)&&vec(page.size,2)&&page.size.every(n=>Number.isInteger(n)&&n>0&&n<=2048),'Invalid atlas page: '+name);
    }
    for(const id of required){
      const c=p.clips?.[id];
      check(c&&Array.isArray(c.frames)&&c.frames.length>=2,'Missing clip '+id);
      check(c.loop===(id==='run_front'),'Wrong loop flag '+id);
      if(!c.loop)check([c.entryPhase,c.exitPhase].every(v=>finite(v)&&v>=0&&v<1),'Missing gait entry/exit phase '+id);
      for(const f of c.frames){
        check(finite(f.durationMs)&&f.durationMs>0,'Invalid frame duration '+id);
        check(p.pages[f.page]&&vec(f.rect,4)&&f.rect.every(Number.isInteger),'Invalid frame rect '+id);
        const [x,y,w,h]=f.rect,[pw,ph]=p.pages[f.page].size;
        check(x>=0&&y>=0&&w>0&&h>0&&x+w<=pw&&y+h<=ph&&w*334===h*258,'Out of atlas or wrong frame aspect '+id);
        for(const a of ['bib','head','forehead','hand','feet_left','feet_right']){
          check(vec(f.anchors?.[a],a==='bib'?4:2),'Missing '+a+' '+id);
          const [ax,ay]=f.anchors[a];check(ax>=0&&ax<=258&&ay>=0&&ay<=334,'Out of frame '+a+' '+id);
        }
        check(f.anchors.bib[2]>0&&f.anchors.bib[3]>0,'Invalid bib');
        if(!c.loop)check(finite(f.laneProgress)&&f.laneProgress>=0&&f.laneProgress<=1,'Missing lane progress '+id);
      }
      if(!c.loop){
        check(c.frames[0].laneProgress===0&&c.frames.at(-1).laneProgress===1,'Lane endpoints must be 0 and 1');
        check(c.frames.every((f,i)=>!i||f.laneProgress>=c.frames[i-1].laneProgress),'Lane progress must be monotonic');
      }
      check(sum(c)<=10000,'Clip exceeds 10 seconds');
    }
    return p;
  }
  function sample(c,t){
    const total=sum(c), elapsed=c.loop?mod(t,total):clamp(t,0,total);
    let at=0;
    for(let i=0;i<c.frames.length;i++){
      const f=c.frames[i],end=at+f.durationMs;
      if(elapsed<end||i===c.frames.length-1){
        const next=c.frames[i+1],q=clamp((elapsed-at)/f.durationMs,0,1);
        const progress=c.loop?0:f.laneProgress+(next?next.laneProgress-f.laneProgress:0)*q;
        const velocity=!c.loop&&next?(next.laneProgress-f.laneProgress)/f.durationMs:0;
        return {frame:f,index:i,progress,velocity,elapsed,at,end};
      }at=end;
    }
  }
  function timeline(clips,mode){
    const period=sum(clips.run_front), segments=[];let time=0,phase=0,lane=0;
    const add=(id,length,from,to,phase0)=>{
      if(length<=0)return;
      segments.push({id,start:time,end:time+length,from,to,phase:phase0});
      time+=length;
    };
    function run(ms){add('run_front',ms,lane,lane,phase);phase=mod(phase+ms/period,1)}
    function change(dir){
      const id=dir<0?'change_left':'change_right',c=clips[id];
      // Wait for compatible gait phase, including a brief straight run.
      run(period*(1+mod(c.entryPhase-phase,1)));
      add(id,sum(c),lane,lane+dir,phase);lane+=dir;phase=c.exitPhase;
    }
    if(mode==='front'){run(period);return {segments,duration:time,loop:true,period}}
    if(mode==='left'||mode==='right'){change(mode==='left'?-1:1);run(period);return {segments,duration:time,loop:false,period}}
    if(mode!=='alternate')throw new Error('Unknown mode');
    for(const dir of [-1,1,1,-1])change(dir);
    run(period*(1+mod(-phase,1)));
    return {segments,duration:time,loop:true,period};
  }
  function pose(clips,tl,time){
    const t=tl.loop?mod(time,tl.duration):clamp(time,0,tl.duration);
    const s=tl.segments.find(v=>t<v.end)||tl.segments.at(-1);
    const dt=t-s.start,front=s.id==='run_front';
    const phase=mod(s.phase+dt/tl.period,1);
    const a=sample(clips[s.id],front?s.phase*tl.period+dt:dt);
    return {...a,id:s.id,lane:s.from+(s.to-s.from)*a.progress,dir:Math.abs(a.velocity)>.00022?Math.sign(s.to-s.from):0,phase,time:t,segment:s};
  }
  function boundaries(clips,tl){
    const all=[0,tl.duration];
    for(const s of tl.segments){
      all.push(s.start,s.end);
      const c=clips[s.id],total=sum(c),offset=s.id==='run_front'?s.phase*total:0;
      let t=-offset;
      while(t<s.end-s.start){
        for(const f of c.frames){if(t>0&&t<s.end-s.start)all.push(s.start+t);t+=f.durationMs}
        if(!c.loop)break;
      }
    }
    return [...new Set(all.map(x=>Math.round(x*1000)/1000))].sort((a,b)=>a-b);
  }
  function step(clips,tl,t,dir){
    const b=boundaries(clips,tl),epsilon=.002;
    if(dir>0)return b.find(x=>x>t+epsilon)??(tl.loop?0:tl.duration);
    return b.findLast(x=>x<t-epsilon)??(tl.loop?b.at(-2):0);
  }
  function baseline(){
    const frames=Array.from({length:8},()=>({durationMs:710/8}));
    function turn(){return {loop:false,entryPhase:0,exitPhase:0,frames:Array.from({length:24},(_,i)=>{
      const q=clamp((i/23-.15)/.60,0,1);return {durationMs:800/24,laneProgress:q*q*(3-2*q)};
    })}}
    return {run_front:{loop:true,frames},change_left:turn(),change_right:turn()};
  }
  return {validate,sum,sample,timeline,pose,boundaries,step,baseline};
})();if(typeof module==='object'&&module.exports)module.exports=api;else root.BlueBake=api;})(typeof window==='undefined'?globalThis:window);
