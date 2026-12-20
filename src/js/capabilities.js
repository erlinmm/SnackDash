/* M1 supplies no trusted external grants. */
(function(root){
  'use strict';
  const external=['cloudSave','telemetry','links','purchases','publicBoard','sharing'];
  function resolve(policy={}, eligible=false){
    const allowed=key=>eligible===true && policy?.audience==='adult' &&
      ['region','platform','audiencePolicy','consent'].every(gate=>policy[gate]?.[key]===true);
    return Object.freeze(Object.fromEntries(external.map(key=>[key,allowed(key)])));
  }
  root.SnackCapabilities=Object.freeze({resolve});
})(globalThis);
