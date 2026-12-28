/* Standalone, offline side games. A single clock and a single roster drive
   the two opposite-facing views. No synthetic race or tournament result. */
(function(root){
  'use strict';
  const {Boss,Duel,DUEL_MS,bosses}=root.SnackArcadeRules;
  const t=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const el=(tag,cls,parent,text='')=>{
    const e=document.createElement(tag);
    e.className=cls;e.textContent=text;parent.append(e);return e;
  };
  const word=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  function button(parent,cls,label,fn){
    const e=el('button',cls,parent,label);
    e.type='button';e.onclick=fn;return e;
  }
  function tap(parent,cls,fn){
    // A second simultaneous finger is deliberately accepted, including on iPad.
    const e=button(parent,cls,'',ev=>{if(ev.detail===0)fn();});
    e.onpointerdown=ev=>{
      if(ev.button>0)return;
      ev.preventDefault();fn();
    };
    return e;
  }
  function canvas(parent,cls,w,h){
    const e=el('canvas',cls,parent);
    e.width=w;e.height=h;e.setAttribute('aria-hidden','true');
    return e.getContext('2d');
  }
  const bossName=city=>[
    t('Sumo Giant','相扑巨人'),t('White Tiger','黑笠白虎'),t('Clockwork Guard','皇家发条卫兵'),
    t('Berlin Bear','柏林巨熊'),t('Windmill Giant','风车木鞋巨人')
  ][city];
  const teamName=i=>i?t('Blue','蓝队'):t('Red','红队');
  const home=()=>t('Home','首页');
  const rematch=()=>t('Play again','再来一局');
  function mount({tokyo,profile,audio,calm,enterRaceFullscreen,drawBossFrame,cityName,refresh}){
    const panel=document.getElementById('arcade');
    let active=null,raf=0,loading=0,afterClose=null;
    function close(){
      root.SnackGuest?.end('quit');
      const next=afterClose;
      afterClose=null;
      cancelAnimationFrame(raf);cancelAnimationFrame(loading);active=null;
      tokyo.releaseLater();
      panel.close();panel.replaceChildren();
      next?.();
    }
    function frame(){
      if(!active)return;
      active.draw(performance.now());
      if(active?.running())raf=requestAnimationFrame(frame);
    }
    function paint(){cancelAnimationFrame(raf);frame();}
    function show(cls,title){
      cancelAnimationFrame(raf);
      panel.replaceChildren();panel.className=cls;
      panel.setAttribute('aria-label',title);
      if(!panel.open)panel.showModal();
      cancelAnimationFrame(loading);
      if(!tokyo.ready())loading=requestAnimationFrame(function retry(){
        if(!active)return;
        if(tokyo.ready()){active.loaded();paint();}
        else loading=requestAnimationFrame(retry);
      });
    }
    function suspend(){active?.pause();}
    panel.addEventListener('cancel',ev=>{ev.preventDefault();close();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
    window.addEventListener('pagehide',suspend);
    function supplies(parent,choose){
      const row=el('div','snacks',parent);
      const items=['water','banana','apple','juice'].map((type,i)=>{
        const btn=tap(row,'snack',()=>choose(i));
        const ctx=canvas(btn,'snackArt',72,72);
        const num=el('b','',btn);
        return {type,btn,ctx,num};
      });
      return {
        at:i=>items[i].btn,
        loaded:()=>items.forEach(({type,ctx})=>tokyo.drawSnack(ctx,type)),
        update:(numbers,held=null)=>items.forEach(({btn,num},i)=>{
          word(num,String(numbers[i]));
          if(held!==null)btn.setAttribute('aria-pressed',String(i===held));
        })
      };
    }

    function duel(city){
      if(!bosses[city])city=0;
      tokyo.prepare(city,'duel');
      show('duel',t('Turf War','抢人大战'));
      const match=new Duel();
      let phase='ready',origin=0,elapsed=0,lastSecond=0,animation=-1;
      const views=[];
      function start(){
        if(phase!=='ready')return;
        phase='countdown';origin=performance.now()+2000;lastSecond=0;
        for(const v of views)v.action.hidden=true;
        paint();
      }
      function pause(){
        if(phase!=='playing'&&phase!=='countdown')return;
        elapsed=phase==='countdown'?0:performance.now()-origin;
        if(elapsed>=DUEL_MS){finish();return;}
        root.SnackGuest?.pause(true);
        phase='paused';
        cancelAnimationFrame(raf);
        views.forEach(v=>v.overlay(t('Paused','已暂停'),t('Resume','继续'),()=>{
          if(phase!=='paused')return;
          root.SnackGuest?.play('duel');
          phase='playing';origin=performance.now()-elapsed;
          views.forEach(view=>view.sheet.hidden=true);paint();
        },''));
      }
      function finish(){
        if(phase==='done')return;
        root.SnackGuest?.end('done');
        phase='done';cancelAnimationFrame(raf);
        const red=match.score(0),blue=match.score(1);
        for(const v of views){
          const us=v.team?blue:red,them=v.team?red:blue;
          const result=us===them?t('Draw','平局'):teamName(us>them?v.team:1-v.team)+t(' wins!','获胜！');
          v.overlay(result,rematch(),()=>duel(city),
            teamName(v.team)+'  '+GameI18n.formatNumber(us)+'  –  '+GameI18n.formatNumber(them)+'  '+teamName(1-v.team)+t(' · Points',' · 得分'));
          word(v.time,'0');
          v.celebrate(us>them);
        }
        audio.victory();
      }
      function strike(team,index){
        if(phase!=='playing')return;
        const ms=performance.now()-origin;
        if(ms>=DUEL_MS)return finish();
        const v=views[team],side=match.sides[team];
        const {number:before,owner}=match.runners[index],n=side.slots[side.active];
        const previous=side.points;
        const answer=match.tap(team,index,ms);
        if(answer==='blocked')return;
        const r=match.runners[index];
        for(const view of views){
          if(answer==='hit'||view===v)view.react(index,team,side.active,answer,side.combo,ms,owner,side.points-previous);
        }
        if(answer==='hit'){
          animation=-1;
          const bonus=owner===null?'':owner===team?'×0.5 ':t('STEAL ×2 ','抢夺 ×2 ');
          v.message=bonus+before+(before>n?' ÷ ':' × ')+n+' = '+r.number+'  +'+(side.points-previous);
          audio.cardHit(side.combo,team);
        }else{
          const late=answer==='late';
          v.message=late?t('Too late! · Safe','慢了一步 · 不受罚'):t('Miss · Combo reset','失误 · 连击清零');
          if(late)audio.tone(376,.14,.04,'triangle');
          else audio.wrong();
        }
        v.noticeUntil=ms+950;
        sync(ms);
      }
      function createSide(team){
        const side=match.sides[team],lane=el('section','duelLane',panel);
        lane.dataset.team=team;
        const plate=canvas(lane,'arcStreet',780,1400);
        plate.scale(2,2);
        const hud=el('div','duelHud',lane);
        const score=el('strong','own',hud);
        const time=el('b','duelTime',hud,'60');
        const other=el('strong','other',hud);
        const stop=button(hud,'arcIcon pauseIcon','',pause);
        stop.setAttribute('aria-label',t('Pause','暂停'));
        const field=el('div','duelField',lane);
        const runners=match.runners.map((r,i)=>{
          const btn=tap(field,'duelRunner',()=>strike(team,i));
          const c=canvas(btn,'duelSprite',144,192);
          const bib=el('b','duelBib',btn);
          return {btn,c,bib};
        });
        const info=el('div','duelInfo',lane);
        const status=el('span','',info),combo=el('b','',info);
        const tray=supplies(lane,i=>{
          if(phase!=='playing')return;
          match.choose(team,i);tray.update(side.slots,side.active);
          audio.tone(420+i*50,.07,.026);
        });
        const fx=root.SnackHeat.create(lane,team,calm);
        const sheet=el('div','duelSheet',lane);
        const card=el('div','duelCard',sheet);
        el('small','',card,teamName(team)+'  /  '+t('TURF WAR','抢人大战'));
        const heading=el('h2','',card);
        const hint=el('p','',card);
        const actions=el('div','arcActions',card);
        button(actions,'arcAlt',home(),close);
        const action=button(actions,'arcMain','',null);
        function overlay(title,label,fn,copy){
          sheet.hidden=false;action.hidden=false;
          heading.textContent=title;hint.textContent=copy;hint.hidden=!copy;
          action.textContent=label;action.onclick=fn;
        }
        const view={team,runners,heading,time,overlay,action,sheet,noticeUntil:0,
          loaded(){
            tokyo.drawStreet(plate,city);tray.loaded();
          },
          fx,side,
          celebrate(won){
            card.animate([{transform:'translateY(15%) scale(.8)',opacity:.3},
              {transform:'translateY(-3%) scale(1.04)'},{transform:'none',opacity:1}],{duration:440});
            if(!won)return;
            for(let i=0;i<26;i++){
              const bit=el('i','duelRibbon',sheet);
              bit.style.left=(i*37%100)+'%';
              bit.style.background=['var(--mine)','#fff3a8','#fff','#f5a1ec'][i%4];
              bit.animate([{transform:'translateY(0) rotate(0)'},{transform:'translateY(115cqh) rotate(720deg)'}],
                {duration:950+i%5*210,delay:i%7*50}).onfinish=()=>bit.remove();
            }
          },
          react(i,player,held,answer,streak,ms,owner,gain){
            const actor=runners[i],mine=team===player,hit=answer==='hit';
            if(answer!=='late'){
              actor.action={ms,clip:!hit?'miss':streak>=10?'inferno':streak>=5?'fever':'catch'};
              animation=-1;
            }
            fx.toss(tray.at(held),actor.c.canvas,player,answer,streak,ms);
            if(answer!=='late')actor.c.canvas.animate([
              {transform:'none'},{transform:hit?'translateY(6%) scale(1.17,.76)':'translateX(-7%) rotate(-8deg)',offset:.13},
              {transform:hit?'translateY(-11%) scale(.92,1.13)':'translateX(7%) rotate(8deg)',offset:.45},
              {transform:'none'}],{duration:310,delay:155});

            if(hit){
              actor.bib.animate([{transform:'translate(-50%,-50%) scale(.85)'},
                {transform:'translate(-50%,-50%) scale(1.15)'},{transform:'translate(-50%,-50%)'}],
                {delay:135,duration:280});
              if(mine||owner!==player){
                const chip=mine?score:other;
                chip.animate([{transform:'scale(1)'},{transform:'scale(1.09)',filter:calm()?'none':'brightness(1.6)'},{transform:'scale(1)'}],
                  {duration:380,delay:120});
                const stolen=owner!==null&&owner!==player;
                const tag=el('strong','duelClaim',actor.btn,'+'+gain);
                if(stolen){
                  const burst=el('span','duelSteal',actor.btn,'×2');
                  burst.animate([
                    {opacity:0,transform:'scale(.3) rotate(-24deg)'},
                    {opacity:1,transform:'scale(1.25) rotate(6deg)',offset:.18},
                    {opacity:1,transform:'scale(1) rotate(-9deg)',offset:.73},
                    {opacity:0,transform:'translateY(-28%) scale(.9) rotate(-9deg)'}
                  ],{delay:125,duration:720,fill:'both'}).onfinish=()=>burst.remove();
                }
                tag.animate([{opacity:0,transform:'translateY(0)'},{opacity:1,offset:.22},
                  {opacity:1,offset:.65},{opacity:0,transform:'translateY(-65%)'}],
                  {duration:570,delay:135,fill:'both'}).onfinish=()=>tag.remove();
              }
            }
          },
          sync(ms){
            function total(node,id){
              const points=match.score(id);
              word(node,teamName(id)+'  '+points);
              node.style.fontSize=points>=1000000?'3.1cqw':points>=10000?'3.6cqw':'';
              node.title=teamName(id)+' '+GameI18n.t('hud.scorePoints',{score:GameI18n.formatNumber(points)});
              node.setAttribute('aria-label',node.title);
            }
            lane.dataset.heat=root.SnackHeat.tier(side.combo);
            total(score,team);total(other,1-team);
            word(combo,(side.combo>=5?lane.dataset.heat.toUpperCase():'COMBO')+' ×'+side.combo);
            word(status,ms<view.noticeUntil?view.message:
              t('In hand ','手持 ')+side.slots[side.active]+'  ·  '+t('Tap a runner','点选跑者'));
            for(const [i,{btn,bib}] of runners.entries()){
              const {owner,number}=match.runners[i];
              word(bib,String(number));
              btn.dataset.owner=owner===null?'':String(owner);
              btn.setAttribute('aria-label',number+' · '+(owner===null?t('Free','未占领'):teamName(owner)));
            }
            tray.update(side.slots,side.active);
          }
        };
        overlay('2','',null,t('Pick a snack and tap a matching runner. Highest score after 60s wins.',
          '选补给，点跑者。60 秒内总分高的一方获胜。'));
        return view;
      }
      function sync(ms){views.forEach(v=>v.sync(ms));}
      function draw(now){
        const ms=now-origin;
        if(!tokyo.ready())return;
        if(phase==='countdown'){
          if(ms<0){
            const digit=Math.ceil(-ms/1000);
            if(digit!==lastSecond){
              lastSecond=digit;audio.countdown(digit);
              for(const v of views){
                word(v.heading,String(digit));
                v.heading.animate([{transform:'scale(2)'},{transform:'scale(1)'}],{duration:440});
              }
            }
          }else{
            root.SnackGuest?.begin('duel');
            phase='playing';audio.go();views.forEach(v=>v.sheet.hidden=true);
          }
        }
        if(phase==='playing'){
          if(ms>=DUEL_MS)return finish();
          for(const v of views){
            word(v.time,String(Math.ceil((DUEL_MS-ms)/1000)));
            v.fx.paint(ms,v.side.combo);
            if(v.noticeUntil&&ms>=v.noticeUntil){v.noticeUntil=0;v.sync(ms);}
          }
        }
        const frame=phase!=='playing'?2:Math.floor(ms/95)%8;
        if(frame!==animation){
          animation=frame;
          for(const v of views)for(let i=0;i<7;i++){
            const actor=v.runners[i],c=actor.c;
            const action=actor.action;
            const cel=action?Math.floor((ms-action.ms)/76):8;
            if(cel>=8)actor.action=null;
            c.clearRect(0,0,144,192);
            tokyo.drawRacer(c,[0,2,4,5,7,8,10][i],(frame+3*i)%8,match.runners[i].owner,actor.action?.clip,cel);
          }
        }
      }
      views.push(createSide(0),createSide(1));
      active={draw,pause,running:()=>['countdown','playing'].includes(phase),
        loaded(){animation=-1;views.forEach(v=>v.loaded());start();}};
      enterRaceFullscreen();sync(0);
      if(tokyo.ready())active.loaded();
    }

    function boss(city,stamps,debug){
      const ranked=!debug&&stamps===10;
      tokyo.prepare(city,'boss');
      show('boss',t('Boss Rush','城市首领挑战'));
      const game=new Boss(city);
      const fighters=[
        [t('Sumo Rookie','青年相扑'),bossName(0),t('Yokozuna','横纲')],
        [t('Tiger Cub','白虎幼崽'),bossName(1),t('Tiger King','金冠白虎王')],
        [t('Royal Guard','皇家卫兵'),t('Cavalry Captain','骑兵队长'),t('Guard Commander','皇家卫队长')],
        [t('Brown Bear','棕熊'),t('Black Bear','黑熊'),t('Polar Giant','巨型北极熊')],
        [t('Clog Kid','木鞋少年'),bossName(4),t('Windmill King','风车国王')]
      ][city];
      // Wall time drives poses. The shared race clock excludes the two
      // handovers, including when paused or a frame arrives late.
      const DOWN=950,CHANGE=1650;
      const crew=city===3?null:tokyo.parade.team(city);
      let rank=0,heldTime=0,bulk=0,exchange=null;
      const bodySize=()=> (.96+rank*.14)*Math.min(1.29,Math.max(.65,Math.pow(1.08,bulk)));
      const raceTime=ms=>ms-heldTime-(exchange?Math.min(CHANGE,Math.max(0,ms-exchange.at)):0);
      const scene={bonus:true,config:{cityIndex:city},sceneTime:0,combo:0,fever:false,inferno:false,
        phase:'playing',throwing:null,swapCue:null,feverImpact:0,cheerFlash:0};
      let phase='intro',origin=0,elapsed=0,latest=null;
      const stage=el('section','bossStage',panel);
      const hud=el('div','bossHud',stage);
      const back=button(hud,'arcIcon','‹',close);
      back.setAttribute('aria-label',home());
      const name=el('div','bossName',hud);
      el('small','',name,cityName(city)+'  /  '+(ranked?'BOSS RUSH':t('PRACTICE','试玩')));
      const title=el('strong','',name);
      const clock=el('b','bossClock',hud,game.duration/1000+'s');
      const stop=button(hud,'arcIcon pauseIcon','',pause);
      stop.setAttribute('aria-label',t('Pause','暂停'));
      const progress=el('i','bossTrack',stage);
      const road=el('div','bossRoad',stage);
      const c=canvas(road,'bossCanvas',780,1400);
      c.scale(2,2);
      const tray=[0,1,2].map(i=>{
        const btn=tap(road,'bossSwap',()=>swap(i));
        btn.style.left=(14+72*i)/390*100+'%';
        return btn;
      });
      road.onpointerdown=ev=>{
        if(ev.target!==road||ev.button>0)return;
        const b=road.getBoundingClientRect();
        const slot=tokyo.tableSlot((ev.clientX-b.left)*390/b.width,(ev.clientY-b.top)*700/b.height,city);
        if(slot>=0)swap(slot);
      };
      const target=tap(road,'bossTarget',launch);
      const value=el('b','bossNumber',target,String(game.number));
      const power=el('div','bossPower',road);
      const mode=el('b','',power);
      const combo=el('span','',power);
      const footer=el('div','bossFooter',stage);
      const held=el('b','bossHeld',footer);
      const status=el('span','bossMath',footer,t('Three forms · Divide to 1','三种形态 · 分别除到 1'));
      status.setAttribute('role','status');
      const notice=el('div','bossNotice',stage);
      const heading=el('h2','',notice);
      const hint=el('p','',notice);
      const actions=el('div','arcActions',notice);
      button(actions,'arcAlt',home(),close);
      const action=button(actions,'arcMain','',null);
      function overlay(title,copy,label,fn){
        notice.hidden=false;stop.disabled=true;road.inert=true;
        heading.textContent=title;hint.textContent=copy;hint.hidden=!copy;
        action.hidden=!fn;action.textContent=label;action.onclick=fn;
      }
      function play(){
        if(!tokyo.ready())return;
        origin=performance.now()-elapsed;
        root.SnackGuest?.play('boss');
        phase='playing';notice.hidden=true;stop.disabled=false;road.inert=!!exchange;
        if(!elapsed)audio.go();
        paint();
      }
      function pause(){
        if(phase!=='playing')return;
        elapsed=performance.now()-origin;
        draw(origin+elapsed);
        if(phase!=='playing')return;
        root.SnackGuest?.pause(true);
        phase='paused';cancelAnimationFrame(raf);
        overlay(t('Paused','已暂停'),'',t('Resume','继续'),play);
      }
      function finish(){
        if(phase==='done')return;
        root.SnackGuest?.end('done');
        phase='done';cancelAnimationFrame(raf);
        const won=game.outcome==='won';
        if(won){
          audio.victory();
          if(ranked&&profile.winBoss(city)){refresh();void root.SnackCloudSave?.flush();}
        }else audio.fail();
        overlay(won?t('Boss defeated!','击败首领！'):t('The boss made it through!','首领冲过终点！'),
          t('Best combo ×','最高连击 ×')+game.maxCombo+'  ·  '+game.misses+t(' misses',' 次失误')+
          (ranked||debug?'':t(' · Practice. Clear all 10 races to save wins.',' · 试玩。本城 10 关全通后记录胜利。')),
          rematch(),()=>boss(city,stamps,debug));
      }
      function deal(){
        const [hand,...queue]=game.slots.map((number,i)=>({number,type:['water','banana','apple','juice'][i]}));
        scene.supplies={held:hand,queue};
        sync();
      }
      function sync(){
        const hand=scene.supplies.held.number;
        word(held,t('Hand ','手持 ')+hand);
        tray.forEach((btn,i)=>{
          const n=scene.supplies.queue[i].number;
          btn.dataset.number=n;
          btn.setAttribute('aria-label',t('Swap to ','换成 ')+n);
        });
        word(title,fighters[rank]+'  '+(rank+1)+'/'+game.rounds.length);
        const bib=rank===game.round?game.number:1n;
        word(value,String(bib));
        value.style.fontSize=Math.min(8,53/String(game.number).length)+'cqw';
        target.setAttribute('aria-label',t('Throw at ','投向 ')+bib);
        stage.dataset.mode=game.inferno?'inferno':game.fever?'fever':'normal';
        word(mode,game.inferno?'INFERNO':game.fever?'FEVER':t('BONUS','奖励关'));
        word(combo,'COMBO ×'+game.combo);
        Object.assign(scene,{fever:game.fever,inferno:game.inferno,combo:game.combo});
      }
      function swap(i){
        if(phase!=='playing'||exchange||scene.throwing&&!scene.throwing.hit)return;
        const hand=scene.supplies;
        [hand.held,hand.queue[i]]=[hand.queue[i],hand.held];
        scene.throwing=null;
        scene.swapCue={start:performance.now()-origin,age:0,duration:.45};
        audio.swapConfirm();sync();
      }
      function launch(){
        if(phase!=='playing'||exchange||scene.throwing)return;
        const at=performance.now()-origin;
        if(game.advance(raceTime(at)))return finish();
        scene.swapCue=null;
        scene.throwing={supply:scene.supplies.held,elapsed:0,at,hit:false,feverAtRelease:game.fever};
        audio.throw();
      }
      function impact(shot){
        // A toss committed before the line always lands, even on the last frame.
        const result=game.tap(game.slots.indexOf(shot.supply.number),raceTime(shot.at));
        shot.hit=true;
        latest={...result,at:shot.at+410};
        const {hit,before,n,after}=latest;
        bulk+=hit?-1:1;
        crew?.impact(latest.at,hit,after===1n,game.outcome==='won');
        word(status,before+(hit?' ÷ ':' × ')+n+' = '+after+(after===1n?'  K.O.!':''));
        status.style.fontSize=Math.min(4.8,99/status.textContent.length)+'cqw';
        footer.dataset.hit=String(hit);
        if(!hit)audio.wrong();
        else if(game.combo===10)audio.infernoStart();
        else if(game.combo===5)audio.feverStart();
        else if(game.fever)audio.feverHit(game.combo);
        else audio.correct();
        if(after===1n){
          exchange={at:latest.at,small:bodySize()};
          road.inert=true;
          audio.tone(98,.25,.055,'triangle');
          if(game.outcome==='won'){
            phase='victory';elapsed=latest.at;stop.disabled=true;
          }
          sync();
        }else deal();
      }
      function draw(now){
        const ms=phase==='intro'?0:phase==='paused'?elapsed:now-origin;
        const shot=scene.throwing;
        if(shot){
          shot.elapsed=(ms-shot.at)/1000;
          if(!shot.hit&&shot.elapsed>=.41)impact(shot);
          if(shot.elapsed>=.68)scene.throwing=null;
        }
        if(scene.swapCue){
          scene.swapCue.age=(ms-scene.swapCue.start)/1000;
          if(scene.swapCue.age>=scene.swapCue.duration)scene.swapCue=null;
        }
        const race=raceTime(ms);
        const since=exchange?ms-exchange.at:0;
        if(exchange&&phase!=='victory'&&since>=DOWN&&rank!==game.round){
          rank=game.round;bulk=0;latest=null;
          deal();word(status,t('Revived · ','原地复活 · ')+fighters[rank]);
        }
        if(exchange&&phase!=='victory'&&since>=CHANGE){
          heldTime+=CHANGE;exchange=null;road.inert=false;
        }
        const down=!!exchange&&(phase==='victory'||since<DOWN);
        const rising=!!exchange&&!down;
        const distance=Math.min(1,race/game.duration);
        const rise=rising?(since-DOWN)/(CHANGE-DOWN):1;
        const lift=rise*rise*(3-2*rise);
        const age=latest?ms-latest.at:Infinity;
        scene.sceneTime=ms*.001;
        scene.feverImpact=Math.max(0,.55-age/1000);
        scene.cheerFlash=latest?.hit?scene.feverImpact:0;
        progress.style.setProperty('--left',100*(1-distance)+'%');
        word(clock,Math.ceil((1-distance)*game.duration/1000)+'s');
        const still=calm();
        // Freeze the foot position and gait while the crowd lifts the puppet.
        // Spectators and the recovery action still use the pausable scene clock.
        const time=race*.001;
        scene.motionTime=scene.sceneTime;
        scene.knockout=down?Math.min(1,since/DOWN):0;
        scene.crowd=down?0:latest&&!latest.hit?-scene.feverImpact:scene.cheerFlash;
        const stride=root.SnackBossArt.stride(city,time);
        const q=Math.min(1,age/340);
        const change=latest?(latest.hit?-1:1):0;
        const size=rising?exchange.small+(bodySize()-exchange.small)*lift:
          (.96+rank*.14)*Math.min(1.29,Math.max(.65,Math.pow(1.08,bulk-change*(1-q)**3)));
        const travel=.17+.83*distance;
        const action=down?'ko':rising?'revive':age<340?'impact':'run';
        if(stage.dataset.action!==action)stage.dataset.action=action;
        drawBossFrame(c,scene,travel,(ctx,x,y,depth)=>{
          const scale=Math.min(1.28,Math.min((y-73)/225,.41+.62*depth)*size,(y-68)/222);
          const jump=Math.sin(Math.PI*q);
          const recoil=jump*(latest?.hit?1:-.4);
          const fall=down?Math.min(1,Math.max(0,(age-110)/430)):0;
          const collapse=rising?1-lift:fall*fall*(3-2*fall);
          const fade=phase==='victory'?Math.max(0,Math.min(1,(DOWN-age)/200)):1;
          const pins=crew?{}:null;
          const top=y-216*scale;
          const at=(v,extent)=>100*v/extent+'%';
          target.style.left=at(x,390);
          target.style.top=at(top,700);
          target.style.width=at(Math.max(78,173*scale),390);
          target.style.height=at(y-top+42,700);
          ctx.save();
          ctx.translate(x,y);ctx.scale(scale,scale);
          ctx.globalAlpha=fade;
          ctx.fillStyle='#17173469';ctx.beginPath();ctx.ellipse(0,0,67,11,0,0,Math.PI*2);ctx.fill();
          if(!still&&!exchange){
            const step=stride/Math.PI,p=step%1;
            const side=Math.floor(step)%2?1:-1;
            ctx.save();
            ctx.translate(side*(city===0?36:24),0);
            ctx.globalAlpha=(1-p)**2;
            ctx.strokeStyle='#fff3cc';ctx.lineWidth=4;ctx.beginPath();
            ctx.ellipse(0,0,18+p*49,4+p*14,0,0,Math.PI*2);ctx.stroke();
            ctx.fillStyle='#fff3cc';
            for(let i=-2;i<=2;i++){
              ctx.beginPath();ctx.arc(i*(13+p*12),-7-18*p+(i%2)*5,4+8*p,0,Math.PI*2);ctx.fill();
            }
            ctx.restore();
          }
          ctx.save();
          // Knees buckle before the shoulder lands. Keep the impact near
          // the lane centre, clear of the stationary number and the tray.
          const tilt=crew?collapse*1.37:0;
          const settle=rising?Math.sin(rise*Math.PI*3)*rise*(1-rise)*.33:0;
          ctx.translate(-69*Math.sin(tilt),-22*recoil-(crew?40*collapse:0));
          ctx.rotate(recoil*.13+tilt+settle);
          ctx.scale(1-.13*recoil,1+.08*recoil);
          // Blend markings and headwear while the body is still low.
          if(rising&&rise<.25){
            root.SnackBossArt(ctx,city,time,false,rank-1,collapse,0);
            ctx.globalAlpha=4*rise;
          }
          root.SnackBossArt(ctx,city,time,latest&&!latest.hit&&age<640,rank,collapse,latest?.hit?jump:0,pins);
          ctx.restore();
          if(rising&&!still){
            ctx.save();
            ctx.globalAlpha=Math.sin(Math.PI*rise);
            ctx.strokeStyle='#ffec83';ctx.lineWidth=4;
            ctx.beginPath();ctx.ellipse(0,-8-148*lift,80+22*rise,14,0,0,Math.PI*2);ctx.stroke();
            ctx.fillStyle='#fff6bb';
            for(let i=0;i<14;i++){
              const a=i*2.4+rise;
              ctx.fillRect(96*Math.sin(a),-20-155*lift+Math.cos(a)*18,4,9);
            }
            ctx.restore();
          }
          if(down){
            ctx.save();
            ctx.translate(0,-153);
            if(!still)ctx.rotate(-.12);
            ctx.lineJoin='round';ctx.textAlign='center';ctx.font='1000 45px system-ui';
            ctx.strokeStyle='#36162e';ctx.lineWidth=10;ctx.strokeText('K.O.!',0,0);
            ctx.fillStyle='#ffef75';ctx.fillText('K.O.!',0,0);
            if(!still)for(let i=0;i<5;i++){
              const a=i*1.257+age*.007;
              ctx.save();ctx.translate(Math.sin(a)*79,52+Math.cos(a)*23);
              ctx.beginPath();
              for(let j=0;j<10;j++){
                const r=j%2?5:12;
                ctx.lineTo(Math.sin(j*Math.PI/5)*r,-Math.cos(j*Math.PI/5)*r);
              }
              ctx.closePath();ctx.lineWidth=2;ctx.stroke();ctx.fill();ctx.restore();
            }
            ctx.restore();
          }
          if(age<430&&!still){
            ctx.translate(0,-106);
            ctx.globalAlpha=1-age/430;
            ctx.strokeStyle=latest.hit?'#fff8b3':'#ff646c';ctx.lineWidth=6;
            ctx.beginPath();ctx.arc(0,0,27+age*.24,0,Math.PI*2);ctx.stroke();
            ctx.fillStyle=ctx.strokeStyle;
            for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.fillRect(-3,39+age*.2,6,18);}
          }
          ctx.restore();
          if(crew){
            crew.paint(ctx,ms,x,y,depth,pins,collapse,still);
            const count=String(crew.count(ms));
            if(stage.dataset.crew!==count)stage.dataset.crew=count;
          }
          return {x,y:y-106*scale,size:26};
        });
        if((phase==='playing'&&(!shot||shot.hit)&&game.advance(race))||(phase==='victory'&&age>=1250))finish();
      }
      deal();
      notice.hidden=true;
      enterRaceFullscreen();
      active={draw,pause,running:()=>['playing','victory'].includes(phase),
        loaded(){if(phase==='intro')play();}};
      active.loaded();
    }
    // A report and its optional race share one modal. Only leaving it
    // advances the passport, including Escape, replay and the HUD back button.
    function report(city,stamps,debug,invited,onRead,onExit){
      const stories=[
        [t('Sumo takes over Tokyo!', '相扑节，巨人上街啦！'),
          t('Lanterns are lit and the crowd is waving fans. The Sumo Giant has joined the race. Can you shrink him before the finish?',
            '灯笼亮起，街边的观众摇着团扇。相扑巨人也冲上了跑道！快在终点前把他变小。')],
        [t('A tiger in the lantern parade!', '白虎闯进汉江灯会！'),
          t('Drums ring out along the Han. A white tiger in a black hat is racing the lantern parade to the finish line.',
            '汉江边鼓声响起，黑笠白虎从灯彩间跃出，正要抢在巡游队伍前冲线！')],
        [t('The guard won’t stop!', '发条卫兵停不下来！'),
          t('A runaway clockwork guard has broken ranks on Regent Street. The marching band is playing double time to keep up!',
            '摄政街换岗仪式上，皇家卫兵的发条拧过了头。乐队快把鼓敲破了，也追不上他！')],
        [t('Bear on the loose!', '巨熊闯入柏林！'),
          t('A bear has charged through the Brandenburg Gate. Police have closed the road and waved the crowd to safety. Your turn!',
            '巨熊冲过勃兰登堡门！警察正封锁路口，疏散围观人群。快用补给拦住它！')],
        [t('Giant clogs shake the bridge!', '木鞋巨人震动花桥！'),
          t('A gust caught the sails of the Windmill Giant. Now he’s clomping over the canal bridge, scattering tulips in his wake!',
            '一阵大风吹动了木鞋巨人背上的风车。他踏上运河吊桥，花车上的郁金香被震得漫天飞舞！')]
      ];
      const [headline,body]=stories[city];
      tokyo.prepare(city,'news');
      show('news',headline);
      afterClose=()=>{onRead?.();onExit?.();};
      const paper=el('article','edition',panel);
      paper.dataset.city=city;
      const mast=el('div','newsMast',paper);
      el('strong','',mast,t('Dash Daily','奔跑日报'));
      el('b','',mast,t('EXTRA','号外'));
      const rule=el('div','newsRule',paper);
      el('span','',rule,cityName(city));
      el('span','',rule,'BOSS RUSH  /  0'+(city+1));
      el('h2','',paper,headline);
      const photo=el('div','newsPhoto',paper);
      const c=canvas(photo,'newsArt',780,504);
      c.scale(2,2);
      el('b','',photo,'●  '+t('LIVE','现场'));
      el('p','',paper,body);
      el('div','newsTip',paper,t('Swap snacks and tap the boss. Divide all three forms down to 1.', '点补给换手，点首领投掷。把三种形态的号码都除到 1 就赢。'));
      const actions=el('div','newsActions',paper);
      const more=button(actions,'newsNext',invited?t('Open invitation','查看邀请函'):onExit?t('Continue','继续'):home(),close);
      button(actions,'newsPlay',t('Play Boss Rush','挑战首领')+'  ➜',()=>{
        onRead?.();afterClose=onExit;
        boss(city,stamps,debug);
      });
      const origin=performance.now();
      active={
        pause(){},loaded(){},running:()=>tokyo.ready(),
        draw(now){if(tokyo.ready())root.SnackBossEvents.photo(c,tokyo,city,(now-origin)/1000);}
      };
      more.focus({preventScroll:true});
      if(tokyo.ready())paint();
    }

    function badge(city,stamps,debug){
      const e=document.getElementById('citySymbol');
      const direct=document.getElementById('bossBtn');
      direct.disabled=!bosses[city];
      direct.onclick=bosses[city]?()=>boss(city,stamps,debug):null;
      e.replaceChildren();
      if(!bosses[city]){
        e.textContent=GameMath.CITIES[city].icon;e.disabled=true;e.onclick=null;
        e.removeAttribute('aria-label');return;
      }
      e.disabled=false;
      const won=profile.bossWon(city);
      e.setAttribute('aria-label',t('Boss Rush news','首领号外')+' · '+bossName(city)+
        (won?t(' · Defeated',' · 已击败'):''));
      const c=canvas(e,'bossIcon',144,144);
      c.translate(72,140);c.scale(.65,.65);
      root.SnackBossArt(c,city,.23);
      el('b','bossTag',e,(won?'✓ ':'')+t('NEWS','号外'));
      e.onclick=()=>report(city,stamps,debug,false);
    }
    return {duel,suspend,badge,report};
  }
  root.SnackArcade={mount};
})(globalThis);
