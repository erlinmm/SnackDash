(function(root){
  'use strict';
  // Sample track coordinates at impact. Neither projected pixels nor animation affect progress.
  function tracker(city){
    let last=null,chain=[],before=false;
    const lanes=new Set();
    return ({id,y,laneIndex,entered},supply,hit)=>{
      if(!hit){last=null;chain=[];return false;}
      const follow=last===id;
      last=id;
      if(city===0)return follow;
      if(city===1){
        chain=[...chain.slice(-2),supply];
        return new Set(chain).size===3;
      }
      if(city===2)return follow&&entered===true&&y>=0;
      if(city===3){lanes.add(laneIndex);return lanes.size===3;}
      if(city===4){
        if(y<255)before=true;
        return before&&y>=255;
      }
      return false;
    };
  }
  root.CityMissions={tracker};
})(globalThis);
