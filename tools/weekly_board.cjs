'use strict';
// Process-local store. Only the score verifier can supply a result.
const {randomInt,randomUUID}=require('node:crypto');
const DAY=86400000,WEEK=7*DAY;
const animals=['Otter','Panda','Fox','Koala','Lynx','Orca','Hare','Kiwi'];
function monday(time){
  const day=Math.floor(time/DAY);
  return (day-(new Date(time).getUTCDay()+6)%7)*DAY;
}
function weeklyBoard(now){
  const weeks=new Map(),cases=new Map();
  let enabled=true;
  function prune(time){
    const oldest=monday(time)-WEEK;
    for(const start of weeks.keys())if(start<oldest)weeks.delete(start);
    for(const [id,item] of cases)if(item.at<oldest)cases.delete(id);
  }
  function publish(account,level,score,time){
    if(!enabled)return;
    prune(time);
    const start=monday(time);
    if(!weeks.has(start))weeks.set(start,{aliases:new Map(),used:new Set(),boards:new Map()});
    const {aliases,used,boards}=weeks.get(start);
    if(!aliases.has(account)){
      let alias;
      do{
        alias=animals[randomInt(animals.length)]+'-'+randomInt(0x1000000).toString(16).padStart(6,'0').toUpperCase();
      }while(used.has(alias)||weeks.get(start-WEEK)?.aliases.get(account)===alias);
      aliases.set(account,alias);
      used.add(alias);
    }
    for(const scope of [0,level]){
      if(!boards.has(scope))boards.set(scope,new Map());
      const board=boards.get(scope),old=board.get(account);
      if(!old||score>old.score)board.set(account,{alias:aliases.get(account),score,level,time});
    }
  }
  function read(account,level,offset,time){
    if(!enabled)return {status:'paused'};
    if(!Number.isInteger(level)||level<0||level>50||![0,1].includes(offset))return {status:'invalid'};
    prune(time);
    const start=monday(time)-offset*WEEK;
    const board=weeks.get(start)?.boards.get(level)||new Map();
    const sorted=[...board.values()].sort((a,b)=>b.score-a.score||a.time-b.time||a.alias.localeCompare(b.alias));
    const rows=[];
    let me=null,rank=0;
    for(const [i,item] of sorted.entries()){
      if(i===0||item.score!==sorted[i-1].score)rank=i+1;
      const {alias,score,level}=item;
      const row={rank,alias,score,level};
      if(i<10)rows.push(row);
      if(item===board.get(account))me=row;
    }
    return {status:'ok',start,end:start+WEEK,level,total:sorted.length,rows,me};
  }
  function appeal(account,id,receipt,time){
    prune(time);
    if(!cases.has(id)){
      cases.set(id,{account,ref:randomUUID(),at:time,decision:receipt.status,
        reason:receipt.reason,level:receipt.level,score:receipt.score,state:'open'});
    }
    const {ref,state}=cases.get(id);
    return {status:'ok',ref,state};
  }
  function revoke(account){
    for(const week of weeks.values()){
      for(const board of week.boards.values())board.delete(account);
      week.aliases.delete(account);
    }
    for(const [id,item] of cases)if(item.account===account)cases.delete(id);
  }
  // Operators can close a case but cannot grant points or publish a rejected run.
  const admin={
    pause(value=true){enabled=!value;},
    cases(){prune(now());return [...cases.values()].map(({account,...item})=>item);},
    resolve(ref){
      prune(now());
      for(const item of cases.values())if(item.ref===ref){item.state='reviewed';return true;}
      return false;
    }
  };
  return {publish,read,revoke,appeal,admin,enabled:()=>enabled};
}
module.exports={weeklyBoard};
