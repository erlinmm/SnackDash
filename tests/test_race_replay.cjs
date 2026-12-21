'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../src/js/race_replay.js');
const {Clock,Recorder}=global.SnackReplay;

test('fractional display frames, long stalls and uneven frame pacing conserve active time',()=>{
  for(const fps of [12,24,30,59,60,90,120,144,240]){
    const clock=new Clock();
    let steps=0;
    const step=dt=>{assert.equal(dt,1/60);steps++;};
    for(let i=0;i<fps*60;i++)clock.advance(1/fps,step);
    assert.deepEqual([steps,clock.tick,clock.ms],[3600,3600,60000]);
    for(const duration of [.001,.009,.34,1.65])clock.advance(duration,step);
    assert.deepEqual([steps,clock.tick,clock.ms],[3720,3720,62000]);
    assert.throws(()=>clock.advance(Infinity,step));
    assert.throws(()=>clock.advance(-1,step));
  }
});

test('a finish inside a slow frame stops immediately, preserving action order',()=>{
  const clock=new Clock(),recorder=new Recorder({seed:0,level:1});
  clock.advance(2,()=>clock.tick<90);
  assert.equal(clock.tick,90);
  assert.equal(recorder.export(),null);
  recorder.add(clock.tick,'swap',0);
  recorder.add(clock.tick,'target',5);
  recorder.finish({clock,runners:[],suppliesList:()=>[]});
  const copy=recorder.export();
  copy.actions[0][2]=1;
  assert.deepEqual(recorder.export().actions,[[90,'swap',0],[90,'target',5]]);
});

test('an overlong recording cannot be exported as a truncated race',()=>{
  const recorder=new Recorder({seed:42,level:1});
  for(let i=0;i<5000;i++)recorder.add(90,'swap',0);
  recorder.finish({});
  assert.equal(recorder.export(),null);
});
