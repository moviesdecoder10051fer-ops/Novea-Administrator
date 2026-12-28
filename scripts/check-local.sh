#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="$ROOT_DIR/.pids"

echo "==> Checking VMCH local services..."
if python3 -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2).read().decode())" 2>/dev/null; then
  echo "  [OK] Backend API reachable at http://127.0.0.1:8000/api/v1/health/"
else
  echo "  [DOWN] Backend API not reachable"
  exit 1
fi

if python3 -c "import urllib.request; r = urllib.request.urlopen('http://localhost:3000/login', timeout=2); print('HTTP', r.status)" 2>/dev/null; then
  echo "  [OK] Frontend reachable at http://localhost:3000"
else
  echo "  [DOWN] Frontend not reachable"
  exit 1
fi
