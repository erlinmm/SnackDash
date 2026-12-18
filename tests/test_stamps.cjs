'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
for(const f of ['math','capabilities','rules','progress','profile_store','metrics_local'])require('../src/js/'+f+'.js');
const {award,record,unlocked}=SnackProgress;
const {open}=SnackProfiles;
const rules=(level,stamps='trial',debug=false)=>{
  const build={profile:'production',options:{mode:'tour',stamps}};
  return SnackRules.snapshot(level,7301,build,debug,build.options);
};
function memory(){
  const data=new Map();
  return {get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}
test('ordinary stamps are based on actual deliveries and exact accuracy, only in Tokyo 01–03',()=>{
  for(const n of [1,2,3]){
    const trial=rules(n);
    for(const [hits,misses,expected] of [[0,0,null],[11,0,null],[12,5,'regular'],[12,6,null],
      [14,6,'regular'],[16,7,null],[21,9,'regular']]){
      assert.equal(award(trial,999,hits,misses),expected);
    }
    assert.equal(award(trial,1000,11,0),'gold');
    for(const run of [rules(n,null),rules(n,'rollback'),rules(n,'trial',true)]){
      assert.equal(award(run,999,14,6),null);
    }
    assert.ok(trial.saveTour&&!trial.official);
    assert.equal(SnackMetrics.local({}).record({rules:trial}),false);
  }
  for(let n=4;n<=100;n++){
    assert.equal(award(rules(n),999,40,0),null);
    assert.equal(award(rules(n),1000,12,5),'gold');
  }
});
test('upgrades, retries, stale tabs and rollback preserve one stamp and the real best',()=>{
  const db=memory(),ns='stamps-v1:',store=open(db,ns),second=open(db,ns);
  const stale=second.load(),d=store.load();
  const play=(user,n,score,hits,misses,mode)=>record(user,n,score,
    award(rules(n,mode),score,hits,misses),5);
  play(d,3,410,12,5);
  assert.ok(store.save(d));
  assert.deepEqual(open(db).load().stamps,[]);
  const resumed=open(db,ns).load();
  assert.deepEqual(resumed.stamps,[3]);
  assert.deepEqual(resumed.regularStamps,[3]);
  assert.deepEqual(resumed.best,{3:410});
  play(resumed,3,30,3,6,'rollback');
  play(resumed,1,450,14,6,'rollback');
  assert.ok(store.save(resumed));
  assert.deepEqual(store.load().regularStamps,[3]);
  assert.equal(store.load().best[3],410);
  assert.deepEqual(store.load().stamps,[3]);
  play(stale,3,1000,11,0,'rollback');
  assert.ok(second.save(stale));
  play(resumed,3,800,14,6);
  assert.ok(store.save(resumed));
  assert.deepEqual(store.load().stamps,[3]);
  assert.deepEqual(store.load().regularStamps,[]);
  assert.deepEqual(resumed.regularStamps,[]);
  assert.equal(store.load().best[3],1000);
  assert.ok(store.erase());
  assert.equal(second.save(stale),false);
  assert.deepEqual(open(db,ns).load().stamps,[]);
});
test('regular, gold and migrated stamps count once in any order',()=>{
  const db=memory();
  db.setItem('snackDashSaveV2',JSON.stringify({best:{1:1000,2:999}}));
  const store=open(db),p=store.load();
  assert.deepEqual(p.stamps,[1]);
  assert.deepEqual(p.regularStamps,[]);
  for(let n=10;n>=3;n--)record(p,n,1000,'gold',5);
  assert.equal(unlocked(p.stamps,1,5),1);
  assert.equal(record(p,2,500,'regular',5).cityComplete,true);
  assert.equal(unlocked(p.stamps,1,5),2);
  assert.equal(p.best[2],999);
  assert.ok(store.save(p));
  assert.deepEqual(store.load().regularStamps,[2]);
  assert.equal(record(p,2,1200,'gold',5).cityComplete,false);
  assert.equal(p.stamps.length,10);
  assert.ok(store.save(p));
  assert.deepEqual(store.load().regularStamps,[]);
});
test('out-of-order random attempts preserve the highest grade and real score on reload',()=>{
  const db=memory(),store=open(db,'stamps-v1:'),rng=GameMath.seededRandom(8177);
  const grades={},best={};
  for(let i=0;i<250;i++){
    const n=1+Math.floor(rng()*10),hits=Math.floor(rng()*32),misses=Math.floor(rng()*20);
    const score=Math.floor(rng()*1300),p=store.load();
    const expected=score>=1000?2:(n<=3&&hits>=12&&hits/(hits+misses)>=.7?1:0);
    grades[n]=Math.max(grades[n]||0,expected);
    best[n]=Math.max(best[n]||0,score);
    record(p,n,score,award(rules(n),score,hits,misses),5);
    assert.ok(store.save(p));
    const restored=store.load();
    assert.deepEqual(restored.best,best);
    assert.deepEqual(restored.stamps,Object.keys(grades).filter(k=>grades[k]>0).map(Number));
    assert.deepEqual(restored.regularStamps,Object.keys(grades).filter(k=>grades[k]===1).map(Number));
  }
});
