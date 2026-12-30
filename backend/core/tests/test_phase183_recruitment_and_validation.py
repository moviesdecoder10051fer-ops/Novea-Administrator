import io
import json
from datetime import date

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command
from pypdf import PdfReader

from accounts.models import User
from core.models import Department, Designation, InstitutionMaster, ProposedInstitution
from core.validators import validate_experience_periods
from declarations.services import render_declaration_from_draft_payload
from recruitment.models import Application, JobOpening


@pytest.mark.django_db
class TestPhase183Unified:
    def test_experience_date_validation_five_attempts(self):
        base = {
            "designation": "Junior Resident",
            "institution": "VMMCH",
            "from_date": "2020-06-09",
            "to_date": "2022-06-08",
            "is_ongoing": False,
        }
        assert len(validate_experience_periods([base], as_of=date(2026, 12, 30))) == 1

        # Attempt 1: Duplicate period
        with pytest.raises(ValidationError):
            validate_experience_periods(
                [base, {"designation": "Senior Resident", "institution": "GH Hospital", "from_date": "2020-06-09", "to_date": "2022-06-08", "is_ongoing": False}],
                as_of=date(2026, 12, 30),
            )

        # Attempt 2: Overlapping period
        with pytest.raises(ValidationError) as exc2:
            validate_experience_periods(
                [base, {"designation": "Senior Resident", "institution": "GH Hospital", "from_date": "2022-01-01", "to_date": "2023-01-01", "is_ongoing": False}],
                as_of=date(2026, 12, 30),
            )
        assert "09/06/2022" in str(exc2.value)

        # Attempt 3: Missing To Date when Currently Working unchecked
        with pytest.raises(ValidationError):
            validate_experience_periods(
                [base, {"designation": "Senior Resident", "institution": "GH Hospital", "from_date": "2022-06-09", "to_date": "", "is_ongoing": False}],
                as_of=date(2026, 12, 30),
            )

        # Attempt 4 & 5: Valid sequential + Currently Working
        ok = validate_experience_periods(
            [
                base,
                {"designation": "Senior Resident", "institution": "GH Hospital", "from_date": "2022-06-09", "to_date": "2023-06-08", "is_ongoing": False},
                {"designation": "Tutor", "institution": "VMMCH", "from_date": "2023-06-09", "to_date": "", "is_ongoing": True},
            ],
            as_of=date(2026, 12, 30),
        )
        assert len(ok) == 3

    def test_institution_directory_and_public_allowlist(self, client):
        call_command("sync_institutions")
        assert InstitutionMaster.objects.filter(official_name__icontains="Vinayaka Mission").exists()

        res = client.get("/api/v1/public/institutions/?search=Vinayaka")
        assert res.status_code == 200
        assert any("Vinayaka Mission" in r["affiliated_university"] for r in res.json())

        prop = client.post(
            "/api/v1/public/institutions/propose/",
            {"proposed_name": "Regional Medical Institute", "city": "Karaikal"},
            content_type="application/json",
        )
        assert prop.status_code == 201
        assert ProposedInstitution.objects.filter(proposed_name="Regional Medical Institute").exists()
        assert not InstitutionMaster.objects.filter(official_name="Regional Medical Institute").exists()

        pm = client.get("/api/v1/public/masters/")
        assert pm.status_code == 200
        assert "masters" in pm.json()

    def test_public_five_step_fresher_closed_vacancy_and_drafts(self, client):
        dept = Department.objects.create(code="MED183", name="General Medicine 183")
        desig = Designation.objects.create(code="SR183", title="Senior Resident 183")
        open_job = JobOpening.objects.create(
            title="Senior Resident - Medicine",
            code="MED-SR-183",
            department=dept,
            designation=desig,
            is_published=True,
        )
        closed_job = JobOpening.objects.create(
            title="Closed Vacancy",
            code="CLOSED-183",
            department=dept,
            designation=desig,
            is_published=False,
        )

        # Draft save & resume
        d_res = client.post(
            "/api/v1/recruitment/public/drafts/",
            {"current_step": 2, "payload": {"firstName": "Anitha"}},
            content_type="application/json",
        )
        assert d_res.status_code == 201
        tok = d_res.json()["draft_token"]
        g_res = client.get(f"/api/v1/recruitment/public/drafts/{tok}/")
        assert g_res.status_code == 200 and g_res.json()["payload"]["firstName"] == "Anitha"

        # Reject closed vacancy
        bad = client.post(
            "/api/v1/recruitment/public/apply/",
            {
                "first_name": "Anitha",
                "contact_number": "9876543210",
                "present_address": "Karaikal, Puducherry",
                "job_opening": str(closed_job.id),
                "consent_accepted": "true",
            },
        )
        assert bad.status_code == 400

        # Accept Fresher without optional DOB / email
        ok = client.post(
            "/api/v1/recruitment/public/apply/",
            {
                "salutation": "Dr.",
                "first_name": "Anitha",
                "last_name": "M",
                "contact_number": "9876543210",
                "present_address": "Karaikal, Puducherry",
                "job_opening": str(open_job.id),
                "highest_qualification": "MD",
                "experience_type": "Fresher",
                "languages_known": json.dumps([{"name": "Tamil", "read": True, "write": True, "speak": True}]),
                "consent_accepted": "true",
            },
        )
        assert ok.status_code == 201
        app = Application.objects.get(reference_number=ok.json()["reference_number"])
        assert app.applicant.full_name == "Dr. Anitha M"
        assert app.preferred_department_id == dept.id

    def test_declaration_underlines_blank_and_populated(self):
        blank_pdf = render_declaration_from_draft_payload(
            payload={"personal": {}, "contact": {}, "address": {}, "employment": {}, "qualifications": [], "experiences": []},
            form_id="faculty_sr_tutor",
            as_of_date=date(2026, 12, 30),
            draft_mode=True,
        )
        pop_pdf = render_declaration_from_draft_payload(
            payload={
                "personal": {"salutation": "Dr.", "first_name": "Meera", "last_name": "S", "date_of_birth": "1990-05-14"},
                "employment": {"department_name": "Obstetrics and Gynaecology", "designation_title": "Associate Professor"},
                "experiences": [
                    {"role_key": "jr", "department": "OBG", "institution": "VMMCH", "from_date": "2020-06-08", "to_date": "2021-06-07", "is_ongoing": False, "is_teaching": True}
                ],
            },
            form_id="faculty_sr_tutor",
            as_of_date=date(2026, 12, 30),
            draft_mode=True,
        )
        assert len(PdfReader(io.BytesIO(blank_pdf)).pages) >= 5
        pop_text = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pop_pdf)).pages)
        assert "Dr. Meera S" in pop_text
        assert "14/05/1990" in pop_text
        assert "12. Details of Teaching experience till date:" in pop_text
