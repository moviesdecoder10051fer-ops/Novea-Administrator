# Changelog

## [1.8.8-phase188-unified-reports-and-persistence] - 2026-12-31
### Fixed & Improved
- **Employee Data Persistence & Edit Hydration**: Updated `EmployeeSerializer` (`backend/employees/serializers.py`), `EmployeeViewSet` (`backend/employees/views.py`), and `EmployeeDraftFinalizeView` (`backend/employees/registration_views.py`) to serialize and preserve `qualifications`, `experience_periods`, `declaration_profile`, and `extra_fields.registration_details` without wiping nested records on partial updates; updated `frontend/src/app/employees/entry/page.tsx` to hydrate all 5 steps on edit, synchronize `Same as Present Address` live on every change, switch `Save Employee` to `Update Employee` with URL binding and double-submit protection, and display explicit retry/empty states for Department & Unit dropdowns.
- **Teaching Experience Precision**: Aligned `declarations/services.py` `_duration_from_intervals` with `core.calculations.duration_from_intervals(..., inclusive_end=True)` so inclusive periods (e.g. `01.12.2019–30.11.2022` + `01.12.2022–30.11.2026`) calculate as `7 years, 0 months`.
- **Accent-Insensitive Location Search**: Added `search_name` (`ascii_fold_location`) + migration `core/0008` on `CountryMaster`, `StateMaster`, `DistrictMaster`, and `LocationMaster`, plus `all_states=1` fallback in `CascadingLocationSelector` so `Karaikal` resolves `Kāraikāl` (Puducherry).
- **Unified Report UI**: Matched all 6 report routes (`/reports/employees`, `/reports/students`, `/reports/employees/unit-wise`, `/reports/employees/nmc-faculty`, `/reports/employees/annexure-a`, `/reports/hr`) to the approved Employee Management layout (`AppShell` breadcrumb/spacing, `UnifiedReportToolbar` with `Filters` popover, `Reset`, `Refresh`, `Columns`, `Export`, `Print`, and `spacious` default density while preserving `Compact` 15-row mode).
- **Session Reliability & View Details**: Updated `AppProviders.tsx` so transient `429`/`502`/`503`/`504` errors do not clear an authenticated session or redirect to `/login`; expanded Employee View Details modal in `frontend/src/app/employees/page.tsx`; removed duplicate `DepartmentUnit` definition in `backend/core/models.py`.

## [1.7.2-phase172-themes] - 2026-12-29
### Added & Changed
- Completed **60 three-colour institutional themes** across **10 categories** (`180` palette × display-mode combinations) with `frontend/src/lib/theme.ts`, `frontend/src/components/ui/palettes.json`, and `frontend/src/app/themes.css`.
- Redesigned **Settings → Appearance** (`settings/page.tsx` & `PalettePicker.tsx`) with Section A (Display Mode cards), Section B (Current Theme live miniature UI preview + 3 colour swatches), and Section C (inline 60-theme gallery with search, 10 category filters, result count, and `Restore VMCH Classic`).
- Added per-user authenticated theme + display-mode persistence via `/api/v1/preferences/ui_appearance/` in `AppProviders.tsx` with `localStorage` fallback, logout reset, and delayed-response protection.
- Fixed global `1px` borders across cards, inputs, tables, dropdowns, modals, tabs, and navigation (`@media screen` scoped), tuned `steel-falcon` dark bright contrast to pass `180/180` WCAG 2.2 AA checks (`scripts/verify_themes_contrast.py`), improved `NoveaBrand.tsx` contrast, and themed dashboard Recharts bars.
- Updated `scripts/start-local.sh` and `scripts/check-local.sh` with a 90-second health-check retry window.
- Added `frontend/tests/phase172_themes.spec.ts` and documentation (`docs/THEME_MANAGEMENT.md`, `docs/THEME_ACCESSIBILITY.md`, `docs/PRODUCTION_DEPLOYMENT.md`).

## [1.6.2-phase162-regression-fixes] - 2026-12-29
### Fixed & Updated
- Verified `arun` (`Data Entry Operator`, `is_active=True`, `must_change_password=False`) authentication, session persistence, permitted modules, and RBAC restrictions (`accounts.spec.ts` and `declarations.spec.ts`).
- Fixed `SimpleReportTable.tsx` race condition where a delayed initial `GET /preferences/<table_key>/` response could overwrite a user's column-visibility toggle.
- Updated obsolete report headings and selectors in `frontend/tests/e2e.spec.ts` (`Employee Report`, `Student Report`) and rewrote `frontend/tests/phase16_reports.spec.ts` to verify all 6 simplified Phase 1.6.1 reports (`Employee Report`, `Student Report`, `Unit-wise Faculty Report`, `NMC Full-Time Faculty Report`, `Annexure A`, `HR Report`), single-table rendering, column visibility, visible-column Excel/PDF exports, attendance, and responsive layouts.
- Added `frontend/tests/test_helpers.ts` with `requireEnvCredential()` (explicit diagnostic instead of silent `test.skip`) and `loginRespectingThrottle()` for full sequential Playwright runs against the `10/minute` DRF `login` throttle.

## [1.6.1-phase161-simple-reports] - 2026-12-29
### Added & Changed
- Simplified all ordinary tabular report pages (`Employee Report`, `Student Report`, `Unit-wise Faculty Report`, `NMC Full-Time Faculty Report`, `Annexure A`, `HR Report`) to use a single shared `SimpleReportTable.tsx` + `ColumnVisibilityMenu.tsx` + `ReportExportBar.tsx` architecture.
- Removed `ExcelWorksheetViewer.tsx`, `FacultyReportWorkspace.tsx`, embedded A4 paper previews on ordinary tabular reports, and duplicate report links from `Employee Management`, `Student Management`, and `HR Management` navigation menus.
- Placed `[Export Excel]` (green) and `[Export PDF]` (red) exclusively at the bottom-right of each report table.
- Added server-side `visible_columns` filtering to `normalize_faculty_report`, `_populate_sheet`, and `build_faculty_pdf` (dynamic merged heading spans `A:<N>` and proportional PDF column widths), plus `/api/v1/recruitment/reports/export/` for HR Excel/PDF exports.
- Persisted per-user column visibility and page size across reloads via `/api/v1/preferences/<table_key>/`.

## [1.6.0-phase16-reports] - 2026-12-29
### Added & Changed
- Added dedicated **Reports** module (`/reports`, `/reports/employees/*`, `/reports/history`) with **Unit-wise Faculty and Senior Resident Details**, **Full-Time Faculty List as per NMC**, and **Annexure A - NMC TEQ** matching `VMCH-Faculty-Reports.xlsx`.
- Built interactive **Excel Worksheet Viewer** (`ExcelWorksheetViewer.tsx`) with column letters, row numbers, zoom, fit-to-width, page-break preview, bottom sheet tabs (`Unit-wise`, `NMC Faculty`, `Annexure A`), and status bar.
- Added OpenPyXL `.xlsx` (single, combined 3-sheet, and blank templates) and WeasyPrint A4 Landscape `.pdf` exporters (`backend/reports/faculty_reports.py`).
- Added `DepartmentUnit`, `Designation.priority`, `EmployeePromotionHistory`, `EmployeeAttendance` (`/employees/attendance`), `FacultyReportTemplateConfig`, `ReportGenerationHistory`, and 8 granular report/attendance/NMC permissions.

## [1.5.0-phase15-novea] - 2026-12-29

## Phase 1.5 — Windows Setup, Branding, Developer Masters, Single-Page Employee Creation & HR Integration
- **Branding**: Replaced placeholder institutional and vendor branding with **VMCH** (`Internal Administration & Automation System`) and **NOVEA** (`Developed by Martin`), including safe idempotent data migration preserving custom administrator settings.
- **Windows 11 Setup**: Added `scripts/setup-local.ps1`, `scripts/start-local.ps1`, `scripts/stop-local.ps1`, `scripts/check-local.ps1`, `scripts/backup-local.ps1`, and `WINDOWS_SETUP.md`.
- **Migration Fix**: Replaced OS-specific `FileSystemStorage` literals in `declarations` and `recruitment` with `@deconstructible` storage classes (`PrivateDeclarationStorage`, `PrivateRecruitmentStorage`) so `makemigrations --check --dry-run` passes across Windows and Linux.
- **Developer Console & 25 Masters**: Added `can_manage_developer_masters` permission, `MasterItem` & `DeveloperConfig` models, `/api/v1/masters/options/`, `/api/v1/master-items/`, `/api/v1/developer-configs/`, and `/developer` UI with search, filter, sort, CSV/XLSX import, CSV export, deactivation instead of deletion, and audit history.
- **Single-Page Employee Creation**: Replaced the 6-step wizard at `/employees/entry` with a single-page responsive form with 5 mandatory fields, 12 collapsible sections (A–L), sticky action bar (`Cancel`, `Save Draft`, `Save Employee`, `Save & Add Another`), nullable `email` supporting multiple missing emails, and Developer-configurable mandatory fields.
- **HR Integration**: Added 11-card HR dashboard KPIs, comma-separated status & date filtering, `Qualification` master exposure in `/apply`, and Developer `employee_id_config` integration in `ConvertToEmployeeView`.
- **Operator Provisioning**: Added idempotent `provision_arun` management command with `ARUN_BOOTSTRAP_PASSWORD` / hidden prompt and `must_change_password=True` enforcement.



## [1.5.0-phase1-hr-recruitment] - 2026-12-28
### Added & Changed
- Added complete `recruitment` backend app (`RecruitmentSettings`, `JobOpening`, `Applicant`, `Application`, `ApplicantQualification`, `ApplicantExperience`, `ApplicantDocument`, `Interview`, `InterviewEvaluation`, `ApplicationStatusHistory`, `EmploymentOffer`, `OnboardingRecord`) with controlled status transitions, private document storage, and atomic `Convert to Employee` workflow.
- Added public `/apply` portal (`frontend/src/app/apply/page.tsx`) with 4-step responsive form, live age calculation, honeypot anti-spam, rate limiting, private file uploads, acknowledgement reference/token, and time-limited status tracking & corrections.
- Added `HR Management` navigation module and pages (`/hr`, `/hr/jobs`, `/hr/applications`, `/hr/interviews`, `/hr/onboarding`, `/hr/reports`) plus 5 explicit per-user HR permissions on `User` (`accounts.0003`) managed in Settings.
- Added encrypted `aebas_id` and `university` field (`declarations.0002`), enhanced `EmployeeSerializer` with `calculated_age` and non-overlapping `experience_summary`, upgraded `/employees/entry` to a 6-step responsive wizard with `Save Draft`, and added 4 non-sensitive declaration import templates (`master`, `qualifications`, `experience`, `academic`).

## [1.4.1-phase1-declarations-polish] - 2026-12-28
### Fixed & Improved
- Fixed duplicate `Dr.` salutations across all three declaration templates (`faculty`, `faculty_sr_tutor`, `resident_sr`) via `salutation_name` normalization in `backend/declarations/services.py` and added regression test `test_salutation_age_and_non_overlapping_experience`.
- Replaced `<img>` elements with `next/image` (`<Image unoptimized />`) across login, AppShell, declaration preview, and printable report headers, reducing ESLint warnings from 10 to 2 informational TanStack Table notices.

## [1.4.0-phase1-declarations] - 2026-12-28
### Added & Changed
- Integrated all three NMC/VMCH Employee Declaration forms (`faculty`, `faculty_sr_tutor`, `resident_sr`) plus combined 3-form PDF generation via `backend/declarations/` (Jinja2 + WeasyPrint 70.0 + `pypdf`) with SSRF-hardened `url_fetcher` and `Cache-Control: no-store`.
- Added normalized declaration models (`DeclarationTemplateConfig`, `EmployeeDeclarationProfile`, `EmployeeQualification`, `EmployeeExperiencePeriod`, `EmployeeInspectionRecord`, `EmployeeTeachingSession`, `EmployeeSalaryYear`, `EmployeeEvidenceReference`) with Fernet encryption at rest for PAN, Aadhaar, HPR, ABHA, and monthly salary data, and private PNG/JPEG photo storage outside `MEDIA_ROOT`.
- Added `can_view_sensitive_declarations` per-operator RBAC flag on `User` (`accounts.0002`), plus Administrator template approval controls in Settings.
- Added collapsible 8-tab **Faculty Declaration Details** editor in Edit Employee (`/employees/entry?id=...`) and dedicated **Employee Declarations** workflow (`/employees/declarations`) with completeness check, designation-based form suggestion, AY/FY/as-of date selection, draft/final toggle, A4 PDF preview, print, and download.
- Added non-sensitive Declaration Import template (`Employee_Declaration_Import_Template.xlsx`) and import preview/commit endpoints.

## [1.3.0-phase1-ux-calculations] - 2026-12-28
### Added & Changed
- Added authoritative backend calculation services (`backend/core/calculations.py`) for automatic Employee Experience (`years, months`) and Student Academic Year Progression (`Year X (YYYY–YYYY)` with institution academic calendar & `Review Required` safeguard).
- Simplified Dashboard, Add Employee, Add Student (with searchable dropdowns & live calculated previews), and Settings (7 role-filtered tabs including `Academic Calendar` & `Departments & Courses`).
- Upgraded Excel & CSV import templates (`Employee_Import_Template.xlsx/.csv`, `Student_Import_Template.xlsx/.csv`) with `Instructions` worksheet, Excel dropdown validations, and direct round-trip import compatibility.

## [1.2.0-phase1-import-print] - 2026-12-28
### Added & Changed
- Standardized module navigation and labels (`Add Employee`, `Employee Management`, `Employee Report`, `Add Student`, `Student Management`, `Student Report`).
- Added full bulk Excel (`.xlsx`) & CSV (`.csv`) Import workflow (`backend/reports/importers.py`, `ImportModal.tsx`) with template download, drag-and-drop, column mapping, row validation, duplicate handling (`skip` / `update` / `cancel`), atomic transactions, audit logging, and downloadable error reports.
- Added Excel formula injection protection in `backend/reports/exporters.py`.
- Simplified `Employee Report` and `Student Report` pages for fast search, record selection, A4 print preview, `window.print()`, and PDF download.

## [1.1.0-phase1-ui] - 2026-12-28
### Changed & Added
- Redesigned Login page (`/login`) with white institutional header (`Vinayaka Missions Medical College and Hospital - Karaikal` + `CSVS IT Tech`), institutional backdrop, and right-aligned login card.
- Replaced sidebar layout with compact white institutional header + dark navy horizontal navigation bar (`AppShell.tsx`), live date/time, and responsive mobile drawer.
- Redesigned Dashboard with dark-blue module banner, quick search, and 8 colored-left-border KPI cards (`Total Employees`, `Active Employees`, `Inactive / On Leave`, `Employees Joined This Month`, `Total PG Students`, `AY Students`, `PG Joined This Month`, `Active PG Students`).
- Added local environment scripts: `scripts/setup-local.sh`, `scripts/start-local.sh`, `scripts/stop-local.sh`, `scripts/check-local.sh`.
- Added Playwright real-browser E2E suite (`frontend/tests/e2e.spec.ts`) and verified all 11 routes, exports, roles, themes, and 5 responsive viewports with screenshots in `docs/screenshots/`.

## [1.0.0-phase1] - 2026-12-28
### Added
- Initial Phase 1 Django + DRF backend, Next.js 16 frontend, RBAC, audit logging, exports, and documentation.
