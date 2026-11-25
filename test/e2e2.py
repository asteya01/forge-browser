import sys, os, json, subprocess, time as _t
from playwright.sync_api import sync_playwright
SHOT = os.path.join(os.path.dirname(__file__), '..', 'shots')
res = []
def check(n, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ((' -- ' + str(extra)) if not ok and extra else ''))
def shot(n): subprocess.run(['import', '-window', 'root', f'{SHOT}/{n}.png'], env={**os.environ, 'DISPLAY': ':99'})
def key(k): subprocess.run(['xdotool', 'key', k], env={**os.environ, 'DISPLAY': ':99'})
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333'); ctx = b.contexts[0]
    W = lambda ms: ctx.pages[0].wait_for_timeout(ms)
    def uis(): return [pg for pg in ctx.pages if pg.url.endswith('ui/index.html')]
    def popup(kind):
        for _ in range(30):
            for pg in ctx.pages:
                if 'popup.html' in pg.url and f'kind={kind}' in pg.url: return pg
            W(150)
    U = uis()[0]
    def go(text, u=None):
        u = u or U; u.click('#url'); u.fill('#url', text); u.keyboard.press('Enter'); W(1300)
    go('http://localhost:8765/')

    # menu
    U.click('#menu'); W(900)
    m = popup('menu')
    check('menu opens with items', m and 'New private window' in m.inner_text('body') and 'Settings' in m.inner_text('body'))
    shot('15-menu')
    m.click('[data-a=zoom-in]'); W(700)
    U.click('#menu'); W(800); m = popup('menu')
    check('zoom in changes zoom to 110%', '110%' in m.inner_text('body'), m.inner_text('body')[:300])
    m.click('[data-a=zoom-reset]'); W(500)

    # find (real keys)
    U.click('#url'); key('Escape'); W(300)
    pg = [x for x in ctx.pages if x.url == 'http://localhost:8765/'][0]
    key('ctrl+f'); W(1000)
    f = popup('find')
    check('Ctrl+F opens find bar', f is not None)
    f.fill('input', 'anvil'); W(900)
    check('find shows match count', '/' in f.inner_text('.n'), f.inner_text('.n'))
    shot('16-find')
    key('Escape'); W(500)

    # private window
    U.click('#menu'); W(800); m = popup('menu'); m.click('[data-a=private-window]'); W(2500)
    ws = uis()
    check('private window opens', len(ws) == 2, len(ws))
    P = ws[1]
    check('private window flagged', 'private' in P.evaluate('document.body.className'))
    go('http://localhost:8765/two.html', P)
    shot('17-private')
    hist = json.load(open('/tmp/fb-data/history.json')) if os.path.exists('/tmp/fb-data/history.json') else []
    W(800)
    hist = json.load(open('/tmp/fb-data/history.json'))
    check('private browsing is not saved to history', not any('two.html' in h['url'] for h in hist), [h['url'] for h in hist])
    # cookies isolated
    pp = [x for x in ctx.pages if x.url == 'http://localhost:8765/two.html' and x != pg]
    # tab right-click menu exists? (native) - skip
    # new tab + reopen closed
    U.bring_to_front()
    U.click('#newtab'); W(600); go('http://localhost:8765/two.html'); W(500)
    n0 = U.locator('.tab').count()
    key('ctrl+w'); W(800)
    check('Ctrl+W closes tab', U.locator('.tab').count() == n0 - 1)
    key('ctrl+shift+t'); W(1200)
    check('Ctrl+Shift+T reopens closed tab', U.locator('.tab').count() == n0, U.locator('.tab').count())
    # dev tools shortcut / window title ok
    # cookie blocking: set a 3rd-party cookie response? verify header stripping via test server
    print('%d/%d passed' % (sum(res), len(res)))
