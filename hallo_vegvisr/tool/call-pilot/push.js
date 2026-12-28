self.addEventListener('push',e=>{
 e.waitUntil(self.registration.showNotification('Incoming video call',{
   body:'Tap to open Hallo and answer.',icon:'/icons/Icon-192.png',
   tag:'hallo-video-call',renotify:true
 }));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 e.waitUntil((async()=>{
  const windows=await clients.matchAll({type:'window',includeUncontrolled:true});
  const app=windows.find(w=>new URL(w.url).origin===location.origin&&new URL(w.url).pathname==='/');
  if(!app)return clients.openWindow('/');
  await app.focus();app.postMessage('hallo-incoming');
 })());
});
