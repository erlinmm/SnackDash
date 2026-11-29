/* Shared game projection adapter. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('../../../src/landscape/city_lighting.js'),require('../../../assets/source/cities/tokyo/landscape/lighting.json'));else root.BlueR09Effects=factory(root.SnackDashLighting,null)})(typeof window==='undefined'?globalThis:window,function(L,config){
'use strict';
const FOREHEAD_RIGHT={M01:[145,98],M02:[151,86],M03:[132,84],M04:[143,94],M05:[143,93],M06:[148,103],M07:[144,101],M08:[148,104]};
let painter=L.createPainter(),profiles=null;
const modeName=m=>m==='day'?'normal':m;
const PRESETS={};
function setProfiles(c){profiles=L.valid(c);for(const m of ['day','fever','inferno']){const p=L.profile(c,modeName(m));PRESETS[m]={...p,dx:-p.direction[0]*p.shadowLength,dy:-p.direction[1]*p.shadowLength}}painter.clear();return profiles}
if(config)setProfiles(config);
function rightForehead(f){return f.foreheadRight||FOREHEAD_RIGHT[f.id]||null}
function contactFromLeft(point,scale){return {center:[point[0]-47*scale*43/104/2,point[1]],point}}
function sample(a){return {s:a.s,registrationX:a.f.registrationX||129,groundY:324,lift:a.lift,foot:[a.pos.cx,a.pos.foot]}}
function profile(mode,override){return override||L.profile(profiles,modeName(mode))}
function geometry(mode,a,override){return L.geometry(profile(mode,override),sample(a))}
function draw(g,mode,a,img,style='cast',override){return painter.draw(g,profile(mode,override),sample(a),{key:a.f.id,width:a.f.width||258,height:334,paint:c=>c.drawImage(img,0,0,a.f.width||258,334)},style)}
return {FOREHEAD_RIGHT,PRESETS,setProfiles,rightForehead,contactFromLeft,geometry,draw};
});
