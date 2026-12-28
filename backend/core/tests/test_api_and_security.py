import io
from datetime import date
import pytest
from django.urls import reverse
from openpyxl import load_workbook
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AcademicYear, AuditLog, Course, Department, Designation
from employees.models import Employee
from students.models import PGStudent


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def seed_base(db):
    admin = User.objects.create_user(
        username="testadmin",
        email="testadmin@demo.local",
        full_name="Test Admin",
        role=User.Role.ADMINISTRATOR,
        password="Password@123",
        is_superuser=True,
        is_staff=True,
    )
    operator = User.objects.create_user(
        username="testop",
        email="testop@demo.local",
        full_name="Test Operator",
        role=User.Role.DATA_ENTRY_OPERATOR,
        password="Password@123",
    )
    viewer = User.objects.create_user(
        username="testviewer",
        email="testviewer@demo.local",
        full_name="Test Viewer",
        role=User.Role.VIEWER,
        password="Password@123",
    )
    dept = Department.objects.create(name="General Medicine", code="MED")
    desig = Designation.objects.create(title="Professor", code="PROF")
    course = Course.objects.create(name="MD General Medicine", code="MD-MED", department=dept)
    ay = AcademicYear.objects.create(
        label="2025-2026", start_date=date(2025, 6, 1), end_date=date(2026, 5, 31), is_current=True
    )
    return {
        "admin": admin,
        "operator": operator,
        "viewer": viewer,
        "dept": dept,
        "desig": desig,
        "course": course,
        "ay": ay,
    }


@pytest.mark.django_db
def test_unauthenticated_access_blocked(api_client, seed_base):
    assert api_client.get("/api/v1/dashboard/").status_code == 403
    assert api_client.get("/api/v1/employees/").status_code == 403
    assert api_client.get("/api/v1/students/").status_code == 403


@pytest.mark.django_db
def test_login_logout_and_lockout(api_client, seed_base):
    # Wrong password 5 times triggers lockout
    for _ in range(5):
        res = api_client.post(
            "/api/v1/auth/login/",
            {"username": "testviewer", "password": "wrong"},
            format="json",
        )
        assert res.status_code == 401

    locked = api_client.post(
        "/api/v1/auth/login/",
        {"username": "testviewer", "password": "Password@123"},
        format="json",
    )
    assert locked.status_code == 429

    # Valid login for operator
    ok = api_client.post(
        "/api/v1/auth/login/",
        {"username": "testop", "password": "Password@123"},
        format="json",
    )
    assert ok.status_code == 200
    assert ok.data["user"]["role"] == "operator"
    assert "sessionid" in ok.cookies
    assert ok.cookies["sessionid"]["httponly"]

    out = api_client.post("/api/v1/auth/logout/")
    assert out.status_code == 200


@pytest.mark.django_db
def test_rbac_permissions_enforced(api_client, seed_base):
    emp_payload = {
        "full_name": "Dr. Synthetic One",
        "date_of_birth": "1985-05-10",
        "gender": "Female",
        "contact_number": "0900001111",
        "email": "syn1@demo.local",
        "address": "Campus Block A",
        "department": seed_base["dept"].id,
        "designation": seed_base["desig"].id,
        "employee_category": "Teaching",
        "date_of_joining": "2025-02-01",
        "employment_type": "Permanent",
        "employment_status": "Active",
        "qualification": "MD",
        "experience_years": "5.0",
    }

    # Viewer cannot create employee
    api_client.force_authenticate(user=seed_base["viewer"])
    assert api_client.post("/api/v1/employees/", emp_payload, format="json").status_code == 403

    # Operator can create employee, cannot manage users or hard-delete
    api_client.force_authenticate(user=seed_base["operator"])
    created = api_client.post("/api/v1/employees/", emp_payload, format="json")
    assert created.status_code == 201
    emp_id = created.data["id"]
    assert created.data["employee_id"].startswith("EMP-2025-")

    assert api_client.get("/api/v1/users/").status_code == 403
    assert api_client.delete(f"/api/v1/employees/{emp_id}/").status_code == 403

    # Admin can hard-delete and manage users
    api_client.force_authenticate(user=seed_base["admin"])
    assert api_client.get("/api/v1/users/").status_code == 200
    assert api_client.delete(f"/api/v1/employees/{emp_id}/").status_code == 204


@pytest.mark.django_db
def test_auto_trigger_disabled_in_phase_1(api_client, seed_base):
    api_client.force_authenticate(user=seed_base["admin"])
    res = api_client.get("/api/v1/auto-trigger/")
    assert res.status_code == 200
    assert res.data["module_enabled"] is False
    assert api_client.post("/api/v1/auto-trigger/", {"module_enabled": True}, format="json").status_code == 403
    assert api_client.patch("/api/v1/auto-trigger/", {"module_enabled": True}, format="json").status_code == 403


@pytest.mark.django_db
def test_exports_excel_pdf_csv_security_and_unicode(api_client, seed_base):
    api_client.force_authenticate(user=seed_base["admin"])

    # Empty dataset export
    empty_xlsx = api_client.post("/api/v1/exports/students/", {"format": "xlsx"}, format="json")
    assert empty_xlsx.status_code == 200
    wb_empty = load_workbook(io.BytesIO(empty_xlsx.content))
    assert wb_empty.active.title == "Students"

    # Student with leading zeros, Unicode, and CSV formula injection payload in remarks
    PGStudent.objects.create(
        student_id="PG-2025-0001",
        registration_number="0025PG00001",
        full_name="Dr. Ārāv Müller 日本語",
        date_of_birth=date(1997, 3, 15),
        gender="Male",
        contact_number="0800001234",
        email="unicode@demo.local",
        address="Hostel 1",
        academic_year=seed_base["ay"],
        admission_number="ADM-0001",
        course=seed_base["course"],
        department=seed_base["dept"],
        specialization="Cardiology",
        date_of_joining=date(2025, 7, 1),
        previous_qualification="MBBS",
        previous_institution="Demo Univ",
        admission_status="Confirmed",
        student_status="Active",
        remarks="=CMD('calc')",
    )

    # Excel preserves leading zero on registration_number
    res_xlsx = api_client.post("/api/v1/exports/students/", {"format": "xlsx"}, format="json")
    assert res_xlsx.status_code == 200
    wb = load_workbook(io.BytesIO(res_xlsx.content))
    ws = wb.active
    assert ws.cell(row=6, column=2).value == "0025PG00001"
    assert ws.freeze_panes == "A6"

    # CSV protects against formula injection
    res_csv = api_client.post("/api/v1/exports/students/", {"format": "csv"}, format="json")
    assert res_csv.status_code == 200
    csv_text = res_csv.content.decode("utf-8-sig")
    assert "'=CMD('calc')" in csv_text
    assert "0025PG00001" in csv_text

    # PDF is valid A4 PDF
    res_pdf = api_client.post(
        "/api/v1/exports/students/", {"format": "pdf", "orientation": "landscape"}, format="json"
    )
    assert res_pdf.status_code == 200
    assert res_pdf.content.startswith(b"%PDF-")


@pytest.mark.django_db
def test_preferences_and_backup_restore(api_client, seed_base, tmp_path, settings):
    settings.BACKUP_ROOT = tmp_path
    api_client.force_authenticate(user=seed_base["admin"])

    # Save & retrieve column preferences
    put_pref = api_client.put(
        "/api/v1/preferences/employees/",
        {"visible_columns": ["employee_id", "full_name"], "page_size": 50},
        format="json",
    )
    assert put_pref.status_code == 200
    get_pref = api_client.get("/api/v1/preferences/employees/")
    assert get_pref.data["visible_columns"] == ["employee_id", "full_name"]
    assert get_pref.data["page_size"] == 50

    # Create & restore backup
    bkp = api_client.post("/api/v1/backups/create-backup/", {"notes": "test"}, format="json")
    assert bkp.status_code == 201
    bkp_id = bkp.data["id"]

    # Must require confirm=true
    assert api_client.post(f"/api/v1/backups/{bkp_id}/restore/", {}, format="json").status_code == 400
    ok_restore = api_client.post(
        f"/api/v1/backups/{bkp_id}/restore/", {"confirm": True}, format="json"
    )
    assert ok_restore.status_code == 200
    assert AuditLog.objects.filter(action="BACKUP_RESTORED").exists()
