"""Check the real score, banner and end card in both languages."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

dist=Path(__file__).resolve().parents[1]/'dist'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE') or None)
    for width,height,language in [(320,568,'en-GB'),(390,844,'zh-Hans'),(768,1024,'en-GB')]:
        page=browser.new_page(viewport=dict(width=width,height=height),reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""window.requestAnimationFrame=()=>0;
          Math.random=()=>0;Date.now=()=>7301;
          localStorage.setItem('snackDashSaveV2',JSON.stringify({sound:false,best:{1:1000}}))""")
        page.goto((dist/'Snack_Dash.html').as_uri())
        page.select_option('#languageSelect',language)
        page.evaluate("""()=>{
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();
          g.phase='playing';g.goFlash=0;
          const [a,b]=g.runners;
          a.number=30;b.number=60;
          window.play=(r,n)=>{
            const i=g.supplies.queue.findIndex(s=>s.number===n);
            if(i>=0)g.trySwap(50+72*i,30);
            if(g.supplies.held.number!==n)throw Error('supply '+n);
            g.launch(r);g.tickThrow(.9);g.draw();
          };
          play(a,2);play(b,10);play(a,5);
          if(g.score!==9||g.highlight.factor!==2||g.highlight.path.join()!=='30,15,3')
            throw Error('Cross-runner history '+JSON.stringify(g.highlight));
          if(!document.querySelector('#matchHint').textContent.includes('×2'))throw Error('factor');
        }""")
        for combo in [1,2,3,4,5,9,10,64]:
            assert page.evaluate("""n=>{
                const g=SnackDashDebug.getGame();
                Object.assign(g,{combo:n,fever:n>=5,inferno:n>=10});
                g.syncHUD();g.draw();
                const panel=document.querySelector('#comboPanel');
                return panel.scrollWidth<=panel.clientWidth+1 &&
                  [...panel.querySelectorAll('.tier')].every((t,i)=>{
                    const k=Math.max(0,Math.min(5,n-i*5));
                    return t.style.getPropertyValue('--fill')===k*20+'%'&&
                      t.innerText.includes(k===5?'✓':k+'/5')&&t.scrollWidth<=t.clientWidth+1;
                  });
            }""",combo), (width,combo)
            if combo in (4,9,10):
                page.screenshot(path=dist/f'rewards-{width}-{combo}.png')
        page.evaluate("""()=>{
            const g=SnackDashDebug.getGame();
            g.combo=9;g.fever=true;g.inferno=false;g.maxCombo=9;
            play(g.runners[0],2);
            if(g.combo!==0||g.fever||g.inferno||document.querySelector('#feverLabel').innerText.includes('✓'))
              throw Error('miss reset');
            g.finish();
        }""")
        assert '30 → 15 → 3' in page.inner_text('#bestPath')
        assert '1' in page.inner_text('#bestCombo')
        assert not page.is_visible('#retryBtn')
        assert page.get_attribute('#resultPrimary','data-action')=='retry'
        assert page.evaluate("""()=>{const card=document.querySelector('.result-card');
          return card.scrollWidth<=card.clientWidth+1 &&
            document.querySelector('#resultPrimary').getBoundingClientRect().bottom<=innerHeight}""")
        page.wait_for_timeout(450)
        page.screenshot(path=dist/f'rewards-{width}-result.png')
        assert not errors,errors
        page.close()
        print(width,language,'passed',flush=True)
    browser.close()
