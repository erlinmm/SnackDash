const test=require('node:test'),assert=require('node:assert/strict'),L=require('../src/landscape/city_lighting.js'),tokyo=require('../assets/source/cities/tokyo/landscape/lighting.json'),london=require('../assets/cities/qa-london/lighting.json');
const point=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
test('city and mode profiles, positive Tokyo night projection, independent fixture',()=>{
 L.valid(tokyo);L.valid(london);assert.ok(L.profile(tokyo,'inferno').direction[0]<0);assert.ok(L.profile(london,'inferno').direction[0]>0);
 assert.throws(()=>L.valid({...tokyo,modes:{normal:tokyo.modes.normal}}));
 for(const p of Object.values(tokyo.modes))for(const s of [.25,.55,1,1.2])for(const x of [350,700,1000])for(const lift of [0,4*s,11*s]){
  const g=L.geometry(p,{s,registrationX:129,groundY:324,lift,foot:[x,500]});
  const a=point(g.matrix,129,324),b=point(g.matrix,129,24);
  assert.ok(Math.abs(a[0]-x-g.dx*lift)<1e-8);assert.ok(Math.abs(a[1]-500-g.dy*lift)<1e-8);assert.ok(b[0]>a[0]);assert.ok(b[1]>a[1]);assert.deepEqual(g.foot,[x,500]);
 }
});
test('interrupted mode transition stays continuous',()=>{
 const c=L.controller(tokyo,'normal',0);c.select('fever',100);const a=c.value(250);assert.deepEqual(c.select('inferno',250),a);assert.deepEqual(c.value(550),tokyo.modes.inferno);
});
test('bounded per-frame silhouette cache and contact-only/off controls',()=>{
 let paints=0,draws=0;const ctx={globalAlpha:1,save(){},restore(){this.globalAlpha=1},scale(){},fillRect(){},transform(){},drawImage(){draws++},beginPath(){},ellipse(){},fill(){}};
 const painter=L.createPainter(()=>({getContext:()=>ctx}),2),p=tokyo.modes.normal,a={s:1,registrationX:129,groundY:324,lift:0,foot:[600,500]};
 const source=key=>({key,width:258,height:334,paint(){paints++}});
 painter.draw(ctx,p,a,source('F01'));painter.draw(ctx,p,a,source('F01'));assert.equal(paints,1);
 painter.draw(ctx,p,a,source('L01'));painter.draw(ctx,p,a,source('R01'));assert.equal(painter.cacheSize(),2);
 painter.draw(ctx,p,a,source('F01'),'legacy');painter.draw(ctx,p,a,source('F01'),'off');assert.equal(paints,3);assert.equal(draws,4);
});

test('padded reaction silhouette retains registration and projects raised arms',()=>{
 const ctx={globalAlpha:1,save(){},restore(){this.globalAlpha=1},scale(){},fillRect(){},transform(){},drawImage(){},beginPath(){},ellipse(){},fill(){}};
 const painter=L.createPainter(()=>({getContext:()=>ctx})),p=tokyo.modes.inferno,a={s:.8,registrationX:129,groundY:324,lift:3,foot:[600,500]};
 const plain=L.geometry(p,a),padded=painter.draw(ctx,p,a,{key:'raised-arm',width:270,height:380,originX:-12,originY:-40,paint(){}});
 for(const [x,y] of [[129,324],[110,-40],[0,0],[258,334]]){
  const q=point(plain.matrix,x,y),r=point(padded.matrix,x+12,y+40);
  assert.ok(Math.hypot(q[0]-r[0],q[1]-r[1])<1e-8);
 }
 assert.deepEqual(padded.foot,plain.foot);
});

test('cached projection keeps exact ground registration, shares scale/lift variants and stays bounded',()=>{
 let paintings=0,draws=0;
 const make=()=>({width:0,height:0,getContext:()=>({filter:'none',globalAlpha:1,save(){},restore(){},scale(){},fillRect(){},setTransform(){},drawImage(){},beginPath(){},ellipse(){},fill(){}})});
 const ctx={globalAlpha:1,save(){},restore(){this.globalAlpha=1},drawImage(){draws++},beginPath(){},ellipse(){},fill(){}};
 const p=tokyo.modes.inferno,painter=L.createPainter(make,3,2),source=key=>({key,width:326,height:334,paint(){paintings++}});
 const a={s:1,registrationX:163,groundY:324,lift:0,foot:[600,500]};
 const first=painter.draw(ctx,p,a,source('F01'));
 const b={...a,s:.5,foot:[750,520]};
 const second=painter.draw(ctx,p,b,source('F01'));
 assert.deepEqual(second,L.geometry(p,b));assert.deepEqual(first,L.geometry(p,a));assert.equal(paintings,1);assert.equal(painter.stats().hits,1);
 painter.draw(ctx,p,{...b,lift:40},source('F01'));
 painter.draw(ctx,p,a,source('F02'));
 assert.equal(painter.stats().projections,2);assert.equal(draws,4);
});