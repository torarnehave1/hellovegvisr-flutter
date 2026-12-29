(()=>{
 if(location.hostname!=='hallo.vegr.ai')return;
 let owner,dialog,pending=false,ignored,epoch=0,verified=false;
 const post=async(path,data)=>fetch('/call/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),keepalive:data.action==='logout'});
 const current=()=>{try{return JSON.parse(localStorage.getItem('flutter.logged_in'))===true&&JSON.parse(localStorage.getItem('flutter.user_id'))}catch{return null}};
 // Keep the browser API in the top-level page. This must run synchronously
 // during the tap inside the same-origin contact form.
 if(window===top&&window.isSecureContext&&typeof navigator.contacts?.select==='function'){
   window.halloPickContact=source=>{
     if(!dialog?.open||dialog.firstChild?.contentWindow!==source||!owner||current()!==owner)
       throw new DOMException('Contacts closed','AbortError');
     return navigator.contacts.select(['name','tel'],{multiple:false});
   };
 }
 function close(){
   dialog?.close();dialog?.remove();dialog=null;
 }
 function open(id){
   if(!owner||owner!==current()||dialog)return false;
   ignored=id;
   dialog=document.createElement('dialog');
   dialog.setAttribute('aria-label','Video contacts');
   dialog.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;height:100%;max-width:none;max-height:none;background:#08161c;overflow:hidden';
   const frame=document.createElement('iframe');
   frame.style.cssText='display:block;border:0;width:100%;height:100%';
   frame.allow='camera; microphone; autoplay; fullscreen';
   frame.title='Contacts and private video calls';
   frame.src='/call/?embedded=1';
   dialog.append(frame);
   document.body.append(dialog);
   dialog.oncancel=e=>{e.preventDefault();frame.contentWindow.postMessage('hallo-back',location.origin)};
   dialog.showModal();
   return true;
 }
 async function check(){
   if(!owner||!verified||pending||dialog||document.hidden||current()!==owner)return;
   pending=true;
   const stamp=epoch;
   try{
     const res=await post('line',{action:'peek',userId:owner});
     if(stamp!==epoch)return;
     if([401,410].includes(res.status))verified=false;
     if(!res.ok)return;
     const data=await res.json();
     if(stamp===epoch&&data.incoming&&data.incoming!==ignored&&!document.hidden)open(data.incoming);
   }catch{}finally{pending=false}
 }
 window.callContacts=async(action,id)=>{
   if(action==='logout'){
     epoch++;owner=null;verified=false;close();
     try{await post('line',{action:'logout'})}catch{}
     return true;
   }
   if(action==='open')return open();
   if(!id||id!==current())return false;
   const stamp=epoch;
   const r=await post('available',{userId:id,phone:JSON.parse(localStorage.getItem('flutter.user_phone'))});
   if(!r.ok)return false;
   const data=await r.json();
   if(stamp!==epoch||id!==current()||!data.eligible)return false;
   owner=id;verified=true;check();return true;
 };
 addEventListener('message',e=>{
   if(e.origin!==location.origin||!dialog||e.source!==dialog.firstChild.contentWindow)return;
   if(e.data==='hallo-close'){close();verified=true;check()}
 });
 addEventListener('storage',()=>{if(owner&&current()!==owner){epoch++;owner=null;close()}});
 navigator.serviceWorker?.addEventListener('message',e=>{if(e.data==='hallo-incoming'){verified=true;check()}});
 document.addEventListener('visibilitychange',check);
 setInterval(check,4500);
})();
