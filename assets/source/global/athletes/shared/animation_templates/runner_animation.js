/* Tokyo animation pilot: original portrait/outfit cutouts with authored joint
 * poses, painted limbs and phase-registered transparent cels. No gameplay RNG. */
(function(root){
'use strict';
const ids=['blue','sakura-visor'], clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const canvas=(top=0)=>{const c=document.createElement('canvas');c.width=194;c.height=Math.round((334+top)*251/334);const g=c.getContext('2d');g.scale(c.width/258,c.height/(334+top));if(top)g.translate(0,top);return c};
function mask(source,points){const c=canvas(),g=c.getContext('2d');g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.clip();g.drawImage(source,0,0,258,334);return c}
const styles={
 blue:{bib:[129,189,46,34],head:[127,104],headTop:50,forehead:[133,91],hip:219,ground:312,shoulder:155,skin:['#ffe0a8','#f6ae71','#b76847'],outline:'#945338',top:'#167dd0',short:'#0751a5',shade:'#103c83',stripe:'#62caff',shoe:'#1269bc',band:'#0759ab',headMask:[[55,50],[174,50],[174,143],[149,161],[112,163],[95,152],[73,151],[53,117]],bodyMask:[[105,145],[150,148],[158,160],[157,208],[164,222],[130,230],[93,220],[99,191],[100,160]],eye:[[115,119],[150,113]],mouth:[137,140]},
 'sakura-visor':{bib:[129,156,43,29],head:[122,58],headTop:0,forehead:[145,42],hip:188,ground:293,shoulder:112,skin:['#ffe0ad','#f5ad77','#b76848'],outline:'#984c38',top:'#a83391',short:'#3d2e80',shade:'#29235d',stripe:'#e778cf',shoe:'#963fbb',band:'#c42e85',headMask:[[0,0],[211,0],[211,73],[176,101],[148,114],[116,112],[91,100],[62,97],[0,102]],bodyMask:[[105,104],[146,104],[163,122],[156,158],[149,185],[120,191],[81,180],[84,156],[98,128]],eye:[[127,66],[160,60]],mouth:[144,89]}
};
// Each tuple: hip sway, vertical compression, left knee x/y, left ankle x/y,
// right knee x/y, right ankle x/y, left foot pitch, right foot pitch.
// Contact, load, push-off, flight, opposite contact/load/push-off/flight.
const gait=[
 [-3,1,-19,45,-13,88,17,22,26,49,-.12,.55],
 [-5,5,-23,39,-15,84,21,28,34,52,.05,.45],
 [-2,-1,-24,37,-27,70,15,37,12,70,.55,-.18],
 [1,-6,-17,24,-25,45,18,45,16,84,.85,-.25],
 [3,1,-17,22,-26,49,19,45,13,88,-.55,.12],
 [5,5,-21,28,-34,52,23,39,15,84,-.45,-.05],
 [2,-1,-15,37,-12,70,24,37,27,70,.18,-.55],
 [-1,-6,-18,45,-16,84,17,24,25,45,.25,-.85]
];
// Screen-left and screen-right are separately authored. The hair/visor is not flipped.
const left=[[-10,0,-27,40,-39,79,15,28,23,58,-.42,.28],[-13,5,-29,37,-42,78,20,39,32,83,-.52,.24],[-17,0,-39,39,-58,75,5,23,24,45,-.68,.6],[-19,-5,-32,41,-45,85,13,34,29,65,-.42,.3],[-10,0,-29,27,-41,52,7,45,-12,88,-.65,-.4],[-13,5,-33,29,-49,57,10,40,-7,84,-.5,-.2],[-17,0,-30,40,-52,79,8,32,19,62,-.55,.48],[-19,-5,-34,42,-57,84,10,26,24,49,-.5,.58]];
const right=[[10,0,-15,28,-23,58,27,40,39,79,-.28,.42],[13,5,-20,39,-32,83,29,37,42,78,-.24,.52],[17,0,-5,23,-24,45,39,39,58,75,-.6,.68],[19,-5,-13,34,-29,65,32,41,45,85,-.3,.42],[10,0,-7,45,12,88,29,27,41,52,.4,.65],[13,5,-10,40,7,84,33,29,49,57,.2,.5],[17,0,-8,32,-19,62,30,40,52,79,-.48,.55],[19,-5,-10,26,-24,49,34,42,57,84,-.58,.5]];
function line(g,pts,w,colors,outline){g.lineCap='round';g.lineJoin='round';g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.lineWidth=w+2.5;g.strokeStyle=outline;g.stroke();const gr=g.createLinearGradient(pts[0][0]-w*.5,pts[0][1],pts[0][0]+w*.65,pts[0][1]+15);gr.addColorStop(0,colors[2]);gr.addColorStop(.44,colors[0]);gr.addColorStop(1,colors[1]);g.lineWidth=w;g.strokeStyle=gr;g.stroke()}
function ellipse(g,x,y,rx,ry,color,edge){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=color;g.fill();if(edge){g.lineWidth=1.3;g.strokeStyle=edge;g.stroke()}}
function shoe(g,x,y,a,s,front){g.save();g.translate(x,y);g.rotate(a);g.scale(front?1.1:.85,front?1:.85);g.beginPath();g.moveTo(-10,-12);g.bezierCurveTo(-18,-5,-19,8,-12,13);g.bezierCurveTo(-5,18,13,15,15,7);g.bezierCurveTo(14,1,9,-5,5,-10);g.closePath();g.fillStyle='#fff5e9';g.fill();g.strokeStyle=s.shade;g.lineWidth=1.5;g.stroke();g.beginPath();g.moveTo(-9,-12);g.quadraticCurveTo(0,-17,7,-8);g.quadraticCurveTo(16,-1,11,5);g.quadraticCurveTo(0,11,-13,4);g.quadraticCurveTo(-14,-6,-9,-12);g.fillStyle=s.shoe;g.fill();g.strokeStyle=s.shade;g.stroke();g.strokeStyle='#fef4e5';g.lineWidth=2;for(let i=0;i<3;i++){g.beginPath();g.moveTo(-6,-7+i*3);g.lineTo(5,-5+i*3);g.stroke()}g.restore()}
function hand(g,x,y,open,s,dir){g.save();g.translate(x,y);g.rotate(dir*.24);ellipse(g,0,0,open?9:10,open?12:9,s.skin[1],s.outline);ellipse(g,-2,-3,6,6,s.skin[0]);if(open){for(let i=0;i<4;i++)line(g,[[-6+i*4,-5],[-8+i*5,-13-(i===1?3:0)]],3.5,s.skin,s.outline)}else{g.strokeStyle=s.outline;g.lineWidth=.9;g.beginPath();g.moveTo(-5,1);g.quadraticCurveTo(0,-2,5,1);g.stroke()}g.restore()}
function arm(g,shoulder,elbow,wrist,open,s){line(g,[shoulder,elbow],17,s.skin,s.outline);line(g,[elbow,wrist],14,s.skin,s.outline);const vx=wrist[0]-elbow[0],vy=wrist[1]-elbow[1],n=Math.hypot(vx,vy)||1;line(g,[[wrist[0]-vx/n*7,wrist[1]-vy/n*7],[wrist[0]-vx/n*3,wrist[1]-vy/n*3]],15,[s.stripe,s.band,s.shade],s.shade);hand(g,...wrist,open,s,Math.sign(vx))}
// Upper body stages are deliberate beats, not duplicate action peaks. Coordinates
// are measured relative to chest centre, and remain phase-matched to the legs.
const acts={
 reach:[[-51,0,-62,-8,42,8,50,26,1,0,-.10,'look']],
 catch:[[-51,0,-62,-8,42,8,50,26,0,0,-.10,'look'],[-43,4,-33,-3,41,15,48,32,0,0,-.07,'look'],[-42,8,-30,0,43,8,47,23,0,0,-.18,'nod'],[-39,12,-29,3,39,12,45,25,0,0,-.05,'smile'],[-38,17,-39,37,39,13,49,25,0,0,0,'smile']],
 fever:[[-51,0,-62,-8,42,8,50,26,0,0,-.10,'look'],[-42,7,-30,-4,43,7,47,17,0,0,-.08,'smile'],[-40,7,-31,-3,45,-5,48,-35,0,0,-.10,'grin'],[-39,6,-30,-5,43,-10,44,-29,0,0,-.13,'grin'],[-38,18,-39,37,39,8,45,25,0,0,0,'smile']],
 inferno:[[-51,0,-62,-8,42,8,50,26,0,0,-.10,'look'],[-49,-17,-48,-61,50,-4,65,-17,0,1,-.10,'grin'],[-47,-44,-39,-105,53,-10,77,-27,0,1,-.10,'grin'],[-47,-44,-39,-105,54,-5,75,-20,0,1,-.15,'grin'],[-43,-8,-36,-39,42,9,51,24,0,0,-.06,'smile'],[-37,18,-39,37,39,8,46,26,0,0,0,'smile']],
 miss:[[-42,-3,-48,-21,43,-4,48,-22,1,1,.10,'blink'],[-48,-7,-52,-25,47,-7,54,-27,1,1,.15,'blink'],[-50,5,-64,-10,42,14,49,30,1,0,-.20,'curse'],[-49,1,-63,-17,41,10,48,23,1,0,-.18,'curse'],[-38,15,-43,30,39,15,46,28,0,0,0,'smile']]
};
const timing={catch:[85,175,285,420,580],fever:[65,145,275,420,560],inferno:[65,175,310,470,610,750],miss:[75,180,330,510,640]};
function create(pack,drawAsset){
 const rigs=new Map();
 for(const id of ids){const s=styles[id],src=canvas(),key=`demo/runner/${id}/r03/run/00`;drawAsset(src.getContext('2d'),key,0,0,258,334);const head=mask(src,s.headMask),body=mask(src,s.bodyMask),cels=new Map(),cache=new Map();
 function makeLower(row){const [dx,b,lx,ly,la,lay,rx,ry,ra,ray,lp,rp]=row;const c=canvas(),g=c.getContext('2d'),x=129+dx,y=s.hip+b,scale=(s.ground-s.hip-14)/88;const legs=[{hip:[x-15,y],k:[x+lx,y+ly*scale],a:[x+la,y+lay*scale],pitch:lp},{hip:[x+15,y],k:[x+rx,y+ry*scale],a:[x+ra,y+ray*scale],pitch:rp}];for(const leg of [...legs].sort((a,b)=>a.a[1]-b.a[1])){const front=leg.a[1]>y+65*scale;line(g,[leg.hip,leg.k],front?25:22,s.skin,s.outline);line(g,[leg.k,leg.a],front?19:16,s.skin,s.outline);const t=.29,hem=[lerp(leg.hip[0],leg.k[0],t),lerp(leg.hip[1],leg.k[1],t)];line(g,[leg.hip,hem],30,[s.stripe,s.short,s.shade],s.shade);shoe(g,...leg.a,leg.pitch,s,front)}return {c,feet:legs.map(l=>[l.a[0],l.a[1]+12])}}
 function upper(row,i,dir,act,stage){const [dx,b]=row,top=act?40:0,c=canvas(top),g=c.getContext('2d'),cx=129+dx,cy=s.bib[1]+b,shY=s.shoulder+b;const defaultArms=[[-40,4,-46,-13,43,11,46,27],[-45,7,-49,-6,41,15,44,31],[-46,13,-53,24,42,4,46,1],[-42,17,-47,29,43,-2,47,-13],[-43,11,-46,27,40,4,46,-13],[-41,15,-44,31,45,7,49,-6],[-42,4,-46,1,46,13,53,24],[-43,-2,-47,-13,42,17,47,29]];
 const t=act?acts[act][stage]:defaultArms[i],a=t.slice(0,8);if(act==='inferno'&&(stage===2||stage===3)){a[0]=-46;a[1]=(s.headTop+52)-s.bib[1];a[2]=-31;a[3]=(s.headTop+5)-s.bib[1]}if(!act&&dir){a[0]+=dir*7;a[2]+=dir*14;a[4]+=dir*7;a[6]+=dir*14;a[3]-=dir*6;a[7]+=dir*6}const sw=dir*5;
 const L=[cx-26+sw,shY+3],R=[cx+26+sw,shY+3],le=[cx+a[0],cy+a[1]],lw=[cx+a[2],cy+a[3]],re=[cx+a[4],cy+a[5]],rw=[cx+a[6],cy+a[7]];
 arm(g,R,re,rw,!!t[9],s);g.save();g.translate(dx,b);g.drawImage(body,0,0,258,334);g.restore();arm(g,L,le,lw,!!t[8],s);
 const angle=act?(t[10]||0):dir*.11+(i<4?-.025:.025),hx=s.head[0]+dx+dir*4,hy=s.head[1]+b+(act&&t[11]==='nod'?7:0)+(act&&t[11]==='blink'?-3:0);g.save();g.translate(hx,hy);g.rotate(angle);g.drawImage(head,-s.head[0],-s.head[1],258,334);
 // Change the gaze in the drawing rather than mirroring the asymmetric portrait.
 const glance=act?-1:dir;if(glance&&(!act||!['blink','curse'].includes(t[11]))){for(const [ex,ey] of s.eye){const x=ex-s.head[0],y=ey-s.head[1];ellipse(g,x,y,7.4,9,'#fff9ed','#75432b');ellipse(g,x+glance*2.4,y+.3,3.8,6.5,'#553226');ellipse(g,x+glance*2.4,y,2.3,4.5,'#261d1c');ellipse(g,x+glance*2.4-1.2,y-2.6,1.3,1.7,'#fff9ed')}}
 if(act&&['blink','curse'].includes(t[11])){const curse=t[11]==='curse';for(const [ex,ey] of s.eye){const x=ex-s.head[0],y=ey-s.head[1];ellipse(g,x,y,9,10,s.skin[0]);g.strokeStyle='#542c25';g.lineWidth=2.2;g.beginPath();g.moveTo(x-7,y+(curse?-4:0));g.quadraticCurveTo(x,y+3,x+6,y+(curse?3:0));g.stroke()}const mx=s.mouth[0]-s.head[0],my=s.mouth[1]-s.head[1];ellipse(g,mx,my,10,7,s.skin[1]);ellipse(g,mx,my,curse?6:4,curse?4:5,'#642d27');}g.restore();const [fx,fy]=[s.forehead[0]-s.head[0],s.forehead[1]-s.head[1]],forehead=[hx+fx*Math.cos(angle)-fy*Math.sin(angle),hy+fx*Math.sin(angle)+fy*Math.cos(angle)];return {c,bib:[cx,cy,s.bib[2],s.bib[3]],head:[hx,hy],forehead,hand:lw}}
 for(const [dir,rows] of [[-1,left],[0,gait],[1,right]])for(let i=0;i<8;i++){const row=rows[i],low=makeLower(row),up=upper(row,i,dir,null,0),full=canvas();full.getContext('2d').drawImage(low.c,0,0,258,334);full.getContext('2d').drawImage(up.c,0,0,258,334);cels.set(`${dir}/${i}`,{low,up:{...up,c:null},full,row});}
 rigs.set(id,{s,cels,upper,cache});}
 return {has:id=>rigs.has(id),pose(id,phase,dir,action,elapsed,item){const {s,cels,upper,cache}=rigs.get(id),i=Math.floor(((phase%1+1)%1)*8),cell=cels.get(`${dir}/${i}`);let stage=0,up=cell.up,offset=[0,0];if(action&&action!=='reach'){stage=timing[action].findIndex(t=>elapsed<t);if(stage<0)action=null}if(action){const key=`${action}/${stage}/${dir}`;if(!cache.has(key)){if(cache.size>=48)cache.delete(cache.keys().next().value);cache.set(key,upper([0,0],0,dir,action,stage))}const canonical=cache.get(key);offset=cell.row.slice(0,2);const move=p=>[p[0]+offset[0],p[1]+offset[1],...p.slice(2)];up={...canonical,bib:move(canonical.bib),head:move(canonical.head),forehead:move(canonical.forehead),hand:move(canonical.hand)};}const f={image:`demo/runner/${id}/pilot/${action||'run'}/${dir}/${i}/${stage}`,sourceSize:[258,334],pivot:s.bib.slice(0,2),anchors:{bib:up.bib,torso:up.bib.slice(0,2),head:up.head,forehead:up.forehead,hand:up.hand,feet_left:cell.low.feet[0],feet_right:cell.low.feet[1]}};return {frame:f,index:i,stage,action:action||'run',image:action?null:cell.full,lower:action?cell.low.c:null,upper:action?up.c:null,offset,upperTop:action?40:0,ground:s.ground,held:action&&['catch','fever','inferno'].includes(action)&&stage<timing[action].length-1?item:null}},
 exportCels(){const output=[];for(const [id,r] of rigs){const size=[258,334],pixels=[194,251];for(const [key,v] of r.cels){const anchors={bib:v.up.bib,torso:v.up.bib.slice(0,2),head:v.up.head,forehead:v.up.forehead,hand:v.up.hand,feet_left:v.low.feet[0],feet_right:v.low.feet[1]};for(const [layer,c] of [['full',v.full],['lower',v.low.c]])output.push({id,key:'gait/'+key+'/'+layer,png:c.toDataURL('image/png'),anchors,sourceSize:size,pixelSize:pixels,offset:v.row.slice(0,2)})}for(const dir of [-1,0,1])for(const [action,poses] of Object.entries(acts))for(let stage=0;stage<poses.length;stage++){const u=r.upper([0,0],0,dir,action,stage);output.push({id,key:'upper/'+action+'/'+dir+'/'+stage,png:u.c.toDataURL('image/png'),anchors:{bib:u.bib,torso:u.bib.slice(0,2),head:u.head,forehead:u.forehead,hand:u.hand},sourceSize:[258,374],pixelSize:[u.c.width,u.c.height],logicalTop:-40,untilMs:timing[action]?.[stage]??null})}}return output} };
}
class Player{
 constructor(seed){this.phase=(seed*0.159154943)%1;this.clock=null;this.action=null;this.at=0;this.item=null;this.actionMode=null}
 advance(now,speed,base,freeze){if(this.clock===null)this.clock=now;const dt=Math.max(0,now-this.clock);this.clock=now;const period=lerp(710,540,clamp((speed/Math.max(1,base)-1)/4,0,1));if(!freeze)this.phase=(this.phase+dt/period)%1;return freeze?0:this.phase}
 reach(correct,now){this.action=correct?'reach':null;this.at=now;this.item=null;this.actionMode=null}
 impact(correct,mode,now,item){this.action=correct?(mode==='normal'?'catch':mode):'miss';this.at=now;this.item=correct?item:null;this.actionMode=mode}
 current(now){if(this.action&&this.action!=='reach'&&now-this.at>=timing[this.action].at(-1)){this.action=null;this.item=null;this.actionMode=null}return {action:this.action,elapsed:now-this.at,item:this.item,actionMode:this.actionMode}}
}
function lane(r,target,dt,span){if(!r.pilotLane||r.pilotLane.target!==target){const distance=Math.abs(target-r.lane);r.pilotLane={from:r.lane,target,time:0,duration:.8*Math.max(.55,distance/span)}}const q=r.pilotLane;q.time+=dt;if(q.time>=q.duration)return q.target;return lerp(q.from,q.target,smooth(clamp(q.time/q.duration,0,1)))}
root.SnackDashRunnerPilot={create,Player,lane,ids,review:{periodMs:710,actions:{reach:[450],...timing},entries:{catch:'reach',fever:'reach',inferno:'reach',miss:'run'}}};
})(typeof window==='undefined'?globalThis:window);
