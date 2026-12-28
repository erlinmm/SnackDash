#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python scripts/build_beta.py
# Explicit allowlist. Server code stays outside Caddy's document root.
tar -czf dist/SnackDash-Aliyun-Beta.tar.gz \
  beta/{.env.example,Caddyfile,snackdash.service,server.cjs,store.cjs,analytics.cjs,features.json,ranking.cjs} \
  tools/{score_verifier,replay_pool}.cjs \
  src/js/{capabilities,rules,math,reactions,progress,arcade_rules,race_replay,cloud_progress,berlin,london,amsterdam,game}.js \
  scripts/{retention_report,beta_report}.py docs/{aliyun-beta,guest-analytics}.md dist/aliyun
