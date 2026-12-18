'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('../src/js/progress.js');
require('../src/js/profile_store.js');
const {record,unlocked}=SnackProgress;
test('last missing stamp can be anywhere, repeat wins only improve score',()=>{
  const d={best:{},stamps:[]};
  for(let i=1;i<=10;i++)if(i!==2)assert.equal(record(d,i,1000,true,5).cityComplete,false);
  assert.equal(unlocked(d.stamps,1,5),1);
  assert.equal(record(d,2,1000,true,5).cityComplete,true);
  assert.equal(unlocked(d.stamps,1,5),2);
  assert.equal(record(d,2,2000,true,5).cityComplete,false);
  assert.equal(d.best[2],2000);
  for(let i=11;i<=100;i++){
    const end=record(d,i,1000,true,i<=50?5:10);
    assert.equal(end.tourComplete,i===50||i===100);
    if(i===50)assert.equal(unlocked(d.stamps,1,5),5);
  }
});
test('legacy bests grant stamps once, new scores need an explicit win',()=>{
  const data=new Map([['snackDashSaveV2','{"best":{"1":1000,"2":999}}'],
    ['snackDashSaveV3:fox:0:tour:classic-v1:best:3:1200','true']]);
  const db={get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const store=SnackProfiles.open(db),d=store.load();
  assert.deepEqual(d.stamps,[1,3]);
  record(d,2,1200,false,5);
  assert.ok(store.save(d));
  assert.deepEqual(SnackProfiles.open(db).load().stamps,[1,3]);
  record(d,2,1000,true,5);
  assert.ok(store.save(d));
  assert.deepEqual(store.load().stamps,[1,2,3]);
  assert.equal(store.load().best[2],1200);
});
