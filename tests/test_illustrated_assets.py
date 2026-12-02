"""Compiler contract: only accepted full cels; color variants preserve alpha."""
import base64
import sys
from pathlib import Path
import unittest
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from scene_assets import load_pack, validate
from illustrated_athletes import REQUIRED, recolor_kit

class IllustratedAssetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pack=load_pack("tokyo-integration")
    def test_registry_and_no_fallback(self):
        p=self.pack
        self.assertEqual(p["illustratedEngine"],"full-cel-v1")
        self.assertNotIn("runnerAnimationModule",p)
        self.assertEqual([a["id"] for a in p["actors"]["runners"]],["blue","blue-adapted"])
        needed=validate(p)
        self.assertTrue(all("/illustrated/" in k for k in needed if k.startswith("demo/runner/")))
        for actor in p["actors"]["runners"]:
            self.assertEqual(set(actor["illustrated"]["actions"]),REQUIRED)
            frames={f["image"] for cid in actor["illustrated"]["actions"].values() for f in p["clips"][cid]["frames"]}
            self.assertEqual(len(frames),48)
            self.assertTrue(all("/illustrated/cel/" in k for k in frames))
    def test_r20_action_and_scene_parameters(self):
        p=self.pack
        self.assertEqual(p["scene"]["perspective"]["speed"],{"yRange":[205,700],"far":.35,"middle":1.15,"near":2.8,"farSlope":.95})
        self.assertTrue(p["scene"]["perspective"]["laneSpeed"]["adjacentOnly"])
        self.assertEqual(p["scene"]["traffic"]["entrySchedule"]["intervalMs"],800)
        self.assertEqual(p["scene"]["traffic"]["lanePolicy"]["runCycles"],2)
        self.assertEqual(p["scene"]["traffic"]["lanePolicy"]["settleMs"],1700)
        self.assertEqual(p["scene"]["bib"]["callout"]["tapGapCssPx"],8)
        self.assertAlmostEqual(p["scene"]["perspective"]["laneSpeed"]["near"],400/620)
        self.assertEqual(p["scene"]["perspective"]["laneSpeed"]["far"],.25)
        self.assertEqual(p["scene"]["perspective"]["laneSpeed"]["middle"],.5)
        self.assertEqual(p["scene"]["bib"]["callout"]["aboveCone"],[0,180])
        bubble=p["scene"]["bib"]["callout"]
        self.assertEqual((bubble["headGap"],bubble["maxHeadGap"],bubble["readableHoldMs"]),(4,8,0))
        self.assertTrue(bubble["nearHeadOnly"] and bubble["entryGuard"])
        self.assertEqual((bubble["entryBufferPx"],bubble["entryLookaheadMs"]),(8,220))
        self.assertGreater(p["scene"]["animation"]["airborne"]["fastFraction"],p["scene"]["animation"]["airborne"]["normalFraction"])
        self.assertAlmostEqual(p["scene"]["bib"]["callout"]["marginScale"],1/3)
        self.assertEqual(bubble["fadeOutMs"],150)
        self.assertEqual(bubble["fadeRatio"],.95)
        self.assertEqual((bubble["minPaddingXCss"],bubble["minPaddingYCss"]),(4,3))
        self.assertEqual(p["scene"]["impactVfx"]["compositor"],"dom")
        for a in p["actors"]["runners"]:
            clips=p["clips"];actions=a["illustrated"]["actions"];miss=clips[actions["miss"]]
            self.assertEqual(miss["illustrated"]["impactHoldMs"],175)
            self.assertEqual(miss["frames"][2]["durationMs"],175)
            self.assertEqual(clips[actions["inferno"]]["illustrated"]["jump"]["height"],80)
            self.assertEqual(clips[actions["fever"]]["illustrated"]["jump"]["height"],40)
            fever=clips[actions["fever"]]["illustrated"]
            inferno=clips[actions["inferno"]]["illustrated"]
            self.assertFalse(fever.get("catchAtApex",False))
            self.assertEqual(fever["jump"]["start"],fever["contactMs"]+fever["impactHoldMs"])
            self.assertEqual(fever["jump"]["apex"]-fever["jump"]["start"],100)
            self.assertTrue(inferno["catchAtApex"])
            self.assertLess(inferno["jump"]["start"],inferno["contactMs"])
            self.assertEqual(inferno["jump"]["apex"],inferno["contactMs"])
            self.assertGreater(inferno["jump"]["end"],inferno["contactMs"]+inferno["impactHoldMs"])
            self.assertTrue(p["scene"]["bib"]["callout"]["equalGlyphWidth"])
            self.assertEqual(p["scene"]["projectile"]["inferno"]["windupMs"],150)
            self.assertEqual([p["scene"]["projectile"][m]["flightMs"] for m in ("normal","fever","inferno")],[180,165,150])
            self.assertEqual(p["scene"]["projectile"]["inferno"]["arc"],180)
            for name,hold in (("catch",100),("fever",20),("inferno",22)):
                clip=clips[actions[name]];self.assertEqual(clip["illustrated"]["impactHoldMs"],hold)
                self.assertEqual(sum(f["durationMs"] for f in clip["frames"][:4])-410,hold)
                self.assertEqual(clip["frames"][3]["celId"],"C04")
            for cid in actions.values():
                for f in clips[cid]["frames"]:
                    self.assertEqual(len(f["printCoverage"]),4)
                    self.assertTrue(all(0<=v<=1 for v in f["printCoverage"]))
                    grid=f["silhouette"];bits=base64.b64decode(grid["bits"])
                    self.assertEqual(len(bits),(grid["cols"]*grid["rows"]+7)//8)
                    self.assertTrue(any(bits));self.assertTrue(any(v!=255 for v in bits))
    def test_r20_supplier_assets_and_head_registrations(self):
        p=self.pack
        supplier={k:v for k,v in p["clips"].items() if k.startswith("staff/r15/")}
        self.assertEqual(len(supplier),38)
        needed=validate(p)
        masks={f["handMask"] for c in supplier.values() for f in c["frames"] if "handMask" in f}
        self.assertTrue(masks and masks<=needed)
        self.assertEqual(p["scene"]["staff"]["heldItemSizeByMode"],{"normal":34,"fever":32,"inferno":26})
        frames=[f for cid,c in p["clips"].items() if cid.startswith("demo/runner/") for f in c["frames"] if "calloutHeadBounds" in f]
        self.assertEqual(len(frames),128)
    def test_palette_preserves_alpha_and_outside_torso(self):
        p=self.pack
        a=p["actors"]["runners"][1]
        count=0
        for cid in a["illustrated"]["actions"].values():
            for f in p["clips"][cid]["frames"]:
                spec=p["resources"][f["image"]]
                with Image.open(ROOT/spec["path"]) as raw:
                    im=raw.convert("RGBA")
                variant=recolor_kit(im,spec["palette"])
                self.assertEqual(im.getchannel("A").tobytes(),variant.getchannel("A").tobytes())
                self.assertEqual(im.crop((0,0,im.width,146)).tobytes(),variant.crop((0,0,im.width,146)).tobytes())
                self.assertEqual(im.crop((0,262,im.width,im.height)).tobytes(),variant.crop((0,262,im.width,im.height)).tobytes())
                if variant.tobytes()!=im.tobytes():count+=1
        self.assertGreaterEqual(count,48)
if __name__=="__main__":unittest.main()
