'use strict';
// Test adapter only. Keep the three principals and all tickets out of the HTML.
const {mockCloud}=require('../tools/mock_cloud.cjs');
const {mockScores}=require('../tools/mock_scores.cjs');
const {mockRetention}=require('../tools/mock_retention.cjs');
const readline=require('node:readline');

async function main(){
  let time=Date.UTC(2026,0,5);
  const cloud=mockCloud(),scores=mockScores({now:()=>time,seed:()=>42}),research=mockRetention();
  const services=[cloud,scores,research];
  try{
    for(const service of services)await service.listen();
    const devices=new Map();
    function device(id){
      if(!devices.has(id)){
        devices.set(id,{
          save:cloud.client(cloud.issue('save-A')),
          race:scores.client(scores.issue('score-B',{weekly:true})),
          events:research.client(research.issue('sample-C'))
        });
      }
      return devices.get(id);
    }
    for await(const line of readline.createInterface({input:process.stdin})){
      const {id,channel,body}=JSON.parse(line);
      if(channel==='inspect'){
        const doc=cloud.inspect('save-A');
        console.log(JSON.stringify({progress:doc?.data??null,ids:doc?.ids?.size??0,scores:scores.stats,
          events:research.stats,history:research.history()}));
        continue;
      }
      if(channel==='race'&&body.op==='submit')time+=70000;
      console.log(JSON.stringify(await device(id)[channel](body)));
    }
  }finally{
    for(const service of services)service.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
