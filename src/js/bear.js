/* Berlin. The shoulders transfer weight from paw to paw. A tired bear
   sinks onto its haunches and then plants both forepaws to stand up. */
globalThis.SnackBear=(()=>{
  const shapes=new Map();
  // Rim, sunlit fur, middle, shadow, deep shadow, muzzle and blush.
  const pelts=[
    ['#452338','#ffc178','#bc642e','#81401f','#532435','#ffdb9e','#ed7945'],
    ['#211729','#74607b','#453449','#302333','#211727','#eab78d','#b96558'],
    ['#28314c','#fffef4','#fff1d8','#c5cde1','#8794b5','#fffdf0','#fb9383']
  ];
  return function bear(c,t,angry,form,down,hit){
    const {sin,cos,PI}=Math;
    const [rim,light,mid,dark,deep,cream,rose]=pelts[form];
    const ink='#25192d',white='#fffdf8';
    // Keep both paws planted until the chest clears the ground.
    const phase=t*5,walk=1-down,step=sin(phase)*Math.max(0,1-down*2.5);
    const lift=(1-cos(2*phase))*4.3*walk,breath=sin(t*3.8)*2;
    const shoulders=-92+down*54-lift+hit*7;
    const rock=step*8;
    c.save();c.lineJoin='round';c.lineCap='round';
    function shade(x,y,r,...colors){
      const g=c.createRadialGradient(x,y,1,x,y,r);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
    }
    function paint(p,fill,stroke,w){
      if(fill){c.fillStyle=fill;c.fill(p);}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p);}
    }
    function path(d,fill,stroke=rim,w=2.5){
      if(!shapes.has(d))shapes.set(d,new Path2D(d));
      paint(shapes.get(d),fill,stroke,w);
    }
    function eyelet(x,y,a,b,f,s=null,w=2){
      const p=new Path2D();p.ellipse(x,y,a,b,0,0,2*PI);paint(p,f,s,w);
    }
    function sides(fn){
      for(const side of [-1,1]){
        c.save();c.scale(side,1);fn(side);c.restore();
      }
    }
    // Hind feet peek out on the opposite beat to the leading forepaw.
    sides(side=>{
      const swing=Math.max(0,-step*side);
      c.translate(37+17*down,-30-15*swing+8*down);
      c.rotate(.24+swing*.23);
      eyelet(0,-21,23,36,shade(-5,-34,49,mid,dark,deep),rim,3);
      eyelet(1,4,19,13,dark,rim);
      path('M-11 9L-8 3M0 12L0 6M11 10L8 4',null,deep,2.5);
    });
    c.save();c.translate(rock*.55,shoulders+20);
    c.scale(1+down*.17,1-down*.54+breath*.006);
    path('M-54 -13Q-57 -59 -22 -66Q25 -92 53 -42Q63 -18 51 17L55 18L43 36Q25 60 0 57Q-35 59 -50 31L-47 32Q-59 17 -54 -13Z',
      shade(-18,-45,109,light,mid,dark,deep),rim,3.2);
    path('M-40 -23Q-19 -11 0 -12Q25 -10 40 -26L33 -2L37 -4L22 16L24 9Q5 17 0 33Q-10 18 -27 12L-25 19L-42 -3L-36 0Z',
      shade(-12,-13,55,cream,form===1?'#fff3c7':mid,dark),null);
    path('M-32 -6Q1 16 32 -6Q15 4 1 23Q-11 10 -32 -6Z',form===1?'#ffebbb':'#fff6d866',null);
    c.restore();
    // Front legs have independent elbows, load-bearing feet and visible
    // pads on the forward swing. The wrists spread during the recovery.
    sides(side=>{
      const high=Math.max(0,step*side),load=Math.max(0,-step*side);
      const dx=43+24*down+9*high+side*rock*.36;
      const dy=-14-39*high+4*down;
      c.save();c.translate(dx,dy);
      c.rotate(-.06+high*.24+down*.51);
      const length=Math.max(24,dy-shoulders+side*step*6);
      c.save();c.scale(1,length/77);
      path('M-19 0Q-33 -46 -20 -78Q-7 -100 15 -84Q28 -75 26 -44L30 -47L23 -25L28 -28Q26 -10 15 2Z',
        shade(-17,-45,57,light,mid,dark),rim,2.9);
      path('M-9 -55L2 -47L-1 -54L11 -42L13 -52',null,'#ffedb13b',3);
      c.restore();
      c.rotate(high*-.31);
      c.scale(1+.13*load+.15*high,1+high*.43-.1*load);
      path('M-24 0Q-23 -14 -9 -18Q10 -24 22 -9Q33 10 12 13L-14 13Q-27 12 -24 0Z',
        shade(-7,-13,34,light,mid,dark),rim,2.7);
      if(high>.25){
        c.save();c.globalAlpha*=Math.min(1,(high-.25)*2);
        eyelet(0,4,11,7,deep);
        for(let i=-1;i<2;i++)eyelet(12*i,-8+4*i*i,4,4.5,deep);
        c.restore();
      }else{
        for(let j=-1;j<=1;j++){
          eyelet(j*12,8+j*j,3,3.8,cream,rim,1);
          if(j===0)path('M-6 2Q-6 5 -8 8M6 2Q7 5 8 8',null,rim,1.4);
        }
      }
      c.restore();
    });
    // The muzzle trails the weight transfer. No harness, ropes or costume.
    const nod=sin(phase*2-.82)*3.3*walk;
    c.translate(rock,-129-lift+nod+breath+down*79+hit*13);
    c.rotate(.073*sin(phase-.63)*walk+down*.16-hit*.12);
    c.scale(1+.055*down+.03*hit,1-.135*down-.05*hit);
    const fur=shade(-24,-48,117,light,mid,mid,dark);
    sides(side=>{
      c.save();c.translate(46,-38+3*sin(phase+side)*walk);
      c.rotate(.28+.1*step*side+hit*.35);
      eyelet(0,0,22,24,shade(-10,-11,42,light,mid,dark),rim,3);
      eyelet(2,1,14,16,shade(3,9,22,rose,deep),rim,1.7);
      path('M-9 -13Q3 -23 13 -8',null,'#fff4c276',2.8);
      c.restore();
    });
    path('M-64 0Q-65 -43 -24 -50L-29 -56L-7 -51L-13 -61Q5 -60 18 -49L18 -55Q58 -46 63 -8L68 8L63 6L72 21L63 20L65 27L55 29Q44 52 3 54Q-38 55 -55 32L-66 29L-63 22L-72 22L-63 7L-68 9Z',fur,rim,3.2);
    path('M-60 -6Q-55 -42 -17 -45L-27 -37L-13 -39L-24 -32Q-51 -28 -60 -6Z','#ffeeac55',null);
    path('M-59 23Q-39 42 -10 43L-23 41L5 46Q43 44 56 29Q41 52 0 53Q-40 53 -59 23Z',dark,null);
    sides(side=>{
      path('M40 24L55 13L52 20L62 16L53 29Z','#fff9c152',null);
      eyelet(43,18,11,6,rose);
      path('M38 17L36 20M43 16L41 20M48 16L46 20',null,'#fff1cb88',1.8);
      c.save();c.translate(28,-1);
      const blink=(t+.2*form)%3.3;
      if(down>.63||hit>.47||blink<.1){
        path(hit>.47?'M9 -4L-7 2L9 7':'M-9 1Q-1 10 10 0',null,ink,3.6);
      }else{
        c.rotate(angry?-.28:-.04);
        eyelet(0,1,10.2,12.7,cream,rim,1.8);
        eyelet(-1+side*step*2,1,8.3,11.7,shade(-1,10,14,'#b16432','#4d2927',ink));
        eyelet(-2,0,5.7,8,ink);
        eyelet(-4,-4,3.7,4,white);eyelet(3,6,1.6,1.8,'#ffe4a9');
        path('M-11 -3Q-5 -17 9 -8',null,ink,3);
      }
      c.translate(0,angry?4:0);c.rotate(angry?-.4:.07);
      path('M-11 -17Q-3 -27 11 -19Q5 -20 -6 -15Z',form===1?cream:rim,null);
      c.restore();
    });
    c.translate(step*2,down*3);
    path('M-29 27Q-32 15 -14 7Q-1 2 13 6Q31 10 30 26Q29 42 0 45Q-23 45 -29 27Z',
      shade(-4,11,41,white,cream,form===2?'#d6cccd':'#e69757'),null);
    if((angry||cos(phase*2-.8)>.28)&&down<.32){
      const open=angry?1:.4+.57*cos(phase*2-.8);
      c.save();c.translate(0,26);c.scale(1,open);
      path('M-15 -2Q0 4 15 -2Q13 16 0 16Q-11 15 -15 -2Z','#5a2031',ink,2);
      path('M-9 10Q0 3 9 10Q2 19 -9 10Z','#fc7982',null);
      sides(()=>path('M8 0H13L10 6Z',white,null));c.restore();
    }
    path('M0 17V23M-15 23Q-9 30 0 22Q8 29 15 23',null,ink,2.4);
    path('M-14 11Q-13 3 0 4Q15 4 14 10Q11 19 0 20Q-10 19 -14 11Z',
      shade(-6,5,17,'#817481','#403444',ink),ink,1.6);
    eyelet(-5,8,4.6,1.8,'#fffcf2b0');
    c.restore();
  };
})();
