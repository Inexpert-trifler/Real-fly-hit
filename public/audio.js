// Two shared loop beds, then the compressor, exhaust and airflow are mixed
// continuously from the flight model. Tuning values are for the game.
const profiles=[
 //                            rate    fan Hz  whine   jet   twin beat  reheat
 {name:'F-14 Tomcat',        rate:.94, fan:124, tone:.93, jet:1.05, beat:2.1, hot:1},
 {name:'Su-34',              rate:.84, fan:103, tone:.80, jet:1.12, beat:1.4, hot:.82},
 {name:'L-39ZA Albatros',    rate:1.24,fan:174, tone:1.3, jet:.65,  beat:0,   hot:0},
 {name:'Su-24M',             rate:.89, fan:142, tone:1.1, jet:1.08, beat:3.5, hot:.88},
 {name:'Su-57',              rate:1.04,fan:117, tone:.78, jet:1,    beat:1.1, hot:1.12},
 {name:'AJ37 Viggen',        rate:.97, fan:155, tone:1.2, jet:.96,  beat:0,   hot:1.06},
 {name:'MiG-29',             rate:1.12,fan:136, tone:1.0, jet:1.04, beat:2.7, hot:.98},
 {name:'KX-8 Kestrel',       rate:1.18,fan:161,tone:1.14,jet:.88,beat:2.2,hot:1.02}
];
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));

// Rates and gains are independent: cutting power in a dive should leave
// the rush of air intact. The engine's spool lag is already modeled in flight.js.
export function soundState(f){
 const profile=profiles[f.plane];
 const power=clamp(f.engine),rpm=Math.sqrt(power);
 const cockpit=f.view===2,far=f.view===1,nose=f.view===3;
 const reheat=clamp((power-.87)/.13)*profile.hot;
 const speed=clamp(f.v/235,0,1.35);
 const spool=clamp((f.throttle??power)-power);
 const wind=speed**1.35*(f.air?1:.65);
 const load=clamp((Math.abs(f.load)-1)/6);
 const buffet=clamp(f.brake*.72+load*.54+(f.stalled?1:0));
 const turbine=profile.fan*(.68+rpm*.72);
 return {
  profile, turbine, power,
  idleRate:profile.rate*(.84+.53*rpm),
  jetRate:profile.rate*(.58+.49*rpm+.07*reheat),
  idle:.225-.12*power,
  exhaust:profile.jet*(.03+.53*power**1.22+.13*reheat),
  core:profile.tone*(.019+.017*rpm+.024*spool)*(1-.32*power),
  engineGain:cockpit ? .45:far ? .68:nose ? .58:1,
  filter:cockpit?720:far?5800:nose?3200:11200,
  cabin:cockpit ? .018+.022*rpm:0,
  airGain:wind*(cockpit ? .68:far ? .63:nose?1.32:1),
  airCut:cockpit?720+720*speed:1200+2300*speed,
  buffet:wind*(.31+buffet*1.22),
  reheat, cockpit, live:!(f.downUntil||f.finished||f.awaiting)
 }
}

// The relative velocities use the path vector, not where the guns point.
function radialSpeed(p,x,y,z){
 const pitch=p.gamma??p.p??0,heading=p.track??p.h??0;
 return (p.v||0)*(Math.cos(pitch)*(x*Math.sin(heading)-z*Math.cos(heading))+y*Math.sin(pitch))
}
export function passBy(f,p){
 const dx=p.x-f.x,dy=p.y-f.y,dz=p.z-f.z;
 const d=Math.max(1,Math.hypot(dx,dy,dz)),x=dx/d,y=dy/d,z=dz/d;
 const closing=radialSpeed(f,x,y,z)-radialSpeed(p,x,y,z);
 const side=x*Math.cos(f.h)+z*Math.sin(f.h);
 const rpm=Math.sqrt(clamp(p.engine??(p.air ? .7 : 0)));
 const profile=profiles[p.plane];
 return {
  pan:clamp(side,-1,1),distance:d,
  rate:profile.rate*(.64+.4*rpm)*clamp(343/(343-clamp(closing,-200,150)),.7,1.52),
  gain:profile.jet*(.095+.58*rpm)*clamp(1-d/850)**2/(1+d/67)
 }
}

function gain(ctx,output,value=0){
 const node=ctx.createGain();node.gain.value=value;node.connect(output);return node
}
function filter(ctx,output,type,frequency,q=.7){
 const node=ctx.createBiquadFilter();
 node.type=type;node.frequency.value=frequency;node.Q.value=q;node.connect(output);return node
}
const lastTarget=new WeakMap();
function target(param,value,t,lag=.055){
 // Avoid scheduling duplicate automation while cruising at a steady setting.
 if(lastTarget.get(param)===value)return;
 lastTarget.set(param,value);
 param.setTargetAtTime(value,t,lag)
}
export function randomBed(ctx){
 // Stereo turbulence has no fixed pitch. Unequal modulation rates keep
 // the buffeting independent of the engine rotation.
 const rate=24000,b=ctx.createBuffer(2,rate*5.37,rate);
 for(let ch=0;ch<2;ch++){
  const data=b.getChannelData(ch);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 }
 return b
}
async function decode(ctx,file){
 const response=await fetch('/audio/'+file+'.wav');
 if(!response.ok)throw Error('Missing '+file+' loop');
 const bytes=await response.arrayBuffer();
 return new Promise((ok,fail)=>ctx.decodeAudioData(bytes,ok,fail))
}
export async function loadBeds(ctx){
 const [idle,exhaust]=await Promise.all([decode(ctx,'idle'),decode(ctx,'exhaust')]);
 return {idle,exhaust}
}

// One graph per audible flight. Every continuous source starts just once,
// even when the player changes view or holds the throttle between frames.
export class FlightMix{
 constructor(ctx,noise){
  this.ctx=ctx;this.noise=noise;this.sources=[];this.passes=[];
  const limiter=ctx.createDynamicsCompressor();
  limiter.threshold.value=-11;limiter.knee.value=9;limiter.ratio.value=9;
  limiter.attack.value=.003;limiter.release.value=.19;
  this.master=gain(ctx,ctx.destination);
  limiter.connect(this.master);
  this.bus=gain(ctx,limiter);
  this.engine=gain(ctx,this.bus);
  this.muffle=filter(ctx,this.engine,'lowpass',11000);
  this.idle=gain(ctx,this.muffle);this.exhaust=gain(ctx,this.muffle);
  this.fan=gain(ctx,this.muffle);
  this.buzz=gain(ctx,this.muffle);
  this.cabin=gain(ctx,this.bus);
  // A filtered mechanical vibration transmits through the cockpit structure.
  this.cabinBody=filter(ctx,this.cabin,'bandpass',145,2.2);
  this.world=filter(ctx,limiter,'lowpass',12000);
  this.effects=gain(ctx,this.world,.9);
  this.rivals=gain(ctx,this.world,.9);
  this.air=gain(ctx,this.bus);
  this.airCut=filter(ctx,this.air,'lowpass',4000);
  const airHigh=filter(ctx,this.airCut,'highpass',260);
  this.lowAir=gain(ctx,this.bus);
  const low=filter(ctx,this.lowAir,'bandpass',83,.85);
  const roar=filter(ctx,this.buzz,'lowpass',840);
  this.plume=gain(ctx,this.muffle);
  const pressure=filter(ctx,this.plume,'lowpass',270,.4);
  this.loop(noise,pressure,2.81,1.19);
  // Broadband, irregular pressure pulses at high power.
  const pulses=gain(ctx,this.plume.gain);
  this.loop(noise,filter(ctx,pulses,'lowpass',28),.3);
  this.pulses=pulses;
  const tone=filter(ctx,this.fan,'bandpass',1700,5);
  this.whistle=tone;
  this.loop(noise,airHigh,0);
  this.loop(noise,low,.9,1.1);
  this.loop(noise,roar,2.1,.91);
  this.loop(noise,tone,1.45);
  this.loop(noise,this.cabinBody,3.18);
  // Low-level rotor harmonics and slightly mismatched twin-engine whine.
  const wave=ctx.createPeriodicWave(new Float32Array(9),
   Float32Array.of(0,.43,.19,.11,.08,.16,.08,.48,.13));
  this.rotor=gain(ctx,this.muffle);
  this.twin=gain(ctx,this.muffle);
  this.shaft=this.osc(this.rotor,wave);
  this.second=this.osc(this.twin,wave);
  this.hiss=gain(ctx,this.bus);
  this.loop(noise,filter(ctx,this.hiss,'bandpass',1850,1.6),3.8);
  this.flutter=gain(ctx,this.air.gain);
  this.osc(this.flutter).frequency.value=.38;
  target(this.master.gain,.78,ctx.currentTime,.055)
 }
 loop(buffer,output,offset=0,rate=1){
  const src=this.ctx.createBufferSource();
  src.buffer=buffer;src.loop=true;src.playbackRate.value=rate;
  src.connect(output);src.start(this.ctx.currentTime,offset);
  this.sources.push(src);return src
 }
 osc(output,wave){
  const osc=this.ctx.createOscillator();
  if(wave)osc.setPeriodicWave(wave);
  osc.connect(output);osc.start();this.sources.push(osc);return osc
 }
 attach(beds){
  if(this.beds||this.stopped)return;
  this.beds=beds;
  this.idleSource=this.loop(beds.idle,this.idle);
  this.jetSource=this.loop(beds.exhaust,this.exhaust)
 }
 update(f,planes=[],t=this.ctx.currentTime){
  if(this.stopped)return;
  const s=soundState(f);
  target(this.bus.gain,s.live?1:0,t,.075);
  target(this.engine.gain,s.engineGain,t,.085);
  target(this.muffle.frequency,s.filter,t,.05);
  target(this.world.frequency,s.cockpit?1550:12000,t,.05);
  target(this.effects.gain,s.cockpit ? .59:.94,t);
  target(this.rivals.gain,s.cockpit ? .34:.95,t);
  if(this.beds){
   target(this.idleSource.playbackRate,s.idleRate,t);
   target(this.jetSource.playbackRate,s.jetRate,t);
   target(this.idle.gain,s.idle,t);
   target(this.exhaust.gain,s.exhaust,t)
  }
  target(this.shaft.frequency,s.turbine,t);
  target(this.second.frequency,s.turbine+s.profile.beat,t);
  target(this.rotor.gain,s.core,t);
  target(this.twin.gain,s.profile.beat?s.core*.59:0,t);
  target(this.whistle.frequency,s.turbine*7.4,t);
  target(this.fan.gain,s.core*4.3,t);
  target(this.plume.gain,.52*s.reheat,t);
  target(this.pulses.gain,8.5*s.reheat,t);
  target(this.buzz.gain,(this.beds ? .035:.15)+s.power*(this.beds ? .10:.42)+.06*s.reheat,t);
  target(this.cabin.gain,s.cabin*6,t);
  target(this.cabinBody.frequency,s.turbine*.93,t);
  target(this.airCut.frequency,s.airCut,t);
  target(this.air.gain,.115*s.airGain,t);
  target(this.flutter.gain,.018*s.airGain,t);
  target(this.lowAir.gain,s.buffet*.64,t);
  target(this.hiss.gain,s.cockpit ? .012+.021*s.airGain:.013*s.reheat,t);
  if(this.beds&&(planes.length||this.passes.length))this.updatePasses(f,planes,t)
 }
 updatePasses(f,planes,t){
  const nearby=planes.map(p=>passBy(f,p)).filter(p=>p.distance<850)
   .sort((a,b)=>a.distance-b.distance).slice(0,2);
  while(this.passes.length<nearby.length){
   const pan=this.ctx.createStereoPanner?.();
   if(pan)pan.connect(this.rivals);
   const amp=gain(this.ctx,pan||this.rivals);
   const src=this.loop(this.beds.exhaust,amp,1+this.passes.length);
   this.passes.push({amp,src,pan})
  }
  this.passes.forEach(({amp,src,pan},i)=>{
   const jet=nearby[i];
   target(amp.gain,jet?.gain||0,t,.08);
   if(!jet)return;
   if(pan)target(pan.pan,jet.pan,t);
   target(src.playbackRate,jet.rate,t)
  })
 }
 play(kind,distance=0){
  if(this.stopped)return;
  const ctx=this.ctx,t=ctx.currentTime,big=kind==='blast';
  const amp=gain(ctx,this.effects);
  const tone=filter(ctx,amp,'lowpass',big?1150:3900);
  tone.frequency.setValueAtTime(big?1150:3900,t);
  tone.frequency.exponentialRampToValueAtTime(80,t+(big ? .76:.11));
  amp.gain.setValueAtTime((big ? .85:.26)/(1+distance/180),t);
  amp.gain.exponentialRampToValueAtTime(.001,t+(big ? .98:.15));
  const source=ctx.createBufferSource();source.buffer=this.noise;
  source.connect(tone);source.start(t,Math.random()*3.9,big?1:.16)
 }
 stop(){
  if(this.stopped)return;
  this.stopped=true;
  const t=this.ctx.currentTime;
  target(this.master.gain,0,t,.014);
  for(const src of this.sources)src.stop(t+.09);
  this.sources[0].onended=()=>this.master.disconnect()
 }
}

// The context is unlocked by a pilot gesture, including the lobby's Create
// and Join buttons. The server can then begin a race asynchronously.
export class FlightAudio{
 constructor(){
  this.enabled=true;
  try{this.enabled=localStorage.getItem('skyline-muted')!=='yes'}catch{}
 }
 unlock(){
  if(!this.enabled)return;
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Context){this.enabled=false;return}
  try{
   this.context??=new Context();
   if(this.context.state!=='running')this.context.resume().catch(()=>{});
  }catch{this.enabled=false}
 }
 start(){
  this.stop();
  this.unlock();
  if(!this.enabled||globalThis.document?.hidden)return;
  try{
   this.noise??=randomBed(this.context);
   this.mix=new FlightMix(this.context,this.noise);
   this.lastUpdate=-1;
   if(this.beds)this.mix.attach(this.beds);
   else if(!this.loading){
    this.loading=loadBeds(this.context).then(beds=>{
     this.beds=beds;this.mix?.attach(beds)
    }).catch(error=>{
     this.loading=null;console.warn('Jet samples unavailable, using live layers',error)
    })
   }
  }catch(error){
   console.warn('Flight audio unavailable',error);
   this.stop();this.enabled=false
  }
 }
 update(f,targets){
  if(!this.mix)return;
  const t=this.context.currentTime;
  if(t-this.lastUpdate<1/30)return;
  this.lastUpdate=t;
  this.mix.update(f,targets,t)
 }
 play(kind,distance){this.mix?.play(kind,distance)}
 stop(){this.mix?.stop();this.mix=null}
 toggle(){
  this.enabled=!this.enabled;
  if(this.enabled)this.start();else this.stop();
  try{localStorage.setItem('skyline-muted',this.enabled?'no':'yes')}catch{}
 }
}
export const audio=new FlightAudio();
