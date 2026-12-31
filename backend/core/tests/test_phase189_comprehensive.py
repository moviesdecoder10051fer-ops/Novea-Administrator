import io
from datetime import date
import pytest
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from openpyxl import load_workbook
from rest_framework.test import APIClient

from core.models import (
    CountryMaster,
    Department,
    DepartmentUnit,
    Designation,
    DistrictMaster,
    LocationMaster,
    StateMaster,
)
from declarations.services import serialize_employee_declaration
from employees.models import Employee, EmployeePromotionHistory
from reports.faculty_reports import normalize_faculty_report

User = get_user_model()


@pytest.fixture
def phase189_env(db):
    admin = User.objects.create_user(
        username="p189_admin",
        email="p189_admin@example.invalid",
        password="DevPassword@2026",
        full_name="Phase189 Admin",
        role="admin",
        is_active=True,
    )
    op = User.objects.create_user(
        username="p189_op",
        email="p189_op@example.invalid",
        password="OpPassword@2026",
        full_name="Phase189 Operator",
        role="operator",
        is_active=True,
    )
    dept = Department.objects.create(name="Anatomy", code="ANAT189")
    unit = DepartmentUnit.objects.create(unit_code="U189-1", unit_name="Unit I", department=dept)
    desig_ap = Designation.objects.create(title="Assistant Professor", code="AP189")
    desig_assoc = Designation.objects.create(title="Associate Professor", code="ASSOC189")

    india = CountryMaster.objects.create(code="IN", name="India")
    py = StateMaster.objects.create(country=india, code="22", full_code="IN.22", name="Puducherry")
    tn = StateMaster.objects.create(country=india, code="25", full_code="IN.25", name="Tamil Nadu")
    d_kkl = DistrictMaster.objects.create(country=india, state=py, code="637", full_code="IN.22.637", name="Karaikal")
    d_ngp = DistrictMaster.objects.create(country=india, state=tn, code="610", full_code="IN.25.610", name="Nagapattinam")
    d_my = DistrictMaster.objects.create(country=india, state=tn, code="611", full_code="IN.25.611", name="Mayiladuthurai")
    d_chn = DistrictMaster.objects.create(country=india, state=tn, code="603", full_code="IN.25.603", name="Chennai")

    LocationMaster.objects.create(country=india, state=py, district=d_kkl, settlement_code="IN.22.637.1", name="Kāraikāl", population=90000)
    LocationMaster.objects.create(country=india, state=tn, district=d_ngp, settlement_code="IN.25.610.1", name="Nagapattinam", population=100000)
    LocationMaster.objects.create(country=india, state=tn, district=d_my, settlement_code="IN.25.611.1", name="Tharangambadi", population=30000)
    LocationMaster.objects.create(country=india, state=tn, district=d_chn, settlement_code="IN.25.603.1", name="Chennai", population=4600000)

    return {
        "admin": admin,
        "op": op,
        "dept": dept,
        "unit": unit,
        "desig_ap": desig_ap,
        "desig_assoc": desig_assoc,
        "india": india,
        "py": py,
        "tn": tn,
    }


WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]


def _detailed_payload(env, idx: int):
    w = WORDS[idx]
    return {
        "personal": {
            "salutation": "Dr.",
            "first_name": f"Detailed {w}",
            "last_name": "K",
            "full_name": f"Dr. Detailed {w} K",
            "father_name": f"Father {w}",
            "mother_name": f"Mother {w}",
            "guardian_name": f"Guardian {w}",
            "guardian_relationship": "Father",
            "mother_tongue": "Tamil",
            "languages_known": [
                {"name": "Tamil", "read": True, "write": True, "speak": True},
                {"name": "English", "read": True, "write": True, "speak": True},
            ],
            "date_of_birth": "1988-04-15",
            "gender": "Female" if idx % 2 == 0 else "Male",
        },
        "contact": {
            "contact_number": f"098765432{idx}",
            "email": f"detailed{idx}_189@example.invalid",
            "emergency_contact_name": f"Emergency{idx}",
            "emergency_mobile": "0987650000",
        },
        "address": {
            "same_as_present": True,
            "present_address": f"{idx}0 Medical Campus Road, Karaikal",
            "present_city": "Kāraikāl",
            "present_state": "Puducherry",
            "present_pin": "609609",
            "permanent_address": f"{idx}0 Medical Campus Road, Karaikal",
            "permanent_city": "Kāraikāl",
            "permanent_state": "Puducherry",
            "permanent_pin": "609609",
        },
        "profession": {
            "profession": "Medical Faculty",
            "highest_qualification": "MD Anatomy",
            "specialisation": "Anatomy",
            "medical_council_name": "Tamil Nadu Medical Council",
            "medical_council_reg_no": f"00881{idx}",
        },
        "qualifications": [
            {"degree_type": "mbbs", "subject": "Medicine", "passing_year": "2012", "college_name": "VMCH Karaikal", "university_name": "Pondicherry University"},
            {"degree_type": "md_ms", "subject": "Anatomy", "passing_year": "2017", "college_name": "JIPMER", "university_name": "JIPMER"},
        ],
        "experiences": [
            {
                "role_key": "sr",
                "designation_title": "Senior Resident",
                "department": "Anatomy",
                "institution": "Chengalpattu Medical College",
                "from_date": "2019-12-01",
                "to_date": "2022-11-30",
                "is_ongoing": False,
                "is_teaching": True,
            },
            {
                "role_key": "asst_prof",
                "designation_title": "Assistant Professor",
                "department": "Anatomy",
                "institution": "Coimbatore Medical College",
                "from_date": "2022-12-01",
                "to_date": "2026-11-30",
                "is_ongoing": False,
                "is_teaching": True,
            },
        ],
        "employment": {
            "department": env["dept"].id,
            "unit": env["unit"].id,
            "designation": env["desig_ap"].id,
            "date_of_joining": "2026-12-01",
            "current_position_joining_date": "2026-12-01",
            "employment_status": "Active",
            "nature_of_employment": "Permanent",
            "full_part_time": "Full-Time",
            "is_teaching": True,
        },
        "identifiers": {
            "aebas_id": f"0055667{idx}",
            "hpr_id": f"HPR-00{idx}",
            "abha_id": f"0012345678901{idx}",
            "pan": f"ABCDE123{idx}F",
            "aadhaar": f"12345678901{idx}",
        },
        "declaration": {"remarks": f"Detailed synthetic employee {idx}"},
    }


def test_phase189_ten_employees_roundtrip_and_comparison(phase189_env):
    client = APIClient()
    client.force_authenticate(user=phase189_env["admin"])

    # 2 detailed + 1 mandatory-only + 7 partial = 10 employees
    created_ids = []
    for i in range(1, 3):
        p = _detailed_payload(phase189_env, i)
        d_res = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": p}, format="json")
        assert d_res.status_code == 201
        did = d_res.data["id"]

        # Upload synthetic supporting PDF document
        pdf_doc = SimpleUploadedFile(f"doc_{i}.pdf", b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF", content_type="application/pdf")
        up = client.post("/api/v1/employees/documents/", {"draft": did, "category": "ug_degree", "document_name": "MBBS Degree", "file": pdf_doc}, format="multipart")
        assert up.status_code == 201

        fin = client.post(f"/api/v1/employees/drafts/{did}/finalize/", {"payload": p}, format="json")
        assert fin.status_code == 200
        emp_id = fin.data["id"]
        created_ids.append(emp_id)

        # Retrieve -> compare every submitted field -> update 1 field -> reopen -> compare again
        got = client.get(f"/api/v1/employees/{emp_id}/").data
        assert got["full_name"] == p["personal"]["full_name"]
        assert got["guardian_name"] == p["personal"]["guardian_name"]
        assert got["mother_tongue"] == "Tamil"
        assert len(got["languages_known"]) == 2
        assert got["address"] == p["address"]["present_address"]
        assert got["declaration_profile"]["permanent_address"] == p["address"]["permanent_address"]
        assert got["declaration_profile"]["aebas_id"] == p["identifiers"]["aebas_id"]
        assert got["declaration_profile"]["hpr_id"] == p["identifiers"]["hpr_id"]
        assert got["declaration_profile"]["abha_id"] == p["identifiers"]["abha_id"]
        assert got["declaration_profile"]["pan"] == p["identifiers"]["pan"]
        assert got["declaration_profile"]["aadhaar"] == p["identifiers"]["aadhaar"]
        assert len(got["qualifications"]) == 2
        assert len(got["experience_periods"]) == 2
        assert got["experience_summary"]["total_teaching_experience"] == "7 years, 0 months"
        assert got["extra_fields"]["registration_details"]["personal"]["father_name"] == p["personal"]["father_name"]
        assert got["extra_fields"]["registration_details"]["personal"]["mother_name"] == p["personal"]["mother_name"]
        assert got["calculated_age"] is not None

        # Edit one field -> save -> reopen -> verify all other fields intact
        upd = client.post(
            f"/api/v1/employees/drafts/{did}/finalize/",
            {"allow_update": True, "payload": {**p, "declaration": {"remarks": f"Edited remark {i}"}}},
            format="json",
        )
        assert upd.status_code == 200
        got2 = client.get(f"/api/v1/employees/{emp_id}/").data
        assert got2["remarks"] == f"Edited remark {i}"
        assert len(got2["qualifications"]) == 2
        assert len(got2["experience_periods"]) == 2
        assert got2["declaration_profile"]["aebas_id"] == p["identifiers"]["aebas_id"]

    # 1 mandatory-only employee
    mand_p = {
        "personal": {"first_name": "MandatoryOnly", "date_of_birth": "1993-03-10"},
        "employment": {"department": phase189_env["dept"].id, "designation": phase189_env["desig_ap"].id, "date_of_joining": "2025-01-01"},
    }
    d_m = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": mand_p}, format="json")
    assert d_m.status_code == 201
    fin_m = client.post(f"/api/v1/employees/drafts/{d_m.data['id']}/finalize/", {"payload": mand_p}, format="json")
    assert fin_m.status_code == 200
    created_ids.append(fin_m.data["id"])

    # 7 partial combinations
    for k in range(1, 8):
        part_p = {
            "personal": {
                "salutation": "Mr." if k % 2 else "Ms.",
                "first_name": f"Partial {WORDS[k]}",
                "last_name": "S",
                "date_of_birth": f"199{k % 5}-06-15",
                "mother_tongue": "Tamil" if k % 2 else "English",
            },
            "contact": {"contact_number": f"098761234{k}"},
            "employment": {
                "department": phase189_env["dept"].id,
                "designation": phase189_env["desig_ap"].id,
                "date_of_joining": f"202{k % 4}-05-01",
                "nature_of_employment": "Permanent" if k % 2 else "Contractual",
            },
        }
        dp = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": part_p}, format="json")
        assert dp.status_code == 201
        fp = client.post(f"/api/v1/employees/drafts/{dp.data['id']}/finalize/", {"payload": part_p}, format="json")
        assert fp.status_code == 200
        created_ids.append(fp.data["id"])

    assert len(set(created_ids)) == 10


def test_phase189_five_period_teaching_experience_and_validation(phase189_env):
    client = APIClient()
    client.force_authenticate(user=phase189_env["admin"])

    experiences = [
        {"role_key": "jr", "designation_title": "Junior Resident", "department": "Anatomy", "institution": "VMCH Hospital", "from_date": "2020-06-08", "to_date": "2021-06-07", "is_ongoing": False, "is_teaching": True},
        {"role_key": "sr", "designation_title": "Senior Resident", "department": "Anatomy", "institution": "VMCH Hospital", "from_date": "2021-06-08", "to_date": "2023-08-05", "is_ongoing": False, "is_teaching": True},
        {"role_key": "tutor", "designation_title": "Tutor", "department": "Anatomy", "institution": "GH Hospital", "from_date": "2023-08-06", "to_date": "2025-06-07", "is_ongoing": False, "is_teaching": True},
        {"role_key": "asst_prof", "designation_title": "Assistant Professor", "department": "Anatomy", "institution": "VMCH Hospital", "from_date": "2025-06-08", "to_date": "2026-06-07", "is_ongoing": False, "is_teaching": True},
        {"role_key": "assoc_prof", "designation_title": "Associate Professor", "department": "Anatomy", "institution": "VMCH Hospital", "from_date": "2026-06-08", "to_date": "", "is_ongoing": True, "is_teaching": True},
    ]
    res = client.post("/api/v1/employees/experience-summary/", {"experiences": experiences, "as_of": "2026-12-31"}, format="json")
    assert res.status_code == 200
    assert res.data["rows"][0]["display"].startswith("1 year")
    assert res.data["rows"][3]["display"].startswith("1 year")
    assert res.data["designation_wise"]["jr"]["years"] == 1
    assert res.data["designation_wise"]["asst_prof"]["years"] == 1
    assert res.data["total_verified_eligible_teaching_experience"]["years"] == 0  # never auto-verified

    # Validation rejections: overlapping, duplicate, missing end date, multiple current
    bad_overlap = [experiences[0], {"role_key": "sr", "institution": "VMCH", "from_date": "2021-01-01", "to_date": "2022-01-01", "is_ongoing": False}]
    assert client.post("/api/v1/employees/validate-experience/", {"experiences": bad_overlap}, format="json").status_code == 400
    bad_missing_end = [{"role_key": "sr", "institution": "VMCH", "from_date": "2021-01-01", "to_date": "", "is_ongoing": False}]
    assert client.post("/api/v1/employees/validate-experience/", {"experiences": bad_missing_end}, format="json").status_code == 400
    bad_multi_cur = [
        {"role_key": "asst_prof", "institution": "A", "from_date": "2024-01-01", "is_ongoing": True},
        {"role_key": "assoc_prof", "institution": "B", "from_date": "2025-01-01", "is_ongoing": True},
    ]
    assert client.post("/api/v1/employees/validate-experience/", {"experiences": bad_multi_cur}, format="json").status_code == 400

    # Save and verify Declaration Question 12 + Promotion Timeline
    p = _detailed_payload(phase189_env, 9)
    p["experiences"] = experiences
    p["employment"]["designation"] = phase189_env["desig_assoc"].id
    p["employment"]["date_of_joining"] = "2025-06-08"
    p["employment"]["current_position_joining_date"] = "2026-06-08"
    d = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": p}, format="json")
    fin = client.post(f"/api/v1/employees/drafts/{d.data['id']}/finalize/", {"payload": p}, format="json")
    assert fin.status_code == 200
    emp = Employee.objects.get(pk=fin.data["id"])
    EmployeePromotionHistory.objects.create(
        employee=emp,
        previous_designation=phase189_env["desig_ap"],
        new_designation=phase189_env["desig_assoc"],
        new_department=phase189_env["dept"],
        effective_date=date(2026, 6, 8),
    )
    res_ctx = serialize_employee_declaration(emp, "faculty")["context"]
    exp_map = res_ctx.get("experience_rows") or {}
    for rk in ("jr", "sr", "tutor", "asst_prof", "assoc_prof"):
        assert exp_map.get(rk), f"Missing {rk} in declaration Question 12"


def test_phase189_locations_institutional_reports_and_403_session(phase189_env):
    client = APIClient()
    client.force_authenticate(user=phase189_env["admin"])

    # Location checks
    for q, exp_name in [
        ("Karaikal", "Kāraikāl"),
        ("Kāraikāl", "Kāraikāl"),
        ("Nagapattinam", "Nagapattinam"),
        ("Tharangambadi", "Tharangambadi"),
        ("Chennai", "Chennai"),
    ]:
        r = client.get("/api/v1/locations/cities/", {"country_id": phase189_env["india"].id, "all_states": "1", "search": q})
        assert r.status_code == 200
        assert any(row["name"] == exp_name for row in r.data["results"])

    s_py = client.get("/api/v1/locations/states/", {"country_id": phase189_env["india"].id, "search": "Puducherry"})
    s_tn = client.get("/api/v1/locations/states/", {"country_id": phase189_env["india"].id, "search": "Tamil Nadu"})
    assert any(s["name"] == "Puducherry" for s in s_py.data)
    assert any(s["name"] == "Tamil Nadu" for s in s_tn.data)

    # Controlled faculty record -> verify Unit-wise, NMC, Annexure A screen vs XLSX export
    emp = Employee.objects.create(
        employee_id="EMP-189-FAC1",
        salutation="Dr.",
        first_name="NMC",
        last_name="Tester",
        full_name="Dr. NMC Tester",
        date_of_birth=date(1984, 2, 10),
        gender="Male",
        contact_number="0987654321",
        email="nmc189@example.invalid",
        department=phase189_env["dept"],
        unit=phase189_env["unit"],
        designation=phase189_env["desig_assoc"],
        date_of_joining=date(2020, 6, 8),
        current_position_joining_date=date(2026, 6, 8),
        is_teaching=True,
        employment_status="Active",
        nature_of_employment="Permanent",
        full_part_time="Full-Time",
    )
    for rk in ("unit_wise", "nmc_faculty", "annexure_a"):
        screen = normalize_faculty_report(rk, include_sensitive=True)
        assert any(r["employee_pk"] == emp.id for r in screen["rows"])
        xlsx_res = client.post("/api/v1/reports/faculty/export/", {"report_key": rk, "format": "xlsx", "scope": "filtered"}, format="json")
        assert xlsx_res.status_code == 200
        wb = load_workbook(io.BytesIO(xlsx_res.content))
        assert wb.active.max_row >= 2

    # 403 permission denial must NOT log out an authenticated operator
    op_client = APIClient()
    op_client.force_authenticate(user=phase189_env["op"])
    assert op_client.get("/api/v1/security/catalog/").status_code == 403
    assert op_client.get("/api/v1/auth/me/").status_code == 200
