# REST API Documentation (`/api/v1/`)

All endpoints (except `/health/`, `/branding/`, `/auth/csrf/`, and `/auth/login/`) require an authenticated Django session cookie. State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require `X-CSRFToken`.

## Authentication (`/api/v1/auth/`)
- `GET /api/v1/auth/csrf/` — Issue CSRF cookie & token.
- `POST /api/v1/auth/login/` — Authenticate with `username` (or email) & `password`. Rate-limited (`10/minute`, locks account for 15 min after 5 failures).
- `POST /api/v1/auth/logout/` — End session & log audit event.
- `GET /api/v1/auth/me/` — Current authenticated user profile.
- `POST /api/v1/auth/change-password/` — Update own password.

## Core & Dashboard
- `GET /api/v1/health/` — Service health check.
- `GET /api/v1/branding/` — Public institution name, short name, logo URL, version.
- `GET /api/v1/dashboard/` — Live KPIs, distributions, monthly joining trends, recent records & audit activity.
- `GET|PATCH /api/v1/settings/` — Institution & report settings (`PATCH` Admin only).
- `GET|PUT /api/v1/preferences/<table_key>/` — Per-user column visibility & page size (`employees` or `pg_students`).
- `GET /api/v1/auto-trigger/` — Phase 1 disabled status (`POST`/`PATCH` return `403`).

## Master Data & Administration
- `GET|POST|PATCH|DELETE /api/v1/departments/` (Write: Admin)
- `GET|POST|PATCH|DELETE /api/v1/designations/` (Write: Admin)
- `GET|POST|PATCH|DELETE /api/v1/courses/` (Write: Admin)
- `GET|POST|PATCH|DELETE /api/v1/academic-years/` (Write: Admin)
- `GET|POST|PATCH /api/v1/users/` + `POST /api/v1/users/<id>/reset-password/` (Admin only)
- `GET /api/v1/audit-logs/` (Admin only)
- `GET /api/v1/backups/`, `POST /api/v1/backups/create-backup/`, `POST /api/v1/backups/<id>/restore/` (Admin only)

## Employees & PG Students
- `GET|POST /api/v1/employees/` & `GET|PATCH|DELETE /api/v1/employees/<id>/` & `POST /api/v1/employees/<id>/archive/`
- `GET|POST /api/v1/students/` & `GET|PATCH|DELETE /api/v1/students/<id>/` & `POST /api/v1/students/<id>/archive/`
- Query params: `search`, `page`, `page_size`, `ordering`, `department`, `designation`, `employment_status`, `academic_year`, `course`, `student_status`, `joining_from`, `joining_to`.

## Reports, Exports & Bulk Imports
- `GET /api/v1/reports/employees/` & `GET /api/v1/reports/students/`
- `GET /api/v1/reports/templates/`
- `POST /api/v1/exports/employees/` & `POST /api/v1/exports/students/`
  - Body: `{ format: "xlsx"|"pdf"|"csv", scope: "filtered"|"selected"|"page"|"all", selected_ids: [], columns: [], orientation: "portrait"|"landscape", report_title: "..." }`
- `GET /api/v1/exports/history/`
- `GET /api/v1/imports/<module>/template/?file_format=xlsx|csv` — Download formatted import template (`employees` or `students`).
- `POST /api/v1/imports/<module>/preview/` — Upload `.xlsx`/`.csv` (max 5 MB, 2,000 rows, macros disabled), validate rows, detect duplicates, return preview.
- `POST /api/v1/imports/<module>/commit/` — Commit validated rows atomically with `duplicate_mode`: `"skip" | "update" | "cancel"`.
- `POST /api/v1/imports/error-report/` — Download CSV error report for invalid/failed rows.

## Employee Declarations (`/api/v1/declarations/`)
All declaration endpoints require `Administrator` or `Data Entry Operator` with `can_view_sensitive_declarations=True`.
- `GET /api/v1/declarations/templates/` — List declaration template configs & approval status.
- `POST /api/v1/declarations/templates/<form_id>/approve/` — Approve or revert a template to draft (`Admin` only).
- `GET|PUT /api/v1/declarations/employees/<employee_id>/profile/` — Read/update normalized declaration profile, nested repeatable rows, and encrypted sensitive IDs/salary.
- `POST|GET|DELETE /api/v1/declarations/employees/<employee_id>/photo/` — Private PNG/JPEG photo upload/retrieval (`Cache-Control: no-store`, no public `/media/` route).
- `GET /api/v1/declarations/employees/<employee_id>/completeness/` — Completeness score, missing fields, suggested form, VMCH service, and non-overlapping teaching experience.
- `POST /api/v1/declarations/render/` — Render private A4 PDF (`faculty`, `faculty_sr_tutor`, `resident_sr`, or `all_combined`) with `draft_mode`, `academic_year`, `financial_year`, `as_of_date`, and `download` flag.
- `GET /api/v1/declarations/import-template/?template_type=master|qualifications|experience|academic` — Download non-sensitive Excel/CSV import templates.
- `POST /api/v1/declarations/import-preview/` & `POST /api/v1/declarations/import-commit/` — Preview & atomically import non-sensitive declaration profiles (blank cells never overwrite populated fields).

## HR Management & Public Recruitment (`/api/v1/recruitment/`)
- `GET /api/v1/recruitment/public/meta/` & `POST /api/v1/recruitment/public/apply/` — Public job openings, departments, designations, and rate-limited/honeypot-protected application submission.
- `GET|PATCH /api/v1/recruitment/public/track/?reference=...&token=...` — Time-limited candidate tracking and contact/address correction.
- `GET /api/v1/recruitment/dashboard/` & `GET /api/v1/recruitment/reports/` — HR pipeline KPIs & reports (`CanViewAnyHR`).
- `GET|PATCH /api/v1/recruitment/settings/` & `GET|POST|PATCH /api/v1/recruitment/jobs/` — Recruitment settings & job openings (`CanAdminRecruitment` write).
- `GET /api/v1/recruitment/applications/`, `GET|PATCH /api/v1/recruitment/applications/<id>/`, `POST .../status/` — Screening, restricted HR notes, and controlled status transitions (`CanScreenApplications`).
- `GET /api/v1/recruitment/interviews/`, `POST .../applications/<id>/interviews/`, `POST .../interviews/<id>/evaluate/` — Interview scheduling & evaluations (`CanEvaluateInterviews`).
- `POST /api/v1/recruitment/applications/<id>/offer/`, `GET|PUT .../onboarding/`, `POST .../documents/<id>/verify/`, `GET .../documents/<id>/download/` — Offer, private document verification, and encrypted onboarding (`CanVerifyOnboarding`).
- `GET .../conversion-preview/` & `POST .../convert/` — Atomic `Convert to Employee` (`CanConvertApplicants`), transferring candidate, qualifications, experience, encrypted IDs, and private documents.
