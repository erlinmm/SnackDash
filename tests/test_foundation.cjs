'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
for(const file of ['capabilities','rules','profile_store','metrics_local'])require('../src/js/'+file+'.js');
const {open}=SnackProfiles, {snapshot}=SnackRules;
function memory(data={}){
  const table=new Map(Object.entries(data));
  return {get length(){return table.size;},key:i=>[...table.keys()][i],
    getItem:k=>table.get(k)??null,setItem:(k,v)=>table.set(k,String(v)),removeItem:k=>table.delete(k)};
}
const prod={profile:'production'};
test('immutable defaults for all 50 levels, variants apply only on restart',()=>{
  const config={mode:'unknown'};
  for(let i=1;i<=50;i++){
    const run=snapshot(i,i,prod,false,config);
    assert.deepEqual([run.level,run.seed,run.mode,run.rulesVersion,run.official],[i,i,'tour','medals-v1',true]);
    assert.deepEqual(run.experiments,{tutorial:false,difficulty:false});
    assert.throws(()=>{run.capabilities.links=true;});
    assert.throws(()=>{run.level=42;});
  }
  const first=snapshot(1,2,prod,false,config);
  config.tutorial=config.difficulty=true;
  assert.equal(first.experiments.tutorial,false);
  assert.deepEqual(snapshot(1,2,prod,false,config).experiments,{tutorial:true,difficulty:false});
  for(const run of [snapshot(1,0,prod,true),snapshot(1,0,prod,false,{mode:'practice'}),
      snapshot(1,0,{profile:'preview'},false),snapshot(1,0,{profile:'full-tour'},false)])
    assert.equal(run.official,false);
});
test('invalid V1, invalid V2, shadow recovery and repeat migration',()=>{
  const good=JSON.stringify({best:{1:999,2:1000,3:2000,4:-8,5:'9999'},unlockedCities:8,
    invitationsAcknowledged:[1,2,2],sound:false,festivalMotion:'gentle'});
  for(const [a,b] of [['{',good],[good,'bad'],[good,'{"best":[]}'],[good,'{}'],['{"best":{"1":3000}}',good]]){
    const db=memory({snackDashSaveV1:a,snackDashSaveV2:b,snackDashTokyoPreviewStaffV1:'male',
      snackDashPracticeV1:'{"facts":{"7x3":{"successes":5}}}'});
    const store=open(db), d=store.load();
    assert.deepEqual(d.best,{1:999,2:1000,3:2000});
    assert.deepEqual(d.stamps,[2,3]);
    assert.equal(d.unlockedCities,8);
    assert.equal(d.sound,false);
    assert.equal(d.festivalMotion,undefined);
    assert.deepEqual(d.invitationsAcknowledged,[1,2]);
    assert.equal(store.staff(),'male');
    assert.equal(store.practice().facts['7x3'].successes,5);
    db.setItem('snackDashSaveV3:fox:0:snapshot','{');
    assert.deepEqual(open(db).load(),d);
    assert.equal(db.getItem('snackDashSaveV2'),b);
  }
});
test('two stale tabs retain high scores, stamps, read invitations and shared settings',()=>{
  const db=memory(),a=open(db),b=open(db),x=a.load(),y=b.load();
  x.best={1:2000,2:1000};x.sound=false;x.invitationsAcknowledged=[1];x.unlockedCities=3;
  y.best={1:1200,3:1030};y.festivalMotion='off';y.invitationsAcknowledged=[2];
  assert.ok(a.save(x)&&b.save(y));
  const d=open(db).load();
  assert.deepEqual(d.best,{1:2000,2:1000,3:1030});
  assert.deepEqual(d.invitationsAcknowledged,[1,2]);
  assert.equal(d.unlockedCities,3);assert.equal(d.sound,false);assert.equal(d.festivalMotion,undefined);
});
test('profile isolation, preview separation, deletion generation blocks stale writes',()=>{
  const db=memory({snackDashSaveV2:'{"best":{"1":1200}}'}),a=open(db),old=open(db);
  a.setStaff('male');a.savePractice({swaps:{2:3}});
  assert.equal(open(db,'preview:').staff(),'female');
  assert.deepEqual(open(db,'preview:').load().best,{});
  assert.ok(a.select('panda'));
  const b=open(db),d=b.load();
  assert.equal(b.staff(),'female');assert.deepEqual(b.practice().swaps,{});
  d.best[3]=1111;b.save(d);
  a.erase();
  assert.equal(old.save(old.load()),false);
  assert.equal(old.setStaff('male'),false);
  assert.deepEqual(open(db).load().best,{3:1111});
  b.select('fox');
  assert.deepEqual(open(db).load().best,{});
  assert.equal(open(db).staff(),'female');
});
test('city editions survive restarts, stay read across stale tabs and respect profile deletion',()=>{
  const db=memory(),a=open(db),stale=open(db);
  assert.equal(a.queueEdition(5),false);
  assert.ok(a.queueEdition(0));
  assert.ok(open(db).editionQueued(0));
  assert.equal(open(db).editionRead(0),false);
  assert.ok(a.readEdition(0)&&stale.queueEdition(0));
  assert.ok(open(db).editionRead(0));
  assert.equal(open(db,'preview:').editionRead(0),false);
  assert.ok(a.select('panda'));
  assert.equal(open(db).editionQueued(0),false);
  assert.ok(a.erase());
  assert.equal(stale.queueEdition(0),false);
  assert.ok(open(db).select('fox'));
  assert.equal(open(db).editionRead(0),false);
});
test('denied storage, quota and failed shadow readback preserve the old record',()=>{
  for(const kind of ['blocked','quota','corrupt']){
    const original='{"best":{"1":1234}}',db=memory({snackDashSaveV2:original});
    let warns=0;
    if(kind==='blocked')db.getItem=()=>{throw Error('denied');};
    if(kind==='quota')db.setItem=()=>{throw Error('full');};
    if(kind==='corrupt')db.setItem=()=>{};
    const store=open(db,'',()=>warns++),d=store.load();
    d.best[2]=1234;
    assert.equal(store.save(d),false);
    assert.ok(warns>0);
    if(kind!=='blocked'){
      assert.equal(d.best[1],1234);assert.equal(db.getItem('snackDashSaveV2'),original);
      assert.equal(db.getItem('snackDashSaveV3:fox:0:snapshot'),null);
    }
  }
});
test('consent is per feature, fail closed on refusal, revocation and return to guest',()=>{
  const {resolve}=SnackCapabilities;
  const gate={links:true},policy={audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate};
  assert.equal(resolve(policy,true).links,true);
  assert.equal(resolve(policy,true).telemetry,false);
  assert.equal(resolve(policy,false).links,false);
  for(const key of ['region','platform','audiencePolicy','consent'])
    assert.equal(resolve({...policy,[key]:{}},true).links,false);
  for(const audience of ['child','unknown','guest',undefined])
    assert.ok(!Object.values(resolve({...policy,audience},true)).some(Boolean));
});
test('local counters are once per official run, clearable and profile scoped',()=>{
  const db=memory(),a=open(db),m=SnackMetrics.local(a);
  const run={rules:snapshot(1,0,prod,false),correct:8,wrong:2,name:'ignored'};
  assert.ok(m.record(run));assert.ok(!m.record(run));
  assert.ok(!m.record({...run,rules:snapshot(1,0,prod,true)}));
  assert.deepEqual(open(db).counters(),{races:1,correct:8,wrong:2});
  a.select('owl');assert.equal(open(db).counters(),null);
  assert.ok(m.clear());assert.deepEqual(a.counters(),{});
});

test('race records read live slots without creating inactive profiles or mixing builds',()=>{
  const db=memory({snackDashSaveV2:'{"best":{"1":1000,"2":0}}'});
  const fox=open(db),size=db.length;
  assert.deepEqual(fox.recordsByLevel(),{mine:{1:1000,2:0},device:{
    1:{holder:'fox',score:1000},2:{holder:'fox',score:0}}});
  assert.equal(db.length,size);
  assert.ok(fox.select('panda'));
  const panda=open(db),d=panda.load();
  d.best={1:1675,3:840};
  assert.ok(panda.save(d));
  const trial=open(db,'stamps-v1:'),t=trial.load();
  t.best[1]=5000;assert.ok(trial.save(t));
  assert.deepEqual(fox.recordsByLevel().device[1],{holder:'panda',score:1675});
  assert.deepEqual(panda.recordsByLevel().mine,{1:1675,3:840});
  assert.equal(open(db).id,'panda');
  const f=fox.load();f.best[1]=1675;fox.save(f);
  assert.deepEqual(panda.recordsByLevel().device[1],{holder:'fox',score:1675});
  assert.ok(panda.erase());
  assert.equal(fox.recordsByLevel().device[3],undefined);
  assert.deepEqual(open(db).recordsByLevel().mine,{});
  assert.deepEqual(trial.recordsByLevel().device[1],{holder:'fox',score:5000});
});

test('last tour race survives reopening and stays scoped to player and build',()=>{
  const db=memory(),fox=open(db);
  assert.equal(fox.lastRace(),null);
  assert.equal(fox.rememberRace(37),true);
  for(const invalid of [0,101,1.5,'7',NaN])assert.equal(fox.rememberRace(invalid),false);
  assert.equal(open(db).lastRace(),37);
  assert.equal(open(db,'preview:').lastRace(),null);
  fox.select('owl');
  const owl=open(db);
  assert.equal(owl.lastRace(),null);
  owl.rememberRace(2);
  owl.select('fox');
  assert.equal(open(db).lastRace(),37);
  assert.equal(fox.erase(),true);
  assert.equal(open(db).lastRace(),null);
  assert.equal(fox.rememberRace(4),false);
  assert.equal(owl.lastRace(),2);
});

test('light intensity is opt-in per player and deletion generation',()=>{
  const db=memory(),fox=open(db);
  assert.equal(fox.reducedLights(),false);
  fox.setReducedLights(true);
  assert.equal(open(db).reducedLights(),true);
  fox.select('panda');
  assert.equal(open(db).reducedLights(),false);
  open(db).select('fox');
  assert.equal(open(db).reducedLights(),true);
  assert.ok(open(db).erase());
  assert.equal(open(db).reducedLights(),false);
});

test('all external adapters use the same standard production tour boundary',()=>{
  const {standardTour}=SnackCapabilities;
  const build={profile:'production',options:{mode:'tour'}};
  assert.equal(standardTour(build),true);
  for(const patch of [{mode:'practice'},{bufferInput:false},{tutorial:true},{difficulty:true},
    {curveV2:true},{stamps:'trial'},{tokyo8Omit:[7]}]){
    assert.equal(standardTour({...build,options:{...build.options,...patch}}),false);
  }
  for(const patch of [{profile:'preview'},{debug:true},{namespace:'trial:'}]){
    assert.equal(standardTour({...build,...patch}),false);
  }
});
