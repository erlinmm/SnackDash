// Bake portrait variants from registered R13 full-body poses and Tokyo faces.
// Run from the repo root with Node and @napi-rs/canvas.
const {createCanvas,loadImage,Path2D}=require('@napi-rs/canvas'),fs=require('fs');
const dir='assets/tokyo/';
// chin x/y, face scale, trim RGB, complexion, eyes (x,y,x,y,r), mouth
const cast=[
 [85,99,1.07,'f6b526',0,74,70,104,72,7,88,88],
 [87,98,1.46,'cc2c4f',2,80,73,97,72,4,89,85],
 [86,93,1.27,'273670',0,77,67,95,67,4,86,81],
 [86,94,1.36,'14975b',2,81,67,99,67,4,90,80],
 [84,93,1.27,'f24480',0,76,70,93,69,4,85,82],
 [85,95,1.28,'8652c3',0,76,73,93,72,4,85,84],
 [86,97,1.27,'fa8121',1,78,74,96,74,4,87,85],
 [89,99,1.02,'009e9d',.45,83,70,106,69,6,94,87],
 [88,100,1.03,'ed275a',0,75,76,104,72,7,91,90],
 [89,100,1.04,'297eea',0,80,70,101,70,5,90,86],
 [91,94,1.15,'e53724',2.3,84,64,108,63,6,95,82],
 [135,109,.81,'aa327c',0,126,63,163,65,9,146,90]
];
// Each neck is registered in the 216 x 224 R13 grid, including side leans.
const neck=[
[109,101],[109,101],[108,102],[108,103],[108,102],[110,101],[109,101],[109,101],
[108,100],[104,99],[102,101],[97,102],[98,102],[101,100],[104,100],[108,100],
[108,101],[112,101],[118,102],[128,103],[128,103],[118,100],[112,100],[108,100],
[111,106],[112,105],[110,105],[106,107],[108,106],[107,104],[108,105],[108,105],
[112,102],[113,97],[111,90],[112,95],[113,96],[109,101],[106,101],[109,101],
[111,90],[109,94],[107,95],[110,90],[109,91],[110,92],[107,95],[108,93]];
const arms={
34:'M48 98L49 78L54 64L62 62L62 71L72 71L66 82L65 99Z',
35:'M57 91L69 77L76 74L84 61L96 49L103 47L103 54L100 62L92 68L82 82L74 94Z',
36:'M58 106L65 86L73 76L77 63L94 53L99 55L98 62L88 70L83 79L78 92L77 108Z',
42:'M125 99L137 78L139 62L148 59L157 66L153 79L143 94L128 104Z',
45:'M55 54L62 43L73 46L81 56L76 61L94 88L99 103L77 102Z',
46:'M48 63L55 51L65 53L75 66L72 71L94 94L97 113L72 102Z'};
function palette(src,hex,dark){
 const canvas=createCanvas(src.width,src.height),c=canvas.getContext('2d');c.drawImage(src,0,0);
 const im=c.getImageData(0,0,src.width,src.height),a=im.data;
 const rgb=hex.match(/../g).map(x=>parseInt(x,16));
 for(let i=0;i<a.length;i+=4){
  if(!a[i+3])continue;
  const r=a[i],g=a[i+1],b=a[i+2];
  if(b>r+10 && b>g*.95){
   const f=Math.min(1,(b-r)/40),v=b/230;
   for(let j=0;j<3;j++)a[i+j]=a[i+j]*(1-f)+f*(rgb[j]*v*.92+r*.27);
  }else if(r>g+6 && r>b+12){
   const w=dark*Math.min(1,(r-b)/45);
   a[i]*=1-w*.188;a[i+1]*=1-w*.239;a[i+2]*=1-w*.219;
  }
 }
 c.putImageData(im,0,0);return canvas;
}
function face(src,row,kind){
 const [cx,cy,z,kit,dark,x1,y1,x2,y2,r,mx,my]=cast[row];
 const c=createCanvas(258,130),g=c.getContext('2d'),sakura=row===11;
 if(row===7)g.clip(new Path2D("M0 0H258V125H66L56 96Q46 91 44 78L0 76Z"));
 const edge=sakura?100:cy-5;
 g.clip(new Path2D('M0 0H258V'+edge+'H'+(cx+21)+'L'+(cx+12)+' '+cy+'L'+cx+' '+(cy+1)+'L'+(cx-15)+' '+cy+'L'+(cx-22)+' '+edge+'H0Z'));
 if(sakura)g.drawImage(src,258,0,258,115,0,0,258,115);
 else g.drawImage(src,0,192*(row+1),172,114,0,0,172,114);
 if(!kind)return c;
 const skin=dark>1.5?(row===10?'#ac6041':'#b9734c'):dark?'#fdb878':'#ffcb9b';
 function cover(x,y,w,h){
  g.fillStyle=skin;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
 }
 g.lineCap='round';g.strokeStyle='#39202a';g.lineWidth=Math.max(1.8,r*.39);
 for(const [x,y] of [[x1,y1],[x2,y2]]){
  cover(x,y,r*1.36,r*1.52);
  g.beginPath();g.moveTo(x-r,y);g.quadraticCurveTo(x,y+(kind===1?r:-r),x+r,y);g.stroke();
 }
 if(kind===1){
  cover(mx,my,r*1.9,r*1.25);
  g.fillStyle='#fff8df';g.lineWidth=1.25;g.beginPath();g.ellipse(mx,my,r*1.23,r*.52,-.1,0,Math.PI*2);g.fill();g.stroke();
 }
 return c;
}
async function bake(){
 const [blue,base,pilot]=await Promise.all(['blue','runners','pilots'].map(x=>loadImage(dir+x+'.webp')));
 const n=136;
 for(let page=0;page<4;page++){
 const sheet=createCanvas(8*n,21*n),g=sheet.getContext('2d');
 for(let row=page*3;row<page*3+3;row++){
 const [cx,cy,z,kit,dark]=cast[row],body=palette(blue,kit,dark);
 const faces=[0,1,2].map(k=>face(row===11?pilot:base,row,k));
 for(let j=0;j<56;j++){
 const i=j%48,[x,y]=neck[i],right=j>=48||(i>=16&&i<24);
 const hurt=i>=34&&i<=36,happy=[29,42,46].includes(i);
 const lean=i>=8&&i<24?Math.sin(Math.PI*(i%8)/7)*(right?.12:-.12):0;
 const rot=lean+(hurt?[-.24,.14,.08][i-34]:happy?-.12:Math.sin(i*Math.PI/4)*.034);
 g.save();g.translate(j%8*n,(row%3*7+Math.floor(j/8))*n);g.beginPath();g.rect(0,0,n,n);g.clip();g.scale(n/224,n/224);g.translate(4,0);
 const draw=()=>g.drawImage(body,i%8*216,Math.floor(i/8)*224,216,224,0,0,216,224);
 g.save();g.beginPath();g.rect(0,y-4,216,224);g.clip();draw();g.restore();
 g.save();g.translate(x+(right?2:-2),y+2);g.rotate(rot);g.scale(right?z:-z,z);
 g.drawImage(faces[hurt?1:happy?2:0],-cx,-cy);g.restore();
 if(arms[i]){g.save();g.clip(new Path2D(arms[i]));draw();g.restore()}
 g.restore();
 }
 }
 fs.writeFileSync(dir+'team'+page+'.webp',sheet.toBuffer('image/webp',91));
 }
}
bake();
