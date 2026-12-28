import io
from datetime import date
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import Workbook, load_workbook
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AcademicYear, AuditLog, Course, Department, Designation
from employees.models import Employee


@pytest.fixture
def seed_import_env(db):
    admin = User.objects.create_user(
        username="impadmin",
        email="impadmin@demo.local",
        full_name="Import Admin",
        role=User.Role.ADMINISTRATOR,
        password="Password@123",
        is_superuser=True,
    )
    operator = User.objects.create_user(
        username="impoperator",
        email="impop@demo.local",
        full_name="Import Operator",
        role=User.Role.DATA_ENTRY_OPERATOR,
        password="Password@123",
    )
    viewer = User.objects.create_user(
        username="impviewer",
        email="impview@demo.local",
        full_name="Import Viewer",
        role=User.Role.VIEWER,
        password="Password@123",
    )
    dept = Department.objects.create(name="General Medicine", code="MED")
    desig = Designation.objects.create(title="Professor", code="PROF")
    course = Course.objects.create(name="MD General Medicine", code="MD-MED", department=dept)
    ay = AcademicYear.objects.create(
        label="2025-2026", start_date=date(2025, 6, 1), end_date=date(2026, 5, 31), is_current=True
    )
    return {"admin": admin, "operator": operator, "viewer": viewer, "dept": dept, "desig": desig, "course": course, "ay": ay}


@pytest.mark.django_db
def test_import_permissions_template_and_csv_workflow(seed_import_env):
    client = APIClient()

    # Viewer cannot preview or commit imports
    client.force_authenticate(user=seed_import_env["viewer"])
    csv_bytes = (
        "employee_id,full_name,date_of_birth,gender,contact_number,email,address,department,designation,date_of_joining,qualification\n"
        "EMP-IMP-01,Dr. Valid One,1985-05-10,Female,0900001111,v1@demo.local,Block A,General Medicine,Professor,2025-07-01,MD\n"
        "EMP-IMP-BAD,,1985-05-10,Female,0900002222,bad@demo.local,Block B,UnknownDept,Professor,2025-07-01,MD\n"
    ).encode("utf-8")
    f_viewer = SimpleUploadedFile("emps.csv", csv_bytes, content_type="text/csv")
    assert client.post("/api/v1/imports/employees/preview/", {"file": f_viewer}, format="multipart").status_code == 403

    # Operator can download template, preview, and commit
    client.force_authenticate(user=seed_import_env["operator"])
    tpl = client.get("/api/v1/imports/employees/template/?file_format=xlsx")
    assert tpl.status_code == 200
    wb_tpl = load_workbook(io.BytesIO(tpl.content))
    assert wb_tpl.active.title == "Import Template"

    f_op = SimpleUploadedFile("emps.csv", csv_bytes, content_type="text/csv")
    prev = client.post("/api/v1/imports/employees/preview/", {"file": f_op}, format="multipart")
    assert prev.status_code == 200
    assert prev.data["valid_count"] == 1
    assert prev.data["invalid_count"] == 1

    commit = client.post(
        "/api/v1/imports/employees/commit/",
        {"duplicate_mode": "skip", "rows": prev.data["rows"]},
        format="json",
    )
    assert commit.status_code == 200
    assert commit.data["created_count"] == 1
    assert commit.data["failed_count"] == 1
    assert Employee.objects.filter(employee_id="EMP-IMP-01").exists()
    assert AuditLog.objects.filter(action="DATA_IMPORTED").exists()

    # Error report download
    err_rep = client.post(
        "/api/v1/imports/error-report/",
        {"errors": commit.data["errors"]},
        format="json",
    )
    assert err_rep.status_code == 200
    assert "UnknownDept" in err_rep.content.decode("utf-8-sig")


@pytest.mark.django_db
def test_excel_import_and_duplicate_modes_and_formula_protection(seed_import_env):
    client = APIClient()
    client.force_authenticate(user=seed_import_env["admin"])

    # Pre-existing employee for duplicate test
    Employee.objects.create(
        employee_id="EMP-DUP-01",
        full_name="Original Name",
        date_of_birth=date(1985, 1, 1),
        gender="Male",
        contact_number="0900000001",
        email="dup@demo.local",
        address="Old Addr",
        department=seed_import_env["dept"],
        designation=seed_import_env["desig"],
        date_of_joining=date(2025, 1, 1),
        qualification="MD",
        remarks="=1+1",
    )

    # Excel export must protect formula injection too
    exp = client.post("/api/v1/exports/employees/", {"format": "xlsx"}, format="json")
    assert exp.status_code == 200
    wb_exp = load_workbook(io.BytesIO(exp.content))
    ws_exp = wb_exp.active
    assert ws_exp.cell(row=6, column=16).value == "'=1+1"

    # Build Excel import file with 1 duplicate + 1 new student
    wb = Workbook()
    ws = wb.active
    ws.append(["student_id", "registration_number", "admission_number", "full_name", "date_of_birth", "gender", "contact_number", "email", "address", "academic_year", "course", "department", "date_of_joining", "previous_qualification", "previous_institution"])
    ws.append(["STU-XLS-01", "0025STU0001", "ADM-XLS-01", "Excel Student", "1999-03-10", "Female", "0800001111", "xls.stu@demo.local", "Hostel 1", "2025-2026", "MD General Medicine", "General Medicine", "2025-07-15", "MBBS", "Demo College"])
    buf = io.BytesIO()
    wb.save(buf)
    f_xlsx = SimpleUploadedFile("students.xlsx", buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    prev_stu = client.post("/api/v1/imports/students/preview/", {"file": f_xlsx}, format="multipart")
    assert prev_stu.status_code == 200
    assert prev_stu.data["valid_count"] == 1
    commit_stu = client.post(
        "/api/v1/imports/students/commit/",
        {"duplicate_mode": "skip", "rows": prev_stu.data["rows"]},
        format="json",
    )
    assert commit_stu.status_code == 200
    assert commit_stu.data["created_count"] == 1

    # Now test duplicate cancel & update on Employee
    csv_dup = (
        "employee_id,full_name,date_of_birth,gender,contact_number,email,address,department,designation,date_of_joining,qualification\n"
        "EMP-DUP-01,Updated Name,1985-01-01,Male,0900000001,dup@demo.local,New Addr,General Medicine,Professor,2025-01-01,MD\n"
    ).encode("utf-8")
    f_dup = SimpleUploadedFile("dup.csv", csv_dup, content_type="text/csv")
    prev_dup = client.post("/api/v1/imports/employees/preview/", {"file": f_dup}, format="multipart")
    assert prev_dup.data["duplicate_count"] == 1

    cancel_res = client.post(
        "/api/v1/imports/employees/commit/",
        {"duplicate_mode": "cancel", "rows": prev_dup.data["rows"]},
        format="json",
    )
    assert cancel_res.data["cancelled"] is True
    assert Employee.objects.get(employee_id="EMP-DUP-01").full_name == "Original Name"

    update_res = client.post(
        "/api/v1/imports/employees/commit/",
        {"duplicate_mode": "update", "rows": prev_dup.data["rows"]},
        format="json",
    )
    assert update_res.data["updated_count"] == 1
    assert Employee.objects.get(employee_id="EMP-DUP-01").full_name == "Updated Name"
