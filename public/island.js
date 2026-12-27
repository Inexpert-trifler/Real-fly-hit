import {terrainHeight} from './combat.js';
import {scenery} from './scenery.js';
import {regionDraw} from './region-draw.js';
import {coast} from './coast.js';
import {trees,tiles,step} from './region.js';
import {Mesh} from './render.js';
export function airport(){
 const m=new Mesh();
 function rect(x,z,w,d,color,y=0,mat=0){
  const a=w/2,b=d/2;
  m.quad([x-a,y,z+b],[x+a,y,z+b],[x+a,y,z-b],[x-a,y,z-b],color,mat)
 }
 rect(0,-5000,64000,64000,'#136e88',-19,3);
 rect(69,0,400,1390,'#85865a',-.85,4);
 rect(0,0,78,1360,'#40434a',0,4);
 rect(98,0,34,1320,'#727578',-.3,4);
 rect(180,0,134,980,'#959793',-.4,4);
 for(const s of [-1,1]){
  rect(35*s,0,.55,1340,'#faf5df',.07);
  rect(5*s,0,1.8,1230,'#33363c',.04);
  for(let z=-660;z<=660;z+=24)m.box(38*s,0,z,.55,.42,.55,'#fff1bf',12);
  if(s===1)for(let z=-630;z<640;z+=42)if(z<465||z>520)rect(0,z,1,22,'#fffef5',.1);
  for(let j=0;j<6;j++)for(const side of [-1,1])rect(side*(4+j*5),s*634,3,32,'#fffbec',.12);
  for(let j=0;j<3;j++)for(const side of [-1,1])rect(side*15,s*(535-j*90),j?3:7,28,'#fffde8',.1);
  if(s===1)for(let z of [-586,-240,240,586]){
   rect(60,z,49,28,'#686965',-.25);
   rect(69,z,58,.55,'#ffce50',.03);
  }
 }
 for(let i=0;i<2;i++){
  const x=i?5:-5;
  for(const z of [477,492,507])rect(x,z,7,2.1,'#f9f5dc',.16);
  rect(x+2.5,500,2,15,'#f9f5dc',.16);
  rect(x+2.5,485,2,15,'#f9f5dc',.16);
  if(i)rect(x-2.5,485,2,15,'#f9f5dc',.16)
 }
 for(let i=0;i<9;i++)for(const s of [-1,1]){
  const z=-635+i*150;
  m.box(40*s,-.85,z,1.2,1.3,3.5,i%2?'#d45b38':'#f5f1e4');
  m.box(40*s,.46,z,1,.33,3,'#d7faff',12)
 }
 rect(98,0,.55,1320,'#ffd058',-.05);
 for(let z=-380;z<=380;z+=152){
  m.box(217,-1,z,78,22,114,'#a9b7bc',4);
  m.box(217,21,z,82,2,118,'#e5e5db');
  m.box(177,0,z,2,16,90,'#425462',4);
  m.box(176,17,z,2,2.8,106,'#1d505b');
  m.box(176,14,z,2,1.6,90,'#263f53');
  for(let i=-4;i<=4;i++){
   m.box(175.85,0,z+i*11,.45,13.8,.42,'#c7d6dc');
   m.box(175.9,14.8,z+i*11,1,1,5,'#d8f1f2',12)
  }
  for(const s of [-1,1]){
   m.box(176,0,z+s*47,3.2,18,3,'#e0dcd2');
   m.box(177,0,z+s*53,4,6,4,'#f59935');
   m.box(184,23,z+s*45,.6,2,.6,'#ff443b',12);
   for(let j=0;j<5;j++)m.box(184+j*14,23,z+s*22,7,.3,37,'#667986')
  }
  rect(147,z,55,.6,'#ffcd64',-.1);
 }
 m.box(141,-1,-455,13,47,13,'#d1cec4');
 m.box(141,46,-455,24,9,24,'#446577',1);
 m.box(141,55,-455,27,2,27,'#f4f2dc');
 m.box(141,57,-455,.7,11,.7,'#cbd4db');
 return m
}
async function read(file){
 for(let i=0;i<3;i++)try{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
  let r;
  try{r=await fetch('/island/'+file,{cache:i?'reload':'default',signal:ctrl.signal})}
  finally{clearTimeout(timer)}
  if(!r.ok)throw Error(file+' unavailable');
  return r
 }catch(err){
  if(i===2)throw err;
  await new Promise(resolve=>setTimeout(resolve,300*(i+1)))
 }
}
async function atlas(name,renderer){
 const blob=await (await read(name+'.jpg')).blob(),image=new Image();
 image.src=URL.createObjectURL(blob);
 try{await image.decode();return renderer.texture(image,true,name==='normal')}
 finally{URL.revokeObjectURL(image.src)}
}
export async function loadIsland(renderer){
 const [data,height,texture,normal,shadow,sites]=await Promise.all([
  read('terrain.bin').then(r=>r.arrayBuffer()),read('height.bin').then(r=>r.arrayBuffer()),
  atlas('land',renderer),renderer.low?null:atlas('normal',renderer).catch(()=>null),read('shadow.bin').then(r=>r.arrayBuffer()).catch(()=>new ArrayBuffer(1920000)),read('sites.bin').then(r=>r.arrayBuffer()).catch(()=>new ArrayBuffer(0))
 ]);
 renderer.setShadows(new Uint8Array(shadow));
 const size=new DataView(data).getUint32(0,true);
 const chunks=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,size)));
 let offset=4+size,parts=[];
 for(const [count,length,x,y,z,radius] of chunks){
  const src=new Int16Array(data,offset,count*9),vertices=new Float32Array(count*12);
  for(let j=0,k=0;j<src.length;j+=9,k+=12){
   vertices[k]=src[j]/4;vertices[k+1]=src[j+1]/30;vertices[k+2]=src[j+2]/4-6500;
   for(let l=3;l<=5;l++)vertices[k+l]=src[j+l]/32767;
   vertices[k+6]=vertices[k+7]=vertices[k+8]=Math.abs(src[j+6])/32767;
   vertices[k+9]=src[j+6]<0?2.25:2;vertices[k+10]=src[j+7]/32767;vertices[k+11]=src[j+8]/32767
  }
  offset+=src.byteLength;
  const indices=new Uint16Array(data,offset,length);offset+=indices.byteLength;
  parts.push({...renderer.uploadIndexed(vertices,indices),texture,normal,x,y,z,radius})
 }
 const extra=trees.slice(),drawRegion=regionDraw(renderer);
 for(let i=0;i<58;i++){
  const z=-640+i*22;
  extra.push(-95+6*Math.sin(i*25),-.85,z,1.3+.53*Math.abs(Math.cos(i*8)));
  if(i%3)extra.push(-115+7*Math.sin(i),-.85,z+6,.4+.46*Math.abs(Math.cos(i*17)));
  if(Math.abs(z)<410&&i%2)extra.push(127,-.4,z,1.5+.32*Math.sin(i))
 }
 const seeds=new Float32Array(sites.byteLength/4+extra.length);
 seeds.set(extra);seeds.set(new Float32Array(sites),extra.length);
 const grid=new Uint8Array(height),drawDetails=scenery(renderer,seeds.buffer);
 renderer.setCoast(coast(grid,tiles,step));
 return {
  grid,
  ground:(x,z)=>terrainHeight(grid,x,z),
  draw(eye){
   for(const p of parts){
    if(Math.hypot(p.x-eye[0],p.y-eye[1],p.z-eye[2])-p.radius>(renderer.low?7300:12500))continue;
    if(renderer.visible(p))renderer.draw(p)
   }
   drawRegion(eye);drawDetails(eye)
  }
 }
}
