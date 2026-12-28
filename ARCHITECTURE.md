# System Architecture

## Overview
The system follows a decoupled client-server architecture with a same-origin API proxy:

```text
Browser (Next.js App Router :3000)
   │  HttpOnly Session Cookie + X-CSRFToken
   ▼  /api/v1/* (Next.js Rewrite Proxy)
Django REST Framework API (:8000)
   │  Django ORM (Parameterized Queries)
   ▼
Neon PostgreSQL (SSL) / SQLite (Local Dev)
```

## Key Design Decisions

1. **Same-Origin Cookie Proxy**: `frontend/next.config.ts` proxies `/api/v1/:path*` to `INTERNAL_API_URL`. This keeps `sessionid` (`HttpOnly`, `SameSite=Lax`) and `csrftoken` cookies first-party in both local development and Vercel production.
2. **Server-Side RBAC**: Every DRF viewset enforces `IsAuthenticated`, `CanWriteRecords`, `ReadOnlyOrAdmin`, or `IsAdministrator` (`accounts/permissions.py`).
3. **Data Reuse ("Enter data once. Reuse it everywhere.")**:
   - `Employee` and `PGStudent` records include normalized foreign keys (`Department`, `Designation`, `Course`, `AcademicYear`) plus an extensible `extra_fields` JSON column.
   - `DocumentTemplate` (`reports/models.py`) registers future approved joining forms, certificates, and mark sheets that bind directly to existing student/employee fields.
4. **Phase 1 Boundaries**:
   - `AutoTriggerConfig` is locked (`module_enabled=False`); `POST`/`PATCH` to `/api/v1/auto-trigger/` returns `403 Forbidden`.
   - No payroll, accounting, payment gateway, or ERP modules exist.
