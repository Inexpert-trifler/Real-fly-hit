import {transform} from './render.js';
export const views=['Chase','Long chase','Cockpit','Nose'];
// Model columns are starboard, up, tail. A positive flight bank turns right.
export function camera(f,ground,aspect){
 const model=transform(f.x,f.y,f.z,f.h,f.p,-f.r);
 const nose=f.view===3,internal=f.view>=2,far=f.view===1;
 // External cameras ride along the flight path, letting the nose lead the
 // turn. Cockpit and nose cameras stay rigidly attached to the aircraft.
 const travel=internal?model:transform(0,0,0,f.track??f.h,f.gamma??f.p);
 const up=f.loop?travel.slice(4,7):internal?model.slice(4,7):[0,1,0];
 const lift=internal?(nose?0:.94):(far?15:6.45);
 const back=internal?(nose?-4.8:-2.1):(far?48:22)*Math.max(1,.76/aspect);
 const mount=travel.slice(4,7);
 const eye=[f.x,f.y,f.z].map((v,i)=>v+travel[8+i]*back+mount[i]*lift);
 if(!internal){
  // Shorten the boom when a building or hillside is between camera and airframe.
  for(let i=1;i<=8;i++){
   const k=i/8,x=f.x+(eye[0]-f.x)*k,y=f.y+(eye[1]-f.y)*k,z=f.z+(eye[2]-f.z)*k;
   if(ground(x,z)>y-1){
    const safe=(i-1)/8;
    for(let j=0;j<3;j++)eye[j]=model[12+j]+(eye[j]-model[12+j])*safe;
    eye[1]=Math.max(eye[1],ground(eye[0],eye[2])+2);
    break
   }
  }
 }
 const target=eye.map((v,i)=>v-travel[8+i]*100-(internal?0:mount[i]*10));
 const fov=(internal?72:58+Math.min(10,f.v*.04))*Math.PI/180;
 return {eye,target,up,fov,model,external:!internal&&Math.hypot(eye[0]-f.x,eye[1]-f.y,eye[2]-f.z)>6}
}
