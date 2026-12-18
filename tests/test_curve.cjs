'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const prior=require('../src/js/math.js');
globalThis.SnackBuild={profile:'production',options:{curveV2:true}};
delete require.cache[require.resolve('../src/js/math.js')];
const trial=require('../src/js/math.js');
require('../src/js/capabilities.js');
require('../src/js/rules.js');

test('adjust the winning method exactly once and keep small facts intact',()=>{
  for(const [s,r,delta,tier] of [[7,98,0,3],[7,105,.3,3],[7,196,.3,4],[7,175,.3,5],
                                [13,130,0,2],[13,143,.35,2],[13,325,.35,5]]){
    const a=prior.pairDifficultyScore(s,r),b=trial.pairDifficultyScore(s,r);
    assert.equal(a.method,b.method);
    assert.equal(b.score,a.score+delta);
    assert.equal(b.level,tier);
    assert.deepEqual(trial.pairDifficultyScore(r,s),b);
  }
  assert.deepEqual(trial.pairDifficultyScore(7,176),prior.pairDifficultyScore(7,176));
  for(const i of [60,70,80,90]){
    const c=trial.LEVELS[i];
    assert.ok(c.allowed.some(s=>Array.from({length:c.runnerMax},(_,k)=>k+1).some(n=>
      trial.legalBib(n,c)&&trial.matches(s,n)&&trial.pairDifficultyScore(s,n).level===5)));
  }
});

test('Tokyo keeps the pool, and blends the new numbers into the Seoul endpoint',()=>{
  assert.deepEqual(trial.LEVELS,prior.LEVELS);
  const weights=trial.LEVELS.map(c=>new trial.NumberDirector(c).probabilities);
  for(let i=0;i<weights.length;i++){
    if(i!==7 && i!==8)assert.deepEqual(weights[i],new prior.NumberDirector(prior.LEVELS[i]).probabilities);
    else assert.ok(Math.abs(Object.values(weights[i]).reduce((a,b)=>a+b,0)-1)<1e-10);
  }
  for(const n of [7,11,12])assert.ok(0<weights[7][n]&&weights[7][n]<weights[8][n]&&weights[8][n]<weights[9][n]);
  assert.deepEqual(weights[9],weights[10]);
  const rules=SnackRules.snapshot(8,7300,SnackBuild,false);
  assert.equal(rules.rulesVersion,'curve-v2');
  assert.ok(!rules.official&&rules.saveTour);
});

test('fixed Tokyo 07–10 openings progress without the previous single large jump',()=>{
  function ratesFor(math,start){
    const rates=[];
    for(const c of math.LEVELS.slice(6,10)){
      let nontrivial=0;
      for(let seed=start;seed<start+500;seed++){
        const d=new math.NumberDirector(c,math.seededRandom(seed));
        const {numbers,held}=d.createLineup(),tray=d.createSupplies(numbers,held);
        const items=[tray.held,...tray.queue];
        assert.equal(new Set(items.map(s=>s.number)).size,c.slots);
        assert.ok(d.check(numbers,items));
        if(math.easiestDifficultyForSupply(held,numbers).level>1)nontrivial++;
      }
      rates.push(nontrivial/500);
    }
    return rates;
  }
  const steps=rates=>rates.slice(1).map((r,i)=>r-rates[i]);
  for(const start of [7300,17300]){
    const old=ratesFor(prior,start),updated=ratesFor(trial,start);
    assert.equal(updated[0],old[0]);
    assert.equal(updated[3],old[3]);
    assert.ok(steps(updated).every(delta=>delta>0));
    assert.ok(Math.max(...steps(updated))<Math.max(...steps(old)),updated.join(','));
  }
});
