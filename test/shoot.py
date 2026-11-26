import os, subprocess, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'; os.makedirs(OUT, exist_ok=True)
env = {**os.environ, 'DISPLAY': ':99'}
def shot(n): subprocess.run(['import', '-window', 'root', f'{OUT}/{n}.png'], env=env)
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333'); ctx = b.contexts[0]
    def find(sub):
        for _ in range(60):
            for pg in ctx.pages:
                if sub in pg.url: return pg
            b.contexts[0].pages[0].wait_for_timeout(200)
    ui = find('ui/index.html')
    def go(u):
        ui.click('#url'); ui.fill('#url', u); ui.keyboard.press('Enter'); ui.wait_for_timeout(1500)
    go('http://127.0.0.1:8765/'); ui.click('#star'); ui.wait_for_timeout(400)
    ui.click('#newtab'); ui.wait_for_timeout(500); go('http://127.0.0.1:8765/'); shot('page')
    for n in ('settings', 'history', 'bookmarks', 'about'):
        ui.click('#newtab'); ui.wait_for_timeout(500); go('forge://' + n); ui.wait_for_timeout(500); shot(n)
        if n == 'settings':
            st = find('settings'); st.evaluate("window.scrollTo(0,700)") if False else None
            st.evaluate("document.querySelector('main, .main, body').scrollTo?.(0,600); window.scrollTo(0,600)"); ui.wait_for_timeout(300); shot('settings2')
    ui.click('#menu'); ui.wait_for_timeout(500); shot('menu'); ui.keyboard.press('Escape'); ui.wait_for_timeout(300)
    ui.click('#ask'); ui.wait_for_timeout(700); shot('ask'); ui.click('#ask'); ui.wait_for_timeout(300)
    ui.click('#url'); ui.fill('#url', 'an'); ui.wait_for_timeout(700); shot('suggest')
    print('done')
