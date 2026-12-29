# Attendance Management Guide

- **Route**: `/employees/attendance` (`Employee Management -> Attendance`).
- **Permissions**: `can_manage_attendance` (entry/import) and `can_verify_attendance` (verify/reject).
- **Formula**: `Present Days / Eligible Working Days * 100` (e.g., `228 / 240` renders as `228 (95%)` in the Unit-wise report).
- **Safeguards**: Prevents negative days, `present_days > eligible_working_days`, division by zero, and duplicate `(employee, year, month)` entries.
- **Bulk Import**: Download `Employee_Attendance_Import_Template.xlsx` or `.csv` and upload via `/api/v1/employees/attendance/import/`.
