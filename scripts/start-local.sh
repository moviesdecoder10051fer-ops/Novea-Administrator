#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="$ROOT_DIR/.pids"
LOG_DIR="$ROOT_DIR/logs"
mkdir -p "$PID_DIR" "$LOG_DIR"

BACKEND_UNIT="vmch-backend"
FRONTEND_UNIT="vmch-frontend"

has_systemd_user() {
  command -v systemd-run >/dev/null 2>&1 && systemctl --user is-active default.target >/dev/null 2>&1
}

port_in_use() {
  local port="$1"
  ss -tln 2>/dev/null | grep -q ":${port} "
}

start_with_systemd() {
  local unit="$1"
  local workdir="$2"
  local logfile="$3"
  shift 3
  if systemctl --user is-active "${unit}.service" >/dev/null 2>&1; then
    echo "$unit is already running (systemd user unit ${unit}.service)."
    return 0
  fi
  systemctl --user reset-failed "${unit}.service" >/dev/null 2>&1 || true
  systemd-run --user \
    --unit="$unit" \
    --working-directory="$workdir" \
    --property="Restart=on-failure" \
    --property="RestartSec=2" \
    --property="StandardOutput=append:${logfile}" \
    --property="StandardError=append:${logfile}" \
    "$@" >/dev/null
}

if has_systemd_user; then
  echo "==> Using systemd --user for persistent local services..."
  if ! systemctl --user is-active "${BACKEND_UNIT}.service" >/dev/null 2>&1 && port_in_use 8000; then
    echo "ERROR: Port 8000 is already in use by another process. Run ./scripts/stop-local.sh first." >&2
    exit 1
  fi
  if ! systemctl --user is-active "${FRONTEND_UNIT}.service" >/dev/null 2>&1 && port_in_use 3000; then
    echo "ERROR: Port 3000 is already in use by another process. Run ./scripts/stop-local.sh first." >&2
    exit 1
  fi

  UV_BIN="$(command -v uv)"
  NPM_BIN="$(command -v npm)"

  echo "==> Starting Django backend (${BACKEND_UNIT}.service) on http://127.0.0.1:8000 ..."
  start_with_systemd "$BACKEND_UNIT" "$ROOT_DIR/backend" "$LOG_DIR/backend.log" \
    "$UV_BIN" run python manage.py runserver 127.0.0.1:8000

  echo "==> Starting Next.js frontend (${FRONTEND_UNIT}.service) on http://localhost:3000 ..."
  start_with_systemd "$FRONTEND_UNIT" "$ROOT_DIR/frontend" "$LOG_DIR/frontend.log" \
    "$NPM_BIN" run start -- -p 3000
else
  echo "==> systemd --user unavailable; falling back to detached setsid/nohup..."
  if ! port_in_use 8000; then
    (
      cd "$ROOT_DIR/backend"
      setsid nohup uv run python manage.py runserver 127.0.0.1:8000 >"$LOG_DIR/backend.log" 2>&1 < /dev/null &
      echo $! >"$PID_DIR/backend.pid"
    )
  fi
  if ! port_in_use 3000; then
    (
      cd "$ROOT_DIR/frontend"
      setsid nohup npm run start -- -p 3000 >"$LOG_DIR/frontend.log" 2>&1 < /dev/null &
      echo $! >"$PID_DIR/frontend.pid"
    )
  fi
fi

echo "==> Waiting for services to become healthy (up to 90s)..."
for _ in $(seq 1 90); do
  if python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2)" 2>/dev/null; then
    break
  fi
  sleep 1
done

if ! python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2)" 2>/dev/null; then
  echo "ERROR: Backend failed to respond within 90s. Check $LOG_DIR/backend.log" >&2
  tail -n 30 "$LOG_DIR/backend.log" >&2 || true
  exit 1
fi

for _ in $(seq 1 90); do
  if python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:3000/login', timeout=2)" 2>/dev/null; then
    break
  fi
  sleep 1
done

if ! python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:3000/login', timeout=2)" 2>/dev/null; then
  echo "ERROR: Frontend failed to respond. Check $LOG_DIR/frontend.log" >&2
  tail -n 30 "$LOG_DIR/frontend.log" >&2 || true
  exit 1
fi

echo ""
echo "VMCH Local Servers Running:"
echo "  Frontend: http://localhost:3000 (and http://127.0.0.1:3000)"
echo "  Backend:  http://127.0.0.1:8000/api/v1/"
echo "  Logs:     $LOG_DIR/backend.log | $LOG_DIR/frontend.log"
