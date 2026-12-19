(function(root){
  'use strict';
  const profile=root.SnackProfile,D=root.DailyTour;
  const byId=id=>document.getElementById(id);
  const panel=byId('modePanel'),dailyButton=byId('dailyBtn');
  const t=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const data=profile.activities();
  // Keep existing medals and settings when upgrading a local player.
  const record=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
  const state={...record(data),missions:Array.isArray(data?.missions)?data.missions:[],
    days:Array.isArray(data?.days)?data.days:[],enabled:data?.enabled===true,
    scores:record(data?.scores),endless:record(data?.endless)};
  function tick(){
    dailyButton.classList.toggle('done',[0,1,2].every(v=>state.scores[D.code(D.day(),v)]));
  }
  function save(){
    profile.saveActivities(state);
    tick();
  }
  function el(tag,text,cls='',parent=panel){
    const node=document.createElement(tag);
    node.className=cls;
    node.textContent=text;
    parent.append(node);
    return node;
  }
  const row=(cls='')=>el('div','','modeRow '+cls);
  function button(parent,text,action,cls=''){
    const node=el('button',text,cls,parent);
    node.type='button';node.onclick=action;
    return node;
  }
  function screen(title,cls=''){
    panel.replaceChildren();
    panel.className=cls;
    const bar=el('div','','modeHead');
    const h=el('h2',title,'',bar);
    h.id='modeTitle';h.tabIndex=-1;
    button(bar,t('Home','首页'),()=>panel.close());
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;h.focus();
  }
  function daily(id=D.code(D.day())){
    const q=D.read(id);
    if(!q)return;
    let board=q.board,selected=0,done=false;
    const {day,index,best}=q;
    screen(GameI18n.t('home.daily'),'puzzle');
    const tabRow=row('puzzleTabs');
    const tabs=[0,1,2].map(i=>{
      const tab=button(tabRow,'',()=>daily(D.code(day,i)));
      tab.setAttribute('aria-pressed',String(index===i));
      return tab;
    });
    const meter=el('div','','puzzleMeter');
    const combo=el('b','','',meter);
    const high=el('span','','',meter);
    const track=el('div','','puzzleTrack');
    const road=el('div','','puzzleRoad');
    const status=el('div','','puzzleStatus');
    status.setAttribute('role','status');
    const hand=row('puzzleHand');
    const types=['water','banana','apple','juice'];
    const sprites=[];
    function card(parent,cls,i,action){
      const btn=button(parent,'',action,cls);
      const art=el('canvas','','',btn);
      art.setAttribute('aria-hidden','true');
      const runner=parent===road;
      art.width=runner?144:72;art.height=runner?192:72;
      sprites.push({ctx:art.getContext('2d'),runner,i});
      return {btn,num:el('b','','',btn)};
    }
    const bibs=board.bibs.map((_,i)=>card(road,'puzzleRunner',i,()=>strike(i)));
    const slots=board.slots.map((_,i)=>card(hand,'puzzleSnack',i,()=>{
      if(done)return;
      selected=i;paint();
      status.textContent=t('Now tap any matching runner','再点选一位能匹配的跑者');
    }));
    const more=el('div','','puzzleNext');
    const actions=row('puzzleActions');
    button(actions,t('Retry','重来'),()=>daily(id));
    const advance=button(actions,t('Next puzzle','下一盘'),()=>daily(D.code(day,(index+1)%3)),'primary');
    advance.hidden=true;
    const details=el('details','');
    el('summary',new Date(day*86400000).toISOString().slice(0,10)+' UTC  ·  '+t('Rules & past puzzles','玩法与往期题目'),'',details);
    el('p',t('Pick a snack and tap any runner. Either number must divide the other. Divide a larger bib by the snack, or multiply a smaller or equal bib. The round ends when no pair works.',
      '先选补给，再点任一跑者。较大的数要能被较小的数整除。号码更大就除以补给，否则相乘。四份补给都无人能接才结束。'),'',details);
    const nav=el('div','','modeRow',details);
    if(day>D.day()-89)button(nav,t('Earlier','前一天'),()=>daily(D.code(day-1,index)));
    if(day<D.day())button(nav,t('Today','今天'),()=>daily());
    const input=el('input','','',nav);
    input.value=id;input.maxLength=20;
    input.setAttribute('aria-label',t('Puzzle ID','题号'));
    button(nav,t('Open','打开'),()=>{
      const key=input.value.trim();
      if(D.read(key))return daily(key);
      const archive=D.archived(key);
      if(!archive){lookup.textContent=t('Unknown puzzle ID','题号无效');return;}
      lookup.textContent=t('Runners ','跑者 ')+archive.bibs.join(' · ')+'\n'+
        t('Snacks ','补给 ')+archive.order.join(' → ')+'\n'+t('Solution ','解法 ')+archive.path.join(' → ');
    });
    const lookup=el('p','','',details);
    lookup.setAttribute('role','status');
    details.addEventListener('toggle',()=>{
      if(details.open)details.scrollIntoView({block:'nearest'});
    });
    function paint(){
      tabs.forEach((btn,i)=>{
        const score=state.scores[D.code(day,i)]||0;
        btn.textContent=(score?'✓ ':'')+t('Round '+(i+1),'第 '+(i+1)+' 盘');
      });
      bibs.forEach(({btn,num},i)=>{
        num.textContent=board.bibs[i];
        btn.disabled=done;
        btn.setAttribute('aria-label',t('Runner ','跑者 ')+(i+1)+' · '+board.bibs[i]);
      });
      slots.forEach(({btn,num},i)=>{
        num.textContent=board.slots[i];
        btn.setAttribute('aria-pressed',String(!done&&i===selected));btn.disabled=done;
      });
      combo.textContent='COMBO ×'+board.combo;
      high.textContent=t('Best ','最佳 ')+(state.scores[id]||0)+'  /  '+t('Max ','上限 ')+best;
      track.style.setProperty('--fill',100*board.combo/best+'%');
      more.textContent=done?t('No pairs left','四份补给均无匹配'):t('Next snack  →  ','下份补给  →  ')+D.next(board);
    }
    function strike(i){
      if(done)return;
      const a=board.bibs[i],b=board.slots[selected];
      const next=D.play(board,selected,i);
      if(!next){
        status.textContent=a+t(' and ',' 和 ')+b+t(' do not divide evenly. Try another pair.',' 不能整除，再选一对。');
        return;
      }
      board=next;
      done=D.moves(board).length===0;
      const eq=a+(a>b?' ÷ ':' × ')+b+' = '+board.bibs[i];
      status.textContent=eq;
      if(!TourModes.calm()){
        const snack=slots[selected].btn.getBoundingClientRect(),target=bibs[i].btn.getBoundingClientRect();
        const dx=target.x+target.width/2-snack.x-snack.width/2,dy=target.y-snack.y+target.height*.45;
        const fly=el('span',b,'puzzleFlight',slots[selected].btn);
        fly.setAttribute('aria-hidden','true');
        fly.animate([{transform:'translate(0,0)'},{transform:'translate('+dx*.5+'px,'+(dy*.5-31)+'px) scale(1.2)'},
          {transform:'translate('+dx+'px,'+dy+'px) scale(.8)',opacity:0}],{duration:320}).onfinish=()=>fly.remove();
        bibs[i].btn.animate([{transform:'translateY(0)'},{transform:'translateY(-9px)'},{transform:'none'}],{delay:180,duration:300});
      }
      TourModes.chime(board.combo);
      if(done){
        state.scores[id]=Math.max(state.scores[id]||0,board.combo);
        if([0,1,2].every(i=>state.scores[D.code(day,i)])&&!state.days.includes(day))state.days.push(day);
        save();advance.hidden=false;
        status.textContent=board.combo===best?t('★ Perfect combo!','★ 达成最长连击！'):t('Round complete · ','本盘完成 · ')+eq;
        if(index===2)advance.textContent=t('Round 1','第 1 盘');
      }
      paint();
    }
    status.textContent=t('Pick a snack, then tap a matching runner','先选补给，再点能匹配的跑者');
    paint();
    let last=-1;
    function animate(now){
      if(!panel.open||!road.isConnected)return;
      if(!TourModes.art.ready())return requestAnimationFrame(animate);
      const still=TourModes.calm()||done;
      const frame=still?2:Math.floor(now/128)%8;
      if(frame!==last||still){
        for(const {ctx,runner,i} of sprites){
          if(runner){
            ctx.clearRect(0,0,144,192);
            TourModes.art.drawRacer(ctx,[0,4,7,9][i],(frame+2*i)%8,null);
          }else if(last===-1)TourModes.art.drawSnack(ctx,types[i]);
        }
        last=frame;
      }
      if(!still)requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  }
  function missions(){
    const area=byId('citySkills');
    area.replaceChildren();
    const toggle=button(area,t('City skills','城市技巧挑战')+' · '+(state.enabled?t('On','开'):t('Off','关')),()=>{
      state.enabled=!state.enabled;save();missions();byId('skillToggle').focus();
    });
    toggle.id='skillToggle';toggle.setAttribute('role','switch');
    toggle.setAttribute('aria-checked',String(state.enabled));
    const list=el('details','','',area);
    el('summary',t('Skill medals','技巧奖章')+'  '+state.missions.length+' / 5','',list);
    const goals=[
      t('Hit the same runner twice in a row.','连续两次命中同一位跑者。'),
      t('Make three consecutive hits with different snacks.','用三个不同数字连续命中三次。'),
      t('Hit a new runner twice in a row after the bend.','连续两次命中从弯道入场的新跑者。'),
      t('Make a hit in each of the three lanes.','三条跑道各命中一次。'),
      t('Make a hit on the bridge and one after it.','先在桥上命中，再在过桥后命中。')
    ];
    goals.forEach((goal,i)=>el('p',(state.missions.includes(i)?'🏅 ':'○ ')+
      GameI18n.t('city.'+GameMath.CITIES[i].id+'.name')+' · '+goal,'stampRow',list));
  }
  const bestFor=i=>Number.isSafeInteger(state.endless[i])?state.endless[i]:0;
  function challenge(city,name,stamps,debug,start,result){
    screen('∞ '+name+' · '+GameI18n.t('home.endless'),'endless');
    if(!debug&&stamps!==10){
      el('p',t('Finish all 10 races in this city to unlock Endless Combo.','打通这座城市的全部 10 关即可解锁无限连。'));
      el('b',stamps+' / 10','endlessTotal');return;
    }
    if(result){
      if(!debug&&result.combo>bestFor(city)){state.endless[city]=result.combo;save();}
      el('b','COMBO ×'+result.combo,'endlessTotal');
      el('p',result.timeout?t('Time’s up!','出手超时！'):t('Missed! ','未命中！')+result.snack+' ↛ '+result.bib);
    }else{
      el('p',t('Start with 6 seconds per throw. Each hit resets the clock. The window shrinks to 2 seconds. One miss or timeout ends the run.',
        '每投从 6 秒起，命中重置倒计时，最短 2 秒。失误或超时即结束。'));
    }
    el('p',debug?t('Playtest · No record saved','试玩 · 不记录成绩'):t('City best  ×','本城最佳  ×')+bestFor(city),'status');
    button(row(),result?t('Retry','再来一次'):t('Start','开始'),()=>{panel.close();start();},'primary');
  }
  root.TourModes={
    tracker:i=>state.enabled&&!state.missions.includes(i)?CityMissions.tracker(i):null,
    award(i){
      if(!state.missions.includes(i)){
        state.missions.push(i);save();missions();
      }
    },
    bestFor,challenge
  };
  dailyButton.onclick=()=>daily();
  document.addEventListener('visibilitychange',tick);
  GameI18n.subscribe(missions);
  missions();tick();
})(globalThis);
