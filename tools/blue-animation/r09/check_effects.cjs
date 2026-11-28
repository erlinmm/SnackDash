const assert=require('node:assert/strict'),E=require('./effects.js');
function a(s,lift=0,x=700,y=450){return {s,lift,pos:{cx:x,foot:y},f:{id:'M03',width:326,registrationX:163}}}
function point(g,x,y){const [a,b,c,d,e,f]=g.matrix;return [a*x+c*y+e,b*x+d*y+f]}
let checks=0;
for(const mode of ['day','fever','inferno'])for(const s of [.25,.55,1,1.16])for(const x of [450,700,1000])for(const y of [230,450,695])for(const lift of [0,4*s,11*s]){
 const v=a(s,lift,x,y),g=E.geometry(mode,v),p=E.PRESETS[mode],base=point(g,163,324),head=point(g,163,28);
 assert.ok(Math.abs(base[0]-x-p.dx*lift)<1e-8);assert.ok(Math.abs(base[1]-y-p.dy*lift)<1e-8);assert.equal(g.foot[0],x);assert.equal(g.foot[1],y);assert.ok(head[1]>base[1]);assert.equal(Math.sign(head[0]-base[0]),Math.sign(p.dx));assert.ok(g.contactAlpha>0&&g.opacity>0&&g.blur>0);checks++;
}
const day=E.geometry('day',a(1)),night=E.geometry('inferno',a(1));assert.ok(point(night,163,28)[0]>700);assert.ok(Math.abs(point(night,163,28)[0]-700)>5*Math.abs(point(day,163,28)[0]-700));assert.ok(E.geometry('day',a(1,11)).contactAlpha<day.contactAlpha);assert.deepEqual(E.rightForehead({id:'M03'}),[126,74]);assert.equal(E.rightForehead({id:'F01'}),null);
for(const s of [.25,.55,1,1.16]){const p=[611,203],c=E.contactFromLeft(p,s);assert.ok(c.center[0]<p[0]);assert.ok(Math.abs(c.center[0]+47*s*43/104/2-p[0])<1e-10);assert.equal(c.center[1],p[1]);checks++}
console.log(checks+' geometry/contact samples passed; day vs inferno, ground anchoring, lift, right-forehead contact');
