// Opt-in competition transport. No endpoint, credential, disk queue or automatic
// connection. A trusted adapter prepares a challenge before a player presses Play.
(function(root){
  'use strict';
  function create(profile,build){
    const o=build.options||{};
    const production=build.profile==='production'&&!build.debug&&!build.namespace&&
      o.mode==='tour'&&o.bufferInput!==false&&!o.tutorial&&!o.difficulty&&!o.curveV2&&!o.stamps;
    let session=null;
    function disconnect(){
      const old=session;
      session=null;
      old?.controller?.abort();
    }
    function allowed(s){
      if(!s||s!==session)return false;
      try{
        if(profile.active() && root.SnackCapabilities.resolve(s.policy(),true).publicBoard)return true;
      }catch(_){}
      disconnect();
      return false;
    }
    function connect(grant){
      disconnect();
      if(!production||grant?.profile!==profile||grant.confirmed!==true||
        typeof grant.policy!=='function'||typeof grant.request!=='function')return false;
      session={policy:grant.policy,request:grant.request,state:'idle'};
      return allowed(session);
    }
    async function call(s,body){
      const controller=s.controller=new AbortController();
      let timeout;
      try{
        return await Promise.race([
          s.request(body,controller.signal),
          new Promise((_,reject)=>{
            const fail=()=>reject(Error('cancelled'));
            controller.signal.addEventListener('abort',fail,{once:true});
            timeout=setTimeout(()=>controller.abort(),8000);
          })
        ]);
      }finally{
        clearTimeout(timeout);
        if(s.controller===controller)s.controller=null;
      }
    }
    async function prepare(level){
      const s=session;
      if(!allowed(s)||!Number.isInteger(level)||level<1||level>build.releasedCities*10||
        s.controller||s.pending||s.active)return false;
      s.ready=null;s.receipt=null;s.state='preparing';
      const start=performance.now();
      try{
        const c=await call(s,{op:'start',level});
        if(!allowed(s)||s.state!=='preparing')return false;
        const rules=root.SnackRules.snapshot(level,0,build,false,o);
        if(c?.status==='ready'&&typeof c.id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(c.id)&&
          c.version===root.SnackReplay.version&&c.level===level&&c.opening===false&&
          c.rulesVersion===rules.rulesVersion&&c.bufferInput===rules.bufferInput&&
          Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff&&
          Number.isInteger(c.ttlMs)&&c.ttlMs>61500&&c.ttlMs<=600000){
          s.ready={id:c.id,level,seed:c.seed,deadline:start+c.ttlMs};
          s.state='ready';
          return true;
        }
        s.state=c?.status==='denied'?'denied':'local';
      }catch(_){if(s===session && s.state==='preparing')s.state='local';}
      return false;
    }
    function take(rules,opening){
      const s=session;
      if(!allowed(s))return rules;
      if(s.state==='preparing'){
        s.state='local';
        s.controller?.abort();
      }
      if(s.pending)return rules;
      const c=s.ready;
      s.ready=null;s.active=null;s.receipt=null;s.state='local';
      if(!c||!rules.official||rules.debug||opening||c.level!==rules.level||
         performance.now()+61500>=c.deadline)return rules;
      s.active=Object.freeze({...rules,seed:c.seed,challengeId:c.id});
      s.state='playing';
      return s.active;
    }
    function abandon(){
      if(session?.active){session.active=null;session.state='local';}
    }
    async function retry(){
      const s=session;
      if(!allowed(s)||!s.pending||s.controller)return false;
      s.state='submitting';
      const {id,tape}=s.pending;
      try{
        const reply=await call(s,s.pending);
        if(!allowed(s))return false;
        if(reply?.status==='denied'){
          s.state='denied';s.pending=null;return false;
        }
        if(reply?.id!==id)throw Error('wrong receipt');
        if(reply.status==='verified' && reply.level===tape.level &&
          Number.isSafeInteger(reply.score)&&reply.score===tape.result.score){
          s.receipt=Object.freeze({id,level:reply.level,score:reply.score});
          s.state='verified';s.pending=null;
          return true;
        }
        if(['conflict','quarantined','expired'].includes(reply.status)){
          s.state=reply.status;s.pending=null;return false;
        }
        throw Error('bad receipt');
      }catch(_){
        if(allowed(s))s.state='pending';
        return false;
      }
    }
    function finished(run){
      const s=session;
      if(!s?.active||s.active!==run.rules||!allowed(s))return;
      s.active=null;
      const tape=run.recorder?.export();
      if(!tape){s.state='local';return;}
      s.pending={op:'submit',id:run.rules.challengeId,tape};
      void retry();
    }
    const api=Object.freeze({connect,disconnect,prepare,retry,
      status:()=>allowed(session)?session.state:'local',
      receipt:()=>allowed(session)?session.receipt||null:null});
    return {api,take,abandon,finished};
  }
  root.SnackCompetitionClient=Object.freeze({create});
})(globalThis);
