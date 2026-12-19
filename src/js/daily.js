(function(root){
  'use strict';
  const {matches,transformRunnerNumber,seededRandom}=root.GameMath;
  const day=(now=Date.now())=>Math.floor(now/86400000);
  const pool=[2,3,4,5,6,7,8,9,10,11,12];
  const starts=[12,14,15,16,18,20,21,22,24,25,27,28,30,32,33,35,36,40,42,44,45,48,49,50,54,55,56,60,63,66,72,77,80,81,84,88,90,96,99];
  function four(values,rng){
    const a=values.slice();
    return Array.from({length:4},()=>a.splice(Math.floor(rng()*a.length),1)[0]);
  }
  function create(seed){
    const rng=seededRandom(seed);
    return {bibs:four(starts,rng),slots:four(pool,rng),combo:0,seed};
  }
  function moves(board){
    const out=[];
    board.slots.forEach((n,s)=>board.bibs.forEach((b,r)=>{
      if(matches(n,b))out.push([s,r]);
    }));
    return out;
  }
  // The replacement depends on the current hand and move number. Retrying
  // the same moves on another device always gives the same choices.
  function next({slots,combo,seed}){
    const options=pool.filter(n=>!slots.includes(n));
    return options[Math.floor(seededRandom(seed+Math.imul(combo+1,0x9e3779b9))()*options.length)];
  }
  function play(board,s,r){
    const {bibs,slots,combo,seed}=board;
    if(!slots[s]||!bibs[r]||!matches(slots[s],bibs[r]))return null;
    const result={bibs:bibs.slice(),slots:slots.slice(),combo:combo+1,seed};
    result.bibs[r]=transformRunnerNumber(bibs[r],slots[s]);
    result.slots[s]=next(board);
    return result;
  }
  const code=(d,v=0)=>'C2-'+d+'-'+v;
  function read(id,today=day()){
    if(typeof id!=='string'||!/^C2-\d{5}-[012]$/.test(id))return null;
    const [,d,v]=id.split('-').map(Number);
    if(d>today||d<10000)return null;
    const pack=root.ComboPuzzles;
    const [seed,best]=pack[(d%(pack.length/3))*3+v];
    return {board:create(seed),best,day:d,index:v};
  }
  // Old, shared T1 codes can still be looked up as worked examples.
  function archived(id,today=day()){
    if(typeof id!=='string'||!/^T1-\d{5}-[012]$/.test(id))return null;
    const [,d,v]=id.split('-').map(Number);
    if(d>today||d<10000)return null;
    const {order,bibs}=root.TourPuzzles[(d%28)*3+v];
    for(const n of bibs){
      const path=[n];
      for(const s of order){
        if(!matches(s,path.at(-1)))break;
        path.push(transformRunnerNumber(path.at(-1),s));
      }
      if(path.length===4)return {bibs,order,path};
    }
    return null;
  }
  root.DailyTour={day,code,read,archived,create,moves,next,play};
})(globalThis);
