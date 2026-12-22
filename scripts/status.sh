#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# Asks the api-gateway for the health of every service and prints it as a table.
GATEWAY=${GATEWAY_URL:-http://localhost:9000}
HEALTH=$(curl -s --max-time 5 "$GATEWAY/api/health") HEALTH_JSON_SOURCE="$GATEWAY" python3 - <<'PY'
import json, os, sys
try:
    h = json.loads(os.environ["HEALTH"])
except Exception:
    sys.exit("api-gateway is not answering on " + os.environ["HEALTH_JSON_SOURCE"] + " - is it started? (see logs/api-gateway.log)")
print(f"platform: {h['status']}   ({h['up']}/{h['total']} services UP)\n")
print(f"{'SERVICE':22} {'STATUS':10} {'MS':>5}  DETAIL")
for s in h["services"]:
    d = s.get("detail") or {}
    extra = " ".join(f"{k}={v}" for k, v in d.items() if k not in ("service", "status")) or s.get("error", "")
    print(f"{s['service']:22} {s['status']:10} {s['ms']:>5}  {extra}")
PY
