/* Snack Dash! V26 — natural top-entry runners + occasional spaced multiplication opportunities — original canvas art, animation, UI, and audio.
   No libraries, backend, external fonts, or network requests required. */
(function(boot){
  if(typeof module!=='undefined' && module.exports)module.exports=boot;
  else boot(window);
})(function(window,tracks){
  'use strict';
  const {GOAL,LEVELS,CITIES,seededRandom,randInt,pick,matches,transformRunnerNumber,resolveHit,NumberDirector,legalBib}=window.GameMath;
  const progress=window.SnackProgress;
  const souvenirIcon=city=>city===1?'🌺':CITIES[city].icon;
  const I18n=window.GameI18n;
  const Reactions=window.GameReactions;
  const tr=(key,params)=>I18n.t(key,params);
  // The game data stays language-neutral; UI names are resolved by stable city IDs.
  const cityText=(city,field)=>I18n.lookup('city.'+city.id+'.'+field)||city[field];
  const raceBandKey=event=>event<=3?'quarter':event<=6?'half':event<=9?'full':'ultra';
  const raceBandLabel=event=>tr('race.band.'+raceBandKey(event));
  // Keep very large Inferno scores legible in the HUD and final result.
  // The headline uses a compact value; the exact whole-number value is
  // preserved in the result details (and as the HUD's accessible label).
  function fullScoreText(value){
    if(!Number.isFinite(value))return value<0?'−∞':'∞';
    return I18n.formatNumber(Math.trunc(value));
  }
  function shortScoreText(value,decimals=1){
    if(!Number.isFinite(value))return fullScoreText(value);
    const magnitude=Math.abs(value);
    if(magnitude<1e6)return fullScoreText(value);
    return I18n.formatNumber(value,{notation:'compact',maximumFractionDigits:decimals});
  }
  function raceBandForEvent(event){
    return event<=3?'QUARTER MARATHON':event<=6?'HALF MARATHON':event<=9?'FULL MARATHON':'ULTRA MARATHON';
  }
  const CITY_VISUALS = Object.freeze({
    tokyo:{road:'#8eaeb0',edge:'#5f7c83',stripe:'#fff4d2',verge:'#ccecc5',decor:'blossom'},
    seoul:{road:'#90a3bf',edge:'#637591',stripe:'#fff4d2',verge:'#d7efcf',decor:'lantern'},
    london:{road:'#94a3a7',edge:'#5f6f76',stripe:'#fff3df',verge:'#c8e7bf',decor:'crown'},
    berlin:{road:'#8da68c',edge:'#5f775d',stripe:'#f8f1d8',verge:'#cae5b8',decor:'bear'},
    amsterdam:{road:'#93a9b4',edge:'#5d7381',stripe:'#fff3df',verge:'#cfe7bf',decor:'canal'},
    paris:{road:'#8e78bd',edge:'#665293',stripe:'#fff2c9',verge:'#d6ecbe',decor:'paris'},
    boston:{road:'#8fabb2',edge:'#5e7981',stripe:'#fff0d6',verge:'#cce5bb',decor:'star'},
    chicago:{road:'#4fa46a',edge:'#2e6f44',stripe:'#eaf7df',verge:'#d3ebc3',decor:'shamrock'},
    newyork:{road:'#889aa8',edge:'#5b6d7f',stripe:'#fff4d8',verge:'#cce6bc',decor:'apple'},
    sydney:{road:'#69b4d8',edge:'#467ea7',stripe:'#eefcff',verge:'#caebc5',decor:'wave'},
    athens:{road:'#c7ae69',edge:'#8d7638',stripe:'#fff6d8',verge:'#d9eabf',decor:'laurel'}
  });


  // The street is composed for the REAL visible left verge (x < roadLeft(y)).
  // Signatures use distinct shapes and large foreground props, not flag labels.
  // Entries: paving, plant, furniture, skyline, accent, sky, stone, outline.
  const SCENE_THEMES=Object.freeze({
    tokyo:['slab','cherry','japanese','tokyo','#ef8fac','#f9e5ec','#d9dce6','#81465f'],
    seoul:['grid','ginkgo','korean','seoul','#f1c85a','#e1eaf3','#d5dae2','#555b89'],
    london:['stone','hedge','postbox','westminster','#d9ae70','#dce7ec','#d7d2c9','#5b6372'],
    berlin:['setts','linden','bear','gate','#8acaaf','#e1ebe4','#bfcac5','#536d67'],
    amsterdam:['brick','tulip','bike','canal','#f1a66a','#d9edf0','#d9ad90','#755c65'],
    paris:['cobble','flowers','cafe','eiffel','#c7a4ec','#f2e5ed','#e7d4c8','#6f5788'],
    boston:['herring','maple','marathon','townhouses','#f0ca57','#f7e7dd','#be8475','#795962'],
    chicago:['slate','shrubs','elevated','chicago','#81dbb3','#daebe7','#bac9c8','#4b7580'],
    newyork:['grid','tree','subway','manhattan','#f9c965','#e6e9ed','#c6c7c3','#566277'],
    sydney:['sand','eucalyptus','harbour','opera','#8bdce9','#d9f0f1','#e8dcc1','#527f91']
  });

  // City-by-city volunteer composition, in existing 390 × 700 canvas units.
  // All dependent hand/flight/feedback positions derive from this one source.
  const VOLUNTEER_SCALE=.64;
  const VOLUNTEER_SCENES=Object.freeze({
    tokyo:     {x:122,y:221,shirt:'#167d98'},
    seoul:     {x:92,y:214,shirt:'#ba406d'},
    london:    {x:92,y:216,shirt:'#246fa7'},
    berlin:    {x:102,y:202,shirt:'#ce6451'},
    amsterdam: {x:90,y:216,shirt:'#2475b9'},
    paris:     {x:92,y:214,shirt:'#168889'},
    boston:    {x:102,y:202,shirt:'#2785b8'},
    chicago:   {x:98,y:208,shirt:'#e29a38'},
    newyork:   {x:90,y:214,shirt:'#df6655'},
    sydney:    {x:92,y:216,shirt:'#c85d43'}
  });
  function volunteerScene(cityIndex){
    const city=CITIES[cityIndex??game?.config?.cityIndex??0];
    return VOLUNTEER_SCENES[city?.id]||VOLUNTEER_SCENES.tokyo;
  }
  function volunteerHandPoint(cityIndex){
    const scene=volunteerScene(cityIndex);
    // Exact neutral held supply position inside drawVolunteer: (38,-26) × VOLUNTEER_SCALE.
    return {x:scene.x+38*VOLUNTEER_SCALE,y:scene.y-26*VOLUNTEER_SCALE};
  }

  let dimLights=false;
  function cityPoly(points,fill,stroke,width=2){
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.stroke();}
  }
  function cityRect(x,y,w,h,fill,stroke,width=1.5){
    ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.strokeRect(x,y,w,h);}
  }
  function cityArc(x,y,r,start,end,col,width=2){
    ctx.beginPath();ctx.arc(x,y,r,start,end);ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke();
  }
  function cityEllipse(x,y,rx,ry,fill,stroke,angle=0){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,TAU);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
  }
  function drawCityPavement(theme){
    const pattern=theme[0],stone=theme[6],ink=theme[7];
    const left=y=>roadCenter(y)-roadHalfWidth(y)-6;
    const right=y=>roadCenter(y)+roadHalfWidth(y)+6;
    for(const side of ['left','right']){
      ctx.save();ctx.beginPath();
      if(side==='left'){
        ctx.moveTo(0,0);ctx.lineTo(Math.max(0,left(0)),0);
        for(let y=5;y<=H;y+=5)ctx.lineTo(Math.max(0,left(y)),y);
        ctx.lineTo(0,H);
      }else{
        ctx.moveTo(W,0);ctx.lineTo(Math.min(W,right(0)),0);
        for(let y=5;y<=H;y+=5)ctx.lineTo(Math.min(W,right(y)),y);
        ctx.lineTo(W,H);
      }
      ctx.closePath();ctx.clip();
      ctx.fillStyle=stone;ctx.fillRect(0,0,W,H);
      ctx.strokeStyle=ink;ctx.globalAlpha=.25;ctx.lineWidth=1.1;
      if(pattern==='herring'||pattern==='brick'){
        for(let y=145,row=0;y<490;y+=15,row++){
          const off=row%2?12:0;
          for(let x=-20+off;x<220;x+=26){
            ctx.strokeRect(x,y,25,14);
            if(pattern==='herring')line(x+4,y+2,x+20,y+12,ink,1);
          }
        }
      }else if(pattern==='cobble'||pattern==='setts'){
        for(let y=146,row=0;y<490;y+=16,row++){
          for(let x=-10+row%2*10;x<220;x+=23){
            ctx.beginPath();ctx.ellipse(x+10,y+8,11,6,0,0,TAU);ctx.stroke();
          }
        }
      }else if(pattern==='sand'){
        for(let y=156;y<490;y+=26){
          for(let x=0;x<220;x+=38){
            ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+29,y);ctx.stroke();
          }
        }
      }else{
        const dx=pattern==='slate'?41:pattern==='stone'?36:pattern==='slab'?31:27;
        const dy=pattern==='stone'?27:pattern==='slate'?36:30;
        for(let y=147;y<490;y+=dy){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(220,y);ctx.stroke();}
        for(let x=0;x<220;x+=dx){ctx.beginPath();ctx.moveTo(x,145);ctx.lineTo(x,490);ctx.stroke();}
      }
      ctx.restore();
    }
  }
  function drawCityLandmark(theme){
    // Prominent postcard silhouette entirely on the visible UPPER-LEFT verge.
    // The table and volunteer are drawn later and remain in the foreground.
    const id=theme[3],c=theme[4],ink=theme[7],sky=theme[5];
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    if(id==='tokyo'){
      // Red/white lattice of Tokyo Tower plus a little tiled roof.
      cityPoly([[79,240],[104,177],[109,155],[115,155],[120,177],[145,240],[132,240],[112,188],[91,240]],'#e86464',ink,2.4);
      for(let y of [182,198,216,235])line(85+(y-180)*.18,y,139-(y-180)*.18,y,'#fff2e4',3);
      line(100,193,124,220,'#fff2e4',2);line(125,194,103,223,'#fff2e4',2);
      cityRect(99,183,26,7,'#fdf4e4',ink);cityRect(109,139,5,20,'#d95568');
      cityPoly([[12,233],[19,220],[53,220],[62,233]],'#715d74',ink);
      cityRect(15,232,45,11,'#bd8587',ink);
    }else if(id==='seoul'){
      cityPoly([[3,238],[38,209],[66,217],[92,200],[136,221],[154,238]],'#a1b6a9',ink);
      cityRect(99,160,10,75,'#e8e5da',ink);
      cityEllipse(104,174,16,8,'#9b8bb6',ink);cityRect(93,177,22,8,'#ede0ec',ink);
      cityRect(102,143,4,18,'#765f8c');cityEllipse(104,139,4,4,c,ink);
      cityRect(22,205,17,29,'#bed2da',ink);cityRect(43,197,15,37,'#acc8d9',ink);
    }else if(id==='westminster'){
      // Elizabeth Tower clock face and the repeated Palace of Westminster bays.
      cityRect(9,214,138,26,'#bb9b85',ink,2);
      for(let x=15;x<145;x+=16){cityPoly([[x,215],[x+7,204],[x+14,215]],'#b9a9a3',ink,1.2);cityRect(x+4,222,7,13,'#6c7688');}
      cityRect(91,164,26,75,'#d4b9a1',ink,2.5);
      cityPoly([[88,164],[104,146],[120,164]],'#7b7288',ink,2);
      cityRect(103,133,3,18,ink);cityEllipse(104,188,9,9,'#fff0cf',ink);
      line(104,188,104,182,ink,1.8);line(104,188,109,190,ink,1.8);
      for(let x of [92,101,110])cityRect(x,216,3,16,'#8c7774');
    }else if(id==='gate'){
      cityRect(19,194,124,10,'#aab9ab',ink,2);cityRect(24,183,113,10,'#c2cfc4',ink);
      cityPoly([[17,184],[81,171],[144,184]],'#9cb2a5',ink,2);
      for(let x=27;x<137;x+=22){cityRect(x,204,13,36,'#bdcabe',ink,1.8);cityRect(x+3,208,7,29,'#e3e7db');}
      cityRect(15,237,132,7,'#7e9b93',ink);
      // Quadriga on top: small but recognizably above the columned gate.
      cityEllipse(85,167,16,5,ink);circle(71,162,4,ink);circle(94,162,4,ink);
    }else if(id==='canal'){
      const hs=[43,56,49,61];
      for(let i=0;i<4;i++){
        const x=11+i*32,w=29,h=hs[i],top=237-h;
        cityRect(x,top,w,h,['#c38276','#e5ad8a','#9c9abb','#c77984'][i],ink,2);
        cityPoly([[x,top],[x+7,top-11],[x+15,top-14],[x+22,top-11],[x+w,top]],['#ba736e','#d79778','#8f8aad','#b96d7c'][i],ink,2);
        for(let j=0;j<2;j++)cityRect(x+7,top+13+j*16,12,9,'#ffe6c0',ink,1);
      }
      cityArc(77,247,62,Math.PI,TAU,ink,5);
      line(14,244,143,244,'#699fa8',5);
    }else if(id==='eiffel'){
      // Open lattice and crossbars read much better at 390 logical pixels.
      cityPoly([[88,150],[79,187],[43,240],[59,240],[90,194],[121,240],[137,240],[101,187],[94,150]],'#b296a8',ink,2.5);
      for(let y of [175,197,216,230])line(60+(y-175)*.30,y,120-(y-175)*.30,y,'#f6e4d1',2.6);
      line(66,220,108,182,ink,1.4);line(115,220,74,182,ink,1.4);
      cityRect(84,162,16,7,'#927596',ink);cityRect(90,137,4,14,ink);
      cityPoly([[7,227],[13,211],[42,211],[47,227]],'#d79bae',ink);
      cityRect(6,227,42,9,'#d8b69f',ink);
    }else if(id==='townhouses'){
      const cols=['#b96f60','#d69a74','#a86f72','#cd896b'];
      for(let i=0;i<4;i++){
        const x=9+i*34,y=179+i%2*6;
        cityRect(x,y,31,61,cols[i],ink,1.7);
        cityPoly([[x-2,y],[x+15,y-17],[x+33,y]],'#835b5b',ink,2);
        cityRect(x+9,y+13,12,13,'#ffe2c6',ink,1.4);
        cityRect(x+9,y+36,12,14,'#ffe2c6',ink,1.4);
        cityRect(x+22,y-19,5,10,'#795151');
      }
    }else if(id==='chicago'){
      const hs=[42,58,76,52,88,64];
      for(let i=0;i<hs.length;i++){
        const x=9+i*23,y=239-hs[i];
        cityRect(x,y,21,hs[i],i%2?'#9db6b8':'#7195a5',ink,1.6);
        for(let yy=y+8;yy<235;yy+=12){line(x+5,yy,x+17,yy,'#daede4',1.6);}
      }
      cityRect(72,139,15,100,'#6d8597',ink,2);cityRect(76,122,2,18,ink);cityRect(82,125,2,15,ink);
      line(7,241,147,241,'#557b8a',5);
    }else if(id==='manhattan'){
      const hs=[41,59,78,47,69,45];
      for(let i=0;i<6;i++){
        const x=7+i*23,y=240-hs[i];
        cityRect(x,y,21,hs[i],i%2?'#a2a6b5':'#788ba2',ink,1.5);
        for(let yy=y+9;yy<234;yy+=13)for(let xx=x+5;xx<x+21;xx+=8)cityRect(xx,yy,3,5,'#ffe4ac');
      }
      cityRect(76,154,20,86,'#96a5b8',ink,2);
      cityPoly([[73,155],[86,143],[99,155]],'#8496aa',ink);
      cityRect(84,123,4,22,ink);cityRect(86,114,1.6,10,ink);
    }else if(id==='opera'){
      cityPoly([[6,242],[6,229],[137,229],[151,243]],'#8bbfc5',ink,2);
      cityPoly([[20,227],[23,220],[42,177],[58,222],[59,227]],'#fff7e9',ink,2.5);
      cityPoly([[44,228],[62,189],[80,227]],'#fff5e7',ink,2.5);
      cityPoly([[76,228],[100,185],[117,227]],'#fcf0e6',ink,2.5);
      ctx.beginPath();ctx.ellipse(88,236,59,29,0,Math.PI,TAU);ctx.strokeStyle='#5f929f';ctx.lineWidth=5;ctx.stroke();
      for(let x=47;x<139;x+=20)line(x,230,x,242,'#5f929f',2);
      line(6,242,150,242,'#6caaba',3);
    }
    ctx.restore();
  }
  function drawCityPlants(theme,time){
    // A large middle-distance plant and recognisable textures on the near verge.
    const plant=theme[1],ink=theme[7],accent=theme[4];
    const sway=Math.sin(time*1.1)*1.4;
    ctx.save();ctx.lineCap='round';
    if(plant==='cherry'||plant==='ginkgo'||plant==='linden'||plant==='maple'||plant==='tree'||plant==='eucalyptus'){
      const trunk=plant==='eucalyptus'?'#d4c6b2':'#927967';
      line(36,355,40+sway,298,trunk,7);
      line(40,309,62+sway,283,trunk,4);
      line(40,318,20+sway,288,trunk,3);
      for(let i=0;i<9;i++){
        const x=40+Math.cos(i*TAU/9)*30+sway,y=281+Math.sin(i*TAU/9)*22;
        if(plant==='ginkgo'){
          cityPoly([[x,y+7],[x-10,y-7],[x,y-13],[x+10,y-7]],i%2?'#f3d978':'#dbb64d',ink,1.2);
        }else if(plant==='eucalyptus'){
          cityEllipse(x,y,14,5,i%2?'#7fbbb1':'#b2d5b9',ink,-.75);
        }else if(plant==='maple'){
          cityPoly([[x,y-13],[x-5,y-5],[x-13,y-6],[x-7,y+3],[x-9,y+12],[x,y+7],[x+9,y+12],[x+7,y+3],[x+13,y-6],[x+5,y-5]],i%2?'#efaf77':'#c77b59',ink,1);
        }else{
          circle(x,y,plant==='cherry'?13:15,plant==='cherry'?(i%2?'#f9c3d8':'#f0a7c1'):(plant==='linden'?'#a9d0a0':'#9cbe99'),ink,1);
        }
      }
      if(plant==='cherry'){
        for(let i=0;i<12;i++){const x=9+(i*19)%92,y=267+(i*23)%57;circle(x,y,2.8,i%2?'#fff3e9':'#e883b1');}
      }
    }else if(plant==='hedge'||plant==='shrubs'){
      for(let i=0;i<3;i++){
        const x=13+i*24,y=349-i*10;
        roundedRect(x-12,y-15,25,24,4,plant==='hedge'?'#87a985':'#72ac9a',ink,2);
        circle(x+4,y-18,8,plant==='hedge'?'#b4cf94':'#9bcea7',ink,1);
      }
      if(plant==='hedge')for(let i=0;i<8;i++)circle(8+i*9,359-i%3*4,2.9,i%2?'#f1d37a':'#f9aeb9');
    }else if(plant==='flowers'||plant==='tulip'){
      roundedRect(1,363,82,14,4,plant==='tulip'?'#ab806e':'#8c7695',ink,2);
      for(let i=0;i<8;i++){
        const x=6+i*10,y=358-(i%3)*6;
        line(x,y+5,x+1,y-14,'#528f74',2.4);
        cityPoly([[x-6,y-12],[x-4,y-20],[x,y-16],[x+5,y-21],[x+7,y-12],[x,y-6]],i%3===0?'#e9b359':i%2?'#f4a5ba':'#d7b1ef',ink,1);
      }
    }else if(plant==='grass'){
      for(let i=0;i<10;i++)line(7+i*8,373,7+i*8+(i%2?7:-5),347-(i%3)*7,i%2?'#7db6ad':'#acd4a4',2.6);
    }
    ctx.restore();
  }
  function drawCityFurniture(theme){
    const kind=theme[2],ink=theme[7],a=theme[4];
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    if(kind==='japanese'){
      // Sloped-roof stone lantern and vermilion festival ribbon.
      cityRect(12,327,19,37,'#e6cbac',ink,2);
      cityPoly([[7,329],[22,316],[36,329]],'#d96e73',ink,2);
      cityRect(16,332,12,16,'#fff0bd',ink,2);
      cityRect(19,363,7,14,'#b49492',ink);line(48,339,75,333,'#d87896',3);
      for(let i=0;i<4;i++)circle(51+i*7,332-i*.7,4,'#ffc0d1');
    }else if(kind==='korean'){
      // Tall modern sign + golden ginkgo planter, markedly unlike Tokyo.
      cityRect(13,322,29,46,'#4a567d',ink,2);
      cityRect(17,327,21,15,'#f8d77b',ink);cityRect(19,347,17,17,'#aaacd8',ink);
      line(22,333,33,333,'#665079',2);line(24,354,33,354,'#f5eef8',2);
      roundedRect(50,360,33,16,4,'#758a88',ink,2);
    }else if(kind==='postbox'){
      // London: a red pillar box and cast-iron rail, not generic foliage.
      roundedRect(9,325,25,50,6,'#db4e51',ink,2.6);
      cityEllipse(21,325,13,7,'#e7615f',ink);
      cityRect(13,337,18,4,'#fff4de',ink);
      cityRect(16,352,12,8,'#b83d46');circle(21,365,2,'#edd4a2');
      for(let i=0;i<4;i++){const x=43+i*10;line(x,349,x,376,'#373d4b',3);}
      line(41,352,82,352,'#343b46',3);
    }else if(kind==='bear'){
      // Berlin bear sculpture on geometric plinth, with bright linden planting.
      cityRect(8,366,48,10,'#abbcb6',ink,2);
      cityEllipse(33,344,15,20,'#866d67',ink);
      circle(28,322,6,'#866d67',ink,1);circle(40,322,6,'#866d67',ink,1);
      circle(34,327,12,'#967d72',ink,2);circle(30,326,2,'#332f35');circle(38,326,2,'#332f35');
      for(let i=0;i<4;i++)cityEllipse(63+i*5,363-i%2*5,5,8,'#95c5a0',ink);
    }else if(kind==='bike'){
      // Amsterdam: full bicycle silhouette + canal railing / tulip boxes.
      for(let x of [17,62])circle(x,352,14,'#f8eee4',ink,2.4);
      line(17,352,37,326,'#d77b66',3.5);line(37,326,62,352,'#d77b66',3.5);
      line(62,352,17,352,'#d77b66',3);line(37,326,44,352,'#d77b66',3);
      line(32,322,42,322,ink,2);line(57,323,67,323,ink,2.2);
      line(57,323,62,352,ink,2);
    }else if(kind==='cafe'){
      // Paris: double globe streetlamp and café parasol/counter.
      line(19,378,19,315,ink,4);cityArc(19,318,13,Math.PI,TAU,ink,3);
      circle(7,316,7,'#fff0c6',ink,1.8);circle(31,316,7,'#fff0c6',ink,1.8);
      cityPoly([[43,348],[65,329],[86,348]],'#dca3c7',ink,2);
      line(65,348,65,371,ink,2);line(50,358,78,358,ink,2.5);
      line(53,358,49,375,ink,2);line(75,358,79,375,ink,2);
    }else if(kind==='marathon'){
      // Boston: blue/gold race marker and an old-fashioned streetlamp.
      line(13,317,13,377,ink,3);cityEllipse(13,317,7,9,'#fff1c7',ink);
      roundedRect(24,330,54,31,6,'#377eae',ink,2.5);
      label('26.2',51,343,18,'#ffe170');label('BOSTON',51,353,7,'#ffffff');
      line(24,363,78,363,'#f6ce64',4);
    }else if(kind==='elevated'){
      // Chicago: underside of the "L" viaduct, truss and riveted support.
      cityRect(7,311,86,10,'#637a8b',ink,2);
      for(let x=12;x<94;x+=16){line(x,310,x+12,321,'#a2d3c3',2);circle(x,316,1.8,'#e8d9a9');}
      cityRect(26,321,12,55,'#647d88',ink,2);
      for(let y=334;y<375;y+=13)line(27,y,37,y+6,'#c1d8cb',1.8);
      roundedRect(48,359,31,15,4,'#6bb49d',ink,2);
    }else if(kind==='subway'){
      // NYC: unmistakable subway roundel beside a red hydrant.
      line(19,333,19,373,ink,4);circle(19,321,14,'#397aa2',ink,2.4);
      label('M',19,321,16,'#fff3df');
      roundedRect(44,347,21,27,5,'#d55854',ink,2);
      roundedRect(50,339,9,10,3,'#e77663',ink,1.5);
      line(42,361,68,361,ink,4);circle(44,361,5,'#d55854',ink);circle(66,361,5,'#d55854',ink);
    }else if(kind==='harbour'){
      // Sydney: bright harbour rail and eucalyptus beside coastal grasses.
      for(let i=0;i<4;i++){const x=8+i*22;line(x,342,x,377,'#fbfbf0',5);line(x,342,x,377,ink,1);}
      line(5,347,83,347,'#f8faf4',6);line(5,348,83,348,ink,1.3);
      for(let i=0;i<6;i++)cityEllipse(9+i*12,373-i%3*4,9,3,i%2?'#b4d8bd':'#7dbbb6',null,-.5);
    }
    ctx.restore();
  }
  function drawCityDetails(time){
    const index=game?.config?.cityIndex||0;
    const city=CITIES[index],theme=SCENE_THEMES[city.id]||SCENE_THEMES.tokyo;
    const person=volunteerScene(index);
    drawCityPavement(theme);

    // Reserve negative space around head, torso, arms and held supply.
    // All painted feature shapes are excluded, not the pavement material.
    ctx.save();ctx.beginPath();ctx.rect(0,139,W,H-139);
    ctx.rect(person.x-34,person.y-60,98,119);
    ctx.clip('evenodd');

    // A single compact skyline at the far LEFT. It stays above the plant
    // and behind the volunteer; the previous 150px-wide skyline hid the head.
    ctx.save();ctx.translate(-21,54);ctx.scale(.62,.75);
    drawCityLandmark(theme);ctx.restore();

    // Split planting and furniture into separate depth bands, not overlapping
    // full-size illustrations. Negative space matters more than object count.
    ctx.save();ctx.beginPath();ctx.moveTo(0,237);
    for(let y=242;y<=480;y+=5){
      ctx.lineTo(Math.max(0,roadCenter(y)-roadHalfWidth(y)-7),y);
    }
    ctx.lineTo(0,480);ctx.closePath();ctx.clip();

    ctx.save();ctx.translate(-9,67);ctx.scale(.68,.7);
    drawCityPlants(theme,time);ctx.restore();

    ctx.save();ctx.translate(17,119);ctx.scale(.64,.68);
    drawCityFurniture(theme);ctx.restore();
    ctx.restore();
    ctx.restore();
  }

  const W=390,H=700,TAU=Math.PI*2;
  const $=id=>document.getElementById(id);
  const SKIN=['#f7d6ae','#e8b990','#d59a70','#bd7957','#986344','#6d4736','#f0c49c','#a66d4f'];
  const HAIR=['#302636','#533a2c','#221f2b','#85603b','#cc784c','#423c4b','#805045'];
  const SHIRTS=['#f0a942','#71c7d7','#e47688','#a2c792','#a9a0db','#ef8c64','#7baad8','#e5bf65','#c78eb2'];
  const SHORTS=['#39495d','#5a5687','#3f7884','#886d62','#687a61','#7a4d59'];
  const EMOJI={water:'💧',banana:'🍌',apple:'🍎',orange:'🍊',bar:'🍫',juice:'🧃'};
  const CATCH_SPEED_MULTIPLIERS=[1,3,5,8,10];
  const FEVER_SPEED_MULTIPLIERS=[2,4,6,9,11];
  const INFERNO_SPEED_MULTIPLIERS=[3,6,8,10,12];
  const BIG_REWARD_JUMP=20, HEAVY_REWARD_IMPACT=30;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const easeOut=t=>1-Math.pow(1-t,3);
  const rr=(r,a,b)=>a+r()*(b-a);
  const randSeed=()=>((Date.now() ^ (Math.random()*0xFFFFFFFF))>>>0);
  // Release availability is independent of saved tour progress and debug mode.
  const releasedCities = window.SnackBuild.releasedCities;
  const illustratedCity = index => index === 0 || index === 1 || index === 2 || index === 3 || index === 4;
  // Only this player's explicit preference controls light intensity.
  function festivalMotion(){return dimLights?'gentle':'full';}
  function calm(){return dimLights;}
  function roundedRect(x,y,w,h,r,fill,stroke,sw=1){
    const rad=Math.min(r,Math.abs(w)/2,Math.abs(h)/2);ctx.beginPath();ctx.roundRect(x,y,w,h,rad);
    if(fill){ctx.fillStyle=fill;ctx.fill();} if(stroke){ctx.lineWidth=sw;ctx.strokeStyle=stroke;ctx.stroke();}
  }
  function circle(x,y,r,fill,stroke,sw=1){ctx.beginPath();ctx.arc(x,y,r,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}}
  function line(x1,y1,x2,y2,col,sw=2){ctx.strokeStyle=col;ctx.lineWidth=sw;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
  function label(txt,x,y,size,col='#24374a',align='center',font='1000'){
    ctx.fillStyle=col;ctx.font=`${font} ${size}px system-ui,-apple-system,sans-serif`;
    ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(txt),x,y);
  }
  // Avoid synchronising the active game canvas for label measurements.
  function labelWidth(value,size,weight=1000){
    const key=weight+':'+size+':'+value;
    if(!labelWidths.has(key)){
      textRuler.font=weight+' '+size+'px system-ui,-apple-system,sans-serif';
      if(labelWidths.size>=256)labelWidths.clear();
      labelWidths.set(key,textRuler.measureText(value).width);
    }
    return labelWidths.get(key);
  }
  // Canvas glyph fitting for CJK, accents and longer future translations.
  function fitLabel(txt,x,y,maxSize,maxWidth,col='#24374a',minSize=10){
    const value=String(txt);
    let size=maxSize;
    ctx.save();
    while(size>minSize&&labelWidth(value,size)>maxWidth)size--;
    const measured=labelWidth(value,size);
    const scale=measured>maxWidth?maxWidth/measured:1;
    ctx.translate(x,y);ctx.scale(scale,1);
    label(value,0,0,size,col);
    ctx.restore();
  }

  class Sfx {
    constructor(){this.context=null;this.enabled=prefs.sound;this.nextBeat=0;this.beatNumber=0;}
    get audio(){
      if(!this.enabled) return null;
      if(!this.context){try{this.context=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return null;}}
      if(this.context.state==='suspended') this.context.resume().catch(()=>{});
      return this.context;
    }
    tone(freq,duration=.11,volume=.04,wave='sine',offset=0,attack=.008){
      const ac=this.audio;if(!ac)return;
      const t=ac.currentTime+offset,osc=ac.createOscillator(),gain=ac.createGain();
      osc.type=wave;osc.frequency.setValueAtTime(freq,t);gain.gain.setValueAtTime(0.0001,t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,volume),t+attack);
      gain.gain.exponentialRampToValueAtTime(0.0001,t+duration);
      osc.connect(gain);gain.connect(ac.destination);osc.start(t);osc.stop(t+duration+.02);
    }
    countdown(n){this.tone(n===1?780:620,.16,.07,'triangle');this.tone(n===1?390:310,.14,.035,'sine');}
    go(){[659,830,988].forEach((f,i)=>this.tone(f,.19,.065,'triangle',i*.07));}
    throw(){this.tone(260,.16,.025,'sawtooth');this.tone(530,.09,.014,'triangle',.08);}
    correct(){[554,698,880].forEach((f,i)=>this.tone(f,.17,.052,'sine',i*.09));}
    wrong(){this.tone(235,.17,.065,'square');this.tone(171,.26,.06,'triangle',.14);}
    combo(streak){this.correct();if(streak>1){[1047,1319,1568].slice(0,Math.min(3,streak-1)).forEach((f,i)=>this.tone(f,.16,.055,'triangle',.19+i*.075));}}
    repeatCatch(){
      this.tone(1047,.12,.055,'triangle',.16);
      this.tone(1568,.14,.055,'triangle',.26);
    }
    grab(){this.tone(460,.08,.027,'triangle');this.tone(670,.09,.027,'triangle',.07);}
    swapConfirm(){this.tone(660,.065,.028,'triangle');this.tone(988,.09,.025,'sine',.05);}
    victory(){[523,659,784,1047,784,1047,1319].forEach((f,i)=>this.tone(f,.18,.065,'triangle',i*.16));}
    fail(){[460,390,310].forEach((f,i)=>this.tone(f,.22,.045,'triangle',i*.18));}
    feverStart(){[587,740,880].forEach((f,i)=>this.tone(f,.12,.045,'triangle',i*.07));}
    infernoStart(){[330,660,990].forEach((f,i)=>this.tone(f,.19,.05,i===0?'sine':'triangle',i*.095));}
    feverHit(streak){this.tone(920+(streak%8)*45,.12,.065,'triangle');this.tone(1420,.1,.045,'sine',.09);this.tone(520,.1,.025,'square',.14);}
    cardHit(streak,team=null){
      const base=team===null?440:team?659:523;
      // A short pick-up and a low thump on contact, plus the escalating chord.
      this.tone(330,.06,.025,'triangle');
      this.tone(streak>=10?78:108,.16,.095,'sine',.155,.003);
      this.tone(base*(1+.07*(streak%5)),.16,.054,'triangle',.16);
      if(streak===5)this.feverStart();
      else if(streak===10)this.infernoStart();
      else if(streak>=5)this.tone(streak>=10?1568:1175,.12,.04,'sine',.22);
    }
    megaHit(points){
      this.tone(160,.16,.085,'sawtooth');this.tone(86,.28,.083,'triangle',.035);
      [830,1108,1480].forEach((f,i)=>this.tone(f,.18,.057,'triangle',i*.045));
    }
    feverEnd(){[660,440].forEach((f,i)=>this.tone(f,.12,.028,'triangle',i*.10));}
    // Quiet, original little two-bar backing groove (not a pre-existing tune).
    music(sceneTime){
      if(!this.enabled||!this.context)return;
      if(sceneTime<this.nextBeat)return;
      this.nextBeat=sceneTime+.39;
      const step=this.beatNumber++%8;
      if(step===0||step===4){this.tone(120,.09,.014,'sine');this.tone(62,.12,.016,'triangle');}
      else if(step===2||step===6) this.tone(210,.055,.012,'square');
      if(step%2===1)this.tone(1050,.025,.005,'triangle');
      if(step===0||step===3||step===5)this.tone([392,440,523][[0,3,5].indexOf(step)],.12,.012,'sine');
    }
  }
  function createLook(rng){return {
    skin:pick(rng,SKIN),hair:pick(rng,HAIR),shirt:pick(rng,SHIRTS),shorts:pick(rng,SHORTS),
    hairStyle:randInt(rng,0,5),genderPresentation:randInt(rng,0,2),height:rr(rng,.91,1.08),
    width:rr(rng,.9,1.13),headband:rng()<.27,glasses:rng()<.16,
    shoes:pick(rng,['#f4e5a7','#a5dbe1','#eb959c','#f8f1dd','#98a6c9']),
    brows:rr(rng,0,TAU)
  };}
  // A three-lane road with exaggerated, camera-fixed perspective.
  // Its narrow top-right entrance widens beyond the lower/right edges of
  // the canvas. The bottom-right corner is road, never a roadside verge.
  function roadCenter(y){
    const p=clamp(y/H,0,1);
    return 335-205*p+6*Math.sin(p*Math.PI*1.27);
  }
  function roadHalfWidth(y){
    const p=clamp(y/H,0,1);
    return 49+246*Math.pow(p,1.28);
  }
  function runnerJumpOffset(r){
    const time=Math.max(0,r.joyJumpTimer||0),duration=.84;
    if(!time)return 0;
    const p=clamp(1-time/duration,0,1);
    return -Math.pow(Math.sin(Math.PI*p),2)*(r.joyJumpHeight||30);
  }
  // The only remaining jump is the small celebration after a high score.
  function runnerVisualOffset(r){return runnerJumpOffset(r);}

  function runnerScale(r,y=r.y,includeCheer=true){
    const depth=clamp(y/H,0,1);
    // Entrance is 1/3 smaller than v2; close runners retain their old size.
    if(r.london && y<0)return tokyo.london.bodyScale(y);
    const depthSize=(.66+.48*depth)*(2/3+depth/3);
    // Repeated catches give an additional visible burst of growth. Cap it
    // to keep four-digit bibs readable when many runners are on screen.
    const catchBoost=1+Math.min(.48,(r.sizeBoost??r.successes)*.12);
    const feverBounce=includeCheer&&r.feverCheerTimer>0?.11*Math.sin((1-r.feverCheerTimer/1.45)*Math.PI):0;
    if(r.projection){
      const growth=1+Math.min(.25,(r.sizeBoost??r.successes)*.075);
      return r.look.height*r.projection.bodyScale(y)*(growth+feverBounce);
    }
    return r.look.height*depthSize*(catchBoost+feverBounce);
  }
  // Fixed perspective lanes; changing lanes is visual, not a passing gate.
  const LANES=[-.67,0,.67];
  const LANE_CHANGE_RATE=5.0; // faster, still-animated early side-steps
  const TRAFFIC_REPLAN_INTERVAL=.10;
  const EXIT_LANE_LOCK_Y=H-165; // avoid needless late sideways motion

  function runnerYAt(r,y,includeCheer=true){
    if (r.projection) return r.projection.groundY(y)-42*runnerScale(r,y,includeCheer);
    return r.london ? tokyo.london.projectY(y) : y;
  }
  function runnerXAt(r,y,lane){
    if (r.projection) return r.projection.runnerX(r.projection.groundY(y),lane);
    return r.london ? tokyo.london.runnerX(y,lane)
      : roadCenter(y)+lane*roadHalfWidth(y)*.89;
  }
  // Share the race projection, decoded artwork, volunteer and throw animation
  // with the bonus round. The marathon canvas is idle while the menu is up.
  function drawBossFrame(dest,scene,distance,paint){
    if(!tokyo.ready())return;
    sizeBuffer();
    const city=scene.config.cityIndex;
    const runner={london:city===2,projection:city===3?tokyo.berlin:city===4?tokyo.amsterdam:null,
      look:{height:1},successes:0};
    const end=[598,598,568,528,529][city];
    const z=mix([182,182,62,-26,-26][city],end,distance);
    const x=runnerXAt(runner,z,0),depth=runnerScale(runner,z,false);
    const y=runnerYAt(runner,z,false)+42*depth;
    ctx.save();
    ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
    tokyo.street(scene);
    const lineY=runnerYAt(runner,end,false)+42*runnerScale(runner,end,false);
    ctx.save();
    ctx.translate(runnerXAt(runner,end,0),lineY);
    ctx.globalAlpha=.76;
    for(let row=0;row<2;row++)for(let col=-8;col<8;col++){
      ctx.fillStyle=(row+col)%2?'#24213c':'#fffde7';
      ctx.fillRect(col*20-row*2,row*7,20,7);
    }
    ctx.restore();
    const still=calm();
    SnackBossEvents.street(ctx,city,scene.motionTime,scene.crowd,scene.combo,false,scene.knockout,tokyo.parade);
    tokyo.staff(scene);
    const contact=paint(ctx,x,y,depth);
    if(scene.throwing)drawThrownSupply(scene.throwing,[],scene,contact);
    tokyo.tray(scene.supplies.queue);
    if(!still)SnackHeat.edges(ctx,W,H,scene.sceneTime*1000,scene.combo);
    ctx.restore();
    dest.drawImage(canvas,0,0,W,H);
  }
  function runnerFootprint(r,y=r.y,lane=r.lane){
    // Purely diagnostic outline; never blocks movement.
    const s=runnerScale(r,y,false);
    // Bounding boxes include hair, shoes, broad cartoon arms, lateral sway,
    // and extra clearance so bibs remain individually readable/tappable.
    const x=runnerXAt(r,y,lane);
    y=runnerYAt(r,y,false);
    // Off-screen arms and legs must not form invisible traffic barriers.
    // Only the silhouette still visible within the canvas blocks a lane.
    const left=Math.max(0,x-32*s-3),right=Math.min(W,x+32*s+3);
    const top=Math.max(0,y-72*s),bottom=Math.min(H,y+55*s);
    if(left>=right || top>=bottom)return null;
    return {left,right,top,bottom};
  }
  function runnerClearance(a,ay,alane,b,by,blane){
    const A=runnerFootprint(a,ay,alane),B=runnerFootprint(b,by,blane);
    if(!A||!B)return Infinity;
    // Positive when separated. The larger signed gap is the first axis
    // on which the two axis-aligned silhouettes stop overlapping.
    return Math.max(Math.max(B.left-A.right,A.left-B.right),
      Math.max(B.top-A.bottom,A.top-B.bottom));
  }
  function runnerFootprintsClash(a,ay,alane,b,by,blane,padding=5){
    return runnerClearance(a,ay,alane,b,by,blane)<padding;
  }
  function runnerGap(a,b){
    return 73*runnerScale(a)+58*runnerScale(b)+12;
  }
  const approach=(from,to,step)=>from<to?Math.min(to,from+step):Math.max(to,from-step);

  // V20: Movement and overtaking are independent of traffic collisions.
  // Each runner retains their own mode-specific speed and catch boosts.
  // Lane changes are visual steering only: a runner may overtake in the same
  // lane if all three lanes are occupied. No vault, braking, or yielding.
  class TrafficDirector {
    constructor(game){
      this.game=game;this.elapsed=0;this.replans=0;this.laneChanges=0;
      this.yields=0;this.cooperativeYields=0;
    }
    racePace(r){
      const multipliers=this.game.inferno?INFERNO_SPEED_MULTIPLIERS:this.game.fever?FEVER_SPEED_MULTIPLIERS:CATCH_SPEED_MULTIPLIERS;
      const boosted=r.baseSpeed*multipliers[Math.min(r.successes,4)];
      // Limit only the boost, before applying the city's perspective.
      return this.game.draft?.limitBoost?.(r,boosted)??boosted;
    }
    speed(r){
      const pace=this.racePace(r);
      const speed=this.game.entryScene?pace*this.game.entryScene.depthRate(r.y,r.lane):pace;
      const draft=this.game.draft;
      return draft?.pace&&!draft.limitBoost?Math.min(speed,draft.pace(r)):speed;
    }
    laneOffset(r,index){return LANES[index]+r.laneJitter;}
    // Choose the least crowded future path while avoiding rapid lane changes.
    // Traffic never blocks a runner. Only an active draft can set team pace.
    laneCost(r,index){
      const ownSpeed=this.speed(r),targetLane=this.laneOffset(r,index);
      let cost=Math.abs(targetLane-r.lane)*.45;
      for(const other of this.game.runners){
        if(other===r)continue;
        const otherSpeed=this.speed(other);
        const otherLane=this.laneOffset(other,other.targetLaneIndex);
        for(const t of [.25,.55,.9]){
          const myY=r.y+ownSpeed*t;
          const otherY=other.y+otherSpeed*t;
          if(myY>H+70||otherY>H+70)continue;
          const xGap=Math.abs(runnerXAt(r,myY,targetLane)-runnerXAt(other,otherY,otherLane));
          const yGap=Math.abs(runnerYAt(r,myY)-runnerYAt(other,otherY));
          const scale=Math.max(.5,(runnerScale(r,myY,false)+runnerScale(other,otherY,false))*.5);
          const horizontal=Math.max(0,1-xGap/(69*scale+11));
          const vertical=Math.max(0,1-yGap/(95*scale+18));
          cost+=horizontal*vertical*(t===.55?3.1:1.9);
        }
      }
      // A successfully served runner slightly prefers the outside lane,
      // but it never depends on that lane being empty to move forward.
      if(r.successes>0&&index===2)cost-=.18;
      return cost;
    }
    plan(force=false){
      this.replans++;
      const ordered=[...this.game.runners].sort((a,b)=>this.speed(b)-this.speed(a));
      for(const r of ordered){
        if(r.y>=EXIT_LANE_LOCK_Y)continue;
        if(!force&&(r.laneChangeCooldown||0)>0)continue;
        let best=r.targetLaneIndex;
        let bestCost=this.laneCost(r,best);
        for(let lane=0;lane<3;lane++){
          if(lane===best)continue;
          const cost=this.laneCost(r,lane);
          if(cost<bestCost-.4){best=lane;bestCost=cost;}
        }
        if(best!==r.targetLaneIndex){
          r.targetLaneIndex=best;
          r.laneChangeCooldown=.52;
          this.laneChanges++;
        }
      }
    }
    move(dt){
      this.elapsed+=dt;
      for(const r of this.game.runners){
        r.laneChangeCooldown=Math.max(0,(r.laneChangeCooldown||0)-dt);
      }
      if(this.elapsed>=TRAFFIC_REPLAN_INTERVAL){this.elapsed=0;this.plan();}
      for(const r of this.game.runners){

        const beforeY=r.y,beforeLane=r.lane;
        // The throw animation follows the moving target, rather than pinning
        // that athlete in place. Do not let traffic or throws slow runners.
        const speed=this.racePace(r);
        if(this.game.entryScene){
          // Midpoint integration keeps the bend smooth at higher multipliers.
          const rate=this.game.entryScene.depthRate(r.y,r.lane);
          r.y+=speed*dt*this.game.entryScene.depthRate(r.y+speed*rate*dt*.5,r.lane);
        }else r.y+=speed*dt;
        // Only old recordings used a cap after projection.
        const draft=this.game.draft;
        if(draft?.pace&&!draft.limitBoost)r.y=Math.min(r.y,beforeY+dt*draft.pace(r));
        const to=this.laneOffset(r,r.targetLaneIndex);
        const steering=this.game.entryScene ? .23+1.35*clamp(r.y/550,0,1) : LANE_CHANGE_RATE;
        r.lane=approach(r.lane,to,steering*dt);
        if(Math.abs(r.lane-to)<.003){r.lane=to;r.laneIndex=r.targetLaneIndex;}
        r.speed=(r.y-beforeY)/Math.max(.000001,dt);
        r.lateralVelocity=(r.lane-beforeLane)/Math.max(.000001,dt);
      }
    }
    // Visual overlaps can occur briefly during a same-lane pass. They are
    // intentionally NOT fed back into velocity or character growth.
    overlaps(){
      const out=[];
      for(let i=0;i<this.game.runners.length;i++)for(let j=i+1;j<this.game.runners.length;j++){
        const a=this.game.runners[i],b=this.game.runners[j];
        if(runnerFootprintsClash(a,a.y,a.lane,b,b.y,b.lane,0))out.push([a.id,b.id]);
      }
      return out;
    }
  }

  // Gentle practice opportunities use *existing* runners and two already-valid
  // supplies. Swapping is always free; no score or level rule is modified.
  const PRACTICE_PAIRS = [
    [7,4],[7,5],[7,6],[7,8],[7,9],[7,11],[7,12],
    [11,3],[11,4],[11,5],[11,6],[11,7],[11,8],[11,9],[11,12],
    [12,3],[12,4],[12,5],[12,6],[12,7],[12,8],[12,9],[12,11],
    [13,3],[13,4],[13,5],[13,6],[13,7],[13,8],[13,9],[13,10],[13,11]
  ];
  class LearningOpportunityDirector {
    constructor(game){
      this.game=game;
      this.history=game.replaying?{facts:{},swaps:{}}:profile.practice();
      // Official draws cannot depend on another device's private history.
      // Still collect practice feedback locally for the player.
      this.personalize=!game.rules.official;
      if(!this.history.facts)this.history.facts={};
      if(!this.history.swaps)this.history.swaps={};
      this.offered=null;
      this.offersThisRace=0;
      this.swapsThisRace=0;
      this.successThisRace=0;
    }
    save(){
      if(this.game.replaying || debugMode || !this.game.rules.saveTour)return;
      profile.savePractice(this.history);
    }
    // Swaps are observations, not penalties or evidence of failure.
    recordSwap(number){
      this.swapsThisRace++;
      const n=String(number);
      this.history.swaps[n]=Math.min(1000,(this.history.swaps[n]||0)+1);
      this.save();
    }
    recordHit(s,previous,newBib,correct){
      if(!correct)return;
      this.successThisRace++;
      // Keep a small, readable record of the actual multiplication fact.
      for(const practiceSupply of [7,11,12,13]){
        if(!this.game.config.allowed.includes(practiceSupply))continue;
        let q=null;
        if(s===practiceSupply && previous%practiceSupply===0)q=previous/practiceSupply;
        else if(s>=2 && s<=this.game.config.supplyMax && previous===practiceSupply*s)q=s;
        if(!Number.isInteger(q)||!this.game.config.allowed.includes(q)||q===practiceSupply)continue;
        const key=`${practiceSupply}x${q}`;
        const old=this.history.facts[key]||{successes:0,lastSuccessLevel:-20,lastOfferedLevel:-20};
        old.successes=Math.min(999,(old.successes||0)+1);
        old.lastSuccessLevel=this.game.config.level;
        this.history.facts[key]=old;
      }
      this.save();
      if(this.offered && previous===this.offered.runnerNumber &&
          (s===this.offered.first || s===this.offered.second)){
        // The existing number-change animation already shows the equation;
        // no new screen-blocking teaching overlay is necessary.
        this.offered.matched=true;
      }
    }
    // A simple plan: first supply × second supply = runner's current bib.
    // Reverse the order in a later race to revisit the SAME fact from the
    // other direction, never directly after it was offered.
    suggest(possible, fresh, candidatesAlreadyOnTable){
      const g=this.game;
      if(this.offersThisRace>=1||g.fever||g.inferno||g.config.seconds-g.remaining<3||
          g.remaining<Math.min(13,g.config.seconds*.30))return null;
      if(g.random()>.52)return null;
      const valid=new Set(possible),newSupply=new Set(fresh);
      const entries=[];
      for(const [s,q] of PRACTICE_PAIRS){
        if(!g.config.allowed.includes(s)||!g.config.allowed.includes(q)||s===q)continue;
        const r=s*q;
        if(!legalBib(r,g.config))continue;
        if(!valid.has(s)||!valid.has(q))continue;
        const runner=g.runners.find(a=>a.number===r&&a.y>=0&&a.y<390&&a.successes<=1&&g.onScreen(a));
        if(!runner)continue;
        const id=`${s}x${q}`;
        const fact=(this.personalize && this.history.facts[id])||{successes:0,lastOfferedLevel:-20};
        // A fact practiced in race N can reappear from the other direction
        // in race N+2 or later; no persistent drilling in the same race.
        const review=(fact.successes||0)>0 && g.config.level-(fact.lastOfferedLevel??-20)>=2 &&
          g.config.level-(fact.lastSuccessLevel??-20)>=2;
        const first=review ? q:s,second=review ? s:q;
        if(!newSupply.has(first))continue;
        if(!newSupply.has(second) && !candidatesAlreadyOnTable.includes(second))continue;
        const pair=window.GameMath.pairDifficultyScore(first,r);
        if(g.config.difficulty<=7 && pair.level>3)continue;
        // Prioritize natural, easy entries. A remembered fact sometimes
        // returns later in reverse order to encourage retrieval.
        let weight=1.0+(review?1.8:0)+(pair.level<=2?.9:0);
        weight*=Math.max(.2,1-(fact.successes||0)*.07);
        // If the player has swapped this number often, do not send a harder
        // target as punishment; weight easy opportunities a little more.
        if(this.personalize)weight*=1+Math.min(.3,(this.history.swaps[String(first)]||0)*.02);
        entries.push({s,q,first,second,runnerNumber:r,runnerId:runner.id,key:id,weight,review});
      }
      if(!entries.length)return null;
      const sum=entries.reduce((a,b)=>a+b.weight,0);
      let roll=g.random()*sum,selected=entries[entries.length-1];
      for(const e of entries){roll-=e.weight;if(roll<=0){selected=e;break;}}
      return selected;
    }
    markOffered(plan){
      this.offered={...plan,matched:false};
      this.offersThisRace++;
      const fact=this.history.facts[plan.key]||{successes:0,lastSuccessLevel:-20};
      fact.lastOfferedLevel=this.game.config.level;
      this.history.facts[plan.key]=fact;
      this.save();
    }
  }

  class Marathon {
    constructor(config,rules,endless=false,replaying=false,drafting=false){
      if(drafting&&!endless&&!rules.challengeId){
        const api=window.SnackDraft;
        const Draft=drafting===api.legacyVersion?api.Legacy:drafting===api.timedVersion?api.Timed:
          drafting===api.dynamicVersion?api.Dynamic:api.Draft;
        this.draft=new Draft();
      }
      this.replaying=replaying;
      if(rules.official && !endless){
        this.clock=new SnackReplay.Clock();
        if(!replaying)this.recorder=new SnackReplay.Recorder(this.draft?
          {...rules,rulesVersion:window.SnackDraft.version}:rules);
      }
      this.endless=endless?new SnackArcadeRules.EndlessClock():null;
      this.rules=rules;
      this.mission=!replaying && rules.official && TourModes.tracker(config.cityIndex);
      const seed=rules.seed;
      this.config=config;this.rng=seededRandom(seed);this.director=new NumberDirector(config,this.rng);
      // Independent RNG: reaction diversity must not affect bibs or scoring.
      this.reactionRng=seededRandom((seed^0x9e3779b9)>>>0);
      const {numbers,held}=this.director.createLineup();
      this.supplies=this.director.createSupplies(numbers,held);
      this.draft?.opening(this.director,numbers,this.suppliesList(),seed);
      this.runners=[];this.departing=[];this.nextId=1;this.score=0;this.correct=0;this.wrong=0;
      // Debug only seeds the opening streak. Hits and misses follow normal rules.
      this.combo=rules.debug&&!endless?Number($('debugModeSelect').value):0;
      this.fever=this.combo>=5;this.inferno=this.combo>=10;this.maxCombo=this.combo;
      this.mega=new SnackArcadeRules.Mega(this.inferno);
      this.feverImpact=0;this.feverHits=0;this.usedSupplies=[];
      this.hitstopRemaining=0;this.shakeRemaining=0;this.shakePower=0;this.impactClock=0;this.impactFlash=0;
      this.finished=false;
      this.buffered=null;
      this.handVersion=0;
      this.remaining=config.seconds;this.sceneTime=0;this.phase='countdown';this.countdown=1.5;
      this.lastCountdownDigit=4;this.throwing=null;this.swapCue=null;this.effects=[];this.confetti=[];
      this.goFlash=0;this.celebrationTime=0;this.resultsShown=false;this.fanfarePlayed=false;
      this.lastCheck=0;this.cheerFlash=0;this.emergencyRefills=0;
      this.populate(numbers);
      this.draft?.stage?.(this.runners);
      if(!replaying)tokyo.prepare(config.cityIndex);
      if([2,3,4].includes(config.cityIndex)){
        this.entryScene=config.cityIndex===2?tokyo.london:config.cityIndex===4?tokyo.amsterdam:tokyo.berlin;
        this.entryPack=this.entryScene.makePack();
        this.approach=[];
        this.vacancies=[];
      }
      this.traffic=new TrafficDirector(this);
      this.traffic.plan(true);
      this.learning=new LearningOpportunityDirector(this);
      this.assertReady();
      if(replaying)return;
      this.syncHUD();
      $('resultOverlay').classList.add('hidden');$('gameMessage').classList.remove('show');
      $('runnerReactionText').textContent='';
      $('pauseBtn').dataset.paused='false';$('pauseBtn').setAttribute('aria-label',tr('game.pause'));
      audio.nextBeat=0;audio.beatNumber=0;
    }
    random(){return this.rng();}
    rand(min,max){return rr(this.rng,min,max);}
    activeNumbers(){return this.runners.map(r=>r.number);}
    suppliesList(){return [this.supplies.held,...this.supplies.queue];}
    assertReady(){
      const slots=this.runners.length+(this.vacancies?.length||0);
      if(slots<this.config.runners || slots>this.config.runners+(this.entryPack?1:0))
        throw Error('Runner count invariant failed');
      const listed=this.suppliesList();
      if(!listed.every(s=>s&&this.config.allowed.includes(s.number)))
        throw Error('Supply outside range');
      if(new Set(listed.map(s=>s.number)).size!==listed.length)
        throw Error('Duplicated supply numbers');
      if((this.entryPack && this.pendingSupply) || (this.throwing && !this.throwing.hit))return;
      // For every visible/available item, an on-screen, tappable target is
      // mandatory. Recent-use restrictions affect new draws, not held items.
      if(!this.supplies.held || this.visibleMatchCount(this.supplies.held.number)<1)
        throw Error('Held supply has no visible matching runner');
      for(const supply of this.supplies.queue){
        if(this.visibleMatchCount(supply.number)<1)
          throw Error('Table supply has no visible matching runner');
      }
    }
    makeRunner(number,y,lane){
      const speed=this.rand(26,37)*this.config.pace;
      const laneIndex=LANES.reduce((best,_,i)=>Math.abs(LANES[i]-lane)<Math.abs(LANES[best]-lane)?i:best,0);
      const jitter=this.rand(-.026,.026);
      return {id:this.nextId++,projection:this.config.cityIndex===3?tokyo.berlin:this.config.cityIndex===4?tokyo.amsterdam:null,london:this.config.cityIndex===2,number,spawnNumber:number,y,lane:LANES[laneIndex]+jitter,
        laneJitter:jitter,laneIndex,targetLaneIndex:laneIndex,laneChangeCooldown:0,
        lateralVelocity:0,speed,baseSpeed:speed,sizeBoost:0,
        seed:this.rand(0,TAU),sway:this.rand(1.1,3.2),look:createLook(this.rng),
        identity:Reactions.chooseProfile(this.reactionRng),reactionHistory:{},
        mood:'normal',moodTimer:0,successes:0,cheerTimer:0,feverCheerTimer:0,joyJumpTimer:0,joyJumpHeight:0,
        yBounce:this.rand(0,TAU)};
    }
    populate(numbers){
      // No rigid formation: spread runners naturally through three lanes,
      // while verifying real projected silhouette separation at entry.
      const shuffled=numbers.slice();
      for(let i=shuffled.length-1;i>0;i--){
        const j=randInt(this.rng,0,i);
        [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
      }
      shuffled.forEach((number,i)=>{
        const desiredY=72+(i+.35)*(557/shuffled.length)+this.rand(-20,20);
        const r=this.makeRunner(number,desiredY,LANES[randInt(this.rng,0,2)]);
        let found=false;
        for(let attempt=0;attempt<180&&!found;attempt++){
          // Keep one lane physically available for future overtakes. Normal
          // runners fill two staggered lanes; no three-lane wall at spawn.
          const lane=(attempt<120?(i+attempt)%2:(attempt%3));
          const y=attempt<65?
            clamp(desiredY+this.rand(-35,35),43,646):
            this.rand(42,651);
          r.y=y;r.laneIndex=lane;r.targetLaneIndex=lane;
          r.lane=LANES[lane]+r.laneJitter;
          if(this.runners.every(other=>!runnerFootprintsClash(r,r.y,r.lane,other,other.y,other.lane,9)))found=true;
        }
        if(!found && r.projection){
          // A crowded random layout can exhaust the available gaps. Keep
          // every runner and bib, and stagger the outer lanes around a free middle.
          const group=[...this.runners,r];
          group.forEach((athlete,j)=>{
            // Amsterdam's larger silhouettes need three staggered rows.
            const bridge=r.projection===tokyo.amsterdam;
            const lane=bridge?[0,2,1,0,2,0,2,1][j]:2*(j%2);
            athlete.y=bridge?[18,54,205,245,280,535,574,643][j]
              :[16,186,392,640][j>>1]+(j%2)*14;
            athlete.laneIndex=athlete.targetLaneIndex=lane;
            athlete.lane=LANES[lane]+athlete.laneJitter;
          });
          found=group.every((a,j)=>group.slice(0,j).every(b=>
            !runnerFootprintsClash(a,a.y,a.lane,b,b.y,b.lane,9)));
        }
        if(!found)throw new Error('Cannot safely place starting runners');
        this.runners.push(r);
      });
    }
    releaseGate(dt){
      const scene=this.entryScene,pack=this.entryPack,line=this.approach;
      const pace=30*this.config.pace*(this.inferno?3:this.fever?2:1);
      // Forecast the crossing of the bib, not the last visible hair.
      const exits=this.runners.map(r=>({r,eta:Math.max(0,715-r.y)/
        Math.max(1,this.traffic.speed(r))})).sort((a,b)=>a.eta-b.eta);
      // Early exits leave a slot, never a new sprite on the plaza.
      exits.unshift(...this.vacancies.map(r=>({r,eta:0})));
      const extra=Math.max(0,this.runners.length-this.config.runners);
      const slot=extra+line.length;
      let lane;
      if(line.length<2 && (!line.length || line[0].y>-40)){
        const free=[0,1,2].filter(i=>!line.some(r=>r.laneIndex===i));
        const space=i=>Math.min(700,...this.runners.filter(r=>r.targetLaneIndex===i).map(r=>r.y));
        lane=free.sort((a,b)=>space(b)-space(a)).find(i=>{
          if(!scene.travelCost)return exits[slot].eta*pace<205 && (!extra || exits[0].eta*pace<135);
          const cost=scene.travelCost(LANES[i]);
          // One extra active runner is allowed. Forecast the preceding
          // exit too, so a short inside route cannot fill that slot twice.
          return exits[slot].eta*pace<cost+38 && (!slot || exits[slot-1].eta*pace<cost*.65);
        });
      }
      const open=lane!==undefined;
      scene.movePack(pack,dt,pace,open);
      if(open && pack[0].x>=scene.gateX-.01){
        const row=scene.takeLeader(pack);
        line.push({london:scene===tokyo.london,projection:scene===tokyo.london?null:scene,gateRow:row,id:-row,seed:row*.43,look:{height:1},
          baseSpeed:30*this.config.pace,speed:pace,successes:0,sizeBoost:0,sway:0,
          lane:LANES[lane],laneIndex:lane,targetLaneIndex:lane,lateralVelocity:0,y:-scene.approachLength});
      }
      line.forEach((r,i)=>{
        const exit=exits[extra+i];
        const rate=pace*scene.depthRate(r.y,r.lane);
        const target=-r.y/Math.max(.05,exit.eta);
        // Congestion is absorbed before the gate. Never clamp to a stop.
        const blend=r.london?Math.min(1,Math.max(0,-r.y/10)):1;
        const speed=rate+(clamp(target,rate*.82,rate*1.38)-rate)*blend;
        r.y+=speed*dt;
        r.stridePace=pace*speed/rate;
        if(r.y>=-24 && r.number==null){
          r.number=this.nextBib(exit.r,[...this.runners,...line]);
        }
      });
      if(scene===tokyo.london)line.sort((a,b)=>b.y-a.y);
      while(this.runners.length<=this.config.runners && line[0]?.y>=0)this.admitRunner();
    }
    admitRunner(){
      const lead=this.approach.shift();
      this.vacancies.shift();
      const r=this.makeRunner(lead.number,lead.y,lead.lane);
      r.baseSpeed=lead.baseSpeed;
      r.speed=this.traffic.speed(lead);
      r.laneJitter=0;
      r.seed=lead.seed;
      r.look.height=lead.look.height;
      r.lane=lead.lane;
      r.gateRow=lead.gateRow;
      r.entered=true;
      delete lead.stridePace;
      this.runners.push(Object.assign(lead,r));
    }
    nextBib(old,roster){
      const others=roster.filter(r=>r!==old && r.number!=null);
      // Estimate coverage after two throw cycles. A runner already targeted
      // can change both number and speed before the next throw is available.
      const horizon=2*.88;
      const future=[];
      for(const r of others){
        if(r.bibGone)continue;
        const t=this.throwing;
        const hit=t && !t.hit && t.runnerId===r.id && matches(t.supply.number,r.number);
        const projected=hit ? {...r,successes:r.successes+1} : r;
        const end=this.entryPack?715:H+68*runnerScale(r);
        if(r.y>=0 && end-r.y<=horizon*this.traffic.speed(projected))continue;
        future.push(hit?transformRunnerNumber(r.number,t.supply.number):r.number);
      }
      return this.director.replacement(old.spawnNumber??old.number,
        others.map(r=>r.number),this.suppliesList(),future,this.draft?.plan(this,others));
    }
    spawnReplacement(old,forcedNumber=null){
      const n=forcedNumber ?? this.nextBib(old,this.runners);
      if(!legalBib(n,this.config))throw Error(`Illegal newly spawned runner bib ${n}`);
      this.runners=this.runners.filter(r=>r!==old);
      const replacement=this.makeRunner(n,12,LANES[randInt(this.rng,0,2)]);
      // The last-resort solvability repair needs a readable target now.
      // Every entrant starts near the vanishing point. NEVER look for an
      // available position in the middle of the road, even during rescue.
      // Free Overtaking allows brief overlaps; choose the least crowded of
      // three top lanes but always keep the entrance in the first 42px.
      let best=null;
      for(const y of [8,18,30,42])for(let lane=0;lane<3;lane++){
        const xLane=LANES[lane]+replacement.laneJitter;
        replacement.y=y;replacement.lane=xLane;
        if(!this.onScreen(replacement))continue;
        let crowd=0;
        for(const other of this.runners){
          if(!this.onScreen(other))continue;
          if(runnerFootprintsClash(replacement,y,xLane,other,other.y,other.lane,10))crowd+=10;
          crowd+=Math.max(0,65-Math.abs(other.y-y))*.012;
        }
        const score=crowd+y*.025+(lane===2?.04:0);
        if(!best||score<best.score)best={y,lane,score};
      }
      if(!best)best={y:8,lane:1,score:0};
      replacement.y=best.y;replacement.entryFade=.24;
      replacement.laneIndex=best.lane;
      replacement.targetLaneIndex=best.lane;
      replacement.lane=LANES[best.lane]+replacement.laneJitter;
      this.runners.push(replacement);
      this.traffic.plan(true);
    }
    checkEndless(available=true){
      if(!this.endless||this.phase!=='playing')return false;
      const ready=available&&!this.throwing&&!this.pendingSupply&&this.supplies.held&&
        this.runners.some(r=>!r.bibGone&&this.onScreen(r)&&matches(this.supplies.held.number,r.number));
      if(!this.endless.tick(performance.now(),ready))return false;
      this.endRun({timeout:true});
      return true;
    }
    endRun(reason){
      window.SnackGuest?.end('done');
      this.phase='results';this.throwing=null;this.buffered=null;
      audio.fail();
      const panel=$('modePanel');
      panel.addEventListener('close',()=>{
        if(game===this)showMenu();
      },{once:true});
      const city=this.config.cityIndex;
      TourModes.challenge(city,cityText(CITIES[city],'name'),progress.count(prefs.stamps,city),
        debugMode,startEndless,{score:this.score,...reason});
    }
    // A tick is completed before actions at that tick. Pause consumes no
    // ticks. Replay can feed multiple ordered actions between two steps.
    advance(seconds,afterStep){
      if(this.phase==='paused'||this.phase==='results')return;
      if(!this.clock || this.finished)return this.update(Math.min(seconds,.05));
      this.clock.advance(seconds,dt=>{
        this.update(dt);
        if(this.finished)return false;
        if(afterStep)afterStep();
      });
    }
    record(op,n=0){
      this.recorder?.add(this.clock.tick,op,n);
    }
    megaTime(){return this.clock?this.clock.ms:performance.now();}
    update(dt){
      if(this.checkEndless())return;
      if(this.phase==='paused'||this.phase==='results')return;
      if(this.mega.cast){
        this.advanceMega(this.megaTime());
        return;
      }
      if(this.phase==='settling'){
        // Freeze the field and input. Only the committed flight advances.
        this.tickThrow(dt);
        if(!this.throwing || this.throwing.hit)this.finish();
        this.syncHUD();
        return;
      }
      // Hitstop pauses the world for a few frames, but does NOT pause the
      // round's real-time countdown. This is a visual impact cue only.
      this.impactClock+=dt;
      this.shakeRemaining=Math.max(0,this.shakeRemaining-dt);
      this.impactFlash=Math.max(0,this.impactFlash-dt);
      if(this.phase==='playing' && this.hitstopRemaining>0){
        const hold=Math.min(dt,this.hitstopRemaining);
        this.hitstopRemaining-=hold;
        if(!this.endless)this.remaining=Math.max(0,this.remaining-hold);
        dt-=hold;
        if(dt<=0||this.remaining<=0){
          if(this.remaining<=0)this.expire();
          this.syncHUD();return;
        }
      }
      this.sceneTime+=dt;
      // A replacement cue belongs to the hand, not the tray. It never holds
      // input or queues exchanges: the newest swap restarts this short cue.
      if(this.swapCue){
        this.swapCue.age+=dt;
        if(this.swapCue.age>=this.swapCue.duration)this.swapCue=null;
      }
      if(this.phase==='countdown'){
        this.countdown-=dt;
        const digit=Math.max(0,Math.ceil(this.countdown));
        if(digit!==this.lastCountdownDigit){
          if(!this.replaying && digit>0)audio.countdown(digit);
          this.lastCountdownDigit=digit;
        }
        if(this.countdown<1e-9){
          this.phase='playing';this.goFlash=.8;
          if(!this.replaying){
            if(!debugMode&&!guide&&!this.rules.challengeId&&(this.endless||this.rules.official))
              window.SnackGuest?.begin(this.endless?'endless':'tour',this.endless?0:this.config.level,this);
            audio.go();
            if(!illustratedCity(this.config.cityIndex))showMessage(tr('game.ready'),1100);
          }
        }
        this.tickRunners(dt);
      }else if(this.phase==='playing'){
        dt=Math.min(dt,this.remaining);
        if(!this.endless)this.remaining=Math.max(0,this.remaining-dt);
        if(this.remaining<1e-9)this.remaining=0;
        this.tickRunners(dt);
        this.tickThrow(dt);
        if(this.draft?.tick?.(this)&&!this.replaying){
          audio.tone(1650,.105,.045,'sine');
          audio.tone(2050,.16,.036,'sine',.085);
        }
        if(this.goFlash>0)this.goFlash-=dt;
        if(this.cheerFlash>0)this.cheerFlash-=dt;
        if(this.feverImpact>0)this.feverImpact=Math.max(0,this.feverImpact-dt);
        if(!this.replaying)audio.music(this.sceneTime);
        if(this.remaining<=0)this.expire();
      }else if(this.phase==='celebrate'){
        this.celebrationTime+=dt;
        this.tickRunners(dt);
        this.tickConfetti(dt);
        if(this.celebrationTime>=2.8&&!this.resultsShown) this.showResults(true);
      }
      for(let i=this.effects.length-1;i>=0;i--){this.effects[i].age+=dt;if(this.effects[i].age>=this.effects[i].life)this.effects.splice(i,1);}
      if(this.phase==='playing'){
        this.lastCheck+=dt;
        if(this.lastCheck>2&&!this.throwing){this.assertReady();this.lastCheck=0;}
      }
      this.syncHUD();
    }
    // A runner stays in the active population, and remains tappable, for as
    // long as ANY of their drawn body (including just the hair) is on screen.
    // This keeps the game's solvability invariant aligned with visible targets.
    onScreen(r){
      if(this.entryPack && (r.number==null || r.y<0))return false;
      const size=runnerScale(r),x=this.runnerX(r);
      const y=this.runnerY(r)+runnerVisualOffset(r),top=y-68*size,bottom=y+56*size;
      return top<=H && bottom>=0 && x+29*size>=0 && x-29*size<=W;
    }
    visibleMatchCount(number){
      const count=this.runners.filter(r=>this.onScreen(r)&&matches(number,r.number)).length;
      return count||this.draft?.available?.(this).size||0;
    }
    retireExitedRunners(){
      // A selected runner is pinned only while the supply is in flight.
      // At the instant of impact they may already have left the viewport,
      // especially after a high-speed catch. Retire them *before* generating
      // the next supply; otherwise the invisible bib is wrongly counted as
      // a valid target and assertReady() can freeze the entire game.
      const pinned=r=>this.throwing && !this.throwing.hit && this.throwing.runnerId===r.id;
      // A canonical chest offset and half-height in track units replace
      // the painted font metrics. A departing head is still a valid throw.
      if(this.entryPack)for(const r of this.runners){
        if(this.runnerY(r)+runnerVisualOffset(r)-12*runnerScale(r)>=H)r.bibGone=true;
      }
      const departing=this.runners.filter(r=>this.entryPack ?
        (r.bibGone || !this.onScreen(r)) : (!this.onScreen(r) && !pinned(r)));
      for(const old of departing){
        if(!this.runners.includes(old))continue;
        if(this.entryPack){
          old.bibGone=true;
          if(this.onScreen(old)||pinned(old))this.departing.push(old);
          this.runners.splice(this.runners.indexOf(old),1);
          if(this.runners.length<this.config.runners)this.vacancies.push(old);
          continue;
        }
        this.spawnReplacement(old);
      }
      if(this.entryPack)this.departing=this.departing.filter(r=>this.onScreen(r)||pinned(r));
      if(departing.length && !this.throwing)this.reconcileSuppliesAfterRosterChange();
      return departing.length;
    }
    tickRunners(dt){
      for(const r of this.departing){
        r.speed=this.traffic.speed(r);
        r.y+=dt*r.speed;
        r.lateralVelocity=0;
        r.joyJumpTimer=Math.max(0,r.joyJumpTimer-dt);
      }
      this.traffic.move(dt);
      if(this.entryPack)this.releaseGate(dt);
      // Catch celebrations may increase size even when runners are passing.
      // Growth no longer waits for an empty lane.
      for(const r of this.runners){
        r.sizeBoost=approach(r.sizeBoost,r.successes,dt*2.8);
      }
      for(const r of this.runners){
        if(r.moodTimer>0){r.moodTimer-=dt;if(r.moodTimer<=0)r.mood=r.successes?'happy':'normal';}
        if(r.cheerTimer>0)r.cheerTimer-=dt;
        if(r.feverCheerTimer>0)r.feverCheerTimer-=dt;
        if(r.joyJumpTimer>0)r.joyJumpTimer=Math.max(0,r.joyJumpTimer-dt);
        if(r.entryFade>0)r.entryFade=Math.max(0,r.entryFade-dt);
      }
      this.retireExitedRunners();
      if(this.buffered){
        const target=this.runners.find(r=>r.id===this.buffered.id);
        if(!target || target.bibGone || !this.onScreen(target))this.cancelBuffered();
      }
      if(!this.throwing){
        if(this.pendingSupply || !this.supplies.held ||
            this.visibleMatchCount(this.supplies.held.number)===0){
          this.rebuildSupplyTray();
          this.syncHUD();
        }else if(this.supplies.queue.some(item=>this.visibleMatchCount(item.number)===0)){
          this.reconcileSuppliesAfterRosterChange();
          this.syncHUD();
        }else if(this.supplies.queue.length<this.config.slots-1)this.refillPendingSlots();
      }
    }
    matchableSupplyNumbers(){
      // One source of truth: ONLY visible, tappable runners count.
      const visible=this.runners.filter(r=>this.onScreen(r)).map(r=>r.number);
      const out=[];
      for(const n of this.config.allowed){
        if(visible.some(bib=>matches(n,bib)))out.push(n);
      }
      // Keep ordinary arithmetic draws whenever possible. A live midpoint
      // makes any snack playable if every divisibility match has disappeared.
      if(!out.length&&this.draft?.available?.(this).size)return this.config.allowed.slice();
      return out;
    }
    preferUnequal(choices){
      // Transformed bibs may equal an allowed supply. Keep a fallback
      // when every remaining playable choice appears on a bib.
      const preferred=choices.filter(n=>!this.runners.some(r=>r.number===n&&this.onScreen(r)));
      return preferred.length ? preferred : choices;
    }
    playableSupplyNumbers(){
      // Recent throws constrain automatic hand selection, never manual swaps.
      const recent=new Set(this.usedSupplies);
      return this.matchableSupplyNumbers().filter(n=>!recent.has(n));
    }
    issueFromChoices(choices){
      // Weighted draw from a precomputed VALID list. Does not rerun the
      // old per-level exact match-count constraints after bibs have changed.
      if(!choices.length)throw Error('No matchable supply numbers to issue');
      choices=this.preferUnequal(choices);
      const director=this.director;
      const weights=choices.map(n=>{
        const prior=director.probabilities[n]||.001;
        const debt=(director.issuedTotal+1)*prior-(director.issuedCounts[n]||0);
        return prior*Math.exp(Math.max(-12,Math.min(12,1.65*debt)));
      });
      const total=weights.reduce((a,b)=>a+b,0);
      let roll=this.random()*total;
      let number=choices[choices.length-1];
      for(let i=0;i<choices.length;i++){
        roll-=weights[i];
        if(roll<=0){number=choices[i];break;}
      }
      director.issuedCounts[number]=(director.issuedCounts[number]||0)+1;
      director.issuedTotal++;
      director.recentSupplies.push(number);
      if(director.recentSupplies.length>=this.config.slots)director.recentSupplies.shift();
      return director.makeSupply(number);
    }
    reconcileSuppliesAfterRosterChange(){
      if(this.throwing)return;
      const eligible=new Set(this.matchableSupplyNumbers());
      if(!this.supplies.held || !eligible.has(this.supplies.held.number)){
        this.rebuildSupplyTray();
        return;
      }
      // Keep the held number as long as it really matches. Refilling only
      // restricts the NEXT draw; it does not invalidate items in hand.
      const used=new Set([this.supplies.held.number]);
      this.supplies.queue=this.supplies.queue.filter(item=>{
        if(!eligible.has(item.number)||used.has(item.number))return false;
        used.add(item.number);return true;
      });
      this.pendingSupply=false;
      this.refillPendingSlots();
    }
    refillPendingSlots(){
      // Small lesson pools cannot fill the table from unused numbers alone.
      const fresh=this.config.seedKey ? this.matchableSupplyNumbers() : this.playableSupplyNumbers();
      const used=new Set([this.supplies.held.number,
        ...this.supplies.queue.map(s=>s.number)]);
      while(this.supplies.queue.length<this.config.slots-1){
        const candidates=fresh.filter(n=>!used.has(n));
        if(!candidates.length)break;
        const item=this.issueFromChoices(candidates);
        this.supplies.queue.push(item);
        used.add(item.number);
      }
    }
    rescueMatchableRunner(){
      if(this.entryPack)return false;
      // Extremely rare: successful bib transformations have removed every
      // divisor relationship with the allowed supplies. Ordinary refilling
      // never changes the roster. Here a runner near the exit is replaced
      // with a fresh entrant so the game stays playable.
      const unused=this.config.allowed.filter(s=>!this.usedSupplies.includes(s));
      const available=unused.length?unused:this.config.allowed;
      const eligible=[];
      for(let n=2;n<=this.config.runnerMax;n++){
        if(!legalBib(n,this.config)||this.config.allowed.includes(n))continue;
        const covers=available.reduce((total,s)=>total+(matches(s,n)?1:0),0);
        if(covers)eligible.push({number:n,covers});
      }
      if(!eligible.length)return false;
      const bestCover=Math.max(...eligible.map(x=>x.covers));
      const top=eligible.filter(x=>x.covers>=Math.max(1,bestCover-1));
      // Break ties randomly to avoid reintroducing a fixed favourite number.
      const chosen=top[Math.floor(this.random()*top.length)].number;
      const victim=this.runners.filter(r=>r.id!==this.throwing?.runnerId&&r!==this.draft?.invitation?.lead)
        .sort((a,b)=>b.y-a.y)[0];
      if(!victim)return false;
      const snapshot=this.runners.slice();
      try{
        this.spawnReplacement(victim,chosen);
        this.rescueReplacements=(this.rescueReplacements||0)+1;
        return true;
      }catch(_){this.runners=snapshot;return false;}
    }
    rebuildSupplyTray(){
      // Make the held supply valid BEFORE rendering or unlocking player taps.
      // Prefer untouched numbers, then matching numbers previously used.
      let possible=this.matchableSupplyNumbers();
      if(!possible.length){
        // Without a 2..12 (or 2..13) match, NO supply could possibly work.
        // Replace one exiting runner with a valid new entrant as a last resort.
        for(let attempts=0;attempts<4&&!possible.length;attempts++){
          if(!this.rescueMatchableRunner())continue;
          possible=this.matchableSupplyNumbers();
        }
      }
      if(!possible.length){
        // The game must never hand out a knowingly unmatchable supply.
        // Leave an existing hand item untouched while waiting for the next
        // naturally spawned runner if emergency insertion is impossible.
        this.pendingSupply=true;
        this.supplies.queue=[];
        return;
      }
      const allowable=new Set(possible);
      const kept=[],seen=new Set();
      for(const item of this.supplies.queue){
        if(allowable.has(item.number)&&!seen.has(item.number)){
          kept.push(item);seen.add(item.number);
        }
      }
      // Never pick an invalid held supply, even if the tray is temporarily
      // sparse, and never use the previous-3 rule to hide a real valid match.
      const preferred=this.preferUnequal(possible);
      const fresh=this.playableSupplyNumbers().filter(n=>preferred.includes(n));
      // With four values in a four-item window, weighting alone only
      // changes the order. Give 3 an extra opportunity after two other throws.
      const practiceThree=this.config.level===3 && preferred.includes(3) &&
        !this.usedSupplies.slice(-2).includes(3) && this.random()<.8;
      if(practiceThree && !fresh.includes(3))fresh.unshift(3);
      // One optional multiplication chain per race. It must exist among
      // actual visible runners. Reserve the follow-up supply on the table
      // only when legal; no item in the player's hand is forcibly swapped.
      let lesson=null;
      if(this.learning && fresh.length && !this.pendingSupply){
        lesson=this.learning.suggest(possible,fresh,kept.map(x=>x.number));
      }
      let next=null;
      if(lesson){
        next=kept.find(x=>x.number===lesson.first);
        if(next)kept.splice(kept.indexOf(next),1);
        else next=this.issueFromChoices([lesson.first]);
      }
      if(!next){
        if(practiceThree)next=kept.find(x=>x.number===3) || this.issueFromChoices([3]);
        if(!next)next=kept.find(x=>fresh.includes(x.number));
        if(!next && fresh.length)next=this.issueFromChoices(fresh);
      }
      if(!next){
        // Rare mathematical conflict: all valid numbers were recently used.
        // Preserve solvability over rolling-four; reuse oldest matchable.
        const ranked=this.preferUnequal(possible).slice().sort((a,b)=>{
          const ai=this.usedSupplies.indexOf(a),bi=this.usedSupplies.indexOf(b);
          return (ai<0?-10:ai)-(bi<0?-10:bi);
        });
        next=kept.find(x=>x.number===ranked[0]);
        if(next)kept.splice(kept.indexOf(next),1);
        else next=this.issueFromChoices([ranked[0]]);
        this.emergencyRefills++;
      }
      this.handVersion++;
      this.supplies.held=next;
      this.supplies.queue=kept.filter(x=>x.number!==next.number);
      if(lesson && lesson.second!==next.number){
        const hasFollowup=this.supplies.queue.some(x=>x.number===lesson.second);
        if(!hasFollowup && this.supplies.queue.length<this.config.slots-1 &&
            this.playableSupplyNumbers().includes(lesson.second)){
          this.supplies.queue.push(this.issueFromChoices([lesson.second]));
        }else if(!hasFollowup && this.supplies.queue.length>=this.config.slots-1 &&
            this.playableSupplyNumbers().includes(lesson.second)){
          // Replace an *unheld* item, keeping the original three-item table.
          this.supplies.queue.pop();
          this.supplies.queue.push(this.issueFromChoices([lesson.second]));
        }
        if(this.supplies.queue.some(x=>x.number===lesson.second))this.learning.markOffered(lesson);
      }
      this.pendingSupply=false;
      this.refillPendingSlots();
    }
    emitRunnerReaction(runner,event,x,y){
      if(this.replaying)return;
      const history=runner.reactionHistory||(runner.reactionHistory={});
      const reaction=Reactions.select(runner.identity,event,this.reactionRng,history[event]??-1);
      if(!reaction)return; // Unsupported languages never impersonate other languages.
      history[event]=reaction.index;
      this.effects=this.effects.filter(f=>f.kind!=='athleteReaction'||f.runnerId!==runner.id);
      this.popEffect({kind:'athleteReaction',runnerId:runner.id,reaction,x,y,life:1.12});
      $('runnerReactionText').textContent=reaction.text;
    }
    tickThrow(dt){
      if(!this.throwing)return;
      const t=this.throwing;
      t.elapsed+=dt;
      if(!t.hit && t.elapsed>=.41){
        t.hit=true;
        const runner=this.runners.find(r=>r.id===t.runnerId) || this.departing.find(r=>r.id===t.runnerId);
        if(!runner)throw Error('Throw target disappeared during flight');
        const yes=!!t.invitation||matches(t.supply.number,t.bib??runner.number);
        if(this.endless&&!yes){
          this.endRun({snack:t.supply.number,bib:t.bib});
          return;
        }
        this.applyImpact(runner,t,yes);
        this.endless?.reset(this.combo);
        if(this.remaining<=0)return;
        this.consumeThrow(t.supply);
        t.reloaded=true;
        this.assertReady();this.syncHUD();
      }
      if(t.elapsed>=.88){
        this.throwing=null;
        if(this.entryPack)this.reconcileSuppliesAfterRosterChange();
        this.assertReady();this.syncHUD();
        if(!this.replaying)audio.grab();
        if(!this.replaying && $('matchHint').textContent===tr('input.wait'))this.actionHint('hud.tapRunner');
        this.releaseBuffered();
      }
    }
    applyImpact(runner,t,yes){
      if(this.mission && this.mission(runner,t.supply.number,yes)){
        TourModes.award(this.config.cityIndex);
        this.newSkill=true;
        this.mission=null;
      }
      if(this.followup)tutorial.record(this.followup,runner.id,yes);
      const fxX=this.runnerX(runner),fxY=this.runnerY(runner)+runnerVisualOffset(runner)-18*runnerScale(runner);
      this.crowdCue={at:this.sceneTime,hit:yes,x:fxX,y:fxY};
      const previousMode=this.inferno?'inferno':this.fever?'fever':'normal';
      const outcome=resolveHit(this.combo,this.fever,runner.successes,yes);
      const bib=t.bib??runner.number;
      const arithmetic=yes&&matches(t.supply.number,bib);
      const transformed=arithmetic?transformRunnerNumber(bib,t.supply.number):bib;
      if(this.draft&&yes){
        // Only ordinary throws assemble a team. A volley must not reuse a stale board.
        if(this.draft.settle){
          outcome.draftFactor=this.draft.settle(this,runner,t,arithmetic);
          outcome.delta*=outcome.draftFactor;
        }else if(t.mega){
          this.draft.board=null;
          runner.drafted=false;
        }else{
          outcome.draftFactor=this.draft.hit(this,runner,transformed,t.supply.number);
          outcome.delta*=outcome.draftFactor;
        }
      }
      if(!t.mega)this.mega.ordinaryHit(outcome);
      if(!this.replaying)window.SnackGuest?.impact(this,yes,outcome,t.mega);
      this.score+=outcome.delta;
      this.combo=outcome.combo;this.fever=outcome.fever;this.inferno=outcome.inferno;
      const animatedHit = !this.replaying && illustratedCity(this.config.cityIndex) && tokyo.impact(this, runner, yes, t.supply);
      this.maxCombo=Math.max(this.maxCombo,this.combo);
      if(yes){
        const oldRunnerNumber=t.bib??runner.number;
        runner.successes++;this.correct++;
        // Only a legal arithmetic match changes a bib. A midpoint alone keeps it.
        runner.number=transformed;
        // A runner keeps their own path even when another runner was served between hits.
        const path=[...(runner.catchPath||[oldRunnerNumber]),runner.number].slice(-3);
        runner.catchPath=path;
        const repeat=outcome.runnerMultiplier>1;
        if(!this.highlight || (repeat && !this.highlight.repeat) ||
            (repeat===this.highlight.repeat && outcome.delta>this.highlight.delta)){
          this.highlight={path,repeat,delta:outcome.delta,factor:outcome.runnerMultiplier,
            comboPoints:outcome.comboPoints,draftFactor:outcome.draftFactor};
        }
        if(arithmetic)this.learning.recordHit(t.supply.number,oldRunnerNumber,runner.number,true);
        this.director.dynamicMode=true;
        // A successful supply can produce 3×–10× speed: immediately
        // replan every fast runner before the next movement frame.
        this.traffic.plan(true);
        runner.mood='happy';runner.moodTimer=0;runner.cheerTimer=this.fever?1.85:1.3;
        this.emitRunnerReaction(runner,this.fever?'cheer':'thanks',fxX,fxY-71);
        this.cheerFlash=this.fever?.9:.4;
        if(this.fever){
          runner.feverCheerTimer=1.45;
          this.feverImpact=.68;this.feverHits++;
          if(outcome.delta>BIG_REWARD_JUMP){
            runner.joyJumpTimer=.84;
            runner.joyJumpHeight=Math.min(this.inferno?52:34,24+(outcome.delta-20)*.66);
          }
          if(outcome.delta>HEAVY_REWARD_IMPACT && this.inferno && !outcome.infernoActivated){
            this.hitstopRemaining=.04;
            this.shakeRemaining=calm()?0:.12;
            this.shakePower=2.7;this.impactFlash=0;
            if(!this.replaying && !t.mega)audio.megaHit(outcome.delta);
          }
        }
        if(this.replaying)return;
        if(outcome.infernoActivated){
          this.popEffect({kind:'feverEntry',mode:'inferno',textKey:'mode.inferno.short',x:W/2,y:H*.44,life:.68});
          showMessage(tr('mode.inferno.enter'),1450);
          audio.infernoStart();
        }
        if(outcome.activated){
          this.popEffect({kind:'feverEntry',mode:'fever',textKey:'mode.fever.short',x:W/2,y:H*.44,life:.55});
          showMessage(tr('mode.fever.enter'),1450);
          audio.feverStart();
        } else if(!this.endless&&this.score>=GOAL && this.score-outcome.delta<GOAL) showMessage(tr('game.goal'),1200);
        const tier=outcome.delta<=20?1:outcome.delta<=30?2:3;
        this.popEffect({kind:'score',text:'+'+I18n.formatNumber(outcome.delta),x:fxX,y:fxY-48,
          size:tier===1?25:tier===2?29:34,color:this.inferno?'#ffdc65':this.fever?'#e8a048':'#0f9870',life:.52});
        if(!animatedHit && !t.invitation && !(outcome.activated||outcome.infernoActivated))
          this.popEffect({kind:'hitBurst',x:fxX,y:fxY-10,tier,
            mode:this.inferno?'inferno':this.fever?'fever':'normal',
            life:tier===3?.55:.43});
        const transformText=!arithmetic?this.draft.equation(t.invitation):oldRunnerNumber>t.supply.number ? `${oldRunnerNumber} ÷ ${t.supply.number} = ${runner.number}` : `${oldRunnerNumber} × ${t.supply.number} = ${runner.number}`;
        if(outcome.draftFactor>1){
          updateMatchHint(transformText+' · ×'+outcome.draftFactor+'  +'+shortScoreText(outcome.delta));
          if(repeat)audio.repeatCatch();
        }else if(repeat){
          if(!t.mega)audio.repeatCatch();
          updateMatchHint(tr('rewards.repeat',{equation:transformText,
            factor:shortScoreText(outcome.runnerMultiplier),points:shortScoreText(outcome.delta)}));
        }else updateMatchHint(tr('feedback.correct',{equation:transformText,combo:this.combo,points:I18n.formatNumber(outcome.delta)}));
        if(t.mega||(this.inferno&&tier===3&&!outcome.infernoActivated)){/* mega cue already played above */}
        else if(this.fever)audio.feverHit(this.combo);else if(!repeat)audio.correct();
      }else{
        this.wrong++;runner.mood='angry';runner.moodTimer=1.25;
        if(this.replaying)return;
        if(outcome.ended){
          showMessage(tr('mode.'+previousMode+'.end'),1300);
          this.popEffect({kind:'feverEnd',mode:previousMode,textKey:'mode.'+previousMode+'.endShort',x:W/2,y:H*.38,life:.34});
          audio.feverEnd();
        }else audio.wrong();
        if(outcome.delta<0)this.popEffect({kind:'score',text:'−'+I18n.formatNumber(Math.abs(outcome.delta)),x:fxX,y:fxY-42,color:'#db5344',life:1.05});
        else this.popEffect({kind:'combo',textKey:'feedback.noPenalty',x:fxX,y:fxY-65,life:.42});
        if (!animatedHit) this.popEffect({kind:'bonk',x:fxX,y:fxY-22,life:.7});
        // An incorrect supply actually hit this athlete, so use a pain reaction.
        this.emitRunnerReaction(runner,'pain',fxX,fxY-71);
        updateMatchHint(tr('feedback.incorrect',{supply:t.supply.number,runner:runner.number,points:I18n.formatNumber(outcome.delta)}));
      }
    }
    consumeThrow(supply){
      // The runner might have left the screen during the throwing pose.
      // Replace them while the *previous* supply roster is still in force.
      // This also releases a runner that was held at the visible edge.
      this.retireExitedRunners();
      // The consumed-number rolling window is based on actual throws, even
      // when the player has manually swapped the held item with a table item.
      this.usedSupplies.push(supply.number);
      if(this.usedSupplies.length>=this.config.slots)this.usedSupplies.shift();
      this.rebuildSupplyTray();
    }
    canCast(){
      return !this.endless&&this.phase==='playing'&&this.inferno&&this.mega.ready&&this.remaining>0&&
        !this.pendingSupply&&this.supplies.held&&!this.throwing&&(this.replaying||!guide);
    }
    startMega(){
      if(!this.canCast())return false;
      this.record('mega');
      this.cancelBuffered();
      // A preview may start directly in Inferno. Never freeze the opening banner.
      if(this.goFlash>0){this.goFlash=0;if(!this.replaying)this.draw();}
      this.mega.start(this.supplies.held,this.megaTime());
      if(this.replaying)return true;
      this.mega.cast.bibs=illustratedCity(this.config.cityIndex)?
        this.runners.map(r=>tokyo.plateFor(r)).filter(Boolean):[];
      window.SnackGuest?.megaStart(this);
      this.megaSnapshot=document.createElement('canvas');
      this.megaSnapshot.width=canvas.width;this.megaSnapshot.height=canvas.height;
      this.megaSnapshot.getContext('2d').drawImage(canvas,0,0);
      $('gameMessage').classList.remove('show');
      stage.style.transform='';
      audio.tone(1319,.42,.058,'sine');audio.tone(1976,.55,.038,'triangle',.06);
      this.syncMega();
      return true;
    }
    advanceMega(now){
      const shot=this.mega.advance(now);
      if(!shot){this.syncMega();return;}
      this.megaSnapshot=null;
      if(!this.replaying)window.SnackGuest?.megaEnd(this,shot);
      if(!shot.targets.length){
        if(!this.replaying)showMessage(tr('mega.empty'));
      }else{
        if(!this.replaying){
          const hand=illustratedCity(this.config.cityIndex)&&tokyo.ready()?
            tokyo.hand(this):volunteerHandPoint(this.config.cityIndex);
          this.popEffect({...shot,kind:'volley',hand,life:.38});
        }
        // Validate the entire selection first. Reuse regular scoring, bib
        // changes and learning/mission hooks, but draw just one new supply.
        for(const p of shot.miss?[shot.miss]:shot.targets)
          this.applyImpact(p.runner,{bib:p.bib,supply:shot.supply,mega:true},!shot.miss);
        this.consumeThrow(shot.supply);
        this.assertReady();
        if(this.replaying)return;
        if(!shot.miss)audio.megaHit();
        showMessage(shot.miss?tr('mega.miss'):tr('mega.hit',{count:shot.targets.length}),750);
      }
      this.syncHUD();
    }
    syncMega(){
      if(this.replaying)return;
      const btn=$('megaBtn'),c=this.mega.cast;
      const hidden=!!this.endless||!this.inferno||!['playing','paused','countdown'].includes(this.phase);
      window.SnackGuest?.megaReady(this);
      if(btn.hidden!==hidden)btn.hidden=hidden;
      if(hidden)return;
      const disabled=!this.canCast();
      if(btn.disabled!==disabled)btn.disabled=disabled;
      btn.classList.toggle('freezing',!!c);
      btn.classList.toggle('charged',this.mega.ready);
      const name=I18n.locale()==='zh-Hans'?'一投多响':'MEGA HIT';
      const label=c?tr('mega.pick')+' ×'+c.targets.size+' · '+(Math.ceil(c.left/100)/10).toFixed(1)+'s':
        this.mega.ready?'✦ '+name+' ✦':name+'  '+this.mega.charge+'/'+SnackArcadeRules.RECHARGE;
      if(btn.textContent!==label)btn.textContent=label;
    }
    // Keep race distances, spawn timing and speeds in world space. London
    // reserves the view above the street for suspended lights in every mode.
    runnerY(r){
      return runnerYAt(r,r.y);
    }
    runnerX(r){
      const x=runnerXAt(r,r.y,r.lane);
      const sway=this.entryScene?clamp(r.y/180,0,1):1;
      return x+Math.sin(this.sceneTime*1.7+r.seed)*r.sway*sway;
    }
    // Ordinary throws can still catch the last sliver of a departing head.
    // A draft needs a readable number. Ignore transient jumps and lateral sway.
    draftBibVisible(r,y=r.y,lane=r.lane,inset=0){
      const x=runnerXAt(r,y,lane),cy=runnerYAt(r,y,false);
      return x>7+inset&&x<W-7-inset&&cy>=0&&cy<H-5-inset;
    }
    draftRunway(r,inset=0){
      // Before the exit lock a runner may still move to either outer lane.
      // After the lock, allow the rest of their own lane, including a turn
      // already in progress. Leave headroom for the camera and runner scale.
      const lanes=r.y<EXIT_LANE_LOCK_Y?LANES.map(l=>l+r.laneJitter):
        [r.lane,LANES[r.targetLaneIndex]+r.laneJitter];
      let low=r.y,high=H+150;
      for(let i=0;i<14;i++){
        const y=(low+high)*.5;
        if(lanes.every(lane=>this.draftBibVisible(r,y,lane,inset)))low=y;
        else high=y;
      }
      return Math.max(.01,low-r.y);
    }
    draftTravel(r){
      // Reserve space for the bib and convert track depth back into units of
      // running pace. Use the fast end of each section so the runner can still
      // change lanes or enter Inferno without leaving during the wave.
      const distance=this.draftRunway(r,18);
      if(!this.entryScene)return distance;
      const step=distance/8;
      let travel=0;
      for(let i=1;i<=8;i++){
        const y=r.y+i*step;
        // The straight centre lane has the highest depth rate. In Amsterdam
        // use the end of the entrance bend as an upper bound on the bend.
        const depth=this.entryScene===tokyo.amsterdam?Math.max(260,y):y;
        travel+=step/this.entryScene.depthRate(depth,0);
      }
      return travel;
    }
    // Screen-space tangent of the road, independent of stride and jump offsets.
    trackAngle(r){
      const a=r.y-4,b=r.y+4;
      return Math.atan2(runnerXAt(r,a,r.lane)-runnerXAt(r,b,r.lane),
        runnerYAt(r,b,false)-runnerYAt(r,a,false));
    }
    trySwap(x,y){
      if(this.phase!=='playing'||this.remaining<=0||this.mega.cast)return false;
      // Three tray hit areas. A tap exchanges the selected supply with the
      // one in the volunteer's hand, without consuming either item.
      const illustrated = illustratedCity(this.config.cityIndex) && tokyo.ready();
      let i = illustrated ? tokyo.tableSlot(x, y, this.config.cityIndex) : -1;
      if (i < 0) {
        const inTray = illustrated ? tokyo.trayHitY(y) : y >= 40 && y <= 130;
        if (!inTray || x < 17 || x > 230) return false;
        i = Math.round((x - 50) / 72);
        if (i < 0 || i > 2 || Math.abs(x - (50 + i * 72)) > 34) return false;
      }
      return this.swapSlot(i);
    }
    swapSlot(i){
      if(this.phase!=='playing'||this.remaining<=0||this.mega.cast||!this.supplies.queue[i])return false;
      if(this.pendingSupply || !this.supplies.held || (this.throwing && !this.throwing.reloaded)){
        this.actionHint('input.wait');
        return false;
      }
      // After impact the new tray is live, even during the recovery pose.
      if(this.throwing && this.suppliesList().some(s=>!this.visibleMatchCount(s.number))){
        this.actionHint('input.wait');
        return false;
      }
      this.record('swap',i);
      this.cancelBuffered();
      this.handVersion++;
      const previousHand=this.supplies.held.number;
      [this.supplies.held,this.supplies.queue[i]]=[this.supplies.queue[i],this.supplies.held];
      this.learning.recordSwap(previousHand);
      // Confirm at the volunteer's HAND, below the touch point. Do not put
      // text or effects on the tray, where the player's finger covers them.
      this.swapCue={age:0,duration:.45,number:this.supplies.held.number,
        mode:this.inferno?'inferno':this.fever?'fever':'normal'};
      if(!this.replaying)audio.swapConfirm();
      this.assertReady();this.syncHUD();
      return true;
    }
    tryThrow(x,y){
      if(this.phase!=='playing'||this.remaining<=0||this.pendingSupply||!this.supplies.held)return;
      if(this.throwing && (!this.throwing.reloaded || this.throwing.elapsed<.73 || !this.rules.bufferInput)){
        this.actionHint('input.wait');
        return;
      }
      if(this.mega.cast){
        this.advanceMega(this.megaTime());
        if(!this.mega.cast)return;
      }
      const bib=illustratedCity(this.config.cityIndex) && tokyo.bibAt(x,y);
      let nearest=this.runners.includes(bib) && this.onScreen(bib) ? bib : null;
      let score=nearest ? -1 : Infinity;
      // Tap the entire on-screen silhouette. In particular, an athlete whose
      // shoulders have passed below the bottom border is still selectable by
      // tapping the remaining hair/head at the bottom edge.
      for(const r of [...this.runners,...this.departing]){
        if(!this.onScreen(r)||(this.mega.cast&&(!this.runners.includes(r)||r.bibGone)))continue;
        const baseY=this.runnerY(r),cy=baseY+runnerVisualOffset(r);
        const scale=runnerScale(r),dx=x-this.runnerX(r),dy=y-(cy-8*scale);
        const ellipse=Math.pow(dx/Math.max(28,34*scale),2)+Math.pow(dy/Math.max(32,48*scale),2);
        const hairTop=cy-68*scale;
        const hairOnly=baseY>H-65 && Math.abs(dx)<Math.max(22,25*scale) &&
          y>=Math.max(0,hairTop-12) && y<=Math.min(H,cy-24*scale+10);
        const rank=hairOnly?Math.min(ellipse,.38+Math.abs(dx)/Math.max(40,50*scale)):ellipse;
        if((ellipse<1.38||hairOnly)&&rank<score){nearest=r;score=rank;}
      }
      if(nearest)this.selectRunner(nearest);
      else if(!this.mega.cast)showMessage(tr('game.tapRunner'),650);
    }
    selectRunner(nearest){
      if(this.phase!=='playing'||this.remaining<=0||this.pendingSupply||!this.supplies.held||
         !this.onScreen(nearest)||(!this.runners.includes(nearest)&&!this.departing.includes(nearest)))return false;
      if(this.mega.cast){
        if(nearest.bibGone || !this.runners.includes(nearest))return false;
        this.record('target',nearest.id);
        if(this.replaying)this.mega.toggle(nearest,{});
        else{
          const b=illustratedCity(this.config.cityIndex)&&tokyo.plateFor(nearest);
          this.mega.toggle(nearest,{x:b?.cx??this.runnerX(nearest),y:b?.cy??this.runnerY(nearest),
            width:b?.width??36,height:b?.height??23});
          audio.tone(620+this.mega.cast.targets.size*115,.1,.055,'triangle');
          this.syncMega();
        }
        return true;
      }
      if(this.throwing){
        if(!this.throwing.reloaded || this.throwing.elapsed<.73 || !this.rules.bufferInput)return false;
        if(nearest.bibGone || !this.runners.includes(nearest))return this.actionHint('input.cancel');
        this.record('target',nearest.id);
        this.buffered={id:nearest.id,bib:nearest.number,version:this.handVersion,
          invitation:this.draft?.capture?.(this,nearest),
          supply:this.supplies.held,number:this.supplies.held.number};
        this.actionHint('input.queued');
        return true;
      }
      this.record('target',nearest.id);
      this.launch(nearest);
      return true;
    }
    actionHint(key){
      if(this.replaying)return;
      $('matchHint').textContent=tr(key);
    }
    cancelBuffered(){
      if(!this.buffered)return;
      this.buffered=null;
      this.actionHint('input.cancel');
    }
    releaseBuffered(){
      const q=this.buffered;
      if(!q)return;
      const target=this.runners.find(r=>r.id===q.id);
      if(this.remaining<=0 || this.phase!=='playing' || this.pendingSupply ||
         !target || target.bibGone || !this.onScreen(target) || target.number!==q.bib ||
         q.version!==this.handVersion || q.supply!==this.supplies.held ||
         q.number!==this.supplies.held?.number)return this.cancelBuffered();
      this.buffered=null;
      this.actionHint('hud.tapRunner');
      this.launch(target,q.invitation);
    }
    launch(nearest,invitation=this.draft?.capture?.(this,nearest)){
      if(this.checkEndless(false))return;
      this.swapCue=null;
      this.throwing={runnerId:nearest.id,bib:nearest.number,invitation,supply:this.supplies.held,elapsed:0,hit:false,reloaded:false,feverAtRelease:this.fever};
      if(this.replaying)return;
      if (illustratedCity(this.config.cityIndex)) tokyo.reach(this, nearest, !!invitation||matches(this.throwing.supply.number,nearest.number));
      window.SnackGuest?.launch(this,nearest);
      if(!debugMode)retention.action(this,nearest.successes>0);
      audio.throw();
    }
    popEffect(fx){this.effects.push({age:0,...fx});}
    expire(){
      this.cancelBuffered();
      if(this.throwing && !this.throwing.hit){
        this.phase='settling';
        this.actionHint('input.last');
        return;
      }
      this.finish();
    }
    finish(){
      if(this.finished||this.phase==='guide')return;
      this.finished=true;
      this.cancelBuffered();
      this.collected=progress.souvenir(this.rules,this.correct,this.wrong);
      this.award=progress.award(this.rules,this.score,this.correct,this.wrong);
      if(this.replaying){this.phase='results';return;}
      this.recorder?.finish(this);
      if(!debugMode){
        metrics.record(this);
        retention.finish(this);
      }
      const won=!!this.award;
      window.SnackGuest?.end(won?'won':'lost');
      const city=this.config.cityIndex;
      const finale=won && this.config.level%10===0 && illustratedCity(city);
      const firstFinale=finale && !isWon(this.config.level);
      if(this.rules.saveTour && !debugMode){
        const before=profile.recordsByLevel();
        this.milestone=progress.record(prefs,this.config.level,this.score,this.award,releasedCities,this.collected);
        const level=this.config.level;
        if(savePrefs() && this.score>0 && this.score>(before.mine[level]??0)){
          this.recordLabel=this.score>(before.device[level]?.score??0)?'records.deviceNew':'records.new';
        }
      }
      // Race 10 can be won out of order. The last stamp also covers
      // older saves which already had race 10 before editions existed.
      if(debugMode&&finale){
        previewNews=city;
        this.news=true;
      }else if(this.rules.saveTour&&!debugMode&&illustratedCity(city)&&
        (firstFinale||this.milestone?.cityComplete)&&!seenNews.has(city)&&!profile.editionRead(city)){
        pendingNews.add(city);
        profile.queueEdition(city);
        this.news=true;
      }
      if(!debugMode)cloud.finished(this,won||this.collected);
      if(!debugMode && this.rules.challengeId)competition.finished(this);
      if(won){
        this.phase='celebrate';this.celebrationTime=0;this.throwing=null;
        audio.victory();
        this.confetti=[];
        for(let i=0;i<110;i++)this.confetti.push({x:this.rand(0,W),y:this.rand(-530,-20),speed:this.rand(75,205),swing:this.rand(1,4),twist:this.rand(0,TAU),size:this.rand(4,9),color:pick(this.rng,['#ffad58','#e7797f','#8bcbb6','#f6da5a','#86a4e3','#fffaf1'])});
      }else{this.phase='results';this.throwing=null;audio.fail();this.showResults(false);}
    }
    tickConfetti(dt){for(const c of this.confetti){c.y+=c.speed*dt;c.x+=Math.sin(this.sceneTime*2+c.twist)*c.swing*dt;if(c.y>H+12){c.y=-15;c.x=this.rand(0,W);}}}
    showResults(won){
      this.resultsShown=true;
      $('resultMascot').textContent=won?'🏆':'💦';
      const city=CITIES[this.config.cityIndex];
      $('resultKicker').textContent=tr(won?'result.complete':'result.timeUp');
      $('resultHeading').textContent=tr(won?(this.config.level===100?'result.world':'result.super'):'result.retry');
      if(this.newSkill)$('resultHeading').textContent+=' 🏅';
      const finalScore=shortScoreText(this.score,2);
      const exactScore=fullScoreText(this.score);
      $('resultScore').replaceChildren();
      const scoreMain=document.createElement('strong');scoreMain.className='score-main';scoreMain.textContent=finalScore;
      const scoreUnit=document.createElement('span');scoreUnit.className='score-unit';scoreUnit.textContent=tr('result.points');
      $('resultScore').append(scoreMain,scoreUnit);
      if(finalScore!==exactScore){
        const details=document.createElement('span');details.className='score-exact';
        details.textContent=tr('hud.fullScore',{score:exactScore});
        $('resultScore').append(details);
      }
      $('resultScore').setAttribute('aria-label',tr('hud.scorePoints',{score:exactScore}));
      $('resultText').textContent=(debugMode||!this.rules.saveTour)?tr('result.debug'):
        !won?tr('result.failure'):
        this.config.level===100?tr('result.allComplete'):
        tr('result.stamped',{city:cityText(city,'name'),race:this.config.event,completed:progress.count(prefs.stamps,this.config.cityIndex)});
      if(this.rules.saveTour && this.finished){
        const icon=this.collected?souvenirIcon(this.config.cityIndex):'';
        const medal=progress.medals[this.award];
        if(medal||icon){
          $('resultMascot').textContent=icon+(medal||'');
          const name=tr('souvenir.'+city.id);
          $('resultHeading').textContent=medal?tr('stamp.'+this.award):name;
          if(this.collected && medal)$('resultKicker').textContent=tr('stamp.collected',{city:cityText(city,'name'),name});
          if(!won)$('resultText').textContent=tr('stamp.needBronze');
        }else if(this.rules.souvenirs){
          $('resultText').textContent=tr(this.rules.regularStamp?'stamp.goal':'stamp.needBronze');
        }
      }
      const attempts=this.correct+this.wrong;
      const resultRecords=$('resultRecords');
      resultRecords.hidden=!this.rules.saveTour;
      if(!resultRecords.hidden)renderRecords(resultRecords,this.config.level,profile.recordsByLevel(),this.recordLabel);
      const accuracy=attempts?(this.rules.souvenirs?Math.floor:Math.round)(100*this.correct/attempts):0;
      const best=this.highlight;
      const recap=$('bestPath');
      recap.replaceChildren();
      if(best?.repeat){
        const label=document.createElement('small');
        label.textContent=tr('rewards.same');
        // The highlighted hit can precede the longest streak or a mode change.
        const breakdown=document.createElement('div');
        breakdown.className='hit-breakdown';
        breakdown.textContent=tr('rewards.breakdown',{base:fullScoreText(best.comboPoints),
          factor:fullScoreText(best.factor)+(best.draftFactor>1?' × '+best.draftFactor:''),points:fullScoreText(best.delta)});
        recap.append(label,best.path.join(' → '),breakdown);
      }else if(best){
        recap.textContent=tr('rewards.single',{path:best.path.join(' → '),points:shortScoreText(best.delta)});
      }
      const goal=this.maxCombo<5?5:10;
      const gap=this.maxCombo>=10?tr('rewards.top'):tr('rewards.gap',{
        left:goal-this.maxCombo,mode:tr(goal===5?'rewards.fever':'rewards.inferno')
      });
      $('bestCombo').textContent=tr('rewards.best',{combo:this.maxCombo})+' · '+gap;
      $('resultStats').textContent=tr('rewards.stats',{correct:this.correct,wrong:this.wrong,accuracy});
      if(this.draft?.total)$('resultStats').textContent+=' · '+this.draft.summary();
      const passport=this.news||!!this.milestone?.cityComplete;
      if(this.milestone?.tourComplete && releasedCities===5){
        $('resultHeading').textContent=tr('result.five');
        $('resultText').textContent=tr('result.fifty');
        $('resultMascot').textContent='🏅';
      }
      const next=won&&!passport?nextPlayable(this.config.level):null;
      $('resultPrimary').textContent=tr(this.news?'boss.news':passport?'result.passport':next?'result.next':'result.playAgain');
      $('resultPrimary').dataset.next=String(next||'');
      $('resultPrimary').dataset.action=passport?'passport':next?'next':'retry';
      $('resultOverlay').classList.remove('hidden');
      renderLevelGrid();
    }
    pause(){
      if(this.checkEndless(false))return;
      if(this.mega.cast){
        if(this.phase==='paused')this.mega.cast.last=this.megaTime();
        else this.advanceMega(this.megaTime());
      }
      if(this.buffered)this.record('cancel');
      this.cancelBuffered();
      this.frameTime=null;
      if(this.phase==='paused'){this.phase=this.wasPhase||'playing';$('pauseBtn').dataset.paused='false';$('pauseBtn').setAttribute('aria-label',tr('game.pause'));}
      else if(this.phase==='playing'||this.phase==='countdown'){
        this.wasPhase=this.phase;this.phase='paused';$('pauseBtn').dataset.paused='true';$('pauseBtn').setAttribute('aria-label',tr('game.resumeAria'));
      }
      window.SnackGuest?.pause(this.phase==='paused');
      this.syncMega();
    }
    syncHUD(){
      if(this.replaying)return;
      this.syncMega();
      if(this.followup)$('raceHint').classList.toggle('hidden',
        this.phase!=='playing'||this.remaining>55||this.correct>0||this.followup.helped);
      // Update the clock independently. Running animations need no DOM
      // writes or number formatting while the visible score is unchanged.
      const hud=this.hud||(this.hud={});
      const sec=Math.max(0,Math.ceil(this.remaining));
      const tick=this.endless?Math.ceil(this.endless.left*10):sec;
      const urgent=this.endless?this.endless.left<=1.5:sec<=10;
      const warning=sec<=20&&sec>10;
      if(hud.tick!==tick||hud.urgent!==urgent||hud.warning!==warning){
        Object.assign(hud,{tick,urgent,warning});
        $('hudTime').textContent=this.endless?(tick/10).toFixed(1)+'s':
          `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
        $('timePill').classList.toggle('warning',warning);
        $('timePill').classList.toggle('urgent',urgent);
      }
      const {number,type}=this.supplies.held,locale=I18n.locale();
      const {score,correct,wrong,combo,fever,inferno}=this;
      if(hud.locale===locale&&hud.score===score&&hud.correct===correct&&hud.wrong===wrong&&
         hud.combo===combo&&hud.fever===fever&&hud.inferno===inferno&&hud.number===number&&hud.type===type)return;
      Object.assign(hud,{locale,score,correct,wrong,combo,fever,inferno,number,type});
      $('hudLevel').textContent=this.endless?'∞':this.config.event;
      const scoreLabel=$('hudScore').closest('.total-pill').querySelector('.score-label');
      const scoreUnit=$('hudScore').nextElementSibling;
      scoreUnit.hidden=!!this.endless;
      if(!this.rules.souvenirs){
        scoreLabel.textContent=tr('hud.points');
      }
      if(this.rules.souvenirs){
        const accuracy=Math.floor(100*this.correct/Math.max(1,this.correct+this.wrong));
        const text='✓ '+this.correct+' · '+accuracy+'%';
        if(scoreLabel.textContent!==text)scoreLabel.textContent=text;
      }
      const hudDisplay=shortScoreText(this.score,1);
      $('hudScore').textContent=hudDisplay;
      $('hudScore').title=tr('hud.scorePoints',{score:fullScoreText(this.score)});
      $('hudScore').setAttribute('aria-label',$('hudScore').title);
      $('hudScore').style.fontSize=hudDisplay.length>8?'12px':hudDisplay.length>6?'14px':hudDisplay.length>4?'17px':'';
      $('hudScore').parentElement.parentElement.classList.toggle('goal-met',!this.endless&&this.score>=GOAL);
      $('heldNumber').textContent=this.supplies.held.number;
      $('heldIcon').textContent=EMOJI[this.supplies.held.type];
      $('comboPanel').classList.toggle('fever',this.fever);
      $('comboPanel').classList.toggle('inferno',this.inferno);
      $('comboPanel').style.setProperty('--fever-city',CITIES[this.config.cityIndex].color);

      stage.classList.toggle('fever-active',this.fever);
      stage.classList.toggle('inferno-active',this.inferno);
      $('comboValue').textContent=tr(this.fever?'hud.comboPower':'hud.comboNormal',{combo:this.combo});
      $('comboIcon').textContent=this.inferno?'🪩':this.fever?'🔥':'⚡';
      for(const [name,start] of [['fever',0],['inferno',5]]){
        const hits=clamp(this.combo-start,0,5);
        const track=$(name+'Track');
        const label=tr('rewards.'+name)+' '+(hits===5?'✓':hits+'/5');
        if($(name+'Label').textContent===label)continue;
        $(name+'Label').textContent=label;
        track.style.setProperty('--fill',hits*20+'%');
        track.classList.toggle('earned',hits===5);
      }
    }
    draw(){
      if(this.mega.cast){
        ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
        MegaEffects.freeze(ctx,this.megaSnapshot,this.mega.cast,calm());
        if(this.phase==='paused')drawPause();
        return;
      }
      // Small real screen shake for 30+ point Fever hits. Pointer mapping uses
      // the live bounding rectangle so the moving canvas remains tappable.
      const strength=!calm()&&this.shakeRemaining>0?this.shakePower*Math.pow(this.shakeRemaining/.13,1.25):0;
      if(strength>0){
        const sx=Math.sin(this.impactClock*157)*strength;
        const sy=Math.cos(this.impactClock*119)*strength*.72;
        stage.style.transform=`translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0)`;
      }else if(stage.style.transform){stage.style.transform='';}
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0,0,W,H);
      const illustrated = illustratedCity(this.config.cityIndex) && tokyo.ready();
      if (illustrated) {
        tokyo.street(this);
      } else if (this.config.cityIndex === 1) {
        tokyo.seoulFallback(this, () => {
          drawGround(this.sceneTime);
          drawRoad(this.sceneTime);
          drawScenery(this.sceneTime,1);
        });
      } else {
        drawGround(this.sceneTime);
        drawRoad(this.sceneTime);
        drawScenery(this.sceneTime,this.config.cityIndex);
        if(this.fever&&!this.inferno)drawFeverLights(this);
        if(this.inferno)drawInfernoLights(this);
      }
      // Distant runners are drawn first. A departing runner remains visible at
      // the bottom without participating in number matching.
      const sorted=[...(this.approach||[]),...this.runners,...this.departing].sort((a,b)=>
        a.y-b.y);
      for(const fx of this.effects){
        if(['hitBurst','feverEntry','hitRing','heavyImpact'].includes(fx.kind))drawEffect(fx);
      }
      if (illustrated) {
        tokyo.athletes(this, sorted);
        tokyo.tray(this.supplies.queue,this.config.slots-1);
        // London and Berlin paint the station and flight inside the street depth order.
        if (this.config.cityIndex<2) tokyo.staff(this);
      } else {
        if(this.draft?.activeBurst?.(this)){
          const poses=sorted.map(r=>({x:this.runnerX(r),y:r.y+runnerVisualOffset(r),scale:runnerScale(r)}));
          this.draft.drawWake(ctx,this,sorted,poses,1,calm());
        }
        for(const r of sorted)drawRunner(r,this.sceneTime,this.runnerX(r),this);
        drawTable(this.supplies.queue,this.sceneTime);
        drawSwapCelebration(this.swapCue,this.sceneTime);
        drawVolunteer(this.sceneTime,this.throwing,this.phase,this.celebrationTime,this.supplies.held,this.config.level,this.fever,this.swapCue);
      }
      if(this.buffered && !this.buffered.invitation && !illustrated){
        const target=this.runners.find(r=>r.id===this.buffered.id);
        if(target && !target.bibGone && this.onScreen(target)){
          ctx.save();ctx.beginPath();
          ctx.ellipse(this.runnerX(target),this.runnerY(target)+runnerVisualOffset(target),36,47,0,0,TAU);
          ctx.lineWidth=6;ctx.strokeStyle='#123445';ctx.stroke();
          ctx.lineWidth=3;ctx.strokeStyle='#75ffea';ctx.setLineDash([9,4]);ctx.stroke();ctx.restore();
        }
      }
      if(this.phase==='celebrate' && this.config.level===100){
        // Special Level 10 gag: a heroic accidental water-bottle toss and catch.
        const time=this.celebrationTime;
        if(time>.72 && time<2.42){
          const p=(time-.72)/1.70;
          const hand=volunteerHandPoint(this.config.cityIndex);
          const x=hand.x+Math.sin(p*Math.PI)*33;
          const y=hand.y-16-Math.sin(p*Math.PI)*100;
          drawSupply({type:'water',number:this.supplies.held.number},x,y,27,p*Math.PI*5,true);
          if(p>.87)fitLabel(tr('celebration.specialCatch'),hand.x,304,12,180,'#1b7c78');
        }
      }
      if (!illustrated) {
        if (this.throwing) drawThrownSupply(this.throwing,this.runners,this);
        drawFeedback(this);
      }
      if(!illustrated&&this.config.cityIndex!==1&&this.fever&&['playing','paused'].includes(this.phase)){
        drawFeverFrame(this);
        if(this.inferno)drawInfernoOverlay(this);
        // Keep every partly edge-covered runner ABOVE the decorative speech
        // frame. A tiny hair sliver or an arriving runner's bib remains visible.
        // Fever decorations never change real target geometry or hit-testing.
        for(const r of sorted){
          const sc=runnerScale(r),x=this.runnerX(r),y=r.y+runnerVisualOffset(r);
          if(y-68*sc<103 || y+56*sc>H-74 || x-30*sc<61 || x+30*sc>W-61)
            drawRunner(r,this.sceneTime,x,this);
        }
      }
      if(this.draft&&this.phase==='playing')this.draft.draw(ctx,this);
      if(this.phase==='celebrate'){
        for(let i=0;i<SnackHeat.particles(this.confetti.length);i++){const c=this.confetti[i];ctx.save();ctx.translate(c.x,c.y);ctx.rotate(this.sceneTime*2+c.twist);ctx.fillStyle=c.color;ctx.fillRect(-c.size/2,-c.size/2,c.size,c.size*.62);ctx.restore();}
        if(this.celebrationTime<2.2){
          ctx.save();ctx.translate(W/2,89);ctx.rotate(Math.sin(this.sceneTime*8)*.035);
          roundedRect(-158,-36,316,70,20,'#fff8da','#2b4a4f',3);
          fitLabel(tr(this.config.level===100?'celebration.allRaces':'celebration.stationHero'),0,-8,19,292,'#1a7775');
          fitLabel(tr('celebration.staffSuccess'),0,16,16,292,'#db7849');ctx.restore();
        }
      }
      if(this.phase==='countdown')drawCountdown(Math.max(1,Math.ceil(this.countdown/0.5)),false);
      if(this.phase==='playing' && this.goFlash>0)drawCountdown('',true);
      if(this.phase==='paused')drawPause();
    }
  }

  // All race logic above runs identically in a browser or a Node process.
  // In verification mode the only available scene data is track geometry.
  const tutorial=window.SnackTutorial;
  let tokyo=tracks;
  if(tracks)return simulateReplay;

  const canvas=$('scene'), ctx=canvas.getContext('2d',{alpha:false});
  const stage=$('sceneShell');
  tokyo = createTokyoRenderer({
    ctx, roundedRect, label, runnerScale, runnerVisualOffset, reducedMotion:calm, festivalMotion, highContrast:()=>prefs.contrast, drawThrownSupply, drawFeedback
  });
  TourModes.art=tokyo;
  TourModes.calm=calm;
  TourModes.chime=(n,hit)=>hit?audio.cardHit(n):audio.wrong();
  TourModes.choose=()=>audio.swapConfirm();
  const profile=window.SnackProfile, metrics=window.SnackMetrics.local(profile);
  const retention=window.SnackRetention.create(profile,window.SnackBuild);
  window.SnackResearch=retention;
  const competition=window.SnackCompetitionClient.create(profile,window.SnackBuild);
  window.SnackCompetition=competition.api;
  const cloud=window.SnackCloudSave=window.SnackCloud.create(profile,window.SnackBuild,()=>{
    prefs=profile.load();
    unlockedCities=prefs.unlockedCities;
    for(let i=0;i<releasedCities;i++){
      if(profile.editionRead(i))pendingNews.delete(i);
      else if(profile.editionQueued(i))pendingNews.add(i);
    }
    if(!game){reconcileCityUnlocks();renderLevelGrid();}
  });
  // A sibling tab can change player or withdraw a grant while this tab
  // still displays standings. Drop only the affected sessions immediately.
  window.addEventListener('storage',event=>{
    const change=profile.sessionChange(event.key);
    if(change==='profile'||change==='publicBoard')competition.api.disconnect();
    if(change==='profile'||change==='telemetry')retention.disconnect();
    if(change==='profile'||change==='cloudSave')cloud.disconnect();
  });
  window.addEventListener('online',cloud.flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void cloud.flush();});
  window.addEventListener('pagehide',cloud.flush);
  window.addEventListener('online',retention.flush);
  document.addEventListener('visibilitychange',retention.flush);
  dimLights=profile.reducedLights();
  let prefs=profile.load(), unlockedCities=prefs.unlockedCities, selectedCity=0, selected=1;
  let invitationOpenIndex=null;
  const pendingNews=new Set(),seenNews=new Set();
  for(let i=0;i<releasedCities;i++){
    if(illustratedCity(i)&&profile.editionQueued(i)&&!profile.editionRead(i))pendingNews.add(i);
  }
  let previewNews=null;
  let debugMode=window.SnackBuild.debug;
  const DEBUG_TAP_SEQUENCE=[1,9,8,6];
  const passwordQueue=[];
  function resetPasswordQueue(){passwordQueue.length=0;}
  function recordRaceTap(localRace){
    passwordQueue.push(localRace);
    if(passwordQueue.length>DEBUG_TAP_SEQUENCE.length)passwordQueue.shift();
    if(!debugMode && passwordQueue.length===DEBUG_TAP_SEQUENCE.length &&
        passwordQueue.every((number,i)=>number===DEBUG_TAP_SEQUENCE[i])){
      setDebugMode(true);return true;
    }
    return false;
  }
  // The world's ten city chapters are unlocked as groups of ten races.
  function availableCities(){
    return Math.min(releasedCities, debugMode ? CITIES.length : unlockedCities);
  }
  function isOpen(level){return level>=1 && level<=availableCities()*10;}
  function isWon(level){return prefs.stamps.includes(level);}
  function nextPlayable(level){
    if(debugMode)return isOpen(level+1)?level+1:null;
    const city=Math.floor((level-1)/10);
    for(let i=city*10+1;i<=city*10+10;i++)if(!isWon(i))return i;
    if(isOpen(city*10+11))return city*10+11;
    return null;
  }

  selectedCity=debugMode?4:clamp(prefs.selectedCity||0,0,availableCities()-1);
  let lastRace=profile.lastRace();
  if(!debugMode && lastRace && isOpen(lastRace))selectedCity=Math.floor((lastRace-1)/10);
  selected=!debugMode && lastRace && isOpen(lastRace)?lastRace:selectedCity*10+1;
  let game=null, prevFrame=0;
  let toastTimeout=null;

  // Motion preferences affect presentation only, never race physics.
  function syncAccessibility(){
    document.documentElement.classList.toggle('low-lights',dimLights);
    $('lightToggle').setAttribute('aria-checked',String(dimLights));
    $('contrastBtn').setAttribute('aria-pressed',String(!!prefs.contrast));
    $('contrastBtn').textContent=tr(prefs.contrast?'profile.contrastOn':'profile.contrast');
  }
  $('contrastBtn').addEventListener('click',()=>{
    prefs.contrast=!prefs.contrast;
    syncAccessibility();savePrefs();
  });
  $('lightToggle').addEventListener('click',()=>{
    dimLights=!dimLights;
    profile.setReducedLights(dimLights);
    syncAccessibility();
  });
  syncAccessibility();
  function savePrefs(){
    if(debugMode)return;
    prefs.selectedCity=selectedCity;
    prefs.unlockedCities=unlockedCities;
    const saved=profile.save(prefs);
    unlockedCities=prefs.unlockedCities;
    return saved;
  }



  const textRuler=document.createElement('canvas').getContext('2d');
  textRuler.canvas.width=textRuler.canvas.height=1;
  const labelWidths=new Map();
  const audio=new Sfx();
  const arcade=SnackArcade.mount({tokyo,profile,audio,calm,enterRaceFullscreen,drawBossFrame,
    cityName:i=>cityText(CITIES[i],'name'),refresh:renderLevelGrid});
  $('duelBtn').addEventListener('click',()=>arcade.duel(selectedCity));

  /* ---------- Draw the world ---------- */
  function drawGround(t){
    const theme=SCENE_THEMES[CITIES[game?.config?.cityIndex||0].id]||SCENE_THEMES.tokyo;
    ctx.fillStyle=theme[5];ctx.fillRect(0,0,W,H);
    drawCityDetails(t);
  }
    function drawRoad(_t){
    const city=CITIES[game?.config?.cityIndex||0],style=CITY_VISUALS[city.id]||CITY_VISUALS.tokyo;
    const left=y=>roadCenter(y)-roadHalfWidth(y);
    const right=y=>roadCenter(y)+roadHalfWidth(y);
    const laneX=(y,offset)=>roadCenter(y)+offset*roadHalfWidth(y);
    ctx.beginPath();ctx.moveTo(left(-40),-40);
    for(let y=-35;y<=750;y+=5)ctx.lineTo(left(y),y);
    for(let y=750;y>=-40;y-=5)ctx.lineTo(right(y),y);
    ctx.closePath();ctx.fillStyle=style.road;ctx.fill();
    const gradient=ctx.createLinearGradient(0,0,0,H);
    gradient.addColorStop(0,'rgba(22,61,77,.19)');
    gradient.addColorStop(.48,'rgba(255,255,241,.03)');
    gradient.addColorStop(1,'rgba(250,252,239,.12)');
    ctx.fillStyle=gradient;ctx.fill();
    for(const edge of [left,right]){
      for(let y=-40;y<740;y+=11){
        const p=clamp(y/H,0,1),w=1.7+6.8*p;
        line(edge(y),y,edge(y+12),y+12,style.edge,w+3);
        line(edge(y),y,edge(y+12),y+12,style.stripe,w);
      }
    }
    for(const offset of [-1/3,1/3]){
      let y=-30;
      while(y<760){
        const p=clamp(y/H,0,1);
        const dash=10+28*p, gap=13+33*p;
        const end=Math.min(760,y+dash);
        ctx.beginPath();
        ctx.moveTo(laneX(y,offset),y);
        for(let yy=y+4;yy<end;yy+=4)ctx.lineTo(laneX(yy,offset),yy);
        ctx.lineTo(laneX(end,offset),end);
        ctx.lineCap='round';ctx.lineWidth=1.5+3.7*p;
        ctx.strokeStyle=style.stripe;ctx.stroke();
        y+=dash+gap;
      }
    }
  }
  function drawScenery(t,cityIndex=0){
    // City-specific verge is painted below the existing road, never over runners.
  }
  function drawRunner(r,t,x,game){
    const mood=r.mood, look=r.look;
    ctx.save();
    if(r.entryFade>0)ctx.globalAlpha=.64+.36*(1-r.entryFade/.24);
    ctx.translate(x,r.y);
    if(Math.abs(r.lateralVelocity||0)>.1)ctx.rotate(clamp(r.lateralVelocity*.065,-.12,.12));
    const scale=runnerScale(r);
    const jump=runnerVisualOffset(r);
    if(jump<0){
      ctx.save();ctx.globalAlpha=.17;
      ctx.beginPath();ctx.ellipse(0,42*scale,20*scale*(1-jump/80),4.5*scale,0,0,TAU);
      ctx.fillStyle='#263b40';ctx.fill();ctx.restore();
    }
    ctx.translate(0,jump);
    ctx.scale(scale,scale);
    const stride=t*(9.5+r.speed*.035)+r.seed;
    const phase=Math.sin(stride),swing=phase*14;
    // Pronounced springy up/down steps, not a smooth sliding animation.
    const bob=-Math.abs(Math.sin(stride))*6.2;
    if(r.successes){
      ctx.save();ctx.globalAlpha=.48;
      for(let i=0;i<Math.min(4,r.successes+1);i++)line(-18-i*7,28+i*5,-22-i*9,39+i*5,'#fff5cd',2.3);
      ctx.restore();
    }
    ctx.save();ctx.translate(0,bob);
    ctx.beginPath();ctx.ellipse(0,44,23,5,0,0,TAU);ctx.fillStyle='rgba(42,61,67,.19)';ctx.fill();
    // Dynamic running legs, shoes and shorts.
    line(-12,14,-13+swing*.5,36,'#34485a',7);
    line(12,14,13-swing*.5,36,'#34485a',7);
    line(-13+swing*.5,36,-19+swing*.5,43,look.shoes,7);
    line(13-swing*.5,36,19-swing*.5,43,look.shoes,7);
    roundedRect(-22,12,44,12,6,look.shorts,'#394657',2);
    // During Fever catches, both arms shoot up and the runner jumps with joy.
    const wildCheer=r.feverCheerTimer>0;
    if(game.draft?.waving?.(r)){
      line(-20,-10,-34,-31,look.skin,9);line(-34,-31,-41,-45,look.skin,8);
      window.SnackDraft.drawGlove(ctx,{x:-17,y:-3,scale:1,
        wave:{age:game.draft.invitation.start-game.remaining,side:-1}},calm());
    }else if(wildCheer){
      line(-20,-10,-34,-31,look.skin,9);line(-34,-31,-45,-48,look.skin,8);
      circle(-46,-48,5.5,look.skin);
    }else line(-21,-11,-28-swing*.45,11,look.skin,9);
    if(mood==='happy'){
      line(20,-10,34,-26,look.skin,8);
      line(34,-26,35,-36,look.skin,8);
      roundedRect(31,-45,9,14,4,look.skin,'#514344',1.6);
      // A cartoon thumbs-up hand.
      line(34,-38,34,-50,look.skin,5);
    }else{
      line(21,-10,29+swing*.44,9,look.skin,9);
    }
    // Body shape varies independently of skin/hair.
    ctx.save();ctx.scale(look.width,1);
    roundedRect(-25,-20,50,40,13,look.shirt,'#3b4953',2.2);
    // Bright readable bib (enlarged for four-digit numbers in perspective).
    roundedRect(-30,-14,60,30,4,'#fffef7','#344457',2);
    const digitCount=String(r.number).length;
    label(r.number,0,1,digitCount===4?19:digitCount===3?22:26,'#202c38');
    ctx.restore();
    // The face is kept large and clear: eyes, brows, and mouth are animated.
    ctx.beginPath();ctx.ellipse(0,-35,19,19,0,0,TAU);ctx.fillStyle=look.skin;ctx.fill();ctx.strokeStyle='#54494b';ctx.lineWidth=2.2;ctx.stroke();
    // Hairstyle variants create a wide range of presentation, not race stereotypes.
    ctx.fillStyle=look.hair;
    const hs=look.hairStyle;
    ctx.beginPath();
    if(hs===0){ctx.arc(0,-41,19,Math.PI*1.02,Math.PI*1.98);ctx.lineTo(17,-34);ctx.lineTo(10,-48);ctx.lineTo(-12,-43);ctx.closePath();ctx.fill();}
    if(hs===1){ctx.arc(0,-38,20,Math.PI,TAU);ctx.lineTo(19,-30);ctx.lineTo(-18,-31);ctx.closePath();ctx.fill();ctx.beginPath();ctx.arc(-18,-21,8,0,TAU);ctx.arc(18,-21,8,0,TAU);ctx.fill();}
    if(hs===2){for(let i=-2;i<=2;i++)circle(i*7,-52+Math.abs(i)*3,9,look.hair);}
    if(hs===3){roundedRect(-19,-55,38,14,5,look.hair);ctx.beginPath();ctx.ellipse(12,-53,14,8,-.5,0,TAU);ctx.fill();}
    if(hs===4){ctx.beginPath();ctx.arc(0,-39,19,Math.PI,TAU);ctx.lineTo(19,-20);ctx.lineTo(12,-26);ctx.lineTo(13,-43);ctx.lineTo(-13,-43);ctx.lineTo(-16,-24);ctx.lineTo(-20,-25);ctx.closePath();ctx.fill();}
    if(hs===5){ctx.beginPath();ctx.arc(0,-44,18,Math.PI,TAU);ctx.lineTo(18,-39);ctx.lineTo(-18,-39);ctx.closePath();ctx.fill();circle(17,-40,10,look.hair);}
    if(look.headband){line(-17,-44,17,-44,'#fff6cf',4);}
    if(look.glasses){
      roundedRect(-15,-39,13,9,3,null,'#334153',1.6);roundedRect(2,-39,13,9,3,null,'#334153',1.6);line(-2,-35,2,-35,'#334153',1.5);
    }
    // Mood: playful anger, or closed smiley eyes after getting a snack.
    if(mood==='angry'){
      line(-11,-42,-4,-39,'#483b43',2.8);line(4,-39,11,-42,'#483b43',2.8);
      circle(-7,-35,2.1,'#303744');circle(7,-35,2.1,'#303744');
      ctx.strokeStyle='#a34344';ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(0,-23,6,Math.PI*1.16,Math.PI*1.84);ctx.stroke();
      label('!',20,-61,24,'#d95e51');
    }else if(mood==='happy'){
      ctx.strokeStyle='#373845';ctx.lineWidth=2.1;ctx.beginPath();ctx.arc(-7,-34,4,Math.PI*1.15,Math.PI*1.9);ctx.arc(7,-34,4,Math.PI*1.15,Math.PI*1.9);ctx.stroke();
      // Beaming open smile with rosy cheeks and two smiling eyes.
      circle(-13,-26,4,'#e68f80');circle(13,-26,4,'#e68f80');
      ctx.beginPath();ctx.arc(0,-27,9,0,Math.PI);ctx.lineTo(-9,-27);ctx.fillStyle='#a94d54';ctx.fill();ctx.lineWidth=2.1;ctx.strokeStyle='#914d49';ctx.stroke();
      if(r.cheerTimer>0)label(wildCheer?'♥♥':'♥',23,-65,wildCheer?24:21,'#ee6683');
      if(wildCheer){label('✦',-38,-65,19,'#ffdb58');label('✦',30,-79,17,'#f99ad0');}
    }else{
      circle(-7,-34,2.05,'#302f39');circle(7,-34,2.05,'#302f39');
      ctx.strokeStyle='#855b57';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(0,-27,5,0,Math.PI);ctx.stroke();
    }
    ctx.restore();ctx.restore();
  }

  function drawSupply(supply,x,y,size,rotation=0,showNumber=true,labelScale=1){
    if(!supply)return;
    ctx.save();ctx.translate(x,y);ctx.rotate(rotation);ctx.scale(size/22,size/22);
    const type=supply.type;
    if(type==='water'){
      roundedRect(-11,-15,22,32,6,'#7ed0ee','#376c90',2.2);
      roundedRect(-8,-19,16,7,2,'#2c8bad','#376c90',2);
      roundedRect(-11,-2,22,13,2,'#edf9ff',null);
      ctx.save();ctx.globalAlpha=.35;roundedRect(-7,-12,5,10,2,'#fff');ctx.restore();
    }else if(type==='banana'){
      ctx.beginPath();ctx.moveTo(-16,-11);ctx.bezierCurveTo(0,4,13,2,17,-12);ctx.bezierCurveTo(22,9,0,21,-18,-1);ctx.closePath();ctx.fillStyle='#ffdd58';ctx.fill();ctx.strokeStyle='#74613e';ctx.lineWidth=2.2;ctx.stroke();circle(17,-12,3,'#916a42');
    }else if(type==='apple'){
      circle(0,0,15,'#f17676','#9e4a46',2.2);ctx.beginPath();ctx.ellipse(6,-16,8,4,-.5,0,TAU);ctx.fillStyle='#6cba74';ctx.fill();line(0,-12,2,-22,'#7a513e',2.3);
    }else if(type==='orange'){
      circle(0,0,15,'#ffa444','#b26a35',2.2);ctx.beginPath();ctx.ellipse(5,-15,8,4,-.4,0,TAU);ctx.fillStyle='#80bb6a';ctx.fill();
    }else if(type==='bar'){
      ctx.save();ctx.rotate(-.16);roundedRect(-19,-12,38,24,4,'#bb85c6','#724875',2.2);line(-12,-9,-12,10,'#f3bfd9',2);line(13,-9,13,10,'#f3bfd9',2);ctx.restore();
    }else{
      roundedRect(-15,-16,30,33,6,'#f6d28b','#936c68',2.2);
      roundedRect(-12,-12,24,24,3,'#f29c9b',null);line(3,-17,9,-27,'#728b75',3);
    }
    if(showNumber){
      const n=String(supply.number);
      const boxW=(n.length>=3?36:30)*Math.max(1,labelScale*.78);
      const boxH=24*Math.max(1,labelScale*.72);
      roundedRect(-boxW/2,-4,boxW,boxH,6,'#fffdf3','#314351',2);
      label(n,0,5+boxH*.18,(n.length>=3?14.2:17)*labelScale,'#243449');
    }
    ctx.restore();
  }
  function drawTable(queue,t){
    ctx.save();
    // Three genuine queued supplies. Number labels sit ABOVE each drawing,
    // never over the food or bottle itself. No redundant NEXT UP caption.
    roundedRect(8,23,229,113,13,'#dca577','#6a5548',3);
    roundedRect(6,19,233,23,10,'#f8c995','#6c5a4d',3);
    roundedRect(14,40,218,89,10,'#fff0d7','#af825d',2);
    Array.from({length:3},(_,i)=>queue[i]||null).forEach((s,i)=>{
      const x=50+i*72;
      roundedRect(x-33,45,66,78,9,i===0?'#ffe6a9':'#fff6e5',i===0?'#e2a256':'#d7bb99',2);
      if(!s){
        label('↻',x,73,24,'#9b8071');
        fitLabel(tr('role.refill'),x,99,9,68,'#947a67');
        return;
      }
      // The number is a high-positioned label; the pictogram stays unobscured.
      roundedRect(x-19,47,38,24,6,'#fffdf3','#314351',1.8);
      label(String(s.number),x,60,18,'#243449');
      drawSupply(s,x,101,21,Math.sin(t*1.3+i)*.04,false);
    });
    ctx.restore();
  }
  function drawSwapCelebration(cue,t){
    if(!cue)return;
    const p=clamp(cue.age/cue.duration,0,1);
    const pop=Math.sin(Math.PI*p);
    const fade=Math.pow(1-p,.75);
    const mode=cue.mode||'normal';
    // The swap cue follows the same city-specific held supply as the volunteer.
    const hand=illustratedCity(game?.config?.cityIndex) && tokyo.ready() ? tokyo.hand(game) : volunteerHandPoint(game?.config?.cityIndex||0);
    const cx=hand.x,cy=hand.y-5*pop;
    const cold=mode==='inferno',hot=mode==='fever';
    const starColors=cold?['#fff7a0','#ff7bbd','#76ebff','#dba0ff']:
      hot?['#fff1a5','#ffd355','#ff9d46','#ff7069']:
      ['#ffca52','#fff8ae','#78d9da','#ffffff'];
    ctx.save();
    // Keep big bursts outside the finger-covered tray numbers and away
    // from most runners. No layout, character, or hitbox coordinates move.
    ctx.beginPath();ctx.rect(3,139,263,189);ctx.clip();
    // Expand a subtle aura away from the hand, without covering its digits.
    ctx.globalAlpha=(cold?.38:hot?.30:.24)*fade;
    circle(cx,cy,44+34*p,cold?'#f4a2ff':hot?'#ffb24d':'#ffe9a0');
    ctx.globalAlpha=.85*fade;
    ctx.lineWidth=cold?7:hot?5:4;
    ctx.strokeStyle=cold?'#ff64cc':hot?'#ffac3c':'#f5bf55';
    ctx.beginPath();ctx.arc(cx,cy,38+61*p,0,TAU);ctx.stroke();
    ctx.globalAlpha=.60*fade;
    ctx.strokeStyle=cold?'#93eeff':'#fff7be';
    ctx.lineWidth=cold?4:2.5;
    ctx.beginPath();ctx.arc(cx,cy,28+84*p,0,TAU);ctx.stroke();

    if(hot){
      // Fever: tall, lively orange/red flame tongues surrounding the hand.
      // Their bases and tips are separated from the readable number.
      for(let i=0;i<9;i++){
        const x=cx-49+i*12;
        const y=cy+22+Math.sin(i*2+t*9)*5;
        const rise=(30+(i%4)*11)*(.55+.55*pop);
        const sway=Math.sin(t*18+i*1.8)*8;
        ctx.save();ctx.globalAlpha=.24+.70*fade;
        ctx.beginPath();ctx.moveTo(x-7,y);
        ctx.quadraticCurveTo(x-17,y-rise*.47,x+sway,y-rise);
        ctx.quadraticCurveTo(x+17,y-rise*.52,x+8,y);
        ctx.closePath();
        ctx.fillStyle=i%3===0?'#ff633d':i%3===1?'#ff9637':'#ffca46';
        ctx.fill();
        ctx.restore();
      }
    }else if(cold){
      // Inferno: a comic-book burst and broad, separate shockwave rings.
      // The effect ends quickly and has no full-screen flash.
      ctx.save();
      ctx.globalAlpha=.56*fade;
      ctx.beginPath();
      const rays=14;
      for(let i=0;i<rays*2;i++){
        const a=-Math.PI/2+i*Math.PI/rays;
        const r=(i%2===0?78:43)*(0.65+.50*p);
        const x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r;
        if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.closePath();ctx.fillStyle='#ff86d7';ctx.fill();
      ctx.lineWidth=4;ctx.strokeStyle='#ffe96e';ctx.stroke();
      ctx.restore();
      for(let i=0;i<16;i++){
        const a=i*TAU/16-.25;
        const inner=50+8*p,outer=75+48*p+(i%3)*9;
        ctx.save();ctx.globalAlpha=.90*fade;
        ctx.strokeStyle=starColors[i%4];ctx.lineWidth=3.5+(i%3);
        line(cx+Math.cos(a)*inner,cy+Math.sin(a)*inner,
          cx+Math.cos(a)*outer,cy+Math.sin(a)*outer,ctx.strokeStyle,ctx.lineWidth);
        ctx.restore();
      }
    }

    // Big stars are shared by all three modes. Most travel outside the hand,
    // so their movement and scale draw the eye to the raised new supply.
    const count=cold?15:hot?12:10;
    for(let i=0;i<count;i++){
      const a=-Math.PI*.86+i*TAU/count+(i%2)*.17;
      const reach=40+(i%3)*10+(cold?67:hot?54:43)*p;
      const x=cx+Math.cos(a)*reach;
      const y=cy+Math.sin(a)*reach;
      ctx.save();ctx.globalAlpha=(.75+.25*Math.sin(t*23+i))*fade;
      ctx.shadowColor=starColors[i%4];ctx.shadowBlur=cold?10:7;
      const size=(cold?32:hot?29:26)+(i%4)*3;
      label(i%4===0?'★':'✦',x,y,size*(.80+.23*pop),starColors[i%4]);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawVolunteer(t,throwing,phase,celebrationTime,held,level,fever,swapCue){
    const scene=volunteerScene(game?.config?.cityIndex||0);
    const {x,y}=scene;
    ctx.save();ctx.translate(x,y);
    let jump=0,lean=0,arm=0;
    const swapP=swapCue&&!throwing?clamp(swapCue.age/swapCue.duration,0,1):1;
    const swapPulse=swapCue&&!throwing?Math.sin(Math.PI*swapP):0;
    const isDancing=phase==='celebrate';
    if(isDancing){jump=-Math.abs(Math.sin(celebrationTime*11))*21;lean=Math.sin(celebrationTime*7)*.1;arm=Math.sin(celebrationTime*12)*.3;}
    else if(throwing){
      const p=throwing.elapsed;
      const showtime=throwing.feverAtRelease;
      lean=p<.41?Math.sin(p/.41*Math.PI)*(showtime?.39:.17):0;
      arm=p<.41?Math.sin(p/.41*Math.PI)*(showtime?1.9:.9):0;
    }
    // The volunteer gives a tiny approving nod and looks towards the new snack.
    if(swapPulse>0)lean+=.065*swapPulse;
    ctx.translate(0,jump+(fever&&!throwing?-Math.abs(Math.sin(t*11))*4:0));ctx.rotate(lean);ctx.scale(VOLUNTEER_SCALE,VOLUNTEER_SCALE);
    // Thin cream separation contour behind the dark head/torso silhouette.
    // It is attached to the character, not a spotlight over runner numbers.
    ctx.save();
    ctx.beginPath();ctx.ellipse(0,-37,28,29,0,0,TAU);
    ctx.strokeStyle='#fff9eb';ctx.lineWidth=7;ctx.stroke();
    roundedRect(-28,-19,57,56,15,null,'#fff8ed',6);
    ctx.restore();
    // Ground shadow and floppy shoes.
    ctx.fillStyle='rgba(57,78,72,.19)';ctx.beginPath();ctx.ellipse(0,56-jump*.2,30,7,0,0,TAU);ctx.fill();
    const step=isDancing?Math.sin(celebrationTime*11)*8:Math.sin(t*2)*1.3;
    line(-10,28,-12+step,52,'#54667a',10);line(12,28,13-step,52,'#54667a',10);
    line(-12+step,52,-20+step,56,'#fb9c70',9);line(13-step,52,22-step,56,'#fb9c70',9);
    // Arm reaching to the table for a snack; return to neutral after pickup.
    const reaching=throwing&&throwing.elapsed>.41 && throwing.elapsed<.74;
    if(reaching){line(-21,-3,-43,14,'#e8b68d',10);line(-43,14,-41,29,'#e8b68d',9);}
    else line(-20,-3,-29,19,'#e8b68d',10);
    roundedRect(-25,-16,51,48,13,scene.shirt,'#333d4e',4.1);
    roundedRect(-14,8,28,20,4,'#fff6d9','#344254',2.8);
    fitLabel(tr('role.staff'),0,19,6.7,47,'#a05d44',6);
    // An extremely enthusiastic volunteer throwing arm.
    if(isDancing){
      line(20,-3,35,-25+Math.sin(celebrationTime*10)*4,'#e8b68d',9);
      line(35,-25,27,-41,'#e8b68d',8);
      line(-22,-3,-38,-30,'#e8b68d',8);
    }else if(throwing&&throwing.elapsed<.41){
      line(19,-5,28+arm*12,-29,'#e8b68d',9);
      line(28+arm*12,-29,36+arm*12,-49-(throwing.feverAtRelease?20:0),'#e8b68d',8);
      if(throwing.feverAtRelease){
        line(-24,-9,-45,-37,'#e8b68d',9);
        label('✦',-53,-49,21,'#f9d45a');
      }
    }else if(swapPulse>0){
      line(21,-4,36,-11-8*swapPulse,'#e8b68d',9);
      line(36,-11-8*swapPulse,34,-22-8*swapPulse,'#e8b68d',8);
    }else{
      line(21,-4,36,-11,'#e8b68d',9);
      line(36,-11,34,-22,'#e8b68d',8);
    }
    ctx.beginPath();ctx.ellipse(0,-37,24,25,0,0,TAU);ctx.fillStyle='#edbd91';ctx.fill();ctx.strokeStyle='#343b47';ctx.lineWidth=4.2;ctx.stroke();
    // Cartoon orange cap, outsized compared with the face.
    ctx.beginPath();ctx.arc(0,-43,24,Math.PI,TAU);ctx.lineTo(24,-40);ctx.lineTo(-24,-40);ctx.closePath();ctx.fillStyle='#eb6a57';ctx.fill();ctx.strokeStyle='#343b47';ctx.lineWidth=3.5;ctx.stroke();
    roundedRect(-24,-45,47,7,4,'#f89464','#343b47',2.8);
    const closed=isDancing;
    if(closed){
      ctx.beginPath();ctx.arc(-8,-33,4,Math.PI*1.13,Math.PI*1.87);ctx.arc(8,-33,4,Math.PI*1.13,Math.PI*1.87);ctx.strokeStyle='#514149';ctx.lineWidth=2.4;ctx.stroke();
    }else{circle(-8+2*swapPulse,-34,2.8,'#342f3a');circle(8+2*swapPulse,-34,2.8,'#342f3a');}
    ctx.strokeStyle='#ae554b';ctx.lineWidth=2.7;ctx.beginPath();
    if(isDancing){ctx.arc(0,-24,10,0,Math.PI);ctx.lineTo(-10,-24);ctx.fillStyle='#9e5045';ctx.fill();}
    else ctx.arc(0,-24,7,0,Math.PI);
    ctx.stroke();
    // Never show the previous number on the hand after release. The queue
    // advances on impact (.41s), before the new hand item appears (.55s).
    if(!isDancing && (!throwing||throwing.elapsed>.55)){
      if(swapPulse>0){
        // Draw the attention halo UNDER the hand's number, so the digits stay
        // crisp even during Fever/Inferno and on the smallest mobile viewport.
        ctx.save();
        ctx.globalAlpha=.32*swapPulse;
        circle(38,-26,48,'#ffe69a');
        ctx.globalAlpha=.72*swapPulse;
        ctx.strokeStyle='#e7a23b';ctx.lineWidth=3.5;
        ctx.beginPath();ctx.arc(38,-26,42+11*swapP,0,TAU);ctx.stroke();
        ctx.restore();
      }
      // The new item is ACTIVE immediately; the hand simply lifts and
      // enlarges it briefly. Rapid taps reset this same animation.
      drawSupply(held,38,-26-9*swapPulse,24*(1+.25*swapPulse),
        Math.sin(t*2)*.09+swapPulse*.06,true,2+.18*swapPulse);
      if(swapPulse>0){
        ctx.save();ctx.globalAlpha=.85*swapPulse;
        label('✦',38-54,-26-42,30,'#ffb73d');
        label('✦',38+68,-26-42,36,'#ffd35b');
        label('✧',38+66,-26+51,28,'#f6a966');
        ctx.restore();
      }
    }
    if(isDancing){
      for(let i=0;i<3;i++){
        const px=-34+i*35,py=-96-Math.abs(Math.sin(t*9+i))*18;
        label(i%2?'✦':'★',px,py,19,['#ffd35e','#ee7982','#7cc2bc'][i]);
      }
    }
    ctx.restore();
  }
  function drawThrownSupply(t,runners,game,bossTarget=null){
    if(t.hit || t.elapsed>.41)return;
    const runner=bossTarget?null:runners.find(r=>r.id===t.runnerId)||game.departing.find(r=>r.id===t.runnerId);
    if(!runner&&!bossTarget)return;
    const launch = illustratedCity(game.config.cityIndex) && tokyo.ready() ? tokyo.launch(game) : null;
    const release = launch?.time ?? 0;
    if (t.elapsed < release) return;
    const f=clamp((t.elapsed-release)/(.41-release),0,1);
    const correct=runner && (!!t.invitation||matches(t.supply.number,runner.number));
    const contact = bossTarget || (launch ? tokyo.target(game,runner,correct) : null);
    const endX = contact?.x ?? game.runnerX(runner);
    const endY = contact?.y ?? game.runnerY(runner) + runnerVisualOffset(runner) + (correct ? -12 : -38) * runnerScale(runner);
    const inferno=t.feverAtRelease&&game.inferno,fever=t.feverAtRelease&&!inferno;
    const arc=t.feverAtRelease?108:68;
    const hand=launch?.hand ?? volunteerHandPoint(game.config.cityIndex);
    // A throw back down the left lane first clears the volunteer's
    // face. The lateral offset vanishes at release and at hand contact.
    const sweep=launch && [2,3,4].includes(game.config.cityIndex) ? clamp((hand.x+75-endX)*.5,0,90) : 0;
    const point=q=>[mix(hand.x,endX,q)+sweep*Math.sin(q*Math.PI),mix(hand.y,endY,q)-Math.sin(q*Math.PI)*arc];
    const [x,y]=point(f);
    ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';
    if(t.feverAtRelease){
      ctx.beginPath();
      for(let j=0;j<=9;j++){
        const q=Math.max(0,f-.23+j*.23/9),[px,py]=point(q);
        if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
      ctx.shadowColor=inferno?'#bc77ff':'#ffc85b';ctx.shadowBlur=inferno?17:11;
      ctx.lineWidth=inferno?7:5;
      ctx.strokeStyle=inferno?'rgba(128,228,255,.65)':'rgba(255,205,99,.68)';ctx.stroke();
      ctx.shadowBlur=0;ctx.lineWidth=inferno?2.8:2;
      ctx.strokeStyle=inferno?'#ffe6b4':'#fff6db';ctx.stroke();
    }
    for(let i=t.feverAtRelease?9:3;i>=1;i--){
      const q=Math.max(0,f-i*.03),[px,py]=point(q);
      ctx.globalAlpha=(1-i/11)*(inferno?.93:fever?.76:.45);
      circle(px,py,inferno?4:fever?3:2.4,
        inferno?(i%3===0?'#ff87d9':i%2?'#ffe484':'#87dffa'):
          fever?(i%2?'#ffd763':'#fff5c9'):'#fff9d9');
    }
    ctx.restore();
    if (launch) {
      const rise=clamp(f*4,0,1);
      const flightSize=mix(launch.size,t.feverAtRelease?46:38,rise*rise*(3-2*rise));
      const size = contact ? mix(flightSize, contact.size, clamp((f - .74) / .26, 0, 1)) : flightSize;
      tokyo.item(t.supply, x, y, size, launch.angle + f * TAU);
      return;
    }
    drawSupply(t.supply,x,y,t.feverAtRelease?27:20,f*TAU*(t.feverAtRelease?3:1.5),true);
  }
  function drawFeedback(game){
    for(const fx of game.effects){
      if(!['hitBurst','feverEntry','hitRing','heavyImpact'].includes(fx.kind))drawEffect(fx);
    }
  }
  function drawEffect(f){
    if(f.kind==='volley'){
      const item=tokyo.ready()?tokyo.item:(s,x,y,size,a)=>drawSupply(s,x,y,size,a,false);
      MegaEffects.volley(ctx,f,item,calm());return;
    }
    if(calm() && ['hitBurst','heavyImpact','feverEntry','hitRing'].includes(f.kind))return;
    // Give the points their own beat before the athlete speaks.
    const delay = f.kind==='athleteReaction' && illustratedCity(game.config.cityIndex) ? .44 : 0;
    if(f.age < delay)return;
    const p=(f.age-delay)/(f.life-delay),alpha=clamp(1-p*1.2,0,1);
    ctx.save();ctx.globalAlpha=alpha;
    if(f.kind==='score'){
      const y=f.y-p*40;
      ctx.shadowColor='rgba(255,255,255,.75)';ctx.shadowBlur=5;
      const size=f.size||28,x=clamp(f.x,44,W-44),yy=Math.max(143,y);
      ctx.font="1000 "+size+"px 'Trebuchet MS',system-ui,sans-serif";
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
      ctx.strokeStyle=(game&&game.inferno)?'#302348':'#603b4d';ctx.lineWidth=5;
      ctx.strokeText(f.text,x,yy);
      label(f.text,x,yy,size,illustratedCity(game.config.cityIndex) && f.text.startsWith('+') ? '#fff2a8' : f.color);ctx.shadowBlur=0;
    }else if(f.kind==='hitRing'){
      const r=10+p*(f.tier===3?34:f.tier===2?26:19);
      ctx.beginPath();ctx.arc(f.x,f.y,r,0,TAU);ctx.lineWidth=3*(1-p)+1;
      ctx.strokeStyle=game.inferno?'#93d9ec':'#ffd97d';ctx.stroke();
    }else if(f.kind==='hitBurst'){
      // Colourful shock ring + radial rays, drawn BEFORE the runner and bib.
      const inferno=f.mode==='inferno',tier=f.tier||1;
      const r=12+p*(inferno?(tier===3?69:43):(tier===3?50:35));
      ctx.globalAlpha=alpha*(inferno?.99:.9);
      ctx.beginPath();ctx.arc(f.x,f.y,r,0,TAU);ctx.lineWidth=(inferno?6:4.5)*(1-p)+1;
      ctx.strokeStyle=inferno?'#e8d4ff':'#ffe6a0';ctx.stroke();
      const count=tier===3?16:tier===2?10:6;
      for(let i=0;i<count;i++){
        const a=i*TAU/count+i*.04;
        const d=15+r*.45,extra=(tier===3?29:tier===2?18:9)*(1-p);
        line(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d,
          f.x+Math.cos(a)*(d+extra),f.y+Math.sin(a)*(d+extra),
          inferno?(i%3===0?'#ff99da':i%2?'#ffe383':'#80e5f9'):
            (i%2?'#ffc364':'#fff4b2'),tier===3?3.9:2.7);
      }
      if(tier===3 && !dimLights){
        for(let i=0;i<12;i++){
          const a=i*TAU/12+p*.4,d=33+(i%3)*11+33*p;
          circle(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d,4.6*(1-p)+1,
            inferno?(i%2?'#f5a2e4':'#80dced'):'#ffd87c');
        }
      }
    }else if(f.kind==='spark'){
      for(let i=0;i<7;i++){
        const angle=TAU*i/7+p*.7;
        label('✦',f.x+Math.cos(angle)*p*45,f.y+Math.sin(angle)*p*38,13+p*4,i%2?'#fff7cf':'#ffd25e');
      }
    }else if(f.kind==='rays'){
      for(let i=0;i<12;i++){const angle=TAU*i/12+p*.4;line(f.x+Math.cos(angle)*18,f.y+Math.sin(angle)*18,f.x+Math.cos(angle)*(36+32*p),f.y+Math.sin(angle)*(34+31*p),i%2?'#fff7a0':'#ffcd69',4.4);}
    }else if(f.kind==='feverEntry'||f.kind==='feverEnd'){
      const inferno=f.mode==='inferno';
      const size=(inferno?34:31)+4*Math.sin(Math.PI*Math.min(1,p));
      const caption=f.textKey?tr(f.textKey):f.text;
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(Math.sin(p*22)*.08);
      const bw=inferno?216:188;
      roundedRect(-bw/2,-32,bw,64,17,inferno?'#6332a2':f.kind==='feverEntry'?'#ffe479':'#d3cee9',
        inferno?'#ffdb70':'#aa3d78',4);
      if(f.kind==='feverEntry'){
        for(let i=0;i<8;i++){
          const a=i*TAU/8;
          line(Math.cos(a)*(bw/2+6),Math.sin(a)*39,
            Math.cos(a)*(bw/2+21),Math.sin(a)*52,
            inferno?'#e8a0ff':'#ffd17c',3);
        }
      }
      fitLabel(caption,0,2,size,bw-18,inferno?'#fff1ba':f.kind==='feverEntry'?'#ad4470':'#5f4775');
      ctx.restore();
    }else if(f.kind==='jumpShout'){
      ctx.translate(f.x,f.y-p*26);
      ctx.rotate(Math.sin(p*20)*.08);
      roundedRect(-92,-23,184,43,12,'#ffe364','#d84386',4);
      fitLabel('✦ '+(f.textKey?tr(f.textKey):f.text)+' ✦',0,-1,18,163,'#a92874');
    }else if(f.kind==='heavyImpact'){
      ctx.beginPath();ctx.arc(f.x,f.y,12+38*p,0,TAU);
      ctx.strokeStyle='#ffe38b';ctx.lineWidth=4*(1-p);ctx.stroke();

      }else if(f.kind==='feverConfetti'){
      for(let i=0;i<23;i++){
        const a=TAU*(i/23),d=16+p*(48+(i%4)*15);
        ctx.save();ctx.translate(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d);ctx.rotate(p*9+i);
        ctx.fillStyle=['#fcd45d','#eb83b9','#86cae7','#aee29e'][i%4];ctx.fillRect(-4,-7,8,14);ctx.restore();
      }
    }else if(f.kind==='combo'){
      const msg=f.textKey?tr(f.textKey):f.text;
      const bw=Math.min(W-20,Math.max(130,Math.ceil(labelWidth(msg,17)+22)));
      const x=clamp(f.x,bw/2+7,W-bw/2-7),y=Math.max(159,f.y-p*31);
      roundedRect(x-bw/2,y-17,bw,33,13,'#ffe271','#d4814c',2.6);
      fitLabel(msg,x,y-1,17,bw-20,'#b65043');
    }else if(f.kind==='bonk'){
      for(let i=0;i<5;i++){
        const a=TAU*i/5;label(i%2?'★':'✴',f.x+Math.cos(a)*(13+p*25),f.y+Math.sin(a)*(12+p*25),20,'#f9de75');
      }
    }else if(f.kind==='athleteReaction'){
      // Athlete speech remains strictly in their native language, no gloss.
      const speech=f.reaction;
      const bw=Math.min(W-24,Math.max(84,Math.ceil(labelWidth(speech.text,19,900)+26)));
      const height=38,x=clamp(f.x,bw/2+9,W-bw/2-9);
      // Keep replies clear of the sloping Tokyo tabletop.
      const nearTable = illustratedCity(game.config.cityIndex) && x-bw/2 < 135 && f.y >= 224 && f.y <= 354;
      if (nearTable && f.replyY == null) {
        const speaker = game.runners.find(r=>r.id===f.runnerId);
        const roomBelow = speaker && game.runnerY(speaker) + runnerVisualOffset(speaker) - 68*runnerScale(speaker) > 377;
        f.replyY = roomBelow ? 354 : 111;
      }
      const y = nearTable ? f.replyY - p*20 : clamp(f.y-p*20,158,H-height-8);
      roundedRect(x-bw/2,y-height/2,bw,height,12,
        speech.event==='pain'?'#fff1df':'#fffbe7',
        speech.event==='pain'?'#bf6b51':'#4b7877',2.5);
      ctx.save();
      ctx.direction=/^(ar|he|fa|ur)\b/.test(speech.nativeLanguage)?'rtl':'ltr';
      fitLabel(speech.text,x,y,19,bw-24,'#355569');
      ctx.restore();
    }
    ctx.restore();
  }
  function drawFeverLights(game){
    const t=game.sceneTime,theme=SCENE_THEMES[CITIES[game.config.cityIndex].id],rm=dimLights;
    ctx.save();
    ctx.fillStyle='rgba(255,218,132,.09)';ctx.fillRect(0,138,W,H-138);
    ctx.globalCompositeOperation='screen';
    for(const side of [-1,1]){
      ctx.beginPath();
      for(let y=153;y<=650;y+=8){
        const x=roadCenter(y)+side*(roadHalfWidth(y)+4);
        if(y===153)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.globalAlpha=.4+(rm?0:.14*Math.sin(t*5));
      ctx.strokeStyle=side<0?'#ffe6a0':theme[4];ctx.lineWidth=5;
      ctx.shadowBlur=15;ctx.shadowColor='#f6b65e';ctx.stroke();ctx.shadowBlur=0;
    }
    if(!rm)for(let i=0;i<11;i++){
      const y=148+(i*49+t*43)%410,x=i%2?W-14:12;
      ctx.globalAlpha=.35+.27*Math.sin(t*3+i);
      cityPoly([[x,y-6],[x+5,y],[x,y+6],[x-5,y]],i%3===0?theme[4]:i%2?'#ffd77d':'#fff6d9');
    }
    ctx.restore();
  }
  function drawInfernoLights(game){
    const t=game.sceneTime,theme=SCENE_THEMES[CITIES[game.config.cityIndex].id],rm=dimLights;
    ctx.save();
    ctx.fillStyle='rgba(17,8,42,.145)';ctx.fillRect(0,0,W,H);
    ctx.globalCompositeOperation='screen';
    const colors=[theme[4],'#ffe88b','#80d9f6','#ef7fc1'];
    for(let i=0;i<4;i++){
      const x=37+i*103,ex=x+(rm?0:Math.sin(t*TAU/2.4+i*1.5)*130);
      const g=ctx.createLinearGradient(x,83,ex,580);
      g.addColorStop(0,colors[i]);g.addColorStop(.26,colors[i]);g.addColorStop(1,'rgba(40,20,92,0)');
      ctx.globalAlpha=rm?.13:.18+.07*Math.sin(t*2.2+i);
      ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,82);
      ctx.lineTo(ex-70,620);ctx.lineTo(ex+70,620);ctx.closePath();ctx.fill();
    }
    for(const side of [-1,1]){
      ctx.beginPath();
      for(let y=155;y<=660;y+=8){
        const x=roadCenter(y)+side*(roadHalfWidth(y)+5);
        if(y===155)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.globalAlpha=.63;ctx.strokeStyle=side<0?'#f8c96b':'#b17af3';
      ctx.lineWidth=4;ctx.shadowBlur=15;ctx.shadowColor='#c369f2';ctx.stroke();ctx.shadowBlur=0;
    }
    for(let i=0;i<12;i++){
      const x=i%2?W-12:12,y=160+i*33;
      ctx.globalAlpha=rm?.5:.55+.4*Math.sin(t*5+i);
      circle(x,y,3.3,colors[i%4]);
    }
    ctx.restore();
  }
    function drawInfernoOverlay(game){
    const t=game.sceneTime,rm=dimLights;
    ctx.save();ctx.globalCompositeOperation='screen';
    for(let i=0;i<4;i++){
      const x=i%2?W-13:13,y=i<2?169:602;
      ctx.globalAlpha=rm?.6:.57+.2*Math.sin(t*4.2+i);
      for(let j=0;j<6;j++){
        const a=j*TAU/6+(rm?0:t*.35);
        line(x+Math.cos(a)*5,y+Math.sin(a)*5,
          x+Math.cos(a)*17,y+Math.sin(a)*17,j%2?'#ffe38a':'#d685fa',3);
      }
    }
    ctx.restore();
  }
  function drawFeverFrame(game){
    const t=game.sceneTime,inferno=game.inferno,rm=dimLights;
    const theme=SCENE_THEMES[CITIES[game.config.cityIndex].id];
    const pulse=rm?1:.88+.12*Math.sin(t*TAU/(inferno?1.7:.85));
    const primary=inferno?'#ffe884':'#ffe9a3',secondary=inferno?'#b569f7':theme[4];
    ctx.save();ctx.globalAlpha=.94;ctx.shadowColor=secondary;ctx.shadowBlur=inferno?21:14;
    roundedRect(6,7,W-12,H-14,20,null,primary,(inferno?6:5)*pulse);
    ctx.shadowBlur=0;roundedRect(14,15,W-28,H-30,16,null,secondary,inferno?3.6:2.7);
    for(let side=0;side<2;side++){
      const edge=side?W-2:2,dir=side?-1:1;
      for(let i=0;i<10;i++){
        const y=155+(i*61+(rm?0:t*(inferno?78:62))%61);
        ctx.globalAlpha=.38+.19*pulse;
        cityPoly([[edge,y-15],[edge+dir*(inferno?26:22),y-4],[edge+dir*5,y+12]],
          i%3===0?primary:i%3===1?secondary:inferno?'#81e4fb':'#f8b86b');
      }
      for(let i=0;i<5;i++){
        const y=185+i*94,x=side?W-17:17;
        ctx.globalAlpha=.72;ctx.save();ctx.translate(x,y);
        if(!rm)ctx.rotate(Math.sin(t*3+i)*.11);
        ctx.fillStyle=i%2?primary:secondary;ctx.beginPath();
        for(let j=0;j<8;j++){
          const a=j*TAU/8,r=j%2?4:inferno?13:11;
          if(j===0)ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);
          else ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);
        }
        ctx.closePath();ctx.fill();ctx.restore();
      }
    }
    ctx.restore();
  }
    function drawCountdown(text,isGo){
    ctx.fillStyle=isGo?'rgba(255,236,158,.16)':'rgba(26,55,66,.24)';ctx.fillRect(0,0,W,H);
    ctx.save();ctx.translate(W/2,H/2-17);
    if(!isGo){circle(0,0,83,'#fff5c9','#304f54',5);label(text,0,6,100,'#eb7f58');}
    else {roundedRect(-125,-64,250,119,23,'#fff6ce','#4f686b',5);fitLabel(tr('game.go'),0,0,85,168,'#ec7453');}
    ctx.restore();
  }
  function drawPause(){
    ctx.fillStyle='rgba(29,49,64,.63)';ctx.fillRect(0,0,W,H);
    roundedRect(48,255,W-96,164,22,'#fff8e3','#364d57',4);
    fitLabel(tr('game.paused'),W/2,303,42,W-122,'#e87f55');fitLabel(tr('game.resume'),W/2,360,14,W-123,'#546c76');
  }

  /* ---------- User interface ---------- */
  // Unlock and notification are separate states. A win records a stamp.
  // On every entry into the level selector (including a fresh launch)
  // we check the saved stamps, then persist city access before showing
  // invitations. If the app closes before acknowledgement, the dialog returns.
  function reconcileCityUnlocks(){
    if(debugMode)return;
    const eligible=Math.min(releasedCities,progress.unlocked(prefs.stamps,unlockedCities,releasedCities));
    if(eligible>unlockedCities){
      unlockedCities=eligible;
      savePrefs();
    }
  }
  function nextPendingCityInvitation(){
    if(debugMode)return null;
    for(let index=1;index<availableCities();index++){
      if(!prefs.invitationsAcknowledged.includes(index))return index;
    }
    return null;
  }
  function showPendingCityInvitation(){
    if(!$('gameScreen').classList.contains('hidden')||$('arcade').open)return;
    const index=nextPendingCityInvitation();
    const overlay=$('cityInvitationOverlay');
    const cityIndex=debugMode?previewNews:[...pendingNews].find(i=>!profile.editionRead(i)&&i<availableCities());
    if(cityIndex!=null){
      invitationOpenIndex=null;
      overlay.classList.add('hidden');
      arcade.report(cityIndex,progress.count(prefs.stamps,cityIndex),debugMode,index!==null,()=>{
        if(debugMode)previewNews=null;
        else{
          pendingNews.delete(cityIndex);seenNews.add(cityIndex);
          profile.readEdition(cityIndex);
        }
      },showPendingCityInvitation);
      return;
    }
    if(debugMode)return;
    if(index===null){
      invitationOpenIndex=null;
      overlay.classList.add('hidden');
      return;
    }
    const city=CITIES[index];
    invitationOpenIndex=index;
    const art=$('cityInvitationPostcard');
    art.style.setProperty('--city-color',city.color);
    art.style.setProperty('--city-sky',city.sky);
    $('cityInvitationNumber').textContent=`${String(index+1).padStart(2,'0')} / 10`;
    $('cityInvitationIcon').textContent=city.icon;
    $('cityInvitationLandmark').textContent=cityText(city,'landmark');
    $('cityInvitationName').textContent=cityText(city,'name');
    $('cityInvitationSubtitle').textContent=cityText(city,'subtitle');
    const displayName=cityText(city,'name');
    const invitationCityName=I18n.locale()==='en-GB'
      ?displayName.toLowerCase().replace(/\b\w/g,ch=>ch.toUpperCase()):displayName;
    $('cityInvitationText').textContent=tr('invitation.body',{city:invitationCityName});
    $('cityInvitationVisit').textContent=tr('invitation.visit',{city:displayName});
    overlay.classList.remove('hidden');
    $('cityInvitationVisit').focus({preventScroll:true});
  }
  function acknowledgeCityInvitation(visit){
    if(invitationOpenIndex===null)return;
    const index=invitationOpenIndex;
    if(!prefs.invitationsAcknowledged.includes(index)){
      prefs.invitationsAcknowledged.push(index);
      savePrefs(); // Ack is durable; no repeat after a restart.
    }
    invitationOpenIndex=null;
    $('cityInvitationOverlay').classList.add('hidden');
    if(visit){
      selectedCity=index;
      selected=index*10+1;
      savePrefs();
      renderLevelGrid();
    }
    // If a previously played save has more than one pending city, deliver
    // all postcards one at a time, always on the selection screen.
    showPendingCityInvitation();
  }

  function recordText(value){
    if(value==null)return '—';
    return value<1000000?fullScoreText(value):shortScoreText(value);
  }
  function renderRecords(el,level,records,notice){
    el.replaceChildren();
    if(notice){
      const badge=document.createElement('b');
      badge.textContent=tr(notice);
      el.append(badge);
    }
    function add(key,value,avatar=''){
      const line=document.createElement('span'),num=document.createElement('strong');
      num.textContent=avatar+recordText(value);
      if(value!=null)num.title=fullScoreText(value);
      line.append(tr(key),num);
      el.append(line);
    }
    const top=records.device[level];
    const icon=top?document.querySelector('#avatars [value="'+top.holder+'"]').textContent+' ':'';
    add('records.mine',records.mine[level]);
    add('records.device',top?.score,icon);
    // Reserved for verified scores. Offline builds supply no world records.
    if(Number.isSafeInteger(records.world?.[level]))add('records.world',records.world[level]);
  }
  function renderLevelGrid(){
    selectedCity=clamp(selectedCity,0,availableCities()-1);
    if(!isOpen(selected))selected=selectedCity*10+1;
    const complete=LEVELS.filter(cfg=>cfg.cityIndex<releasedCities && isWon(cfg.level)).length;
    $('progressBadge').textContent=tr('city.progress',{completed:complete,total:releasedCities*10});
    $('progressBadge').setAttribute('aria-label',tr('city.progressAria',{completed:complete,total:releasedCities*10}));
    const map=$('cityMap'),previousScroll=map.childElementCount?map.scrollLeft:0;map.innerHTML='';
    map.setAttribute('data-tour-caption',tr('intro.tourFooter'));
    $('exitDebugBtn').classList.toggle('hidden',!debugMode);
    $('debugIndicator').classList.toggle('hidden',!debugMode);
    CITIES.forEach((city,idx)=>{
      const upcoming=idx>=releasedCities,open=idx<availableCities(),done=progress.count(prefs.stamps,idx),active=idx===selectedCity;
      const b=document.createElement('button');b.type='button';b.disabled=!open;
      b.className=`city-stop ${active?'chosen':''} ${open?'open':upcoming?'upcoming':'locked'} ${!upcoming && done===10?'complete':''}`;
      b.style.setProperty('--city-color',city.color);
      b.style.setProperty('--city-sky',city.sky);
      b.setAttribute('aria-label',upcoming ? cityText(city,'name') + ' · ' + tr('city.soon') : tr('city.cardAria',{city:cityText(city,'name'),index:idx+1,done,state:tr(open?'city.state.available':'city.state.locked')}));
      b.setAttribute('aria-pressed',String(active));
      const num=String(idx+1).padStart(2,'0');
      // Build the card structure once and assign localized text safely.
      b.innerHTML=`<span class="city-route-dot" aria-hidden="true">●</span>
        <span class="city-postcard"><span class="city-postmark">${num} / 10</span><span class="city-emblem"></span>
        <span class="city-skyline"></span></span>
        <span class="city-name"></span><span class="city-country"></span>
        <span class="city-status"></span>`;
      b.querySelector('.city-emblem').textContent=open||upcoming?city.icon:'🔒';
      b.querySelector('.city-skyline').textContent=cityText(city,'landmark');
      b.querySelector('.city-name').textContent=cityText(city,'name');
      b.querySelector('.city-country').textContent=open||upcoming?cityText(city,'subtitle'):tr('city.hint.locked');
      b.querySelector('.city-status').textContent=upcoming?tr('city.soon'):debugMode?tr('city.status.debug')
        :!open?tr('city.status.locked')
        :done===10?tr('city.status.complete'):tr('city.status.stamps',{done});
      if(open)b.addEventListener('click',()=>{
        selectedCity=idx;
        if(Math.floor((selected-1)/10)!==idx)selected=idx*10+1;
        savePrefs();renderLevelGrid();
        $('cityDetail').scrollIntoView({behavior:'smooth',block:'nearest'});
      });
      map.appendChild(b);
    });
    // Avoid forcing a layout of the entire page between the two menu writes.
    if(previousScroll||selectedCity){
      map.scrollLeft=previousScroll;
      const stop=map.children[selectedCity].getBoundingClientRect(),view=map.getBoundingClientRect();
      if(stop.left<view.left || stop.right>view.right)
        map.scrollLeft+=(stop.left+stop.right-view.left-view.right)/2;
    }
    const city=CITIES[selectedCity],stamps=progress.count(prefs.stamps,selectedCity);
    $('cityDetail').style.setProperty('--city-color',city.color);
    $('cityDetail').style.setProperty('--city-sky',city.sky);
    tokyo.previewStaff(selectedCity);
    $('cityDetail').classList.toggle('tokyo', illustratedCity(selectedCity));
    arcade.badge(selectedCity,stamps,debugMode);
    $('endlessBtn').title=cityText(city,'name')+' · '+tr('home.endless')+' · '+stamps+'/10';
    $('cityCaption').textContent=tr('city.chapter',{index:String(selectedCity+1).padStart(2,'0'),country:cityText(city,'country')});
    $('cityTitle').textContent=cityText(city,'name');
    $('citySubtitle').textContent=cityText(city,'subtitle');
    $('cityStamp').replaceChildren(document.createTextNode(`${stamps} / 10`),document.createElement('br'),document.createTextNode(tr('city.stamps')));
    const collecting=window.SnackBuild.options.stamps!=='rollback' && !debugMode;
    const icon=souvenirIcon(selectedCity);
    const total=progress.count(prefs.souvenirs,selectedCity);
    document.querySelector('[data-i18n="intro.pickRace"]').textContent=collecting?
      icon+' '+total+'/10 · '+tr('stamp.intro'):tr('intro.pickRace');
    $('cityEventRange').textContent=collecting?tr(selectedCity===0?'stamp.tokyo':'stamp.target'):'01 — 10';
    const records=profile.recordsByLevel();
    renderRecords($('raceRecords'),selected,records);
    const g=$('levelGrid');g.innerHTML='';
    for(let i=0;i<10;i++){
      const cfg=LEVELS[selectedCity*10+i],won=isWon(cfg.level);
      const b=document.createElement('button');b.type='button';
      b.className=`level-tile ${selected===cfg.level?'selected':''} ${won?'won':''}`;
      const collected=prefs.souvenirs.includes(cfg.level);
      const regular=prefs.regularStamps.includes(cfg.level);
      const tier=won&&!regular?progress.medal(records.mine[cfg.level]):null;
      if(tier||regular)b.classList.add(tier||'regular');
      const state=tr(tier?'stamp.'+tier:won?'city.completed':'city.notCompleted')+
        (collected?', '+tr('souvenir.'+city.id):'');
      b.setAttribute('aria-label',tr('city.raceAria',{city:cityText(CITIES[selectedCity],'name'),index:i+1,seconds:cfg.seconds,band:raceBandLabel(cfg.event),state}));
      b.setAttribute('aria-pressed',String(selected===cfg.level));
      b.innerHTML=`<span class="tile-star">${won?'★':'✦'}</span><span class="tile-name"></span><span class="tile-number">${String(i+1).padStart(2,'0')}</span><span class="tile-detail"></span>`;
      b.querySelector('.tile-name').textContent=tr('race.short.'+raceBandKey(cfg.event));
      if(tier||collected){
        const awards=b.querySelector('.tile-star');
        awards.classList.add('medal-icons');
        awards.textContent=(collected?icon:'')+(progress.medals[tier]||'');
      }
      b.querySelector('.tile-detail').textContent=tr('race.tileTime',{seconds:cfg.seconds});
      const best=records.mine[cfg.level];
      if(best!=null){
        const score=document.createElement('span');
        score.className='tile-best';
        score.textContent=best<10000?fullScoreText(best):I18n.formatNumber(best,{notation:'compact',maximumFractionDigits:1});
        b.append(score);
        b.setAttribute('aria-label',b.getAttribute('aria-label')+', '+tr('records.mine')+' '+fullScoreText(best));
      }
      b.addEventListener('click',()=>{
        selected=cfg.level;
        if(!recordRaceTap(i+1))renderLevelGrid();
      });
      g.appendChild(b);
    }
    renderSelection();
  }
  function renderSelection(){
    const cfg=LEVELS[selected-1];
    tokyo.previewTour(cfg.cityIndex);
    $('launchText').textContent=tr(!debugMode && lastRace===selected?'home.continue':'home.play');
    $('selectedTitle').textContent=tr('race.eventTitle',{event:String(cfg.event).padStart(2,'0'),city:cityText(CITIES[cfg.cityIndex],'name')});
    const matchesCount=cfg.minMatches===cfg.maxMatches?cfg.minMatches:`${cfg.minMatches}–${cfg.maxMatches}`;
    $('selectedMeta').textContent=tr('race.meta',{band:raceBandLabel(cfg.event),runners:cfg.runners,seconds:cfg.seconds,matches:matchesCount,numbers:cfg.seedKey?cfg.allowed.join('/'):'2–'+cfg.supplyMax});
  }
  function sizeScene(){
    const screen=$('gameScreen'), app=$('app');
    const result=$('resultOverlay');
    if(result.parentElement!==document.body){
      document.body.appendChild(result);
      result.classList.add('mobile-fullscreen');
    }
    const visible=window.visualViewport;
    const heightPx=visible && visible.scale===1 ? visible.height : window.innerHeight;
    if(heightPx>0)app.style.setProperty('--game-height',Math.floor(heightPx)+'px');
    if(app.classList.contains('in-game')){
      const style=getComputedStyle(screen);
      const gap=parseFloat(style.rowGap||style.gap)||0;
      const landscape=window.innerWidth>window.innerHeight && window.innerHeight<620 && window.innerWidth>=560;
      const parts=[$('guideBar'),screen.querySelector('.scoreboard'),$('comboPanel'),screen.querySelector('.game-control-strip')];
      const border=stage.offsetWidth-stage.clientWidth;
      const maxHeight=landscape?screen.clientHeight:screen.clientHeight-parts.reduce((sum,part)=>sum+part.getBoundingClientRect().height,0)-gap*3;
      const maxWidth=landscape?Math.max(1,screen.clientWidth-Math.min(300,Math.max(245,screen.clientWidth*.4))-gap):screen.clientWidth;
      // Keep the full 700-unit run visible. Only widen the road on portrait phones.
      const mobile=window.matchMedia('(orientation:portrait) and (max-width:530px)').matches;
      const height=Math.max(1,Math.floor(maxHeight-border));
      const width=Math.max(1,Math.floor(Math.min(maxWidth-border,height*W/H*(mobile?1.32:1))));
      stage.style.width=(width+border)+'px';
      stage.style.height=(Math.min(height,Math.round(width*H/W))+border)+'px';
      screen.style.setProperty('--road-width',(width+border)+'px');
    }
    nativeRatio=Math.min(window.devicePixelRatio||1,2.5);
    sizeBuffer();
  }
  // Resize immediately before painting, never between the draw and present.
  // Keep world coordinates, touch targets and the DOM HUD at their normal scale.
  let pixelRatio=0,nativeRatio=1;
  function sizeBuffer(){
    const ratio=SnackHeat.rasterRatio(nativeRatio);
    if(pixelRatio===ratio)return;
    canvas.width=Math.round(W*ratio);
    canvas.height=Math.round(H*ratio);
    pixelRatio=ratio;
  }
  // Starting a race requests fullscreen. Returning to levels retains the
  // fullscreen session; no dedicated fullscreen buttons appear in the UI.
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches
    ||navigator.standalone===true
    ||(window.matchMedia('(display-mode: fullscreen)').matches&&!fullscreenIsActive());
  function enterRaceFullscreen(){
    if(portraitBlocked()||standalone())return;
    const root=document.documentElement;
    if(document.fullscreenElement||document.webkitFullscreenElement)return;
    const request=root.requestFullscreen||root.webkitRequestFullscreen;
    if(!request)return; // Local file browsers and iOS Safari may not support it.
    try{
      const pending=request.call(root,{navigationUI:'hide'});
      if(pending&&typeof pending.catch==='function')pending.catch(()=>{});
    }catch(_){
      // Unsupported fullscreen options should not prevent starting a race.
      try{
        const pending=request.call(root);
        if(pending&&typeof pending.catch==='function')pending.catch(()=>{});
      }catch(__){}
    }
  }
  function fullscreenIsActive(){
    return !!(document.fullscreenElement||document.webkitFullscreenElement);
  }
  // Installed PWAs get a portrait preference from the manifest. For a
  // regular browser, Android can also lock portrait while fullscreen.
  // Other browsers may reject or omit this API; gameplay still works.
  function requestPortraitOrientation(){
    if(!standalone()&&!fullscreenIsActive())return;
    const orientation=window.screen&&window.screen.orientation;
    if(!orientation||typeof orientation.lock!=='function')return;
    try{
      const pending=orientation.lock('portrait');
      if(pending&&typeof pending.catch==='function')pending.catch(()=>{});
    }catch(_){}
  }
  const guideEnabled=window.SnackBuild.options.tutorial;
  let guide=null,firstSeed=null;
  function guideUI(active){
    $('gameScreen').classList.toggle('guiding',active);
    for(const id of ['guideBar','guideLayer'])$(id).classList.toggle('hidden',!active);
    $('raceHint').classList.add('hidden');
    if(!active)guide=null;
  }
  function beginGuide(){
    if(portraitBlocked() || debugMode)return;
    const build=window.SnackBuild;
    if(firstSeed===null)firstSeed=randSeed();
    $('menuScreen').classList.add('hidden');
    $('gameScreen').classList.remove('hidden');
    $('gameScreen').classList.add('tokyo');
    $('app').classList.add('in-game');
    guideUI(true);
    sizeScene();
    game=new Marathon(LEVELS[0],window.SnackRules.snapshot(1,42,build,false,build.options));
    guide=tutorial.guide(game,{tr,audio,tokyo});
    if(tokyo.ready())game.draw();
    audio.audio;
    requestAnimationFrame(sizeScene);
  }
  $('guideReplay').classList.toggle('hidden',!guideEnabled);
  $('guideReplay').onclick=()=>{
    $('howToPlayDialog').close();
    if(guideEnabled&&!debugMode){enterRaceFullscreen();beginGuide();}
  };
  $('guideExit').onclick=()=>{if(guide)showMenu();};
  $('guideNext').onclick=()=>{
    if(!guide||portraitBlocked())return;
    profile.markGuide();
    startLevel(1,true);
  };
  $('raceHint').onclick=()=>{
    if(!game?.followup||game.phase!=='playing')return;
    game.followup.helped=true;
    game.actionHint('guide.help');
    $('raceHint').classList.add('hidden');
  };
  function showMenu(){
    if(game?.phase==='settling')return;
    window.SnackGuest?.end('quit');
    guideUI(false);
    // Keep fullscreen active when returning to level selection.
    resetPasswordQueue();
    competition.abandon();
    tokyo.releaseLater();
    game=null;stage.style.transform='';stage.classList.remove('fever-active','inferno-active');$('app').classList.remove('in-game');$('gameScreen').classList.add('hidden');$('menuScreen').classList.remove('hidden');
    $('resultOverlay').classList.add('hidden');
    reconcileCityUnlocks();
    renderLevelGrid();window.scrollTo({top:0,behavior:'instant'});
    showPendingCityInvitation();
  }
  function startEndless(){
    enterRaceFullscreen();
    startLevel((selectedCity+1)*10,false,true);
    showMessage(tr(debugMode||progress.count(prefs.stamps,selectedCity)!==10?'endless.trial':'endless.hint'),2200);
  }
  $('endlessBtn').onclick=startEndless;
  function startLevel(level,firstRace=false,endless=false,ranked=false){
    if(portraitBlocked()||game?.phase==='settling'||!isOpen(level))return;
    window.SnackGuest?.end('quit');
    resetPasswordQueue();
    guideUI(false);
    stage.style.transform='';
    if(!endless){selected=level;selectedCity=Math.floor((level-1)/10);savePrefs();}
    $('menuScreen').classList.add('hidden');$('gameScreen').classList.remove('hidden');$('app').classList.add('in-game');
    $('gameScreen').classList.toggle('tokyo', illustratedCity(selectedCity));
    sizeScene();const build=window.SnackBuild;
    // Only the practice scene is unscored. The race starts with fresh state.
    const seed=firstRace ? firstSeed : randSeed();
    firstSeed=null;
    const localRules=window.SnackRules.snapshot(level,seed,build,debugMode,{...build.options,mode:endless?'practice':build.options.mode,tutorial:false});
    const rules=competition.take(localRules,firstRace,ranked);
    game=new Marathon(window.SnackRules.raceConfig(LEVELS[level-1],rules,build.options),rules,endless,false,!!window.SnackDraft&&!ranked);
    if(!debugMode)retention.start(game);
    if(rules.saveTour && profile.rememberRace(level))lastRace=level;
    if(firstRace){
      game.followup=tutorial.opening(game);
      game.syncHUD();
    }
    requestAnimationFrame(sizeScene);
    $('matchHint').textContent=tr('hud.tapRunner');
    window.scrollTo({top:0,behavior:'instant'});
    audio.audio; // Unlock audio in direct response to Start click (mobile browsers).
  }
  function updateMatchHint(hint){$('matchHint').textContent=hint;}
  function showMessage(str,duration=700){
    if(toastTimeout)clearTimeout(toastTimeout);
    const el=$('gameMessage');el.textContent=str;el.classList.add('show');
    toastTimeout=setTimeout(()=>el.classList.remove('show'),duration);
  }
  function doPrimaryResult(){
    if(!game)return;
    const action=$('resultPrimary').dataset.action;
    if(action==='passport')showMenu();
    else if(action==='next')startLevel(Number($('resultPrimary').dataset.next));
    else startLevel(game.config.level);
  }
  function setDebugMode(enabled){
    if(enabled){retention.disconnect();cloud.disconnect();competition.api.disconnect();}
    debugMode=Boolean(enabled);
    window.SnackGuest?.debug(debugMode);
    $('debugModeSelect').value='0';
    resetPasswordQueue();
    if(!debugMode){
      selectedCity=clamp(selectedCity,0,availableCities()-1);
      selected=selectedCity*10+1;
      savePrefs();
    }
    renderLevelGrid();
  }
  for(const button of document.querySelectorAll('#avatars button')){
    button.setAttribute('aria-pressed',String(button.value===profile.id));
    if(button.value===profile.id)$('profileBtn').textContent=button.textContent;
    button.addEventListener('click',()=>{
      if(button.value===profile.id)$('profiles').close();
      else{
        cloud.disconnect();competition.api.disconnect();retention.disconnect();
        if(profile.select(button.value))location.reload();
      }
    });
  }
  $('profileBtn').addEventListener('click',()=>$('profiles').showModal());
  $('clearCounts').addEventListener('click',()=>{
    if(metrics.clear())$('clearCounts').textContent=tr('profile.cleared');
    else $('profiles').close();
  });
  $('deleteProfile').addEventListener('click',()=>{
    if(!confirm(tr('profile.confirm')))return;
    cloud.disconnect();competition.api.disconnect();
    retention.revoke();
    if(profile.erase()){window.SnackGuest?.forget();location.reload();}
    else $('profiles').close();
  });
  $('languageSelect').value=I18n.locale();
  $('languageSelect').addEventListener('change',event=>{
    if(!I18n.setLocale(event.target.value))event.target.value=I18n.locale();
  });
  I18n.subscribe(()=>{
    syncAccessibility();
    $('languageSelect').value=I18n.locale();
    renderLevelGrid();
    if(invitationOpenIndex!==null)showPendingCityInvitation();
    if(game){game.syncHUD();if(game.resultsShown)game.showResults(game.phase==='celebrate');}
    updateSoundIcon();sizeScene();
  });
  window.SnackWeekly.mount(competition,{
    selected:()=>selected,
    raceName:level=>cityText(CITIES[Math.floor((level-1)/10)],'name')+' '+String((level-1)%10+1).padStart(2,'0'),
    play:level=>{
      if(debugMode||game||selected!==level||portraitBlocked()||!isOpen(level))return false;
      enterRaceFullscreen();
      startLevel(level,false,false,true);
      return true;
    }
  });
  $('howToPlayBtn').addEventListener('click',()=>$('howToPlayDialog').showModal());
  $('howToPlayClose').addEventListener('click',()=>$('howToPlayDialog').close());
  $('cityInvitationVisit').addEventListener('click',()=>acknowledgeCityInvitation(true));
  $('cityInvitationLater').addEventListener('click',()=>acknowledgeCityInvitation(false));
  $('exitDebugBtn').addEventListener('click',()=>setDebugMode(false));
  $('startBtn').addEventListener('click',()=>{
    // Already fullscreen? No redundant request. Otherwise this user click
    // supplies the transient activation required by Fullscreen API.
    enterRaceFullscreen();
    if(guideEnabled && !debugMode && selected===1 && !profile.guideSeen() &&
        !Object.keys(prefs.best).length && !profile.counters()?.races)beginGuide();
    else startLevel(selected);
  });
  $('levelsBtn').addEventListener('click',showMenu);
  $('backBtn').addEventListener('click',showMenu);
  $('retryBtn').addEventListener('click',()=>game&&startLevel(game.config.level,false,!!game.endless));
  $('resultPrimary').addEventListener('click',doPrimaryResult);
  $('megaBtn').addEventListener('click',()=>{if(!portraitBlocked())game?.startMega();});
  $('pauseBtn').addEventListener('click',()=>game&&game.pause());
  $('restartBtn').addEventListener('click',()=>game&&startLevel(game.config.level,false,!!game.endless));
  $('soundBtn').addEventListener('click',()=>{
    prefs.sound=!prefs.sound;audio.enabled=prefs.sound;savePrefs();updateSoundIcon();
  });
  function updateSoundIcon(){
    $('soundBtn').textContent=prefs.sound?'🔊':'🔇';
    const label=tr(prefs.sound?'game.soundOff':'game.soundOn');$('soundBtn').title=label;$('soundBtn').setAttribute('aria-label',label);
  }
  canvas.addEventListener('pointerdown',ev=>{
    if(!game || portraitBlocked() || (ev.isPrimary===false&&!game.mega.cast) || ev.button>0)return;
    ev.preventDefault();const bounds=canvas.getBoundingClientRect();
    if(!bounds.width || !bounds.height)return;
    const x=(ev.clientX-bounds.left)/bounds.width*W,y=(ev.clientY-bounds.top)/bounds.height*H;
    if(guide){guide.tap(x,y);return;}
    if(game.phase==='paused'){
      if(x>=48&&x<=W-48&&y>=255&&y<=419)game.pause();
      return;
    }
    if(game.trySwap(x,y))return;
    if(game.throwing && (tokyo.trayHitY(y)&&x>=17&&x<=230 ||
      tokyo.tableSlot(x,y,game.config.cityIndex)>=0))return;
    game.tryThrow(x,y);
  });
  const portraitBlocked=window.SnackPortrait.watch(window,$('portraitPrompt'),()=>{
    arcade.suspend();
    if(game && ['playing','countdown'].includes(game.phase))game.pause();
  },()=>{
    // Keep the pause screen until the player explicitly resumes.
    prevFrame=performance.now();
    sizeScene();
    requestAnimationFrame(sizeScene);
  });
  window.addEventListener('resize',sizeScene);
  if(window.visualViewport)window.visualViewport.addEventListener('resize',sizeScene);
  // Fullscreen changes the visible phone height even without a normal resize.
  for(const eventName of ['fullscreenchange','webkitfullscreenchange']){
    document.addEventListener(eventName,()=>{
      // Fullscreen pushes the document above an already-open modal in
      // Chromium. Restore the game dialog without restarting its clock.
      const modal=$('arcade');
      if(fullscreenIsActive()&&modal.open&&!portraitBlocked()){
        const focus=document.activeElement;
        modal.close();modal.showModal();
        if(modal.contains(focus))focus.focus({preventScroll:true});
      }
      requestPortraitOrientation();
      sizeScene();requestAnimationFrame(sizeScene);
    });
  }
  if(window.ResizeObserver){
    const hudObserver=new ResizeObserver(()=>{if($('app').classList.contains('in-game'))sizeScene();});
    for(const el of [document.querySelector('.scoreboard'),$('comboPanel'),document.querySelector('.game-control-strip')]){
      if(el)hudObserver.observe(el);
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&game&&(game.phase==='playing'||game.phase==='countdown'))game.pause();
    else if(!document.hidden)requestPortraitOrientation();
  });
  document.addEventListener('keydown',ev=>{
    if(portraitBlocked())return;
    if(ev.code==='Escape' &&game&&game.phase==='paused'){game.pause();}
    else if((ev.code==='Space'||ev.code==='KeyP')&&game&&['playing','paused','countdown'].includes(game.phase)){
      if(ev.target===document.body){ev.preventDefault();game.pause();}
    }
  });
  function frame(time){
    SnackHeat.sampleFrame(time-prevFrame);
    const dt=Math.min(.05,Math.max(0,(time-prevFrame)/1000));prevFrame=time;
    // Art may still be streaming when Play is tapped. Leave the countdown,
    // traffic and all simulation clocks untouched until this race is ready.
    if(game && tokyo.ready() && !portraitBlocked()){try{
      if(guide)guide.update(dt);
      else if(game.clock && !game.finished){
        const elapsed=Math.max(0,time-(game.frameTime??time))/1000;
        game.frameTime=time;
        game.advance(elapsed);
      }else game.update(dt);
      sizeBuffer();
      game.draw();
    }catch(e){console.error('Game error:',e);showMessage(tr('game.restart'),3500);game.phase='paused';}}
    requestAnimationFrame(frame);
  }
  reconcileCityUnlocks();
  renderLevelGrid();updateSoundIcon();requestPortraitOrientation();sizeScene();requestAnimationFrame(frame);
  showPendingCityInvitation();

  function simulateReplay(tape,fps){
    // The beta's local replay has a separate version. Ranked and legacy races
    // never opt in, including when verified in the headless server.
    const draftAPI=window.SnackDraft;
    const drafting=draftAPI&&[draftAPI.version,draftAPI.dynamicVersion,draftAPI.timedVersion,draftAPI.legacyVersion].includes(tape?.rulesVersion)
      ?tape.rulesVersion:false;
    const base=drafting?{...tape,rulesVersion:'medals-v1'}:tape;
    return SnackReplay.simulate(base,window.SnackBuild,(rules,opening)=>{
      const race=new Marathon(LEVELS[rules.level-1],rules,false,true,drafting);
      if(opening)race.followup=tutorial.opening(race);
      return race;
    },fps);
  }

  // Debug mode is hidden in the race-tile sequence and never persists progress.
  window.SnackDashDebug={getGame:()=>game,getPrefs:()=>({...prefs}),getUnlockedCities:()=>Math.min(releasedCities,unlockedCities),
    exportReplay:()=>game?.recorder?.export()??null,simulateReplay,
    getVolunteerScene:cityIndex=>({...volunteerScene(cityIndex),hand:volunteerHandPoint(cityIndex)}),
    getSelectedCity:()=>selectedCity,isDebug:()=>debugMode,setDebug:setDebugMode,
    getPendingInvitation:()=>invitationOpenIndex,
    getFullscreenState:fullscreenIsActive,
    reconcileCityUnlocks,showPendingCityInvitation,
    getTraffic:()=>game?{laneChanges:game.traffic.laneChanges,yields:game.traffic.yields,
      replans:game.traffic.replans,overlaps:game.traffic.overlaps(),
      runners:game.runners.map(r=>({id:r.id,y:r.y,lane:r.lane,laneIndex:r.laneIndex,
        targetLaneIndex:r.targetLaneIndex,desiredSpeed:game.traffic.speed(r),speed:r.speed,successes:r.successes}))}:null};
});
