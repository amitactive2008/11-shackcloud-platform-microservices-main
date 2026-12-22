#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# Stops everything start-all.sh started (graceful SIGTERM). Infrastructure keeps running (stop it with systemctl, see the README)
cd "$(dirname "$0")/.."
for f in .pids/*; do
  [ -f "$f" ] || continue
  name=$(basename "$f"); pid=$(cat "$f")
  if kill "$pid" 2>/dev/null; then echo "  stopped $name (pid $pid)"; else echo "  $name was not running"; fi
  rm -f "$f"
done
