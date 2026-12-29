'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const scope=vm.createContext({});
for(const file of ['volunteer','audience']){
  vm.runInContext(fs.readFileSync(require.resolve('../src/js/'+file+'.js'),'utf8'),scope);
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const fixture=(city,sex,mode,bonus=false)=>{
  const motion=scope.createVolunteerMotion();
  const game={bonus,config:{cityIndex:city},sceneTime:0,
    supplies:{held:{type:'water'}},runnerX:r=>r.x,runnerY:r=>r.y};
  const heat=k=>Object.assign(game,{fever:k>0,inferno:k===2});
  heat(mode);
  const place={scale:[.405,.405,.33,.34/.7,92/227.25][city],x:0,y:0,aspect:1,
    ox:city===3?0:111,oy:city===3?0:231};
  const pose=(t,paint=false)=>{
    if(game.throwing){
      game.throwing.elapsed=t;
      game.throwing.hit=t>=.41;
      game.sceneTime=t;
    }
    return motion.pose(game,sex,t,place,paint);
  };
  const launch=(x,y)=>{
    game.sceneTime=0;game.swapCue=null;
    game.throwing={elapsed:0,hit:false,supply:game.supplies.held};
    motion.aim(game,{x,y});
  };
  return {motion,game,pose,launch,heat};
};

test('five cities, six costumes, near and far targets: continuous contact and planted recovery',()=>{
  for(let city=0;city<5;city++)for(const sex of [false,true])for(let mode=0;mode<3;mode++){
    for(const bonus of [false,true]){
      const {game,pose,launch,heat}=fixture(city,sex,mode,bonus);
      const endpoints=[];
      for(const [x,y] of [[46,565],[310,142]]){
        heat(mode);launch(x,y);
        const first=pose(0),t=first.release,contact=pose(t);
        assert.equal(t,!sex&&!mode ? .15 : .105);
        assert.equal(first.row,2*mode+Number(sex));
        assert.equal(contact.held,false);
        assert.ok(contact.grip.x>first.grip.x+5,'needs a forward pass');
        endpoints.push(contact.grip);
        const last=pose(t-1e-6);
        assert.ok(last.held&&dist(last.grip,contact.grip)<.001);
        assert.equal(last.size,contact.size);
        assert.ok(Math.abs(last.angle-contact.angle)<.001);
        assert.ok(pose(t+.06).open>.98,'fingers should open');
        let prev=first;
        for(let j=1;j<=24;j++){
          const p=pose(j/60);
          assert.ok(dist(prev.grip,p.grip)<14,'single step too large');
          assert.ok(Math.abs(Math.hypot(p.ex-p.jointX,p.ey-p.jointY)-p.a)<1e-8);
          assert.ok(Math.abs(Math.hypot(p.wx-p.ex,p.wy-p.ey)-p.b)<1e-8);
          prev=p;
        }
        assert.ok(!prev.held);
        heat((mode+1)%3);
        const pickup=pose(.41);
        assert.ok(pickup.held&&dist(pickup.grip,prev.grip)<1.5,'outfit jump');
        assert.ok(pickup.grip.y>first.grip.y+12,'empty hand should reach the counter');
        const settled=pose(bonus ? .68 : .73);
        game.throwing=null;
        assert.ok(dist(settled.grip,pose(Infinity).grip)<.001,'recovery ran past input window');
      }
      assert.ok(endpoints[1].y<endpoints[0].y-2);
    }
  }
});

test('the first frame after a swap, another swap and immediate throw stays on the painted hand',()=>{
  for(let city=0;city<5;city++){
    const {game,pose,launch,motion}=fixture(city,true,2);
    for(const type of ['water','juice','bar','apple','orange','banana']){
      const s=motion.size(city,{type});
      assert.equal(s,(city>=2 ? .86 : 1)*(['apple','orange'].includes(type)?19:22));
    }
    game.swapCue={age:.16,duration:.45};
    const before=pose(Infinity,true);
    game.swapCue={age:0,duration:.45};
    assert.ok(dist(before.grip,pose(Infinity,true).grip)<.001);
    launch(160,290);
    assert.ok(dist(before.grip,pose(0,true).grip)<.001);
    const hand=pose(.105).grip;
    motion.aim(game,{x:370,y:40});
    assert.ok(dist(hand,pose(.105).grip)<.001,'moving runner changed the launch point');
  }
});

test('all fifty lineups use unique full-body cells with no cropped runner heads or police in the race',()=>{
  const locals=Array.from({length:5},()=>({})),visitors={};
  const audience=scope.SnackAudience({},locals,visitors);
  for(let level=1;level<=50;level++){
    const cityIndex=Math.floor((level-1)/10);
    const game={config:{cityIndex,level},sceneTime:1.3};
    const rows=audience.raceCast(cityIndex,level);
    const seen=new Set();
    const ctx=new Proxy({drawImage(sheet,x,y,w,h,...dest){
      assert.ok(sheet===locals[cityIndex]||sheet===visitors);
      assert.equal(w,180);assert.equal(h,200);assert.ok(x>=0&&x<720);
      assert.ok(y>=0&&y<(sheet===visitors?1600:800));
      assert.ok(dest.every(Number.isFinite));
      seen.add((sheet===visitors?'guest':'local')+y);
    }},{get:(obj,key)=>obj[key]??(()=>{})});
    audience.race(ctx,game,{lantern(){}});
    assert.equal(seen.size,rows.length);
    assert.ok(rows.every(actor=>actor.role!=='officer'));
    if(cityIndex===3)assert.ok(rows.some(actor=>actor.role==='scarf'));
  }
});
