"""Run the same touch flow in WebKit and Chromium. No reliance on native locks."""
import asyncio
import os
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from wait_state import wait_state_async
from playwright.async_api import async_playwright

HTML = Path(__file__).resolve().parents[1] / 'dist' / 'Snack_Dash.html'
SIZES = {
    'webkit': [(375,667,2),(390,844,3),(430,932,3),(768,1024,2),(820,1180,2),(1024,1366,2)],
    'chromium': [(320,568,2),(360,800,3),(412,915,3),(600,960,2),(800,1280,2),(960,1536,2)]
}


async def check(browser, url, width, height, scale):
    portrait = dict(width=width,height=height)
    landscape = dict(width=height,height=width)
    page = await browser.new_page(viewport=landscape, has_touch=True, is_mobile=True,
                                  device_scale_factor=scale)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    # Exercise the fallback even on systems that can force orientation.
    await page.add_init_script('''for(const name of ['requestFullscreen','webkitRequestFullscreen']){
      Object.defineProperty(Element.prototype,name,{configurable:true,value:undefined});
    }''')
    # Allow cold CI workers to load ~28 MB of embedded art. Keep the full
    # load event and the normal timeout on every subsequent interaction.
    started=time.monotonic()
    response=await page.goto(url,wait_until='load',timeout=90000)
    assert response and response.ok, response
    print(f'Offline HTML loaded in {time.monotonic()-started:.2f}s',flush=True)
    prompt=page.locator('#portraitPrompt')
    await prompt.wait_for(state='visible')
    await page.set_viewport_size(portrait)
    await prompt.wait_for(state='hidden')
    assert await page.locator('.world-header h2').text_content()=='5 cities · 50 races'
    await page.locator('#profileBtn').tap()
    await page.locator('#profiles form button').tap()
    await page.locator('#startBtn').tap()
    await wait_state_async(page, "SnackDashDebug.getGame()?.phase==='playing'")
    assert await page.evaluate("""() => {
      const viewport=window.visualViewport;
      const controls=['#scene','#levelsBtn','#pauseBtn','#restartBtn','.game-control-strip'];
      return controls.every(s=>{
        const r=document.querySelector(s).getBoundingClientRect();
        return r.width>0 && r.height>0 && r.left>=-1 && r.top>=-1 &&
          r.bottom<=viewport.height+1 && r.right<=viewport.width+1;
      });
    }"""),portrait
    scene=await page.locator('#scene').bounding_box()
    if width>=531:
        assert abs(scene['width']/scene['height']-390/700)<.01,scene
    queued=await page.evaluate('SnackDashDebug.getGame().supplies.queue[0].number')
    await page.touchscreen.tap(scene['x']+scene['width']*50/390,scene['y']+scene['height']*30/700)
    assert await page.evaluate('SnackDashDebug.getGame().supplies.held.number')==queued
    await page.set_viewport_size(landscape)
    await prompt.wait_for(state='visible')
    state="() => {const g=SnackDashDebug.getGame();return [g.phase,g.remaining,g.score,g.supplies.held.number]}"
    paused=await page.evaluate(state)
    assert paused[0]=='paused',paused
    await page.keyboard.press('Escape')
    await page.touchscreen.tap(height/2,width/2)
    await page.wait_for_timeout(250)
    assert await prompt.is_visible() and await page.evaluate(state)==paused
    await page.set_viewport_size(portrait)
    await prompt.wait_for(state='hidden')
    assert await page.evaluate(state)==paused
    await page.locator('#pauseBtn').tap()
    await wait_state_async(page, "SnackDashDebug.getGame().phase==='playing'")
    await page.locator('#levelsBtn').tap()
    await page.locator('#startBtn').wait_for(state='visible')
    assert not errors,errors
    await page.close()


async def main(url):
    async with async_playwright() as p:
        for engine,sizes in SIZES.items():
            executable=os.environ.get('PLAYWRIGHT_'+engine.upper()+'_EXECUTABLE') or None
            browser=await getattr(p,engine).launch(headless=True,executable_path=executable)
            try:
                for size in sizes:
                    print('Portrait touch flow',engine,size,flush=True)
                    await check(browser,url,*size)
            finally:
                await browser.close()


if __name__=='__main__':
    handler=partial(SimpleHTTPRequestHandler,directory=str(HTML.parent))
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            asyncio.run(main(f'http://127.0.0.1:{server.server_port}/{HTML.name}'))
        finally:
            server.shutdown()
