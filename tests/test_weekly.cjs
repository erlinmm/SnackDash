'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mockScores}=require('../tools/mock_scores.cjs');
const {header,recompute}=require('../tools/score_verifier.cjs');
const MONDAY=Date.parse('2026-12-21T00:00:00Z'),WEEK=604800000;
const read=(send,level=0,offset=0)=>send({op:'board',level,offset});
async function fixture(t,initial=MONDAY){
  let time=initial;
  const service=mockScores({now:()=>time,seed:()=>42});
  await service.listen();
  t.after(service.close);
  const player=(name,options)=>service.client(service.issue(name,{weekly:true,...options}));
  async function prepare(send,level=1,target=2,op='weeklyStart'){
    const challenge=await send({op,level});
    assert.equal(challenge.status,'ready');
    const race=header(level,42),actions=target?[[90,'target',target]]:[];
    time+=70000;
    return {op:'submit',id:challenge.id,tape:{...race,actions,result:recompute(race,actions)}};
  }
  return {service,player,prepare,advance:ms=>{time+=ms;}};
}

test('one best per player per scope, competition ranks, anonymous top ten and personal place',async t=>{
  const {player,prepare}=await fixture(t);
  const a=player('private-account'),b=player('other'),c=player('third');
  await a(await prepare(a,1,0));
  await a(await prepare(a,17));
  await a(await prepare(a,17,1));
  await b(await prepare(b));
  await c(await prepare(c,1,1));
  const all=await read(a);
  assert.deepEqual(all.rows.map(r=>[r.rank,r.score,r.level]),[[1,1,17],[1,1,1],[3,-2,1]]);
  assert.deepEqual(all.me,all.rows[0]);
  assert.deepEqual(Object.keys(all.me).sort(),['alias','level','rank','score']);
  assert.doesNotMatch(JSON.stringify(all),/private-account/);
  const race=await read(a,1);
  assert.deepEqual(race.me,{...all.me,rank:2,score:0,level:1});
  assert.equal((await read(b,17)).me,null);
  for(let i=0;i<8;i++){
    const send=player('extra'+i);
    await send(await prepare(send,1,0));
  }
  const last=await read(c);
  assert.equal(last.total,11);
  assert.equal(last.rows.length,10);
  assert.equal(last.me.rank,11);
  assert.equal(new Set(last.rows.map(r=>r.alias)).size,10);
});

test('server decision time at UTC Monday determines week and resubmission never moves a score',async t=>{
  const {player,prepare,advance}=await fixture(t,MONDAY-140000);
  const send=player('a');
  const first=await prepare(send);
  await send(first);
  const old=await read(send);
  const next=await prepare(send,1,0);
  assert.deepEqual(await read(send,0,1),old);
  assert.equal((await read(send)).total,0);
  await send(first);
  await send(next);
  const current=await read(send);
  assert.equal(current.start,MONDAY);
  assert.equal(current.end,MONDAY+WEEK);
  assert.equal(current.me.score,0);
  assert.notEqual(current.me.alias,old.me.alias);
  advance(WEEK);
  assert.deepEqual(await read(send,0,1),current);
  assert.equal((await read(send)).total,0);
  assert.equal((await read(send,0,2)).status,'invalid');
});

test('scope and eligibility enforced by service, ordinary verified games stay private',async t=>{
  const {player,prepare}=await fixture(t);
  const send=player('a');
  for(const options of [{adult:false},{consent:false},{weekly:false}]){
    const denied=player('a',options);
    assert.equal((await read(denied)).status,'denied');
    assert.equal((await denied({op:'weeklyStart',level:1})).status,'denied');
  }
  assert.equal((await player('b',{maxLevel:1})({op:'weeklyStart',level:2})).status,'denied');
  for(const level of [-1,51,1.5,'0',null])assert.equal((await read(send,level)).status,'invalid');
  for(const extra of [{score:100},{alias:'me'},{account:'other'},{paused:false}])
    assert.equal((await send({op:'board',level:0,offset:0,...extra})).status,'invalid');
  const body=await prepare(send,1,2,'start');
  assert.equal((await send(body)).status,'verified');
  assert.equal((await read(send)).total,0);
  assert.equal((await send({op:'appeal',id:body.id})).status,'denied');
});

test('quarantine, private appeal, operator review, expiry and erasure never promote a score',async t=>{
  const {service,player,prepare,advance}=await fixture(t);
  const a=player('a'),b=player('b');
  const body=await prepare(a);
  body.tape.result.score=999999;
  assert.equal((await a(body)).status,'quarantined');
  const query={op:'appeal',id:body.id};
  assert.equal((await b(query)).status,'denied');
  assert.equal((await a({...query,text:'personal'})).status,'invalid');
  const ticket=await a(query);
  assert.equal(ticket.state,'open');
  assert.deepEqual(await a(query),ticket);
  assert.equal(service.board.cases().length,1);
  assert.equal(service.board.resolve(ticket.ref),true);
  assert.equal((await a(query)).state,'reviewed');
  assert.equal((await read(b)).total,0);
  await a(await prepare(a));
  assert.equal((await read(b)).total,1);
  advance(600000);
  assert.equal((await a(query)).status,'denied');
  service.revoke('a');
  assert.deepEqual(service.board.cases(),[]);
  assert.equal((await read(a)).status,'denied');
  assert.equal((await read(b)).total,0);
});

test('pause isolates publication and cannot be bypassed by retry after resume',async t=>{
  const {service,player,prepare}=await fixture(t);
  const a=player('a');
  const body=await prepare(a);
  service.board.pause(true);
  assert.equal((await read(a)).status,'paused');
  assert.equal((await a({op:'weeklyStart',level:1})).status,'paused');
  const receipt=await a(body);
  assert.equal(receipt.status,'verified');
  assert.equal((await a(await prepare(a,1,2,'start'))).status,'verified');
  service.board.pause(false);
  assert.deepEqual(await a(body),receipt);
  assert.equal((await read(a)).total,0);
  const next=await prepare(a);
  await Promise.all([a(next),a(next)]);
  assert.equal((await read(a)).total,1);
  assert.equal(service.stats.verified,3);
});

require('../src/js/competition.js');
test('client keeps weekly opt-in separate, cancels stale reads and never ranks an ordinary start',async()=>{
  const profile={active:()=>true};
  const build={profile:'production',releasedCities:5,options:{mode:'tour'}};
  const {api,take,finished}=SnackCompetitionClient.create(profile,build);
  const gate={publicBoard:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  const race=header(1,42);
  const local=SnackRules.snapshot(1,123,build,false);
  let signal,complete,calls=0;
  const request=async(body,controller)=>{
    calls++;
    if(body.op==='weeklyStart')return {...race,status:'ready',id:'race',ttlMs:180000};
    if(body.op==='submit')return new Promise(resolve=>{complete=resolve;});
    signal=controller;
    return new Promise(()=>{});
  };
  const grant={confirmed:true,profile,policy,request};
  assert.ok(api.connect(grant));
  assert.equal((await api.weekly.board()).status,'denied');
  assert.equal(await api.weekly.prepare(1),false);
  assert.equal(calls,0);
  assert.ok(api.connect({...grant,weekly:true}));
  assert.ok(await api.weekly.prepare(1));
  assert.equal(take(local,false),local);
  assert.ok(await api.weekly.prepare(1));
  const rules=take(local,false,true);
  finished({rules,recorder:{export:()=>({...race,actions:[],result:{score:0}})}});
  const lookup=api.weekly.board();
  api.weekly.cancel();
  assert.equal(signal.aborted,true);
  await lookup;
  assert.equal(api.status(),'submitting');
  complete({status:'verified',id:'race',score:0,level:1});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(api.weekly.last(),{level:1,status:'verified'});
  const stale=api.weekly.board();
  api.disconnect();
  await stale;
  assert.equal(signal.aborted,true);
  assert.equal(api.weekly.last(),null);
});

test('revoking public standings in one tab retires another tab’s prepared race',async()=>{
  require('../src/js/profile_store.js');
  const rows=new Map();
  const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:key=>rows.get(key)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const build={profile:'production',releasedCities:5,options:{mode:'tour'}};
  const gate={publicBoard:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  let requests=0;
  const tab=()=>{
    const profile=SnackProfiles.open(storage);
    const client=SnackCompetitionClient.create(profile,build);
    assert.ok(client.api.connect({confirmed:true,profile,weekly:true,policy,request:async()=>{
      requests++;
      return {...header(1,42),status:'ready',id:'race',ttlMs:180000};
    }}));
    return client;
  };
  const a=tab(),b=tab();
  assert.ok(await b.api.weekly.prepare(1));
  assert.ok(a.api.revoke());
  const local=SnackRules.snapshot(1,9,build,false);
  assert.equal(b.take(local,false,true),local);
  assert.equal((await b.api.weekly.board()).status,'denied');
  assert.equal(requests,1);
});
