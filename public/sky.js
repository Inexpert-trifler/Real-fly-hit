export async function loadSky(url,renderer){
 let res=await fetch(url);if(!res.ok)throw Error('Aircraft unavailable');
 let data=await res.arrayBuffer(),view=new DataView(data);
 if(view.getUint32(0,true)!==0x31594b53)throw Error('Invalid aircraft file');
 let size=view.getUint32(4,true),header=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,size))),base=8+size;
 let textures=new Map();
 async function texture(name){
  if(!name)return null;
  if(!textures.has(name))textures.set(name,(async()=>{
   let response=await fetch(new URL(name,new URL(url,location.href)));
   if(!response.ok)throw Error('Texture unavailable');
   let blob=await response.blob(),bitmap;
   if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(blob);
   else bitmap=await new Promise((resolve,reject)=>{let img=new Image(),url=URL.createObjectURL(blob);img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Texture decode failed'))};img.src=url});
   let t=renderer.texture(bitmap);bitmap.close?.();return t
  })());
  return textures.get(name)
 }
 let parts=[];
 await Promise.all(header.parts.map(async part=>{
  let vertices=new Float32Array(data,base+part.v,part.count*8);
  let indices=new Uint16Array(data,base+part.i,part.indices);
  let packed=new Float32Array(part.count*12);
  for(let i=0;i<part.count;i++){
   let a=i*8,b=i*12;
   for(let j=0;j<6;j++)packed[b+j]=vertices[a+j];
   packed.set(part.color,b+6);packed[b+9]=part.material||0;
   packed[b+10]=vertices[a+6];packed[b+11]=vertices[a+7];
  }
  parts.push({...renderer.uploadIndexed(packed,indices),texture:await texture(part.texture)});
 }));
 return {parts}
}

// All eight distant meshes arrive in one small request and stay resident.
// Each costs one draw, with the aircraft livery baked into the vertices.
export function uploadDistant(data,renderer){
 const view=new DataView(data),fleet=[];
 for(let offset=0;offset<data.byteLength;){
  const count=view.getUint32(offset,true),length=view.getUint32(offset+4,true);
  offset+=8;
  const v=new Float32Array(count*12);
  for(let i=0;i<count;i++,offset+=12){
   const k=i*12;
   for(let j=0;j<3;j++){
    v[k+j]=view.getInt16(offset+j*2,true)/2048;
    v[k+3+j]=view.getInt8(offset+6+j)/127;
    v[k+6+j]=view.getUint8(offset+9+j)/255
   }
   v[k+9]=.25
  }
  fleet.push(renderer.uploadIndexed(v,new Uint16Array(data,offset,length)));
  offset+=length*2
 }
 return fleet
}
