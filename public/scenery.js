import {Mesh} from './render.js';

// Distinct silhouettes share a single instance buffer per visible species.
function prototype(kind,simple){
 const m=new Mesh();
 function crown(x,y,z,r,h,col,sides=7){
  const ring=(i,top)=>{let theta=i*Math.PI*2/sides,radius=r*(1+.12*Math.sin(17*i+z))*(top?.72:1);
   return [x+Math.cos(theta)*radius,y+h*((top?.63:.18)+.09*Math.sin(i*7)),z+Math.sin(theta)*radius]};
  for(let i=0;i<sides;i++){
   const j=(i+1)%sides,a=ring(i,false),b=ring(j,false);
   if(simple||kind===2)m.tri(a,[x,y+h,z],b,col,5);
   else{
    const c=ring(i,true),d=ring(j,true);
    m.quad(a,c,d,b,col,5);m.tri(c,[x,y+h,z],d,col,5);
   }
   m.tri(b,[x,y-h*.18,z],a,col,5)
  }
 }
 if(kind<3){
  const palm=kind===1;
  m.box(0,-1,0,.56,palm?15:8,.56,'#6b5340');
  if(kind===0){
   crown(0,4,0,4.6,7,'#426332');
   if(!simple){
    crown(-2.1,5.5,1,3,5.4,'#517539');
    crown(1,6,-1.6,3.5,6,'#658440');
    crown(.9,3.9,2,2.7,5,'#395d34')
   }
  }else if(palm){
   for(let i=0;i<(simple?8:15);i++){
    let a=i*2.4,l=3.8+Math.sin(i*7),rise=1.5+Math.sin(i*3);
    const f=(s,w,h)=>[Math.sin(a)*s*l+Math.cos(a)*w,14+h,Math.cos(a)*s*l-Math.sin(a)*w];
    const c=i%2?'#677d37':'#405d2b';
    m.tri(f(0,0,0),f(.52,.69,rise),f(.52,-.69,rise),c,5);
    m.tri(f(.52,-.69,rise),f(.52,.69,rise),f(1,0,rise-2.7),c,5)
   }
  }else{
   crown(0,2,0,3.9,12,'#234936');
   if(!simple){crown(0,6,0,3.1,9.5,'#31573c');crown(0,9,0,2.1,8,'#416441')}
  }
  // Contact shadow beneath the trunk on gently sloped lots.
  for(let i=0;i<9;i++){
   const pt=j=>[1.7+3.5*Math.cos(j*6.283185/9),.13,-.7+2.4*Math.sin(j*6.283185/9)];
   m.tri([1.7,.13,-.7],pt(i+1),pt(i),'#35452e')
  }
 }else if(kind===3){
  m.box(0,-.25,0,5,2.1,3.6,'#8a9196',1);
  m.box(0,1.85,0,5.3,.17,3.9,'#ced1c7');
  for(const x of [-1.2,1.2])m.box(x,2.03,0,1.65,.14,1.65,'#38464a')
 }else{
  m.box(0,-1,0,12,6,9,'#ebddbf',1);
  for(const s of [-1,1]){
   m.quad([-6.6,5,5*s],[6.6,5,5*s],[6.6,7.6,0],[-6.6,7.6,0],'#a35e42');
   m.tri([6*s,5,-4.5],[6*s,5,4.5],[6*s,7.6,0],'#d8c6aa')
  }
  m.box(3,6,1,1.1,2,1.1,'#aa8c73')
 }
 return m
}
export function scenery(renderer,buffer){
 const gl=renderer.gl,ext=gl.getExtension('ANGLE_instanced_arrays');
 if(!ext)return ()=>{};
 const sites=new Float32Array(buffer),cells=new Map();
 for(let j=0;j<sites.length;j+=4){
  const x=Math.floor(sites[j]/320)*320+160,z=Math.floor(sites[j+2]/320)*320+160;
  const key=x*30000+z;
  if(!cells.has(key))cells.set(key,{x,z,y:sites[j+1],radius:430,items:[]});
  cells.get(key).items.push(j)
 }
 const batches=Array.from({length:10},(_,i)=>({
  mesh:renderer.upload(prototype(i%5,i>=5)),data:new Float32Array(4*(renderer.low?700:2400)),
  buffer:gl.createBuffer(),count:0
 }));
 const loc=gl.getAttribLocation(renderer.pr,'aSite');
 const visible=[];
 return eye=>{
  for(const b of batches)b.count=0;
  visible.length=0;
  const limit=(renderer.low?840:1660)*Math.max(.76,renderer.resScale);
  for(const cell of cells.values()){
   const distance=Math.hypot(cell.x-eye[0],cell.z-eye[2]);
   if(distance<limit+230&&renderer.visible(cell)){cell.distance=distance;visible.push(cell)}
  }
  visible.sort((a,b)=>a.distance-b.distance);
  for(const cell of visible)for(const j of cell.items){
   const x=sites[j],y=sites[j+1],z=sites[j+2],kind=Math.floor(sites[j+3]);
   const d=Math.hypot(x-eye[0],y-eye[1],z-eye[2]);
   if(d>limit||kind===3&&d>limit*.7)continue;
   const b=batches[kind+(d>(renderer.low?215:465)?5:0)];
   if(b.count>=b.data.length)continue;
   b.data[b.count++]=x;b.data[b.count++]=y;b.data[b.count++]=z;
   b.data[b.count++]=(.64+.6*(sites[j+3]-kind))*Math.min(1,(limit-d)/160)
  }
  gl.enableVertexAttribArray(loc);ext.vertexAttribDivisorANGLE(loc,1);
  for(const b of batches)if(b.count){
   gl.bindBuffer(gl.ARRAY_BUFFER,b.buffer);
   gl.bufferData(gl.ARRAY_BUFFER,b.data.subarray(0,b.count),gl.DYNAMIC_DRAW);
   gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
   renderer.draw(b.mesh,undefined,{ext,count:b.count/4})
  }
  ext.vertexAttribDivisorANGLE(loc,0);gl.disableVertexAttribArray(loc);gl.vertexAttrib4f(loc,0,0,0,0)
 }
}
