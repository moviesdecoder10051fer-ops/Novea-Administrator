#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="$ROOT_DIR/.pids"
LOG_DIR="$ROOT_DIR/logs"
mkdir -p "$PID_DIR" "$LOG_DIR"

is_running() {
  local pid_file="$1"
  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    rm -f "$pid_file"
  fi
  return 1
}

if is_running "$PID_DIR/backend.pid"; then
  echo "Backend is already running (PID $(cat "$PID_DIR/backend.pid"))."
else
  echo "==> Starting Django backend on http://127.0.0.1:8000 ..."
  (
    cd "$ROOT_DIR/backend"
    nohup uv run python manage.py runserver 127.0.0.1:8000 >"$LOG_DIR/backend.log" 2>&1 &
    echo $! >"$PID_DIR/backend.pid"
  )
fi

if is_running "$PID_DIR/frontend.pid"; then
  echo "Frontend is already running (PID $(cat "$PID_DIR/frontend.pid"))."
else
  echo "==> Starting Next.js frontend on http://localhost:3000 ..."
  (
    cd "$ROOT_DIR/frontend"
    nohup npm run dev -- --hostname 127.0.0.1 --port 3000 >"$LOG_DIR/frontend.log" 2>&1 &
    echo $! >"$PID_DIR/frontend.pid"
  )
fi

echo "==> Waiting for services to become healthy..."
for i in $(seq 1 30); do
  if python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2)" 2>/dev/null; then
    break
  fi
  sleep 1
done

if ! python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/', timeout=2)" 2>/dev/null; then
  echo "ERROR: Backend failed to respond. Check $LOG_DIR/backend.log" >&2
  tail -n 30 "$LOG_DIR/backend.log" >&2 || true
  exit 1
fi

for i in $(seq 1 30); do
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
echo "VMCH Local Development Servers Running:"
echo "  Frontend: http://localhost:3000"
echo "  Backend:  http://127.0.0.1:8000/api/v1/"
echo "  Logs:     $LOG_DIR/backend.log | $LOG_DIR/frontend.log"
