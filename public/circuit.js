// Seeded course data is shared by the browser and the room service.
// Heading zero faces north (-Z). Pitch is deliberately unwrapped in the loop.
const tau=2*Math.PI, {sin,cos,hypot}=Math;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function axes(h,p=0){
 return [[cos(h),0,sin(h)],[-sin(h)*sin(p),cos(p),cos(h)*sin(p)],[sin(h)*cos(p),sin(p),-cos(h)*cos(p)]]
}
export function coords(a,frame){
 const x=a.x-frame.x,y=a.y-frame.y,z=a.z-frame.z;
 return (frame.basis||axes(frame.yaw,frame.pitch)).map(v=>x*v[0]+y*v[1]+z*v[2])
}
export function at(frame,x,y,d){
 const [r,u,f]=frame.basis||axes(frame.yaw,frame.pitch);
 return [frame.x,frame.y,frame.z].map((v,i)=>v+x*r[i]+y*u[i]+d*f[i])
}
export function loopPoint(a){
 return {x:390*(a-sin(a))/tau,y:655+355*(1-cos(a)),z:-6400-355*sin(a),yaw:0,pitch:a}
}
export function stuntCourse(seed){
 const rand=n=>n*((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1);
 const path=[];
 function add(x,y,z,section,extra={}){path.push({x,y,z,section,...extra})}
 const sway=rand(50);
 add(0,115,-950,'Departure');
 add(sway,213,-1800,'Skyline');
 add(-55+sway,305,-2730,'Glass canyon');
 add(-80+sway,404,-3630,'Tube entry');
 add(-45,515,-4620,'Slipstream');
 add(0,600,-5520,'Slipstream');
 for(let i=0;i<=4;i++){
  const a=i*tau/4,pt=loopPoint(a);
  add(pt.x,pt.y,pt.z,i===0?'Loop entry':i===4?'Loop exit':'Inversion',{...pt,arc:a})
 }
 add(390,685,-7250,'Turbine');
 add(390,712,-8120,'Split gates');
 const radius=1160+rand(90),z0=-9190+rand(130);
 for(let i=0;i<=8;i++){
  const a=i*tau/8;
  add(390+radius*(cos(a)-1),760+76*i,z0-radius*sin(a),'Spiral climb',{yaw:-a})
 }
 add(170,1440,-10450,'Summit');
 add(-610,1490,-11500,'Summit');
 add(-1960+rand(170),1460,-11970+rand(160),'Alpine pass');
 add(-3400,1310,-11700,'Alpine pass');
 add(-4850+rand(240),1120,-11140,'Crosswind');
 add(-6570,925,-10180,'Ridgeline');
 add(-8190,845,-9060,'Sky bridge');
 const west=-9260+rand(360);
 add(west,775,-7570,'Sky bridge');
 add(west-180,665,-5690,'Offshore');
 add(-8950+rand(250),530,-3950,'Chicane');
 add(-7710,415,-2800,'Chicane');
 add(-6100,345,-1960,'Half-pipe');
 add(-4570,300,-1150,'Half-pipe');
 add(-3540,224,-10,'Harbour');
 add(-2780,165,1170,'Launch ramp');
 add(-1730,430,1880,'Big air');
 add(-570,327,1660,'Breakwater');
 add(0,210,750,'Final approach');
 add(0,133,-310,'City finish',{finish:true});
 path.forEach((g,i)=>{
  const a=path[(i+path.length-1)%path.length],b=path[(i+1)%path.length];
  g.yaw??=Math.atan2(b.x-a.x,a.z-b.z);
  g.pitch??=Math.atan2(b.y-a.y,hypot(b.x-a.x,b.z-a.z));
 });
 return path
}
// Pieces are straight local frames. End faces are open, including the tube mouths.
export function structures(path){
 const list=[];
 function leg(i,kind,t=.5,fraction=1,extra={}){
  const a=path[i],b=path[i+1],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const yaw=Math.atan2(dx,-dz),pitch=Math.atan2(dy,hypot(dx,dz));
  list.push({kind,x:a.x+dx*t,y:a.y+dy*t,z:a.z+dz*t,yaw,pitch,
   length:fraction*hypot(dx,dy,dz),basis:axes(yaw,pitch),...extra})
 }
 leg(0,'deck',.52,.87);
 leg(1,'tube',.5,.8,{blue:true});
 leg(2,'fan',.52,0);
 leg(3,'tube');leg(4,'tube',.5,1,{blue:true});leg(5,'pipe',.44,.88);
 leg(10,'fan',.58,0);leg(11,'shutter');leg(12,'lift');
 for(let i=13;i<21;i++)leg(i,'rail');
 leg(23,'wind');leg(25,'wind');leg(26,'fan');
 leg(27,'deck');leg(28,'deck');
 leg(29,'shutter');leg(30,'tube',.59,.7,{blue:true});
 leg(31,'lift');leg(32,'pipe');leg(33,'pipe',.5,1,{blue:true});
 leg(34,'fan');leg(35,'deck',.53,.9);leg(36,'ramp',.35,.66);
 leg(38,'shutter',.84);
 const end=path.at(-1);
 list.push({...end,kind:'line',length:0,basis:axes(end.yaw,end.pitch)});
 for(const [i,p] of list.entries()){
  p.phase=path[1].x*.2+i*2.4;
  // Cut neighboring sections on the same bisector. Both visual surfaces
  // and collision checks use the resulting oblique end planes.
  const prev=list[i-1];
  if(prev?.kind===p.kind&&p.length&&prev.length){
   const end=at(prev,0,0,prev.length/2),start=at(p,0,0,-p.length/2);
   if(hypot(...end.map((v,k)=>v-start[k]))<.01){
    const normal=p.basis[2].map((v,k)=>v+prev.basis[2][k]);
    const slopes=part=>{
     const [x,y,z]=part.basis.map(axis=>axis.reduce((s,v,k)=>s+v*normal[k],0));
     return [-x/z,-y/z]
    };
    // On a pitched bend the two right/up frames twist relative to each
    // other. Map both profiles to their average cross section in world space.
    const profile=part=>slopes(part).map((k,i)=>part.basis[i].map((v,j)=>v+k*part.basis[2][j]));
    const left=profile(prev),right=profile(p);
    const common=left.map((axis,i)=>axis.map((v,j)=>(v+right[i][j])*.5));
    const join=part=>part.basis.map(axis=>common.map(v=>v.reduce((s,x,i)=>s+x*axis[i],0)));
    prev.exit=join(prev);p.entry=join(p)
   }
  }
  if((p.kind==='tube'||p.kind==='pipe')&&path[1].x>0)p.blue=!p.blue
 }
 return list
}
export function motion(kind,t){
 if(kind==='fan')return .84*t;
 if(kind==='lift')return -88+52*sin(t*1.07);
 if(kind==='shutter')return 95+36*sin(t*1.4);
 return 0
}
export function solid(kind,x,y,d,length,t){
 const depth=Math.abs(d),u=Math.abs(x),r=hypot(x,y);
 if(kind==='line')return depth<10&&((r>=84&&r<100)||(u<115&&y>95&&y<127)||(Math.abs(u-108)<7&&Math.abs(y)<117));
 if(kind==='fan'){
  if(depth>9)return false;
  if(r>=131&&r<=147)return true;
  const a=Math.atan2(y,x)-motion(kind,t);
  return r>=39&&r<=136&&Math.abs(sin(2*a))*r<22
 }
 if(kind==='shutter')return depth<10&&Math.abs(u-motion(kind,t))<29&&Math.abs(y)<119;
 if(kind==='lift')return depth<37&&u<115&&Math.abs(y-motion(kind,t))<14;
 if(depth>length/2+4)return false;
 if(kind==='tube'||kind==='pipe')return r>=108&&r<126&&(kind==='tube'||y<4);
 if(kind==='rail')return Math.abs(u-112)<8&&Math.abs(y+83)<8;
 if(kind==='deck'||kind==='ramp'){
  const h=y+(kind==='ramp'?70-31*(2*d/length)**2:72);
  return u<89&&((h<5&&h> -12)||(u>76&&h>=0&&h<19))
 }
 return false
}
export function joinedPoint(part,x,y,d){
 const cut=d<0?part.entry:part.exit;
 if(!cut)return [x,y,d];
 const blend=clamp(1-(part.length/2-Math.abs(d))/160,0,1);
 return [x,y,d].map((a,i)=>a+blend*(cut[i][0]*x+cut[i][1]*y-(i<2?a:0)))
}
function localPoint(part,x,y,d){
 const cut=d<0?part.entry:part.exit;
 if(!cut)return [x,y,d];
 // Invert the end profile, including the taper towards the straight.
 let u=x,v=y,w=d;
 for(let k=0;k<3;k++){
  const blend=clamp(1-(part.length/2-Math.abs(w))/160,0,1);
  const a=1+blend*(cut[0][0]-1),b=blend*cut[0][1];
  const c=blend*cut[1][0],e=1+blend*(cut[1][1]-1);
  const det=a*e-b*c;
  u=(e*x-b*y)/det;v=(a*y-c*x)/det;
  w=d-blend*(cut[2][0]*u+cut[2][1]*v)
 }
 return [u,v,w]
}
export function interact(parts,from,f,t,dt){
 const steps=Math.max(1,Math.ceil(hypot(f.x-from.x,f.y-from.y,f.z-from.z)/3));
 f.gust=0;
 for(const p of parts){
  if(p.kind==='line'&&f.gate<=f.path.length-5)continue;
  if(hypot(f.x-p.x,f.y-p.y,f.z-p.z)>p.length*.5+260)continue;
  const [x,y,d]=coords(f,p);
  if(p.kind==='wind'){
   if(Math.abs(d)<p.length*.42&&hypot(x,y)<175){
    f.gust=12+6*sin(t*2);
    f.x+=p.basis[0][0]*f.gust*dt;f.z+=p.basis[0][2]*f.gust*dt
   }
   continue
  }
  const [a,b,c]=coords(from,p);
  for(let j=1;j<=steps;j++){
   const k=j/steps;
   const u=a+(x-a)*k,v=b+(y-b)*k,depth=c+(d-c)*k;
   const [X,Y,D]=localPoint(p,u,v,depth);
   if(solid(p.kind,X,Y,D,p.length,t+(p.phase||0)-dt*(1-k)))return p.kind
  }
 }
 return null
}
// The boost corridor supplies centripetal lift through the otherwise unreachable
// vertical and inverted attitudes. Pilot input moves the jet within the corridor.
export function enterLoop(f,gate){
 const [side,rise]=coords(f,gate);
 f.loop={a:gate.arc,side,rise};
}
export function flyLoop(f,input,dt){
 const q=f.loop;
 f.throttle=clamp(f.throttle+input.throttle*.53*dt,0,1);
 f.engine+=(f.throttle-f.engine)*dt*1.6;
 f.v+=((128+f.engine*31-input.brake*22)-f.v)*dt*1.4;
 q.a=Math.min(tau+.002,q.a+dt*f.v/355);
 q.side+=(input.turn*60-q.side*.55)*dt;
 q.rise+=(input.pitch*60-q.rise*.55)*dt;
 const pt=loopPoint(q.a),[x,y,z]=at(pt,q.side,q.rise,0);
 Object.assign(f,{x,y,z,h:0,track:0,p:q.a,gamma:q.a,r:input.turn*.42,
  verticalSpeed:f.v*sin(q.a),load:cos(q.a)+f.v*f.v/(355*9.81),lowSpeed:false,stalled:false});
 return hypot(q.side,q.rise)>83
}
// Neutral-input flight director. Corrections go through the same flight surfaces
// as keys and touch. Each axis immediately yields to the pilot.
export function director(f,a,input){
 const g=f.path[f.gate],prev=f.path[(f.gate+f.path.length-1)%f.path.length];
 const vx=g.x-prev.x,vz=g.z-prev.z;
 const length=hypot(vx,vz);
 const k=f.gate===0?0:clamp(((g.x-f.x)*vx+(g.z-f.z)*vz)/length-300,0,length)/length;
 const dx=g.x-f.x-k*vx,dz=g.z-f.z-k*vz;
 const range=hypot(dx,dz),yaw=Math.atan2(dx,-dz);
 const angle=q=>Math.atan2(sin(q),cos(q));
 const aim=angle(yaw-f.track);
 const rate=aim*clamp(2*f.v/Math.max(90,range),.8,1.9);
 const bank=Math.atan(rate*f.v/9.81);
 if(!input.turn&&!input.rudder)input.turn=clamp((bank+.68*(bank-f.r)-.19*f.rollRate)/1.39,-1,1);
 const climb=Math.atan2(g.y-f.y-k*(g.y-prev.y),Math.max(20,range));
 if(!input.pitch)input.pitch=clamp((climb-f.gamma)*6-f.elevator*.9,-1,1);
 if(!input.throttle&&!input.brake){
  const speed=(f.gate>=13&&f.gate<=21||f.gate===30||f.gate===31)?126:Math.min(a.speed*.80,146);
  input.throttle=clamp((speed-f.v)*.06+.6-f.throttle,-1,1);
  if(f.v>speed+14)input.brake=clamp((f.v-speed-14)*.08,0,1)
 }
}
