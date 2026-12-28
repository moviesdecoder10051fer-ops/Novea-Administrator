# Windows 11 Local Development Setup — VMCH (NOVEA)

## Prerequisites
- **Git** (`git`)
- **Node.js 24+** & **npm** (`npm.cmd` in PowerShell if script execution policy restricts `npm.ps1`)
- **Python 3.12+** & **uv** (`uv`)
- **WeasyPrint native libraries**: `WEASYPRINT_DLL_DIRECTORIES` pointing to GTK3 / MSYS2 / Tesseract-OCR DLLs (auto-detected by `scripts\setup-local.ps1` and `scripts\start-local.ps1`).

## Quick Setup
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-local.ps1
```
This will:
1. Create `.env` from `.env.example` and `frontend\.env.local` if missing (using local SQLite by default).
2. Install backend dependencies from `backend\uv.lock` (`uv sync --frozen --no-install-project`).
3. Install frontend dependencies from `frontend\package-lock.json` (`npm.cmd ci`).
4. Run `manage.py check` and `manage.py migrate --noinput`.
5. Build the frontend production bundle (`npm.cmd run build`).

## Start, Check, Backup, and Stop
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\check-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\backup-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\stop-local.ps1
```

## Provisioning the `arun` Operator Account
Set `ARUN_BOOTSTRAP_PASSWORD` in your environment (or enter it interactively when prompted):
```powershell
cd backend
uv run python manage.py provision_arun
```
`arun` is provisioned with `role=operator`, `is_active=True`, `must_change_password=True`, and `can_manage_developer_masters=False`.
