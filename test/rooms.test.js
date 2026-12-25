import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRoom,updateRoom} from '../lib/rooms.js';
import {course,bearing} from '../public/shared.js';
function memory(){let map=new Map();return {get:async k=>map.get(k)||null,cas:async(k,old,next)=>{if((map.get(k)||null)!==old)return false;if(next)map.set(k,next);else map.delete(k);return true}}}
test('room lifecycle, private credentials and host authorization',async()=>{
 let store=memory(),host=(await handleRoom(store,{action:'create',name:'Host'})).body;
 let guest=(await handleRoom(store,{action:'join',code:host.code,name:'Guest'})).body;
 let lobby=(await handleRoom(store,{action:'sync',...host})).body;
 assert.equal(lobby.players.length,2);assert.equal(lobby.host,host.playerId);
 assert.ok(!JSON.stringify(lobby).includes(host.id));
 assert.equal((await handleRoom(store,{action:'start',...guest})).status,400);
 assert.equal((await handleRoom(store,{action:'start',...host})).body.phase,'race');
 assert.equal((await handleRoom(store,{action:'join',code:host.code})).status,400);
 assert.equal((await handleRoom(store,{action:'leave',...guest})).status,200);
});
test('three ordered laps finish and expired players are removed',()=>{
 let now=100000;
 let r=updateRoom(null,'create',{code:'ABC123'},now).room;
 let host=r.players[0],token=host.token;
 r.players.push({id:'guest',token:'guest-token',seen:now,name:'Guest',plane:0,gate:0,lap:0,finished:0});
 updateRoom(r,'start',{id:token},now);
 const gates=course(r.seed);assert.deepEqual(r.path,gates);
 for(let number=0;number<24;number++){
  const g=gates[number%8],h=bearing(gates[(number+7)%8],g);
  const from={...g,x:g.x-Math.sin(h)*5,z:g.z+Math.cos(h)*5};
  const event={number,from,to:g};
  now+=5000;
  updateRoom(r,'sync',{id:token,pos:g,passes:[event,event]},now)
 }
 assert.equal(r.players.length,1);
 assert.equal(host.lap,3);assert.ok(host.finished>0);
});
