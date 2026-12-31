"""Update the existing 37d3264 or 62ec89f Aliyun public installation from this checkout."""
from pathlib import Path
from hashlib import sha256
import fcntl, ipaddress, os, shutil, sqlite3, subprocess, sys, tempfile, time

root = Path('/opt/snackdash-public')
app = root/'app'
db = Path('/var/lib/snackdash-public/beta.sqlite')
web = 'dist/aliyun/'
files = ['beta/server.cjs', 'beta/analytics.cjs'] + [
    web+n for n in ('admin/admin.js','admin/index.html','index.html','sw.js')]
source = Path(__file__).resolve().parents[1]
old = '2799d5592bc85f55060084efa74c11b0a39747e167372addf604da3e8dffc25f'
previous = '503da72163f601295dd3afd7b5f5f0fa3229256b69db5179889b223069d7d69a'


new = '35647ead1cbd78e92c3de8e52068543164f9ae189b9cb48e5e9f2693d8314bfa'

def digest(base):
    h = sha256()
    for name in files:
        path = base/name
        if path.is_symlink() or not path.is_file():
            sys.exit('Unexpected installation: '+name)
        h.update(path.read_bytes())
    return h.hexdigest()


def service(action):
    subprocess.run(['/usr/bin/systemctl', action, 'snackdash-public'], check=True)


def verify(ip):
    curl = ['/usr/bin/curl','-q','-sS','--noproxy','*','--max-time','10',
            '--resolve',ip+':443:127.0.0.1']
    origin = 'https://'+ip
    for _ in range(25):
        r = subprocess.run(curl+['-o','/dev/null','-w','%{http_code}','-H','Origin: '+origin,
            '-H','Content-Type: application/json','-d','{"days":7}',origin+'/api/admin'],capture_output=True)
        if r.stdout == b'403':
            break
        time.sleep(.4)
    else:
        raise RuntimeError('admin API check failed')
    for n in files[2:]:
        url = origin+'/'+n.removeprefix(web).removesuffix('index.html')
        if subprocess.check_output(curl+['-f',url]) != (app/n).read_bytes():
            raise RuntimeError(n)
    with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as conn:
        conn.execute('SELECT day FROM child_days LIMIT 0')


def install():
    ip = str(ipaddress.IPv4Address((root/'site-ip').read_text().strip()))
    if not db.is_file() or db.is_symlink():
        sys.exit('Unexpected database')
    before = digest(app)
    if before == new:
        verify(ip)
        print('SNACKDASH SHARED QR PASS')
        return
    if before not in (old, previous):
        sys.exit('Expected 37d3264 or 62ec89f. No changes. '+before)
    service('is-active')
    subprocess.run(['/usr/bin/python3','-I','-c',
        "import sys,runpy;sys.path.insert(0,'scripts');runpy.run_path('scripts/build_beta.py')"],
        cwd=source,env={'SNACK_GUEST':'1','PATH':'/usr/bin:/bin'},check=True)
    if digest(source)!=new:
        sys.exit('Build mismatch. No changes.')
    for p in (source/web/'art').glob('*.webp'):
        if p.read_bytes() != (app/web/'art'/p.name).read_bytes():
            sys.exit('Artwork mismatch')
    backup=Path(tempfile.mkdtemp(dir=root,prefix='before-child-'))
    print('Backup:',backup,flush=True)
    for name in files:
        (backup/name).parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(app/name,backup/name)
    service('stop')
    try:
        # Copy the stopped database and WAL together. Never create root-owned live sidecars.
        shutil.copy2(db,backup/'beta.sqlite')
        wal=db.with_name(db.name+'-wal')
        if wal.exists():
            shutil.copy2(wal,backup/wal.name)
        with sqlite3.connect(backup/'beta.sqlite') as snap:
            if snap.execute('PRAGMA quick_check').fetchone()!=('ok',):
                raise RuntimeError('Invalid backup')
        for name in files:
            shutil.copyfile(source/name,app/name)
        service('start')
        verify(ip)
    except BaseException:
        service('stop')
        for name in files:
            shutil.copyfile(backup/name,app/name)
        service('start')
        raise
    print('SNACKDASH SHARED QR PASS')


if __name__=='__main__':
    with open('/run/snackdash-public-install.lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        install()
