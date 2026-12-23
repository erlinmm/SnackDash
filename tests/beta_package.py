"""Test the unpacked distribution, not the working tree, with synthetic players."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from uuid import uuid4

with TemporaryDirectory() as temp:
    root = Path(temp)
    with tarfile.open('dist/SnackDash-Aliyun-Beta.tar.gz') as archive:
        for name in archive.getnames():
            assert 'mock_' not in name and '.sqlite' not in name and name != '.env'
        archive.extractall(root, filter='data')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = str(sock.getsockname()[1])
    # Simulate Caddy's upstream hop on loopback. No public network or TLS here.
    origin = 'https://beta.example.com'
    env = dict(os.environ, BETA_ENV='live', BETA_DB=str(root/'synthetic.sqlite'),
               PORT=port, BETA_ENABLE='telemetry,cloudSave,publicBoard', BETA_ORIGIN=origin)
    command = ['node', 'beta/server.cjs']

    def run(*args):
        return subprocess.check_output(command+list(args), cwd=root, env=env, text=True).strip()

    def api(route, body, token=''):
        url = 'http://127.0.0.1:'+port+'/api/'+route
        headers = {'Origin': origin, 'Content-Type': 'application/json', 'X-Beta-IP': '192.0.2.1',
                   'Authorization': 'Bearer '+token}
        with urlopen(Request(url, json.dumps(body).encode(), headers), timeout=10) as response:
            return json.load(response)

    code = run('invite')
    server = subprocess.Popen(command, cwd=root, env=env, stdout=subprocess.PIPE, text=True)
    try:
        assert server.stdout.readline().strip() == 'SnackDash beta ready'
        auth = api('login', {'pass': code, 'adult': True, 'policy': 1,
                             'grants': dict(cloudSave=False, telemetry=True, publicBoard=False)})
        now = datetime.now(timezone.utc)
        batch = []
        for days, kind in [(3, 'open'), (2, 'throw')]:
            dt = now-timedelta(days=days)
            payload = dict(id=str(uuid4()), at=int(dt.timestamp()*1000), schema=1, environment='live',
                           region='unspecified', version='b1', kind=kind, channel='beta')
            if kind == 'throw':
                payload.update(level=1, race=str(uuid4()))
            batch.append(dict(EventNamespace='custom.snackdash', Name='tour_'+kind, Payload=payload,
                              OriginalId=payload['id'], OriginalTimestamp=dt.isoformat(timespec='milliseconds').replace('+00:00', 'Z')))
        assert api('events', {'Events': batch}, auth['token'])['code'] == 200
        run('backup', str(root/'copy.sqlite'))
        with sqlite3.connect(root/'copy.sqlite') as db:
            assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
            assert db.execute('SELECT count(*) FROM events').fetchone()[0] == 2
        output = subprocess.check_output(['python3', 'scripts/beta_report.py', 'copy.sqlite'], cwd=root, text=True)
        cohort, = json.loads(output)
        assert cohort['D1']['rate'] == 1 and cohort['D7'] is None and cohort['D30'] is None
        assert code not in output and auth['binding'] not in output
        print('Unpacked service, proxy headers, backup integrity and D1 cohort OK')
    finally:
        server.terminate()
        server.wait(timeout=10)
