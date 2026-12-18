(function(root){
  'use strict';
  // Only a three-cell outcome is safe for the handover and final card.
  function marks(q,n){
    const hits=root.DailyTour.path(n,q.order).length-1;
    return '🟩'.repeat(hits)+'⬜'.repeat(3-hits);
  }
  function card(id,results){
    if(!root.DailyTour.read(id)||results.length!==2||
      !results.every(v=>/^(?:🟩|⬜){3}$/u.test(v)))return null;
    return [id,...results].join('\n');
  }
  root.TourRelay={marks,card};
})(globalThis);
