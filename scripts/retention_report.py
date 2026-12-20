"""Aggregate normalized PlayFab exports. Input must cover all authorized history."""
import argparse
import json
from datetime import date, timedelta
from collections import defaultdict
from pathlib import Path

EPOCH = date(1970, 1, 1)


def report(rows, through):
    """through is the last complete UTC date, inclusive."""
    first, actions, seen = {}, defaultdict(set), set()
    for row in rows:
        payload = row['payload']
        if payload['environment'] != 'live' or payload['schema'] != 1:
            continue
        player = row['player']
        event = (player, payload['id'])
        if not player or not payload['id'] or event in seen:
            continue
        seen.add(event)
        day = EPOCH + timedelta(days=payload['at'] // 86400000)
        if day > through:
            continue
        if payload['kind'] == 'open':
            attribution = (payload['at'], payload['version'], payload['region'], payload['channel'])
            first[player] = min(first.get(player, attribution), attribution)
        elif payload['kind'] == 'throw':
            actions[player].add(day)
    cohorts = defaultdict(list)
    for player, (at, version, region, channel) in first.items():
        day = EPOCH + timedelta(days=at // 86400000)
        cohorts[day, version, region, channel].append(player)
    result = []
    for (day, version, region, channel), players in sorted(cohorts.items()):
        row = dict(cohort=day.isoformat(), version=version, region=region,
                   channel=channel, players=len(players))
        for offset in (1, 7, 30):
            target = day + timedelta(days=offset)
            count = sum(target in actions[p] for p in players)
            row['D'+str(offset)] = None if through < target else dict(
                returned=count, eligible=len(players), rate=count / len(players))
        result.append(row)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('history', type=Path)
    parser.add_argument('--through', required=True, type=date.fromisoformat,
                        help='Last complete UTC day YYYY-MM-DD')
    args = parser.parse_args()
    with args.history.open(encoding='utf-8') as stream:
        print(json.dumps(report((json.loads(line) for line in stream if line.strip()),
                                args.through), indent=2))
