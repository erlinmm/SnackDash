(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const date=d=>new Date(d*86400000).toISOString().slice(0,10);
  const pct=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—';
  const seconds=(ms,n)=>n?(ms/n/1000).toFixed(1):'—';
  const duration=(ms,n)=>n?seconds(ms,n)+' 秒':'—';
  const cities=['东京','首尔','伦敦','柏林','阿姆斯特丹'];
  const modes={tour:'巡回赛',daily:'每日谜题',endless:'无限模式',duel:'双人对战',boss:'Boss 战'};
  const titles=['日期 UTC','访问游客','新增','DAU','局数','完赛','秒 / 局','秒 / 活跃游客'];
  let token='',data,timeout,request=0;
  function add(parent,tag,text,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    node.textContent=text??'';parent.append(node);return node;
  }
  function card(id,title,value,hint){
    const node=add(el(id),'article',title);
    add(node,'strong',value);add(node,'span',hint);
  }
  function table(id,headers,rows){
    const node=el(id);node.replaceChildren();
    const tab=add(node,'table'),head=add(add(tab,'thead'),'tr');
    for(const title of headers)add(head,'th',title);
    const body=add(tab,'tbody');
    for(const row of rows){
      const tr=add(body,'tr');
      for(const v of row)add(tr,'td',v,String(v).endsWith('%')?'rate':'');
    }
    if(!rows.length)add(add(body,'tr'),'td','暂无样本').colSpan=headers.length;
  }
  function trend(){
    const metric=el('chartMetric').value,chart=el('chart'),axis=el('axis');
    chart.replaceChildren();axis.replaceChildren();
    const values=data.rows.map(r=>metric==='mean'?Number(seconds(r.ms,r.runs))||0:r[metric]);
    const max=Math.max(1,...values);
    values.forEach((v,i)=>{
      const col=add(chart,'div',values.length<=7?v:'');
      col.title=date(data.rows[i].day)+' · '+v;
      const ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg'),rect=document.createElementNS(ns,'rect');
      svg.setAttribute('height',String(Math.round(124*v/max)));
      rect.setAttribute('width','100%');rect.setAttribute('height','100%');rect.setAttribute('rx','4');
      svg.append(rect);col.append(svg);
    });
    add(axis,'span',date(data.rows[0].day));add(axis,'span','峰值 '+Math.max(...values));add(axis,'span','今天');
  }
  const label=i=>cities[Math.floor(i/10)]+' '+String(i%10+1).padStart(2,'0');
  const ratio=(a,b)=>b?a+' / '+b:'—';
  function features(){
    const level=Number(el('scope').value);
    const selected=data.levels.filter(r=>!level||r.level===level);
    const sum=k=>selected.reduce((a,r)=>a+r[k],0);
    const games=sum('runs');
    el('heat').replaceChildren();
    card('heat','巡回赛开局',games,'完成 '+sum('finished')+' 局');
    for(const [key,title] of [['fever','Fever'],['inferno','Inferno']]){
      card('heat',title+' 到达率',pct(sum(key+'Games'),games),sum(key+'Games')+' 局 · '+sum(key+'s')+' 次');
    }
    const list=el('featureCards');list.replaceChildren();
    for(const [name,title] of Object.entries(data.catalog)){
      const r=data.features.find(f=>f.level===level&&f.name===name);
      add(list,'h3',title);
      if(!r){add(list,'p','暂无样本');continue;}
      const group=add(list,'div',null,'cards');group.id='stat-'+name;
      const rate=(title,n,d,unit)=>card(group.id,title,pct(n,d),ratio(n,d)+' '+unit);
      rate('遇到机会',r.eligible,r.players,'人');
      rate('有机会后成功',r.users,r.eligible,'人');
      rate(name==='mega_hit'?'发动率':'尝试率',r.attempts,r.opportunities,'次');
      rate('尝试后成功',r.triggers,r.attempts,'次');
      rate('跨局复用',r.repeatUsers,r.repeatBase,'人');
      add(list,'p','有机会 '+r.eligibleGames+' 局　成功 '+r.usedGames+' 局　触发 '+r.triggers+' 次');
      if(name==='mega_hit'){
        const multi=sum('multiple'),empty=sum('empty'),miss=sum('invalid');
        add(list,'p','成功命中多人 '+multi+' 次（占发动的 '+pct(multi,r.attempts)+'）　单人 '+(r.triggers-multi)+
          ' 次　空放 '+empty+' 次　选错 '+miss+' 次　未结算 '+(r.attempts-empty-miss-r.triggers)+' 次','insight');
      }else{
        add(list,'p',(name==='multi_hit'?'同时有新目标可选时，仍选择追投':'有其他选项时仍选择此玩法')+
          '　'+pct(r.picks,r.choices)+'　'+ratio(r.picks,r.choices)+' 次','insight');
      }
    }
  }
  function levels(){
    const city=Number(el('city').value),rows=[],milestones=[],totals=[],ids=[];
    const names=Object.keys(data.catalog);
    for(let i=0;i<50;i++){
      if(city!==-1&&city!==Math.floor(i/10))continue;
      ids.push(i+1);
      const r=data.levels.find(row=>row.level===i+1)||{players:0,runs:0,wins:0,finished:0,winners:0};
      rows.push([label(i),pct(r.wins,r.runs),r.players,r.runs,r.wins,r.finished-r.wins,r.runs-r.finished,
        duration(r.ms,r.runs),r.winners,pct(r.winners,r.players)]);
      milestones.push([label(i),r.runs,r.at15??0,r.at30??0,r.at45??0,r.finished,r.quits??0,r.incomplete??0,
        pct(r.hits,r.hits+r.misses),r.runs?(r.combos/r.runs).toFixed(1):'—']);
      totals.push([label(i),r.fevers??0,r.infernos??0,...names.map(name=>{
        const f=data.features.find(row=>row.name===name&&row.level===i+1);
        return f?ratio(f.triggers,f.opportunities):'—';
      })]);
    }
    table('levels',['关卡','通过率','游客','开局','通过','未通过','未结算','平均每局','过关人数','人数通过率'],rows);
    table('progress',['关卡','开局','15 秒','30 秒','45 秒','完赛','退出','中断或进行中','命中率','局均最高连击'],milestones);
    table('triggers',['关卡','Fever','Inferno',...Object.values(data.catalog)],totals);
    for(const id of ['levels','progress','triggers']){
      el(id).querySelectorAll('tbody tr').forEach((tr,i)=>{
        const td=tr.firstChild,title=td.textContent;td.replaceChildren();
        add(td,'button',title,'jump').onclick=()=>{
          el('scope').value=ids[i];features();el('scope').closest('section').scrollIntoView();
        };
      });
    }
  }
  const daily=()=>data.rows.map(r=>[date(r.day),r.visitors,r.fresh,r.players,r.runs,r.finished,seconds(r.ms,r.runs),seconds(r.ms,r.players)]);
  function draw(){
    const {rows,visitors,retention,cohorts}=data,today=rows.at(-1);
    el('stamp').textContent=date(rows[0].day)+' 至 '+date(today.day)+'　更新于 '+new Date(data.now).toISOString().slice(11,16)+' UTC';
    el('coverage').textContent=(data.enabled?'':'采集已关闭。')+'除儿童留存外，仅含自愿参加的成年游客，按浏览器内的本地档案去重。未授权访问、登录后游玩及调试局不计入。';
    el('summary').replaceChildren();
    card('summary','区间访问游客',visitors,'新增 '+rows.reduce((n,r)=>n+r.fresh,0)+' 人');
    card('summary','今日访问游客',today.visitors,'新增 '+today.fresh+' 人');
    card('summary','今日 DAU',today.players,'开局占比 '+pct(today.players,today.visitors));
    card('summary','今日游戏局数',today.runs,'完赛 '+today.finished+' 局');
    card('summary','今日平均每局',duration(today.ms,today.runs),'人均 '+duration(today.ms,today.players));
    trend();table('daysTable',titles,daily().reverse());
    el('childRates').replaceChildren();
    for(const r of data.childRetention||[])card('childRates','D'+r.age,pct(r.returned,r.eligible),r.returned+' / '+r.eligible);
    el('rates').replaceChildren();
    for(const r of retention)card('rates','D'+r.age,pct(r.returned,r.eligible),r.returned+' / '+r.eligible);
    table('cohorts',['首访日期','新增',...retention.map(r=>'D'+r.age)],
      cohorts.map(c=>[date(c.day),c.fresh,...c.returns.map(n=>n===null?'—':n+' · '+pct(n,c.fresh))]).reverse());
    levels();features();
    table('modes',['模式','活跃游客','局数','完赛率','平均每局'],
      data.modes.map(r=>[modes[r.mode],r.players,r.runs,pct(r.finished,r.runs),duration(r.ms,r.runs)]));
  }
  function exit(message=''){
    ++request;token='';data=null;clearTimeout(timeout);
    el('login').hidden=false;el('key').value='';
    el('exit').hidden=el('board').hidden=true;
    for(const id of ['summary','stamp','chart','axis','daysTable','childRates','rates','cohorts','modes','levels','featureCards','heat','progress','triggers'])el(id).replaceChildren();
    el('message').textContent=message;
  }
  function touch(){
    if(!token)return;
    clearTimeout(timeout);timeout=setTimeout(()=>exit('已自动退出。'),900000);
  }
  async function load(){
    const id=++request;
    el('message').textContent='正在读取汇总数据…';
    try{
      const res=await fetch('/api/admin',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({days:Number(el('days').value)})});
      if(id!==request)return;
      if(!res.ok)return exit(res.status===429?'请求频繁，请稍后重试。':'请检查管理员密钥或服务配置。');
      const report=await res.json();
      if(id!==request)return;
      data=report;draw();touch();
      el('message').textContent='';el('login').hidden=true;el('board').hidden=el('exit').hidden=false;
    }catch{if(id===request)exit('读取失败，请检查网络或服务状态。');}
  }
  for(const [i,name] of cities.entries())add(el('city'),'option',name).value=i;
  for(let i=0;i<50;i++)add(el('scope'),'option',label(i)).value=i+1;
  el('scope').onchange=features;
  el('login').onsubmit=e=>{e.preventDefault();token=el('key').value.trim();el('key').value='';touch();void load();};
  el('exit').onclick=()=>exit();
  el('chartMetric').onchange=trend;el('city').onchange=levels;
  el('refresh').onclick=el('days').onchange=load;
  function download(name,rows){
    const csv=rows.map(row=>row.join(',')).join('\r\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    link.download='SnackDash-'+name+'-'+date(data.rows[0].day)+'-'+date(data.rows.at(-1).day)+'.csv';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1500);
  }
  el('export').onclick=()=>download('daily',[titles,...daily()]);
  el('exportFeatures').onclick=()=>{
    const rows=[['关卡','开局','玩家','过关局数','过关玩家','15秒','30秒','45秒','完赛','退出','中断或进行中',
      '命中','失误','Fever次数','Inferno次数','Mega多人','Mega空放','Mega选错']];
    const fields=['机会','尝试','触发','自由选择机会','主动选择','有机会人数','成功人数','可观察复用人数','跨局复用人数'];
    for(const key of Object.keys(data.catalog))rows[0].push(...fields.map(f=>key+' '+f));
    for(const l of data.levels){
      const row=[label(l.level-1),l.runs,l.players,l.wins,l.winners,l.at15,l.at30,l.at45,l.finished,l.quits,
        l.incomplete,l.hits,l.misses,l.fevers,l.infernos,l.multiple,l.empty,l.invalid];
      for(const key of Object.keys(data.catalog)){
        const r=data.features.find(v=>v.level===l.level&&v.name===key);
        row.push(...(r?[r.opportunities,r.attempts,r.triggers,r.choices,r.picks,r.eligible,r.users,r.repeatBase,r.repeatUsers]:
          Array(fields.length).fill('')));
      }
      rows.push(row);
    }
    download('features',rows);
  };
  for(const name of ['pointerdown','keydown','scroll'])addEventListener(name,touch,true);
  addEventListener('pagehide',()=>exit());
})();
