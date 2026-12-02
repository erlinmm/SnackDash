/* Startup status and bounded offline payload loading, shared with Impact Lab.
 * The static menu can initialize before the parser reaches image/audio data.
 * No network fetch, service worker, persistent storage, or external files.
 */
(function(root){
  'use strict';
  const doc=root.document,started=performance.now(),state={phase:'reading',loaded:0,total:0,inFlight:0,peakInFlight:0,menuAt:null,readyAt:null,error:null};
  const label=()=>doc.getElementById('startupStatus')||doc.getElementById('status');
  const meter=()=>doc.getElementById('startupProgress');
  const retry=()=>doc.getElementById('startupRetry');
  let resolvePayload,rejectPayload,pack=null,payloadDone=false,failed=false;
  const payloadReady=new Promise((resolve,reject)=>{resolvePayload=resolve;rejectPayload=reject});
  // A parse-time failure may happen before the renderer has subscribed.
  payloadReady.catch(()=>{});
  function update(text){
    const node=label();if(node){node.textContent=text;node.dataset.phase=state.phase;}
    const bar=meter();if(bar){if(state.total){bar.max=state.total;bar.value=state.loaded;}else bar.removeAttribute('value');}
  }
  function fail(error){
    if(state.phase==='ready'||failed)return;
    failed=true;state.phase='error';state.error=String(error?.message||error||'Unknown startup error').slice(0,220);
    doc.documentElement.dataset.tokyoAssets='error';
    update('Unable to start: '+state.error+'. Reopen the extracted HTML in a browser, or retry.');
    const btn=retry();if(btn)btn.hidden=false;
    for(const id of ['startBtn','hit']){const b=doc.getElementById(id);if(b)b.disabled=true;}
    if(!payloadDone)rejectPayload(Error(state.error));
  }
  const retryButton=retry();if(retryButton)retryButton.addEventListener('click',()=>root.location.reload());
  root.addEventListener('error',e=>{if(e.message)fail(e.message)});
  root.addEventListener('unhandledrejection',e=>fail(e.reason));
  // An incomplete content:// stream may never reach the final script.
  setTimeout(()=>{if(state.phase!=='ready'&&!failed)update('Still loading the offline game… If this does not finish, reopen the extracted file.');},15000);
  setTimeout(()=>{if(!payloadDone&&!failed){update('The file has not finished reading. Check that extraction is complete, or open it from Downloads.');const b=retry();if(b)b.hidden=false;}},45000);
  function install(value){
    if(pack)throw Error('Duplicate asset metadata');
    pack=value;state.phase='initializing';update('Preparing game controls…');
  }
  function menuReady(){
    if(failed)return;
    state.menuAt=performance.now()-started;state.phase='reading';
    if(!failed&&!payloadDone)update('Reading offline artwork…');
  }
  function finishPayload(){
    if(failed)return;
    try{
      if(!pack)throw Error('Missing asset metadata');
      const seen=new Set();
      for(const node of doc.querySelectorAll('script[data-sd-kind][data-sd-key]')){
        const kind=node.dataset.sdKind,key=node.dataset.sdKey,group=pack[kind],id=kind+'/'+key;
        if(!['images','sounds'].includes(kind)||!group||!Object.prototype.hasOwnProperty.call(group,key)||group[key]!==null||seen.has(id))throw Error('Unexpected asset: '+id);
        seen.add(id);
        // Keep non-executable text out of the giant JS object. Read on demand.
        Object.defineProperty(group,key,{enumerable:true,configurable:false,get:()=>node.textContent});
      }
      for(const kind of ['images','sounds'])for(const key of Object.keys(pack[kind])){
        if(!seen.has(kind+'/'+key))throw Error('Incomplete file: '+kind+'/'+key);
      }
      payloadDone=true;resolvePayload();
    }catch(e){fail(e);}
  }
  function readPage(uri,key){
    return new Promise((resolve,reject)=>{
      const img=new Image();let done=false;
      const timeout=setTimeout(()=>finish(Error('Image decode timed out: '+key)),20000);
      function finish(error){
        if(done)return;done=true;clearTimeout(timeout);img.onload=img.onerror=null;
        if(error){img.removeAttribute('src');reject(error);}else resolve(img);
      }
      img.onload=()=>finish();
      img.onerror=()=>finish(Error('Image could not be decoded: '+key));
      img.src=uri;
    });
  }
  async function loadPages(keys,getURI,onPage,options={}){
    // Yield once even if the file is already fully parsed; paint menu and
    // progress before any image decoding. No requestAnimationFrame dependency.
    await payloadReady;
    if(failed)throw Error(state.error);
    const ordered=[...new Set(keys)],limit=Math.max(1,Math.min(3,options.concurrency??2));
    state.phase='decoding';state.total=ordered.length;state.loaded=0;
    update('Loading artwork: 0 / '+state.total);
    const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
    await yieldUI();
    let next=0,aborted=false;
    async function worker(){
      while(!aborted&&next<ordered.length){
        const key=ordered[next++];state.inFlight++;state.peakInFlight=Math.max(state.peakInFlight,state.inFlight);
        try{
          const uri=getURI(key);
          if(typeof uri!=='string'||!uri.startsWith('data:'))throw Error('Missing asset data: '+key);
          const image=await readPage(uri,key);
          if(aborted)return;
          onPage(key,image);state.loaded++;update('Loading artwork: '+state.loaded+' / '+state.total);
        }catch(e){aborted=true;throw e;}
        finally{state.inFlight--;}
        await yieldUI();
      }
    }
    try{await Promise.all(Array.from({length:Math.min(limit,ordered.length)},worker));}
    catch(e){fail(e);throw e;}
  }
  function ready(){
    if(failed)return;
    state.phase='ready';state.readyAt=performance.now()-started;update('Ready');
    doc.documentElement.dataset.tokyoAssets='ready';
    const bar=meter();if(bar)bar.hidden=true;const btn=retry();if(btn)btn.hidden=true;
  }
  root.SnackDashStartup={install,finishPayload,payloadReady,menuReady,loadPages,ready,fail,stats:()=>({...state,payloadDone})};
  update('Reading game metadata…');
})(window);
