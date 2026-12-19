'use strict';
// Exhaustively check a candidate offline. Drop the entire candidate if any
// path exceeds our search budget. No counter or scripted ending in the game.
require('../src/js/math.js');
require('../src/js/daily.js');
const {create,moves,play}=DailyTour;
const bands=[[9,12],[15,20],[25,35]];
function solve(board,limit=50000){
  let nodes=0,shortest=Infinity,longest=0;
  function visit(b){
    if(++nodes>limit||b.combo>35)return false;
    const options=moves(b);
    if(!options.length){
      shortest=Math.min(shortest,b.combo);
      longest=Math.max(longest,b.combo);
    }
    for(const [s,r] of options)if(!visit(play(b,s,r)))return false;
    return true;
  }
  return visit(board)?{longest,shortest}:null;
}
// Quickly reject seeds with a very short or long witness before full search.
function candidate(board){
  const random=GameMath.seededRandom(board.seed+1);
  for(let n=0;n<4;n++){
    let b=board;
    while(b.combo<=35){
      const choices=moves(b);
      if(!choices.length)break;
      b=play(b,...choices[Math.floor(random()*choices.length)]);
    }
    if(b.combo<3||b.combo>35)return false;
  }
  return true;
}
function generate(days){
  const sets=bands.map(()=>[]);
  for(let seed=12209;sets.some(s=>s.length<days);seed++){
    const board=create(seed),options=moves(board);
    if(options.length<2||new Set(options.map(p=>p[1])).size<2||!candidate(board))continue;
    const solution=solve(board);
    if(!solution||solution.shortest<3||solution.longest-solution.shortest<4)continue;
    const i=bands.findIndex(([lo,hi])=>solution.longest>=lo&&solution.longest<=hi);
    if(i!==-1&&sets[i].length<days)sets[i].push([seed,solution.longest]);
  }
  return Array.from({length:days},(_,i)=>sets.map(s=>s[i])).flat();
}
function render(pack){
  const rows=[];
  for(let i=0;i<pack.length;i+=3)rows.push(pack.slice(i,i+3).map(p=>JSON.stringify(p)).join(', '));
  return '// One UTC day per line. Each pair contains the seed and proven maximum.\n'+
    'globalThis.ComboPuzzles=[\n  '+rows.join(',\n  ')+'\n];\n';
}
if(require.main===module)process.stdout.write(render(generate(90)));
module.exports={solve,bands,render};
