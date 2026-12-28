// One display path for FCM Web Push. Keep chat text off the lock screen.
self.addEventListener('push', event => {
  let group;
  try { group = event.data.json().data?.group_id; } catch {}
  const groupId = typeof group === 'string' && /^[a-zA-Z0-9_-]+$/.test(group) ? group : null;
  event.waitUntil(self.registration.showNotification('Hallo Vegvisr', {
    body: 'New group message',
    icon: '/icons/Icon-192.png',
    tag: groupId ? 'chat-' + groupId : 'chat',
    data: {groupId},
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const {test, groupId} = event.notification.data || {};
  const route = test ? 'settings' : groupId ? 'group-chat/' + encodeURIComponent(groupId) : 'group-chats';
  const url = new URL('/#/' + route, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const app = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (app) {
      await app.focus();
      app.postMessage({type: 'hallo-open', route});
    } else {
      await self.clients.openWindow(url);
    }
  })());
});
