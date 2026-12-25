import {Mesh} from './render.js';
const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function multiply(a,b){let m=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)m[c*4+r]+=a[k*4+r]*b[c*4+k];return m}
function nodeMatrix(n){
 if(n.matrix)return n.matrix;
 let [x,y,z,w]=n.rotation||[0,0,0,1],[a,b,c]=n.scale||[1,1,1],[tx,ty,tz]=n.translation||[0,0,0];
 return [(1-2*y*y-2*z*z)*a,(2*x*y+2*z*w)*a,(2*x*z-2*y*w)*a,0,
 (2*x*y-2*z*w)*b,(1-2*x*x-2*z*z)*b,(2*y*z+2*x*w)*b,0,
 (2*x*z+2*y*w)*c,(2*y*z-2*x*w)*c,(1-2*x*x-2*y*y)*c,0,tx,ty,tz,1]
}
const point=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2]+m[12+i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{let d=Math.hypot(...v)||1;return v.map(x=>x/d)};
function normal(m,v){
 let a=m.slice(0,3),b=m.slice(4,7),c=m.slice(8,11),A=cross(b,c),B=cross(c,a),C=cross(a,b);
 let det=a.reduce((s,x,i)=>s+x*A[i],0)||1;
 return unit([0,1,2].map(i=>(A[i]*v[0]+B[i]*v[1]+C[i]*v[2])/det))
}
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const types={5120:[1,'getInt8'],5121:[1,'getUint8'],5122:[2,'getInt16'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']};
export async function loadAircraft(config,renderer){
 let url=new URL(config.url,location.href),response=await fetch(url);
 if(!response.ok)throw Error('Model request failed: '+response.status);
 let bytes=await response.arrayBuffer(),view=new DataView(bytes),doc,bin;
 if(view.byteLength>=12&&view.getUint32(0,true)===0x46546c67){
  if(view.getUint32(4,true)!==2)throw Error('GLB version 2 required');
  for(let offset=12;offset+8<=bytes.byteLength;){
   let length=view.getUint32(offset,true),type=view.getUint32(offset+4,true),start=offset+8;
   if(start+length>bytes.byteLength)throw Error('Invalid GLB chunk');
   if(type===0x4e4f534a)doc=JSON.parse(new TextDecoder().decode(bytes.slice(start,start+length)).trim());
   if(type===0x004e4942)bin=bytes.slice(start,start+length);
   offset=start+length;
  }
 }else doc=JSON.parse(new TextDecoder().decode(bytes));
 if(!doc||!String(doc.asset?.version).startsWith('2'))throw Error('glTF 2.0 required');
 if(doc.extensionsRequired?.some(x=>['KHR_draco_mesh_compression','EXT_meshopt_compression'].includes(x)))throw Error('Export uncompressed glTF');
 const getBytes=async uri=>{let res=await fetch(new URL(uri,url));if(!res.ok)throw Error('Missing model resource');return res.arrayBuffer()};
 let buffers=await Promise.all((doc.buffers||[]).map(b=>b.uri?getBytes(b.uri):bin));
 function accessor(index){
  if(index==null)return null;
  let a=doc.accessors[index],v=doc.bufferViews[a.bufferView],type=types[a.componentType],n=components[a.type];
  if(a.sparse||!v||!type||!n||v.extensions?.EXT_meshopt_compression)throw Error('Unsupported accessor');
  let dv=new DataView(buffers[v.buffer]),start=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||n*type[0];
  return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>{
   let x=dv[type[1]](start+i*stride+j*type[0],true);
   if(a.normalized&&a.componentType!==5126){let max={5120:127,5121:255,5122:32767,5123:65535,5125:4294967295}[a.componentType];x=Math.max(-1,x/max)}
   return x
  }))
 }
 let textures=new Map();
 async function texture(index){
  if(textures.has(index))return textures.get(index);
  let promise=(async()=>{
   let image=doc.images[doc.textures[index].source],raw;
   if(image.uri)raw=await getBytes(image.uri);
   else{let v=doc.bufferViews[image.bufferView];raw=buffers[v.buffer].slice(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)}
   let blob=new Blob([raw],{type:image.mimeType||'image/png'});
   let bitmap=await createImageBitmap(blob);let tex=renderer.texture(bitmap);bitmap.close();return tex
  })();textures.set(index,promise);return promise
 }
 let parts=[],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 async function visit(index,parent,ancestors){
  if(ancestors.has(index))throw Error('Cyclic node hierarchy');
  let n=doc.nodes[index],m=multiply(parent,nodeMatrix(n)),next=new Set(ancestors);next.add(index);
  if(n.mesh!=null)for(let prim of doc.meshes[n.mesh].primitives){
   if((prim.mode??4)!==4)continue;
   if(prim.extensions?.KHR_draco_mesh_compression)throw Error('Export uncompressed mesh');
   let pos=accessor(prim.attributes.POSITION),norm=accessor(prim.attributes.NORMAL),uv=accessor(prim.attributes.TEXCOORD_0),idx=prim.indices!=null?accessor(prim.indices).map(a=>a[0]):pos.map((_,i)=>i);
   let material=doc.materials?.[prim.material]?.pbrMetallicRoughness||{},color=(material.baseColorFactor||[.8,.8,.8,1]).slice(0,3);
   let mesh=new Mesh();
   for(let i=0;i+2<idx.length;i+=3){
    let ids=idx.slice(i,i+3),pts=ids.map(j=>point(m,pos[j]));
    for(let p of pts)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}
    let start=mesh.v.length;mesh.tri(...pts,color);
    ids.forEach((j,k)=>{let off=start+k*12;if(norm)mesh.v.splice(off+3,3,...normal(m,norm[j]));if(uv)mesh.v.splice(off+10,2,...uv[j])});
   }
   let tex=material.baseColorTexture;
   if(tex?.texCoord)throw Error('Only TEXCOORD_0 is supported');
   parts.push({mesh,texture:tex?await texture(tex.index):null});
  }
  for(let child of n.children||[])await visit(child,m,next)
 }
 let roots=doc.scenes?.[doc.scene??0]?.nodes;
 if(!roots)throw Error('No glTF scene');
 for(let root of roots)await visit(root,identity(),new Set());
 if(!parts.length||!Number.isFinite(lo[0]))throw Error('No triangle meshes');
 let center=lo.map((v,i)=>(v+hi[i])/2),angle=(config.yawDegrees||0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 // Normalize the longest dimension to ten game units.
 let scale=10/Math.max(...hi.map((v,i)=>v-lo[i]))*(config.scale||1);
 return {parts:parts.map(({mesh,texture})=>{
  for(let i=0;i<mesh.v.length;i+=12){
   let x=mesh.v[i]-center[0],y=mesh.v[i+1]-center[1],z=mesh.v[i+2]-center[2];
   mesh.v[i]=(cs*x+sn*z)*scale;mesh.v[i+1]=y*scale;mesh.v[i+2]=(-sn*x+cs*z)*scale;
   let nx=mesh.v[i+3],nz=mesh.v[i+5];mesh.v[i+3]=cs*nx+sn*nz;mesh.v[i+5]=-sn*nx+cs*nz;
  }
  return {...renderer.upload(mesh),texture}
 })};
}
