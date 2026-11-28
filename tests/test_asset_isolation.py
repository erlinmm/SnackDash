"""Guard the separation of current art and historical regression fixtures."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from scene_assets import load_pack, validate

FIXTURE_PREFIX = "tests/fixtures/landscape/rejected-tokyo/"


class AssetIsolationTests(unittest.TestCase):
    def test_standard_pack_is_independent_and_has_no_unused_resources(self):
        entry = json.loads((ROOT / "assets/cities/tokyo-demo/pack.json").read_text(encoding="utf-8"))
        self.assertNotIn("extends", entry)
        self.assertIn("athleteLibrary", entry)
        pack = load_pack("tokyo-demo")
        required = validate(pack)
        self.assertEqual(required, set(pack["resources"]))
        for resource in pack["resources"].values():
            self.assertFalse(resource["path"].startswith(FIXTURE_PREFIX))
            self.assertFalse(resource["path"].startswith("assets/previews/"))
            self.assertTrue(resource["path"].startswith(("assets/source/global/", "assets/source/cities/")))

    def test_technical_packs_still_resolve_the_isolated_fixture(self):
        for city in ("tokyo", "qa-london"):
            with self.subTest(city=city):
                pack = load_pack(city)
                required = validate(pack)
                paths = {pack["resources"][key]["path"] for key in required}
                self.assertTrue(any(p.startswith(FIXTURE_PREFIX) for p in paths))
                for p in paths:
                    self.assertTrue((ROOT / p).is_file(), p)

    def test_fixture_and_preview_scope(self):
        self.assertTrue((ROOT / "tests/fixtures/landscape/rejected-tokyo/README.md").is_file())
        self.assertFalse((ROOT / "assets/source/runner").exists())
        self.assertFalse((ROOT / "assets/source/volunteer").exists())
        self.assertTrue((ROOT / "assets/previews/README.md").is_file())


if __name__ == "__main__":
    unittest.main()
