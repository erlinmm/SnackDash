(function(root){
  'use strict';
  function snapshot(level, seed, build, debug, options={}){
    const mode=options?.mode==='practice'?'practice':'tour';
    const experiments=Object.freeze({
      tutorial:options?.tutorial===true,
      difficulty:options?.difficulty===true && options?.tutorial!==true
    });
    const saveTour=!debug && mode==='tour' && !experiments.tutorial && !experiments.difficulty;
    const official=build.profile==='production' && saveTour;
    return Object.freeze({mode,rulesVersion:'classic-v1',level,seed,challengeId:null,
      debug:!!debug, bufferInput:options?.bufferInput!==false, experiments, official, saveTour,
      capabilities:root.SnackCapabilities.resolve({},official)});
  }
  root.SnackRules=Object.freeze({snapshot});
})(globalThis);
