import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {course} from '../public/shared.js';
const gates=course(123456);
const read=name=>readFileSync(new URL('../public/island/'+name,import.meta.url));
test('island batches preserve all source triangles and valid indices',()=>{
 const bytes=read('terrain.bin'),size=bytes.readUInt32LE(0);
 let offset=4+size,count=0;
 for(const [v,i] of JSON.parse(bytes.toString('utf8',4,offset))){
  offset+=v*18;
  assert.equal(i%3,0);
  for(let k=0;k<i;k++)assert.ok(bytes.readUInt16LE(offset+k*2)<v);
  offset+=i*2;count+=i/3
 }
 assert.equal(offset,bytes.length);assert.equal(count,186286)
});
test('runway is level and gate centers clear the island',()=>{
 const grid=read('height.bin');
 assert.equal(grid.length,1920000);assert.equal(read('shadow.bin').length,grid.length);
 const height=(x,z)=>(grid[(1400+Math.round(z/10))*1200+650+Math.round(x/10)]/7.8)**2-19;
 for(let z=-670;z<=670;z+=10)assert.ok(height(0,z)<0);
 for(const g of gates)assert.ok(g.y-height(g.x,g.z)>60);
 for(let i=0;i<8;i++){
  const a=gates[i],b=gates[(i+1)%8];
  for(let j=0;j<=500;j++){
   const t=j/500;
   const lerp=k=>a[k]*(1-t)+b[k]*t;
   assert.ok(lerp('y')-height(lerp('x'),lerp('z'))>10,'leg '+i+' at '+t)
  }
 }
});
test('roof flags stay separate from road surfaces and scenery includes every category',()=>{
 const bytes=read('terrain.bin'),size=bytes.readUInt32LE(0);
 let start=4+size,roofs=0;
 for(const [nv,ni] of JSON.parse(bytes.toString('utf8',4,start))){
  const roof=bytes.readInt16LE(start+12)<0;
  for(let i=0;i<nv;i++)assert.equal(bytes.readInt16LE(start+i*18+12)<0,roof);
  if(roof)roofs+=ni/3;
  start+=nv*18+ni*2
 }
 assert.ok(roofs>10000);
 const sites=read('sites.bin'),types=new Set();
 for(let i=0;i<sites.length;i+=16){
  const x=sites.readFloatLE(i),y=sites.readFloatLE(i+4),z=sites.readFloatLE(i+8);
  assert.ok(Number.isFinite(x+y+z)&&y>=-12);
  assert.ok(Math.abs(x-70)>=305||Math.abs(z)>=780);
  types.add(Math.floor(sites.readFloatLE(i+12)))
 }
 assert.deepEqual([...types].sort(),[0,1,2,3,4])
});
