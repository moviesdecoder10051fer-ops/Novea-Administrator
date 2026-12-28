# Test & Performance Report

## 1. Automated Backend Tests (`pytest`)
Executed `cd backend && uv run pytest -v`:
- **17 / 17 PASSED** in 33.23s:
  - `test_unauthenticated_access_blocked` — PASSED
  - `test_login_logout_and_lockout` — PASSED
  - `test_rbac_permissions_enforced` — PASSED
  - `test_auto_trigger_disabled_in_phase_1` — PASSED
  - `test_exports_excel_pdf_csv_security_and_unicode` — PASSED
  - `test_preferences_and_backup_restore` — PASSED
  - `test_sample_templates_roundtrip_import_and_exports` — PASSED (`Employee_Import_Template.xlsx` & `Student_Import_Template.csv` round-trip import without header edits + calculated fields in exports)
  - `test_declaration_rbac_encryption_and_ssrf_hardening` — PASSED (RBAC for Admin, authorized Operator with `can_view_sensitive_declarations`, unauthorized Operator denied, Viewer denied; Fernet encryption at rest; SSRF `url_fetcher` blocking external HTTP/HTTPS/file URLs; declaration import template)
  - `test_declaration_rendering_zero_values_and_combined_pdf` — PASSED (numeric `0` preservation, unselected `Yes / No` for `None`, A4 PDF generation for `faculty`, `faculty_sr_tutor`, `resident_sr`, and 3-form combined PDF)
  - `test_salutation_age_and_non_overlapping_experience` — PASSED (strips duplicate `Dr.` salutation prefix across all 3 PDFs, verifies calendar age calculation and non-overlapping teaching experience union)
  - `test_import_permissions_template_and_csv_workflow` — PASSED
  - `test_excel_import_and_duplicate_modes_and_formula_protection` — PASSED
  - `test_employee_experience_calculations` — PASSED (leap years, month-end, same-day, future, `employment_end_date`, `2022-06-15` -> `2026-12-28` = `4 years, 6 months`)
  - `test_student_academic_year_calculations` — PASSED (Year 1–5 progression, calendar boundaries, `Review Required`, `repeated_year` offset)
  - `test_public_apply_honeypot_tracking_and_no_auto_employee` — PASSED (public `/apply` submission, honeypot anti-spam, token tracking, no auto-employee)
  - `test_hr_rbac_and_full_recruitment_to_employee_conversion` — PASSED (RBAC enforcement, controlled transitions, interview evaluation, offer, encrypted AEBAS/PAN/Aadhaar onboarding, atomic conversion, duplicate prevention, declaration PDF render)
  - `test_declaration_four_import_templates` — PASSED (`master`, `qualifications`, `experience`, `academic` Excel templates)

## 2. Frontend Checks & Build
- `npm run lint` — **0 errors** (2 TanStack Table React Compiler notices)
- `npx tsc --noEmit` — **PASSED**
- `npm run build` — **PASSED** (all 23 application routes compiled cleanly, including `/apply`, `/hr/*`, and `/employees/declarations`)

## 3. Real-Browser Playwright E2E Verification
Executed against live local persistent servers (`http://localhost:3000` & `http://127.0.0.1:8000`) using headless Chromium:
- **6 / 6 PASSED** (35.1s):
  - `e2e.spec.ts` — Verified Login, Dashboard, all routes, all 5 responsive viewports (`1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`), Import modal + Excel template download, Excel/CSV exports, Column visibility persistence, simplified Employee & Student Reports, Auto Trigger disabled state, About Us, Settings Dark Mode, Logout, and Viewer RBAC.
  - `accounts.spec.ts` (2 tests) — Verified `Developer` (`Administrator`) and `arun` (`Data Entry Operator`) browser login, profile display, session persistence, and server-side RBAC enforcement.
  - `declarations.spec.ts` (2 tests) — Verified `Developer` creating isolated synthetic `Martin Synthetic (TEST)`, editing `Faculty Declaration Details`, inspecting completeness, generating A4 PDF previews for `faculty`, `faculty_sr_tutor`, `resident_sr`, and `all_combined` (`blob:` PDF iframe), capturing desktop/tablet/mobile screenshots, and verifying `arun` (unauthorized Operator) receives `403 Forbidden` and Access Denied UI.
  - `recruitment.spec.ts` — Verified public `/apply` submission, tracking & mobile view, HR Dashboard, Applications screening, interview & offer flow, Onboarding with encrypted AEBAS ID `00987654`, and atomic `Convert to Employee` (`EMP-2026-0001`).
- Screenshots saved in `docs/screenshots/` and synthetic Martin draft PDFs saved in `docs/declarations/`.

## 4. Synthetic Dataset Performance Benchmark
Measured against temporary SQLite database with `100`, `1,000`, and `10,000` synthetic `Employee` records:
- **N = 100**: Paginated list `662.8 ms` (cold), Search `10.8 ms`
- **N = 1,000**: Paginated list `17.0 ms`, Search `14.2 ms`
- **N = 10,000**: Paginated list `52.2 ms`, Search `33.3 ms`
- **Export 10,000 records**: Excel (`.xlsx`) `12,023.3 ms` (`608,699` bytes), CSV (`.csv`) `938.5 ms` (`1,237,974` bytes).
