import os, subprocess
from playwright.sync_api import sync_playwright
SHOT = os.path.join(os.path.dirname(__file__), '..', 'shots'); res = []
def check(n, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ((' -- ' + str(extra)) if not ok and extra else ''))
env = {**os.environ, 'DISPLAY': ':99'}
def shot(n): subprocess.run(['import', '-window', 'root', f'{SHOT}/{n}.png'], env=env)
def xtype(s): subprocess.run(['xdotool', 'type', '--delay', '70', s], env=env)
def xclick(x, y): subprocess.run(['xdotool', 'mousemove', str(x), str(y), 'click', '1'], env=env); 
def xkey(k): subprocess.run(['xdotool', 'key', k], env=env)
def pixel(x, y):
    subprocess.run(['import', '-window', 'root', '/tmp/px.png'], env=env)
    o = subprocess.run(['convert', '/tmp/px.png', '-crop', '1x1+%d+%d' % (x, y), '-depth', '8', 'txt:-'], capture_output=True, text=True).stdout
    return o.strip().split('\n')[-1].split()[-1] if o else ''
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333'); ctx = b.contexts[0]
    U = [pg for pg in ctx.pages if pg.url.endswith('ui/index.html')][0]
    W = U.wait_for_timeout
    def popup():
        return [pg for pg in ctx.pages if 'kind=suggest' in pg.url]
    for u in ['http://localhost:8765/', 'http://localhost:8765/two.html']:
        U.click('#url'); U.fill('#url', u); U.keyboard.press('Enter'); W(1300)
    U.click('#newtab'); W(900)
    xclick(600, 63); W(400)
    xtype('loc'); W(900)
    check('text stays while suggestions show', U.input_value('#url') == 'loc', U.input_value('#url'))
    sp = popup()
    check('suggestion popup is visible', sp and sp[0].is_visible('.si'), len(sp))
    shot('21-typing-suggest')
    xtype('alhost:8765/tw'); W(900)
    check('typing keeps going (no lost keys)', U.input_value('#url') == 'localhost:8765/tw', U.input_value('#url'))
    xkey('Down'); xkey('Down'); xkey('Down'); W(400)
    items = sp[0].evaluate("[...document.querySelectorAll('.si')].map(n=>n.className+'|'+n.innerText)")
    check('arrow keys move the highlight', any('sel' in i for i in items), items)
    xkey('Return'); W(1500)
    check('Enter loads the chosen page', 'localhost:8765' in U.input_value('#url') and U.input_value('#url') != 'localhost:8765/tw', U.input_value('#url'))
    check('suggestions closed after Enter', pixel(300, 112) in ('white', 'srgb(255,255,255)'))
    # Escape restores the address
    xclick(600, 63); W(200); xtype('abc'); W(600); xkey('Escape'); W(500)
    check('Escape puts the real address back', U.input_value('#url').startswith('http'), U.input_value('#url'))
    # typing speed: no stalls (measure round trip of 20 chars)
    import time
    xclick(600, 63); t = time.time(); xtype('abcdefghijklmnopqrst'); W(300); dt = time.time() - t
    check('20 characters typed intact', U.input_value('#url') == 'abcdefghijklmnopqrst', U.input_value('#url'))
print('%d/%d passed' % (sum(res), len(res)))
