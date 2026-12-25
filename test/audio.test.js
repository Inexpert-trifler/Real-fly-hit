import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aircraft,respawn} from '../public/shared.js';
import {resetMotion,advanceFlight} from '../public/flight.js';
import {soundState,passBy} from '../public/audio.js';
import {newBattle,syncBattle,rivals} from '../public/battle.js';
import {updateRoom} from '../lib/rooms.js';

const pilot={plane:0,view:0,air:true,v:175,engine:.8,throttle:.8,load:1,brake:0,h:0,p:0,x:0,y:500,z:0};

test('every aircraft has a distinct engine profile from idle through full power',()=>{
 const rates=new Set();
 for(const [plane,jet] of aircraft.entries()){
  const mix=power=>soundState({...pilot,plane,engine:power,throttle:power});
  const idle=mix(0),cruise=mix(.5),full=mix(1);
  assert.equal(full.profile.name,jet.name);
  assert.ok(idle.turbine<cruise.turbine&&cruise.turbine<full.turbine);
  assert.ok(cruise.jetRate<full.jetRate&&cruise.exhaust<full.exhaust);
  assert.equal(full.reheat>0,plane!==2);
  assert.equal(full.airGain,idle.airGain);
  rates.add(full.jetRate)
 }
 assert.equal(rates.size,aircraft.length)
});

test('pitch tracks actual engine response and airspeed controls wind independently',()=>{
 const f={...respawn(null),view:0,plane:0};
 resetMotion(f);
 const idle=soundState(f);
 assert.equal(idle.airGain,0);
 f.throttle=1;f.rolling=true;
 assert.equal(soundState(f).turbine,idle.turbine);
 const stick={pitch:1,turn:0,brake:0,throttle:0};
 advanceFlight(f,aircraft[0],stick,.1,()=>0);
 const early=soundState(f);
 advanceFlight(f,aircraft[0],stick,6,()=>0);
 const flying=soundState(f);
 assert.ok(early.turbine>idle.turbine&&early.turbine<flying.turbine);
 assert.ok(flying.airGain>early.airGain&&f.air);
 assert.ok(soundState({...f,v:195,engine:0}).airGain>flying.airGain);
 assert.ok(soundState({...f,brake:1}).buffet>flying.buffet);
 assert.ok(soundState({...f,stalled:true}).buffet>flying.buffet)
});

test('the cockpit softens the external mix, and destruction and finish cut the engine',()=>{
 const [near,far,inside,nose]=[0,1,2,3].map(view=>soundState({...pilot,view}));
 assert.ok(near.engineGain>far.engineGain&&near.filter>far.filter);
 assert.ok(inside.engineGain<near.engineGain&&inside.filter<near.filter/5);
 assert.ok(inside.cabin>0&&near.cabin===0);
 assert.ok(nose.airGain>near.airGain&&near.airGain>inside.airGain);
 for(const reason of ['finished','downUntil','awaiting'])assert.equal(soundState({...pilot,[reason]:true}).live,false)
});

test('nearby aircraft pan, Doppler shifts with closure, and distant aircraft fade',()=>{
 const side={...pilot,x:80,h:-Math.PI/2};
 const approach=passBy(pilot,side),depart=passBy(pilot,{...side,h:Math.PI/2});
 assert.ok(approach.rate>depart.rate);
 assert.equal(approach.pan,1);assert.equal(passBy(pilot,{...side,x:-80}).pan,-1);
 assert.ok(approach.gain>passBy(pilot,{...side,x:450}).gain);
 assert.equal(passBy(pilot,{...side,x:900}).gain,0);
 assert.ok(passBy(pilot,{...side,engine:0}).gain<approach.gain)
});

test('room snapshots transfer actual power to remote jets and bound bad values',()=>{
 const room=updateRoom(null,'create',{code:'123ABC'},0).room;
 updateRoom(room,'join',{name:'Wing',plane:6},1);
 const [me,other]=room.players;
 updateRoom(room,'start',{id:me.token},2);
 const sync=engine=>updateRoom(room,'sync',{id:other.token,pos:pilot,air:true,v:175,engine},room.start+200).body;
 const f={...pilot,...newBattle()},data=sync(.46);
 syncBattle(f,data,data.players[0],100,()=>{});
 const [jet]=rivals(f,100,.02);
 assert.equal(jet.plane,6);assert.equal(jet.engine,.46);
 assert.equal(sync(-1).players[1].pos.engine,0);
 assert.equal(sync(18).players[1].pos.engine,1)
});

test('both engine loops decode as bounded, non-silent PCM with a smooth seam',()=>{
 let total=0;
 for(const file of ['idle','exhaust']){
  const wav=readFileSync(new URL('../public/audio/'+file+'.wav',import.meta.url));
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.equal(wav.toString('ascii',8,12),'WAVE');
  assert.equal(wav.readUInt16LE(20),1);
  assert.equal(wav.readUInt16LE(22),1);
  assert.equal(wav.readUInt16LE(34),16);
  assert.equal(wav.readUInt32LE(24),24000);
  let peak=0;
  for(let i=44;i<wav.length;i+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
  assert.ok(peak>4000&&peak<32767);
  assert.ok(Math.abs(wav.readInt16LE(44)-wav.readInt16LE(wav.length-2))<800);
  total+=wav.length
 }
 assert.ok(total<600000)
});
