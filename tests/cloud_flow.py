"""One consenting test player, two isolated browsers and three local HTTP services."""
from datetime import date
import json
import os
from pathlib import Path
import subprocess
import sys

from playwright.sync_api import sync_playwright
from race_replay import SETUP, URL

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from retention_report import report

# The browser has no ticket, real account, production endpoint or live events.
INIT = SETUP + """
window.day=0;
Date.now=()=>Date.UTC(2026,0,5)+day*86400000;
window.offline=false;
window.drop=false;
window.lost=new Set();
window.transport=channel=>async body=>{
  if(offline)throw Error('offline');
  const result=await sendLocal(channel,JSON.stringify(body));
  if(drop && (channel==='events'||body.op==='write'||body.op==='submit')){
    lost.add(channel);
    throw Error('response lost after commit');
  }
  return result;
};
"""
CONNECT = """async()=>{
  const gate={publicBoard:true,telemetry:true,cloudSave:true};
  const policy=()=>({audience:'adult',region:gate,platform:gate,audiencePolicy:gate,consent:gate});
  const grant={confirmed:true,policy,profile:SnackProfile};
  check(await SnackCloudSave.connect({...grant,account:'save-A',generation:1,
    request:transport('save')}),'save connect');
  check(SnackCompetition.connect({...grant,weekly:true,request:transport('race')}),'race connect');
  check(SnackResearch.connect({...grant,environment:'test',binding:'device-binding',queueDays:7,
    version:'m55',region:'local',channel:'integration',
    write:SnackRetention.playFabWriter(transport('events'))}),'research connect');
  await SnackResearch.flush();
}"""
PLAY = """([ranked,hits])=>{
  if(!ranked)document.querySelector('#startBtn').click();
  const game=SnackDashDebug.getGame();
  check(!!game.rules.challengeId===ranked,'unexpected challenge binding');
  game.advance(1.5);
  for(let i=0;i<hits;i++){
    const target=game.runners.find(r=>game.onScreen(r)&&GameMath.matches(game.supplies.held.number,r.number));
    check(target&&game.selectRunner(target),'throw');
    game.advance(1.2);
  }
  game.advance(62);
  check(game.finished&&game.correct===hits,'local settlement');
  return game.score;
}"""
FLUSH = """async()=>{
  await Promise.all([SnackCloudSave.flush(),SnackResearch.flush()]);
}"""
DRAINED = """!SnackProfile.cloud.pending().length && !SnackProfile.retention.pending().length &&
  SnackCloudSave.status()==='synced'"""


def run(playwright, bridge):
    def send(device, channel, body):
        bridge.stdin.write(json.dumps(dict(id=device, channel=channel, body=body))+'\n')
        bridge.stdin.flush()
        return json.loads(bridge.stdout.readline())

    def inspect():
        return send(None, 'inspect', {})

    errors = []
    browsers = []

    def device(engine, size):
        browser = engine.launch(executable_path=os.getenv('PLAYWRIGHT_'+engine.name.upper()+'_EXECUTABLE') or None)
        browsers.append(browser)
        page = browser.new_page(viewport=dict(zip(['width', 'height'], size)), has_touch=True)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.expose_function('sendLocal', lambda channel, body: send(engine.name, channel, json.loads(body)))
        page.add_init_script(INIT)
        page.goto(URL, timeout=90000)
        page.evaluate("TourModes.art.preload(0)")
        return page

    phone = device(playwright.chromium, (390, 844))
    assert not inspect()['history'] and not inspect()['progress']
    phone.evaluate(CONNECT)
    phone.evaluate("weeklyBtn.click()")
    phone.wait_for_function("!weeklyPlay.disabled", polling=50)
    phone.evaluate("()=>{window.drop=true;weeklyPlay.click()}")
    phone.wait_for_function("SnackCompetition.status()==='playing'", polling=50)
    ranked = phone.evaluate(PLAY, [True, 1])
    phone.evaluate(FLUSH)
    phone.wait_for_function("lost.size===3 && SnackCompetition.status()==='pending'", polling=50)
    assert phone.evaluate("SnackProfile.cloud.pending().length===1 && SnackProfile.retention.pending().length>0")
    before = inspect()
    assert before['scores']['verified'] == before['ids'] == 1
    phone.evaluate("window.drop=false")
    assert phone.evaluate("SnackCompetition.retry()")
    phone.evaluate(FLUSH)
    phone.wait_for_function(DRAINED, polling=50)
    after = inspect()
    assert after['scores']['duplicates'] == after['scores']['verified'] == after['ids'] == 1
    assert before['history'] == after['history'] and after['events']['duplicates'] >= 3

    # A better offline run survives reload and restores on another device but never enters the board.
    phone.evaluate("()=>{levelsBtn.click();window.day=1;window.offline=true}")
    personal = phone.evaluate(PLAY, [False, 4])
    assert personal > ranked
    phone.evaluate(FLUSH)
    assert phone.evaluate("SnackCloudSave.status()==='pending' && SnackProfile.retention.pending().length>0")
    phone.reload(timeout=90000)
    phone.evaluate("window.day=1")
    assert phone.evaluate("SnackProfile.cloud.pending().length===1")
    phone.evaluate(CONNECT)
    phone.wait_for_function(DRAINED, polling=50)
    tablet = device(playwright.webkit, (768, 1024))
    tablet.evaluate("window.day=7")
    tablet.evaluate(CONNECT)
    assert tablet.evaluate("SnackProfile.load().best[1]") == personal
    board = tablet.evaluate("SnackCompetition.weekly.board()")
    assert board['me']['score'] == ranked and board['total'] == 1
    assert board['me']['alias'] not in json.dumps(inspect())

    # The research clock advances independently. A fresh visit without a throw is not a return.
    for day, hits in [(7, 1), (30, 0)]:
        tablet.evaluate("d=>{if(SnackDashDebug.getGame())levelsBtn.click();window.day=d}", day)
        tablet.evaluate(PLAY, [False, hits])
        tablet.evaluate(FLUSH)
        tablet.wait_for_function(DRAINED, polling=50)
    final = inspect()
    assert final['ids'] == 4 and final['scores']['issued'] == final['scores']['verified'] == 1
    assert final['progress']['best']['1'] == personal
    history = final['history']
    assert {r['player'] for r in history} == {'sample-C'}
    assert not any(s in json.dumps(history) for s in ['save-A', 'score-B', 'device-binding'])
    assert sum(r['payload']['kind'] == 'finish' for r in history) == 4
    assert not report(history, date(2026, 2, 4))
    # An in-memory copy exercises live-only cohort logic. Never send or save this copy.
    cohort, = report([dict(r, payload=dict(r['payload'], environment='live')) for r in history], date(2026, 2, 4))
    assert cohort['players'] == 1 and [cohort[key]['returned'] for key in ('D1', 'D7', 'D30')] == [1, 1, 0]

    tablet.evaluate("SnackResearch.revoke()")
    assert tablet.evaluate("SnackCloudSave.removeCloud(true)")
    assert not phone.evaluate("SnackCloudSave.flush()")
    assert phone.evaluate("SnackCloudSave.status()==='deleted'") and phone.evaluate("SnackProfile.load().best[1]") == personal
    assert phone.evaluate("SnackCompetition.weekly.board()") == board
    assert inspect()['history'] == history
    assert not errors, errors
    for browser in browsers:
        browser.close()
    print('Cross-device saves, three lost receipts, offline reload, verified-only board, cohorts and deletion passed')


if __name__ == '__main__':
    with subprocess.Popen(['node', 'tests/cloud_bridge.cjs'], cwd=ROOT, text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
        try:
            with sync_playwright() as pw:
                run(pw, process)
        finally:
            process.stdin.close()
        assert process.wait(timeout=10) == 0
