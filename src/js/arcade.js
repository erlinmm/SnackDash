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
  function mount({tokyo,profile,audio,calm,enterRaceFullscreen,cityName,refresh}){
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
        }
        audio.victory();
      }
      function strike(team,index){
        if(phase!=='playing')return;
        const ms=performance.now()-origin;
        if(ms>=DUEL_MS)return finish();
        const v=views[team],side=match.sides[team];
        const before=match.runners[index].number,n=side.slots[side.active];
        const answer=match.tap(team,index,ms);
        if(answer==='blocked')return;
        const r=match.runners[index];
        if(answer==='hit'){
          animation=-1;
          v.message=before+(before>n?' ÷ ':' × ')+n+' = '+r.number;
          audio.tone(team?659:523,.16,.055,'triangle');
          for(const view of views)view.pulse(index,'claim');
        }else{
          const late=answer==='late';
          v.message=late?t('Too late! · Safe','慢了一步 · 不受罚'):t('Miss · Combo reset','失误 · 连击清零');
          v.pulse(index,late?'late':'miss');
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
          pulse(i,kind){
            if(calm())return;
            const e=runners[i].btn;
            const frames=kind==='claim'?['scale(.94)','scale(1.08)','scale(1)']:
              kind==='late'?['translateY(0)','translateY(-6%)','translateY(0)']:
              ['translateX(0)','translateX(6%)','translateX(-6%)','translateX(0)'];
            e.animate(frames.map(transform=>({transform})),{duration:265});
          },
          sync(ms){
            const count=match.score(team);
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
              for(const v of views)word(v.heading,String(digit));
            }
          }else{
            phase='playing';audio.go();views.forEach(v=>v.sheet.hidden=true);
          }
        }
        if(phase==='playing'){
          if(ms>=DUEL_MS)return finish();
          for(const v of views){
            word(v.time,String(Math.ceil((DUEL_MS-ms)/1000)));
            if(v.noticeUntil&&ms>=v.noticeUntil){v.noticeUntil=0;v.sync(ms);}
          }
        }
        const frame=calm()||phase!=='playing'?2:Math.floor(ms/95)%8;
        if(frame!==animation){
          animation=frame;
          for(const v of views)for(let i=0;i<7;i++){
            const c=v.runners[i].c;
            c.clearRect(0,0,144,192);
            tokyo.drawRacer(c,[0,2,4,5,7,8,10][i],(frame+3*i)%8,match.runners[i].owner);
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
      let phase='intro',origin=0,elapsed=0,latest=null;
      const stage=el('section','bossStage',panel);
      const street=canvas(stage,'arcStreet',780,1400);
      const c=canvas(stage,'bossCanvas',780,1400);
      c.scale(2,2);street.scale(2,2);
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
      const plate=el('div','bossPlate',stage);
      const value=el('b','bossNumber',plate,String(game.number));
      const status=el('span','bossMath',plate,t('Divide down to 1','一路除到 1'));
      status.setAttribute('role','status');
      const table=el('div','bossTable',stage);
      const tray=supplies(table,throwSnack);
      tray.update(game.slots);
      const notice=el('div','bossNotice',stage);
      const heading=el('h2','',notice);
      const hint=el('p','',notice);
      const actions=el('div','arcActions',notice);
      button(actions,'arcAlt',home(),close);
      const action=button(actions,'arcMain','',null);
      function overlay(title,copy,label,fn){
        notice.hidden=false;stop.disabled=true;table.inert=true;
        heading.textContent=title;hint.textContent=copy;hint.hidden=!copy;
        action.hidden=!fn;action.textContent=label;action.onclick=fn;
      }
      function play(){
        origin=performance.now()-elapsed;
        phase='playing';notice.hidden=true;stop.disabled=false;table.inert=false;
        if(!elapsed){enterRaceFullscreen();audio.go();}
        paint();
      }
      function pause(){
        if(phase!=='playing')return;
        elapsed=performance.now()-origin;
        if(game.advance(elapsed)){finish();return;}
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
        overlay(won?t('Boss defeated!','击败首领！'):t('The boss made it through!','首领冲到了补给桌！'),
          game.hits+t(' hits · ',' 次命中 · ')+game.misses+t(' misses',' 次失误'),
          rematch(),()=>boss(city,stamps,debug));
      }
      function throwSnack(index){
        if(phase!=='playing')return;
        const ms=performance.now()-origin;
        const result=game.tap(index,ms);
        if(!result)return;
        latest=result;
        const {hit,before,n,after}=result;
        const digits=String(after);
        word(value,digits);
        value.style.fontSize=Math.min(11,62/digits.length)+'cqw';
        word(status,before+(hit?' ÷ ':' × ')+n+' = '+after);
        status.style.fontSize=Math.min(4,80/status.textContent.length)+'cqw';
        plate.dataset.hit=String(hit);
        tray.update(game.slots);
        if(hit)audio.correct();else audio.wrong();
        if(game.outcome==='won'){
          phase='victory';elapsed=ms;table.inert=true;stop.disabled=true;
        }
      }
      function draw(now){
        const ms=phase==='intro'?0:phase==='paused'?elapsed:now-origin;
        const distance=Math.min(1,(phase==='victory'?elapsed:ms)/game.duration);
        const age=latest?ms-latest.at:Infinity;
        progress.style.setProperty('--left',100*(1-distance)+'%');
        word(clock,Math.ceil((1-distance)*game.duration/1000)+'s');
        const still=calm(),t=still?0:ms*.001;
        const q=still?1:Math.min(1,age/350);
        const difference=latest?(latest.hit?-1:1):0;
        const change=game.misses-game.hits-difference*(1-q)**3;
        const size=Math.min(1.38,Math.max(.42,Math.pow(1.18,change)));
        const x=195+Math.sin(t*2.4)*6;
        const ratio=stage.clientWidth*700/(stage.clientHeight*390);
        // Allow additional foot room for a growing boss on short screens.
        const scale=Math.min(1.58,(.94+.29*distance)*size);
        const tableY=700-104*ratio;
        const startY=Math.max(403,(177+231*scale)*ratio);
        const y=startY+(tableY-startY)*distance;
        c.clearRect(0,0,390,700);
        c.save();
        c.translate(x,y);
        c.scale(scale,scale*ratio);
        c.fillStyle='#20153670';c.beginPath();c.ellipse(0,-2,80,13,0,0,Math.PI*2);c.fill();
        if(!still){
          c.strokeStyle='#fff9d880';c.lineWidth=2;
          c.beginPath();c.ellipse(0,-3,88+Math.sin(t*6)*5,16,0,0,Math.PI*2);c.stroke();
        }
        root.SnackBossArt(c,city,t,latest&&!latest.hit&&age<550);
        c.restore();
        if(age<470&&!still){
          const p=Math.min(1,age/200);
          const target=y-78*scale*ratio;
          const sx=55+93*latest.index;
          const color=latest.hit?'#fff8a6':'#ff777b';
          c.save();
          if(p<1){
            const px=sx+(x-sx)*p,py=635+(target-635)*p-58*Math.sin(p*Math.PI);
            c.translate(px,py);c.rotate(p*4);
            c.fillStyle=color;c.beginPath();c.arc(0,0,16,0,Math.PI*2);c.fill();
            c.font='900 18px system-ui';c.fillStyle='#162657';c.textAlign='center';
            c.fillText(String(latest.n),0,6);
          }else{
            c.translate(x,target);
            c.globalAlpha=1-(age-200)/270;c.fillStyle=color;
            for(let i=0;i<12;i++){c.rotate(Math.PI/6);c.fillRect(-2,32+age*.18,5,16);}
          }
          c.restore();
        }
        if((phase==='playing'&&game.advance(ms))||(phase==='victory'&&age>=540))finish();
      }
      if(unlocked)overlay(t('Boss Runner','城市首领挑战'),
        t('Tap a snack that divides the number. A miss multiplies it! Reach 1 before the boss reaches your table.',
          '点一个能整除首领号码的补给。选错会变成乘法！在首领冲到桌前把号码除到 1。'),
        t('Play','挑战'),play);
      else overlay(t('Boss Runner','城市首领挑战'),
        t('Finish all 10 races in this city to play.','打通这座城市的 10 关即可挑战。')+'  '+stamps+' / 10','',null);
      active={draw,pause,running:()=>['playing','victory'].includes(phase),loaded(){
        tokyo.drawStreet(street,city);tray.loaded();
      }};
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
