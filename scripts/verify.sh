#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
bash -n scripts/publish_release.sh
while IFS= read -r -d '' file; do node --check "$file"; done < <(find src/js src/pwa -name '*.js' -print0)
node --test tests/test_*.cjs
python -m unittest discover -s tests -p 'test_*.py'
python scripts/build.py --profile production --zip
python scripts/build.py --profile preview --output dist/preview.html
python scripts/build.py --profile full-tour --output dist/full-tour.html
python scripts/build_pwa.py dist/Snack_Dash.html site
node --check site/sw.js
python tests/portrait.py
python tests/gameplay.py
python tests/race_replay.py
python tests/score_server.py
python tests/cloud_flow.py
python tests/privacy_session.py
python tests/modes.py
python tests/arcade.py
python tests/rewards.py
python scripts/build.py --stamps trial --output dist/stamps.html
python scripts/build.py --stamps rollback --output dist/stamps-rollback.html
python tests/stamps.py
python scripts/build.py --tutorial --output dist/tutorial.html
python tests/tutorial.py
python tests/smoke.py
python tests/pwa_smoke.py
python tests/pwa_update.py
