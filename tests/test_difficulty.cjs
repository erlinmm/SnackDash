'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const m=require('../src/js/math.js');
require('../src/js/capabilities.js');
require('../src/js/rules.js');
test('Tokyo 08 can withhold each new number independently without touching standard play',()=>{
  const base=m.LEVELS[7];
  for(let mask=0;mask<8;mask++){
    const omit=[7,11,12].filter((_,i)=>mask&(1<<i));
    const opts={difficulty:mask!==0,tokyo8Omit:omit};
    const rules=SnackRules.snapshot(8,42,{profile:'production'},false,opts);
    const c=SnackRules.raceConfig(base,rules,opts);
    assert.equal(rules.saveTour,!mask);
    if(!mask)assert.equal(c,base);
    assert.equal(SnackRules.raceConfig(m.LEVELS[6],rules,opts),m.LEVELS[6]);
    assert.deepEqual(c.allowed,base.allowed.filter(n=>!omit.includes(n)));
    for(let seed=7300;seed<7800;seed++){
      const d=new m.NumberDirector(c,m.seededRandom(seed));
      const {numbers,held}=d.createLineup();
      const tray=d.createSupplies(numbers,held);
      const items=[tray.held,...tray.queue];
      assert.equal(new Set(items.map(x=>x.number)).size,4);
      assert.ok(items.every(x=>!omit.includes(x.number)&&m.countMatches(x.number,numbers)>=2));
    }
  }
});
