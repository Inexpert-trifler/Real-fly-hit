import {direction,damage,burstInterval,targetInSight} from './combat.js';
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
  const target=p.pos&&!p.finished?p.pos:null;
  const display=target&&old?.display&&distance(target,old.display)<200?old.display:target&&{...target};
  if(target&&p.shot&&p.shot.at!==old?.shot?.at&&data.now-p.shot.at<550)effect(f,'fire',target,now,p.id);
  next.set(p.id,{...p,display,target,at:now,safe:!!target&&p.safeUntil>data.now})
 }
 f.rivals=next
}
export function rivals(f,t,dt){
 if(f.drone)return [f.drone];
 const targets=[];
 for(const p of f.rivals.values()){
  if(!p.display)continue;
  const pose=p.display,q=p.target,dir=direction({h:q.track??q.h,p:q.gamma??q.p});
  const travel=q.air?Math.min(.28,(t-p.at)/1000)*q.v:0;
  const mix=1-Math.exp(-dt*15);
  pose.x+=(q.x+travel*dir[0]-pose.x)*mix;
  pose.y+=(q.y+travel*dir[1]-pose.y)*mix;
  pose.z+=(q.z+travel*dir[2]-pose.z)*mix;
  for(const k of ['h','p','r'])pose[k]+=(q[k]-pose[k])*mix;
  targets.push({...pose,track:q.track,gamma:q.gamma,v:q.v,air:q.air,engine:q.engine,plane:p.plane,name:p.name,hp:p.hp,safe:p.safe||!q.air})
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
 if(!f.firing&&!f.queued)return;
 if(t>=f.nextFlash){effect(f,'fire',f,t);f.nextFlash=t+82}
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
