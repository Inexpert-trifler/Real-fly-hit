import {readFileSync} from 'node:fs';
import {direction,burstInterval,damage,downTime,protection,targetInSight,terrainHeight} from '../public/combat.js';
const grid=readFileSync(new URL('../public/island/height.bin',import.meta.url));
const ground=(x,z)=>terrainHeight(grid,x,z);
import {randomBytes} from 'node:crypto';
import {stuntCourse} from '../public/circuit.js';
import {aircraft,course,crosses,laps,respawn,runwaySlot} from '../public/shared.js';
export const newCode=()=>randomBytes(3).toString('hex').toUpperCase();
export const newId=()=>randomBytes(16).toString('hex');
const fail=(status,error)=>({status,body:{error}});
// Only the intended room member sees negotiation data. Never include it in
// the players list or send a session credential across a data channel.
function exchange(r,p,b,now){
 if(!p.direct)return;
 for(const q of r.players){
  if(q.inbox)q.inbox=q.inbox.filter(s=>now-s.at<20000&&r.players.some(a=>a.id===s.from)&&
   !(q===p&&Array.isArray(b.acks)&&b.acks.includes(s.key)))
 }
 if(!Array.isArray(b.signals))return;
 for(const s of b.signals.slice(0,4)){
  const dest=r.players.find(q=>q.id===s?.to&&q!==p&&q.direct);
  if(!dest||typeof s.round!=='string'||!/^[a-f0-9]{16}$/.test(s.round)||
    typeof s.sdp!=='string'||s.sdp.length>4608||!s.sdp.startsWith('v=0')||
    !s.sdp.includes('m=application ')||/m=(audio|video) /.test(s.sdp))continue;
  const type=p.id<dest.id?'offer':'answer';
  dest.inbox=(dest.inbox||[]).filter(a=>a.from!==p.id);
  dest.inbox.push({key:p.id+s.round,from:p.id,type,round:s.round,sdp:s.sdp,at:now})
 }
}
function snapshot(r,now,self){
 const players=r.players.map(({id,name,plane,pos,gate,lap,finished,hp,life,kills,downUntil,safeUntil,blast,shot,direct,posAt})=>
  ({id,name,plane,pos,gate,lap,finished,hp,life,kills,downUntil,safeUntil,blast,shot,direct,posAt}));
 return {signals:self.inbox||[],stunt:!!r.stunt,seed:r.seed,now,code:r.code,phase:r.phase,start:r.start,host:r.host,players}
}
function fire(r,p,now){
 if(!p.pos.air||p.finished||now-p.shot?.at<burstInterval)return;
 const rivals=r.players.filter(q=>q!==p&&q.pos?.air&&!q.finished&&now>=q.safeUntil&&now-q.seen<1500);
 // Extrapolate from each target's own last report, never a shooter-supplied hit.
 const poses=rivals.map(q=>{
  const a=q.pos,dt=Math.min(.45,Math.max(0,(now-(q.posAt??now))/1000));
  const [x,y,z]=direction({h:a.track??a.h,p:a.gamma??a.p}),d=a.v*dt;
  return {x:a.x+x*d,y:a.y+y*d,z:a.z+z*d}
 });
 const hit=targetInSight(p.pos,poses,ground);
 const victim=rivals[poses.indexOf(hit)];
 // Firing voluntarily ends the shield.
 p.safeUntil=0;
 p.shot={at:now,hit:victim?.id};
 if(!victim)return;
 victim.hp-=damage;
 if(victim.hp>0)return;
 p.kills++;
 victim.life++;
 victim.blast={...victim.pos,at:now,by:p.id};
 victim.downUntil=now+downTime;
 victim.safeUntil=victim.downUntil+protection;
 victim.pos=null;
}
// Allow a phone user to switch apps while sharing a lobby invitation.
export const sessionTimeout=r=>r.phase==='lobby'?120000:20000;
export function updateRoom(existing,action,b,now=Date.now()){
 let r=existing;
 if(r){
  r.players=r.players.filter(p=>now-p.seen<sessionTimeout(r));
  if(!r.players.some(p=>p.id===r.host))r.host=r.players[0]?.id;
  if(!r.players.length)r=null;
 }
 if(action==='create'||action==='join'){
  if(action==='create'){if(r)return fail(409,'Code collision');r={stunt:b.stunt===true,code:b.code,phase:'lobby',start:0,players:[]}}
  if(!r||r.phase!=='lobby'||r.players.length>=5)return fail(400,'Room unavailable, full, or already racing');
  let id=newId(),token=newId(),plane=Number(b.plane);
  r.players.push({id,token,direct:b.direct===true,name:String(b.name||'Pilot').trim().slice(0,18)||'Pilot',plane:Number.isInteger(plane)&&plane>=0&&plane<aircraft.length?plane:0,pos:null,gate:0,lap:0,finished:0,seen:now,hp:100,life:0,kills:0,downUntil:0,safeUntil:0});
  r.host??=id;return {status:200,room:r,body:{id:token,playerId:id,code:r.code}};
 }
 if(!r)return fail(404,'Room expired');
 let p=r.players.find(p=>p.token===b.id);if(!p)return fail(404,'Pilot session expired');
 if(action!=='sync'||r.phase!=='lobby'||now-p.seen>=20000)p.seen=now;
 if(action==='sync')exchange(r,p,b,now);
 if(action==='leave'){
  r.players=r.players.filter(q=>q.id!==p.id);if(r.host===p.id)r.host=r.players[0]?.id;
  return {status:200,room:r.players.length?r:null,body:{ok:true}};
 }
 if(action==='start'){
  if(r.host!==p.id||r.phase!=='lobby'||r.players.length<2)return fail(400,'Host and at least two pilots required');
  r.seed=randomBytes(4).readUInt32LE();r.path=r.stunt?stuntCourse(r.seed):course(r.seed);r.phase='race';r.start=now+4000;
  r.players.forEach((q,i)=>{
   q.seen=now;q.posAt=now;
   q.pos={...respawn(r.path,0,0),...runwaySlot(i)}
  });
 }else if(action!=='sync')return fail(400,'Unknown action');
 if(action==='sync'&&r.phase==='race'&&now>=r.start&&!p.finished&&now>=p.downUntil&&(b.life??0)===p.life){
  // Acknowledging a new life discards stale motion and pass packets from before the blast.
  if(p.hp===0||b.passes?.length)r.path??=r.stunt?stuntCourse(r.seed):course(r.seed);
  if(p.hp===0){
   p.hp=100;
   p.pos=respawn(r.path,p.gate,p.lap);
  }
  let q=b.pos;
  if(q&&[q.x,q.y,q.z].every(Number.isFinite)&&Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<23000){
   p.posAt=now;
   p.pos={x:q.x,y:q.y,z:q.z,h:Number.isFinite(b.h)?b.h:0,
    p:Number.isFinite(b.p)?Math.max(-1.56,Math.min(r.stunt?6.3:1.56,b.p)):0,
    r:Number.isFinite(b.r)?Math.max(-1.5,Math.min(1.5,b.r)):0,
    engine:Number.isFinite(b.engine)?Math.max(0,Math.min(1,b.engine)):undefined,
    track:Number.isFinite(b.track)?b.track:undefined,
    gamma:Number.isFinite(b.gamma)?Math.max(-1.21,Math.min(r.stunt?6.3:1.21,b.gamma)):undefined,
    v:Number.isFinite(b.v)?Math.max(0,Math.min(365,b.v)):0,
    air:b.air===true&&q.y>3&&q.y>ground(q.x,q.z)+1};
   // Clients resend unacknowledged crossings. A lap-specific number makes retries idempotent.
   for(const event of Array.isArray(b.passes)?b.passes:[]){
    if(!event||event.number!==p.lap*r.path.length+p.gate||p.finished)continue;
    const {from,to}=event;
    if(![from,to].every(v=>v&&[v.x,v.y,v.z].every(Number.isFinite)))continue;
    if(!crosses(from,to,r.path,p.gate))continue;
    if(++p.gate===r.path.length){p.gate=0;if(++p.lap===laps)p.finished=Math.max(1,now-r.start)}
   }
   if(b.fire===true)fire(r,p,now);
  }
 }
 return {status:200,room:r,body:snapshot(r,now,p)};
}
export async function handleRoom(store,b){
 if(!b||typeof b!=='object'||!['create','join','start','sync','leave'].includes(b.action))return fail(400,'Invalid action');
 let action=b.action;
 for(let attempt=0;attempt<10;attempt++){
  let code=action==='create'?newCode():String(b.code||'').trim().toUpperCase();
  if(!/^[A-F0-9]{6}$/.test(code))return fail(400,'Invalid room code');
  let old=await store.get(code),r=old?JSON.parse(old):null;
  let result=updateRoom(r,action,{...b,code});
  if(result.status===409)continue;
  if(result.status!==200)return result;
  // Store the seed instead of transmitting the full course on every poll.
  if(result.room)delete result.room.path;
  let next=result.room?JSON.stringify(result.room):null;
  if(next===old||await store.cas(code,old,next)){
   if(store.slow)result.body.conserve=true;
   return {status:result.status,body:result.body}
  }
  // De-synchronize simultaneous joins and bursts on the same room.
  if(attempt>=1)await new Promise(resolve=>setTimeout(resolve,Math.random()*Math.min(100,10*attempt)));
 }
 return fail(503,'Room busy. Try again.');
}
