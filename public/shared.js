export const aircraft = [
 {name:'F-14 Tomcat',type:'Twin-engine jet',color:'#53d9ff',speed:245,turn:1.05,shape:0,stall:48,thrust:12.3,limit:7.5,spool:1.52},
 {name:'Su-34',type:'Strike jet',color:'#ff8269',speed:265,turn:.87,shape:1,stall:53,thrust:11.5,limit:6.5,spool:1.35},
 {name:'L-39ZA Albatros',type:'Trainer jet',color:'#f6c466',speed:175,turn:1.2,shape:2,stall:37,thrust:8.7,limit:7,spool:1.72},
 {name:'Su-24M',type:'Variable-wing jet',color:'#a7ed80',speed:235,turn:.9,shape:3,stall:52,thrust:11.8,limit:6.5,spool:1.38},
 {name:'Su-57',type:'Stealth jet',color:'#b79aff',speed:300,turn:1.18,shape:4,stall:46,thrust:14.8,limit:9,spool:1.96},
 {name:'AJ37 Viggen',type:'Delta-wing jet',color:'#ff6fbc',speed:230,turn:1.08,shape:5,stall:45,thrust:12.6,limit:7.8,spool:1.65},
 {name:'MiG-29',type:'Twin-engine jet',color:'#71d9b5',speed:280,turn:1.12,shape:6,stall:44,thrust:13.9,limit:8.8,spool:1.88},
 {name:'KX-8 Kestrel',type:'Circuit racer',color:'#ff651f',speed:259,turn:1.28,shape:7,stall:41,thrust:13.8,limit:8.4,spool:2.08}
];
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
import {buildings} from './region.js';
const district=new Map();
for(const b of buildings){
 for(let i=Math.floor((b.x-b.w/2+6500)/200);i<=Math.floor((b.x+b.w/2+6500)/200);i++)
  for(let j=Math.floor((b.z-b.d/2+14000)/200);j<=Math.floor((b.z+b.d/2+14000)/200);j++){
   const k=i+60*j;district.set(k,Math.max(district.get(k)||0,b.top))
  }
}
import {coords} from './circuit.js';
import heights from './heights.js';
export const radius=84,laps=3;
export const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
function ground(x,z){
 const k=Math.floor((z+14000)/200)*60+Math.floor((x+6500)/200);
 return Math.max(heights[k]||0,district.get(k)||0)
}
export function course(seed){
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const between=(a,b)=>Math.round(a+random()*(b-a));
 const side=random()<.38?-1:1,span=between(2400,3900),depth=between(3150,5000);
 const path=[
  [0,between(150,225),-between(1250,1750)],
  [between(-470,400),between(330,490),-depth*.78],
  [span*.34,between(355,515),-depth],
  [span*.79,between(280,430),-depth+between(-240,360)],
  [span,between(190,405),-depth*.55],
  [span*between(66,94)/100,between(175,300),-between(180,750)],
  [between(550,1350),between(130,220),between(680,1250)],
  [0,110,0]
 ].map(([x,y,z])=>({x:Math.round(side*x),y,z:Math.round(z)}));
 // Reserve the gate opening and a safety margin along every leg.
 for(let i=0;i<path.length;i++){
  const a=path[i],b=path[(i+1)%path.length];
  for(let j=0;j<=100;j++){
   const t=j/100,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
   let high=0;
   for(const dx of [-100,0,100])for(const dz of [-100,0,100])high=Math.max(high,ground(x+dx,z+dz));
   const gap=high+104-a.y*(1-t)-b.y*t;
   if(gap>0){
    const adjust=Math.ceil(gap/((1-t)**2+t*t));
    a.y+=Math.ceil(adjust*(1-t));b.y+=Math.ceil(adjust*t)
   }
  }
 }
 return path
}
export function crosses(a,b,path,index){
 const g=path[index],prev=path[(index+path.length-1)%path.length];
 const h=bearing(prev,g),signed=g.section?p=>coords(p,g)[2]:p=>(p.x-g.x)*Math.sin(h)-(p.z-g.z)*Math.cos(h);
 const s=signed(a),e=signed(b);
 if(!(s<0&&e>=0))return false;
 const t=-s/(e-s);
 return Math.hypot(a.x+(b.x-a.x)*t-g.x,a.y+(b.y-a.y)*t-g.y,a.z+(b.z-a.z)*t-g.z)<=radius
}
export function runwaySlot(i){
 return {x:[0,-13,13,-26,26][i]||0,z:572+Math.ceil(i/2)*7}
}
export function respawn(path,gate,lap){
 if(!path||(!gate&&!lap))return {x:0,y:2,z:572,h:0,p:0,r:0,v:0,air:false,rolling:false};
 const a=path[(gate+path.length-1)%path.length],b=path[gate];
 if(a.section)return {x:a.x,y:a.y,z:a.z,h:a.yaw,p:a.pitch,r:0,v:123,air:true,rolling:true};
 return {...a,h:bearing(a,b),p:Math.atan2(b.y-a.y,Math.hypot(b.x-a.x,b.z-a.z)),r:0,v:115,air:true,rolling:true}
}
