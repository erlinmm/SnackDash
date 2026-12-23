#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for file in beta/*.cjs beta/*.js; do node --check "$file"; done
node --test tests/aliyun.cjs
bash scripts/package_beta.sh
node --check dist/aliyun/sw.js
python tests/beta_browser.py
python tests/beta_package.py
