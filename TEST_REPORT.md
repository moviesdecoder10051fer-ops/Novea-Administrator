# Test & Performance Report

## Phase 1.8.8 Verification Summary (2026-12-31)
- **Backend (`uv run pytest -v`)**: **69 / 69 PASSED** in 62.07s (including `core/tests/test_phase188_persistence_and_reports.py`: employee 5-step roundtrip + 7-year inclusive teaching experience + partial-update preservation + viewer sensitive-ID redaction, accent-insensitive `Karaikal` -> `Kāraikāl` search, Unit-wise/NMC/Annexure A exports across `xlsx`/`pdf`/`csv`/`docx`, and 5 concurrent independent user sessions).
- **Django Checks**: `manage.py check` (0 issues), `manage.py makemigrations --check --dry-run` (no changes detected).
- **Frontend**: `npm run lint` (0 errors, 3 TanStack Table compiler warnings), `npx tsc --noEmit` (0 errors), `npx next build --webpack` (34/34 routes compiled).
- **Theme Contrast (`python3 scripts/verify_themes_contrast.py`)**: **180 / 180** palette × mode combinations passed WCAG 2.2 AA contrast checks.
- **Playwright E2E (`npx playwright test --workers=1 --reporter=list`)**: **19 / 19 PASSED** in 2.6m (including `phase188_unified_and_persistence.spec.ts` and `phase187_compact_reports.spec.ts`).

---

## 1. Automated Backend Tests (`pytest`)
Executed `cd backend && uv run python manage.py check`, `uv run python manage.py makemigrations --check --dry-run`, and `uv run pytest -v`:
- `manage.py check`: **0 issues**
- `makemigrations --check --dry-run`: **No changes detected**
- **34 / 34 PASSED** in 31.81s:
  - Includes all 31 baseline tests plus 3 new Phase 1.6.1 tests in `core/tests/test_phase161_simple_reports.py`:
    - `test_faculty_visible_columns_excel_and_pdf_filtering` — PASSED (visible-column Excel & PDF filtering, dynamic merged heading span `A1:D1`, selected-only row export)
    - `test_faculty_sensitive_masking_and_preferences_persistence` — PASSED (AEBAS masking for non-sensitive users, per-user preference persistence for all 6 report keys)
    - `test_hr_employee_student_exports_respect_columns_and_rbac` — PASSED (HR Excel/PDF export, Student Excel export with visible columns, Viewer 403 RBAC)
  - Includes all 28 baseline tests plus 3 new Phase 1.6 tests in `core/tests/test_phase16_reports.py`:
    - `test_faculty_reports_rbac_and_sensitive_masking` — PASSED
    - `test_unit_wise_nmc_annexure_a_excel_and_pdf_fidelity` — PASSED (exact headings, 10/9/8 column orders, dynamic month/year, AEBAS/RegNo/Phone leading-zero preservation, blank signatures, formula injection protection, 3-sheet workbook, A4 landscape PDF, blank template, report history)
    - `test_promotion_history_and_historical_reporting_date` — PASSED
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
- `npm run lint` — **0 errors** (3 TanStack Table React Compiler notices)
- `npx tsc --noEmit` — **PASSED** (0 errors)
- `npx next build --webpack` — **PASSED** (all 34 application routes compiled cleanly)

## 3. Real-Browser Playwright E2E Verification
Executed `npx playwright test --workers=1 --reporter=list` against live local persistent servers (`http://localhost:3000` & `http://127.0.0.1:8000`) using headless Chromium with `TEST_DEV_PW` and `TEST_ARUN_PW`:
- **10 / 10 PASSED** (1.3m, 0 failed, 0 skipped), including `phase172_themes.spec.ts` (60 themes, 10 categories, inline Appearance gallery, search/filter, reload persistence, cross-user isolation, borders, mobile zero-overflow) and `scripts/verify_themes_contrast.py` (**180 / 180** combinations passing WCAG 2.2 AA).
  - `accounts.spec.ts` (2/2): `Developer` (Administrator) and `arun` (Data Entry Operator) login, session persistence, permitted modules, RBAC restrictions, and logout.
  - `declarations.spec.ts` (2/2): `Developer` declaration workflow + responsive screenshots, and `arun` denied access (403) to Employee Declarations.
  - `e2e.spec.ts` (1/1): Full 11-route flow, `Employee Report` & `Student Report` Phase 1.6.1 selectors, exports, roles, themes, and 5 viewports.
  - `phase15.spec.ts` (1/1): Branding, Developer Console RBAC, single-page employee creation, responsive viewports.
  - `phase16_reports.spec.ts` (1/1): All 6 simplified reports, single clean table, column visibility, visible-column Excel/PDF exports, attendance, and tablet/mobile responsive layouts.
  - `phase161_simple_reports.spec.ts` (1/1): Navigation cleanup, `Columns` popover toggle + DB persistence across reload, `.xlsx`/`.pdf` downloads, declarations preserved, and responsive screenshots.
  - `recruitment.spec.ts` (1/1): Public `/apply` → HR review → shortlist → interview → offer → onboarding → convert to employee → declarations.
- **6 / 6 PASSED** (35.1s):
  - `e2e.spec.ts` — Verified Login, Dashboard, all routes, all 5 responsive viewports (`1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`), Import modal + Excel template download, Excel/CSV exports, Column visibility persistence, simplified Employee & Student Reports, Auto Trigger disabled state, About Us, Settings Dark Mode, Logout, and Viewer RBAC.
  - `accounts.spec.ts` (2 tests) — Verified `Developer` (`Administrator`) and `arun` (`Data Entry Operator`) browser login, profile display, session persistence, and server-side RBAC enforcement.
  - `declarations.spec.ts` (2 tests) — Verified `Developer` creating isolated synthetic `Martin Synthetic (TEST)`, editing `Faculty Declaration Details`, inspecting completeness, generating A4 PDF previews for `faculty`, `faculty_sr_tutor`, `resident_sr`, and `all_combined` (`blob:` PDF iframe), capturing desktop/tablet/mobile screenshots, and verifying `arun` (unauthorized Operator) receives `403 Forbidden` and Access Denied UI.
  - `phase16_reports.spec.ts` — Verified Reports dashboard, Unit-wise / NMC Faculty / Annexure A Excel preview, worksheet tab switching, Attendance Management, Report History, and responsive tablet/mobile views (`1 passed in 4.2s`).
- Screenshots saved in `docs/screenshots/` and synthetic Martin draft PDFs saved in `docs/declarations/`.

## 4. Synthetic Dataset Performance Benchmark
Measured against temporary SQLite database with `100`, `1,000`, and `10,000` synthetic `Employee` records:
- **N = 100**: Paginated list `662.8 ms` (cold), Search `10.8 ms`
- **N = 1,000**: Paginated list `17.0 ms`, Search `14.2 ms`
- **N = 10,000**: Paginated list `52.2 ms`, Search `33.3 ms`
- **Export 10,000 records**: Excel (`.xlsx`) `12,023.3 ms` (`608,699` bytes), CSV (`.csv`) `938.5 ms` (`1,237,974` bytes).
