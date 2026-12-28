// Optional standalone beta only. No invite, profile name, account ID or device fields.
(()=>{
  'use strict';
  const catalog=/* GUEST_FEATURES */ {};
  const profile=window.SnackProfile,el=id=>document.getElementById(id);
  const panel=el('guestPanel'),entry=el('guestEntry'),day=86400000;
  const t=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const key='sdGuest1:'+profile.id,queue=key+':out:',remove=key+':delete';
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
  function render(message=''){
    entry.textContent=t('Play study','游玩统计')+(grant?' ✓':'');
    el('guestTitle').textContent=t('Guest play study','游客游玩统计');
    el('guestInfo').textContent=t(
      'Optional, adults only. For this local player we store a random ID, visit and start times, mode, level, active time, outcome, game progress and counts of rule opportunities, attempts and triggers to measure play and return visits for up to 90 days. Offline reports retry for 7 days. Do not opt in on a shared child profile. Withdraw here to delete the records. You can play either way.',
      '仅限成年人自愿参加。只为本机当前档案生成随机编号，记录访问与开局时间、模式、关卡、前台时长、结果、关卡进度及规则机会、尝试和触发次数，用于统计游玩及留存，最长保留 90 天。离线记录最多补传 7 天。与孩子共用的档案请勿开启。可在此撤回并删除记录，不影响游戏。');
    el('guestStatus').textContent=message||(get(remove)?t('Deletion pending. Reconnect to retry.','等待联网删除。'):
      member?t('Paused while connected to cloud.','连接云端时暂停统计。'):
      grant?t('Enabled for this player.','当前档案已开启。'):t('Off by default.','默认关闭。'));
    el('guestYes').hidden=!!(grant||member||debug||get(remove));
    el('guestYes').textContent=t('I am 18+ and agree','我已满 18 岁，愿意参加');
    el('guestNo').hidden=!grant;
    el('guestNo').textContent=t('Withdraw and delete','撤回并删除记录');
    el('guestBack').textContent=grant?t('Close','关闭'):t('Continue without sharing','不参加，继续游戏');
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
  function forget(){
    const old=read();
    grant=run=null;lastVisit=-1;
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
          if(b.since!==grant.since||b.at<Date.now()-7*day){set(k,null);continue;}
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
    if(!hidden&&allowed()&&d!==lastVisit){lastVisit=d;send({op:'visit',at});}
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
    let repeat=false,fresh=false;
    for(const r of [...game.runners,...game.departing]){
      if(!game.onScreen(r)||!GameMath.matches(game.supplies.held.number,r.number))continue;
      if(r.successes>0)repeat=true;
      else fresh=true;
    }
    run.pending={opportunity:repeat,choice:repeat&&fresh,attempt:target.successes>0};
  }
  function impact(game,yes,outcome,mega){
    if(run?.mode!=='tour'||game!==run.game)return;
    if(outcome.activated)run.heat.fever++;
    if(outcome.infernoActivated)run.heat.inferno++;
    if(mega||!run.pending)return;
    feature('multi_hit',{...run.pending,trigger:yes});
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
    visit();paused=false;
    run={game,features:{},id:crypto.randomUUID(),mode,level,at:Date.now(),ms:0,last:performance.now()};
    if(mode==='tour'){
      run.heat={fever:0,inferno:0,multiple:0,empty:0,invalid:0};
      feature('multi_hit');feature('mega_hit');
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
  window.SnackGuest={begin,end,pause,forget,feature,launch,impact,megaReady,megaStart,megaEnd,
    play(mode){if(run?.mode===mode)pause(false);else begin(mode);},
    member(value){if(value)end('quit');member=value;render();},
    debug(value){if(value)end('quit');debug=value;render();}};
  entry.onclick=()=>{render();panel.showModal();};
  el('guestBack').onclick=()=>panel.close();
  el('guestYes').onclick=()=>{
    if(!profile.active()||get(remove)||member||debug||read())return;
    if(!globalThis.crypto?.randomUUID)return render(t('This browser supports local play only.','当前浏览器仅支持本地游玩。'));
    const token=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+','-').replaceAll('/','_').slice(0,43);
    if(!set(key,JSON.stringify({token,since:Date.now()})))return render(t('Storage unavailable','本地存储不可用'));
    grant=read();render();visit();panel.close();
  };
  el('guestNo').onclick=forget;
  el('languageSelect').addEventListener('change',()=>setTimeout(()=>render(),0));
  document.addEventListener('visibilitychange',()=>visibility(document.hidden));
  addEventListener('pagehide',()=>visibility(true));
  addEventListener('pageshow',()=>visibility(document.hidden));
  addEventListener('storage',e=>{
    if(e.key===key||profile.sessionChange(e.key)==='profile'){
      run=null;grant=profile.active()?read():null;lastVisit=-1;render();
    }
  });
  addEventListener('online',()=>{void erasePending();void flush();});
  setInterval(()=>{
    if(grant&&!read()){run=grant=null;set(key,null);for(const k of keys())set(k,null);render();}
    if(get(remove))void erasePending();
    if(!hidden&&allowed()){visit();if(run&&!paused)snapshot();else void flush();}
  },15000);
  grant=read();
  if(!grant){set(key,null);for(const k of keys())set(k,null);}
  render();void erasePending();visit();void flush();
})();
