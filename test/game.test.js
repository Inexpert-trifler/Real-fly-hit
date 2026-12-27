import test from 'node:test';
import assert from 'node:assert/strict';
import {aircraft,course,distance} from '../public/shared.js';
const gates=course(123456);
import {plane,ring,transform} from '../public/render.js';
test('fleet and ordered closed course',()=>{
 assert.equal(aircraft.length,8);assert.equal(gates.length,8);
 assert.equal(new Set(aircraft.map(a=>a.name)).size,8);
 assert.ok(Math.hypot(gates.at(-1).x,gates.at(-1).z)<.001);
 for(let i=0;i<gates.length;i++)assert.ok(distance(gates[i],gates[(i+1)%gates.length])>500);
});
test('aircraft and gate geometry contain finite vertex data',()=>{
 for(let mesh of [...aircraft.map((_,i)=>plane(i%6)),ring()]){
  assert.ok(mesh.v.length>0);assert.equal(mesh.v.length%36,0);
  assert.ok(mesh.v.every(Number.isFinite));
 }
});
test('flight transform preserves origin and heading',()=>{
 let m=transform(1,2,3,Math.PI/2,0,0);
 assert.deepEqual(m.slice(12),[1,2,3,1]);assert.ok(Math.abs(m[8]+1)<1e-8);
});
