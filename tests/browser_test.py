"""Real-browser tests. Run: python3 tests/browser_test.py  (needs: pip install playwright numpy)
Serves the folder itself, and feeds a synthetic alarm recording into Chromium's fake microphone."""
import functools, http.server, os, tempfile, threading, wave, sys
import numpy as np
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'screenshots')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
res = []
def ok(c, n): res.append(bool(c)); print('ok  ' if c else 'FAIL', n)
def wav(path, f, square=False, kind='smoke', noise=.01):
    r = 48000; t = np.arange(r * 12) / r
    on = ((t % 4 < 3) & (t % 1 < .5)) if kind == 'smoke' else ((t % 5.8 < .8) & (t % .2 < .1)) if kind == 'co' else np.zeros_like(t, bool)
    w = np.sin(2 * np.pi * f * t); w = np.sign(w) if square else w
    x = .25 * w * on + noise * np.random.default_rng(1).standard_normal(len(t))
    with wave.open(path, 'wb') as o: o.setparams((1, 2, r, 0, 'NONE', '')); o.writeframes((x.clip(-1, 1) * 32000).astype('<i2').tobytes())
state = lambda p: p.evaluate('__state()')
TAP = """(()=>{const c=AudioNode.prototype.connect;window.__peak=[];AudioNode.prototype.connect=function(d,...a){
 if(d===this.context.destination&&this.context instanceof AudioContext){const x=this.context;if(!x.__an){x.__an=x.createAnalyser();x.__an.fftSize=2048;
 const b=new Float32Array(2048);setInterval(()=>{x.__an.getFloatTimeDomainData(b);__peak.push([performance.now(),Math.max(...b.map(Math.abs))])},40);c.call(x.__an,x.destination)}
 return c.call(this,x.__an)}return c.call(this,d,...a)}})()"""
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    b = pw.chromium.launch(); errs = []
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    p = ctx.new_page(); p.on('pageerror', lambda e: errs.append(str(e))); p.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    reqs = []; p.on('request', lambda r: reqs.append(r.url)); p.add_init_script(TAP); p.goto(URL)
    ok(p.inner_text('#verdict') == 'He could sleep through it.', 'opens on the surprising case')
    ok(p.locator('#play').bounding_box()['y'] < 844, 'house and play button visible on a phone without scrolling')
    p.screenshot(path=f'{SHOTS}/1-phone-his-ears.png')
    p.tap('#earYou'); ok(p.inner_text('#verdict') == 'You might wake.', 'same alarm, young ears'); p.wait_for_timeout(600); p.screenshot(path=f'{SHOTS}/2-phone-your-ears.png')
    p.tap('#earThem'); a = state(p)['level']
    p.locator('.door').nth(1).tap(); ok(state(p)['level'] == a + 9, 'tapping the bedroom door opens it: +9 dBA'); p.locator('.door').nth(1).tap()
    p.locator('.door').nth(1).focus(); p.keyboard.press('Enter'); ok(state(p)['level'] == a + 9, 'door works by keyboard'); p.keyboard.press('Enter')
    bx, hs = p.locator('#alarmIcon').bounding_box(), p.locator('#house').bounding_box()
    p.mouse.move(bx['x'] + bx['width'] / 2, bx['y'] + 8); p.mouse.down(); p.mouse.move(hs['x'] + hs['width'] * .2, hs['y'] + hs['height'] * .8, steps=6); p.mouse.up()
    ok(state(p)['alarmRoom'] == 'kitchen' and state(p)['level'] == 31, 'drag alarm to kitchen: 31 dBA'); ok(p.inner_text('#verdict') == 'He may not hear it at all.', 'kitchen alarm is too quiet for him')
    p.select_option('#alarmRoom', 'landing'); p.locator('[data-fix=low]').tap(); p.wait_for_timeout(900)
    ok(p.inner_text('#verdict') == 'He is more likely to wake.' and 'Reaches the 75 target in this estimate' in p.inner_text('#why'), 'bedside low-pitch sounder: more likely, target reached in this estimate')
    ok('Ask the person who sleeps there' in p.inner_text('#fixes') and 'does not prove' in p.inner_text('#fixes'), 'asks the sleeper, not the visitor, to listen')
    ok(p.is_visible('#beyond') and 'beyond the published data' in p.inner_text('#beyond'), 'age 80 is flagged as beyond the data'); p.screenshot(path=f'{SHOTS}/3-phone-fixed.png')
    p.evaluate("document.querySelector('#age').value=62;document.querySelector('#age').dispatchEvent(new Event('input'))"); p.tap('#unlink')
    ok(not state(p)['linked'] and state(p)['age'] == 62 and not p.is_visible('#unlink'), 'bedroom alarm can be removed, other settings kept'); ok(not p.is_visible('#beyond'), 'age 62 is not flagged')
    p.tap('#reset'); said = p.evaluate('''()=>{const out=new Set,set=(id,v)=>{const e=document.querySelector(id);e.value=v;e.dispatchEvent(new Event(id=='#age'?'input':'change'))},hit=q=>document.querySelector(q)?.click();
      for(const sex of ['m','f'])for(const age of [20,50,70,80,90])for(const z of ['0','1.2816'])for(const n of ['20','40','50'])for(const r of ['kitchen','landing','bedR'])for(const f of ['','link','low']){
        hit('#unlink:not([hidden])');hit(`#sex [data-v="${sex}"]`);hit(`#z [data-v="${z}"]`);hit(`#noise [data-v="${n}"]`);set('#alarmRoom',r);set('#age',age);if(f)hit(`[data-fix=${f}]`);
        for(const e of ['#earYou','#earThem']){hit(e);out.add(['#verdict','#why','#fixHead','#fixes'].map(q=>document.querySelector(q).innerText).join(' | '))}}
      return [...out]}'''); import re
    bad = [t for t in said if re.search(r'should wake|will wake|safe|strobe|guarantee', t, re.I)]; ok(len(said) > 100 and not bad, f'{len(said)} different results: none promises waking or suggests a strobe {bad[:1]}')
    p.tap('#reset'); p.evaluate("document.querySelector('#age').value=30;document.querySelector('#age').dispatchEvent(new Event('input'))"); ok(state(p)['verdict'] == 'maybe', 'age slider'); p.tap('#reset')
    p.evaluate('__peak=[]'); p.evaluate('window.__t=performance.now()'); p.tap('#play')
    p.wait_for_function("document.querySelector('#playNote').textContent.startsWith('Now: his')", timeout=20000); sw = p.evaluate('performance.now()-__t')
    p.wait_for_function("!document.querySelector('#play').disabled", timeout=20000)
    pk = p.evaluate('__peak.map(([t,v])=>[t-__t,v])'); y = max(v for t, v in pk if t < sw); h = max(v for t, v in pk if t > sw + 100)
    st = state(p); want = st['you'] - st['them']; got = 20 * np.log10(max(y, 1e-9) / h); ok(abs(got - want) < 1, f'played sound differs by {got:.1f} dB, model says {want:.1f}')
    ok(not p.is_disabled('#play'), 'play button returns')
    for w in (320, 360, 390, 768, 1280): p.set_viewport_size({'width': w, 'height': 800}); ok(p.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'no sideways scroll at {w}px')
    p.set_viewport_size({'width': 390, 'height': 844})
    small = p.evaluate("[...document.querySelectorAll('button,select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).length"); ok(small == 0, 'all buttons at least 44 px tall')
    ok(all(u.startswith(URL) for u in reqs), 'no requests to any other site')
    p.reload(); p.wait_for_timeout(500); ctx.set_offline(True); p.reload(); ok('could sleep' in p.inner_text('#verdict'), 'works offline after first visit'); ctx.set_offline(False)
    d = b.new_context(viewport={'width': 1280, 'height': 800}).new_page(); d.on('pageerror', lambda e: errs.append(str(e))); d.goto(URL); d.wait_for_timeout(600); d.screenshot(path=f'{SHOTS}/4-desktop.png', full_page=True)
    for w, h in ((900, 700), (1280, 720), (1280, 800), (1366, 768), (1920, 1080)):
        d.set_viewport_size({'width': w, 'height': h}); d.goto(URL); d.locator('footer p').scroll_into_view_if_needed()
        clear = d.evaluate("()=>{const f=document.querySelector('footer'),r=[...f.querySelectorAll('p,summary')].map(e=>{const b=e.getBoundingClientRect(),t=document.elementFromPoint(b.left+30,b.top+b.height/2);return b.top+b.height/2>innerHeight||f.contains(t)});return r.every(Boolean)}")
        d.click('summary', timeout=3000); ok(clear and d.evaluate("document.querySelector('details').open"), f'disclaimer uncovered and How it works opens at {w}x{h}')
    d.set_viewport_size({'width': 1280, 'height': 800})
    d.goto('file://' + ROOT + '/index.html'); ok('could sleep' in d.inner_text('#verdict'), 'opens by double-click, no server')
    ok(not errs, f'no console errors {errs}'); b.close()
    for name, f, sq, kind, expect in [('ordinary', 3250, False, 'smoke', '3,250 Hz'), ('low', 520, True, 'smoke', '520 Hz'), ('noise', 1000, False, 'none', 'No clear alarm'), ('co', 3200, False, 'co', 'carbon monoxide pattern')]:
        path = os.path.join(tmp, name + '.wav'); wav(path, f, sq, kind, .05)
        b = pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={path}'])
        c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['microphone']); m = c.new_page(); m.goto(URL); m.click('#listen'); m.wait_for_timeout(1500)
        m.wait_for_function("!document.querySelector('#listen').disabled", timeout=30000); t = m.inner_text('#listenNote'); ok(expect in t and (kind != 'smoke' or 'threes' in t), f'microphone, {name}: {t[:95]}')
        if name == 'co': ok('carbon monoxide alarm' in m.inner_text('#verdict') and m.is_disabled('#play') and not m.locator('.fix').count(), 'carbon monoxide alarm gets its own message, no smoke result'); m.click('#alarm [data-v=std]'); ok('sleep through' in m.inner_text('#verdict') and m.is_enabled('#play'), 'and choosing another alarm returns to normal')
        if name == 'ordinary': m.locator('#listen').scroll_into_view_if_needed(); m.screenshot(path=f'{SHOTS}/5-phone-listened.png')
        b.close()
print(f'{sum(res)}/{len(res)} passed'); sys.exit(not all(res))
