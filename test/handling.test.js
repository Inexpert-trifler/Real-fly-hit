import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {aircraft,course,bearing,crosses,respawn,laps} from '../public/shared.js';
import {terrainHeight} from '../public/combat.js';
import {advanceFlight,resetMotion} from '../public/flight.js';

const flat=()=>0;
const neutral={pitch:0,turn:0,throttle:0,brake:0,rudder:0};
function airborne(state={}){
 const f={...respawn(null),v:135,y:800,air:true,...state};
 resetMotion(f);return f
}
function fly(f,seconds,input={},jet=aircraft[0]){
 return advanceFlight(f,jet,{...neutral,...input},seconds,flat)
}
test('jets rotate and take off under power while a flat stick keeps them on the runway',()=>{
 const rollDistances=[];
 for(const jet of aircraft){
  const f=respawn(null);resetMotion(f);f.throttle=1;f.rolling=true;
  fly(f,3,{pitch:1},jet);
  assert.ok(f.v<jet.stall&&!f.air&&f.y===2);
  for(let i=0;i<400&&!f.air;i++)fly(f,1/60,{pitch:1},jet);
  assert.ok(f.v>jet.stall&&f.air&&f.p>0&&f.z>0);
  rollDistances.push(572-f.z);
  const level=respawn(null);resetMotion(level);level.throttle=1;level.rolling=true;
  fly(level,9,{},jet);assert.equal(level.air,false);
  assert.equal(level.y,2)
 }
 assert.ok(Math.max(...rollDistances)-Math.min(...rollDistances)>50)
});
test('bank precedes a coordinated turn, builds load and bleeds energy',()=>{
 const right=airborne(),left=airborne(),level=airborne();
 fly(right,.12,{turn:1});assert.ok(right.r>.15&&right.track<.01);
 fly(right,2.88,{turn:1});fly(left,.12,{turn:-1});fly(left,2.88,{turn:-1});fly(level,3);
 assert.ok(right.track>.7&&right.load>4&&right.v<level.v);
 assert.ok(Math.abs(right.track+left.track)<1e-8);
 assert.ok(right.x>0&&left.x<0);
 const track=right.track;
 fly(right,1.5);
 assert.ok(right.track>track&&Math.abs(right.r)<.01);
 const yaw=airborne();fly(yaw,1,{rudder:1});
 assert.ok(yaw.h>yaw.track&&yaw.track>0&&yaw.r===0)
});
test('climb exchanges speed for height, descent returns it and recovery has inertia',()=>{
 const up=airborne({p:.32}),down=airborne({p:-.32});
 fly(up,3);fly(down,3);
 assert.ok(up.y>900&&down.y<700&&down.v>up.v+12);
 assert.ok(down.verticalSpeed<0&&up.verticalSpeed>0);
 const previous=down.y;
 fly(down,.1,{pitch:1});assert.ok(down.p>down.gamma&&down.y<previous);
 fly(down,1.5,{pitch:1});assert.ok(down.verticalSpeed>0)
});
test('engine lags throttle, lever persists and air brake adds drag',()=>{
 const jet=airborne();fly(jet,.5,{throttle:1});
 assert.ok(jet.engine<jet.throttle&&jet.engine>.63);
 const lever=jet.throttle,normal={...jet};
 fly(jet,2,{brake:1});fly(normal,2);
 assert.equal(jet.throttle,lever);assert.ok(jet.engine>lever-.02&&jet.v<normal.v-15)
});
test('slow climb stalls, sinks and recovers under pilot control',()=>{
 const f=airborne({v:65,y:1300});
 f.engine=f.throttle=0;
 fly(f,6,{pitch:1});
 assert.ok(f.stalled&&f.verticalSpeed<0&&f.load<.6);
 fly(f,.5,{pitch:-1,throttle:1});
 fly(f,3,{throttle:1});assert.ok(!f.stalled&&f.v>60);
 fly(f,4,{pitch:1});assert.ok(f.verticalSpeed>0)
});
test('smooth touchdown leads to a rolling stop, hard contact crashes',()=>{
 const landing=airborne({v:70,p:-.05,y:3,z:200});
 assert.equal(fly(landing,.4),'Touchdown');
 assert.ok(landing.rollout&&!landing.air&&landing.v>60);
 const z=landing.z;
 assert.equal(fly(landing,15),'Stopped');
 assert.ok(landing.z<z-200&&landing.v===0&&!landing.rolling);
 for(const [v,p] of [[70,-.21],[120,-.04]]){
  const hard=airborne({v,p,y:2.1,z:200});
  assert.equal(fly(hard,.1),'Crash')
 }
});
test('flight stays consistent across 20, 60 and 144 Hz and checks obstacles between frames',()=>{
 const run=hz=>{
  const f=airborne();
  for(let i=0;i<4*hz;i++)fly(f,1/hz,{turn:i<2*hz?.85:0,pitch:i<hz?.45:0});
  return f
 };
 const reference=run(60);
 for(const hz of [20,144]){
  const f=run(hz);
  assert.ok(Math.hypot(f.x-reference.x,f.y-reference.y,f.z-reference.z)<2);
  assert.ok(Math.abs(f.track-reference.track)<.006)
 }
 const f=airborne({v:240,y:60,z:-1000});
 assert.equal(advanceFlight(f,aircraft[0],neutral,.12,(_,z)=>z<-1010&&z>-1016?70:0),'Crash')
});

test('all aircraft can fly three continuous laps including a steep climb into a descending turn',()=>{
 const grid=readFileSync(new URL('../public/island/height.bin',import.meta.url));
 const ground=(x,z)=>terrainHeight(grid,x,z);
 const limit=value=>Math.max(-1,Math.min(value,1));
 const path=course(3951);
 for(const jet of aircraft){
  const f=respawn(null);resetMotion(f);f.throttle=1;f.rolling=true;
  let passed=0;
  // Test pilot steers with the same analog stick and throttle as a player.
  // Set up for the preview gate just before crossing the current one.
  for(let i=0;i<30*550&&passed<path.length*laps;i++){
   const gate=passed%path.length,g=path[gate],next=path[(gate+1)%path.length];
   const from={x:f.x,y:f.y,z:f.z},err=bearing(f,g)-f.track;
   const turn=limit(Math.atan2(Math.sin(err),Math.cos(err))*3.6);
   const dist=Math.hypot(f.x-g.x,f.z-g.z);
   const aim=Math.atan2(g.y-f.y,dist);
   const preview=Math.atan2(next.y-g.y,Math.hypot(next.x-g.x,next.z-g.z));
   const lead=Math.max(0,limit((220-dist)/130));
   const pitch=f.air?limit(((1-lead)*aim+lead*preview-f.gamma)*6):1;
   const throttle=limit((116-f.v)*.12);
   const event=advanceFlight(f,jet,{...neutral,pitch,turn,throttle},1/30,ground);
   assert.notEqual(event,'Crash',jet.name+' gate '+(gate+1));
   if(crosses(from,f,path,gate))passed++
  }
  assert.equal(passed,path.length*laps,jet.name)
 }
});
