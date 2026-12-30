import io
from datetime import date

import pytest
from openpyxl import load_workbook
from rest_framework.test import APIClient

from accounts.models import User
from core.calculations import calculate_student_progression, derive_student_batch
from core.models import AcademicYear, Course, Department
from students.models import PGStudent


def test_student_batch_derivations_and_progression():
    # 3-year course batch
    b3 = derive_student_batch(
        explicit_batch_label="",
        academic_start_date=date(2025, 7, 1),
        programme_duration_years=3,
    )
    assert b3["batch"] == "2025–2028"

    # 5-year course batch
    b5 = derive_student_batch(
        explicit_batch_label="",
        academic_start_date=date(2022, 7, 1),
        programme_duration_years=5,
    )
    assert b5["batch"] == "2022–2027"

    # Explicit stored batch preserved
    b_exp = derive_student_batch(
        explicit_batch_label="2023-2026",
        academic_start_date=date(2025, 7, 1),
        programme_duration_years=5,
    )
    assert b_exp["batch"] == "2023–2026"

    # Course with additional months
    b_extra = derive_student_batch(
        explicit_batch_label="",
        academic_start_date=date(2024, 6, 1),
        programme_duration_years=3,
        extra_months=6,
    )
    assert b_extra["batch"] == "2024–2028"
    assert b_extra["duration_display"] == "3 yrs 6 mos"

    # Academic calendar boundary (May 31 belongs to prior academic year)
    b_boundary = derive_student_batch(
        explicit_batch_label="",
        academic_start_date=date(2025, 5, 31),
        programme_duration_years=3,
        calendar_start_month=6,
        calendar_start_day=1,
    )
    assert b_boundary["batch"] == "2024–2027"

    # Leap-year admission (2024-02-29)
    b_leap = derive_student_batch(
        explicit_batch_label="",
        academic_start_date=date(2024, 2, 29),
        programme_duration_years=3,
    )
    assert b_leap["expected_completion_date"] == "2027-02-28"

    # Current study year label separated from academic year
    prog = calculate_student_progression(date(2023, 6, 1), 5, as_of=date(2026, 12, 28))
    assert prog["study_year_label"] == "Year 4"
    assert prog["current_academic_period"] == "2026–2027"

    prog_done = calculate_student_progression(date(2023, 6, 1), 3, completion_confirmed=True, as_of=date(2026, 12, 28))
    assert prog_done["study_year_label"] == "Completed"


@pytest.mark.django_db
def test_student_batch_filtering_and_export(db):
    admin = User.objects.create_user(
        username="p187_admin",
        email="p187_admin@example.invalid",
        password="Password123!",
        role=User.Role.ADMINISTRATOR,
        full_name="Phase187 Admin",
    )
    dept = Department.objects.create(name="Pathology", code="PATH187", display_order=1)
    ay22 = AcademicYear.objects.create(label="2022-2023", start_date=date(2022, 6, 1), end_date=date(2023, 5, 31))
    ay25 = AcademicYear.objects.create(label="2025-2026", start_date=date(2025, 6, 1), end_date=date(2026, 5, 31))
    c3 = Course.objects.create(name="MD Pathology", code="MDP187", department=dept, duration_years=3)
    c5 = Course.objects.create(name="MBBS", code="MBBS187", department=dept, duration_years=5)

    PGStudent.objects.create(
        student_id="00187S1",
        registration_number="00187R1",
        admission_number="00187A1",
        full_name="Meera Krishnan",
        date_of_birth=date(2000, 1, 15),
        gender="Female",
        contact_number="09876500187",
        email="meera187@example.invalid",
        address="Karaikal",
        academic_year=ay22,
        academic_start_date=date(2022, 7, 1),
        course=c5,
        department=dept,
        date_of_joining=date(2022, 7, 1),
        previous_qualification="HSC",
        previous_institution="GHSS",
    )
    PGStudent.objects.create(
        student_id="00187S2",
        registration_number="00187R2",
        admission_number="00187A2",
        full_name="Karthik Subramanian",
        date_of_birth=date(1998, 5, 20),
        gender="Male",
        contact_number="09876500188",
        email="karthik187@example.invalid",
        address="Karaikal",
        academic_year=ay25,
        academic_start_date=date(2025, 7, 1),
        course=c3,
        department=dept,
        date_of_joining=date(2025, 7, 1),
        previous_qualification="MBBS",
        previous_institution="VMCH",
    )

    client = APIClient()
    client.force_authenticate(user=admin)

    # Single batch filter
    r1 = client.get("/api/v1/reports/students/", {"batch": "2022–2027"})
    assert r1.status_code == 200
    assert r1.data["filtered_count"] == 1
    assert r1.data["records"][0]["student_id"] == "00187S1"
    assert r1.data["records"][0]["calculated_batch"]["batch"] == "2022–2027"

    # Multiple batch filter
    r2 = client.get("/api/v1/reports/students/", {"batches": "2022–2027,2025–2028"})
    assert r2.status_code == 200
    assert r2.data["filtered_count"] == 2

    # Export with batch & current_study_year columns
    exp = client.post(
        "/api/v1/exports/students/",
        {
            "format": "xlsx",
            "scope": "filtered",
            "batches": "2025–2028",
            "columns": ["student_id", "full_name", "batch", "current_study_year"],
        },
        format="json",
    )
    assert exp.status_code == 200
    wb = load_workbook(io.BytesIO(exp.content))
    flat = "\n".join(str(cell.value or "") for row in wb.active.iter_rows() for cell in row)
    assert "2025–2028" in flat
    assert "Karthik Subramanian" in flat
    assert "Meera Krishnan" not in flat
