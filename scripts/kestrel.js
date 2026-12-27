// Original KX-8 twin-engine air racer, metres, nose along -Z.
import {Mesh} from '../public/render.js';
import {writeFileSync} from 'node:fs';
const root=new URL('../public/models/',import.meta.url);
const pearl='#eff5fa',navy='#17263e',edge='#59738b',orange='#ff4e16',glass='#16405b',carbon='#101728',silver='#aebfcd';
function jet(low){
 const m=new Mesh(),steps=low?12:36;
 function loft(x,rings,palette,sides=steps){
  const v=(j,i)=>{
   const [z,y,w,h]=rings[j],a=2*Math.PI*i/sides;
   return [x+w*Math.cos(a),y+h*Math.sin(a),z]
  };
  for(let j=1;j<rings.length;j++)for(let i=0;i<sides;i++){
   let c=palette[j-1]||pearl;
   if(typeof c==='function')c=c(i,sides);
   m.quad(v(j-1,i),v(j-1,i+1),v(j,i+1),v(j,i),c)
  }
 }
 const stripe=(i,n)=>Math.abs(Math.sin((i+.5)*Math.PI*2/n))<.24?orange:i>n/2?edge:pearl;
 loft(0,[[-5.6,0,.009,.009],[-5,0,.15,.13],[-4.25,0,.28,.23],[-4.16,0,.29,.24],[-3,0,.49,.43],[-1.6,0,.66,.54],[.3,0,.8,.57],[2,0,.67,.41],[3.8,.02,.24,.21],[4.6,.05,.02,.02]],[navy,navy,orange,stripe,stripe,stripe,pearl,pearl,carbon]);
 loft(0,[[-3.63,.31,.05,.03],[-3.25,.39,.24,.23],[-2.75,.46,.36,.35],[-2.69,.465,.37,.36],[-2.3,.47,.39,.38],[-1.7,.46,.34,.31],[-1.64,.45,.35,.32],[-.8,.43,.22,.2],[-.3,.41,.05,.02]],[carbon,glass,navy,glass,glass,navy,glass,navy]);
 for(const s of [-1,1]){
  const X=.69*s;
  loft(X,[[-2.15,-.12,.01,.01],[-2.16,-.12,.31,.25],[-2.1,-.12,.37,.3],[-.66,-.08,.48,.4],[1.85,-.06,.5,.41],[3.36,-.06,.42,.4],[3.45,-.06,.4,.38],[3.81,-.06,.38,.36],[4.22,-.06,.32,.31],[4.2,-.06,.28,.27],[4.05,-.06,.01,.01]],[carbon,orange,navy,stripe,pearl,orange,edge,(i)=>i%2?edge:navy,silver,carbon]);
  function panel(a,b,c,d,color){
   const q=[a,b,c,d].map(([x,y,z])=>[s*x,y,z]);
   if(s<0)q.reverse();m.quad(...q,color)
  }
  // Tapered swept airfoils with a leading edge, race stripes and flaperons.
  function foil(root,tip,lead,trail,front,back,y,h){
   const p=(t,u,v)=>[root+t*(tip-root),y+t*h+v*(1-.65*t)*Math.sin(Math.PI*u)*.105,lead+(front-lead)*t+u*((trail-lead)*(1-t)+(back-front)*t)];
   const ts=[0,.18,.55,.65,.71,.76,.9,1],us=[0,.06,.26,.6,.78,.795,.97,1];
   for(let i=1;i<ts.length;i++)for(let j=1;j<us.length;j++){
    const a=ts[i-1],b=ts[i],l=us[j-1],r=us[j];
    let color=i===7||i===3||i===5?orange:i===4||j===5?navy:j===1?silver:j===6?edge:pearl;
    panel(p(a,l,1),p(a,r,1),p(b,r,1),p(b,l,1),color);
    panel(p(a,l,-1),p(b,l,-1),p(b,r,-1),p(a,r,-1),i===7?orange:edge)
   }
  }
  foil(.22,4.45,-2.22,2.82,1.89,2.57,.03,-.1);
  foil(.68,2.32,2.36,4.08,3.59,4.18,.09,.09);
  foil(.34,1.84,-2.65,-1.5,-1.59,-1.26,.14,.08);
  const tail=(t,u)=>[.78+.82*t,.2+1.78*t,1.01+1.93*t+u*(2.6-1.78*t)];
  for(const [a,b,col] of [[0,.46,navy],[.46,.57,pearl],[.57,.83,orange],[.83,1,navy]]){
   panel(tail(a,0),tail(a,1),tail(b,1),tail(b,0),col);
   panel(tail(a,.77),tail(b,.77),tail(b,.82),tail(a,.82),silver)
  }
  loft(s*4.41,[[1.65,-.08,.001,.001],[1.95,-.08,.065,.064],[2.61,-.08,.06,.06],[2.72,-.08,.01,.01]],[silver,navy,orange],10);
  if(!low){
   for(let i=0;i<12;i++)m.box(s*.96,.3,.34+i*.055,.22,.02,.025,carbon);
   for(let i=0;i<18;i++)m.box(s*1.35,.12,.24+i*.104,.021,.015,.025,edge)
  }
 }
 return m
}
for(const level of ['low','high']){
 const m=jet(level==='low'),groups=new Map();
 for(let i=0;i<m.v.length;i+=12){
  const color=m.v.slice(i+6,i+9),key=color.join();
  if(!groups.has(key))groups.set(key,{color,values:[]});
  groups.get(key).values.push(...m.v.slice(i,i+6),0,0)
 }
 let bytes=0,parts=[],data=[];
 for(const {values,color} of groups.values()){
  const count=values.length/8,v=Buffer.from(new Float32Array(values).buffer),i=Buffer.from(Uint16Array.from({length:count},(_,j)=>j).buffer);
  parts.push({color,material:.25,v:bytes,i:bytes+v.length,count,indices:count});
  data.push(v,i);bytes+=v.length+i.length
 }
 const json=JSON.stringify({parts}),header=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4));
 const prefix=Buffer.alloc(8);prefix.write('SKY1');prefix.writeUInt32LE(header.length,4);
 writeFileSync(new URL('kx8-'+level+'.sky',root),Buffer.concat([prefix,header,...data]))
}
