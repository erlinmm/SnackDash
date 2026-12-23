"""Exercise the actual HTML, competition client, HTTP service and Node replay."""
import json
import os
from pathlib import Path
import subprocess

from wait_state import wait_state
from playwright.sync_api import sync_playwright
from race_replay import URL, SETUP, RECORD

ROOT = Path(__file__).resolve().parents[1]
# The adapter owns the mock ticket. Only this test advances the server clock.
BRIDGE = """
const {mockScores}=require('./tools/mock_scores.cjs');
(async()=>{
  let time=0;
  const service=mockScores({now:()=>time,seed:()=>42});
  await service.listen();
  const request=service.client(service.issue('adult',{weekly:true}));
  for await(const line of require('node:readline').createInterface({input:process.stdin})){
    const body=JSON.parse(line);
    if(body.op==='submit')time+=70000;
    if(body.op==='pause'){service.board.pause(body.value);console.log('{}');continue;}
    const reply=body.op==='stats'?service.stats:await request(body);
    console.log(JSON.stringify(reply));
  }
  service.close();
})().catch(e=>{console.error(e);process.exit(1);});
"""
CONNECT = """(weekly=false)=>{
  const gate={publicBoard:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  window.loseReceipt=true;
  window.offline=false;
  // Ensure the local seed would be different from the server's seed.
  Date.now=()=>10001;
  return SnackCompetition.connect({weekly,policy,profile:SnackProfile,confirmed:true,
    request:async body=>{
      if(offline)throw Error('offline');
      const receipt=await testRequest(body);
      if(body.op==='submit'&&loseReceipt){loseReceipt=false;throw Error('lost response');}
      return receipt;
    }});
}"""


def weekly_flow(page, request):
    def click(name):
        page.evaluate("name=>document.getElementById('weekly'+name).click()", name)

    def wait(expression):
        wait_state(page, expression, polling=50, timeout=10000)

    page.evaluate("document.querySelector('#levelsBtn').click()")
    assert page.evaluate('weeklyBtn.hidden')
    assert page.evaluate(CONNECT, True)
    assert page.evaluate('!weeklyBtn.hidden')
    click('Btn')
    wait("weekly.open && !weeklyPlay.disabled")
    assert page.evaluate("weeklyList.textContent.includes('No verified') && weekly.scrollWidth<=weekly.clientWidth")
    click('Play')
    wait("!weekly.open && SnackCompetition.status()==='playing'")
    page.evaluate("""()=>{
      const g=SnackDashDebug.getGame();
      check(g.rules.challengeId && g.rules.seed===42,'weekly start');
      g.advance(61.5);
      check(g.finished && SnackProfile.counters().races===7,'weekly result');
    }""")
    wait("SnackCompetition.status()==='pending'")
    page.evaluate("document.querySelector('#levelsBtn').click()")
    click('Btn')
    wait("!weeklyRetry.hidden && weeklyPlay.disabled")
    click('Retry')
    wait("SnackCompetition.status()==='verified' && !weeklyAppeal.hidden && !weeklyPlay.disabled")
    assert page.evaluate("weeklyList.querySelector('.mine b').textContent==='#1'")
    assert request(dict(op='stats')) == dict(issued=6, replayed=6, duplicates=2, verified=6, quarantined=0)
    click('Appeal')
    wait("weeklyInfo.textContent.includes('Review requested')")
    page.evaluate("weeklyScope.value='1';weeklyScope.dispatchEvent(new Event('change'))")
    wait("!!weeklyList.querySelector('.mine')")
    page.evaluate("weeklyPeriod.value='1';weeklyPeriod.dispatchEvent(new Event('change'))")
    wait("weeklyPlay.hidden && weeklyList.textContent.includes('No verified')")
    click('Close')
    page.evaluate("languageSelect.value='zh-Hans';languageSelect.dispatchEvent(new Event('change'))")
    click('Btn')
    wait("weeklyTitle.textContent.includes('全球周榜') && !!weeklyList.querySelector('.mine')")
    request(dict(op='pause', value=True))
    click('Refresh')
    wait("weeklyPlay.disabled && weeklyInfo.textContent.includes('暂停')")
    click('Appeal')
    wait("weeklyPlay.disabled && weeklyInfo.textContent.includes('已申请复核')")
    page.evaluate("window.offline=true")
    click('Refresh')
    wait("weeklyInfo.textContent.includes('本地游玩') && !weeklyList.children.length")
    page.evaluate("SnackCompetition.disconnect()")
    assert page.evaluate("weeklyBtn.hidden && !weekly.open && !weeklyList.textContent && !weeklyInfo.textContent")
    assert page.evaluate(CONNECT, True)
    page.evaluate("""()=>{
      window.testRequest=()=>new Promise(resolve=>{window.release=resolve});
      weeklyBtn.click();
      SnackCompetition.disconnect();
      release({status:'paused'});
    }""")
    assert page.evaluate("weeklyBtn.hidden && !weekly.open && !weeklyInfo.textContent")


def run(engine):
    with subprocess.Popen(['node', '-e', BRIDGE], cwd=ROOT, text=True, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as proc:
        def request(body):
            proc.stdin.write(json.dumps(body)+'\n')
            proc.stdin.flush()
            return json.loads(proc.stdout.readline())

        browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
        # Fullscreen persists between races. Choose the small viewport before the first Play.
        page = browser.new_page(viewport=dict(width=320, height=568), has_touch=True)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.expose_function('testRequest', request)
        page.add_init_script(SETUP)
        page.goto(URL, timeout=90000)
        assert page.evaluate("SnackCompetition.status()==='local'")
        assert page.evaluate('async()=> (await Promise.all([0,1,2,3,4].map(i=>TourModes.art.preload(i)))).every(Boolean)')
        assert page.evaluate(CONNECT)
        for level in [1, 17, 23, 35, 49]:
            # Prepare on the menu, just before the next official race.
            page.evaluate("()=>{if(SnackDashDebug.getGame())document.querySelector('#levelsBtn').click()}")
            assert page.evaluate('n=>SnackCompetition.prepare(n)', level)
            tape = page.evaluate(RECORD, level)
            assert tape['seed'] == 42
            wait_state(page, "SnackCompetition.status()!=='submitting'", polling=50, timeout=10000)
            if level == 1:
                assert page.evaluate("SnackCompetition.status()==='pending' && !SnackCompetition.receipt()")
                assert page.evaluate("SnackCompetition.retry()")
            receipt = page.evaluate("SnackCompetition.receipt()")
            assert receipt and receipt['level'] == level and receipt['score'] == tape['result']['score'], receipt
            assert page.evaluate("SnackProfile.cloud.pending().length+SnackProfile.retention.pending().length") == 0
        stats = request(dict(op='stats'))
        assert stats == dict(issued=5, replayed=5, duplicates=1, verified=5, quarantined=0), stats
        page.evaluate("()=>{document.querySelector('#levelsBtn').click();window.offline=true;}")
        assert not page.evaluate('SnackCompetition.prepare(1)')
        page.evaluate("""()=>{
          document.querySelectorAll('.city-stop')[0].click();
          document.querySelector('#startBtn').click();
          const g=SnackDashDebug.getGame();
          check(!g.rules.challengeId && g.rules.seed!==42,'fallback');
          g.advance(61.5);
          check(g.finished && SnackProfile.counters().races===6,'one local result per game');
        }""")
        assert request(dict(op='stats')) == stats
        weekly_flow(page, request)
        assert not errors, errors
        browser.close()
        proc.stdin.close()
        assert proc.wait(timeout=10) == 0
        print(engine.name, 'verified 5 private races, offline fallback, weekly race, retries, appeal and pause', flush=True)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        for browser_type in [playwright.chromium, playwright.webkit]:
            run(browser_type)
