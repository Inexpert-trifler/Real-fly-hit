// Reserve small grants across all warm function instances. Lost grants cost
// headroom only. One reservation includes INCRBY itself. A complete write
// costs GET + EVAL + the script's GET and SET/DEL, including every retry.
const grant=64;
export const limit=420000;
export class BudgetExceeded extends Error {
 constructor(){super('Free monthly multiplayer budget reached. Solo modes are still available.')}
}
export function meter(){
 let month,remaining=0,blocked=false,pending,slow=false;
 return {
  get slow(){return slow},
  async spend(command,cost,now=new Date()){
   const key=now.toISOString().slice(0,7);
   if(key!==month){month=key;remaining=0;blocked=slow=false;pending=null}
   while(remaining<cost){
    if(blocked||month!==key)throw new BudgetExceeded();
    if(!pending){
     pending=command(['INCRBY','skyline:commands:'+key,grant]).then(total=>{
      if(month!==key)return;
      if(!Number.isSafeInteger(total)||total<grant||total>limit){blocked=true;return}
      remaining+=grant-1;
      slow=total>=limit*.75
     }).finally(()=>{if(month===key)pending=null})
    }
    await pending
   }
   remaining-=cost
  }
 }
}
const budget=meter();
export function redisStore(url,token){
 async function command(args){
  const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(4000)});
  if(!res.ok)throw Error('Storage request failed');
  const data=await res.json();if(data.error)throw Error('Storage command failed');return data.result;
 }
 const key=c=>'skyline:room:'+c;
 const script=`local old=redis.call('GET',KEYS[1])
 if (old or '') ~= ARGV[1] then return 0 end
 if ARGV[2] == '' then redis.call('DEL',KEYS[1]) else redis.call('SET',KEYS[1],ARGV[2],'EX',1800) end
 return 1`;
 return {
  get slow(){return budget.slow},
  async get(c){await budget.spend(command,1);return command(['GET',key(c)])},
  async cas(c,old,next){
   await budget.spend(command,3);
   return (await command(['EVAL',script,'1',key(c),old||'',next||'']))===1
  }
 };
}
