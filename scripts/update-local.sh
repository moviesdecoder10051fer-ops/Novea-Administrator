#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1. Verifying repository & working tree..."
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "ERROR: Tracked uncommitted changes detected. Commit or stash before running update-local.sh." >&2
  exit 1
fi

# Guard against accidental production DB usage
if [ -n "${DATABASE_URL:-}" ] && [[ "$DATABASE_URL" == *"render.com"* || "$DATABASE_URL" == *"neon.tech"* ]]; then
  echo "ERROR: DATABASE_URL points to a remote/production database. Aborting local update." >&2
  exit 1
fi

echo "==> 2. Stopping local services & creating pre-update backup..."
"$ROOT_DIR/scripts/stop-local.sh"
"$ROOT_DIR/scripts/backup-local.sh"

echo "==> 3. Fetching & fast-forwarding origin/master..."
git fetch origin --prune --tags
git switch master
git pull --ff-only origin master

echo "==> 4. Synchronizing backend dependencies & checking migrations..."
(
  cd backend
  uv sync --frozen
  uv run python manage.py check
  uv run python manage.py makemigrations --check --dry-run
  uv run python manage.py migrate --noinput
  uv run python manage.py collectstatic --noinput
)

echo "==> 5. Synchronizing frontend dependencies & production build..."
(
  cd frontend
  npm ci
  npx next build --webpack
)

echo "==> 6. Restarting persistent local services & verifying health..."
"$ROOT_DIR/scripts/start-local.sh"
"$ROOT_DIR/scripts/check-local.sh"

echo "==> Update complete. Latest commit: $(git log -1 --oneline)"
