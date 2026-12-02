/* Browser UI and semantic input bridge for any validated landscape city. */
(function(root){
  'use strict';
  root.SnackDashCreatePresentation=function(ports){
    const {W,H,$,I18n,tr,canvas,stage,previewCity,LEVELS,CITIES,cityCleared,isWon}=ports;
    const pack=root.SnackDashAssetPack,manifest=pack.manifest,scene=manifest.scene;
    const staffKey=root.SnackDashRuntime.storage.staff;
    let staff='female';
    try{if(localStorage.getItem(staffKey)==='male')staff='male'}catch(_){}
    const impactConfig=scene.impactVfx||{},impactKey=staffKey+'/ImpactIntensityV2';
    let impactIntensity=root.SnackDashVfx.intensityName(undefined,impactConfig);
    try{impactIntensity=root.SnackDashVfx.intensityName(localStorage.getItem(impactKey),impactConfig)}catch(_){}
    ports.impactIntensity=()=>impactIntensity;
    const motionKey=staffKey+'/ImpactMotionV3',flashKey=staffKey+'/ImpactFlashV3';
    let impactMotion='system',impactFlash=true;
    try{
      const saved=localStorage.getItem(motionKey);
      if(['system','on','off'].includes(saved))impactMotion=saved;
      impactFlash=localStorage.getItem(flashKey)!=='off';
    }catch(_){}
    ports.impactReducedMotion=()=>impactMotion==='off'||(impactMotion==='system'&&ports.reducedMotion());
    // Follow the OS by default. Explicit camera override plus checked flash
    // is a user opt-in. Camera off does not disable an independent flash.
    ports.impactFlashEnabled=()=>impactFlash&&(impactMotion==='on'||!ports.reducedMotion());
    const flashLayer=$('impactScreenFlash'),domCamera=impactConfig.compositor==='dom'&&!!flashLayer;
    let lastTransform='',lastOpacity=-1;
    ports.sceneBounds=()=>stage.getBoundingClientRect();
    ports.applyImpactCamera=domCamera?(x,y,alpha)=>{
      const transform=(x||y)?'translate3d('+x.toFixed(3)+'px,'+y.toFixed(3)+'px,0)':'none';
      if(transform!==lastTransform){canvas.style.transform=transform;lastTransform=transform;}
      const opacity=Math.max(0,Math.min(.56,Number(alpha)||0));
      if(opacity!==lastOpacity){
        // Root-level paint: not a child of the overflow-clipped game app.
        // Avoid a permanently promoted transparent overlay layer on mobile.
        flashLayer.style.visibility=opacity>0?'visible':'hidden';
        flashLayer.style.opacity=String(opacity);lastOpacity=opacity;
      }
      // Actual post-composition geometry; not a Canvas transform estimate.
      const a=canvas.getBoundingClientRect(),b=stage.getBoundingClientRect();
      return {x:a.left-b.left,y:a.top-b.top,flash:opacity};
    }:null;
    const clearCamera=()=>ports.applyImpactCamera?.(0,0,0);
    const render=root.SnackDashCreateRenderer(ports,pack,()=>staff);
    const sound=root.SnackDashCreateAudio(ports,pack);
    let messageText='',messageUntil=0,hintText='',lastHudSignature=null;
    const hud=root.SnackDashCreateHUD($('landscapeHud'),manifest.hud,manifest.clips,{
      W,H,tr,formatNumber:(v,options)=>I18n.formatNumber(v,options),reducedMotion:ports.reducedMotion,
      drawAsset:render.drawAsset,ready:render.ready,sceneBounds:ports.sceneBounds,
      command:name=>{if(name==='fullscreen')toggleFullscreen();else ports.command(name)}
    });
    ports.hudAnchor=hud.anchor;
    ports.visualEvent=(g,e)=>{hud.event(e,g.sceneTime*1000);sound.event(g,e)};
    function model(g){
      return {...ports.snapshot(g),'mode.label':tr('tokyo.'+render.mode(g)),
        'message.text':messageText,'message.active':performance.now()<messageUntil,'hint.text':hintText};
    }
    function reset(g){
      messageText='';messageUntil=0;hintText=tr('hud.tapRunner');lastHudSignature=null;
      clearCamera();hud.reset();render.reset(g);sound.reset(g);
    }
    const common={
      'en-GB':{'tokyo.kicker':'SNACKDASH V2 · TECHNICAL REVIEW','tokyo.subtitle':'Marathon aid station · Ten races · Three modes',
        'tokyo.staff':'Choose staff','tokyo.female':'Female','tokyo.male':'Male','tokyo.qa':'QA · non-persistent scenes','tokyo.qaActive':'QA · VIEW ONLY',
        'tokyo.debugOn':'DEBUG ON · 2/4 combo · normal speed','tokyo.debugOff':'Enable playable debug mode','tokyo.dense':'8 runners / 4-digit bibs','tokyo.rotate':'Rotate your device to landscape.','tokyo.isolated':'Preview scores, preferences and practice history are separate from the regular game.',
        'impact.intensity':'Impact intensity','impact.standard':'Standard','impact.heavy':'Heavy','impact.extreme':'Extreme','impact.reduced':'System reduced motion is on: camera shake and hitstop are disabled.', 'impact.motion':'Camera effects','impact.system':'Follow system','impact.on':'On (override system)','impact.off':'Off','impact.flash':'Inferno flash','impact.test':'Test camera shake','impact.enabled':'Camera shake and hitstop enabled.','impact.disabled':'Camera shake and hitstop disabled.','impact.override':'Camera effects enabled by your explicit choice, including checked flash.','impact.flashOff':'Full-screen flash off.',
        'tokyo.progress':'{{count}} / 10 served','tokyo.paused':'Paused','tokyo.go':'GO!','tokyo.race':'Race {{race}}',
        'debug.runners.title':'Runner selection','debug.runners.help':'Choose the appearances used in debug races, including new arrivals.',
        'debug.runners.mode':'DEBUG','debug.runners.all':'Select all','debug.runners.none':'Deselect all','debug.runners.upgraded':'Upgraded animations only',
        'debug.runners.laneChange':'Dedicated lane-change poses','debug.runners.count':'{{count}} of {{total}} selected',
        'debug.runners.open':'Runner selection · {{count}}/{{total}}','debug.runners.empty':'Select at least one runner to start.','debug.runners.done':'Done'},
      'zh-Hans':{'tokyo.kicker':'SNACKDASH V2 · 技术评审','tokyo.subtitle':'马拉松补给站 · 十场比赛 · 三种模式',
        'tokyo.staff':'选择补给员','tokyo.female':'女补给员','tokyo.male':'男补给员','tokyo.qa':'测试 · 不保存进度','tokyo.qaActive':'测试 · 仅供查看',
        'tokyo.debugOn':'DEBUG 已开启 · 2/4 连击 · 不加速','tokyo.debugOff':'开启可玩调试模式','tokyo.dense':'8 名运动员 / 四位数号码','tokyo.rotate':'请将设备旋转为横屏。','tokyo.isolated':'试玩版的成绩、设置和练习记录与正式版完全独立。',
        'impact.intensity':'打击强度','impact.standard':'标准','impact.heavy':'重击','impact.extreme':'极限','impact.reduced':'系统已启用减少动态效果：震动与卡肉已关闭。', 'impact.motion':'镜头特效','impact.system':'跟随系统','impact.on':'开启（覆盖系统）','impact.off':'关闭','impact.flash':'Inferno 全屏闪光','impact.test':'测试屏幕震动','impact.enabled':'震动及卡肉已开启。','impact.disabled':'震动及卡肉已关闭。','impact.override':'已按你的选择开启镜头特效及已勾选的闪光。','impact.flashOff':'全屏闪光已关闭。',
        'tokyo.progress':'已完成 {{count}} / 10 场','tokyo.paused':'已暂停','tokyo.go':'开始！','tokyo.race':'第 {{race}} 场',
        'debug.runners.title':'选择运动员','debug.runners.help':'选择调试比赛中出现的运动员，包括后续入场的运动员。',
        'debug.runners.mode':'调试','debug.runners.all':'全选','debug.runners.none':'取消全选','debug.runners.upgraded':'仅选择已升级动画',
        'debug.runners.laneChange':'专用变道动作','debug.runners.count':'已选择 {{count}} / {{total}} 名',
        'debug.runners.open':'选择运动员 · {{count}}/{{total}}','debug.runners.empty':'请至少选择一名运动员才能开始。','debug.runners.done':'完成'}
    };
    const select=$('languageSelect');
    for(const locale of I18n.availableLocales()){
      const base=Object.fromEntries(I18n.keys(locale.code).map(key=>[key,I18n.lookup(key,locale.code)]));
      const words=scene.labels[locale.code]||scene.labels['en-GB'];
      const cityName=ports.cityText(CITIES[previewCity],'name');
      I18n.registerLocale(locale.code,{...base,...(common[locale.code]||common['en-GB']),...(root.SnackDashRunnerReviewLabels[locale.code]||root.SnackDashRunnerReviewLabels['en-GB']),
        'app.title':'SnackDash V2 — '+words.title,'app.tagline':words.title,
        'tokyo.title':words.title,'tokyo.normal':words.normal,'tokyo.fever':words.fever,'tokyo.inferno':words.inferno,
        'help.welcome':locale.code==='zh-Hans'?'欢迎加入'+cityName+'马拉松补给站！':'Welcome to the '+cityName+' Marathon aid station!'},locale);
      const option=document.createElement('option');option.value=locale.code;option.textContent=locale.label;select.append(option);
    }
    I18n.init();
    const impactSelect=$('impactIntensity'),impactRow=$('impactSettings'),impactNotice=$('impactReducedNotice');
    if(impactSelect&&impactRow&&impactNotice){
      impactRow.classList.toggle('hidden',!impactConfig.enabled);impactSelect.value=impactIntensity;
      const motionSelect=$('impactMotion'),flashCheck=$('impactFlash'),cameraStatus=$('impactCameraStatus'),motionRow=$('impactMotionSettings'),flashRow=$('impactFlashSettings');
      motionRow.classList.toggle('hidden',!impactConfig.enabled);flashRow.classList.toggle('hidden',!impactConfig.enabled);
      motionSelect.value=impactMotion;flashCheck.checked=impactFlash;
      const updateImpactNotice=()=>{
        impactNotice.classList.toggle('hidden',!impactConfig.enabled||!ports.reducedMotion()||impactMotion!=='system');
        cameraStatus.classList.toggle('hidden',!impactConfig.enabled);
        cameraStatus.textContent=tr(ports.impactReducedMotion()?'impact.disabled':impactMotion==='on'?'impact.override':'impact.enabled')+(ports.impactFlashEnabled()?'':' '+tr('impact.flashOff'));
      };
      motionSelect.addEventListener('change',()=>{impactMotion=motionSelect.value;try{localStorage.setItem(motionKey,impactMotion)}catch(_){}updateImpactNotice()});
      flashCheck.addEventListener('change',()=>{impactFlash=flashCheck.checked;try{localStorage.setItem(flashKey,impactFlash?'on':'off')}catch(_){}updateImpactNotice()});
      I18n.subscribe(updateImpactNotice);
      impactSelect.addEventListener('change',()=>{impactIntensity=root.SnackDashVfx.intensityName(impactSelect.value,impactConfig);try{localStorage.setItem(impactKey,impactIntensity)}catch(_){}});
      const media=root.matchMedia('(prefers-reduced-motion: reduce)');
      if(media.addEventListener)media.addEventListener('change',updateImpactNotice);else if(media.addListener)media.addListener(updateImpactNotice);
      updateImpactNotice();
    }
    function staffUI(){
      $('tokyoFemale').setAttribute('aria-pressed',String(staff==='female'));
      $('tokyoMale').setAttribute('aria-pressed',String(staff==='male'));
    }
    for(const sex of ['female','male']){
      const b=$('tokyo'+sex[0].toUpperCase()+sex.slice(1));
      b.addEventListener('click',()=>{staff=sex;staffUI();try{localStorage.setItem(staffKey,staff)}catch(_){}});
    }
    staffUI();
    // A debug preference, independent of scores, practice history and RNG.
    const runnerIds=manifest.actors.runners.map(a=>a.id);
    const upgradedIds=new Set(manifest.illustratedEngine?runnerIds:manifest.runnerAnimationModule?(root.SnackDashRunnerPilot?.ids||[]):[]);
    const runnerKey=staffKey+'/DebugRunnerIdsV1';
    const runnerDialog=$('debugRunnerDialog'),runnerButton=$('debugRunnerBtn'),runnerCards=new Map();
    let chosenRunners=new Set(runnerIds),runnerDebugActive=false,pilotControls=[];
    const runnerReview=root.SnackDashCreateRunnerReview({$,tr,render,manifest});
    if(ports.debugRules){
      try{
        const saved=JSON.parse(localStorage.getItem(runnerKey));
        if(Array.isArray(saved)){
          const valid=saved.filter(id=>runnerIds.includes(id));
          // If a later art revision removes every saved ID, recover to the full cast.
          if(valid.length||!saved.length)chosenRunners=new Set(valid);
        }
      }catch(_){}
    }
    function debugRunnerIds(){return runnerIds.filter(id=>chosenRunners.has(id))}
    function updateRunnerPicker(){
      const enabled=Boolean(ports.debugRules&&ports.getDebug()),count=chosenRunners.size,total=runnerIds.length;
      runnerButton.classList.toggle('hidden',!enabled);
      runnerButton.disabled=!render.ready();
      runnerButton.textContent=tr('debug.runners.open',{count,total});
      $('debugRunnerCount').textContent=count?tr('debug.runners.count',{count,total}):tr('debug.runners.empty');
      $('debugRunnerCount').dataset.empty=String(!count);
      $('debugRunnerUpgraded').disabled=!upgradedIds.size;
      for(const [id,{card,check,mark,reviewHint,reviewButton,nameText}] of runnerCards){
        reviewHint.textContent=tr('review.open');reviewButton.setAttribute('aria-label',tr('review.title',{name:nameText}));check.setAttribute('aria-label',nameText);
        check.checked=chosenRunners.has(id);card.dataset.selected=String(check.checked);
        if(mark)mark.textContent=tr('debug.runners.laneChange');
      }
      $('startBtn').disabled=!render.ready()||(enabled&&!count);
      for(const control of pilotControls)control.classList.toggle('hidden',enabled);
      $('debugRunnerHelp').textContent=tr('review.help');
      if(!enabled){runnerReview.close();if(runnerDialog.open)runnerDialog.close();}
    }
    function chooseRunners(ids){
      chosenRunners=new Set(ids.filter(id=>runnerIds.includes(id)));
      try{localStorage.setItem(runnerKey,JSON.stringify(debugRunnerIds()))}catch(_){}
      updateRunnerPicker();
    }
    function openRunnerPicker(){
      if(ports.debugRules&&ports.getDebug()&&render.ready()&&!runnerDialog.open){
        updateRunnerPicker();runnerDialog.showModal();
      }
    }
    function buildRunnerPicker(){
      if(!ports.debugRules)return;
      const grid=$('debugRunnerGrid');
      for(const actor of manifest.actors.runners){
        const card=document.createElement('div');card.className='runner-picker-card';
        const reviewButton=document.createElement('button');reviewButton.type='button';reviewButton.className='runner-picker-review';reviewButton.dataset.reviewAthleteId=actor.id;reviewButton.setAttribute('aria-haspopup','dialog');reviewButton.setAttribute('aria-controls','runnerReviewDialog');
        const check=document.createElement('input');check.type='checkbox';check.dataset.athleteId=actor.id;
        const thumb=document.createElement('canvas');thumb.width=88;thumb.height=124;thumb.setAttribute('aria-hidden','true');
        const name=document.createElement('span');name.className='runner-picker-name';
        name.textContent=actor.id.replace(/[-_]/g,' ').replace(/([a-z])(\d)/g,'$1 $2').replace(/\b[a-z]/g,c=>c.toUpperCase());
        const nameText=name.textContent,reviewHint=document.createElement('small');reviewHint.className='runner-picker-review-hint';reviewHint.textContent=tr('review.open');name.append(reviewHint);
        const mark=upgradedIds.has(actor.id)?document.createElement('small'):null;
        if(mark){mark.className='runner-picker-mark';name.append(mark)}
        const clip=root.SnackDashAnimation.resolve(manifest.clips,actor,'normal','run','debug-picker','normal').clip;
        const key=clip.frames[0].image,sprite=pack.sprites[key];
        const [,,w,h]=sprite.rect,[sw,sh]=sprite.sourceSize,[tx,ty]=sprite.trimOffset;
        const scale=Math.min(80/w,116/h);
        render.drawAsset(thumb.getContext('2d'),key,(88-w*scale)/2-tx*scale,(124-h*scale)/2-ty*scale,sw*scale,sh*scale);
        check.addEventListener('change',()=>{
          const next=new Set(chosenRunners);if(check.checked)next.add(actor.id);else next.delete(actor.id);
          chooseRunners([...next]);
        });
        reviewButton.append(thumb,name);reviewButton.addEventListener('click',()=>runnerReview.open(actor,nameText,reviewButton));
        card.append(check,reviewButton);grid.append(card);runnerCards.set(actor.id,{card,check,mark,reviewHint,reviewButton,nameText});
      }
      updateRunnerPicker();
    }
    runnerButton.addEventListener('click',openRunnerPicker);
    $('debugRunnerAll').addEventListener('click',()=>chooseRunners(runnerIds));
    $('debugRunnerNone').addEventListener('click',()=>chooseRunners([]));
    $('debugRunnerUpgraded').addEventListener('click',()=>chooseRunners([...upgradedIds]));
    $('debugRunnerDone').addEventListener('click',()=>runnerDialog.close());
    runnerDialog.addEventListener('close',()=>runnerReview.close());
    // The loader runs after the payload is registered, so this callback is
    // installed before any page is decoded. Portraits do not wait for the
    // much larger runner and supplier atlases.
    function applyPortrait(sex){
      const node=$('tokyo'+sex[0].toUpperCase()+sex.slice(1)).querySelector('.staff-mark');
      node.style.backgroundImage='url("'+render.imageURL(manifest.ui['avatar/'+sex])+'")';
      node.classList.add('has-portrait');
    }
    ports.assetPageReady=key=>{
      for(const sex of ['female','male'])if(pack.sprites[manifest.ui['avatar/'+sex]]?.page===key)applyPortrait(sex);
    };
    const controls=[$('startBtn'),...document.querySelectorAll('[data-scene]')];
    controls.forEach(b=>b.disabled=true);
    render.loaded.then(()=>{
      controls.forEach(b=>b.disabled=false);
      if(manifest.illustratedEngine||(manifest.id==='tokyo-demo'&&root.SnackDashRunnerPilot)){
        const review=document.createElement('button');review.type='button';review.id='runnerPilotBtn';review.textContent=manifest.illustratedEngine?'Blue Integration Review · '+runnerIds.length+' full-cel athletes':'Runner animation pilot · Blue + Sakura Visor only';review.className=$('startBtn').className;
        const quiet=document.createElement('label');quiet.style.cssText='display:flex;gap:8px;align-items:center;justify-content:center;margin:6px 0;font-size:13px';const check=document.createElement('input');check.type='checkbox';check.id='pilotQuiet';quiet.append(check,document.createTextNode('Pilot: hide reaction bubbles and hit effects'));$('startBtn').insertAdjacentElement('afterend',review);review.insertAdjacentElement('afterend',quiet);pilotControls=[review,quiet];review.addEventListener('click',()=>ports.startLevel(previewCity*10+10,{pilotReview:true,seed:0x53a7,pilotHideFeedback:check.checked}));
      }
      buildRunnerPicker();
      if(ports.getDebug())openRunnerPicker();
      for(const sex of ['female','male'])applyPortrait(sex);
      if(root.SnackDashStartup)root.SnackDashStartup.ready();
      else document.documentElement.dataset.tokyoAssets='ready';
    }).catch(e=>{
      document.documentElement.dataset.tokyoAssets='error';controls.forEach(b=>b.disabled=true);
      root.SnackDashStartup?.fail(e);console.error(e);$('startBtn').textContent='Artwork failed to load';
    });
    $('playtestDebugBtn').addEventListener('click',()=>ports.setDebug(!ports.getDebug()));
    function renderMenu(){
      const grid=$('levelGrid'),first=previewCity*10+1;
      const debug=$('playtestDebugBtn');
      debug.hidden=!ports.debugRules;
      debug.setAttribute('aria-pressed',String(ports.getDebug()));
      debug.textContent=tr(ports.getDebug()?'tokyo.debugOn':'tokyo.debugOff');
      $('exitDebugBtn').classList.toggle('hidden',!ports.getDebug());
      const enabled=Boolean(ports.debugRules&&ports.getDebug());
      updateRunnerPicker();
      if(enabled&&!runnerDebugActive&&!$('menuScreen').classList.contains('hidden'))openRunnerPicker();
      runnerDebugActive=enabled;
      if(ports.getSelected()<first||ports.getSelected()>=first+10)ports.select(first);
      grid.replaceChildren();
      $('tokyoProgress').textContent=tr('tokyo.progress',{count:cityCleared(ports.getPrefs().best,previewCity)});
      for(let i=0;i<10;i++){
        const cfg=LEVELS[first-1+i],won=isWon(cfg.level),b=document.createElement('button');
        b.type='button';b.className='level-tile'+(ports.getSelected()===cfg.level?' selected':'')+(won?' won':'');
        b.dataset.race=String(cfg.event);b.setAttribute('aria-pressed',String(ports.getSelected()===cfg.level));
        b.setAttribute('aria-label',tr('tokyo.race',{race:cfg.event}));
        const number=document.createElement('strong'),time=document.createElement('small');
        number.textContent=String(cfg.event).padStart(2,'0');time.textContent=tr('race.tileTime',{seconds:cfg.seconds});
        b.append(number,time);b.addEventListener('click',()=>{ports.select(cfg.level);renderMenu()});grid.append(b);
      }
      ports.renderSelection();
    }
    // The orientation hint and race state must agree, even if the browser
    // applies CSS media queries before it dispatches the resize event.
    const orientation=root.matchMedia('(orientation: portrait)');
    function syncOrientation(game=ports.getGame()){
      const portrait=orientation.matches;
      if(portrait&&game&&['playing','countdown'].includes(game.phase)&&!game.qaFixture)game.pause();
      const app=$('app'),value=portrait?'portrait':'landscape';
      if(app.dataset.orientation!==value)app.dataset.orientation=value;
      return portrait;
    }
    if(orientation.addEventListener)orientation.addEventListener('change',()=>{syncOrientation();resize()});
    else if(orientation.addListener)orientation.addListener(()=>{syncOrientation();resize()});
    function resize(){
      syncOrientation();
      const screen=$('gameScreen'),app=$('app');
      if(app.classList.contains('in-game')){
        const style=getComputedStyle(app),padX=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight),padY=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
        const vw=Math.min(app.clientWidth,root.visualViewport?.width||innerWidth)-padX;
        const vh=Math.min(app.clientHeight,root.visualViewport?.height||innerHeight)-padY;
        const width=Math.max(1,Math.floor(Math.min(vw,vh*W/H)));
        screen.style.width=width+'px';screen.style.height=width*H/W+'px';
        stage.style.width='100%';stage.style.height='100%';
        hud.resize(width,width*H/W);
      }
      const width=screen.clientWidth||Math.min(innerWidth,W),mobile=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0;
      const maxScale=mobile?(scene.performance?.mobileCanvasScale??2):2,ratio=Math.max(.75,Math.min(maxScale,(root.devicePixelRatio||1)*width/W));
      lastHudSignature=null;
      if(canvas.width!==Math.round(W*ratio)||canvas.height!==Math.round(H*ratio)){canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio)}
      ports.setPixelRatio(canvas.width/W);
    }
    function syncHUD(g){
      const m=render.mode(g),data=model(g);
      // A simulation update and its following draw normally call syncHUD at
      // the same timestamp. Skip the duplicate DOM/layout and audio pass.
      if(scene.performance){const signature=g.sceneTime+':'+JSON.stringify(data);if(lastHudSignature===signature)return;lastHudSignature=signature}
      $('gameScreen').dataset.mode=m;$('gameScreen').dataset.qa=String(Boolean(g.qaFixture));
      hud.render(data,g.sceneTime*1000);sound.sync(g,m);
    }
    function draw(g){
      // A static non-persistent camera diagnostic advances only VFX time.
      if(g.qaFixture&&g.cameraPreviewAt!=null){
        g.impactClock=Math.max(0,(performance.now()-g.cameraPreviewAt)/1000);
        if(g.impactClock>=2)g.cameraPreviewAt=null;
      }
      syncHUD(g);render.draw(g);
    }
    function syncSound(){
      const g=ports.getGame();
      if(g)syncHUD(g);else sound.sync(null,'normal');
    }
    async function toggleFullscreen(){
      try{
        if(document.fullscreenElement||document.webkitFullscreenElement){
          const exit=document.exitFullscreen||document.webkitExitFullscreen;if(exit)await exit.call(document);
        }else{
          const el=document.documentElement,req=el.requestFullscreen||el.webkitRequestFullscreen;if(req)await req.call(el);
        }
      }catch(_){/* Landscape remains playable without fullscreen. */}
      resize();
    }
    function event(g,e){render.event(g,e)}
    function menu(){clearCamera();sound.reset(null);hud.reset();messageText='';messageUntil=0}
    function message(text,duration){messageText=text;messageUntil=performance.now()+duration}
    function hint(text){hintText=text}
    function inspect(m){
      const dense=m==='dense',fixtureMode=dense?'normal':m;
      if(!render.ready()||!['normal','fever','inferno'].includes(fixtureMode))return;
      const g=ports.createFixture(previewCity*10+(dense?10:1),0x32f11a+(dense?10:1));
      g.phase='playing';g.countdown=0;g.goFlash=0;g.combo=fixtureMode==='inferno'?10:fixtureMode==='fever'?5:0;
      g.fever=fixtureMode!=='normal';g.inferno=fixtureMode==='inferno';
      const positions=scene.fixtures[dense?'dense':'normal'],bibs=dense?[12,18,24,321,1000,72,144,156]:[12,18,24,36,72,63];
      g.runners.forEach((r,i)=>{const [y,lane]=positions[i];r.y=y;r.laneIndex=r.targetLaneIndex=lane;r.lane=ports.LANES[lane];r.artIndex=i%manifest.actors.runners.length;r.number=bibs[i];r.sway=0;r.speed=r.baseSpeed});
      g.supplies.held={number:8,type:fixtureMode==='fever'?'bar':'water',id:1};
      g.supplies.queue=[{number:12,type:'water',id:2},{number:9,type:'banana',id:3}];g.pendingSupply=false;
      reset(g);g.assertReady();g.syncHUD();resize();g.draw();
    }
    for(const b of document.querySelectorAll('[data-scene]'))b.addEventListener('click',()=>inspect(b.dataset.scene));
    const testCamera=$('impactTestBtn');testCamera.hidden=!impactConfig.enabled;testCamera.disabled=true;
    render.loaded.then(()=>{testCamera.disabled=false}).catch(()=>{});
    testCamera.addEventListener('click',()=>{
      inspect('inferno');const g=ports.getGame();if(!g?.qaFixture)return;
      render.previewImpact(g);g.cameraPreviewAt=performance.now();g.draw();
    });
    const qa=Object.freeze({
      inspect,calloutTypography:render.calloutTypography,cameraSettings:()=>({motion:impactMotion,reduced:ports.impactReducedMotion(),systemReduced:ports.reducedMotion(),flash:ports.impactFlashEnabled()}),pilotExport:render.pilotExport,lastFrame:render.lastFrame,pickAt:(x,y)=>{const g=ports.getGame();return g?render.pickRunner(g,x,y):null},targetPoints:()=>{const g=ports.getGame();return g?render.targetPoints(g):[]},trace:()=>{const g=ports.getGame();return g?{...render.trace(g),hud:hud.trace(),audio:sound.trace()}:null},
      geometry:()=>{const g=ports.getGame();return {width:W,height:H,lanes:ports.LANES.length,table:{...scene.table},slots:render.slotRects(),staff,
        hand:g?render.handPoint(g):null,staffFoot:g?render.staffContact(g).y:null,
        scaleAt:g?[render.runnerScale(g.runners[0],200),render.runnerScale(g.runners[0],400),render.runnerScale(g.runners[0],640)]:[],
        mode:g?render.mode(g):null,staffBusy:g?render.staffBusy(g):false,fixture:!!g?.qaFixture,assetsReady:render.ready(),
        schemaVersion:manifest.schemaVersion,artRevision:manifest.artRevision,sourceCommit:manifest.sourceCommit,cityId:manifest.id,
        runnerCast:manifest.actors.runners.length,runFrames:Object.values(manifest.clips).reduce((n,c)=>n+c.frames.length,0),
        staffFrames:Object.keys(manifest.clips).filter(k=>k.startsWith('staff/')).reduce((n,k)=>n+manifest.clips[k].frames.length,0),
        crowdGroups:manifest.actors.crowds.length,
        pages:Object.keys(pack.images).length,sprites:Object.keys(pack.sprites).length}}});
    root.SnackDashLandscapeQA=qa;
    root.SnackDashTokyoQA=qa; // retained test API name, not a city dependency
    return {ready:render.ready,renderMenu,resize,syncHUD,syncSound,draw,update:render.update,advanceFrozenThrow:render.advanceFrozenThrow,event,reset,menu,message,hint,debugRunnerIds,openRunnerPicker,
      roadCenter:render.roadCenter,roadHalfWidth:render.roadHalfWidth,runnerScale:render.runnerScale,trafficFootprint:render.trafficFootprint,
      populate:render.populate,visible:render.visible,pickSlot:render.pickSlot,pickRunner:render.pickRunner,handPoint:render.handPoint,staffBusy:render.staffBusy,entryBubbleCheck:render.entryBubbleCheck,
      suspended:()=>syncOrientation(),pauseHit:()=>false,
      raceStarted:g=>{syncOrientation(g);syncHUD(g)}};
  };
})(window);
