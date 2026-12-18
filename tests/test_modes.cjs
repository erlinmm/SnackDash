'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['math','practice','calm','daily','puzzles','city_missions','relay'])require('../src/js/'+name+'.js');
test('practice distinguishes arithmetic from bib rules and schedules a new representation',()=>{
  const P=TourPractice;
  assert.deepEqual([0,1,2,3,4].map(k=>P.question([3,4],k).answer),[12,4,3,4,true]);
  assert.equal(P.question([3,1],1).answer,1);
  assert.equal(GameMath.transformRunnerNumber(3,3),9);
  for(let band=0;band<3;band++)for(let i=0;i<60;i++){
    const items=P.round(band,i);
    assert.equal(items.length,6);
    for(const item of items){
      const q=P.question(item.pair,item.kind);
      assert.ok(q.choices.includes(q.answer));
      assert.equal(new Set(q.choices).size,q.choices.length);
    }
    P.repeat(items,1);
    assert.deepEqual(items[1].pair,items[3].pair);
    assert.notEqual(items[1].kind,items[3].kind);
  }
});
test('calm always has three stationary targets and one multiple',()=>{
  for(let i=0;i<100;i++){
    const {supply,bibs}=CalmTour.step(i);
    assert.equal(bibs.length,3);
    assert.equal(bibs.filter(n=>n%supply===0).length,1);
  }
});
test('frozen UTC book has 84 unique orders, one complete path per puzzle',()=>{
  const D=DailyTour;
  assert.equal(D.day(Date.parse('2026-12-18T23:59:59Z'))+1,D.day(Date.parse('2026-12-19T01:00:00+01:00')));
  assert.deepEqual(D.solutions({order:[2,5,3],bibs:[24,30,20]}),[30]);
  assert.equal(new Set(TourPuzzles.map(q=>q.order.join())).size,84);
  for(let d=20000;d<20028;d++)for(let v=0;v<3;v++){
    const q=D.read(D.code(d,v),20028);
    assert.equal(D.solutions(q).length,1);
    assert.equal(new Set(q.bibs).size,3);
    assert.equal(q,TourPuzzles[(d%28)*3+v]);
  }
  for(const id of ['T2-20000-0','T1-20000-4','<img>','T1-20000-1?x','T1-20001-0'])
    assert.equal(D.read(id,20000),null);
  const id=D.code(D.day()),q=D.read(id),marks=q.bibs.slice(0,2).map(n=>TourRelay.marks(q,n));
  assert.equal(TourRelay.card(id,marks),[id,...marks].join('\n'));
  assert.equal(TourRelay.card(id,['30',marks[0]]),null);
});
test('five city goals depend on race events, not screen coordinates',()=>{
  const track=CityMissions.tracker;
  let hit=track(0);
  assert.ok(!hit({id:2},3,true)&&!hit({id:3},3,true)&&hit({id:3},2,true));
  hit=track(1);
  for(const n of [3,3,2,3])assert.equal(hit({},n,true),false);
  assert.equal(hit({},4,true),true);
  hit=track(2);
  for(const entered of [false,false,true])assert.equal(hit({id:entered?2:1,y:10,entered},2,true),false);
  assert.ok(hit({id:2,y:40,entered:true},2,true));
  hit=track(3);
  for(const laneIndex of [2,2,1])assert.equal(hit({laneIndex},3,true),false);
  assert.ok(hit({laneIndex:0},2,true));
  hit=track(4);
  assert.ok(!hit({y:300},2,true)&&!hit({y:10},5,true)&&hit({y:255},4,true));
});
