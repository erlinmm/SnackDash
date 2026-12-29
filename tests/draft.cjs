'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const math=require('../src/js/math.js');
require('../beta/draft.js');
const {Legacy:Draft,team,opening}=SnackDraft;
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

function invited(numbers=[24,21,27,50]){
  const g=game(numbers);
  g.runners.forEach((r,i)=>{r.y=110+i*40;});
  return Object.assign(g,{draft:new SnackDraft.Draft(),config:{cityIndex:0},phase:'playing',
    runnerX:()=>166,runnerY:r=>r.y,suppliesList:()=>[g.supplies.held]});
}

test('an invitation needs a visible midpoint, two different wings and five playable seconds',()=>{
  for(const ns of [[21,27],[24,21,21],[24,24,24],[24,27,40]]){
    const g=invited(ns);
    assert.equal(g.draft.tick(g),false);
  }
  for(const change of [g=>g.runners[0].gone=true,g=>g.runners[1].bibGone=true,
    g=>g.runners[2].drafted=true,g=>g.remaining=4.99,g=>g.phase='paused',
    g=>g.pendingSupply=true,g=>g.goFlash=.1,g=>g.throwing={} ]){
    const g=invited();change(g);
    assert.equal(g.draft.tick(g),false);
  }
  const g=invited(),d=g.draft,[a,l,h,b]=g.runners;
  assert.ok(d.tick(g));
  const q=d.current(g);
  assert.equal(q.lead,a);
  assert.deepEqual(q.numbers,[21,27]);
  assert.deepEqual([a,l,h,b].map(r=>d.waving(r)),[false,true,true,false]);
  g.supplies.held.number=5;
  assert.deepEqual(d.options(g,a),{opportunity:true,attempt:true,choice:true});
  assert.equal(d.capture(g,b),null);
  g.remaining=55.001;
  const shot={invitation:d.capture(g,a)};
  assert.equal(shot.invitation,q);
  g.remaining=55;
  assert.equal(d.capture(g,a),null);
  d.tick(g);
  assert.equal(d.pace(a),Infinity);
  assert.equal(d.settle(g,a,shot,false),5);
  assert.equal(d.total,1);
});

test('all snacks work, matching ones double the team bonus, and one bib counts only once',()=>{
  for(const [size,base] of [[3,5],[5,20],[7,100]])for(let s=2;s<=13;s++){
    const g=invited([24,21,27,18,30,15,33].slice(0,size).concat(21,27));
    g.supplies.held.number=s;
    const d=g.draft,lead=g.runners[0];
    assert.ok(d.tick(g));
    const q=d.capture(g,lead),perfect=math.matches(s,lead.number);
    assert.ok(q);
    assert.equal(d.settle(g,lead,{invitation:q},perfect),perfect?2*base:base);
    assert.equal(d.best,size);
    assert.equal(d.capture(g,lead),null);
    assert.equal(g.runners.filter(r=>r.drafted).length,size-1);
  }
});

test('serving a wing does not replace or shorten an invitation already on screen',()=>{
  const g=invited(),d=g.draft,[lead,low]=g.runners;
  d.tick(g);
  const q=d.current(g);
  assert.equal(d.settle(g,low,{},true),1);
  low.number=7;
  g.remaining-=4;
  assert.equal(d.waving(low),false);
  assert.equal(d.current(g),q);
  assert.deepEqual(q.numbers,[21,27]);
  assert.equal(d.settle(g,lead,{invitation:d.capture(g,lead)},false),5);
  assert.ok(!low.drafted);
});

test('v2 midpoint planner preserves difficulty, supplies and seeded openings on 50 levels',()=>{
  let planned=0;
  for(const c of math.LEVELS.slice(0,50))for(let seed=0;seed<4;seed++){
    const d=new math.NumberDirector(c,math.seededRandom(seed+38));
    const {numbers,held}=d.createLineup(),tray=d.createSupplies(numbers,held);
    const supplies=[tray.held,...tray.queue],old=numbers.slice();
    const p=SnackDraft.openingMidpoint(d,numbers,supplies,seed);
    if(p){
      planned++;
      assert.equal(2*p[0],p[1]+p[2]);
      assert.ok(p.every(n=>numbers.includes(n)));
    }
    assert.equal(new Set(numbers).size,c.runners);
    assert.deepEqual(numbers.map(math.bibGroup),old.map(math.bibGroup));
    assert.ok(d.check(numbers,supplies));
    assert.deepEqual(SnackDraft.openingMidpoint(d,old,supplies,seed),p);
    assert.deepEqual(old,numbers);
  }
  console.log('v2 midpoint openings / 200',planned);
  assert.ok(planned>180);
});
