'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['math','daily','puzzles','combo_puzzles','city_missions'])require('../src/js/'+name+'.js');
const {bands,solve}=require('../tools/generate_daily.cjs');
const D=DailyTour;
test('three offline puzzles per UTC day with a verified, reachable optimum',()=>{
  assert.equal(D.day(Date.parse('2026-12-18T23:59:59Z'))+1,D.day(Date.parse('2026-12-19T01:00:00+01:00')));
  assert.equal(ComboPuzzles.length,270);
  assert.equal(new Set(ComboPuzzles.map(([seed])=>seed)).size,270);
  for(let d=20000;d<20090;d++)for(let v=0;v<3;v++){
    const {board,best}=D.read(D.code(d,v),20090);
    const [min,max]=bands[v];
    assert.ok(best>=min&&best<=max);
    const result=solve(board);
    assert.equal(result.longest,best);
    assert.ok(result.shortest>=3&&result.shortest+4<=best);
    assert.equal(new Set(board.bibs).size,4);
    assert.equal(new Set(board.slots).size,4);
    assert.ok(new Set(D.moves(board).map(p=>p[1])).size>=2);
    assert.deepEqual(D.read(D.code(d,v),20090).board,board);
  }
  for(const id of ['T1-20000-0','C2-20000-4','<img>','C2-20000-1?x','C2-20001-0'])
    assert.equal(D.read(id,20000),null);
});
test('T1 codes remain readable without entering them in the new score table',()=>{
  for(let d=20000;d<20028;d++)for(let i=0;i<3;i++){
    const q=D.archived('T1-'+d+'-'+i,20027);
    assert.equal(q.path.length,4);
    assert.ok(q.bibs.includes(q.path[0]));
  }
  assert.equal(D.archived('T1-20001-0',20000),null);
  assert.equal(D.archived('C2-20000-0',20000),null);
});
test('four snacks can target any runner, no forced refill and no penalty for exploring',()=>{
  const b={seed:201,bibs:[25,7,11,9],slots:[2,4,8,3],combo:99};
  assert.deepEqual(D.moves(b),[[3,3]]);
  assert.equal(D.play(b,0,0),null);
  const c=D.play(b,3,3);
  assert.deepEqual(c.bibs,[25,7,11,3]);
  assert.equal(c.slots[3],D.next(b));
  assert.equal(c.combo,100);
  assert.deepEqual(c.slots.slice(0,3),b.slots.slice(0,3));
  assert.deepEqual(b.bibs,[25,7,11,9]);
  b.slots[3]=6;b.bibs[3]=3;
  assert.equal(D.play(b,3,3).bibs[3],18);
  b.slots[3]=3;
  assert.equal(D.play(b,3,3).bibs[3],9);
  b.slots[3]=10;
  assert.deepEqual(D.moves(b),[]);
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
