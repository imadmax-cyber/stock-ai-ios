#!/usr/bin/env bash
# Regenerates ios-app/data/snapshot.json from /workspace/stock-ai/data (free, no network, read-only on inputs).
set -euo pipefail
cd "$(dirname "$0")"
python3 build_snapshot.py
