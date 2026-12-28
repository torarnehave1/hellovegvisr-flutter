{{flutter_js}}
{{flutter_build_config}}

(() => {
  const url = new URL(location.href);
  const mode = url.searchParams.get('engine');
  const compare = mode === 'wasm' || mode === 'js';
  // Prefer Wasm on compatible Android and Apple devices, including Home Screen.
  // Flutter still probes browser features and automatically selects CanvasKit
  // when Dart-to-Wasm or WebGL support is missing.
  const config = {wasmAllowList: {webkit: true}};
  if (mode === 'js') config.renderer = 'canvaskit';

  let started = false;
  function retryWithJavaScript(error) {
    if (started || mode === 'js') throw error;
    // A new document resets a partially initialized Wasm engine. Keep the
    // original chat route and never restart after someone could be typing.
    url.searchParams.set('engine', 'js');
    location.replace(url.href);
  }

  window.addEventListener('flutter-first-frame', () => {
    started = true;
    if (!compare) return;
    const elapsed = Math.round(performance.now());
    const js = Array.from(document.scripts).some(script =>
      script.src && new URL(script.src).pathname.endsWith('/main.dart.js'));
    const engine = js ? 'JavaScript' : 'WebAssembly';
    const label = document.createElement('button');
    label.id = 'hallo-engine-result';
    label.type = 'button';
    label.textContent = engine + ' · first frame ' + elapsed + ' ms ×';
    label.setAttribute('aria-label', label.textContent + ' Dismiss');
    label.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top, 0px) + 8px);right:8px;' +
      'z-index:2147483647;background:#183842;color:white;border:1px solid #96bec5;' +
      'border-radius:24px;font:14px system-ui;padding:11px 16px;cursor:pointer';
    label.onclick = () => label.remove();
    document.body.appendChild(label);
    setTimeout(() => label.remove(), 8000);
  }, {once: true});

  _flutter.loader.load({
    config,
    serviceWorkerSettings: {
      serviceWorkerVersion: {{flutter_service_worker_version}}
    },
    onEntrypointLoaded: async (initializer) => {
      try {
        const runner = await initializer.initializeEngine(config);
        await runner.runApp();
      } catch (error) {
        retryWithJavaScript(error);
      }
    }
  }).catch(retryWithJavaScript);
})();
