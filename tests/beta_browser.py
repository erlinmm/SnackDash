"""Exercise the real beta PWA against a disposable loopback database."""
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
from wait_state import wait_state


def check(engine, origin, env):
    code = subprocess.check_output(['node', 'beta/server.cjs', 'invite'], env=env, text=True).strip()
    browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
    errors = []
    for device in (1, 2):
        context = browser.new_context(viewport=dict(width=375, height=667), has_touch=True)
        page = context.new_page()
        requests = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('request', lambda r: requests.append(r.url) if '/api/' in r.url else None)
        page.add_init_script("window.violations=[];document.addEventListener('securitypolicyviolation',e=>violations.push(e.effectiveDirective))")
        page.goto(origin, timeout=90000)
        assert not errors, errors
        assert not requests and page.evaluate("weeklyBtn.hidden && SnackCloudSave.status()==='local'")
        if page.locator('#guestPanel').is_visible():
            page.click('#guestBack')
        if device == 1:
            page.evaluate('''()=>{const p=SnackProfile.load();p.best[1]=321;SnackProfile.save(p);}''')
        page.evaluate('profileBtn.click()')
        page.click('#betaBtn')
        page.fill('#betaPass', code)
        for field in ['betaAdult', 'beta-cloudSave', 'beta-publicBoard', 'beta-telemetry']:
            page.check('#'+field)
        page.click('#betaConnect')
        wait_state(page, '!betaConnect.disabled')
        assert page.evaluate("!betaManage.hidden && SnackCloudSave.status()==='synced'"), page.inner_text('#betaStatus')
        assert page.evaluate('SnackProfile.load().best[1]') == 321
        assert not page.evaluate('s=>JSON.stringify(localStorage).includes(s)||JSON.stringify(sessionStorage).includes(s)', code)
        page.evaluate('SnackResearch.flush()')
        wait_state(page, "SnackProfile.retention.pending().length===0")
        assert origin+'/api/events' in requests
        page.click('#betaClose')
        page.evaluate('profiles.close();weeklyBtn.click()')
        wait_state(page, 'weekly.open && !weeklyPlay.disabled')
        assert origin+'/api/scores' in requests
        if engine.name == 'chromium' and device == 1:
            page.evaluate('weeklyPlay.click()')
            wait_state(page, "SnackCompetition.status()==='playing'")
            wait_state(page, "SnackDashDebug.getGame().phase==='playing'")
            assert page.evaluate("!SnackDashDebug.getGame().draft")
            page.evaluate("""()=>{
              const g=SnackDashDebug.getGame();
              const target=g.runners.find(r=>g.onScreen(r)&&GameMath.matches(g.supplies.held.number,r.number));
              if(target)g.selectRunner(target);
            }""")
            wait_state(page, "['verified','quarantined','pending'].includes(SnackCompetition.status())",
                       polling=300, timeout=145000)
            assert page.evaluate("SnackCompetition.status()") == 'verified'
            page.evaluate("document.querySelector('#levelsBtn').click();weeklyBtn.click()")
            wait_state(page, "!!weeklyList.querySelector('.mine')")
            print('Real-time ranked race verified and published')
        page.evaluate('weekly.close();profileBtn.click()')
        page.click('#betaBtn')
        if device == 1:
            page.click('#betaExit')
        else:
            page.on('dialog', lambda d: d.accept())
            page.select_option('#betaScope', 'all')
            page.click('#betaErase')
            wait_state(page, 'betaManage.hidden')
            assert page.evaluate('SnackProfile.load().best[1]') == 321
        assert page.evaluate("weeklyBtn.hidden && SnackCloudSave.status()==='local'")
        assert not page.evaluate('violations') and not errors, errors
        context.close()
    browser.close()
    print(engine.name, 'guest → sync → board → exit → restore → erase OK')


with TemporaryDirectory() as tmp, sync_playwright() as pw:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = str(sock.getsockname()[1])
    url = 'http://127.0.0.1:'+port
    config = dict(os.environ, BETA_DB=str(Path(tmp)/'test.sqlite'), BETA_ORIGIN=url,
                  BETA_ENV='test', PORT=port, BETA_ENABLE='telemetry,cloudSave,publicBoard')
    server = subprocess.Popen(['node', 'beta/server.cjs'], env=config, stdout=subprocess.PIPE, text=True)
    try:
        assert server.stdout.readline().strip() == 'SnackDash beta ready'
        for engine in [pw.chromium, pw.webkit]:
            check(engine, url, config)
        with sqlite3.connect(config['BETA_DB']) as db:
            for table in ['players', 'events', 'tickets', 'ranks', 'appeals']:
                assert not db.execute('SELECT COUNT(*) FROM '+table).fetchone()[0]
    finally:
        server.terminate()
        server.wait(timeout=10)
