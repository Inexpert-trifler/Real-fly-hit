import assert from 'node:assert/strict';
import test from 'node:test';
import {status} from '../public/instruments.js';
import {newBattle,syncBattle,receiveMotion} from '../public/battle.js';
import {course,respawn} from '../public/shared.js';
import {resetMotion} from '../public/flight.js';
import {updateRoom} from '../lib/rooms.js';

test('race HUD keeps running before first peer frame, with partial mesh and on server fallback',()=>{
 const nodes=new Map();
 globalThis.document={getElementById(id){
  if(!nodes.has(id)) nodes.set(id,{classList:{toggle(){}},style:{},children:[]});
  return nodes.get(id)
 }};
 globalThis.matchMedia=()=>({matches:false});
 try{
  const r=updateRoom(null,'create',{code:'123456',direct:true}).room;
  for(let i=1;i<5;i++)updateRoom(r,'join',{direct:i<3});
  const data=updateRoom(r,'start',{id:r.players[0].token}).body;
  const path=course(data.seed);
  const f={...newBattle(),...respawn(path,0,0),race:true,gate:0,lap:0,path,start:4000};
  resetMotion(f);
  const [me,other]=data.players,room={playerId:me.id};
  syncBattle(f,data,me,0,()=>{});
  status(f,100,data,room,()=>0);
  assert.equal(nodes.get('place').textContent,'P1 / 5');
  // The other pilot has overtaken us since the last server snapshot.
  other.posAt=data.now-400;other.pos.v=100;
  status(f,175,data,room,()=>0);
  assert.equal(nodes.get('place').textContent,'P2 / 5');
  receiveMotion(f,other.id,{life:0,reset:0,gate:1,lap:0,hp:100,pos:{...f}},150);
  status(f,290,data,room,()=>0);
  assert.notEqual(nodes.get('place').textContent,'P1 / 5');
  status(f,1250,data,room,()=>0)
 }finally{delete globalThis.document;delete globalThis.matchMedia}
});

test('losing a direct channel does not teleport a jet back to its last heartbeat',()=>{
 const f=newBattle(),me={id:'me',hp:100,life:0,kills:0};
 const peer={...me,id:'friend',pos:{x:0,y:2,z:575,v:0,air:false},posAt:100};
 const sync=now=>syncBattle(f,{players:[me,peer],now},me,now,()=>{});
 sync(100);
 const pos={x:0,y:400,z:-1300,v:150,h:0,p:0,r:0,air:true};
 receiveMotion(f,peer.id,{pos,life:0,reset:0,gate:1,lap:0},4000);
 sync(4800);
 const rival=f.rivals.get(peer.id);
 assert.equal(rival.display.z,-1300);
 peer.posAt=4850;peer.pos={...pos,z:-1425};
 sync(4900);
 assert.equal(f.rivals.get(peer.id).target.z,-1425);
 sync(5200);
 assert.equal(f.rivals.get(peer.id).at,4850)
});
