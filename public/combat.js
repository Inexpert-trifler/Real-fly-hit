import {regionHeight} from './region.js';
// A burst is one server-scored salvo. The visual tracers run independently.
export const burstInterval=200, damage=25, reach=900, downTime=2000, protection=4500;
export function direction({h,p}){
 return [Math.sin(h)*Math.cos(p),Math.sin(p),-Math.cos(h)*Math.cos(p)]
}
export function terrainHeight(grid,x,z){
 if(Math.abs(x)<38&&Math.abs(z)<680)return 0;
 if(x>174&&x<260&&Math.abs(z)<=437&&Math.abs(z-Math.round((z+380)/152)*152+380)<60)return 23;
 if(Math.abs(x-141)<14&&Math.abs(z+455)<14)return 57;
 const a=Math.round(x/10)+650,b=Math.round(z/10)+1400;
 if(a<0||a>=1200||b<0||b>=1600)return regionHeight(x,z);
 return Math.max(regionHeight(x,z),(grid[b*1200+a]/7.8)**2-19)
}
// Arcade aim tolerance widens slightly with distance. Only the nearest visible jet is hit.
export function targetInSight(origin,targets,ground){
 const [dx,dy,dz]=direction(origin);
 let best=null,limit=reach;
 for(const target of targets){
  const x=target.x-origin.x,y=target.y-origin.y,z=target.z-origin.z;
  const depth=dx*x+dy*y+dz*z,length=Math.hypot(x,y,z);
  if(depth<=0||length>limit||length*length-depth*depth>(6+depth*.048)**2)continue;
  let clear=true;
  for(let d=5;d<length;d+=5){
   const t=d/length;
   if(origin.y+y*t<=ground(origin.x+x*t,origin.z+z*t)){clear=false;break}
  }
  if(clear){limit=length;best=target}
 }
 return best
}
