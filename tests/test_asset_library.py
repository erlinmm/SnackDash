"""Contract tests for shared/city ownership and build-time composition."""
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from scene_assets import load_pack, validate, read_json, merge_disjoint, part_path

class AssetLibraryTests(unittest.TestCase):
    def test_shared_athletes_and_city_parts(self):
        pack = load_pack("tokyo-demo")
        root = ROOT / "assets/source/global/athletes"
        catalog = read_json(root / "catalog.json")
        ids = []
        for rel in catalog["athletes"]:
            a = read_json(root / rel)
            ids.append(a["id"])
            clips = read_json((root / rel).parent / a["clips"])
            resources = read_json((root / rel).parent / a["master"])
            self.assertTrue(clips and resources)
            self.assertEqual(a["actor"], next(x for x in pack["actors"]["runners"] if x["id"] == a["id"]))
            self.assertTrue(all(pack["clips"][k] == v for k, v in clips.items()))
            self.assertTrue(all(pack["resources"][k] == v for k, v in resources.items()))
            if a["id"].endswith("-adapted"):
                self.assertEqual(a["appearance"]["artKind"], "derived illustration")
        self.assertEqual(ids, [a["id"] for a in pack["actors"]["runners"]])
        self.assertTrue((ROOT / pack["runnerAnimationModule"]).is_file())
        self.assertEqual(validate(pack), set(pack["resources"]))
        self.assertEqual(pack["reviewStatus"], "review")
        for old in ("approved-rebuild-r03", "demo-v2", "fx", "audio"):
            self.assertFalse((ROOT / "assets/source" / old).exists())
        for key, spec in pack["resources"].items():
            if key.startswith("demo/runner/"):
                self.assertTrue(spec["path"].startswith("assets/source/global/"))
            if key.startswith("demo/staff/") or key.startswith("demo/crowd/"):
                self.assertTrue(spec["path"].startswith("assets/source/cities/tokyo/"))
            if key.startswith(("demo/supply/", "supply/")):
                self.assertTrue(spec["path"].startswith("assets/source/global/supplies/"))
        for mode in ("normal", "fever", "inferno"):
            self.assertTrue(pack["resources"]["bg/"+mode]["path"].startswith("assets/source/cities/tokyo/landscape/"))

    def test_catalog_and_city_dependencies_exist(self):
        catalog = read_json(ROOT / "assets/catalog.json")
        city = read_json(ROOT / catalog["cities"]["tokyo"]["definition"])
        self.assertEqual(city["id"], "tokyo")
        self.assertEqual(city["pack"], catalog["cities"]["tokyo"]["pack"])
        self.assertEqual(set(city["modes"]), {"normal", "fever", "inferno"})
        for path in [*catalog["global"].values(), *city["globalDependencies"].values(),
                     city["pack"], *catalog["technicalPacks"]]:
            self.assertTrue((ROOT / path).exists(), path)
        for path in city["cityAssets"].values():
            self.assertTrue((ROOT / "assets/source/cities/tokyo" / path).is_file(), path)

    def test_composition_rejects_duplicates_and_unsafe_paths(self):
        with self.assertRaisesRegex(ValueError, "Duplicate asset IDs"):
            merge_disjoint({"x": 1}, {"x": 2}, "test")
        with self.assertRaisesRegex(ValueError, "Invalid relative"):
            part_path(ROOT, "/etc/passwd")
        with TemporaryDirectory() as d:
            p = Path(d) / "duplicate.json"
            p.write_text('{"x":1,"x":2}')
            with self.assertRaisesRegex(ValueError, "Duplicate JSON key"):
                read_json(p)

    def test_illustrated_pack_rejects_fixture_or_retired_path(self):
        pack = load_pack("tokyo-demo")
        key = next(iter(pack["resources"]))
        for bad in ("tests/fixtures/landscape/rejected-tokyo/x.svg", "assets/source/demo-v2/x.webp",
                    "assets/source/global/../../../tests/fixtures/landscape/rejected-tokyo/x.svg"):
            pack["resources"][key]["path"] = bad
            with self.assertRaisesRegex(ValueError, "outside active library"):
                validate(pack)

if __name__ == "__main__":
    unittest.main()
