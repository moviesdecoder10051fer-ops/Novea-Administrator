# Test & Performance Report

## 1. Automated Backend Tests (`pytest`)
Executed `cd backend && uv run pytest -v`:
- **6 / 6 PASSED**:
  - `test_unauthenticated_access_blocked` — PASSED
  - `test_login_logout_and_lockout` — PASSED (`HttpOnly` cookie, 5-attempt lockout -> `429`)
  - `test_rbac_permissions_enforced` — PASSED (Viewer read-only, Operator no user-mgmt/hard-delete, Admin full access)
  - `test_auto_trigger_disabled_in_phase_1` — PASSED (`module_enabled=False`, `POST`/`PATCH` -> `403`)
  - `test_exports_excel_pdf_csv_security_and_unicode` — PASSED (empty dataset, leading zeros, Unicode, CSV formula injection protection, valid A4 PDF)
  - `test_preferences_and_backup_restore` — PASSED (table preferences persistence, SHA-256 backup & confirmed atomic restore)

## 2. Frontend Checks & Build
- `npm run lint` — **0 errors** (8 non-blocking warnings)
- `npx tsc --noEmit` — **PASSED**
- `npm run build` — **PASSED** (all 11 application routes compiled cleanly)

## 3. Real-Browser Playwright E2E Verification (`frontend/tests/e2e.spec.ts`)
Executed against live local servers (`http://127.0.0.1:8000` & `http://localhost:3000`) using headless Chromium:
- **1 / 1 PASSED** (27.8s, 0 uncaught page errors, 0 unexpected console errors)
- Verified:
  - Redesigned VMCH Login page (invalid login alert, password visibility toggle, valid login redirect)
  - Redesigned Horizontal Navigation & Institutional Header
  - Dashboard real KPIs, charts, quick search, dark/light theme toggle
  - All 5 responsive viewports (`1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`) with zero horizontal overflow
  - Employee Listing, Filters, Column Visibility persistence, Excel & CSV downloads
  - PG Student Listing (leading-zero preservation `0025PG...`), Joining, and Report preview
  - Auto Trigger (`DISABLED_PHASE_1`), About Us, Settings (Dark Mode), Logout, and Viewer RBAC
- Screenshots saved in `docs/screenshots/` (`01` through `12`).

- **Playwright Account & RBAC Verification (`frontend/tests/accounts.spec.ts`)**:
  - **2 / 2 PASSED** (16.2s)
  - Verified `Developer` (`Administrator`): browser login, profile display, session persistence across reload, `200 OK` on `/api/v1/users/`, `/api/v1/audit-logs/`, `/api/v1/backups/`, and logout.
  - Verified `arun` (`Data Entry Operator`): browser login, profile display, session persistence across reload, permitted Employee & PG Student modules, `403 Forbidden` on user management, audit logs, backups, settings mutation, and permanent deletion, and logout.
  - Passwords are never stored in source code, Git commits, documentation, or logs.

## 4. Synthetic Dataset Performance Benchmark
Measured against temporary SQLite database with `100`, `1,000`, and `10,000` synthetic `Employee` records:
- **N = 100**: Paginated list `662.8 ms` (cold), Search `10.8 ms`
- **N = 1,000**: Paginated list `17.0 ms`, Search `14.2 ms`
- **N = 10,000**: Paginated list `52.2 ms`, Search `33.3 ms`
- **Export 10,000 records**: Excel (`.xlsx`) `12,023.3 ms` (`608,699` bytes), CSV (`.csv`) `938.5 ms` (`1,237,974` bytes).
