const HTML='test',JS='test',SDK='test'
import {buildPushPayload} from './webpush.js'
function valid(sub){
 try{
 const u=new URL(sub.endpoint);
 return sub.endpoint.length<2048&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
 (['fcm.googleapis.com','web.push.apple.com','updates.push.services.mozilla.com'].includes(u.hostname)||u.hostname.endsWith('.push.apple.com'))&&
 /^[a-zA-Z0-9_-]{87}={0,2}$/.test(sub.keys.p256dh)&&/^[a-zA-Z0-9_-]{22}={0,2}$/.test(sub.keys.auth)
 }catch{return false}
}
export default {async fetch(req,env){
 const u=new URL(req.url),path=u.pathname;
 const reply=(data,status=200,type='application/json')=>new Response(typeof data==='string'?data:JSON.stringify(data),{status,headers:{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"frame-ancestors 'self'",'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Permissions-Policy':'camera=(self), microphone=(self)'}});
 if(u.origin!=='https://hallo.vegr.ai')return reply({},404);
 if(req.method==='GET'){
 if(path==='/call/')return reply(HTML,200,'text/html; charset=utf-8');
 if(path==='/call/client.js')return reply(JS,200,'text/javascript');
 if(path==='/call/bridge.js')return reply(BRIDGE,200,'text/javascript');
 if(path==='/call/push.js')return reply(SW,200,'text/javascript');
 if(path==='/call/sdk.js')return reply(SDK,200,'text/javascript');
 }
 if(req.method!=='POST'||!['/call/available','/call/send','/call/verify','/call/line'].includes(path))return reply({},404);
 if(req.headers.get('Origin')!==u.origin||req.headers.get('Content-Type')!=='application/json')return reply({},403);
 try{
 const {phone,code,action,id,userId,subscription,body,nonce,before}=await req.json(), send=path==='/call/send';
 const reject=()=>reply({error:'Check the invited number and code.'},403);
 const limited=()=>reply({error:'Please wait a minute before retrying.'},429);
 const cfg=JSON.parse(env.TEST),until=Date.parse(cfg.until);
 if(Date.now()>=until)return reply({error:'Pilot expired'},410);
 const accounts=JSON.parse(env.ACCOUNTS);
 if(accounts.length!==2||cfg.phones.length!==2||new Set(accounts).size!==2)return reply({},503);
 const account=userId&&typeof userId==='string'?accounts.indexOf(userId):-1;
 if(path==='/call/available')return reply({eligible:account>=0});
 const rpc=data=>env.LINE.get(env.LINE.idFromName("pilot")).fetch('https://line/',{method:'POST',body:JSON.stringify(data)});
 function cookie(data,key){const r=reply(data);r.headers.set('Set-Cookie','__Secure-halloCall='+key+'; Path=/call/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(key?Math.floor((until-Date.now())/1000):0));return r}
 if(path==='/call/line'){
 const key=req.headers.get('Cookie')?.match(/(?:^|; *)__Secure-halloCall=([a-f0-9-]{36})(?:;|$)/)?.[1];
 if(!key||!['history','message','peek','subscribe','unsubscribe','status','dial','answer','end','logout','requestRec','acceptRec','stopRec'].includes(action))return reply({},401);
 if((action==='peek'||userId!==undefined)&&account<0)return reply({},403);
 if(action==='subscribe'&&!valid(subscription))return reply({},400);
 const r=await rpc({action,key,id,account,subscription,body,nonce,before});if(!r.ok)return reply({},r.status);
 if(action==='logout')return cookie({},'');
 const data=await r.json();
 if(['peek','history','message'].includes(action))return reply(data);
 const {room,...view}=data;
 const pairTokens=env.ROOMS?JSON.parse(env.ROOMS).find(item=>item.id===room)?.tokens:cfg.tokens;
 return reply({...view,contacts:cfg.phones.map((n,i)=>({self:i===data.slot,label:i?"iPhone":"Android",suffix:n.slice(-4)})),publicKey:env.VAPID?JSON.parse(env.VAPID).publicKey:undefined,peer:data.slot?'Android':'iPhone',token:data.state==='live'&&action!=='end'?pairTokens?.[data.slot]:undefined});
 }
 if(!(await env.LIMIT.limit({key:'ip:'+req.headers.get('CF-Connecting-IP')})).success)return limited();
 if(typeof phone!=='string'||!/^\d{8}$/.test(phone))return reject();
 const full='+47'+phone;
 if(Date.now()>=Date.parse(cfg.until))return reply({error:'This pilot has ended.'},410);
 const index=cfg.phones.indexOf(full);
 if(index<0||(userId!==undefined&&index!==account))return reject();
 if(!send&&(typeof code!=='string'||!/^\d{6}$/.test(code)))return reject();
 if(!(await (send?env.SEND:env.LIMIT).limit({key:'slot:'+index})).success)return limited();
 const res=await fetch('https://smsgway.vegvisr.org/api/auth/phone/'+(send?'send':'verify')+'-code',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(send?{phone:full,halloCallWebOtp:true}:{phone:full,code})});
 const x=await res.json();
 if(!res.ok||x.success!==true)return reject();
 if(send)return x.phone===full?reply({ok:true}):reject();
 if(x.phone!==full||!x.user_id)return reject();
 const {sid}=await (await rpc({action:'login',index,until})).json();
 return cookie({ok:true},sid);
 }catch{return reply({error:'Service unavailable. Try again.'},503)}
}}
export class PilotLine {
 constructor(state,env){this.db=state.storage.kv;this.ctx=state;this.env=env}
 async notify(slot,sub){
 const payload=await buildPushPayload({data:'incoming',options:{ttl:40}},sub,JSON.parse(this.env.VAPID));
 const res=await fetch(sub.endpoint,{...payload,redirect:'manual',headers:{...Object.fromEntries(new Headers(payload.headers)),Urgency:'high'}});
 if([404,410].includes(res.status)&&this.db.get('push'+slot)?.endpoint===sub.endpoint)this.db.delete('push'+slot);
 }
 async fetch(req){
 const {action,key,index,id,until,subscription,account,body,nonce,before}=await req.json(),now=Date.now();
 const db=this.db;
 if(action==='login'){
 const sid=crypto.randomUUID();
 db.delete('push'+index);
 db.put('s'+index,{sid,until});
 return Response.json({sid});
 }
 const slot=[0,1].find(i=>{const s=db.get('s'+i);return s&&s.sid===key&&s.until>now});
 if(slot===undefined||(account>=0&&slot!==account))return new Response(null,{status:401});
 // The two verified participants share one private timeline. Namespace the
 // records by both identities so changing the pair never exposes old entries.
 const pair='dm:'+JSON.stringify(JSON.parse(this.env.ACCOUNTS))+':';
 const latest=()=>db.get(pair+'head')||0;
 function append(entry){
   const seq=latest()+1;
   db.put(pair+seq,{...entry,seq});
   db.put(pair+'head',seq);
   return seq;
 }
 let c=db.get('line');
 function finishCall(outcome,at=now){
   if(!c)return;
   const start=c.started||c.answered||at;
   append({kind:'video',from:c.from,at:start,outcome:c.live?'completed':outcome,
     seconds:c.answered?Math.max(0,Math.floor((at-c.answered)/1000)):0});
   db.delete('line');c=null;
 }
 if(c&&c.expires<=now)finishCall('missed',c.live?Math.min(...c.ping):c.expires);
 if(action==='history'||action==='message'){
   if(action==='message'){
     if(typeof body!=='string'||!body.trim()||body.length>2000||typeof nonce!=='string'||!/^[a-f0-9-]{36}$/.test(nonce))return new Response(null,{status:400});
     const unique=pair+'sent:'+slot+':'+nonce;
     if(!db.get(unique)){
       const seq=append({kind:'text',from:slot,at:now,body:body.trim()});
       db.put(unique,seq);
     }
   }
   const head=latest();
   const high=Number.isSafeInteger(before)&&before>0?Math.min(head,before-1):head;
   const low=Math.max(1,high-29);
   const entries=[];
   for(let i=low;i<=high;i++)entries.push(db.get(pair+i));
   return Response.json({head,entries,older:low>1});
 }
 if(action==='peek')return Response.json({incoming:c&&!c.live&&c.from!==slot?c.id:null});
 if(action==='subscribe')db.put('push'+slot,subscription);
 if(action==='unsubscribe')db.delete('push'+slot);
 if(action==='logout'){db.delete('push'+slot);db.delete('s'+slot);finishCall(c?.from===slot?'cancelled':'declined');return Response.json({})}
 // Optional one-use room inventory. Consume only on answer, never on ring.
 const freeRoom=()=>JSON.parse(this.env.ROOMS).find(item=>!db.get('used:'+item.id));
 if(action==='dial'&&!c&&this.env.ROOMS&&!freeRoom())return new Response(null,{status:409});
 if(action==='dial'&&!c){c={id:crypto.randomUUID(),from:slot,started:now,expires:now+60000,live:false};
 const sub=db.get('push'+(1-slot));
 if(sub)this.ctx.waitUntil(this.notify(1-slot,sub).catch(()=>console.warn('Call push failed')));
 }
 if(c&&id===c.id){
 if(action==='answer'&&c.from!==slot&&!c.live){
 if(this.env.ROOMS){
   const room=freeRoom();
   if(!room){finishCall('unavailable');return new Response(null,{status:409})}
   db.put('used:'+room.id,true);c.room=room.id;
 }
 c.live=true;c.answered=now;c.ping=[now,now]}
 if(c.live){
 if(action==='requestRec'&&!c.rec)c.rec={owner:slot,ok:false};
 if(action==='acceptRec'&&c.rec&&c.rec.owner!==slot)c.rec.ok=true;
 if(action==='stopRec')delete c.rec;
 }
 if(action==='end')finishCall(c.from===slot?'cancelled':'declined');
 }
 if(c?.live){c.ping[slot]=now;c.expires=Math.min(...c.ping)+90000}
 if(c&&(action==='dial'||c.live))db.put('line',c);
 return Response.json({slot,room:c?.room,head:latest(),alerts:!!db.get("push"+slot),rec:c?.rec,id:c?.id,state:!c?'ready':c.live?'live':c.from===slot?'calling':'incoming'})
 }
}
