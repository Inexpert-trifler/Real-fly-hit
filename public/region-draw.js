import {Mesh} from './render.js';
import {tiles,step,buildings} from './region.js';
function structure(m,b,lite){
 const {x,z,w,d,top:y,kind,base,style}=b;
 const box=(X,Y,Z,W,H,D,c,mat=0)=>m.box(x+X,Y,z+Z,W,H,D,c,mat);
 const white='#e5e6df',blue='#487597',steel='#354d62',light='#ffe599';
 if(kind==='tower'){
  const c=style<.38?blue:style<.7?'#87a8b9':'#b4b3af';
  const h=y-base;
  box(0,base,0,w,h*.78,d,c,1);
  box(0,y-h*.22,0,w*.86,h*.22,d*.86,c,1);
  if(lite)return;
  for(const s of [-1,1])for(const a of [-1,1])box(s*(w/2-1),base,a*(d/2-1),3,h*.78,3,white);
  for(const k of [.33,.66,.78])box(0,base+k*h-3,0,w+1.7,3,d+1.7,steel);
  box(0,y-1,0,w*.9,1,d*.9,white);box(0,y-5,0,w*.88,1,d*.88,style<.5?'#7deaff':light,12);
  box(0,y-1,0,w*.46,1.3,d*.4,steel);
  for(let i=-1;i<=1;i++)box(i*8,y-.6,0,6,1,7,'#83868b');
 }else if(kind==='bridge'){
  box(0,37,0,w,7,d,'#414858',4);box(0,-23,0,7,60,20,'#a4a6a6');
  if(!lite)for(const s of [-1,1]){
   box(0,44,s*20,w,1.5,1,white);box(0,44.2,s,w,.2,.29,light,12);
   for(let i=-45;i<50;i+=10)box(i,44.2,s*10,5,.1,.38,white);
   box(0,44,s*20,.55,9,.55,steel);box(0,53,s*19,2,1,3,light,12)
  }
 }else if(kind==='pylon'){
  box(0,-21,0,w,y+21,d,white);box(0,y-7,0,w+1,6,d+1,'#ff4934',12);
  for(let i=-7;i<=7;i++)if(i){
   const a=x+i*50,h=210-Math.abs(i)*6;
   m.quad([x,h,z],[x,h+2,z],[a,46,z],[a,44,z],white);
   m.quad([x-1,h,z],[x+1,h,z],[a+1,44,z],[a-1,44,z],white)
  }
 }else if(kind==='crane'){
  for(const s of [-1,1])box(0,-22,14*s,9,86,4,'#db6331');
  box(24,61,0,105,7,9,'#fa7733');box(13,51,0,12,10,12,white,1);
  for(let i=0;i<4;i++)box(34+i*5,24,0,.55,38,.55,steel)
 }else{
  box(0,base,0,w,y-base,d,kind==='warehouse'?'#a9b4ba':'#545c68',kind==='warehouse'?1:4);
  if(kind==='strip')for(const s of [-1,1]){
   box(s*43,.1,0,1,.1,d,white);for(let j=-720;j<740;j+=40){
    box(0,.12,j,1.5,.1,19,white);box(s*50,0,j,1,.7,1,light,12)
   }
  }
  if(kind==='warehouse')for(let i=-3;i<=3;i++)box(w*i/9,y,0,1,.38,d,white)
 }
}
export function regionDraw(renderer){
 const ranges=[],blocks=new Map();
 if(!renderer.low){
  const heights=new Uint8Array(512*1024);
  for(const b of buildings){
   const min=Math.max(0,Math.floor((b.x-b.w/2+1280)/5)),max=Math.min(512,Math.ceil((b.x+b.w/2+1280)/5));
   for(let j=Math.max(0,Math.floor((b.z-b.d/2+4100)/5));j<Math.min(1024,(b.z+b.d/2+4100)/5);j++)
    for(let i=min;i<max;i++)heights[j*512+i]=Math.max(heights[j*512+i],Math.round(b.top/2))
  }
  renderer.setDistrict(heights)
 }
 for(const t of tiles){
  const n=2*t.nx+1,rows=2*t.nz+1;
  const vertices=new Float32Array(n*rows*12),indices=[];
  const sample=(i,j)=>t.data[Math.min(rows-1,Math.max(j,0))*n+Math.min(n-1,Math.max(i,0))];
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
   const k=j*n+i,dx=sample(i-1,j)-sample(i+1,j),dz=sample(i,j-1)-sample(i,j+1);
   const scale=1/Math.hypot(dx,2*step,dz);
   vertices.set([t.x+i*step-t.w,t.data[k],t.z+j*step-t.d,dx*scale,2*step*scale,dz*scale,.4,.5,.3,13,0,0],12*k);
   if(i+1===n||j+1===rows||Math.max(t.data[k],t.data[k+1],t.data[k+n],t.data[k+n+1])< -19)continue;
   indices.push(k,k+n,k+1,k+n+1,k+1,k+n)
  }
  ranges.push({x:t.x,y:t.h/2,z:t.z,radius:Math.hypot(t.w,t.d,t.h),mesh:renderer.uploadIndexed(vertices,new Uint16Array(indices))})
 }
 for(const b of buildings){
  const x=Math.floor(b.x/600)*600+300,z=Math.floor(b.z/600)*600+300,key=x*10000+z;
  if(!blocks.has(key))blocks.set(key,{x,z,y:130,radius:900,full:new Mesh(),far:new Mesh()});
  const cell=blocks.get(key);structure(cell.full,b,false);structure(cell.far,b,true)
 }
 for(const b of blocks.values()){b.full=renderer.upload(b.full);b.far=renderer.upload(b.far)}
 return eye=>{
  for(const t of ranges)if(renderer.visible(t)&&Math.hypot(t.x-eye[0],t.z-eye[2])-t.radius<(renderer.low?6200:14800))renderer.draw(t.mesh);
  for(const b of blocks.values()){
   if(!renderer.visible(b))continue;
   const d=Math.hypot(b.x-eye[0],b.z-eye[2]);
   if(d<(renderer.low?4400:8300))renderer.draw(d<(renderer.low?1050:2300)?b.full:b.far)
  }
 }
}
