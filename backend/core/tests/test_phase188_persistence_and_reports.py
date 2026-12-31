import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import pytest
from django.contrib.auth import get_user_model
from django.db import close_old_connections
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
from employees.models import Employee

User = get_user_model()


@pytest.fixture
def phase188_env(db):
    admin = User.objects.create_user(
        username="p188_admin",
        email="p188_admin@example.invalid",
        password="DevPassword@2026",
        full_name="Phase188 Admin",
        role="admin",
        is_active=True,
    )
    viewer = User.objects.create_user(
        username="p188_viewer",
        email="p188_viewer@example.invalid",
        password="ViewerPassword@2026",
        full_name="Phase188 Viewer",
        role="viewer",
        is_active=True,
    )
    dept = Department.objects.create(name="General Medicine", code="GMED188")
    unit = DepartmentUnit.objects.create(unit_code="U188-1", unit_name="Unit I", department=dept)
    desig = Designation.objects.create(title="Assistant Professor", code="ASST188")

    india = CountryMaster.objects.create(code="IN", name="India")
    py = StateMaster.objects.create(country=india, code="22", full_code="IN.22", name="Puducherry")
    tn = StateMaster.objects.create(country=india, code="25", full_code="IN.25", name="Tamil Nadu")
    kkl_d = DistrictMaster.objects.create(country=india, state=py, code="637", full_code="IN.22.637", name="Karaikal")
    kkl_loc = LocationMaster.objects.create(
        country=india,
        state=py,
        district=kkl_d,
        settlement_code="IN.22.637.1",
        name="Kāraikāl",
        population=90000,
    )
    return {
        "admin": admin,
        "viewer": viewer,
        "dept": dept,
        "unit": unit,
        "desig": desig,
        "india": india,
        "py": py,
        "tn": tn,
        "kkl_d": kkl_d,
        "kkl_loc": kkl_loc,
    }


def test_phase188_employee_roundtrip_seven_year_experience_and_partial_update(phase188_env):
    client = APIClient()
    client.force_authenticate(user=phase188_env["admin"])

    payload = {
        "personal": {
            "salutation": "Dr.",
            "first_name": "Juliet",
            "last_name": "R",
            "full_name": "Dr. Juliet R",
            "father_name": "Ramasamy",
            "mother_name": "Lakshmi",
            "guardian_name": "Ramasamy",
            "guardian_relationship": "Father",
            "mother_tongue": "Tamil",
            "languages_known": [{"name": "Tamil", "read": True, "write": True, "speak": True}],
            "date_of_birth": "1990-05-10",
            "gender": "Female",
        },
        "contact": {
            "contact_number": "0987654321",
            "email": "juliet188@example.invalid",
            "emergency_contact_name": "Ramasamy",
        },
        "address": {
            "same_as_present": True,
            "present_address": "12 Beach Road, Karaikal",
            "present_city": "Kāraikāl",
            "present_state": "Puducherry",
            "present_pin": "609609",
            "permanent_address": "12 Beach Road, Karaikal",
            "permanent_city": "Kāraikāl",
            "permanent_state": "Puducherry",
            "permanent_pin": "609609",
        },
        "profession": {
            "profession": "Medical Faculty",
            "highest_qualification": "MD",
            "specialisation": "General Medicine",
            "medical_council_name": "Tamil Nadu Medical Council",
            "medical_council_reg_no": "0099123",
        },
        "qualifications": [
            {"degree_type": "mbbs", "subject": "Medicine", "passing_year": "2014", "college_name": "Madras Medical College"},
            {"degree_type": "md_ms", "subject": "General Medicine", "passing_year": "2019", "college_name": "Stanley Medical College"},
        ],
        "experiences": [
            {
                "role_key": "sr",
                "designation_title": "Senior Resident",
                "department": "General Medicine",
                "institution": "Chengalpattu Medical College",
                "from_date": "2019-12-01",
                "to_date": "2022-11-30",
                "is_ongoing": False,
                "is_teaching": True,
            },
            {
                "role_key": "asst_prof",
                "designation_title": "Assistant Professor",
                "department": "General Medicine",
                "institution": "Coimbatore Medical College",
                "from_date": "2022-12-01",
                "to_date": "2026-11-30",
                "is_ongoing": False,
                "is_teaching": True,
            },
        ],
        "employment": {
            "department": phase188_env["dept"].id,
            "unit": phase188_env["unit"].id,
            "designation": phase188_env["desig"].id,
            "date_of_joining": "2026-12-01",
            "current_position_joining_date": "2026-12-01",
            "employment_status": "Active",
            "nature_of_employment": "Permanent",
        },
        "identifiers": {
            "aebas_id": "00445566",
            "pan": "ABCDE1234F",
            "aadhaar": "123456789012",
            "abha_id": "00123456789012",
        },
        "declaration": {"remarks": "Verified synthetic test"},
    }

    res_d = client.post("/api/v1/employees/drafts/", {"current_step": 1, "payload": payload}, format="json")
    assert res_d.status_code == 201
    draft_id = res_d.data["id"]

    fin = client.post(f"/api/v1/employees/drafts/{draft_id}/finalize/", {"payload": payload}, format="json")
    assert fin.status_code == 200
    emp_id = fin.data["id"]

    # Retrieve via Employee Detail API and verify complete hydration
    detail = client.get(f"/api/v1/employees/{emp_id}/")
    assert detail.status_code == 200
    assert len(detail.data["qualifications"]) == 2
    assert len(detail.data["experience_periods"]) == 2
    assert detail.data["experience_summary"]["total_teaching_experience"] == "7 years, 0 months"
    assert detail.data["declaration_profile"]["aebas_id"] == "00445566"
    assert detail.data["extra_fields"]["registration_details"]["personal"]["father_name"] == "Ramasamy"

    # Update one field without sending qualifications/experiences -> existing rows must be preserved
    upd = client.post(
        f"/api/v1/employees/drafts/{draft_id}/finalize/",
        {
            "allow_update": True,
            "payload": {
                **payload,
                "qualifications": [],
                "experiences": [],
                "declaration": {"remarks": "Updated remark only"},
            },
        },
        format="json",
    )
    assert upd.status_code == 200
    detail2 = client.get(f"/api/v1/employees/{emp_id}/")
    assert len(detail2.data["qualifications"]) == 2
    assert len(detail2.data["experience_periods"]) == 2
    assert detail2.data["remarks"] == "Updated remark only"

    # Viewer must NOT receive sensitive IDs in declaration_profile
    vclient = APIClient()
    vclient.force_authenticate(user=phase188_env["viewer"])
    vdetail = vclient.get(f"/api/v1/employees/{emp_id}/")
    assert vdetail.status_code == 200
    assert "aebas_id" not in (vdetail.data["declaration_profile"] or {})


def test_phase188_accent_insensitive_karaikal_search(phase188_env):
    client = APIClient()
    client.force_authenticate(user=phase188_env["admin"])

    for q in ("Karaikal", "karaikal", "KARAIKAL", "Kāraikāl"):
        res = client.get(
            "/api/v1/locations/cities/",
            {"country_id": phase188_env["india"].id, "all_states": "1", "search": q},
        )
        assert res.status_code == 200
        names = [r["name"] for r in res.data["results"]]
        assert "Kāraikāl" in names
        match = next(r for r in res.data["results"] if r["name"] == "Kāraikāl")
        assert match["district_name"] == "Karaikal"
        assert match["state_name"] == "Puducherry"
        assert match["country_name"] == "India"


def test_phase188_report_exports_all_formats(phase188_env):
    client = APIClient()
    client.force_authenticate(user=phase188_env["admin"])
    Employee.objects.create(
        employee_id="EMP-188-R1",
        salutation="Dr.",
        first_name="Report",
        last_name="Faculty",
        full_name="Dr. Report Faculty",
        date_of_birth=date(1985, 1, 1),
        gender="Male",
        contact_number="0987654321",
        email="rep188@example.invalid",
        department=phase188_env["dept"],
        unit=phase188_env["unit"],
        designation=phase188_env["desig"],
        date_of_joining=date(2020, 6, 8),
        current_position_joining_date=date(2024, 6, 8),
        is_teaching=True,
        employment_status="Active",
        nature_of_employment="Permanent",
        full_part_time="Full-Time",
    )

    for rtype in ("unit_wise", "nmc_faculty", "annexure_a"):
        for fmt in ("xlsx", "pdf", "csv", "docx"):
            res = client.post(
                "/api/v1/reports/faculty/export/",
                {"report_key": rtype, "format": fmt, "scope": "filtered"},
                format="json",
            )
            assert res.status_code == 200, f"{rtype} {fmt} failed: {res.status_code}"
            assert len(res.content) > 100


@pytest.mark.django_db(transaction=True)
def test_phase188_concurrent_independent_sessions():
    # Create isolated users and run 5 independent concurrent sessions
    dept, _ = Department.objects.get_or_create(code="CONC188", defaults={"name": "Concurrency Dept"})
    desig, _ = Designation.objects.get_or_create(code="CONCD188", defaults={"title": "Lecturer"})
    users = []
    for i in range(5):
        u, _ = User.objects.get_or_create(
            username=f"conc_user_{i}",
            defaults={"email": f"conc_user_{i}@example.invalid", "full_name": f"Conc User {i}", "role": "admin", "is_active": True},
        )
        u.set_password("ConcPass@2026")
        u.save()
        users.append(u)

    def run_session(idx: int):
        close_old_connections()
        from django.db import connection
        with connection.cursor() as cur:
            cur.execute("PRAGMA busy_timeout=10000")
        c = APIClient()
        c.force_authenticate(user=users[idx])
        t0 = time.monotonic()
        r_me = c.get("/api/v1/auth/me/")
        r_list = c.get("/api/v1/employees/")
        r_dept = c.get("/api/v1/departments/")
        r_draft = None
        for _attempt in range(3):
            try:
                r_draft = c.post(
                    "/api/v1/employees/drafts/",
                    {
                        "current_step": 1,
                        "payload": {
                            "personal": {"first_name": f"Conc{idx}", "last_name": "Test", "date_of_birth": "1992-01-01"},
                            "employment": {"department": dept.id, "designation": desig.id, "date_of_joining": "2024-01-01"},
                        },
                    },
                    format="json",
                )
                if r_draft.status_code == 201:
                    break
                time.sleep(0.1 * (idx + 1))
            except Exception:
                time.sleep(0.05 * (idx + 1))
        dt = time.monotonic() - t0
        close_old_connections()
        return {
            "login": r_me.status_code,
            "list": r_list.status_code,
            "dept": r_dept.status_code,
            "draft": r_draft.status_code if r_draft else 500,
            "draft_id": r_draft.data.get("id") if (r_draft and r_draft.status_code == 201) else None,
            "elapsed": dt,
        }

    with ThreadPoolExecutor(max_workers=5) as ex:
        results = list(ex.map(run_session, range(5)))

    assert all(r["login"] == 200 for r in results)
    assert all(r["list"] == 200 for r in results)
    assert all(r["dept"] == 200 for r in results)
    assert all(r["draft"] == 201 for r in results)
    assert len({r["draft_id"] for r in results}) == 5
