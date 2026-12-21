'use strict';
// Load only trusted release sources. No submitted code, browser or player data
// is used to construct the rules or choose the set of playable races.
for(const name of ['capabilities','rules','math','reactions','progress','arcade_rules','race_replay']){
  require('../src/js/'+name+'.js');
}
const build=Object.freeze({profile:'production',releasedCities:5,
  options:Object.freeze({mode:'tour',bufferInput:true})});
const berlin=require('../src/js/berlin.js')();
const tracks={berlin,london:require('../src/js/london.js')(),
  amsterdam:require('../src/js/amsterdam.js')(berlin)};
const simulate=require('../src/js/game.js')({
  SnackBuild:build,GameMath,GameReactions,SnackProgress
},tracks);

function header(level,seed){
  if(!Number.isInteger(level)||level<1||level>build.releasedCities*10||
    !Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('invalid-race');
  const {rulesVersion,bufferInput}=SnackRules.snapshot(level,seed,build,false,build.options);
  return {version:SnackReplay.version,rulesVersion,level,seed,bufferInput,opening:false};
}

function recompute(race,actions){
  return simulate({...header(race.level,race.seed),actions}).result;
}
module.exports={header,recompute,hz:SnackReplay.hz};
