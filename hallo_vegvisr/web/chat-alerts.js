// Only the public Firebase web configuration and VAPID public key belong here.
(() => {
  const config = {
    apiKey: 'AIzaSyA_Y8vbDdNt8OL1tJ1RPJ66N6pFLe9qCq4',
    appId: '1:24455336442:web:ab9808cfafcb1bd18d9443',
    projectId: 'hello-vegvisr',
    messagingSenderId: '24455336442',
  };
  const vapidKey = 'BN1XXGsrVC9nLAo_Ql2Aaad4cRc3Wjvo6NRJZjgsIGQdRet66vcHKGPxOQyxk-v07h9gRtPkjqsSfVETaZLGPdM';
  const key = 'hallo.push.v1';
  const scope = '/chat-push/';
  let generation = 0;
  let sdk;
  async function firebase() {
    const [app, fcm] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/11.9.1/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/11.9.1/firebase-messaging.js'),
    ]);
    return { fcm, messaging: fcm.getMessaging(app.initializeApp(config)) };
  }

  async function updateDevice(action, identity, token) {
    const response = await fetch('https://group-chat-worker.torarnehave.workers.dev/' + action + '-device', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...identity, platform: 'web', fcm_token: token}),
      keepalive: true,
    });
    if (!response.ok || !(await response.json()).success) throw Error('Device update failed');
  }

  async function registration() {
    // Use a separate scope so Flutter can replace its own caching worker independently.
    const reg = await navigator.serviceWorker.register('/chat-alerts-sw.js', {scope});
    if (!reg.active) {
      const worker = reg.installing || reg.waiting;
      if (worker) await new Promise((resolve, reject) => {
        const check = () => {
          if (worker.state === 'activated') resolve();
          if (worker.state === 'redundant') reject(Error('Worker installation failed'));
        };
        worker.addEventListener('statechange', check);
        check();
      });
    }
    return reg;
  }

  async function unsubscribe() {
    const reg = await navigator.serviceWorker?.getRegistration(scope);
    if (reg && new URL(reg.scope).pathname === scope) {
      const sub = await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
    }
  }

  window.halloChatAlerts = async (action, json) => {
    const identity = JSON.parse(json);
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    const mine = saved && saved.user === identity.user_id;
    const supported = 'Notification' in window && 'PushManager' in window &&
      'serviceWorker' in navigator && window.isSecureContext;
    if (action === 'disable' || (saved && (!mine || !supported || Notification.permission !== 'granted'))) {
      generation++;
      localStorage.removeItem(key);
      await Promise.allSettled([
        unsubscribe(),
        ...(mine ? [updateDevice('unregister', identity, saved.token)] : []),
      ]);
      if (action === 'disable') return 'off';
    }
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) return 'install';
    if (!supported) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (!identity.user_id || !identity.phone) return 'signedOut';
    const enabled = mine && Notification.permission === 'granted';
    if (action === 'status') return enabled ? 'on' : 'off';
    if (action === 'test' && enabled) {
      const reg = await registration();
      await reg.showNotification('Hallo Vegvisr', {
        body: 'Test notification on this device', icon: '/icons/Icon-192.png', data: {test: true},
      });
      return 'tested';
    }
    if (action !== 'enable' && !(action === 'restore' && enabled)) return 'off';
    const ticket = ++generation;
    if (Notification.permission !== 'granted') {
      if (action !== 'enable') return 'off';
      const result = await Notification.requestPermission();
      if (result !== 'granted') return result === 'denied' ? 'denied' : 'off';
    }
    if (ticket !== generation) return 'off';
    try {
      const reg = await registration();
      const {fcm, messaging} = await (sdk ||= firebase());
      if (ticket !== generation) return 'off';
      const token = await fcm.getToken(messaging, {vapidKey, serviceWorkerRegistration: reg});
      if (!token) throw Error('No token');
      if (ticket !== generation) return 'off';
      await updateDevice('register', identity, token);
      if (ticket !== generation) {
        await updateDevice('unregister', identity, token);
        return 'off';
      }
      localStorage.setItem(key, JSON.stringify({user: identity.user_id, token}));
      if (mine && token !== saved.token) updateDevice('unregister', identity, saved.token).catch(() => {});
      return 'on';
    } catch {
      sdk = null;
      if (!enabled && ticket === generation) await unsubscribe();
      return 'error';
    }
  };
})();
navigator.serviceWorker?.addEventListener('message', event => {
  if (event.origin === location.origin && event.data?.type === 'hallo-open') {
    location.hash = '#/' + event.data.route;
  }
});
