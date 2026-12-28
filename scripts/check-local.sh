#!/usr/bin/env bash
set -euo pipefail

echo "==> Checking VMCH local services..."
if command -v systemctl >/dev/null 2>&1 && systemctl --user is-active default.target >/dev/null 2>&1; then
  for unit in vmch-backend.service vmch-frontend.service; do
    state=$(systemctl --user is-active "$unit" 2>/dev/null || true)
    pid=$(systemctl --user show -p MainPID --value "$unit" 2>/dev/null || echo "0")
    echo "  Unit $unit: $state (MainPID=$pid)"
  done
fi

if python3 -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2).read().decode())" 2>/dev/null; then
  echo "  [OK] Backend API reachable at http://127.0.0.1:8000/api/v1/health/"
else
  echo "  [DOWN] Backend API not reachable"
  exit 1
fi

if python3 -c "import urllib.request; r = urllib.request.urlopen('http://localhost:3000/login', timeout=2); print('localhost:3000 -> HTTP', r.status)" 2>/dev/null; then
  echo "  [OK] Frontend reachable at http://localhost:3000"
else
  echo "  [DOWN] Frontend not reachable at http://localhost:3000"
  exit 1
fi

if python3 -c "import urllib.request; r = urllib.request.urlopen('http://127.0.0.1:3000/login', timeout=2); print('127.0.0.1:3000 -> HTTP', r.status)" 2>/dev/null; then
  echo "  [OK] Frontend reachable at http://127.0.0.1:3000"
else
  echo "  [DOWN] Frontend not reachable at http://127.0.0.1:3000"
  exit 1
fi
