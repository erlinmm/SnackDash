#!/usr/bin/env python3
"""Exercise the offline R12 QA, all action choices and exact source backgrounds."""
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
    assert page.locator("#scenario").input_value() == "divide"
    assert page.locator("#case").is_disabled()
    for mode in ("day", "fever", "inferno"):
        page.select_option("#lighting", mode)
        page.wait_for_function("window.blueZQA.state().artVerified", timeout=15000)
        for scenario, expected in (("divide", ["catch"]), ("multiply", ["catch"]), ("miss", ["miss"]), ("fever", ["catch"]), ("inferno", ["catch"]), ("all", ["catch", "catch", "miss", "catch", "catch"])):
            page.select_option("#scenario", scenario)
            rows = page.evaluate("""()=>{
              const q=blueZQA,events=q.interactions();
              return events.map(e=>{
                const a=q.sample(e.hit),g=q.shadowGeometry(e.hit),b=q.bottleAt(e.hit),c=q.contact(e.hit);
                if(g.dx<=0||g.dy<=0)throw Error('Lighting changed');
                return {type:e.type,variant:e.variant,hit:e.hit,start:e.start,end:e.end,frame:a.f.id,n:q.printedNumber(e.hit),held:b.held,nums:e.nums,
                  foreheadRight:a.f.foreheadRight,rightHand:a.f.rightHand,faceCenter:a.f.faceCenter,fromLeft:c.center[0]<c.point[0]};
              });
            }""")
            assert [r["type"] for r in rows] == expected
            for i,row in enumerate(rows):
                assert row["n"] == row["nums"][2]
                assert row["held"] == (row["type"]=="catch")
                assert row["frame"] == ("C04" if row["held"] else "M03")
                if not row["held"]:
                    assert row["fromLeft"] and row["foreheadRight"][0] < row["faceCenter"][0]
                page.evaluate("ms=>blueZQA.seek(ms)", row["hit"])
                page.locator("#scene").screenshot(path=str(OUT / f"blue-r12-{mode}-{scenario}-{i}-contact.png"))
                if row.get("variant") in ("fever", "inferno"):
                    frame = page.evaluate("ms=>{const q=blueZQA;q.seek(ms);const a=q.sample(ms),b=q.bottleAt(ms);return {id:a.f.id,attached:b.held&&Math.hypot(b.x-a.hand[0],b.y-a.hand[1])<1e-7,hand:a.f.hand}}", row["start"]+630)
                    assert frame["id"][0] == ("V" if row["variant"] == "fever" else "I") and frame["attached"]
                    if row["variant"] == "inferno":
                        assert frame["hand"][1] < 100
                    page.locator("#scene").screenshot(path=str(OUT / f"blue-r12-{mode}-{scenario}-{i}-celebrate.png"))
                if not row["held"]:
                    page.evaluate("ms=>blueZQA.seek(ms)", row["hit"]+75)
                    guard=page.evaluate("()=>{const f=blueZQA.sample(blueZQA.state().t).f;return [f.id,f.rightHand[0],f.faceCenter[0]]}")
                    assert guard[0]=="M04" and guard[1]<guard[2]
                    page.locator("#scene").screenshot(path=str(OUT / f"blue-r12-{mode}-{scenario}-{i}-guard.png"))
            if scenario=="all":
                assert page.evaluate("blueZQA.printedNumber(0)")==48
                assert page.evaluate("blueZQA.printedNumber(blueZQA.timeline().total)")==32
                assert page.locator('#strip button[data-frame="C04"]').count()==4
                page.evaluate("blueZQA.seek(0)")
                for row in rows:
                    page.locator("#contact").click()
                    assert abs(page.evaluate("blueZQA.state().t")-row["hit"])<.01
        page.select_option("#scenario", "boost")
        result=page.evaluate("""()=>{const q=blueZQA,s=q.timeline().segments.filter(x=>x.stepMs),fast=s.filter(x=>x.role==='boost');q.seek(fast[3].start+.01);return {count:s.length,fast:fast.length,period:8*fast[3].stepMs,frame:q.sample(q.state().t).f.id,rate:q.travel(q.state().t).baseRate}}""")
        assert result["count"]==32 and result["fast"]==16 and abs(result["period"]-540)<1e-7 and result["rate"]>1
        page.locator("#scene").screenshot(path=str(OUT / f"blue-r12-{mode}-fast.png"))
        for scenario, direction in (("left","left"), ("right","right")):
            page.select_option("#scenario", scenario)
            page.evaluate("""dir=>{const q=blueZQA,s=q.timeline().segments.find(s=>s.type===dir);
                q.seek(s.start+(s.end-s.start)*.55);if(q.sample(q.state().t).f.id[0]!==dir[0].toUpperCase())throw Error('Bad lane frame');
                if(q.shadowGeometry(q.state().t).dx<=0)throw Error('Bad shadow direction');}""", direction)
            page.locator("#scene").screenshot(path=str(OUT / f"blue-r12-{mode}-{direction}.png"))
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
    assert not errors, errors
    print("PASS: R12 all actions, all three original Tokyo backgrounds, both success operations, right-side miss and guard, unchanged shadow direction")
    context.close()

with sync_playwright() as p:
    browser = p.chromium.launch()
    run(browser)
    browser.close()
