# User Guide

## Daily Workflow ("Enter data once. Reuse it everywhere.")
1. **Sign In**: Navigate to `http://localhost:3000/login` and enter your institutional username/email and password.
2. **Dashboard (`/dashboard`)**: View live headcount KPIs, department/course charts, quick search, and recent activity.
3. **Employee Management**:
   - **Add Employee (`/employees/entry`)**: Enter Personal and Employment details. Leave Employee ID blank for automatic `EMP-YYYY-XXXX` generation.
   - **Employee Management (`/employees`)**: Search, filter, sort, resize columns, toggle **Columns** (and **Save** preferences), **Import** bulk `.xlsx`/`.csv` files (with template download, column mapping, preview, duplicate handling, and downloadable error report), **Export** to Excel/PDF/CSV, or **Print**.
   - **Employee Report (`/employees/reports`)**: Search and select employees, preview the A4 institutional report, and click **Print Report** or **Download PDF**.
   - **Declarations (`/employees/declarations`)**: Authorized users (`Administrator` or `Operator` with declaration permission) can select an employee, review completeness & missing fields, pick `Faculty`, `Faculty / SR / Tutor`, `Resident (SR)`, or `All Three Forms Combined`, preview the A4 PDF (draft or approved), and print/download. Additional declaration fields (qualifications, teaching experience, inspections, teaching sessions, salary years, and encrypted IDs including AEBAS ID) are edited inside the 6-step **Add/Edit Employee** wizard and **Faculty Declaration Details** panel.
4. **HR Management & Public `/apply`**:
   - **Public Portal (`/apply`)**: Candidates submit multi-step applications, upload resume/photo/certificates, receive a reference number (`APP-YYYY-XXXXXX`) + tracking token, and can track or update contact/address while under review.
   - **HR Pipeline (`/hr`, `/hr/jobs`, `/hr/applications`, `/hr/interviews`, `/hr/onboarding`, `/hr/reports`)**: Authorized HR staff screen applications, schedule & evaluate interviews, issue/accept offers, verify onboarding documents, record encrypted AEBAS/HPR/ABHA/PAN/Aadhaar IDs, confirm joining, and atomically **Convert to Employee**.
5. **Student Management**:
   - **Add Student (`/students/joining`)**: Enter student and academic details. Leading zeros on Registration Numbers (e.g., `0025PG00001`) are preserved.
   - **Student Management (`/students`)**: Full search, filtering, column visibility persistence, bulk **Import**, **Export**, and **Print**.
   - **Student Report (`/students/reports`)**: Search and select students, preview the A4 institutional report, and click **Print Report** or **Download PDF**.
5. **Settings (`/settings`)**: Administrators can configure institution branding, manage users/roles/password resets, customize report headers/signatures, and create/restore SHA-256 verified backups.
