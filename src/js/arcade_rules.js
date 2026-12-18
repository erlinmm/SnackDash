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
      this.sides=[0,1].map(()=>({slots:slots.slice(),active:0,combo:0,hits:0,misses:0,next:0}));
    }
    options(){
      return pool.filter(n=>this.runners.some(r=>matches(n,r.number)));
    }
    score(team){return this.runners.filter(r=>r.owner===team).length;}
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
      r.owner=team;
      r.changed=ms;
      side.combo++;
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

  // Factorable starts. All further factors come from the same 2..12 supply pool.
  const bosses=[
    {starts:[480,600,720,900],seconds:22},
    {starts:[1008,1260,1512,1680],seconds:21},
    {starts:[2520,3024,3960,5040],seconds:20},
    {starts:[7560,9240,11088,12600],seconds:19},
    {starts:[15120,18480,22680,27720],seconds:18}
  ];
  class Boss {
    constructor(city,rng=Math.random){
      const config=bosses[city];
      this.rng=rng;
      this.city=city;
      this.number=BigInt(pick(config.starts,rng));
      this.duration=config.seconds*1000;
      this.next=0;this.hits=0;this.misses=0;
      this.outcome=null;
      this.deal();
    }
    deal(){
      const yes=[],no=[];
      for(const n of pool)(this.number%BigInt(n)===0n?yes:no).push(n);
      // Reserve one divisor before drawing distractors. No rounding, even
      // after many successive multiplications, and equality always wins.
      const count=Math.max(4-no.length,Math.min(yes.length,this.city===0||this.rng()<.5?2:1));
      this.slots=shuffle([...shuffle(yes,this.rng).slice(0,count),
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
      if(hit)this.hits++;else this.misses++;
      this.next=ms+400;
      if(this.number===1n)this.outcome='won';
      else this.deal();
      return {hit,before,n,after:this.number,index,at:ms};
    }
  }
  root.SnackArcadeRules=Object.freeze({Mega,Boss,Duel,bosses,FREEZE_MS,RECHARGE,GRACE_MS,DUEL_MS});
})(globalThis);
