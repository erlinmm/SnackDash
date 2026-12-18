/* The passport is independent of score history. Only accepted tour wins stamp it. */
(function(root){
  'use strict';
  const count=(stamps,city)=>stamps.filter(n=>Math.floor((n-1)/10)===city).length;
  function unlocked(stamps,open,limit){
    while(open<limit && count(stamps,open-1)===10)open++;
    return open;
  }
  const medals=Object.freeze({bronze:'🥉',silver:'🥈',gold:'🥇'});
  function medal(score){
    return score>=500000?'gold':score>=10000?'silver':score>=1000?'bronze':null;
  }
  function souvenir(rules,correct,wrong){
    return rules.souvenirs && correct>=12 && correct*10>=(correct+wrong)*7;
  }
  function award(rules,score,correct,wrong){
    return medal(score) || (rules.regularStamp && souvenir(rules,correct,wrong)?'regular':null);
  }
  function record(profile,level,score,grade,limit,collected=false){
    const city=Math.floor((level-1)/10);
    if(score>=0)profile.best[level]=Math.max(profile.best[level]??0,score);
    // Keep the collection even when a later race upgrades the passport.
    const sakura=city===0 && grade==='regular';
    if((collected||sakura) && !(profile.souvenirs??=[]).includes(level))profile.souvenirs.push(level);
    const podium=grade===true || Object.hasOwn(medals,grade);
    const added=(podium||sakura) && !profile.stamps.includes(level);
    if(added){
      profile.stamps.push(level);
      if(!podium)(profile.regularStamps??=[]).push(level);
    }
    if(podium && profile.regularStamps?.includes(level))
      profile.regularStamps=profile.regularStamps.filter(n=>n!==level);
    return {cityComplete:added && count(profile.stamps,city)===10,
      tourComplete:added && profile.stamps.filter(n=>n<=limit*10).length===limit*10};
  }
  root.SnackProgress=Object.freeze({count,unlocked,medals,medal,souvenir,award,record});
})(globalThis);
