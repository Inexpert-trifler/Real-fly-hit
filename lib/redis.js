export function redisStore(url,token){
 async function command(args){
  let res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args)});
  if(!res.ok)throw Error('Storage request failed');
  let data=await res.json();if(data.error)throw Error('Storage command failed');return data.result;
 }
 const key=c=>'skyline:room:'+c;
 const script=`local old=redis.call('GET',KEYS[1])
 if (old or '') ~= ARGV[1] then return 0 end
 if ARGV[2] == '' then redis.call('DEL',KEYS[1]) else redis.call('SET',KEYS[1],ARGV[2],'EX',1800) end
 return 1`;
 return {get:c=>command(['GET',key(c)]),cas:async(c,old,next)=>(await command(['EVAL',script,'1',key(c),old||'',next||'']))===1};
}
