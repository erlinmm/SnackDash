// Loaded only by the standalone beta build. No script or API call on Pages.
(()=>{
  'use strict';
  const profile=window.SnackProfile,cloud=window.SnackCloudSave,research=window.SnackResearch;
  const competition=window.SnackCompetition,el=id=>document.getElementById(id);
  const translate=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const dialog=el('betaDialog'),entry=el('betaBtn'),login=el('betaLogin'),manage=el('betaManage');
  const notice=el('betaStatus'),pass=el('betaPass'),adult=el('betaAdult');
  const scopes=['cloudSave','telemetry','publicBoard'];
  let current=null,expiry,pending=false,revision=0;
  function render(message=''){
    login.hidden=!!current;
    manage.hidden=!current;
    entry.textContent=current?translate('Beta connected','公测已连接'):translate('Cloud beta · optional','公测云服务 · 可选');
    el('betaSync').hidden=!current?.grants.cloudSave;
    const labels=scopes.filter(k=>current?.grants[k]).map(k=>el('label-'+k).textContent);
    el('betaGrants').textContent=labels.join(' · ')||translate('Manage data only','仅管理数据');
    notice.textContent=message;
  }
  function reset(){
    pass.value='';adult.checked=false;
    for(const k of scopes)el('beta-'+k).checked=false;
    el('betaScope').value='';
  }
  function disconnect(message){
    revision++;
    clearTimeout(expiry);
    current=null;
    window.SnackGuest?.member(false);
    cloud.disconnect();research.disconnect();competition.disconnect();
    reset();render(message);
  }
  async function send(route,body,s,signal){
    const headers={'Content-Type':'application/json'};
    if(s)headers.Authorization='Bearer '+s.token;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    const abort=()=>controller.abort();
    signal?.addEventListener('abort',abort,{once:true});
    try{
      if(signal?.aborted)throw Error();
      const response=await fetch('/api/'+route,{method:'POST',headers,body:JSON.stringify(body),
        cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
      if(response.status===403&&s&&s===current)disconnect(translate('Sign in again.','请重新连接。'));
      if(!response.ok)throw Error();
      return await response.json();
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
    }
  }
  function end(message){
    const s=current;
    disconnect(message);
    if(s)void send('logout',{},s).catch(()=>{});
  }
  const failed=()=>translate('Check your pass and connection. Local play is still available.',
    '请检查邀请码和网络，仍可本地游玩。');
  async function busy(fn){
    if(pending)return;
    pending=true;
    for(const node of dialog.querySelectorAll('button,input,select'))node.disabled=true;
    notice.textContent=translate('Connecting…','连接中…');
    try{await fn();}catch{notice.textContent=failed();}
    finally{
      pending=false;
      for(const node of dialog.querySelectorAll('button,input,select'))node.disabled=false;
    }
  }
  const synced=ok=>ok?translate('Progress synced.','进度已同步。'):
    translate('Sync incomplete. Check your connection or try an unused local player.','进度未同步。请检查网络或选择未绑定的本地玩家。');
  el('betaConnect').onclick=()=>busy(async()=>{
    if(!adult.checked||!pass.value.trim()||!profile.active()){
      notice.textContent=translate('Enter your pass and confirm adult eligibility.','请输入邀请码并确认符合成人测试条件。');
      return;
    }
    const start=revision;
    const grants=Object.fromEntries(scopes.map(k=>[k,el('beta-'+k).checked]));
    const code=pass.value.trim();pass.value='';
    const s=await send('login',{pass:code,adult:true,grants,policy:1});
    if(s.status==='paused'||s.status==='retired'){
      notice.textContent=translate('A selected service is closed. Uncheck it and retry.','所选服务已关闭或存档已删除，请取消勾选后再试。');
      return;
    }
    if(s.status!=='ok')throw Error();
    if(start!==revision||!dialog.open||!profile.active()){
      void send('logout',{},s).catch(()=>{});return;
    }
    current=s;
    window.SnackGuest?.member(true);
    reset();render();
    expiry=setTimeout(()=>end(translate('Session expired.','会话已到期。')),s.ttl);
    const policy=()=>s===current&&profile.active()?{audience:'adult',consent:grants,
      audiencePolicy:grants,region:grants,platform:grants}:{};
    const request=route=>(body,signal)=>{
      if(s!==current||!profile.active())throw Error();
      return send(route,body,s,signal);
    };
    const grant={profile,policy,confirmed:true};
    try{
      if(grants.cloudSave){
        const ok=await cloud.connect({...grant,request:request('sync'),account:s.account,generation:s.generation});
        if(s!==current)return;
        if(!ok)return end(synced(false));
      }
      if(grants.telemetry&&!research.connect({...grant,environment:s.environment,binding:s.binding,
        queueDays:7,version:'b1',region:'unspecified',channel:'beta',
        write:SnackRetention.playFabWriter(request('events'))}))throw Error();
      if(grants.publicBoard&&!competition.connect({...grant,weekly:true,request:request('scores')}))throw Error();
      render(grants.cloudSave?synced(true):translate('Connected.','已连接。'));
    }catch{end(failed());}
  });
  el('betaSync').onclick=()=>busy(async()=>{const s=current,ok=await cloud.flush();if(s===current)render(synced(ok));});
  el('betaExit').onclick=()=>end(translate('Disconnected on this device.','本机已断开。'));
  el('betaErase').onclick=()=>{
    const scope=el('betaScope').value,s=current;
    if(!scope||!s||!confirm(translate('Permanently delete the selected server data and end all sessions? Local progress stays.',
      '永久删除所选服务器数据并中断所有会话？本地游戏进度会保留。')))return;
    void busy(async()=>{
      try{
        const result=await send('erase',{scope,confirm:true},s);
        if(result.status!=='deleted')throw Error();
        if(s!==current)return;
        let clean=true;
        if((scope==='all'||scope==='cloudSave')&&s.account&&profile.cloud.binding()?.account===s.account)
          clean=cloud.unlink()&&clean;
        if((scope==='all'||scope==='telemetry')&&s.grants.telemetry)clean=research.revoke()&&clean;
        if((scope==='all'||scope==='publicBoard')&&s.grants.publicBoard)clean=competition.revoke()&&clean;
        disconnect(clean?translate('Server data deleted. Local progress kept.','服务器数据已删除，本地进度保留。'):
          translate('Server data deleted. Local cleanup incomplete.','服务器数据已删除，本机清理未完成。'));
      }catch{end(translate('Deletion unconfirmed. Reconnect to check or contact the organiser.',
        '删除尚未确认，请重新连接检查或联系公测组织者。'));}
    });
  };
  entry.onclick=()=>{
    for(const node of dialog.querySelectorAll('[data-zh]'))node.textContent=translate(node.dataset.en,node.dataset.zh);
    render();dialog.showModal();
  };
  for(const node of dialog.querySelectorAll('[data-zh]'))node.dataset.en=node.textContent;
  el('betaClose').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(pending)e.preventDefault();});
  dialog.onclose=reset;
  window.addEventListener('storage',e=>{if(profile.sessionChange(e.key))end();});
  window.addEventListener('pagehide',()=>end());
  render();
})();
