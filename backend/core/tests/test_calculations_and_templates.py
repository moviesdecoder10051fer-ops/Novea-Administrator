import io
from datetime import date
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import load_workbook
from rest_framework.test import APIClient

from accounts.models import User
from core.calculations import calculate_employee_experience, calculate_student_progression
from core.models import AcademicYear, Course, Department, Designation
from employees.models import Employee
from students.models import PGStudent


def test_employee_experience_calculations():
    # Prompt example: 15 June 2022 -> 28 December 2026 = 4 years, 6 months
    r1 = calculate_employee_experience(date(2022, 6, 15), as_of=date(2026, 12, 28))
    assert r1["years"] == 4 and r1["months"] == 6
    assert r1["display"] == "4 years, 6 months"

    # Leap-year Feb 29 -> non-leap Feb 28
    r_leap = calculate_employee_experience(date(2020, 2, 29), as_of=date(2023, 2, 28))
    assert r_leap["years"] == 3 and r_leap["months"] == 0

    # Month-end Jan 31 -> Feb 28
    r_mend = calculate_employee_experience(date(2025, 1, 31), as_of=date(2025, 2, 28))
    assert r_mend["years"] == 0 and r_mend["months"] == 1

    # Same-day joining
    r_same = calculate_employee_experience(date(2026, 12, 28), as_of=date(2026, 12, 28))
    assert r_same["display"] == "0 years, 0 months"

    # Missing & future
    assert calculate_employee_experience(None)["display"] == "N/A"
    assert calculate_employee_experience(date(2027, 5, 1), as_of=date(2026, 12, 28))["is_future"] is True

    # Inactive employee uses employment_end_date
    r_end = calculate_employee_experience(
        date(2020, 1, 1),
        employment_end_date=date(2022, 7, 1),
        employment_status="Resigned",
        as_of=date(2026, 12, 28),
    )
    assert r_end["years"] == 2 and r_end["months"] == 6


def test_student_academic_year_calculations():
    start = date(2026, 6, 1)
    assert calculate_student_progression(start, 5, as_of=date(2026, 12, 28))["study_year"] == 1
    assert calculate_student_progression(start, 5, as_of=date(2027, 5, 31))["study_year"] == 1
    assert calculate_student_progression(start, 5, as_of=date(2027, 6, 1))["study_year"] == 2
    assert calculate_student_progression(start, 5, as_of=date(2028, 6, 1))["study_year"] == 3
    assert calculate_student_progression(start, 5, as_of=date(2029, 6, 1))["study_year"] == 4
    assert calculate_student_progression(start, 5, as_of=date(2030, 6, 1))["study_year"] == 5

    # Duration elapsed without confirmation -> Review Required (never auto-graduated)
    r_rev = calculate_student_progression(date(2022, 6, 1), 3, completion_confirmed=False, as_of=date(2026, 12, 28))
    assert r_rev["study_year"] == 5
    assert r_rev["review_required"] is True
    assert "Review Required" in r_rev["display"]

    # Repeated year offset
    r_rep = calculate_student_progression(
        date(2024, 6, 1), 3, progression_exception="repeated_year", progression_offset_years=-1, as_of=date(2026, 12, 28)
    )
    assert r_rep["study_year"] == 2
    assert "Repeated Year" in r_rep["status_note"]


@pytest.mark.django_db
def test_sample_templates_roundtrip_import_and_exports():
    admin = User.objects.create_user(
        username="tpladmin", email="tpl@demo.local", full_name="Tpl Admin", role="admin", password="Password@123", is_superuser=True
    )
    dept = Department.objects.create(name="General Medicine", code="MED")
    Department.objects.create(name="Administration", code="ADMIN")
    Designation.objects.create(title="Professor", code="PROF")
    Designation.objects.create(title="Administrative Officer", code="AO")
    Course.objects.create(name="MD General Medicine", code="MD-MED", department=dept)
    dept_surg = Department.objects.create(name="General Surgery", code="SURG")
    Course.objects.create(name="MS General Surgery", code="MS-SURG", department=dept_surg)
    AcademicYear.objects.create(label="2025-2026", start_date=date(2025, 6, 1), end_date=date(2026, 5, 31), is_current=True)

    client = APIClient()
    client.force_authenticate(user=admin)

    # Employee XLSX template download & direct re-import without header edits
    emp_tpl = client.get("/api/v1/imports/employees/template/?file_format=xlsx&mode=sample")
    assert emp_tpl.status_code == 200
    assert "Employee_Import_Template.xlsx" in emp_tpl["Content-Disposition"]
    wb_e = load_workbook(io.BytesIO(emp_tpl.content))
    assert "Employees" in wb_e.sheetnames
    assert "Instructions" in wb_e.sheetnames

    up_emp = SimpleUploadedFile("Employee_Import_Template.xlsx", emp_tpl.content, content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    prev_emp = client.post("/api/v1/imports/employees/preview/", {"file": up_emp}, format="multipart")
    assert prev_emp.status_code == 200
    assert prev_emp.data["valid_count"] == 2
    assert prev_emp.data["invalid_count"] == 0

    com_emp = client.post("/api/v1/imports/employees/commit/", {"duplicate_mode": "skip", "rows": prev_emp.data["rows"]}, format="json")
    assert com_emp.status_code == 200
    assert com_emp.data["created_count"] == 2

    # Student CSV template download & direct re-import
    stu_tpl = client.get("/api/v1/imports/students/template/?file_format=csv&mode=sample")
    assert stu_tpl.status_code == 200
    assert "Student_Import_Template.csv" in stu_tpl["Content-Disposition"]

    up_stu = SimpleUploadedFile("Student_Import_Template.csv", stu_tpl.content, content_type="text/csv")
    prev_stu = client.post("/api/v1/imports/students/preview/", {"file": up_stu}, format="multipart")
    assert prev_stu.status_code == 200
    assert prev_stu.data["valid_count"] == 2
    com_stu = client.post("/api/v1/imports/students/commit/", {"duplicate_mode": "skip", "rows": prev_stu.data["rows"]}, format="json")
    assert com_stu.status_code == 200
    assert com_stu.data["created_count"] == 2

    # Verify calculated experience & study year appear in API and CSV exports
    emp_csv = client.post("/api/v1/exports/employees/", {"format": "csv"}, format="json").content.decode("utf-8-sig")
    assert "Experience" in emp_csv
    assert "years," in emp_csv

    stu_csv = client.post("/api/v1/exports/students/", {"format": "csv"}, format="json").content.decode("utf-8-sig")
    assert "Current Study Year" in stu_csv
    assert "Year " in stu_csv
