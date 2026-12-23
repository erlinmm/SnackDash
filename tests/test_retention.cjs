'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
for(const file of ['capabilities','profile_store','retention'])require('../src/js/'+file+'.js');
function fixture(){
  const data=new Map();
  const storage={get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const profile=SnackProfiles.open(storage);
  const build={profile:'production',options:{mode:'tour'}};
  let id=0;
  const events=[],gate={telemetry:true};
  const policy={audience:'adult',consent:gate,region:gate,platform:gate,audiencePolicy:gate};
  const grant={profile,policy:()=>policy,binding:'test1',environment:'test',queueDays:7,
    version:'v1',channel:'pilot',region:'GB',write:async({Events})=>{
      events.push(...Events);return {AssignedEventIds:Events.map(e=>e.OriginalId)};
    }};
  const run={rules:{official:true,level:1}};
  const create=()=>SnackRetention.create(profile,build,Date.now,()=>String(++id));
  return {create,profile,grant,policy,events,run,storage,build};
}
test('guest, child, non-production and refusal create no backlog',async()=>{
  const {create,profile,run,grant,policy,events,build}=fixture(),r=create();
  r.start(run);r.action(run,true);r.finish(run);
  for(const audience of ['child','guest',undefined]){
    policy.audience=audience;assert.equal(r.connect(grant),false);
  }
  policy.audience='adult';build.profile='preview';
  assert.equal(create().connect(grant),false);
  policy.consent={};assert.equal(r.connect(grant),false);
  await r.flush();assert.deepEqual(events,[]);assert.deepEqual(profile.retention.pending(),[]);
});
test('one action per UTC day per race, no practice, second throw at same runner tracked',async()=>{
  const {create,profile,run,grant,events}=fixture(),r=create();
  assert.ok(r.connect(grant));
  for(const g of [{rules:{official:false}},{...run,endless:true},run]){
    r.start(g);r.action(g,false);r.action(g,true);r.action(g,true);r.finish(g);r.finish(g);
  }
  await r.flush();
  assert.deepEqual(events.map(e=>e.Payload.kind),['open','start','throw','followup','finish']);
  assert.equal(profile.retention.pending().length,0);
  assert.ok(!JSON.stringify(events).includes('test1'));
  r.disconnect();
});
test('retry original event after reload, partial receipt, refusal and deletion',async()=>{
  const {create,profile,run,grant,events,policy}=fixture(),r=create();
  r.connect({...grant,write:async()=>({AssignedEventIds:[]})});
  r.start(run);await r.flush();r.disconnect();
  const next=create();next.connect(grant);await next.flush();
  assert.deepEqual(events.map(e=>e.OriginalId),['1','3','4']);
  next.start(run);policy.consent={};await next.flush();assert.equal(events.length,3);
  next.revoke();assert.equal(profile.retention.pending().length,0);
  assert.ok(profile.erase());policy.consent={telemetry:true};
  assert.equal(next.connect(grant),false);
});
test('provider failure, switch and rebind never send another account’s queue',async()=>{
  const {create,profile,grant,events}=fixture(),r=create();
  r.connect({...grant,write:async()=>{throw Error('offline')}});
  await r.flush();assert.equal(profile.retention.pending().length,1);
  r.connect({...grant,binding:'other'});await r.flush();
  assert.deepEqual(events.map(e=>e.OriginalId),['2']);
  profile.select('owl');assert.equal(r.connect(grant),false);
  r.disconnect();
});
test('telemetry success with no PlayStream ids, explicit server rejection',async()=>{
  const {create,profile,grant}=fixture(),r=create();
  let code=429;
  const write=SnackRetention.playFabWriter(async()=>({code,status:'OK',data:{}}));
  r.connect({...grant,write});await r.flush();
  assert.equal(profile.retention.pending().length,1);
  code=200;await r.flush();
  assert.equal(profile.retention.pending().length,0);
  r.disconnect();
});
test('revoking consent stops the other tab even with a stale grant',async()=>{
  const {create,grant,run,events,profile}=fixture(),a=create(),b=create();
  a.connect(grant);b.connect(grant);a.revoke();b.start(run);await b.flush();
  assert.deepEqual(events,[]);assert.deepEqual(profile.retention.pending(),[]);
});

test('a consent withdrawal fences queued events even when storage cleanup initially fails',async()=>{
  const {storage,create,grant,events}=fixture(),r=create();
  assert.ok(r.connect(grant));
  const remove=storage.removeItem;
  storage.removeItem=()=>{throw Error('busy');};
  r.revoke();
  storage.removeItem=remove;
  assert.ok(r.connect(grant));
  await r.flush();
  assert.deepEqual(events.map(e=>e.OriginalId),['2']);
  r.disconnect();
});

test('reauthorizing with a longer queue lifetime does not revive expired events',async()=>{
  const {profile,build,grant,events}=fixture();
  let now=100000000,id=0;
  const r=SnackRetention.create(profile,build,()=>now,()=>String(++id));
  r.connect({...grant,queueDays:1});r.disconnect();
  now+=2*86400000;
  r.connect({...grant,queueDays:7});
  await r.flush();r.disconnect();
  assert.deepEqual(events.map(e=>e.OriginalId),['2']);
});

test('blocked profile storage does not default to an authorized first player',()=>{
  const {profile,storage}=fixture();
  storage.getItem=()=>{throw Error('unavailable');};
  assert.equal(profile.active(),false);
});

test('an invalid receipt leaves the batch available for a safe retry',async()=>{
  const {profile,create,grant}=fixture(),r=create();
  for(const reply of [{accepted:true,AssignedEventIds:[{}]},{AssignedEventIds:['   ']}]){
    r.connect({...grant,write:async({Events})=>({AssignedEventIds:Events.map(()=>reply.AssignedEventIds[0])})});
    await r.flush();r.disconnect();
    assert.ok(profile.retention.pending().length>0);
  }
});

test('explicit consent withdrawal discards pending events before a later grant',async()=>{
  const {profile,create,grant,events,policy}=fixture(),r=create();
  assert.ok(r.connect(grant));
  policy.consent={telemetry:false};
  await r.flush();
  assert.deepEqual(profile.retention.pending(),[]);
  policy.consent={telemetry:true};
  assert.ok(r.connect(grant));
  await r.flush();r.disconnect();
  assert.deepEqual(events.map(e=>e.OriginalId),['2']);
});
