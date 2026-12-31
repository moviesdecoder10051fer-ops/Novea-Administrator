# Report Field Mapping

## Report 04–06 — Employee, Student & HR Reports (Phase 1.8.8 Unified Toolbar & Spacious Default)
- **All 6 Report Routes** (`/reports/employees`, `/reports/students`, `/reports/employees/unit-wise`, `/reports/employees/nmc-faculty`, `/reports/employees/annexure-a`, `/reports/hr`) share `UnifiedReportToolbar` (`Search`, `Filters` popover with `From Date`/`To Date` and report-specific filters, `Reset`, `Refresh`, `Columns` with `Spacious`/`Comfortable`/`Compact` density, `Export` with `xlsx`/`pdf`/`csv`/`docx`, `Print`) and `ReportPaginationFooter` (server-side pagination, default `30` per page).
- **Student Report Batch vs Study Year**: `Batch` (`2023–2026`, `2025–2028`), `Current Study Year` (`Year 1`..`Year 5` / `Completed`), and `Current Academic Year` (`2026–2027`) are stored and exported as separate columns.

## Report 01 — Unit-wise (`Unit-wise faculty and Senior Resident details:`)
- **A (`Sr. No.`)**: Continuous serial number after sorting (`Department -> Unit -> Designation Priority -> Position Joining -> Name -> Employee ID`).
- **B (`Designation`)**: `Employee.designation.title` (or historical `EmployeePromotionHistory` on `as_of_date`).
- **C (`Name`)**: `salutation` + `full_name` (duplicate `Dr.` prevented).
- **D (`Joining date`)**: `Employee.date_of_joining` (`DD.MM.YYYY`).
- **E (`Relieved/ Retired / working`)**: `Working`, `Relieved`, or `Retired`.
- **F (`Relieving Date/ Retirement Date`)**: `relieving_date` / `retirement_date` / `employment_end_date` (`DD.MM.YYYY`, blank if working).
- **G (`Attendance ...`)**: `EmployeeAttendance.display_summary` (`228 (95%)`, blank if missing).
- **H (`Phone No.`)**: `Employee.contact_number` (text `@` format preserving leading zeros).
- **I (`E-mail`)**: `Employee.email`.
- **J (`Signature`)**: Always blank.

## Report 02 — NMC Faculty (`LIST OF FULLTIME FACULTIES WORKING AS PER NMC`)
- **A (`SL.NO`)**: Continuous serial number.
- **B (`FACULTY NAME`)**: Uppercase salutation + full name.
- **C (`AEBAS ATTENDANCE ID`)**: Encrypted `EmployeeDeclarationProfile.aebas_id` (text `@` format; masked unless `can_view_report_sensitive_ids` or Admin).
- **D (`MEDICAL COUNCIL REGISTRATION NUMBER`)**: `Employee.medical_council_reg_no` or first `EmployeeQualification.reg_no`.
- **E (`QUALIFICATION`)**: `EmployeeQualification` summary or `Employee.qualification`.
- **F (`DEPARTMENT`)**: Uppercase `Department.name`.
- **G (`DESIGNATION`)**: Uppercase `Designation.title`.
- **H (`NATURE OF EMPLOYMENT`)**: Uppercase `nature_of_employment` / `employment_type`.
- **I (`TOTAL TEACHING EXP. (IN YEARS)`)**: Completed calendar years from non-overlapping union of eligible teaching intervals (`X YEARS`, `1 YEAR`, or `NIL`).

## Report 03 — Annexure A (`ANNEXURE - A`)
- **A (`Sr.No.`)**: Continuous serial number.
- **B (`Name`)**: Salutation + full name.
- **C (`Designation`)**: Effective `Designation.title` on `as_of_date`.
- **D (`AEBAS ID`)**: Encrypted `aebas_id` (text `@` format).
- **E (`Date of Joining in current Position`)**: `current_position_joining_date` (or historical promotion `effective_date`).
- **F (`Date of Joining in present college`)**: Original `Employee.date_of_joining` (never overwritten on promotion).
- **G (`Fulfilling criteria as per NMC TEQ`)**: `Yes`, `No`, `Pending Verification`, or `Not Applicable`.
- **H (`Signature`)**: Always blank.
