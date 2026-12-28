# Changelog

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
