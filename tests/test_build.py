import importlib.util
import unittest
import sys
import json
import zipfile
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
spec = importlib.util.spec_from_file_location('snack_build', ROOT / 'scripts/build.py')
snack_build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(snack_build)


class BuildTests(unittest.TestCase):
    def test_default_dispatches_to_illustrated_city(self):
        # A small mocked dispatch check; the primary CI build compiles and
        # exercises the real tokyo-demo pack, not a substitute fixture.
        with TemporaryDirectory() as d:
            output = Path(d) / 'Snack_Dash.html'
            with patch('build_city.build', return_value=output) as landscape:
                self.assertEqual(snack_build.build(output), output)
                landscape.assert_called_once_with(output, city='tokyo-demo', release=False)
            with patch('build_city.build', return_value=output) as landscape:
                snack_build.build(output, release=True)
                landscape.assert_called_once_with(output, city='tokyo-demo', release=True)
            with self.assertRaises(ValueError):
                snack_build.build(output, legacy=True, release=True)

    def test_primary_guard_rejects_legacy_and_mismatched_zip(self):
        from check_build import verify, MARKER
        from scene_assets import load_pack, runtime_settings
        with TemporaryDirectory() as d:
            folder = Path(d)
            html = folder / 'Snack_Dash.html'
            snack_build.build(html, legacy=True)
            with self.assertRaisesRegex(ValueError, 'not an asset-driven'):
                verify(folder)
            source = load_pack('tokyo-demo')
            manifest = {k:v for k,v in source.items() if k not in ('resources','sounds')}
            compiled = {'manifest': manifest, 'images': {'page': 'data:image/png;base64,AA=='},
                        'sprites': {'a': {'page': 'page'}}, 'sounds': {}}
            content = ('<html>' + MARKER + '<div id="landscapeHud"></div>'
                       '\nSnackDashCreateRenderer SnackDashCreatePresentation SnackDashCreateHUD '
                       'SnackDashCreateAudio SnackDashAnimation'
                       '\nwindow.SnackDashAssetPack=' + json.dumps(compiled)
                       + ';\nwindow.SnackDashRuntime=' + json.dumps(runtime_settings(source)) + ';</html>')
            html.write_text(content, encoding='utf-8')
            archive = folder / 'Snack_Dash_HTML.zip'
            with zipfile.ZipFile(archive, 'w') as z:
                z.writestr('Snack_Dash.html', 'wrong build')
            with self.assertRaisesRegex(ValueError, 'ZIP does not contain'):
                verify(folder)
            with zipfile.ZipFile(archive, 'w') as z:
                z.write(html, html.name)
            verify(folder)
            # The pack ID is not sufficient: a stale manifest must also fail.
            compiled['manifest'] = {**manifest, 'artRevision':'obsolete'}
            html.write_text(content.replace(json.dumps({'manifest': manifest, 'images': {'page': 'data:image/png;base64,AA=='},
                        'sprites': {'a': {'page': 'page'}}, 'sounds': {}}), json.dumps(compiled)), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'current pack: artRevision'):
                verify(folder)

    def test_offline_single_file(self):
        with TemporaryDirectory() as d:
            output = snack_build.build(Path(d) / 'Snack_Dash.html', legacy=True)
            content = output.read_text(encoding='utf-8')
            self.assertIn('<canvas id="scene"', content)
            self.assertIn('LearningOpportunityDirector', content)
            self.assertEqual(content.count('<script>'), 5)
            self.assertIn('window.GameMath', content)
            self.assertIn('GameI18n', content)
            self.assertIn('GameReactions', content)
            self.assertIn('id="runnerReactionText"', content)
            self.assertIn('id="languageSelect"', content)
            self.assertIn('data-i18n-content="app.description"', content)
            self.assertIn('id="howToPlayDialog"', content)
            self.assertNotIn('id="menuFullscreenBtn"', content)
            self.assertNotIn('id="gameFullscreenBtn"', content)
            self.assertLess(content.index('Snack Dash localization foundation'), content.index('window.GameMath'))
            self.assertNotIn('<!-- BUILD:', content)
            self.assertNotIn('src="https://', content)
            self.assertNotIn('href="https://', content)
            self.assertGreater(len(content), 150000)


if __name__ == '__main__':
    unittest.main()
