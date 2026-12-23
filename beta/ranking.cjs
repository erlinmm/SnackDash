'use strict';
const {randomInt,randomUUID}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {header,hz}=require('../tools/score_verifier.cjs');
const {replayPool}=require('../tools/replay_pool.cjs');
const {digest,exact,uuid,monday,WEEK}=require('./store.cjs');
const invalid={status:'invalid'},denied={status:'denied'};
const TTL=180000;
function ranking({sql,transaction},clock){
  const pool=replayPool(1),running=new Map();
  function publish(owner,level,score,time){
    const week=monday(time);
    let alias=sql('SELECT alias FROM ranks WHERE owner=? AND week=? AND scope=0').get(owner,week)?.alias;
    while(!alias){
      const name='Otter-'+randomInt(0x1000000).toString(16).toUpperCase().padStart(6,'0');
      if(!sql('SELECT 1 FROM ranks WHERE scope=0 AND alias=? AND (week=? OR owner=?)').get(name,week,owner))alias=name;
    }
    for(const scope of [0,level])sql(`INSERT INTO ranks VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(owner,week,scope) DO UPDATE SET score=excluded.score,level=excluded.level,
      at=excluded.at WHERE excluded.score>ranks.score`).run(owner,week,scope,alias,score,level,time);
  }
  function board(owner,{level,offset},time){
    if(!Number.isInteger(level)||level<0||level>50||![0,1].includes(offset))return invalid;
    const start=monday(time)-offset*WEEK;
    const where=' FROM ranks WHERE week=? AND scope=?';
    const rows=sql('SELECT alias,level,score,rank() OVER (ORDER BY score DESC) AS rank'+where+
      ' ORDER BY score DESC,at,alias LIMIT 10').all(start,level);
    const me=sql('SELECT alias,level,score'+where+' AND owner=?').get(start,level,owner)||null;
    if(me)me.rank=1+sql('SELECT count(*) AS n'+where+' AND score>?').get(start,level,me.score).n;
    return {status:'ok',level,start,end:start+WEEK,rows,me,total:sql('SELECT count(*) AS n'+where).get(start,level).n};
  }
  async function verify(row,tape,time,hash,active){
    const race=JSON.parse(row.race),id=row.id,elapsed=time-row.issued;
    let reason,result;
    if(!exact(tape,[...Object.keys(race),'actions','result'])||
       Object.keys(race).some(k=>race[k]!==tape[k]))reason='challenge';
    else if(elapsed<61500)reason='timing';
    else{
      try{result=await pool.run(race,tape.actions);}
      catch(error){
        if(error.message!=='Invalid or incompatible race replay')throw error;
        reason='actions';
      }
      if(!reason&&(!Number.isSafeInteger(result.score)||!isDeepStrictEqual(tape.result,result)))reason='result';
      if(!reason&&elapsed*hz<result.ticks*1000)reason='timing';
    }
    if(!active())return denied;
    const now=clock(),level=race.level;
    const reply=reason?{status:'quarantined',id,reason}:{status:'verified',id,level,score:result.score};
    return transaction(()=>{
      if(!sql('UPDATE tickets SET digest=?,reply=?,expires=? WHERE id=? AND owner=? AND reply IS NULL')
        .run(hash,JSON.stringify(reply),now+600000,id,row.owner).changes)return denied;
      if(!reason)publish(row.owner,level,result.score,now);
      return reply;
    });
  }
  async function handle(owner,b,active){
    const now=clock(),{id,level}=b;
    if(b.op==='board'&&exact(b,['op','level','offset']))return board(owner,b,now);
    if(b.op==='weeklyStart'&&exact(b,['op','level'])){
      if(!Number.isInteger(level)||level<1||level>50)return invalid;
      const race=header(level,randomInt(0x100000000)),key=randomUUID();
      transaction(()=>{
        sql('DELETE FROM tickets WHERE owner=? AND reply IS NULL').run(owner);
        sql('INSERT INTO tickets(id,owner,issued,expires,race) VALUES(?,?,?,?,?)')
          .run(key,owner,now,now+TTL,JSON.stringify(race));
      });
      return {status:'ready',id:key,...race,expiresAt:now+TTL,ttlMs:TTL};
    }
    if(!uuid(id))return invalid;
    const row=sql('SELECT * FROM tickets WHERE owner=? AND id=?').get(owner,id);
    if(!row)return denied;
    if(now>=row.expires)return {status:'expired',id};
    if(b.op==='appeal'&&exact(b,['op','id'])&&row.reply){
      const reply=JSON.parse(row.reply);
      sql('INSERT OR IGNORE INTO appeals(id,owner,ref,at,level,decision,reason) VALUES(?,?,?,?,?,?,?)')
        .run(id,owner,randomUUID(),now,JSON.parse(row.race).level,reply.status,reply.reason||null);
      return {status:'ok',...sql('SELECT ref,state FROM appeals WHERE id=?').get(id)};
    }
    if(b.op!=='submit'||!exact(b,['op','id','tape']))return invalid;
    let hash;
    try{
      hash=digest(JSON.stringify(b.tape,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
        Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
    }catch{return invalid;}
    const pending=running.get(id),conflict={status:'conflict',id};
    if(row.reply)return row.digest===hash?JSON.parse(row.reply):conflict;
    if(pending)return pending.hash===hash?pending.promise:conflict;
    const promise=verify(row,b.tape,now,hash,active);
    running.set(id,{hash,promise});
    try{return await promise;}finally{running.delete(id);}
  }
  return {handle,close:()=>pool.close()};
}
module.exports={ranking};
