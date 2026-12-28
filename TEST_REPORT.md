# Test & Performance Report

## 1. Automated Backend Tests (`pytest`)
Executed `cd backend && uv run pytest -v`:
- **6 / 6 PASSED** in 9.81s:
  - `test_unauthenticated_access_blocked` — PASSED
  - `test_login_logout_and_lockout` — PASSED (verifies `HttpOnly` cookie, 5-attempt lockout -> `429`)
  - `test_rbac_permissions_enforced` — PASSED (Viewer read-only, Operator no user-mgmt/hard-delete, Admin full access)
  - `test_auto_trigger_disabled_in_phase_1` — PASSED (`module_enabled=False`, `POST`/`PATCH` -> `403`)
  - `test_exports_excel_pdf_csv_security_and_unicode` — PASSED (empty dataset, leading zeros, Unicode, CSV formula injection protection, valid A4 PDF)
  - `test_preferences_and_backup_restore` — PASSED (table preferences persistence, SHA-256 backup & confirmed atomic restore)

## 2. Frontend Production Build (`next build`)
Executed `cd frontend && npm run build`:
- **PASSED** (0 TypeScript errors, all 11 application routes compiled and generated).

## 3. Synthetic Dataset Performance Benchmark
Measured against temporary SQLite database with `100`, `1,000`, and `10,000` synthetic `Employee` records:
- **N = 100**: Paginated list `662.8 ms` (cold), Search `10.8 ms`
- **N = 1,000**: Paginated list `17.0 ms`, Search `14.2 ms`
- **N = 10,000**: Paginated list `52.2 ms`, Search `33.3 ms`
- **Export 10,000 records**: Excel (`.xlsx`) `12,023.3 ms` (`608,699` bytes), CSV (`.csv`) `938.5 ms` (`1,237,974` bytes).

## 4. Browser Verification Status
- Live Chrome DevTools verification could not be executed in this environment because Chrome remote debugging (`DevToolsActivePort`) was not running on the host. See `KNOWN_LIMITATIONS.md`.
