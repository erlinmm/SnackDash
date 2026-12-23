/* Device settings are shared. Profile data belongs to a slot and deletion generation. */
(function(root){
  'use strict';
  const slots=['fox','panda','owl','cat'];
  const object=x=>x!==null && typeof x==='object' && !Array.isArray(x);
  const level=k=>/^(?:[1-9]\d?|100)$/.test(k);
  const validScore=n=>Number.isSafeInteger(n) && n>=0;
  const validCity=n=>Number.isInteger(n) && n>=1 && n<=10;
  function scores(raw){
    return Object.fromEntries(Object.entries(object(raw)?raw:{}).filter(([k,v])=>level(k)&&validScore(v)));
  }
  function validSave(d){
    return object(d) && (object(d.best) ?
      (!Object.keys(d.best).length || Object.keys(scores(d.best)).length>0) :
      (!('best' in d) && (validCity(d.unlockedCities)||typeof d.sound==='boolean')));
  }
  function history(d){
    const facts={}, swaps={};
    for(const [key,v] of Object.entries(d?.facts||{})){
      if(!/^\d{1,2}x\d{1,2}$/.test(key)||!object(v))continue;
      facts[key]={successes:validScore(v.successes)?v.successes:0,
        lastSuccessLevel:Number.isInteger(v.lastSuccessLevel)?v.lastSuccessLevel:-20,
        lastOfferedLevel:Number.isInteger(v.lastOfferedLevel)?v.lastOfferedLevel:-20};
    }
    for(const [k,v] of Object.entries(d?.swaps||{}))if(level(k)&&validScore(v))swaps[k]=v;
    return {facts,swaps};
  }
  function open(storage,namespace='',warn=()=>{}){
    const base=namespace+'snackDashSaveV3:';
    function read(k){
      try{return storage.getItem(k);}catch(_){warn();return null;}
    }
    function parse(k){
      try{return JSON.parse(read(k));}catch(_){return null;}
    }
    function write(k,value){
      try{
        storage.setItem(k,value);
        if(storage.getItem(k)!==value)throw Error('Readback failed');
        return true;
      }catch(_){warn();return false;}
    }
    function keys(prefix){
      const result=[];
      try{
        for(let i=0;i<storage.length;i++){
          const key=storage.key(i);
          if(key?.startsWith(prefix))result.push(key);
        }
      }catch(_){warn();}
      return result;
    }
    const chosen=read(base+'slot'), id=slots.includes(chosen)?chosen:slots[0];
    const marker=base+id+':generation', generation=read(marker)||'0';
    const prefix=base+id+':'+generation+':';
    const live=()=> (read(marker)||'0')===generation;
    const put=(k,v)=>live()?write(prefix+k,JSON.stringify(v)):(warn(),false);
    const get=k=>parse(prefix+k);
    const legacy=id==='fox' && generation==='0';
    function migrate(legacy){
      const v2=legacy && parse(namespace+'snackDashSaveV2');
      const v1=legacy && parse(namespace+'snackDashSaveV1');
      const d=validSave(v2)?v2:validSave(v1)?v1:{};
      return {version:3,best:scores(d.best),
        unlockedCities:validCity(d.unlockedCities)?d.unlockedCities:1,
        invitationsAcknowledged:Array.isArray(d.invitationsAcknowledged)?
          [...new Set(d.invitationsAcknowledged.filter(n=>validCity(n)&&n<10))]:[],
        selectedCity:validCity(d.selectedCity+1)?d.selectedCity:0,
        sound:d.sound!==false,
        practice:history(legacy && parse(namespace+'snackDashPracticeV1')),
        staff:legacy && read(namespace+'snackDashTokyoPreviewStaffV1')==='male'?'male':'female'};
    }
    const valid=d=>d?.version===3 && object(d.best) &&
      Object.keys(scores(d.best)).length===Object.keys(d.best).length &&
      validCity(d.unlockedCities) && validCity(d.selectedCity+1) &&
      Array.isArray(d.invitationsAcknowledged) && d.invitationsAcknowledged.every(n=>validCity(n)&&n<10) &&
      object(d.practice) && ['male','female'].includes(d.staff);
    let initial=get('snapshot');
    if(!valid(initial)){
      initial=get('shadow');
      if(!valid(initial))initial=migrate(legacy);
      // The old keys are read-only. Never activate an unverified shadow.
      if(put('shadow',initial) && valid(get('shadow')))put('snapshot',initial);
    }
    const settings=parse(base+'settings')||{};
    const device={contrast:settings.contrast===true,sound:typeof settings.sound==='boolean'?settings.sound:initial.sound!==false};
    if(!read(base+'settings') && live())write(base+'settings',JSON.stringify(device));
    const records='tour:classic-v1:';
    // Never switch, create or migrate inactive slots while reading a record.
    function recordsByLevel(){
      const players={}, owners=new Map();
      for(const slot of slots){
        const rev=read(base+slot+':generation')||'0';
        const path=base+slot+':'+rev+':';
        let snapshot=parse(path+'snapshot');
        if(!valid(snapshot))snapshot=parse(path+'shadow');
        if(!valid(snapshot) && slot==='fox' && rev==='0')snapshot=migrate(true);
        players[slot]=scores(snapshot?.best);
        owners.set(path+records,slot);
      }
      for(const key of keys(base)){
        const end=key.indexOf(records);
        if(end<0)continue;
        const owner=owners.get(key.slice(0,end+records.length));
        if(!owner)continue;
        const [kind,n,v]=key.slice(end+records.length).split(':');
        if((kind==='best'||kind==='score') && level(n) && validScore(+v))
          players[owner][n]=Math.max(players[owner][n]??0,+v);
      }
      const device={};
      for(const slot of slots)for(const [n,value] of Object.entries(players[slot])){
        if(!device[n]||device[n].score<value)device[n]={score:value,holder:slot};
      }
      return {mine:players[id],device};
    }
    function load(){
      const best=scores(initial.best), invitations=new Set(initial.invitationsAcknowledged);
      // Snapshots and legacy M1 best keys predate explicit passport records.
      const stamps=new Set(Object.keys(best).filter(k=>best[k]>=1000).map(Number));
      const regular=new Set(),collected=new Set();
      let unlockedCities=initial.unlockedCities;
      // Independent monotonic keys avoid lost updates between simultaneous tabs.
      for(const key of keys(prefix+records)){
        const [kind,n,value]=key.slice((prefix+records).length).split(':');
        if((kind==='best'||kind==='score') && level(n) && validScore(+value)){
          best[n]=Math.max(best[n]||0,+value);
          if(kind==='best' && +value>=1000)stamps.add(+n);
        }
        if(kind==='stamp' && level(n))stamps.add(+n);
        if(kind==='souvenir' && level(n))collected.add(+n);
        if(kind==='regular' && level(n) && +n<=10){
          regular.add(+n);
          collected.add(+n);
        }
        if(kind==='read' && validCity(+n) && +n<10)invitations.add(+n);
        if(kind==='open' && validCity(+n))unlockedCities=Math.max(unlockedCities,+n);
      }
      const city=get('city');
      // Score-based wins take precedence over Sakura-only passes. Their presence
      // dominates an older regular key, regardless of tab write order.
      const regularStamps=[...regular].filter(n=>!stamps.has(n)).sort((a,b)=>a-b);
      return {...device,best,souvenirs:[...collected].sort((a,b)=>a-b),regularStamps,stamps:[...stamps,...regularStamps].sort((a,b)=>a-b),
        selectedCity:validCity(city+1)&&city!==null?city:initial.selectedCity,
        unlockedCities,invitationsAcknowledged:[...invitations].sort((a,b)=>a-b)};
    }
    function save(d){
      if(!live()){warn();return false;}
      const current=load();
      let ok=true;
      for(const n of d.souvenirs||[])
        if(level(n) && !current.souvenirs.includes(n) && !put(records+'souvenir:'+n,true))ok=false;
      for(const n of d.stamps||[]){
        if(!level(n))continue;
        const regular=d.regularStamps?.includes(n);
        if(current.stamps.includes(n) && (regular || !current.regularStamps.includes(n)))continue;
        if(!put(records+(regular?'regular:':'stamp:')+n,true))ok=false;
      }
      for(const [k,v] of Object.entries(scores(d.best))){
        if(v<=(current.best[k]??-1))continue;
        if(!put(records+'score:'+k+':'+v,true)){ok=false;continue;}
        // Only remove strictly dominated entries after the higher value is durable.
        const start=prefix+records+'score:'+k+':';
        for(const old of keys(start)){
          if(+old.slice(start.length)<v)try{storage.removeItem(old);}catch(_){warn();}
        }
      }
      for(const n of d.invitationsAcknowledged)
        if(!current.invitationsAcknowledged.includes(n) && !put(records+'read:'+n,true))ok=false;
      if(d.unlockedCities>current.unlockedCities && !put(records+'open:'+d.unlockedCities,true))ok=false;
      if(d.selectedCity!==current.selectedCity && !put('city',d.selectedCity))ok=false;
      const changes={};
      for(const k of ['sound','contrast'])if(d[k]!==device[k])changes[k]=d[k];
      if(Object.keys(changes).length){
        if(write(base+'settings',JSON.stringify({...device,...parse(base+'settings'),...changes})))
          Object.assign(device,changes);
        else ok=false;
      }
      const merged=load();
      Object.assign(d.best,merged.best);
      d.souvenirs=[...new Set([...(d.souvenirs||[]),...merged.souvenirs])].sort((a,b)=>a-b);
      const localPodium=new Set((d.stamps||[]).filter(n=>!d.regularStamps?.includes(n)));
      d.stamps=[...new Set([...(d.stamps||[]),...merged.stamps])].sort((a,b)=>a-b);
      d.regularStamps=d.stamps.filter(n=>!localPodium.has(n) &&
        (!merged.stamps.includes(n)||merged.regularStamps.includes(n)));
      d.unlockedCities=Math.max(d.unlockedCities,merged.unlockedCities);
      d.invitationsAcknowledged=[...new Set([...d.invitationsAcknowledged,...merged.invitationsAcknowledged])];
      return ok;
    }
    function erase(){
      if(!live()||!write(marker,String(Number(generation)+1)))return false;
      try{
        for(const key of keys(prefix))storage.removeItem(key);
        if(legacy)for(const k of ['SaveV1','SaveV2','PracticeV1','TokyoPreviewStaffV1'])
          storage.removeItem(namespace+'snackDash'+k);
        return true;
      }catch(_){warn();return false;}
    }
    // Separate keys let concurrent tabs acknowledge only their own batch.
    const queue=prefix+'retentionV1:';
    // Local play tolerates inaccessible storage. External grants require a
    // positive check against the current slot and deletion generation.
    function active(){
      try{
        return (storage.getItem(marker)??'0')===generation &&
          (storage.getItem(base+'slot')??slots[0])===id;
      }catch(_){return false;}
    }
    function sessionChange(key){
      if(key===null||key===marker||key===base+'slot')return 'profile';
      if(key===prefix+'retentionRevision')return 'telemetry';
      if(key===prefix+'cloudBinding')return 'cloudSave';
      if(key===prefix+'competitionRevision')return 'publicBoard';
      return null;
    }
    function revision(key){
      try{
        const value=JSON.parse(storage.getItem(prefix+key)??'0');
        return Number.isSafeInteger(value)&&value>=0?value:null;
      }catch(_){return null;}
    }
    function invalidate(key){
      const n=revision(key);
      return n!==null&&active()&&put(key,n+1);
    }
    const competition=Object.freeze({
      revision:()=>revision('competitionRevision'),
      invalidate:()=>invalidate('competitionRevision')
    });
    const retention=Object.freeze({
      active,
      revision:()=>revision('retentionRevision'),
      invalidate:()=>invalidate('retentionRevision'),
      pending:()=>active()?keys(queue).map(key=>({key:key.slice(queue.length),value:parse(key)})):[],
      add:(key,value)=>active() && put('retentionV1:'+key,value),
      remove:key=>{
        try{storage.removeItem(queue+key);return true;}catch(_){return false;}
      }
    });
    // Local progress is the durable outbox. Race keys only track unacknowledged IDs.
    const racePrefix=prefix+'cloudRace:';
    const cloud=Object.freeze({
      active,
      binding:()=>{
        // A corrupt or unreadable binding cannot be treated as an empty slot.
        try{
          const raw=storage.getItem(prefix+'cloudBinding');
          if(raw===null)return null;
          const value=JSON.parse(raw);
          if(object(value)&&typeof value.account==='string'&&Number.isSafeInteger(value.generation)&&
             typeof value.linked==='boolean'&&(!value.linked||typeof value.key==='string'))return value;
        }catch(_){warn();}
        return {invalid:true};
      },
      bind:value=>{
        if(!active())return false;
        for(const slot of slots){
          if(slot===id)continue;
          const path=base+slot+':'+(read(base+slot+':generation')||'0')+':';
          const other=parse(path+'cloudBinding');
          if(other?.linked && other.account===value.account)return false;
        }
        return put('cloudBinding',value);
      },
      queue:key=>active() && put('cloudRace:'+key,true),
      pending:()=>keys(racePrefix).map(k=>k.slice(racePrefix.length)),
      clear:ids=>{
        try{for(const key of ids)storage.removeItem(racePrefix+key);return true;}
        catch(_){warn();return false;}
      }
    });
    return Object.freeze({id,load,save,erase,recordsByLevel,retention,cloud,active,competition,sessionChange,
      // A later write from a stale tab cannot un-read a city edition.
      editionRead:city=>get('editionRead:'+city)===true,
      editionQueued:city=>get('editionQueue:'+city)===true,
      queueEdition:city=>Number.isInteger(city)&&city>=0&&city<5&&put('editionQueue:'+city,true),
      readEdition:city=>Number.isInteger(city)&&city>=0&&city<5&&put('editionRead:'+city,true),
      bossWon:city=>get('bossWin:'+city)===true,
      winBoss:city=>Number.isInteger(city)&&city>=0&&city<5&&put('bossWin:'+city,true),
      activities:()=>get('activitiesV1'),
      saveActivities:value=>put('activitiesV1',value),
      lastRace:()=>{
        const n=get('lastRace');
        return Number.isInteger(n)&&level(n)?n:null;
      },
      rememberRace:n=>Number.isInteger(n)&&level(n)&&put('lastRace',n),
      guideSeen:()=>get('guideSeen')===true,markGuide:()=>put('guideSeen',true),
      select:slot=>slots.includes(slot)&&write(base+'slot',slot),
      practice:()=>history(get('practice')||initial.practice),
      savePractice:d=>put('practice',history(d)),
      reducedLights:()=>get('reducedLights')===true,
      setReducedLights:value=>put('reducedLights',value===true),
      staff:()=>get('staff')||initial.staff,
      setStaff:value=>put('staff',value==='male'?'male':'female'),
      counters:()=>get('counters'),saveCounters:data=>put('counters',data)});
  }
  root.SnackProfiles=Object.freeze({open});
  if(root.document){
    let storage;
    try{storage=root.localStorage;}catch(_){}
    root.SnackProfile=open(storage,root.SnackBuild.namespace,()=>{
      root.document.getElementById('saveWarning').hidden=false;
    });
  }
})(globalThis);
