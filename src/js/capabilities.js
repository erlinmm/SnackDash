/* M1 supplies no trusted external grants. */
(function(root){
  'use strict';
  const external=['cloudSave','telemetry','links','purchases','publicBoard','sharing'];
  function standardTour(build){
    const o=build?.options;
    return build?.profile==='production'&&!build.debug&&!build.namespace&&o?.mode==='tour'&&
      o.bufferInput!==false&&!o.tutorial&&!o.difficulty&&!o.curveV2&&!o.stamps&&!o.tokyo8Omit?.length;
  }
  function resolve(policy={}, eligible=false){
    const allowed=key=>eligible===true && policy?.audience==='adult' &&
      ['region','platform','audiencePolicy','consent'].every(gate=>policy[gate]?.[key]===true);
    return Object.freeze(Object.fromEntries(external.map(key=>[key,allowed(key)])));
  }
  root.SnackCapabilities=Object.freeze({resolve,standardTour});
})(globalThis);
