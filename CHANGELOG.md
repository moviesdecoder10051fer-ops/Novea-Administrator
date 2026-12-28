# Changelog

## [1.0.0-phase1] - 2026-12-28
### Added
- Django 6.1 + DRF backend with normalized models for Users, Departments, Designations, Courses, Academic Years, Employees, PG Students, Settings, Table Preferences, Audit Logs, Backups, Document Templates, and Auto Trigger (disabled).
- Next.js 16 + TypeScript + Tailwind CSS 4 + Framer Motion + TanStack Table v8 + Recharts frontend with all 11 Phase 1 pages.
- Server-side RBAC (`Administrator`, `Data Entry Operator`, `Viewer`), `HttpOnly` session auth, CSRF protection, login rate limiting, and audit logging.
- Real downloadable Excel (`.xlsx`), PDF (`.pdf`), and CSV (`.csv`) export engine + A4 print preview.
- Automated `pytest` suite and 100/1,000/10,000-record performance benchmark.
