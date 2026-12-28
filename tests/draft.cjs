'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const math=require('../src/js/math.js');
require('../beta/draft.js');
const {Draft,team,opening}=SnackDraft;
const lineup=values=>values.map((number,id)=>({id,number,successes:0}));
const game=values=>({runners:lineup(values),departing:[],remaining:60,
  supplies:{held:{number:3}},onScreen:r=>!r.gone});

test('individual, three, five and seven runners require complete nested pairs',()=>{
  for(const [size,factor] of [[1,1],[3,5],[5,20],[7,100]]){
    const g=game([72,21,27,18,30,15,33].slice(0,size)),d=new Draft();
    const numbers=g.runners.map(r=>r.number);
    assert.equal(d.hit(g,g.runners[0],24,3),factor);
    assert.deepEqual(g.runners.map(r=>r.number),numbers);
    assert.equal(d.total,Number(size>1));
    assert.equal(g.runners.filter(r=>r.drafted).length,size-1);
    assert.equal(d.hit(g,g.runners[0],24,3),1);
  }
  const [a,...outside]=lineup([72,21,18,30,15,33]);
  assert.deepEqual(team(outside,a,24,3),[]);
  const g=game([2,6,18]);
  assert.equal(new Draft().hit(g,g.runners[0],math.transformRunnerNumber(2,6),6),5);
});

test('4 race seconds, only last board, no self-assist or double count, direct refresh',()=>{
  const g=game([60,72,21,27,18]),d=new Draft(),[first,next,left]=g.runners;
  assert.equal(d.hit(g,first,30,2),1);
  first.number=30;
  assert.equal(team(g.runners,next,24,3,d.current(g)).length,4);
  assert.equal(team(g.runners,first,24,3,d.current(g)).length,2);
  first.gone=true;
  g.remaining=56.01;
  assert.equal(d.hit(g,next,24,3),20);
  assert.equal(d.burst.members.filter(r=>r.ghost).length,1);
  assert.equal(d.current(g).number,24);
  assert.equal(left.drafted,true);
  d.hit(g,left,7,3);
  assert.equal(left.drafted,false);
  g.remaining=52.01;
  assert.equal(d.current(g),null);
  assert.equal(d.hit(g,next,24,3),1);
});

test('choices use visible targets at release, pairs resolve at impact',()=>{
  const g=game([72,21,27,48]),d=new Draft(),[lead,low,high,other]=g.runners;
  assert.deepEqual(d.options(g,lead),{opportunity:true,choice:true,attempt:true});
  assert.deepEqual(d.options(g,other),{opportunity:true,choice:true,attempt:false});
  high.bibGone=true;
  assert.equal(d.hit(g,lead,24,3),1);
  assert.equal(d.options(g,lead).opportunity,false);
  assert.equal(low.drafted,undefined);
});

test('seeded openings preserve all 50 levels, groups, tray and supply coverage',()=>{
  let planned=0,plain=0;
  for(const c of math.LEVELS.slice(0,50))for(let seed=0;seed<4;seed++){
    const d=new math.NumberDirector(c,math.seededRandom(seed+38));
    const {numbers,held}=d.createLineup(),tray=d.createSupplies(numbers,held);
    const supplies=[tray.held,...tray.queue],old=numbers.slice();
    const hasPair=values=>{
      const runners=lineup(values);
      return supplies.some(({number:s})=>runners.some(r=>math.matches(s,r.number)&&
        team(runners,r,math.transformRunnerNumber(r.number,s),s).length));
    };
    plain+=Number(hasPair(old));
    opening(d,numbers,supplies,seed);
    planned+=Number(hasPair(numbers));
    assert.deepEqual(numbers.map(math.bibGroup),old.map(math.bibGroup));
    assert.equal(new Set(numbers).size,c.runners);
    assert.ok(d.check(numbers,supplies));
    const same=old.slice();
    opening(d,same,supplies,seed);
    assert.deepEqual(same,numbers);
  }
  assert.ok(planned>100&&planned>plain);
  console.log('200 openings with direct links, original / planned',plain,planned);
});
