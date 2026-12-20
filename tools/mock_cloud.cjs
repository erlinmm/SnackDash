'use strict';
// Test-only loopback service. Never included in the game or Pages output.
const http=require('node:http');
const {randomUUID}=require('node:crypto');
require('../src/js/cloud_progress.js');
const P=globalThis.SnackCloudProgress;

function mockCloud(){
  const accounts=new Map(),sessions=new Map();
  const stats={reads:0,writes:0,conflicts:0,deletes:0};
  function issue(account,data=P.empty()){
    if(!accounts.has(account))accounts.set(account,{account,generation:1,version:0,data,ids:new Set()});
    const token=randomUUID();
    sessions.set(token,account);
    return {account,generation:accounts.get(account).generation,token};
  }
  function handle(token,body){
    const account=sessions.get(token);
    if(!account||account!==body.account)return {status:'denied'};
    const doc=accounts.get(account);
    const identity={account,generation:body.generation};
    if(doc.deleted||doc.generation!==body.generation)return {...identity,status:'deleted'};
    const reply=()=>({...identity,status:'ok',version:doc.version,data:doc.data});
    if(body.op==='read'){stats.reads++;return reply();}
    if(body.op==='delete'){
      stats.deletes++;
      accounts.set(account,{account,generation:doc.generation+1,deleted:true});
      return {...identity,status:'deleted'};
    }
    if(body.op!=='write')throw Error('invalid operation');
    if(body.version!==doc.version){stats.conflicts++;return {status:'conflict'};}
    if(!Array.isArray(body.ids)||body.ids.length>50||
       !body.ids.every(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id)))
      throw Error('invalid race ids');
    if(body.patch!==null)doc.data=P.merge(doc.data,body.patch);
    for(const id of body.ids)doc.ids.add(id);
    doc.version++;stats.writes++;
    return reply();
  }
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='POST'||req.url!=='/sync'){res.writeHead(404);res.end('{}');return;}
    try{
      let text='';
      for await(const chunk of req){
        text+=chunk;
        if(text.length>65536)throw Error('too large');
      }
      const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];
      const result=handle(token,JSON.parse(text));
      res.end(JSON.stringify(result));
    }catch(_){res.writeHead(400);res.end('{"status":"invalid"}');}
  });
  async function listen(port=0){
    await new Promise((resolve,reject)=>{
      server.once('error',reject);
      server.listen(port,'127.0.0.1',resolve);
    });
    return 'http://127.0.0.1:'+server.address().port+'/sync';
  }
  function client(ticket){
    return async(body,signal)=>{
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/sync',{
        method:'POST',headers:{Authorization:'Bearer '+ticket.token,'Content-Type':'application/json'},
        body:JSON.stringify(body),signal
      });
      if(!response.ok)throw Error('bad-reply');
      return response.json();
    };
  }
  return {issue,listen,client,stats,inspect:account=>structuredClone(accounts.get(account)),
    close:()=>{server.closeAllConnections();server.close();}};
}
module.exports={mockCloud};
if(require.main===module){
  const service=mockCloud();
  service.listen(Number(process.argv[2]||0)).then(url=>{
    console.log(JSON.stringify({url,...service.issue('demo')}));
  });
}
