"""Build the single-file update for the original HTTPS site and M5.6."""
from pathlib import Path
import hashlib
import os
import subprocess
import zipfile

root = Path(__file__).resolve().parents[1]
subprocess.run(['bash', 'scripts/package_beta.sh'], cwd=root, check=True,
               env=dict(os.environ, SNACK_GUEST='1'))
archive = root/'dist/SnackDash-Aliyun-Beta.tar.gz'
target = root/'dist/SnackDash-M561.zip'
script = (root/'beta/upgrade.py').read_text()
with archive.open('rb') as f:
    digest = hashlib.file_digest(f, 'sha256').hexdigest()
with zipfile.ZipFile(target, 'w') as z:
    z.writestr('__main__.py', script.replace('@PAYLOAD@', digest))
    z.write(archive, 'game.tar.gz')
print(target)
