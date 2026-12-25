import test from 'node:test';
import assert from 'node:assert/strict';
import {updateRoom} from '../lib/rooms.js';
import {aircraft,respawn,bearing} from '../public/shared.js';
import {targetInSight,burstInterval,damage,downTime,protection} from '../public/combat.js';
import {newBattle,battleStep,syncBattle} from '../public/battle.js';
import {camera,views} from '../public/camera.js';
import {radarPoint} from '../public/radar.js';

const flat=()=>0;
const pose={x:0,y:350,z:0,h:0,p:0,r:0,v:150,air:true};
test('cannon selects nearest visible target inside range and follows pitch',()=>{
 const far={...pose,z:-820},near={...pose,z:-120};
 for(const other of [{...pose,z:2},{...pose,z:-910},{...near,x:40},{...near,y:370}])
  assert.equal(targetInSight(pose,[other],flat),null);
 assert.equal(targetInSight(pose,[far,near],flat),near);
 assert.equal(targetInSight(pose,[far],(x,z)=>z< -100?380:0),null);
 const high={...near,y:470};
 assert.equal(targetInSight({...pose,p:Math.PI/4},[high],flat),high)
});
test('all seven jets can destroy a practice drone and get a new one',()=>{
 aircraft.forEach((_,plane)=>{
  const f={...pose,...newBattle(),plane,practice:true,firing:true};
  for(let t=0;t<800;t+=20)battleStep(f,t,.02,flat,()=>{});
  assert.equal(f.kills,1);assert.equal(f.drone,null);
  assert.ok(f.effects.some(s=>s.kind==='blast'));
  f.firing=false;battleStep(f,4000,.02,flat,()=>{});
  assert.equal(f.drone.hp,100);
  f.air=false;battleStep(f,4010,.02,flat,()=>{});
  assert.equal(f.drone,null)
 })
});
test('radar rotates with heading and clamps distant markers',()=>{
 const p={...pose,h:Math.PI/2};
 const [x,y]=radarPoint(p,{x:3000,z:0},1250);
 assert.ok(Math.abs(x)<1e-6);assert.equal(y,-81);
 assert.deepEqual(radarPoint(p,p,1250),[0,0]);
 assert.equal(radarPoint(pose,{x:500,z:0},1000)[0],40.5)
});
test('four camera views, right bank, forward sight alignment and obstructed boom',()=>{
 assert.equal(views.length,4);
 const cams=views.map((v,view)=>camera({...pose,r:.5,view},flat,1.6));
 assert.ok(cams[0].external&&cams[1].eye[2]>cams[0].eye[2]);
 assert.ok(cams[0].model[1]<0);
 for(const {external,eye,up,target} of cams.slice(2)){
  assert.ok(!external&&eye[2]<0&&up[0]>0);
  assert.ok(target[2]<eye[2]&&target[0]===eye[0]&&target[1]===eye[1])
 }
 const blocked=camera({...pose,view:1},(x,z)=>z>22?500:0,1.6);
 assert.ok(blocked.eye[2]<=22)
});
function race(){
 const room=updateRoom(null,'create',{code:'ABCD12',plane:0},10).room;
 updateRoom(room,'join',{name:'Guest',plane:6},20);
 const [a,b]=room.players;
 updateRoom(room,'start',{id:a.token},30);
 function sync(player,at,position,extras={}){
  return updateRoom(room,'sync',{id:player.token,pos:position,air:true,h:0,p:0,...extras},room.start+at).body
 }
 return {room,a,b,sync}
}
function pass(path,n){
 const gate=n%8,g=path[gate],h=bearing(path[(gate+7)%8],g);
 return {number:n,from:{...g,x:g.x-Math.sin(h)*5,z:g.z+Math.cos(h)*5},to:g}
}
test('room scores hits, rejects stale movement, restores last gate and allows the finish',()=>{
 const {room,a,b,sync}=race();
 const target={...pose,z:-200},events=Array.from({length:24},(_,n)=>pass(room.path,n));
 sync(b,0,target,{passes:events.slice(0,10)});
 sync(a,0,pose,{fire:true});
 assert.equal(b.hp,100-damage);
 sync(a,1,pose,{fire:true});assert.equal(b.hp,75);
 const knock=burstInterval*3;
 for(let t=burstInterval;t<=knock;t+=burstInterval)sync(a,t,pose,{fire:true});
 assert.equal(a.kills,1);assert.equal(b.gate,2);assert.equal(b.lap,1);
 assert.equal(b.life,1);assert.equal(b.hp,0);assert.equal(b.pos,null);
 assert.equal(b.blast.by,a.id);
 const state=sync(b,knock+10,target,{life:1,fire:true,passes:events.slice(10)});
 assert.equal(b.pos,null);assert.equal(b.gate,2);assert.equal(b.shot,undefined);
 const f={...newBattle(),...target,passes:[events[10]],awaiting:true};
 const me=state.players[1];
 syncBattle(f,state,me,500,()=>{});
 assert.equal(f.downUntil,500+downTime-10);assert.equal(f.gate,2);assert.equal(f.lap,1);
 assert.equal(f.awaiting,false);assert.deepEqual(f.passes,[]);
 syncBattle(f,state,me,501,()=>{});
 assert.deepEqual(f.effects.map(e=>e.kind),["blast","fire"]);
 const back=knock+downTime;
 sync(b,back,target,{life:0,passes:[events[10]]});
 assert.equal(b.pos,null);assert.equal(b.gate,2);
 sync(b,back,undefined,{life:1});
 assert.equal(b.hp,100);assert.deepEqual(b.pos,respawn(room.path,2,1));
 assert.equal(b.safeUntil,room.start+back+protection);
 sync(b,back+50,target,{life:1});
 sync(a,back+51,pose,{fire:true});assert.equal(b.hp,100);
 sync(b,back+52,target,{life:1,fire:true});assert.equal(b.safeUntil,0);
 sync(a,back+300,pose,{fire:true});assert.equal(b.hp,75);
 sync(b,back+301,target,{life:1,passes:events.slice(10)});
 assert.equal(b.lap,3);assert.ok(b.finished);
 sync(a,back+600,pose,{fire:true});assert.equal(b.hp,75);
});
test('grounded players cannot shoot or take damage, and the tower blocks fire',()=>{
 const {a,b,sync}=race();
 sync(b,0,{...pose,z:-100},{air:false});
 sync(a,1,pose,{fire:true});assert.equal(b.hp,100);
 sync(b,250,{...pose,z:-100});
 sync(a,251,pose,{air:false,fire:true});assert.equal(b.hp,100);
 sync(b,500,{x:141,y:42,z:-520});
 sync(a,501,{x:141,y:42,z:-380},{fire:true});
 assert.equal(b.hp,100);assert.equal(a.shot.hit,undefined)
});
