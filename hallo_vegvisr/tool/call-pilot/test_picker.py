"""Run with Python Playwright and Chromium. All app routes and phone data are local."""
from pathlib import Path
from os import getenv
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent
HOST = 'https://hallo.vegr.ai'


def run(browser, supported):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    saved = []

    def respond(route):
        path = urlsplit(route.request.url).path
        if path == '/':
            return route.fulfill(content_type='text/html', body='<body><script src="/call/bridge.js"></script></body>')
        if path == '/call/available':
            return route.fulfill(json={'eligible': True})
        if path == '/call/line':
            data = route.request.post_data_json
            if data['action'] == 'connect':
                saved.append((data['name'], data['phone']))
            return route.fulfill(json={'admin': True, 'state': 'ready', 'slot': 0, 'contacts': []})
        files = {'/call/': 'call.html', '/call/client.js': 'client.js', '/call/bridge.js': 'bridge.js'}
        if path in files:
            return route.fulfill(path=ROOT / files[path],
                                 content_type='text/html' if path == '/call/' else 'text/javascript')
        return route.fulfill(status=204)

    page.route('**/*', respond)
    page.add_init_script("""localStorage.setItem('flutter.logged_in','true');
        localStorage.setItem('flutter.user_id','"tester"')""")
    if supported:
        page.add_init_script("""if (window === top) {
          window.requests = [];
          Object.defineProperty(navigator,'contacts',{value:{async select(fields,options){
            requests.push([fields,options,navigator.userActivation.isActive]);
            if (!window.person) throw new DOMException('Cancelled','AbortError');
            return [person];
          }}});
        }""")
    page.goto(HOST + '/')
    page.evaluate("callContacts('check','tester')")
    page.evaluate("callContacts('open','')")
    form = page.frame_locator('dialog iframe')
    form.locator('#addContact').tap()
    pick = form.locator('#pickContact')
    phone = form.locator('#personPhone')
    name = form.locator('#personName')
    assert pick.is_visible() == supported
    if supported:
        page.evaluate("window.person={name:['Test'],tel:['00 00 00 01','004700000001']}")
        pick.tap()
        assert page.evaluate('requests') == [[['name', 'tel'], {'multiple': False}, True]]
        assert phone.input_value() == '+4700000001'
        page.evaluate("window.person=null")
        pick.tap()
        assert phone.input_value() == '+4700000001'
        page.evaluate("window.person={tel:['+44 7700 900000']}")
        pick.tap()
        assert not name.input_value() and not phone.input_value()
        page.evaluate("window.person={name:['Test'],tel:['+47 00 00 00 01','00000002']}")
        pick.tap()
        assert not phone.input_value()
        form.locator('#numberOptions button').last.tap()
    else:
        name.fill('Test')
        phone.fill('+4700000002')
    assert saved == []
    form.locator('#addPerson').tap()
    form.get_by_text('Contact saved.', exact=False).wait_for(timeout=4000)
    assert saved == [('Test', '+4700000002')]
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=getenv('CHROMIUM_PATH'))
        for enabled in (True, False):
            run(chromium, enabled)
        chromium.close()
        print('Contact picker and manual fallback passed')
