/* Debug runner QA: deterministic enumeration and clip timing; no game state. */
(function(root){const factory=function reviewModel(A){
  'use strict';
  const dirs=[{dir:0,base:10,key:'front'},{dir:-1,base:20,key:'left'},{dir:1,base:30,key:'right'}];
  const modeCodes={normal:100,fever:200,inferno:300};
  const actionCodes={run:1,receive_supply:2,thanks:3,pain:4,surprise:5,disappointment:6,cheer:7,selected:8};
  const pilotActionCodes={reach:1,catch:2,fever:3,inferno:4,miss:5};
  const code=n=>String(n).padStart(3,'0');
  const hash=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,'0')};
  const ordered=(obj,order)=>Object.keys(obj||{}).sort((a,b)=>(order[a]??999)-(order[b]??999)||a.localeCompare(b));
  const sum=c=>c.frames.reduce((n,f)=>n+f.durationMs,0);
  function variants(value){
    const found=new Map();
    function walk(v,motion){
      if(typeof v==='string'){if(!found.has(v))found.set(v,new Set());found.get(v).add(motion);}
      else if(Array.isArray(v))for(const entry of v)walk(entry,motion);
      else if(v&&typeof v==='object')for(const key of Object.keys(v).sort())walk(v[key],key);
    }
    walk(value,'default');
    return [...found].sort(([a],[b])=>a.localeCompare(b)).map(([ref,motions])=>({ref,motions:[...motions]}));
  }
  function enumerate(actor,lib,pilot){
    const out=[];
    function add(n,obj,suffix=''){const id=actor.id+'/'+code(n)+suffix;out.push({...obj,id,number:code(n)+suffix});}
    if(pilot){
      const period=pilot.periodMs;
      for(const [i,d] of dirs.entries())add(i+1,{kind:'pilot',source:'pilot',mode:'all',action:'run',direction:d.key,dir:d.dir,period,durationMs:period,loop:true,timing:[]});
      for(const [i,d] of dirs.slice(1).entries())add(i+4,{kind:'transition',source:'pilot',mode:'all',action:'lane_change',direction:d.key,dir:d.dir,period,durationMs:1400,loop:false,timing:[]});
      for(const d of dirs)for(const action of ordered(pilot.actions,pilotActionCodes)){
        const timing=pilot.actions[action],mode=action==='catch'?'normal':action==='fever'||action==='inferno'?action:'all';
        add(d.base+(pilotActionCodes[action]??890),{kind:'pilot',source:'pilot',mode,action,direction:d.key,dir:d.dir,period,durationMs:timing.at(-1),loop:false,timing,entry:pilot.entries?.[action]||'run',next:pilot.exits?.[action]||'run'},pilotActionCodes[action]===undefined?'-'+hash(d.key+'/'+action):'');
      }
    }
    for(const mode of ordered(actor.modes,modeCodes))for(const action of ordered(actor.modes[mode],actionCodes)){
      const v=variants(actor.modes[mode][action]);
      for(const {ref,motions} of v){
        const c=lib[ref];if(!c)throw Error('Missing review clip '+ref);
        const known=modeCodes[mode]!==undefined&&actionCodes[action]!==undefined;
        const number=known?modeCodes[mode]+actionCodes[action]:900;
        const suffix=known&&v.length===1?'':'-'+hash(mode+'/'+action+'/'+ref);
        add(number,{kind:'atlas',source:pilot?'fallback':'atlas',mode,action,direction:null,ref,motions,clip:c,durationMs:sum(c),loop:c.playback==='loop'},suffix);
      }
    }
    const ids=new Set(out.map(s=>s.id));if(ids.size!==out.length)throw Error('Duplicate review sequence ID');
    return out;
  }
  // Entry + action + declared recovery from every registered non-run clip.
  // Keep all single-clip IDs stable; chains intentionally expose authored cuts.
  function withTransitions(sequences){
    const out=sequences.slice();
    const candidates=(s,action)=>sequences.filter(x=>x.kind===s.kind&&x.source===s.source&&x.action===action&&x.direction===s.direction&&(x.mode===s.mode||x.mode==='all'));
    for(const s of sequences){
      if(s.action==='run'||s.kind==='transition')continue;
      const entryAction=s.kind==='atlas'?(s.clip.reviewEntry||'run'):s.entry||'run';
      const entries=candidates(s,entryAction);
      const next=s.kind==='atlas'?(s.clip.next||'run'):s.next||'run';
      const exits=candidates(s,next);
      if(!entries.length||!exits.length)throw Error('Missing review transition '+s.id+' -> '+next);
      for(const entry of entries)for(const exit of exits){
        const prefix=entry.action==='run'?[entry]:[candidates(entry,'run')[0],entry];
        if(!prefix[0])throw Error('Missing run before '+entry.id);
        const chain=[...prefix,s,exit],seen=new Set([s.id,exit.id]);let last=exit;
        while(last.kind==='atlas'&&!last.loop&&last.clip.next&&last.clip.next!=='run'){
          const n=candidates(last,last.clip.next)[0];if(!n)throw Error('Missing review recovery '+last.id);if(seen.has(n.id))break;chain.push(n);seen.add(n.id);last=n;
        }
        if(last.kind==='atlas'&&!last.loop&&last.clip.next==='run')chain.push(prefix[0]);
        const parts=chain.map(sequence=>({sequence,ms:sequence.durationMs}));
        const number='T-'+s.number+'-'+hash(chain.map(x=>x.id).join('>'));
        out.push({...s,id:s.id.split('/')[0]+'/'+number,number,kind:'chain',parts,loop:false,durationMs:parts.reduce((n,p)=>n+p.ms,0)});
      }
    }
    return out;
  }
  function displayDuration(s){return s.durationMs*(s.loop?2:1)}
  function boundaries(s){
    const d=displayDuration(s),times=[0,d];
    if(s.kind==='illustrated')return s.boundaries;
    if(s.kind==='chain'){
      let offset=0;
      for(const p of s.parts){
        if(p.sequence.kind==='pilot'){
          const step=p.sequence.period/8;
          for(let n=Math.ceil(offset/step);n*step<offset+p.ms;n++)times.push(n*step);
          times.push(...p.sequence.timing.filter(t=>t<p.ms).map(t=>offset+t));
        }else times.push(...boundaries(p.sequence).filter(t=>t<=p.ms).map(t=>t+offset));
        offset+=p.ms;times.push(offset);
      }
    }
    else if(s.kind==='atlas'){
      let t=0;for(let cycle=0;cycle<(s.loop?2:1);cycle++)for(const f of s.clip.frames){times.push(t);t+=f.durationMs}
    }else{
      for(let t=s.period/8;t<d;t+=s.period/8)times.push(t);
      if(s.kind==='transition')times.push(200,1000);
      times.push(...s.timing.filter(t=>t<d));
    }
    return [...new Set(times.filter(t=>t>=0&&t<=d))].sort((a,b)=>a-b);
  }
  function step(s,t,dir){
    const b=boundaries(s),eps=.01;
    return dir>0?(b.find(x=>x>t+eps)??b.at(-1)):(b.filter(x=>x<t-eps).at(-1)??0);
  }
  function sample(s,t){
    const time=Math.min(Math.max(0,t),displayDuration(s)-.00001);
    if(s.kind==='chain'){
      let offset=0;
      for(const part of s.parts){if(time<offset+part.ms){const q=sample(part.sequence,time-offset);if(part.sequence.kind==='pilot'){q.phase=((time/part.sequence.period)%1+1)%1;q.index=Math.min(7,Math.floor(q.phase*8))}return {...q,sequence:part.sequence,globalTime:time}}offset+=part.ms}
    }
    if(s.kind==='atlas')return {...A.sample(s.clip,time,s.loop),time};
    const phase=((time/s.period)%1+1)%1;
    return {time,phase,index:Math.min(7,Math.floor(phase*8)),stage:s.timing.length?Math.max(0,s.timing.findIndex(end=>time<end)):null};
  }
  return {enumerate,withTransitions,displayDuration,boundaries,step,sample};
};if(typeof module==='object'&&module.exports)module.exports=factory(require('./animation.js'));else root.SnackDashRunnerReview=factory(root.SnackDashAnimation);})(typeof window==='undefined'?globalThis:window);

(function(root){
  'use strict';
  if(typeof module==='object'&&module.exports)return;
  const R=root.SnackDashRunnerReview;
  const en={
    'review.background':'Background','review.neutral':'Neutral','review.shadow':'Shadow','review.cast':'Cast + contact','review.legacy':'Contact only','review.off':'Off','review.open':'Animation review','review.help':'Select athletes with the checkboxes. Click a portrait or name to review all animations.',
    'review.title':'Animation review · {{name}}','review.close':'Back to runners','review.sequence':'Sequence','review.all':'Play all','review.single':'Loop selected',
    'review.play':'Play','review.pause':'Pause','review.prev':'Previous sequence','review.next':'Next sequence','review.backFrame':'Previous frame','review.nextFrame':'Next frame',
    'review.speed':'Speed','review.scale':'Size','review.large':'Large','review.game':'Gameplay','review.far':'Far','review.copy':'Copy QA reference','review.copied':'Copied',
    'review.ref':'QA reference','review.timeline':'Animation timeline','review.bib':'Bib number','review.anchors':'Anchors','review.time':'{{time}} / {{duration}} ms','review.frame':'Frame {{frame}}','review.stage':'Stage {{stage}}',
    'review.illustrated':'Full-body illustration','review.action.fast_run':'Fast run','review.action.lane_left':'Change lane left','review.action.lane_right':'Change lane right','review.pilot':'Current pilot','review.fallback':'Retained fallback atlas','review.atlas':'Current atlas','review.allModes':'All modes','review.normal':'Normal','review.fever':'Fever','review.inferno':'Inferno',
    'review.dir.front':'Forward','review.dir.left':'Left','review.dir.right':'Right',
    'review.action.run':'Run','review.action.lane_change':'Lane transition','review.action.reach':'Reach (450 ms review hold)','review.action.catch':'Catch / thanks',
    'review.action.fever':'Fever catch','review.action.inferno':'Inferno catch','review.action.miss':'Miss / recovery',
    'review.action.receive_supply':'Receive supply','review.action.thanks':'Thanks','review.action.pain':'Pain','review.action.surprise':'Surprise','review.action.disappointment':'Disappointment','review.action.cheer':'Cheer','review.action.selected':'Selected',
    'review.note':'Review only. No race, score or game-state changes. Pilot clips and retained atlas clips are labelled separately.'
  };
  const zh={
    'review.background':'背景','review.neutral':'中性','review.shadow':'阴影','review.cast':'投影与接触影','review.legacy':'仅接触影','review.off':'关闭','review.open':'动画审查','review.help':'勾选框控制比赛人物选择。点击人物头像或姓名，查看全部动画。',
    'review.title':'动画审查 · {{name}}','review.close':'返回人物选择','review.sequence':'动作序列','review.all':'播放全部','review.single':'循环当前序列',
    'review.play':'播放','review.pause':'暂停','review.prev':'上一序列','review.next':'下一序列','review.backFrame':'上一帧','review.nextFrame':'下一帧',
    'review.speed':'速度','review.scale':'尺寸','review.large':'放大','review.game':'游戏尺寸','review.far':'远处','review.copy':'复制 QA 编号','review.copied':'已复制',
    'review.ref':'QA 编号','review.timeline':'动画时间轴','review.bib':'号码牌','review.anchors':'定位点','review.time':'{{time}} / {{duration}} 毫秒','review.frame':'第 {{frame}} 帧','review.stage':'阶段 {{stage}}',
    'review.illustrated':'全身插画','review.action.fast_run':'加速跑','review.action.lane_left':'左换道','review.action.lane_right':'右换道','review.pilot':'当前专用动画','review.fallback':'保留的备用图集','review.atlas':'当前图集','review.allModes':'全部模式','review.normal':'普通','review.fever':'Fever','review.inferno':'Inferno',
    'review.dir.front':'正向','review.dir.left':'向左','review.dir.right':'向右',
    'review.action.run':'跑步','review.action.lane_change':'完整换道过程','review.action.reach':'伸手（审查时展示 450ms）','review.action.catch':'接住并感谢',
    'review.action.fever':'Fever 接住','review.action.inferno':'Inferno 接住','review.action.miss':'受击与恢复',
    'review.action.receive_supply':'接收补给','review.action.thanks':'感谢','review.action.pain':'疼痛','review.action.surprise':'惊讶','review.action.disappointment':'失望','review.action.cheer':'欢呼','review.action.selected':'被选中',
    'review.note':'仅用于审查，不启动比赛，不影响成绩或游戏状态。专用动画与备用图集分别标记。'
  };
  root.SnackDashRunnerReviewLabels={'en-GB':en,'zh-Hans':zh};
  root.SnackDashCreateRunnerReview=function({$,tr,render,manifest}){
    const dlg=$('runnerReviewDialog'),select=$('runnerReviewSequence'),canvas=$('runnerReviewCanvas'),g=canvas.getContext('2d');
    let list=[],at=0,t=0,playing=false,all=true,raf=0,last=null,actor=null,opener=null;
    const speed=$('runnerReviewSpeed'),scale=$('runnerReviewScale'),seek=$('runnerReviewSeek'),ref=$('runnerReviewRef');
    const current=()=>list[at];
    function label(s){
      const actionKey='review.action.'+s.action,modeKey='review.'+(s.mode==='all'?'allModes':s.mode);
      const action=en[actionKey]?tr(actionKey):s.action,mode=en[modeKey]?tr(modeKey):s.mode;
      const chain=s.kind==='chain'?' · '+s.parts.map(p=>p.sequence.action).join(' → '):s.kind==='illustrated'&&s.parts.length>1?' · '+s.parts.map(p=>p.name).join(' → '):'';
      return s.number+' · '+action+chain+(s.direction?' / '+tr('review.dir.'+s.direction):'')+' · '+mode+' · '+tr('review.'+s.source)+(s.motions?.some(m=>m!=='default')?' ['+s.motions.join('/')+']':'');
    }
    function updateControls(){
      $('runnerReviewPlay').textContent=tr(playing?'review.pause':'review.play');
      $('runnerReviewAll').setAttribute('aria-pressed',String(all));
      $('runnerReviewSingle').setAttribute('aria-pressed',String(!all));
      $('runnerReviewPrev').disabled=list.length<2;$('runnerReviewNext').disabled=list.length<2;
    }
    function draw(){
      if(!dlg.open||!current())return;
      const s=current(),pose=render.drawRunnerReview(g,actor.id,s,t,+scale.value,$('runnerReviewBib').checked,$('runnerReviewAnchors').checked,$('runnerReviewBackground').value,$('runnerReviewShadow').value);
      seek.value=t;
      $('runnerReviewTime').textContent=tr('review.time',{time:Math.round(t),duration:Math.round(R.displayDuration(s))});
      $('runnerReviewFrame').textContent=tr('review.frame',{frame:pose.index+1})+(pose.stage!=null?' · '+tr('review.stage',{stage:pose.stage+1}):'');
      ref.value=s.id+' · '+s.source+' · '+manifest.raceCityId+'/'+pose.lighting+' · '+$('runnerReviewBackground').value+' · '+$('runnerReviewShadow').value+' · '+pose.segment+' · frame '+(pose.index+1)+(pose.stage!=null?' · stage '+(pose.stage+1):'')+' · '+Math.round(pose.time)+' ms · '+(manifest.artRevision||'unversioned')+(manifest.sourceCommit?' · '+manifest.sourceCommit:'');
    }
    function selectIndex(i){
      at=(i+list.length)%list.length;t=0;last=null;
      select.value=current().id;seek.max=R.displayDuration(current());seek.value=0;
      $('runnerReviewClipTitle').textContent=label(current());
      draw();
    }
    function stop(){playing=false;last=null;if(raf)cancelAnimationFrame(raf);raf=0;updateControls()}
    function tick(now){
      raf=0;if(!dlg.open||!playing)return;
      if(last!==null){
        t+=Math.min(100,Math.max(0,now-last))*+speed.value;
        while(t>=R.displayDuration(current())){
          const rest=t-R.displayDuration(current());
          if(all)selectIndex(at+1);
          t=rest;
        }
      }
      last=now;draw();raf=requestAnimationFrame(tick);
    }
    function play(){
      if(!dlg.open||!current())return;
      if(t>=R.displayDuration(current()))t=0;
      if(!playing){playing=true;last=null;raf=requestAnimationFrame(tick)}
      updateControls();
    }
    function open(next,name,button){
      if(dlg.open)return;
      list=render.runnerReviewSequences(next);if(!list.length)return;
      actor=next;opener=button;at=0;t=0;all=true;stop();
      $('runnerReviewTitle').textContent=tr('review.title',{name});
      select.replaceChildren(...list.map(s=>{const option=document.createElement('option');option.value=s.id;option.textContent=label(s);return option}));
      dlg.showModal();selectIndex(0);play();
    }
    function close(){if(dlg.open){stop();dlg.close()}}
    dlg.addEventListener('close',()=>{stop();if(opener?.isConnected)opener.focus();opener=null});
    $('runnerReviewClose').addEventListener('click',close);
    $('runnerReviewPlay').addEventListener('click',()=>playing?stop():play());
    $('runnerReviewAll').addEventListener('click',()=>{all=true;play();updateControls()});
    $('runnerReviewSingle').addEventListener('click',()=>{all=false;play();updateControls()});
    select.addEventListener('change',()=>{all=false;selectIndex(list.findIndex(s=>s.id===select.value));updateControls()});
    $('runnerReviewPrev').addEventListener('click',()=>selectIndex(at-1));
    $('runnerReviewNext').addEventListener('click',()=>selectIndex(at+1));
    seek.addEventListener('input',()=>{stop();t=+seek.value;draw()});
    for(const [id,dir] of [['runnerReviewBackFrame',-1],['runnerReviewNextFrame',1]])$(id).addEventListener('click',()=>{stop();t=R.step(current(),t,dir);draw()});
    for(const id of ['runnerReviewScale','runnerReviewBib','runnerReviewAnchors','runnerReviewBackground','runnerReviewShadow'])$(id).addEventListener('change',draw);
    $('runnerReviewCopy').addEventListener('click',async()=>{
      const button=$('runnerReviewCopy'),value=ref.value;let copied=false;
      try{await navigator.clipboard.writeText(value);copied=true}catch(_){ref.focus();ref.select();try{copied=document.execCommand('copy')}catch(_){}}
      if(copied){button.textContent=tr('review.copied');setTimeout(()=>button.textContent=tr('review.copy'),1100)}
    });
    return {open,close};
  };
})(typeof window==='undefined'?globalThis:window);
