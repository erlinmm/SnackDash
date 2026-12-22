'use strict';
// Loopback-only telemetry receiver. Session identity never comes from the payload.
const http=require('node:http');
const {randomUUID}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const label=x=>typeof x==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(x);
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));

function valid(event){
  if(!exact(event,['EventNamespace','Name','OriginalId','OriginalTimestamp','Payload']))return false;
  const p=event.Payload;
  const fields=['schema','id','kind','at','version','channel','region','environment'];
  if(p?.kind!=='open')fields.push('race','level');
  return exact(p,fields)&&p.schema===1&&p.environment==='test'&&
    ['open','start','throw','followup','finish'].includes(p.kind)&&
    [p.id,p.version,p.channel,p.region].every(label)&&
    (p.kind==='open'||(label(p.race)&&Number.isInteger(p.level)&&p.level>=1&&p.level<=100))&&
    event.EventNamespace==='custom.snackdash'&&event.Name==='tour_'+p.kind&&event.OriginalId===p.id&&
    Number.isSafeInteger(p.at)&&Number.isFinite(new Date(p.at).getTime())&&
    event.OriginalTimestamp===new Date(p.at).toISOString();
}
function mockRetention(){
  const sessions=new Map(),players=new Map();
  const stats={batches:0,events:0,duplicates:0};
  function issue(player){
    if(!label(player))throw Error('Invalid research binding');
    const token=randomUUID();
    sessions.set(token,player);
    if(!players.has(player))players.set(player,new Map());
    return {token};
  }
  function revoke(player){
    for(const [token,id] of sessions)if(id===player)sessions.delete(token);
    players.delete(player);
  }
  function handle(token,body){
    const rows=players.get(sessions.get(token));
    if(!rows)return {code:403};
    if(!exact(body,['Events'])||!Array.isArray(body.Events)||body.Events.length<1||
       body.Events.length>10||!body.Events.every(valid))return {code:400};
    // Validate the whole batch before committing. Retries return the same receipts.
    const fresh=new Map(),ids=[];
    for(const {Payload:p} of body.Events){
      const old=rows.get(p.id)||fresh.get(p.id);
      if(old&&!isDeepStrictEqual(old.payload,p))return {code:409};
      if(!old)fresh.set(p.id,{payload:p,receipt:randomUUID()});
      ids.push((old||fresh.get(p.id)).receipt);
    }
    for(const [id,value] of fresh)rows.set(id,value);
    stats.batches++;
    stats.events+=fresh.size;
    stats.duplicates+=ids.length-fresh.size;
    return {code:200,status:'OK',data:{AssignedEventIds:ids}};
  }
  const server=http.createServer(async(req,res)=>{
    const send=result=>{
      res.writeHead(result.code,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(result));
    };
    if(req.method!=='POST'||req.url!=='/events')return send({code:404});
    const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];
    if(!sessions.has(token))return send({code:403});
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send({code:415});
    try{
      const chunks=[];
      let bytes=0;
      for await(const chunk of req){
        bytes+=chunk.length;
        if(bytes>65536)return send({code:413});
        chunks.push(chunk);
      }
      send(handle(token,JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    }catch(_){send({code:400});}
  });
  async function listen(){
    await new Promise((resolve,reject)=>{
      server.once('error',reject);
      server.listen(0,'127.0.0.1',resolve);
    });
  }
  function client({token}){
    return async(body,signal)=>{
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/events',{
        method:'POST',signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify(body)
      });
      return response.json();
    };
  }
  function history(){
    const result=[];
    for(const [player,rows] of players)
      for(const {payload} of rows.values())result.push({player,payload:structuredClone(payload)});
    return result;
  }
  return {listen,client,issue,history,revoke,stats,close(){server.closeAllConnections();server.close();}};
}
module.exports={mockRetention};
