import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image, ImageDraw, ImageChops
from pack import pack, CLIPS, SIZE


class PackTest(unittest.TestCase):
    def fixture(self, path):
        anchors = {'bib': [129, 189, 46, 34], 'head': [129, 100], 'forehead': [129, 80], 'hand': [90, 190], 'feet_left': [110, 300], 'feet_right': [150, 300]}
        raw = {'schemaVersion': 1, 'actor': 'blue', 'sourceSize': SIZE, 'pivot': [129, 189], 'ground': [129, 312], 'provenance': {'master': 'synthetic test only', 'motion': 'test', 'rights': 'test'}, 'clips': {}}
        for name in CLIPS:
            c = {'loop': name == 'run_front', 'frames': []}
            if not c['loop']:
                c.update(entryPhase=0.5, exitPhase=0.25)
            for i in range(16):
                im = Image.new('RGBA', tuple(SIZE))
                ImageDraw.Draw(im).rectangle((60 + i, 50, 175, 310), fill=(10, 20, 100, 255))
                file = f'{name}-{i}.png'
                im.save(path / file)
                f = {'file': file, 'durationMs': 40, 'anchors': anchors}
                if not c['loop']:
                    f['laneProgress'] = i / 15
                c['frames'].append(f)
            raw['clips'][name] = c
        (path / 'frames.json').write_text(json.dumps(raw))
        return raw

    def test_lossless_roundtrip_and_multiple_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = self.fixture(root)
            out = root / 'out'
            m = pack(root, out)
            self.assertGreater(len(m['pages']), 1)
            for name in CLIPS:
                for original, f in zip(raw['clips'][name]['frames'], m['clips'][name]['frames']):
                    x, y, w, h = f['rect']
                    with Image.open(out / f['page']) as atlas, Image.open(root / original['file']) as source:
                        self.assertIsNone(ImageChops.difference(atlas.crop((x, y, x+w, y+h)).convert('RGBa'), source.convert('RGBa')).getbbox(alpha_only=False))
            self.assertEqual(json.loads((out / 'manifest.json').read_text()), m)

    def test_reject_duplicate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = self.fixture(root)
            raw['clips']['run_front']['frames'][1]['file'] = raw['clips']['run_front']['frames'][0]['file']
            (root / 'frames.json').write_text(json.dumps(raw))
            with self.assertRaisesRegex(ValueError, 'duplicate adjacent'):
                pack(root, root / 'out')
            self.assertFalse((root / 'out').exists())

    def test_reject_opaque_background(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = self.fixture(root)
            Image.new('RGBA', tuple(SIZE), (10, 20, 30, 255)).save(root / raw['clips']['run_front']['frames'][0]['file'])
            with self.assertRaisesRegex(ValueError, 'clipped or opaque'):
                pack(root, root / 'out')

    def test_reject_nonmonotonic_motion(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = self.fixture(root)
            raw['clips']['change_right']['frames'][3]['laneProgress'] = 0
            (root / 'frames.json').write_text(json.dumps(raw))
            with self.assertRaisesRegex(ValueError, 'nonmonotonic'):
                pack(root, root / 'out')


if __name__ == '__main__':
    unittest.main()
