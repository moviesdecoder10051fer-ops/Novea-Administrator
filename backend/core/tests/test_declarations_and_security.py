import io
from datetime import date
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from pypdf import PdfReader
from rest_framework.test import APIClient

from accounts.models import User
from core.models import AuditLog, Department, Designation
from declarations.models import (
    DeclarationTemplateConfig,
    EmployeeDeclarationProfile,
    EmployeeExperiencePeriod,
    EmployeeQualification,
    EmployeeSalaryYear,
)
from declarations.services import _safe_url_fetcher, serialize_employee_declaration
from employees.models import Employee


@pytest.fixture
def decl_env(db):
    admin = User.objects.create_user(
        username="dadmin", email="dadmin@demo.local", full_name="Decl Admin", role="admin", password="Password@123", is_superuser=True
    )
    auth_op = User.objects.create_user(
        username="dauthop", email="dauthop@demo.local", full_name="Auth Op", role="operator", password="Password@123", can_view_sensitive_declarations=True
    )
    unauth_op = User.objects.create_user(
        username="dunauthop", email="dunauthop@demo.local", full_name="Unauth Op", role="operator", password="Password@123", can_view_sensitive_declarations=False
    )
    viewer = User.objects.create_user(
        username="dviewer", email="dviewer@demo.local", full_name="Viewer", role="viewer", password="Password@123"
    )
    dept = Department.objects.create(name="General Medicine", code="MED")
    desig = Designation.objects.create(title="Assistant Professor", code="ASST")
    emp = Employee.objects.create(
        employee_id="EMP-TEST-001",
        full_name="Martin (TEST DATA)",
        date_of_birth=date(1990, 1, 15),
        gender="Male",
        contact_number="0000000000",
        email="martin.test@demo.local",
        address="Long Synthetic Address Line 1, Academic Block, Karaikal 609609",
        department=dept,
        designation=desig,
        date_of_joining=date(2024, 6, 1),
        qualification="MD",
    )
    prof = EmployeeDeclarationProfile.objects.create(
        employee=emp,
        appointment_type="Regular",
        time_type="Full time",
        work_from="08:30",
        work_to="16:00",
        joining_report_verified=True,
        residence_proof_verified=None,  # unknown tri-state
        pub_international=0,  # meaningful zero
        pub_national=0,
        pub_asst_prof=0,
        documents_checklist={"photo": True, "form16": False, "degrees": None},
    )
    prof.pan = "ABCDE1234F"
    prof.aadhaar = "123456789012"
    prof.save()

    EmployeeQualification.objects.create(
        employee=emp, degree_type="mbbs", year=2013, college="TEST Medical College", reg_no="TNMC-0001", council="TNMC"
    )
    # Overlapping periods to test interval merging
    EmployeeExperiencePeriod.objects.create(
        employee=emp, role_key="asst_prof", department="General Medicine", institution="Inst A", from_date=date(2021, 1, 1), to_date=date(2023, 1, 1)
    )
    EmployeeExperiencePeriod.objects.create(
        employee=emp, role_key="sr", department="General Medicine", institution="Inst B", from_date=date(2022, 1, 1), to_date=date(2024, 1, 1)
    )
    EmployeeSalaryYear.objects.create(
        employee=emp,
        financial_year="2026-27",
        assessment_year="2027-28",
        form16_fy="2025-26",
        form16_ay="2026-27",
        monthly_data={"apr": {"amount": "125000.00", "tds": "12500.00"}},
    )
    return {"admin": admin, "auth_op": auth_op, "unauth_op": unauth_op, "viewer": viewer, "emp": emp, "prof": prof}


@pytest.mark.django_db
def test_declaration_rbac_encryption_and_ssrf_hardening(decl_env):
    emp = decl_env["emp"]
    prof = decl_env["prof"]

    # Encryption at rest: ciphertext != plaintext
    assert "ABCDE1234F" not in prof.pan_encrypted
    assert "123456789012" not in prof.aadhaar_encrypted

    # SSRF / URL fetcher block
    with pytest.raises(ValueError):
        _safe_url_fetcher("http://169.254.169.254/latest/meta-data/")
    with pytest.raises(ValueError):
        _safe_url_fetcher("file:///etc/passwd")

    client = APIClient()
    # Viewer & unauthorized operator denied
    for u in (decl_env["viewer"], decl_env["unauth_op"]):
        client.force_authenticate(user=u)
        assert client.get(f"/api/v1/declarations/employees/{emp.id}/completeness/").status_code == 403
        assert client.post("/api/v1/declarations/render/", {"employee_id": emp.id, "form_id": "faculty"}, format="json").status_code == 403

    # Authorized operator can access completeness & render draft, but cannot approve templates
    client.force_authenticate(user=decl_env["auth_op"])
    comp = client.get(f"/api/v1/declarations/employees/{emp.id}/completeness/")
    assert comp.status_code == 200
    assert comp.data["completeness"]["total_teaching_experience"] == "3 years, 0 months"  # 2021-01-01..2024-01-01 merged!
    assert client.post("/api/v1/declarations/templates/faculty/approve/", {"is_approved": True}, format="json").status_code == 403

    # Masked by default in profile
    prof_res = client.get(f"/api/v1/declarations/employees/{emp.id}/profile/")
    assert prof_res.data["profile"]["masked_identifiers"]["pan"] == "XXXXXX234F"
    assert "sensitive" not in prof_res.data

    # SVG upload rejected; valid PNG accepted
    svg = SimpleUploadedFile("bad.svg", b"<svg></svg>", content_type="image/svg+xml")
    assert client.post(f"/api/v1/declarations/employees/{emp.id}/photo/", {"photo": svg}, format="multipart").status_code == 400

    img_buf = io.BytesIO()
    Image.new("RGB", (60, 80), color=(21, 62, 117)).save(img_buf, format="PNG")
    png = SimpleUploadedFile("photo.png", img_buf.getvalue(), content_type="image/png")
    assert client.post(f"/api/v1/declarations/employees/{emp.id}/photo/", {"photo": png}, format="multipart").status_code == 200
    photo_get = client.get(f"/api/v1/declarations/employees/{emp.id}/photo/")
    assert photo_get.status_code == 200
    assert "no-store" in photo_get["Cache-Control"]


@pytest.mark.django_db
def test_declaration_rendering_zero_values_and_combined_pdf(decl_env):
    emp = decl_env["emp"]
    client = APIClient()
    client.force_authenticate(user=decl_env["admin"])

    # Invalid form_id blocked
    assert client.post("/api/v1/declarations/render/", {"employee_id": emp.id, "form_id": "../../etc/passwd"}, format="json").status_code == 400

    # Final mode blocked while template is unapproved
    final_blocked = client.post(
        "/api/v1/declarations/render/",
        {"employee_id": emp.id, "form_id": "faculty", "academic_year": "2026-27", "draft_mode": False},
        format="json",
    )
    assert final_blocked.status_code == 403

    # Verify serialization preserves numeric 0
    ser = serialize_employee_declaration(emp, "faculty", academic_year="2026-27", financial_year="2026-27")
    assert ser["context"]["publications"]["asst_prof"] == 0

    # Render all 3 forms individually & combined
    total_pages = 0
    for fid in ("faculty", "faculty_sr_tutor", "resident_sr"):
        res = client.post(
            "/api/v1/declarations/render/",
            {"employee_id": emp.id, "form_id": fid, "academic_year": "2026-27", "financial_year": "2026-27", "draft_mode": True},
            format="json",
        )
        assert res.status_code == 200
        assert res.content.startswith(b"%PDF-")
        assert "no-store" in res["Cache-Control"]
        assert "ABCDE1234F" not in res["Content-Disposition"]
        reader = PdfReader(io.BytesIO(res.content))
        assert len(reader.pages) >= 4
        total_pages += len(reader.pages)

    comb = client.post(
        "/api/v1/declarations/render/",
        {"employee_id": emp.id, "form_id": "all_combined", "academic_year": "2026-27", "financial_year": "2026-27", "draft_mode": True},
        format="json",
    )
    assert comb.status_code == 200
    assert len(PdfReader(io.BytesIO(comb.content)).pages) == total_pages

    # Audit log must not contain PAN/Aadhaar
    last_audit = AuditLog.objects.filter(action="DECLARATION_PDF_RENDERED").first()
    assert last_audit is not None
    assert "ABCDE1234F" not in str(last_audit.details)

    # Non-sensitive declaration import template round-trip
    tpl = client.get("/api/v1/declarations/import-template/?file_format=xlsx")
    assert tpl.status_code == 200
    assert "Declaration_Import_Template.xlsx" in tpl["Content-Disposition"]


@pytest.mark.django_db
def test_salutation_age_and_non_overlapping_experience(decl_env):
    from datetime import date
    from declarations.models import EmployeeExperiencePeriod
    from declarations.services import serialize_employee_declaration, render_declaration_pdf

    emp = decl_env["emp"]
    emp.full_name = "Dr. Martin (TEST DATA)"
    emp.date_of_birth = date(1982, 5, 14)
    emp.save(update_fields=["full_name", "date_of_birth"])

    # Clear fixture periods so we test exact union of overlapping periods:
    # 2012-08-01..2015-08-01 and 2014-08-01..2016-08-01 -> union 2012-08-01..2016-08-01 = 4 years, 0 months
    EmployeeExperiencePeriod.objects.filter(employee=emp).delete()
    EmployeeExperiencePeriod.objects.create(
        employee=emp, role_key="tutor", department="Anatomy", institution="Test College A",
        from_date=date(2012, 8, 1), to_date=date(2015, 8, 1),
    )
    EmployeeExperiencePeriod.objects.create(
        employee=emp, role_key="asst_prof", department="Anatomy", institution="Test College B",
        from_date=date(2014, 8, 1), to_date=date(2016, 8, 1),
    )

    ser = serialize_employee_declaration(
        emp, "faculty", academic_year="2026-27", financial_year="2026-27", as_of_date=date(2026, 12, 28)
    )
    assert ser["context"]["age"] == 44
    assert ser["context"]["salutation_name"] == "Martin (TEST DATA)"
    assert ser["context"]["total_teaching_experience"] == "4 years, 0 months"

    for fid in ("faculty", "faculty_sr_tutor", "resident_sr"):
        pdf_bytes = render_declaration_pdf(
            emp, fid, academic_year="2026-27", financial_year="2026-27", as_of_date=date(2026, 12, 28), draft_mode=True
        )
        extracted = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(pdf_bytes)).pages)
        assert "Dr. Dr." not in extracted, f"Duplicate Dr. found in {fid} PDF"
        assert "Dr. Martin (TEST DATA)" in extracted

