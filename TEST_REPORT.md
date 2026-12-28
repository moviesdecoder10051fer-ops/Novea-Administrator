# Test & Performance Report

## 1. Automated Backend Tests (`pytest`)
Executed `cd backend && uv run pytest -v`:
- **8 / 8 PASSED** in 14.19s:
  - `test_unauthenticated_access_blocked` — PASSED
  - `test_login_logout_and_lockout` — PASSED (`HttpOnly` cookie, 5-attempt lockout -> `429`)
  - `test_rbac_permissions_enforced` — PASSED (Viewer read-only, Operator no user-mgmt/hard-delete, Admin full access)
  - `test_auto_trigger_disabled_in_phase_1` — PASSED (`module_enabled=False`, `POST`/`PATCH` -> `403`)
  - `test_exports_excel_pdf_csv_security_and_unicode` — PASSED (empty dataset, leading zeros, Unicode, CSV formula injection protection, valid A4 PDF)
  - `test_preferences_and_backup_restore` — PASSED (table preferences persistence, SHA-256 backup & confirmed atomic restore)
  - `test_import_permissions_template_and_csv_workflow` — PASSED (Viewer 403, Operator template download, CSV preview, atomic commit, error report download)
  - `test_excel_import_and_duplicate_modes_and_formula_protection` — PASSED (Excel import, duplicate `cancel` & `update` modes, Excel formula injection protection)

## 2. Frontend Checks & Build
- `npm run lint` — **0 errors** (10 warnings)
- `npx tsc --noEmit` — **PASSED**
- `npm run build` — **PASSED** (all 11 application routes compiled cleanly)

## 3. Real-Browser Playwright E2E Verification
Executed against live local persistent servers (`http://localhost:3000` & `http://127.0.0.1:8000`) using headless Chromium:
- **3 / 3 PASSED** (17.8s):
  - `e2e.spec.ts` — Verified Login, Dashboard, all 11 routes, all 5 responsive viewports (`1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`), Import modal + Excel template download, Excel/CSV exports, Column visibility persistence, simplified Employee & Student Reports, Auto Trigger disabled state, About Us, Settings Dark Mode, Logout, and Viewer RBAC.
  - `accounts.spec.ts` (2 tests) — Verified `Developer` (`Administrator`) and `arun` (`Data Entry Operator`) browser login, profile display, session persistence, and server-side RBAC enforcement.
- Screenshots saved in `docs/screenshots/`.

## 4. Synthetic Dataset Performance Benchmark
Measured against temporary SQLite database with `100`, `1,000`, and `10,000` synthetic `Employee` records:
- **N = 100**: Paginated list `662.8 ms` (cold), Search `10.8 ms`
- **N = 1,000**: Paginated list `17.0 ms`, Search `14.2 ms`
- **N = 10,000**: Paginated list `52.2 ms`, Search `33.3 ms`
- **Export 10,000 records**: Excel (`.xlsx`) `12,023.3 ms` (`608,699` bytes), CSV (`.csv`) `938.5 ms` (`1,237,974` bytes).
