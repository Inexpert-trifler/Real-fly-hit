import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as motion from '../public/flight.js';
import * as battle from '../public/battle.js';
import {views} from '../public/camera.js';
import * as shared from '../public/shared.js';

function setup(){
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const controls={};
 const ctx=vm.createContext({...shared,...battle,...motion,views,crypto,performance,document:{body:{classList:{add(){}}},querySelectorAll:()=>[]},window:{addEventListener(){}},
  $:id=>controls[id]??={addEventListener(){},setAttribute(){}},show(){},closeModal(){},openModal(kind){controls.modal=kind},trimAircraft(){},
  island:{ground:()=>0},room:null,flight:null,selected:0,keys:new Set(),mouse:[0,0],drag:null});
 vm.runInContext(source.slice(source.indexOf('function resetPlane'),source.indexOf('function frame(t)')),ctx);
 return {ctx,controls}
}
test('solo flight loop recovers from impact, preserves laps and offers another route',()=>{
 const {ctx,controls}=setup();
 ctx.startFlight(true);
 const f=ctx.flight;f.start=-1000;
 for(let i=0;i<24;i++){
  const gate=f.path[i%8],prev=f.path[(i+7)%8],h=shared.bearing(prev,gate);
  Object.assign(f,{x:gate.x-Math.sin(h),z:gate.z+Math.cos(h),y:gate.y,h,p:0,v:150,air:true});
  ctx.update(.02);
  assert.equal(f.lap*8+f.gate,i+1);
  if(i<23){
   f.y=-5;f.z=-900;ctx.update(.01);
   assert.equal(f.air,true);assert.equal(shared.distance(f,gate),0);
   assert.equal(f.lap*8+f.gate,i+1)
  }
 }
 assert.equal(controls.modal,'result');
 controls.again.onclick();
 assert.notDeepEqual(ctx.flight.path,f.path);
 assert.equal(ctx.flight.gate,0);assert.equal(ctx.flight.air,false)
});

test('view and radar controls work on the runway and guns activate after takeoff',()=>{
 const {ctx,controls}=setup();
 ctx.startFlight(false);
 const f=ctx.flight;
 ctx.press('KeyC');controls.camera.onclick();
 assert.equal(f.view,2);assert.equal(controls.viewName.textContent,'Cockpit');
 ctx.press('KeyM');assert.equal(f.wide,true);controls.chart.onclick();assert.equal(f.wide,false);
 ctx.press('KeyF');ctx.update(.01);assert.equal(f.effects.length,0);
 ctx.press('Space');ctx.press('KeyW');
 for(let i=0;i<90;i++)ctx.update(.02);
 assert.ok(!f.air&&f.v>0);
 for(let i=0;i<400&&!f.air;i++)ctx.update(.02);
 assert.ok(f.v>shared.aircraft[0].stall);
 assert.ok(f.air);assert.ok(f.firing);assert.ok(f.effects.some(s=>s.kind==='fire'));
 ctx.press('KeyT');ctx.update(.01);assert.ok(f.drone);
 ctx.press('KeyR');assert.equal(f.air,false);assert.equal(f.drone,null);assert.equal(f.firing,false)
});
test('a downed pilot cannot skip the timer and can still receive the multiplayer result',()=>{
 const {ctx,controls}=setup();
 ctx.room={playerId:'one'};ctx.latest={start:0,now:0,seed:987,players:[{id:'one',finished:0}]};
 ctx.startFlight(true);
 const f=ctx.flight;
 f.start=-1;f.gate=5;f.lap=1;f.downUntil=performance.now()+3000;
 f.x=716;ctx.press('KeyR');ctx.update(.01);assert.equal(f.x,716);
 f.downUntil=-1;ctx.update(.01);
 assert.equal(shared.distance(f,f.path[4]),0);assert.equal(f.hp,100);assert.ok(f.air);
 f.awaiting=true;ctx.finish(42000);assert.equal(controls.modal,'result');assert.equal(f.awaiting,false)
});
