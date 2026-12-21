'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mockScores}=require('../tools/mock_scores.cjs');
const {header,recompute}=require('../tools/score_verifier.cjs');
require('../src/js/competition.js');

async function fixture(t){
  let time=0;
  const service=mockScores({now:()=>time,seed:()=>42});
  const url=await service.listen();
  t.after(service.close);
  const ticket=service.issue('A');
  const send=service.client(ticket);
  const start=(level=1)=>send({op:'start',level});
  return {service,url,ticket,send,start,advance:ms=>{time+=ms;}};
}
const race=header(1,42),actions=[[90,'target',2]];
const tape={...race,actions,result:recompute(race,actions)};
const submission=(c,data=tape)=>({op:'submit',id:c.id,tape:data});

test('Node runs the release rules without a DOM across all 50 races',()=>{
  assert.equal(typeof document,'undefined');
  assert.equal(tape.result.score,1);
  for(let level=1;level<=50;level++){
    const h=header(level,level%2?0:0xffffffff);
    const actual=recompute(h,[]);
    assert.deepEqual([actual.ticks,actual.score,actual.award],[3690,0,null]);
  }
});

test('concurrent retries return one server receipt and commit only one result',async t=>{
  const {service,start,send,advance}=await fixture(t);
  const c=await start();
  assert.equal(c.status,'ready');
  advance(61500);
  const body=submission(c);
  const reordered=submission(c,Object.fromEntries(Object.entries(tape).reverse()));
  const replies=await Promise.all([send(body),send(reordered),service.client(service.issue('A'))(body)]);
  for(const r of replies)assert.deepEqual(r,{status:'verified',id:c.id,level:1,score:1});
  assert.deepEqual(service.inspect('A'),{count:1,best:{1:1}});
  assert.deepEqual(service.stats,{issued:1,verified:1,replayed:1,duplicates:2,quarantined:0});
  assert.equal((await send(submission(c,{...tape,actions:[]}))).status,'conflict');
  const next=await start();
  assert.notEqual(next.id,c.id);
  advance(62000);
  const miss=[[90,'target',1]];
  const negative=await send(submission(next,{...race,actions:miss,result:recompute(race,miss)}));
  assert.equal(negative.score,-2);
  assert.deepEqual(service.inspect('A'),{count:2,best:{1:1}});
});

test('a changed challenge, fabricated score, invalid target or late action is quarantined',async t=>{
  const {service,start,send,advance}=await fixture(t);
  const changed=[
    ['challenge',{seed:22}],['challenge',{version:123}],['challenge',{rulesVersion:'other'}],
    ['challenge',{level:11}],['challenge',{bufferInput:false}],['challenge',{opening:true}],
    ['challenge',{matches:true}],['result',{result:{...tape.result,score:500001}}],
    ['result',{result:{...tape.result,award:'gold'}}],['result',{actions:[]}],
    ['actions',{actions:[[90,'target',99999]]}],['actions',{actions:[[90,'mega',0]]}],
    ['actions',{actions:[[90,'target',2],[91,'target',3]]}],
    ['actions',{actions:[[90,'swap',0],[89,'swap',1]]}],
    ['actions',{actions:[[4000,'target',2]]}],['actions',{actions:Array(4097).fill([90,'swap',0])}]
  ];
  for(const [reason,patch] of changed){
    const c=await start();
    advance(70000);
    const invalid=submission(c,{...tape,...patch});
    const reply=await send(invalid);
    assert.deepEqual(reply,{status:'quarantined',reason,id:c.id});
    assert.deepEqual(await send(invalid),reply);
    assert.equal((await send(submission(c))).status,'conflict');
  }
  assert.equal(service.stats.quarantined,changed.length);
  assert.deepEqual(service.inspect('A'),{count:0,best:{}});
});

test('server time, final flight, restart, challenge expiry and receipt expiry',async t=>{
  const {service,start,send,advance}=await fixture(t);
  const old=await start(),c=await start();
  assert.equal((await send(submission(old))).status,'denied');
  advance(61499);
  assert.equal((await send(submission(c))).reason,'timing');
  const late=await start();
  // Runner 18 is still on screen at the buzzer for this release and seed.
  const last=[[3689,'target',18]];
  const flight=recompute(race,last);
  assert.equal(flight.ticks,3714);
  advance(61500);
  assert.equal((await send(submission(late,{...race,actions:last,result:flight}))).reason,'timing');
  const expired=await start();
  advance(expired.ttlMs);
  assert.equal((await send(submission(expired))).status,'expired');
  const valid=await start();
  advance(70000);
  assert.equal((await send(submission(valid))).status,'verified');
  advance(600000);
  assert.equal((await send(submission(valid))).status,'expired');
  assert.equal(service.stats.verified,1);
});

test('HTTP enforces ticket scope, entitlement, size limits, revocation and throttling',async t=>{
  const {service,ticket,url,send,start,advance}=await fixture(t);
  const post=(text,token=ticket.token)=>fetch(url,{method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:text});
  assert.equal((await post('{')).status,400);
  assert.equal((await post('x'.repeat(131073))).status,413);
  assert.equal((await post('{}','invalid')).status,403);
  for(const options of [{adult:false},{consent:false},{maxLevel:3}]){
    const client=service.client(service.issue('restricted',options));
    assert.equal((await client({op:'start',level:4})).status,'denied');
  }
  for(const level of [0,51,1.5,'1'])assert.equal((await start(level)).status,'denied');
  assert.equal((await send({op:'start',level:1,seed:42})).status,'invalid');
  const c=await start();
  advance(70000);
  assert.equal((await service.client(service.issue('B'))(submission(c))).status,'denied');
  service.revoke('A');
  assert.equal((await send(submission(c))).status,'denied');
  const fresh=service.client(service.issue('A'));
  assert.equal((await fresh(submission(c))).status,'denied');
  for(let i=0;i<12;i++)assert.equal((await fresh({op:'start',level:1})).status,'ready');
  assert.equal((await fresh({op:'start',level:1})).status,'limited');
  assert.equal(service.stats.replayed,0);
});

const build={profile:'production',releasedCities:5,options:{mode:'tour'}};
const policy=(adult=true,consent=true)=>{
  const gate={publicBoard:true};
  return {audience:adult?'adult':'child',platform:gate,region:gate,audiencePolicy:gate,
    consent:{publicBoard:consent}};
};
const rules=SnackRules.snapshot(1,123,build,false);
const ready={...race,status:'ready',id:'test',ttlMs:180000};

test('no automatic, guest, child, cross-profile, debug or practice submission',async()=>{
  const profile={active:()=>true};
  let calls=0;
  const grant={confirmed:true,profile,policy,request:async()=>{calls++;return ready;}};
  const {api,take}=SnackCompetitionClient.create(profile,build);
  assert.equal(await api.prepare(1),false);
  for(const overrides of [{confirmed:false},{profile:{}},{policy:()=>policy(false)},{policy:()=>policy(true,false)}]){
    assert.equal(api.connect({...grant,...overrides}),false);
    assert.equal(await api.prepare(1),false);
  }
  for(const patch of [{profile:'preview'},{debug:true},{namespace:'trial:'},{options:{mode:'practice'}}]){
    assert.equal(SnackCompetitionClient.create(profile,{...build,...patch}).api.connect(grant),false);
  }
  assert.equal(calls,0);
  assert.ok(api.connect(grant));
  for(const local of [{...rules,level:2},{...rules,debug:true},{...rules,official:false},rules]){
    assert.ok(await api.prepare(1));
    assert.equal(take(local,local===rules),local);
    assert.equal(take(rules,false),rules);
  }
  assert.equal(calls,4);
});

test('play cancels an unfinished prepare, stale account cannot submit, disconnect aborts pending work',async()=>{
  let active=true,signal;
  const profile={active:()=>active};
  const {api,take,finished}=SnackCompetitionClient.create(profile,build);
  const grant={confirmed:true,profile,policy,request:(_,s)=>{signal=s;return new Promise(()=>{});}};
  assert.ok(api.connect(grant));
  const prepare=api.prepare(1);
  assert.equal(take(rules,false),rules);
  assert.equal(await prepare,false);assert.ok(signal.aborted);
  let calls=0;
  api.connect({...grant,request:async()=>{calls++;return ready;}});
  assert.ok(await api.prepare(1));
  const bound=take(rules,false);
  assert.equal(bound.challengeId,'test');
  active=false;
  finished({rules:bound,recorder:{export:()=>tape}});
  assert.equal(calls,1);assert.equal(api.status(),'local');
  active=true;
  api.connect({...grant,request:(body,s)=>body.op==='start'?ready:grant.request(body,s)});
  await api.prepare(1);
  finished({rules:take(rules,false),recorder:{export:()=>tape}});
  assert.equal(api.status(),'submitting');
  api.disconnect();
  assert.ok(signal.aborted);
  assert.equal(await api.retry(),false);
});

test('consent withdrawal discards a prepared race and a lost receipt cannot transfer profiles',async()=>{
  const profile={active:()=>true};
  const {api,take,finished}=SnackCompetitionClient.create(profile,build);
  let consent=true,attempts=0;
  const grant={confirmed:true,profile,policy:()=>policy(true,consent),request:async body=>{
    if(body.op==='start')return ready;
    attempts++;
    return {status:'verified',id:'another',level:1,score:tape.result.score};
  }};
  assert.ok(api.connect(grant));
  assert.ok(await api.prepare(1));
  consent=false;
  assert.equal(take(rules,false),rules);
  assert.equal(api.status(),'local');
  consent=true;
  assert.ok(api.connect(grant));
  assert.ok(await api.prepare(1));
  finished({rules:take(rules,false),recorder:{export:()=>tape}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(api.status(),'pending');
  assert.equal(api.receipt(),null);
  consent=false;
  assert.equal(await api.retry(),false);
  assert.equal(attempts,1);
  consent=true;
  assert.ok(api.connect(grant));
  assert.equal(await api.retry(),false);
  assert.equal(attempts,1);
});
