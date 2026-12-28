// Keep the installed app, route, storage and push registrations intact.
(() => {
  let release, pending, banner, timer, lastCheck = 0, later = 0, snooze = 0;
  const blocked = () => document.hidden || !!document.querySelector('dialog[open], iframe[src^="/call/"]');
  function close() {
    clearTimeout(timer);
    banner?.remove();
    banner = null;
  }

  function show(message, next = 0) {
    close();
    const panel = banner = document.createElement('aside');
    panel.id = 'hallo-update';
    panel.setAttribute('role', 'status');
    panel.style.cssText = 'box-sizing:border-box;position:fixed;z-index:2147483646;top:calc(env(safe-area-inset-top,0px) + 10px);left:50%;transform:translateX(-50%);width:min(420px,94vw);background:#163843;color:white;border-radius:18px;padding:15px 18px;box-shadow:0 6px 28px #0004;font:500 16px/1.4 system-ui';
    const title = document.createElement('strong');
    title.textContent = message;
    panel.append(title);
    function button(label, primary, handler) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = label;
      el.style.cssText = 'border:0;border-radius:12px;font:600 15px system-ui;min-height:44px;padding:0 15px;margin:12px 10px 0 0;cursor:pointer;' +
        (primary ? 'background:#aff3dd;color:#113339' : 'background:#305561;color:white');
      el.onclick = handler;
      panel.append(el);
    }
    if (next) {
      const detail = document.createElement('div');
      detail.style.cssText = 'font:14px/1.4 system-ui;color:#d3e8eb;margin-top:4px';
      detail.textContent = 'Web release ' + release + ' → ' + next + '. Save any drafts before reloading.';
      panel.append(detail);
      button('Update now', true, async () => {
        if (blocked()) return;
        title.textContent = 'Checking connection…';
        const latest = await fetchRelease();
        if (panel !== banner || blocked()) return;
        if (!latest) return show('Could not check for updates. Try again later.');
        if (latest <= release) return show('No newer release available.');
        location.reload();
      });
      button('Later', false, () => {
        later = next;
        snooze = Date.now() + 3600000;
        close();
      });
    } else {
      timer = setTimeout(close, 4500);
    }
    document.body.append(panel);
  }

  function fetchRelease() {
    if (pending) return pending;
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 8000);
    pending = fetch('/version.json?check=' + Date.now(), {
      cache: 'no-store', signal: ctrl.signal, redirect: 'error',
    }).then(r => r.ok ? r.json() : null).then(data =>
      data?.app_name === 'hallo_vegvisr' && Number.isSafeInteger(data.web_release) &&
      data.web_release > 0 ? data.web_release : 0
    ).catch(() => 0).finally(() => {clearTimeout(timeout); pending = null;});
    return pending;
  }

  async function check(manual = false) {
    if (blocked() || (!manual && (banner || Date.now() - lastCheck < 3000))) return;
    lastCheck = Date.now();
    const next = await fetchRelease();
    if (blocked()) return;
    if (next > release) {
      if (manual || next !== later || Date.now() >= snooze) show('New version available', next);
    } else if (manual) {
      show(next ? 'Up to date · Web release ' + release : 'Could not check for updates. Try again later.');
    }
  }

  window.halloUpdates = (running, manual) => {
    if (!release) {
      release = running;
      const resume = () => check();
      document.addEventListener('visibilitychange', resume);
      window.addEventListener('pageshow', resume);
      window.addEventListener('online', () => {lastCheck = 0; check();});
      setInterval(resume, 15 * 60 * 1000);
      // A private call can open while a version request is in flight.
      new MutationObserver(records => {
        if (records.some(r => [...r.removedNodes].some(n => n.nodeName === 'DIALOG'))) {
          lastCheck = 0;
          resume();
        }
      }).observe(document.body, {childList: true});
    }
    return check(manual);
  };
})();
