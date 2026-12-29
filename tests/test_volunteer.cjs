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

const london=require('../src/js/london.js')();
const berlin=require('../src/js/berlin.js')();
const routes=[null,null,london,berlin,require('../src/js/amsterdam.js')(berlin)];
const neutralScale=(runner,z,cheer)=>{
  assert.equal(cheer,false);
  assert.equal(runner.successes,0);
  assert.equal(runner.look.height,1);
  const d=z/700;
  return (.66+.48*d)*(2/3+d/3);
};
const heightAt=scope.createCrowdHeight(neutralScale,routes);

test('street heights invert the planted shoe projection, including the approaches',()=>{
  for(const [city,track] of routes.entries()){
    let last=0;
    for(let z=track?-track.approachLength:0;z<=700;z+=4){
      const d=z/700;
      const scale=city>=3||z<0?track.bodyScale(z):(.66+.48*d)*(2/3+d/3);
      const floor=city>=3?track.groundY(z):(city===2?track.projectY(z):z)+42*scale;
      const h=heightAt(city,floor);
      assert.ok(h>=112*scale-.01 && h<=112*scale*1.10,'wrong body size at '+[city,z]);
      assert.ok(h>last);
      last=h;
    }
  }
  // A bridge spectator beside a normal runner, plus all five stations.
  assert.ok(heightAt(4,384)>79 && heightAt(4,384)<84);
  for(const [city,ground] of [252,252,252,berlin.desk.ground,313].entries()){
    const staff=[84,84,66,80,78][city];
    const h=heightAt(city,ground);
    assert.ok(h>=staff*.84 && h<=staff);
  }
});

test('all fifty lineups use unique full-body cells with no cropped runner heads or police in the race',()=>{
  const locals=Array.from({length:5},()=>({})),visitors={};
  const audience=scope.SnackAudience({},locals,visitors,heightAt);
  for(let level=1;level<=50;level++){
    const cityIndex=Math.floor((level-1)/10);
    const game={config:{cityIndex,level},sceneTime:1.3};
    const rows=audience.raceCast(cityIndex,level);
    const seen=new Set();
    let count=0,corrected=0;
    const aspect=1/1.32;
    const ctx=new Proxy({scale(x,y){
      if(Math.abs(x)===aspect && y===1)corrected++;
    },drawImage(sheet,x,y,w,h,...dest){
      const actor=rows[count++];
      const ratio=dest[3]*(184/200)/heightAt(cityIndex,actor.y);
      assert.ok(ratio>.87 && ratio<1.08,'wrong spectator scale at '+[level,actor.x,actor.y]);
      assert.ok(sheet===locals[cityIndex]||sheet===visitors);
      assert.equal(w,180);assert.equal(h,200);assert.ok(x>=0&&x<720);
      assert.ok(y>=0&&y<(sheet===visitors?1600:800));
      assert.ok(dest.every(Number.isFinite));
      seen.add((sheet===visitors?'guest':'local')+y);
    }},{get:(obj,key)=>obj[key]??(()=>{})});
    audience.race(ctx,game,{lantern(){}},aspect);
    assert.equal(corrected,rows.length);
    assert.equal(seen.size,rows.length);
    assert.ok(rows.every(actor=>actor.role!=='officer'));
    if(cityIndex===3)assert.ok(rows.some(actor=>actor.role==='scarf'));
  }
});

test('bonus crowds follow street depth while newspaper photos retain their own framing',()=>{
  const visitors={},locals=routes.map(()=>({})),regent={};
  const audience=scope.SnackAudience(regent,locals,visitors,heightAt);
  const painted=[];
  const ctx=new Proxy({drawImage(sheet,...a){
    painted.push(a[7]*(sheet===regent?1/1.03:184/200));
  }},{get:(obj,key)=>obj[key]??(()=>{})});
  for(const city of [0,1,2,4]){
    const tools={lantern(){}};
    audience.paint(ctx,city,1,0,0,0,tools,false);
    const line=audience.cast[city].slice().sort((a,b)=>a.y-b.y);
    assert.equal(painted.length,line.length);
    for(const actor of line){
      const ratio=painted.shift()/heightAt(city,actor.y);
      assert.ok(ratio>.87&&ratio<1.08);
    }
    audience.paint(ctx,city,1,0,0,0,tools,true);
    assert.deepEqual(painted.splice(0).map(Math.round),[58,58,66,66,74,74,82,82]);
  }
  audience.officer(ctx,72,541,2,1,1);
  audience.officer(ctx,334,186,3,-1,1,1.04);
  assert.ok(Math.abs(painted[0]-heightAt(3,541))<.001);
  assert.ok(Math.abs(painted[1]-67*1.04)<.001);
});
