import {stuntCourse,structures,interact,enterLoop,flyLoop,coords,director} from './circuit.js';
import {stuntRenderer} from './stunts.js';
import {resetMotion,advanceFlight} from './flight.js';
import {camera,views} from './camera.js';
import {radar} from './radar.js';
import {formation,syncDelay} from './formation.js';
import {audio,newBattle,syncBattle,rivals,receiveMotion,battleStep} from './battle.js';
import {instruments,status} from './instruments.js';
import {aircraft,course,distance,bearing,crosses,respawn,runwaySlot,laps} from './shared.js';
import {Renderer,ring,transform} from './render.js';
import {airport,loadIsland} from './island.js';
import {loadSky,uploadDistant} from './sky.js';
const $=id=>document.getElementById(id), show=(el,on=true)=>el.classList.toggle('hidden',!on);
let selected=0,flight=null,room=null,latest=null,network=null,modalKind='',keys=new Set(),last=0,drag=null,mouse=[0,0],renderer,scene,gateModel,previewGate;
let quality='auto';try{quality=localStorage.getItem('skyline-quality')||'auto'}catch{}
const smallDevice=matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4||(navigator.deviceMemory&&navigator.deviceMemory<=4);
const low=quality==='low'||(quality==='auto'&&smallDevice);
const loaded=new Map();
let island,drawRadar,trackScene,showcase,distant=[],manifest=[],generation=0;
const world=$('world');
function ready(ok){$('race').disabled=$('solo').disabled=$('multiplayer').disabled=!ok;$('status').textContent=ok?'FLIGHT SYSTEMS ONLINE':'LOADING ISLAND'}
function message(text,retry){
 const el=$('fatal');
 el.textContent=text;
 if(retry){
  const button=document.createElement('button');
  button.className='secondary';button.textContent='Retry';button.onclick=retry;
  el.append(button)
 }
 show(el)
}
async function graphics(){
 const id=++generation;
 ready(false);show($('fatal'),false);
 loaded.clear();island=renderer=null;distant=[];
 try{
  const engine=new Renderer(world,low);
  try{engine.light=localStorage.getItem('skyline-light')||'cycle'}catch{}
  const runway=engine.upload(airport()),gate=engine.upload(ring()),preview=engine.upload(ring(false));
  const track=stuntRenderer(engine);
  const path=stuntCourse(42);showcase={path,parts:structures(path)};
  renderer=engine;scene=runway;gateModel=gate;previewGate=preview;trackScene=track;
  fetch('/models/distant.bin').then(r=>{if(!r.ok)throw Error('Distant fleet missing');return r.arrayBuffer()}).then(bytes=>{
   if(id===generation)distant=uploadDistant(bytes,engine)
  }).catch(err=>console.warn('Distant aircraft unavailable',err));
  if(!manifest.length)fetch('/models/manifest.json').then(r=>r.json()).then(entries=>{
   if(id===generation){manifest=entries;warmSelected()}
  }).catch(err=>console.warn('Aircraft manifest unavailable',err));
  else warmSelected();
  const map=await loadIsland(engine);
  if(id!==generation)return;
  if(!drawRadar)drawRadar=radar($('radar'),map.grid);
  island=map;
  ready(true);show($('fatal'),false);
  if(!flight&&!room&&invitation()&&!modalKind)$('multiplayer').click()
 }catch(e){
  if(id!==generation)return;
  console.error(e);
  message('Unable to load flight graphics. Check the connection and WebGL support. ',()=>location.reload())
 }
}
world.addEventListener('webglcontextlost',event=>{
 event.preventDefault();generation++;renderer=island=null;
 ready(false);audio.stop();keys.clear();mouse=[0,0];drag=null;
 if(flight)flight.firing=flight.queued=false;
 message('Restoring flight graphics… ',()=>location.reload())
});
world.addEventListener('webglcontextrestored',async()=>{
 await graphics();
 if(island&&flight&&!flight.finished)restoreSound()
});
graphics();
for(const id of ['stunt','classic'])$(id).onclick=()=>{
 for(const name of ['stunt','classic'])$(name).setAttribute('aria-pressed',String(name===id));
 $('gateCount').textContent=id==='stunt'?stuntCourse(0).length:8;
 document.querySelector('.hero p').textContent=id==='stunt'?'Thread the towers, fly the vertical loop and race back across the archipelago.':'Race through eight gates on a new route over the island.'
};
function warmSelected(){
 if(!manifest[selected])return;
 ensureModel(selected,'low');
 if(!low)ensureModel(selected,'high');
}
function trimAircraft(){
 if(!renderer)return;
 const keep=new Set([manifest[selected]?.slug+'-low',manifest[selected]?.slug+'-high']);
 if(room&&latest)for(const p of latest.players)if(p.id!==room.playerId)keep.add(manifest[p.plane]?.slug+'-low');
 if(flight?.practice)keep.add(manifest[selected===2?0:2]?.slug+'-low');
 const spare=[...loaded].filter(([key,m])=>m&&!keep.has(key));
 while(spare.length>(low?0:1)){
  const [key,model]=spare.shift(),textures=new Set();
  for(const part of model.parts){
   renderer.gl.deleteBuffer(part.b);renderer.gl.deleteBuffer(part.ib);
   if(part.texture)textures.add(part.texture)
  }
  for(const t of textures)renderer.gl.deleteTexture(t);
  loaded.delete(key)
 }
}
function ensureModel(i,detail){
 let slug=manifest[i]?.slug;if(!slug||!renderer)return null;
 let key=slug+'-'+detail;
 if(!loaded.has(key)){
  loaded.set(key,null);
  const id=generation;
  loadSky('/models/'+key+'.sky',renderer).then(m=>{
   if(id===generation){loaded.set(key,m);trimAircraft()}
  }).catch(e=>{
   if(id!==generation)return;
   console.warn('Aircraft load failed',key,e);
   setTimeout(()=>{if(id===generation)loaded.delete(key)},10000)
  });
 }
 return loaded.get(key)||null
}
function silhouette(i){
 let slugs=['f14','su34','l39','su24','su57','viggen','mig29','kx8'];
 return `<img class="aircraft-thumb" src="/models/${slugs[i]}.webp" alt="" loading="lazy">`;
}
function cards(){
 $('cards').innerHTML=aircraft.map((a,i)=>`<button class="card ${i===selected?'selected':''}" data-index="${i}" aria-pressed="${i===selected}"><span class="num">0${i+1}</span>${silhouette(i)}<strong>${a.name}</strong><small>${a.type}</small></button>`).join('');
 $('count').textContent=`0${selected+1} / 0${aircraft.length}`;$('tagname').textContent=aircraft[selected].name;
 let active=$('cards').querySelector('.selected'),strip=$('cards');
 if(active&&strip.scrollWidth>strip.clientWidth)strip.scrollLeft=active.offsetLeft-strip.offsetLeft-(strip.clientWidth-active.offsetWidth)/2;
 $('cards').querySelectorAll('button').forEach(b=>b.onclick=()=>{selected=Number(b.dataset.index);warmSelected();trimAircraft();cards()});
}cards();
function openModal(kind,html){modalKind=kind;$('panelbody').innerHTML=html;show($('modal'));$('close').style.display=['lobby','result'].includes(kind)?'none':''}
function closeModal(){show($('modal'),false);modalKind=''}
$('close').onclick=closeModal;$('modal').onclick=e=>{if(e.target===$('modal')&&!['lobby','result'].includes(modalKind))closeModal()};
$('graphics').onclick=()=>{openModal('graphics',`<div class="eyebrow">DISPLAY SETTINGS</div><h2>Graphics quality</h2><p>Auto selects a lighter scene and aircraft detail on touch and lower-power devices.</p><label for="quality">Quality preset</label><select id="quality"><option value="auto">Auto</option><option value="high">High detail</option><option value="low">Performance</option></select><label for="light">Lighting</label><select id="light"><option value="cycle">Day and night cycle</option><option value="day">Day</option><option value="sunset">Sunset</option><option value="night">Night</option></select><div class="row"><button class="primary" id="applyQuality">Apply and reload</button></div>`);$('light').value=renderer?.light||'cycle';$('quality').value=quality};
$('help').onclick=()=>openModal('help',`<div class="eyebrow">FLIGHT MANUAL</div><h2>Flight controls</h2><div class="controlslist"><b>G / Assist</b><span>Stunt steering assist when controls are released. Steer within the guided vertical loop.</span><b>Space</b><span>Set takeoff power</span><b>W / S</b><span>Pull up / push down</span><b>A / D</b><span>Bank left / right</span><b>Q / E</b><span>Fine rudder left / right</span><b>Shift / X</b><span>Set more / less power</span><b>B</b><span>Hold speed brake</span><b>Mouse drag</b><span>Steer while holding</span><b>R</b><span>Respawn at last gate</span><b>C</b><span>Chase, long chase, cockpit, nose</span><b>M</b><span>Zoom the radar</span><b>F</b><span>Hold to fire while airborne</span><b>T</b><span>Practice drone in free flight</span></div><p>Hold W during takeoff. Release it once the cyan flight-path marker points toward the gate. The marker shows where you’re moving. The white sight shows where the guns point.</p><p>Use the blue preview to plan your next turn. Level the wings to climb or descend faster. Hold B to slow down before tight gates. If you stall, level the wings, lower the nose and add power. Pull up gently once speed returns.</p><p>Four hits knock down a rival. A short shield protects you on respawn until you fire. Use the speaker to mute or restore engines, wind and combat sounds. The cockpit muffles outside noise. Fly through the gold ring toward the blue preview. R returns you to the last cleared gate, or the runway before gate one.</p><small>Adapted terrain and lighting from <a href="https://sketchfab.com/3d-models/map-gta-5-detailed-8d38ade4513e4ea9aa61f10256826459" target="_blank" rel="noopener">Map_gta_5_detailed by FrontSphynx553</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></small>`);
$('race').onclick=()=>startFlight(true);
$('solo').onclick=()=>startFlight(false);
function invitation(){
 const code=new URLSearchParams(location.hash.slice(1)).get('room')?.toUpperCase();
 return /^[0-9A-F]{6}$/.test(code||'')?code:''
}
function inviteLink(code){
 const url=new URL(location.pathname,location.origin);
 url.hash='room='+code;
 return url.href
}
window.addEventListener('hashchange',()=>{
 if(island&&invitation()&&!room&&!flight&&!modalKind)$('multiplayer').click()
});
$('multiplayer').onclick=()=>{
 const invite=invitation();
 openModal('join',`<div class="eyebrow">NETWORK FLIGHT · 2–5 PILOTS</div>
  <h2>${invite?'Join the race':'Multiplayer hangar'}</h2>
  <p>${invite?'Choose a jet and join your friends.':'Create a room and send your friends the invite link, or enter a code to join.'}</p>
  <label for="pilot">Pilot name</label><input id="pilot" maxlength="18" placeholder="Pilot" autocomplete="nickname">
  <label for="jetSelect">Aircraft</label><select id="jetSelect">${aircraft.map((a,i)=>`<option value="${i}">${a.name}</option>`).join('')}</select>
  <label for="code">Room code</label><input id="code" maxlength="6" placeholder="ABC123" autocomplete="off" style="text-transform:uppercase">
  <label class="direct-option"><input type="checkbox" id="direct" checked> Direct flight updates</label>
  <small>Uses WebRTC and Google STUN. Your network address may be visible to room members. Turn off for server updates only.</small>
  <div class="row"><button class="${invite?'secondary':'primary'}" id="create">Create room</button><button class="${invite?'primary':'secondary'}" id="join">Join room</button></div>
  <p class="error" role="alert" id="err"></p>`);
 $('code').value=invite;
 $('jetSelect').value=selected;
 $('jetSelect').onchange=()=>{selected=Number($('jetSelect').value);warmSelected();trimAircraft();cards()}
};
async function api(action,body){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const res=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({...body,action})});
  const data=await res.json();
  if(!res.ok)throw Object.assign(Error(data.error||'Network error'),{budget:data.budget});
  return data
 }finally{clearTimeout(timer)}
}
$('panelbody').addEventListener('click',async e=>{
 let id=e.target.closest('button')?.id;
 if(id==='create'||id==='join'){
 audio.unlock();
 let name=$('pilot').value.trim()||'Pilot',code=$('code').value.trim().toUpperCase();
 if(id==='join'&&!/^[A-F0-9]{6}$/.test(code)){$('err').textContent='Enter a six-character room code.';return}
 const panel=$('err');
 $('join').disabled=$('create').disabled=$('jetSelect').disabled=true;
 panel.textContent='';
 try{
  const direct=$('direct').checked&&typeof RTCPeerConnection==='function';
  const r=await api(id,{direct,name,code,plane:selected,stunt:$('stunt').getAttribute('aria-pressed')==='true'});
  if(modalKind!=='join'||panel!==$('err')){await api('leave',r);return}
  if(invitation())history.replaceState(null,'',location.pathname+location.search);
  room={...r,direct};connect()
 }catch(err){
  if(panel===$('err')){panel.textContent=err.message;$('join').disabled=$('create').disabled=$('jetSelect').disabled=false}
 }
 }
 if(id==='copyInvite'&&room){
  const button=$('copyInvite'),link=inviteLink(room.code);
  try{
   await navigator.clipboard.writeText(link);
   button.textContent='Link copied';
   setTimeout(()=>button.textContent='Copy invite link',2500)
  }catch{
   const field=$('inviteUrl');
   if(field){field.value=link;show(field);field.select()}
  }
 }
 if(id==='startRace'&&room){
  $('startRace').disabled=true;
  try{const session=room;await api('start',session);if(room===session)network.urgent=true}catch(err){if($('lobbyErr'))$('lobbyErr').textContent=err.message}
 }
 if(id==='leaveRoom')leaveRoom();
 if(id==='applyQuality'){try{localStorage.setItem('skyline-light',$('light').value);localStorage.setItem('skyline-quality',$('quality').value)}catch{}location.reload()}
});
function connect(){
 openModal('lobby',`<div class="eyebrow">ROOM LOBBY</div><h2>Ready for departure</h2><div class="invite"><div class="roomcode">${room.code}</div><button class="secondary" id="copyInvite">Copy invite link</button></div><input id="inviteUrl" class="hidden" aria-label="Room invite link" readonly><p id="lobbyHelp">Share the link or room code before takeoff.</p><ul class="players" id="players"></ul><div class="row"><button class="primary" id="startRace" disabled>Start race</button><button class="secondary" id="leaveRoom">Leave</button></div><p class="error" id="lobbyErr"></p>`);
 const session=room;
 const net=network={busy:false,last:-Infinity,failures:0,retry:0,urgent:true,conserve:!!session.conserve};
 if(session.direct)net.mesh=formation(session.playerId,(id,frame,t)=>{
  if(room===session&&flight)receiveMotion(flight,id,frame,t)
 },()=>{net.urgent=true});
 net.timer=setInterval(()=>pollRoom(session,net),40);
 pollRoom(session,net)
}
async function pollRoom(session,net){
 const t=performance.now(),f=flight;
 if(room!==session||net.busy||net.retry>t)return;
 const others=latest?.players.filter(p=>p.id!==session.playerId&&!p.finished)||[];
 const direct=others.every(p=>net.mesh?.live(p.id,f?t:undefined));
 const fire=!!(f?.air&&!f.downUntil&&(f.queued||f.firing)&&!f.finished&&!f.awaiting);
 const delay=syncDelay({lobby:!f,alone:!others.length,conserve:net.conserve,direct,finished:f?.finished,
  combat:fire||t<f?.incoming||t<f?.combatUntil,events:f?.passes.length||f?.refresh,aimed:t<f?.aimedAt,
  signaling:net.mesh?.pending(),hidden:document.hidden});
 if(!net.urgent&&t-net.last<delay)return;
 net.busy=true;net.urgent=false;net.last=t;
 const sent=net.mesh?.outgoing();
 const pos=f&&!f.downUntil?{x:f.x,y:f.y,z:f.z}:undefined;
 if(fire){f.queued=false;f.combatUntil=t+900}
 if(f)f.refresh=false;
 try{
  const data=await api('sync',{...session,...sent,pos,h:f?.h,p:f?.p,r:f?.r,v:f?.v,engine:f?.engine,
   track:f?.track,gamma:f?.gamma,air:f?.air,life:f?.life,fire,passes:f?.passes.slice(0,12)});
  if(room!==session)return;
  net.failures=0;net.conserve=!!data.conserve;
  net.mesh?.sync(data,sent);
  data.latency=Math.min(500,(performance.now()-t)/2);
  latest=data;
  // Avoid unpacking several rival models at once on the runway.
  if(!f&&(!low||!distant.length)){
   const pending=data.players.find(p=>p.id!==session.playerId&&manifest[p.plane]&&!loaded.has(manifest[p.plane].slug+'-low'));
   if(pending)ensureModel(pending.plane,'low')
  }
  if(data.phase==='lobby')renderLobby();
  else{
   if(!flight){closeModal();startFlight(true)}
   const me=data.players.find(p=>p.id===session.playerId);
   if(me){
    syncBattle(flight,data,me,performance.now(),notice);
    flight.passes=flight.passes.filter(e=>e.number>=me.lap*flight.path.length+me.gate);
    if(me.finished)finish(me.finished)
   }
  }
 }catch(err){
  if(room!==session)return;
  if(err.budget||/expired|not found/i.test(err.message)){
   const budget=err.budget;
   exitFlight(!budget);
   openModal('error',budget?'<h2>Multiplayer paused</h2><p>The monthly free room budget has been reached. Solo races and free flight are available.</p>':
    '<h2>Room disconnected</h2><p>Your room session expired. Please create or join a room again.</p>');
   return
  }
  net.retry=performance.now()+Math.min(6000,500*2**net.failures++);
  if(fire&&flight===f&&f.air&&!f.downUntil)f.queued=true;
  if(flight===f&&f)f.refresh=true;
  if(modalKind==='lobby'&&$('lobbyErr'))$('lobbyErr').textContent='Connection interrupted. Retrying…';
 }finally{net.busy=false}
}
function renderLobby(){
 if(modalKind!=='lobby')return;
 $('panelbody').querySelector('h2').textContent=latest.stunt?'Stunt circuit':'Classic race';
 $('lobbyHelp').textContent=latest.players.length+' / 5 pilots · '+(latest.players.length===1?'Invite a friend to start':latest.host===room.playerId?'Start when everyone has joined':'Waiting for the host');
 if($('lobbyErr').textContent.startsWith('Connection interrupted'))$('lobbyErr').textContent='';
 $('players').replaceChildren(...latest.players.map(p=>{let li=document.createElement('li');li.textContent='●  '+p.name+' · '+aircraft[p.plane].name+(p.id===latest.host?' · Host':'');
 if(p.id!==room.playerId){const tag=document.createElement('small');tag.className='peer-tag';tag.textContent=network.mesh?.live(p.id)?'DIRECT':'SERVER';li.append(tag)}
 return li}));
 $('startRace').disabled=latest.host!==room.playerId||latest.players.length<2;
 $('startRace').textContent=latest.host===room.playerId?'Start race':'Waiting for host';
}
async function leaveRoom(send=true){
 const old=room;
 clearInterval(network?.timer);network?.mesh?.close();network=null;room=null;latest=null;trimAircraft();closeModal();
 if(old&&send)try{await api('leave',old)}catch{}
}
function resetPlane(report=true){
 if(!flight||flight.finished||flight.awaiting||flight.downUntil)return;
 const f=flight,spawn=respawn(f.path,f.gate,f.lap);
 if(room&&!spawn.air)Object.assign(spawn,runwaySlot(f.slot));
 f.resetId=(f.resetId||0)+1;f.refresh=true;
 Object.assign(f,spawn,{drone:null,queued:false,firing:false,vapor:[]});
 resetMotion(f);
 f.loop=null;f.missed=0;f.gust=0;f.impact=0;f.flash=0;
 const lastGate=f.path?.[f.gate-1];
 if(f.stunt&&lastGate?.arc>=0&&lastGate.arc<2*Math.PI)enterLoop(f,lastGate);
 keys.clear();mouse=[0,0];drag=null;
 if(report)notice(spawn.air?'Respawned at gate '+(f.gate||f.path.length):'Back on runway')
}
function startFlight(race){
 const seed=room?latest.seed:crypto.getRandomValues(new Uint32Array(1))[0];
 const start=performance.now()+(race?(room?latest.start-latest.now-(latest.latency||0):3000):0);
 const stunt=race&&(room?latest.stunt:$('stunt').getAttribute?.('aria-pressed')==='true');
 const path=race?(stunt?stuntCourse(seed):course(seed)):null;
 flight={race,start,path,stunt,slot:room?latest.players.findIndex(p=>p.id===room.playerId):0,parts:stunt?structures(path):[],assist:false,passes:[],gate:0,lap:0,finished:false,notice:'',noticeUntil:0,
  plane:selected,view:0,wide:false,online:!!room,...newBattle()};
 resetPlane(false);document.body.classList.add('flying');show($('hud'));
 show($('director'),!!stunt);$('director').setAttribute('aria-pressed','false');
 $('sector').textContent='';$('total').textContent=path?.length||0;
 show($('standing'),race);show($('nav'),race);show($('practice'),!race);
 $('splits').innerHTML=race?'<i></i>'.repeat(flight.path.length):'';
 $('callsign').textContent=aircraft[selected].name;
 $('mode').textContent=race?(room?'AIR RACE':'SOLO RACE'):'FREE FLIGHT';
 $('viewName').textContent=views[0];
 $('practice').setAttribute('aria-pressed','false');
 audio.start();syncSpeaker();
 $('mapScale').textContent='1.25 KM';
 closeModal()
}
function finish(ms){
 if(!flight||flight.finished)return;
 flight.finished=true;flight.awaiting=false;audio.stop();
 const place=room?latest.players.filter(p=>p.finished&&p.finished<ms).length+1:null;
 openModal('result',`<div class="eyebrow">RACE COMPLETE</div><h2>${place?'Finished #'+place:'Finish line crossed'}</h2><p>Three laps in ${(ms/1000).toFixed(2)} seconds${room?' · '+flight.kills+' knockdowns':''}</p><div class="row">${room?'':'<button class="primary" id="again">New course</button>'}<button class="secondary" id="resultExit">Return to hangar</button></div>`);
 $('resultExit').onclick=exitFlight;if(!room)$('again').onclick=()=>startFlight(true)
}
function checkGate(f,from){
 if(!f.race||!f.air||f.awaiting||!crosses(from,f,f.path,f.gate))return;
 if(f.stunt){
  const g=f.path[f.gate];
  f.sparkTime=performance.now();f.missed=0;
  if(g.arc===0)enterLoop(f,g);
  if(g.arc===2*Math.PI){
   f.loop=null;f.p=f.gamma=f.h=f.track=f.r=f.rollRate=f.verticalSpeed=0;f.alpha=null
  }
 }
 const number=f.lap*f.path.length+f.gate;
 if(room)f.passes.push({number,from,to:{x:f.x,y:f.y,z:f.z}});
 if(++f.gate===f.path.length){
  f.gate=0;f.lap++;
  if(f.lap===laps){
   f.end=performance.now();if(room)f.awaiting=true;
   else finish(performance.now()-f.start);
   return
  }
  notice('Lap '+(f.lap+1))
 }else notice('Gate '+f.gate+' cleared')
}
async function exitFlight(send=true){audio.stop();flight=null;keys.clear();document.body.classList.remove('flying');show($('hud'),false);closeModal();if(room)await leaveRoom(send);trimAircraft()}
$('exit').onclick=exitFlight;
function toggleDirector(){
 if(!flight?.stunt)return;
 flight.assist=!flight.assist;$('director').setAttribute('aria-pressed',String(flight.assist));
 notice(flight.assist?'Assist on  ·  Release controls to follow route':'Manual steering')
}
$('director').onclick=toggleDirector;
function changeView(){
 if(!flight)return;
 flight.view=(flight.view+1)%views.length;
 $('viewName').textContent=views[flight.view];
 notice(views[flight.view]+' view')
}
function zoomChart(){
 if(!flight)return;
 flight.wide=!flight.wide;$('mapScale').textContent=flight.wide?'5.4 KM':'1.25 KM'
}
function practice(){
 if(!flight||flight.race)return;
 flight.practice=!flight.practice;flight.drone=null;flight.nextDrone=0;
 $('practice').setAttribute('aria-pressed',String(flight.practice));trimAircraft();
 notice(flight.practice?'Practice drone enabled':'Practice drone off')
}
$('camera').onclick=changeView;$('chart').onclick=zoomChart;$('practice').onclick=practice;
function syncSpeaker(){
 const label=audio.enabled?'Mute flight audio':'Enable flight audio';
 $('sound').setAttribute('aria-pressed',String(audio.enabled));
 $('sound').setAttribute('aria-label',label);$('sound').title=label
}
$('sound').onclick=()=>{audio.toggle();syncSpeaker();if(!audio.enabled&&!globalThis.AudioContext&&!globalThis.webkitAudioContext)notice('Audio unavailable')};
function restoreSound(){
 if(document.hidden)audio.stop();
 else if(flight&&!flight.finished&&!audio.mix){audio.start();syncSpeaker()}
}
document.addEventListener('visibilitychange',()=>{
 restoreSound();
 if(!document.hidden&&network)network.urgent=true
});
window.addEventListener('pagehide',()=>audio.stop());
window.addEventListener('pageshow',restoreSound);
window.addEventListener('pointerdown',()=>{if(flight&&audio.context?.state!=='running')audio.unlock()});
function press(k){
 if(!flight||flight.finished)return;
 if(audio.context?.state!=='running')audio.unlock();
 if(k==='KeyG')return toggleDirector();
 if(k==='KeyC')return changeView();
 if(k==='KeyM')return zoomChart();
 if(k==='KeyT')return practice();
 if(flight.downUntil||flight.impact)return;
 if(k==='KeyR')return resetPlane();
 if(k==='KeyF'&&flight.air)flight.queued=true;
 if(k==='Space'&&!flight.air&&!flight.rollout){flight.rolling=true;flight.throttle=1}
 keys.add(k)
}
window.addEventListener('keydown',e=>{
 if(!flight||flight.finished)return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ControlLeft','ControlRight','KeyF'].includes(e.code))e.preventDefault();
 if(!e.repeat)press(e.code)
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{keys.clear();mouse=[0,0];drag=null;if(flight)flight.firing=flight.queued=false});
document.querySelectorAll('[data-key]').forEach(b=>{
 let k=b.dataset.key;
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);press(k)});
 for(let ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(k))
});
$('world').addEventListener('pointerdown',e=>{if(flight){drag=[e.clientX,e.clientY];e.target.setPointerCapture(e.pointerId)}});
$('world').addEventListener('pointermove',e=>{if(drag&&flight)mouse=[Math.max(-1,Math.min(1,(e.clientX-drag[0])/100)),Math.max(-1,Math.min(1,(drag[1]-e.clientY)/100))]});
for(let ev of ['pointerup','pointercancel'])$('world').addEventListener(ev,()=>{drag=null;mouse=[0,0]});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function notice(s){if(flight){flight.notice=s;flight.noticeUntil=performance.now()+1300}}
function update(dt){
 let f=flight,a=aircraft[selected],key=(...ks)=>ks.some(k=>keys.has(k))?1:0;
 const t=performance.now();
 if(f.finished||f.awaiting||t<f.start)return;
 if(f.impact){
  if(t>=f.impact){f.impact=0;resetPlane(false)}
  return
 }
 if(f.downUntil){
  if(t>=f.downUntil){f.downUntil=0;f.hp=100;resetPlane();f.refresh=true}
  return
 }
 const from={x:f.x,y:f.y,z:f.z};
 const turn=clamp(key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+mouse[0],-1,1);
 const pitch=clamp(key('KeyW','ArrowUp')-key('KeyS','ArrowDown')+mouse[1],-1,1);
 const rudder=key('KeyE')-key('KeyQ');
 const throttle=key('ShiftLeft','ShiftRight')-key('KeyX','ControlLeft','ControlRight');
 const input={turn,pitch,rudder,throttle,brake:key('KeyB')};
 if(f.stunt&&f.assist&&f.air&&!f.loop)director(f,a,input);
 const event=f.loop?(flyLoop(f,input,dt)?'Crash':null):advanceFlight(f,a,input,dt,island.ground);
 if(f.stunt&&f.air&&!f.loop&&interact(f.parts,from,f,(t-f.start)/1000,dt)){
  f.impact=t+550;f.firing=f.queued=false;f.flash=t;
  audio.play('blast',0);notice('Impact  ·  Checkpoint reset');return
 }
 if(event==='Crash')return resetPlane();
 if(event){notice(event);f.refresh=true}
 checkGate(f,from);
 if(f.stunt&&!f.finished&&!f.awaiting&&f.air&&!f.loop){
  const g=f.path[f.gate],d=coords(f,g)[2];
  if(d>30||distance(f,g)>3100)f.missed+=dt;else f.missed=0;
  if(f.missed>2.2){resetPlane(false);notice('Missed gate  ·  Try again');return}
 }
 f.firing=f.air&&!f.finished&&!f.awaiting&&!!key('KeyF');
 battleStep(f,t,dt,island.ground,notice)
}
function frame(t){
 let elapsed=t-last,dt=Math.max(0,Math.min(.12,elapsed/1000||0));last=t;
 if(renderer&&quality==='auto'&&!document.hidden&&elapsed>0&&elapsed<500){
  frame.avg=(frame.avg||elapsed)*.96+elapsed*.04;
  if(!frame.check||t-frame.check>2500){
   frame.check=t;let scale=renderer.resScale||1;
   if(frame.avg>28)renderer.resScale=Math.max(.65,scale-.12);
   else if(frame.avg<19)renderer.resScale=Math.min(1,scale+.08);
  }
 }
 if(!renderer||!island){
  requestAnimationFrame(frame);return
 }
 if(flight){
  // Keep the director, loop physics and swept collision on a stable step
  // when a mobile GPU skips a frame.
  const steps=Math.max(1,Math.ceil(dt*30));
  for(let i=0;i<steps;i++)update(dt/steps);
  if(network){
   network.mesh?.send(flight,t);
   if(!flight.lastLink||t-flight.lastLink>500){
    flight.lastLink=t;
    const peers=latest.players.filter(p=>p.id!==room.playerId&&!p.finished);
    const live=peers.filter(p=>network.mesh?.live(p.id,t)).length;
    const mode=network.failures?'RETRYING':!peers.length?'AIR RACE':live===peers.length?'DIRECT · '+live:live?'MIXED · '+live+'/'+peers.length:'SERVER';
    if($('mode').textContent!==mode)$('mode').textContent=mode
   }
  }
 }
 if(renderer){
 renderer.clock=flight?Math.max(0,(t-flight.start)/1000):0;
 if(!flight){
 const narrow=innerWidth<800, portrait=innerWidth/innerHeight<.82, drift=Math.sin(t*.000095)*60;
 const x=-925+drift,y=495,z=-2340;
 const eye=[x-18,y+7,z+12];
 renderer.begin(eye,portrait?[x,y+2.4,z]:[x-(narrow?1:4),y-(narrow?-.8:1.8),z-(narrow?2:7)]);
 island?.draw(eye);renderer.draw(scene);
 if($('stunt').getAttribute('aria-pressed')==='true')trackScene.draw(showcase.path,showcase.parts,t/1000,-1);
 renderer.drawSky();
 const model=transform(x,y,z,2.91,.04,-.23);
 for(let j=0;j<12;j++)if(j%4!==3)model[j]*=portrait?Math.min(1.08,innerWidth/innerHeight*2.08):narrow?.94:1.46;
 const homeJet=low?ensureModel(selected,'low'):(loaded.get(manifest[selected]?.slug+'-high')||ensureModel(selected,'low'));
 if(homeJet||distant[selected])renderer.draw(homeJet||distant[selected],model);
 }else{
 const f=flight,cam=camera(f.downUntil?{...f,view:0}:f,island.ground,renderer.canvas.clientWidth/renderer.canvas.clientHeight);
 const targets=rivals(f,t,dt);
 audio.update(f,targets);
 renderer.begin(cam.eye,cam.target,cam.up,cam.fov,f.downUntil?null:f);
 island.draw(cam.eye);renderer.draw(scene);
 if(f.stunt)trackScene.draw(f.path,f.parts,(t-f.start)/1000,f.gate);
 else if(f.race){
  const gates=f.path,g=gates[f.gate],prev=gates[(f.gate+gates.length-1)%gates.length];
  const next=gates[(f.gate+1)%gates.length];
  renderer.draw(gateModel,transform(g.x,g.y,g.z,bearing(prev,g)));
  if(f.lap!==laps-1||f.gate!==gates.length-1)renderer.draw(previewGate,transform(next.x,next.y,next.z,bearing(g,next)))
 }
 for(const p of targets){
  if(renderer.visible({...p,radius:9})){
   const range=distance(p,f);
   const proxy=distant[p.plane];
   let rivalJet=proxy;
   if(!proxy||(!room&&range<(low?75:245)))rivalJet=ensureModel(p.plane,'low')||proxy;
   else if(room&&!low&&range<(latest.players.length>=4?80:245)){
    rivalJet=loaded.get(manifest[p.plane]?.slug+'-low')||proxy
   }
   if(rivalJet)renderer.draw(rivalJet,transform(p.x,p.y,p.z,p.h,p.p,-p.r));
  }
 }
 if(cam.external&&!f.downUntil){
  const jet=ensureModel(selected,low?'low':'high')||ensureModel(selected,'low');
  cam.loaded=!!(jet||distant[selected]);
  if(cam.loaded)renderer.draw(jet||distant[selected],cam.model)
 }
 renderer.drawSky();
 instruments(f,t,targets,cam,renderer,island.ground);
 drawRadar(f,t,targets);
 status(f,t,latest,room,island.ground)
 }
 renderer.end();
 }
 requestAnimationFrame(frame)
}requestAnimationFrame(frame);
