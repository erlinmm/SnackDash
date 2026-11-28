"""Focused tests for the hybrid compiler, independent of production artwork."""
import base64
import io
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import scene_assets as compiler
from check_build import verify_asset_payload


class AtlasCompilerTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.root_patch = patch.object(compiler, "ROOT", self.root)
        self.root_patch.start()
        self.addCleanup(self.root_patch.stop)
        # The full schema is exercised by the existing pack tests. These
        # fixtures isolate image packaging and its pixel/coordinate contract.
        self.validate_patch = patch.object(
            compiler, "validate", side_effect=lambda pack: set(pack["resources"]))
        self.validate_patch.start()
        self.addCleanup(self.validate_patch.stop)
        im = Image.new("RGBA", (32, 24), (0, 0, 0, 0))
        draw = ImageDraw.Draw(im)
        draw.rectangle((3, 4, 6, 7), fill=(220, 40, 80, 190))
        draw.rectangle((14, 3, 17, 6), fill=(20, 40, 210, 255))
        # Two touching cels require a transparent sampling gutter.
        draw.rectangle((23, 4, 25, 7), fill=(220, 150, 30, 255))
        draw.rectangle((26, 4, 28, 7), fill=(20, 220, 30, 255))
        im.save(self.root / "art.webp", format="WEBP", lossless=True, exact=True)
        Image.new("RGBA", (5, 7), (21, 42, 63, 100)).save(
            self.root / "avatar.webp", format="WEBP", lossless=True, exact=True)
        (self.root / "effect.svg").write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12">'
            '<rect x="2" y="2" width="4" height="4" fill="#ff0000" opacity=".5"/>'
            '<g id="omit"><rect x="7" y="7" width="3" height="3" fill="blue"/></g></svg>',
            encoding="utf-8")
        png = Image.new("RGBA", (6, 6), (50, 10, 99, 0))
        png.putpixel((2, 2), (1, 2, 3, 127))
        png.putpixel((4, 4), (8, 9, 10, 255))
        png.save(self.root / "sample.png")
        self.resources = {
            "a": {"path": "art.webp", "rect": [1, 2, 9, 9],
                  "sourceSize": [14, 15], "trimOffset": [2, 1]},
            "alias": {"path": "art.webp", "rect": [1, 2, 9, 9],
                      "sourceSize": [14, 15], "trimOffset": [2, 1]},
            "b": {"path": "art.webp", "rect": [12, 1, 8, 8]},
            "touching": {"path": "art.webp", "rect": [23, 4, 3, 4]},
            "empty": {"path": "art.webp", "rect": [5, 15, 4, 4]},
            "avatar": {"path": "avatar.webp", "standalone": True, "preserveBytes": True},
            "svg": {"path": "effect.svg", "stripGroups": ["omit"]},
            "png": {"path": "sample.png"},
        }

    def pack(self, resources=None):
        return {"reviewStatus": "review",
                "resources": self.resources if resources is None else resources,
                "clips": {}, "sounds": {}}

    @staticmethod
    def decoded(compiled, key):
        return base64.b64decode(compiled["images"][key].split(",", 1)[1])

    def test_direct_bytes_and_coordinates(self):
        pack = self.pack()
        result = compiler.compile_pack(pack)
        a, b, alias = (result["sprites"][key] for key in ("a", "b", "alias"))
        self.assertTrue(a["page"].startswith("source/"))
        self.assertEqual(a["page"], b["page"])
        self.assertEqual(a, alias)
        self.assertEqual(a["rect"], [3, 4, 4, 4])
        self.assertEqual(a["sourceSize"], [14, 15])
        self.assertEqual(a["trimOffset"], [4, 3])
        self.assertEqual(self.decoded(result, a["page"]),
                         (self.root / "art.webp").read_bytes())
        self.assertEqual(sum(k.startswith("source/") for k in result["images"]), 1)
        self.assertEqual(result["sprites"]["empty"]["rect"][2:], [1, 1])
        self.assertEqual(self.decoded(result, "single/avatar"),
                         (self.root / "avatar.webp").read_bytes())
        report = verify_asset_payload(result, pack)
        self.assertTrue(report["pixel_equivalence"])
        self.assertEqual(report["preserved_atlas_sprites"], 4)
        self.assertEqual(report["repacked_webp_sprites"], 1)

    def test_lossless_fallback_and_padding(self):
        result = compiler.compile_pack(self.pack())
        for key in ("touching", "svg", "png"):
            sprite = result["sprites"][key]
            page = sprite["page"]
            self.assertTrue(page.startswith("atlas/"))
            self.assertTrue(result["images"][page].startswith("data:image/webp;base64,"))
            im = Image.open(io.BytesIO(self.decoded(result, page))).convert("RGBA")
            self.assertTrue(compiler.isolated_rect(im, sprite["rect"]))
            self.assertLess(im.width*im.height, compiler.PAGE**2)
        verify_asset_payload(result, self.pack())

    def test_oversized_source_falls_back(self):
        pack = self.pack({"a": self.resources["a"]})
        with patch.object(compiler, "PAGE", 16):
            result = compiler.compile_pack(pack)
        self.assertTrue(result["sprites"]["a"]["page"].startswith("atlas/"))
        verify_asset_payload(result, pack)

    def test_invalid_geometry_rejected(self):
        for spec in (
            {"path": "art.webp", "rect": [30, 0, 5, 5]},
            {"path": "art.webp", "rect": [1, 1, 5, 5], "sourceSize": [2, 2]},
            {"path": "art.webp", "rect": [1, 1, 5, 5], "stripGroups": ["x"]},
            {"path": "art.webp", "rect": [1, 1, 5, 5],
             "standalone": True, "preserveBytes": True},
        ):
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                compiler.compile_pack(self.pack({"invalid": spec}))

    def test_deterministic_and_source_cache(self):
        with patch.object(compiler.Image, "open", wraps=compiler.Image.open) as opened:
            first = compiler.compile_pack(self.pack())
            self.assertEqual(opened.call_count, 4)
        self.assertEqual(first, compiler.compile_pack(self.pack()))
        damaged = compiler.compile_pack(self.pack())
        damaged["sprites"]["a"]["trimOffset"][0] += 1
        with self.assertRaisesRegex(ValueError, "Sprite geometry changed"):
            verify_asset_payload(damaged, self.pack())


if __name__ == "__main__":
    unittest.main()
