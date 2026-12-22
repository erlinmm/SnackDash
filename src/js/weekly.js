// Mounted in the menu only. No provider access until an eligible player asks.
(function(root){
  'use strict';
  function mount(competition,{selected,raceName,play}){
    const {api}=competition,{weekly}=api;
    const el=name=>document.getElementById('weekly'+name);
    const dialog=el(''),button=el('Btn'),scope=el('Scope'),period=el('Period');
    const list=el('List'),dates=el('Dates'),info=el('Info'),start=el('Play');
    const refresh=el('Refresh'),appeal=el('Appeal'),retry=el('Retry');
    const locale=()=>root.GameI18n.locale();
    const tr=(en,zh)=>locale()==='zh-Hans'?zh:en;
    const fallback=()=>tr('Board unavailable. Close to play locally.','周榜暂不可用，关闭后仍可本地游玩。');
    let version=0,level=1,canStart=false;
    function label(){
      button.title=tr('Weekly rankings','全球周榜');
      button.setAttribute('aria-label',button.title);
    }
    function reset(){
      version++;
      weekly.cancel();
      list.replaceChildren();
      dates.textContent=info.textContent='';
      canStart=false;
      busy(false);
    }
    function busy(value){
      for(const node of [scope,period,refresh,retry,appeal])node.disabled=value;
      start.disabled=value||!canStart;
    }
    function close(){
      reset();
      if(dialog.open)dialog.close();
    }
    function entry(row,mine){
      const line=document.createElement('div');
      if(mine)line.className='mine';
      const rank=document.createElement('b'),name=document.createElement('span');
      const race=document.createElement('small'),points=document.createElement('strong');
      rank.textContent='#'+row.rank;
      name.textContent=(mine?tr('You · ','我 · '):'')+row.alias;
      race.textContent=raceName(row.level);
      points.textContent=row.score.toLocaleString(locale());
      name.append(race);
      line.append(rank,name,points);
      list.append(line);
    }
    function valid(row){
      return row&&Number.isSafeInteger(row.rank)&&row.rank>0&&Number.isSafeInteger(row.score)&&
        Number.isInteger(row.level)&&row.level>=1&&row.level<=50&&
        typeof row.alias==='string'&&/^[A-Za-z]+-[A-F0-9]{6}$/.test(row.alias)&&row.alias.length<=20;
    }
    function show(board,filter){
      if(board?.status==='paused'){
        info.textContent=tr('Rankings paused. Local races are still available.','周榜已暂停，仍可本地游玩。');
        return;
      }
      if(board?.status!=='ok'||board.level!==filter||!Array.isArray(board.rows)||board.rows.length>10||
        !board.rows.every(valid)||(board.me!==null&&!valid(board.me))||
        !Number.isSafeInteger(board.total)||board.total<board.rows.length||
        !Number.isFinite(new Date(board.start).getTime())||board.end-board.start!==604800000){
        info.textContent=fallback();
        return;
      }
      const date=ms=>new Date(ms).toLocaleDateString(locale(),{month:'short',day:'numeric',timeZone:'UTC'});
      dates.textContent=date(board.start)+' – '+date(board.end-1)+' UTC · '+board.total+
        tr(board.total===1?' player':' players',' 人');
      if(board.me&&!board.rows.some(r=>r.alias===board.me.alias))entry(board.me,true);
      for(const row of board.rows)entry(row,row.alias===board.me?.alias);
      if(!board.rows.length)list.textContent=tr('No verified finishes yet','暂无已验证成绩');
      info.textContent=tr('Best single score under a random name. Resets Monday 00:00 UTC.',
        '以随机昵称展示单局最高分，每周一 00:00 UTC 换榜。');
      const state=api.status();
      if(state==='pending')info.textContent=tr('Result pending. Retry to confirm.','成绩待确认，请重试提交。');
      if(state==='submitting')info.textContent=tr('Checking result… Refresh shortly.','正在验证成绩，请稍后刷新。');
      if(state==='quarantined')info.textContent=tr('Last result held for review.','上一局成绩未通过验证，可申请复核。');
      canStart=state!=='pending'&&state!=='submitting';
      start.disabled=!canStart;
    }
    async function load(){
      const seq=++version;
      const filter=scope.value==='0'?0:level;
      list.replaceChildren();
      dates.textContent='';
      info.textContent=tr('Loading rankings…','正在加载排名…');
      start.hidden=period.value!=='0';
      canStart=false;
      start.disabled=true;
      appeal.hidden=retry.hidden=true;
      const board=await weekly.board(filter,Number(period.value));
      if(seq!==version||!dialog.open)return;
      const last=weekly.last();
      if(seq!==version||!dialog.open)return;
      appeal.hidden=!last;
      if(last)appeal.textContent=tr('Review ','复核 ')+raceName(last.level);
      retry.hidden=api.status()!=='pending';
      show(board,filter);
    }
    async function action(fn){
      const seq=++version;
      busy(true);
      info.textContent=tr('Please wait…','请稍候…');
      const result=await fn();
      if(seq!==version||!dialog.open)return;
      busy(false);
      return result;
    }
    competition.onAccess(enabled=>{
      button.hidden=!enabled;
      if(!enabled)close();
    });
    root.GameI18n.subscribe(label);
    label();
    button.onclick=()=>{
      if(button.hidden)return;
      level=selected();
      el('Title').textContent='🏆 '+button.title;
      el('Close').setAttribute('aria-label',tr('Close','关闭'));
      scope.setAttribute('aria-label',tr('Ranking','榜单'));
      period.setAttribute('aria-label',tr('Week','周次'));
      scope.options[0].textContent=tr('Worldwide','全球总榜');
      scope.options[1].textContent=raceName(level);
      period.options[0].textContent=tr('This week','本周');
      period.options[1].textContent=tr('Last week','上周');
      scope.value=period.value='0';
      refresh.textContent=tr('Refresh','刷新');
      retry.textContent=tr('Retry result','重试提交');
      start.textContent=tr('Compete · ','参加周榜 · ')+raceName(level);
      retry.hidden=appeal.hidden=true;
      dialog.showModal();
      void load();
    };
    el('Close').onclick=close;
    dialog.oncancel=reset;
    scope.onchange=period.onchange=refresh.onclick=load;
    start.onclick=async()=>{
      const ready=await action(()=>weekly.prepare(level));
      if(ready===undefined)return;
      if(ready&&play(level)){close();return;}
      weekly.cancel();
      info.textContent=tr('Could not start this race. Refresh or play locally.','暂时无法参赛，请刷新或本地游玩。');
    };
    retry.onclick=async()=>{
      if(await action(api.retry)!==undefined)void load();
    };
    appeal.onclick=async()=>{
      const result=await action(weekly.appeal);
      if(!result)return;
      if(result.status!=='ok'){
        info.textContent=result.status==='denied'?tr('Review window closed.','复核期限已过。'):fallback();
      }else{
        info.textContent=result.state==='reviewed'?tr('Review complete.','复核已完成。'):
          tr('Review requested. Tap again to check.','已申请复核，再次点击可查询进度。');
      }
    };
  }
  root.SnackWeekly=Object.freeze({mount});
})(globalThis);
