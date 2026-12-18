/* No event stream, identity, timestamps, transport or retry queue. */
(function(root){
  'use strict';
  function local(profile){
    const seen=new WeakSet();
    function count(n){return Number.isSafeInteger(n)&&n>=0?n:0;}
    function record(run){
      if(!run.rules.official || seen.has(run))return false;
      seen.add(run);
      const prior=profile.counters()||{};
      return profile.saveCounters({races:count(prior.races)+1,
        correct:count(prior.correct)+count(run.correct),wrong:count(prior.wrong)+count(run.wrong)});
    }
    return Object.freeze({record,clear:()=>profile.saveCounters({})});
  }
  root.SnackMetrics=Object.freeze({local});
})(globalThis);
