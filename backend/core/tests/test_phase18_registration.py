from datetime import date

import pytest
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from accounts.models import User
from core.models import Department, DepartmentUnit, Designation
from core.validators import (
    calculate_calendar_duration,
    compose_full_name,
    validate_aadhaar,
    validate_abha,
    validate_email_address,
    validate_mobile_number,
    validate_pan,
    validate_person_name,
    validate_pin_code,
)
from employees.models import Employee, EmployeeDocument, EmployeeRegistrationDraft


@pytest.fixture
def reg_env(db):
    admin = User.objects.create_user(
        username="p18_admin",
        email="p18_admin@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        full_name="Phase18 Admin",
    )
    viewer = User.objects.create_user(
        username="p18_viewer",
        email="p18_viewer@example.invalid",
        password="Password123!",
        role=User.Role.VIEWER,
        full_name="Phase18 Viewer",
    )
    dept = Department.objects.create(name="Anatomy", code="ANAT18", display_order=1)
    unit = DepartmentUnit.objects.create(department=dept, unit_code="AN18-U1", unit_name="Unit I", display_order=1)
    desig = Designation.objects.create(title="Professor", code="PROF18", priority=1, display_order=1)
    return {"admin": admin, "viewer": viewer, "dept": dept, "unit": unit, "desig": desig}


def test_phase18_validators_and_calendar_duration():
    assert validate_person_name("Dr. Martin Lourduraj") == "Dr. Martin Lourduraj"
    assert validate_person_name("மார்ட்டின்") == "மார்ட்டின்"
    assert validate_person_name("S. Martin-Raj") == "S. Martin-Raj"
    with pytest.raises(ValidationError):
        validate_person_name("Martin123")
    with pytest.raises(ValidationError):
        validate_person_name("<b>Martin</b>")

    assert validate_mobile_number("+91 98765-43210") == "+919876543210"
    assert validate_mobile_number("0987654321") == "0987654321"
    with pytest.raises(ValidationError):
        validate_mobile_number("98765abc10")

    assert validate_pin_code("609609") == "609609"
    with pytest.raises(ValidationError):
        validate_pin_code("60960")

    assert validate_pan("abcde1234f") == "ABCDE1234F"
    with pytest.raises(ValidationError):
        validate_pan("12345ABCDE")

    assert validate_aadhaar("1234 5678 9012") == "123456789012"
    assert validate_abha("0012-3456-7890-12") == "00123456789012"
    assert validate_email_address("  ") is None
    with pytest.raises(ValidationError):
        validate_email_address("bad email@vmch.edu")

    dur = calculate_calendar_duration(date(2020, 2, 29), date(2024, 2, 29))
    assert dur["years"] == 4 and dur["months"] == 0 and dur["days"] == 0

    assert compose_full_name("Dr.", "Arun", "A") == "Dr. Arun A"
    assert compose_full_name("Dr.", "Dr. Arun", "A") == "Dr. Arun A"
    assert compose_full_name("None", "Martin", "") == "Martin"


@pytest.mark.django_db
def test_phase18_draft_documents_finalize_and_pdfs(reg_env):
    viewer_client = APIClient()
    viewer_client.force_authenticate(user=reg_env["viewer"])
    assert viewer_client.post("/api/v1/employees/drafts/", {}, format="json").status_code == 403

    client = APIClient()
    client.force_authenticate(user=reg_env["admin"])

    payload = {
        "personal": {
            "salutation": "Dr.",
            "full_name": "Martin Phase Eighteen",
            "father_name": "Lourduraj",
            "date_of_birth": "1985-05-14",
            "gender": "Male",
        },
        "contact": {
            "contact_number": "0987654321",
            "email": "martin18@example.invalid",
        },
        "address": {
            "present_address": "10 Medical Campus Road",
            "present_city": "Karaikal",
            "present_state": "Puducherry",
            "present_pin": "609609",
            "permanent_address": "10 Medical Campus Road",
        },
        "profession": {
            "highest_qualification": "MD",
            "specialisation": "Anatomy",
            "medical_council_reg_no": "0045123",
        },
        "qualifications": [
            {"degree_type": "mbbs", "subject": "Medicine", "passing_year": "2008", "college_name": "VMCH"}
        ],
        "experiences": [
            {"institution": "Govt Hospital", "department": "Anatomy", "role_key": "asst_prof", "from_date": "2015-01-01", "to_date": "2020-01-01"}
        ],
        "employment": {
            "department": reg_env["dept"].id,
            "unit": reg_env["unit"].id,
            "designation": reg_env["desig"].id,
            "date_of_joining": "2022-06-15",
            "employment_status": "Active",
        },
        "identifiers": {
            "aebas_id": "00998877",
            "pan": "abcde1234f",
            "aadhaar": "123456789012",
            "abha_id": "00123456789012",
        },
        "declaration": {"academic_year": "2026-2027", "financial_year": "2026-27"},
    }

    # 1. Create Draft (does not create official employee)
    res_d = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": payload}, format="json")
    assert res_d.status_code == 201
    draft_id = res_d.data["id"]
    assert res_d.data["draft_ref"].startswith("DRF-")
    assert Employee.objects.filter(full_name="Martin Phase Eighteen").count() == 0

    # 2. Version conflict check
    res_patch = client.patch(
        f"/api/v1/employees/drafts/{draft_id}/",
        {"current_step": 2, "version": 999},
        format="json",
    )
    assert res_patch.status_code == 409

    # 3. Upload valid PDF document (never auto-verified) + reject invalid signature
    bad_file = SimpleUploadedFile("bad.pdf", b"NOTAPDF", content_type="application/pdf")
    assert client.post("/api/v1/employees/documents/", {"draft": draft_id, "file": bad_file}, format="multipart").status_code == 400

    good_pdf = SimpleUploadedFile("cert.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF", content_type="application/pdf")
    up_res = client.post(
        "/api/v1/employees/documents/",
        {"draft": draft_id, "category": "ug_degree", "document_name": "06. Undergraduate Degree Certificate", "file": good_pdf},
        format="multipart",
    )
    assert up_res.status_code == 201
    assert up_res.data["verification_status"] == "Uploaded"
    doc_id = up_res.data["id"]

    # Verify document by Admin
    ver_res = client.post(f"/api/v1/employees/documents/{doc_id}/verify/", {"verification_status": "Verified"}, format="json")
    assert ver_res.status_code == 200
    assert ver_res.data["verification_status"] == "Verified"

    # 4. Draft PDF & Checklist PDF
    pdf_draft = client.post("/api/v1/employees/registration-pdf/", {"mode": "draft", "draft_id": draft_id}, format="json")
    assert pdf_draft.status_code == 200 and pdf_draft.content[:4] == b"%PDF"

    pdf_chk = client.post("/api/v1/employees/registration-pdf/", {"mode": "checklist", "draft_id": draft_id}, format="json")
    assert pdf_chk.status_code == 200 and pdf_chk.content[:4] == b"%PDF"

    # 5. Finalize Draft -> creates official Employee + links document
    fin = client.post(f"/api/v1/employees/drafts/{draft_id}/finalize/", {"payload": payload}, format="json")
    assert fin.status_code == 200
    emp_id = fin.data["id"]
    assert fin.data["employee_id"]
    assert EmployeeDocument.objects.get(pk=doc_id).employee_id == emp_id

    # 6. Final PDF & Combined PDF
    pdf_fin = client.post("/api/v1/employees/registration-pdf/", {"mode": "final", "employee_id": emp_id}, format="json")
    assert pdf_fin.status_code == 200 and pdf_fin.content[:4] == b"%PDF"

    pdf_comb = client.post("/api/v1/employees/registration-pdf/", {"mode": "combined", "employee_id": emp_id}, format="json")
    assert pdf_comb.status_code == 200 and pdf_comb.content[:4] == b"%PDF"
