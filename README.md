# VMCH Internal Administration & Automation System

> **Enter data once. Reuse it everywhere.**

A lightweight, secure internal administration web application designed to simplify daily manual administrative workflows for employee and student records, HR recruitment, faculty declarations, reporting, and exports.

## Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion, TanStack Table v8, React Hook Form, Zod, Recharts, Lucide Icons.
- **Backend**: Python 3.12, Django 6.1, Django REST Framework 3.18, OpenPyXL 3.1, ReportLab 5.2, WeasyPrint 70.0, Jinja2, Cryptography (Fernet), Gunicorn, WhiteNoise.
- **Database**: Neon PostgreSQL (via `DATABASE_URL` + SSL) / SQLite (local development fallback).

## Quick Start (Local Development)

### Automated Local Services (Windows 11 PowerShell)
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\start-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\check-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\backup-local.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\stop-local.ps1
```

See [WINDOWS_SETUP.md](WINDOWS_SETUP.md) for full Windows 11 setup details (including WeasyPrint DLL configuration and `provision_arun`).

### Automated Persistent Local Services (Fedora Linux)
```bash
./scripts/setup-local.sh    # Install deps, run migrations, seed synthetic data, build frontend
./scripts/start-local.sh    # Start persistent systemd --user services (vmch-backend & vmch-frontend)
./scripts/check-local.sh    # Verify unit status, health endpoints, and localhost:3000 / 127.0.0.1:3000
./scripts/stop-local.sh     # Stop both local services cleanly
```

### Manual Startup (Alternative)

### 1. Backend
```bash
cd backend
uv sync
uv run python manage.py migrate
uv run python manage.py seed_synthetic_data --employees 25 --students 25
uv run python manage.py runserver 127.0.0.1:8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` and sign in with a seeded synthetic account:
- **Administrator**: `admin` / `Admin@12345`
- **Data Entry Operator**: `operator` / `Operator@123`
- **Viewer**: `viewer` / `Viewer@12345`

> **Note**: Seeded credentials are for local synthetic testing only. Change all passwords immediately in staging/production.

## Implemented Pages (Phase 1)

1. **Login** (`/login`)
2. **Dashboard** (`/dashboard`)
3. **Add Employee** (`/employees/entry`)
4. **Employee Management** (`/employees`)
5. **Employee Report** (`/employees/reports`)
6. **Add Student** (`/students/joining`)
7. **Student Management** (`/students`)
8. **Student Report** (`/students/reports`)
9. **Auto Trigger** (`/auto-trigger` — intentionally disabled in Phase 1)
10. **About Us** (`/about`)
11. **Settings** (`/settings`)
