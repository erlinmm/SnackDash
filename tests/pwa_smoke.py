"""Verify the published app over HTTP, including an offline cold reload."""
import asyncio
import json
import re
import struct
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from wait_state import wait_state_async
from playwright.async_api import async_playwright

SITE = Path(__file__).resolve().parents[1] / 'site'

async def check_cold_start(browser, url):
    # Hold one runner sheet back, then fail it twice to exercise manual retry.
    context = await browser.new_context(viewport={'width':390,'height':844}, service_workers='block')
    page = await context.new_page()
    errors, images = [], []
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.on('request',lambda r: images.append(r.url.split('/')[-1]) if '/art/' in r.url else None)
    release = asyncio.Event()
    async def delay(route):
        await release.wait()
        await route.abort()
    await page.route('**/art/run1-*.webp',delay,times=2)
    await page.add_init_script("Object.defineProperty(navigator,'connection',{value:{saveData:true}})")
    await page.goto(url)
    await wait_state_async(page, 'TourModes.art.ready()')
    assert sorted(name.split('-')[0] for name in images)==['normal','station'],images
    await page.locator('#startBtn').click()
    await page.locator('#artStatus').wait_for()
    release.set()
    retry=page.locator('#artStatus button')
    await retry.wait_for()
    assert await page.evaluate('SnackDashDebug.getGame().countdown===1.5 && !TourModes.art.ready()')
    await retry.click()
    await wait_state_async(page, 'TourModes.art.ready() && SnackDashDebug.getGame().countdown<1.5')
    await page.locator('#scene').wait_for()
    assert not any(name.startswith(('seoul_', 'london_', 'berlin_', 'amsterdam_')) for name in images)
    assert not errors,errors
    await context.close()


async def check(url):
    manifest = json.loads((SITE / 'manifest.webmanifest').read_text())
    assert manifest['display'] == 'standalone'
    assert manifest['orientation'] == 'portrait'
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
        await check_cold_start(browser,url)
        context = await browser.new_context(viewport={'width':390,'height':844})
        requests=[]
        context.on('request', lambda req: requests.append((req.method,req.url,req.post_data)))
        page = await context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        await page.goto(url, wait_until='load')
        await page.evaluate('navigator.serviceWorker.ready')
        await wait_state_async(page, '!!navigator.serviceWorker.controller', timeout=20000)
        await page.locator('#startBtn').wait_for()
        # The installed app has no outbound service. Simulate policy changes
        # without ever granting an actual provider or constructing a payload.
        await page.evaluate("""() => {
          const grant={telemetry:true,sharing:true};
          const adult={audience:'adult',region:grant,platform:grant,audiencePolicy:grant,consent:grant};
          for(const policy of [{},{...adult,consent:{}},adult,{...adult,consent:{}},{audience:'guest'}]){
            const caps=SnackCapabilities.resolve(policy,true);
            if(policy!==adult && Object.values(caps).some(Boolean))throw Error('External grant retained');
          }
          const d=SnackProfile.load();d.sound=false;d.best[1]=1400;
          SnackProfile.save(d);
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();
          g.finish();
          if(SnackProfile.cloud.binding()||SnackProfile.cloud.pending().length)throw Error('Guest cloud state');
          if(SnackProfile.retention.pending().length)throw Error('Guest events retained');
          if(SnackProfile.counters().races!==1)throw Error('Missing local count');
          document.querySelector('#backBtn').click();
          document.querySelector('#clearCounts').click();
          if(Object.keys(SnackProfile.counters()).length)throw Error('Clear failed');
        }""")
        # An approved synthetic session fails while the URL game stays playable.
        await page.evaluate("""async () => {
          const save={cloudSave:true};
          const linked=await SnackCloudSave.connect({profile:SnackProfile,confirmed:true,
            generation:1,account:'fixture',request:async()=>{throw Error('offline')},
            policy:()=>({audience:'adult',region:save,platform:save,audiencePolicy:save,consent:save})});
          if(linked||SnackCloudSave.status()!=='pending')throw Error('Expected offline cloud');
          const gate={telemetry:true};
          const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
          let attempts=0;
          const ok=SnackResearch.connect({profile:SnackProfile,policy,environment:'test',binding:'smoke',
            channel:'ci',region:'GB',version:'test',queueDays:1,
            write:async()=>{attempts++;throw Error('offline')}});
          if(!ok)throw Error('Test grant failed');
          document.querySelector('#startBtn').click();
          const game=SnackDashDebug.getGame();
          game.finish();
          await SnackResearch.flush();
          if(!attempts || SnackProfile.counters().races!==1 ||
             !SnackProfile.retention.pending().some(x=>x.value.event.kind==='finish'))
            throw Error('Transport failure affected play or lost queue');
          if(SnackProfile.cloud.pending().length!==1 || !SnackCloudSave.unlink() ||
             SnackProfile.cloud.pending().length || SnackProfile.load().best[1]!==1400)
            throw Error('Offline race or unlink failure');
          SnackResearch.revoke();
          if(SnackProfile.retention.pending().length)throw Error('Revoked queue retained');
          document.querySelector('#backBtn').click();
          document.querySelector('#clearCounts').click();
        }""")
        assert not await page.locator('#tokyoStaff').is_visible()
        await page.locator('#profileBtn').click()
        await page.locator('#profiles #tokyoStaff [value=male]').click()
        async with page.expect_navigation(wait_until='load'):
            await page.locator('#avatars [value=panda]').click()
        await wait_state_async(page, "window.SnackProfile?.id==='panda'")
        assert await page.evaluate("SnackProfile.staff()==='female'")
        assert await page.locator('#raceRecords strong').all_text_contents()==['—','🦊 1,400']
        assert await page.evaluate("!SnackProfile.load().best[1] && !SnackProfile.counters()")
        await page.locator('#profileBtn').click()
        async with page.expect_navigation(wait_until='load'):
            await page.locator('#avatars [value=fox]').click()
        await wait_state_async(page, "window.SnackProfile?.id==='fox'")
        assert await page.evaluate("SnackProfile.load().best[1]===1400")
        assert await page.evaluate("SnackProfile.staff()==='male'")
        assert await page.locator('#raceRecords strong').all_text_contents()==['1,400','🦊 1,400']
        second=await context.new_page()
        await second.goto(url,wait_until='load')
        async def finish(tab, level, points, read):
            await tab.evaluate("""([level,points,read])=>{
              const d=SnackDashDebug.getPrefs();
              d.best[level]=points;
              d.invitationsAcknowledged=[read];
              if(!SnackProfile.save(d))throw Error('Failed concurrent save');
            }""",[level,points,read])
        await asyncio.gather(finish(page,2,1100,1),finish(second,3,1200,2))
        await second.close()
        await context.set_offline(True)
        await page.reload(wait_until='load')
        await page.locator('#startBtn').click()
        await page.wait_for_timeout(1900)
        assert await page.locator('#scene').is_visible()
        saved=await page.evaluate("SnackProfile.load()")
        assert saved['best']=={'1':1400,'2':1100,'3':1200}
        assert saved['invitationsAcknowledged']==[1,2]
        allowed={url+name for name in ('','index.html','manifest.webmanifest','sw.js',
            'icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png')}
        sheets=json.loads(re.search(r'const SHEETS=(\[.+?\]);',(SITE/'sw.js').read_text())[1])
        assert len(set(sheets))==41
        for path in sheets:
            assert path.startswith('./art/') and path.endswith('.webp')
            key=Path(path).name.split('-')[0]
            city, _, name=key.rpartition('_')
            original=SITE.parent/'assets'/(city or 'tokyo')/(name+'.webp')
            assert (SITE/path).read_bytes()==original.read_bytes()
            allowed.add(url+path[2:])
        await wait_state_async(page, 'TourModes.art.ready()')
        unexpected=[item for item in requests if item[0]!='GET' or item[1] not in allowed or item[2]]
        assert not unexpected, unexpected
        print('PWA asset requests',len(requests),'unexpected',len(unexpected))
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
    print('PWA manifest, service worker and offline gameplay passed')
