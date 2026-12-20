// Only monotonic, official tour data crosses the account boundary.
(function(root){
  'use strict';
  const rules='medals-v1';
  const lists={stamps:[1,100],regularStamps:[1,10],souvenirs:[1,100],
    invitationsAcknowledged:[1,9],bosses:[0,4],editions:[0,4],queued:[0,4]};
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const union=(a,b)=>[...new Set([...a,...b])].sort((x,y)=>x-y);
  function check(ok){if(!ok)throw Error('invalid-progress');}
  function empty(){
    return {schema:2,rules,best:{},unlockedCities:1,...Object.fromEntries(Object.keys(lists).map(k=>[k,[]]))};
  }
  function decode(input){
    check(input?.rules===rules && [1,2].includes(input.schema));
    // Legacy cloud fixtures had explicit stamps but no city extras.
    const d=input.schema===1?{...empty(),...input,schema:2}:input;
    const out=empty();
    check(Object.keys(d).every(k=>Object.hasOwn(out,k)));
    check(d.best && typeof d.best==='object' && !Array.isArray(d.best));
    for(const [key,score] of Object.entries(d.best)){
      check(/^(?:[1-9]\d?|100)$/.test(key)&&integer(score,0,Number.MAX_SAFE_INTEGER));
      out.best[key]=score;
    }
    check(integer(d.unlockedCities,1,10));
    out.unlockedCities=d.unlockedCities;
    for(const [key,[min,max]] of Object.entries(lists)){
      const values=d[key];
      check(Array.isArray(values)&&values.length<=max-min+1&&values.every(n=>integer(n,min,max)));
      out[key]=union(values,[]);
    }
    check(out.regularStamps.every(n=>out.stamps.includes(n)));
    return out;
  }
  function snapshot(profile){
    const d=profile.load(), cities=[0,1,2,3,4];
    return decode({schema:2,rules,best:d.best,unlockedCities:d.unlockedCities,
      stamps:d.stamps,regularStamps:d.regularStamps,souvenirs:d.souvenirs,
      invitationsAcknowledged:d.invitationsAcknowledged,bosses:cities.filter(profile.bossWon),
      editions:cities.filter(profile.editionRead),queued:cities.filter(profile.editionQueued)});
  }
  function merge(a,b){
    const out=decode(a),other=decode(b);
    for(const [key,n] of Object.entries(other.best))out.best[key]=Math.max(out.best[key]??0,n);
    for(const key in lists)out[key]=union(out[key],other[key]);
    out.regularStamps=out.regularStamps.filter(n=>[a,b].every(d=>
      !d.stamps?.includes(n)||d.regularStamps?.includes(n)));
    out.unlockedCities=Math.max(out.unlockedCities,other.unlockedCities);
    return out;
  }
  function delta(previous,current){
    const d=empty();
    for(const [k,n] of Object.entries(current.best))if(n>(previous.best[k]??-1))d.best[k]=n;
    for(const key in lists)d[key]=current[key].filter(n=>!previous[key].includes(n));
    for(const n of previous.regularStamps){
      if(current.stamps.includes(n)&&!current.regularStamps.includes(n))d.stamps.push(n);
    }
    if(current.unlockedCities>previous.unlockedCities)d.unlockedCities=current.unlockedCities;
    return Object.keys(d.best).length||d.unlockedCities>1||Object.keys(lists).some(k=>d[k].length)?d:null;
  }
  function restore(profile,data){
    const local=snapshot(profile), merged=merge(local,data);
    if(!delta(local,merged))return false;
    if(!profile.save({...profile.load(),...merged}))throw Error('local-save');
    for(const [key,write] of [['bosses',profile.winBoss],['editions',profile.readEdition],['queued',profile.queueEdition]]){
      for(const city of merged[key])if(!local[key].includes(city)&&!write(city))throw Error('local-save');
    }
    return true;
  }
  root.SnackCloudProgress=Object.freeze({empty,decode,snapshot,merge,delta,restore,rules});
})(globalThis);
