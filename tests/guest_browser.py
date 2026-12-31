"""M5.6 opt-in beta build, two engines, disposable data only."""
from hashlib import sha256
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from wait_state import wait_state


def test_flow(engine, origin, secret, db):
    browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
    context = browser.new_context(viewport={'width': 375, 'height': 667}, has_touch=True)
    page = context.new_page()
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: requests.append(r.url) if '/api/' in r.url else None)
    page.add_init_script("window.bad=[];document.addEventListener('securitypolicyviolation',e=>bad.push(e.effectiveDirective))")
    page.goto(origin)
    assert not errors, errors
    assert page.evaluate("guestPanel.open && profiles.contains(guestEntry) && !profiles.open")
    assert not requests and page.evaluate("!Object.keys(localStorage).some(k=>k.startsWith('sdGuest1:'))")
    for width in (320, 375, 412, 768):
        page.set_viewport_size({'width': width, 'height': max(667, width+200)})
        assert page.evaluate("""()=>[...document.querySelectorAll('.language-setting button,.language-setting select')]
          .every(b=>b.getBoundingClientRect().right<=innerWidth+1 && b.scrollWidth<=b.clientWidth+1)"""), width
    page.set_viewport_size({'width': 375, 'height': 667})
    page.click('#guestLanguage')
    assert page.inner_text('#guestYes') == '我是成人，同意并开始'
    assert page.inner_text('#guestParent') == '我是家长，同意孩子参加统计'
    assert page.inner_text('#guestBack') == '不参加，直接开始'
    page.click('#guestMore')
    assert '90' in page.inner_text('#guestData')
    page.click('#guestBack')
    page.reload()
    assert page.evaluate("!guestPanel.open && GameI18n.locale()==='zh-Hans'")
    page.evaluate("dailyBtn.click();modePanel.close()")
    page.wait_for_timeout(200)
    assert not requests
    page.click('#profileBtn')
    assert page.locator('#guestEntry').get_attribute('aria-checked') == 'false'
    page.click('#guestEntry')
    page.click('#guestYes')
    assert page.evaluate("profiles.open && !guestPanel.open && guestEntry.getAttribute('aria-checked')==='true'")
    page.evaluate('profiles.close()')
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    assert requests == [origin+'/api/guest'], requests
    page.evaluate("SnackProfile.markGuide();startBtn.click()")
    wait_state(page, "SnackDashDebug.getGame()?.phase==='playing'")
    page.evaluate('pauseBtn.click()')
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    before = db.execute('SELECT ms FROM guest_runs').fetchone()[0]
    page.wait_for_timeout(850)
    page.evaluate("pauseBtn.click()")
    page.evaluate("pauseBtn.click()")
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    after = db.execute('SELECT ms FROM guest_runs').fetchone()[0]
    assert 0 <= after-before < 500, (before, after)
    page.evaluate("""()=>{
        pauseBtn.click();
        const g=SnackDashDebug.getGame();
        const [a,b]=g.runners.filter(r=>g.onScreen(r)&&!r.bibGone);
        if(g.supplies.held.number!==2)g.swapSlot(g.supplies.queue.findIndex(s=>s.number===2));
        g.draft=new SnackDraft.Draft();g.goFlash=0;
        g.runners.forEach((r,i)=>{r.y=130+i*53;r.number=[18,40,16,20,73,45][i]});
        if(!g.draft.tick(g)||g.draft.current(g).lead!==a)throw Error('draft setup');
        g.launch(a);g.tickThrow(.9);
        if(g.score!==10||g.combo!==1||g.correct!==1||a.number!==9||g.draft.best!==3)
          throw Error('draft scoring');
        for(let i=1;i<10;i++){
          const n=g.supplies.held.number;
          // Isolate multi-hit counts from any incidental new midpoints.
          g.runners.forEach(r=>r.number=r===a?n*3:n*4);
          g.launch(a);g.tickThrow(.9);
        }
        for(let i=0;i<5;i++)g.syncHUD();
        g.pause();g.pause();
        const n=g.supplies.held.number;
        a.number=n*3;b.number=n*4;
        g.startMega();g.selectRunner(a);g.selectRunner(b);
        g.advanceMega(g.mega.cast.last+2010);
        g.score=1300;g.finish();
    }""")
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    after, state = db.execute('SELECT ms,state FROM guest_runs').fetchone()
    assert state == 'won'
    counts = db.execute('SELECT name,opportunities,attempts,triggers,choices,picks FROM guest_features ORDER BY name').fetchall()
    assert counts == [('draft_link',1,1,1,1,1), ('mega_hit',1,1,1,0,0), ('multi_hit',9,9,9,9,9)], counts
    assert db.execute('SELECT fever,inferno,multiple FROM guest_progress').fetchone() == (1,1,1)
    page.evaluate('levelsBtn.click()')
    context.set_offline(True)
    page.evaluate('dailyBtn.click()')
    page.wait_for_timeout(200)
    page.evaluate('modePanel.close()')
    page.wait_for_timeout(300)
    assert db.execute('SELECT count(*) FROM guest_runs').fetchone()[0] == 1
    context.set_offline(False)
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    assert db.execute("SELECT state FROM guest_runs WHERE mode='daily'").fetchone()[0] == 'quit'
    page.evaluate("SnackDashDebug.setDebug(true);dailyBtn.click();modePanel.close();SnackDashDebug.setDebug(false)")
    # The prior release stored grants without the new local reminder flag.
    page.evaluate("localStorage.removeItem('sdGuest1:'+SnackProfile.id+':seen')")
    page.reload()
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    assert not page.evaluate('bad') and not errors, errors
    assert page.evaluate("!guestPanel.open && guestEntry.getAttribute('aria-checked')==='true'")
    admin = context.new_page()
    admin.on('pageerror', lambda e: errors.append(str(e)))
    admin.goto(origin+'/admin/')
    admin.fill('#key', secret)
    admin.click('#login button')
    admin.wait_for_selector('#summary article')
    assert admin.locator('#summary strong').all_text_contents()[:4] == ['1','1','1','2']
    assert admin.locator('#levels tr').count() == 51
    assert '100.0%' in admin.locator('#levels tbody tr').first.inner_text()
    assert not admin.evaluate("s=>JSON.stringify(localStorage).includes(s)||JSON.stringify(sessionStorage).includes(s)||location.href.includes(s)", secret)
    assert admin.evaluate("document.documentElement.scrollWidth<=innerWidth")
    admin.click('#progress .jump >> nth=0')
    assert admin.input_value('#scope') == '1'
    assert '9 / 9' in admin.inner_text('#stat-multi_hit')
    assert '破风联动' in admin.inner_text('#featureCards')
    assert '成功命中多人 1 次' in admin.inner_text('#featureCards')
    admin.select_option('#city','1')
    assert admin.locator('#levels tr').count() == 11
    with admin.expect_download() as download:
        admin.click('#export')
    csv = download.value.path().read_text(encoding='utf-8-sig')
    assert len(csv.splitlines()) == 31 and secret not in csv
    with admin.expect_download() as download:
        admin.click('#exportFeatures')
    csv = download.value.path().read_text(encoding='utf-8-sig').splitlines()
    record = dict(zip(csv[0].split(','), csv[1].split(','), strict=True))
    assert record['draft_link 触发'] == '1'
    assert record['multi_hit 触发'] == '9' and record['mega_hit 触发'] == record['Mega多人'] == '1'
    if os.getenv('M56_PREVIEW'):
        admin.set_viewport_size({'width': 1200, 'height': 900})
        admin.screenshot(path=os.environ['M56_PREVIEW'])
    page.click('#profileBtn')
    page.click('#guestEntry')
    page.click('#guestBack')
    assert page.evaluate("guestEntry.getAttribute('aria-checked')==='true'")
    page.click('#guestEntry')
    context.set_offline(True)
    page.click('#guestNo')
    assert page.evaluate("!guestPanel.open && guestEntry.getAttribute('aria-checked')==='false'")
    assert '联网' in page.inner_text('#guestSetting')
    context.set_offline(False)
    wait_state(page, "!Object.keys(localStorage).some(k=>k.endsWith(':delete'))")
    admin.click('#refresh')
    wait_state(admin, "document.querySelector('#summary strong').textContent==='0'")
    page.reload()
    assert not page.evaluate('guestPanel.open')
    page.click('#profileBtn')
    with page.expect_navigation():
        page.click('#avatars button[value=panda]')
    assert page.evaluate("guestPanel.open && SnackProfile.id==='panda'")
    other = context.new_page()
    other.goto(origin)
    assert other.evaluate('guestPanel.open')
    page.click('#guestYes')
    wait_state(other, "!guestPanel.open && guestEntry.getAttribute('aria-checked')==='true'")
    wait_state(page, "!Object.keys(localStorage).some(k=>k.includes(':out:'))")
    assert db.execute("SELECT count(*) FROM guests").fetchone()[0] == 1
    page.click('#profileBtn')
    page.click('#guestEntry')
    page.click('#guestNo')
    wait_state(other, "guestEntry.getAttribute('aria-checked')==='false'")
    wait_state(page, "!Object.keys(localStorage).some(k=>k.endsWith(':delete'))")
    other.close()
    with page.expect_navigation():
        page.click('#avatars button[value=fox]')
    assert page.evaluate("SnackProfile.id==='fox' && !guestPanel.open && guestEntry.getAttribute('aria-checked')==='false'")
    admin.click('#exit')
    assert not admin.locator('#summary strong').count()
    assert not errors, errors
    for table in ('guests', 'guest_days', 'guest_runs', 'guest_progress', 'guest_features'):
        assert not db.execute('SELECT count(*) FROM '+table).fetchone()[0]
    browser.close()
    print(engine.name, 'consent, timers, offline retry, reports, export and erasure passed')


with TemporaryDirectory() as tmp, sync_playwright() as pw:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = str(sock.getsockname()[1])
    url = 'http://127.0.0.1:'+port
    secret = secrets.token_urlsafe(32)
    config = dict(os.environ, BETA_DB=str(Path(tmp)/'test.sqlite'), BETA_ORIGIN=url,
                  BETA_ENV='test', PORT=port, BETA_ENABLE='guest',
                  BETA_ADMIN_HASH=sha256(secret.encode()).hexdigest())
    server = subprocess.Popen(['node', 'beta/server.cjs'], env=config, stdout=subprocess.PIPE, text=True)
    try:
        assert server.stdout.readline().strip() == 'SnackDash beta ready'
        with sqlite3.connect(config['BETA_DB']) as db:
            for engine in (pw.chromium, pw.webkit):
                test_flow(engine, url, secret, db)
    finally:
        server.terminate()
        server.wait(timeout=10)
