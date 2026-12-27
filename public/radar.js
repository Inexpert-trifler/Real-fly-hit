import {tiles,step,buildings} from './region.js';
const tau=Math.PI*2, gold='#ffca45', ice='#74fff5', red='#ff5861', sea='#112f44';
export function radarPoint(f,p,range,limit=81){
 const dx=p.x-f.x,dz=p.z-f.z;
 const ratio=Math.min(limit/(Math.hypot(dx,dz)||1),81/range);
 return [(Math.cos(f.h)*dx+Math.sin(f.h)*dz)*ratio,(Math.cos(f.h)*dz-Math.sin(f.h)*dx)*ratio]
}
// The coastline, relief and building footprints come directly from the collision grid.
// Draw the static chart once. Only a cropped region and live symbols rotate per tick.
function chart(grid){
 const canvas=document.createElement('canvas');
 canvas.width=1200;canvas.height=1600;
 const c=canvas.getContext('2d'),image=c.createImageData(1200,1600),a=image.data;
 for(let i=0;i<grid.length;i++){
  const h=grid[i],x=(i%1200-650)*10,z=(Math.floor(i/1200)-1400)*10;
  if(h<11)continue;
  const shore=grid[i-1]<11||grid[i+1]<11||grid[i-1200]<11||grid[i+1200]<11;
  const city=Math.abs(z+2220)<2800&&Math.hypot(x-790,(z+2220)*1.53)<3900&&h<110;
  const street=city&&(Math.abs((.866*x-.5*z)/115-Math.round((.866*x-.5*z)/115))<.086||
   Math.abs((.5*x+.866*z)/163-Math.round((.5*x+.866*z)/163))<.068);
  const shade=Math.max(-26,Math.min(32,(grid[i-1]+grid[i-1200]-2*h)*1.6));
  const value=shore?180:street?123:city?58+shade:34+h*.32+shade;
  const j=i*4;
  a[j]=value;a[j+1]=value+24;a[j+2]=value+(city?34:21);a[j+3]=255
 }
 c.putImageData(image,0,0);
 c.fillStyle='#8097a2';c.fillRect(637,1331,40,138);
 c.fillStyle='#203447';c.fillRect(646,1332,8,136);c.fillRect(658,1334,3,132);
 c.fillStyle='#ecffff';
 for(let z=1334;z<1466;z+=8)c.fillRect(649,z,2,4);
 // Keep offshore charts at their native mesh resolution.
 const regions=tiles.map(t=>{
  const image=document.createElement('canvas'),w=image.width=2*t.nx+1,h=image.height=2*t.nz+1;
  const ctx=image.getContext('2d'),pixels=ctx.createImageData(w,h);
  t.data.forEach((y,i)=>{
   if(y<=-19)return;
   const shade=y<5?145:45+Math.sqrt(y)*3.4;
   pixels.data.set([shade,shade+25,shade+23,255],i*4)
  });
  ctx.putImageData(pixels,0,0);return {t,image}
 });
 for(const b of buildings){
  c.fillStyle=b.kind==='tower'?'#85a1ae':'#79878d';
  c.fillRect(650+(b.x-b.w/2)/10,1400+(b.z-b.d/2)/10,b.w/10,b.d/10)
 }
 return {canvas,regions}
}
function circle(c,x,y,r,fill,stroke,width=1){
 c.beginPath();c.arc(x,y,r,0,tau);
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
function marker(c,x,y,angle,color,size){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
 c.beginPath();c.moveTo(0,-1);c.lineTo(.72,.8);c.lineTo(0,.47);c.lineTo(-.72,.8);c.closePath();
 c.lineWidth=.28;c.strokeStyle='#071928';c.stroke();c.fillStyle=color;c.fill();c.restore()
}
export function radar(canvas,grid){
 const c=canvas.getContext('2d'),map=chart(grid);
 let last=-1000;
 return (f,t,targets)=>{
  if(t-last<55)return;last=t;
  const range=f.wide?5400:1250,scale=810/range;
  c.setTransform(2,0,0,2,200,200);c.clearRect(-100,-100,200,200);
  circle(c,0,0,99,'#081b27','#99d8e9a1',1.5);
  c.save();circle(c,0,0,91,sea);c.clip();
  c.save();c.rotate(-f.h);c.scale(scale,scale);c.drawImage(map.canvas,-650-f.x/10,-1400-f.z/10);
  for(const {t,image} of map.regions){
   if(Math.abs(f.x-t.x)>range*1.2+t.w||Math.abs(f.z-t.z)>range*1.2+t.d)continue;
   c.drawImage(image,(t.x-t.w-f.x-step/2)/10,(t.z-t.d-f.z-step/2)/10,image.width*step/10,image.height*step/10)
  }
  if(f.stunt){
   c.beginPath();
   for(const g of f.path)c.lineTo((g.x-f.x)/10,(g.z-f.z)/10);
   c.closePath();c.strokeStyle='#63fff0b0';c.lineWidth=1.7/scale;c.stroke()
  }
  c.restore();
  c.fillStyle='#14263c44';c.fillRect(-100,-100,200,200);
  const cone=c.createRadialGradient(0,0,0,0,0,92);
  cone.addColorStop(0,'#5cfff886');cone.addColorStop(1,'#69fff506');
  c.beginPath();c.moveTo(0,0);c.arc(0,0,92,-2.13,-1.01);c.closePath();c.fillStyle=cone;c.fill();
  circle(c,0,0,46,null,'#abedfa4d');
  c.textAlign='center';c.textBaseline='middle';
  if(f.race){
   const goal=f.path[f.gate],[x,y]=radarPoint(f,goal,range,73);
   if(f.wide)for(const p of f.path)if(p!==goal&&Math.hypot(p.x-f.x,p.z-f.z)<range)circle(c,...radarPoint(f,p,range,84),3,ice,'#152b39');
   c.beginPath();c.moveTo(0,0);c.lineTo(x,y);c.setLineDash([3,4]);c.lineWidth=1.8;c.strokeStyle=gold;c.stroke();c.setLineDash([]);
   if(Math.hypot(goal.x-f.x,goal.z-f.z)>range*.9){
    const h=Math.atan2(x,-y);marker(c,Math.sin(h)*86,-Math.cos(h)*86,h,gold,6)
   }
   circle(c,x,y,10,'#172538',gold,2);c.font='bold 13px Arial';c.fillStyle=gold;c.fillText(f.gate+1,x,y+1)
  }
  for(const p of targets){
   const far=Math.hypot(p.x-f.x,p.z-f.z)>range;
   const [x,y]=radarPoint(f,p,range,80);
   if(p.firing)circle(c,x,y,9+2*Math.sin(t*.028),'#ff861f66','#ffb455',1.6);
   if(far)circle(c,x,y,6,sea,p.safe?ice:red);
   marker(c,x,y,p.h-f.h,p.safe?ice:p.firing?'#ffb455':red,far?4.4:7)
  }
  for(let i=0;i<36;i++){
   c.save();c.rotate(i*tau/36-f.h);c.fillStyle=i%9?'#ddfaff77':'#fff';c.fillRect(-.75,-91,1.5,i%9?3:7);c.restore()
  }
  c.restore();
  const nx=-Math.sin(f.h)*91,ny=-Math.cos(f.h)*91;
  circle(c,nx,ny,8,'#eefbff');c.font='900 11px Arial';c.fillStyle='#0f2136';c.fillText('N',nx,ny+.6);
  circle(c,0,0,15,'#0b2a3b80','#b1fffe77');
  marker(c,0,0,0,ice,12)
 }
}
