'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const math = require('../src/js/math.js');

test('all 100 races generate selectable legal supplies and runner bibs', () => {
  assert.equal(math.LEVELS.length, 100);
  for (const cfg of math.LEVELS) {
    const director = new math.NumberDirector(cfg, math.seededRandom(cfg.level*2143+13));
    const {numbers,held} = director.createLineup();
    const supplies = director.createSupplies(numbers,held);
    assert.ok(numbers.length >= 6 && numbers.length <= 8, `runners: ${cfg.level}`);
    assert.ok(numbers.every(n => math.legalBib(n,cfg)), `bibs: ${cfg.level}`);
    assert.ok(director.check(numbers,[supplies.held,...supplies.queue]), `supplies: ${cfg.level}`);
    assert.ok(numbers.some(n => math.matches(n,supplies.held.number)), `held: ${cfg.level}`);
    assert.equal(cfg.supplyMax,Math.max(...cfg.allowed));
  }
});

test('all races last one minute', () => {
  for (const cfg of math.LEVELS) {
    assert.equal(cfg.seconds, 60);
  }
});

test('arithmetic and learning rules match known examples', () => {
  assert.equal(math.matches(7,56),true);
  assert.equal(math.matches(7,57),false);
  assert.equal(math.transformRunnerNumber(98,7),14);
  assert.equal(math.transformRunnerNumber(3,12),36);
  assert.equal(math.pairDifficultyScore(7,196).level,4);
  assert.ok(math.pairDifficultyScore(5,250).level<=2);
});

test('Normal, Fever and Inferno apply the agreed Combo and repeat-hit multipliers', () => {
  const modes=[
    {combo:2,fever:false,base:3,runnerBase:2},
    {combo:5,fever:true,base:6**2,runnerBase:3},
    {combo:10,fever:true,base:11**2*(11-9),runnerBase:4}
  ];
  for(const {combo,fever,base,runnerBase} of modes){
    for(let successes=0;successes<6;successes++){
      const outcome=math.resolveHit(combo,fever,successes,true);
      const expectedMultiplier=runnerBase**successes;
      assert.equal(outcome.runnerMultiplier,expectedMultiplier);
      assert.equal(outcome.comboPoints,base);
      assert.equal(outcome.delta,base*expectedMultiplier);
    }
  }
  // Fourth, fifth and sixth hits keep multiplying: no artificial cap.
  assert.deepEqual([3,4,5].map(s=>math.resolveHit(10,true,s,true).runnerMultiplier),[64,256,1024]);
  // Threshold hits already use the newly activated mode.
  assert.equal(math.resolveHit(4,false,0,true).delta,25);
  assert.equal(math.resolveHit(4,false,2,true).delta,225);
  assert.equal(math.resolveHit(9,true,0,true).delta,100);
  assert.equal(math.resolveHit(9,true,2,true).delta,1600);
  assert.equal(math.resolveHit(9,true,2,true).infernoActivated,true);
  // 20 unique runners, followed by three hits on a new runner at Combo 21–23.
  let combo=0,fever=false,score=0;
  for(let hit=0;hit<20;hit++){
    const outcome=math.resolveHit(combo,fever,0,true);
    score+=outcome.delta;combo=outcome.combo;fever=outcome.fever;
  }
  assert.equal(score,19075);
  const rewards=[];
  for(let successes=0;successes<3;successes++){
    const outcome=math.resolveHit(combo,fever,successes,true);
    rewards.push(outcome.delta);score+=outcome.delta;
    combo=outcome.combo;fever=outcome.fever;
  }
  assert.deepEqual(rewards,[5292,25168,118496]);
  assert.equal(score,168031);
  // 30 unique successful runners are worth 131,935 total.
  combo=0;fever=false;score=0;
  for(let hit=0;hit<30;hit++){
    const outcome=math.resolveHit(combo,fever,0,true);
    score+=outcome.delta;combo=outcome.combo;fever=outcome.fever;
  }
  assert.equal(score,131935);
  // An incorrect hit still ends Combo; powered-up misses have no point penalty.
  assert.equal(math.resolveHit(12,true,3,false).delta,0);
  assert.equal(math.resolveHit(12,true,3,false).combo,0);
});

test('ten wins unlock a city, retaining previously earned unlocks', () => {
  const best={};
  for(let level=1;level<=100;level++){
    best[level]=999;
    assert.equal(math.cityUnlockedCount(best),Math.min(10,1+Math.floor((level-1)/10)));
    assert.equal(math.cityCleared(best,Math.floor((level-1)/10)),(level-1)%10);
    best[level]=1000;
    assert.equal(math.cityUnlockedCount(best),Math.min(10,1+Math.floor(level/10)));
  }
  delete best[10];
  assert.equal(math.cityUnlockedCount(best),1);
  assert.equal(math.cityUnlockedCount(best,2),10);
});

test('Tokyo lessons and adjacent city endpoints', () => {
  const lessons=[[2,5,10],[2,3,5,10],[2,3,5,10],[2,3,5,6,10],
    [2,3,4,5,6,10],[2,3,4,5,6,9,10],[2,3,4,5,6,8,9,10]];
  lessons.forEach((values,i)=>assert.deepEqual(math.LEVELS[i].allowed,values));
  assert.deepEqual(math.LEVELS[7].allowed,[2,3,4,5,6,7,8,9,10,11,12]);
  assert.equal(math.LEVELS[7].runnerMax,81);
  assert.ok(new math.NumberDirector(math.LEVELS[2]).probabilities[3]>
            new math.NumberDirector(math.LEVELS[1]).probabilities[3]);
  for(const index of [10,20,30]){
    const a=math.LEVELS[index-1],b=math.LEVELS[index];
    for(const k of ['difficulty','allowed','runnerMax','minMatches','maxMatches'])
      assert.deepEqual(a[k],b[k]);
    assert.deepEqual(new math.NumberDirector(a).pairTargets,new math.NumberDirector(b).pairTargets);
  }
});

test('race progression and arithmetic interpolation across all cities', () => {
  for (const c of math.LEVELS) {
    const city = Math.ceil(c.level/10), race = (c.level-1)%10+1;
    const expected=city===1 ? (race<=8?1:race===9?1.5:2) :
      city<=3 ? city+(race-1)/9 : city;
    assert.equal(c.difficulty,expected);
    assert.equal(c.event, race);
    assert.equal(c.runners, race<=3 ? 6 : race<=6 ? 7 : 8);
    assert.equal(c.pace, 1+(race-1)*.01);
    assert.equal(c.runnerMax, expected===1 ? 81 : expected<=2 ? 144 : 1000);
    assert.equal(math.legalBib(13,c), city===10);
    assert.equal(math.legalBib(143,c), city===10);
    assert.equal(math.legalBib(119,c), false);
    assert.equal(c.minMatches, city<=6 ? 2 : 1);
    assert.equal(c.maxMatches, city<=6 ? 3 : city<=9 ? 2 : 1);
    const director = new math.NumberDirector(c);
    assert.equal(director.probabilities[13], city===10 ? .05 : undefined);
  }
});

test('every rounding offset preserves city mix and playable supplies', () => {
  for (const c of math.LEVELS) {
    const totals=[0,0,0], seen=new Set();
    for(let offset=0;offset<90;offset++){
      const counts=math.rosterCounts(c,offset);
      counts.forEach((x,i)=>totals[i]+=x);
      if(seen.has(counts.join()))continue;
      seen.add(counts.join());
      const rng=math.seededRandom(10*c.level+offset);
      let first=true;
      const director=new math.NumberDirector(c,()=>{
        if(!first)return rng();
        first=false;
        return (offset+.5)/90;
      });
      const {numbers,held,valid}=director.createLineup();
      assert.equal(numbers.length,c.runners);
      assert.deepEqual([0,1,2].map(k=>numbers.filter(n=>math.bibGroup(n)===k).length),counts);
      assert.ok(valid.every(n=>!numbers.includes(n)));
      assert.ok(valid.every(n=>c.allowed.includes(n)));
      const supply=director.createSupplies(numbers,held);
      const items=[supply.held,...supply.queue];
      assert.equal(items.length,c.level===1?3:4);
      assert.ok(director.check(numbers,items), 'invalid opening at '+c.level);
      if(c.cityIndex===9)assert.ok(valid.includes(13));
      for(const item of items){
        const count=math.countMatches(item.number,numbers);
        assert.ok(count>=c.minMatches && count<=c.maxMatches);
      }
      director.dynamicMode=true;
      const fresh=director.replacement(numbers[0],numbers.slice(1),items);
      assert.ok(math.legalBib(fresh,c));
      assert.equal(math.bibGroup(fresh),math.bibGroup(numbers[0]));
    }
    const lo=Math.floor(c.difficulty),fraction=c.difficulty-lo;
    const targets=math.CITY_GROUP_TARGETS[lo-1].map((x,i)=>
      fraction ? x*(1-fraction)+fraction*math.CITY_GROUP_TARGETS[lo][i] : x);
    assert.deepEqual(totals,targets.map(x=>Math.round(x*90*c.runners)));
  }
});

test('Tokyo 9 bridges the basic pool and Seoul, then each step is linear', () => {
  const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10);
  const pool=c=>math.runnerPoolProbabilities(c.difficulty);
  pool(math.LEVELS[8]).forEach((p,i)=>close(p,[.9,.1,0][i]));
  for(const start of [10,20]){
    const profile=c=>[...pool(c),...new math.NumberDirector(c).pairTargets];
    const a=profile(math.LEVELS[start]),b=profile(math.LEVELS[start+10]);
    for(let j=0;j<10;j++)profile(math.LEVELS[start+j]).forEach((value,k)=>{
      close(value,a[k]+(b[k]-a[k])*j/9);
    });
  }
});

test('Tokyo 01 forecasts a departing match even with an empty tray slot',()=>{
  const cfg=math.LEVELS[0],others=[48,16,32,54,2,35];
  // 35 is still visible, but is about to leave. 5 is not in the tray.
  const future=others.slice(0,-1);
  let before=0,after=0;
  for(let seed=0;seed<200;seed++){
    function draw(forecast){
      const d=new math.NumberDirector(cfg,math.seededRandom(seed));
      d.dynamicMode=true;
      const n=d.replacement(12,others,[10,2],forecast);
      assert.ok(math.legalBib(n,cfg)&&!others.includes(n)&&!cfg.allowed.includes(n));
      return Number(math.matches(5,n));
    }
    before+=draw();
    after+=draw(future);
  }
  assert.ok(after>before && after>180,{before,after});
});
