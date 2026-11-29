/* Shared city lighting and runner ground projection. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SnackDashLighting=factory()})(typeof window==='undefined'?globalThis:window,function lightingFactory(){
  "use strict";
  const modes=["normal","fever","inferno"], clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
  const numeric=["shadowLength","shadowWidth","cross","shadowOpacity","shadowBlur","contactOpacity"];
  function valid(config){
    if(config?.schemaVersion!==1||typeof config.city!=="string"||!["candidate","approved","technical-fixture"].includes(config.reviewStatus)||!Number.isFinite(config.transitionMs)||config.transitionMs<0||config.transitionMs>2000||Object.keys(config.modes||{}).length!==3)throw Error("Invalid city lighting");
    for(const mode of modes){const p=config.modes[mode];if(!p||!Array.isArray(p.direction)||p.direction.length!==2||!p.direction.every(v=>Number.isFinite(v)&&Math.abs(v)<=2)||p.direction[1]>0||!p.direction.some(Boolean))throw Error("Invalid light direction: "+mode);
      const ranges=[[0,3],[.1,2],[-.2,.2],[0,1],[0,12],[0,1]];
      for(let i=0;i<numeric.length;i++){const v=p[numeric[i]],[a,b]=ranges[i];if(!Number.isFinite(v)||v<a||v>b)throw Error("Invalid "+mode+" "+numeric[i]);}
      for(const k of ["shadowColor","ambientColor"])if(!/^#[0-9a-f]{6}$/i.test(p[k]))throw Error("Invalid "+mode+" "+k);
    }return config;
  }
  const profile=(config,mode)=>{const p=config?.modes?.[mode];if(!p)throw Error("Missing city lighting: "+mode);return p};
  function color(a,b,q){
    q=Math.round(q*8)/8;
    const c=i=>Math.round(mix(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),q)).toString(16).padStart(2,"0");
    return "#"+c(1)+c(3)+c(5);
  }
  function blend(a,b,t){
    t=clamp(t,0,1);if(t===0)return a;if(t===1)return b;
    const r={direction:a.direction.map((x,i)=>mix(x,b.direction[i],t)),shadowColor:color(a.shadowColor,b.shadowColor,t),ambientColor:color(a.ambientColor,b.ambientColor,t)};
    for(const k of numeric)r[k]=mix(a[k],b[k],t);return r;
  }
  function controller(config,initial,at=0){
    valid(config);let mode=initial,start=at,from=profile(config,mode),to=from;
    function value(now){return blend(from,to,config.transitionMs===0?1:clamp((now-start)/config.transitionMs,0,1))}
    return {value,select(next,now){if(next!==mode){from=value(now);to=profile(config,next);start=now;mode=next}return value(now)}};
  }
  // Direction points toward the light. Registration is in unscaled cel coordinates.
  function geometry(p,a){
    const s=a.s,reg=a.registrationX,groundY=a.groundY,lift=Math.max(0,a.lift||0),foot=a.foot;
    const dx=-p.direction[0]*p.shadowLength,dy=-p.direction[1]*p.shadowLength;
    const air=clamp(lift/Math.max(.001,11*s),0,1),gy=groundY*s+lift;
    return {matrix:[p.shadowWidth*s,p.cross*s,-dx*s,-dy*s,foot[0]-p.shadowWidth*s*reg+dx*gy,foot[1]-p.cross*s*reg+dy*gy],
      opacity:p.shadowOpacity*(1-.12*air),blur:p.shadowBlur*s*(1+.55*air),ink:p.shadowColor,contactAlpha:p.contactOpacity*(1-.72*air),
      contactRx:29*s*(1-.1*air),contactRy:5*s*(1-.1*air),foot:[...foot],air,dx,dy};
  }
  function createPainter(makeCanvas=()=>document.createElement("canvas"),limit=192,projectionLimit=0){
    const cache=new Map(),projected=new Map();
    let hits=0,misses=0;
    function mask(key,w,h,ink,paint){
      const id=key+":"+w+":"+h+":"+ink;
      if(cache.has(id)){const v=cache.get(id);cache.delete(id);cache.set(id,v);return v}
      const c=makeCanvas(),ratio=Math.min(1,256/Math.max(w,h));c.width=Math.max(1,Math.ceil(w*ratio));c.height=Math.max(1,Math.ceil(h*ratio));
      const g=c.getContext("2d");g.save();g.scale(c.width/w,c.height/h);paint(g);g.restore();
      g.globalCompositeOperation="source-in";g.fillStyle=ink;g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation="source-over";
      if(cache.size>=limit)cache.delete(cache.keys().next().value);cache.set(id,c);return c;
    }
    // Rasterize the linear projection in unscaled local coordinates once.
    // Lift and depth remain exact translations/scales of this small raster.
    // Quantize only softness (half a source pixel); never quantize direction,
    // shear, width, color, opacity or the registered ground position.
    function projection(source,d,s){
      const [a,b,c,e]=d.matrix.map(v=>v/s),blur=Math.round(d.blur/s*2)/2;
      const id=[source.key,source.width,source.height,d.ink,a.toFixed(9),b.toFixed(9),c.toFixed(9),e.toFixed(9),blur].join(":");
      if(projected.has(id)){const v=projected.get(id);projected.delete(id);projected.set(id,v);hits++;return v}
      misses++;
      const corners=[[0,0],[source.width,0],[0,source.height],[source.width,source.height]].map(([x,y])=>[a*x+c*y,b*x+e*y]);
      const pad=Math.ceil(blur*3)+2,left=Math.floor(Math.min(...corners.map(q=>q[0])))-pad,top=Math.floor(Math.min(...corners.map(q=>q[1])))-pad;
      const w=Math.ceil(Math.max(...corners.map(q=>q[0])))+pad-left,h=Math.ceil(Math.max(...corners.map(q=>q[1])))+pad-top;
      const canvas=makeCanvas(),ratio=Math.min(1,320/Math.max(w,h));canvas.width=Math.max(1,Math.ceil(w*ratio));canvas.height=Math.max(1,Math.ceil(h*ratio));
      const ctx=canvas.getContext("2d"),sx=canvas.width/w,sy=canvas.height/h;
      ctx.setTransform(a*sx,b*sy,c*sx,e*sy,-left*sx,-top*sy);
      if("filter" in ctx&&blur>0)ctx.filter="blur("+Math.max(.4,blur*ratio).toFixed(2)+"px)";
      ctx.drawImage(mask(source.key,source.width,source.height,d.ink,source.paint),0,0,source.width,source.height);
      const value={canvas,left,top,w,h};
      if(projected.size>=projectionLimit)projected.delete(projected.keys().next().value);
      projected.set(id,value);return value;
    }
    function draw(g,p,a,source,style="cast"){
      if(style==="off"||!p)return null;
      // Padded silhouette coordinates must preserve the original ground registration.
      const d=geometry(p,{...a,registrationX:a.registrationX-(source.originX||0),groundY:a.groundY-(source.originY||0)});
      if(style==="cast"&&d.opacity>0){
        g.save();g.globalAlpha*=d.opacity;
        if(projectionLimit>0){
          const q=projection(source,d,a.s);
          g.drawImage(q.canvas,d.matrix[4]+q.left*a.s,d.matrix[5]+q.top*a.s,q.w*a.s,q.h*a.s);
        }else{
          const c=mask(source.key,source.width,source.height,d.ink,source.paint);
          if("filter" in g&&d.blur>0)g.filter="blur("+Math.max(.4,d.blur).toFixed(2)+"px)";
          g.transform(...d.matrix);g.drawImage(c,0,0,source.width,source.height);
        }
        g.restore();
      }
      g.save();g.fillStyle=style==="legacy"?"#25384c":d.ink;g.globalAlpha*=style==="legacy"?.16*(1-.32*d.air):d.contactAlpha;
      g.beginPath();g.ellipse(...d.foot,d.contactRx,d.contactRy,0,0,Math.PI*2);g.fill();g.restore();return d;
    }
    return {draw,cacheSize:()=>cache.size,stats:()=>({silhouettes:cache.size,projections:projected.size,hits,misses}),clear:()=>{cache.clear();projected.clear();hits=misses=0}};
  }
  function clipRoad(g,camera){
    const ys=camera.yControlPoints||camera.ys,left=camera.leftX||camera.left,right=camera.rightX||camera.right;
    g.beginPath();g.moveTo(left[0],ys[0]);for(let i=1;i<ys.length;i++)g.lineTo(left[i],ys[i]);for(let i=ys.length-1;i>=0;i--)g.lineTo(right[i],ys[i]);g.closePath();g.clip();
  }
  return {modes,valid,profile,blend,controller,geometry,createPainter,clipRoad};
});
