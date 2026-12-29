import io
from datetime import date

import pytest
from openpyxl import load_workbook
from pypdf import PdfReader
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AcademicYear, Course, Department, DepartmentUnit, Designation
from declarations.models import EmployeeDeclarationProfile
from employees.models import Employee
from recruitment.models import Applicant, Application, JobOpening
from students.models import PGStudent


@pytest.fixture
def seed_phase161_env(db):
    admin = User.objects.create_user(
        username="p161_admin",
        email="p161_admin@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        full_name="Phase161 Admin",
    )
    operator = User.objects.create_user(
        username="p161_operator",
        email="p161_operator@example.invalid",
        password="Password123!",
        role=User.Role.DATA_ENTRY_OPERATOR,
        full_name="Phase161 Operator",
        can_view_faculty_reports=True,
        can_export_faculty_reports=True,
        can_print_faculty_reports=True,
        can_view_report_sensitive_ids=False,
    )
    viewer = User.objects.create_user(
        username="p161_viewer",
        email="p161_viewer@example.invalid",
        password="Password123!",
        role=User.Role.VIEWER,
        full_name="Phase161 Viewer",
        can_view_faculty_reports=True,
        can_export_faculty_reports=False,
        can_print_faculty_reports=False,
        can_view_report_sensitive_ids=False,
    )

    dept = Department.objects.create(name="General Medicine", code="GMED161", display_order=1)
    unit = DepartmentUnit.objects.create(department=dept, unit_code="GM161-U1", unit_name="Unit I", display_order=1)
    desig = Designation.objects.create(title="Professor", code="PROF161", priority=1, display_order=1)

    emp1 = Employee.objects.create(
        employee_id="EMP161-01",
        salutation="Dr.",
        full_name="Dr. Martin Test",
        date_of_birth=date(1980, 5, 10),
        gender="Male",
        contact_number="0987654321",
        email="martin161@vmch.local",
        address="Karaikal",
        department=dept,
        unit=unit,
        designation=desig,
        employee_category="Teaching",
        employment_type="Permanent",
        nature_of_employment="PERMANENT",
        full_part_time="Full-Time",
        is_teaching=True,
        date_of_joining=date(2020, 1, 15),
        current_position_joining_date=date(2022, 6, 1),
        qualification="MD (General Medicine)",
        nmc_teq_status="Fulfilled",
    )
    p1 = EmployeeDeclarationProfile.objects.create(employee=emp1)
    p1.aebas_id = "123456789012"
    p1.save()

    emp2 = Employee.objects.create(
        employee_id="EMP161-02",
        salutation="Dr.",
        full_name="Priya Nair",
        date_of_birth=date(1986, 8, 20),
        gender="Female",
        contact_number="0987650002",
        email="priya161@vmch.local",
        address="Karaikal",
        department=dept,
        unit=unit,
        designation=desig,
        employee_category="Teaching",
        employment_type="Permanent",
        nature_of_employment="PERMANENT",
        full_part_time="Full-Time",
        is_teaching=True,
        date_of_joining=date(2021, 3, 1),
        current_position_joining_date=date(2023, 4, 1),
        qualification="MD (General Medicine)",
        nmc_teq_status="Pending Verification",
    )
    p2 = EmployeeDeclarationProfile.objects.create(employee=emp2)
    p2.aebas_id = "998877665544"
    p2.save()

    ay = AcademicYear.objects.create(label="2025-2026", start_date=date(2025, 7, 1), end_date=date(2026, 6, 30))
    course = Course.objects.create(name="MD General Medicine", code="MDGM161", department=dept, duration_years=3)
    stu = PGStudent.objects.create(
        student_id="STU161-01",
        registration_number="REG00161",
        full_name="Arjun Kumar",
        date_of_birth=date(1998, 2, 14),
        gender="Male",
        contact_number="0912345678",
        email="arjun161@vmch.local",
        address="Karaikal",
        academic_year=ay,
        course=course,
        department=dept,
        date_of_joining=date(2025, 7, 15),
    )

    job = JobOpening.objects.create(
        title="Assistant Professor - Medicine",
        code="JOB161",
        department=dept,
        designation=desig,
    )
    applicant = Applicant.objects.create(
        full_name="Dr. Kavya Rao",
        date_of_birth=date(1990, 4, 12),
        gender="Female",
        email="kavya161@demo.local",
        contact_number="0999888777",
        present_address="Karaikal",
    )
    app = Application.objects.create(
        reference_number="APP-161-001",
        tracking_token="tok161secret",
        tracking_token_expires_at="2027-01-01T00:00:00Z",
        job_opening=job,
        applicant=applicant,
        preferred_department=dept,
        preferred_designation=desig,
        status=Application.Status.SHORTLISTED,
        publications_count=4,
    )

    return {
        "admin": admin,
        "operator": operator,
        "viewer": viewer,
        "dept": dept,
        "unit": unit,
        "emp1": emp1,
        "emp2": emp2,
        "stu": stu,
        "app": app,
    }


@pytest.mark.django_db
def test_faculty_visible_columns_excel_and_pdf_filtering(seed_phase161_env):
    client = APIClient()
    client.force_authenticate(user=seed_phase161_env["admin"])

    visible_cols = ["sr_no", "designation", "name", "phone_no"]
    res_xlsx = client.post(
        "/api/v1/reports/faculty/export/",
        {
            "report_key": "unit_wise",
            "format": "xlsx",
            "filters": {"department": seed_phase161_env["dept"].id},
            "selected_ids": [seed_phase161_env["emp1"].id],
            "visible_columns": visible_cols,
        },
        format="json",
    )
    assert res_xlsx.status_code == 200
    wb = load_workbook(io.BytesIO(res_xlsx.content))
    ws = wb.active
    assert ws.max_column == 4
    headers = [ws.cell(row=3, column=c).value for c in range(1, 5)]
    assert headers == ["Sr. No.", "Designation", "Name", "Phone No."]
    assert "A1:D1" in [str(rng) for rng in ws.merged_cells.ranges]
    assert ws.cell(row=4, column=3).value == "Dr. Martin Test"
    assert ws.max_row == 4  # Only selected employee exported

    res_pdf = client.post(
        "/api/v1/reports/faculty/export/",
        {
            "report_key": "unit_wise",
            "format": "pdf",
            "selected_ids": [seed_phase161_env["emp1"].id],
            "visible_columns": visible_cols,
        },
        format="json",
    )
    assert res_pdf.status_code == 200
    assert res_pdf.content[:4] == b"%PDF"
    reader = PdfReader(io.BytesIO(res_pdf.content))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "Dr. Martin Test" in text
    assert "martin161@vmch.local" not in text  # Email column hidden


@pytest.mark.django_db
def test_faculty_sensitive_masking_and_preferences_persistence(seed_phase161_env):
    client = APIClient()
    client.force_authenticate(user=seed_phase161_env["operator"])

    res_preview = client.post(
        "/api/v1/reports/faculty/preview/",
        {"report_key": "nmc_faculty", "filters": {}},
        format="json",
    )
    assert res_preview.status_code == 200
    assert res_preview.data["sensitive_included"] is False
    row_cells = res_preview.data["sheets"][0]["rows"][0]["cells"]
    assert "123456789012" not in row_cells
    assert row_cells[2].endswith("9012") and row_cells[2] != "123456789012"

    # Per-user preference persistence for all report table keys
    for key in (
        "unit_wise_faculty_report",
        "nmc_faculty_report",
        "annexure_a_report",
        "employee_report",
        "student_report",
        "hr_report",
    ):
        put_res = client.put(
            f"/api/v1/preferences/{key}/",
            {"visible_columns": ["col_a", "col_b"], "page_size": 50},
            format="json",
        )
        assert put_res.status_code == 200
        get_res = client.get(f"/api/v1/preferences/{key}/")
        assert get_res.status_code == 200
        assert get_res.data["visible_columns"] == ["col_a", "col_b"]
        assert get_res.data["page_size"] == 50


@pytest.mark.django_db
def test_hr_employee_student_exports_respect_columns_and_rbac(seed_phase161_env):
    viewer_client = APIClient()
    viewer_client.force_authenticate(user=seed_phase161_env["viewer"])
    denied = viewer_client.post("/api/v1/recruitment/reports/export/", {"format": "xlsx"}, format="json")
    assert denied.status_code == 403

    admin_client = APIClient()
    admin_client.force_authenticate(user=seed_phase161_env["admin"])

    hr_xlsx = admin_client.post(
        "/api/v1/recruitment/reports/export/",
        {
            "format": "xlsx",
            "scope": "selected",
            "selected_ids": [seed_phase161_env["app"].id],
            "columns": ["reference_number", "applicant_name", "status"],
        },
        format="json",
    )
    assert hr_xlsx.status_code == 200
    wb_hr = load_workbook(io.BytesIO(hr_xlsx.content))
    ws_hr = wb_hr.active
    assert [ws_hr.cell(row=5, column=c).value for c in range(1, 4)] == [
        "Reference No.",
        "Applicant Name",
        "Status",
    ]
    assert ws_hr.cell(row=6, column=1).value == "APP-161-001"
    assert ws_hr.cell(row=6, column=4).value is None

    hr_pdf = admin_client.post(
        "/api/v1/recruitment/reports/export/",
        {
            "format": "pdf",
            "columns": ["reference_number", "applicant_name"],
        },
        format="json",
    )
    assert hr_pdf.status_code == 200
    assert hr_pdf.content[:4] == b"%PDF"

    stu_xlsx = admin_client.post(
        "/api/v1/exports/students/",
        {
            "format": "xlsx",
            "scope": "selected",
            "selected_ids": [seed_phase161_env["stu"].id],
            "columns": ["student_id", "full_name", "calculated_academic_year"],
        },
        format="json",
    )
    assert stu_xlsx.status_code == 200
    wb_stu = load_workbook(io.BytesIO(stu_xlsx.content))
    ws_stu = wb_stu.active
    assert ws_stu.cell(row=6, column=1).value == "STU161-01"
    assert ws_stu.cell(row=6, column=2).value == "Arjun Kumar"
