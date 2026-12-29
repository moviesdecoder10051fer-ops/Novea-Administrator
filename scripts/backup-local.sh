#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BACKUP_BASE="${VMCH_BACKUP_ROOT:-$HOME/Documents/VMCH_BACKUPS}"
TS="$(date +%Y%m%d_%H%M%S)"
DEST="$BACKUP_BASE/manual_backup_$TS"

mkdir -p "$DEST"
chmod 700 "$DEST"

if [ -f "backend/db.sqlite3" ]; then
  python3 -c "
import sqlite3, os
src = sqlite3.connect('backend/db.sqlite3')
dst = sqlite3.connect(os.path.join('$DEST', 'db.sqlite3'))
src.backup(dst)
chk = dst.execute('PRAGMA integrity_check;').fetchone()[0]
dst.close(); src.close()
assert chk == 'ok', f'Integrity check failed: {chk}'
print('SQLite backup verified:', chk)
"
fi

[ -f "backend/.env" ] && cp -a backend/.env "$DEST/backend.env"
cp -a frontend/.env* "$DEST/" 2>/dev/null || true
[ -d "backend/private_declarations" ] && cp -a backend/private_declarations "$DEST/"
[ -d "backend/private_recruitment" ] && cp -a backend/private_recruitment "$DEST/"
[ -d "backend/media" ] && cp -a backend/media "$DEST/"

git rev-parse HEAD > "$DEST/GIT_HEAD.txt" 2>/dev/null || true
chmod -R go-rwx "$DEST"

echo "==> Local backup completed: $DEST"
