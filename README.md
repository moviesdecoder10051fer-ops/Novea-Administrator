# VMCH Internal Administration & Automation System

> **Enter data once. Reuse it everywhere.**

A lightweight, secure internal administration web application designed to simplify daily manual administrative workflows for employee and postgraduate (PG) student records, reporting, and exports.

## Technology Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion, TanStack Table v8, React Hook Form, Zod, Recharts, Lucide Icons.
- **Backend**: Python 3.12, Django 6.1, Django REST Framework 3.18, OpenPyXL 3.1, ReportLab 5.2, Gunicorn, WhiteNoise.
- **Database**: Neon PostgreSQL (via `DATABASE_URL` + SSL) / SQLite (local development fallback).

## Quick Start (Local Development)

### Automated Persistent Local Services (Recommended on Fedora Linux)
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
3. **Employee Entry / Edit** (`/employees/entry`)
4. **Employee Listing** (`/employees`)
5. **Employee Report** (`/employees/reports`)
6. **PG Student Joining / Edit** (`/students/joining`)
7. **PG Student Listing** (`/students`)
8. **PG Student Report** (`/students/reports`)
9. **Auto Trigger** (`/auto-trigger` — intentionally disabled in Phase 1)
10. **About Us** (`/about`)
11. **Settings** (`/settings`)
