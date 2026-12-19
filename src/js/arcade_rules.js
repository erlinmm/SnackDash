/* Independent of rendering, profile data and the World Tour random stream. */
(function(root){
  'use strict';
  const {matches,transformRunnerNumber}=root.GameMath;
  const FREEZE_MS=2000, RECHARGE=5, GRACE_MS=200, DUEL_MS=60000;
  const pick=(pool,rng)=>pool[Math.floor(rng()*pool.length)];
  function shuffle(pool,rng){
    const out=pool.slice();
    for(let i=out.length-1;i>0;i--){
      const j=Math.floor(rng()*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }

  class EndlessClock {
    constructor(){this.reset(0);}
    reset(combo){
      this.left=Math.max(30,80-combo)/10;
      this.last=null;
    }
    tick(now,available){
      if(this.last!==null)this.left=Math.max(0,this.left-Math.max(0,now-this.last)/1000);
      this.last=available?now:null;
      return this.left===0;
    }
  }

  class Mega {
    constructor(inferno=false){
      this.charge=inferno?RECHARGE:0;
      this.cast=null;
    }
    get ready(){return !this.cast&&this.charge===RECHARGE;}
    ordinaryHit(outcome){
      if(!outcome.inferno)this.charge=0;
      else if(outcome.infernoActivated)this.charge=RECHARGE;
      else this.charge=Math.min(RECHARGE,this.charge+1);
    }
    start(supply,now){
      if(!this.ready)return false;
      this.charge=0;
      this.cast={supply,targets:new Map(),left:FREEZE_MS,last:now};
      return true;
    }
    toggle(runner,point){
      const {targets}=this.cast;
      if(!targets.delete(runner.id))
        targets.set(runner.id,{runner,bib:runner.number,...point});
    }
    // A single failing pair invalidates the entire throw before any bib changes.
    advance(now){
      const c=this.cast;
      if(!c)return null;
      c.left=Math.max(0,c.left-Math.max(0,now-c.last));
      c.last=now;
      if(c.left>0)return null;
      this.cast=null;
      const targets=[...c.targets.values()];
      const miss=targets.find(t=>!matches(c.supply.number,t.bib));
      return {supply:c.supply,targets,miss};
    }
  }

  const pool=[2,3,4,5,6,7,8,9,10,11,12];
  const startingBibs=[12,14,15,16,18,20,21,24,25,27,28,30,32,35,36,40,42,44,45,48,54,55,56,60,63,66,72,77,80,81,84,88,90,96];
  class Duel {
    constructor(rng=Math.random){
      this.rng=rng;
      this.runners=shuffle(startingBibs,rng).slice(0,7).map(number=>({
        number,previous:null,owner:null,changed:-Infinity
      }));
      const slots=shuffle(this.options(),rng).slice(0,4);
      this.sides=[0,1].map(()=>({slots:slots.slice(),active:0,points:0,combo:0,hits:0,misses:0,next:0}));
    }
    options(){
      return pool.filter(n=>this.runners.some(r=>matches(n,r.number)));
    }
    score(team){return this.sides[team].points;}
    choose(team,index){
      if(Number.isInteger(index)&&index>=0&&index<4)this.sides[team].active=index;
    }
    refill(side,index,options){
      const free=options.filter(n=>!side.slots.includes(n));
      // Even a board of seven identical primes must remain playable.
      if(free.length)side.slots[index]=pick(free,this.rng);
    }
    tap(team,index,ms){
      const side=this.sides[team],r=this.runners[index];
      if(!r||!side||ms<side.next||ms>=DUEL_MS)return 'blocked';
      const n=side.slots[side.active];
      const valid=matches(n,r.number);
      // Lock the runner on both screens. The old match always has priority,
      // even when the very same number would also divide the new bib.
      if(ms-r.changed<GRACE_MS&&(matches(n,r.previous)||valid))return 'late';
      side.next=ms+260;
      if(!valid){
        side.combo=0;
        side.misses++;
        return 'miss';
      }
      r.previous=r.number;
      r.number=transformRunnerNumber(r.number,n);
      const multiplier=r.owner===null?1:r.owner===team ? 0.5 : 2;
      r.owner=team;
      r.changed=ms;
      // Duel runners never leave the board. Use the tour's base points
      // without compounding the same permanent runner's multiplier.
      const reward=root.GameMath.resolveHit(side.combo,side.combo>=5,0,true);
      side.points+=reward.delta*multiplier;
      side.combo=reward.combo;
      side.hits++;
      const options=this.options();
      this.refill(side,side.active,options);
      // Never change the other player's held snack underneath an incoming tap.
      for(const [i,player] of this.sides.entries()){
        const enemy=this.runners.filter(athlete=>athlete.owner!==i);
        const useful=enemy.length?options.filter(v=>enemy.some(athlete=>matches(v,athlete.number))):options;
        if(!player.slots.some(v=>useful.includes(v)))
          this.refill(player,(player.active+1)%4,useful);
      }
      return 'hit';
    }
  }

  // Three short divisions share one clock and streak. All starting numbers
  // divide 2^5 * 3^3 * 5 * 7. Stay in this set even after misses so that
  // four distinct snacks always fit without crossing three digits.
  const bossBase=30240n;
  const bosses=[
    {starts:[36,40,48,60],seconds:34},
    {starts:[54,60,72,84],seconds:33},
    {starts:[72,84,90,96],seconds:32},
    {starts:[90,96,108,120],seconds:31},
    {starts:[108,120,126,140],seconds:30}
  ];
  const factors=n=>{
    let count=0;
    for(const f of [2n,3n,5n,7n,11n,13n])while(n%f===0n){count++;n/=f;}
    return count;
  };
  class Boss {
    constructor(city,rng=Math.random){
      const config=bosses[city];
      this.rng=rng;
      this.city=city;
      this.rounds=shuffle(config.starts,rng).slice(0,3).map(BigInt);
      this.round=0;
      this.number=this.rounds[0];
      this.duration=config.seconds*1000;
      this.next=0;this.hits=0;this.misses=0;this.combo=0;this.maxCombo=0;
      this.outcome=null;
      this.deal();
    }
    get fever(){return this.combo>=5;}
    get inferno(){return this.combo>=10;}
    deal(){
      const yes=[],no=[];
      for(const n of pool){
        const product=this.number*BigInt(n);
        if(this.number%BigInt(n)===0n)yes.push(n);
        else if(product<=999n&&bossBase%product===0n)no.push(n);
      }
      // Permit larger divisors when they still leave twelve possible hits
      // on a clean run. After a mistake, offer all routes back down to one.
      const remaining=this.rounds.slice(this.round+1).reduce((sum,n)=>sum+factors(n),0);
      const budget=this.hits+factors(this.number)+remaining-11;
      const legal=this.misses?yes:yes.filter(n=>factors(BigInt(n))<=budget);
      const count=Math.max(4-no.length,Math.min(legal.length,this.rng()<.37?2:1));
      this.slots=shuffle([...shuffle(legal,this.rng).slice(0,count),
        ...shuffle(no,this.rng).slice(0,4-count)],this.rng);
    }
    advance(ms){
      if(!this.outcome&&ms>=this.duration)this.outcome='lost';
      return this.outcome;
    }
    tap(index,ms){
      if(this.advance(ms)||ms<this.next||!this.slots[index])return null;
      const n=BigInt(this.slots[index]),before=this.number;
      const hit=before%n===0n;
      this.number=hit?before/n:before*n;
      if(hit){
        this.hits++;this.combo++;
        this.maxCombo=Math.max(this.maxCombo,this.combo);
      }else{this.misses++;this.combo=0;}
      this.next=ms+400;
      const after=this.number;
      if(after===1n){
        if(this.round+1===this.rounds.length)this.outcome='won';
        else this.number=this.rounds[++this.round];
      }
      if(!this.outcome)this.deal();
      return {hit,before,n,after,index,at:ms};
    }
  }
  root.SnackArcadeRules=Object.freeze({EndlessClock,Mega,Boss,Duel,bosses,FREEZE_MS,RECHARGE,GRACE_MS,DUEL_MS});
})(globalThis);
