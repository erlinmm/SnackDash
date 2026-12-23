'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {randomUUID}=require('node:crypto');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {store,WEEK}=require('../beta/store.cjs');
const {service}=require('../beta/server.cjs');
const {header,recompute}=require('../tools/score_verifier.cjs');
const grants={telemetry:true,cloudSave:true,publicBoard:true};
const empty={telemetry:false,cloudSave:false,publicBoard:false};
const origin='http://127.0.0.1:8787';
async function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'snackdash-'));
  const path=join(dir,'test.sqlite');
  let now=Date.UTC(2026,11,23),app,url;
  const db=store(path,'test'),a=db.invite(now),b=db.invite(now);
  async function restart(enabled=Object.keys(grants)){
    app?.close();
    app=service({origin,path,clock:()=>now,enabled});
    app.server.listen(0,'127.0.0.1');
    await once(app.server,'listening');
    url='http://127.0.0.1:'+app.server.address().port;
  }
  t.after(()=>{app?.close();db.close();rmSync(dir,{recursive:true});});
  await restart();
  async function post(route,body,s={},overrides={}){
    const r=await fetch(url+'/api/'+route,{method:'POST',headers:{origin,'content-type':'application/json',
      authorization:'Bearer '+s.token,...overrides},body:JSON.stringify(body)});
    assert.equal(r.headers.get('cache-control'),'no-store');
    return r.json();
  }
  const login=(pass=a,g=grants)=>post('login',{pass,adult:true,grants:g,policy:1});
  return {login,post,a,b,db,path,restart,advance:ms=>{now+=ms;},clock:()=>now};
}
const read=s=>({op:'read',account:s.account,generation:1});
const write=(s,score)=>({...read(s),op:'write',version:0,ids:[randomUUID()],
  patch:{...SnackCloudProgress.empty(),best:{1:score}}});
const board={op:'board',level:0,offset:0};
const start={op:'weeklyStart',level:1};
function submission(c){
  const race=header(1,c.seed),actions=[];
  return {op:'submit',id:c.id,tape:{...race,actions,result:recompute(race,actions)}};
}
function event(at){
  const id=randomUUID();
  return {Name:'tour_open',EventNamespace:'custom.snackdash',OriginalId:id,OriginalTimestamp:new Date(at).toISOString(),
    Payload:{schema:1,id,kind:'open',at,version:'b1',region:'unspecified',channel:'beta',environment:'test'}};
}
test('closed by default, exact origin, adult eligibility, scopes, expiry and database isolation',async t=>{
  const {login,post,restart,a,advance,path}=await setup(t);
  assert.throws(()=>store(path,'live'));
  assert.throws(()=>service({origin,path,environment:'live'}));
  const body={pass:a,adult:true,grants,policy:1};
  assert.equal((await post('login',body,{}, {origin:'https://wrong.example'})).status,'denied');
  assert.equal((await post('login',{...body,adult:false})).status,'denied');
  assert.equal((await post('login',{...body,pass:'X'.repeat(32)})).status,'denied');
  const s=await login(a,empty);
  assert.equal(s.account,undefined);
  assert.equal((await post('scores',board,s)).status,'denied');
  const all=await login();
  advance(8*3600000);
  assert.equal((await post('sync',read(all),all)).status,'denied');
  await restart([]);
  assert.equal((await login()).status,'paused');
  assert.equal((await login(a,empty)).status,'ok');
  advance(60*86400000);
  assert.equal((await login(a,empty)).status,'denied');
});
test('concurrent conditional save, restart, stale sessions, account isolation and tombstone',async t=>{
  const {login,post,restart,b}=await setup(t);
  const s=await login(),other=await login(b),s2=await login();
  assert.equal((await post('sync',read(s),other)).status,'denied');
  const results=await Promise.all([post('sync',write(s,123),s),post('sync',write(s2,777),s2)]);
  assert.deepEqual(results.map(x=>x.status).sort(),['conflict','ok']);
  await restart();
  assert.equal((await post('sync',read(s),s)).status,'denied');
  const next=await login();
  assert.deepEqual(await post('sync',read(next),next),results.find(x=>x.status==='ok'));
  assert.equal((await post('scores',board,next)).total,0);
  assert.equal((await post('sync',{...read(next),op:'delete'},next)).status,'deleted');
  assert.equal((await post('sync',write(next,999),next)).status,'deleted');
  assert.equal((await login()).status,'retired');
});
test('event batches are validated and atomic, revocation rotates identity, old sessions fail',async t=>{
  const {login,post,db,clock}=await setup(t);
  const s=await login(),other=await login(),e=event(clock());
  const send=(...Events)=>post('events',{Events},s);
  assert.equal((await send(e,e)).code,200);
  assert.equal((await send(e)).code,200);
  const changed=structuredClone(e);
  changed.Payload.at--;changed.OriginalTimestamp=new Date(changed.Payload.at).toISOString();
  assert.equal((await send(event(clock()),changed)).code,409);
  assert.equal((await send({...e,email:'disallowed'})).code,400);
  assert.equal(db.sql('SELECT COUNT(*) n FROM events').get().n,1);
  await post('erase',{scope:'telemetry',confirm:true},s);
  assert.equal(db.sql('SELECT COUNT(*) n FROM events').get().n,0);
  assert.equal((await post('scores',board,other)).status,'denied');
  assert.notEqual((await login()).binding,s.binding);
});
test('server replay, quarantine, concurrent retries, persistent receipts, UTC rollover and erasure',async t=>{
  const {login,post,db,advance,restart,b}=await setup(t);
  let s=await login();
  const score=body=>post('scores',body,s);
  const early=submission(await score(start));
  assert.equal((await score(early)).reason,'timing');
  const fake=submission(await score(start));
  fake.tape.result.score=9000;
  advance(62000);
  assert.equal((await score(fake)).reason,'result');
  assert.equal((await score(board)).total,0);
  const appeal={op:'appeal',id:fake.id};
  assert.equal((await score(appeal)).state,'open');
  const valid=submission(await score(start));
  advance(62000);
  assert.equal((await post('scores',valid,await login(b))).status,'denied');
  const replies=await Promise.all(Array.from({length:12},()=>score(valid)));
  assert.equal(replies[0].status,'verified');
  for(const reply of replies)assert.deepEqual(reply,replies[0]);
  const list=await score(board);
  assert.equal(list.total,1);
  assert.equal(list.me.rank,1);
  assert.deepEqual(list.rows,[list.me]);
  assert.equal(JSON.stringify(list).includes(s.account),false);
  assert.equal((await score({...board,level:1})).me.alias,list.me.alias);
  await restart();s=await login();
  assert.deepEqual(await score(valid),replies[0]);
  assert.equal((await score({...valid,tape:fake.tape})).status,'conflict');
  advance(WEEK);
  assert.equal((await score(board)).status,'denied');
  s=await login();
  assert.equal((await score(board)).total,0);
  assert.deepEqual(await score({...board,offset:1}),list);
  assert.equal((await post('erase',{scope:'all',confirm:true},s)).status,'deleted');
  assert.equal((await login()).status,'denied');
  for(const table of ['ranks','tickets','appeals'])assert.equal(db.sql('SELECT COUNT(*) n FROM '+table).get().n,0);
});
test('32 independent players persist saves under concurrent traffic, then hit launch cap',async t=>{
  const {db,clock,login,post}=await setup(t);
  const codes=Array.from({length:32},()=>db.invite(clock()));
  const sessions=await Promise.all(codes.map(code=>login(code)));
  await Promise.all(sessions.map(async(s,i)=>{
    assert.equal((await post('sync',write(s,i),s)).status,'ok');
    for(let n=0;n<8;n++)assert.equal((await post('sync',read(s),s)).data.best[1],i);
  }));
  const s=sessions[0];
  for(let n=0;n<12;n++)assert.equal((await post('scores',start,s)).status,'ready');
  assert.equal((await post('scores',start,s)).status,'limited');
});
test('withdrawal during a replay cannot republish deleted results',async t=>{
  const {login,post,db,advance}=await setup(t);
  const s=await login();
  const body=submission(await post('scores',start,s));
  advance(62000);
  const [decision,withdrawal]=await Promise.all([
    post('scores',body,s),post('erase',{scope:'publicBoard',confirm:true},s)
  ]);
  assert.equal(withdrawal.status,'deleted');
  // Either ordering is valid. The final state must be empty in both cases.
  assert.ok(['denied','verified'].includes(decision.status));
  assert.equal(db.sql('SELECT count(*) n FROM tickets').get().n,0);
  assert.equal((await post('scores',board,await login())).total,0);
});
