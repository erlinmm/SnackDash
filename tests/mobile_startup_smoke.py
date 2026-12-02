"""Real file:// startup on mobile Chromium, including a failed image decode."""
from pathlib import Path
import json,sys,time
from playwright.sync_api import sync_playwright
from startup_test_helpers import wait_for_startup

game,lab=(Path(p).resolve() for p in sys.argv[1:3])
out=game.parent/"impact-evidence";out.mkdir(exist_ok=True)
# Hold the first decode wave until the test releases it. Unlike a short
# artificial delay, this gives a deterministic pre-ready observation window.
DELAY="""(() => {
  const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  const pending=[];let released=false;
  Object.defineProperty(HTMLImageElement.prototype,'src',{
    configurable:true,get:d.get,set:function(v){
      if(!released&&typeof v==='string'&&v.startsWith('data:'))pending.push([this,v]);
      else d.set.call(this,v);
    }});
  window.releaseStartupImages=()=>{released=true;for(const [img,url] of pending.splice(0))d.set.call(img,url)};
})()"""
FAIL="""(() => {
  const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');let first=true;
  Object.defineProperty(HTMLImageElement.prototype,'src',{
    configurable:true,get:d.get,set:function(v){
      if(first&&typeof v==='string'&&v.startsWith('data:')){first=false;d.set.call(this,'data:image/webp;base64,AA==');}
      else d.set.call(this,v);
    }});
})()"""
with sync_playwright() as p:
    b=p.chromium.launch(headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
    evidence={}
    for name,path in (("game",game),("lab",lab)):
        page=b.new_page(viewport={"width":393,"height":851},device_scale_factor=2.75,is_mobile=True,has_touch=True)
        errors=[];external=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("request",lambda r:external.append(r.url) if r.url.startswith(("http://","https://")) else None)
        page.add_init_script(DELAY)
        page.goto(path.as_uri(),wait_until="commit",timeout=90000)
        page.wait_for_function("() => ['decoding','error'].includes(window.SnackDashStartup?.stats().phase)",polling=100,timeout=30000)
        during=page.evaluate("SnackDashStartup.stats()")
        assert during["phase"]=="decoding" and during["menuAt"] is not None and during["loaded"]<during["total"],during
        if name=="game":
            assert page.locator("#levelGrid button").count()==10
            assert page.locator("#languageSelect option").count()>=2
            assert page.locator("#startBtn").is_disabled()
            page.locator("#levelGrid button").nth(3).click()
            assert page.locator("#levelGrid button").nth(3).get_attribute("aria-pressed")=="true"
        else:
            assert page.locator("#hit").is_disabled()
        page.evaluate("window.releaseStartupImages()")
        stats=wait_for_startup(page)
        assert stats["loaded"]==stats["total"] and stats["peakInFlight"]<=2 and stats["menuAt"]<stats["readyAt"],stats
        assert not errors and not external,(errors,external)
        assert page.locator("#startBtn" if name=="game" else "#hit").is_enabled()
        if name=="lab":
            assert page.evaluate("window.SnackDashVfxQA.ready")
            page.evaluate("SnackDashVfxQA.fire();SnackDashVfxQA.seek(90)")
            assert page.evaluate("SnackDashVfxQA.stats().particles")>0
        evidence[name]=stats
        page.screenshot(path=str(out/f"mobile-{name}-ready.png"))
        page.close()
    page=b.new_page(viewport={"width":393,"height":851},is_mobile=True,has_touch=True)
    page.add_init_script(FAIL)
    page.goto(game.as_uri(),wait_until="commit",timeout=90000)
    wait_for_startup(page,expect_error=True)
    assert page.locator("#levelGrid button").count()==10
    assert page.locator("#startBtn").is_disabled() and page.locator("#startupRetry").is_visible()
    assert "Unable to start" in page.locator("#startupStatus").inner_text()
    evidence["decode_failure"]=page.evaluate("SnackDashStartup.stats()")
    page.screenshot(path=str(out/"mobile-startup-error.png"))
    b.close()
    (out/"mobile-startup.json").write_text(json.dumps(evidence,indent=2))
    print("Mobile startup:",json.dumps(evidence),flush=True)
