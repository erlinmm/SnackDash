'use strict';
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,randomUUID,createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
require('../src/js/cloud_progress.js');
const progress=globalThis.SnackCloudProgress;
const DAY=86400000,WEEK=7*DAY;
const monday=t=>(Math.floor(t/DAY)-(new Date(t).getUTCDay()+6)%7)*DAY;
const digest=value=>createHash('sha256').update(value).digest('hex');
const exact=(v,keys)=>v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);

function store(path,environment){
  if(!['test','live'].includes(environment))throw Error('Invalid environment');
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1), environment TEXT);
    CREATE TABLE IF NOT EXISTS players(
      id TEXT PRIMARY KEY, passhash TEXT UNIQUE, account TEXT UNIQUE, research TEXT UNIQUE,
      expires INTEGER, version INTEGER DEFAULT 0, data TEXT, retired INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS events(
      owner TEXT REFERENCES players(research) ON DELETE CASCADE, id TEXT, payload TEXT,
      PRIMARY KEY(owner,id));
    CREATE TABLE IF NOT EXISTS tickets(
      id TEXT PRIMARY KEY, owner TEXT REFERENCES players ON DELETE CASCADE,
      issued INTEGER, expires INTEGER, race TEXT, digest TEXT, reply TEXT);
    CREATE INDEX IF NOT EXISTS tickets_owner ON tickets(owner);
    CREATE TABLE IF NOT EXISTS ranks(
      owner TEXT REFERENCES players ON DELETE CASCADE, week INTEGER, scope INTEGER,
      alias TEXT, score INTEGER, level INTEGER, at INTEGER,
      PRIMARY KEY(owner,week,scope), UNIQUE(week,scope,alias));
    CREATE INDEX IF NOT EXISTS leaders ON ranks(week,scope,score DESC,at,alias);
    CREATE TABLE IF NOT EXISTS appeals(
      id TEXT PRIMARY KEY, owner TEXT REFERENCES players ON DELETE CASCADE, ref TEXT UNIQUE,
      at INTEGER, level INTEGER, decision TEXT, reason TEXT, state TEXT DEFAULT 'open');`);
  const sql=q=>db.prepare(q);
  sql('INSERT OR IGNORE INTO settings VALUES(1,?)').run(environment);
  if(sql('SELECT environment FROM settings').get().environment!==environment){
    db.close();
    throw Error('Use separate test and live databases');
  }
  function transaction(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function invite(now){
    const pass=randomBytes(24).toString('base64url');
    sql('INSERT INTO players(id,passhash,account,research,expires,data) VALUES(?,?,?,?,?,?)')
      .run(randomUUID(),digest(pass),randomUUID(),randomUUID(),now+60*DAY,JSON.stringify(progress.empty()));
    return pass;
  }
  function clean(now){
    transaction(()=>{
      sql('DELETE FROM players WHERE expires<=?').run(now);
      sql('DELETE FROM tickets WHERE expires<=?').run(now);
      sql('DELETE FROM ranks WHERE week<?').run(monday(now)-WEEK);
      sql('DELETE FROM appeals WHERE at<?').run(monday(now)-WEEK);
    });
  }
  function sync(p,b){
    const identity={account:p.account,generation:1};
    if(b.account!==p.account||b.generation!==1)return {status:'denied'};
    const keys=['op','account','generation'];
    if(p.retired)return {...identity,status:'deleted'};
    if(b.op==='delete'&&exact(b,keys)){
      sql('UPDATE players SET data=NULL,retired=1 WHERE id=?').run(p.id);
      return {...identity,status:'deleted'};
    }
    let data=JSON.parse(p.data),version=p.version;
    if(b.op==='write'&&exact(b,[...keys,'version','patch','ids'])){
      if(b.version!==version)return {status:'conflict'};
      if(!Array.isArray(b.ids)||b.ids.length>50||!b.ids.every(uuid))return {status:'invalid'};
      try{if(b.patch!==null)data=progress.merge(data,b.patch);}
      catch{return {status:'invalid'};}
      // Monotonic merge + a conditional version prevents replaying any old write.
      if(!sql('UPDATE players SET data=?,version=version+1 WHERE id=? AND version=? AND retired=0')
        .run(JSON.stringify(data),p.id,version).changes)return {status:'conflict'};
      version++;
    }else if(b.op!=='read'||!exact(b,keys))return {status:'invalid'};
    return {...identity,status:'ok',version,data};
  }
  function valid(e,now){
    if(!exact(e,['EventNamespace','Name','OriginalId','OriginalTimestamp','Payload']))return false;
    const p=e.Payload,keys=['schema','id','kind','at','version','channel','region','environment'];
    if(p?.kind!=='open')keys.push('race','level');
    return exact(p,keys)&&p.schema===1&&p.environment===environment&&p.version==='b1'&&
      p.region==='unspecified'&&p.channel==='beta'&&uuid(p.id)&&e.OriginalId===p.id&&
      ['open','start','throw','followup','finish'].includes(p.kind)&&
      (p.kind==='open'||(uuid(p.race)&&Number.isInteger(p.level)&&p.level>=1&&p.level<=50))&&
      e.EventNamespace==='custom.snackdash'&&e.Name==='tour_'+p.kind&&
      Number.isSafeInteger(p.at)&&p.at>now-WEEK&&p.at<=now+300000&&
      e.OriginalTimestamp===new Date(p.at).toISOString();
  }
  function events(p,b,now){
    if(!exact(b,['Events'])||!Array.isArray(b.Events)||!b.Events.length||
       b.Events.length>10||!b.Events.every(e=>valid(e,now)))return {code:400};
    return transaction(()=>{
      const fresh=new Map();
      for(const {Payload:value} of b.Events){
        const old=sql('SELECT payload FROM events WHERE owner=? AND id=?').get(p.research,value.id);
        const previous=old?JSON.parse(old.payload):fresh.get(value.id);
        if(previous&&!isDeepStrictEqual(previous,value))return {code:409};
        if(!previous)fresh.set(value.id,value);
      }
      for(const [id,value] of fresh)sql('INSERT INTO events VALUES(?,?,?)').run(p.research,id,JSON.stringify(value));
      return {code:200,status:'OK',data:{}};
    });
  }
  return {exec:query=>db.exec(query),sql,transaction,invite,clean,sync,events,close:()=>db.close()};
}
module.exports={store,digest,exact,uuid,monday,WEEK};
