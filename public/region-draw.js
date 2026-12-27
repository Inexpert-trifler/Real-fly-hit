import {Mesh} from './render.js';
import {tiles,step,buildings} from './region.js';
function structure(m,b,lite){
 const {x,z,w,d,top:y,kind,base,style}=b;
 const box=(X,Y,Z,W,H,D,c,mat=0)=>m.box(x+X,Y,z+Z,W,H,D,c,mat);
 const white='#e5e6df',steel='#354d62',light='#ffe599';
 if(kind==='tower'){
  // A stepped hotel, curtain-wall slab, paired wings, observation tower
  // and a terraced office share the same envelope at both detail levels.
  const form=Math.floor(style*5),h=y-base;
  const facade=['#5794ae','#c4b8a0','#618795','#2d657c','#939ba7'][form];
  const cap=['#a5b6b9','#c4b89b','#788797','#657786','#b8bab5'][form];
  const accent=form===0||form===3?'#93eafe':light;
  let rw=w,rd=d,roof=y,rx=0;
  const floors=(x0,z0,lo,hi,W,D)=>{
   const bottom=base+h*lo,top=base+h*hi;
   box(x0,bottom,z0,W,top-bottom,D,facade,1.25);
   if(lite)return;
   box(x0,top-1.6,z0,W+1,1.8,D+1,cap);
   if(form===1||form===4){
    for(const side of [-1,1])for(let j=-2;j<=2;j++)
     box(x0+W*j*.233,bottom,z0+side*D/2,form===1?2.7:1.4,top-bottom,1.8,cap)
   }
  };
  if(form===0){
   floors(0,0,0,.62,w,d);floors(0,0,.62,.86,w*.86,d*.86);
   rw=w*.68;rd=d*.68;floors(0,0,.86,1,rw,rd)
  }else if(form===1){
   floors(0,0,0,.17,w,d);rd=d*.63;floors(0,0,.17,1,w,rd);
   if(!lite)for(const s of [-1,1])box(s*(w*.5-1),base+.17*h,0,3,h*.83,rd+2,'#607987',1.25)
  }else if(form===2){
   rw=w*.48;rx=w*.26;
   floors(-rx,0,0,.74,rw,d*.77);floors(rx,0,0,1,rw,d);
   box(0,base,0,w*.25,h*.7,d*.68,steel)
  }else if(form===3){
   // Faceted corners keep the curved profile legible on the horizon.
   roof=y-h*.09;
   const n=12;
   const corner=(i,Y,r)=>[x+w*r*Math.cos(i*2*Math.PI/n),Y,z+d*r*Math.sin(i*2*Math.PI/n)];
   for(let i=0;i<n;i++){
    const a=corner(i,base,.5),b=corner(i+1,base,.5),c=corner(i+1,roof,.5),e=corner(i,roof,.5);
    m.quad(a,e,c,b,facade,1.25);m.tri(e,[x,roof,z],c,cap);
    if(!lite)m.quad(corner(i,roof-4,.505),corner(i+1,roof-4,.505),corner(i+1,roof-3,.505),corner(i,roof-3,.505),accent,12)
   }
   box(0,roof,0,w*.38,h*.048,d*.38,steel,1);
   box(0,roof,0,1.5,y-roof,1.5,white);
   if(!lite)box(0,y-2,0,2,2,2,'#ff623f',12)
  }else{
   floors(0,0,0,.56,w,d);
   floors(-w*.1,0,.56,.82,w*.8,d);
   rw=w*.58;rx=-w*.21;floors(rx,0,.82,1,rw,d)
  }
  if(lite)return;
  box(0,base,0,w+2,Math.min(h*.44,42),d+2,steel,1);
  if(form!==3){
   box(rx,roof-3,0,rw+1.4,1,rd+1.4,accent,12);
   box(rx,roof+.22,0,rw*.65,.26,rd*.55,steel);
   for(let i=-1;i<=1;i++)box(rx+rw*i*.19,roof+.48,rd*.1,rw*.15,1.2,rd*.18,'#94a4aa');
   if(form===0)for(const s of [-1,1])box(s*(w/2-1),base,0,3,h*.62,d+.6,'#537489',1.25)
  }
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
  box(0,base,0,w,y-base,d,kind==='warehouse'?'#a9b4ba':'#545c68',4);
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
  if(!blocks.has(key))blocks.set(key,{x,z,y:130,radius:665,full:new Mesh(),far:new Mesh()});
  const cell=blocks.get(key);structure(cell.full,b,false);structure(cell.far,b,true)
 }
 for(const b of blocks.values()){b.full=renderer.upload(b.full);b.far=renderer.upload(b.far)}
 return eye=>{
  for(const t of ranges)if(renderer.visible(t)&&Math.hypot(t.x-eye[0],t.z-eye[2])-t.radius<(renderer.low?6200:14800))renderer.draw(t.mesh);
  for(const b of blocks.values()){
   if(!renderer.visible(b))continue;
   const d=Math.hypot(b.x-eye[0],b.z-eye[2]);
   if(d<(renderer.low?6200:10400))renderer.draw(d<(renderer.low?1050:2300)?b.full:b.far)
  }
 }
}
