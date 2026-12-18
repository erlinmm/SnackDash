'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),m=require('../src/js/math.js'),nCity=5;
const fp=name=>path.join(root,'src','js',name+'.js');
const config={seeds:[7300,7799],nCity,sha256_math:crypto.createHash('sha256').update(fs.readFileSync(fp('math'))).digest('hex')};
const levels=[],cities=[];
let pairs=0,top=0,d5=0;
for(const cfg of m.LEVELS.slice(0,nCity*10)){
 const row={level:cfg.level,n:0,available:0,choice:0};
 assert.equal(cfg.seconds,60);assert.equal(m.GOAL,1000);
 for(let s=7300;s<=7799;s++){
   const d=new m.NumberDirector(cfg,m.seededRandom(s)),{numbers,held}=d.createLineup(),v=d.createSupplies(numbers,held),h=v.held.number;
   const f=numbers.filter(x=>m.matches(h,x)).map(x=>v.queue.some(y=>m.matches(y.number,m.transformRunnerNumber(x,h))));
   assert.ok(f.length>0);row.n++;row.available+=Number(f.includes(true));row.choice+=Number(f.includes(true)&&f.includes(false));
 }
 for(let s of cfg.allowed)for(let r=2;r<=cfg.runnerMax;r++)if(m.matches(s,r)&&m.legalBib(r,cfg)){
  const x=m.pairDifficultyScore(s,r);pairs++;top=Math.max(top,x.score);d5+=Number(x.level===5)
 }
 levels.push(row);
}
const ag=rows=>Object.fromEntries(['n','available','choice'].map(k=>[k,rows.reduce((t,r)=>t+r[k],0)]));
for(let i=0;i<nCity;i++)cities.push({name:m.CITIES[i].id,...ag(levels.slice(i*10,i*10+10))});
const score=misses=>{let sum=0,c=0,f=false;for(let i=1;i<=20;i++){const v=m.resolveHit(c,f,0,!misses.includes(i));sum+=v.delta;c=v.combo;f=v.fever}return sum};
assert.deepEqual([score([7,14]),score([13,20])],[213,1110]);
let count=0;for(let a=1;a<20;a++)for(let b=a+1;b<=20;b++)count+=Number(score([a,b])>=m.GOAL);
assert.equal(count,84);
const solve=(bib,steps)=>{for(const s of steps){if(!m.matches(s,bib))return null;bib=m.transformRunnerNumber(bib,s)}return bib};
assert.deepEqual([24,30,20].map(b=>solve(b,[2,5,3])),[null,9,null]);
const out={config,all:ag(levels),cities,pairs,top:+top.toFixed(3),d5,count,levels};
assert.deepEqual(out,require('./five_city.json'));
