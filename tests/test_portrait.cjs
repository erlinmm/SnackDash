'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../src/js/portrait.js');

function viewport({width,height,touch=5,coarse=false,legacy=false}){
  const view=new EventTarget(),media=new EventTarget(),dialog=new EventTarget(),events=[];
  media.matches=width>height;
  view.navigator={maxTouchPoints:touch};
  view.matchMedia=q=>q.includes('orientation')?media:{matches:coarse};
  if(legacy){
    dialog.setAttribute=k=>events.push(k);
    dialog.removeAttribute=k=>events.push('remove '+k);
  }else{
    dialog.showModal=()=>events.push('open');
    dialog.close=()=>events.push('close');
  }
  const blocked=SnackPortrait.watch(view,dialog,()=>events.push('pause'),()=>events.push('resize'));
  return {blocked,events,dialog,rotate(w,h){
    media.matches=w>h;
    media.dispatchEvent(new Event('change'));
    view.dispatchEvent(new Event('resize'));
    view.dispatchEvent(new Event('pageshow'));
  }};
}
for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[600,960],[768,1024],[820,1180],[1024,1366]]){
  test('touch viewport '+width+'x'+height+' blocks sideways and restores once',()=>{
    const device=viewport({width,height});
    assert.equal(device.blocked(),false);
    device.rotate(height,width);
    assert.equal(device.blocked(),true);
    assert.equal(device.dialog.dispatchEvent(new Event('cancel',{cancelable:true})),false);
    device.rotate(width,height);
    assert.equal(device.blocked(),false);
    assert.deepEqual(device.events,['pause','open','close','resize']);
  });
}
test('wide launch with coarse pointer and legacy dialog',()=>{
  const device=viewport({width:1280,height:800,coarse:true,touch:0,legacy:true});
  assert.equal(device.blocked(),true);
  device.rotate(800,1280);
  assert.deepEqual(device.events,['pause','open','remove open','resize']);
});
test('mouse-only desktop keeps its existing portrait game in a wide window',()=>{
  const device=viewport({width:1280,height:800,touch:0});
  assert.equal(device.blocked(),false);
  assert.deepEqual(device.events,[]);
});
