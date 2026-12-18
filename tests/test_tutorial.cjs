'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const math=require('../src/js/math.js');
require('../src/js/tutorial.js');
const {record,opening}=SnackTutorial;

test('opening preserves the seeded stream and offers 40 → 20 → 4',()=>{
  function race(seed){
    const rng=math.seededRandom(seed),director=new math.NumberDirector(math.LEVELS[0],rng);
    const {numbers,held}=director.createLineup();
    return {rng,runners:numbers.map((number,i)=>({number,y:100+70*i})),
      supplies:director.createSupplies(numbers,held),
      suppliesList(){return [this.supplies.held,...this.supplies.queue]},
      assertReady(){assert.ok(this.suppliesList().every(s=>this.runners.some(r=>math.matches(s.number,r.number))))}};
  }
  for(let seed=0;seed<500;seed++){
    const g=race(seed),control=race(seed);
    opening(g);
    assert.equal(g.rng(),control.rng());
    assert.deepEqual(g.suppliesList().map(s=>s.number),[2,10,5]);
    assert.ok(g.runners.some(r=>r.number===40));
    assert.equal(math.transformRunnerNumber(math.transformRunnerNumber(40,2),5),4);
  }
});

test('any adjacent successful pair counts, with hints classified separately',()=>{
  const state={last:null,helped:false,assisted:false,independent:false};
  record(state,7,true);record(state,2,true);record(state,7,true);
  record(state,7,false);record(state,7,true);
  assert.equal(state.independent,false);
  record(state,7,true);
  assert.equal(state.independent,true);
  const helped={last:null,helped:true,assisted:false,independent:false};
  record(helped,9,true);record(helped,9,true);
  assert.equal(helped.independent,false);
  assert.equal(helped.assisted,true);
});
