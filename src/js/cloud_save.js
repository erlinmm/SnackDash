// An authenticated provider supplies request(body, signal). The base game
// never starts an account session or loads a remote dependency.
(function(root){
  'use strict';
  const P=root.SnackCloudProgress;
  const label=x=>typeof x==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(x);
  function create(profile,build,onRestore=()=>{},uuid=()=>root.crypto.randomUUID()){
    const db=profile.cloud;
    const production=root.SnackCapabilities.standardTour(build);
    let session=null, state='local';
    function disconnect(reason='local'){
      const s=session;
      session=null;
      state=reason;
      if(s){clearTimeout(s.timer);s.controller?.abort();}
    }
    function unlink(){
      disconnect();
      const old=db.binding();
      if(old?.invalid)return false;
      return !old || (db.bind({account:old.account,generation:old.generation,
        linked:false,deleted:old.deleted===true})&&db.clear(db.pending()));
    }
    function authorized(s){
      if(!s || session!==s)return false;
      try{
        const b=db.binding();
        if(db.active() && b?.linked===true && b.key===s.key &&
          b.account===s.account && b.generation===s.generation &&
          root.SnackCapabilities.resolve(s.policy(),true).cloudSave)return true;
      }catch(_){}
      disconnect();
      return false;
    }
    async function call(s,body){
      if(!authorized(s))throw Error('inactive');
      const controller=s.controller=new AbortController();
      let timer;
      try{
        const result=await Promise.race([
          s.request({...body,account:s.account,generation:s.generation},controller.signal),
          new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('timeout'));},8000);})
        ]);
        if(!authorized(s))throw Error('inactive');
        if(result?.status==='deleted' && result.account===s.account && result.generation===s.generation){
          // A tombstone can arrive through read/write on a second device.
          // Retain provenance, never the sync key or outstanding upload IDs.
          const retired=db.bind({account:s.account,generation:s.generation,linked:false,deleted:true});
          const cleared=db.clear(db.pending());
          s.deleted=retired&&cleared;
          disconnect(s.deleted?'deleted':'cleanup-failed');
          throw Error('deleted');
        }
        if(result?.status==='denied'){disconnect('denied');throw Error('denied');}
        if(result?.status==='conflict')return null;
        if(result?.status!=='ok'||result.account!==s.account||result.generation!==s.generation||
           !Number.isSafeInteger(result.version)||result.version<0)throw Error('bad-reply');
        return {version:result.version,data:P.decode(result.data)};
      }finally{clearTimeout(timer);s.controller=null;}
    }
    function apply(remote){
      if(P.restore(profile,remote.data))onRestore();
    }
    async function sync(s){
      state='syncing';
      for(let attempt=0;attempt<4;attempt++){
        const remote=await call(s,{op:'read'});
        if(!remote||!authorized(s))continue;
        if(s.deleting)return false;
        apply(remote);
        const ids=db.pending().slice(0,50);
        const patch=P.delta(remote.data,P.snapshot(profile));
        if(!patch&&!ids.length)return true;
        const saved=await call(s,{op:'write',version:remote.version,patch,ids});
        if(!saved)continue; // optimistic conflict, fetch the new head and merge again
        if(!authorized(s))return false;
        if(saved.version<=remote.version || P.delta(saved.data,remote.data) ||
            (patch && P.delta(saved.data,P.merge(saved.data,patch))))throw Error('incomplete-write');
        apply(saved);
        if(!db.clear(ids))throw Error('local-save');
        // Five races trigger a flush. Once syncing, drain even a short final batch.
        if(db.pending().length)s.again=true;
        return true;
      }
      throw Error('conflict');
    }
    function flush(){
      const s=session;
      if(!authorized(s)||s.deleting)return Promise.resolve(false);
      if(s.busy){s.again=true;return s.busy;}
      clearTimeout(s.timer);s.timer=null;
      s.busy=(async()=>{
        try{
          do{
            s.again=false;
            if(!await sync(s)||!authorized(s))return false;
          }while(s.again);
          state='synced';s.retry=1000;
          return true;
        }catch(e){
          if(session===s){
            if(['invalid-progress','bad-reply','incomplete-write'].includes(e.message))disconnect('invalid');
            else{
              state='pending';
              s.timer=setTimeout(flush,s.retry);
              s.retry=Math.min(60000,s.retry*2);
            }
          }
          return false;
        }finally{s.busy=null;}
      })();
      return s.busy;
    }
    function connect(grant){
      disconnect();
      try{
        if(!production||grant?.profile!==profile||grant.confirmed!==true||!db.active()||
           !label(grant.account)||!Number.isSafeInteger(grant.generation)||grant.generation<1||
           typeof grant.request!=='function'||!root.SnackCapabilities.resolve(grant.policy(),true).cloudSave)
          return false;
        const {account,generation,policy,request}=grant, old=db.binding();
        // An unlinked profile retains provenance. Use an empty slot for a different account.
        if(old&&(old.account!==account||old.generation!==generation))return false;
        if(old?.deleted){state='deleted';return false;}
        const key=old?.linked?old.key:uuid();
        if(!label(key))return false;
        if(!db.bind({account,generation,key,linked:true}))return false;
        session={account,generation,key,request,policy,retry:1000,seen:new WeakSet()};
        return flush();
      }catch(_){disconnect();return false;}
    }
    function finished(run,reward=false){
      const s=session;
      if(!authorized(s)||s.deleting||!run.rules.official||run.endless||run.rules.rulesVersion!==P.rules||s.seen.has(run))return;
      s.seen.add(run);
      try{
        if(!db.queue(uuid()))throw Error('local-save');
        state='pending';
        if(reward||(!s.timer&&db.pending().length>=5))void flush();
      }catch(_){state='pending';}
    }
    async function removeCloud(confirmed){
      const s=session;
      if(confirmed!==true||!authorized(s)||s.deleting)return false;
      s.deleting=true;
      clearTimeout(s.timer);
      if(s.busy)await s.busy;
      if(!authorized(s))return false;
      clearTimeout(s.timer);
      try{
        await call(s,{op:'delete'});
      }catch(_){
        if(s.deleted)return true;
      }
      if(session===s)disconnect('delete-unconfirmed');
      return false;
    }
    return Object.freeze({connect,disconnect:()=>disconnect(),unlink,removeCloud,flush,finished,status:()=>state});
  }
  root.SnackCloud=Object.freeze({create});
})(globalThis);
