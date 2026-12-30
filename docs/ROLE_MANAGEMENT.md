# VMCH Role Management

## Built-in Roles (10)
- `developer`: Full platform security (`can_manage_security`), master data, and system administration.
- `administrator`: Full institutional administration (excludes Developer Console security/role editing unless explicitly granted `can_manage_security`).
- `hr_manager`: Full recruitment pipeline, screening, interviews, offers, onboarding, and applicant conversion.
- `hr_executive`: Screening, interview scheduling, and onboarding verification.
- `data_entry_operator`: Employee and student entry, editing, listings, and permitted exports.
- `department_head`: Department-scoped employee/attendance/faculty report review.
- `attendance_operator`: Attendance recording and monthly eligibility summaries.
- `report_manager`: Employee, student, HR, and NMC faculty reports & exports.
- `auditor`: Read-only audit log and report inspection.
- `viewer`: Read-only dashboard and permitted listings.

Custom roles can be created or duplicated from any existing role in Developer Console → `04. Role Management`. System-critical roles and roles with active assigned users cannot be deleted or deactivated without reassignment.
