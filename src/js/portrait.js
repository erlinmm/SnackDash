/* A lock request is optional. A wide touch viewport must still suspend play. */
(function(root){
  'use strict';
  function watch(view,dialog,onBlock,onRestore){
    const wide=view.matchMedia('(orientation: landscape)');
    const coarse=view.matchMedia('(any-pointer: coarse)');
    let blocked=false;
    function sync(){
      const next=wide.matches && (coarse.matches || view.navigator.maxTouchPoints>0);
      if(next===blocked)return;
      blocked=next;
      if(next){
        onBlock();
        // A modal is above the profile/help dialogs and makes the game inert.
        if(typeof dialog.showModal==='function')dialog.showModal();
        else dialog.setAttribute('open','');
      }else{
        if(typeof dialog.close==='function')dialog.close();
        else dialog.removeAttribute('open');
        onRestore();
      }
    }
    dialog.addEventListener('cancel',event=>event.preventDefault());
    for(const media of [wide,coarse]){
      if(media.addEventListener)media.addEventListener('change',sync);
      else media.addListener?.(sync);
    }
    view.addEventListener('resize',sync);
    view.addEventListener('pageshow',sync);
    sync();
    return ()=>blocked;
  }
  root.SnackPortrait=Object.freeze({watch});
})(globalThis);
