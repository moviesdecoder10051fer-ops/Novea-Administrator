#!/usr/bin/env bash
set -euo pipefail

MAX_WAIT="${VMCH_HEALTH_TIMEOUT:-90}"

wait_for_url() {
  local url="$1"
  local label="$2"
  local i=0
  while [ "$i" -lt "$MAX_WAIT" ]; do
    if python3 -c "import urllib.request, sys; r = urllib.request.urlopen(sys.argv[1], timeout=2); sys.exit(0 if 200 <= r.status < 400 else 1)" "$url" 2>/dev/null; then
      echo "  [OK] $label reachable at $url"
      return 0
    fi
    i=$((i + 1))
    sleep 1
  done
  echo "  [DOWN] $label not reachable at $url after ${MAX_WAIT}s"
  return 1
}

echo "==> Checking VMCH local services..."
if command -v systemctl >/dev/null 2>&1 && systemctl --user is-active default.target >/dev/null 2>&1; then
  for unit in vmch-backend.service vmch-frontend.service; do
    state=$(systemctl --user is-active "$unit" 2>/dev/null || true)
    pid=$(systemctl --user show -p MainPID --value "$unit" 2>/dev/null || echo "0")
    echo "  Unit $unit: $state (MainPID=$pid)"
  done
fi

wait_for_url "http://127.0.0.1:8000/api/v1/health/" "Backend API"
wait_for_url "http://localhost:3000/login" "Frontend (localhost)"
wait_for_url "http://127.0.0.1:3000/login" "Frontend (127.0.0.1)"
