const $=id=>document.getElementById(id),statusMsg=t=>$('status').textContent=t;
let token,meeting,interval,active=false;
function prefill(){
 try{
  if(JSON.parse(localStorage.getItem('flutter.logged_in'))!==true)return;
  const saved=JSON.parse(localStorage.getItem('flutter.user_phone'));
  const digits=String(saved).replace(/[\s-]/g,'').replace(/^\+47/,'');
  if(/^\d{8}$/.test(digits))$('phone').value=digits;
 }catch{}
}
prefill();
let accepted=false,otpWait,callId,phase='ready',busy=false,connecting=false,verified=false;
const input=$('code');
function digits(){
 input.value=input.value.replace(/\D/g,'').slice(0,6);
 [...$('cells').children].forEach((el,i)=>{el.textContent=input.value[i]||'';el.classList.toggle('next',i===input.value.length)});
}
function cancelOTP(){otpWait?.abort();otpWait=null}
function listen(){
 cancelOTP();digits();
 if(!('OTPCredential' in window)||!navigator.credentials?.get)return;
 const ctrl=otpWait=new AbortController();
 setTimeout(()=>ctrl.abort(),240000);
 navigator.credentials.get({otp:{transport:['sms']},signal:ctrl.signal}).then(otp=>{
 if(otp?.code&&!ctrl.signal.aborted&&otpWait===ctrl&&!input.value){input.value=otp.code;digits();statusMsg('Code filled. Tap Verify code.')}
 }).catch(()=>{});
}
input.oninput=digits;
input.onchange=digits;
addEventListener('pagehide',cancelOTP);
const embedded=parent!==window;
const appUser=()=>embedded?(JSON.parse(localStorage.getItem('flutter.user_id'))||''):undefined;
let alerts=false,publicKey,changing=false;
let view='Contacts',me,peer,head=-1,loading=false,older=false,attempt;
const rows=new Map();
const camera='<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="1" y="5" width="15" height="14" rx="3"/><path d="M18 9L23 6V18L18 15Z"/></svg>';
const timeline=$('timeline'),draft=$('draft');
const dial=()=>{if(phase==='ready'&&!busy)$('join').click()};
$('videoChat').innerHTML=camera;
$('videoChat').onclick=dial;
function display(){
 const ready=phase==='ready'&&verified;
 $('thread').hidden=!ready||!['Chat','Calls'].includes(view);
 $('tabs').hidden=!ready;
 $('composer').hidden=view==='Calls';
 $('peerName').textContent=view==='Calls'?'Calls · '+peer:peer;
 for(const el of $('tabs').children)el.setAttribute('aria-pressed',String(el.textContent===view));
 if(ready)document.querySelector('h1').textContent='Contacts';
}
function navigate(to){
 view=to;
 display();
 renderThread(true);
 if(!$('thread').hidden)refresh();
}
$('returnList').onclick=()=>navigate('Contacts');
for(const el of $('tabs').children)el.onclick=()=>navigate(el.textContent);
function element(tag,cls,text){
 const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;
}
function describe(item){
 if(item.kind==='text')return item.body;
 if(item.outcome==='completed')return item.from===me?'Outgoing video call':'Incoming video call';
 if(item.outcome==='missed'&&item.from===me)return 'No answer';
 return item.outcome[0].toUpperCase()+item.outcome.slice(1)+' video call';
}
function renderThread(force=false,prepend=false){
 const entries=[...rows.values()].sort((a,b)=>a.seq-b.seq);
 const last=entries.at(-1);
 if($('preview'))$('preview').textContent=last?describe(last).replace(/\s+/g,' '):'Open private chat';
 if($('thread').hidden)return;
 const prev=timeline.scrollHeight,scroll=timeline.scrollTop;
 const bottom=prev-scroll-timeline.clientHeight<70;
 timeline.replaceChildren();
 if(older){
   const more=element('button','','Load earlier');more.id='older';
   more.onclick=()=>refresh(entries[0].seq);
   timeline.append(more);
 }
 let day='',count=0;
 for(const item of entries){
   if(view==='Calls'&&item.kind!=='video')continue;
   const when=new Date(item.at),date=when.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
   if(day!==date){day=date;timeline.append(element('div','day',day))}
   const time=when.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});
   const mine=item.from===me?' mine':'';
   if(item.kind==='video'){
     const card=element('button','bubble event '+item.outcome+mine,'');
     const label=element('div','',describe(item));
     const duration=item.outcome==='completed'?' · '+Math.floor(item.seconds/60)+':'+String(item.seconds%60).padStart(2,'0'):'';
     label.append(element('small','',time+duration+' · Call again'));
     card.innerHTML=camera;card.prepend(label);card.onclick=dial;timeline.append(card);
   }else{
     const msg=element('div','bubble'+mine,item.body);
     msg.append(element('time','',time));timeline.append(msg);
   }
   count++;
 }
 if(!count)timeline.append(element('div','day',view==='Calls'?'No calls in this history':'Start a conversation with '+peer));
 timeline.scrollTop=prepend?scroll+timeline.scrollHeight-prev:force||bottom?timeline.scrollHeight:scroll;
}
async function chatRequest(data){
 const r=await fetch('/call/line',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,userId:appUser()})});
 if(!r.ok)throw Error();
 return r.json();
}
function merge(data,prepend=false){
 const first=data.entries[0]?.seq;
 if(first&&(!rows.size||first<=Math.min(...rows.keys())||first>head+1))older=data.older;
 if(!prepend&&first>head+1&&head>=0)rows.clear();
 for(const entry of data.entries)rows.set(entry.seq,entry);
 head=Math.max(head,data.head);
 renderThread(false,prepend);
}
async function refresh(before){
 if(loading||!verified)return;
 loading=true;
 try{
   const data=await chatRequest({action:'history',before});
   if(before||data.head>=head)merge(data,!!before);
   if($('chatError').textContent.startsWith('Unable to load'))$('chatError').textContent='';
 }catch{$('chatError').textContent='Unable to load messages. Try again.'}
 finally{loading=false}
}
draft.oninput=()=>{draft.style.height='auto';draft.style.height=draft.scrollHeight+'px'};
$('composer').onsubmit=async e=>{
 e.preventDefault();
 const body=draft.value.trim();
 if(!body||$('sendText').disabled)return;
 if(attempt?.body!==body)attempt={body,nonce:crypto.randomUUID()};
 $('sendText').disabled=true;
 try{
   const result=await chatRequest({action:'message',...attempt});
   attempt=null;
   if(draft.value.trim()===body){draft.value='';draft.oninput()}
   $('chatError').textContent='';
   merge(result);timeline.scrollTop=timeline.scrollHeight;
 }catch{$('chatError').textContent='Message not confirmed. Tap send to retry.'}
 finally{$('sendText').disabled=false}
};
function fitChat(){
 const vv=window.visualViewport;
 if(vv){$('thread').style.height=vv.height+'px';$('thread').style.top=vv.offsetTop+'px'}
}
window.visualViewport?.addEventListener('resize',fitChat);
window.visualViewport?.addEventListener('scroll',fitChat);
fitChat();

function contacts(data){
 me=data.slot;peer=data.peer;
 if(data.head!==head&&phase==='ready')refresh();
 display();
 const list=$('contacts');
 list.hidden=phase!=='ready'||!data.contacts;
 $('alerts').hidden=phase!=='ready'||!data.publicKey;
 publicKey=data.publicKey;
 alerts=data.alerts;
 $('alerts').textContent=alerts?'Turn off call alerts':'Enable call alerts';
 if(list.hidden||list.childElementCount)return;
 for(const person of data.contacts.sort((a,b)=>Number(a.self)-Number(b.self))){
  const row=document.createElement('div');row.className='person';
  row.innerHTML='<span></span><div><strong></strong><small></small></div>';
  row.querySelector('span').textContent=person.label[0].toUpperCase();
  row.querySelector('strong').textContent=person.label+(person.self?' · You':'');
  row.querySelector('small').textContent='+47 •••• '+person.suffix;
  if(!person.self){
   const who=document.createElement('button');
   who.className='who';who.onclick=()=>navigate('Chat');
   const info=row.querySelector('div');
   who.append(...info.childNodes);info.replaceWith(who);
   who.querySelector('small').id='preview';
   who.querySelector('small').textContent='Open private chat';
   const button=document.createElement('button');button.className='dial';
   button.setAttribute('aria-label','Video call '+person.label);
   button.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="1" y="5" width="15" height="14" rx="3"/><path d="M18 9L23 6V18L18 15Z"/></svg>';
   button.onclick=()=>{if(phase==='ready'&&!busy)$('join').click()};
   row.append(button);
  }
  list.append(row);
 }
}
$('alerts').onclick=async()=>{
 if(changing)return;
 changing=true;$('alerts').disabled=true;
 try{
  const enable=!alerts;
  if(enable&&(!window.Notification||!window.PushManager||!navigator.serviceWorker))return statusMsg('Open Hallo from your Home Screen to enable call alerts.');
  if(enable&&await Notification.requestPermission()!=='granted')return statusMsg('Allow notifications for Hallo in your phone settings.');
  const reg=await navigator.serviceWorker.register('/call/push.js',{scope:'/call/push/'});
  for(let i=0;i<80&&reg.active?.state!=='activated';i++)await new Promise(resolve=>setTimeout(resolve,100));
  let subscription=await reg.pushManager.getSubscription();
  if(enable&&!subscription)subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
  const r=await fetch('/call/line',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:enable?'subscribe':'unsubscribe',subscription:enable?subscription:undefined,userId:appUser()})});
  if(!r.ok)throw Error();
  if(!enable)await subscription?.unsubscribe();
  statusMsg(enable?'Call alerts enabled on this phone.':'Call alerts off.');
  await update();
 }catch{statusMsg('Could not update alerts. Check permissions and reopen Hallo from your Home Screen.')}
 finally{changing=false;$('alerts').disabled=false}
};
if(embedded){
 $('hint').textContent='Verify your number once to open your private call contacts.';
 document.querySelector('h1').textContent='Contacts';
 $('back').onclick=async e=>{
  e.preventDefault();
  if(!$('thread').hidden){navigate('Contacts');return}
  if(active||connecting||busy)return;
  if(phase!=='ready')await update('end');
  parent.postMessage('hallo-close',location.origin);
 };
 addEventListener('message',e=>{if(e.source===parent&&e.origin===location.origin&&e.data==='hallo-back')$('back').click()});
}
async function update(action='status'){
 if(busy){const expected=callId;if(action!=='status')setTimeout(()=>{if(callId===expected)update(action)},180);return}
 busy=true;
 try{
 const res=await fetch('/call/line',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:callId,userId:appUser()}),keepalive:action==='end'});
 if(res.status===401||action==='logout'){
 if(verified){stop();meeting?.leave().catch(()=>{});location.reload()}return
 }
 if(res.status===409){accepted=false;statusMsg('No private rooms left in this pilot. Chat is still available.');$('chatError').textContent='No private rooms left. Chat is still available.';return}
 if(!res.ok){if(res.status===410){stop();$('thread').hidden=true;$('line').hidden=true;meeting?.leave().catch(()=>{});verified=false;statusMsg('This pilot has expired.');return}statusMsg('Could not reach the call service.');return}
 const data=await res.json();
 verified=true;
 const prior=phase;phase=data.state;callId=data.id;
 $('login').hidden=$('hint').hidden=true;$('line').hidden=false;
 contacts(data);$('join').hidden=['calling','live'].includes(phase)||(phase==='ready'&&!!data.contacts);
 $('join').textContent=phase==='incoming'?'Answer video call':'Call '+data.peer;
 $('cancel').hidden=phase==='ready';
 $('cancel').textContent=phase==='incoming'?'Decline':'Cancel';
 $('logout').hidden=phase!=='ready';
 document.querySelector('h1').textContent=phase==='incoming'?data.peer+' is calling':phase==='calling'?'Calling '+data.peer+'…':phase==='live'?'Connecting…':'Contacts';
 $('detail').textContent=phase==='ready'?'Tap a name to chat or the camera to call.':phase==='calling'?'Waiting for an answer…':'Camera and microphone will be used.';
 syncRec(data);if(prior!==phase)statusMsg(phase==='ready'?(prior==='calling'?'No answer or call declined.':'Call ended.'):'');
 if(phase!=='live'&&phase!=='calling')accepted=false;
 if(phase==='live'&&!active&&!connecting){token=data.token;if(accepted)startCall();else{$('join').hidden=false;$('join').textContent='Resume video call';$('cancel').hidden=false}}
 if(phase!=='live'&&active)await leave(false);
 }catch{statusMsg('Connection interrupted. Retrying…')}finally{busy=false}
}
$('join').onclick=()=>{accepted=true;update(phase==='live'?'status':phase==='incoming'?'answer':'dial')};
$('cancel').onclick=()=>update('end');
$('logout').onclick=()=>update('logout');
setInterval(()=>{if(verified&&!busy)update()},2500);
update();

$('edit').onclick=()=>{cancelOTP(); $('code').disabled=true;$('phone').readOnly=false; $('otp').hidden=$('edit').hidden=true;$('number').hidden=false;$('submit').textContent='Send SMS code';$('code').value='';statusMsg('') };
$('login').onsubmit=async e=>{
 e.preventDefault();if($('submit').disabled)return;
 const phone=$('phone').value.replace(/[\s-]/g,'').replace(/^\+47/,''),send=$('otp').hidden;
 if(!/^\d{8}$/.test(phone))return statusMsg('Enter eight digits.');
 if(send&&!window.confirm('Send a new SMS to +47 '+phone+'?'))return;
 if(!send)cancelOTP();if(!send&&!/^\d{6}$/.test($('code').value))return statusMsg('Enter the six-digit code.');
 if(send){
 $('otp').hidden=$('edit').hidden=false;$('number').hidden=true;$('submit').textContent='Verify code';
 $('destination').textContent='SMS code for +47 '+phone;
 $('code').disabled=false;listen();$('code').focus();
 }
 $('phone').readOnly=true;$('submit').disabled=$('edit').disabled=true;statusMsg(send?'Requesting code…':'Checking code…');
 try{
 const response=await fetch('/call/'+(send?'send':'verify'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,userId:appUser(),code:$('code').value})});
 const data=await response.json();
 if(!response.ok){if(send)$('edit').onclick();return statusMsg(data.error||'Please try again.')}
 if(send){statusMsg('Enter the six digits or tap the code suggested by your keyboard.')}
 else {cancelOTP();input.value='';digits();$('login').hidden=true;statusMsg('Verified.');verified=true;await update()}
 }catch{if(send)$('edit').onclick();statusMsg('Network error. Please try again.')}finally{$('submit').disabled=$('edit').disabled=false}
};
function attach(id,track){
 const el=$(id);
 if(!track||track.readyState==='ended'){el.srcObject=null;el.hidden=true;return}
 el.hidden=false;
 if(el.srcObject?.getTracks()[0]===track)return;
 el.srcObject=new MediaStream([track]);el.play().catch(()=>{$('play').hidden=false});
}
function render(){
 if(!active)return;
 const peer=meeting.participants.joined.toArray()[0],self=meeting.self;
 attach('me',self.videoEnabled&&self.videoTrack);
 attach('them',peer?.videoEnabled&&peer.videoTrack);
 attach('sound',peer?.audioEnabled&&peer.audioTrack);
 $('empty').hidden=!$('them').hidden;
 $('empty').textContent=peer?'Camera off':'Waiting for the other phone';
 $('state').textContent=peer?'Connected · '+peer.name:'You are in the room';
 $('mic').textContent=self.audioEnabled?'Mute':'Unmute';
 $('cam').textContent=self.videoEnabled?'Camera off':'Camera on';
}
$('play').onclick=async()=>{try{for(const id of ['them','sound','me'])if($(id).srcObject)await $(id).play();$('play').hidden=true}catch{statusMsg('Check device audio permissions.')}};
function stop(){finish();recState=null;
 active=false;clearInterval(interval);
 for(const track of [meeting?.self?.audioTrack,meeting?.self?.videoTrack])track?.stop();
 for(const id of ['me','them','sound'])$(id).srcObject=null;
 $('call').hidden=true;$('intro').hidden=false;if(!$('save').hidden)navigate('Contacts');$('join').disabled=false;
}
async function leave(notify=true){
 if(notify&&phase==='live')update('end');
 const old=meeting;stop();meeting=null;statusMsg('Call ended.');
 try{await old?.leave()}catch{}
}
$('end').onclick=leave;window.addEventListener('pagehide',()=>{if(active||connecting)leave();else if(phase==='calling')update('end')});
async function startCall(){connecting=true;
 $('join').disabled=true;statusMsg('Connecting…');
 try{
 const m=await RealtimeKitClient.init({authToken:token,defaults:{audio:true,video:true}});
 if(phase!=='live'){m.self.audioTrack?.stop();m.self.videoTrack?.stop();await m.leave();return}meeting=m;
 m.self.on('roomLeft',()=>{if(meeting===m){update("end");stop();meeting=null;statusMsg('Call ended.')}});
 await m.join();if(meeting!==m||phase!=='live'){await leave(false);return}
 active=true;$('intro').hidden=true;$('call').hidden=false;statusMsg('');
 render();interval=setInterval(render,500);
 }catch{await leave();statusMsg('Could not join. Check camera, microphone and network permissions, then retry.')}finally{connecting=false;$('join').disabled=false}
};
for(const [id,key] of [['mic','Audio'],['cam','Video']])$(id).onclick=async()=>{
 const self=meeting.self;$(id).disabled=true;
 try{await self[(self[key.toLowerCase()+'Enabled']?'disable':'enable')+key]();statusMsg('');render()}catch{statusMsg('Check your device permissions.')}finally{$(id).disabled=false}
};
let recorder,audioCtx,requesting=false,recState,recTimer,deadline=0;
const canRecord=!!(window.MediaRecorder&&window.AudioContext&&HTMLCanvasElement.prototype.captureStream);
$('fit').onclick=()=>{const fit=$('fit').textContent==='Fit';$('them').style.objectFit=fit?'contain':'cover';$('fit').textContent=fit?'Fill':'Fit'};
const preview=$('me');
preview.onpointerdown=e=>{preview.setPointerCapture(e.pointerId)};
preview.onpointermove=e=>{
 if(!preview.hasPointerCapture(e.pointerId))return;
 preview.style.left=Math.max(6,Math.min(innerWidth-preview.offsetWidth-6,e.clientX-preview.offsetWidth/2))+'px';
 preview.style.top=Math.max(54,Math.min(innerHeight-preview.offsetHeight-102,e.clientY-preview.offsetHeight/2))+'px';
};
window.addEventListener('resize',()=>{preview.style.left=preview.style.top=''});
function finish(){
 requesting=false;clearInterval(recTimer);
 if(recorder&&recorder.state!=='inactive')recorder.stop();
 recorder=null;audioCtx?.close().catch(()=>{});audioCtx=null;
 $('badge').hidden=$('consent').hidden=true;
}
async function cancelRec(){
 finish();await update('stopRec');
}
$('rec').onclick=async()=>{
 if(recState||requesting)return cancelRec();
 if(!canRecord)return statusMsg('Recording unavailable in this browser.');
 if(!meeting?.participants.joined.toArray().length)return statusMsg('Wait for the other phone.');
 if(!$('save').hidden)return statusMsg('Save the last recording after the call first.');
 try{audioCtx=new AudioContext();await audioCtx.resume();requesting=true;await update('requestRec')}
 catch{finish();statusMsg('Cannot start audio recording.')}
};
$('allow').onclick=()=>update('acceptRec');
$('deny').onclick=cancelRec;
function syncRec(data){
 recState=data.rec;
 const mine=recState?.owner===data.slot;
 $('consent').hidden=!recState||mine||recState.ok||!active;
 $('rec').textContent=!recState?'Record':recState.ok?'Stop':mine?'Cancel':'Decline';
 $('badge').hidden=!recState;
 $('badge').textContent=recState?.ok?'● Recording':mine?'Waiting for permission':'Recording requested';
 if(!recState){if(requesting||recorder)finish();return}
 if(recState.ok&&mine){
  if(!requesting||!active){update('stopRec');return}
  deadline=Date.now()+8500;
  if(!recorder)try{recordCall()}catch{cancelRec();statusMsg('Recording unavailable.')}
 }
}
function recordCall(){
 const canvas=document.createElement('canvas');canvas.width=540;canvas.height=960;
 const ctx=canvas.getContext('2d'),mix=audioCtx.createMediaStreamDestination(),inputs=new Map();
 const stream=canvas.captureStream(20);stream.addTrack(mix.stream.getAudioTracks()[0]);
 const chunks=[];
 const type=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
 const r=recorder=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),videoBitsPerSecond:1100000});
 r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 r.onstop=()=>{
 stream.getTracks().forEach(t=>t.stop());
 if(!chunks.length)return;
 const save=$('save'),mp4=(r.mimeType||type||'').includes('mp4');
 save.href=URL.createObjectURL(new Blob(chunks,{type:mp4?'video/mp4':'video/webm'}));
 save.download='Hallo-'+Date.now()+(mp4?'.mp4':'.webm');save.hidden=false;if(!active)navigate('Contacts');
 statusMsg('Save your recording after the call, before closing this page.');
 };
 r.onerror=()=>cancelRec();
 function tile(v,x,y,w,h){
 if(v.hidden||!v.videoWidth||v.readyState<2)return;
 const scale=Math.min(w/v.videoWidth,h/v.videoHeight),a=v.videoWidth*scale,b=v.videoHeight*scale;
 ctx.drawImage(v,x+(w-a)/2,y+(h-b)/2,a,b)
 }
 recTimer=setInterval(()=>{
 const peer=meeting?.participants.joined.toArray()[0];
 if(!peer||Date.now()>deadline||document.hidden){cancelRec();return}
 ctx.fillStyle='#08161c';ctx.fillRect(0,0,540,960);tile($('them'),0,0,540,960);tile(preview,382,18,144,210);
 const tracks=[peer.audioEnabled&&peer.audioTrack,meeting.self.audioEnabled&&meeting.self.audioTrack].filter(Boolean);
 for(const [t,node] of inputs)if(!tracks.includes(t)){node.disconnect();inputs.delete(t)}
 for(const t of tracks)if(!inputs.has(t)){const node=audioCtx.createMediaStreamSource(new MediaStream([t]));node.connect(mix);inputs.set(t,node)}
 },50);
 r.start(1000)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&recorder)cancelRec()});
