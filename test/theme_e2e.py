import os, json, subprocess, time
from playwright.sync_api import sync_playwright
SHOT = os.path.join(os.path.dirname(__file__), '..', 'shots'); res = []
def check(n, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ((' -- ' + str(extra)) if not ok and extra else ''))
env = {**os.environ, 'DISPLAY': ':99'}
def shot(n): subprocess.run(['import', '-window', 'root', f'{SHOT}/{n}.png'], env=env)
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333'); ctx = b.contexts[0]
    def find(sub):
        for _ in range(60):
            for pg in ctx.pages:
                if sub in pg.url: return pg
            b.contexts[0].pages[0].wait_for_timeout(200)
    ui = find('ui/index.html'); nt = find('newtab')
    bg = lambda pg: pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg1').trim()")
    check('new tab has a theme injected before paint', nt.evaluate("document.documentElement.style.getPropertyValue('--accent')") != '')
    # shortcuts: add, shown, persisted, removed
    nt.click('#add'); nt.fill('#su', 'example.org'); nt.fill('#st', 'Example'); nt.click('#addf button[type=submit]'); ui.wait_for_timeout(600)
    names = nt.evaluate("[...document.querySelectorAll('.tile .n')].map(n=>n.textContent)")
    check('added shortcut appears first', names and names[0] == 'Example', names)
    nt.reload(); ui.wait_for_timeout(1200)
    names = nt.evaluate("[...document.querySelectorAll('.tile .n')].map(n=>n.textContent)")
    check('shortcut survives reload', 'Example' in names, names)
    check('tile titles never stretch the grid', nt.evaluate("(()=>{const w=[...document.querySelectorAll('.tile')].map(t=>Math.round(t.getBoundingClientRect().width));return Math.max(...w)-Math.min(...w)<=1})()"))
    nt.hover('.tile >> nth=0'); nt.click('.tile >> nth=0 >> .rm'); ui.wait_for_timeout(600)
    names = nt.evaluate("[...document.querySelectorAll('.tile .n')].map(n=>n.textContent)")
    check('shortcut removed', 'Example' not in names, names)
    # themes
    ui.click('#newtab'); ui.wait_for_timeout(800); ui.click('#url'); ui.fill('#url','forge://settings'); ui.keyboard.press('Enter'); ui.wait_for_timeout(1200)
    st = find('settings')
    check('theme gallery lists presets', st.evaluate("document.querySelectorAll('.tcard').length") >= 10)
    before = bg(st)
    st.click('.tcard[data-v=sakura]'); ui.wait_for_timeout(900)
    after = bg(st)
    check('picking a theme recolors the settings page live', before != after, (before, after))
    ui_bg = ui.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg1').trim()")
    check('toolbar follows the theme', ui_bg == after, (ui_bg, after))
    check('open new tab follows the theme', bg(nt) == after)
    shot('42-theme-sakura')
    st.evaluate("const i=document.querySelector('#customAccent'); i.value='#22aa55'; i.dispatchEvent(new Event('input',{bubbles:true}))"); ui.wait_for_timeout(600)
    check('custom accent applies', ui.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == '#22aa55')
    st.evaluate("const r=document.querySelector('#tint'); r.value=120; r.dispatchEvent(new Event('input',{bubbles:true}))"); ui.wait_for_timeout(900)
    check('background tint changes surfaces', bg(st) != after)
    st.click('#fx button[data-v=off]'); ui.wait_for_timeout(600)
    check('effects off sets data-fx everywhere', ui.evaluate("document.documentElement.dataset.fx") == 'off' and nt.evaluate("document.documentElement.dataset.fx") == 'off')
    st.click('#font button[data-v=sans]'); ui.wait_for_timeout(500)
    check('sans headline font applies', st.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--serif').includes('Geist')"))
    st.click('.bgcard[data-v=sunset]'); ui.wait_for_timeout(700)
    check('background choice paints the new tab', 'linear-gradient' in nt.evaluate("document.getElementById('bg').style.background") and nt.evaluate("document.documentElement.classList.contains('tone-dark')"))
    st.click('.bgcard[data-v=dawn]'); ui.wait_for_timeout(500)
    check('light background switches text tone', nt.evaluate("document.documentElement.classList.contains('tone-light')"))
    st.click('.bgcard[data-v=none]'); ui.wait_for_timeout(500)
    check('plain background clears it', nt.evaluate("document.getElementById('bg').style.background") == '')
    st.click('#resetLook'); ui.wait_for_timeout(800)
    check('reset returns to the Forge theme', st.evaluate("document.querySelector('.tcard[aria-checked=true]').dataset.v") == 'forge' and ui.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()") == '#ff7a1a')
    # ---- layout and weekly card
    st.click('#layout button[data-v=compact]'); ui.wait_for_timeout(700)
    check('compact layout centers the address box', ui.evaluate("document.body.classList.contains('compact') && (()=>{const r=document.querySelector('.omni').getBoundingClientRect();return Math.abs((r.left+r.right)/2-innerWidth/2)<120})()"))
    st.click('#layout button[data-v=classic]'); ui.wait_for_timeout(700)
    check('classic layout restores the full-width box', ui.evaluate("!document.body.classList.contains('compact') && document.querySelector('.omni').getBoundingClientRect().width>innerWidth*.55"))
    nt.reload(); ui.wait_for_timeout(1200)
    check('new tab shows Favorites and the weekly card', nt.evaluate("!document.getElementById('favh').hidden && !document.getElementById('week').hidden && document.getElementById('wkn').textContent.length>5"))
    st.evaluate("document.getElementById('newtabCards').click()"); ui.wait_for_timeout(600); nt.reload(); ui.wait_for_timeout(1000)
    check('weekly card can be turned off', nt.evaluate("document.getElementById('week').hidden && document.getElementById('favh').hidden"))
    st.evaluate("document.getElementById('newtabCards').click()"); ui.wait_for_timeout(500)
    # cost of the new tab page: frames drawn per second and main-thread busyness
    nt.evaluate("document.documentElement.dataset.fx='lite'"); ui.wait_for_timeout(300)
    n = nt.evaluate("new Promise(r=>{let c=0;const t0=performance.now();const f=()=>{c++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(c)};requestAnimationFrame(f)})")
    print('INFO new tab animation frames in 2s (software rendering, no GPU):', n)
print(f'{sum(res)}/{len(res)} passed')
