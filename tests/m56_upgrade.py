"""Exercise the shipped updater in a private directory, never systemd or a real site."""
from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path
import runpy
import sqlite3
from tempfile import TemporaryDirectory

package = Path('dist/SnackDash-M57.zip').resolve()
upgrade = runpy.run_path(str(package))['upgrade']
g = upgrade.__globals__
actions = []
with TemporaryDirectory() as tmp:
    base = Path(tmp)
    env, db = base/'env', base/'game.db'
    (base/'site-ip').write_text('127.0.0.1')
    app = base/'app'
    (app/'beta').mkdir(parents=True)
    source = app/'beta/server.cjs'
    source.write_text('original')
    original = ('BETA_ENABLE=cloudSave,publicBoard\nBETA_ORIGIN=https://127.0.0.1\n'
                'BETA_ENV=live\nPORT=8788\nBETA_DB='+str(db)+'\n')
    env.write_text(original)
    with sqlite3.connect(db) as con:
        con.executescript("CREATE TABLE settings(environment TEXT); INSERT INTO settings VALUES('live');"
                          "CREATE TABLE existing(data INTEGER); INSERT INTO existing VALUES(42);")
    con.close()
    g.update(BASE=base, ENV=env, DB=db, ARCHIVE=package, system=actions.append,
             PREVIOUS=sha256(source.read_bytes()).hexdigest())

    def verify(ip, token):
        assert ip == '127.0.0.1'
        assert 'guestDetails' in (app/'dist/aliyun/index.html').read_text()
        page = (app/'dist/aliyun/index.html').read_text()
        assert all(v in page for v in ('draft-v4','draft-v3','draft-v2','draft-v1'))
        assert 'draft_link' in (app/'beta/features.json').read_text()
        if token is None:
            assert env.read_text() == before
            return
        assert token not in env.read_text()
        assert sha256(token.encode()).hexdigest() in env.read_text()
        assert 'cloudSave,publicBoard,guest' in env.read_text()
        assert 'guestEntry' in (app/'dist/aliyun/index.html').read_text()
        assert source.stat().st_mode & 0o777 == 0o644
        assert app.stat().st_mode & 0o777 == 0o755
        assert env.stat().st_mode & 0o777 == 0o600

    def fail(ip, token):
        verify(ip, token)
        raise RuntimeError('synthetic failure')

    g['verify'] = fail
    with redirect_stdout(StringIO()):
        try:
            upgrade('install')
            raise AssertionError('rollback not exercised')
        except RuntimeError as error:
            assert str(error) == 'synthetic failure'
        assert env.read_text() == original and source.read_text() == 'original'
        assert actions[-2:] == ['stop','start']
        g['verify'] = verify
        upgrade('install')
        before = env.read_text()
        actions.clear()
        upgrade('install')
        assert actions == ['is-active']
        site = app/'dist/aliyun'
        code = {name: (app/name).read_bytes() for name in g['M56_CODE']}
        for name in code:
            (app/name).write_text('old '+name)
        g['M56_CODE'] = {n: sha256(('old '+n).encode()).hexdigest() for n in code}
        files = {name: (site/name).read_bytes() for name in g['M56_SITE']}
        for name in files:
            (site/name).write_text('old '+name)
        try:
            upgrade('install')
            raise AssertionError('unexpected files overwritten')
        except RuntimeError as error:
            assert '未覆盖' in str(error)
        g['M56_SITE'] = {n: sha256(('old '+n).encode()).hexdigest() for n in files}
        g['verify'] = fail
        try:
            upgrade('install')
            raise AssertionError('page rollback not exercised')
        except RuntimeError as error:
            assert str(error) == 'synthetic failure'
        assert all((site/n).read_text() == 'old '+n for n in files)
        assert all((app/n).read_text() == 'old '+n for n in code)
        g['verify'] = verify
        upgrade('install')
        assert all((app/n).read_bytes() == data for n, data in code.items())
        assert all((site/n).read_bytes() == data for n, data in files.items())
        assert before == env.read_text() and actions[-3:] == ['is-active','stop','start']
        upgrade('rotate')
        assert before != env.read_text()
    backups = list(base.glob('before-m56-*/beta.sqlite'))
    assert len(backups) == 2
    for path in [db, *backups]:
        with sqlite3.connect(path) as con:
            assert con.execute('SELECT data FROM existing').fetchone() == (42,)
        con.close()
print('M5.7 program and analytics upgrades, snapshot, rollback, repeated install and key rotation passed')
