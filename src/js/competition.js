// Opt-in competition transport. No endpoint, credential, disk queue or automatic
// connection. A trusted adapter prepares a challenge before a player presses Play.
(function(root){
  'use strict';
  function create(profile,build){
    const production=root.SnackCapabilities.standardTour(build);
    const o=build.options||{};
    let session=null,access=()=>{};
    function disconnect(){
      const old=session;
      session=null;
      old?.controller?.abort();
      old?.lookup?.abort();
      if(old?.weekly)access(false);
    }
    function revoke(){
      disconnect();
      return profile.competition?.invalidate()===true;
    }
    function allowed(s){
      if(!s||s!==session)return false;
      try{
        if(profile.active() && profile.competition?.revision()===s.revision && root.SnackCapabilities.resolve(s.policy(),true).publicBoard)return true;
      }catch(_){}
      disconnect();
      return false;
    }
    function connect(grant){
      disconnect();
      if(!production||grant?.profile!==profile||grant.confirmed!==true||
        typeof grant.policy!=='function'||typeof grant.request!=='function')return false;
      const revision=profile.competition?.revision();
      if(profile.competition&&(!Number.isSafeInteger(revision)||revision<0))return false;
      session={revision,policy:grant.policy,request:grant.request,state:'idle',weekly:grant.weekly===true};
      if(!allowed(session))return false;
      if(session.weekly)access(true);
      return true;
    }
    async function call(s,body,slot='controller'){
      const controller=s[slot]=new AbortController();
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
        if(s[slot]===controller)s[slot]=null;
      }
    }
    async function lookup(body){
      const s=session;
      if(!allowed(s)||!s.weekly)return {status:'denied'};
      // Standings must never cancel or block a score submission.
      s.lookup?.abort();
      try{
        const reply=await call(s,body,'lookup');
        return allowed(s)?reply:{status:'denied'};
      }catch(_){return {status:'unavailable'};}
    }
    function cancelWeekly(){
      const s=session;
      if(!s)return;
      s.lookup?.abort();
      if(s.ranked && ['preparing','ready'].includes(s.state)){
        s.controller?.abort();
        s.ready=null;s.state='idle';
      }
    }
    async function prepare(level,ranked=false){
      const s=session;
      if(!allowed(s)||(ranked&&!s.weekly)||!Number.isInteger(level)||level<1||level>build.releasedCities*10||
        s.controller||s.pending||s.active)return false;
      s.ranked=ranked===true;
      s.ready=null;s.receipt=null;s.state='preparing';
      const start=performance.now();
      try{
        const c=await call(s,{op:s.ranked?'weeklyStart':'start',level});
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
        s.state=['denied','paused','limited'].includes(c?.status)?c.status:'local';
      }catch(_){if(s===session && s.state==='preparing')s.state='local';}
      return false;
    }
    function take(rules,opening,ranked=false){
      const s=session;
      if(!allowed(s))return rules;
      if(s.state==='preparing'){
        s.state='local';
        s.controller?.abort();
      }
      if(s.pending)return rules;
      const c=s.ready;
      s.ready=null;s.active=null;s.receipt=null;s.state='local';
      if(!c||ranked!==s.ranked||!rules.official||rules.debug||opening||c.level!==rules.level||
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
          if(s.ranked)s.last={id,level:tape.level,status:'verified'};
          s.receipt=Object.freeze({id,level:reply.level,score:reply.score});
          s.state='verified';s.pending=null;
          return true;
        }
        if(['conflict','quarantined','expired'].includes(reply.status)){
          if(s.ranked&&reply.status==='quarantined')s.last={id,level:tape.level,status:reply.status};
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
    const weekly=Object.freeze({
      board:(level=0,offset=0)=>lookup({op:'board',level,offset}),
      last:()=>allowed(session)&&session.last?{level:session.last.level,status:session.last.status}:null,
      appeal:()=>session?.last?lookup({op:'appeal',id:session.last.id}):Promise.resolve({status:'denied'}),
      prepare:level=>prepare(level,true),
      cancel:cancelWeekly
    });
    const api=Object.freeze({connect,disconnect,revoke,prepare:level=>prepare(level),retry,weekly,
      status:()=>allowed(session)?session.state:'local',
      receipt:()=>allowed(session)?session.receipt||null:null});
    return {api,take,abandon,finished,onAccess:listener=>{access=listener;}};
  }
  root.SnackCompetitionClient=Object.freeze({create});
})(globalThis);
