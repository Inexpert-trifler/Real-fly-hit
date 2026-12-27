import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {handleRoom,sessionTimeout} from './lib/rooms.js';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'public');
const data=new Map();
const store={get:async c=>data.get(c)||null,cas:async(c,old,next)=>{
 if((data.get(c)||null)!==old)return false;
 if(next)data.set(c,next);else data.delete(c);return true;
}};
const mime={'.wav':'audio/wav','.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.webp':'image/webp','.sky':'application/octet-stream','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.bin':'application/octet-stream'};
const send=(res,n,obj)=>{res.writeHead(n,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))};
const server=http.createServer(async(req,res)=>{
 try{
 let u=new URL(req.url,'http://localhost');
 if(u.pathname==='/api/room'){
  if(req.method!=='POST')return send(res,405,{error:'POST required'});
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>24576)return send(res,413,{error:'Request too large'})}
  let b;try{b=JSON.parse(raw)}catch{return send(res,400,{error:'Invalid JSON'})}
  let result=await handleRoom(store,b);return send(res,result.status,result.body);
 }
 let file=path.resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
 fs.readFile(file,(err,bytes)=>{if(err)return res.writeHead(404).end('Not found');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes)});
 }catch{if(!res.headersSent)send(res,500,{error:'Server error'});else res.end()}
});
setInterval(()=>{for(let [c,s] of data){let r=JSON.parse(s);if(r.players.every(p=>Date.now()-p.seen>=sessionTimeout(r)))data.delete(c)}},30000).unref();
server.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Skyline Air Racing: http://localhost:'+(process.env.PORT||3000)));
