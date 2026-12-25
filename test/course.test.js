import test from 'node:test';
import assert from 'node:assert/strict';
import {course,respawn,bearing,crosses,radius} from '../public/shared.js';
import {readFileSync} from 'node:fs';
test('random courses have clear flight lines and valid respawns',()=>{
 const heights=readFileSync(new URL('../public/island/height.bin',import.meta.url));
 const unique=new Set();
 for(let k=0;k<300;k++){
  const path=course(k*982451653);
  unique.add(JSON.stringify(path));
  assert.equal(respawn(path,0,0).air,false);
  path.forEach((g,i)=>{
   const a=path[(i+7)%8],spawn=respawn(path,i,1);
   assert.equal(spawn.air,true);assert.equal(spawn.h,bearing(a,g));assert.equal(spawn.x,a.x);assert.equal(spawn.y,a.y);assert.equal(spawn.z,a.z);
   const h=spawn.h;
   const pos=(d,y=0)=>({x:g.x+Math.sin(h)*d,y:g.y+y,z:g.z-Math.cos(h)*d});
   assert.ok(crosses(pos(-105),pos(105),path,i));
   assert.ok(!crosses(pos(10),pos(-10),path,i));
   assert.ok(!crosses(pos(-2,radius+1),pos(2,radius+1),path,i));
   for(let j=0;j<=200;j++){
    const at=key=>a[key]+(g[key]-a[key])*j/200;
    const ground=(heights[(1400+Math.round(at('z')/10))*1200+650+Math.round(at('x')/10)]/7.8)**2-19;
    assert.ok(at('y')-ground>radius);
   }
  })
 }
 assert.equal(unique.size,300)
});
