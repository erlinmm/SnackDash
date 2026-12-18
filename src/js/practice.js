(function(root){
  'use strict';
  const bands=[[2,5,10],[3,4,6],[7,8,9,11,12]];
  function fact(band,i){
    const group=bands[band];
    return [group[i%group.length],1+(Math.floor(i/group.length)*5+(i%group.length)*3+band*2+1)%12];
  }
  function question([a,b],kind){
    const p=a*b;
    const [text,answer]=[
      [a+' × '+b,p],[p+' ÷ '+a,b],[p+' ÷ '+b,a],[a+' × □ = '+p,b],
      [(p+(b%2))+' ÷ '+a,b%2===0]
    ][kind];
    const choices=kind===4?[true,false]:[answer,answer+1,answer>1?answer-1:3];
    const split=(p+kind)%choices.length;
    return {text,answer,choices:choices.slice(split).concat(choices.slice(0,split)),
      explanation:kind===4&&b%2?p+' + 1 = '+(p+1):a+' × '+b+' = '+p};
  }
  function round(band,offset,review){
    const pair=review||fact(band,offset),transfer=fact(band,offset+1);
    return [pair,pair,transfer,pair,transfer,fact(band,offset+2)].map((pair,i)=>({pair,kind:[1,3,0,2,4,1][i]}));
  }
  function repeat(items,index){
    const {pair,kind}=items[index];
    if(index+2<items.length)items[index+2]={pair,kind:kind===0?1:0};
  }
  root.TourPractice={bands,fact,round,question,repeat};
})(globalThis);
