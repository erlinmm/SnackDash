"""Real RAF + pointer input + browser-composited frame capture, no manual clocks."""
from pathlib import Path
import base64, io, json, math, os, sys, time
from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright
from startup_test_helpers import wait_for_startup

path=Path(sys.argv[1]).resolve()
out=path.parent/"impact-evidence";out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,**({"executable_path":os.environ["CHROMIUM"]} if os.environ.get("CHROMIUM") else {}),args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":844,"height":390},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="no-preference")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(path.as_uri(),wait_until="load",timeout=90000)
    wait_for_startup(page)
    assert page.locator("#impactIntensity").input_value()=="heavy"
    page.locator("#impactMotion").select_option("on")
    page.locator("#impactFlash").check()
    page.locator("#runnerPilotBtn").click()
    # The pilot race is nonpersistent. It uses the ordinary supplier, target
    # picking, game update, rendering and scoring path. Do not stub RAF.
    page.wait_for_function("SnackDashDebug.getGame()?.phase==='playing'",timeout=15000)
    page.evaluate("""()=>{
      const Q=SnackDashLandscapeQA;
      window.v4Sample=()=>{
        const g=SnackDashDebug.getGame(),f=Q.lastFrame(),c=document.getElementById('scene').getBoundingClientRect(),b=document.getElementById('sceneShell').getBoundingClientRect(),o=document.getElementById('impactScreenFlash');
        return {combo:g.combo,clock:g.impactClock,serial:f?.serial,x:c.left-b.left,y:c.top-b.top,flash:+getComputedStyle(o).opacity,compositor:f?.camera?.compositor,viewport:{width:innerWidth,height:innerHeight},overlay:{width:o.getBoundingClientRect().width,height:o.getBoundingClientRect().height}};
      };
      window.v4Tap=async(seedRepeat=false)=>{
        const g=SnackDashDebug.getGame(),before=g.combo,until=performance.now()+20000;
        let hit;
        while(performance.now()<until){
          if(g.phase!=='playing')throw Error('race ended before tap');
          if(!g.throwing&&!g.supplierQueued&&!Q.geometry().staffBusy&&g.hitstopRemaining===0&&Math.hypot(v4Sample().x,v4Sample().y)<.1){
            const pts=Q.targetPoints(),matching=pts.map(p=>({p,r:g.runners.find(r=>r.id===p.id)})).filter(x=>x.r&&GameMath.matches(g.supplies.held.number,x.r.number));
            if(matching.length){
              // Guarantee a repeated same-runner hit in the nonpersistent
              // race, even if preceding fast runners have already left.
              hit=matching.sort((a,b)=>seedRepeat?b.r.successes-a.r.successes:a.r.successes-b.r.successes)[0];
              if(seedRepeat)hit.r.successes=Math.max(3,hit.r.successes);
              const b=document.getElementById('sceneShell').getBoundingClientRect();
              document.getElementById('sceneShell').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerType:'touch',clientX:b.left+hit.p.point[0]*b.width/1280,clientY:b.top+hit.p.point[1]*b.height/720}));
              if(!g.throwing&&!g.supplierQueued)throw Error('visible matched target did not accept tap');
              break;
            }
          }
          await new Promise(requestAnimationFrame);
        }
        if(!hit)throw Error('no tappable matching runner');
        const samples=[];let first=null;
        while(performance.now()<until){
          const s=v4Sample();samples.push(s);
          if(g.combo===before+1){if(first===null)first=performance.now();if(performance.now()-first>560)break;}
          else if(g.combo!==before)throw Error('wrong input transaction');
          await new Promise(requestAnimationFrame);
        }
        if(g.combo!==before+1)throw Error('tap did not score '+before);
        return {samples,runner:hit.r.id,successes:hit.r.successes};
      };
    }""")
    # Earn Inferno with ten actual scored taps under the normal frame loop.
    records=[]
    for i in range(10):
        r=page.evaluate("v4Tap()")
        records.append({"combo":i+1,"peak":max(math.hypot(s["x"],s["y"]) for s in r["samples"]),"flash":max(s["flash"] for s in r["samples"])})
    assert records[4]["peak"]>=6,records
    assert records[9]["peak"]>=10,records
    # Capture final presented browser frames, not canvas.toDataURL() (which
    # excludes CSS transforms/overlays). Stable dark letterbox area verifies
    # the flash changes the *entire viewport*, including outside the canvas.
    cdp=page.context.new_cdp_session(page)
    frames=[]
    def capture():
        # Request the current full presented surface directly. This avoids
        # asynchronous screencast ACK callbacks and stale queued frames.
        return cdp.send("Page.captureScreenshot",{"format":"png","fromSurface":True,"captureBeyondViewport":False})["data"]
    frames.append(capture())
    page.evaluate("""()=>{window.v4Result=null;window.v4Error=null;
      v4Tap(true).then(r=>window.v4Result=r).catch(e=>window.v4Error=String(e));}""")
    deadline=time.monotonic()+25
    final=None
    while time.monotonic()<deadline:
        frames.append(capture())
        status=page.evaluate("()=>({done:!!window.v4Result,error:window.v4Error})")
        if status["error"]:raise AssertionError(status["error"])
        if status["done"]:
            final=page.evaluate("window.v4Result")
            break
    assert final is not None,"real-time repeat hit timed out"
    frames.append(capture())
    cdp.detach()
    samples=final["samples"]
    active=[s for s in samples if s["combo"]==11]
    assert active and len({s["serial"] for s in active})>=3,active
    assert all(s["compositor"]=="dom" for s in active)
    assert max(math.hypot(s["x"],s["y"]) for s in active)>=15,active
    assert max(s["x"] for s in active)-min(s["x"] for s in active)>=12 or max(s["y"] for s in active)-min(s["y"] for s in active)>=12,active
    assert max(s["flash"] for s in active)>=.35,active
    assert all(s["overlay"]==s["viewport"] for s in active),active
    assert len(frames)>=3,len(frames)
    brightness=[]
    for data in frames:
        with Image.open(io.BytesIO(base64.b64decode(data))) as im:
            # 3% of width is outside the centered 16:9 game scene.
            region=im.convert("L").crop((int(im.width*.01),int(im.height*.3),int(im.width*.04),int(im.height*.7)))
            brightness.append(ImageStat.Stat(region).mean[0])
    low=min(range(len(brightness)),key=brightness.__getitem__)
    high=max(range(len(brightness)),key=brightness.__getitem__)
    (out/"realtime-before.png").write_bytes(base64.b64decode(frames[low]))
    (out/"realtime-fullscreen-flash.png").write_bytes(base64.b64decode(frames[high]))
    assert brightness[high]-brightness[low]>=30,{"luma":brightness,"peakOpacity":max(s["flash"] for s in active),"frames":len(frames)}
    report={"earnedCombos":records,"repeatRunner":final["runner"],"repeatSuccesses":final["successes"],"framesCaptured":len(frames),"letterboxLumaBefore":brightness[low],"letterboxLumaFlash":brightness[high],"realFrames":active}
    (out/"realtime-compositor.json").write_text(json.dumps(report,indent=2))
    print("Real-time compositor",json.dumps({k:v for k,v in report.items() if k!="realFrames"}),flush=True)
    assert not errors,errors
    browser.close()
