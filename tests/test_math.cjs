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
    assert.equal(cfg.supplyMax,cfg.cityIndex===9?13:12);
  }
});

test('race lengths are 40 / 60 / 90 / 120 seconds', () => {
  for (const cfg of math.LEVELS) {
    assert.equal(cfg.seconds, cfg.event<=3?40:cfg.event<=6?60:cfg.event<=9?90:120);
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

test('each next city becomes eligible after 9 wins, not 8 or all 10', () => {
  const best={};
  for(let i=1;i<=8;i++)best[i]=10;
  assert.equal(math.cityCleared(best,0),8);
  assert.equal(math.cityUnlockedCount(best),1);
  best[9]=10;
  assert.equal(math.cityCleared(best,0),9);
  assert.equal(math.cityUnlockedCount(best),2);
  assert.equal(best[10],undefined,'10th race is still not won');
  for(let i=11;i<=19;i++)best[i]=10;
  assert.equal(math.cityUnlockedCount(best),3);
  // The final chapter cannot unlock beyond the tenth city.
  for(let i=21;i<=100;i++)best[i]=10;
  assert.equal(math.cityUnlockedCount(best),10);
});

test('city sets arithmetic, race sets field size and pace', () => {
  for (const c of math.LEVELS) {
    const city = Math.ceil(c.level/10), race = (c.level-1)%10+1;
    assert.equal(c.difficulty, city);
    assert.equal(c.event, race);
    assert.equal(c.runners, race<=3 ? 6 : race<=6 ? 7 : 8);
    assert.equal(c.pace, 1+(race-1)*.01);
    assert.equal(c.runnerMax, city===1 ? 81 : 1000);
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
  const tenths = [[10,0,0],[8,2,0],[7,2,1],[6,3,1],[5,3,2],
                  [4,3,3],[3,4,3],[2,4,4],[1,5,4],[1,4,5]];
  for (const c of math.LEVELS) {
    const totals=[0,0,0];
    for(let offset=0;offset<10;offset++){
      const rng=math.seededRandom(10*c.level+offset);
      let first=true;
      const director=new math.NumberDirector(c,()=>{
        if(!first)return rng();
        first=false;
        return (offset+.5)/10;
      });
      const {numbers,held,valid}=director.createLineup();
      assert.equal(numbers.length,c.runners);
      for(const n of numbers)totals[math.bibGroup(n)]++;
      const supply=director.createSupplies(numbers,held);
      const items=[supply.held,...supply.queue];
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
    assert.deepEqual(totals,tenths[c.cityIndex].map(x=>x*c.runners));
  }
});
