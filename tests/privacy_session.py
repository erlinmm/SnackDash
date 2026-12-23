"""Verify two tabs on one origin, including a visible board and a late response."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading

from wait_state import wait_state
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

CONNECT = """()=>{
  const gate={publicBoard:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  const me={rank:1,level:1,score:1200,alias:'Koala-23CA78'};
  const reply={status:'ok',level:0,rows:[me],me,start:0,end:604800000,total:1};
  const request=async(body,signal)=>{
    if(body.op!=='board')throw Error('unexpected operation');
    if(window.hold)return new Promise(resolve=>{
      window.complete=()=>resolve(reply);
      signal.onabort=()=>{window.aborted=true};
    });
    return reply;
  };
  check(SnackCompetition.connect({confirmed:true,weekly:true,profile:SnackProfile,policy,request}));
  weeklyBtn.click();
}"""


def check(engine, url):
    browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
    context = browser.new_context(viewport=dict(width=390, height=844), has_touch=True)
    errors, unexpected = [], []
    context.on('request', lambda r: unexpected.append(r.url)
               if r.url.startswith(('http:', 'https:')) and not r.url.startswith(url) else None)
    context.add_init_script("""window.check=x=>{if(!x)throw Error('unexpected grant state')};
      window.violations=[];
      document.addEventListener('securitypolicyviolation',e=>violations.push(e.effectiveDirective));""")
    a, b = context.new_page(), context.new_page()
    for page in (a, b):
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url+'index.html', timeout=90000)
        assert page.evaluate("weeklyBtn.hidden && SnackCompetition.status()==='local'")
    a.evaluate(CONNECT)
    wait_state(a, "weekly.open && weeklyList.textContent.includes('Koala-23CA78')", polling=50)
    assert b.evaluate('SnackCompetition.revoke()')
    wait_state(a, "weeklyBtn.hidden && !weekly.open && !weeklyList.textContent", polling=50)

    a.evaluate('window.hold=true')
    a.evaluate(CONNECT)
    wait_state(a, "!!window.complete", polling=50)
    assert b.evaluate("SnackProfile.select('owl')")
    wait_state(a, "window.aborted && !weekly.open && weeklyBtn.hidden", polling=50)
    a.evaluate('window.complete()')
    assert a.evaluate("""()=> !weeklyList.textContent && !weeklyInfo.textContent &&
      !JSON.stringify(localStorage).includes('Koala-23CA78') && SnackCompetition.status()==='local'""")
    for page in (a, b):
        assert not page.evaluate('violations'), page.evaluate('violations')
    assert not unexpected, unexpected
    assert not errors, errors
    browser.close()
    print(engine.name, 'same-origin PWA, cross-tab withdrawal, change of player and late board response passed')


if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT/'site'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            for engine in (pw.chromium, pw.webkit):
                check(engine, f'http://127.0.0.1:{server.server_port}/')
        finally:
            server.shutdown()
