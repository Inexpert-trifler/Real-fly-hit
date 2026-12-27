// One unordered, unreliable WebRTC channel for each pair of pilots. A missed
// frame is superseded by the next one. Room membership, damage and checkpoints
// remain on the server. Session credentials never enter this module.
export const frameTime=50;
export const freshFor=650;
const fields=['x','y','z','h','p','r','track','gamma','v','engine'];
export function encodeFrame(f,seq,t){
 const flags=(f.air?1:0)|(f.downUntil?2:0)|(f.finished?4:0)|(f.safeUntil>t?8:0);
 return new Float32Array([seq,...fields.map(k=>f[k]),flags,f.life,f.flashId||0,f.hp,f.gate,f.lap,f.resetId||0]).buffer
}
export function decodeFrame(data){
 if(!(data instanceof ArrayBuffer)||data.byteLength!==72)return;
 const v=new Float32Array(data);
 if(!v.every(Number.isFinite)||!Number.isInteger(v[0])||v[0]<=0||
    Math.max(Math.abs(v[1]),Math.abs(v[2]),Math.abs(v[3]))>23000||
    Math.max(...Array.from(v.subarray(4,9),Math.abs))>10000||v[9]<0||v[9]>365||v[10]<0||v[10]>1||v[14]<0||v[14]>100||
    v[15]<0||v[15]>=41||v[16]<0||v[16]>3)return;
 for(let i=11;i<v.length;i++)if(!Number.isInteger(v[i])||v[i]<0)return;
 const q={air:!!(v[11]&1)};
 for(let i=0;i<fields.length;i++)q[fields[i]]=v[i+1];
 return {seq:v[0],pos:q,down:!!(v[11]&2),finished:!!(v[11]&4),safe:!!(v[11]&8),
  life:v[12],flash:v[13],hp:v[14],gate:v[15],lap:v[16],reset:v[17]}
}

function gather(pc){
 if(pc.iceGatheringState==='complete')return;
 return new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve()};
  const timer=setTimeout(done,2800);
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')done()}
 })
}
function roundId(){
 return Array.from(crypto.getRandomValues(new Uint8Array(8)),b=>b.toString(16).padStart(2,'0')).join('')
}

export function formation(self,receive,wake){
 const links=new Map(),outbox=new Map(),acks=new Set(),retry=new Map();
 let closed=false,seq=0,next=0;
 function drop(id){
  const link=links.get(id);
  links.delete(id);outbox.delete(id);
  if(link){link.channel?.close();link.pc.close()}
 }
 function fail(id){
  drop(id);retry.set(id,performance.now()+30000);wake()
 }
 async function negotiate(id,offer){
  drop(id);
  const round=offer?.round||roundId();
  let link;
  const active=()=>!closed&&links.get(id)===link;
  try{
   const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
   link={pc,round,created:performance.now(),last:0,seq:0};
   links.set(id,link);
   const attach=channel=>{
    if(!active()||link.channel||channel.label!=='flight'){channel.close();return}
    link.channel=channel;channel.binaryType='arraybuffer';
    channel.onopen=()=>{if(active()){link.last=performance.now();wake()}};
    channel.onclose=()=>{if(active())fail(id)};
    channel.onmessage=({data})=>{
     if(!active())return;
     const packet=decodeFrame(data);
     if(!packet||packet.seq<=link.seq)return;
     link.seq=packet.seq;link.last=performance.now();
     receive(id,packet,link.last)
    }
   };
   pc.onconnectionstatechange=()=>{if(active()&&pc.connectionState==='failed')fail(id)};
   if(offer){
    pc.ondatachannel=e=>attach(e.channel);
    await pc.setRemoteDescription({type:'offer',sdp:offer.sdp})
   }else attach(pc.createDataChannel('flight',{ordered:false,maxRetransmits:0}));
   await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer());
   await gather(pc);
   if(!active())return;
   const sdp=pc.localDescription.sdp;
   if(sdp.length>4608)throw Error('Offer too large');
   outbox.set(id,{to:id,round,sdp});wake()
  }catch{if(active())fail(id)}
 }
 return {
  pending:()=>outbox.size>0||acks.size>0,
  outgoing:()=>({signals:[...outbox.values()],acks:[...acks]}),
  sync(data,sent){
   if(closed)return;
   for(const s of sent.signals)if(outbox.get(s.to)===s)outbox.delete(s.to);
   for(const key of sent.acks)acks.delete(key);
   const peers=data.players.filter(p=>p.direct&&p.id!==self);
   const now=performance.now();
   for(const [id,link] of links){
    if(!peers.some(p=>p.id===id))drop(id);
    else if(data.phase==='race'&&data.now-data.start>3000&&link.channel?.readyState==='open'&&now-link.last>2600){
     // A one-way link can stay open on the sender. Closing both ends
     // tells the sender to resume server updates immediately.
     fail(id)
    }
    else if(link.channel?.readyState!=='open'&&now-link.created>16000)fail(id)
   }
   for(const p of peers)if(self<p.id&&!links.has(p.id)&&now>=(retry.get(p.id)||0))negotiate(p.id);
   for(const s of data.signals||[]){
    acks.add(s.key);
    if(!peers.some(p=>p.id===s.from))continue;
    const link=links.get(s.from);
    if(s.type==='offer'&&s.from<self&&link?.round!==s.round)negotiate(s.from,s);
    if(s.type==='answer'&&s.from>self&&link?.round===s.round&&!link.answered){
     link.answered=true;
     link.pc.setRemoteDescription({type:s.type,sdp:s.sdp}).catch(()=>{
      if(links.get(s.from)===link)fail(s.from)
     })
    }
   }
  },
  live(id,t){
   const link=links.get(id);
   return link?.channel?.readyState==='open'&&(t===undefined||t-link.last<freshFor)
  },
  send(f,t){
   if(t+1<next||!links.size)return;
   // Carry the fractional interval across frames on 30/45/90 Hz displays.
   // Skip missed slots after a stall instead of sending a backlog.
   next=(next&&t-next<frameTime?next:t)+frameTime;
   const frame=encodeFrame(f,++seq,t);
   for(const [id,{channel}] of links){
    if(channel?.readyState!=='open'||channel.bufferedAmount>1024)continue;
    try{channel.send(frame)}catch{fail(id)}
   }
  },
  close(){closed=true;for(const id of links.keys())drop(id)}
 }
}

// A linked race only reports scoring events and heartbeats. Quiet lobbies
// normally perform read-only checks. Bootstrap and disconnected pairs poll faster.
export function syncDelay({lobby,alone,conserve,direct,finished,combat,events,aimed,signaling,hidden}){
 if(hidden)return lobby?12000:5500;
 if(signaling)return 300;
 if(lobby)return alone?2300:conserve?2500:1350;
 if(finished)return 8500;
 if(combat)return conserve?450:230;
 if(events)return 260;
 if(aimed&&direct&&!conserve)return 700;
 if(alone)return 8500;
 if(!direct)return conserve?800:240;
 return 8000
}
