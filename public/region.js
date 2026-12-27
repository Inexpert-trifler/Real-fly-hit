// Offshore ridges share their sampled triangulation with collision queries.
// Coordinates never overlap the imported island's shoreline.
const step=90,tiles=[],buildings=[],cells=new Map(),trees=[];
const {sin,cos,floor,max,min,hypot,abs}=Math;
let seed=0x4b107;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function hash(i,j){
 let v=Math.imul(i,60493)^Math.imul(j,19990303);
 v=Math.imul(v^(v>>>15),0x45d9f3b);return ((v^(v>>>16))>>>0)/4294967296
}
function noise(x,z){
 const a=floor(x),b=floor(z),fade=t=>t*t*(3-2*t),u=fade(x-a),v=fade(z-b);
 return ((1-u)*hash(a,b)+u*hash(a+1,b))*(1-v)+((1-u)*hash(a,b+1)+u*hash(a+1,b+1))*v
}
function island(x,z,w,d,h){
 const nx=Math.ceil(w*1.25/step),nz=Math.ceil(d*1.25/step);
 const data=new Float32Array((2*nx+1)*(2*nz+1));
 for(let j=-nz;j<=nz;j++)for(let i=-nx;i<=nx;i++){
  const X=x+i*step,Z=z+j*step;
  let ridge=0,amp=.55;
  for(let f=1/1390;f<.014;f*=2.18){
   ridge+=amp*(1-abs(2*noise(X*f,Z*f)-1))**2;amp*=.51
  }
  const radial=hypot(i*step/w,j*step/d);
  const coast=1-radial+.22*(noise(X/700,Z/700)-.5);
  const y=max(-65,-34+h*max(0,coast)**1.2*(.46+.98*ridge));
  data[(j+nz)*(nx*2+1)+i+nx]=y;
  if(y>1&&y<620&&random()<.78)for(let k=0;k<4;k++)trees.push(X+random()*13,y-2,Z+random()*15,2+random())
 }
 tiles.push({x,z,w:nx*step,d:nz*step,nx,nz,data,h})
}
island(-12150,-8330,2700,3820,1630);
island(-7600,-6150,1120,1720,635);
island(-6900,-1260,1310,860,390);
island(-8950,-2200,620,470,270);
island(-5370,2370,1530,980,550);
island(8740,-5400,2460,4380,1350);
island(6240,1540,1780,1560,680);
island(-3100,-17100,4490,2200,1820);
island(920,6080,3740,2450,920);

function block(x,z,w,d,top,kind='tower',base=-22){
 const box={x,z,w,d,top,kind,base,style:random()};
 buildings.push(box);
 for(let i=floor((x-w/2)/128);i<=floor((x+w/2)/128);i++)for(let j=floor((z-d/2)/128);j<=floor((z+d/2)/128);j++){
  const key=i*10000+j;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(box)
 }
}
// A new business district alongside the northbound race corridor.
for(const side of [-1,1])for(let row=0;row<6;row++)for(let i=0;i<19;i++){
 const z=-1280-i*128,x=side*(265+row*115)-45;
 if(random()<.23||side<0&&i<4&&row>1)continue;
 const h=(88+random()*195+125*Math.exp(-((i-9)**2)/29))*(1-.085*row);
 const w=48+random()*41,d=52+random()*46;
 // Keep the viaduct clear of towers. Maintain the seeded district layout.
 if(i===4&&side<0){random();continue}
 block(x,z,w,d,h)
}
// Airport waterfront, second strip and the container terminal.
for(let i=0;i<12;i++){
 const z=590-i*125;
 block(533,z,154,118,4,'quay');
 for(let j=0;j<3;j++)block(494+j*42,z,32,80,12+random()*24,'warehouse',4);
 if(i%3===0)block(625,z,34,34,68,'crane')
}
for(let i=0;i<10;i++)block(930,-860+i*158,81,84,85+random()*135);
block(-290,0,112,1530,0,'strip');
block(-177,220,137,56,0,'taxi');
block(-392,-361,32,32,63,'tower');
for(let i=0;i<7;i++)block(-439,540-i*128,120,102,28,'warehouse');
// Coast road, cable-stayed crossing and viaduct.
for(let i=0;i<38;i++){
 const x=-3540+100*i,z=-1750;
 block(x,z,100,41,44,'bridge',37);
 if(i===10||i===18)for(const s of [-1,1])block(x,z+s*19,10,9,215,'pylon')
}
export function regionHeight(x,z){
 let h=-19;
 const list=cells.get(floor(x/128)*10000+floor(z/128));
 if(list)for(const b of list)if(abs(x-b.x)<=b.w*.5&&abs(z-b.z)<=b.d*.5)h=max(h,b.top);
 if(x>-4780&&x<4150&&z>-14100&&z<1230)return h;
 for(const t of tiles){
  if(abs(x-t.x)>=t.w||abs(z-t.z)>=t.d)continue;
  const u=(x-t.x)/step+t.nx,v=(z-t.z)/step+t.nz;
  const i=floor(u),j=floor(v),a=u-i,b=v-j,n=t.nx*2+1,k=j*n+i,s=t.data;
  h=max(h,a+b<=1?s[k]*(1-a-b)+s[k+1]*a+s[k+n]*b:s[k+n+1]*(a+b-1)+s[k+n]*(1-a)+s[k+1]*(1-b))
 }
 return h
}
export {tiles,step,buildings,trees}
