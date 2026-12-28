import csv
import io
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from core.models import AcademicYear, Course, Department, Designation, DeveloperConfig
from employees.models import Employee
from students.models import PGStudent
from .exporters import sanitize_csv_cell

MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMPORT_ROWS = 2000

EMPLOYEE_IMPORT_FIELDS = [
    ("employee_id", "Employee ID (Optional - auto if blank)", False),
    ("full_name", "Full Name", True),
    ("date_of_birth", "Date of Birth (YYYY-MM-DD)", True),
    ("gender", "Gender (Male/Female/Other - Optional)", False),
    ("contact_number", "Contact Number (Optional)", False),
    ("email", "Email (Optional)", False),
    ("address", "Address (Optional)", False),
    ("department", "Department (Name or Code)", True),
    ("designation", "Designation (Title or Code)", True),
    ("employee_category", "Category (Teaching/Non-Teaching/Technical/Administrative/Support)", False),
    ("date_of_joining", "Date of Joining (YYYY-MM-DD)", True),
    ("employment_type", "Employment Type (Permanent/Contractual/Visiting/Probation/Temporary)", False),
    ("employment_status", "Employment Status (Active/Draft/Inactive/On Leave/Resigned/Retired)", False),
    ("qualification", "Qualification (Optional)", False),
    ("experience_years", "Experience Years", False),
    ("remarks", "Remarks", False),
]

STUDENT_IMPORT_FIELDS = [
    ("student_id", "Student ID (Optional - auto if blank)", False),
    ("registration_number", "Registration Number", True),
    ("admission_number", "Admission Number", True),
    ("full_name", "Full Name", True),
    ("date_of_birth", "Date of Birth (YYYY-MM-DD)", True),
    ("gender", "Gender (Male/Female/Other)", True),
    ("contact_number", "Contact Number", True),
    ("email", "Email", True),
    ("address", "Address", True),
    ("academic_year", "Academic Year (e.g. 2025-2026)", True),
    ("course", "Course / Programme (Name or Code)", True),
    ("department", "Department (Name or Code)", True),
    ("specialization", "Specialization", False),
    ("date_of_joining", "Date of Joining (YYYY-MM-DD)", True),
    ("previous_qualification", "Previous Qualification", True),
    ("previous_institution", "Previous Institution", True),
    ("admission_status", "Admission Status (Confirmed/Provisional/Pending/Cancelled)", False),
    ("student_status", "Student Status (Active/Completed/Discontinued/On Leave)", False),
    ("remarks", "Remarks", False),
]


def _normalize_header(h: str) -> str:
    return "".join(ch.lower() if ch.isalnum() else "_" for ch in str(h or "")).strip("_")


def suggest_mapping(headers: list[str], module: str) -> dict[str, str]:
    fields = EMPLOYEE_IMPORT_FIELDS if module == "employees" else STUDENT_IMPORT_FIELDS
    field_keys = {k for k, _, _ in fields}
    aliases = {
        "emp_id": "employee_id",
        "employee_id": "employee_id",
        "name": "full_name",
        "full_name": "full_name",
        "dob": "date_of_birth",
        "date_of_birth": "date_of_birth",
        "gender": "gender",
        "phone": "contact_number",
        "mobile": "contact_number",
        "contact": "contact_number",
        "contact_number": "contact_number",
        "email": "email",
        "email_address": "email",
        "address": "address",
        "department": "department",
        "dept": "department",
        "designation": "designation",
        "category": "employee_category",
        "employee_category": "employee_category",
        "doj": "date_of_joining",
        "joining_date": "date_of_joining",
        "date_of_joining": "date_of_joining",
        "employment_type": "employment_type",
        "type": "employment_type",
        "employment_status": "employment_status",
        "status": "employment_status" if module == "employees" else "student_status",
        "qualification": "qualification",
        "experience": "experience_years",
        "experience_years": "experience_years",
        "remarks": "remarks",
        "student_id": "student_id",
        "reg_no": "registration_number",
        "registration_no": "registration_number",
        "registration_number": "registration_number",
        "admission_no": "admission_number",
        "admission_number": "admission_number",
        "academic_year": "academic_year",
        "ay": "academic_year",
        "course": "course",
        "programme": "course",
        "specialization": "specialization",
        "previous_qualification": "previous_qualification",
        "previous_institution": "previous_institution",
        "admission_status": "admission_status",
        "student_status": "student_status",
    }
    mapping: dict[str, str] = {}
    for h in headers:
        norm = _normalize_header(h)
        if norm in aliases:
            mapping[h] = aliases[norm]
        else:
            for fk in field_keys:
                if norm.startswith(fk):
                    mapping[h] = fk
                    break
    return mapping


def parse_uploaded_file(uploaded_file) -> tuple[list[str], list[dict[str, str]]]:
    if uploaded_file.size > MAX_IMPORT_FILE_BYTES:
        raise ValueError("File exceeds maximum allowed size of 5 MB.")

    name = (uploaded_file.name or "").lower()
    raw = uploaded_file.read()

    if name.endswith(".csv"):
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        reader = csv.reader(io.StringIO(text))
        all_rows = list(reader)
        if not all_rows:
            raise ValueError("CSV file is empty.")
        headers = [str(c).strip() for c in all_rows[0] if str(c).strip()]
        if not headers:
            raise ValueError("CSV header row is empty.")
        data_rows = []
        for r in all_rows[1 : MAX_IMPORT_ROWS + 1]:
            if not any(str(c).strip() for c in r):
                continue
            row_dict = {
                headers[idx]: str(r[idx]).strip() if idx < len(r) else ""
                for idx in range(len(headers))
            }
            data_rows.append(row_dict)
        if len(all_rows) - 1 > MAX_IMPORT_ROWS:
            raise ValueError(f"File exceeds maximum row limit of {MAX_IMPORT_ROWS} rows.")
        return headers, data_rows

    if name.endswith(".xlsx"):
        wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
        ws = wb.active
        iter_rows = ws.iter_rows(values_only=True)
        try:
            raw_headers = next(iter_rows)
        except StopIteration:
            raise ValueError("Excel workbook is empty.")
        headers = [str(c).strip() if c is not None else "" for c in raw_headers]
        while headers and not headers[-1]:
            headers.pop()
        if not headers:
            raise ValueError("Excel header row is empty.")
        data_rows = []
        for r in iter_rows:
            if len(data_rows) >= MAX_IMPORT_ROWS:
                raise ValueError(f"File exceeds maximum row limit of {MAX_IMPORT_ROWS} rows.")
            if not any(c is not None and str(c).strip() != "" for c in r):
                continue
            row_dict = {}
            for idx, h in enumerate(headers):
                if not h:
                    continue
                val = r[idx] if idx < len(r) else ""
                if isinstance(val, datetime):
                    row_dict[h] = val.strftime("%Y-%m-%d")
                elif isinstance(val, date):
                    row_dict[h] = val.strftime("%Y-%m-%d")
                elif val is None:
                    row_dict[h] = ""
                else:
                    row_dict[h] = str(val).strip()
            data_rows.append(row_dict)
        wb.close()
        return [h for h in headers if h], data_rows

    raise ValueError("Unsupported file format. Only .xlsx and .csv files are permitted.")


def _parse_date(val: str) -> date | None:
    s = (val or "").strip()
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def validate_employee_rows(raw_rows: list[dict[str, str]], mapping: dict[str, str]) -> dict:
    depts = {d.name.lower(): d for d in Department.objects.all()}
    depts.update({d.code.lower(): d for d in Department.objects.all()})
    desigs = {d.title.lower(): d for d in Designation.objects.all()}
    desigs.update({d.code.lower(): d for d in Designation.objects.all()})

    existing_ids = set(Employee.objects.values_list("employee_id", flat=True))
    existing_emails = {
        e.lower() for e in Employee.objects.exclude(email__isnull=True).values_list("email", flat=True) if e
    }
    field_cfg = DeveloperConfig.get_config("form_field_config")
    required_fields = set(
        field_cfg.get("employee_required_fields")
        or ["full_name", "date_of_birth", "department", "designation", "date_of_joining"]
    )
    required_fields.update({"full_name", "date_of_birth", "department", "designation", "date_of_joining"})
    seen_emails: set[str] = set()
    seen_ids: set[str] = set()

    results = []
    valid_count = invalid_count = duplicate_count = 0

    for idx, raw in enumerate(raw_rows, start=2):
        mapped = {}
        for src_col, target_field in mapping.items():
            if target_field:
                mapped[target_field] = (raw.get(src_col) or "").strip()

        errors = []
        for req in sorted(required_fields):
            if not mapped.get(req):
                errors.append(f"Missing required field: {req}")

        dob = _parse_date(mapped.get("date_of_birth", ""))
        doj = _parse_date(mapped.get("date_of_joining", ""))
        if mapped.get("date_of_birth") and not dob:
            errors.append("Invalid date_of_birth (expected YYYY-MM-DD)")
        if mapped.get("date_of_joining") and not doj:
            errors.append("Invalid date_of_joining (expected YYYY-MM-DD)")
        if dob and dob >= date.today():
            errors.append("date_of_birth must be in the past")
        if dob and doj and doj <= dob:
            errors.append("date_of_joining must be after date_of_birth")

        gender = mapped.get("gender", "").title()
        if gender and gender not in ("Male", "Female", "Other"):
            errors.append("gender must be Male, Female, or Other")

        dept_val = mapped.get("department", "").lower()
        dept_obj = depts.get(dept_val)
        if dept_val and not dept_obj:
            errors.append(f"Unknown department: {mapped.get('department')}")

        desig_val = mapped.get("designation", "").lower()
        desig_obj = desigs.get(desig_val)
        if desig_val and not desig_obj:
            errors.append(f"Unknown designation: {mapped.get('designation')}")

        exp_val = mapped.get("experience_years") or "0"
        try:
            Decimal(exp_val)
        except InvalidOperation:
            errors.append("experience_years must be numeric")

        emp_id = mapped.get("employee_id", "")
        email = mapped.get("email", "").lower()
        dup_match = None
        if emp_id and (emp_id in existing_ids or emp_id in seen_ids):
            dup_match = f"employee_id:{emp_id}"
        elif email and (email in existing_emails or email in seen_emails):
            dup_match = f"email:{email}"

        if emp_id:
            seen_ids.add(emp_id)
        if email:
            seen_emails.add(email)

        if errors:
            status_str = "invalid"
            invalid_count += 1
        elif dup_match:
            status_str = "duplicate"
            duplicate_count += 1
        else:
            status_str = "valid"
            valid_count += 1

        results.append({
            "row_num": idx,
            "status": status_str,
            "errors": errors,
            "duplicate_match": dup_match,
            "data": {
                "employee_id": emp_id,
                "full_name": mapped.get("full_name", ""),
                "date_of_birth": dob.isoformat() if dob else mapped.get("date_of_birth", ""),
                "gender": gender or "",
                "contact_number": mapped.get("contact_number", ""),
                "email": mapped.get("email") or None,
                "address": mapped.get("address", ""),
                "department": dept_obj.id if dept_obj else None,
                "department_label": dept_obj.name if dept_obj else mapped.get("department", ""),
                "designation": desig_obj.id if desig_obj else None,
                "designation_label": desig_obj.title if desig_obj else mapped.get("designation", ""),
                "employee_category": mapped.get("employee_category") or "Teaching",
                "date_of_joining": doj.isoformat() if doj else mapped.get("date_of_joining", ""),
                "employment_type": mapped.get("employment_type") or "Permanent",
                "employment_status": mapped.get("employment_status") or "Active",
                "qualification": mapped.get("qualification", ""),
                "experience_years": exp_val,
                "remarks": mapped.get("remarks", ""),
            },
        })

    return {
        "total_rows": len(results),
        "valid_count": valid_count,
        "invalid_count": invalid_count,
        "duplicate_count": duplicate_count,
        "rows": results,
    }


def validate_student_rows(raw_rows: list[dict[str, str]], mapping: dict[str, str]) -> dict:
    depts = {d.name.lower(): d for d in Department.objects.all()}
    depts.update({d.code.lower(): d for d in Department.objects.all()})
    courses = {c.name.lower(): c for c in Course.objects.all()}
    courses.update({c.code.lower(): c for c in Course.objects.all()})
    ays = {a.label.lower(): a for a in AcademicYear.objects.all()}

    existing_ids = set(PGStudent.objects.values_list("student_id", flat=True))
    existing_regs = set(PGStudent.objects.values_list("registration_number", flat=True))
    existing_adms = set(PGStudent.objects.values_list("admission_number", flat=True))
    existing_emails = {e.lower() for e in PGStudent.objects.values_list("email", flat=True)}

    seen_ids: set[str] = set()
    seen_regs: set[str] = set()
    seen_adms: set[str] = set()
    seen_emails: set[str] = set()

    results = []
    valid_count = invalid_count = duplicate_count = 0

    for idx, raw in enumerate(raw_rows, start=2):
        mapped = {}
        for src_col, target_field in mapping.items():
            if target_field:
                mapped[target_field] = (raw.get(src_col) or "").strip()

        errors = []
        for req in ("registration_number", "admission_number", "full_name", "date_of_birth", "gender", "contact_number", "email", "address", "academic_year", "course", "department", "date_of_joining", "previous_qualification", "previous_institution"):
            if not mapped.get(req):
                errors.append(f"Missing required field: {req}")

        dob = _parse_date(mapped.get("date_of_birth", ""))
        doj = _parse_date(mapped.get("date_of_joining", ""))
        if mapped.get("date_of_birth") and not dob:
            errors.append("Invalid date_of_birth (expected YYYY-MM-DD)")
        if mapped.get("date_of_joining") and not doj:
            errors.append("Invalid date_of_joining (expected YYYY-MM-DD)")
        if dob and dob >= date.today():
            errors.append("date_of_birth must be in the past")
        if dob and doj and doj <= dob:
            errors.append("date_of_joining must be after date_of_birth")

        gender = mapped.get("gender", "").title()
        if gender and gender not in ("Male", "Female", "Other"):
            errors.append("gender must be Male, Female, or Other")

        ay_obj = ays.get(mapped.get("academic_year", "").lower())
        if mapped.get("academic_year") and not ay_obj:
            errors.append(f"Unknown academic_year: {mapped.get('academic_year')}")

        course_obj = courses.get(mapped.get("course", "").lower())
        if mapped.get("course") and not course_obj:
            errors.append(f"Unknown course: {mapped.get('course')}")

        dept_obj = depts.get(mapped.get("department", "").lower())
        if mapped.get("department") and not dept_obj:
            errors.append(f"Unknown department: {mapped.get('department')}")

        stu_id = mapped.get("student_id", "")
        reg_no = mapped.get("registration_number", "")
        adm_no = mapped.get("admission_number", "")
        email = mapped.get("email", "").lower()

        dup_match = None
        if stu_id and (stu_id in existing_ids or stu_id in seen_ids):
            dup_match = f"student_id:{stu_id}"
        elif reg_no and (reg_no in existing_regs or reg_no in seen_regs):
            dup_match = f"registration_number:{reg_no}"
        elif adm_no and (adm_no in existing_adms or adm_no in seen_adms):
            dup_match = f"admission_number:{adm_no}"
        elif email and (email in existing_emails or email in seen_emails):
            dup_match = f"email:{email}"

        if stu_id:
            seen_ids.add(stu_id)
        if reg_no:
            seen_regs.add(reg_no)
        if adm_no:
            seen_adms.add(adm_no)
        if email:
            seen_emails.add(email)

        if errors:
            status_str = "invalid"
            invalid_count += 1
        elif dup_match:
            status_str = "duplicate"
            duplicate_count += 1
        else:
            status_str = "valid"
            valid_count += 1

        results.append({
            "row_num": idx,
            "status": status_str,
            "errors": errors,
            "duplicate_match": dup_match,
            "data": {
                "student_id": stu_id,
                "registration_number": reg_no,
                "admission_number": adm_no,
                "full_name": mapped.get("full_name", ""),
                "date_of_birth": dob.isoformat() if dob else mapped.get("date_of_birth", ""),
                "gender": gender or "",
                "contact_number": mapped.get("contact_number", ""),
                "email": mapped.get("email") or None,
                "address": mapped.get("address", ""),
                "academic_year": ay_obj.id if ay_obj else None,
                "academic_year_label": ay_obj.label if ay_obj else mapped.get("academic_year", ""),
                "course": course_obj.id if course_obj else None,
                "course_label": course_obj.name if course_obj else mapped.get("course", ""),
                "department": dept_obj.id if dept_obj else None,
                "department_label": dept_obj.name if dept_obj else mapped.get("department", ""),
                "specialization": mapped.get("specialization", ""),
                "date_of_joining": doj.isoformat() if doj else mapped.get("date_of_joining", ""),
                "previous_qualification": mapped.get("previous_qualification", ""),
                "previous_institution": mapped.get("previous_institution", ""),
                "admission_status": mapped.get("admission_status") or "Confirmed",
                "student_status": mapped.get("student_status") or "Active",
                "remarks": mapped.get("remarks", ""),
            },
        })

    return {
        "total_rows": len(results),
        "valid_count": valid_count,
        "invalid_count": invalid_count,
        "duplicate_count": duplicate_count,
        "rows": results,
    }


def build_import_template(module: str, fmt: str = "xlsx", mode: str = "sample") -> bytes:
    if module == "employees":
        sheet_name = "Employees"
        headers = [
            "employee_id", "full_name", "date_of_birth", "gender", "contact_number",
            "email", "address", "department", "designation", "employee_category",
            "date_of_joining", "employment_type", "employment_status", "qualification",
            "remarks",
        ]
        samples = [
            [
                "EMP-2025-9001", "Dr. Sample Faculty One", "1985-05-15", "Female", "0900009001",
                "sample.emp1@demo.local", "Campus Block A", "General Medicine", "Professor",
                "Teaching", "2022-06-15", "Permanent", "Active", "MD", "Synthetic sample row",
            ],
            [
                "", "Sample Staff Two", "1990-11-20", "Male", "0900009002",
                "sample.emp2@demo.local", "Campus Block B", "Administration", "Administrative Officer",
                "Administrative", "2024-01-10", "Permanent", "Active", "MBA", "Leave employee_id blank for auto-ID",
            ],
        ]
        required_notes = [
            ("employee_id", "Optional — leave blank to auto-generate (EMP-YYYY-XXXX). Leading zeros preserved."),
            ("full_name", "Required — full name of employee."),
            ("date_of_birth", "Required — YYYY-MM-DD format."),
            ("gender", "Required — Male, Female, or Other."),
            ("contact_number", "Required — phone number (text formatted to preserve leading zeros)."),
            ("email", "Required — unique institutional or contact email."),
            ("address", "Required — residential address."),
            ("department", "Required — exact Department name or code from system master list."),
            ("designation", "Required — exact Designation title or code from system master list."),
            ("date_of_joining", "Required — YYYY-MM-DD format. Experience is calculated automatically by the system."),
            ("qualification", "Required — highest qualification."),
        ]
    else:
        sheet_name = "Students"
        headers = [
            "student_id", "registration_number", "admission_number", "full_name",
            "date_of_birth", "gender", "contact_number", "email", "address",
            "academic_year", "course", "department", "specialization",
            "date_of_joining", "previous_qualification", "previous_institution",
            "admission_status", "student_status", "remarks",
        ]
        samples = [
            [
                "STU-2025-9001", "0025STU09001", "ADM-2025-09001", "Sample Student One",
                "1999-04-20", "Male", "0800009001", "sample.stu1@demo.local", "Hostel Block B",
                "2025-2026", "MD General Medicine", "General Medicine", "General Track",
                "2025-08-01", "MBBS", "Demo Medical College", "Confirmed", "Active", "Synthetic sample row",
            ],
            [
                "", "0025STU09002", "ADM-2025-09002", "Sample Student Two",
                "2000-09-12", "Female", "0800009002", "sample.stu2@demo.local", "Hostel Block C",
                "2025-2026", "MS General Surgery", "General Surgery", "Surgical Track",
                "2025-08-05", "MBBS", "Demo Medical College", "Confirmed", "Active", "Current academic year is auto-calculated",
            ],
        ]
        required_notes = [
            ("student_id", "Optional — leave blank to auto-generate. Leading zeros preserved."),
            ("registration_number", "Required — unique registration number (leading zeros preserved)."),
            ("admission_number", "Required — unique admission number."),
            ("full_name", "Required — student full name."),
            ("date_of_birth", "Required — YYYY-MM-DD format."),
            ("gender", "Required — Male, Female, or Other."),
            ("contact_number", "Required — phone number."),
            ("email", "Required — unique email address."),
            ("address", "Required — residential/hostel address."),
            ("academic_year", "Required — e.g. 2025-2026. Study year is calculated automatically."),
            ("course", "Required — exact Course name or code."),
            ("department", "Required — exact Department name or code."),
            ("date_of_joining", "Required — YYYY-MM-DD format."),
            ("previous_qualification", "Required — e.g. MBBS, B.Sc."),
            ("previous_institution", "Required — previous institution name."),
        ]

    if fmt == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        if mode != "blank":
            for s in samples:
                writer.writerow([sanitize_csv_cell(v) for v in s])
        return buf.getvalue().encode("utf-8-sig")

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name
    ws.append(headers)
    if mode != "blank":
        for s in samples:
            ws.append(s)

    fill = PatternFill(start_color="153E75", end_color="153E75", fill_type="solid")
    font = Font(bold=True, color="FFFFFF")
    for idx in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=idx)
        c.fill = fill
        c.font = font
        ws.column_dimensions[get_column_letter(idx)].width = max(18, len(headers[idx - 1]) + 4)

    # Preserve leading zeros & date formats
    text_cols = {1, 5} if module == "employees" else {1, 2, 3, 7}
    date_cols = {3, 11} if module == "employees" else {5, 14}
    max_data_row = max(20, len(samples) + 1)
    for r in range(2, max_data_row + 1):
        for c_idx in text_cols:
            ws.cell(row=r, column=c_idx).number_format = "@"
        for c_idx in date_cols:
            ws.cell(row=r, column=c_idx).number_format = "yyyy-mm-dd"

    # Dropdown validations for master data
    depts = list(Department.objects.filter(is_active=True).values_list("name", flat=True)[:25])
    gender_dv = DataValidation(type="list", formula1='"Male,Female,Other"', allow_blank=True)
    ws.add_data_validation(gender_dv)
    gender_dv.add(f"{'D' if module == 'employees' else 'F'}2:{'D' if module == 'employees' else 'F'}500")

    if depts:
        dept_formula = '"' + ",".join(d.replace('"', "") for d in depts)[:250] + '"'
        dept_dv = DataValidation(type="list", formula1=dept_formula, allow_blank=True)
        ws.add_data_validation(dept_dv)
        dept_col = "H" if module == "employees" else "L"
        dept_dv.add(f"{dept_col}2:{dept_col}500")

    ws.freeze_panes = "A2"

    # Instructions worksheet
    ws_info = wb.create_sheet(title="Instructions")
    ws_info.append(["VMCH Bulk Import Template Instructions"])
    ws_info["A1"].font = Font(bold=True, size=13, color="153E75")
    ws_info.append(["1. Enter or paste records into the first worksheet without renaming header columns."])
    ws_info.append(["2. Dates must use YYYY-MM-DD format (e.g., 2025-07-01)."])
    ws_info.append(["3. Calculated fields (Employee Experience & Student Current Year) are computed automatically after import."])
    ws_info.append([])
    ws_info.append(["Column Name", "Requirement & Format"])
    ws_info["A6"].font = Font(bold=True)
    ws_info["B6"].font = Font(bold=True)
    for field_name, note in required_notes:
        ws_info.append([field_name, note])
    ws_info.column_dimensions["A"].width = 26
    ws_info.column_dimensions["B"].width = 80

    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
