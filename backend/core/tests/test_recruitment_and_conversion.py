from datetime import date, timedelta
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from core.models import Department, Designation
from declarations.models import EmployeeDeclarationProfile
from declarations.services import render_declaration_pdf
from employees.models import Employee
from recruitment.models import Application, JobOpening, OnboardingRecord, RecruitmentSettings


@pytest.fixture
def hr_env(db):
    dept, _ = Department.objects.get_or_create(name="TEST Pathology", defaults={"code": "TPATH"})
    desig, _ = Designation.objects.get_or_create(title="Assistant Professor", defaults={"code": "AP"})
    if not hasattr(desig, "title"):
        desig = Designation.objects.first()

    admin = User.objects.create_user(
        username="hr_admin", email="hr_admin@example.invalid", full_name="HR Admin",
        role=User.Role.ADMINISTRATOR, password="TestPassword@123",
    )
    unauth_op = User.objects.create_user(
        username="hr_unauth_op", email="hr_unauth@example.invalid", full_name="Unauth Op",
        role=User.Role.DATA_ENTRY_OPERATOR, password="TestPassword@123",
    )
    viewer = User.objects.create_user(
        username="hr_viewer", email="hr_viewer@example.invalid", full_name="HR Viewer",
        role=User.Role.VIEWER, password="TestPassword@123",
    )
    job = JobOpening.objects.create(
        title="Assistant Professor - Pathology", code="TEST-JOB-01",
        department=dept, designation=desig, vacancies=1, is_published=True,
    )
    return {"dept": dept, "desig": desig, "admin": admin, "unauth_op": unauth_op, "viewer": viewer, "job": job}


@pytest.mark.django_db
def test_public_apply_honeypot_tracking_and_no_auto_employee(hr_env):
    client = APIClient()
    dept = hr_env["dept"]
    desig = hr_env["desig"]

    # Honeypot blocked
    hp = client.post(
        "/api/v1/recruitment/public/apply/",
        {
            "full_name": "Spam Bot",
            "date_of_birth": "1990-01-01",
            "email": "bot@example.invalid",
            "contact_number": "9999999999",
            "present_address": "Bot",
            "preferred_department": dept.id,
            "preferred_designation": desig.id,
            "consent_accepted": "true",
            "website_hp": "http://spam.invalid",
        },
    )
    assert hp.status_code == 400

    # Valid public submission with synthetic PDF resume
    pdf_file = SimpleUploadedFile("cv.pdf", b"%PDF-1.4\n%test\n", content_type="application/pdf")
    res = client.post(
        "/api/v1/recruitment/public/apply/",
        {
            "full_name": "Dr. Priya Synthetic (TEST)",
            "date_of_birth": "1989-03-10",
            "gender": "Female",
            "email": "priya.test@example.invalid",
            "contact_number": "9000000888",
            "present_address": "10 Synthetic Avenue, Karaikal",
            "preferred_department": dept.id,
            "preferred_designation": desig.id,
            "job_opening": hr_env["job"].id,
            "consent_accepted": "true",
            "qualifications": '[{"degree_type":"md_ms","subject":"Pathology","year":2018,"college":"Test Medical College","university":"Test University","reg_no":"TNMC-00888"}]',
            "experiences": '[{"role_key":"sr","department":"Pathology","institution":"Test Institute","from_date":"2019-01-01","to_date":"2023-12-31","is_ongoing":false}]',
            "resume": pdf_file,
        },
    )
    assert res.status_code == 201
    ref = res.data["reference_number"]
    tok = res.data["tracking_token"]

    # Must NOT create Employee or User automatically
    assert not Employee.objects.filter(email="priya.test@example.invalid").exists()
    assert not User.objects.filter(email="priya.test@example.invalid").exists()

    # Tracking & correction works with valid token, fails without
    assert client.get(f"/api/v1/recruitment/public/track/?reference={ref}&token=wrong").status_code == 404
    tr = client.get(f"/api/v1/recruitment/public/track/?reference={ref}&token={tok}")
    assert tr.status_code == 200
    assert tr.data["can_edit"] is True


@pytest.mark.django_db
def test_hr_rbac_and_full_recruitment_to_employee_conversion(hr_env):
    client = APIClient()
    dept = hr_env["dept"]
    desig = hr_env["desig"]

    # Submit application
    sub = client.post(
        "/api/v1/recruitment/public/apply/",
        {
            "full_name": "Dr. Arjun Candidate (TEST)",
            "date_of_birth": "1986-07-22",
            "gender": "Male",
            "email": "arjun.cand@example.invalid",
            "contact_number": "9000000777",
            "present_address": "22 Synthetic Campus, Karaikal",
            "preferred_department": dept.id,
            "preferred_designation": desig.id,
            "consent_accepted": "true",
            "qualifications": '[{"degree_type":"mbbs","subject":"Medicine","year":2010,"college":"Test MC","university":"Test Univ"}]',
            "experiences": '[{"role_key":"tutor","department":"Pathology","institution":"Test MC","from_date":"2015-01-01","to_date":"2018-01-01","is_ongoing":false}]',
        },
    )
    assert sub.status_code == 201
    app = Application.objects.get(reference_number=sub.data["reference_number"])

    # Unauthorized operator & viewer denied
    for u in (hr_env["unauth_op"], hr_env["viewer"]):
        client.force_authenticate(user=u)
        assert client.get("/api/v1/recruitment/applications/").status_code == 403
        assert client.post(f"/api/v1/recruitment/applications/{app.id}/convert/", {}, format="json").status_code == 403

    # HR Admin drives full workflow
    client.force_authenticate(user=hr_env["admin"])
    assert client.post(f"/api/v1/recruitment/applications/{app.id}/status/", {"status": "Shortlisted"}, format="json").status_code == 200

    iv = client.post(
        f"/api/v1/recruitment/applications/{app.id}/interviews/",
        {"scheduled_at": (timezone.now() + timedelta(days=1)).isoformat(), "mode": "In-Person", "panel_members": "Dean, HOD"},
        format="json",
    )
    assert iv.status_code == 201
    assert client.post(
        f"/api/v1/recruitment/interviews/{iv.data['id']}/evaluate/",
        {"technical_score": 9, "communication_score": 8, "teaching_score": 9, "overall_recommendation": "Strong Hire"},
        format="json",
    ).status_code == 201

    assert client.post(f"/api/v1/recruitment/applications/{app.id}/status/", {"status": "Selected"}, format="json").status_code == 200
    assert client.post(f"/api/v1/recruitment/applications/{app.id}/offer/", {"action": "issue"}, format="json").status_code == 200
    assert client.post(f"/api/v1/recruitment/applications/{app.id}/offer/", {"action": "accept"}, format="json").status_code == 200

    # Onboarding with encrypted AEBAS/PAN/Aadhaar
    ob = client.put(
        f"/api/v1/recruitment/applications/{app.id}/onboarding/",
        {
            "aebas_id": "00123456",
            "hpr_id": "HPR-TEST-01",
            "abha_id": "ABHA-TEST-01",
            "pan": "ABCDE1234F",
            "aadhaar": "123456789012",
            "docs_verified": True,
            "joining_confirmed": True,
            "joining_date": "2026-12-01",
        },
        format="json",
    )
    assert ob.status_code == 200

    # Conversion preview & atomic convert
    pv = client.get(f"/api/v1/recruitment/applications/{app.id}/conversion-preview/")
    assert pv.status_code == 200
    assert pv.data["can_convert"] is True

    conv = client.post(f"/api/v1/recruitment/applications/{app.id}/convert/", {}, format="json")
    assert conv.status_code == 201
    emp = Employee.objects.get(pk=conv.data["employee_id"])
    assert emp.full_name == "Dr. Arjun Candidate (TEST)"
    assert emp.qualifications.count() == 1
    assert emp.experience_periods.count() == 1

    # Encrypted AEBAS ID preserved with leading zeros
    prof = EmployeeDeclarationProfile.objects.get(employee=emp)
    assert prof.aebas_id == "00123456"
    assert prof.pan == "ABCDE1234F"

    # Duplicate conversion prevented
    assert client.post(f"/api/v1/recruitment/applications/{app.id}/convert/", {}, format="json").status_code == 409

    # Render Declaration PDF directly from converted employee
    pdf_bytes = render_declaration_pdf(emp, "faculty", academic_year="2026-27", financial_year="2026-27", draft_mode=True)
    assert pdf_bytes.startswith(b"%PDF-")


@pytest.mark.django_db
def test_declaration_four_import_templates(hr_env):
    client = APIClient()
    client.force_authenticate(user=hr_env["admin"])
    for ttype in ("master", "qualifications", "experience", "academic"):
        r = client.get(f"/api/v1/declarations/import-template/?template_type={ttype}&file_format=xlsx")
        assert r.status_code == 200
        assert "spreadsheetml" in r["Content-Type"]
