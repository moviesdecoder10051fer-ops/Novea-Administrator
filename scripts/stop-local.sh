#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_DIR="$ROOT_DIR/.pids"

for unit in vmch-backend.service vmch-frontend.service; do
  if command -v systemctl >/dev/null 2>&1 && systemctl --user is-active "$unit" >/dev/null 2>&1; then
    echo "==> Stopping systemd user unit $unit..."
    systemctl --user stop "$unit" || true
  fi
  systemctl --user reset-failed "$unit" >/dev/null 2>&1 || true
done

stop_pid() {
  local name="$1"
  local pid_file="$PID_DIR/$name.pid"
  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      echo "==> Stopping $name (PID $pid)..."
      kill "$pid" 2>/dev/null || true
      sleep 1
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
    rm -f "$pid_file"
  fi
}

stop_pid backend
stop_pid frontend

# Clean up any leftover listeners on 3000/8000 from this workspace
pkill -f "manage.py runserver 127.0.0.1:8000" 2>/dev/null || true
pkill -f "next.*3000" 2>/dev/null || true

echo "==> All local servers stopped."
