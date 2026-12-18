const test=require('node:test');
const assert=require('node:assert/strict');
const {matches,seededRandom,resolveHit}=require('../src/js/math.js');
require('../src/js/arcade_rules.js');
const {Mega,Duel,Boss,DUEL_MS}=globalThis.SnackArcadeRules;

test('Mega freezes for two full seconds, toggles, validates as a group and needs five ordinary catches',()=>{
  const m=new Mega();
  m.ordinaryHit(resolveHit(9,true,0,true));
  assert.ok(m.ready);
  const good={id:1,number:12},bad={id:2,number:13};
  assert.ok(m.start({number:3},55));
  assert.equal(m.start({number:2},500),false);
  m.toggle(good);m.toggle(bad);m.toggle(bad);
  assert.equal(m.advance(2054),null);
  assert.equal(m.cast.left,1);
  const hit=m.advance(2055);
  assert.equal(hit.targets.length,1);
  assert.equal(hit.miss,undefined);
  for(let i=0;i<5;i++){
    assert.ok(!m.ready);
    m.ordinaryHit(resolveHit(11+i,true,0,true));
  }
  assert.ok(m.ready);
  m.start({number:3},2100);
  m.toggle(good);m.toggle(bad);
  const shot=m.advance(4200);
  assert.equal(shot.miss.runner,bad);
  assert.equal(good.number,12);
  assert.equal(m.advance(4300),null);
  m.ordinaryHit(resolveHit(16,true,1,false));
  assert.equal(m.charge,0);
});

test('24 ÷ 6 vs 24 ÷ 8: losing a close tap preserves hand, streak and new number',()=>{
  const d=new Duel(seededRandom(5));
  d.runners[0].number=24;
  d.sides[0].slots=[6,3,5,9];
  const blue=d.sides[1];blue.slots=[8,4,3,10];blue.combo=12;
  assert.equal(d.tap(0,0,10),'hit');
  const preserved=JSON.stringify(blue);
  for(const when of [10,90,209.999]){
    assert.equal(d.tap(1,0,when),'late');
    assert.equal(JSON.stringify(blue),preserved);
    assert.equal(d.runners[0].owner,0);
    assert.equal(d.runners[0].number,4);
  }
  assert.equal(d.tap(1,0,210),'hit');
  assert.equal(d.runners[0].number,32);
  assert.equal(d.score(1),1);
  assert.equal(d.score(0),0);
  assert.equal(d.tap(1,0,DUEL_MS),'blocked');
});

test('old-only match is protected, an actual error still breaks the streak',()=>{
  const d=new Duel();
  d.runners[0].number=24;
  d.sides[0].slots[0]=6;
  d.sides[1].slots=[3,5,6,7];
  d.sides[1].combo=7;
  d.tap(0,0,0);
  assert.equal(d.tap(1,0,35),'late');
  d.choose(1,1);
  assert.equal(d.tap(1,0,45),'miss');
  assert.equal(d.sides[1].combo,0);
  assert.equal(d.runners[0].number,4);
});

test('seven shared runners and independent hands retain a capture opportunity',()=>{
  for(let seed=1;seed<=50;seed++){
    const rng=seededRandom(seed),d=new Duel(rng);
    assert.equal(d.runners.length,7);
    assert.notEqual(d.sides[0].slots,d.sides[1].slots);
    for(let i=0;i<300;i++){
      const team=i%2;
      const s=d.sides[team],opponents=d.runners.filter(r=>r.owner!==team);
      assert.equal(new Set(s.slots).size,4);
      const available=opponents.length?opponents:d.runners;
      const choices=available.flatMap(r=>s.slots.filter(n=>matches(n,r.number)).map(n=>[r,n]));
      assert.ok(choices.length);
      const [runner,n]=choices[Math.floor(rng()*choices.length)];
      d.choose(team,s.slots.indexOf(n));
      assert.notEqual(d.tap(team,d.runners.indexOf(runner),i*150),'miss');
      assert.ok(d.score(0)+d.score(1)<=7);
    }
  }
});

test('all five guardians remain solvable after misses, including the final equal divisor',()=>{
  for(let city=0;city<5;city++)for(let seed=1;seed<=160;seed++){
    const b=new Boss(city,seededRandom(seed));
    let ms=0;
    for(let i=0;i<5;i++){
      const k=b.slots.findIndex(n=>b.number%BigInt(n)!==0n);
      if(k<0)break;
      const old=b.number,supply=b.slots[k];
      assert.equal(b.tap(k,ms).hit,false);
      assert.equal(b.number,old*BigInt(supply));
      ms+=420;
    }
    while(!b.outcome){
      assert.equal(new Set(b.slots).size,4);
      const k=b.slots.findIndex(n=>b.number%BigInt(n)===0n);
      assert.ok(k>=0);
      const old=b.number,supply=b.slots[k];
      assert.equal(b.tap(k,ms).hit,true);
      assert.equal(b.number,old/BigInt(supply));
      ms+=420;
    }
    assert.equal(b.number,1n);
    assert.equal(b.outcome,'won');
    assert.equal(b.advance(25000),'won');
  }
});

test('the table ends the challenge and extra taps cannot change the result',()=>{
  const b=new Boss(0);
  const old=b.number;
  assert.equal(b.tap(0,b.duration),null);
  assert.equal(b.outcome,'lost');
  assert.equal(b.number,old);
});
