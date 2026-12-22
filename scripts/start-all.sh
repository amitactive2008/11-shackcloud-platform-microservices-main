#!/usr/bin/env bash
# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# Starts all 9 components in the background (logs in ./logs, process ids in ./.pids).
# Needs: the infrastructure from README Step 3 (running as services) and ./scripts/build-all.sh (built services).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
mkdir -p logs .pids

start() {   # start <name> <folder> <command...>
  local name=$1 dir=$2; shift 2
  if [ -f .pids/$name ] && kill -0 "$(cat .pids/$name)" 2>/dev/null; then echo "  $name already running"; return; fi
  (cd "$dir" && nohup "$@" > "$ROOT/logs/$name.log" 2>&1 & echo $! > "$ROOT/.pids/$name")
  echo "  started $name (pid $(cat .pids/$name)) -> logs/$name.log"
}

echo "Starting ShackCloud Platform"
start auth-service         services/auth-service         node src/server.js
start quote-service        services/quote-service        node src/server.js
start engagement-service   services/engagement-service   java -jar target/engagement-service.jar
start provisioning-service services/provisioning-service .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9004
start provisioning-worker  services/provisioning-worker  .venv/bin/python -m worker
start billing-service      services/billing-service      .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9005
start resource-service     services/resource-service     dotnet out/ResourceService.dll
start notification-service services/notification-service .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 9007
start api-gateway          services/api-gateway          node src/server.js
start web-ui               web-ui                        npx vite preview --port 3011 --host

echo
echo "Give the Java and .NET services ~20 seconds, then:"
echo "  ./scripts/status.sh          health of every service"
echo "  http://<vm-ip>:3011          the web UI   (login: admin / shack123)"
echo "  http://<vm-ip>:8025          Mailpit - the emails the platform sends"
echo "  http://<vm-ip>:15672         RabbitMQ console (shack / shack123)"
