// Assisted point-mass flight model. Distances are metres, time is seconds and
// all angles are radians. The profiles are game tuning, not flight manual data.
const gravity=9.81, deg=Math.PI/180;
const zeroLift=-1.6*deg, liftArc=16*deg;
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const ease=(x,target,rate,dt)=>x+(target-x)*(-Math.expm1(-rate*dt));

export function resetMotion(f){
 // track and gamma describe velocity. h and p describe the nose and guns.
 const power=f.air ? .63 : 0;
 Object.assign(f,{track:f.h,gamma:f.p,verticalSpeed:f.air?Math.sin(f.p)*f.v:0,
  throttle:power,engine:power,brake:0,rollRate:0,elevator:0,rudder:0,alpha:null,
  load:f.air?1:0,stalled:false,lowSpeed:false,rollout:false});
}

function groundStep(f,a,input,dt){
 if(!f.rolling)return;
 const steer=clamp(input.turn+(input.rudder||0)*.5,-1,1)*clamp(f.v*.016,0,1)*(.42/(1+f.v*.031));
 f.h+=steer*dt;
 f.track=f.h;
 if(f.rollout){
  f.p=ease(f.p,0,3.5,dt);
  f.engine=ease(f.engine,0,3,dt);
  f.v=Math.max(0,f.v-(5.4+f.v*f.v*.00074+input.brake*2)*dt);
  if(!f.v){
   f.p=0;f.rollout=f.rolling=false;f.engine=0;
   return 'Stopped'
  }
  return
 }
 // Start the takeoff roll at takeoff power. The pilot can back off the lever.
 const accel=f.engine*a.thrust-.36-a.thrust*(f.v/a.speed)**2;
 f.v=Math.max(0,f.v+(accel-input.brake*8)*dt);
 const rotation=clamp((f.v/a.stall-.96)*4.5,0,1);
 f.p=ease(f.p,Math.max(0,input.pitch)*rotation*12*deg,3.8,dt);
 const lift=(f.v/a.stall)**2*(f.p-zeroLift)/liftArc;
 if(f.v>=a.stall*1.12&&lift>1.04){
  f.air=true;f.rolling=false;f.alpha=f.p;f.load=lift;
  return 'Airborne'
 }
}

function airStep(f,a,input,dt){
 const rho=Math.exp(-Math.max(0,f.y)/9300);
 // Dynamic pressure normalized to the one-g stall condition.
 const capacity=rho*(f.v/a.stall)**2;
 const authority=clamp(capacity*.55,.2,1);
 const cosPath=Math.cos(f.gamma),sinPath=Math.sin(f.gamma);
 // Spring-damped ailerons: the wings roll in before the lift vector turns the jet.
 // Limit bank at low speed so there is still lift available for altitude control.
 // Reserve more lift for a simultaneous pull-up. The roll servo eases
 // the wings toward level to make the extra vertical force available.
 const reserve=1-.40*Math.max(0,f.elevator);
 const bankLimit=Math.acos(1/clamp(capacity*.94*reserve,1.03,a.limit*.8*reserve));
 const bankTarget=input.turn*bankLimit;
 const response=7.5*a.turn*authority;
 f.rollRate+=((bankTarget-f.r)*response*response-1.8*response*f.rollRate)*dt;
 f.rollRate=clamp(f.rollRate,-2.6*a.turn,2.6*a.turn);
 f.r+=f.rollRate*dt;
 const cosBank=Math.cos(f.r),sinBank=Math.sin(f.r);

 // Pitch input asks for normal acceleration. Neutral trim supports the current
 // flight path in a coordinated turn. A steep bank leaves less lift to climb.
 f.elevator=ease(f.elevator,input.pitch,10*a.turn,dt);
 const trim=cosPath/Math.max(.1,cosBank);
 const upLimit=clamp((1.13-f.gamma)/.22,0,1);
 const downLimit=clamp((1.13+f.gamma)/.22,0,1);
 const up=Math.max(0,Math.min(a.limit,capacity*.98,trim+f.v*.043*a.turn)-trim);
 // Limit negative g while steeply banked so pushing forward to descend
 // cannot reverse the turn. Level the wings for maximum pitch authority.
 const down=Math.min(trim+2.6,f.v*.031*a.turn,trim*(.49+3.2*cosBank**4));
 const demand=trim+f.elevator*(f.elevator>0?up*upLimit:down*downLimit);
 const targetAlpha=zeroLift+liftArc*clamp(demand/Math.max(.05,capacity),-.56,1.32);
 f.alpha=ease(f.alpha??targetAlpha,targetAlpha,9*a.turn*authority,dt);
 const cl=(f.alpha-zeroLift)/liftArc;
 f.stalled=cl>(f.stalled ? .91 : 1.005);
 f.lowSpeed=capacity<1.25||capacity<1.035*trim;
 // Beyond critical incidence the wing loses lift and drag rises. Unloading
 // the wing and gaining airspeed restores control without a forced reset.
 const lift=cl>1?Math.max(.32,1-(cl-1)*2.3):cl;
 f.load=clamp(capacity*lift,-2.8,a.limit);
 const normal=gravity*f.load;
 const velocity=Math.max(8,f.v);
 // Small rudder inputs give fine corrections without commanding a full bank.
 f.rudder=ease(f.rudder,input.rudder||0,5,dt);
 const side=5*f.rudder*authority;
 f.track+=(normal*sinBank+side*cosBank)/(velocity*Math.max(.28,cosPath))*dt;
 f.gamma=clamp(f.gamma+(normal*cosBank-side*sinBank-gravity*cosPath)/velocity*dt,-1.21,1.21);

 // Specific thrust and forces along the velocity vector. Climbing spends
 // kinetic energy, diving returns it, and loaded turns incur induced drag.
 const speedRatio=f.v/a.speed;
 const thrust=f.engine*a.thrust*rho**.76;
 const drag=.38+1.2*f.rudder**2+(a.thrust-.45)*rho*speedRatio**2+
  1.72*f.load**2/Math.max(.12,capacity)+Math.max(0,cl-1)*9+
  f.brake*14*rho*(f.v/150)**2+Math.max(0,speedRatio-1)**2*230;
 f.v=Math.max(8,f.v+(thrust-drag-gravity*sinPath)*dt);
 // Resolve angle of attack in the banked lift plane. The nose leads the
 // direction of travel both vertically and into a turn.
 const ca=Math.cos(f.alpha),sa=Math.sin(f.alpha);
 const cg=Math.cos(f.gamma),sg=Math.sin(f.gamma);
 f.h=f.track+Math.atan2(sa*sinBank,ca*cg-sa*sg*cosBank)+f.rudder*.044*cosBank;
 f.p=Math.asin(clamp(ca*sg+sa*cg*cosBank,-1,1));
 f.verticalSpeed=f.v*sg;
 f.y+=f.verticalSpeed*dt;
}

function touchdown(f,a){
 if(f.verticalSpeed< -5.5||f.v>1.92*a.stall||Math.abs(f.r)>.21||
    Math.abs(Math.sin(f.track))>.27||f.p<-.11)return 'Crash';
 f.y=2;f.air=false;f.rolling=f.rollout=true;f.throttle=0;
 f.h=f.track;f.r=f.rollRate=f.rudder=f.gamma=f.verticalSpeed=f.elevator=f.load=0;
 f.lowSpeed=f.stalled=false;
 return 'Touchdown'
}

export function advanceFlight(f,a,input,seconds,ground){
 // Short integration steps keep the roll damping and collision sampling
 // consistent at low frame rates and on high-refresh displays.
 const count=Math.ceil(seconds*120),dt=seconds/Math.max(1,count);
 let event;
 for(let i=0;i<count;i++){
  if(f.air||f.rolling&&!f.rollout){
   f.throttle=clamp(f.throttle+input.throttle*.53*dt,0,1);
   f.engine=ease(f.engine,f.throttle,a.spool,dt);
  }
  f.brake=ease(f.brake,input.brake,6,dt);
  if(f.air)airStep(f,a,input,dt);
  else event=groundStep(f,a,input,dt)||event;
  const travel=f.v*Math.cos(f.gamma)*dt;
  f.x+=Math.sin(f.track)*travel;f.z-=Math.cos(f.track)*travel;
  const runway=Math.abs(f.x)<37&&Math.abs(f.z)<675;
  if(f.air&&runway&&f.y<=2&&f.verticalSpeed<0){
   event=touchdown(f,a);
   if(event==='Crash')return event
  }
  if((!f.air&&!runway)||f.y<ground(f.x,f.z)+1.45||
    Math.abs(f.x)>16500||f.z< -22200||f.z>9500)return 'Crash'
 }
 return event
}
