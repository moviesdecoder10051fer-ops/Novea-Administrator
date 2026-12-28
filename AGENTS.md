# AGENTS.md — VMCH Internal Administration & Automation System

## Project Overview
Lightweight internal administration and automation system designed around **"Enter data once. Reuse it everywhere."**
- **Backend**: Python, Django, Django REST Framework, OpenPyXL, ReportLab, PostgreSQL (Neon) / SQLite (local dev).
- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Framer Motion (`motion`), TanStack Table, React Hook Form, Zod, Recharts, Lucide Icons.

## Architecture & Security Rules
1. **Authentication & Session Security**:
   - Use Django session authentication with `HttpOnly`, `SameSite=Lax` (or `Strict`), and `Secure` (in production) cookies.
   - NEVER store authentication tokens, passwords, or session keys in `localStorage` or `sessionStorage`.
   - Enforce RBAC (`Administrator`, `Data Entry Operator`, `Viewer`) on every backend API endpoint.
2. **Database & Data Integrity**:
   - Use Django ORM parameterized queries only; never construct raw SQL with user input.
   - Use `transaction.atomic()` for multi-step writes, backups, and imports.
   - Preserve leading zeros on IDs and registration numbers in both DB and Excel/CSV exports.
   - Protect CSV exports against formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
3. **Phase 1 Scope Boundaries**:
   - Do NOT add payroll, accounting, payment gateways, inventory, or ERP modules.
   - `Auto Trigger` module MUST remain disabled in Phase 1 (no background jobs or auto-mutations).
   - Do NOT use real personal data in tests, seeds, or screenshots.
4. **UI/UX & Animation Standards**:
   - All transitions 150–300ms, GPU-friendly, and respect `prefers-reduced-motion`.
   - Support light and dark modes with WCAG 2.2 AA contrast.
   - Table animations must never cause layout shift or column misalignment.

## Development Commands
- **Backend**:
  - `cd backend && uv run python manage.py runserver`
  - `cd backend && uv run pytest`
- **Frontend**:
  - `cd frontend && npm run dev`
  - `cd frontend && npm run build`
  - `cd frontend && npm run test`
