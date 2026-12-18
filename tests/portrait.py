"""Run the same touch flow in WebKit and Chromium. No reliance on native locks."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

HTML = Path(__file__).resolve().parents[1] / 'dist' / 'Snack_Dash.html'
SIZES = {
    'webkit': [(375,667,2),(390,844,3),(430,932,3),(768,1024,2),(820,1180,2),(1024,1366,2)],
    'chromium': [(320,568,2),(360,800,3),(412,915,3),(600,960,2),(800,1280,2),(960,1536,2)]
}


async def check(browser, width, height, scale):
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
    # Supply the offline document over a test origin without external requests.
    await page.route('https://portrait.test/**',lambda route: route.fulfill(
        path=str(HTML),content_type='text/html'))
    await page.goto('https://portrait.test/')
    prompt=page.locator('#portraitPrompt')
    await prompt.wait_for(state='visible')
    await page.set_viewport_size(portrait)
    await prompt.wait_for(state='hidden')
    await page.locator('#profileBtn').tap()
    await page.locator('#profiles form button').tap()
    await page.locator('#startBtn').tap()
    await page.wait_for_function("SnackDashDebug.getGame()?.phase==='playing'")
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
    await page.wait_for_function("SnackDashDebug.getGame().phase==='playing'")
    await page.locator('#levelsBtn').tap()
    await page.locator('#startBtn').wait_for(state='visible')
    assert not errors,errors
    await page.close()


async def main():
    async with async_playwright() as p:
        for engine,sizes in SIZES.items():
            browser=await getattr(p,engine).launch(headless=True)
            try:
                for size in sizes:
                    print('Portrait touch flow',engine,size,flush=True)
                    await check(browser,*size)
            finally:
                await browser.close()


if __name__=='__main__':
    asyncio.run(main())
