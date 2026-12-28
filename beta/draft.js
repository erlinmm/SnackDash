// Ordinary beta tour only. All decisions use the race clock and deterministic roster.
(function(root){
  'use strict';
  const {matches,transformRunnerNumber:change,legalBib,bibGroup}=root.GameMath;
  const multipliers=[1,5,20,100],version='draft-v1';
  function roster(g){
    return [...g.runners,...g.departing].filter(r=>!r.bibGone&&g.onScreen(r));
  }
  // Each symmetric pair must be complete before the next layer is considered.
  // A previous leader can be represented by its bib or its pace board, never both.
  function team(runners,lead,center,step,board){
    const pool=new Map();
    for(const r of runners){
      if(r.id!==lead.id&&!r.drafted&&!pool.has(r.number))pool.set(r.number,r);
    }
    if(board&&board.id!==lead.id&&!pool.has(board.number)&&!runners.some(r=>r.id===board.id))
      pool.set(board.number,board);
    const members=[];
    for(let layer=1;layer<=3;layer++){
      const a=pool.get(center-layer*step),b=pool.get(center+layer*step);
      if(!a||!b)break;
      members.push(a,b);
    }
    return members;
  }

  // Find a legal placement without changing supply draws, pool quotas or difficulty constraints.
  function place(director,numbers,supplies,pattern){
    const c=director.config;
    if(new Set(pattern).size!==pattern.length||pattern.some(n=>!legalBib(n,c)||c.allowed.includes(n)))return false;
    const missing=pattern.filter(n=>!numbers.includes(n));
    const slots=numbers.map((n,i)=>pattern.includes(n)?-1:i).filter(i=>i>=0);
    function insert(j){
      if(j===missing.length)return director.check(numbers,supplies);
      const n=missing[j];
      for(const i of slots){
        const old=numbers[i];
        if(pattern.includes(old)||bibGroup(old)!==bibGroup(n))continue;
        numbers[i]=n;
        if(insert(j+1))return true;
        numbers[i]=old;
      }
      return false;
    }
    return insert(0);
  }

  function opening(director,numbers,supplies,seed){
    // Work backwards from a desired center. A missing wing may also be made
    // with another supply, e.g. 60 / 2 before 72 / 3, with 21, 27 and 18.
    const c=director.config;
    const patterns=[];
    for(const {number:s} of supplies){
      for(let n=2;n<=c.runnerMax;n+=1){
        if(!matches(s,n)||!legalBib(n,c)||c.allowed.includes(n))continue;
        const v=change(n,s),a=v-s,b=v+s;
        if(a<2||b>c.runnerMax)continue;
        const plan=[n,a,b];
        if(seed%4===0){
          for(const {number:k} of supplies){
            if(k===s)continue;
            for(const sign of [-1,1]){
              const wing=v+sign*2*s;
              if(wing>1&&!numbers.includes(wing))patterns.push([n,a,b,v-sign*2*s,wing*k]);
              if(v+sign*s>1&&!numbers.includes(v+sign*s))patterns.push([n,v-sign*s,(v+sign*s)*k]);
            }
          }
        }
        patterns.push(plan);
      }
    }
    // Start at a seeded offset to avoid showing the same worked example each race.
    if(!patterns.length)return false;
    const offset=seed%patterns.length;
    for(let j=0;j<patterns.length;j++){
      const p=patterns[(j+offset)%patterns.length];
      if(place(director,numbers,supplies,p)){
        director.recentBibs=numbers.slice();
        return true;
      }
    }
    return false;
  }

  // Score only candidates already cleared by NumberDirector. Prefer completing
  // existing pairs, then preparing a future leader or a second throw.
  function priorities(runners,supplies,board,config){
    const available=new Set(runners.filter(r=>!r.drafted).map(r=>r.number));
    if(board)available.add(board.number);
    const wanted=new Map();
    function want(n,w){
      if(!available.has(n)&&legalBib(n,config))wanted.set(n,Math.max(w,wanted.get(n)||0));
    }
    const hits=[];
    for(const {number:s} of supplies)for(const r of runners){
      if(matches(s,r.number))hits.push({s,r,v:change(r.number,s)});
    }
    for(const {s,r,v} of hits){
      for(let i=1;i<=3;i++){
        const a=v-i*s,b=v+i*s;
        if(a<2||a===r.number||b===r.number)break;
        if(available.has(a)&&available.has(b))continue;
        for(const [x,y] of [[a,b],[b,a]]){
          if(available.has(x))continue;
          const setup=hits.some(h=>h.s!==s&&h.r!==r&&h.r.number!==y&&h.v===y);
          if(available.has(y))want(x,10*i);
          else if(setup)want(x,7*i);
          else if(legalBib(y,config)&&!config.allowed.includes(y))want(x,2);
          if(available.has(y))for(const k of supplies)if(k.number!==s)want(x*k.number,6*i);
        }
        break;
      }
    }
    for(const {number:s} of supplies)for(const x of available){
      for(const v of [x-s,x+s]){
        if(v<=s)continue;
        const y=2*v-x;
        if(available.has(y))want(v*s,10);
        else if(hits.some(h=>h.s!==s&&h.v===y&&h.r.number!==x))want(v*s,7);
        else if(legalBib(y,config)&&!config.allowed.includes(y))want(v*s,1);
      }
    }
    return wanted;
  }

  class Draft {
    constructor(){
      this.board=null;
      this.total=0;
      this.best=0;
    }
    current(g){
      return this.board&&g.remaining>this.board.until+1e-8?this.board:null;
    }
    plan(g,others){
      return priorities(others.filter(r=>!r.bibGone),g.suppliesList(),this.current(g),g.config);
    }
    options(g,target){
      const runners=roster(g),s=g.supplies.held.number,board=this.current(g);
      let opportunity=false,attempt=false,other=false;
      for(const r of runners){
        if(!matches(s,r.number))continue;
        if(team(runners,r,change(r.number,s),s,board).length){
          opportunity=true;
          if(r===target)attempt=true;
        }else other=true;
      }
      return {opportunity,attempt,choice:opportunity&&other};
    }
    hit(g,runner,center,step){
      const members=team(roster(g),runner,center,step,this.current(g));
      runner.drafted=false;
      this.board={id:runner.id,number:center,until:g.remaining-4,ghost:true};
      this.burst=null;
      if(!members.length)return 1;
      for(const r of members)if(!r.ghost)r.drafted=true;
      const size=members.length+1;
      this.total++;
      this.best=Math.max(size,this.best);
      const factor=multipliers[members.length/2];
      this.burst={at:g.remaining,runner,members,size,center,factor};
      return factor;
    }
  }
  root.SnackDraft={version,Draft,team,opening,priorities};
})(globalThis);

// Small trackside pace clock below the supply tray. Keep the flight path and bibs clear.
(function(root){
  'use strict';
  if(!root.document)return;
  const zh=()=>GameI18n.locale()==='zh-Hans';
  const help=document.createElement('p');
  help.id='draftHelp';
  document.querySelector('[data-i18n="mega.help"]').after(help);
  function translate(){
    help.textContent=zh()?
      '破风联动 · 普通巡回赛中，投 3 给 72 号，得到 24。若有 21 和 27（24 ± 3），三人一起破风，得分 ×5。再集齐 18 和 30（±6）得 ×20，再加 15 和 33（±9）得 ×100。不能跳层。配速牌保留上一次命中后的号码 4 秒，跑者离场也能助攻。同一人只算一次，助攻后需再次直接命中才能再助攻。一投多响不触发破风。':
      'Draft Link · In an ordinary tour race, throw 3 to 72 to make 24. Pair 21 and 27 (24 ± 3) to score ×5. Add 18 and 30 (±6) for ×20, then 15 and 33 (±9) for ×100. Complete each pair in order. Your last result stays on the pace board for 4 seconds, even if the runner leaves. Each runner counts once and needs another direct hit to assist again. Mega Hit does not trigger a draft.';
  }
  translate();
  GameI18n.subscribe(translate);
  const {Draft}=root.SnackDraft;
  Draft.prototype.summary=function(){
    return zh()?'破风 '+this.total+' 次 · 最多 '+this.best+' 人':'Drafts '+this.total+' · Best team '+this.best;
  };
  const aqua='#70ffe0',gold='#ffdc6d',ink='#102946';
  function plate(c,x,y,w,h,edge){
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,9);else c.rect(x,y,w,h);
    c.fillStyle=ink;c.fill();c.lineWidth=2;c.strokeStyle=edge;c.stroke();
  }
  function label(c,value,x,y,size,color,width){
    c.font='900 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.fillText(value,x,y,width);
  }
  function trail(c,a,b,t,layer,calm){
    const bend=(layer%2?1:-1)*Math.min(48,Math.abs(a.y-b.y)*.24+14);
    const mx=(a.x+b.x)/2+bend,my=(a.y+b.y)/2-16;
    c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(mx,my,b.x,b.y);
    c.strokeStyle='#0c4859';c.lineWidth=5;c.stroke();
    c.strokeStyle=layer<2?aqua:gold;c.lineWidth=2.5;c.stroke();
    if(!calm){
      c.setLineDash([8,20]);c.lineDashOffset=-t*100;
      c.strokeStyle='#ffffff';c.lineWidth=3;c.stroke();c.setLineDash([]);
    }
    c.beginPath();c.ellipse(b.x,b.y,18,6,0,0,Math.PI*2);c.stroke();
  }
  Draft.prototype.draw=function(c,g,calm,scale,offset,plateFor){
    const board=this.current(g),burst=this.burst,age=burst?burst.at-g.remaining:Infinity;
    const intro=!this.board&&g.remaining>54&&g.goFlash<=0;
    if(!board&&!intro)return;
    c.save();c.textAlign='center';c.textBaseline='middle';c.lineCap='round';
    if(intro){
      plate(c,12,95,111,29,aqua);
      label(c,(zh()?'破风  结果 ±':'Draft  ±')+g.supplies.held.number,67,109,14,aqua,99);
      c.restore();return;
    }
    const show=age<1.48;
    if(show){
      const foot=r=>r.ghost?{x:108,y:130}:
        {x:g.runnerX(r),y:g.runnerY(r)+offset(r)+42*scale(r)};
      const a=foot(burst.runner);
      c.save();c.globalAlpha=Math.min(.94,(1.48-age)*4);
      // Let the slipstream pass behind the number plates.
      c.beginPath();c.rect(0,0,390,700);
      for(const r of g.runners){
        const b=plateFor?.(r);
        if(b)c.rect(b.cx-b.width/2-2,b.cy-b.height/2-2,b.width+4,b.height+4);
      }
      c.clip('evenodd');
      burst.members.forEach((r,i)=>{
        if(!calm&&age<Math.floor(i/2)*.09)return;
        trail(c,a,foot(r),age,i,calm);
      });
      c.restore();
    }
    const left=g.remaining-board.until;
    c.translate(0,17);
    plate(c,12,78,110,show?79:43,show?gold:aqua);
    label(c,zh()?'配速':'PACE',34,96,12,aqua,34);
    label(c,board.number,72,96,23,'white',40);
    label(c,Math.ceil(left)+'s',106,96,12,gold,23);
    c.fillStyle='#38516a';c.fillRect(21,111,92,4);
    c.fillStyle=left<1?gold:aqua;c.fillRect(21,111,92*left/4,4);
    if(show){
      label(c,(zh()?burst.size+' 人破风':'Draft '+burst.size)+' ×'+burst.factor,67,129,14,gold,102);
      const pair=Math.min(burst.members.length/2-1,Math.floor(age/.4))*2;
      const [lo,hi]=burst.members.slice(pair,pair+2);
      label(c,lo.number+' · '+burst.center+' · '+hi.number,67,145,12,'white',100);
    }
    c.restore();
  };
})(globalThis);
