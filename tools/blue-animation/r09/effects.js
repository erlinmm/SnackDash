/* R09 QA: ground projection of the complete alpha silhouette. No body deformation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BlueR09Effects=api})(typeof window==='undefined'?globalThis:window,function(){'use strict';
const FOREHEAD_RIGHT={M01:[145,98],M02:[151,86],M03:[126,74],M04:[146,110],M05:[139,106],M06:[148,103],M07:[144,101],M08:[148,104]};
const PRESETS={day:{dx:.12,dy:.075,width:.72,cross:.018,opacity:.34,blur:1.1,ink:'#30263b',contact:.24},inferno:{dx:-.72,dy:.18,width:.78,cross:.038,opacity:.47,blur:2.2,ink:'#241c42',contact:.28}};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function rightForehead(f){return FOREHEAD_RIGHT[f.id]||null}
function contactFromLeft(point,scale){return {center:[point[0]-47*scale*43/104/2,point[1]],point}}
function geometry(mode,a){const p=PRESETS[mode],s=a.s,reg=a.f.registrationX||129,groundY=324*s+a.lift,air=clamp(a.lift/(11*s),0,1);return {matrix:[p.width*s,p.cross*s,-p.dx*s,-p.dy*s,a.pos.cx-p.width*s*reg+p.dx*groundY,a.pos.foot-p.cross*s*reg+p.dy*groundY],opacity:p.opacity*(1-.12*air),blur:p.blur*s*(1+.55*air),ink:p.ink,contactAlpha:p.contact*(1-.72*air),contactRx:29*s*(1-.10*air),contactRy:5*s*(1-.10*air),foot:[a.pos.cx,a.pos.foot],air}}
const cache=new Map();
function silhouette(f,img,ink){const key=f.id+':'+ink;if(cache.has(key))return cache.get(key);const c=document.createElement('canvas');c.width=f.width||258;c.height=334;const g=c.getContext('2d');g.drawImage(img,0,0,c.width,c.height);g.globalCompositeOperation='source-in';g.fillStyle=ink;g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation='source-over';cache.set(key,c);return c}
function draw(g,mode,a,img,style='cast'){if(style==='off')return;const p=geometry(mode,a);if(style==='cast'){const m=silhouette(a.f,img,p.ink);g.save();g.globalAlpha=p.opacity;if('filter' in g)g.filter=`blur(${Math.max(.4,p.blur).toFixed(2)}px)`;g.transform(...p.matrix);g.drawImage(m,0,0);g.restore()}g.save();g.fillStyle=style==='legacy'?'#25384c':p.ink;g.globalAlpha=style==='legacy'?.16*(1-.32*p.air):p.contactAlpha;g.beginPath();g.ellipse(...p.foot,p.contactRx,p.contactRy,0,0,Math.PI*2);g.fill();g.restore()}
return {FOREHEAD_RIGHT,PRESETS,rightForehead,contactFromLeft,geometry,draw};
});
