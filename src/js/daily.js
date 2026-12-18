(function(root){
  'use strict';
  const {matches,transformRunnerNumber}=root.GameMath;
  const day=(now=Date.now())=>Math.floor(now/86400000);
  function path(start,order){
    const values=[start];
    for(const supply of order){
      const n=values.at(-1);
      if(!matches(supply,n))break;
      values.push(transformRunnerNumber(n,supply));
    }
    return values;
  }
  const solutions=q=>q.bibs.filter(n=>path(n,q.order).length===4);
  const code=(d,v=0)=>'T1-'+d+'-'+v;
  function read(id,today=day()){
    if(typeof id!=='string'||!/^T1-\d{5}-[012]$/.test(id))return null;
    const [,d,v]=id.split('-').map(Number);
    if(d>today||d<10000)return null;
    const pack=root.TourPuzzles;
    return pack[(d%(pack.length/3))*3+v];
  }
  root.DailyTour={day,path,solutions,code,read};
})(globalThis);
