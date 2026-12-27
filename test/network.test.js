import test from 'node:test';
import assert from 'node:assert/strict';
import {meter,limit,BudgetExceeded} from '../lib/redis.js';
import {handleRoom,updateRoom} from '../lib/rooms.js';
import {encodeFrame,decodeFrame,syncDelay,formation} from '../public/formation.js';
import {newBattle,receiveMotion,rivals,syncBattle} from '../public/battle.js';

const pose={x:5,y:540,z:-1400,h:0,p:0,r:0,track:0,gamma:0,v:175,engine:.92,air:true};
function packet(overrides={}){
 return decodeFrame(encodeFrame({...newBattle(),...pose,gate:4,lap:0,...overrides},1,100))
}
test('five pilots get distinct starts and only their own offers and answers',()=>{
 const r=updateRoom(null,'create',{code:'123456',direct:true},100).room;
 for(let i=1;i<5;i++)updateRoom(r,'join',{name:'test'+i,direct:true},100);
 const [a,b,c]=[...r.players].sort((a,b)=>a.id<b.id?-1:1);
 const sync=(p,more={},t=200)=>updateRoom(r,'sync',{id:p.token,...more},t).body;
 const signal={to:b.id,round:'abcdef9876543210',sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n'};
 const sent=sync(a,{signals:[signal]});
 assert.deepEqual(sent.signals,[]);
 assert.deepEqual(sync(c).signals,[]);
 assert.ok(!JSON.stringify(sent).includes(a.token));
 assert.ok(!JSON.stringify(sync(c)).includes('webrtc-datachannel'));
 const offer=sync(b).signals[0];
 assert.equal(offer.type,'offer');
 assert.equal(offer.from,a.id);
 assert.deepEqual(sync(b,{acks:[offer.key],signals:[{...signal,to:a.id}]}).signals,[]);
 assert.equal(sync(a).signals[0].type,'answer');
 assert.deepEqual(sync(a,{},21000).signals,[]);
 const race=updateRoom(r,'start',{id:r.players[0].token},22000).body;
 assert.equal(new Set(race.players.map(p=>p.pos.x)).size,5);
 assert.ok(race.players.every(p=>!p.pos.air&&p.pos.z<670&&Math.abs(p.pos.x)<37))
});
test('lobby heartbeats skip writes and bad credentials cannot inject signaling',async()=>{
 let stored,writes=0;
 const store={get:async()=>stored,cas:async(_,old,next)=>{writes++;stored=next;return true}};
 const host=(await handleRoom(store,{action:'create',direct:true})).body;
 for(let i=0;i<10;i++)await handleRoom(store,{action:'sync',...host});
 assert.equal(writes,1);
 assert.equal((await handleRoom(store,{action:'sync',...host,id:host.playerId,signals:[{}]})).status,404);
 assert.equal(writes,1)
});
test('frame decoder rejects invalid motion, size and discontinuous state',()=>{
 assert.equal(packet().pos.v,175);
 assert.equal(packet({x:NaN}),undefined);
 assert.equal(packet({gate:41}),undefined);
 assert.equal(packet({engine:2}),undefined);
 assert.equal(decodeFrame(new ArrayBuffer(256)),undefined);
 assert.equal(decodeFrame('bad'),undefined)
});
test('four moving opponents fire, survive stale polls, wrap angles, and fall back cleanly',()=>{
 const f={...newBattle(),...pose};
 const me={id:'self',life:0,hp:100,kills:0,safeUntil:0};
 const data={now:10,players:[me,...Array.from({length:4},(_,i)=>({...me,id:i,plane:i,pos:{...pose,z:572,air:false}}))]};
 syncBattle(f,data,me,0,()=>{});
 for(let i=0;i<4;i++){
  receiveMotion(f,i,packet({flashId:1,h:3.13}),50);
  receiveMotion(f,i,packet({flashId:1,h:-3.13}),100)
 }
 syncBattle(f,data,me,160,()=>{});
 const targets=rivals(f,170,.016);
 assert.equal(targets.length,4);
 assert.ok(targets.every(p=>p.air&&p.z< -1400&&p.h>3&&p.firing));
 assert.equal(f.effects.length,4);
 assert.ok(f.effects.every(e=>e.kind==='fire'));
 receiveMotion(f,1,packet({downUntil:900,life:1}),250);
 assert.equal(rivals(f,260,.01).length,3);
 assert.equal(f.refresh,true);
 syncBattle(f,data,me,1300,()=>{});
 assert.ok(rivals(f,1300,.02).every(p=>!p.air&&p.z===572))
});
test('read-only communication when direct connections are disabled',()=>{
 const mesh=formation('me',()=>{},()=>{});
 mesh.sync({players:[{id:'x',direct:false}]},mesh.outgoing());
 assert.equal(mesh.pending(),false);assert.equal(mesh.live('x'),false);
 mesh.close()
});
test('synchronization adapts to server-only pairs, firing, scoring, inactivity and budget',()=>{
 assert.equal(syncDelay({direct:true}),8000);
 assert.equal(syncDelay({direct:true,events:true,alone:true}),260);
 assert.ok(syncDelay({direct:true,combat:true})<300);
 assert.ok(syncDelay({direct:false})<500);
 assert.ok(syncDelay({direct:false,conserve:true})>syncDelay({direct:false}));
 assert.ok(syncDelay({lobby:true,hidden:true})>10000)
});
test('concurrent server instances reserve a bounded amount, fail closed and reset monthly',async()=>{
 const a=meter(),b=meter(),jan=new Date('2026-01-30Z'),feb=new Date('2026-02-01Z');
 const values=new Map([['skyline:commands:2026-01',limit-128]]);
 let charges=0;
 async function command([action,key,grant]){
  assert.equal(action,'INCRBY');charges++;
  const next=(values.get(key)||0)+grant;values.set(key,next);return next
 }
 await Promise.all(Array.from({length:42},(_,i)=>(i%2?a:b).spend(command,3,jan)));
 assert.ok(a.slow&&b.slow);
 assert.equal(charges,2);
 for(let i=0;i<6;i++)await assert.rejects(a.spend(command,1,jan),BudgetExceeded);
 assert.equal(charges,3);
 await a.spend(command,1,feb);
 assert.equal(a.slow,false);
 assert.equal(charges,4)
});
