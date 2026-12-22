#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# Builds every service with ITS OWN build tool. Run from the project root:  ./scripts/build-all.sh
#   Node.js  -> npm ci            Java -> mvn package          Python -> pip install (in a venv)
#   .NET     -> dotnet publish    web-ui -> npm ci + vite build
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
step() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

for svc in auth-service quote-service api-gateway; do
  step "$svc  (Node.js · npm ci)"
  (cd services/$svc && npm ci --no-audit --no-fund)
done

step "engagement-service  (Java · mvn clean package)"
(cd services/engagement-service && mvn -q -B clean package -DskipTests && ls -lh target/engagement-service.jar)

for svc in provisioning-service provisioning-worker billing-service notification-service; do
  step "$svc  (Python · venv + pip install)"
  (cd services/$svc && python3 -m venv .venv && .venv/bin/pip install -q --upgrade pip && .venv/bin/pip install -q -r requirements-dev.txt)
done

step "resource-service  (.NET · dotnet publish)"
(cd services/resource-service && dotnet publish ResourceService.csproj -c Release -o out --nologo -v q)

step "web-ui  (React · npm ci + npm run build)"
(cd web-ui && npm ci --no-audit --no-fund && npm run build)

step "All 9 components built"
