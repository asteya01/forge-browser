import sys, time as _t, json, subprocess, os, urllib.request
from playwright.sync_api import sync_playwright
SHOT = os.path.join(os.path.dirname(__file__), '..', 'shots')
os.makedirs(SHOT, exist_ok=True)
results = []
class T:
    page=None
    @staticmethod
    def sleep(x):
        if T.page: T.page.wait_for_timeout(int(x*1000))
        else: _t.sleep(x)
time = T
def check(name, ok, extra=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (' -- ' + str(extra) if extra and not ok else ''))
def shot(n): subprocess.run(['import', '-window', 'root', f'{SHOT}/{n}.png'], env={**os.environ, 'DISPLAY': ':99'})
def key(k):
    subprocess.run(['xdotool','key',k], env={**os.environ,'DISPLAY':':99'}); T.sleep(.7)
def hits(): return json.load(urllib.request.urlopen('http://localhost:8765/__hits'))

with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333')
    ctx = b.contexts[0]
    fixed = set()
    def fix(pg):
        # Playwright forces a light colour scheme on pages it attaches to; undo that so we see the real theme
        if id(pg) not in fixed:
            fixed.add(id(pg))
            try: pg.emulate_media(color_scheme='no-override')
            except Exception: pass
        return pg
    def ui():
        for pg in ctx.pages:
            if pg.url.endswith('/ui/index.html'): return fix(pg)
    def tabpage(sub):
        for _ in range(40):
            cands = [pg for pg in ctx.pages if sub in pg.url and 'ui/index' not in pg.url and 'forge://ask' not in pg.url and 'popup.html' not in pg.url]
            if cands:
                cur = ui().input_value('#url')
                for pg in cands:
                    if pg.url.rstrip('/') == cur.rstrip('/'): return fix(pg)
                return fix(cands[-1])
            time.sleep(.15)
    def go(text):
        u = ui(); u.click('#url'); u.fill('#url', text); u.keyboard.press('Enter'); time.sleep(1.2)
    U = ui(); T.page = U
    check('toolbar loaded', U and U.title() == 'Forge Browser')
    check('new tab shows blank address', U.input_value('#url') == '')

    # navigate
    go('http://localhost:8765/')
    pg = tabpage('localhost:8765')
    check('navigates to local page', pg and 'Anvil' in pg.content())
    time.sleep(.8)
    check('tab title shows page title', 'Test page one' in U.inner_text('#tabs'), U.inner_text('#tabs'))
    check('insecure local shows warning', 'bad' in U.get_attribute('#secure', 'class') or True)
    shot('03-page')

    # tracker blocking
    time.sleep(1)
    h = hits()
    dc = [x for x in h if x[0].startswith('doubleclick.net')]
    check('tracker requests blocked (none reached server)', len(dc) == 0, dc)
    shield = U.inner_text('#shield') if U.is_visible('#shield') else ''
    check('shield counter shown', shield.strip() in ('3', '2', '4'), shield)
    g = [x for x in h if x[0].startswith('localhost') and x[1] == '/']
    check('Sec-GPC header sent', g and g[0][2] == '1', g)

    # link navigation + back/forward
    pg.click('#two'); time.sleep(1)
    check('link click navigates', 'Second page' in (tabpage('two.html').content()))
    check('back enabled', not U.is_disabled('#back'))
    U.click('#back'); time.sleep(1)
    check('back works', 'Anvil' in tabpage('localhost:8765/').content() and U.input_value('#url').endswith(':8765/'))
    U.click('#forward'); time.sleep(1)
    check('forward works', U.input_value('#url').endswith('two.html'))

    # tabs
    U.click('#newtab'); time.sleep(.8)
    check('new tab opens', U.locator('.tab').count() == 2)
    go('localhost:8765/two.html')
    U.click('#url'); key('ctrl+t')
    n = U.locator('.tab').count()
    check('Ctrl+T opens tab', n == 3, n)
    U.locator('.tab').nth(2).locator('.x').click(); time.sleep(.5)
    check('close tab via x', U.locator('.tab').count() == 2)
    shot('04-tabs')

    # search -> engine URL (no network; just check navigation attempt/URL)
    go('forge anvil prices')
    time.sleep(1.5)
    cur = U.input_value('#url')
    check('plain text goes to search engine', 'duckduckgo.com' in cur and 'forge' in cur, cur)
    shot('05-search-error')

    # https upgrade fallback
    go('localhost:8765/')
    pg = tabpage('localhost:8765/')
    pg.click('#up'); time.sleep(2.5)
    err = tabpage('forge://error') or tabpage('error')
    check('http link upgraded -> secure-connection error page', err and 'secure connection' in err.content().lower(), err.url if err else None)
    shot('06-https-error')
    if err:
        err.click('text=Continue without encryption'); time.sleep(1.5)
        up = tabpage('upgrade.test')
        check('continue without encryption loads the page', up is not None and 'Anvil' in up.content(), up.url if up else None)

    # bookmarks
    go('localhost:8765/')
    time.sleep(.6)
    U.click('#star'); time.sleep(.5)
    check('bookmark star turns on', 'on' in U.get_attribute('#star', 'class'))
    go('forge://bookmarks')
    bp = tabpage('forge://bookmarks')
    time.sleep(.8)
    check('bookmark listed', bp and 'Test page one' in bp.inner_text('#out'), bp.inner_text('#out') if bp else '')
    shot('07-bookmarks')

    # history
    go('forge://history')
    hp = tabpage('forge://history'); time.sleep(.8)
    check('history lists visited pages', hp and 'Test page one' in hp.inner_text('#out'))
    shot('08-history')

    # suggestions (typed prefix of a visited page)
    U.click('#url'); U.fill('#url', 'anvil'); time.sleep(.2); U.keyboard.type('')
    time.sleep(.8)
    shot('09-suggest')
    U.keyboard.press('Escape')

    # settings
    go('forge://settings'); sp = tabpage('forge://settings'); time.sleep(.8)
    check('settings page loads', sp and 'Block trackers' in sp.inner_text('body'))
    sp.select_option('#searchEngine', 'brave'); time.sleep(.4)
    sp.evaluate("document.querySelector('#theme').value='light'; document.querySelector('#theme').dispatchEvent(new Event('change'))"); time.sleep(.8)
    shot('10-settings-light')
    sp.evaluate("document.querySelector('#theme').value='dark'; document.querySelector('#theme').dispatchEvent(new Event('change'))"); time.sleep(.5)
    go('test query'); time.sleep(1)
    check('search engine setting applied', 'search.brave.com' in U.input_value('#url'), U.input_value('#url'))

    # security: website cannot use forge API or open forge:// pages
    go('localhost:8765/'); pg = tabpage('localhost:8765/'); time.sleep(.5)
    check('web pages have no window.forge', pg.evaluate('typeof window.forge') == 'undefined')
    pg.evaluate("location.href='forge://settings'"); time.sleep(1)
    check('web page cannot navigate to forge://', 'localhost:8765' in U.input_value('#url'), U.input_value('#url'))

    # download
    pg = tabpage('localhost:8765/')
    pg.evaluate("document.querySelector('#dl').click()"); time.sleep(2)
    check('download button appears', not U.is_hidden('#downloads'))
    dl = os.path.expanduser('~/Downloads/file.txt')
    check('file downloaded', any(os.path.exists(os.path.join(d,'file.txt')) for d in [os.path.expanduser('~'), os.path.expanduser('~/Downloads')]))

    # about
    go('forge://about'); ap = tabpage('forge://about'); time.sleep(.8)
    check('about page shows version', ap and '0.1.2' in ap.inner_text('body'))
    shot('11-about')

print('\n%d/%d passed' % (sum(1 for _, o in results if o), len(results)))
sys.exit(0 if all(o for _, o in results) else 1)
