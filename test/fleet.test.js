import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root=new URL('../public/models/',import.meta.url);
test('every fleet detail level has valid indexed geometry and textures',()=>{
 let manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root)));
 assert.equal(manifest.length,8);
 for(let {slug} of manifest){
  assert.ok(fs.existsSync(new URL(slug+'.webp',root)));
  for(let level of ['high','low']){
   let bytes=fs.readFileSync(new URL(slug+'-'+level+'.sky',root));
   assert.equal(bytes.toString('ascii',0,4),'SKY1');
   let length=bytes.readUInt32LE(4),base=8+length;
   let {parts}=JSON.parse(bytes.toString('utf8',8,base));
   assert.ok(parts.length);
   for(let p of parts){
    assert.ok(base+p.v+p.count*32<=bytes.length);
    assert.ok(base+p.i+p.indices*2<=bytes.length);
    for(let i=0;i<p.indices;i++)assert.ok(bytes.readUInt16LE(base+p.i+i*2)<p.count);
    if(p.texture)assert.ok(fs.existsSync(new URL(p.texture,root)));
   }
  }
 }
});
