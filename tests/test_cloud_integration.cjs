'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mockRetention}=require('../tools/mock_retention.cjs');
const {mockScores}=require('../tools/mock_scores.cjs');
const {replayPool}=require('../tools/replay_pool.cjs');
const {header,recompute}=require('../tools/score_verifier.cjs');
const {runLoad}=require('../tools/cloud_load.cjs');

test('mixed HTTP burst checks saves, verified scores, ranks and research redelivery',async()=>{
  const result=await runLoad(13,6,2);
  assert.equal(result.requests,82);
  assert.equal(result.scores.verified,13);
  assert.equal(result.research.events,52);
  assert.equal(result.latencyMs.board.count,13);
});

test('research accepts only test events, validates whole batches and deduplicates by player',async t=>{
  const service=mockRetention();
  await service.listen();
  t.after(service.close);
  const a=service.client(service.issue('first')),b=service.client(service.issue('second'));
  function open(id,extra={}){
    const at=Date.UTC(2026,0,1);
    return {Name:'tour_open',EventNamespace:'custom.snackdash',OriginalId:id,
      OriginalTimestamp:new Date(at).toISOString(),
      Payload:{at,kind:'open',schema:1,id,environment:'test',region:'local',channel:'local',version:'1',...extra}};
  }
  const event=open('x');
  for(const extra of [{account:'private'},{environment:'live'},{score:9},{race:'r'},{at:4}]){
    assert.equal((await a({Events:[event,open('y',extra)]})).code,400);
  }
  assert.equal((await a({Events:Array(11).fill(event)})).code,400);
  assert.deepEqual(service.history(),[]);
  const accepted=await a({Events:[event]});
  assert.deepEqual(await a({Events:[event]}),accepted);
  assert.equal((await a({Events:[open('z'),open('x',{version:'2'})]})).code,409);
  assert.equal((await b({Events:[event]})).code,200);
  assert.equal(service.history().length,2);
  service.revoke('first');
  assert.equal((await a({Events:[event]})).code,403);
  assert.deepEqual(service.history().map(r=>r.player),['second']);
});

test('a revoked account cannot commit to a replacement after asynchronous replay',async t=>{
  let time=0,replace=false;
  const service=mockScores({seed:()=>42,now:()=>{
    if(replace&&service.stats.replayed){
      replace=false;
      service.revoke('a');
      service.issue('a',{weekly:true});
    }
    return time;
  }});
  await service.listen();
  t.after(service.close);
  const a=service.client(service.issue('a',{weekly:true}));
  const b=service.client(service.issue('b',{weekly:true}));
  const {id}=await a({op:'weeklyStart',level:1});
  const race=header(1,42);
  time+=70000;
  replace=true;
  const result=await a({op:'submit',id,tape:{...race,actions:[],result:recompute(race,[])}});
  assert.equal(result.status,'denied');
  assert.equal(service.stats.verified,0);
  assert.equal(service.inspect('a').count,0);
  assert.equal((await b({op:'board',level:0,offset:0})).total,0);
});

test('replay backlog is bounded and queued jobs are released on shutdown',async()=>{
  const pool=replayPool(1),race=header(1,42);
  const tasks=Array.from({length:258},()=>pool.run(race,[]));
  const settled=Promise.allSettled(tasks);
  pool.close();
  const results=await settled;
  assert.ok(results.every(r=>r.status==='rejected'));
  assert.match(results[257].reason.message,/queue unavailable/);
  await assert.rejects(pool.run(race,[]),/queue unavailable/);
});
