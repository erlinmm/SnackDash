"""Offline M5.7 update for an existing SnackDash-HTTPS installation only."""
from pathlib import Path
from contextlib import closing
import fcntl
import hashlib
import http.client
import ipaddress
import json
import os
import secrets
import shutil
import sqlite3
import ssl
import socket
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile

BASE = Path('/opt/snackdash-public')
ENV = Path('/etc/snackdash-public.env')
DB = Path('/var/lib/snackdash-public/beta.sqlite')
ARCHIVE = Path(sys.argv[0]).resolve()
PAYLOAD = '@PAYLOAD@'
PREVIOUS = 'a8b373b99eeea1f98ee27a81f665deb82dfcb498eed3ae45347646820ed29756'


# Known M5.6 public build (37ed8b0). Never overwrite an unrecognised site.
M56_SITE = {
    'index.html': '533d0bf6e6c8c7b21c294184b9bfd2e2f6031b530d40442801d78dabbbe0781a',
    'sw.js': '0c1000749435dff5bdf9747f7c8c6a467b2dab1cb971487467c7815bf51ca335'
}


M561_SITE = {
    'index.html': 'dd208ec000fa70b4cefc965f0d979e67fdb17ade63c0ea4e3aa8400c2d9ce907',
    'sw.js': '506ce64db30a71d7d845d811fa753e9d091256a9d2e73ed7a22d0056fad7b4ba'
}
# Preserve customised installations. Only these known files are replaced.
M56_CODE = {
    'beta/features.json': '016a470226975ea3c1de6cdcfa0e700d8d87f3399b0feaf224173f7713071a95',
    'beta/analytics.cjs': '68cb59c78d5465ae48afc46a69d6ddeb61d37d4a16000ecc4d5aed8b328e0868',
    'dist/aliyun/admin/index.html': '14e7a92c732988426a6386584ebbe96a8a791928c1e9c0427abd8e70e5dcdbcd'
}


def check(ok, message):
    if not ok:
        raise RuntimeError(message)


def system(action):
    subprocess.run(['/usr/bin/systemctl', action, 'snackdash-public'], check=True)


def put(path, content):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(content.encode())
        os.fchmod(f.fileno(), 0o600)
        f.flush()
        os.fsync(f.fileno())
    os.replace(f.name, path)


def extract(destination):
    with zipfile.ZipFile(ARCHIVE) as z:
        archive = destination.parent/'game.tar.gz'
        with z.open('game.tar.gz') as src, archive.open('wb') as out:
            shutil.copyfileobj(src, out)
    with archive.open('rb') as f:
        check(hashlib.file_digest(f, 'sha256').hexdigest() == PAYLOAD, '升级包校验失败')
    with tarfile.open(archive, 'r:gz') as tar:
        check(all(m.isfile() or m.isdir() for m in tar), '升级包包含不支持的文件')
        tar.extractall(destination, filter='data')
    for path in [destination, *destination.rglob('*')]:
        path.chmod(0o755 if path.is_dir() else 0o644)
    site = destination/'dist/aliyun'
    check((site/'admin/index.html').is_file() and 'draft-v1' in (site/'index.html').read_text() and 'draft_link' in (destination/'beta/features.json').read_text(), '缺少后台或客户端')


def snapshot(path):
    with closing(sqlite3.connect(DB.as_uri()+'?mode=ro', uri=True)) as src:
        check(src.execute('SELECT environment FROM settings').fetchone() == ('live',), '未检测到公网数据库')
        with closing(sqlite3.connect(path)) as dst:
            src.backup(dst)
            check(dst.execute('PRAGMA quick_check').fetchone() == ('ok',), '数据库快照异常')
    path.chmod(0o600)


def verify(ip, key):
    context = ssl.create_default_context()

    def request(path, token=None):
        with socket.create_connection(('127.0.0.1', 443), timeout=5) as plain:
            with context.wrap_socket(plain, server_hostname=ip) as tls:
                conn = http.client.HTTPSConnection(ip, timeout=5, context=context)
                conn.sock = tls
                headers = {'Host': ip, 'Origin': 'https://'+ip, 'Connection': 'close',
                           'Content-Type': 'application/json'}
                if token:
                    headers['Authorization'] = 'Bearer '+token
                post = path.startswith('/api/')
                conn.request('POST' if post else 'GET', path, body='{"days":7}' if post else None, headers=headers)
                response = conn.getresponse()
                return response.status, response.read()

    if key is None:
        site = BASE/'app/dist/aliyun'
        for _ in range(25):
            if request('/api/admin')[0] == 403:
                break
            time.sleep(.4)
        for name in [*M56_SITE, 'admin/index.html']:
            code, body = request({'index.html':'/', 'admin/index.html':'/admin/'}.get(name, '/'+name))
            check(code == 200 and body == (site/name).read_bytes(), 'HTTPS 页面验证失败 '+name)
    else:
        for _ in range(25):
            code, body = request('/api/admin', key)
            if code == 200:
                break
            time.sleep(.4)
        check(code == 200 and json.loads(body)['enabled'], '后台未就绪')
    check(request('/api/admin')[0] == 403, '权限检查失败')
    check(request('/api/sync')[0] == 403, '原接口检查失败')
    check(b'guestEntry' in request('/')[1] and b'admin.js' in request('/admin/')[1], '页面检查失败')
    check(request('/admin/admin.js')[0] == request('/admin/admin.css')[0] == 200, '静态文件异常')


def update_pages(app, ip):
    site = app/'dist/aliyun'
    with tempfile.TemporaryDirectory(dir=BASE) as folder:
        new = Path(folder)/'app'
        extract(new)
        check((app/'beta/server.cjs').read_bytes() == (new/'beta/server.cjs').read_bytes(),
              '服务端版本不符，未覆盖')
        files = [*M56_CODE, *('dist/aliyun/'+name for name in M56_SITE)]
        check(all((app/name).is_file() and not (app/name).is_symlink() for name in files),
              '站点文件异常，未覆盖')
        if all((app/name).read_bytes() == (new/name).read_bytes() for name in files):
            verify(ip, None)
            print('已是当前版本')
            return
        actual = {name: hashlib.sha256((site/name).read_bytes()).hexdigest() for name in M56_SITE}
        check(actual in (M56_SITE, M561_SITE), '站点页面版本不符，未覆盖 '+actual['index.html'][:12])
        for name, expected in M56_CODE.items():
            check(hashlib.sha256((app/name).read_bytes()).hexdigest() == expected,
                  '程序版本不符，未覆盖 '+name)
        backup = Path(tempfile.mkdtemp(prefix='before-m57-', dir=BASE))
        for name in files:
            (backup/name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(app/name, backup/name)
        print('原页面和统计程序备份目录', backup, flush=True)
        system('stop')
        try:
            snapshot(backup/'beta.sqlite')
            for name in files:
                os.replace(new/name, app/name)
            system('start')
            verify(ip, None)
        except BaseException:
            system('stop')
            for name in files:
                os.replace(backup/name, app/name)
            system('start')
            print('已恢复原页面和统计程序')
            raise


def upgrade(action):
    ip = str(ipaddress.IPv4Address((BASE/'site-ip').read_text().strip()))
    app = BASE/'app'
    old = ENV.read_text()
    config = dict(line.split('=', 1) for line in old.splitlines() if '=' in line)
    check(config.get('BETA_DB') == str(DB) and config.get('BETA_ENV') == 'live'
          and config.get('PORT') == '8788' and config.get('BETA_ORIGIN') == 'https://'+ip
          and DB.is_file() and not DB.is_symlink(), '仅支持原公网安装包的数据库和站点')
    system('is-active')
    if action == 'install' and 'BETA_ADMIN_HASH' in config:
        check(config['BETA_ADMIN_HASH'] and config.get('BETA_ENABLE') == 'cloudSave,publicBoard,guest',
              '统计服务配置不符，未覆盖')
        update_pages(app, ip)
        print('SNACKDASH M5.7 PASS · 保留原管理员密钥和数据库')
        return
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    if action == 'rotate':
        check('BETA_ADMIN_HASH' in config and (app/'beta/analytics.cjs').is_file(), '请先升级')
        updated = old.replace('BETA_ADMIN_HASH='+config['BETA_ADMIN_HASH'], 'BETA_ADMIN_HASH='+digest)
    else:
        check('BETA_ADMIN_HASH' not in config and config.get('BETA_ENABLE') == 'cloudSave,publicBoard'
              and hashlib.sha256((app/'beta/server.cjs').read_bytes()).hexdigest() == PREVIOUS,
              '站点配置或服务端版本不符，未覆盖')
        updated = old.rstrip().replace('BETA_ENABLE=cloudSave,publicBoard',
                                        'BETA_ENABLE=cloudSave,publicBoard,guest')+'\nBETA_ADMIN_HASH='+digest+'\n'
    with tempfile.TemporaryDirectory(dir=BASE) as folder:
        work = Path(folder)
        new = work/'app'
        if action == 'install':
            extract(new)
        backup = Path(tempfile.mkdtemp(prefix='before-m56-', dir=BASE))
        put(backup/'original.env', old)
        print('正在更新，原配置备份目录', backup, flush=True)
        system('stop')
        try:
            if action == 'install':
                snapshot(backup/'beta.sqlite')
                app.rename(backup/'app')
                new.rename(app)
            put(ENV, updated)
            system('start')
            verify(ip, token)
        except BaseException:
            system('stop')
            if (backup/'app').is_dir():
                if app.exists():
                    app.rename(work/'failed')
                (backup/'app').rename(app)
            put(ENV, old)
            system('start')
            print('已恢复原程序和配置，保留当前数据库。')
            raise
    print('SNACKDASH M5.7 PASS' if action == 'install' else 'SNACKDASH KEY ROTATION PASS')
    print('后台地址 https://'+ip+'/admin/')
    print('管理员密钥仅显示一次，请私下保存，不要分享或截图')
    print(token)


if __name__ == '__main__':
    check(os.geteuid() == 0 and sys.version_info >= (3, 12), '请在原 Ubuntu 24.04 上使用 sudo 和系统 Python 运行')
    check(sys.argv[1:] in ([], ['rotate']), '使用 SnackDash-M57.zip 或 SnackDash-M57.zip rotate')
    os.environ.clear()
    os.environ.update(PATH='/usr/sbin:/usr/bin:/sbin:/bin', LANG='C.UTF-8', HOME='/root')
    os.umask(0o077)
    os.chdir('/')
    with open('/run/snackdash-public-install.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        upgrade('rotate' if sys.argv[1:] else 'install')
