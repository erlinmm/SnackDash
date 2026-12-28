/* Snack Dash v13: mixed runner number pools, swappable supplies, Fever and Inferno. */
(function(root) {
  'use strict';
  const curveV2=root.SnackBuild?.options?.curveV2===true;

  // Field size and pace still progress within each one-minute city tour.
  const RACE_FORMATS = [
    {runners:6,raceBand:'QUARTER MARATHON'},
    {runners:7,raceBand:'HALF MARATHON'},
    {runners:8,raceBand:'FULL MARATHON'},
    {runners:8,raceBand:'ULTRA MARATHON'}
  ];
  const GOAL=1000;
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
  function interpolate(table,difficulty){
    const lo=Math.floor(difficulty), fraction=difficulty-lo;
    return table[lo-1].map((x,i)=>fraction ? x+(table[lo][i]-x)*fraction : x);
  }
  function runnerPoolProbabilities(difficulty){return interpolate(CITY_GROUP_TARGETS,difficulty);}

  // Randomized cumulative rounding keeps the total exact and preserves each
  // group's expected count for any field size. Ninety slots cover tenths split across nine transitions.
  function rosterCounts(config,offset){
    const [basic,medium]=runnerPoolProbabilities(config.difficulty);
    const count=p=>Math.floor((Math.round(90*p)*config.runners+offset)/90);
    const a=count(basic), ab=count(basic+medium);
    return [a,ab-a,config.runners-ab];
  }

  // Feasible starting bibs by match limits and group counts. Four passes
  // of same-group replacements diversify the actual opening lineup.
  const ROSTER_SEEDS = {
    1:{
      "0,3,3":[[130,144,100,320,896,490],[128,90,144,308,975,891],[100,90,135,936,330,175],[84,117,98,486,224,245]],
      "1,2,3":[[81,112,143,180,486,528],[60,135,117,315,192,220],[81,98,91,420,675,1000],[32,88,121,484,260,210]],
      "0,3,4":[[135,121,100,288,484,182,256],[84,88,135,189,364,693,392],[90,128,100,800,196,256,312],[99,84,125,700,676,225,363]],
      "1,2,4":[[66,135,84,507,800,297,972],[36,100,117,440,675,196,315],[16,112,88,455,225,245,200],[39,120,88,405,363,675,616]],
      "1,3,3":[[63,125,88,143,396,165,385],[64,100,121,135,630,486,650],[77,143,99,84,308,875,960],[45,88,121,135,704,832,660]],
      "0,4,4":[[126,100,112,125,196,242,308,624],[125,98,128,126,693,280,234,384],[105,140,144,135,385,896,176,507],[121,130,110,100,896,840,352,729]],
      "1,3,4":[[28,112,121,120,286,308,396,224],[56,132,110,130,160,385,693,400],[63,110,121,88,320,286,192,176],[50,91,84,88,405,154,352,625]]
    },
    2:{
      "1,3,2":[[33,90,125,105,704,420],[40,110,98,135,378,825],[54,84,110,100,243,392],[44,96,126,98,192,250]],
      "2,2,2":[[54,21,98,132,250,980],[14,63,121,128,700,216],[49,32,100,88,315,462],[80,64,120,121,756,896]],
      "2,3,1":[[32,80,121,110,132,594],[14,49,112,99,98,270],[75,28,110,98,144,486],[36,32,125,112,105,605]],
      "2,2,3":[[64,60,105,88,484,189,450],[35,25,96,110,198,196,640],[44,27,125,128,726,625,350],[18,63,96,100,231,825,375]],
      "2,3,2":[[27,64,96,140,125,385,256],[32,33,98,99,126,225,320],[36,81,121,84,105,350,352],[22,77,112,132,128,490,882]],
      "3,2,2":[[72,33,70,128,108,640,352],[22,54,33,120,98,363,504],[64,63,42,108,140,220,231],[18,75,14,121,96,810,462]],
      "2,3,3":[[28,80,96,121,128,729,616,192],[21,55,99,84,98,567,250,352],[42,15,112,84,98,363,189,686],[22,35,135,108,88,330,625,275]],
      "2,4,2":[[35,75,121,120,98,135,605,675],[25,28,90,121,128,98,675,440],[49,16,121,100,108,140,243,175],[14,64,88,126,125,128,275,768]],
      "3,3,2":[[50,15,33,90,105,112,363,600],[64,21,77,140,98,132,504,405],[80,14,66,108,98,99,500,256],[33,14,18,121,140,108,392,500]],
      "1,2,3":[[35,99,100,168,210,495],[24,144,99,490,200,147],[63,128,121,588,500,150],[22,135,88,700,162,768]],
      "1,3,3":[[33,88,98,135,165,363,972],[15,98,126,140,375,154,432],[44,110,99,132,512,700,216],[27,128,140,121,360,175,308]],
      "1,3,4":[[50,125,105,112,840,605,686,675],[20,135,121,125,432,605,200,700],[40,125,108,88,800,882,512,686],[16,108,140,125,528,405,220,196]],
      "1,4,3":[[56,128,88,135,96,896,700,392],[21,100,98,126,128,660,224,693],[18,125,140,128,132,512,594,294],[20,126,100,128,121,700,480,275]],
      "0,3,3":[[120,88,121,990,448,196],[100,84,99,175,192,176],[108,98,126,600,198,162],[108,98,88,891,900,567]],
      "0,4,3":[[100,88,125,112,792,625,588],[121,88,100,125,875,810,294],[99,98,125,144,330,162,567],[112,125,99,135,270,576,375]],
      "1,4,2":[[21,128,90,108,121,405,378],[24,90,144,98,125,726,245],[25,126,99,98,120,154,363],[32,128,84,140,135,242,512]],
      "0,4,4":[[99,128,100,121,176,448,400,972],[110,121,98,128,270,968,605,875],[84,98,108,112,243,147,176,550],[110,84,128,96,242,500,686,162]]
    },
    3:{
      "tokyo1":[[81,25,30,63,48,50],[11,35,60,72,9,70],[75,28,40,80,21,27],[33,21,50,9,44,60]],
      "tokyo2":[[7,33,11,80,30,14],[6,27,80,7,50,77],[9,40,60,24,11,7],[27,16,49,80,60,55]],
      "tokyo3":[[45,63,70,20,4,27],[30,70,49,40,9,7],[60,49,15,32,80,81],[63,35,50,60,28,21]],
      "tokyo4":[[21,30,70,55,36,77,7],[42,81,60,49,50,77,11],[70,30,49,11,48,7,27],[80,42,77,21,55,7,30]],
      "tokyo5":[[7,60,20,81,49,24,35],[77,11,7,60,54,21,40],[49,63,24,7,70,35,60],[60,24,80,55,11,77,21]],
      "tokyo6":[[25,77,30,49,63,72,40],[45,30,80,77,7,36,11],[49,27,36,40,11,30,25],[80,77,25,11,54,60,27]],
      "tokyo7":[[42,50,80,11,55,54,64,27],[24,50,64,45,70,49,22,18],[35,55,56,81,25,54,11,48],[27,36,56,54,70,80,22,7]],
      "8,0,0":[[16,18,42,81,77,55,72,75],[70,75,18,30,16,48,56,27],[49,22,32,25,33,16,21,45],[18,25,50,30,72,21,63,64]],
      "7,1,0":[[80,22,81,36,48,35,25,88],[21,80,18,30,27,15,72,112],[66,35,75,21,16,48,63,135],[36,70,24,50,75,15,14,144]],
      "6,2,0":[[33,21,48,22,70,72,140,100],[64,54,48,33,55,36,121,135],[21,56,50,15,35,36,132,99],[66,72,42,21,60,24,99,100]],
      "4,2,0":[[45,77,48,80,90,144],[48,20,21,32,110,132],[22,81,27,24,100,120],[49,30,56,16,90,99]],
      "5,1,0":[[48,22,25,77,56,96],[63,50,40,54,80,126],[36,22,54,55,50,100],[70,64,33,80,42,108]],
      "4,1,1":[[81,21,22,36,132,525],[80,49,50,24,121,385],[21,72,33,15,96,180],[60,63,21,48,88,675]],
      "5,1,1":[[36,66,55,22,16,140,840],[80,35,27,54,72,88,242],[33,80,64,49,42,126,500],[49,80,66,33,63,100,360]],
      "5,2,0":[[25,72,14,44,80,132,98],[20,22,72,21,16,126,100],[56,21,80,14,81,99,121],[33,16,20,64,80,84,132]],
      "6,1,0":[[60,35,49,45,25,80,132],[60,81,56,27,35,32,125],[32,35,24,33,66,50,110],[54,72,42,25,22,49,88]],
      "5,2,1":[[44,22,72,21,32,110,108,784],[56,72,28,81,77,144,121,550],[48,66,72,60,27,110,105,294],[36,28,35,45,54,110,98,968]],
      "6,1,1":[[55,33,16,27,45,49,88,175],[44,70,45,28,48,72,120,462],[33,30,25,50,72,28,121,352],[70,25,35,81,16,40,99,945]],
      "4,2,1":[[63,21,44,40,135,88,675],[42,22,36,21,144,100,280],[32,54,30,28,99,110,700],[45,56,49,44,144,120,176]],
      "5,3,0":[[32,20,80,22,42,132,140,84],[50,40,36,28,14,135,121,126],[70,63,24,27,22,88,84,99],[28,56,20,22,36,144,140,90]],
      "4,3,1":[[24,50,64,36,132,100,110,896],[80,21,77,14,144,88,108,625],[80,48,77,22,99,108,90,363],[22,56,28,77,99,100,108,720]],
      "3,2,1":[[16,70,54,120,121,576],[75,24,49,108,90,840],[80,24,77,90,126,385],[22,35,60,108,112,288]],
      "4,3,0":[[33,40,81,27,84,96,90],[77,25,33,14,126,120,96],[20,33,22,70,96,112,120],[16,80,21,54,120,126,121]],
      "3,1,2":[[14,20,63,126,512,640],[24,14,70,90,880,784],[15,56,49,99,880,1000],[44,77,55,96,264,693]],
      "3,2,2":[[44,66,48,120,112,512,350],[32,18,25,125,112,275,693],[20,22,45,110,128,648,990],[22,64,80,99,98,198,250]],
      "3,3,1":[[55,45,24,105,112,108,315],[50,54,60,88,90,96,231],[33,60,28,96,88,105,550],[56,44,24,132,125,112,735]],
      "4,2,2":[[28,33,80,54,108,140,225,336],[54,14,28,44,98,99,1000,720],[27,42,44,35,100,121,216,968],[27,75,33,21,88,120,270,180]],
      "2,2,2":[[49,33,96,98,500,528],[55,77,120,98,756,280],[50,49,100,96,484,672],[75,30,98,108,840,896]],
      "2,2,3":[[49,56,135,90,550,792,770],[30,28,88,84,196,200,924],[18,35,99,128,784,432,490],[42,33,96,88,175,720,980]],
      "2,3,2":[[48,72,121,140,90,605,968],[20,60,121,125,105,945,360],[27,66,125,126,140,616,440],[49,18,121,144,125,576,880]],
      "3,2,3":[[22,63,32,99,132,770,528,625],[44,22,72,90,128,900,175,168],[22,63,77,132,121,675,147,240],[28,24,40,128,99,385,588,250]],
      "3,3,2":[[77,66,72,98,88,90,198,420],[75,48,27,132,98,140,704,216],[70,32,77,90,99,128,441,432],[40,66,32,121,125,90,686,392]]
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
    {id:'berlin',name:'BERLIN',country:'Germany',icon:'🐻',landmark:'BRANDENBURG GATE',color:'#97be80',sky:'#e5f2d5',subtitle:'Festival of Lights'},
    {id:'amsterdam',name:'AMSTERDAM',country:'Netherlands',icon:'🌷',landmark:'CANAL BRIDGE',color:'#ed9a7c',sky:'#ffead9',subtitle:'Canal-side Snacks'},
    {id:'paris',name:'PARIS',country:'France',icon:'🥐',landmark:'EIFFEL TOWER',color:'#b5a0d8',sky:'#f0e9ff',subtitle:'Bonjour, Banana!'},
    {id:'boston',name:'BOSTON',country:'USA',icon:'🦄',landmark:'FINISH LINE',color:'#d58892',sky:'#ffe3e6',subtitle:'The Great Cheer'},
    {id:'chicago',name:'CHICAGO',country:'USA',icon:'🌬️',landmark:'CHICAGO SKYLINE',color:'#84baca',sky:'#ddf1f4',subtitle:'Windy City Whizz'},
    {id:'newyork',name:'NEW YORK',country:'USA',icon:'🗽',landmark:'CITY SKYLINE',color:'#e7b45e',sky:'#fff0d1',subtitle:'Big Apple Bonanza'},
    {id:'sydney',name:'SYDNEY',country:'Australia',icon:'🦘',landmark:'OPERA HOUSE',color:'#76b9aa',sky:'#def7ed',subtitle:'Harbour-side Hero'}
  ];
  const TOKYO_SUPPLIES=[
    [2,5,10], [2,3,5,10], [2,3,5,10], [2,3,5,6,10],
    [2,3,4,5,6,10], [2,3,4,5,6,9,10], [2,3,4,5,6,8,9,10]
  ];
  function raceDifficulty(cityIndex,event){
    if(cityIndex===0)return event<=8 ? 1 : event===9 ? 1.5 : 2;
    if(cityIndex<=2)return cityIndex+1+(event-1)/9;
    return cityIndex+1;
  }
  const LEVELS=Array.from({length:100},(_,idx)=>{
    const level=idx+1,cityIndex=Math.floor(idx/10),event=idx%10+1;
    const difficulty=raceDifficulty(cityIndex,event);
    const lesson=cityIndex===0 && TOKYO_SUPPLIES[event-1];
    const supplyMax=difficulty===10?BOSS_SUPPLY_MAX:SUPPLY_MAX;
    const allowed=lesson || Array.from({length:supplyMax-1},(_,i)=>i+2);
    const slots=Math.min(4,allowed.length);
    return {
      level,cityIndex,event,difficulty,
      ...RACE_FORMATS[Math.floor((event-1)/3)],
      seconds:60,supplyMax:Math.max(...allowed),allowed,slots,
      openingChoices:difficulty===10?4:Math.min(7,allowed.length),
      seedKey:lesson?'tokyo'+event:null,
      runnerMax:difficulty===1?81:difficulty<=2?144:1000,
      minMatches:difficulty<=6?2:1,
      maxMatches:difficulty<=6?3:difficulty===10?1:2,
      pace:1+(event-1)*.01
    };
  });
  // A city's marathon committee invites the player to the next city after
  // all ten races have been won. Existing unlocks are retained.
  // This computes eligibility only: the UI commits unlocks on menu entry.
  function cityUnlockedCount(best,unlocked=1){
    let count=unlocked;
    for(let i=unlocked-1;i<CITIES.length-1;i++){
      if(cityCleared(best,i)<10)break;
      count++;
    }
    return count;
  }
  function cityCleared(best,index){
    return Array.from({length:10},(_,j)=>index*10+j+1).filter(level=>(best?.[level]??-Infinity)>=GOAL).length;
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
      return {delta:comboMultiplier*runnerMultiplier,comboPoints:comboMultiplier,combo:nextCombo,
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
  // A search for the easiest method cannot apply a positive surcharge.
  // Apply the adjustment once after that search, retaining the winning method.
  let adjustment=0;
  if(curveV2 && big>=100){
    if(small===7 && q>12)adjustment=.30;
    if(small===13 && q>10)adjustment=.35;
  }
  const score=Math.max(0.2,best.score+adjustment);
  // 5.2 was above every feasible opening pair. The new band starts at
  // the harder 7 and 13 combinations, beyond the 11-pattern shortcut.
  const level=score<1?1:score<2?2:score<3.6?3:score<(curveV2?4.5:5.2)?4:5;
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
function lineupDifficultyHistogram(numbers,allowed){
  const hist=[0,0,0,0,0];
  for(const s of allowed){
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
function supplyDifficultyWeight(target,level){
  return (target[level-1]||0) + 1e-6;
}

  class NumberDirector {
    constructor(config, rng=Math.random) {
      this.config = config;
      this.rng = rng;
      this.supplyMax = config.supplyMax;
      this.pairTargets=interpolate(CITY_PAIR_DIFFICULTY_TARGETS,config.difficulty);
      this.probabilities = config.difficulty===10 ? BOSS_SUPPLY_PROBABILITIES : SUPPLY_PROBABILITIES;
      if(curveV2 && config.cityIndex===0 && (config.event===8||config.event===9)){
        // Blend the prior lesson with the regular draw, without deleting
        // any newly introduced number or changing the roster generator.
        const previous=TOKYO_SUPPLIES[6];
        const mix=config.event===8 ? .6 : .8;
        const weights=config.allowed.map(n=>mix*SUPPLY_PROBABILITIES[n]+
          (previous.includes(n)?(1-mix)/previous.length:0));
        const total=weights.reduce((a,b)=>a+b,0);
        this.probabilities=Object.fromEntries(config.allowed.map((n,i)=>[n,weights[i]/total]));
      }
      if(config.seedKey){
        const weights=config.allowed.map(n=>config.event===3 && n===3 ? 2 : 1);
        const sum=weights.reduce((a,b)=>a+b,0);
        this.probabilities=Object.fromEntries(config.allowed.map((n,i)=>[n,weights[i]/sum]));
      }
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
      for(const s of c.allowed) {
        // Keep small bibs in the full pool but never issue an equal
        // number at the start. A later catch may change a bib to any value.
        if(!this.dynamicMode && numbers.includes(s))continue;
        const n=countMatches(s,numbers);
        if(this.dynamicMode ? n>=1 : n>=c.minMatches&&n<=c.maxMatches)available.push(s);
      }
      return available;
    }

    createLineup() {
      const c=this.config,rng=this.rng;
      const counts=rosterCounts(c,randInt(rng,0,89));
      const key=c.seedKey || counts.join(',');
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
      if(this.validSupplies(numbers).length<c.openingChoices)throw new Error('Runner mix has too few viable supplies');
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
      // Keep the hand and every displayed table slot distinct.
      const valid=this.validSupplies(numbers);
      const candidates=valid.filter(n=>!excluded.includes(n) && (ignoreIssuedHistory || !this.recentSupplies.includes(n)));
      if(!candidates.length)throw new Error('No distinct playable supply for the next slot');
      // Adaptive weighted lottery: user-requested percentages are long-run
      // targets. The adjustment corrects systematic bias caused by forbidding
      // repeats and by temporarily unavailable divisibility matches.
      let total=0;
      const weights=candidates.map(n=>{
        const debt=(this.issuedTotal+1)*this.probabilities[n]-this.issuedCounts[n];
        const base=this.probabilities[n]*Math.exp(Math.max(-12,Math.min(12,1.65*debt)));
        const best=easiestDifficultyForSupply(n,numbers);
        const diffWeight=best ? supplyDifficultyWeight(this.pairTargets,best.level) : 1e-6;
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
      if(this.recentSupplies.length>=this.config.slots)this.recentSupplies.shift();
      return this.makeSupply(chosen);
    }

    createSupplies(numbers, initialHeld) {
      const held=this.makeSupply(initialHeld),queue=[];
      for(let i=1;i<this.config.slots;i++)queue.push(this.chooseSupply(numbers));
      return {held,queue};
    }

    // Replacement constraint: maintain the CURRENT supply guarantees and at
    // least seven viable future supply choices. The old exact-signature rule
    // pinned distinctive numbers (notably 72 and 77) on the road indefinitely.
    replacement(oldNumber,otherNumbers,protectedSupplies=[],future=null,preferred=null) {
      const c=this.config,rng=this.rng,group=bibGroup(oldNumber);
      const key=group;
      let pool=this.replacementCache.get(key);
      if(!pool){
        pool=[];
        for(let n=2;n<=c.runnerMax;n++)if(bibGroup(n)===group&&legalBib(n,c))pool.push(n);
        this.replacementCache.set(key,pool);
      }
      const supplied=protectedSupplies.map(x=>typeof x==='number'?x:x.number);
      // Openings omit the forecast. For live replacements, prefer coverage
      // without relaxing any legality, group, repetition or current-hand checks.
      const needs=[];
      if(future){
        const watched=c.allowed.length===c.slots?c.allowed:supplied;
        for(const supply of watched){
          const count=countMatches(supply,future);
          if(count<2)needs.push({supply,priority:count===0?3:1});
        }
      }
      const recent=this.recentBibs.slice(-36);
      const groupTargets=runnerPoolProbabilities(c.difficulty);
      const factorBias=cityFactorBias(c.difficulty);
      const candidates=[];
      for(const n of pool){
        if(n===oldNumber||otherNumbers.includes(n))continue;
        if((this.dynamicMode || supplied.length || c.seedKey) && c.allowed.includes(n))continue;
        const lineup=otherNumbers.concat(n);
        const nextValid=this.validSupplies(lineup);
        if(nextValid.length<(this.dynamicMode?c.slots:c.openingChoices))continue;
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
        const hist=lineupDifficultyHistogram(lineup,c.allowed);
        const diffFit=Math.exp(-2.3*difficultyDistance(hist,this.pairTargets));
        let localFit=1;
        let matchCount=0;
        for(const s of this.config.allowed){
          if(!matches(s,n))continue;
          matchCount++;
          const lvl=pairDifficultyScore(s,n).level;
          localFit+=supplyDifficultyWeight(this.pairTargets,lvl)*2.2;
        }
        if(matchCount===0)localFit*=0.05;
        const weight=(c.allowed.includes(n) ? .08 : 1)*(groupTargets[group]||.001)*complexityPenalty*repetitionPenalty*antiSticky*diffFit*localFit;
        let priority=0;
        for(const need of needs)if(matches(need.supply,n))priority+=need.priority;
        // When every allowed value must be on the table or in hand, no
        // alternative draw can cover a gap. Cap the boost at one missing value.
        const boost=c.allowed.length===c.slots ? 6**Math.min(3,priority) : 1+priority*2;
        candidates.push({n,weight:weight*boost});
        if(preferred){
          // Apply the draft preference after all hard constraints. Never lose
          // a last projected match to create an optional pair.
          const gap=needs.some(x=>x.priority===3&&!matches(x.supply,n));
          const rank=gap?0:preferred.get(n)||0;
          if(rank)candidates[candidates.length-1].weight*=1+rank*rank*20;
        }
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
      const allMatch=supplies.every(s=>c.allowed.includes(s.number)&&
        (this.dynamicMode ? countMatches(s.number,numbers)>=1 :
          countMatches(s.number,numbers)>=c.minMatches && countMatches(s.number,numbers)<=c.maxMatches));
      return allMatch &&
        new Set(supplies.map(s=>s.number)).size===supplies.length &&
        numbers.every(n=>this.dynamicMode ? Number.isSafeInteger(n)&&n>=2 : legalBib(n,c))&&
        this.validSupplies(numbers).length>=(this.dynamicMode?c.slots:c.openingChoices);
    }
  }

  const api={ GOAL, LEVELS, CITIES, RACE_FORMATS, CITY_GROUP_TARGETS, rosterCounts, runnerPoolProbabilities, bibGroup, SUPPLY_PROBABILITIES, BOSS_SUPPLY_PROBABILITIES, SUPPLY_MIN, SUPPLY_MAX, BOSS_SUPPLY_MAX, cityUnlockedCount, cityCleared, legalBib, primeFactorsAllowed, upperSetEligible, TYPES, seededRandom, randInt, pick, matches, countMatches, transformRunnerNumber, resolveHit, primeFactorCount, pairDifficultyScore, easiestDifficultyForSupply, lineupDifficultyHistogram, CITY_PAIR_DIFFICULTY_TARGETS, NumberDirector };
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  root.GameMath=api;
})(typeof globalThis!=='undefined' ? globalThis : this);
