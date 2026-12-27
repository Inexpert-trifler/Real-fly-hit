import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {aircraft,crosses,respawn,distance} from '../public/shared.js';
import {resetMotion,advanceFlight} from '../public/flight.js';
import {stuntCourse,structures,enterLoop,flyLoop,director,interact,coords,solid} from '../public/circuit.js';
import {terrainHeight} from '../public/combat.js';
const grid=readFileSync(new URL('../public/island/height.bin',import.meta.url));
const ground=(x,z)=>terrainHeight(grid,x,z);
export function simulate(a,seed,dt=1/30,laps=1){
 const path=stuntCourse(seed),parts=structures(path);
 const f={...respawn(path,0,0),path,gate:0};
 resetMotion(f);f.rolling=true;f.throttle=1;
 let time=0;
 for(let n=0;n<path.length*laps;n++){
  const gate=path[f.gate];
  let passed=false;
  for(let j=0;j<40/dt;j++){
   const from={x:f.x,y:f.y,z:f.z};
   const input={turn:0,pitch:f.air?0:1,brake:0,throttle:0};
   if(f.air&&!f.loop)director(f,a,input);
   time+=dt;
   const event=f.loop?flyLoop(f,input,dt):advanceFlight(f,a,input,dt,ground);
   const hit=interact(parts,from,f,time,dt);
   const why=()=>[a.name,seed,n,coords(f,gate).map(Math.round),Math.round(f.v)].join(' / ');
   assert.ok(!hit&&! (event===true||event==='Crash'),hit+' '+event+' '+why());
   if(crosses(from,f,path,f.gate)){
    if(gate.arc===0)enterLoop(f,gate);
    if(gate.arc===2*Math.PI){f.loop=null;f.p=f.gamma=f.h=f.track=f.r=f.rollRate=f.verticalSpeed=0;f.alpha=null}
    passed=true;f.gate=(f.gate+1)%path.length;break
   }
   if(coords(f,gate)[2]>30)throw Error('Miss '+why())
  }
  assert.ok(passed,'Timed out at '+n)
 }
 return time
}
test('stunt route connects runway, vertical loop, helix and finish under flight physics',()=>{
 for(const a of aircraft)simulate(a,422)
});
test('stunt collisions include moving elements and open centre lines',()=>{
 assert.ok(solid('fan',90,0,0,0,0));
 assert.ok(!solid('fan',90,0,0,0,.8));
 assert.ok(solid('tube',0,-115,0,680,0));
 assert.ok(!solid('pipe',0,115,0,680,0));
 assert.ok(solid('lift',20,-88,0,0,0));
 assert.ok(solid('shutter',95,0,0,0,0));
 assert.ok(!solid('shutter',95,0,0,0,1.1));
 assert.equal(stuntCourse(10).length,41);
 assert.ok(stuntCourse(4).reduce((s,g,i,p)=>s+distance(g,p[(i+1)%p.length]),0)>39000)
});

import {updateRoom} from '../lib/rooms.js';
import {at} from '../public/circuit.js';
test('five pilots share one stunt course, ordered vertical gates and all three laps',()=>{
 let time=1e6;
 const room=updateRoom(null,'create',{code:'ABCDEF',stunt:true,plane:7},time).room;
 for(let i=0;i<4;i++)updateRoom(room,'join',{plane:i},time);
 const lobby=updateRoom(room,'start',{id:room.players[0].token},time);
 assert.equal(lobby.body.stunt,true);assert.equal(room.players[0].plane,7);
 assert.deepEqual(stuntCourse(lobby.body.seed),room.path);
 time=room.start;
 for(let n=0;n<room.path.length*3;n++){
  const i=n%room.path.length,g=room.path[i];
  const point=k=>{const [x,y,z]=at(g,0,0,k);return {x,y,z}};
  assert.equal(crosses(point(4),point(-4),room.path,i),false);
  for(const p of room.players){
   const pass={from:point(-4),to:point(4),number:n};
   const res=updateRoom(room,'sync',{id:p.token,pos:point(4),passes:[pass,pass]},time+=200);
   assert.equal(res.status,200);
   assert.equal(p.lap*room.path.length+p.gate,n+1);
   const spawn=respawn(room.path,p.gate,p.lap);
   assert.equal(distance(spawn,g),0);
  }
 }
 assert.equal(room.players.length,5);
 assert.ok(room.players.every(p=>p.finished>0))
});
test('swept wing clearance catches a fast crossing between frames',()=>{
 const p={kind:'fan',x:0,y:0,z:0,yaw:0,pitch:0,length:0};
 const f={x:76,y:0,z:-20};
 assert.equal(interact([p],{...f,z:20},f,.06,.12),'fan');
 const clear={x:0,y:0,z:-20};
 assert.equal(interact([p],{...clear,z:20},clear,.06,.12),null)
});

test('heavy jets can line up with the offshore tunnel on sharp approaches',()=>{
 for(const seed of [5592343686,13980859215])for(const index of [1,3])simulate(aircraft[index],seed)
});
