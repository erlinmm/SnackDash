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
  // All coordinates are local to a player's half, including the rotated view.
  // Resolve touch ownership first. Animation never changes the tap targets.
  function duelEffects(lane,team){
    const c=canvas(lane,'duelEffects',780,800);
    const shots=[];
    let dirty=false;
    function point(node){
      const field=lane.getBoundingClientRect(),box=node.getBoundingClientRect();
      const x=(box.left+box.width/2-field.left)/field.width;
      const y=(box.top+box.height/2-field.top)/field.height;
      return team?[x,y]:[1-x,1-y];
    }
    function toss(from,to,player,answer,streak,ms){
      const [x,y]=point(from),[u,v]=point(to);
      shots.push({x:player===team?x:1-x,y:player===team?y:.08,u,v,art:from.querySelector('canvas'),
        player,answer,streak,ms});
    }
    function paint(ms){
      if(!dirty&&!shots.length)return;
      const w=390,h=390*lane.clientHeight/lane.clientWidth;
      c.setTransform(2,0,0,800/h,0,0);c.clearRect(0,0,w,h);
      for(let i=shots.length-1;i>=0;i--){
        const shot=shots[i],age=ms-shot.ms;
        if(age>640){shots.splice(i,1);continue;}
        const sx=shot.x*w,sy=shot.y*h,tx=shot.u*w,ty=shot.v*h;
        const q=Math.max(0,Math.min(1,age/180)),theta=Math.sin(q*Math.PI);
        const color=shot.player?'#4abbff':'#ff567a';
        const accent=shot.streak>=10?'#e5a2ff':shot.streak>=5?'#ffcd48':color;
        c.save();
        const pos=p=>[sx+(tx-sx)*p+Math.sin(p*Math.PI)*(shot.player?24:-24),
          sy+(ty-sy)*p-Math.sin(p*Math.PI)*Math.min(35,h*.08)];
        if(q<1){
          c.lineCap='round';
          for(let j=8;j>=1;j--){
            c.globalAlpha=1-j/10;
            c.lineWidth=(9-j)*(shot.streak>=5?1.7:1.1);
            c.strokeStyle=j<3?'#fffad2':accent;
            c.beginPath();c.moveTo(...pos(Math.max(0,q-j*.045)));
            c.lineTo(...pos(Math.max(0,q-(j-1)*.045)));c.stroke();
          }
          c.translate(...pos(q));c.rotate(q*4);
          c.globalAlpha=1;c.shadowColor=color;c.shadowBlur=16;
          const size=27+14*theta;
          c.drawImage(shot.art,-size/2,-size/2,size,size);
        }else{
          const p=(age-180)/460;
          c.translate(tx,ty);
          c.globalAlpha=Math.max(0,1-p);
          if(shot.answer==='hit'){
            c.lineWidth=4*(1-p);c.strokeStyle=color;c.beginPath();c.arc(0,0,22+39*p,0,2*Math.PI);c.stroke();
            for(let k=0;k<12;k++){
              c.rotate(Math.PI/6);
              c.fillStyle=k%3===0?'#fffce0':k%3===1?accent:'#ffe486';
              c.fillRect(-2,22+Math.sqrt(p)*(24+k%3*9),3.5,14*(1-p));
            }
          }else{
            const late=shot.answer==='late';
            c.strokeStyle=late?'#9bffef':'#ffd4b0';c.lineWidth=4;
            if(late){
              c.beginPath();c.arc(0,0,22+10*p,0,2*Math.PI);c.stroke();
            }else{
              c.beginPath();c.moveTo(-11,-11);c.lineTo(11,11);
              c.moveTo(11,-11);c.lineTo(-11,11);c.stroke();
            }
            c.translate(45*p*(shot.player?1:-1),(shot.player===team?1:-1)*78*p-44*Math.sin(p*Math.PI));
            c.rotate(p*10);c.drawImage(shot.art,-15,-15,30,30);
          }
        }
        c.restore();
      }
      dirty=shots.length>0;
    }
    return {toss,paint};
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
    let active=null,raf=0;
    function close(){
      cancelAnimationFrame(raf);active=null;
      panel.close();panel.replaceChildren();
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
      if(!tokyo.ready())requestAnimationFrame(function retry(){
        if(!active)return;
        if(tokyo.ready()){active.loaded();paint();}
        else requestAnimationFrame(retry);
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
      show('duel',t('Turf War','抢人大战'));
      const match=new Duel();
      let phase='ready',origin=0,elapsed=0,lastSecond=0,animation=-1;
      const views=[];
      function start(){
        if(phase!=='ready')return;
        phase='countdown';origin=performance.now()+2000;lastSecond=0;
        for(const v of views)v.action.hidden=true;
        enterRaceFullscreen();paint();
      }
      function pause(){
        if(phase!=='playing'&&phase!=='countdown')return;
        elapsed=phase==='countdown'?0:performance.now()-origin;
        if(elapsed>=DUEL_MS){finish();return;}
        phase='paused';
        cancelAnimationFrame(raf);
        views.forEach(v=>v.overlay(t('Paused','已暂停'),t('Resume','继续'),()=>{
          if(phase!=='paused')return;
          phase='playing';origin=performance.now()-elapsed;
          views.forEach(view=>view.sheet.hidden=true);paint();
        },''));
      }
      function finish(){
        if(phase==='done')return;
        phase='done';cancelAnimationFrame(raf);
        const red=match.score(0),blue=match.score(1);
        for(const v of views){
          const us=v.team?blue:red,them=v.team?red:blue;
          const result=us===them?t('Draw','平局'):teamName(us>them?v.team:1-v.team)+t(' wins!','获胜！');
          v.overlay(result,rematch,()=>duel(city),
            teamName(v.team)+'  '+us+'  –  '+them+'  '+teamName(1-v.team));
          word(v.time,'0');
          if(!calm())v.celebrate(us>them);
        }
        audio.victory();
      }
      function strike(team,index){
        if(phase!=='playing')return;
        const ms=performance.now()-origin;
        if(ms>=DUEL_MS)return finish();
        const v=views[team],side=match.sides[team];
        const {number:before,owner}=match.runners[index],n=side.slots[side.active];
        const answer=match.tap(team,index,ms);
        if(answer==='blocked')return;
        const r=match.runners[index];
        if(!calm()){
          for(const view of views){
            if(answer==='hit'||view===v)view.react(index,team,side.active,answer,side.combo,ms,owner);
          }
        }
        if(answer==='hit'){
          animation=-1;
          v.message=before+(before>n?' ÷ ':' × ')+n+' = '+r.number;
          audio.tone(team?659:523,.16,.055,'triangle');
          if(side.combo===5)audio.feverStart();
          if(side.combo===10)audio.infernoStart();
        }else{
          const late=answer==='late';
          v.message=late?t('Too late! · Safe','慢了一步 · 不受罚'):t('Miss · Combo reset','失误 · 连击清零');
          audio.tone(late?376:183,.14,.04,'triangle');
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
        const fx=duelEffects(lane,team);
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
        let ready=false;
        const view={team,runners,heading,time,overlay,action,sheet,noticeUntil:0,
          loaded(){
            tokyo.drawStreet(plate,city);tray.loaded();
          },
          fx,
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
          react(i,player,held,answer,streak,ms,owner){
            const actor=runners[i],mine=team===player,hit=answer==='hit';
            fx.toss(tray.at(held),actor.bib,player,answer,streak,ms);
            if(answer!=='late'){
              actor.action={ms,clip:!hit?'miss':streak>=10?'inferno':streak>=5?'fever':'catch'};
              animation=-1;
            }
            if(hit){
              actor.bib.animate([{transform:'translate(-50%,-50%) scale(.85)'},
                {transform:'translate(-50%,-50%) scale(1.15)'},{transform:'translate(-50%,-50%)'}],
                {delay:135,duration:280});
              if(owner!==player){
                const chip=mine?score:other;
                chip.animate([{transform:'scale(1)'},{transform:'scale(1.09)',filter:'brightness(1.6)'},{transform:'scale(1)'}],
                  {duration:380,delay:120});
                const tag=el('strong','duelClaim',actor.btn,owner===null?'+1':t('STEAL!','抢到！'));
                tag.animate([{opacity:0,transform:'translateY(0)'},{opacity:1,offset:.22},
                  {opacity:1,offset:.65},{opacity:0,transform:'translateY(-65%)'}],
                  {duration:570,delay:135,fill:'both'}).onfinish=()=>tag.remove();
              }
              if(mine&&streak%5===0){
                lane.animate([{boxShadow:'inset 0 0 0 transparent'},{boxShadow:'inset 0 0 34px 9px #ffd364'},
                  {boxShadow:'inset 0 0 0 transparent'}],{duration:680,delay:145});
              }
            }
          },
          sync(ms){
            const count=match.score(team);
            lane.dataset.heat=side.combo>=10?'inferno':side.combo>=5?'fever':'normal';
            word(score,teamName(team)+'  '+count);
            word(other,teamName(1-team)+'  '+match.score(1-team));
            word(combo,(side.combo>=10?'🔥 ':side.combo>=5?'⚡ ':'')+'COMBO ×'+side.combo);
            word(status,ms<view.noticeUntil?view.message:
              t('In hand ','手持 ')+side.slots[side.active]+'  ·  '+t('Tap a runner','点选跑者'));
            for(const [i,{btn,bib}] of runners.entries()){
              const {owner,number}=match.runners[i];
              word(bib,String(number));
              btn.dataset.owner=owner===null?'':String(owner);
              btn.setAttribute('aria-label',number+' · '+(owner===null?t('Free','未占领'):teamName(owner)));
            }
            tray.update(side.slots,side.active);
          },
          ready:()=>ready
        };
        overlay(t('Claim the runners','抢下跑者'),t('Ready','准备好了'),()=>{
          ready=true;action.hidden=true;
          word(heading,t('Waiting for ','等待')+teamName(1-team));
          if(views.every(v=>v.ready()))start();
        },t('Pick a snack, then tap a runner. Match to claim or steal. Hold more runners after 60s to win.',
          '选补给，再点跑者。匹配就能抢到手，60 秒后占有更多跑者的一方获胜。'));
        return view;
      }
      function sync(ms){views.forEach(v=>v.sync(ms));}
      function draw(now){
        const ms=now-origin;
        if(phase==='countdown'){
          if(ms<0){
            const digit=Math.ceil(-ms/1000);
            if(digit!==lastSecond){
              lastSecond=digit;audio.countdown(digit);
              for(const v of views){
                word(v.heading,String(digit));
                if(!calm())v.heading.animate([{transform:'scale(2)'},{transform:'scale(1)'}],{duration:440});
              }
            }
          }else{
            phase='playing';audio.go();views.forEach(v=>v.sheet.hidden=true);
          }
        }
        if(phase==='playing'){
          if(ms>=DUEL_MS)return finish();
          for(const v of views){
            word(v.time,String(Math.ceil((DUEL_MS-ms)/1000)));
            v.fx.paint(ms);
            if(v.noticeUntil&&ms>=v.noticeUntil){v.noticeUntil=0;v.sync(ms);}
          }
        }
        const frame=calm()||phase!=='playing'?2:Math.floor(ms/95)%8;
        if(frame!==animation){
          animation=frame;
          for(const v of views)for(let i=0;i<7;i++){
            const actor=v.runners[i],c=actor.c;
            const action=actor.action,cel=action?Math.floor((ms-action.ms)/76):8;
            if(cel>=8)actor.action=null;
            c.clearRect(0,0,144,192);
            tokyo.drawRacer(c,[0,2,4,5,7,8,10][i],(frame+3*i)%8,match.runners[i].owner,actor.action?.clip,cel);
          }
        }
      }
      views.push(createSide(0),createSide(1));
      active={draw,pause,running:()=>['countdown','playing'].includes(phase),
        loaded(){animation=-1;views.forEach(v=>v.loaded());}};
      active.loaded();sync(0);paint();
    }

    function boss(city,stamps,debug){
      const unlocked=debug||stamps===10;
      show('boss',t('Boss Runner','城市首领挑战'));
      const game=new Boss(city);
      const scene={bonus:true,config:{cityIndex:city},sceneTime:0,combo:0,fever:false,inferno:false,
        phase:'playing',throwing:null,swapCue:null,feverImpact:0,cheerFlash:0};
      let phase='intro',origin=0,elapsed=0,latest=null;
      const stage=el('section','bossStage',panel);
      const hud=el('div','bossHud',stage);
      const back=button(hud,'arcIcon','‹',close);
      back.setAttribute('aria-label',home());
      const name=el('div','bossName',hud);
      el('small','',name,cityName(city)+'  /  BONUS');
      el('strong','',name,bossName(city));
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
      const status=el('span','bossMath',footer,t('Tap the boss to throw','点首领投出补给'));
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
        phase='playing';notice.hidden=true;stop.disabled=false;road.inert=false;
        if(!elapsed){enterRaceFullscreen();audio.go();}
        paint();
      }
      function pause(){
        if(phase!=='playing')return;
        elapsed=performance.now()-origin;
        draw(origin+elapsed);
        if(phase!=='playing')return;
        phase='paused';cancelAnimationFrame(raf);
        overlay(t('Paused','已暂停'),'',t('Resume','继续'),play);
      }
      function finish(){
        if(phase==='done')return;
        phase='done';cancelAnimationFrame(raf);
        const won=game.outcome==='won';
        if(won){
          audio.victory();
          if(!debug&&profile.winBoss(city))refresh();
        }else audio.fail();
        overlay(won?t('Boss defeated!','击败首领！'):t('The boss made it through!','首领冲过终点！'),
          t('Best combo ×','最高连击 ×')+game.maxCombo+'  ·  '+game.misses+t(' misses',' 次失误'),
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
        word(value,String(game.number));
        value.style.fontSize=Math.min(8,53/String(game.number).length)+'cqw';
        target.setAttribute('aria-label',t('Throw at ','投向 ')+game.number);
        stage.dataset.mode=game.inferno?'inferno':game.fever?'fever':'normal';
        word(mode,game.inferno?'INFERNO':game.fever?'FEVER':t('BONUS','奖励关'));
        word(combo,'COMBO ×'+game.combo);
        Object.assign(scene,{fever:game.fever,inferno:game.inferno,combo:game.combo});
      }
      function swap(i){
        if(phase!=='playing'||scene.throwing&&!scene.throwing.hit)return;
        const hand=scene.supplies;
        [hand.held,hand.queue[i]]=[hand.queue[i],hand.held];
        scene.throwing=null;
        scene.swapCue={start:performance.now()-origin,age:0,duration:.45};
        audio.swapConfirm();sync();
      }
      function launch(){
        if(phase!=='playing'||scene.throwing)return;
        const at=performance.now()-origin;
        if(game.advance(at))return finish();
        scene.swapCue=null;
        scene.throwing={supply:scene.supplies.held,elapsed:0,at,hit:false,feverAtRelease:game.fever};
        audio.throw();
      }
      function impact(shot){
        // A toss committed before the line always lands, even on the last frame.
        const result=game.tap(game.slots.indexOf(shot.supply.number),shot.at);
        shot.hit=true;
        latest={...result,at:shot.at+410};
        const {hit,before,n,after}=latest;
        word(status,before+(hit?' ÷ ':' × ')+n+' = '+after);
        status.style.fontSize=Math.min(4.8,99/status.textContent.length)+'cqw';
        footer.dataset.hit=String(hit);
        if(!hit)audio.wrong();
        else if(game.combo===10)audio.infernoStart();
        else if(game.combo===5)audio.feverStart();
        else if(game.fever)audio.feverHit(game.combo);
        else audio.correct();
        if(game.outcome==='won'){
          phase='victory';elapsed=latest.at;road.inert=true;stop.disabled=true;sync();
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
        const distance=Math.min(1,(phase==='victory'?elapsed:ms)/game.duration);
        const age=latest?ms-latest.at:Infinity;
        scene.sceneTime=ms*.001;
        scene.feverImpact=scene.cheerFlash=Math.max(0,.55-age/1000);
        progress.style.setProperty('--left',100*(1-distance)+'%');
        word(clock,Math.ceil((1-distance)*game.duration/1000)+'s');
        const still=calm(),time=still?0:scene.sceneTime;
        const stride=root.SnackBossArt.stride(city,time);
        const q=still?1:Math.min(1,age/340);
        const change=latest?(latest.hit?-1:1):0;
        const size=Math.min(1.35,Math.max(.42,Math.pow(1.08,game.misses-game.hits-change*(1-q)**3)));
        // Weight transfer at each landing, with all depth and lateral motion
        // evaluated on the same city centre lane as the marathon.
        const travel=still?distance:Math.max(0,Math.min(1,distance-.0013*Math.sin(stride*2)));
        drawBossFrame(c,scene,travel,(ctx,x,y,depth)=>{
          const scale=Math.min(1.28,Math.min((y-73)/225,.41+.62*depth)*size,(y-68)/222);
          const jump=Math.sin(Math.PI*q);
          const recoil=jump*(latest?.hit?1:-.4);
          const vanish=phase==='victory'&&!still?Math.max(.01,1-(age/550)**2):1;
          const top=y-216*scale;
          const at=(v,extent)=>100*v/extent+'%';
          target.style.left=at(x,390);
          target.style.top=at(top,700);
          target.style.width=at(Math.max(78,173*scale),390);
          target.style.height=at(y-top+42,700);
          ctx.save();
          ctx.translate(x,y);ctx.scale(scale,scale);
          ctx.fillStyle='#17173469';ctx.beginPath();ctx.ellipse(0,0,67,11,0,0,Math.PI*2);ctx.fill();
          if(!still){
            const step=stride/Math.PI,p=step%1;
            const side=Math.floor(step)%2?-1:1;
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
          ctx.translate(0,-22*recoil);ctx.rotate(recoil*.13);
          ctx.scale(vanish*(1-.13*recoil),vanish*(1+.08*recoil));
          root.SnackBossArt(ctx,city,time,latest&&!latest.hit&&age<640);
          ctx.restore();
          if(age<430&&!still){
            ctx.translate(0,-106);
            ctx.globalAlpha=1-age/430;
            ctx.strokeStyle=latest.hit?'#fff8b3':'#ff646c';ctx.lineWidth=6;
            ctx.beginPath();ctx.arc(0,0,27+age*.24,0,Math.PI*2);ctx.stroke();
            ctx.fillStyle=ctx.strokeStyle;
            for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.fillRect(-3,39+age*.2,6,18);}
          }
          ctx.restore();
          return {x,y:y-106*scale,size:26};
        });
        if((phase==='playing'&&(!shot||shot.hit)&&game.advance(ms))||(phase==='victory'&&age>=560))finish();
      }
      deal();
      if(unlocked)overlay(t('Boss Runner','城市首领挑战'),
        t('Tap the tray to swap. Tap the boss to throw. Divide down to 1 before the finish. A miss multiplies the number! 5 hits for Fever, 10 for Inferno.',
          '点桌上补给换手，再点首领投掷。赶在终点前除到 1。投错会乘上去！5 连击进入 Fever，10 连击进入 Inferno。'),
        t('Play','挑战'),play);
      else overlay(t('Boss Runner','城市首领挑战'),
        t('Finish all 10 races in this city to play.','打通这座城市的 10 关即可挑战。')+'  '+stamps+' / 10','',null);
      active={draw,pause,running:()=>['playing','victory'].includes(phase),
        loaded(){action.disabled=!tokyo.ready();}};
      active.loaded();paint();
    }
    function badge(city,stamps,debug){
      const e=document.getElementById('citySymbol');
      e.replaceChildren();
      if(!bosses[city]){
        e.textContent=GameMath.CITIES[city].icon;e.disabled=true;e.onclick=null;
        e.removeAttribute('aria-label');return;
      }
      e.disabled=false;
      const won=profile.bossWon(city),locked=!debug&&stamps<10;
      e.setAttribute('aria-label','Boss Runner · '+bossName(city)+' · '+
        (locked?stamps+'/10':won?t('Defeated','已击败'):t('Play','挑战')));
      e.dataset.locked=String(locked);
      const c=canvas(e,'bossIcon',144,144);
      c.translate(72,140);c.scale(.65,.65);
      root.SnackBossArt(c,city,.23);
      el('b','bossTag',e,(locked?'🔒':won?'✓ ':'')+'BOSS');
      e.onclick=()=>boss(city,stamps,debug);
    }
    return {duel,suspend,badge};
  }
  root.SnackArcade={mount};
})(globalThis);
