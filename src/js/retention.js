// Inert until the account layer supplies an approved, profile-bound session.
// No account discovery, network bootstrap, identifiers or guest event backlog.
(function(root){
  'use strict';
  const DAY=86400000, LIMIT=256;
  const names=new Set(['open','start','throw','followup','finish']);
  const label=x=>typeof x==='string' && /^[a-zA-Z0-9_.-]{1,64}$/.test(x);
  function create(profile,build,clock=Date.now,uuid=()=>root.crypto.randomUUID()){
    const queue=profile.retention;
    const production=root.SnackCapabilities.standardTour(build);
    let session=null, timer, runs=new WeakMap();
    function disconnect(){
      clearTimeout(timer);timer=null;
      const previous=session;
      session=null;
      runs=new WeakMap();
      previous?.controller?.abort();
    }
    function revoke(){
      disconnect();
      let ok=queue.invalidate();
      for(const row of queue.pending())if(!queue.remove(row.key))ok=false;
      return ok;
    }
    function allowed(s){
      if(!s || session!==s)return false;
      try{
        if(queue.active() && s.revision===queue.revision()){
          const policy=s.policy();
          if(root.SnackCapabilities.resolve(policy,true).telemetry){s.granted=true;return true;}
          if(s.granted&&policy?.consent?.telemetry===false){revoke();return false;}
        }
      }catch(_){}
      disconnect();
      return false;
    }
    function schedule(s,delay){
      if(session!==s || s.busy || timer!=null)return;
      timer=setTimeout(flush,delay);
    }
    function pending(s){
      const valid=[];
      for(const {key,value} of queue.pending()){
        const p=value?.event;
        if(value?.binding!==s.binding || value.revision!==s.revision ||
           !Number.isSafeInteger(value.expiresAt)||value.expiresAt<=clock()||!p || p.id!==key || !names.has(p.kind) ||
           p.environment!==s.tags.environment || ![p.version,p.channel,p.region,key].every(label) ||
           (p.kind!=='open' && (!label(p.race)||!Number.isInteger(p.level)||p.level<1||p.level>100)) ||
           !Number.isSafeInteger(p.at) || p.at<clock()-s.ttl || p.at>clock()+300000){
          queue.remove(key);
          continue;
        }
        valid.push(p);
      }
      return valid.sort((a,b)=>a.at-b.at);
    }
    async function flush(){
      clearTimeout(timer);
      timer=null;
      const s=session;
      if(!allowed(s)||s.busy)return;
      s.busy=true;
      let timeout,delay=null;
      try{
        const batch=pending(s).slice(0,10);
        if(!batch.length)return;
        const controller=s.controller=new AbortController();
        const request={Events:batch.map(p=>({
          EventNamespace:'custom.snackdash',Name:'tour_'+p.kind,
          OriginalId:p.id,OriginalTimestamp:new Date(p.at).toISOString(),Payload:{schema:1,id:p.id,kind:p.kind,at:p.at,
            version:p.version,channel:p.channel,region:p.region,environment:p.environment,
            race:p.kind==='open'?undefined:p.race,level:p.kind==='open'?undefined:p.level}
        }))};
        const result=await Promise.race([
          s.write(request,controller.signal),
          new Promise((_,reject)=>{timeout=setTimeout(()=>{controller.abort();reject(Error('Timeout'));},8000);})
        ]);
        if(!allowed(s))return;
        const ids=result?.AssignedEventIds;
        if(ids==null ? result?.accepted!==true : (!Array.isArray(ids)||ids.length!==batch.length||!ids.every(id=>typeof id==='string'&&id.trim().length>0)))throw Error('Missing receipt');
        for(const p of batch)if(!queue.remove(p.id))throw Error('Cannot acknowledge');
        s.retry=1000;
        if(batch.length===10)delay=100;
      }catch(_){
        delay=s.retry;
        s.retry=Math.min(60000,s.retry*2);
      }finally{
        clearTimeout(timeout);
        s.busy=false;
        if(session===s && (delay!==null || s.dirty))schedule(s,delay??500);
        s.dirty=false;
      }
    }
    function emit(kind,run){
      const s=session;
      if(!allowed(s))return false;
      try{
        const event={...s.tags,id:uuid(),kind,at:clock(),race:run?.id,level:run?.level};
        const rows=pending(s);
        if(rows.length>=LIMIT){
          const old=rows.find(p=>p.kind!=='open' && p.kind!=='throw')||rows[0];
          if(!queue.remove(old.id))return false;
        }
        if(!queue.add(event.id,{binding:s.binding,revision:s.revision,expiresAt:event.at+s.ttl,event}))return false;
        if(s.busy)s.dirty=true;
        else schedule(s,500);
        return true;
      }catch(_){return false;}
    }
    function connect(grant){
      disconnect();
      try{
        if(!production || grant.profile!==profile || !label(grant.binding) ||
           typeof grant.write!=='function' || !['test','live'].includes(grant.environment) ||
           ![grant.version,grant.channel,grant.region].every(label) ||
           !Number.isInteger(grant.queueDays)||grant.queueDays<1||grant.queueDays>31)return false;
        const {environment,version,channel,region,policy,write}=grant;
        const revision=queue.revision();
        if(!Number.isSafeInteger(revision)||revision<0)return false;
        session={policy,write,revision,binding:environment+':'+grant.binding,ttl:grant.queueDays*DAY,
          tags:{environment,version,channel,region},retry:1000};
        if(emit('open'))return true;
      }catch(_){}
      disconnect();
      return false;
    }
    function start(game){
      if(!session || !game.rules.official || game.endless || runs.has(game))return;
      try{
        const run={id:uuid(),level:game.rules.level};
        if(emit('start',run))runs.set(game,run);
      }catch(_){}
    }
    function action(game,followup){
      const run=runs.get(game);
      if(!run)return;
      const day=Math.floor(clock()/DAY);
      if(run.day!==day && emit('throw',run))run.day=day;
      if(followup && !run.followup)run.followup=emit('followup',run);
    }
    function finish(game){
      const run=runs.get(game);
      if(run)emit('finish',run);
      runs.delete(game);
    }
    return Object.freeze({connect,disconnect,revoke,start,action,finish,flush});
  }
  // A session-scoped transport must handle authentication and validate the
  // PlayFab response. Telemetry success does not always include event IDs.
  function playFabWriter(send){
    return async(request,signal)=>{
      const response=await send(request,signal);
      if(response?.code!==200 || response.status!=='OK' || !response.data || typeof response.data!=='object' || Array.isArray(response.data))throw Error('Telemetry rejected');
      return {accepted:true,AssignedEventIds:response.data.AssignedEventIds};
    };
  }
  root.SnackRetention=Object.freeze({create,playFabWriter});
})(globalThis);
