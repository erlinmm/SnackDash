#!/usr/bin/env python3
"""Exercise the offline review, original background hashes, motion and controls."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML = Path(sys.argv[1]).resolve()
OUT = HTML.parent / "demov2-evidence"
OUT.mkdir(exist_ok=True)

def run(browser):
    context = browser.new_context(viewport={"width": 915, "height": 412}, device_scale_factor=1,
                                  is_mobile=True, has_touch=True, offline=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(HTML.as_uri(), wait_until="load")
    page.wait_for_function("window.blueZQA?.state().ready && window.blueZQA.state().artVerified", timeout=30000)
    page.wait_for_function("document.getElementById('supplyStatus').textContent.includes('水瓶图集已加载')", timeout=10000)
    page.select_option("#scenario", "combined")
    for mode in ("day", "fever", "inferno"):
        page.select_option("#lighting", mode)
        page.wait_for_function("window.blueZQA.state().artVerified", timeout=15000)
        results = page.evaluate("""()=>{
          const q=blueZQA,t=q.timeline(),rows=[];
          for(const s of t.segments.filter(x=>x.type==='left'||x.type==='right')){
            const time=s.start+(s.end-s.start)*.55,a=q.sample(time),g=q.shadowGeometry(time);
            if(a.f.id[0]!==s.type[0].toUpperCase()||g.dx<=0||Math.abs(g.foot[0]-a.pos.cx)>1e-7)throw Error('Bad lane/shadow');
            rows.push({type:s.type,time,frame:a.f.id,dx:g.dx});
          }
          q.seek(rows[0].time);return rows;
        }""")
        assert {r["type"] for r in results} == {"left", "right"}
        assert len(results) >= 4
        page.locator("#scene").screenshot(path=str(OUT / f"blue-illustrated-{mode}-lane.png"))
        for case in ("237,4,237", "237,3,79"):
            page.select_option("#case", case)
            row = page.evaluate("""()=>{const q=blueZQA;q.seek(q.hitMs);
              const a=q.sample(q.hitMs),g=q.shadowGeometry(q.hitMs),b=q.bottleAt(q.hitMs);
              return {id:a.f.id,dx:g.dx,n:q.printedNumber(q.hitMs),held:b.held}
            }""")
            assert row["dx"] > 0
            assert row["id"] == ("M03" if case == "237,4,237" else "C04")
            assert row["n"] == (237 if case == "237,4,237" else 79)
            assert row["held"] == (case == "237,3,79")
        page.locator("#scene").screenshot(path=str(OUT / f"blue-illustrated-{mode}-catch.png"))
    page.select_option("#scenario", "lanes")
    page.evaluate("blueZQA.seek(blueZQA.timeline().segments.find(s=>s.type==='right').start+350)")
    before = page.evaluate("blueZQA.shadowGeometry(blueZQA.state().t).dx")
    assert before > 0
    page.locator("#lightX").fill("0.5")
    page.locator("#lightX").dispatch_event("change")
    assert page.evaluate("blueZQA.shadowGeometry(blueZQA.state().t).dx") < 0
    page.locator("#resetLight").click()
    assert page.evaluate("blueZQA.shadowGeometry(blueZQA.state().t).dx") > 0
    cast = page.locator("#scene").screenshot()
    page.select_option("#shadowStyle", "off")
    assert cast != page.locator("#scene").screenshot(), "Shadow off must change canvas"
    page.select_option("#shadowStyle", "cast")
    assert not errors, errors
    print("PASS: offline original Tokyo backgrounds, lane transitions, catch/miss, live lighting and shadow controls")
    context.close()

with sync_playwright() as p:
    browser = p.chromium.launch()
    run(browser)
    browser.close()
