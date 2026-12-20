import unittest
import sys
from pathlib import Path
from datetime import date

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from retention_report import report


def event(player, kind, day, environment='live'):
    return dict(player=player, payload=dict(id=f'{kind}-{day}', schema=1, version=f'v{day}',
                channel='pilot', region='GB', environment=environment, kind=kind, at=day*86400000))


class Retention(unittest.TestCase):
    def test_maturity_attribution_and_deduplication(self):
        rows = [event('a', 'open', 0), event('b', 'open', 0), event('a', 'open', 7),
                event('a', 'throw', 1), event('b', 'start', 1), event('b', 'throw', 30),
                event('b', 'throw', 7, 'test'), event('guest', 'throw', 7)]
        cohort, = report(reversed(rows + rows), date(1970, 1, 8))
        self.assertEqual(cohort['version'], 'v0')
        self.assertEqual(cohort['D1'], dict(returned=1, eligible=2, rate=.5))
        self.assertEqual(cohort['D7']['returned'], 0)
        self.assertIsNone(cohort['D30'])
        self.assertEqual(report(rows, date(1970, 1, 31))[0]['D30']['returned'], 1)
