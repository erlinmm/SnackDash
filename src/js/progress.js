/* The passport is independent of score history. Only accepted tour wins stamp it. */
(function(root){
  'use strict';
  const count=(stamps,city)=>stamps.filter(n=>Math.floor((n-1)/10)===city).length;
  function unlocked(stamps,open,limit){
    while(open<limit && count(stamps,open-1)===10)open++;
    return open;
  }
  function award(rules,score,correct,wrong){
    if(score>=root.GameMath.GOAL)return 'gold';
    if(rules.regularStamp && correct>=12 && correct*10>=(correct+wrong)*7)return 'regular';
    return null;
  }
  function record(profile,level,score,grade,limit){
    const city=Math.floor((level-1)/10);
    if(score>=0)profile.best[level]=Math.max(profile.best[level]??0,score);
    // The original boolean win represents gold. Only a first stamp counts
    // toward completion. Replaying or upgrading cannot add another one.
    const gold=grade==='gold'||grade===true;
    const added=(gold||grade==='regular') && !profile.stamps.includes(level);
    if(added){
      profile.stamps.push(level);
      if(!gold)(profile.regularStamps??=[]).push(level);
    }
    if(gold && profile.regularStamps?.includes(level))
      profile.regularStamps=profile.regularStamps.filter(n=>n!==level);
    return {cityComplete:added && count(profile.stamps,city)===10,
      tourComplete:added && profile.stamps.filter(n=>n<=limit*10).length===limit*10};
  }
  root.SnackProgress=Object.freeze({count,unlocked,award,record});
})(globalThis);
