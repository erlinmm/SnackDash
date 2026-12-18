(function(root){
  'use strict';
  const profile=root.SnackProfile,D=root.DailyTour,P=root.TourPractice;
  const panel=document.getElementById('modePanel'),dailyButton=document.getElementById('dailyBtn');
  const t=(en,zh)=>GameI18n.locale()==='zh-Hans'?zh:en;
  const data=profile.activities();
  const valid=data?.version===1&&['offset','reviews','days','missions'].every(k=>Array.isArray(data[k]))
    &&data.reviews.length===3&&data.reviews.every(Array.isArray)&&P.bands[data.band]
    &&(!data.lesson||Array.isArray(data.lesson.items)&&data.lesson.items.length===6&&data.lesson.i>=0&&data.lesson.i<=6);
  const state=valid?data:{version:1,band:0,offset:[0,0,0],reviews:[[],[],[]],
    days:[],missions:[],enabled:false,size:0,calmOffset:0};
  function tick(){
    dailyButton.classList.toggle('done',state.days.includes(D.day()));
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
  const row=()=>el('div','','modeRow');
  const note=(text,cls='')=>el('p',text,cls);
  function button(parent,text,action,cls=''){
    const node=el('button',text,cls,parent);
    node.type='button';
    node.onclick=action;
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
    panel.scrollTop=0;
    h.focus();
  }
  function result(text){
    const msg=note('','status');
    msg.setAttribute('role','status');
    msg.textContent=text;
  }
  const practiceTitle=()=>t('Multiply & divide','乘除练习');
  const calmTitle=()=>t('Take it slowly','舒缓模式');
  const dailyTitle=()=>t('Daily 3','每日三投');
  const relayTitle=()=>t('Family relay','家庭接力');
  const missionTitle=()=>t('City skills','五城技巧章');
  function menu(){
    screen(t('More games','更多玩法'));
    const items=row();
    for(const [name,action,icon] of [[practiceTitle,practice,'✏️'],[calmTitle,calm,'🍃'],
      [relayTitle,relay,'🤝'],[missionTitle,missions,'🎖️']])
      button(items,icon+'  '+name(),()=>action(),'menuItem');
  }
  function startPractice(band,review=false){
    state.band=band;
    const queue=state.reviews[band];
    const pair=review?queue[0]?.pair:null;
    state.lesson={items:P.round(band,state.offset[band],pair),i:0,counts:[0,0,0,0],right:[0,0,0,0],demo:true};
    save();practice();
  }
  function practice(){
    screen(practiceTitle());
    const s=state.lesson,band=state.band,queue=state.reviews[band];
    if(!s||s.i===6){
      if(s){
        const labels=[t('First try','独立首答'),t('With hint','提示后'),t('Guess','猜测'),t('Skip','跳过')];
        result(labels.map((v,i)=>v+' '+(i<3?s.right[i]+'/':'')+s.counts[i]).join(' · '));
      }
      note(t('Choose a set · 6 questions','自选难度 · 每轮 6 题'));
      P.bands.forEach((values,i)=>{
        button(row(),values.join(' · '),()=>startPractice(i),band===i?'primary':'');
        const pending=state.reviews[i];
        if(pending.length)button(row(),t('Review','复习')+' × '+pending.length+
          (pending[0].day<D.day()?t(' · earlier days',' · 往日题'):''),()=>startPractice(i,true),'soft');
      });
      return;
    }
    const item=s.items[s.i],q=P.question(item.pair,item.kind);
    const [a,b]=item.pair;
    if(s.demo){
      note(t('Share equally','平均分')+' · '+a+t(' groups',' 组'));
      if(a*b<=30)note(Array(a).fill('●'.repeat(b)).join('  /  '));
      note(q.explanation+'\n'+a*b+' ÷ '+a+' = '+b,'equation');
      button(row(),t('Try it','试一试'),()=>{s.demo=false;save();practice();},'primary');
      return;
    }
    note((s.i+1)+' / 6 · '+P.bands[band].join(' · '));
    if(item.kind===4)note(t('Does it divide exactly?','可以整除吗？'));
    note(q.text+(item.kind===3?'':' = ?'),'equation');
    const name=n=>typeof n==='boolean'?(n?t('Yes','是'):t('No','否')):String(n);
    function respond(answer){
      const correct=answer===q.answer;
      const category=answer===null?3:s.hint?1:s.guess?2:0;
      s.feedback={correct,answer,category};
      s.counts[category]++;
      if(correct)s.right[category]++;
      const records=state.answers||(state.answers=[]);
      records.push({day:D.day(),pair:item.pair,kind:item.kind,category,correct,
        reviewed:queue.some(x=>x.pair.join()===item.pair.join()&&x.day<D.day())});
      if(records.length>180)records.shift();
      const index=queue.findIndex(x=>x.pair.join()===item.pair.join());
      if(!correct||category!==0){
        if(index<0)queue.push({pair:item.pair,day:D.day()});
        if(!correct)P.repeat(s.items,s.i);
      }else if(index>=0)queue.splice(index,1);
      save();practice();
    }
    if(s.feedback){
      const f=s.feedback;
      result((f.correct?'✓ ':t('Answer · ','答案 · '))+name(q.answer)+'\n'+q.explanation);
      button(row(),t('Next','下一步'),()=>{
        s.i++;s.feedback=null;s.hint=false;s.guess=false;
        if(s.i===6)state.offset[band]+=3;
        save();practice();
      },'primary');
    }else{
      if(s.hint)note(q.explanation,'status');
      const options=row();
      for(const n of q.choices)button(options,name(n),()=>respond(n),'choice');
      const actions=row();
      button(actions,t('Hint','提示'),()=>{s.hint=true;save();practice();});
      if(!s.hint)button(actions,t('Guess','猜一猜'),()=>{s.guess=!s.guess;save();practice();},s.guess?'soft':'').setAttribute('aria-pressed',String(!!s.guess));
      button(actions,t('Skip','跳过'),()=>respond(null));
    }
    button(row(),t('Change set','换一组'),()=>{state.lesson=null;save();practice();});
  }
  function calm(){
    screen(calmTitle(),'calm');
    panel.style.setProperty('--type',[1.5,2,2.75][state.size]+'rem');
    const s=state.calm||(state.calm={i:0});
    if(s.i===5){
      result(t('Five throws complete','五投完成'));
      button(row(),t('Another round','再来一轮'),()=>{state.calmOffset+=5;state.calm=null;save();calm();},'primary');
      return;
    }
    if(s.paused){
      button(row(),t('Resume','继续'),()=>{s.paused=false;save();calm();},'primary');
      return;
    }
    const {supply,bibs}=CalmTour.step(state.calmOffset+s.i);
    note((s.i+1)+' / 5 · '+t('Choose a multiple','选择一个倍数'));
    note(t('Supply ','补给 ')+supply,'equation');
    if(s.choice){
      const right=s.choice%supply===0;
      const eq=right?s.choice+' ÷ '+supply+' = '+s.choice/supply:
        s.choice+t(' is not a multiple of ',' 不是这个数的倍数 · ')+supply;
      result(eq);
      const actions=row();
      button(actions,t('Undo','撤销'),()=>{s.choice=null;save();calm();});
      button(actions,t('Repeat','再读一次'),()=>{
        const msg=panel.querySelector('.status');
        msg.textContent='';requestAnimationFrame(()=>{msg.textContent=eq;});
      });
      button(actions,t('Next','下一步'),()=>{s.i++;s.choice=null;save();calm();},'primary');
    }else{
      const options=row();
      for(const n of bibs)button(options,n,()=>{s.choice=n;save();calm();},'choice')
        .setAttribute('aria-label',t('Target ','目标 ')+n);
    }
    const actions=row();
    button(actions,t('Text size','字号')+' '+[24,32,44][state.size],()=>{state.size=(state.size+1)%3;save();calm();});
    button(actions,t('Pause','暂停'),()=>{s.paused=true;save();calm();});
  }
  function puzzle(q,choose){
    note(t('Pick one runner for all three throws. Use the supplies in order.','选同一名跑者，按顺序连续投三次。'));
    note(q.order.join('  →  '),'equation');
    const r=row();
    q.bibs.forEach((n,i)=>{
      const target=button(r,n,()=>choose(n),'choice bibChoice');
      const portrait=document.createElement('canvas');
      portrait.width=144;portrait.height=192;
      portrait.setAttribute('aria-hidden','true');
      target.prepend(portrait);
      TourModes.previewRunner(portrait,[0,4,7][i]);
    });
  }
  function lookup(open){
    const details=el('details','');
    el('summary',t('Have a puzzle ID?','输入已有题号'),' ',details);
    const fields=el('div','','modeRow',details);
    const input=el('input','','',fields);
    input.placeholder='T1-'+D.day()+'-0';input.maxLength=32;
    input.setAttribute('aria-label',t('Puzzle ID','题号'));
    button(fields,t('Open ID','按题号打开'),()=>{
      const id=input.value.trim();
      if(D.read(id))open(id);
      else{
        result(t('Unknown edition. Try a practice set.','无法识别题号或版本，可切换到练习。'));
        button(row(),practiceTitle(),practice);
      }
    });
  }
  function daily(id=D.code(D.day()),choice=null){
    const q=D.read(id);
    if(!q)return practice();
    const [,day,v]=id.split('-').map(Number);
    const today=D.day(),earned=state.days.includes(day);
    screen(dailyTitle());
    note(id+' · '+new Date(day*86400000).toISOString().slice(0,10)+' UTC'+(earned?' 🏅':''));
    if(choice!==null){
      const path=D.path(choice,q.order),won=path.length===4;
      if(won&&day===today&&!v&&!earned){
        state.days.push(day);save();
      }
      note(q.order.join(' → '));
      result(TourRelay.marks(q,choice)+'\n'+path.join(' → ')+(won?' ✓':t(' · blocked at ',' · 卡在补给 ')+q.order[path.length-1]));
      if(won&&day===today&&!v&&!earned)note(t('🏅 Daily stamp earned','🏅 获得今日印章'));
      if(won&&v<2)button(row(),v===0?t('3-minute set · two more','三分钟短局 · 再玩两题'):t('Final puzzle','最后一题'),()=>daily(D.code(day,v+1)),'primary');
      if(won&&v===2)note(t('Set complete!','短局完成！'));
      button(row(),t('Play again','再试一次'),()=>daily(id));
      return;
    }
    puzzle(q,n=>daily(id,n));
    note(t('Divide the larger bib by the supply. For a smaller or equal bib, multiply. Each pair must divide evenly.',
      '号码较大就除以补给，较小或相等就相乘。每一步都要能整除。'));
    const nav=row();
    if(day>today-27)button(nav,t('Earlier','前一天'),()=>daily(D.code(day-1)));
    if(day<today)button(nav,t('Today','今天'),()=>daily());
    button(nav,relayTitle(),()=>relay(id),'soft');
    lookup(key=>daily(key));
  }
  function relay(id=D.code(D.day()),first=null){
    const q=D.read(id);
    if(!q)return practice();
    screen(relayTitle());
    note(id+' · '+(first?t('Player 2','第 2 位'):t('Player 1','第 1 位')));
    puzzle(q,n=>{
      const marks=TourRelay.marks(q,n);
      screen(relayTitle());
      if(!first){
        note(t('Pass the device. The next player gets the same puzzle.','请交给下一位玩家，挑战同一道题。'));
        button(row(),t('Player 2 ready','第 2 位准备好了'),()=>relay(id,marks),'primary');
        return;
      }
      const card=TourRelay.card(id,[first,marks]);
      result(card);
      note(t('Top row · Player 1\nBottom row · Player 2','第一行 · 第 1 位\n第二行 · 第 2 位'));
      button(row(),t('Another puzzle','换一题'),()=>relay(D.code(Number(id.split('-')[1]),(Number(id.at(-1))+1)%3)),'primary');
      const grants=SnackCapabilities.resolve({},true);
      if(card&&grants.sharing&&navigator.share)button(row(),t('Share','分享'),async()=>{
        try{await navigator.share({text:card});}catch(_){/* The local card remains available. */}
      });
    });
    if(!first)lookup(key=>relay(key));
  }
  function missions(){
    screen(missionTitle());
    document.getElementById('moreBtn').classList.remove('earned');
    note(t('Optional goals during a single tour race. Your score and city unlocks stay the same.',
      '在一场巡回赛内挑战可选目标，不影响计分或城市解锁。'));
    button(row(),state.enabled?t('✓ On · turn off','✓ 已开启 · 关闭'):t('Enable goals','开启挑战'),()=>{
      state.enabled=!state.enabled;save();missions();
    },'primary');
    const goals=[
      t('Hit the same runner twice in a row.','连续两次命中同一位跑者。'),
      t('Hit three times in a row with different supplies.','连续命中三次，使用三个不同的补给数字。'),
      t('After a new runner enters around the bend, hit them twice in a row.','等新跑者从弯道入场，连续命中他两次。'),
      t('Make a hit in each of the three lanes.','三条跑道各命中一次。'),
      t('Make a hit on the bridge, then another beyond its exit.','先在桥上命中，再在过桥后命中。')
    ];
    goals.forEach((goal,i)=>note((state.missions.includes(i)?'🏅 ':'○ ')+
      GameI18n.t('city.'+GameMath.CITIES[i].id+'.name')+'\n'+goal,'stampRow'));
  }
  root.TourModes={
    tracker:i=>state.enabled&&!state.missions.includes(i)?CityMissions.tracker(i):null,
    award(i){
      if(!state.missions.includes(i)){
        state.missions.push(i);save();
        document.getElementById('moreBtn').classList.add('earned');
      }
    }
  };
  dailyButton.onclick=()=>daily();
  document.getElementById('moreBtn').onclick=menu;
  document.addEventListener('visibilitychange',tick);
  tick();
})(globalThis);
