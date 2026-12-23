'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {mockCloud}=require('../tools/mock_cloud.cjs');
for(const file of ['capabilities','profile_store','rules','cloud_save'])require('../src/js/'+file+'.js');
const build={profile:'production',options:{mode:'tour'}};
const gate={cloudSave:true};
const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
function memory(){
  const data=new Map();
  return {get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
async function setup(t){
  const server=mockCloud();
  await server.listen();
  t.after(()=>server.close());
  function device(account='adult1',storage=memory(),config=build){
    const profile=SnackProfiles.open(storage),client=SnackCloud.create(profile,config);
    const ticket=server.issue(account),request=server.client(ticket);
    const grant={account,generation:ticket.generation,request,profile,confirmed:true,policy};
    const connect=override=>client.connect({...grant,...override});
    t.after(client.disconnect);
    function race(n,score,reward=false){
      const d=profile.load();d.best[n]=score;
      assert.ok(profile.save(d));
      const run={rules:SnackRules.snapshot(n,1,config,false)};
      client.finished(run,reward);client.finished(run);
    }
    return {profile,client,connect,grant,request,storage,race};
  }
  return {server,device};
}
test('phone to tablet restores tour only and upgrades regular stamps',async t=>{
  const {server,device}=await setup(t),a=device(),b=device();
  const d=a.profile.load();
  Object.assign(d,{best:{1:500},stamps:[1],regularStamps:[1],souvenirs:[1],
    sound:false,unlockedCities:2,invitationsAcknowledged:[1]});
  a.profile.save(d);a.profile.winBoss(0);a.profile.readEdition(0);
  a.profile.savePractice({swaps:{1:8}});a.profile.saveCounters({races:10});
  assert.ok(await a.connect());assert.ok(await b.connect());
  const restored=b.profile.load();
  assert.equal(restored.sound,true);assert.equal(restored.best[1],500);
  assert.deepEqual(restored.regularStamps,[1]);assert.ok(b.profile.bossWon(0)&&b.profile.editionRead(0));
  assert.deepEqual(b.profile.practice().swaps,{});assert.equal(b.profile.counters(),null);
  assert.deepEqual(Object.keys(server.inspect('adult1').data).sort(),Object.keys(SnackCloudProgress.empty()).sort());
  restored.best[1]=2000;restored.regularStamps=[];b.profile.save(restored);
  await b.client.flush();await a.client.flush();
  assert.deepEqual(a.profile.load().regularStamps,[]);
  assert.deepEqual(a.profile.load().souvenirs,[1]);assert.equal(a.profile.load().best[1],2000);
});
test('ten offline races survive reload and lost HTTP acknowledgement',async t=>{
  const {server,device}=await setup(t),a=device();
  assert.equal(await a.connect({request:async()=>{throw Error('offline')}}),false);
  for(let n=1;n<=10;n++)a.race(n,300+n);
  assert.equal(a.profile.cloud.pending().length,10);a.client.disconnect();
  const b=device('adult1',a.storage);
  assert.equal(await b.connect({request:async(body,signal)=>{
    const result=await b.request(body,signal);
    if(body.op==='write')throw Error('lost response');
    return result;
  }}),false);
  assert.equal(b.profile.cloud.pending().length,10);
  assert.ok(await b.connect());
  assert.equal(server.inspect('adult1').ids.size,10);
  assert.equal(b.profile.cloud.pending().length,0);
  const c=device();await c.connect();assert.equal(c.profile.load().best[10],310);
});
test('fifth race, important rewards and delta uploads',async t=>{
  const {server,device}=await setup(t),a=device(),writes=[];
  await a.connect({request:(body,signal)=>{
    if(body.op==='write')writes.push(body);
    return a.request(body,signal);
  }});
  for(let i=1;i<5;i++)a.race(i,100);
  assert.equal(server.stats.reads,1);assert.equal(server.stats.writes,0);
  a.race(5,150);
  assert.equal(a.client.status(),'syncing');
  await a.client.flush();assert.equal(writes[0].ids.length,5);
  a.race(6,3000,true);assert.equal(a.client.status(),'syncing');await a.client.flush();
  assert.deepEqual(writes[1].patch.best,{6:3000});
  assert.equal(server.inspect('adult1').ids.size,6);
});
test('interleaved writes retry on version conflict, preserving both devices',async t=>{
  const {device,server}=await setup(t),a=device(),b=device();
  await b.connect();let once=true;
  await a.connect({request:async(body,signal)=>{
    if(once&&body.op==='write'){
      once=false;b.race(1,4000);b.race(2,50);await b.client.flush();
    }
    return a.request(body,signal);
  }});
  a.race(1,1000);a.race(3,40);assert.ok(await a.client.flush());
  assert.equal(server.stats.conflicts,1);
  assert.deepEqual(a.profile.load().best,{1:4000,2:50,3:40});
  await b.client.flush();assert.deepEqual(b.profile.load().best,a.profile.load().best);
});
test('no guest traffic, independent consent, no profile or account crossover',async t=>{
  const {server,device}=await setup(t),a=device();
  for(const audience of ['child','guest','unknown'])
    assert.equal(await a.connect({policy:()=>({...policy(),audience})}),false);
  assert.equal(await a.connect({confirmed:false}),false);
  assert.equal(await a.connect({policy:()=>({...policy(),consent:{telemetry:true}})}),false);
  assert.equal(await device('beta',memory(),{...build,profile:'preview'}).connect(),false);
  assert.equal(server.stats.reads,0);
  await a.connect();a.race(1,100);
  a.profile.select('owl');assert.equal(await a.client.flush(),false);
  const owl=device('adult1',a.storage);assert.equal(await owl.connect(),false);
  assert.ok(await device('adult2',a.storage).connect());
  assert.equal(server.stats.writes,0);
  assert.equal((await a.request({op:'read',account:'adult2',generation:1})).status,'denied');
});
test('delete is explicit and stale devices cannot revive data',async t=>{
  const {device,server}=await setup(t),a=device(),b=device();
  await a.connect();await b.connect();b.race(2,2800);
  assert.equal(await a.client.removeCloud(false),false);
  assert.ok(await a.client.removeCloud(true));
  assert.equal(await b.client.flush(),false);assert.equal(b.client.status(),'deleted');
  assert.equal(b.profile.load().best[2],2800);
  assert.equal(await device().connect(),false);
  assert.equal(server.inspect('adult1').data,undefined);
});
test('local erase during read cannot import into replacement, unlink keeps local data',async t=>{
  const {device}=await setup(t),a=device(),b=device();
  await a.connect();a.race(1,40);await a.client.flush();
  assert.ok(a.client.unlink());assert.equal(a.profile.load().best[1],40);
  assert.equal(await device('other',a.storage).connect(),false);
  assert.equal(await b.connect({request:async(body,signal)=>{
    const result=await b.request(body,signal);b.profile.erase();return result;
  }}),false);
  assert.deepEqual(SnackProfiles.open(b.storage).load().best,{});
});
test('legacy cloud fixtures migrate and unknown schemas fail closed',async t=>{
  const {device,server}=await setup(t);
  server.issue('old',{schema:1,rules:'medals-v1',best:{6:2500},stamps:[6]});
  const old=device('old');assert.ok(await old.connect());assert.deepEqual(old.profile.load().stamps,[6]);
  for(const [account,data] of [['future',{schema:99}],['wrong',{rules:'unknown'}],['bad',{best:{0:-1}}]]){
    server.issue(account,{...SnackCloudProgress.empty(),...data});
    const d=device(account);assert.equal(await d.connect(),false);assert.equal(d.client.status(),'invalid');
  }
  assert.equal(server.stats.writes,0);
});
test('practice, revoked permission and failed delete leave local progress intact',async t=>{
  const {device,server}=await setup(t),a=device();
  let permitted=true;
  await a.connect({policy:()=>({...policy(),consent:{cloudSave:permitted}})});
  a.client.finished({rules:SnackRules.snapshot(1,9,build,false,{mode:'practice'})},true);
  assert.equal(a.profile.cloud.pending().length,0);
  a.race(2,50);permitted=false;
  assert.equal(await a.client.flush(),false);
  assert.equal(server.stats.writes,0);
  await a.connect({request:(body,signal)=>body.op==='delete'?Promise.reject(Error('offline')):a.request(body,signal)});
  assert.equal(await a.client.removeCloud(true),false);
  assert.equal(a.client.status(),'delete-unconfirmed');
  assert.equal(a.profile.load().best[2],50);assert.equal(server.stats.deletes,0);
});
test('one reconnect drains a multi-batch backlog including a short tail after a lost receipt',async t=>{
  const {server,device}=await setup(t),a=device();
  await a.connect({request:async()=>{throw Error('offline');}});
  for(let i=1;i<=103;i++)a.race((i-1)%50+1,1000+i);
  a.client.disconnect();
  const b=device('adult1',a.storage);
  assert.equal(await b.connect({request:async(body,signal)=>{
    const result=await b.request(body,signal);
    if(body.op==='write')throw Error('receipt lost');
    return result;
  }}),false);
  assert.equal(server.inspect('adult1').ids.size,50);
  assert.equal(b.profile.cloud.pending().length,103);
  assert.ok(await b.connect());
  assert.equal(b.client.status(),'synced');
  assert.equal(b.profile.cloud.pending().length,0);
  assert.equal(server.inspect('adult1').ids.size,103);
  assert.equal(server.inspect('adult1').data.best[3],1103);
});
test('remote deletion retires the binding and pending IDs on every device, preserving offline records',async t=>{
  const {device}=await setup(t),first=device(),other=device();
  await first.connect();await other.connect();
  first.race(2,100);other.race(3,300);
  assert.ok(await first.client.removeCloud(true));
  assert.equal(await other.client.flush(),false);
  for(const d of [first,other]){
    assert.equal(d.client.status(),'deleted');
    assert.deepEqual(d.profile.cloud.pending(),[]);
    assert.equal(d.profile.cloud.binding().linked,false);
    assert.equal(await d.connect(),false);
  }
  assert.equal(other.profile.load().best[3],300);
});

test('a changed cloud principal invalidates the outstanding grant even when its key is unchanged',async t=>{
  const {device,server}=await setup(t),d=device();
  await d.connect();
  d.race(1,1234);
  d.profile.cloud.bind({...d.profile.cloud.binding(),generation:2});
  assert.equal(await d.client.flush(),false);
  assert.equal(server.stats.writes,0);
});

test('an unreadable binding does not turn private progress into an unclaimed slot',async t=>{
  const {device,server}=await setup(t),d=device();
  await d.connect();d.race(1,7200);d.client.disconnect();
  const key=Array.from({length:d.storage.length},(_,i)=>d.storage.key(i)).find(k=>k.endsWith(':cloudBinding'));
  d.storage.setItem(key,'{');
  const next=device('different',d.storage);
  assert.equal(await next.connect(),false);
  assert.equal(server.stats.writes,0);
  assert.equal(next.profile.load().best[1],7200);
});
