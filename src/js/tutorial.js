// The guide owns an isolated Tokyo scene. No race timers or learning updates run here.
(function(root){
  'use strict';
  function orderHand(g){
    const all=g.suppliesList();
    const [held,...queue]=[2,10,5].map(n=>all.find(s=>s.number===n));
    g.supplies={held,queue};
  }
  function opening(g){
    const middle=g.runners.reduce((a,b)=>Math.abs(a.y-260)<Math.abs(b.y-260)?a:b);
    const other=g.runners.find(r=>r.number===40);
    if(other)other.number=other.spawnNumber=middle.number;
    middle.number=middle.spawnNumber=40;
    orderHand(g);
    g.assertReady();
    return {last:null,helped:false,independent:false,assisted:false};
  }
  function record(state,id,correct){
    if(correct && state.last===id)state[state.helped?'assisted':'independent']=true;
    state.last=correct?id:null;
  }
  function guide(g,{tr,audio,tokyo,calm}){
    const el=id=>document.getElementById(id);
    const target=g.makeRunner(30,355,0),decoy=g.makeRunner(33,270,.67);
    g.runners=[target,decoy];
    orderHand(g);
    g.phase='guide';
    let step=0,explained=false;
    const focus=el('guideFocus');
    function display(){
      el('guideCount').textContent=tr('guide.title')+'   '+Math.min(step+1,3)+' / 3';
      el('guideMath').textContent=['30 ÷ 2 = ?','30 ÷ 2 = 15','15 ÷ 5 = ?','15 ÷ 5 = 3'][step];
      el('guideCopy').textContent=tr(['guide.first','guide.swap','guide.again','guide.done'][step]);
      el('guideNext').textContent=tr(step===3?'guide.play':'guide.skip');
      el('matchHint').textContent=step===3?'30 → 15 → 3':tr('guide.practice');
      focus.classList.toggle('tray-focus',step===1);
      focus.hidden=step===3||!!g.throwing;
      g.syncHUD();
    }
    function tap(x,y){
      if(g.throwing||step===3)return;
      if(step===1 && ((Math.abs(x-50)<38 && y<=82)||tokyo.tableSlot(x,y,0)===0)){
        const s=g.supplies;
        [s.held,s.queue[0]]=[s.queue[0],s.held];
        audio.swapConfirm();step++;explained=false;display();update(0);return;
      }
      if(step!==1 && Math.abs(x-g.runnerX(target))<=52 && Math.abs(y-target.y)<=78){
        g.launch(target);focus.hidden=true;return;
      }
      if(!explained){
        explained=true;
        el('guideCopy').textContent=tr(['guide.even','guide.pick','guide.five'][step]);
      }
    }
    function update(dt){
      const slow=step===3?dt:dt*.58;
      g.sceneTime+=slow;
      if(!calm()){
        target.y=Math.min(step===3?478:401,target.y+slow*(step===3?95:6));
        decoy.y=Math.min(315,decoy.y+slow*5);
      }
      const flight=g.throwing;
      if(flight && (flight.elapsed+=slow)>=.41){
        tokyo.impact(g,target,true,flight.supply);
        target.number=root.GameMath.transformRunnerNumber(target.number,flight.supply.number);
        target.successes++;
        audio.combo(target.successes);
        g.throwing=null;
        if(!step){
          const s=g.supplies;
          const used=s.held;
          s.held=s.queue.shift();s.queue.push(used);
        }
        step++;explained=false;display();
      }
      focus.style.left=(step===1?50:g.runnerX(target))/3.9+'%';
      focus.style.top=(step===1?36:target.y-6)/7+'%';
    }
    display();update(0);
    return {tap,update};
  }
  root.SnackTutorial=Object.freeze({guide,opening,record});
})(globalThis);
