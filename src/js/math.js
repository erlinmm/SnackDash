/* Snack Dash v13: mixed runner number pools, swappable supplies, Fever and Inferno. */
(function(root) {
  'use strict';

  // Race number controls endurance. The city controls all arithmetic rules.
  const RACE_FORMATS = [
    {runners:6,seconds:40,raceBand:'QUARTER MARATHON'},
    {runners:7,seconds:60,raceBand:'HALF MARATHON'},
    {runners:8,seconds:90,raceBand:'FULL MARATHON'},
    {runners:8,seconds:120,raceBand:'ULTRA MARATHON'}
  ];
  const SUPPLY_MIN = 2, SUPPLY_MAX = 12, BOSS_SUPPLY_MAX = 13;
  // Cities 1–9: the six remaining numbers split 77% equally.
  // Sydney: add 13 at 5%; the same six numbers split 72% equally.
  // In a four-number non-repeat window, probabilities are conditioned on
  // eligibility; debt correction keeps long-term totals near these targets.
  function primeFactorCount(n){
    n=Math.abs(Math.trunc(n));
    if(n<2)return 0;
    let count=0,x=n;
    for(let p=2;p*p<=x;p+=(p===2?1:2)){
      while(x%p===0){count++;x/=p;}
    }
    if(x>1)count++;
    return count;
  }
  function cityFactorBias(difficulty){
    return .12+((difficulty-1)/9)*1.12;
  }
  function bibGroup(n){return n<=81?0:n<=144?1:2;}
  const CITY_GROUP_TARGETS = Object.freeze([
    [1,0,0], [.8,.2,0], [.7,.2,.1], [.6,.3,.1], [.5,.3,.2],
    [.4,.3,.3], [.3,.4,.3], [.2,.4,.4], [.1,.5,.4], [.1,.4,.5]
  ]);
  function runnerPoolProbabilities(difficulty){return CITY_GROUP_TARGETS[difficulty-1].slice();}

  // Randomized cumulative rounding keeps the total exact and preserves each
  // group's expected count for any field size. Targets are in tenths.
  function rosterCounts(config,offset){
    const [basic,medium]=runnerPoolProbabilities(config.difficulty);
    const count=p=>Math.floor((Math.round(10*p)*config.runners+offset)/10);
    const a=count(basic), ab=count(basic+medium);
    return [a,ab-a,config.runners-ab];
  }

  // Feasible starting bibs by match limits and group counts. Four passes
  // of same-group replacements diversify the actual opening lineup.
  const ROSTER_SEEDS = {
    1:{
      "0,3,3":[[104,125,132,160,320,378],[98,100,125,288,208,700],[105,120,144,225,832,396],[91,105,98,660,450,448]],
      "1,2,3":[[22,130,110,484,495,360],[4,144,84,792,450,728],[56,105,140,784,441,286],[30,125,143,352,375,625]],
      "0,3,4":[[135,132,117,756,825,880,605],[108,121,99,468,735,330,384],[99,100,135,972,495,231,507],[120,128,91,875,550,675,704]],
      "1,2,4":[[65,108,110,784,243,500,400],[10,112,90,750,351,900,275],[70,128,135,195,198,250,240],[28,112,135,468,162,990,525]],
      "1,3,3":[[25,112,91,140,486,625,605],[16,105,135,144,189,273,891],[8,99,120,117,525,784,490],[70,98,135,117,243,252,231]],
      "0,4,4":[[125,98,130,96,800,784,350,280],[99,84,90,117,704,594,154,385],[98,125,99,130,525,160,882,750],[120,105,84,108,378,572,625,972]],
      "1,3,4":[[63,105,130,112,363,900,294,567],[12,96,130,125,378,675,198,432],[5,91,100,140,693,525,675,576],[77,110,125,105,1000,875,729,338]]
    },
    2:{
      "1,3,2":[[11,84,100,96,560,486],[32,126,110,84,242,448],[28,84,128,99,693,500],[44,99,98,140,750,224]],
      "2,2,2":[[32,70,108,128,252,176],[49,50,128,132,770,968],[5,63,121,88,560,756],[25,64,105,125,726,660]],
      "2,3,1":[[9,7,84,110,98,315],[24,75,121,144,110,154],[22,32,120,105,98,216],[75,27,144,105,121,630]],
      "2,2,3":[[48,54,121,125,448,490,150],[50,49,120,132,189,297,294],[77,3,105,98,980,864,147],[8,45,125,96,440,640,154]],
      "2,3,2":[[66,14,90,135,144,891,168],[49,35,110,144,98,968,462],[7,28,99,125,108,245,224],[16,25,125,121,99,378,784]],
      "3,2,2":[[22,3,7,140,98,162,528],[49,15,6,125,128,256,495],[49,22,63,110,84,243,200],[36,9,25,110,112,686,891]],
      "2,3,3":[[6,45,98,99,135,512,320,162],[81,66,96,90,99,486,280,294],[10,22,105,144,125,605,175,242],[32,5,99,84,140,588,448,196]],
      "2,4,2":[[8,15,144,135,100,121,484,490],[64,16,88,98,135,108,896,500],[22,64,100,125,90,121,875,729],[33,75,108,120,135,125,250,242]],
      "3,3,2":[[2,20,14,140,125,135,880,675],[35,28,12,135,110,125,800,392],[25,56,50,125,140,99,324,880],[9,44,63,105,126,110,189,288]],
      "1,2,3":[[24,88,140,729,588,675],[50,98,132,500,256,768],[7,88,125,165,147,400],[21,99,125,165,825,648]],
      "1,3,3":[[12,135,110,98,147,242,400],[7,125,120,121,484,275,540],[15,121,110,88,693,336,375],[25,88,126,132,704,243,770]],
      "1,3,4":[[30,135,105,99,252,225,375,400],[22,90,144,121,729,686,1000,243],[50,112,100,121,540,400,250,825],[24,135,125,100,525,594,308,640]],
      "1,4,3":[[22,105,135,96,110,196,972,250],[55,135,105,110,125,480,686,500],[33,105,121,144,135,405,165,440],[21,125,135,100,96,175,594,770]],
      "0,3,3":[[112,100,110,576,147,648],[144,88,112,567,160,875],[98,121,100,324,576,245],[121,98,128,875,270,198]],
      "0,4,3":[[121,135,128,110,385,198,770],[90,98,128,105,165,480,735],[112,108,99,110,875,672,147],[100,125,121,140,216,825,945]],
      "1,4,2":[[50,99,121,126,90,729,288],[27,90,126,121,132,810,256],[7,121,105,125,96,864,405],[44,140,125,135,84,220,256]],
      "0,4,4":[[100,108,135,112,250,968,875,704],[88,110,105,121,726,363,405,660],[125,105,99,100,324,605,392,800],[98,88,125,100,225,672,825,324]]
    },
    3:{
      "6,0,0":[[42,40,56,30,44,14],[25,3,60,70,2,27],[25,60,11,66,3,16],[9,2,40,63,35,81]],
      "7,0,0":[[2,18,49,21,10,72,15],[4,44,80,45,30,7,36],[55,14,72,4,27,30,2],[48,20,30,81,36,63,35]],
      "8,0,0":[[8,56,80,36,7,20,16,3],[10,18,70,42,36,55,7,4],[22,77,72,2,15,33,3,27],[49,77,20,60,32,35,36,11]],
      "4,2,0":[[9,36,49,56,105,144],[14,25,48,64,96,105],[60,35,36,56,120,112],[64,63,3,55,84,96]],
      "5,1,0":[[48,81,30,20,63,112],[72,33,25,45,50,144],[7,11,3,60,72,128],[20,36,55,7,48,110]],
      "5,2,0":[[66,56,20,60,4,125,132],[33,63,6,55,72,96,125],[44,42,77,27,50,140,96],[16,24,75,45,70,108,98]],
      "6,1,0":[[55,50,45,2,80,72,110],[49,40,42,27,12,50,88],[16,70,60,63,72,30,98],[56,64,2,20,14,60,108]],
      "6,2,0":[[3,55,50,77,70,16,120,121],[22,9,21,40,33,70,84,144],[63,2,12,16,33,70,100,108],[27,11,55,75,5,70,128,112]],
      "7,1,0":[[60,27,45,28,77,8,80,121],[22,3,20,75,21,60,12,99],[80,7,33,25,14,30,48,98],[44,60,20,15,49,2,77,144]],
      "4,1,1":[[55,63,7,54,144,784],[35,45,28,77,99,288],[30,63,20,56,108,600],[3,36,44,28,96,616]],
      "4,2,1":[[10,77,16,7,125,108,990],[4,27,30,28,110,144,168],[11,36,64,14,120,110,385],[63,54,80,49,100,144,245]],
      "5,1,1":[[72,70,9,35,64,100,264],[56,33,50,24,48,88,490],[70,24,81,21,40,112,270],[22,7,25,2,4,108,165]],
      "5,2,1":[[20,9,2,80,63,112,121,420],[44,49,6,40,7,112,110,396],[56,35,22,14,45,88,108,495],[35,40,10,8,18,98,126,864]],
      "6,1,1":[[3,63,55,20,22,14,84,320],[63,54,20,24,18,40,88,924],[11,14,36,20,7,50,132,250],[63,48,11,6,70,77,112,320]],
      "3,2,1":[[10,3,60,98,135,756],[10,11,25,99,84,980],[27,72,7,100,132,640],[20,9,63,120,84,896]],
      "4,3,0":[[63,77,10,6,132,121,90],[25,24,63,5,105,126,88],[36,12,81,28,90,110,105],[15,18,70,2,84,99,121]],
      "4,3,1":[[42,48,32,63,121,140,144,220],[8,14,33,35,108,84,121,440],[42,70,9,44,121,90,144,160],[60,72,25,32,140,112,108,490]],
      "5,3,0":[[20,15,24,27,70,105,120,126],[8,2,35,45,9,96,140,99],[66,50,10,55,56,112,98,90],[24,10,56,25,22,121,84,140]],
      "3,1,2":[[32,10,3,110,720,196],[50,12,56,120,363,462],[80,30,20,144,275,792],[10,2,33,128,528,945]],
      "3,2,2":[[75,63,80,108,105,192,375],[81,35,70,98,100,648,672],[20,35,49,110,144,600,315],[60,80,11,98,126,600,378]],
      "3,3,1":[[20,72,6,96,110,105,770],[55,56,36,88,121,126,240],[5,44,60,135,99,84,375],[42,8,63,132,90,99,350]],
      "4,2,2":[[12,10,9,70,132,126,896,594],[3,77,32,80,99,98,180,968],[25,16,42,56,121,120,242,405],[16,14,45,36,88,140,726,216]],
      "2,2,2":[[3,44,144,84,224,968],[45,81,84,88,660,1000],[55,35,120,132,180,154],[54,2,105,140,1000,891]],
      "2,2,3":[[50,54,132,144,800,378,875],[3,33,105,126,168,275,616],[27,5,125,84,252,735,486],[24,2,88,121,231,500,540]],
      "2,3,2":[[4,32,108,125,110,810,220],[9,40,112,140,96,432,440],[4,33,121,132,140,750,200],[2,49,108,128,125,245,405]],
      "3,2,3":[[56,49,10,105,132,648,300,495],[20,44,18,135,96,462,384,980],[50,25,35,96,132,175,704,525],[75,15,77,144,126,225,256,242]],
      "3,3,2":[[21,11,40,98,100,121,672,825],[40,36,21,112,90,108,165,686],[49,64,14,125,100,108,490,288],[6,80,60,132,112,88,308,770]]
    }
  };
  const SUPPLY_PROBABILITIES = Object.freeze({
    2:0.02,3:0.07,4:0.10,5:0.02,6:0.77/6,
    7:0.77/6,8:0.77/6,9:0.77/6,10:0.02,
    11:0.77/6,12:0.77/6
  });
  const BOSS_SUPPLY_PROBABILITIES = Object.freeze({
    2:0.02,3:0.07,4:0.10,5:0.02,6:0.12,
    7:0.12,8:0.12,9:0.12,10:0.02,
    11:0.12,12:0.12,13:0.05
  });
  const CITIES = [
    {id:'tokyo',name:'TOKYO',country:'Japan',icon:'🌸',landmark:'TOKYO TOWER',color:'#f68f97',sky:'#ffe1e2',subtitle:'Cherry Blossom Sprint'},
    {id:'seoul',name:'SEOUL',country:'South Korea',icon:'🌉',landmark:'LOTTE WORLD TOWER',color:'#279eaa',sky:'#c2f5ef',subtitle:'Summer on the Han'},
    {id:'london',name:'LONDON',country:'United Kingdom',icon:'👑',landmark:'REGENT STREET',color:'#e7a85a',sky:'#fff0d3',subtitle:'Christmas on Regent Street'},
    {id:'berlin',name:'BERLIN',country:'Germany',icon:'🐻',landmark:'BRANDENBURG GATE',color:'#97be80',sky:'#e5f2d5',subtitle:'Bear-y Fast Run'},
    {id:'amsterdam',name:'AMSTERDAM',country:'Netherlands',icon:'🌷',landmark:'CANAL BRIDGE',color:'#ed9a7c',sky:'#ffead9',subtitle:'Canal-side Snacks'},
    {id:'paris',name:'PARIS',country:'France',icon:'🥐',landmark:'EIFFEL TOWER',color:'#b5a0d8',sky:'#f0e9ff',subtitle:'Bonjour, Banana!'},
    {id:'boston',name:'BOSTON',country:'USA',icon:'🦄',landmark:'FINISH LINE',color:'#d58892',sky:'#ffe3e6',subtitle:'The Great Cheer'},
    {id:'chicago',name:'CHICAGO',country:'USA',icon:'🌬️',landmark:'CHICAGO SKYLINE',color:'#84baca',sky:'#ddf1f4',subtitle:'Windy City Whizz'},
    {id:'newyork',name:'NEW YORK',country:'USA',icon:'🗽',landmark:'CITY SKYLINE',color:'#e7b45e',sky:'#fff0d1',subtitle:'Big Apple Bonanza'},
    {id:'sydney',name:'SYDNEY',country:'Australia',icon:'🦘',landmark:'OPERA HOUSE',color:'#76b9aa',sky:'#def7ed',subtitle:'Harbour-side Hero'}
  ];
  const LEVELS=Array.from({length:100},(_,idx)=>{
    const level=idx+1,cityIndex=Math.floor(idx/10),event=idx%10+1;
    const difficulty=cityIndex+1;
    return {
      level,cityIndex,event,difficulty,
      ...RACE_FORMATS[Math.floor((event-1)/3)],
      supplyMax:difficulty===10?BOSS_SUPPLY_MAX:SUPPLY_MAX,
      runnerMax:difficulty===1?81:1000,
      minMatches:difficulty<=6?2:1,
      maxMatches:difficulty<=6?3:difficulty===10?1:2,
      pace:1+(event-1)*.01
    };
  });
  // A city's marathon committee invites the player to the next city after
  // ANY nine of its ten races have been won. The tenth race stays playable.
  // This computes eligibility only: the UI commits unlocks on menu entry.
  function cityUnlockedCount(best){
    let count=1;
    for(let i=0;i<CITIES.length-1;i++){
      if(cityCleared(best,i)<9)break;
      count++;
    }
    return count;
  }
  function cityCleared(best,index){
    return Array.from({length:10},(_,j)=>index*10+j+1).filter(level=>(best?.[level]??-Infinity)>=10).length;
  }
  const TYPES = ['water','banana','apple','orange','bar','juice'];

  function seededRandom(seed) {
    let a = seed >>> 0;
    return function() {
      a += 0x6D2B79F5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
  function pick(rng, a) { return a[Math.floor(rng() * a.length)]; }
  function matches(s, r) { return s % r === 0 || r % s === 0; }
  function transformRunnerNumber(runnerNumber,supplyNumber){
    if(!Number.isSafeInteger(runnerNumber)||!Number.isSafeInteger(supplyNumber)||
        runnerNumber<2||supplyNumber<2||!matches(supplyNumber,runnerNumber)){
      throw Error('Only a successful whole-number match may transform a runner bib');
    }
    const updated=runnerNumber>supplyNumber ? runnerNumber/supplyNumber : runnerNumber*supplyNumber;
    if(!Number.isSafeInteger(updated))throw Error('Transformed runner number exceeds integer precision');
    return updated;
  }
  // Prime-factor ceiling applies to all freshly generated runner bibs.
  // Cities 1–9: prime factors <=11. Sydney: prime factors <=13.
  // In particular 119 (7×17), 127 and 143 (cities 1–9) cannot spawn.
  function primeFactorsAllowed(n, difficulty) {
    if(!Number.isInteger(n)||n<2)return false;
    const limit=difficulty===10?13:11;
    let remain=n;
    for(let p=2;p*p<=remain;p++){
      if(remain%p!==0)continue;
      if(p>limit)return false;
      while(remain%p===0)remain/=p;
    }
    return remain<=limit;
  }
  // Spawn pool rule: upper set 145–1000, divisible by AT LEAST ONE of 2, 3, or 5.
  function upperSetEligible(n){return Number.isInteger(n)&&n>=145&&n<=1000 && (n%2===0||n%3===0||n%5===0);}
  // Each city keeps its own target percentages for freshly spawned bibs.
  // Six to eight runners means each single roster uses integer group counts;
  // randomizing the cumulative rounding offset meets targets across many rosters.
  function legalBib(n, config) {
    return Number.isInteger(n) && n >= 2 && n <= config.runnerMax &&
      (config.difficulty !== 1 || n <= 81) && primeFactorsAllowed(n,config.difficulty) &&
      (n <= 144 || upperSetEligible(n));
  }
  function countMatches(s, numbers) { return numbers.reduce((n,r) => n + (matches(s,r) ? 1 : 0), 0); }
  // Global Combo: five successes unlock Fever, ten unlock Inferno.
  // Total successful hit score: mode-based Combo reward × runner repeat-hit reward.
  // Normal (Combo 1–4): nextCombo × 2^successes.
  // Fever  (Combo 5–9): nextCombo² × 3^successes.
  // Inferno (Combo 10+): nextCombo² × (nextCombo-9) × 4^successes.
  // Runner repeat-hit multiplier is uncapped; fast runners make long streaks rare.
  // The hits reaching Combo 5 and 10 use their newly activated mode immediately.
  // A miss while powered-up ends the streak without subtracting points.
  function resolveHit(combo,fever,successes,correct){
    if(correct){
      const nextCombo=combo+1, nextFever=nextCombo>=5;
      const nextInferno=nextCombo>=10;
      const runnerMultiplier=Math.pow(nextInferno?4:nextFever?3:2,successes);
      const comboMultiplier=nextInferno?nextCombo**2*(nextCombo-9):nextFever?nextCombo**2:nextCombo;
      return {delta:comboMultiplier*runnerMultiplier,combo:nextCombo,
        fever:nextFever,inferno:nextInferno,activated:!fever&&nextFever,
        infernoActivated:nextInferno&&combo<10,ended:false,runnerMultiplier};
    }
    const runnerMultiplier=Math.pow(2,successes);
    return {delta:fever?0:(successes>0?-runnerMultiplier:-2),combo:0,
      fever:false,inferno:false,activated:false,infernoActivated:false,ended:fever,runnerMultiplier};
  }

  function chooseWithoutRepeating(pool, n, rng) {
    const available = pool.slice();
    const out = [];
    for (let i=0; i<n; i++) {
      // Fallback if a future level is configured with more runners than possible unique bibs.
      if (!available.length) { out.push(pick(rng,pool)); continue; }
      const k = randInt(rng, 0, available.length-1);
      out.push(available[k]);
      available[k] = available[available.length-1];
      available.pop();
    }
    return out;
  }
  function shuffle(rng, a) {
    for (let i=a.length-1; i>0; i--) {
      const j = randInt(rng,0,i);
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }


const CITY_PAIR_DIFFICULTY_TARGETS = Object.freeze([
  [0.65,0.25,0.10,0.00,0.00],
  [0.50,0.30,0.18,0.02,0.00],
  [0.40,0.32,0.22,0.06,0.00],
  [0.32,0.33,0.25,0.10,0.00],
  [0.25,0.34,0.27,0.14,0.00],
  [0.20,0.32,0.30,0.18,0.00],
  [0.16,0.28,0.32,0.20,0.04],
  [0.08,0.20,0.34,0.28,0.10],
  [0.05,0.16,0.28,0.33,0.18],
  [0.03,0.12,0.23,0.33,0.29]
]);
function digitSum(n){n=Math.abs(Math.trunc(n));let s=0;while(n){s+=n%10;n=(n/10)|0;}return s;}
function endsWithEasy(n){const d=Math.abs(n)%10;return d===0||d===2||d===4||d===5||d===6||d===8;}
function quotientForPair(s,r){
  if(!matches(s,r))return null;
  return r>=s ? r/s : s/r;
}
function pairDifficultyScore(s,r){
  if(!matches(s,r))return {level:5,score:9,method:'no-match'};
  const big=Math.max(s,r),small=Math.min(s,r);
  const q=big/small;
  let best={score:8,method:'search'};
  const consider=(score,method)=>{if(score<best.score)best={score,method};};
  if(big===small)consider(0.25,'same-number');
  if(s===2||r===2)consider((big%2===0?0.45:1.2),'even-check');
  if(s===5||r===5)consider((big%5===0?0.45:1.2),'ends-5-0');
  if(s===10||r===10)consider((big%10===0?0.3:1.0),'ends-0');
  if((s===3||r===3)&&big>=10)consider(1.2+Math.max(0,String(big).length-2)*0.15,'digit-sum-3');
  if((s===9||r===9)&&big>=10)consider(1.45+Math.max(0,String(big).length-2)*0.18,'digit-sum-9');
  if((s===4||r===4))consider(big<100?1.15:1.45,'last-two-digits');
  if((s===6||r===6))consider(2.05,'2-and-3-rule');
  if((s===8||r===8))consider(big<100?2.1:2.75,'three-digits-or-halving');
  if((s===12||r===12))consider(2.55,'3-and-4-rule');
  if((s===11||r===11))consider(q<=12?1.9:3.4,'11-pattern-or-fact');
  if((s===13||r===13))consider(q<=10?2.1:4.4,'13-fact');
  if(Number.isInteger(q) && q<=10)consider(0.75 + (small>=7?0.35:0),'times-table');
  else if(Number.isInteger(q) && q<=12)consider(1.15 + (small>=7?0.45:0),'times-table-12');
  else if(Number.isInteger(q) && q<=20)consider(2.2 + (small>=7?0.4:0),'known-multiple');
  else if(Number.isInteger(q)){
    const decade=Math.round(q/10)*10;
    const gap=Math.abs(q-decade);
    let score=3.1 + Math.min(1.6,gap*0.14) + (small>=11?0.55:small>=7?0.3:0);
    if(gap<=2)score-=0.3;
    if(String(big).length>=3)score+=0.25;
    consider(score,'nearby-multiple');
  }
  if(big>=100 && (s===7||r===7) && q>12)consider(best.score+0.3,'seven-heavy');
  if(big>=100 && (s===13||r===13) && q>10)consider(best.score+0.35,'thirteen-heavy');
  const score=Math.max(0.2,best.score);
  const level=score<1?1:score<2?2:score<3.6?3:score<5.2?4:5;
  return {level,score,method:best.method,quotient:q};
}
function easiestDifficultyForSupply(s,numbers){
  let best=null;
  for(const r of numbers){
    if(!matches(s,r))continue;
    const d=pairDifficultyScore(s,r);
    if(!best||d.score<best.score)best=d;
  }
  return best;
}
function lineupDifficultyHistogram(numbers,supplyMax){
  const hist=[0,0,0,0,0];
  for(let s=SUPPLY_MIN;s<=supplyMax;s++){
    const best=easiestDifficultyForSupply(s,numbers);
    if(best)hist[best.level-1]++;
  }
  return hist;
}
function normalizedHistogram(hist){
  const total=hist.reduce((a,b)=>a+b,0)||1;
  return hist.map(v=>v/total);
}
function difficultyDistance(hist,target){
  const norm=normalizedHistogram(hist);
  let sum=0;
  for(let i=0;i<5;i++)sum+=Math.abs((norm[i]||0)-(target[i]||0));
  return sum;
}
function supplyDifficultyWeight(difficulty,level){
  const target=CITY_PAIR_DIFFICULTY_TARGETS[difficulty-1]||CITY_PAIR_DIFFICULTY_TARGETS[0];
  return (target[level-1]||0) + 1e-6;
}

  class NumberDirector {
    constructor(config, rng=Math.random) {
      this.config = config;
      this.rng = rng;
      this.supplyMax = config.supplyMax;
      this.probabilities = config.difficulty===10 ? BOSS_SUPPLY_PROBABILITIES : SUPPLY_PROBABILITIES;
      this.recentSupplies = []; // Last three issued supplies (rolling four exclusion)
      this.issuedCounts = Object.fromEntries(
        Array.from({length:this.supplyMax-SUPPLY_MIN+1},(_,i)=>[i+SUPPLY_MIN,0])
      );
      this.issuedTotal = 0;
      this.recentBibs=[];
      this.replacementCache=new Map();
      // Once a bib has legitimately changed after a catch, original spawn
      // pool limits no longer apply to that bib. Existing runners never
      // silently revert their changed number to satisfy a roster template.
      this.dynamicMode=false;
    }

    validSupplies(numbers) {
      const c=this.config,available=[];
      for(let s=SUPPLY_MIN;s<=this.supplyMax;s++) {
        const n=countMatches(s,numbers);
        if(this.dynamicMode ? n>=1 : n>=c.minMatches&&n<=c.maxMatches)available.push(s);
      }
      return available;
    }

    createLineup() {
      const c=this.config,rng=this.rng;
      const counts=rosterCounts(c,randInt(rng,0,9));
      const key=counts.join(',');
      const rosterPool=ROSTER_SEEDS[c.maxMatches][key];
      if(!rosterPool?.length)throw Error(`Missing solvable roster for difficulty ${c.difficulty}, groups ${key}`);
      const numbers=shuffle(rng,pick(rng,rosterPool).slice());
      // The prepared lineups are feasibility seeds, NOT a fixed draw list.
      // Randomly diversify them under the actual match-count constraints;
      // do not lock each bib to an identical all-supplies signature.
      for(let pass=0;pass<4;pass++){
        const slots=shuffle(rng,Array.from({length:numbers.length},(_,i)=>i));
        for(const i of slots){
          const others=numbers.filter((_,j)=>j!==i);
          numbers[i]=this.replacement(numbers[i],others);
        }
      }
      this.recentBibs=numbers.slice();
      if(this.validSupplies(numbers).length<(c.difficulty===10?4:7))throw new Error('Runner mix has too few viable supplies');
      if(c.difficulty===10&&!this.validSupplies(numbers).includes(13))throw new Error('Sydney must offer a matching supply 13');
      this.recentSupplies=[];this.issuedTotal=0;
      for(const n in this.issuedCounts)this.issuedCounts[n]=0;
      const held=this.chooseSupply(numbers);
      return {numbers,held:held.number,valid:this.validSupplies(numbers)};
    }

    makeSupply(value) {
      return {number:value,type:pick(this.rng,TYPES),id:randInt(this.rng,0,1e9)};
    }

    weightedValue(numbers) {
      let sum=0;
      for(const n of numbers)sum+=this.probabilities[n];
      let roll=this.rng()*sum;
      for(const n of numbers){roll-=this.probabilities[n];if(roll<=0)return n;}
      return numbers[numbers.length-1];
    }

    chooseSupply(numbers, excluded=[], ignoreIssuedHistory=false) {
      // Eligible numbers must both match the runners and not appear in the
      // previous THREE supplies. This makes every FOUR adjacent supplies unique.
      const valid=this.validSupplies(numbers);
      const candidates=valid.filter(n=>!excluded.includes(n) && (ignoreIssuedHistory || !this.recentSupplies.includes(n)));
      if(!candidates.length)throw new Error('No legal next supply: four-value guarantee broken');
      // Adaptive weighted lottery: user-requested percentages are long-run
      // targets. The adjustment corrects systematic bias caused by forbidding
      // repeats and by temporarily unavailable divisibility matches.
      let total=0;
      const weights=candidates.map(n=>{
        const debt=(this.issuedTotal+1)*this.probabilities[n]-this.issuedCounts[n];
        const base=this.probabilities[n]*Math.exp(Math.max(-12,Math.min(12,1.65*debt)));
        const best=easiestDifficultyForSupply(n,numbers);
        const diffWeight=best ? supplyDifficultyWeight(this.config.difficulty,best.level) : 1e-6;
        const w=base*(0.42+5.1*diffWeight);
        total+=w;
        return w;
      });
      let roll=this.rng()*total,chosen=candidates[candidates.length-1];
      for(let i=0;i<candidates.length;i++){
        roll-=weights[i];
        if(roll<=0){chosen=candidates[i];break;}
      }
      this.issuedCounts[chosen]++;
      this.issuedTotal++;
      this.recentSupplies.push(chosen);
      if(this.recentSupplies.length>3)this.recentSupplies.shift();
      return this.makeSupply(chosen);
    }

    createSupplies(numbers, initialHeld) {
      const held=this.makeSupply(initialHeld),queue=[];
      for(let i=0;i<3;i++)queue.push(this.chooseSupply(numbers));
      return {held,queue};
    }

    // Replacement constraint: maintain the CURRENT supply guarantees and at
    // least seven viable future supply choices. The old exact-signature rule
    // pinned distinctive numbers (notably 72 and 77) on the road indefinitely.
    replacement(oldNumber,otherNumbers,protectedSupplies=[]) {
      const c=this.config,rng=this.rng,group=bibGroup(oldNumber);
      const key=group;
      let pool=this.replacementCache.get(key);
      if(!pool){
        pool=[];
        for(let n=2;n<=c.runnerMax;n++)if(bibGroup(n)===group&&legalBib(n,c))pool.push(n);
        this.replacementCache.set(key,pool);
      }
      const supplied=protectedSupplies.map(x=>typeof x==='number'?x:x.number);
      const recent=this.recentBibs.slice(-36);
      const groupTargets=runnerPoolProbabilities(c.difficulty);
      const factorBias=cityFactorBias(c.difficulty);
      const candidates=[];
      for(const n of pool){
        if(n===oldNumber||otherNumbers.includes(n))continue;
        const lineup=otherNumbers.concat(n);
        const nextValid=this.validSupplies(lineup);
        if(nextValid.length<(this.dynamicMode||c.difficulty===10?4:7))continue;
        // Preserve the 13 supply in a Sydney race's starting roster while
        // replacing numbers. The real-time transformed-bib mode is exempt.
        if(c.difficulty===10&&!this.dynamicMode&&!nextValid.includes(13))continue;
        if(supplied.some(s=>{
          const k=countMatches(s,lineup);
          return this.dynamicMode ? k<1 : k<c.minMatches||k>c.maxMatches;
        }))continue;
        const repetitions=recent.filter(x=>x===n).length;
        const factorCount=primeFactorCount(n);
        const complexityPenalty=Math.exp(-(Math.max(0,factorCount-1))*factorBias);
        const repetitionPenalty=Math.exp(-repetitions*1.65);
        const antiSticky=(n===72||n===77)?0.72:1;
        const hist=lineupDifficultyHistogram(lineup,this.supplyMax);
        const diffFit=Math.exp(-2.3*difficultyDistance(hist,CITY_PAIR_DIFFICULTY_TARGETS[c.difficulty-1]));
        let localFit=1;
        let matchCount=0;
        for(let s=SUPPLY_MIN;s<=this.supplyMax;s++){
          if(!matches(s,n))continue;
          matchCount++;
          const lvl=pairDifficultyScore(s,n).level;
          localFit+=supplyDifficultyWeight(c.difficulty,lvl)*2.2;
        }
        if(matchCount===0)localFit*=0.05;
        const weight=(groupTargets[group]||.001)*complexityPenalty*repetitionPenalty*antiSticky*diffFit*localFit;
        candidates.push({n,weight});
      }
      let chosen=oldNumber;
      if(candidates.length){
        let total=0;
        for(const c of candidates)total+=c.weight;
        if(total>0){
          let roll=rng()*total;
          chosen=candidates[candidates.length-1].n;
          for(const c of candidates){
            roll-=c.weight;
            if(roll<=0){chosen=c.n;break;}
          }
        }else chosen=candidates[randInt(rng,0,candidates.length-1)].n;
      }
      if(protectedSupplies.length){
        this.recentBibs.push(chosen);
        if(this.recentBibs.length>40)this.recentBibs.shift();
      }
      return chosen;
    }

    check(numbers,supplies) {
      const c=this.config;
      const allMatch=supplies.every(s=>s.number>=SUPPLY_MIN&&s.number<=this.supplyMax&&
        (this.dynamicMode ? countMatches(s.number,numbers)>=1 :
          countMatches(s.number,numbers)>=c.minMatches && countMatches(s.number,numbers)<=c.maxMatches));
      return allMatch &&
        new Set(supplies.map(s=>s.number)).size===supplies.length &&
        numbers.every(n=>this.dynamicMode ? Number.isSafeInteger(n)&&n>=2 : legalBib(n,c))&&
        this.validSupplies(numbers).length>=(this.dynamicMode||c.difficulty===10?4:7);
    }
  }

  const api={ LEVELS, CITIES, RACE_FORMATS, CITY_GROUP_TARGETS, rosterCounts, runnerPoolProbabilities, bibGroup, SUPPLY_PROBABILITIES, BOSS_SUPPLY_PROBABILITIES, SUPPLY_MIN, SUPPLY_MAX, BOSS_SUPPLY_MAX, cityUnlockedCount, cityCleared, legalBib, primeFactorsAllowed, upperSetEligible, TYPES, seededRandom, randInt, pick, matches, countMatches, transformRunnerNumber, resolveHit, primeFactorCount, pairDifficultyScore, easiestDifficultyForSupply, lineupDifficultyHistogram, CITY_PAIR_DIFFICULTY_TARGETS, NumberDirector };
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  root.GameMath=api;
})(typeof globalThis!=='undefined' ? globalThis : this);
