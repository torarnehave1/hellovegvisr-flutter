"""Compare the two Flutter Web entrypoints on loopback using a synthetic chat.

After flutter build web --wasm --no-web-resources-cdn, install Playwright
and its WebKit browser and run python tool/benchmark_webkit.py. Optionally
set WEBKIT_EXECUTABLE to a Playwright WebKit executable. No live API calls.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
from statistics import median
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / 'build/web'
MESSAGES = [
    dict(id=i, user_id='viewer' if i % 3 else 'participant',
         created_at=1770000000000 + i * 60000, message_type='text',
         body=f'Message {i}. ' + 'Here is a paragraph to exercise chat scrolling and text layout. ' * (2 + i % 3))
    for i in range(1, 11)
]
SEED = """
for (const [k,v] of Object.entries({logged_in:true, user_id:"viewer",
  user_phone:"+4700000000", user_email:"user@example.invalid"})) {
  localStorage.setItem("flutter." + k, JSON.stringify(v));
}
window.addEventListener('flutter-first-frame', () => window.firstFrame = performance.now(), {once:true});
"""
# Measure browser animation callback intervals. These are a responsiveness
# proxy, not Flutter GPU/raster timings or a measurement of native performance.
SCROLL = """
() => new Promise(resolve => {
  const element = document.elementFromPoint(180,360);
  const intervals = [];
  let start, previous;
  function tick() {
    const now = performance.now();
    if (start === undefined) start = now;
    if (previous !== undefined) intervals.push(now - previous);
    previous = now;
    if (now - start > 3000) return resolve(intervals);
    const delta = Math.floor((now - start)/800) % 2 ? 16 : -16;
    element.dispatchEvent(new WheelEvent('wheel', {bubbles:true,cancelable:true,
      clientX:180,clientY:360,deltaY:delta,deltaMode:0}));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})
"""


class QuietFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(browser, origin, mode):
    page = browser.new_page(viewport={'width': 390, 'height': 844},
                            is_mobile=True, has_touch=True, service_workers='block')
    page.set_default_timeout(20000)
    errors, files = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(SEED)

    def mock(route):
        url = route.request.url
        if url.startswith(origin) or url.startswith(('blob:', 'data:')):
            files.append(urlsplit(url).path)
            return route.continue_()
        data = dict(success=True, groups=[], reactions={}, messages=[], members=[])
        if urlsplit(url).path.endswith('/messages') and 'latest=1' in url:
            data.update(messages=MESSAGES, paging={'has_more': False})
        route.fulfill(json=data, headers={'Access-Control-Allow-Origin': '*',
                                          'Access-Control-Allow-Headers': '*'})

    page.route('**/*', mock)
    try:
        page.goto(f'{origin}?engine={mode}#/group-chat/benchmark')
        page.wait_for_function('!!window.firstFrame')
        first = page.evaluate('window.firstFrame')
        badge = page.locator('#hallo-engine-result')
        label = badge.text_content()
        expected = 'WebAssembly' if mode == 'wasm' else 'JavaScript'
        assert label.startswith(expected), (mode, label, files)
        assert '/main.dart.' + mode in files, files
        assert '/main.dart.' + ('js' if mode == 'wasm' else 'wasm') not in files
        badge.click()
        assert '#/group-chat/benchmark' in page.url, page.url
        page.wait_for_timeout(1200)
        clip = dict(x=20, y=130, width=345, height=400)
        before = page.screenshot(clip=clip)
        intervals = sorted(page.evaluate(SCROLL))
        assert before != page.screenshot(clip=clip), 'No visible scrolling'
        assert not errors, errors
        return dict(engine=mode, first_ms=round(first),
                    p95_ms=round(intervals[math.ceil(len(intervals)*.95)-1], 1),
                    callbacks=len(intervals))
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pairs', type=int, default=5)
    args = parser.parse_args()
    assert args.pairs > 0 and (WEB/'main.dart.wasm').is_file()
    handler = partial(QuietFiles, directory=str(WEB))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = 'http://127.0.0.1:%d/' % server.server_port
        browser = p.webkit.launch(executable_path=os.environ.get('WEBKIT_EXECUTABLE'))
        print('WebKit', browser.version, flush=True)
        results = []
        for pair in range(args.pairs):
            for mode in (['js', 'wasm'] if pair % 2 == 0 else ['wasm', 'js']):
                row = run(browser, origin, mode)
                results.append(row)
                print(json.dumps(row), flush=True)
        for mode in ['js', 'wasm']:
            print(mode, {k: median(r[k] for r in results if r['engine'] == mode)
                         for k in ['first_ms', 'p95_ms', 'callbacks']})
        browser.close()
        server.shutdown()


if __name__ == '__main__':
    main()
