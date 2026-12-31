'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes,randomUUID}=require('node:crypto');
const {analytics}=require('../beta/analytics.cjs');
const {service}=require('../beta/server.cjs');
const {store,digest}=require('../beta/store.cjs');
const token=()=>randomBytes(32).toString('base64url');
const heat={fever:0,inferno:0,multiple:0,empty:0,invalid:0};
const admin=token(),A=token(),B=token(),C=token(),DAY=86400000;
const start=Date.UTC(2026,5,1,12);
function fixture(t){
  const db=store(':memory:','test');t.after(()=>db.close());
  let now=start;
  const stats=analytics(db,()=>now,digest(admin),true);
  const send=(key,body)=>stats.ingest(key,body);
  const visit=(since=start,at=now)=>({op:'visit',since,at,adult:true,policy:1});
  const round=(values={})=>({...visit(),op:'round',id:randomUUID(),mode:'tour',level:1,ms:0,state:'active',
    ...(values.mode&&values.mode!=='tour'?{}:{progress:{heat,seconds:0,hits:0,misses:0,combo:0,features:{}}}),...values});
  const report=()=>stats.report(admin,{days:60});
  return {db,stats,send,visit,round,report,advance:n=>now+=n*DAY};
}
test('opens, starts, mode totals, snapshot retries, quit vs result, UTC day boundary',t=>{
  const {send,visit,round,report,advance}=fixture(t);
  for(const key of [A,A,B])assert.equal(send(key,visit()).status,'ok');
  assert.equal(report().rows.at(-1).players,0);
  const game=round({ms:11000});
  for(const b of [game,game,{...game,ms:19000},{...game,ms:8000}])send(A,b);
  assert.equal(report().rows.at(-1).ms,19000);
  advance(.5);
  for(const state of ['won','won','lost','active'])send(A,{...game,ms:60000,state});
  assert.equal(send(A,{...game,level:2}).status,'denied');
  for(const state of ['lost','quit'])send(B,round({ms:9000,state}));
  send(B,round({level:0,mode:'daily',ms:22000,state:'done'}));
  const data=report(),[yesterday,today]=data.rows.slice(-2);
  assert.deepEqual([data.visitors,yesterday.visitors,yesterday.fresh,yesterday.players,yesterday.ms],[2,2,2,1,60000]);
  assert.deepEqual([today.visitors,today.players,today.runs,today.ms,today.finished],[1,1,3,40000,2]);
  assert.deepEqual({...data.levels[0]},{level:1,players:2,runs:3,wins:1,finished:2,ms:78000,
    feverGames:0,infernoGames:0,fevers:0,infernos:0,multiple:0,empty:0,invalid:0,
    winners:1,hits:0,misses:0,combos:0,at15:0,at30:0,at45:0,quits:1,incomplete:0});
  assert.equal(data.modes.length,2);
  for(const secret of [A,B,admin,digest('guest-v1:'+A),game.id])assert(!JSON.stringify(data).includes(secret));
});
test('retention uses distinct starters, weighted mature cohorts, not mere visits or partial days',t=>{
  const {send,visit,round,report,advance}=fixture(t);
  for(const key of [A,B])send(key,visit());
  advance(1);send(A,round());send(A,round());send(B,visit());send(C,visit(start+DAY));
  assert.equal(report().retention[0].eligible,0);
  advance(1);
  assert.deepEqual(report().retention[0],{age:1,eligible:2,returned:1});
  advance(1);send(A,round());
  assert.equal(report().cohorts[0].returns[1],null);
  advance(4);send(B,round());advance(7);send(A,round());advance(16);send(A,round());advance(1);
  const r=report();
  assert.deepEqual(r.retention.map(x=>[x.eligible,x.returned]),[[3,1],[3,1],[3,1],[3,1],[2,1]]);
  assert.deepEqual(r.cohorts[0].returns,[1,1,1,1,1]);
  assert.deepEqual(r.cohorts[1].returns,[0,0,0,0,null]);
});
test('strict minimisation, late arrival, erasure, offline replay after withdrawal and expiry',t=>{
  const {db,send,visit,round,report,advance}=fixture(t);
  for(const bad of [{mode:'__proto__'},{state:'done'},{level:51},{ms:-1},{level:0},{level:1.1},
    {adult:false},{policy:9},{id:123},{ms:60001},{name:'x'},{at:start+180000}]){
    assert.equal(send(A,round(bad)).status,'denied');
  }
  assert.equal(report().visitors,0);
  advance(1);send(A,round());send(A,visit(start,start));send(B,visit());
  assert.equal(report().rows.at(-2).fresh,1);
  assert.equal(send(A,{op:'forget'}).status,'ok');
  assert.equal(send(A,round()).status,'denied');
  assert.equal(report().visitors,1);
  assert.equal(db.sql('SELECT count(*) n FROM guest_runs').get().n,0);
  advance(8);assert.equal(send(C,visit(start,start)).status,'denied');
  advance(81);report();
  assert.equal(db.sql('SELECT count(*) n FROM guest_days').get().n,0);
  assert.equal(send(B,visit()).status,'denied');
});
test('HTTP origin, role checks, feature gate, no caching, rate limit',async t=>{
  const origin='http://127.0.0.1:3001';
  const app=service({origin,path:':memory:',adminHash:digest(admin)});
  t.after(()=>app.close());
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+app.server.address().port+'/api/';
  async function post(route,key,body,source=origin){
    const r=await fetch(url+route,{method:'POST',headers:{Origin:source,Authorization:'Bearer '+key,
      'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(r.headers.get('cache-control'),'no-store');await r.text();return r.status;
  }
  assert.equal(await post('admin',admin,{days:7},'https://example.org'),403);
  assert.equal(await post('admin?key=test',admin,{days:7}),404);
  assert.equal(await post('admin',A,{days:7}),403);
  assert.equal(await post('admin',admin,{days:7}),200);
  assert.equal(await post('admin',admin,{days:999}),403);
  assert.equal(await post('guest',A,{op:'visit',policy:1,adult:true,since:Date.now(),at:Date.now()}),403);
  assert.equal(await post('guest',A,{op:'forget'}),200);
  for(let i=0;i<17;i++)assert.equal(await post('admin',A,{}),403);
  assert.equal(await post('admin',A,{}),429);
});
test('1,000 guests and 10,000 synthetic rounds, independent totals',t=>{
  const {send,round,report}=fixture(t);
  const decisions={opportunities:3,attempts:2,triggers:1,choices:0,picks:0};
  const progress={heat:{...heat,fever:1,inferno:1},seconds:60,hits:21,misses:1,combo:19,
    features:{multi_hit:decisions,mega_hit:decisions}};
  for(let i=0;i<1000;i++){
    const key=token();
    for(let j=0;j<10;j++)send(key,round({progress,level:i%50+1,state:j%2?'won':'lost',ms:60000}));
  }
  const t0=performance.now(),r=report();
  console.log('Synthetic in-memory report ms',Math.round(performance.now()-t0));
  assert.deepEqual([r.visitors,r.levels.length,r.rows.at(-1).players,r.rows.at(-1).runs],[1000,50,1000,10000]);
  assert.equal(r.features.length,102);
  assert.equal(r.features[0].triggers,10000);
  assert(r.levels.every(row=>row.wins===100&&row.finished===200));
});
test('level milestones, optional choices, trigger reuse, cross-level dedup and cascading withdrawal',t=>{
  const {send,report,round,db}=fixture(t);
  const multi={opportunities:3,attempts:2,triggers:1,choices:2,picks:1};
  const progress={heat,seconds:32,hits:3,misses:2,combo:2,features:{multi_hit:multi}};
  const r=round({progress,ms:32000});
  for(const invalid of [{...progress,seconds:61},{...progress,features:{name:multi}},
    {...progress,features:{multi_hit:{...multi,picks:0}}},{...progress,combo:7}]){
    assert.equal(send(A,{...r,progress:invalid}).status,'denied');
  }
  send(A,r);send(A,r);
  send(A,{...r,state:'quit'});send(A,{...r,state:'won',ms:60000});
  send(A,round({level:2,progress}));
  send(B,round({progress:{...progress,features:{multi_hit:{...multi,triggers:0}}}}));
  const data=report(),all=data.features[0],l=data.levels[0];
  assert.deepEqual([l.at15,l.at30,l.at45,l.quits,l.incomplete,l.hits,l.misses],[2,2,0,1,1,6,4]);
  assert.deepEqual([all.level,all.players,all.games,all.eligible,all.users,all.repeatBase,all.repeatUsers],[0,2,3,2,1,1,1]);
  assert.deepEqual([all.choices,all.picks,all.triggers,all.attempts,all.opportunities],[6,3,2,6,9]);
  assert.equal(data.features[1].repeatUsers,0);
  send(A,{op:'forget'});send(B,{op:'forget'});
  for(const table of ['guest_progress','guest_features'])assert.equal(db.sql('SELECT count(*) n FROM '+table).get().n,0);
});
test('Mega Hit separates unused charge, empty, invalid, single, multiple and interrupted casts',t=>{
  const {report,send,round}=fixture(t);
  const mega={opportunities:6,attempts:5,triggers:2,choices:0,picks:0};
  const progress={seconds:57,hits:41,misses:3,combo:20,
    heat:{fever:2,inferno:2,multiple:1,empty:1,invalid:1},features:{mega_hit:mega}};
  const event=round({progress,ms:57000});
  assert.equal(send(A,event).status,'ok');
  send(A,event);
  const data=report(),l=data.levels[0],m=data.features[0];
  assert.deepEqual([m.opportunities,m.attempts,m.triggers,l.multiple,l.empty,l.invalid],[6,5,2,1,1,1]);
  assert.deepEqual([l.feverGames,l.fevers,l.infernoGames,l.infernos],[1,2,1,2]);
  for(const bad of [{empty:4},{multiple:3},{invalid:-1},{inferno:3}]){
    assert.equal(send(A,round({progress:{...progress,heat:{...progress.heat,...bad}}})).status,'denied');
  }
});
test('draft stats separate legacy builds, deduplicate snapshots and reject impossible counts',t=>{
  const {send,round,report}=fixture(t);
  send(A,round());
  const link={opportunities:3,attempts:2,triggers:1,choices:2,picks:1};
  const progress={heat,seconds:10,hits:3,misses:0,combo:3,features:{draft_link:link}};
  const event=round({progress});
  for(let i=0;i<2;i++)assert.equal(send(B,event).status,'ok');
  assert.equal(send(B,round({progress:{...progress,hits:2,combo:2}})).status,'denied');
  assert.equal(send(B,round({progress:{...progress,hits:0,misses:3,combo:0}})).status,'denied');
  const data=report();
  assert.match(data.catalog.draft_link,/破风/);
  for(const f of data.features){
    assert.deepEqual([f.players,f.games,f.triggers,f.choices,f.picks],[1,1,1,2,1]);
  }
});

test('guardian choice, isolated play days, mature retention, erasure and expiry',t=>{
  const {stats,send,visit,report,advance,db}=fixture(t);
  const bind={op:'bindChild',guardian:true,policy:2,since:start};
  const play=n=>({op:'childDay',day:start/DAY-0.5+n});
  assert.equal(send(A,play(0)).status,'denied');
  assert.equal(send(A,{...visit(),child:true}).status,'denied');
  assert.equal(send(A,{...bind,code:'x'.repeat(32)}).status,'denied');
  assert.equal(send(A,bind).status,'ok');
  assert.equal(send(A,bind).status,'denied');
  assert.equal(send(B,{...bind,guardian:false}).status,'denied');
  assert.equal(send(B,{...bind,policy:1}).status,'denied');
  assert.equal(send(B,{op:'bindChild',since:start,code:'x'.repeat(32)}).status,'denied');
  assert.equal(send(A,visit()).status,'denied');
  assert.equal(send(A,{...play(0),level:1}).status,'denied');
  assert.equal(send(A,play(1)).status,'denied');
  advance(2);
  for(const offset of [2,2,3,5,9,16,32]){
    if(offset>2)advance(offset-({3:2,5:3,9:5,16:9,32:16})[offset]);
    assert.equal(send(A,play(offset)).status,'ok');
  }
  assert.equal(report().childRetention.at(-1).eligible,0);
  advance(1);
  assert.equal(send(B,{...bind,since:start}).status,'denied');
  assert.deepEqual(report().childRetention,[1,3,7,14,30].map(age=>({age,returned:1,eligible:1})));
  assert.equal(report().visitors,0);
  assert.equal(send(A,{op:'forget'}).status,'ok');
  assert.equal(send(A,play(32)).status,'denied');
  assert.equal(report().childRetention[0].eligible,0);
  assert.equal(db.sql('SELECT count(*) n FROM child_days').get().n,0);
});

test('shared URL: decline, guardian daily only, delete, adult and cancelled consent',async t=>{
  const {readFileSync}=require('node:fs');
  const {runInNewContext}=require('node:vm');
  const {once}=require('node:events');
  const {mkdtempSync,rmSync}=require('node:fs');
  const dir=mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'sd-test-'));
  const path=dir+'/test.sqlite',origin='http://127.0.0.1:8779';
  const app=service({path,origin,enabled:['guest'],adminHash:digest(admin)});
  t.after(()=>{app.close();rmSync(dir,{recursive:true,force:true});});
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port;
  const requests=[],pending=[];
  function client(url){
    const nodes={},location=new URL(url);
    const noop=()=>{};
    const localStorage={getItem(k){return this[k]??null;},removeItem(k){delete this[k];},setItem(k,v){this[k]=v;}};
    const window={SnackProfile:{active:()=>true,id:'fox'}};
    runInNewContext(readFileSync('beta/guest.js','utf8'),{
      window,location,localStorage,crypto,btoa,AbortController,setTimeout,clearTimeout,setInterval:noop,
      history:{replaceState(){location.hash='';}},GameI18n:{locale:()=>'en',subscribe:noop},
      addEventListener:noop,document:{addEventListener:noop,getElementById(id){
        return nodes[id]??={setAttribute:noop,addEventListener:noop,showModal(){this.open=true;},close(){this.open=false;}};
      }},fetch(route,options){
        requests.push(JSON.parse(options.body));
        options.headers.Origin=origin;
        const response=fetch(base+route,options);
        pending.push(response);return response;
      }
    });
    assert.equal(location.hash,'');
    return {...nodes,game:window.SnackGuest};
  }
  const pub=client(origin);
  assert.equal(pub.guestYes.textContent,'I’m an adult · Agree & play');
  pub.guestBack.onclick();pub.game.begin('daily');
  const skip=client(origin+'/#child=old');skip.guestBack.onclick();skip.game.begin('daily');
  assert.equal(requests.length,0);
  const child=client(origin);
  assert.equal(child.guestParent.hidden,false);
  assert.match(child.guestParent.textContent,/guardian/);
  await child.guestParent.onclick();
  assert.equal(requests[0].guardian,true);
  assert.equal(requests[0].policy,2);
  assert.ok(!('code' in requests[0]));
  assert.equal(child.guestPanel.open,false);
  child.game.begin('daily');child.game.begin('tour',1);
  assert.equal((await pending[1]).status,200);
  assert.deepEqual(requests.map(x=>x.op),['bindChild','childDay']);
  assert.deepEqual(Object.keys(requests[1]),['op','day']);
  child.guestEntry.onclick();child.guestNo.onclick();
  assert.equal((await pending[2]).status,200);
  const adult=client(origin);
  await adult.guestYes.onclick();
  assert.equal((await pending[3]).status,200);
  assert.equal(requests[3].op,'visit');
  assert.equal(requests[3].adult,true);
  const cancel=client(origin);
  const binding=cancel.guestParent.onclick();
  assert.equal(cancel.guestYes.disabled,true);
  cancel.guestBack.onclick();
  await binding;
  assert.equal((await pending[5]).status,200);
  cancel.game.begin('daily');
  assert.deepEqual(requests.slice(4).map(r=>r.op),['bindChild','forget']);
});
