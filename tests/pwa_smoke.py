"""Verify the published app over HTTP, including an offline cold reload."""
import asyncio
import json
import os
import struct
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.async_api import async_playwright

SITE = Path(__file__).resolve().parents[1] / 'site'
ORIENTATION = os.environ.get('SNACKDASH_EXPECT_ORIENTATION', 'landscape')
VIEWPORT = {'width':844,'height':390} if ORIENTATION == 'landscape' else {'width':390,'height':844}
TIMEOUT = 120000  # The illustrated HTML embeds all compiled image pages.

async def ready(page):
    await page.locator('#startBtn').wait_for(timeout=TIMEOUT)
    if ORIENTATION == 'landscape':
        await page.wait_for_function(
            """() => document.documentElement.dataset.tokyoAssets === 'ready'
              && window.SnackDashAssetPack?.manifest.id === 'tokyo-demo'
              && Boolean(Object.keys(SnackDashAssetPack.images).length)
              && document.querySelector('meta[name="snackdash-renderer"]')?.content === 'landscape-v2'""",
            timeout=TIMEOUT)
    else:
        assert not await page.evaluate('Boolean(window.SnackDashAssetPack)')

async def start_race(page):
    await ready(page)
    await page.locator('#startBtn').click(timeout=TIMEOUT)
    await page.wait_for_function("SnackDashDebug.getGame()?.phase === 'playing'", timeout=TIMEOUT)

async def offline_hit(page):
    result = await page.evaluate("""() => {
      const g=SnackDashDebug.getGame();
      g.assertReady();
      const r=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
      if(!r||!g.throwSupply(r.id))throw Error('Offline throw unavailable');
      for(let i=0;i<100&&g.throwing;i++)g.update(.02);
      g.assertReady();g.draw();
      return {score:g.score,correct:g.correct,mode:g.inferno?'inferno':g.fever?'fever':'normal',
        pack:window.SnackDashAssetPack?.manifest.id,
        street:window.SnackDashLandscapeQA?.trace().assets.some(a=>a.key==='bg/normal')};
    }""")
    assert result['correct'] == 1 and result['score'] > 0, result
    if ORIENTATION == 'landscape':
        assert result['pack'] == 'tokyo-demo' and result['street'], result


async def check(url):
    manifest = json.loads((SITE / 'manifest.webmanifest').read_text())
    assert manifest['display'] == 'standalone'
    assert manifest['orientation'] == ORIENTATION
    assert manifest['scope'] == manifest['start_url'] == './'
    assert {i['purpose'] for i in manifest['icons']} == {'any', 'maskable'}
    for item in manifest['icons'] + [{'src':'apple-touch-icon.png','sizes':'180x180'}]:
        data = (SITE / item['src']).read_bytes()
        assert data.startswith(b'\x89PNG\r\n\x1a\n')
        assert struct.unpack('>II', data[16:24]) == tuple(map(int,item['sizes'].split('x')))
    assert 'apple-touch-icon.png' in (SITE / 'index.html').read_text()
    assert './icon-maskable-512.png' in (SITE / 'sw.js').read_text()
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=['--no-sandbox'])
        context = await browser.new_context(viewport=VIEWPORT)
        page = await context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        await page.goto(url, wait_until='load', timeout=TIMEOUT)
        await ready(page)
        await page.wait_for_function('!!navigator.serviceWorker.controller', timeout=TIMEOUT)
        await context.set_offline(True)
        await page.reload(wait_until='load', timeout=TIMEOUT)
        await start_race(page)
        assert await page.locator('#scene').is_visible()
        await offline_hit(page)
        assert not errors, errors
        await browser.close()

if __name__ == '__main__':
    # Serve a nested project path just as GitHub Pages does.
    with ThreadingHTTPServer(('127.0.0.1',0), partial(SimpleHTTPRequestHandler,directory=str(SITE.parent))) as server:
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            asyncio.run(check(f'http://127.0.0.1:{server.server_port}/site/'))
        finally:
            server.shutdown()
    print(f'PWA {ORIENTATION} manifest, service worker, embedded artwork and offline gameplay passed')
