import w,{PilotLine} from './v4.mjs'
import assert from 'node:assert/strict'
const kv=new Map();kv.put=kv.set
const line=new PilotLine({storage:{kv}})
const pass={limit:async()=>({success:true})},env={LINE:{idFromName:()=>1,get:()=>({fetch:(u,o)=>line.fetch(new Request(u,o))})},LIMIT:pass,SEND:pass,TEST:JSON.stringify({phones:['+4700000001','+4700000002'],tokens:['a','b'],until:'2099-01-01'})}
env.ACCOUNTS='[\"one\",\"two\"]';line.env=env
global.fetch=async (url,o)=>{let {phone,code,halloCallWebOtp}=JSON.parse(o.body);return Response.json({phone,success:code==='999999'||halloCallWebOtp===true,user_id:({'00000001':'one','00000002':'two'})[phone.slice(-8)]||phone.slice(-8)})}
let cookies=['','']
async function api(i,path,params){
const r=await w.fetch(new Request('https://hallo.vegr.ai/call/'+path,{method:'POST',headers:{Origin:'https://hallo.vegr.ai','Content-Type':'application/json',Cookie:cookies[i]},body:JSON.stringify(params)}),env)
if(r.headers.has('set-cookie'))cookies[i]=r.headers.get('set-cookie').split(';')[0]
return {...await r.json(),status:r.status}
}
let id
async function action(i,action){let x=await api(i,'line',{action,id});if(x.id)id=x.id;return x}
assert.equal((await action(0,'status')).status,401)
for(let i of [0,1]){
const phone='0000000'+(i+1)
assert.equal((await api(i,'send',{phone})).ok,true)
assert.equal((await api(i,'verify',{phone,code:'000000'})).status,403)
assert.equal((await api(i,'verify',{phone,code:'999999'})).ok,true)
assert.equal((await action(i,'status')).state,'ready')
}
env.ACCOUNTS='["one","two"]'
assert.equal((await api(0,'available',{userId:'three'})).eligible,false)
assert.equal((await api(0,'available',{userId:'two'})).eligible,true)
assert.equal((await api(0,'line',{action:'status',userId:'two'})).status,401)
const generate=async()=>{
 const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 return {privateKey:(await crypto.subtle.exportKey('jwk',k.privateKey)).d,publicKey:Buffer.from(await crypto.subtle.exportKey('raw',k.publicKey)).toString('base64url')}
}
env.VAPID=JSON.stringify({...await generate(),subject:'https://hallo.vegr.ai'})
line.env=env
const queue=[]
line.ctx.waitUntil=p=>queue.push(p)
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/mock',keys:{auth:Buffer.alloc(16).toString('base64url'),p256dh:(await generate()).publicKey}}
assert.equal((await api(1,'line',{action:'subscribe',subscription:{...subscription,endpoint:'https://invalid.example'}})).status,400)
assert.equal((await api(1,'line',{action:'subscribe',subscription})).alerts,true)
let pushed=0
global.fetch=async (url,o)=>{assert.equal(url,subscription.endpoint);assert.ok(o.body.byteLength>32);assert.equal(o.headers.ttl,'40');pushed++;return new Response(null,{status:201})}
await action(0,'dial')
await Promise.all(queue)
assert.equal(pushed,1)
assert.equal((await api(1,'line',{action:'peek',userId:'two'})).incoming,id)
assert.equal((await api(0,'line',{action:'peek',userId:'one'})).incoming,null)
assert.equal((await api(1,'line',{action:'unsubscribe'})).alerts,false)
assert.equal((await action(0,'dial')).status,409)
assert.equal((await action(0,'answer')).token,undefined)
assert.equal((await action(1,'status')).state,'incoming')
assert.equal((await action(1,'end')).state,'ready')
assert.equal((await action(1,'dial')).state,'calling')
assert.equal((await action(0,'answer')).token,'a')
assert.equal((await action(1,'status')).token,'b')
assert.equal((await action(1,'requestRec')).rec.ok,false);assert.equal((await action(1,'acceptRec')).rec.ok,false);assert.equal((await action(0,'acceptRec')).rec.ok,true);assert.equal((await action(0,'stopRec')).rec,undefined)
assert.equal((await action(1,'end')).state,'ready')
const history=async i=>api(i,'line',{action:'history'})
const before=(await history(1)).entries
assert.deepEqual(before.map(x=>x.outcome),['declined','completed'])
const msg={action:'message',nonce:crypto.randomUUID(),body:'Hello',from:1}
assert.equal((await api(0,'line',{...msg,userId:'two'})).status,401)
await api(0,'line',msg);await api(0,'line',msg)
assert.equal((await history(1)).entries.length,3)
assert.equal((await history(1)).entries.at(-1).from,0)
assert.equal((await history(1)).entries.at(-1).body,'Hello')
await action(0,'dial');await action(0,'end')
assert.equal((await history(1)).entries.at(-1).outcome,'cancelled')
await action(1,'dial');kv.get('busy:1').expires=Date.now()-1
assert.equal((await history(0)).entries.at(-1).outcome,'missed')
for(let i=0;i<31;i++)await api(1,'line',{...msg,nonce:crypto.randomUUID()})
assert.equal((await history(0)).entries.length,30)
assert.equal((await api(0,'line',{action:'history',before:7})).entries.length,6)
for(let i=0;i<12;i++){
 const kind=i%2?'video':'voice'
 const dial=await api(0,'line',{action:'dial',kind,protocol:2})
 assert.equal(dial.kind,kind)
 assert.notEqual(dial.id,id)
 id=dial.id
 assert.equal(dial.token,undefined)
 if(kind==='voice')assert.equal((await action(1,'answer')).status,409)
 const incoming=await api(1,'line',{action:'status',protocol:2})
 assert.equal(incoming.kind,kind)
 const answer=await api(1,'line',{action:'answer',id,protocol:2})
 assert.equal(answer.token,'b')
 assert.equal((await api(0,'line',{action:'status',protocol:2})).token,'a')
 await action(1,'end')
 assert.equal((await history(0)).entries.at(-1).kind,kind)
}
// Additional verified testers. No requests leave this mock.
env.MANAGERS='[0]'
const request=(i,action,params={})=>api(i,'line',{action,protocol:2,...params})
assert.equal((await request(1,'users')).status,403)
assert.equal((await request(1,'addUser',{phone:'00000003',name:'T'})).status,403)
assert.equal((await request(0,'setActive',{target:0,enabled:false})).status,400)
env.MANAGERS='[0,1]'
for(const i of [0,1]){
 assert.equal((await request(i,'users')).users.filter(u=>u.admin).length,2)
 assert.equal((await request(i,'status')).canConnect,true)
 assert.equal((await request(i,'setActive',{target:1-i,enabled:false})).status,400)
}
let calls=0
global.fetch=async (url,o)=>{
 calls++
 const {phone,code}=JSON.parse(o.body)
 return Response.json({phone,success:code==='999999',user_id:phone.slice(-8)})
}
for(const i of [2,3]){
 const phone='0000000'+(i+1)
 assert.equal((await api(i,'send',{phone})).status,403)
 const old=calls
 const contact=await request(0,'connect',{phone,name:'Tester '+i})
 assert.equal(contact.added,true)
 const user=await request(0,'users')
 assert.equal(calls,old)
 assert.equal(user.users.at(-1).verified,false)
 assert.equal((await request(0,'addUser',{phone,name:'Duplicate'})).status,409)
 assert.equal((await api(i,'available',{phone,userId:phone})).eligible,true)
 assert.equal((await api(i,'verify',{phone,code:'999999'})).ok,true)
 assert.equal((await request(i,'users')).status,403)
 assert.equal((await request(i,'status')).contacts.length,2)
 assert.equal((await request(i,'status',{userId:'one'})).status,401)
 assert.equal((await request(i,'history',{target:1})).status,403)
 assert.equal((await request(i,'history',{target:0})).entries.length,0)
}
assert.equal((await request(2,'dial',{target:3})).status,403)
assert.equal((await request(2,'status')).canConnect,false)
assert.equal((await request(2,'connect',{phone:'+4700000004'})).status,403)
assert.equal((await request(2,'connect',{phone:'+4700000005',name:'No'})).status,403)
assert.equal((await request(1,'connect',{phone:'+4700000005',name:'Added on iPhone'})).added,true)
assert.equal((await request(0,'connect',{phone:'+4700000005',name:'Existing'})).added,true)
assert.equal((await request(0,'users')).users.length,5)
assert.equal((await request(1,'connect',{phone:'+4700000003'})).verified,true)
assert.equal((await request(2,'history',{target:1})).entries.length,0)
// Future opt-in allows only linking existing approved contacts.
env.SELF_SERVICE_CONTACTS='true'
assert.equal((await request(2,'connect',{phone:'+4700000004'})).status,200)
assert.equal((await request(2,'connect',{phone:'+4700000006'})).status,404)
assert.equal((await request(2,'addUser',{phone:'+4700000006',name:'No'})).status,403)
delete env.SELF_SERVICE_CONTACTS
assert.equal((await request(2,'dial',{target:3})).status,503)
assert.equal((await request(2,'message',{target:3,nonce:crypto.randomUUID(),body:'Only for 3'})).status,200)
assert.equal((await request(3,'history',{target:2})).entries[0].body,'Only for 3')
assert.equal((await request(0,'history',{target:2})).entries.length,0)
env.REALTIME='test'
let meetings=0
global.fetch=async(url,o)=>{
 // Workers throw on redirect:'error', which Node accepts.
 assert.ok(['follow','manual'].includes(o.redirect),'Workers reject redirect: '+o.redirect)
 const req=JSON.parse(o.body)
 if(url.endsWith('/meetings'))return Response.json({success:true,data:{id:'m'+(++meetings)}})
 return Response.json({success:true,data:{token:url.split('/').at(-2)+'-'+req.name}})
}
const first=await request(0,'dial',{target:1})
const second=await request(2,'dial',{target:3})
assert.equal((await request(3,'dial',{target:0})).status,409)
assert.equal((await request(3,'answer',{id:first.id})).token,undefined)
assert.equal((await request(1,'answer',{id:first.id})).token,'b')
assert.equal((await request(3,'answer',{id:second.id})).token,'m1-Tester 3')
assert.equal((await request(2,'status')).token,'m1-Tester 2')
await request(2,'end',{id:second.id})
assert.equal((await request(1,'status')).state,'live')
await request(1,'end',{id:first.id})
const again=await request(3,'dial',{target:2})
assert.equal((await request(2,'answer',{id:again.id})).token,'m1-Tester 2')
assert.equal(meetings,1)
assert.equal((await request(0,'setActive',{target:3,enabled:false})).status,200)
assert.equal((await request(3,'history',{target:2})).status,401)
assert.equal((await request(2,'status')).state,'ready')
assert.equal((await request(2,'dial',{target:3})).status,403)
assert.equal((await request(0,'setActive',{target:3,enabled:true})).status,200)
assert.equal((await request(3,'status')).status,401)
const distinct=await request(0,'dial',{target:2})
assert.equal((await request(2,'answer',{id:distinct.id})).token,'m2-Tester 2')
await request(2,'end',{id:distinct.id})
assert.equal(meetings,2)
await action(0,'logout')
assert.equal((await history(0)).status,401)
assert.equal((await action(0,'status')).status,401)
console.log("PASS")
