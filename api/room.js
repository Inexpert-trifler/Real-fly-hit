import {handleRoom} from '../lib/rooms.js';
import {redisStore,BudgetExceeded} from '../lib/redis.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST required'})}
 const env=process.env;
 const [url,token]=env.UPSTASH_REDIS_REST_URL&&env.UPSTASH_REDIS_REST_TOKEN
  ? [env.UPSTASH_REDIS_REST_URL,env.UPSTASH_REDIS_REST_TOKEN]
  : [env.KV_REST_API_URL,env.KV_REST_API_TOKEN];
 if(!url||!token)return res.status(503).json({error:'Multiplayer storage is not configured'});
 try{
  let body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(JSON.stringify(body||{}).length>24576)return res.status(413).json({error:'Request too large'});
  let result=await handleRoom(redisStore(url,token),body);
  return res.status(result.status).json(result.body);
 }catch(e){
  if(e instanceof BudgetExceeded)return res.status(429).json({error:e.message,budget:true});
  return res.status(503).json({error:'Multiplayer service unavailable'})}
}
