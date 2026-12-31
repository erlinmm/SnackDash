'use strict';
const http=require('node:http');
const {randomBytes,randomUUID}=require('node:crypto');
const {createReadStream,statSync}=require('node:fs');
const {join}=require('node:path');
const {isIP}=require('node:net');
const {store,exact,digest}=require('./store.cjs');
const {ranking}=require('./ranking.cjs');
const {analytics}=require('./analytics.cjs');
const features=['cloudSave','telemetry','publicBoard'];
const ttl=8*3600000;
const denied={status:'denied'};
const mime={css:'text/css; charset=utf-8',html:'text/html; charset=utf-8',webmanifest:'application/manifest+json',
  png:'image/png',js:'text/javascript',webp:'image/webp'};
function staticFile(req,res,site){
  let name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  if(name==='admin/')name+='index.html';
  if(!/^(admin\/(?:index\.html|admin\.css|admin\.js)|index\.html|manifest\.webmanifest|sw\.js|(?:apple-touch-icon|icon-192|icon-512|icon-maskable-512)\.png|art\/\w+-[a-f0-9]{20}\.webp)$/.test(name)){
    res.writeHead(404);res.end();return;
  }
  const path=join(site,name);
  const stat=statSync(path,{throwIfNoEntry:false});
  if(!stat){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[name.split('.').pop()],'Content-Length':stat.size,
    'Cache-Control':name.startsWith('art/')?'public,max-age=31536000,immutable':'no-cache'});
  createReadStream(path).on('error',()=>res.destroy()).pipe(res);
}

function service({path,origin,environment='test',enabled=[],site='dist/aliyun',adminHash='',clock=Date.now}){
  const local=/^http:\/\/127\.0\.0\.1:\d+$/.test(origin);
  if((!local&&!origin?.startsWith('https://'))||new URL(origin).origin!==origin||
     (local&&environment!=='test')||enabled.some(f=>![...features,'guest'].includes(f)))throw Error('Invalid beta configuration');
  const db=store(path,environment),{sql,transaction}=db;
  const guests=analytics(db,clock,adminHash,enabled.includes('guest'));
  const scores=ranking(db,clock),sessions=new Map(),limits=new Map();
  function prune(){
    const now=clock();
    db.clean(now);guests.clean(now);
    for(const [id,s] of sessions)if(s.until<=now)sessions.delete(id);
    for(const [key,item] of limits)if(item.until<=now)limits.delete(key);
  }
  prune();
  const timer=setInterval(()=>{try{prune();}catch{console.error('Database maintenance failed');}},60000);
  function within(key,max){
    if(!limits.has(key)||limits.get(key).until<=clock()){
      if(limits.size>=20000&&!limits.has(key))return false;
      limits.set(key,{until:clock()+60000,count:0});
    }
    return ++limits.get(key).count<=max;
  }
  function access(b){
    if(!exact(b,['pass','adult','grants','policy'])||b.policy!==1||b.adult!==true||
       !exact(b.grants,features)||!features.every(f=>typeof b.grants[f]==='boolean')||
       typeof b.pass!=='string'||!/^[\w-]{32}$/.test(b.pass))return denied;
    const p=sql('SELECT * FROM players WHERE passhash=? AND expires>?').get(digest(b.pass),clock());
    if(!p)return denied;
    if(features.some(f=>b.grants[f]&&!enabled.includes(f)))return {status:'paused'};
    if(p.retired&&b.grants.cloudSave)return {status:'retired'};
    if(sessions.size>=5000)return {status:'limited'};
    const token=randomBytes(32).toString('base64url'),until=Math.min(clock()+ttl,p.expires);
    sessions.set(token,{id:p.id,until,grants:b.grants});
    return {status:'ok',token,ttl:until-clock(),environment,grants:b.grants,
      ...(b.grants.cloudSave?{account:p.account,generation:1}:{}),
      ...(b.grants.telemetry?{binding:p.research}:{})};
  }
  function erase(id,scope){
    transaction(()=>{
      if(scope==='all')sql('DELETE FROM players WHERE id=?').run(id);
      if(scope==='telemetry'){
        sql('DELETE FROM events WHERE owner=(SELECT research FROM players WHERE id=?)').run(id);
        sql('UPDATE players SET research=? WHERE id=?').run(randomUUID(),id);
      }
      if(scope==='cloudSave')sql('UPDATE players SET data=NULL,retired=1 WHERE id=?').run(id);
      if(scope==='publicBoard'){
        for(const table of ['ranks','appeals','tickets'])sql('DELETE FROM '+table+' WHERE owner=?').run(id);
      }
    });
    for(const [key,s] of sessions)if(s.id===id)sessions.delete(key);
    return {status:'deleted'};
  }
  async function handle(route,token,b){
    if(route==='login')return access(b);
    const s=sessions.get(token);
    const active=()=>s&&sessions.get(token)===s&&s.until>clock();
    if(!active())return denied;
    if(route==='logout'){sessions.delete(token);return {status:'ok'};}
    if(route==='erase'&&exact(b,['scope','confirm'])&&b.confirm===true&&[...features,'all'].includes(b.scope))
      return erase(s.id,b.scope);
    if(!within('user:'+s.id,240))return {status:'limited'};
    const p=sql('SELECT * FROM players WHERE id=? AND expires>?').get(s.id,clock());
    if(!p)return denied;
    if(route==='sync'&&s.grants.cloudSave)return db.sync(p,b);
    if(route==='events'&&s.grants.telemetry)return db.events(p,b,clock());
    if(route==='scores'&&s.grants.publicBoard){
      if(b.op==='weeklyStart'&&!within('race:'+p.id,12))return {status:'limited'};
      return scores.handle(p.id,b,active);
    }
    return denied;
  }
  const server=http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    const send=(code,data={status:'invalid'})=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(data));
    };
    try{
      if(req.method==='GET')return staticFile(req,res,site);
      const route=/^\/api\/(guest|admin|login|logout|erase|sync|events|scores)$/.exec(req.url)?.[1];
      if(req.method!=='POST'||!route)return send(404);
      if(req.headers.origin!==origin)return send(403,denied);
      if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415);
      // In production Caddy overwrites this header with its direct peer.
      const ip=local?req.socket.remoteAddress:req.headers['x-beta-ip'];
      if(!isIP(ip)||!within('addr:'+ip,1200)||(route==='login'&&!within('login:'+ip,60)))return send(429,{status:'limited'});
      if((route==='admin'&&!within('admin:'+ip,20))||(route==='guest'&&!within('guest:'+ip,360)))
        return send(429,{status:'limited'});
      const max=['admin','guest'].includes(route)?1024:route==='scores'?131072:32768;
      if(Number(req.headers['content-length'])>max)return send(413);
      const chunks=[];
      let size=0,b;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>max)return send(413);
        chunks.push(chunk);
      }
      try{b=JSON.parse(Buffer.concat(chunks).toString());}catch{return send(400);}
      if(!b||typeof b!=='object'||Array.isArray(b))return send(400);
      const token=/^Bearer ([a-zA-Z0-9_-]{43})$/.exec(req.headers.authorization||'')?.[1];
      let result;
      if(route==='admin')result=guests.report(token,b);
      else if(route==='guest'){
        if(!token||sessions.has(token)||digest(token)===adminHash)return send(403,denied);
        if(!within('guest-id:'+digest(token),120))return send(429,{status:'limited'});
        result=guests.ingest(token,b);
      }else result=await handle(route,token,b);
      send(result.status==='denied'?403:result.status==='limited'?429:200,result);
    }catch{if(!res.headersSent)send(503,{status:'unavailable'});else res.destroy();}
  });
  server.maxConnections=512;
  return {server,close(){
    clearInterval(timer);sessions.clear();scores.close();server.close();server.closeAllConnections();db.close();
  }};
}
module.exports={service};
if(require.main===module){
  process.umask(0o077);
  const {BETA_DB:path,BETA_ORIGIN:origin,BETA_ENV:environment='test',BETA_ENABLE='',PORT='8787'}=process.env;
  if(!path)throw Error('BETA_DB must point outside the public directory');
  const [command='serve',arg]=process.argv.slice(2);
  if(command==='serve'){
    const app=service({path,origin,environment,adminHash:process.env.BETA_ADMIN_HASH,enabled:BETA_ENABLE.split(',').filter(Boolean)});
    app.server.listen(Number(PORT),'127.0.0.1',()=>console.log('SnackDash beta ready'));
    process.once('SIGTERM',()=>app.close());
  }else{
    const db=store(path,environment);
    try{
      db.clean(Date.now());
      if(command==='invite'&&arg==='child'){
        if(!origin||!BETA_ENABLE.split(',').includes('guest'))throw Error('Guest stats unavailable');
        const code=analytics(db,Date.now,'',true).childInvite();
        console.log(origin+'/#child='+code);
      }else if(command==='invite'&&!arg)console.log(db.invite(Date.now()));
      else if(command==='cases')console.table(db.sql('SELECT ref,at,level,decision,reason,state FROM appeals').all());
      else if(command==='review'&&arg)console.log(db.sql("UPDATE appeals SET state='reviewed' WHERE ref=?").run(arg).changes);
      else if(command==='backup'&&arg)db.sql('VACUUM INTO ?').run(arg);
      else throw Error('Expected serve, invite, cases, review REF or backup NEW_PATH');
    }finally{db.close();}
  }
}
