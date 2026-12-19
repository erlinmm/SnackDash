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
  assert.equal(d.score(1),1352);
  assert.equal(d.score(0),1);
  assert.equal(d.tap(1,0,DUEL_MS),'blocked');
});

test('duel totals survive a miss, a takeover and a reset streak',()=>{
  const d=new Duel(seededRandom(3));
  for(let i=0;i<10;i++){
    d.runners[0].number=24;
    d.sides[0].slots[0]=3;
    assert.equal(d.tap(0,0,i*300),'hit');
    if(i===4)assert.equal(d.score(0),18);
  }
  assert.equal(d.score(0),183);
  d.sides[1].slots[0]=2;
  assert.equal(d.tap(1,0,3000),'hit');
  d.sides[0].slots[0]=7;
  assert.equal(d.tap(0,0,3300),'miss');
  assert.equal(d.sides[0].combo,0);
  assert.equal(d.score(0),183);
  assert.equal(d.score(1),2);
  assert.equal(d.runners[0].owner,1);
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
      const before=d.score(team),combo=s.combo;
      const scale=runner.owner===null?1:runner.owner===team?0.5:2;
      const answer=d.tap(team,d.runners.indexOf(runner),i*150);
      assert.notEqual(answer,'miss');
      assert.equal(d.score(team),before+(answer==='hit'?scale*resolveHit(combo,combo>=5,0,true).delta:0));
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
      assert.ok(b.number<=999n);
      ms+=420;
    }
    while(!b.outcome){
      assert.equal(new Set(b.slots).size,4);
      const k=b.slots.findIndex(n=>b.number%BigInt(n)===0n);
      assert.ok(k>=0);
      const old=b.number,supply=b.slots[k];
      const shot=b.tap(k,ms);
      assert.equal(shot.hit,true);
      assert.equal(shot.after,old/BigInt(supply));
      if(shot.after===1n&&!b.outcome)assert.equal(b.number,b.rounds[b.round]);
      else assert.equal(b.number,shot.after);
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

test('all guardians allow both heat stages and reset on a miss',()=>{
  for(let i=0;i<5;i++)for(let k=0;k<80;k++){
    const b=new Boss(i,seededRandom(k));
    assert.equal(b.duration,34000-1000*i);
    assert.equal(new Set(b.rounds).size,3);
    assert.ok(b.rounds.every(n=>n>=36n&&n<=140n));
    while(!b.outcome){
      const n=Math.max(...b.slots.filter(n=>b.number%BigInt(n)===0n));
      assert.equal(b.slots.length,4);
      assert.ok(n>=2);
      const shot=b.tap(b.slots.indexOf(n),b.hits*700);
      assert.ok(shot.hit);
      assert.equal(b.combo,b.hits);
      assert.equal(b.fever,b.combo>=5);
      assert.equal(b.inferno,b.combo>=10);
      if(k%2===0&&b.combo===10){
        const wrong=b.slots.findIndex(n=>b.number%BigInt(n)!==0n);
        assert.equal(b.tap(wrong,7000).hit,false);
        assert.ok(!b.fever&&!b.inferno);
        assert.equal(b.combo,0);
        assert.equal(b.maxCombo,10);
        break;
      }
    }
    if(k%2)assert.ok(b.maxCombo>=12&&b.outcome==='won');
  }
});

test('endless time tightens only on hits and excludes unavailable periods',()=>{
  const clock=new SnackArcadeRules.EndlessClock();
  for(const [hits,limit] of [[0,8],[1,7.9],[5,7.5],[10,7],[20,6],[40,4],[49,3.1],[50,3],[51,3],[10000,3]]){
    clock.reset(hits);
    assert.equal(clock.left,limit);
    assert.equal(clock.tick(0,true),false);
    assert.equal(clock.tick(1200,false),false);
    clock.tick(60000,true);
    assert.equal(clock.left,limit-1.2);
    assert.equal(clock.tick(60000+limit*1000-1201,true),false);
    assert.equal(clock.tick(60000+limit*1000-1199,true),true);
  }
});

test('a slow frame window trims particles, two healthy windows restore them',()=>{
  const context={Path2D:class {}};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../src/js/heat_fx.js'),'utf8'),context);
  const {sampleFrame,particles,rasterRatio}=context.SnackHeat;
  function windowAt(ms){for(let i=0;i<1000;i+=ms)sampleFrame(ms);}
  sampleFrame(120);
  assert.equal(rasterRatio(2.5),2.5);
  sampleFrame(3000);
  assert.equal(particles(64),64);
  windowAt(40);
  assert.equal(rasterRatio(2.5),1.4);
  assert.equal(rasterRatio(1),1);
  assert.equal(particles(64),32);
  windowAt(16);
  assert.equal(particles(64),32);
  windowAt(16);
  assert.equal(rasterRatio(2.5),2.5);
  assert.equal(particles(64),64);
});

function parade(){
  const scope={};
  for(const name of ['audience','parade']){
    const source=require('node:fs').readFileSync(require.resolve('../src/js/'+name+'.js'),'utf8');
    require('node:vm').runInNewContext(source,scope);
  }
  return scope.SnackParade();
}

test('each puppet parade has distinct spectators on both sides with local performers',()=>{
  const {cast}=parade().audience;
  for(const [city,roles] of [[0,['fan','drum']],[1,['ribbon','lantern']],[2,['photo','horn','drum']],[4,['mill','flowers','guitar']]]){
    const people=cast[city];
    assert.equal(people.length,city===2?16:12);
    assert.equal(new Set(people.map(p=>p.row)).size,people.length);
    assert.ok(roles.every(role=>people.some(p=>p.role===role)));
    for(const side of [-1,1])assert.ok(people.filter(p=>p.side===side).length>=5);
    assert.ok(people.every(p=>p.y<300||p.x<90||p.x>300));
  }
  assert.equal(cast[3],undefined);
});

test('all 50 races have distinct spectators and deterministic casting by level',()=>{
  const {raceCast}=parade().audience;
  for(let city=0;city<5;city++){
    const lineups=new Set();
    for(let event=1;event<=10;event++){
      const level=city*10+event;
      const cast=raceCast(city,level);
      const portraits=cast.map(p=>p.row);
      assert.equal(new Set(portraits).size,cast.length);
      assert.ok(cast.every(p=>p.row>=0&&p.row<12&&p.suit&&p.x>=0&&p.x<390));
      assert.deepEqual(raceCast(city,level),cast);
      lineups.add(portraits.join(','));
      if(city===2){
        assert.equal(cast.length,12);
        assert.ok(cast.some(p=>p.role==='horn')&&cast.some(p=>p.role==='drum'));
      }
    }
    assert.equal(lineups.size,10);
  }
});

test('parade crews lose operators, cap reinforcements, and only regroup between forms',()=>{
  const team=parade().team(0);
  assert.equal(team.count(0),6);
  team.impact(100,true,false,false);
  assert.equal(team.count(200),5);
  for(const t of [1000,2000,3000])team.impact(t,false,false,false);
  assert.equal(team.count(3800),10);
  team.impact(4000,true,true,false);
  assert.equal(team.count(4000),0);
  assert.ok(team.count(4400)>0&&team.count(4400)<6);
  assert.equal(team.count(5650),6);
  team.impact(6500,true,true,true);
  assert.equal(team.count(9000),0);
});
