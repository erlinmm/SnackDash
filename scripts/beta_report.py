"""Run the existing cohort calculation on authorized live data without a raw export."""
import argparse
from datetime import datetime, timezone, timedelta
import json
from pathlib import Path
import sqlite3

from retention_report import report


def aggregate(path, today):
    db = sqlite3.connect(path.resolve(strict=True).as_uri()+'?mode=ro', uri=True)
    try:
        if db.execute('SELECT environment FROM settings').fetchone() != ('live',):
            raise ValueError('Test data cannot enter live reports')
        rows = db.execute("""SELECT owner,payload FROM events
            JOIN players ON players.research=events.owner
            WHERE players.expires > ?""", (int(today.timestamp()*1000),))
        data = ({'player': owner, 'payload': json.loads(value)} for owner, value in rows)
        return report(data, today.date()-timedelta(days=1))
    finally:
        db.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', type=Path)
    print(json.dumps(aggregate(parser.parse_args().database, datetime.now(timezone.utc)), indent=2))
