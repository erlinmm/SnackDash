"""Summarise an anonymous first-play sheet locally. Never upload participant data."""
import csv
import sys
from pathlib import Path

GROUPS = ('family', 'young', 'middle', 'older')
EVENTS = ('open', 'understand', 'correct', 'swap', 'replay')


def report(path):
    with path.open(encoding='utf-8-sig', newline='') as source:
        rows = list(csv.DictReader(source))
    seen = set()
    for row in rows:
        key = (row['unit'], row['build'])
        if (not row['unit'] or key in seen or row['group'] not in GROUPS
                or row['build'] not in ('M1', 'M2')
                or row['observed'] not in ('', '1')
                or any(row[e] not in ('', '1', '0') for e in EVENTS)):
            raise ValueError(f'Invalid or duplicate record {key}')
        seen.add(key)
    print('build group observed', *EVENTS, '(yes/known, ?missing)')
    for build in ('M1', 'M2'):
        for group in GROUPS:
            sample = [r for r in rows if r['group'] == group and r['build'] == build
                      and r['observed'] == '1']
            def ratio(event):
                values = [r[event] for r in sample]
                missing = values.count('')
                return f"{values.count('1')}/{len(values)-missing} ?{missing}"
            print(build, group, len(sample), *map(ratio, EVENTS))


if __name__ == '__main__':
    report(Path(sys.argv[1]))
