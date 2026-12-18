/* The passport is independent of score history. Only accepted tour wins stamp it. */
(function(root){
  'use strict';
  const count=(stamps,city)=>stamps.filter(n=>Math.floor((n-1)/10)===city).length;
  function unlocked(stamps,open,limit){
    while(open<limit && count(stamps,open-1)===10)open++;
    return open;
  }
  function record(profile,level,score,won,limit){
    const city=Math.floor((level-1)/10);
    if(score>=0)profile.best[level]=Math.max(profile.best[level]??0,score);
    const added=won && !profile.stamps.includes(level);
    if(added)profile.stamps.push(level);
    return {cityComplete:added && count(profile.stamps,city)===10,
      tourComplete:added && profile.stamps.filter(n=>n<=limit*10).length===limit*10};
  }
  root.SnackProgress=Object.freeze({count,unlocked,record});
})(globalThis);
