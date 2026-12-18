// Regenerate the frozen T1 book. A change of seed or ordering requires a new version.
require('../src/js/math.js');
require('../src/js/daily.js');
const random=GameMath.seededRandom(41028),book=[],seen=new Set();
function pick(a){return a[Math.floor(random()*a.length)];}
function add(order,bibs){
  const key=order.join(',');
  if(seen.has(key)||new Set(order).size!==3)return;
  const puzzle={order,bibs};
  if(DailyTour.solutions(puzzle).length!==1)return;
  seen.add(key);book.push(puzzle);
}
add([2,5,3],[24,30,20]);
const pool=Array.from({length:119},(_,i)=>i+2);
for(let attempt=0;book.length<84&&attempt<10000;attempt++){
  const order=Array.from({length:3},()=>2+Math.floor(random()*8));
  const bySteps=[[],[],[],[]];
  for(const n of pool)bySteps[DailyTour.path(n,order).length-1].push(n);
  if(bySteps.slice(1).some(a=>!a.length))continue;
  const bibs=bySteps.slice(1).map(pick);
  for(let i=2;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [bibs[i],bibs[j]]=[bibs[j],bibs[i]];
  }
  add(order,bibs);
}
if(book.length!==84)throw Error('Incomplete book');
process.stdout.write('globalThis.TourPuzzles=[\n'+book.map(q=>'  '+JSON.stringify(q)).join(',\n')+'\n];\n');
