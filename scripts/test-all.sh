#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# Runs the UNIT TESTS of every service (no database, broker or network needed). Run build-all.sh first.
set -uo pipefail
cd "$(dirname "$0")/.."
declare -A RESULT
run() { local name=$1; shift; printf '\n\033[1;35m==> %s\033[0m\n' "$name"; if (eval "$@"); then RESULT[$name]=PASS; else RESULT[$name]=FAIL; fi; }

run auth-service          "cd services/auth-service && npm test"
run quote-service         "cd services/quote-service && npm test"
run api-gateway           "cd services/api-gateway && npm test"
run engagement-service    "cd services/engagement-service && mvn -q -B test"
run provisioning-service  "cd services/provisioning-service && .venv/bin/pytest"
run provisioning-worker   "cd services/provisioning-worker && .venv/bin/pytest"
run billing-service       "cd services/billing-service && .venv/bin/pytest"
run resource-service      "cd services/resource-service && dotnet test tests/ResourceService.Tests --nologo"
run notification-service  "cd services/notification-service && .venv/bin/pytest"

printf '\n%-22s %s\n' SERVICE RESULT
fail=0
for s in auth-service quote-service api-gateway engagement-service provisioning-service provisioning-worker billing-service resource-service notification-service; do
  printf '%-22s %s\n' "$s" "${RESULT[$s]}"; [ "${RESULT[$s]}" = PASS ] || fail=1
done
exit $fail
