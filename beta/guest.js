// Shared beta URL. The organiser confirms parental permission offline.
(()=>{
  'use strict';
  const catalog=/* GUEST_FEATURES */ {};
  const profile=window.SnackProfile,el=id=>document.getElementById(id);
  const panel=el('guestPanel'),entry=el('guestEntry'),day=86400000;
  const t=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const key='sdGuest1:'+profile.id,queue=key+':out:',remove=key+':delete';
  // Discard legacy invitation fragments. They never grant consent.
  if(location.hash.startsWith('#child='))history.replaceState(history.state,'',location.pathname+location.search);
  let binding=false,choice=0;
  let run=null,paused=false,debug=false,member=false,hidden=document.hidden;
  let grant=null,lastVisit=-1,busy=false,failed=false;
  function get(k){try{return localStorage.getItem(k);}catch{return null;}}
  function set(k,value){
    try{if(value===null)localStorage.removeItem(k);else localStorage.setItem(k,value);return true;}
    catch{return false;}
  }
  function keys(){
    try{return Object.keys(localStorage).filter(k=>k.startsWith(queue)).sort();}
    catch{return [];}
  }
  function read(){
    try{
      const g=JSON.parse(get(key));
      if(g&&/^[\w-]{43}$/.test(g.token)&&Number.isSafeInteger(g.since)&&g.since+90*day>Date.now())return g;
    }catch{}
    return null;
  }
  function allowed(){
    return grant&&!member&&!debug&&profile.active()&&read()?.token===grant.token;
  }
  // A local "seen" flag suppresses reminders. Only a valid, separate grant permits collection.
  const seen=key+':seen';
  function render(message=''){
    const pending=get(remove),enabled=!!grant;
    entry.setAttribute('aria-checked',String(enabled));
    entry.textContent=t('Guest play stats','游客游玩统计');
    el('guestSetting').textContent=pending?t('Off · Deletion pending until online','已关闭，联网后继续删除记录'):
      member?t('Guest stats paused during cloud play','云端登录期间暂停游客统计'):
      grant?.child?t('Child retention · Tap to turn off','儿童留存统计已开启，点按可关闭'):
      enabled?t('Adult stats · Tap to turn off','成人统计已开启，点按可关闭'):
      t('Off · Optional','已关闭，自愿参加');
    el('guestLanguage').textContent=t('简体中文','English');
    el('guestBadge').textContent=t('SnackDash · Play stats','SnackDash · 游玩统计');
    el('guestTitle').textContent=enabled?t('Turn off play stats?','关闭游玩统计？'):
      t('Help us improve SnackDash!','帮助我们改进游戏！');
    el('guestInfo').textContent=enabled?
      t('Stop sharing and delete this player’s stats from the server? Your progress stays on this device.',
        '关闭后将删除服务器上当前档案的统计记录，保留本机进度。'):
      t('Adults can share levels, play time and return visits. For children we only count which days they play. Use a separate profile for each player.',
        '成人可分享关卡、游玩时长和回访情况。儿童只统计在哪些天开局。请每人使用独立档案。');
    el('guestMore').textContent=t('What gets saved?','查看记录内容与保存期限');
    el('guestData').textContent=t(
      'We use a random ID per profile, without names or contact details. For adults we record visits, round times, modes, levels, active time, progress, results and move counts. For children we store the child label, consent time and UTC play dates. Stats expire within 90 days. Offline reports retry for up to 7 days.',
      '每个档案使用随机编号，不收集姓名和联系方式。成人记录访问和开局时间、模式、关卡、前台时长、进度、结果及玩法次数。儿童记录儿童标记、授权时间和开局日期（UTC）。统计最多保留 90 天，离线最多补传 7 天。');
    el('guestNote').textContent=enabled?t('If offline, reconnect to finish deleting.','离线时会在重新联网后完成删除。'):
      t('Only a parent or guardian who agreed with the organiser may opt in for a child. Sharing is optional. Turn it off and delete stats in Profile.',
        '请由已与组织者线下确认的家长或监护人为孩子选择。无论是否参加都能完整游戏，可在个人设置中关闭并删除统计。');
    el('guestDetails').hidden=enabled;
    el('guestStatus').textContent=message||(pending||member&&!enabled?el('guestSetting').textContent:'');
    for(const id of ['guestYes','guestParent']){
      el(id).hidden=!!(enabled||member||debug||pending);
      el(id).disabled=binding;
    }
    el('guestYes').textContent=t('I’m an adult · Agree & play','我是成人，同意并开始');
    el('guestParent').textContent=t('I’m a parent or guardian · Agree for my child','我是家长，同意孩子参加统计');
    el('guestNo').hidden=!enabled;
    el('guestNo').textContent=t('Turn off and delete stats','关闭并删除统计');
    el('guestBack').textContent=enabled?t('Keep on','保持开启'):t('Play without sharing','不参加，直接开始');
  }
  function showChoice(){
    el('guestDetails').open=false;
    render();
    panel.showModal();
    panel.scrollTop=0;
  }
  function dismiss(){
    choice++;
    if(!grant&&profile.active())set(seen,'1');
    panel.close();
  }
  async function post(token,body){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const res=await fetch('/api/guest',{method:'POST',body,signal:controller.signal,keepalive:true,
        credentials:'omit',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}});
      return res.status;
    }catch{return 0;}
    finally{clearTimeout(timer);}
  }
  async function erasePending(){
    const token=get(remove);
    if(token&&await post(token,'{"op":"forget"}')===200&&token===get(remove)){
      set(remove,null);render();
    }
  }
  function forget(deletingProfile=false){
    const old=read();
    grant=run=null;lastVisit=-1;
    set(seen,deletingProfile?null:'1');
    set(key,null);
    for(const k of keys())set(k,null);
    if(old){
      if(!set(remove,old.token))void post(old.token,'{"op":"forget"}');
      else void erasePending();
    }
    render();
  }
  // One durable snapshot per round. A receipt only clears its exact payload.
  async function flush(){
    if(busy||!allowed())return;
    busy=true;
    try{
      for(const k of keys().slice(0,10)){
        if(!allowed())break;
        const body=get(k);
        if(!body)continue;
        try{
          const b=JSON.parse(body);
          if(grant.child?(b.op!=='childDay'||b.day<Math.floor(Date.now()/day)-7):(b.since!==grant.since||b.at<Date.now()-7*day)){set(k,null);continue;}
        }catch{set(k,null);continue;}
        const status=await post(grant.token,body);
        if(status!==200&&status!==403){failed=true;break;}
        if(get(k)===body)set(k,null);
        failed=false;
      }
    }finally{
      busy=false;
      if(!failed&&allowed()&&keys().length)setTimeout(flush,1300);
    }
  }
  function send(data){
    if(!allowed())return;
    const id=String(data.at)+'-'+(data.id||'visit');
    const items=keys();
    if(items.length>=80&&!get(queue+id))set(items[0],null);
    const body=JSON.stringify({...data,since:grant.since,adult:true,policy:1});
    if(set(queue+id,body))void flush();
    else void post(grant.token,body);
  }
  function visit(){
    const at=Date.now(),d=Math.floor(at/day);
    if(!hidden&&allowed()&&!grant.child&&d!==lastVisit){lastVisit=d;send({op:'visit',at});}
  }
  function tick(){
    if(!run)return;
    if(!allowed()){run=null;return;}
    const now=performance.now();
    if(!paused&&!hidden)run.ms+=Math.max(0,now-run.last);
    run.last=now;
  }
  // A feature reports one resolved decision at a time, never a raw throw or runner ID.
  function feature(name,{opportunity=false,attempt=false,trigger=false,choice=false}={}){
    if(run?.mode!=='tour'||!Object.hasOwn(catalog,name))return;
    const c=run.features[name]??={opportunities:0,attempts:0,triggers:0,choices:0,picks:0};
    if(!opportunity)return;
    c.opportunities++;
    if(attempt)c.attempts++;
    if(attempt&&trigger)c.triggers++;
    if(choice)c.choices++;
    if(choice&&attempt)c.picks++;
  }
  function launch(game,target){
    if(run?.mode!=='tour'||game!==run.game)return;
    // The supply and bib can change by impact time. Freeze the actual launch options.
    const targets=game.draft?.available?.(game);
    let repeat=false,fresh=false;
    for(const r of [...game.runners,...game.departing]){
      if(!game.onScreen(r)||r.bibGone)continue;
      if(r!==game.throwing?.invitation?.lead&&!targets?.has(r)&&
         !GameMath.matches(game.supplies.held.number,r.number))continue;
      if(r.successes>0)repeat=true;
      else fresh=true;
    }
    run.pending={opportunity:repeat,choice:repeat&&fresh,attempt:target.successes>0};
    if(game.draft)run.draft=game.draft.options(game,target);
  }
  function impact(game,yes,outcome,mega){
    if(run?.mode!=='tour'||game!==run.game)return;
    if(outcome.activated)run.heat.fever++;
    if(outcome.infernoActivated)run.heat.inferno++;
    if(mega||!run.pending)return;
    feature('multi_hit',{...run.pending,trigger:yes});
    if(run.draft){
      // Count each resolved throw once, even if a teammate left during the flight.
      const trigger=outcome.draftFactor>1;
      const decision=trigger&&!run.draft.attempt?{opportunity:true,attempt:true}:run.draft;
      feature('draft_link',{...decision,trigger});
      run.draft=null;
    }
    run.pending=null;
  }
  // One usable charge = one opportunity, even across many HUD repaints or a pause.
  function megaReady(game){
    if(run?.mode!=='tour'||game!==run.game)return;
    if(!game.mega.ready)run.ready=false;
    else if(!run.ready&&game.canCast()){
      run.ready=true;
      feature('mega_hit',{opportunity:true});
    }
  }
  function megaStart(game){
    if(run?.mode!=='tour'||game!==run.game)return;
    if(!run.ready)feature('mega_hit',{opportunity:true});
    run.ready=false;
    run.features.mega_hit.attempts++;
  }
  function megaEnd(game,shot){
    if(run?.mode!=='tour'||game!==run.game)return;
    if(!shot.targets.length)run.heat.empty++;
    else if(shot.miss)run.heat.invalid++;
    else{
      run.features.mega_hit.triggers++;
      if(shot.targets.length>=2)run.heat.multiple++;
    }
  }
  function progress(){
    const g=run.game;
    return {seconds:Math.max(0,Math.min(60,Math.floor(60-g.remaining))),
      hits:g.correct,misses:g.wrong,combo:g.maxCombo,heat:run.heat,features:run.features};
  }
  function snapshot(state='active'){
    tick();
    if(!run)return;
    const {id,mode,level,at,ms}=run;
    const cap={tour:60000,daily:3600000,endless:3600000,boss:600000,duel:120000}[mode];
    send({op:'round',id,mode,level,at,ms:Math.min(cap,Math.round(ms)),state,
      ...(mode==='tour'?{progress:progress()}:{})});
  }
  function end(state,mode){
    if(!run||(mode&&run.mode!==mode))return;
    snapshot(state);run=null;
  }
  function begin(mode,level=0,game=null){
    end('quit');
    if(!allowed()||!globalThis.crypto?.randomUUID)return;
    if(grant.child){
      const d=Math.floor(Date.now()/day);
      if(d!==lastVisit){
        const body=JSON.stringify({op:'childDay',day:d});
        lastVisit=d;
        if(set(queue+'day-'+d,body))void flush();
        else void post(grant.token,body);
      }
      return;
    }
    visit();paused=false;
    run={game,features:{},id:crypto.randomUUID(),mode,level,at:Date.now(),ms:0,last:performance.now()};
    if(mode==='tour'){
      run.heat={fever:0,inferno:0,multiple:0,empty:0,invalid:0};
      feature('multi_hit');feature('mega_hit');
      if(game?.draft)feature('draft_link');
    }
    snapshot();
  }
  function pause(value){snapshot();paused=value;}
  function visibility(value){
    if(value&&!hidden)snapshot();
    hidden=value;
    if(!value){
      if(run)run.last=performance.now();
      visit();void flush();
    }
  }
  window.SnackGuest={begin,end,pause,forget:()=>forget(true),feature,launch,impact,megaReady,megaStart,megaEnd,
    play(mode){if(run?.mode===mode)pause(false);else begin(mode);},
    member(value){if(value)end('quit');member=value;render();},
    debug(value){if(value)end('quit');debug=value;render();}};
  entry.onclick=showChoice;
  el('guestLanguage').onclick=()=>GameI18n.setLocale(t('zh-Hans','en-GB'));
  el('guestBack').onclick=dismiss;
  panel.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  el('guestYes').onclick=()=>agree(false);
  el('guestParent').onclick=()=>agree(true);
  async function agree(child){
    if(binding||!panel.open)return;
    if(!profile.active()||get(remove)||member||debug||read())return;
    if(!globalThis.crypto?.randomUUID)return render(t('This browser supports local play only.','当前浏览器仅支持本地游玩。'));
    const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+','-').replaceAll('/','_').slice(0,43);
    const since=Date.now();
    if(child){
      const request=++choice;
      binding=true;render();
      const status=await post(token,JSON.stringify({op:'bindChild',guardian:true,policy:2,since}));
      binding=false;
      if(!panel.open||request!==choice||!profile.active()||read()||member||debug||get(remove)){
        if(status===200)void post(token,'{"op":"forget"}');
        render();return;
      }
      if(status!==200)return render(t('Sharing is off. Check your connection and retry, or play without sharing.',
        '统计未开启。请检查网络后重试，或选择不参加直接开始。'));
    }
    if(!set(key,JSON.stringify({token,since,child}))){
      if(child)void post(token,'{"op":"forget"}');
      return render(t('Storage unavailable','本地存储不可用'));
    }
    grant=read();
    if(!grant)return render(t('Storage unavailable','本地存储不可用'));
    set(seen,'1');render();visit();panel.close();
  }
  el('guestNo').onclick=()=>{
    if(grant&&profile.active()&&grant.token===read()?.token)forget();
    panel.close();
  };
  GameI18n.subscribe(()=>render());
  document.addEventListener('visibilitychange',()=>visibility(document.hidden));
  addEventListener('pagehide',()=>visibility(true));
  addEventListener('pageshow',()=>visibility(document.hidden));
  addEventListener('storage',e=>{
    if(e.key===key||profile.sessionChange(e.key)==='profile'){
      run=null;grant=profile.active()?read():null;lastVisit=-1;
      if(panel.open)panel.close();
      render();
    }else if(e.key===seen&&e.newValue&&panel.open)panel.close();
    else if(e.key===remove)render();
  });
  addEventListener('online',()=>{void erasePending();void flush();});
  setInterval(()=>{
    if(grant&&!read()){run=grant=null;set(key,null);for(const k of keys())set(k,null);render();}
    if(get(remove))void erasePending();
    if(!hidden&&allowed()){visit();if(run&&!paused)snapshot();else void flush();}
  },15000);
  grant=read();
  // Existing opt-ins survive the upgrade. Expired opt-ins never silently renew.
  if((get(key)||get(remove))&&!get(seen))set(seen,'1');
  if(!grant){set(key,null);for(const k of keys())set(k,null);}
  render();void erasePending();visit();void flush();
  if(!grant&&!get(seen)&&!get(remove)&&profile.active())showChoice();
})();
