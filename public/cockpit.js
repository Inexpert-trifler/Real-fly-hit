import {line,disc} from './effects.js';
const tau=Math.PI*2,phosphor='#94ffcb';
let plate;
// Cache canopy, combiner glass, coaming and the panel hardware across frames.
function frame(w,h){
 const layer=document.createElement('canvas');layer.width=w;layer.height=h;
 const c=layer.getContext('2d');
 const metal=c.createLinearGradient(0,h*.77,0,h);
 for(const [at,col] of [[0,'#596575'],[.05,'#283847'],[.1,'#080f17'],[.42,'#233443'],[.6,'#101821'],[1,'#070b11']])metal.addColorStop(at,col);
 for(const s of [-1,1]){
  c.save();c.translate(w*.5,0);c.scale(s,1);
  const rim=new Path2D();
  rim.moveTo(w*.174,-20);rim.bezierCurveTo(w*.405,h*.11,w*.389,h*.58,w*.472,h*.88);
  for(const [size,color] of [[.036,'#63798b'],[.034,'#080d16'],[.025,'#253546'],[.02,'#14202c']]){
   c.lineWidth=Math.max(6,size*Math.min(w,h*1.65));c.strokeStyle=color;c.stroke(rim)
  }
  for(let i=1;i<13;i++){
   const t=i/13,k=1-t,x=w*(.174*k**3+.405*3*t*k*k+.389*3*t*t*k+.472*t**3),
    y=-20*k**3+h*(.11*3*t*k*k+.58*3*t*t*k+.88*t**3);
   disc(c,x,y,3,'#030912');disc(c,x,y-1,1.9,'#73808b')
  }
  c.restore()
 }
 c.save();c.translate(w*.5,h*.5);
 const size=Math.min(w*.32,h*.29);
 const glass=new Path2D();
 glass.moveTo(-size*.81,h*.34);glass.lineTo(-size,-size*.39);glass.lineTo(-size*.79,-size*.65);
 glass.lineTo(size*.79,-size*.65);glass.lineTo(size,-size*.39);glass.lineTo(size*.81,h*.34);glass.closePath();
 c.fillStyle='#34fcb40d';c.strokeStyle='#c5ffef8c';c.lineWidth=2;c.fill(glass);c.stroke(glass);
 c.restore();
 const panel=new Path2D();panel.moveTo(0,h*.73);
 for(const [x,y] of [[.14,.84],[.28,.82],[.34,.76],[.66,.76],[.72,.82],[.86,.84],[1,.73],[1,1],[0,1]])panel.lineTo(w*x,h*y);
 c.fillStyle=metal;c.strokeStyle='#718191';c.lineWidth=3;c.fill(panel);c.stroke(panel);
 for(const side of [-1,1]){
  c.save();c.translate(w/2,h*.8);c.scale(side,1);
  for(let i=0;i<10;i++){
   const x=w*(.007+i*.014);
   c.fillStyle='#08111b';c.fillRect(x,0,w*.01,h*.016);
   c.fillStyle=i===1?'#ffba4f':i===3?'#62ffc5':'#374452';c.fillRect(x+2,2,w*.01-4,h*.016-4)
  }
  for(let i=0;i<11;i++){
   const x=w*(.2+i*.024);
   disc(c,x,h*.09,5,'#050d14');disc(c,x,h*.09-1,3,'#48545c');
   line(c,x-1,h*.09,x+1,h*.09-1,'#101c23')
  }
  c.restore()
 }
 return layer
}
function gauge(c,x,y,r,label,value,ratio){
 c.save();c.translate(x,y);
 disc(c,0,0,r,'#475869');disc(c,0,0,r-2,'#080f16');
 for(let i=0;i<=28;i++){
  c.save();c.rotate(-2.22+4.44*i/28);
  line(c,0,-r*.9,0,-r*(i%4?.81:.69),i>24?'#ff9b69':'#d6e8ed');c.restore()
 }
 c.save();c.rotate(-2.22+4.44*Math.min(1,ratio));line(c,0,0,0,-r*.79,'#ffac59',2);c.restore();
 disc(c,0,0,3,'#a3babe');c.fillStyle=phosphor;c.font='bold '+Math.max(9,r*.25)+'px monospace';
 c.fillText(value,0,r*.4);c.fillStyle='#92adb7';c.font='bold 9px monospace';c.fillText(label,0,r*.69);c.restore()
}
export function cockpit(c,f,w,h,scale){
 if(!plate||plate.width!==w||plate.height!==h)plate=frame(w,h);
 c.drawImage(plate,0,0);
 const r=Math.min(w*.067,h*.086);
 if(w>1150&&h>560){
  const panels=[
   ['MACH', (f.v/343).toFixed(2),'V/S',Math.round(f.verticalSpeed)+' M/S'],
   ['CANNON',f.firing?'FIRING':f.air?'ARMED':'SAFE','HULL',f.hp+' %']
  ];
  for(let i=0;i<2;i++){
   const side=i?1:-1,x=w*(.5+side*.197),y=h*.933,b=w*.091,a=h*.126;
   c.save();c.translate(x,y);
   c.fillStyle='#060e18';c.fillRect(-b/2-9,-a/2-8,b+18,a+17);
   c.fillStyle='#264044';c.fillRect(-b/2,-a/2,b,a);
   c.fillStyle='#06161d';c.fillRect(2-b/2,2-a/2,b-4,a-4);
   for(let j=0;j<5;j++){
    const dx=b*(.2*j-.4);
    c.fillStyle='#586676';c.fillRect(dx-5,-a*.5-7,10,5);
    c.fillStyle='#19232b';c.fillRect(dx-4,-a*.5-6,8,3)
   }
   c.textAlign='center';
   for(let j=0;j<4;j++){
    c.fillStyle=j%2?phosphor:'#7bada6';
    c.font='bold '+Math.round(a*(j%2?.178:.115))+'px monospace';
    c.fillText(panels[i][j],0,a*(j*.225-.285))
   }
   c.restore()
  }
 }
 c.save();c.textAlign='center';c.translate(w/2,h*.907);
 gauge(c,-r*2.35,0,r,'KPH',Math.round(f.v*3.6),f.v/300);
 gauge(c,r*2.35,0,r,'ALT',Math.round(f.y+19),(f.y+19)/2519);
 disc(c,0,0,r,'#63778a');disc(c,0,0,r-2,'#142330');
 c.save();c.beginPath();c.arc(0,0,r*.86,0,tau);c.clip();c.rotate(-f.r);
 c.fillStyle='#497e99';c.fillRect(-r,-r,2*r,2*r);
 c.fillStyle='#8f6749';c.fillRect(-r,f.p*r,2*r,2*r);
 line(c,-r,f.p*r,r,f.p*r,'#fff',2);c.restore();
 line(c,-r*.65,0,r*.65,0,'#ffbd57',3);disc(c,0,0,3,'#f8f9fb');c.restore();
 c.save();c.translate(w/2,h/2);c.rotate(-f.r);
 c.font='bold 11px monospace';c.textAlign='center';c.shadowColor='#082c21';c.shadowBlur=2;
 const span=Math.min(w*.13,h*.14);
 for(let i=-70;i<=70;i+=5){
  const angle=f.p-i*Math.PI/180;
  if(Math.abs(angle)>.235)continue;
  const y=scale*Math.tan(angle);
  c.globalAlpha=.85-Math.abs(angle)*2;c.setLineDash(i<0?[5,3]:[]);
  for(const s of [-1,1])line(c,s*span*.42,y,s*span*(i%10?.72:1),y,phosphor,1.3);
  if(!(i%10)){c.fillStyle=phosphor;c.fillText(i,span*1.18,y+3)}
 }
 c.restore()
}
