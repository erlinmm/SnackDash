(function(root){
  'use strict';
  function snapshot(level, seed, build, debug, options={}){
    const mode=options?.mode==='practice'?'practice':'tour';
    const experiments=Object.freeze({
      tutorial:options?.tutorial===true,
      difficulty:options?.difficulty===true && options?.tutorial!==true
    });
    const saveTour=!debug && mode==='tour' && !experiments.tutorial && !experiments.difficulty;
    const trial=build.options?.curveV2===true;
    const stamps=build.options?.stamps;
    const stampTrial=stamps==='trial'||stamps==='rollback';
    const official=build.profile==='production' && saveTour && !trial && !stampTrial;
    const souvenirs=saveTour && !trial && stamps!=='rollback';
    const regularStamp=souvenirs && level>=1 && level<=10;
    const rulesVersion=trial?'curve-v2':souvenirs?'medals-v1':'classic-v1';
    return Object.freeze({mode,rulesVersion,souvenirs,regularStamp,level,seed,challengeId:null,
      debug:!!debug, bufferInput:options?.bufferInput!==false, experiments, official, saveTour,
      capabilities:root.SnackCapabilities.resolve({},official)});
  }
  function raceConfig(base,rules,options){
    if(base.level!==8 || !rules.experiments.difficulty || !options.tokyo8Omit?.length)return base;
    const allowed=base.allowed.filter(n=>!options.tokyo8Omit.includes(n));
    // Each removed supply can cost one valid opening choice. Keep all four slots.
    const removed=base.allowed.length-allowed.length;
    return {...base,allowed,openingChoices:Math.max(base.slots,base.openingChoices-removed)};
  }
  root.SnackRules=Object.freeze({snapshot,raceConfig});
})(globalThis);
