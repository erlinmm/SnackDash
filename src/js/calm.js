(function(root){
  'use strict';
  function step(i){
    const supply=[2,5,3,4,6][i%5],target=supply*(2+i%7);
    const bibs=[target-1,target+1];
    bibs.splice(i%3,0,target);
    return {supply,bibs};
  }
  root.CalmTour={step};
})(globalThis);
