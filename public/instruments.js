import {bearing,distance,aircraft,laps} from './shared.js';
import {freshFor} from './formation.js';
import {direction,targetInSight} from './combat.js';
import {cockpit} from './cockpit.js';
import {effects,line,disc} from './effects.js';

const $=id=>document.getElementById(id),two=n=>String(n).padStart(2,'0');
const gold='#ffcf59',mint='#73ffed',red='#ff7065',ink='#0a1b30e6',tau=Math.PI*2;
const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const value=(id,s)=>{const node=$(id);if(node.textContent!==String(s))node.textContent=s};
const toggle=(id,on)=>$(id).classList.toggle('hidden',!on);
const meters=d=>d>=1000?(d/1000).toFixed(2)+' KM':Math.round(d)+' M';
function warning(f,ground){
 if(f.stunt&&f.gate>=13&&f.gate<=21&&f.v>169)return 'Spiral  ·  Brake to 460 km/h';
 if(f.stalled)return 'Stall · nose down + power';
 if(f.lowSpeed)return 'Low speed · ease bank + power';
 const dx=f.v*Math.sin(f.track)*Math.cos(f.gamma);
 const dz=-f.v*Math.cos(f.track)*Math.cos(f.gamma);
 for(let i=1;i<=6;i++){
  const dt=i*.3,x=f.x+dx*dt,z=f.z+dz*dt,y=f.y+f.verticalSpeed*dt;
  if(Math.abs(x)<37&&Math.abs(z)<675){
   if(y<7&&f.verticalSpeed<0){
    if(f.verticalSpeed< -5.5)return 'Flare · ease descent';
    if(Math.abs(f.r)>.21)return 'Level wings';
    if(f.v>aircraft[f.plane].stall*1.92)return 'Too fast · go around'
   }
  }else if(y<ground(x,z)+3)return 'Terrain · pull up'
 }
 return ''
}
export function status(f,t,latest,room,ground){
 if(t-f.lastStatus<66)return;
 f.lastStatus=t;
 $('hud').classList.toggle('cockpit',f.view===2);
 const seconds=Math.max(0,((f.end||t)-f.start)/1000);
 value('clock',two(Math.floor(seconds/60))+':'+two(Math.floor(seconds%60))+'.'+Math.floor((seconds*10)%10));
 if(f.race){
  const gates=f.path,g=gates[f.gate],dy=Math.round(g.y-f.y);
  value('lap',two(Math.min(f.lap+1,laps)));value('gate',two(f.gate+1));
  for(const [i,bar] of [...$('splits').children].entries()){
   const state=i<f.gate?'done':i===f.gate?'next':'';
   if(bar.className!==state)bar.className=state
  }
  $('needle').style.transform='rotate('+(bearing(f,g)-f.h-Math.PI/2)+'rad)';
  value('range',meters(distance(f,g)));value('climb',(dy>0?'↑ ':dy<0?'↓ ':'')+Math.abs(dy)+' M');
  if(f.stunt){
   const cue=f.gust?'CROSSWIND':f.loop?'LOOP  /  STEER INSIDE':g.section.toUpperCase();
   value('sector',cue);
  }
  if(room){
   const serverOnly=!latest.players.some(p=>t-f.rivals.get(p.id)?.peerAt<freshFor);
   const order=latest.players.map(p=>{
    if(p.finished)return p;
    // In fallback mode compare both jets at the snapshot timestamp.
    // Comparing a local live pose to a delayed rival gives both a false lead.
    if(serverOnly&&p.pos&&Number.isFinite(p.posAt)){
     const q=p.pos,dt=Math.max(0,Math.min(.8,(latest.now-p.posAt)/1000));
     const [dx,dy,dz]=direction({h:q.track??q.h,p:q.gamma??q.p});
     const d=q.v*dt;
     return {...p,pos:{x:q.x+d*dx,y:q.y+d*dy,z:q.z+d*dz}}
    }
    if(p.id===room.playerId)return {...p,pos:f,gate:f.gate,lap:f.lap};
    const peer=f.rivals.get(p.id);
    if(!peer?.display)return p;
    const direct=t-peer.peerAt<freshFor&&Number.isInteger(peer.peerGate)&&
     gates[peer.peerGate]&&Number.isInteger(peer.peerLap);
    return {...p,pos:peer.display,gate:direct?peer.peerGate:p.gate,lap:direct?peer.peerLap:p.lap}
   }).sort((a,b)=>(b.lap-a.lap)||(b.gate-a.gate)||(a.finished-b.finished)||
    ((a.pos?distance(a.pos,gates[a.gate]):Infinity)-(b.pos?distance(b.pos,gates[b.gate]):Infinity)));
   value('place','P'+(order.findIndex(p=>p.id===room.playerId)+1)+' / '+order.length)
  }else value('place','')
 }
 const shield=(f.safeUntil-t)/1000;
 value('speed',Math.round(f.v*3.6));value('alt',Math.round(f.y+19));value('hull',f.hp+'%');
 $('power').style.transform='scaleX('+f.engine+')';
 $('lever').style.left=f.throttle*100+'%';
 value('thrust','THR '+Math.round(f.throttle*100)+'%');
 value('load',f.brake>.15?'BRAKE':f.load.toFixed(1)+' G');
 $('load').classList.toggle('caution',f.brake>.15||f.load>6);
 const vs=Math.round(f.verticalSpeed);
 value('vertical',(vs>0?'↑ ':vs<0?'↓ ':'')+Math.abs(vs)+' M/S');
 $('health').style.transform='scaleX('+f.hp/100+')';
 $('health').style.background=f.hp<50?red:f.hp<75?gold:mint;
 value('weapon',f.downUntil?'OFFLINE':f.firing?'FIRING':!f.air?'GUN SAFE':shield>0?'SAFE '+Math.ceil(shield)+'s':'GUN RDY');
 $('weapon').classList.toggle('hot',f.firing);
 value('kills',room||f.practice||f.kills?'KOs  '+two(f.kills):'');
 toggle('launch',!f.air);toggle('fire',f.air);
 const touch=matchMedia('(pointer:coarse)').matches;
 const alert=!f.loop&&f.air&&!f.downUntil&&!f.finished&&!f.awaiting?warning(f,ground):'';
 const prompt=f.downUntil?'Knocked down  ·  '+Math.max(0,(f.downUntil-t)/1000).toFixed(1)+' s':
  f.awaiting?'Confirming finish':t<f.start?'Start in '+Math.ceil((f.start-t)/1000):
  alert|| (t<f.noticeUntil?f.notice:f.rollout?'Rollout · braking':!f.air?(f.rolling?(touch?'Hold ▲ to lift off':'Hold W to lift off'):(touch?'Tap take off':f.stunt?'Space to take off   ·   G for assist':'Press space to take off')):
  f.stunt&&f.missed?'Missed gate  ·  Resetting':f.hurtUntil>t?'Taking fire':f.safeUntil>t?'Shield  ·  '+Math.ceil(shield)+' s':'');
 value('prompt',prompt);$('prompt').classList.toggle('danger',!!f.downUntil||f.hurtUntil>t||!!alert)
}
function compass(c,f,w,h){
 const small=w<=650&&h>540;
 const y=small?96:w<=890||h<=520?25:Math.min(46,Math.max(18,.038*h))+19;
 const width=Math.min(w>890?390:290,small?w*.76:w-420);
 if(width<116)return;
 c.save();c.translate(w*.5,y);
 const heading=(f.h*180/Math.PI%360+360)%360,step=width/104;
 c.textAlign='center';c.font='bold 11px monospace';c.fillStyle='#fff';
 c.shadowColor='#051c2f';c.shadowBlur=3;
 for(let i=Math.ceil((heading-52)/5)*5;i<=heading+52;i+=5){
  const x=(i-heading)*step;if(Math.abs(x)<30)continue;
  c.globalAlpha=Math.min(1,(width/2-Math.abs(x))/25);
  line(c,x,-11,x,i%15?-6:-2,'white',i%15?1:2);
  if(i%15===0){
   const deg=(i+360)%360;
   c.fillText(deg%45?deg:['N','NE','E','SE','S','SW','W','NW'][deg/45],x,12)
  }
 }
 c.shadowBlur=0;c.globalAlpha=1;c.fillStyle=ink;c.fillRect(-25,-14,50,28);c.fillStyle=mint;
 c.font='bold 15px monospace';c.fillText(String(Math.round(heading)%360).padStart(3,0)+'°',0,5);
 line(c,-25,14,25,14,mint,2);
 if(f.race){
  const relative=angle(bearing(f,f.path[f.gate])-f.h)*180/Math.PI;
  const x=Math.max(-50,Math.min(50,relative))*step;
  c.fillStyle=gold;c.beginPath();c.moveTo(x-5,-21);c.lineTo(x+5,-21);c.lineTo(x,-15);c.fill()
 }
 c.restore()
}
function drawGate(c,f,w,h,project){
 const g=f.path[f.gate],p=project(g.x,g.y+(g.finish?140:103),g.z);
 const label=f.gate===f.path.length-1?(f.lap===2?'FINISH':'LAP LINE'):'GATE '+two(f.gate+1);
 c.save();c.textAlign='center';c.font='900 11px Arial';
 if(p&&p[0]>50&&p[0]<w-50&&p[1]>h*.17&&p[1]<h*.82){
  c.translate(p[0],p[1]-10);c.fillStyle=gold;c.fillRect(-35,-10,70,19);
  c.beginPath();c.moveTo(-5,8);c.lineTo(5,8);c.lineTo(0,14);c.fill();
  c.fillStyle='#101c2d';c.fillText(label,0,4)
 }else{
  const center=project(g.x,g.y,g.z);
  if(!center||Math.abs(center[0]-w/2)>w*.47||Math.abs(center[1]-h/2)>h*.44){
   const a=angle(bearing(f,g)-f.h);
   const dx=center?center[0]-w/2:Math.sign(a)*w,dy=center?center[1]-h/2:0;
   const k=Math.min((w*.5-34)/Math.abs(dx||.001),(h*.5-78)/Math.abs(dy||.001));
   c.translate(w/2+dx*k,h/2+dy*k);c.rotate(Math.atan2(dy,dx));
   disc(c,0,0,18,ink);line(c,-4,-8,5,0,gold,4);line(c,5,0,-4,8,gold,4)
  }
 }
 c.restore()
}
function flightPath(c,f,project,sight){
 // Project the velocity vector independently of the gun boresight. The
 // separation grows in a hard pull, a bank or a low-speed approach.
 const [x,y,z]=direction({h:f.track,p:f.gamma});
 const p=project(f.x+x*1600,f.y+y*1600,f.z+z*1600);
 if(!p)return;
 c.save();c.translate(p[0],p[1]);c.shadowColor='#061c30';c.shadowBlur=2;
 const color=f.stalled?red:mint;
 const close=sight&&Math.hypot(p[0]-sight[0],p[1]-sight[1])<23;
 c.lineWidth=1.8;c.strokeStyle=color;
 c.beginPath();c.arc(0,0,5,0,tau);c.stroke();
 if(!close){
  line(c,-15,0,-5,0,color,1.8);line(c,5,0,15,0,color,1.8);
  line(c,0,-11,0,-5,color,1.8)
 }
 c.restore()
}
function sights(c,f,t,project,targets,scale,ground){
 const lock=targetInSight(f,targets.filter(p=>!p.safe),ground);
 for(const p of targets){
  const point=project(p.x,p.y,p.z);
  if(!point||point[2]>2200)continue;
  const color=p.safe?mint:p===lock?gold:p.firing?'#ff9347':red,size=Math.max(13,Math.min(50,scale*6/point[2]));
  c.save();c.translate(point[0],point[1]);c.textAlign='center';c.font='bold 11px Arial';
  for(const i of [-1,1])for(const j of [-1,1]){
   line(c,i*size,j*size,i*(size-7),j*size,color,2);
   line(c,i*size,j*size,i*size,j*(size-7),color,2)
  }
  const label=(p.firing?'◆  ':'')+p.name+'   '+meters(distance(f,p)),w=c.measureText(label).width+14;
  c.fillStyle=ink;c.fillRect(-w/2,-size-27,w,20);c.fillStyle='white';c.fillText(label,0,-size-13);
  c.fillStyle=color;c.fillRect(-w/2,-size-7,w*p.hp/100,3);c.restore()
 }
 const [x,y,z]=direction(f),p=project(f.x+x*430,f.y+y*430,f.z+z*430);
 if(f.air)flightPath(c,f,project,p);
 if(!p)return;
 c.save();c.translate(p[0],p[1]);
 c.shadowColor='#00161e';c.shadowBlur=3;
 const color=lock?gold:f.view===2?'#adffdb':'#f5fdff';
 c.strokeStyle=color;c.lineWidth=1.4;
 for(let i=0;i<4;i++){
  c.beginPath();c.arc(0,0,13,.24,1.33);c.stroke();
  line(c,10,0,21,0,color,1.4);
  if(t<f.hitUntil)line(c,6,6,12,12,red,3);
  c.rotate(Math.PI/2)
 }
 disc(c,0,0,1.8,color);c.restore()
}
export function instruments(f,t,targets,cam,renderer,ground){
 const canvas=$('instruments'),c=canvas.getContext('2d');
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,renderer.low?1:1.5,Math.sqrt(3600000/(w*h)));
 if(canvas.width!==Math.round(dpr*w)||canvas.height!==Math.round(dpr*h)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
 }
 c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
 const scale=h*.5/Math.tan(cam.fov*.5);
 function project(x,y,z){
  const p=renderer.project(x,y,z);
  return p&&[w*.5*(1+p[0]),h*.5*(1-p[1]),p[2]]
 }
 effects(c,f,t,cam,project,scale,renderer.low);
 if(f.flash&&t-f.flash<550){
  const a=(t-f.flash)/550;
  c.save();c.globalCompositeOperation='lighter';
  const r=Math.min(w,h)*(.14+.42*a),x=w/2,y=h*.62;
  const burst=c.createRadialGradient(x,y,0,x,y,r);
  burst.addColorStop(0,'#fff8c7');burst.addColorStop(.24,'#ff9621');burst.addColorStop(1,'transparent');
  c.globalAlpha=1-a;disc(c,x,y,r,burst);
  for(let j=0;j<62;j++){
   const b=j*2.4,k=(.2+j%13*.1)*r;
   line(c,x+Math.cos(b)*k,y+Math.sin(b)*k,x+Math.cos(b)*(k+14),y+Math.sin(b)*(k+14),'#ffd37c',2)
  }
  c.restore()
 }
 if(f.sparkTime&&t-f.sparkTime<820){
  const s=(t-f.sparkTime)/1000;
  c.save();c.globalAlpha=1-s/.82;
  for(let i=0;i<(renderer.low?32:86);i++){
   const a=i*2.4,r=(.16+(i%11)*.021+s*(.45+(i%7)*.1))*Math.min(w,h);
   const x=w*.5+Math.cos(a)*r,y=h*.48+Math.sin(a)*r+190*s*s;
   line(c,x,y,x+Math.cos(a)*13,y+Math.sin(a)*13,i%2?gold:mint,2)
  }
  c.restore()
 }
 if(f.view===2&&!f.downUntil)cockpit(c,f,w,h,scale);
 if(!f.downUntil){
  if(f.race)drawGate(c,f,w,h,project);
  sights(c,f,t,project,targets,scale,ground)
 }
 compass(c,f,w,h);
 if(f.hurtUntil>t||f.downUntil){
  const gradient=c.createRadialGradient(w/2,h/2,h*.25,w/2,h/2,Math.hypot(w,h)*.55);
  gradient.addColorStop(0,'transparent');gradient.addColorStop(1,'#ee2e1bd6');c.fillStyle=gradient;c.fillRect(0,0,w,h)
 }
}
