import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {uploadDistant} from '../public/sky.js';
import {terrainHeight} from '../public/combat.js';
import {aircraft} from '../public/shared.js';
import {stuntCourse,structures,at,joinedPoint} from '../public/circuit.js';
import {coast} from '../public/coast.js';
import {tiles,step} from '../public/region.js';
import {stuntRenderer} from '../public/stunts.js';
import {Renderer} from '../public/render.js';
const read=file=>readFileSync(new URL('../public/'+file,import.meta.url));
test('one small indexed model per jet and one draw per distant rival',()=>{
 const bytes=read('models/distant.bin');
 const models=uploadDistant(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),{
  uploadIndexed(v,idx){
   assert.ok(v.every(Number.isFinite));assert.ok(idx.every(i=>i<v.length/12));
   assert.ok(idx.length%3===0&&idx.length>3&&idx.length<24000);
   return {v,idx}
  }
 });
 assert.equal(models.length,aircraft.length);
 assert.ok(bytes.length<400000)
});
test('terrain and offshore islands produce a continuous shallow band',()=>{
 const grid=read('island/height.bin'),map=coast(grid,tiles,step);
 assert.equal(map.length,1600*1600);
 assert.equal(map[1100*1600+800],255);
 assert.equal(map[0],0);
 assert.ok(map.some(v=>v>0&&v<255));
 for(const t of tiles){
  assert.ok(terrainHeight(grid,t.x,t.z)>0);
  assert.equal(map[(1100+Math.round(t.z/20))*1600+800+Math.round(t.x/20)],255)
 }
});
test('joined bridges, spiral rails and tubes meet along common planes',()=>{
 for(let seed=0;seed<20;seed++){
  const parts=structures(stuntCourse(seed*9183739));
  const seams=parts.filter(p=>p.exit);assert.ok(seams.length>=10);
  for(const p of seams){
   const q=parts[parts.indexOf(p)+1];
   for(const side of [-84,84]){
    const first=at(p,...joinedPoint(p,side,-72,p.length/2));
    const second=at(q,...joinedPoint(q,side,-72,-q.length/2));
    assert.ok(Math.hypot(...first.map((x,i)=>x-second[i]))<1e-6)
   }
  }
 }
});
test('all stunt meshes are finite and old course buffers are discarded',()=>{
 const renderer={visible:()=>true,eye:[],draw(){},upload(m){assert.ok(m.v.length&&m.v.every(Number.isFinite));return {b:1}},gl:{deleteBuffer(){removed++}}};
 let removed=0;
 const track=stuntRenderer(renderer),path=stuntCourse(42),parts=structures(path);
 for(const [i,g] of path.entries()){
  renderer.eye=[g.x,g.y,g.z];track.draw(path,parts,i,i)
 }
 track.clear();assert.equal(removed,parts.filter(p=>p.length).length)
});
test('cached frustum planes retain edge-crossing objects',()=>{
 const r=Object.create(Renderer.prototype);
 r.vp=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];r.updatePlanes();
 assert.ok(r.visible({x:1.5,y:0,z:0,radius:.6}));
 assert.ok(!r.visible({x:1.8,y:0,z:0,radius:.6}))
});
