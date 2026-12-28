# User Guide

## Daily Workflow ("Enter data once. Reuse it everywhere.")
1. **Sign In**: Navigate to `http://localhost:3000/login` and enter your institutional username/email and password.
2. **Dashboard (`/dashboard`)**: View live headcount KPIs, department/course charts, quick search, and recent activity.
3. **Employee Management**:
   - **Add Employee (`/employees/entry`)**: Enter Personal and Employment details. Leave Employee ID blank for automatic `EMP-YYYY-XXXX` generation.
   - **Employee Management (`/employees`)**: Search, filter, sort, resize columns, toggle **Columns** (and **Save** preferences), **Import** bulk `.xlsx`/`.csv` files (with template download, column mapping, preview, duplicate handling, and downloadable error report), **Export** to Excel/PDF/CSV, or **Print**.
   - **Employee Report (`/employees/reports`)**: Search and select employees, preview the A4 institutional report, and click **Print Report** or **Download PDF**.
4. **Student Management**:
   - **Add Student (`/students/joining`)**: Enter student and academic details. Leading zeros on Registration Numbers (e.g., `0025PG00001`) are preserved.
   - **Student Management (`/students`)**: Full search, filtering, column visibility persistence, bulk **Import**, **Export**, and **Print**.
   - **Student Report (`/students/reports`)**: Search and select students, preview the A4 institutional report, and click **Print Report** or **Download PDF**.
5. **Settings (`/settings`)**: Administrators can configure institution branding, manage users/roles/password resets, customize report headers/signatures, and create/restore SHA-256 verified backups.
