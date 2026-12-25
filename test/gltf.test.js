import test from 'node:test';
import assert from 'node:assert/strict';
import {loadAircraft} from '../public/gltf.js';
test('loads and normalizes a static GLB triangle',async()=>{
 let positions=new Float32Array([0,0,0,2,0,0,0,1,0]);
 let doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,translation:[5,2,3]}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'}]};
 let json=new TextEncoder().encode(JSON.stringify(doc)),size=Math.ceil(json.length/4)*4;
 let buf=new ArrayBuffer(12+8+size+8+36),v=new DataView(buf),u=new Uint8Array(buf);
 v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,buf.byteLength,true);
 v.setUint32(12,size,true);v.setUint32(16,0x4e4f534a,true);u.fill(32,20,20+size);u.set(json,20);
 v.setUint32(20+size,36,true);v.setUint32(24+size,0x004e4942,true);u.set(new Uint8Array(positions.buffer),28+size);
 let oldFetch=globalThis.fetch;globalThis.location={href:'http://localhost/'};globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>buf});
 try{
  let result=await loadAircraft({url:'/triangle.glb'},{upload:mesh=>({vertices:mesh.v})});
  assert.equal(result.parts.length,1);let vertices=result.parts[0].vertices;
  assert.equal(vertices.length,36);assert.ok(vertices.every(Number.isFinite));
  assert.equal(vertices[0],-5);assert.equal(vertices[12],5);
 }finally{globalThis.fetch=oldFetch;delete globalThis.location}
});
