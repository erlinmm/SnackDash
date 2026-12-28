"""Build the single-file update for the 9dc7088 public IP installer."""
from pathlib import Path
import hashlib
import os
import subprocess
import zipfile

root = Path(__file__).resolve().parents[1]
subprocess.run(['bash', 'scripts/package_beta.sh'], cwd=root, check=True,
               env=dict(os.environ, SNACK_GUEST='1'))
archive = root/'dist/SnackDash-Aliyun-Beta.tar.gz'
target = root/'dist/SnackDash-M56.zip'
script = (root/'beta/upgrade.py').read_text()
with archive.open('rb') as f:
    digest = hashlib.file_digest(f, 'sha256').hexdigest()
with zipfile.ZipFile(target, 'w') as z:
    z.writestr('__main__.py', script.replace('@PAYLOAD@', digest))
    z.write(archive, 'game.tar.gz')
print(target)
