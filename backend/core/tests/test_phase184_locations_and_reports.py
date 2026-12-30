import io
from datetime import date

import pytest
from docx import Document
from openpyxl import load_workbook
from pypdf import PdfReader
from rest_framework.test import APIClient

from accounts.models import User
from core.models import (
    AcademicYear,
    CountryMaster,
    Course,
    Department,
    DepartmentUnit,
    Designation,
    DistrictMaster,
    LocationMaster,
    StateMaster,
)
from employees.models import Employee
from recruitment.models import Applicant, Application, JobOpening
from students.models import PGStudent


@pytest.fixture
def seed_phase184(db):
    admin = User.objects.create_user(
        username="p184_admin",
        email="p184_admin@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        full_name="Phase184 Admin",
    )
    viewer = User.objects.create_user(
        username="p184_viewer",
        email="p184_viewer@example.invalid",
        password="Password123!",
        role=User.Role.VIEWER,
        full_name="Phase184 Viewer",
        can_view_faculty_reports=True,
        can_export_faculty_reports=False,
        can_print_faculty_reports=False,
    )
    dept = Department.objects.create(name="General Medicine", code="GM184", display_order=1)
    unit = DepartmentUnit.objects.create(department=dept, unit_code="GM184-U1", unit_name="Unit I", display_order=1)
    desig = Designation.objects.create(title="Professor", code="PROF184", priority=1, display_order=1)
    ay = AcademicYear.objects.create(label="2026-2027", start_date=date(2026, 7, 1), end_date=date(2027, 6, 30), is_current=True)
    course = Course.objects.create(name="MD General Medicine", code="MDGM184", department=dept, duration_years=3)

    india = CountryMaster.objects.create(code="IN", name="India", is_active=True)
    tn = StateMaster.objects.create(country=india, code="TN", full_code="IN.TN", name="Tamil Nadu", is_active=True)
    dist_ngp = DistrictMaster.objects.create(country=india, state=tn, code="NGP", full_code="IN.TN.NGP", name="Nagapattinam", is_active=True)
    dist_myd = DistrictMaster.objects.create(country=india, state=tn, code="MYD", full_code="IN.TN.MYD", name="Mayiladuthurai", is_active=True)
    loc_ngp = LocationMaster.objects.create(
        country=india, state=tn, district=dist_ngp, settlement_code="LOC-NGP", name="Nagapattinam", location_type="City", is_active=True
    )
    loc_tgb = LocationMaster.objects.create(
        country=india, state=tn, district=dist_myd, settlement_code="LOC-TGB", name="Tharangambadi", location_type="Town", is_active=True
    )

    emp = Employee.objects.create(
        employee_id="00184EMP",
        salutation="Dr.",
        first_name="Kavitha",
        last_name="R",
        full_name="Dr. Kavitha R",
        department=dept,
        unit=unit,
        designation=desig,
        employee_category="Teaching",
        employment_type="Regular",
        employment_status="Active",
        date_of_birth=date(1985, 5, 10),
        gender="Female",
        date_of_joining=date(2020, 6, 15),
        contact_number="09876543210",
        email="kavitha184@example.invalid",
        address="Karaikal",
    )

    student = PGStudent.objects.create(
        student_id="00184STU",
        registration_number="00184REG",
        full_name="Arjun S",
        date_of_birth=date(1998, 2, 14),
        gender="Male",
        academic_year=ay,
        academic_start_date=date(2026, 7, 1),
        course=course,
        department=dept,
        date_of_joining=date(2026, 7, 1),
        student_status="Active",
        contact_number="09123456789",
        address="Karaikal",
    )

    job = JobOpening.objects.create(
        code="JOB-184",
        title="Assistant Professor GM",
        department=dept,
        designation=desig,
    )
    applicant = Applicant.objects.create(
        full_name="Dr. Bala Murugan",
        date_of_birth=date(1990, 4, 12),
        gender="Male",
        email="bala184@example.invalid",
        contact_number="09988776655",
        present_address="Karaikal",
    )
    app = Application.objects.create(
        reference_number="APP-184-001",
        tracking_token="tok184secret",
        tracking_token_expires_at="2027-01-01T00:00:00Z",
        applicant=applicant,
        job_opening=job,
        preferred_department=dept,
        preferred_designation=desig,
        status=Application.Status.SHORTLISTED,
    )

    return {
        "admin": admin,
        "viewer": viewer,
        "dept": dept,
        "unit": unit,
        "desig": desig,
        "india": india,
        "tn": tn,
        "dist_ngp": dist_ngp,
        "dist_myd": dist_myd,
        "loc_ngp": loc_ngp,
        "loc_tgb": loc_tgb,
        "emp": emp,
        "student": student,
        "app": app,
    }


@pytest.mark.django_db
def test_location_defaults_and_city_first_district_resolution(seed_phase184):
    client = APIClient()
    client.force_authenticate(user=seed_phase184["admin"])

    countries = client.get("/api/v1/locations/countries/", {"search": "India"})
    assert countries.status_code == 200
    country_list = countries.data["results"] if isinstance(countries.data, dict) else countries.data
    assert any(c["code"] == "IN" and c["name"] == "India" for c in country_list)

    states = client.get("/api/v1/locations/states/", {"country_id": seed_phase184["india"].id, "search": "Tamil Nadu"})
    assert states.status_code == 200
    state_list = states.data["results"] if isinstance(states.data, dict) else states.data
    assert any(s["name"] == "Tamil Nadu" for s in state_list)

    cities = client.get("/api/v1/locations/cities/", {"state_id": seed_phase184["tn"].id, "search": "Tharangambadi"})
    assert cities.status_code == 200
    assert len(cities.data["results"]) == 1
    city = cities.data["results"][0]
    assert city["name"] == "Tharangambadi"
    assert city["district_id"] == seed_phase184["dist_myd"].id
    assert city["district_name"] == "Mayiladuthurai"
    assert city["state_name"] == "Tamil Nadu"


@pytest.mark.django_db
@pytest.mark.parametrize(
    "total_records,page_size,expected_pages,last_page_count",
    [
        (0, 30, 1, 0),
        (1, 30, 1, 1),
        (29, 30, 1, 29),
        (30, 30, 1, 30),
        (31, 30, 2, 1),
        (300, 30, 10, 30),
        (307, 30, 11, 7),
        (1000, 200, 5, 200),
    ],
)
def test_employee_report_server_pagination_counts(seed_phase184, total_records, page_size, expected_pages, last_page_count):
    Employee.objects.all().delete()
    if total_records > 0:
        objs = [
            Employee(
                employee_id=f"P184-{i:05d}",
                first_name=f"Emp{i}",
                full_name=f"Emp{i}",
                date_of_birth=date(1988, 1, 1),
                date_of_joining=date(2020, 1, 1),
                gender="Male",
                contact_number=f"098000{i:04d}",
                address="Karaikal",
                department=seed_phase184["dept"],
                designation=seed_phase184["desig"],
                employment_status="Active",
            )
            for i in range(total_records)
        ]
        Employee.objects.bulk_create(objs, batch_size=500)

    client = APIClient()
    client.force_authenticate(user=seed_phase184["admin"])

    res = client.get("/api/v1/reports/employees/", {"page": expected_pages, "page_size": page_size})
    assert res.status_code == 200
    assert res.data["total_records"] == total_records
    assert res.data["filtered_count"] == total_records
    assert res.data["total_pages"] == expected_pages
    assert res.data["page"] == expected_pages
    assert len(res.data["records"]) == last_page_count


@pytest.mark.django_db
@pytest.mark.parametrize("fmt", ["xlsx", "pdf", "csv", "docx"])
def test_all_report_exports_formats_and_scopes(seed_phase184, fmt):
    client = APIClient()
    client.force_authenticate(user=seed_phase184["admin"])

    endpoints = [
        (
            "/api/v1/exports/employees/",
            {
                "format": fmt,
                "scope": "current_page",
                "page": 1,
                "page_size": 30,
                "columns": ["employee_id", "full_name", "department_name"],
            },
            "00184EMP",
        ),
        (
            "/api/v1/exports/students/",
            {
                "format": fmt,
                "scope": "filtered",
                "columns": ["student_id", "registration_number", "full_name"],
            },
            "00184STU",
        ),
        (
            "/api/v1/reports/faculty/export/",
            {
                "report_key": "unit_wise",
                "format": fmt,
                "scope": "filtered",
                "visible_columns": ["sr_no", "name", "designation"],
            },
            "Kavitha",
        ),
        (
            "/api/v1/recruitment/reports/export/",
            {
                "format": fmt,
                "scope": "filtered",
                "columns": ["reference_number", "applicant_name", "status"],
            },
            "APP-184-001",
        ),
    ]

    for url, payload, expected_text in endpoints:
        res = client.post(url, payload, format="json")
        assert res.status_code == 200, f"{url} ({fmt}) failed: {res.status_code} {res.content[:200]}"
        content = res.content
        if fmt == "xlsx":
            wb = load_workbook(io.BytesIO(content))
            ws = wb.active
            flat = "\n".join(str(cell.value or "") for row in ws.iter_rows() for cell in row)
            assert expected_text in flat
        elif fmt == "pdf":
            assert content.startswith(b"%PDF")
            reader = PdfReader(io.BytesIO(content))
            assert len(reader.pages) >= 1
        elif fmt == "csv":
            text = content.decode("utf-8-sig")
            assert expected_text in text
        elif fmt == "docx":
            doc = Document(io.BytesIO(content))
            flat = "\n".join(
                [p.text for p in doc.paragraphs]
                + [cell.text for tbl in doc.tables for row in tbl.rows for cell in row.cells]
            )
            assert expected_text in flat


@pytest.mark.django_db
def test_viewer_cannot_export_faculty_reports(seed_phase184):
    viewer_client = APIClient()
    viewer_client.force_authenticate(user=seed_phase184["viewer"])
    res = viewer_client.post(
        "/api/v1/reports/faculty/export/",
        {"report_key": "unit_wise", "format": "docx", "scope": "filtered"},
        format="json",
    )
    assert res.status_code == 403
