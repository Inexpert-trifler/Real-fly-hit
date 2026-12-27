import {direction,damage,burstInterval,targetInSight} from './combat.js';
import {freshFor} from './formation.js';
import {distance} from './shared.js';

import {audio} from './audio.js';
export {audio};
export function effect(f,kind,at,t,source=null){
 if(f.effects.length>=36)f.effects.shift();
 f.effects.push({kind,source,at:{x:at.x,y:at.y,z:at.z,h:at.h,p:at.p,r:at.r},t});
 const range=distance(f,at);
 if((kind==='blast'||kind==='fire')&&range<500)audio.play(kind,range)
}
export function newBattle(){
 return {life:0,hp:100,kills:0,downUntil:0,safeUntil:0,hitUntil:0,hurtUntil:0,
  effects:[],rivals:new Map(),firing:false,queued:false,nextBurst:0,nextFlash:0,practice:false,drone:null}
}
export function syncBattle(f,data,me,now,notice){
 // Transfer server durations to the local monotonic clock.
 if(me.life!==f.life){
  f.life=me.life;
  f.downUntil=now+Math.max(1,me.downUntil-data.now);
  f.lap=me.lap;f.gate=me.gate;f.passes=[];f.awaiting=false;f.end=0;
  f.firing=f.queued=false;
  Object.assign(f,{x:me.blast.x,y:me.blast.y,z:me.blast.z});
  effect(f,'blast',me.blast,now)
 }
 if(me.hp<f.hp)f.hurtUntil=now+370;
 f.hp=me.hp;f.safeUntil=me.safeUntil>data.now?now+me.safeUntil-data.now:0;
 if(me.shot?.hit&&me.shot.at!==f.confirmedShot){
  f.confirmedShot=me.shot.at;f.hitUntil=now+280;
  const target=data.players.find(p=>p.id===me.shot.hit);
  if(target?.pos)effect(f,'hit',target.pos,now)
 }
 if(me.kills>f.kills)notice('Knockdown  +1');
 f.kills=me.kills;
 const next=new Map();
 for(const p of data.players){
  if(p===me)continue;
  const old=f.rivals.get(p.id);
  if(p.blast&&p.life!==old?.life&&data.now-p.blast.at<1800)effect(f,'blast',p.blast,now);
  const live=old&&now-old.peerAt<freshFor&&p.life===old.life&&!p.finished&&p.hp>0;
  const entry={...old,...p};
  if(!live){
   const target=p.pos&&!p.finished?p.pos:null;
   const at=now-Math.max(0,data.now-(p.posAt??data.now))-(data.latency||0);
   // A peer can have sent hundreds of frames since its last Redis heartbeat.
   // Never rewind a moving aircraft to that old heartbeat on channel loss.
   const changedLife=old&&old.life!==p.life;
   if(!target||changedLife||!old?.display||p.posAt==null||
      (at>old.at&&p.posAt!==old.serverSample)){
    sample(entry,target,at,false,changedLife);
    entry.serverSample=p.posAt
   }
   entry.safe=!!target&&p.safeUntil>data.now;
   if(target&&p.shot&&p.shot.at!==old?.shot?.at&&data.now-p.shot.at<550&&now-(old?.lastFire??-Infinity)>235){
    effect(f,'fire',target,now,p.id);entry.lastFire=now
   }
  }
  next.set(p.id,entry)
 }
 f.rivals=next
}
function sample(entry,target,at,direct,reset){
 if(!target||!entry.display||reset||distance(target,entry.display)>215)entry.display=target&&{...target};
 entry.target=target;entry.at=at;entry.directMotion=direct
}
// Direct packets are presentation data only. They cannot award hits, alter
// the local pilot's health or advance a server checkpoint.
export function receiveMotion(f,id,packet,t){
 const p=f.rivals.get(id);
 if(!p||packet.life<p.life||p.finished)return;
 const q=packet.pos,stale=t-p.peerAt>freshFor;
 const reset=p.reset!==packet.reset||stale;
 const firing=packet.flash>0&&packet.flash!==p.flash&&(!stale||p.flash!==undefined);
 p.reset=packet.reset;p.peerAt=t;p.flash=packet.flash;
 p.safe=packet.safe;p.peerHp=packet.hp;p.peerGate=packet.gate;p.peerLap=packet.lap;
 if(packet.life>p.life)f.refresh=true;
 sample(p,packet.down||packet.finished?null:q,t,true,reset);
 if(!p.display||!q.air)return;
 // Keep hit checks fresh as a shooter lines up, without polling for
 // every aircraft on the course or trusting the other pilot's target id.
 if(f.air&&!f.downUntil&&distance(q,f)<980){
  const [x,y,z]=direction(q),dx=f.x-q.x,dy=f.y-q.y,dz=f.z-q.z;
  if(dx*x+dy*y+dz*z>.993*Math.hypot(dx,dy,dz))f.aimedAt=t+520
 }
 if(firing){
  if(t-(p.lastFire??-Infinity)>55)effect(f,'fire',q,t,id);
  p.lastFire=t;
  // Supply the server with our own current pose while in an incoming burst.
  if(f.air&&distance(q,f)<1100)f.incoming=t+850
 }
}
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function rivals(f,t,dt){
 if(f.drone)return [f.drone];
 const targets=[];
 for(const p of f.rivals.values()){
  if(!p.display)continue;
  const pose=p.display,q=p.target,dir=direction({h:q.track??q.h,p:q.gamma??q.p});
  const age=Math.max(0,t-p.at)/1000;
  const cap=p.directMotion ? .38 : 1.05;
  const travel=Math.min(cap,age)*q.v;
  // Advance between arrivals, easing only the prediction error. A long outage
  // never extrapolates an aircraft across the entire island.
  const step=Math.min(Math.max(0,dt),age,Math.max(0,cap-age+dt))*q.v;
  const mix=1-Math.exp(-Math.max(0,dt)*(p.directMotion?26:12));
  for(const [i,k] of ['x','y','z'].entries()){
   pose[k]+=step*dir[i];
   pose[k]+=(q[k]+travel*dir[i]-pose[k])*mix
  }
  for(const k of ['h','p','r'])pose[k]+=shortest(q[k]-pose[k])*mix;
  targets.push({...pose,track:q.track,gamma:q.gamma,v:q.v,air:q.air,engine:q.engine,plane:p.plane,name:p.name,
   hp:t-p.peerAt<freshFor?p.peerHp:p.hp,safe:p.safe||!q.air,id:p.id,firing:t-p.lastFire<275})
 }
 return targets
}
export function battleStep(f,t,dt,ground,notice){
 if(!f.air){f.drone=null;f.queued=false;return}
 if(f.practice&&!f.drone&&t>=(f.nextDrone||0)){
  const [x,y,z]=direction(f);
  const dx=f.x+x*240,dz=f.z+z*240;
  f.drone={x:dx,y:Math.max(f.y+y*240,ground(dx,dz)+40),z:dz,h:f.h,p:f.p,r:0,
   name:'PRACTICE',air:true,engine:.58,plane:f.plane===2?0:2,hp:100,v:f.v*.82}
 }
 if(f.drone){
  const d=f.drone,[x,y,z]=direction(d);
  d.x+=x*d.v*dt;d.y+=y*d.v*dt;d.z+=z*d.v*dt;
  d.y=Math.max(d.y,ground(d.x,d.z)+25);
  if(distance(f,d)>1050)f.drone=null
 }
 if(!f.firing&&!f.queued){f.tapShown=false;return}
 if(t>=f.nextFlash&&(f.firing||!f.tapShown)){f.tapShown=true;f.flashId=(f.flashId||0)+1;effect(f,'fire',f,t);f.nextFlash=t+82}
 if(!f.online&&t>=f.nextBurst){
  f.queued=false;f.nextBurst=t+burstInterval;
  const hit=f.drone&&targetInSight(f,[f.drone],ground);
  if(hit){
   hit.hp-=damage;f.hitUntil=t+225;
   effect(f,hit.hp?'hit':'blast',hit,t);
   if(!hit.hp){f.kills++;f.drone=null;f.nextDrone=t+2750;notice('Target down  +1')}
  }
 }
}
