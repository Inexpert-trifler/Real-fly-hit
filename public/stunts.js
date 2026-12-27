import {Mesh,transform} from './render.js';
import {motion,loopPoint,at,joinedPoint} from './circuit.js';
const red='#f0234e',blue='#04cedf',white='#fcffff',dark='#14263c',gold='#ffae1a',tau=Math.PI*2;
function band(m,r,w,z,depth,color,mat=11,half=false,n=48,start=0){
 const p=(i,a,d)=>[a*Math.cos(i*tau/n),-a*Math.sin(i*tau/n),d];
 for(let i=start;i<start+(half?n/2:n);i++){
  const j=i+1,b=z-depth/2,e=z+depth/2;
  for(const a of [r,r+w])m.quad(p(i,a,b),p(j,a,b),p(j,a,e),p(i,a,e),color,mat);
  for(const d of [b,e])m.quad(p(i,r,d),p(i,r+w,d),p(j,r+w,d),p(j,r,d),color,mat)
 }
}
function sleeve(m,l,color,half){
 const steps=half?24:48;
 for(let i=0;i<steps;i++){
  const p=(j,z)=>[115*Math.cos(j*tau/48),-115*Math.sin(j*tau/48),z];
  m.quad(p(i,-l/2),p(i,l/2),p(i+1,l/2),p(i+1,-l/2),color,8);
  if(i%4===0){
   const rib=(j,z)=>[113.9*Math.cos(j*tau/48),-113.9*Math.sin(j*tau/48),z];
   m.quad(rib(i,-l/2),rib(i,l/2),rib(i+.26,l/2),rib(i+.26,-l/2),color,11)
  }
 }
 const count=Math.ceil(l/92);
 for(let i=0;i<=count;i++){
  const z=l*(i/count-.5);
  const rim=!i||i===count;
  band(m,112,6,z,rim?14:8,rim?'#27364c':color,11,half);
  if(rim)band(m,109,3,z,12,color,11,half);
  if(!i||i===count||i%3===0)band(m,111,1,z,2.4,white,12,half)
 }
}
function deck(m,l,color,ramp){
 const n=Math.ceil(l/18);
 for(let i=0;i<n;i++){
  function p(x,j,dy=0){const k=j/n;return [x,(ramp?-70+31*(2*k-1)**2:-72)+dy,l*(k-.5)]}
  function strip(a,b,ya,yb,c,mat){
   m.quad(p(a,i,ya),p(b,i,yb),p(b,i+1,yb),p(a,i+1,ya),c,mat)
  }
  strip(-78,78,0,0,dark,14);strip(-84,84,-7,-7,dark,11);
  for(const s of [-1,1]){
   strip(s*65,s*78,.2,.2,i%2?white:color,11);
   strip(s*78,s*84,13,13,color,11);
   strip(s*77.7,s*77.7,10,11.5,white,12);
   strip(s*84.3,s*84.3,-5,-2,dark,11);
   for(const x of [78,84])strip(s*x,s*x,-7,13,i%2?color:white,11);
   strip(s*60,s*63,.3,.3,white,12);
   if(i%5<2)strip(s*30,s*32,.4,.4,white,12)
  }
 }
}
function beam(m,a,b,r,c,mat=11){
 const [x,y,z]=a.map((v,i)=>b[i]-v);
 const t=transform(...a,Math.atan2(x,-z),Math.atan2(y,Math.hypot(x,z)));
 const point=(v,i)=>v.map((q,j)=>q+r*(t[j]*Math.cos(i*tau/6)+t[4+j]*Math.sin(i*tau/6)));
 for(let i=0;i<6;i++)m.quad(point(a,i),point(b,i),point(b,i+1),point(a,i+1),c,mat)
}
function portal(m,finish){
 band(m,84,9,0,10,finish?white:gold,finish?10:11);
 band(m,83,2,0,12,white,12);
 band(m,93,2,0,4,dark);
 for(let i=0;i<16;i++){
  const a=i*tau/16,c=Math.cos(a),s=Math.sin(a);
  const p=(u,v)=>[u*c-v*s,u*s+v*c,6];
  m.tri(p(85,0),p(93,-5),p(93,5),finish?red:white,12)
 }
}
function build(p){
 const m=new Mesh(),l=p.length,c=p.blue?blue:red;
 switch(p.kind){
 case 'flare':
  for(let i=0;i<14;i++){
   const a=tau*i/14,r=12+(i%4)*2.5;
   beam(m,[Math.cos(a)*4,Math.sin(a)*4,0],[r*Math.cos(a),r*Math.sin(a),4+i%3],.7,i%2?gold:red,12)
  }
  break;
 case 'gate':portal(m,false);break;
 case 'finish':portal(m,true);m.box(0,99,0,220,23,10,white,10);
  for(const s of [-1,1]){m.box(s*108,-112,0,6,226,7,red,11);m.box(s*108,-112,4,2,226,1,white,12)}break;
 case 'tube':case 'pipe':sleeve(m,l,c,p.kind==='pipe');break;
 case 'ramp':case 'deck':deck(m,l,c,p.kind==='ramp');break;
 case 'rail':for(const s of [-1,1]){
  m.box(112*s,-87,0,9,7,l,blue,11);m.box(112*s,-80,0,4,1,l,white,12)
 }break;
 case 'fan':
  band(m,135,9,0,9,dark);band(m,132,4,0,11,red,12);
  for(let i=0;i<4;i++){
   const a=i*tau/4;
   const p=(u,v,z)=>[u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),z];
   for(let j=0;j<8;j++){
    const u=42+j*12;
    for(const z of [-4,4])m.quad(p(u,-8,z),p(u,8,z),p(u+12,8,z),p(u+12,-8,z),j%2?red:white,11);
    for(const v of [-8,8])m.quad(p(u,v,-4),p(u,v,4),p(u+12,v,4),p(u+12,v,-4),gold,12)
   }
   beam(m,p(42,-9,0),p(42,9,0),4,gold,12)
  }break;
 case 'shutter':
  m.box(0,-114,0,48,228,10,dark,11);
  for(let j=-7;j<=7;j++)m.box(0,j*15-6,0,49,12,11,j%2?red:white,11);
  for(const s of [-1,1])m.box(s*24,-114,0,2,228,13,gold,12);
  break;
 case 'lift':
  m.box(0,-10,0,220,20,64,dark,11);
  for(let i=-10;i<=10;i++)m.box(10*i,-8,0,10,16,66,i%2?gold:red,12);
  break;
 case 'wind':
  for(let i=-1;i<=1;i++)for(const side of [-1,1]){
   const x=side*167,z=i*l*.27;
   for(let j=-1;j<=1;j++)for(const sign of [-1,1])
    beam(m,[x-14,j*42+sign*15,z],[x+14,j*42,z],2.8,blue,12)
  }break;
 case 'loop':
  for(let j=0;j<96;j++){
   const a=loopPoint(tau*j/96),b=loopPoint(tau*(j+1)/96);
   for(let k=0;k<6;k++){
    const x=106*Math.cos(k*tau/6),y=106*Math.sin(k*tau/6);
    beam(m,at(a,x,y,0),at(b,x,y,0),3,k%2?red:blue);
    if(j%3===0){
     const p=(i,r)=>at(a,r*Math.cos(i*tau/24),r*Math.sin(i*tau/24),0);
     for(let i=k*4;i<k*4+4;i++)m.quad(p(i,103),p(i,111),p(i+1,111),p(i+1,103),j%2?white:blue,12)
    }
   }
  }break
 }
 if(p.entry||p.exit){
  // Mesh +Z faces backward. Blend towards each miter over the final
  // 160 metres so the long straight part keeps a regular rib spacing.
  for(let i=0;i<m.v.length;i+=12){
   const [x,y,d]=joinedPoint(p,m.v[i],m.v[i+1],-m.v[i+2]);
   m.v[i]=x;m.v[i+1]=y;m.v[i+2]=-d
  }
 }
 return m
}
export function stuntRenderer(renderer){
 const staticMeshes=new Map(),dynamicMeshes=new Map();
 let previous;
 function mesh(p){
  const cache=p.length?dynamicMeshes:staticMeshes,key=p.length?p:p.kind;
  if(!cache.has(key))cache.set(key,renderer.upload(build(p)));
  return cache.get(key)
 }
 function clear(){
  for(const m of dynamicMeshes.values())renderer.gl.deleteBuffer(m.b);
  dynamicMeshes.clear();previous=null
 }
 function draw(path,parts,t,gate){
  if(previous!==parts){clear();previous=parts}
  const visible=(p,r)=>Math.hypot(p.x-renderer.eye[0],p.y-renderer.eye[1],p.z-renderer.eye[2])<r+(renderer.low?3500:5700)&&renderer.visible({...p,radius:r});
  for(const p of parts){
   if(p.kind==='line'||!visible(p,p.length*.5+200))continue;
   const val=motion(p.kind,t+p.phase),m=mesh(p);
   for(const x of p.kind==='shutter'?[-val,val]:[0]){
    const center=at(p,x,p.kind==='lift'?val:0,0);
    renderer.draw(m,transform(...center,p.yaw,p.pitch,p.kind==='fan'?val:0));
    if(p.kind==='shutter'||p.kind==='lift'){
     const phase=t*3+p.phase;
     const point=at(p,x,p.kind==='lift'?val:0,p.kind==='lift'?-34:-7);
     const glow=transform(...point,p.yaw,p.pitch,phase);
     const k=.6+.34*Math.sin(phase*4);
     for(let j=0;j<12;j++)if(j%4!==3)glow[j]*=k;
     renderer.draw(mesh({kind:'flare'}),glow)
    }
   }
  }
  if(visible({x:195,y:1010,z:-6400},680))renderer.draw(mesh({kind:'loop'}));
  for(const [i,g] of path.entries()){
   if(!visible(g,163))continue;
   if(gate>=0&&!g.finish&&(i-gate+path.length)%path.length>2)continue;
   const mat=transform(g.x,g.y,g.z,g.yaw,g.pitch);
   if(g.finish&&gate>path.length-5)renderer.draw(mesh({kind:'finish'}),mat);
   if(i===gate&&!g.finish)renderer.draw(mesh({kind:'gate'}),mat);
   else if(!g.finish&&i!==((gate+path.length-1)%path.length))renderer.draw(mesh({kind:'preview'}),mat)
  }
 }
 staticMeshes.set('preview',renderer.upload((()=>{const m=new Mesh();band(m,85,3,0,4,blue,12,false,32);return m})()));
 return {draw,clear}
}
