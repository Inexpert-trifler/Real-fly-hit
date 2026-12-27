import {transform} from './render.js';
const tau=Math.PI*2;
export function line(c,x,y,X,Y,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function disc(c,x,y,r,fill){
 c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}
function glow(c,x,y,size,core,edge){
 const g=c.createRadialGradient(x,y,0,x,y,size);
 g.addColorStop(0,core);g.addColorStop(.27,edge);g.addColorStop(1,'transparent');
 disc(c,x,y,size,g)
}
function local(m,x,y,z){
 return [0,1,2].map(i=>m[12+i]+m[i]*x+m[4+i]*y+m[8+i]*z)
}
// Engine offsets relative to the normalized airframes, measured in model space.
const exhaust=[[.66,-.25,4.23],[.58,-.14,3.6],[0,-.36,4.87],[.32,-.19,4.18],
 [.65,-.11,3.91],[0,-.06,4.6],[.48,-.13,3.87],[.69,-.06,4.22]];
const tips=[[5.02,-.03,2.48],[3.05,-.13,2.23],[3.91,-1.02,-.42],[2.1,-.50,3.54],
 [3.37,.02,2.52],[3.25,-.78,4.26],[3.27,-.32,2.72],[4.41,-.08,2.46]];
function wingtips(c,f,t,project,m,low){
 const [span,y,z]=tips[f.plane];
 const load=Math.max(0,Math.abs(f.r)-.29)*Math.min(1,f.v/150);
 const trail=f.vapor??=[];
 if(!low&&load>0&&(!trail.length||t-trail[0].t>12)){
  trail.unshift({t,points:[local(m,-span,y,z),local(m,span,y,z)]})
 }
 while(trail.length&&(trail.length>16||t-trail.at(-1).t>195))trail.pop();
 for(let i=0;i<2;i++){
  const tip=project(...local(m,i?span:-span,y,z));
  if(!tip)continue;
  let prev=tip;
  for(const sample of trail){
   const q=project(...sample.points[i]);
   if(!q||q[2]<2)break;
   const age=(t-sample.t)/195;
   c.globalAlpha=load*(1-age)*.75;
   line(c,prev[0],prev[1],q[0],q[1],'#dfffff',1+age*4);prev=q
  }
  c.globalAlpha=1;
  const strobe=t%1560<70;
  glow(c,tip[0],tip[1],strobe?8:5,'#ffffff',strobe?'#ffffffcf':i?'#35ffbca6':'#ff1800b8')
 }
}
function engines(c,f,t,project,m,scale){
 const [gap,height,tail]=exhaust[f.plane],burn=Math.min(1,f.v/190);
 c.save();c.globalCompositeOperation='lighter';
 for(const side of gap?[-1,1]:[0]){
  const a=project(...local(m,gap*side,height,tail)),b=project(...local(m,gap*side,height,tail+burn*1.65));
  if(!a||!b)continue;
  const r=Math.max(2,scale/a[2]*(gap?.22:.31));
  c.globalAlpha=.4+burn*.5;
  line(c,a[0],a[1],b[0],b[1],'#509aff77',r*1.45);
  glow(c,a[0],a[1],r*(2.2+Math.sin(t*.035)*.2),'#fff8e6',burn>.62?'#ff6d1fc0':'#418fff99');
  disc(c,a[0],a[1],r*.5,burn>.62?'#ffd592':'#74ccff')
 }
 c.restore()
}
function tracer(c,shot,age,project,mount){
 const a=shot.at,m=transform(a.x,a.y,a.z,a.h,a.p,-a.r);
 const end=age*1.85+6;
 for(const side of [-1,1]){
  const point=d=>project(...local(m,side*1.28*(1-d/500),-.18,-d));
  const p=point(end),q=point(Math.max(1.6,end-18-age*.12));
  // A muzzle stays attached during its flash. The rounds continue in world space.
  const flash=age<66&&mount?project(...local(mount,side*1.28,-.18,2.3)):null;
  if(flash){
   const r=Math.min(58,480/flash[2])*(1-age/84);
   glow(c,...flash.slice(0,2),r,'#ffffed','#ff9716c0')
  }
  if(!p||!q||p[2]<1||q[2]<1)continue;
  line(c,q[0],q[1],p[0],p[1],'#ff83267a',5);line(c,q[0],q[1],p[0],p[1],'#fff6ae',1.75);
  disc(c,p[0],p[1],1.6,'#fffde2')
 }
}
function burst(c,x,y,r,age,blast,low){
 const u=age/(blast?1820:360),n=low?9:19;
 c.save();c.translate(x,y);
 if(blast){
  c.globalAlpha=Math.min(1,2*u)*(1-u);
  for(let i=0;i<n;i++){
   const a=i*2.4,d=r*(.3+(i%5)*.13)*Math.sqrt(u);
   const px=Math.cos(a)*d,py=Math.sin(a)*d-u*r*(1+i%3*.5);
   const size=r*(.24+.6*u);
   glow(c,px,py,size,'#18191ef0','#353437bd')
  }
 }
 c.globalAlpha=Math.max(0,1-u*1.4);c.globalCompositeOperation='lighter';
 const fire=r*(.2+Math.sqrt(u)*1.35);
 glow(c,0,0,fire*1.7,'#fffde5','#ff5a03df');
 for(let i=0;i<n;i++){
  const a=i*2.4,s=Math.cos(a),v=Math.sin(a),d=r*(.7+(i%4)*.33)*Math.sqrt(u);
  const px=s*d,py=v*d+r*u*u*.45;
  if(i%2===0)glow(c,px*.5,py*.5,fire*.64,'#ffbc34','#ff3e0099');
  line(c,px,py,px+s*r*.18,py+v*r*.18,'#ffcf70',1.8)
 }
 c.restore()
}
export function effects(c,f,t,cam,project,scale,low){
 if(cam.external&&cam.loaded&&!f.downUntil){
  if(f.rolling||f.air)engines(c,f,t,project,cam.model,scale);
  wingtips(c,f,t,project,cam.model,low)
 }
 for(let i=f.effects.length-1;i>=0;i--){
  const shot=f.effects[i],age=Math.max(0,t-shot.t),a=shot.at,blast=shot.kind==='blast';
  if(age>(blast?1820:shot.kind==='fire'?490:360)){f.effects.splice(i,1);continue}
  if(shot.kind==='fire'){
   const remote=shot.source&&f.rivals.get(shot.source)?.display;
   const mount=shot.source?(remote&&transform(remote.x,remote.y,remote.z,remote.h,remote.p,-remote.r)):
    (cam.external&&!f.downUntil&&cam.loaded&&cam.model);
   tracer(c,shot,age,project,mount);continue
  }
  const p=project(a.x,a.y,a.z);
  if(p)burst(c,p[0],p[1],Math.min(scale*.53,Math.max(12,scale*(blast?23:7)/p[2])),age,blast,low)
 }
}
