// Bake seeds on the exact surface of each terrain triangle. No runtime raycasts.
import {readFileSync,writeFileSync} from 'node:fs';
const file=name=>new URL('../public/island/'+name,import.meta.url);
const mesh=readFileSync(file('terrain.bin')),grid=readFileSync(file('height.bin'));
const height=(x,z)=>(grid[Math.round(x/10)+650+1200*(Math.round(z/10)+1400)]/7.8)**2-19;
let seed=83;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const size=mesh.readUInt32LE(),tiles=JSON.parse(mesh.toString('utf8',4,4+size));
let offset=size+4;
const sites=[],used=new Set(),counts=[0,0,0,0,0];
const mod=(x,m)=>Math.abs(x-Math.round(x/m)*m);
for(const [nv,ni] of tiles){
 const roof=mesh.readInt16LE(offset+12)<0;
 const point=k=>[mesh.readInt16LE(offset+18*k)/4,mesh.readInt16LE(offset+18*k+2)/30,mesh.readInt16LE(offset+18*k+4)/4-6500];
 for(let i=0;i<ni;i+=3){
  const [a,b,c]=[0,1,2].map(j=>point(mesh.readUInt16LE(offset+nv*18+(i+j)*2)));
  const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2];
  const area=Math.abs(dx*ez-dz*ex)/2;
  if(area<2)continue;
  const slope=Math.hypot((b[1]-a[1])*ez-(c[1]-a[1])*dz,(b[1]-a[1])*ex-(c[1]-a[1])*dx)/(area*2);
  if(slope>.67)continue;
  const count=Math.floor(area/580+random());
  for(let k=0;k<count;k++){
   let u=random(),v=random();if(u+v>1){u=1-u;v=1-v}
   const x=a[0]+dx*u+ex*v,z=a[2]+dz*u+ez*v,y=a[1]*(1-u-v)+b[1]*u+c[1]*v;
   if(y< -12||y>840||Math.abs(x-70)<305&&Math.abs(z)<780||Math.abs(height(x,z)-y)>4)continue;
   const key=Math.round(x/10)*3000+Math.round(z/10);
   if(used.has(key))continue;
   const city=Math.hypot(x-790,(z+2220)*1.53)<3470;
   const road=Math.min(mod(.866*x-.5*z,115),mod(.5*x+.866*z,163));
   const near=[height(x-12,z),height(x+12,z),height(x,z-12),height(x,z+12)];
   const fall=y-Math.min(...near);
   let kind;
   if(roof){
    if(slope>.045||y<2)continue;
    if(random()>.54||[u,v,1-u-v].some(t=>t<.09))continue;
    kind=3;
   }else if(city&&y<150){
    if(road<10||fall>5||slope>.29||Math.max(...near)>y+9)continue;
    if(road<17)kind=random()<.67?1:0;
    else if(slope<.07&&road>21&&fall<1.3&&y<55&&random()<.35)kind=4;
    else if(random()<.63)kind=0;
    else continue;
   }else{
    const grove=Math.sin(x*.015+Math.sin(z*.021))+Math.cos(z*.024+x*.007)+Math.sin(x*.045-z*.013);
    if(grove<.35||slope<.03||y<10||random()>.64)continue;
    kind=y>180||random()<.45?2:0;
   }
   used.add(key);counts[kind]++;
   sites.push(x,y,z,kind+(.2+.77*random()))
  }
 }
 offset+=nv*18+ni*2
}
writeFileSync(file('sites.bin'),new Uint8Array(new Float32Array(sites).buffer));
console.log(counts)
