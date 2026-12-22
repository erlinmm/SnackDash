'use strict';
// Loopback-only simulator. Nothing in this file is bundled with the game.
const {weeklyBoard}=require('./weekly_board.cjs');
const {replayPool}=require('./replay_pool.cjs');
const http=require('node:http');
const {randomUUID,randomInt,createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {header,recompute,hz}=require('./score_verifier.cjs');
const MAX_BYTES=128*1024, TTL=180000, RECEIPT_TTL=600000;
const exact=(obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));

function fingerprint(tape){
  // Relay layers may reorder object fields. Array order remains significant.
  const content=JSON.stringify(tape,(_,value)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return value;
    return Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]));
  });
  return createHash('sha256').update(content).digest('hex');
}

function mockScores({now=Date.now,seed=()=>randomInt(0x100000000),workers=4}={}){
  const pool=workers===0?null:replayPool(workers);
  const weekly=weeklyBoard(now);
  const sessions=new Map(),players=new Map();
  const stats={issued:0,replayed:0,verified:0,duplicates:0,quarantined:0};
  function issue(account,{adult=true,consent=true,weekly=false,maxLevel=50}={}){
    if(typeof account!=='string'||!account||!Number.isInteger(maxLevel)||maxLevel<1||maxLevel>50)
      throw Error('invalid test account');
    if(!players.has(account))players.set(account,{entries:new Map(),best:{},count:0,starts:[]});
    const token=randomUUID();
    sessions.set(token,{account,weekly:weekly===true,allowed:adult===true&&consent===true,maxLevel});
    return {token};
  }
  function revoke(account){
    for(const [token,s] of sessions)if(s.account===account)sessions.delete(token);
    players.delete(account);
    weekly.revoke(account);
  }
  function start(p,level,time,ranked){
    p.starts=p.starts.filter(at=>time-at<60000);
    if(p.starts.length>=12)return {status:'limited'};
    p.starts.push(time);
    // A restart supersedes the previous unfinished challenge.
    for(const [id,row] of p.entries)if(!row.reply&&!row.pending)p.entries.delete(id);
    const race=header(level,seed());
    const id=randomUUID(),expiresAt=time+TTL;
    p.entries.set(id,{race,issuedAt:time,expiresAt,ranked});
    stats.issued++;
    return {status:'ready',id,...race,expiresAt,ttlMs:TTL};
  }
  async function submit(p,row,id,tape,time,account){
    // Idempotency keys are scoped to the authenticated player and challenge.
    // Keep a digest and decision only, never the raw action history.
    let digest;
    try{digest=fingerprint(tape);}catch(_){return {status:'invalid'};}
    if(row.reply||row.pending){
      if(row.digest!==digest)return {status:'conflict',id};
      const reply=row.reply||await row.pending;
      if(row.reply)stats.duplicates++;
      return reply;
    }
    if(time>=row.expiresAt)return {status:'expired',id};
    row.digest=digest;
    row.pending=verify(p,row,id,tape,time,account);
    try{return await row.pending;}
    finally{delete row.pending;}
  }
  async function verify(p,row,id,tape,time,account){
    let decisionTime=time;
    function decide(status,fields={}){
      row.expiresAt=decisionTime+RECEIPT_TTL;
      row.reply={status,id,...fields};
      return row.reply;
    }
    function quarantine(reason){
      stats.quarantined++;
      return decide('quarantined',{reason});
    }
    const keys=Object.keys(row.race);
    if(!exact(tape,[...keys,'actions','result']) || keys.some(k=>tape[k]!==row.race[k]))
      return quarantine('challenge');
    if(time-row.issuedAt<61500)return quarantine('timing');
    let result,invalid=false;
    try{
      stats.replayed++;
      result=pool?await pool.run(row.race,tape.actions):recompute(row.race,tape.actions);
    }catch(error){
      if(error.message!=='Invalid or incompatible race replay')throw error; // retryable
      invalid=true;
    }
    // The ticket may have been revoked while waiting for CPU. Never commit
    // into a replacement account. Submission time still governs race timing.
    decisionTime=now();
    if(players.get(account)!==p||p.entries.get(id)!==row)return {status:'denied'};
    if(invalid)return quarantine('actions');
    if(!Number.isSafeInteger(result.score)||!isDeepStrictEqual(tape.result,result))
      return quarantine('result');
    if((time-row.issuedAt)*hz<result.ticks*1000)return quarantine('timing');
    // No await between checking the challenge and committing the receipt.
    // A deployed provider must replace this with one durable transaction.
    p.count++;stats.verified++;
    const level=row.race.level;
    p.best[level]=Math.max(p.best[level]??result.score,result.score);
    const reply=decide('verified',{level,score:result.score});
    if(row.ranked){
      // An unavailable board cannot undo a verified race or block local play.
      try{weekly.publish(account,level,result.score,decisionTime);}
      catch(_){weekly.admin.pause(true);}
    }
    return reply;
  }
  function handle(token,body){
    const s=sessions.get(token);
    if(!s?.allowed)return {status:'denied'};
    const time=now(),p=players.get(s.account);
    for(const [id,row] of p.entries)if(time>=row.expiresAt+TTL)p.entries.delete(id);
    const ranked=body?.op==='weeklyStart';
    if((ranked||body?.op==='board'||body?.op==='appeal')&&!s.weekly)return {status:'denied'};
    if(body?.op==='board'&&exact(body,['op','level','offset'])){
      return weekly.read(s.account,body.level,body.offset,time);
    }
    if(body?.op==='appeal'&&exact(body,['op','id'])){
      const row=p.entries.get(body.id);
      if(!row?.ranked||!row.reply||time>=row.expiresAt||row.race.level>s.maxLevel)return {status:'denied'};
      return weekly.appeal(s.account,body.id,{level:row.race.level,...row.reply},time);
    }
    if((body?.op==='start'||ranked) && exact(body,['op','level'])){
      if(ranked&&!weekly.enabled())return {status:'paused'};
      if(!Number.isInteger(body.level)||body.level<1||body.level>s.maxLevel)return {status:'denied'};
      return start(p,body.level,time,ranked);
    }
    if(body?.op==='submit' && exact(body,['op','id','tape'])){
      const row=p.entries.get(body.id);
      if(!row || (row.ranked&&!s.weekly) || row.race.level>s.maxLevel)return {status:'denied'};
      if(row.reply && time>=row.expiresAt)return {status:'expired',id:body.id};
      return submit(p,row,body.id,body.tape,time,s.account);
    }
    return {status:'invalid'};
  }
  const server=http.createServer(async(req,res)=>{
    const send=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(data));
    };
    if(req.url!=='/scores'||req.method!=='POST')return send(404,{status:'invalid'});
    const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];
    if(!sessions.get(token)?.allowed)return send(403,{status:'denied'});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{status:'invalid'});
    let body;
    try{
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>MAX_BYTES)return send(413,{status:'invalid'});
        chunks.push(chunk);
      }
      body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }catch(_){return send(400,{status:'invalid'});}
    try{send(200,await handle(token,body));}
    catch(_){send(500,{status:'unavailable'});}
  });
  const url=()=>'http://127.0.0.1:'+server.address().port+'/scores';
  async function listen(port=0){
    await new Promise((resolve,reject)=>{
      server.once('error',reject);
      server.listen(port,'127.0.0.1',resolve);
    });
    return url();
  }
  function client({token}){
    return async(body,signal)=>{
      const response=await fetch(url(),{method:'POST',signal,
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(body)});
      if(response.status>=500)throw Error('unavailable');
      return response.json();
    };
  }
  function inspect(account){
    const p=players.get(account);
    return p && {count:p.count,best:{...p.best}};
  }
  return {listen,issue,client,inspect,revoke,stats,board:weekly.admin,close:()=>{pool?.close();server.closeAllConnections();server.close();}};
}
module.exports={mockScores};
if(require.main===module){
  const service=mockScores();
  service.listen(Number(process.argv[2]||0)).then(url=>{
    console.log(JSON.stringify({url,...service.issue('demo',{weekly:true})}));
  });
}
