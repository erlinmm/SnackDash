#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in beta/*.cjs beta/*.js beta/admin/*.js; do node --check "$file"; done
node --test tests/aliyun.cjs tests/guest.cjs tests/draft.cjs
python scripts/package_m56.py
node --check dist/aliyun/sw.js
python tests/beta_browser.py
python tests/beta_package.py
python tests/guest_browser.py
python tests/draft_browser.py
python tests/m56_upgrade.py
