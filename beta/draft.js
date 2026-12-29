// Ordinary beta tour only. All decisions use the race clock and deterministic roster.
(function(root){
  'use strict';
  const {matches,transformRunnerNumber:change,legalBib,bibGroup}=root.GameMath;
  const multipliers=[1,5,20,100],legacyVersion='draft-v1';
  function roster(g){
    return [...g.runners,...g.departing].filter(r=>!r.bibGone&&g.onScreen(r));
  }
  // Retain the v1 rules for previously recorded local replays.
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
  // Start with a playable midpoint. Try reusing the whole lineup, then
  // replace one or two unused bibs, preserving every city and tray check.
  function openingMidpoint(director,numbers,supplies,seed){
    const c=director.config, allowed=n=>legalBib(n,c)&&!c.allowed.includes(n);
    const candidates=new Map();
    function add(mid,step){
      if(!Number.isInteger(mid)||!step||mid-step<2||step>Math.max(36,mid/2))return;
      const p=[mid,mid-step,mid+step];
      if(!p.every(allowed))return;
      const missing=p.filter(n=>!numbers.includes(n)).length;
      const bonus=supplies.some(s=>matches(s.number,mid));
      const rank=missing*12+(bonus?0:7)+(step>12?4:0)+(mid>100?3:0);
      candidates.set(p.join(),{p,rank});
    }
    for(const a of numbers){
      for(const b of numbers)if(b>a){
        add((a+b)/2,(b-a)/2);
        add(a,b-a);add(b,b-a);
      }
      for(let d=1;d<=12;d++)add(a,d);
    }
    const list=[...candidates.values()];
    if(!list.length)return null;
    const offset=seed%list.length;
    const order=list.slice(offset).concat(list.slice(0,offset)).sort((a,b)=>a.rank-b.rank);
    for(const {p} of order)if(place(director,numbers,supplies,p)){
      director.recentBibs=numbers.slice();
      return p;
    }
    return null;
  }

  const seconds=5,epsilon=1e-8;
  // These are world-space limits, before the outer lanes leave each camera.
  const finishY=g=>[535,535,550,615,615][g.config.cityIndex]??535;

  // Keep timed invitations only for replaying draft-v2 recordings.
  class Invitations {
    constructor(){
      this.invitation=null;
      this.total=0;
      this.best=0;
      this.nextAt=Infinity;
      this.burst=null;
    }
    opening(director,numbers,supplies,seed){
      this.first=openingMidpoint(director,numbers,supplies,seed);
    }
    stage(runners){
      if(!this.first)return;
      // Only before countdown. Give the first puzzle enough road ahead.
      const slots=runners.slice().sort((a,b)=>a.y-b.y);
      const front=slots.slice(0,3);
      for(const number of this.first){
        if(front.some(r=>r.number===number))continue;
        const a=runners.find(r=>r.number===number);
        const b=front.find(r=>!this.first.includes(r.number));
        if(!a||!b)continue;
        a.number=a.spawnNumber=b.number;b.number=b.spawnNumber=number;
      }
    }
    plan(g,others){
      // Weights are advisory. NumberDirector still enforces the original
      // number pool, difficulty, tray coverage and repetition constraints.
      const active=others.filter(r=>!r.bibGone&&r.y<finishY(g)-45&&!r.drafted);
      const wanted=new Map(),supplies=g.suppliesList();
      function prefer(n,d,mid){
        if(d<=0 || !Number.isInteger(n) || !legalBib(n,g.config))return;
        const rank=(d<=12?7:d<=30?4:1)+(supplies.some(s=>matches(s.number,mid))?3:0);
        wanted.set(n,Math.max(rank,wanted.get(n)||0));
      }
      for(const a of active)for(const b of active)if(b.number>a.number){
        const x=a.number,y=b.number;
        prefer((x+y)/2,(y-x)/2,(x+y)/2);
        prefer(2*x-y,y-x,x);
        prefer(2*y-x,y-x,y);
      }
      return wanted;
    }
    current(g){
      const q=this.invitation;
      return q&&g.remaining>q.until+epsilon?q:null;
    }
    tick(g){
      if(this.invitation&&!this.current(g)){
        this.invitation=null;
        this.nextAt=g.remaining-1;
      }
      if(this.invitation||g.remaining>this.nextAt||g.remaining<seconds+.1||
         g.goFlash>0||g.pendingSupply||g.throwing||g.mega?.cast||g.phase!=='playing')return false;
      this.nextAt=g.remaining-.16;
      const end=finishY(g);
      const live=g.runners.filter(r=>!r.bibGone&&r.y<end-48&&g.onScreen(r)&&
        g.runnerY(r)>65&&g.runnerX(r)>22&&g.runnerX(r)<368);
      const supplies=g.suppliesList();
      let chosen=null,best=-Infinity;
      for(const lead of live){
        const center=lead.number,pairs=[];
        const used=new Set();
        for(const lo of live){
          if(lo.number>=center||lo.drafted||used.has(lo.number))continue;
          const hi=live.find(r=>!r.drafted&&r.number===2*center-lo.number);
          if(!hi)continue;
          used.add(lo.number);
          pairs.push([lo,hi]);
        }
        if(!pairs.length)continue;
        pairs.sort((a,b)=>b[0].number-a[0].number);
        const members=pairs.slice(0,3).flat();
        const step=center-members[0].number;
        const score=members.length*10+(supplies.some(s=>matches(s.number,center))?8:0)
          -Math.min(15,step/2)-Math.max(...members.map(r=>r.y),lead.y)/100
          -(this.last===center?12:0)-Math.min(5,lead.successes*2);
        if(score>best){chosen={lead,center,members};best=score;}
      }
      if(!chosen)return false;
      const {lead,center,members}=chosen;
      const runners=[lead,...members];
      // Record the invitation once. No replacement, supply swap or passing
      // helper may rewrite the question while the player is solving it.
      this.invitation={start:g.remaining,until:g.remaining-seconds,lead,center,members,
        numbers:members.map(r=>r.number),base:multipliers[members.length/2],
        pace:new Map(runners.map(r=>[r,(end-r.y)/(seconds+.2)]))};
      this.last=center;
      return true;
    }
    pace(r){
      return this.invitation?.pace.get(r)??Infinity;
    }
    waving(r){
      const q=this.invitation;
      return !!q&&r!==q.lead&&q.pace.has(r);
    }
    capture(g,target){
      const q=this.current(g);
      return q&&target.number===q.center&&!target.bibGone&&g.onScreen(target)?q:null;
    }
    options(g,target){
      const q=g.throwing?.invitation||this.current(g);
      const choice=!!q&&roster(g).some(r=>r.number!==q.center&&matches(g.supplies.held.number,r.number));
      return {opportunity:!!q,attempt:!!q&&target.number===q.center,choice};
    }
    settle(g,runner,shot,divisible){
      runner.drafted=false;
      // A directly served helper can leave. Its original contribution stays
      // on the sign until the end of this invitation.
      this.invitation?.pace.delete(runner);
      const q=shot.invitation;
      if(!q){
        if(shot.mega&&this.invitation?.lead===runner)this.invitation=null;
        return 1;
      }
      this.invitation=null;
      this.nextAt=g.remaining-1.7;
      const size=q.members.length+1;
      const factor=q.base*(divisible?2:1);
      for(const r of q.members)if(q.pace.has(r))r.drafted=true;
      this.burst={...q,at:g.remaining,size,factor,perfect:divisible,runner};
      this.total++;this.best=Math.max(size,this.best);
      return factor;
    }
  }
  // A team belongs to the runners, not the values on their bibs. Spending
  // one triple leaves every other combination of those runners available.
  const teamKey=(a,b,c)=>[a.id,b.id,c.id].sort((x,y)=>x-y).join('/');
  const guardDuration=g=>seconds+Math.max(0,g.goFlash||0,
    g.throwing ? .88-(g.throwing.elapsed||0) : 0);
  class DynamicDraft extends Invitations {
    constructor(){
      super();
      this.spent=new Set();
      this.targets=new Map();
      this.guards=new Map();
      this.limits=new Map();
      this.live=[];
      this.bibs=[];
    }

    // Scan at most nine active runners. Rebuild only on entry, exit, a bib
    // change or a hit. Neither the hint nor any timer decides eligibility.
    available(g){
      const previous=this.live.length;
      let count=0,changed=this.dirty;
      for(const r of g.runners){
        if(r.bibGone||r.number==null||!g.onScreen(r)||g.draftBibVisible?.(r)===false)continue;
        if(r!==this.live[count]||r.number!==this.bibs[count])changed=true;
        this.live[count]=r;
        this.bibs[count++]=r.number;
      }
      if(!changed&&count===previous)return this.targets;
      this.live.length=this.bibs.length=count;
      this.dirty=false;
      const targets=new Map();
      for(const lead of this.live){
        const center=lead.number,pairs=[],seen=new Set();
        for(const lo of this.live){
          if(lo.number>=center||seen.has(lo.number))continue;
          const high=2*center-lo.number;
          for(const hi of this.live){
            if(hi.number!==high)continue;
            const key=teamKey(lo,lead,hi);
            if(this.spent.has(key))continue;
            pairs.push({lo,hi,key});
            seen.add(lo.number);
            break;
          }
        }
        if(!pairs.length)continue;
        // Keep the displayed pair stable as other pairs join its midpoint.
        const first=this.invitation?.lead===lead?this.invitation.keys[0]:null;
        pairs.sort((a,b)=>Number(b.key===first)-Number(a.key===first)||b.lo.number-a.lo.number);
        const members=[],keys=[];
        for(const {lo,hi,key} of pairs.slice(0,3)){
          members.push(lo,hi);
          keys.push(key);
        }
        targets.set(lead,{lead,center,members,keys,base:multipliers[keys.length],
          numbers:members.map(r=>r.number)});
      }
      this.targets=targets;
      return targets;
    }

    // Keep the original speed calculation for draft-v3 recordings.
    makeGuard(g,group,duration){
      return {until:g.remaining-duration,limits:group.map(r=>{
        const distance=g.draftRunway?.(r)??Math.max(0,finishY(g)-r.y);
        return [r,distance/(duration+.2)];
      })};
    }
    // Five seconds protects the opportunity from an early exit. An expired
    // speed limit never expires a team or restarts on an unrelated roster edit.
    protect(g,targets){
      if(this.protectedTargets!==targets){
        const next=new Map();
        const duration=guardDuration(g);
        for(const q of targets.values())q.keys.forEach((key,i)=>{
          let guard=this.guards.get(key);
          if(!guard){
            const group=[q.lead,q.members[2*i],q.members[2*i+1]];
            guard=this.makeGuard(g,group,duration);
          }
          if(guard)next.set(key,guard);
        });
        this.guards=next;
        this.protectedTargets=targets;
      }else if(g.remaining>this.nextRelease+epsilon)return;
      this.applyLimits(g);
    }
    applyLimits(g){
      this.nextRelease=-Infinity;
      this.limits.clear();
      for(const guard of this.guards.values()){
        if(g.remaining<=guard.until+epsilon)continue;
        this.nextRelease=Math.max(this.nextRelease,guard.until);
        for(const [r,cap] of guard.limits)this.limits.set(r,Math.min(cap,this.pace(r)));
      }
    }
    pace(r){return this.limits.get(r)??Infinity;}
    current(g){
      const q=this.invitation;
      if(!q)return null;
      const team=this.available(g).get(q.lead);
      return team?.keys[0]===q.keys[0]&&team.center===q.center?team:null;
    }
    tick(g){
      if(g.phase!=='playing'||g.remaining<=0)return false;
      const targets=this.available(g);
      this.protect(g,targets);
      const current=this.current(g);
      if(current){
        current.start=this.invitation.start;
        this.invitation=current;
        return false;
      }
      this.invitation=null;
      if(!targets.size||g.remaining>this.nextAt||g.goFlash>0||
         g.pendingSupply||(g.throwing&&!g.throwing.hit)||g.mega?.cast)return false;
      const chosen=this.choose(g,targets);
      if(!chosen)return false;
      chosen.start=g.remaining;
      this.invitation=chosen;
      return true;
    }
    choose(g,targets){
      const supplies=g.suppliesList();
      let chosen=null,best=-Infinity;
      for(const q of targets.values()){
        const {lead,center,members}=q;
        // A near-exit runner still counts, even when a clearer hint wins.
        const group=[lead,members[0],members[1]];
        const clear=group.every(r=>g.runnerY(r)>65&&g.runnerY(r)<675&&
          g.runnerX(r)>20&&g.runnerX(r)<370);
        const score=(clear?100:0)+members.length*10+(supplies.some(s=>matches(s.number,center))?8:0)
          -Math.min(15,(center-members[0].number)/2)-Math.max(...group.map(r=>r.y))/100
          -Math.min(5,lead.successes*2);
        if(score>best){chosen=q;best=score;}
      }
      return chosen;
    }
    waving(r){
      const q=this.invitation;
      return !!q&&(r===q.members[0]||r===q.members[1]);
    }
    capture(g,target){
      if(g.phase!=='playing'||g.remaining<=0||g.mega?.cast)return null;
      return this.available(g).get(target)??null;
    }
    options(g,target){
      const targets=this.available(g);
      const attempt=g.throwing?!!g.throwing.invitation:targets.has(target);
      const opportunity=attempt||targets.size>0;
      const choice=opportunity&&this.live.some(r=>!targets.has(r)&&
        r!==g.throwing?.invitation?.lead&&matches(g.supplies.held.number,r.number));
      return {opportunity,attempt,choice};
    }
    settle(g,runner,shot,divisible){
      const q=shot.invitation;
      if(!q||q.lead!==runner||q.keys.some(key=>this.spent.has(key)))return 1;
      // A five/seven-person hit spends each participating triple once.
      // Any additional pair that arrives later can still use this midpoint.
      for(const key of q.keys)this.spent.add(key);
      this.dirty=true;
      this.invitation=null;
      this.nextAt=g.remaining-1.55;
      const size=q.members.length+1,factor=q.base*(divisible?2:1);
      this.burst={...q,at:g.remaining,size,factor,perfect:divisible,runner};
      this.total++;this.best=Math.max(size,this.best);
      return factor;
    }
  }

  class MovingDraft extends DynamicDraft {
    limitBoost(r,boosted){
      return Math.min(boosted,Math.max(r.baseSpeed,this.pace(r)));
    }
    makeGuard(g,group,duration){
      if(g.remaining+epsilon<duration)return null;
      const limits=[];
      for(const r of group){
        // Leave room for the whole bib. Only slow boosts, never an ordinary
        // stride. If one runner is too close to the exit let all three run.
        const cap=g.draftTravel(r)/(duration+.2);
        if(cap<r.baseSpeed)return null;
        limits.push([r,cap]);
      }
      return {until:g.remaining-duration,limits};
    }
    choose(g,targets){
      const duration=guardDuration(g);
      if(g.remaining+epsilon<duration)return null;
      // A team can wait behind another clue or a previous hit animation.
      // Recheck the road left when the wave actually starts.
      if(this.checked===targets&&g.remaining>this.retryAt)return null;
      this.checked=targets;
      this.retryAt=g.remaining-.2;
      const choices=[],guards=new Map();
      for(const q of targets.values()){
        for(let i=0;i<q.keys.length;i++){
          const group=[q.lead,q.members[2*i],q.members[2*i+1]];
          const guard=this.makeGuard(g,group,duration);
          if(!guard)continue;
          // Another pair may be approaching the exit at this same midpoint.
          // Keep every pair for scoring, but show a pair with room to wave.
          if(i){
            q.keys.unshift(...q.keys.splice(i,1));
            q.members.unshift(...q.members.splice(2*i,2));
            q.numbers.unshift(...q.numbers.splice(2*i,2));
          }
          guards.set(q,guard);
          choices.push(q);
          break;
        }
      }
      const chosen=super.choose(g,choices);
      if(chosen){
        this.guards.set(chosen.keys[0],guards.get(chosen));
        this.applyLimits(g);
      }
      return chosen;
    }
  }

  Draft.prototype.opening=opening;
  root.SnackDraft={version:'draft-v4',dynamicVersion:'draft-v3',timedVersion:'draft-v2',legacyVersion,
    Draft:MovingDraft,Dynamic:DynamicDraft,Timed:Invitations,Legacy:Draft,
    team,opening,priorities,openingMidpoint};
})(globalThis);


(function(root){
  if(!root.document)return;
  const {Draft}=root.SnackDraft;
  const zh=()=>GameI18n.locale()==='zh-Hans';
  const help=document.createElement('p');
  help.id='draftHelp';
  document.querySelector('[data-i18n="mega.help"]').after(help);
  function translate(){
    help.textContent=zh()?
      '破风联动 · 普通巡回赛中，只要三人在场且号码等距，就能用任意补给投中间数。例如 21、24、27，投 24。举手只是提示，没举手也能组队。同一组三人每局只计一次，换队友可再次破风。三人、五人、七人分别得 ×5、×20、×100。同时符合乘除配对，奖励再翻倍并更新号码。只命中中间数时保留原号码。一投多响单独计分。':
      'Draft Link · In a tour race, throw any snack at the middle of three evenly spaced bibs. For 21, 24 and 27, hit 24. Waves are hints. Any live trio can score once per race, even without a wave. Teams of 3, 5 and 7 score ×5, ×20 and ×100. A divisibility match doubles the bonus and changes the bib. Otherwise the bib stays the same. Mega Hit scores separately.';
  }
  translate();
  GameI18n.subscribe(translate);
  Draft.prototype.summary=function(){
    return zh()?'破风 '+this.total+' 次 · 最多 '+this.best+' 人':'Drafts '+this.total+' · Best team '+this.best;
  };
  Draft.prototype.equation=function(q){return q.numbers[0]+' · '+q.center+' · '+q.numbers[1];};
  const ink='#09253b',mint='#52ffdc',gold='#ffdc5f';
  function box(c,x,y,w,h,r,fill,edge,line=1){
    c.beginPath();
    if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
    if(fill){c.fillStyle=fill;c.fill()}
    if(edge){c.lineWidth=line;c.strokeStyle=edge;c.stroke()}
  }
  function text(c,value,x,y,size,color,width){
    c.font='900 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.fillText(value,x,y,width);
  }
  // A foam race glove swivels around the cuff of the raised forearm.
  // All paths are shared by every costume and camera.
  const glove=new Path2D('M-6 1 Q-12 -3 -14 -10 Q-14 -14 -11 -13 L-7 -9 L-9 -20 Q-9 -24 -6 -23 L-4 -14 L-4 -25 Q-2 -28 0 -25 L1 -15 L2 -24 Q5 -27 6 -23 L6 -14 L8 -20 Q12 -22 12 -17 L10 -7 Q10 -2 6 1 Z');
  root.SnackDraft.drawGlove=function(c,p,calm){
    const {age,side}=p.wave,s=p.scale;
    c.save();
    c.translate(p.x+side*24*s,p.y-(side>0?39:42)*s);
    c.scale(-side*Math.max(.76,s),Math.max(.76,s));
    c.rotate(-.38+(calm?0:.39*Math.sin(age*10)));
    c.lineJoin='round';c.lineCap='round';
    c.lineWidth=4.4;c.strokeStyle=ink;c.stroke(glove);
    c.fillStyle=gold;c.fill(glove);
    c.strokeStyle='#fffabc';c.lineWidth=1.4;c.stroke(glove);
    box(c,-7,-2,14,6,2,mint,ink,2);
    c.beginPath();c.moveTo(-3,-6);c.quadraticCurveTo(0,-10,5,-8);
    c.lineWidth=1.7;c.strokeStyle='#9c5312';c.stroke();
    c.beginPath();c.moveTo(-17,-19);c.lineTo(-22,-23);c.moveTo(-13,-26);c.lineTo(-16,-32);
    c.lineWidth=5;c.strokeStyle=ink;c.stroke();c.lineWidth=2.5;c.strokeStyle=mint;c.stroke();
    c.restore();
  };
  // Mirrored at the shoulder. The long flight feathers and the shorter
  // coverts turn on separate pivots as the wing opens, beats and glides.
  const flight=new Path2D(
    'M0 6 Q1 -13 20 -19 C37 -23 55 -32 65 -47 Q66 -31 49 -18 '+
    'Q58 -21 64 -27 Q61 -14 43 -7 Q51 -8 57 -12 Q53 -2 34 2 '+
    'Q42 3 46 1 Q39 9 23 9 Q28 12 32 12 Q19 18 0 6Z');
  const feathers=new Path2D(
    'M8 1 Q13 -16 27 -19 Q49 -25 63 -42 Q52 -22 31 -15 '+
    'Q42 -16 58 -23 Q45 -11 28 -9 Q42 -9 51 -10 Q40 -3 24 -3 '+
    'Q33 1 41 2 Q30 6 17 3 Q20 8 27 11 Q14 11 8 1Z');
  const coverts=new Path2D(
    'M0 5 Q2 -16 20 -19 Q29 -20 38 -25 Q36 -18 27 -14 '+
    'Q31 -14 34 -15 Q32 -9 22 -7 Q27 -6 29 -7 Q25 -1 16 -1 '+
    'Q19 2 23 2 Q18 7 8 4 L1 8Z');
  const crest=new Path2D('M2 1 Q5 -15 20 -17 Q29 -19 36 -22 Q29 -16 18 -14 Q7 -11 2 1Z');
  // Short, tapered brush strokes. All coordinates are local to one runner.
  const gust=new Path2D(
    'M-9 0 C19 -21 2 -39 23 -67 C8 -41 26 -19 -9 0Z '+
    'M1 -2 Q15 -12 15 -32 Q19 -13 1 -2Z');
  const flick=new Path2D('M0 0 Q-7 -19 7 -37 Q-3 -18 0 0Z');
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const duration=1.55;

  function wing(c,side,open,beat){
    c.save();
    c.scale(side,1);
    c.translate(8,0);
    c.rotate((1-open)*.86+beat*.18);
    c.scale(.55+.45*open,.79+.21*open);
    c.save();
    c.rotate(beat*.08);
    c.fillStyle='#c3e2ff85';c.fill(flight);
    c.strokeStyle='#ffffff';c.lineWidth=1.6;c.stroke(flight);
    c.fillStyle='#fcfeffcc';c.fill(feathers);
    c.restore();
    c.fillStyle='#e7f5ff99';c.fill(coverts);
    c.fillStyle='#ffffff';c.fill(crest);
    c.restore();
  }

  function wind(c,side,t,lead){
    c.save();
    c.scale(side,1);
    c.fillStyle='white';
    for(let i=0;i<(lead?3:2);i++){
      const u=(t*1.58+i*.36+(side>0 ? .16 : 0))%1;
      c.save();
      c.globalAlpha*=Math.sin(Math.PI*u);
      c.translate(22+12*i+9*u,57-62*u-i*25);
      c.rotate(-.13+.22*u);
      c.scale(1,lead ? 1.17 : 1);
      c.fill(i===0?gust:flick);
      c.restore();
    }
    c.restore();
  }

  Draft.prototype.activeBurst=function(g){
    const b=this.burst;
    return b&&g.remaining<=b.at&&b.at-g.remaining<duration?b:null;
  };
  Draft.prototype.hasWings=function(g,r){
    const b=this.activeBurst(g);
    return !!b&&!r.bibGone&&(r===b.runner||b.members.includes(r));
  };
  Draft.prototype.drawWake=function(c,g,runners,poses,aspect,calm){
    const b=this.activeBurst(g);
    if(!b||g.phase!=='playing')return;
    const age=b.at-g.remaining;
    const fade=1-smooth((age-.86)/(duration-.86));
    for(let i=0;i<runners.length;i++){
      const r=runners[i];
      if(!this.hasWings(g,r))continue;
      const lead=r===b.runner;
      // The two runners in each pair catch the same gust, just after the leader.
      const pair=lead?0:1+Math.floor(b.members.indexOf(r)/2);
      const t=age-pair*.065;
      if(t<=0)continue;
      const p=poses[i],size=lead ? 1 : b.size===3 ? .82 : .69;
      const opacity=(lead ? .91 : .74)*smooth(t/.09)*fade;
      const open=calm?1:smooth(t/.19);
      const beat=calm?0:Math.sin((t-.22)*11)*(.92-.4*smooth(t));
      const direction=g.trackAngle(r);
      c.save();
      c.globalAlpha*=calm?opacity*.78:opacity;
      c.translate(p.x+(p.lean||0)*56*p.scale,p.y-15*p.scale);
      const scale=Math.max(.54,p.scale)*size;
      c.scale(scale*aspect,scale);
      if(!calm){
        c.save();c.rotate(direction);
        wind(c,-1,t,lead);wind(c,1,t,lead);
        c.restore();
      }
      c.rotate(direction*.14);
      c.lineJoin='round';
      wing(c,-1,open,beat);wing(c,1,open,beat);
      c.restore();
    }
  };

  Draft.prototype.draw=function(c,g){
    const q=this.current(g),data=q||this.activeBurst(g);
    if(!data)return;
    c.save();c.textAlign='center';c.textBaseline='middle';
    c.translate(9,74);
    const height=q?70:61;
    box(c,0,3,139,height,12,'#061225aa');
    box(c,0,0,139,height,12,ink,'#ffffff58',1);
    if(q){
      text(c,zh()?'找中间数':'FIND MIDDLE',69,13,13,mint,121);
      box(c,54,24,31,25,7,'#195268');
      text(c,(zh()?'任意':'ANY')+' ×'+q.base,34,59,12,'#ffffff',56);
      text(c,(zh()?'配对':'MATCH')+' ×'+q.base*2,100,59,12,gold,68);
    }else{
      const title=data.perfect?(zh()?'完美破风':'PERFECT'):(zh()?'破风':'DRAFT');
      text(c,title+'  ×'+data.factor,69,14,15,gold,126);
    }
    text(c,data.numbers[0],29,37,21,'white',43);
    text(c,q?'?':data.center,69,37,22,q?mint:gold,q?24:39);
    text(c,data.numbers[1],110,37,21,'white',43);
    c.restore();
  };
})(globalThis);
