'use strict';
// Exercise only local ephemeral servers. There is deliberately no target URL option.
const assert=require('node:assert/strict');
const {performance,monitorEventLoopDelay}=require('node:perf_hooks');
const {mockCloud}=require('./mock_cloud.cjs');
const {mockScores}=require('./mock_scores.cjs');
const {mockRetention}=require('./mock_retention.cjs');
const {header,recompute}=require('./score_verifier.cjs');
const actions=require('../tests/weekly_actions.json');

function summary(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  const ms=p=>Math.ceil(sorted[Math.ceil(p*sorted.length)-1]);
  return {count:sorted.length,p50:ms(.5),p95:ms(.95),p99:ms(.99),max:ms(1)};
}
function events(i,at){
  return {Events:['open','start','throw','finish'].map((kind,n)=>{
    const id='evt-'+i+'-'+n;
    const payload={schema:1,id,kind,at,environment:'test',channel:'load',region:'local',version:'m55'};
    if(n)Object.assign(payload,{race:'session-'+i,level:1});
    return {EventNamespace:'custom.snackdash',Name:'tour_'+kind,OriginalId:id,
      OriginalTimestamp:new Date(at).toISOString(),Payload:payload};
  })};
}

async function runLoad(players=100,concurrency=10,workers=4){
  assert.ok(Number.isInteger(players)&&players>=1&&players<=5000,'players must be 1–5000');
  assert.ok(Number.isInteger(concurrency)&&concurrency>=1&&concurrency<=128&&concurrency<=players,
    'concurrency must be 1–128 and no greater than players');
  // Reproduce a real browser race from race_replay.py with seed 42.
  // Preparing expected results is outside the timer. Every submission is replayed by the service.
  const race=header(1,42);
  const tapes=[8,20,40,actions.length].map(n=>{
    const input=actions.slice(0,n);
    return {...race,actions:input,result:recompute(race,input)};
  });
  let clock=Date.UTC(2026,0,5);
  const cloud=mockCloud(),scores=mockScores({now:()=>clock,seed:()=>42,workers}),research=mockRetention();
  const servers=[cloud,scores,research];
  const lag=monitorEventLoopDelay({resolution:10});
  const durations={},waves=[];
  let inflight=0,peakRequests=0;
  async function timed(name,request,body){
    const start=performance.now();
    peakRequests=Math.max(peakRequests,++inflight);
    try{
      const result=await request(body,AbortSignal.timeout(8000));
      const elapsed=performance.now()-start;
      (durations[name]??=[]).push(elapsed);
      assert.ok(elapsed<8000,name+' exceeded the client timeout');
      return result;
    }finally{inflight--;}
  }
  try{
    for(const server of servers)await server.listen();
    lag.enable();
    const start=performance.now();
    for(let base=0;base<players;base+=concurrency){
      const wave=performance.now();
      const group=Array.from({length:Math.min(concurrency,players-base)},(_,index)=>{
        const i=base+index,account='save-'+i;
        const save=cloud.client(cloud.issue(account));
        const score=scores.client(scores.issue('score-'+i,{weekly:true}));
        const write=research.client(research.issue('study-'+i));
        return {i,account,save,score,write,tape:tapes[i%tapes.length]};
      });
      await Promise.all(group.map(async p=>{
        const [doc,challenge]=await Promise.all([
          timed('read',p.save,{op:'read',account:p.account,generation:1}),
          timed('start',p.score,{op:'weeklyStart',level:1})
        ]);
        assert.equal(doc.status,'ok');
        assert.equal(challenge.status,'ready');
        p.submit={op:'submit',id:challenge.id,tape:p.tape};
        p.version=doc.version;
      }));
      // All players of this wave finish simultaneously. No synthetic time enters latency metrics.
      clock+=70000;
      await Promise.all(group.map(async p=>{
        const {i,account,save,score,write,submit,tape,version}=p;
        const patch=SnackCloudProgress.empty();
        patch.best[1]=tape.result.score;
        const batch=events(i,clock);
        const [saved,telemetry,receipt]=await Promise.all([
          timed('write',save,{op:'write',account,generation:1,version,patch,ids:['local-'+i]}),
          timed('events',write,batch),
          timed('submit',score,submit)
        ]);
        assert.equal(saved.status,'ok');
        assert.equal(saved.data.best[1],tape.result.score);
        assert.equal(telemetry.code,200);
        assert.equal(telemetry.data.AssignedEventIds.length,4);
        assert.deepEqual(receipt,{status:'verified',level:1,id:submit.id,score:tape.result.score});
        if(i%10===0){
          const [again,redelivery]=await Promise.all([
            timed('retry',score,submit),timed('redelivery',write,batch)
          ]);
          assert.deepEqual(again,receipt);
          assert.deepEqual(redelivery,telemetry);
        }
      }));
      await Promise.all(group.map(async p=>{
        const board=await timed('board',p.score,{op:'board',level:p.i%2,offset:0});
        const total=base+group.length;
        assert.equal(board.status,'ok');
        assert.equal(board.total,total);
        assert.equal(board.rows.length,Math.min(total,10));
        assert.equal(board.me.score,p.tape.result.score);
        const higher=tapes.reduce((sum,t,index)=>sum+(t.result.score>board.me.score?
          Math.ceil((total-index)/tapes.length):0),0);
        assert.equal(board.me.rank,1+higher);
        assert.equal(cloud.inspect(p.account).ids.size,1);
      }));
      waves.push(performance.now()-wave);
    }
    const elapsed=performance.now()-start;
    const retries=Math.ceil(players/10);
    assert.deepEqual(scores.stats,{issued:players,replayed:players,verified:players,duplicates:retries,quarantined:0});
    assert.deepEqual(research.stats,{batches:players+retries,events:4*players,duplicates:4*retries});
    assert.deepEqual(cloud.stats,{reads:players,writes:players,conflicts:0,deletes:0});
    assert.equal(research.history().length,4*players);
    const requests=Object.values(durations).reduce((n,d)=>n+d.length,0);
    return {players,concurrency,workers,peakRequests,requests,elapsedMs:Math.round(elapsed),
      requestsPerSecond:Math.round(requests*1000/elapsed),verifiedPerSecond:+(players*1000/elapsed).toFixed(2),
      waveMs:summary(waves),maxLoopDelayMs:Math.round(lag.max/1e6),
      latencyMs:Object.fromEntries(Object.entries(durations).map(([key,data])=>[key,summary(data)])),
      scores:scores.stats,research:research.stats,cloud:cloud.stats};
  }finally{
    lag.disable();
    for(const server of servers)server.close();
  }
}
module.exports={runLoad};
if(require.main===module){
  runLoad(...process.argv.slice(2,5).map(Number)).then(r=>console.log(JSON.stringify(r,null,2)))
    .catch(error=>{console.error(error);process.exitCode=1;});
}
