'use strict';
const {Worker,parentPort}=require('node:worker_threads');

// Workers only receive trusted headers and action lists. The HTTP process owns
// the account, challenge, receipt and board, including the final commit.
if(require.main===module&&parentPort){
  const {recompute}=require('./score_verifier.cjs');
  parentPort.on('message',({race,actions})=>{
    try{parentPort.postMessage({result:recompute(race,actions)});}
    catch(error){parentPort.postMessage({error:error.message});}
  });
}

function replayPool(size){
  if(!Number.isInteger(size)||size<1||size>8)throw Error('Expected 1–8 replay workers');
  const workers=new Map(),waiting=[];
  let closed=false;
  function schedule(){
    while(!closed&&waiting.length){
      let worker;
      for(const [candidate,job] of workers)if(!job){worker=candidate;break;}
      if(!worker){
        if(workers.size>=size)return;
        worker=new Worker(__filename);
        worker.on('message',({result,error})=>{
          const job=workers.get(worker);
          if(!job)return;
          workers.set(worker,null);
          if(error)job.reject(Error(error));
          else job.resolve(result);
          schedule();
        });
        const lost=()=>{
          workers.get(worker)?.reject(Error('Worker unavailable'));
          workers.delete(worker);
          schedule();
        };
        worker.on('error',lost);
        worker.on('exit',lost);
      }
      const job=waiting.shift();
      workers.set(worker,job);
      worker.postMessage(job.input);
    }
  }
  function run(race,actions){
    return new Promise((resolve,reject)=>{
      if(closed||waiting.length>=256)return reject(Error('Replay queue unavailable'));
      waiting.push({input:{race,actions},resolve,reject});
      schedule();
    });
  }
  function close(){
    closed=true;
    for(const job of waiting.splice(0))job.reject(Error('Closed'));
    for(const [worker,job] of workers){
      job?.reject(Error('Closed'));
      worker.terminate();
    }
    workers.clear();
  }
  return {run,close};
}
module.exports={replayPool};
