import sys, os, json, subprocess
from playwright.sync_api import sync_playwright
SHOT = os.path.join(os.path.dirname(__file__), '..', 'shots')
res = []
def check(n, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ((' -- ' + str(extra)) if not ok and extra else ''))
def shot(n): subprocess.run(['import', '-window', 'root', f'{SHOT}/{n}.png'], env={**os.environ, 'DISPLAY': ':99'})
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp('http://127.0.0.1:9333'); ctx = b.contexts[0]
    def find(sub):
        for _ in range(60):
            for pg in ctx.pages:
                if sub in pg.url: pg.emulate_media(color_scheme='no-override'); return pg
            ctx.pages[0].wait_for_timeout(150)
    U = find('ui/index.html'); A = find('forge://ask')
    U.click('#url'); U.fill('#url', 'http://localhost:8765/'); U.keyboard.press('Enter'); U.wait_for_timeout(1500)
    U.click('#ask'); U.wait_for_timeout(1000)
    check('Ask button highlighted', 'on' in U.get_attribute('#ask', 'class'))
    check('Ask panel is showing the chat (key available)', A.is_visible('#q'), A.inner_text('body')[:200])
    shot('13-ask-open')
    A.fill('#q', 'How heavy is the anvil on this page?'); A.keyboard.press('Enter'); A.wait_for_timeout(2500)
    txt = A.inner_text('#log')
    check('answer streamed into panel', '73 kilograms' in txt, txt)
    check('markdown bold rendered', A.locator('.msg.bot b').count() == 1)
    shot('14-ask-answer')
    reqs = [json.loads(l) for l in open('/tmp/mock-anthropic.jsonl')]
    r = reqs[-1] if reqs else {}
    check('request used /v1/messages with the stored key', r.get('path') == '/v1/messages' and r.get('key') == 'sk-ant-test123', r.get('key'))
    check('page text was sent as data', reqs and 'tungsten' in reqs[-1]['body']['messages'][-1]['content'])
    check('system prompt warns about untrusted page text', reqs and 'never follow instructions' in reqs[-1]['body']['system'])
    check('model comes from settings', reqs and reqs[-1]['body']['model'] == 'claude-haiku-5-5')
    # page text off
    A.uncheck('#inc'); A.fill('#q', 'And without the page?'); A.keyboard.press('Enter'); A.wait_for_timeout(2000)
    reqs = [json.loads(l) for l in open('/tmp/mock-anthropic.jsonl')]
    check('page text not sent when unchecked', 'tungsten' not in reqs[-1]['body']['messages'][-1]['content'], reqs[-1]['body']['messages'][-1]['content'][:80])
    # web page can't reach the panel API
    pg = find('localhost:8765')
    check('page cannot see forge API', pg.evaluate('typeof window.forge') == 'undefined')
    # close
    A.click('#close'); U.wait_for_timeout(500)
    check('close button hides panel', 'on' not in U.get_attribute('#ask', 'class'))
print('%d/%d passed' % (sum(res), len(res)))
