#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Checking required local dependencies..."
for cmd in python3 uv node npm; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Required command '$cmd' not found in PATH." >&2
    exit 1
  fi
done

echo "==> Installing backend dependencies (uv sync)..."
if [ ! -d "backend/.venv" ] || [ "${1:-}" = "--install" ]; then
  (cd backend && uv sync)
else
  echo "    backend/.venv already present (pass --install to re-sync)."
fi

echo "==> Installing frontend dependencies (npm install)..."
if [ ! -d "frontend/node_modules" ] || [ "${1:-}" = "--install" ]; then
  (cd frontend && npm install)
else
  echo "    frontend/node_modules already present (pass --install to re-install)."
fi

if [ ! -d "frontend/.next" ] || [ "${1:-}" = "--install" ]; then
  echo "==> Building frontend production bundle..."
  (cd frontend && npm run build)
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  echo "==> Creating .env from .env.example..."
  cp .env.example .env
fi

echo "==> Running Django system check & migrations..."
(cd backend && uv run python manage.py check && uv run python manage.py migrate --noinput)

echo "==> Checking synthetic demo data..."
EMP_COUNT=$(cd backend && uv run python -c "import os, django; os.environ['DJANGO_SETTINGS_MODULE']='config.settings'; django.setup(); from employees.models import Employee; print(Employee.objects.count())")
if [ "$EMP_COUNT" = "0" ] || [ "${1:-}" = "--seed" ]; then
  echo "==> Seeding synthetic demo records (25 employees, 25 PG students)..."
  (cd backend && uv run python manage.py seed_synthetic_data --employees 25 --students 25)
else
  echo "==> Database already contains $EMP_COUNT employee records (pass --seed to add more)."
fi

mkdir -p "$ROOT_DIR/logs" "$ROOT_DIR/.pids"
echo "==> Local setup complete. Run ./scripts/start-local.sh to start the application."
