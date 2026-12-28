$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$DbPath = Join-Path $RootDir "backend\db.sqlite3"
$BackupDir = Join-Path $RootDir "backups\local"

if (-not (Test-Path $DbPath)) {
    Write-Error "Local SQLite database not found at $DbPath"
    exit 1
}

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dest = Join-Path $BackupDir "db-$timestamp.sqlite3"

Push-Location (Join-Path $RootDir "backend")
try {
    uv run python -c "import sqlite3; src=sqlite3.connect('db.sqlite3'); dst=sqlite3.connect(r'$dest'); src.backup(dst); dst.close(); src.close()"
} finally {
    Pop-Location
}

Write-Host "==> Local SQLite backup created: $dest" -ForegroundColor Green
