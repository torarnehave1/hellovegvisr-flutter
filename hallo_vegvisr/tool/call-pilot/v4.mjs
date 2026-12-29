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
 const params=await req.json();
 const {phone,code,action,id,userId,subscription,body,nonce,before,kind,protocol,target,name,enabled}=params;
 const send=path==='/call/send',until=Date.now()+30*86400000;
 const reject=()=>reply({error:'Check the invited number and code.'},403);
 const limited=()=>reply({error:'Please wait a minute before retrying.'},429);
 const rpc=data=>env.LINE.get(env.LINE.idFromName('pilot')).fetch('https://line/',{method:'POST',body:JSON.stringify(data)});
 function cookie(data,key){const r=reply(data);r.headers.set('Set-Cookie','__Secure-halloCall='+key+'; Path=/call/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(key?2592000:0));return r}
 if(path==='/call/line'){
  const key=req.headers.get('Cookie')?.match(/(?:^|; *)__Secure-halloCall=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if(!key||!['users','addUser','setActive','connect','history','message','peek','subscribe','unsubscribe','status','dial','answer','end','logout','requestRec','acceptRec','stopRec'].includes(action))return reply({},401);
  if(action==='subscribe'&&!valid(subscription))return reply({},400);
  if(action==='connect'&&!(await env.LIMIT.limit({key:'connect:'+key})).success)return limited();
  const r=await rpc({action,key,id,userId,subscription,body,nonce,before,kind,protocol,target,phone,name,enabled});
  if(action==='logout')return cookie({},'');
  const data=await r.json();
  if(!r.ok)return reply(data,r.status);
  if(data.state&&env.VAPID)data.publicKey=JSON.parse(env.VAPID).publicKey;
  return reply(data);
 }
 if(path==='/call/available'){
  if(typeof userId!=='string'||!userId)return reply({eligible:false});
  const found=await rpc({action:'eligible',userId});
  if(found.ok)return reply({eligible:true});
  if(!phone||!(await env.LIMIT.limit({key:'available:'+req.headers.get('CF-Connecting-IP')})).success)return reply({eligible:false});
  return reply({eligible:(await rpc({action:'allowed',phone,userId})).ok});
 }
 if(!(await env.LIMIT.limit({key:'ip:'+req.headers.get('CF-Connecting-IP')})).success)return limited();
 const full=normalize(phone);
 if(!full||!(await rpc({action:'allowed',phone:full,userId})).ok)return reject();
 if(!send&&(typeof code!=='string'||!/^\d{6}$/.test(code)))return reject();
 if(!(await (send?env.SEND:env.LIMIT).limit({key:'otp:'+full})).success)return limited();
 const res=await fetch('https://smsgway.vegvisr.org/api/auth/phone/'+(send?'send':'verify')+'-code',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(send?{phone:full,halloCallWebOtp:true}:{phone:full,code})});
 const x=await res.json();
 if(!res.ok||x.success!==true||x.phone!==full)return reject();
 if(send)return reply({ok:true});
 if(!x.user_id||userId!==undefined&&userId!==String(x.user_id))return reject();
 const login=await rpc({action:'login',phone:full,userId:String(x.user_id),until});
 if(!login.ok)return reject();
 return cookie({ok:true},(await login.json()).sid);
 }catch{return reply({error:'Service unavailable. Try again.'},503)}
}}
function normalize(raw){
 if(typeof raw!=='string')return '';
 const n=raw.replace(/[\s()-]/g,'').replace(/^\+47/,'');
 return /^\d{8}$/.test(n)&&n!=='12003400'?'+47'+n:'';
}
const fail=(status,error='Unavailable')=>Response.json({error},{status});
export class PilotLine {
 constructor(state,env){this.db=state.storage.kv;this.ctx=state;this.env=env}
 async notify(slot,sub,kind){
 const payload=await buildPushPayload({data:kind==='voice'?'voice':'incoming',options:{ttl:40}},sub,JSON.parse(this.env.VAPID));
 const res=await fetch(sub.endpoint,{...payload,redirect:'manual',headers:{...Object.fromEntries(new Headers(payload.headers)),Urgency:'high'}});
 if([404,410].includes(res.status)&&this.db.get('push'+slot)?.endpoint===sub.endpoint)this.db.delete('push'+slot);
 }
 async realtime(path,body){
   const response=await fetch('https://api.cloudflare.com/client/v4/accounts/02058bbc18d35ea67d908c637441d414/realtime/kit/b5e92368-8d5d-4fca-9177-beeb48cca96c/'+path,{
     method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+this.env.REALTIME,'Content-Type':'application/json'},
     signal:AbortSignal.timeout(10000),body:JSON.stringify(body)
   });
   const data=await response.json();
   if(!response.ok||!data.success||!data.data)throw Error('Realtime service unavailable');
   return data.data;
 }
 async provision(c,people){
   const db=this.db,pk='meeting:'+c.members.join(':');
   let room=db.get(pk);
   if(!room){
     room=(await this.realtime('meetings',{title:'Hallo private call',persist_chat:false,record_on_start:false})).id;
     if(!room)throw Error('Missing meeting');
     db.put(pk,room);
   }
   const tokens={};
   await Promise.all(c.members.map(async i=>{
     const user=await this.realtime('meetings/'+room+'/participants',{
       name:people[i].label,preset_name:'group_call_participant',custom_participant_id:c.id+'-'+i,
       token:{expires_on:new Date(Date.now()+15*60000).toISOString()}
     });
     if(!user.token)throw Error('No participant');
     tokens[i]=user.token;
   }));
   return tokens;
 }
 async fetch(req){
 const {action,key,id,userId,until,subscription,body,nonce,before,kind,protocol,target,name,phone,enabled}=await req.json(),now=Date.now();
 const db=this.db,legacy=JSON.parse(this.env.TEST),accounts=JSON.parse(this.env.ACCOUNTS);
 const admins=JSON.parse(this.env.MANAGERS||'[]');
 const users=db.get('members')||accounts.map((uid,i)=>({uid,phone:legacy.phones[i],label:i?'iPhone':'Android',enabled:true,links:[1-i]}));
 const full=normalize(phone);
 const member=users.findIndex(u=>u.phone===full);
 const ok=data=>Response.json(data||{ok:true});
 if(action==='eligible')return users.some(u=>u.enabled&&u.uid===userId)?ok():fail(403);
 if(['allowed','login'].includes(action)){
   const u=users[member];
   if(!u?.enabled||(userId!==undefined&&u.uid&&userId!==u.uid))return fail(403);
   if(action==='allowed')return ok();
   if(!userId||users.some((u,i)=>i!==member&&u.uid===userId))return fail(403);
   u.uid=userId;db.put('members',users);
   const sid=crypto.randomUUID();
   db.delete('push'+member);db.put('s'+member,{sid,until});
   return ok({sid});
 }
 const slot=users.findIndex((u,i)=>{const s=db.get('s'+i);return u.enabled&&s&&s.sid===key&&s.until>now});
 const self=users[slot];
 if(!self||(userId!==undefined&&self.uid!==userId))return fail(401);
 const admin=slot<2&&admins.includes(slot);
 const canConnect=admin||this.env.SELF_SERVICE_CONTACTS==='true';
 const linked=i=>Number.isInteger(i)&&self.links.includes(i)&&users[i]?.enabled;
 const members=(a,b)=>[a,b].sort((x,y)=>x-y);
 const prefix=ids=>'dm:'+JSON.stringify(ids.map(i=>users[i].uid))+':';
 const getLine=i=>db.get('busy:'+i);
 function append(pair,entry){
   const seq=(db.get(pair+'head')||0)+1;
   db.put(pair+seq,{...entry,seq});db.put(pair+'head',seq);return seq;
 }
 function save(c){for(const i of c.members)db.put('busy:'+i,c)}
 function finish(c,outcome,at=now){
   if(!c||getLine(c.from)?.id!==c.id)return;
   append(prefix(c.members),{kind:c.kind||'video',from:c.from,at:c.started||at,outcome:c.live?'completed':outcome,
    seconds:c.answered?Math.max(0,Math.floor((at-c.answered)/1000)):0});
   for(const i of c.members)db.delete('busy:'+i);
 }
 function current(i){
   const c=getLine(i);
   if(c&&c.expires<=now){finish(c,'missed',c.live?Math.min(...Object.values(c.ping)):c.expires);return null}
   return c;
 }
 const old=db.get('line');
 if(old){old.members=[0,1];save(old);db.delete('line')}
 let c=current(slot);
 if(action==='logout'){
   db.delete('push'+slot);db.delete('s'+slot);finish(c,c?.from===slot?'cancelled':'declined');return ok();
 }
 if(action==='connect'){
   if(!canConnect)return fail(403);
   if(!full)return fail(400,'Enter a Norwegian mobile number.');
   if(member===slot)return fail(400,'This is your own number.');
   if(member>=0){
     if(!users[member].enabled)return fail(409,admin?'Reactivate this person in Manage users.':'No approved contact found.');
     if(!linked(member)){
       self.links.push(member);users[member].links.push(slot);db.put('members',users);
     }
     return ok({added:true,verified:!!users[member].uid});
   }
   if(!admin)return fail(404,'No approved contact found.');
 }
 if(['users','addUser','setActive','connect'].includes(action)){
   if(!admin)return fail(403);
   if(action==='addUser'||action==='connect'){
     const label=typeof name==='string'?name.trim():'';
     if(!label||label.length>48||!full)return fail(400,'Enter a name and a Norwegian mobile number.');
     if(member>=0)return fail(409,'Already listed. Reactivate the user if needed.');
     const index=users.length;
     users.push({label,phone:full,enabled:true,uid:null,links:[slot]});
     self.links.push(index);db.put('members',users);
     if(action==='connect')return ok({added:true,verified:false});
   }
   if(action==='setActive'){
     if(!Number.isInteger(target)||!users[target]||admins.includes(target)||typeof enabled!=='boolean')return fail(400);
     users[target].enabled=enabled;db.put('members',users);
     if(!enabled){finish(current(target),'cancelled');db.delete('s'+target);db.delete('push'+target)}
   }
   return ok({users:users.map((u,i)=>({id:i,name:u.label,phone:u.phone,enabled:u.enabled,verified:!!u.uid,admin:admins.includes(i)}))});
 }
 if(action==='peek')return ok({admin,incoming:c&&!c.live&&c.from!==slot?c.id:null});
 if(action==='subscribe')db.put('push'+slot,subscription);
 if(action==='unsubscribe')db.delete('push'+slot);
 // A pre-upgrade tab may omit the recipient. Only the original pair had
 // that single-contact interface. Never infer a target for added users.
 const chosen=target===undefined&&slot<2?1-slot:target;
 const canChat=linked(chosen)&&!!users[chosen].uid;
 if(['history','message'].includes(action)){
   if(!canChat)return fail(403);
   const pair=prefix(members(slot,chosen));
   if(action==='message'){
     if(typeof body!=='string'||!body.trim()||body.length>2000||typeof nonce!=='string'||!/^[a-f0-9-]{36}$/.test(nonce))return fail(400);
     const unique=pair+'sent:'+slot+':'+nonce;
     if(!db.get(unique))db.put(unique,append(pair,{kind:'text',from:slot,at:now,body:body.trim()}));
   }
   const head=db.get(pair+'head')||0;
   const high=Number.isSafeInteger(before)&&before>0?Math.min(head,before-1):head;
   const low=Math.max(1,high-29),entries=[];
   for(let i=low;i<=high;i++)entries.push(db.get(pair+i));
   return ok({head,entries,older:low>1});
 }
 if(c?.kind==='voice'&&protocol!==2&&['status','answer','dial'].includes(action))return fail(409);
 if(action==='dial'){
   if(!canChat)return fail(403,'This contact needs to verify their phone first.');
   if(c||current(chosen))return fail(409,'One of you is already on a call.');
   const ids=members(slot,chosen);
   if(ids[1]>1&&!this.env.REALTIME)return fail(503,'Calling is not enabled for this contact.');
   c={id:crypto.randomUUID(),members:ids,from:slot,kind:kind==='voice'?'voice':'video',started:now,expires:now+60000,live:false};
   save(c);
   const sub=db.get('push'+chosen);
   if(sub)this.ctx.waitUntil(this.notify(chosen,sub,c.kind).catch(()=>console.warn('Call push failed')));
 }
 if(c&&id===c.id){
   if(action==='answer'&&c.from!==slot&&!c.live&&!c.joining){
     if(c.members[1]>1){
       c.joining=true;save(c);
       try{c.tokens=await this.provision(c,users)}
       catch{finish(c,'failed');return fail(503,'Could not connect the call. Try again.')}
       if(current(slot)?.id!==c.id||db.get('s'+slot)?.sid!==key){finish(c,'cancelled');return fail(409)}
       delete c.joining;
     }
     c.live=true;c.answered=Date.now();c.ping=Object.fromEntries(c.members.map(i=>[i,c.answered]));
   }
   if(c.live){
     if(action==='requestRec'&&c.kind!=='voice'&&!c.rec)c.rec={owner:slot,ok:false};
     if(action==='acceptRec'&&c.rec&&c.rec.owner!==slot)c.rec.ok=true;
     if(action==='stopRec')delete c.rec;
   }
   if(action==='end'){finish(c,c.from===slot?'cancelled':'declined');c=null}
 }
 if(c?.live){c.ping[slot]=Date.now();c.expires=Math.min(...Object.values(c.ping))+90000;save(c)}
 const peerId=c?c.members.find(i=>i!==slot):linked(chosen)?chosen:null;
 const contacts=[...self.links,slot].filter(i=>users[i]?.enabled&&(target!==undefined||slot>=2||i<2)).map(i=>{
   const u=users[i],head=i!==slot&&u.uid?db.get(prefix(members(slot,i))+'head')||0:0;
   return {id:i,self:i===slot,label:u.label,suffix:u.phone.slice(-4),verified:!!u.uid,head,calling:!!this.env.REALTIME||Math.max(slot,i)<2};
 });
 return ok({slot,admin,canConnect,contacts,peerId,peer:users[peerId]?.label,head:contacts.find(x=>x.id===chosen)?.head||0,
   kind:c?.kind||'video',alerts:!!db.get('push'+slot),rec:c?.rec,id:c?.id,
   token:c?.live?(c.members[1]<2?legacy.tokens[slot]:c.tokens[slot]):undefined,
   state:!c?'ready':c.live?'live':c.from===slot?'calling':'incoming'});
 }
}
