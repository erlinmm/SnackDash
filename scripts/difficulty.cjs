// Run from the repository root. Only reads the production maths module.
'use strict';
globalThis.SnackBuild={options:{curveV2:process.argv.includes('--curve-v2')}};
const m=require('../src/js/math.js');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const zeros=()=>Array(5).fill(0);
function audit(c){
  const legal=[],pairs=zeros(),reachable=zeros(),easiest=zeros(),held=zeros();
  const director=new m.NumberDirector(c);
  const supplies=c.allowed.map(s=>[s,new Set()]);
  for(let n=2;n<=c.runnerMax;n++){
    if(!m.legalBib(n,c))continue;
    legal.push(n);
    for(const [s,levels] of supplies)if(s!==n&&m.matches(s,n)){
      const k=m.pairDifficultyScore(s,n).level;
      levels.add(k);pairs[k-1]++;
    }
  }
  for(const [,levels] of supplies)for(const k of levels)reachable[k-1]++;
  let errors=0,unmatched=0;
  const observed=new Set();
  for(let seed=7300;seed<7800;seed++){
    const d=new m.NumberDirector(c,m.seededRandom(seed));
    let start;
    try{start=d.createLineup()}catch(e){
      if(!errors++)console.error(c.level,e.message);
      continue;
    }
    const {numbers,held:s}=start;
    numbers.forEach(n=>observed.add(n));
    for(const supply of c.allowed){
      const best=m.easiestDifficultyForSupply(supply,numbers);
      if(best)easiest[best.level-1]++;
    }
    const best=m.easiestDifficultyForSupply(s,numbers);
    if(best)held[best.level-1]++;else unmatched++;
  }
  const warnings=director.pairTargets.flatMap((t,i)=>t>0&&!pairs[i]?[i+1]:[]);
  return [c.level,m.CITIES[c.cityIndex].id,c.event,c.allowed.join('|'),legal.length,observed.size,
    ...director.pairTargets.map(x=>x.toFixed(4)),...reachable,...pairs,...easiest,...held,
    errors,unmatched,warnings.join('|')];
}
if(!isMainThread){
  parentPort.postMessage(m.LEVELS.filter(c=>(c.level-1)%5===workerData).map(audit));
}else{
  const header=['level','city','event','supplies','legal_bibs','observed_bibs',
    ...['target','supplies_reaching','pairs','easiest','held_easiest'].flatMap(k=>[1,2,3,4,5].map(i=>k+i)),
    'generation_errors','unmatched_hands','unreachable_targets'];
  Promise.all(Array.from({length:5},(_,workerData)=>new Promise((resolve,reject)=>{
    new Worker(__filename,{workerData,argv:process.argv.slice(2)}).once('message',resolve).once('error',reject);
  }))).then(data=>{
    console.log(header.join(','));
    for(const row of data.flat().sort((a,b)=>a[0]-b[0]))console.log(row.join(','));
  });
}
