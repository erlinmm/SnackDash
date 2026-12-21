// Local World Tour replay protocol. No profile, renderer, network or wall clock.
(function(root){
  'use strict';
  const version=1,hz=60,maxActions=4096,maxTicks=7200;
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const requireValid=ok=>{if(!ok)throw Error('Invalid or incompatible race replay');};

  class Clock {
    constructor(){
      this.tick=0;
      this.fraction=0;
    }
    advance(seconds,step){
      requireValid(Number.isFinite(seconds)&&seconds>=0);
      this.fraction+=seconds*hz;
      const count=Math.floor(this.fraction+1e-8);
      this.fraction-=count;
      for(let i=0;i<count;i++){
        this.tick++;
        if(step(1/hz)===false)break;
      }
    }
    get ms(){return Math.round(this.tick*1000/hz);}
  }

  function result(g){
    return {ticks:g.clock.tick,score:g.score,correct:g.correct,wrong:g.wrong,
      combo:g.combo,maxCombo:g.maxCombo,award:g.award, souvenir:g.collected,
      nextId:g.nextId,handVersion:g.handVersion,
      supplies:g.suppliesList().map(s=>s.number),
      runners:g.runners.map(r=>[r.id,r.number,r.successes])};
  }

  class Recorder {
    constructor(rules){
      const {rulesVersion,seed,level,bufferInput}=rules;
      this.header={version,rulesVersion,seed,level,bufferInput};
      this.actions=[];
    }
    add(tick,op,value){
      if(!this.actions)return;
      // Overflow invalidates the recording, never the player's actual game.
      if(this.actions.length===maxActions){this.actions=null;return;}
      this.actions.push([tick,op,value]);
    }
    finish(g){
      if(this.actions)this.record={...this.header,opening:!!g.followup,
        actions:this.actions,result:result(g)};
    }
    export(){return this.record?JSON.parse(JSON.stringify(this.record)):null;}
  }

  function validate(tape,build){
    requireValid(tape?.version===version&&integer(tape.seed,0,0xffffffff)&&
      integer(tape.level,1,build.releasedCities*10)&&typeof tape.opening==='boolean'&&
      (!tape.opening||tape.level===1)&&Array.isArray(tape.actions)&&
      tape.actions.length<=maxActions);
    const rules=root.SnackRules.snapshot(tape.level,tape.seed,build,false,
      {...build.options,tutorial:false});
    requireValid(rules.official&&rules.rulesVersion===tape.rulesVersion&&
      rules.bufferInput===tape.bufferInput);
    let previous=0;
    for(const row of tape.actions){
      requireValid(Array.isArray(row)&&row.length===3);
      const [tick,op,n]=row;
      requireValid(integer(tick,previous,maxTicks)&&
        (op==='swap'?integer(n,0,2):op==='target'?integer(n,1,100000):
          (op==='mega'||op==='cancel')&&n===0));
      previous=tick;
    }
    return rules;
  }

  function simulate(tape,build,createRace,fps=60){
    requireValid(integer(fps,1,240));
    const rules=validate(tape,build);
    const g=createRace(rules,tape.opening);
    let index=0;
    function input(){
      while(index<tape.actions.length && tape.actions[index][0]===g.clock.tick){
        const [,op,n]=tape.actions[index++];
        requireValid(g.phase==='playing');
        if(op==='swap')requireValid(g.swapSlot(n));
        else if(op==='mega')requireValid(g.startMega());
        else if(op==='cancel'){
          requireValid(g.buffered);
          g.cancelBuffered();
        }else{
          const runner=g.runners.find(r=>r.id===n)||g.departing.find(r=>r.id===n);
          requireValid(runner && g.selectRunner(runner));
        }
      }
    }
    input();
    while(!g.finished && g.clock.tick<maxTicks)g.advance(1/fps,input);
    requireValid(g.finished && index===tape.actions.length);
    const actual=result(g);
    // Compare by field, independent of JSON property ordering. Never use a
    // reported score or final state to drive the simulation.
    const matches=Object.entries(actual).every(([key,value])=>
      JSON.stringify(value)===JSON.stringify(tape.result?.[key]));
    return {matches,result:actual};
  }
  root.SnackReplay=Object.freeze({Clock,Recorder,simulate,version,hz});
})(globalThis);
