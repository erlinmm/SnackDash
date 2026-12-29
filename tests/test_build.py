import importlib.util
import unittest
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('snack_build', ROOT / 'scripts/build.py')
snack_build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(snack_build)


class BuildTests(unittest.TestCase):
    def test_profiles(self):
        with TemporaryDirectory() as d:
            for profile in ('production','preview','full-tour'):
                page = snack_build.build(Path(d)/'game.html',profile=profile).read_text()
                config = json.loads(re.search(r'window.SnackBuild=Object.freeze\((.+?)\);',page)[1])
                self.assertEqual(config['profile'],profile)
                self.assertEqual(config['debug'],profile=='preview')
                self.assertEqual(config['releasedCities'],10 if profile=='full-tour' else 5)
                self.assertEqual(config['namespace'],'' if profile=='production' else profile+':')
                self.assertNotIn('<!-- BUILD:', page)
                before,after=page.split('const sources = {')
                sheets=r'id="sheet-(\w+)"'
                hero=['amsterdam_street','amsterdam_team'] if profile=='preview' else ['normal','station']
                self.assertEqual(re.findall(sheets,before),hero)
                late=re.findall(sheets,after)
                self.assertEqual(len(late),45)
                self.assertTrue({'locals','visitors','seoul_locals','london_locals','berlin_locals','amsterdam_locals'}.issubset(late))

    def test_brand_boundaries(self):
        with TemporaryDirectory() as d:
            path=Path(d)/'game.html'
            for name in ['Combippo','Tapzimo']:
                with self.assertRaises(ValueError):
                    snack_build.build(path,brand=name)
                page=snack_build.build(path,profile='preview',brand=name).read_text()
                self.assertIn('<title>'+name+'!',page)
                self.assertIn('snackDashSaveV3:',page)
                self.assertNotIn('@@DISPLAY@@',page)
                self.assertNotIn('<!-- BRAND:',page)

    def test_curve_isolation(self):
        with TemporaryDirectory() as d:
            path=Path(d)/'game.html'
            for other in (dict(tutorial=True),dict(difficulty=True),dict(tokyo8_omit=[7]),dict(mode='practice')):
                with self.assertRaises(ValueError):
                    snack_build.build(path,curve_v2=True,**other)
            page=snack_build.build(path,curve_v2=True).read_text()
            config=json.loads(re.search(r'window.SnackBuild=Object.freeze\((.+?)\);',page)[1])
            self.assertEqual(config['namespace'],'curve-v2:')
            self.assertTrue(config['options']['curveV2'])

    def test_stamps_are_a_separate_tour_with_compatible_rollback(self):
        with TemporaryDirectory() as d:
            path=Path(d)/'game.html'
            for other in (dict(tutorial=True),dict(difficulty=True),dict(tokyo8_omit=[7]),
                          dict(curve_v2=True),dict(mode='practice'),dict(profile='preview'),
                          dict(profile='full-tour'),dict(buffer_input=False)):
                with self.assertRaises(ValueError):
                    snack_build.build(path,stamps='trial',**other)
            for mode in ('trial','rollback'):
                page=snack_build.build(path,stamps=mode).read_text()
                config=json.loads(re.search(r'window.SnackBuild=Object.freeze\((.+?)\);',page)[1])
                self.assertEqual(config['namespace'],'stamps-v1:')
                self.assertEqual(config['options']['stamps'],mode)

    def test_shared_gate(self):
        for name in ['ci','release']:
            workflow=(ROOT/'.github/workflows'/(name+'.yml')).read_text()
            self.assertEqual(workflow.count('run: bash scripts/verify.sh'),1)

    def test_browser_policy_rejects_server_material_and_test_adapters(self):
        template = """<meta content="script-src 'none'; connect-src 'self';"><script>{}</script>"""
        for marker in ['X-SecretKey','DeveloperSecretKey','demo.playfabapi.com','mockScores',
                       'mockCloud','sendLocal','127.0.0.1','Bearer test-placeholder-only']:
            with self.subTest(marker=marker), self.assertRaises(ValueError):
                snack_build.secure_page(template.format(marker))
        with self.assertRaises(ValueError):
            snack_build.secure_page(template.format('').replace('<script>', '<script src="external.js">'))
        first=snack_build.secure_page(template.format('let a=1;'))
        self.assertIn("script-src 'sha256-",first)
        self.assertEqual(snack_build.secure_page(first),first)
        changed=snack_build.secure_page(first.replace('a=1','a=2'))
        self.assertNotEqual(first.split(';')[0],changed.split(';')[0])

    def test_offline_single_file(self):
        with TemporaryDirectory() as d:
            output = snack_build.build(Path(d) / 'Snack_Dash.html')
            content = output.read_text(encoding='utf-8')
            self.assertIn('<canvas id="scene"', content)
            self.assertIn('LearningOpportunityDirector', content)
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
