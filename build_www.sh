#!/usr/bin/env bash
# Copies the web app into www/ (Capacitor's webDir). Run after ./refresh_data.sh.
set -euo pipefail; cd "$(dirname "$0")"; rm -rf www; mkdir -p www
cp -r index.html privacy.html core.js app.js market.js account.js app.css theme.css sw.js manifest.webmanifest vendor icons data fonts www/
echo "built www/ ($(du -sh www | cut -f1))"
