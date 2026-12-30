import io
from datetime import date

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from openpyxl import Workbook
from pypdf import PdfReader

from accounts.models import User
from core.calculations import calculate_calendar_duration, summarize_employee_experience
from core.models import CountryMaster, Department, Designation, DistrictMaster, LocationMaster, MasterItem, StateMaster
from declarations.models import EmployeeExperiencePeriod
from declarations.services import render_declaration_pdf
from employees.models import Employee


@pytest.mark.django_db
class TestPhase182Integration:
    def _make_users(self):
        dev = User.objects.create_user(username="dev182", email="dev182@example.org", password="Dev@182Password", role="admin", can_manage_developer_masters=True)
        op = User.objects.create_user(username="op182", email="op182@example.org", password="Op@182Password", role="operator")
        return dev, op

    def test_masters_and_rbac(self, client):
        call_command("seed_phase182_masters")
        dev, op = self._make_users()

        client.force_login(op)
        r = client.get("/api/v1/masters/options/")
        assert r.status_code == 200
        masters = r.json()["masters"]
        assert any(m["name"] == "Tamil" for m in masters["language"])
        assert any(m["name"] == "Father" for m in masters["relationship"])
        assert any(m["name"] == "Teaching Faculty" for m in masters["profession"])
        assert any(m["name"] == "MBBS" for m in masters["qualification"])
        assert any(m["name"] == "Obstetrics and Gynaecology" for m in masters["specialization"])
        assert any("National Medical Commission" in m["name"] for m in masters["medical_council"])

        # Operator cannot modify master records
        denied = client.post(
            "/api/v1/master-items/",
            {"category": "language", "code": "LANG_XX", "name": "TestLang"},
            content_type="application/json",
        )
        assert denied.status_code == 403

        # Developer can create master records
        client.force_login(dev)
        ok = client.post(
            "/api/v1/master-items/",
            {"category": "language", "code": "LANG_KON", "name": "Konkani"},
            content_type="application/json",
        )
        assert ok.status_code == 201
        assert MasterItem.objects.filter(category="language", name="Konkani").exists()

    def test_cascading_location_apis(self, client):
        _, op = self._make_users()
        client.force_login(op)

        ind = CountryMaster.objects.create(code="IN", iso3="IND", name="India", has_districts=True)
        py = StateMaster.objects.create(country=ind, code="22", full_code="IN.22", name="Puducherry", location_type="Union Territory")
        tn = StateMaster.objects.create(country=ind, code="25", full_code="IN.25", name="Tamil Nadu", location_type="State")
        kkl_d = DistrictMaster.objects.create(country=ind, state=py, code="637", full_code="IN.22.637", name="Karaikal")
        nag_d = DistrictMaster.objects.create(country=ind, state=tn, code="618", full_code="IN.25.618", name="Nagapattinam")
        LocationMaster.objects.create(country=ind, state=py, district=kkl_d, settlement_code="geonames:1267887", name="Karaikal", location_type="City", population=86000)
        LocationMaster.objects.create(country=ind, state=tn, district=nag_d, settlement_code="geonames:1262260", name="Nagapattinam", location_type="City", population=102000)

        c_res = client.get("/api/v1/locations/countries/?search=India")
        assert c_res.status_code == 200 and c_res.json()[0]["code"] == "IN"

        s_res = client.get(f"/api/v1/locations/states/?country_id={ind.id}")
        assert s_res.status_code == 200
        assert {s["name"] for s in s_res.json()} == {"Puducherry", "Tamil Nadu"}

        d_res = client.get(f"/api/v1/locations/districts/?state_id={py.id}")
        assert d_res.status_code == 200 and d_res.json()[0]["name"] == "Karaikal"

        l_res = client.get(f"/api/v1/locations/cities/?district_id={kkl_d.id}&search=Karaikal")
        assert l_res.status_code == 200 and l_res.json()["results"][0]["name"] == "Karaikal"

    def test_five_period_scenario_and_question12_pdf(self, client):
        call_command("seed_phase182_masters")
        dev, _ = self._make_users()
        client.force_login(dev)

        dept = Department.objects.filter(name__icontains="Obstetrics").first() or Department.objects.create(code="OBG", name="Obstetrics and Gynaecology")
        desig_assoc = Designation.objects.filter(title__icontains="Associate Professor").first() or Designation.objects.create(code="ASSOC_PROF", title="Associate Professor")

        emp = Employee.objects.create(
            employee_id="EMP18201",
            salutation="Dr.",
            first_name="Meera",
            last_name="S",
            full_name="Dr. Meera S",
            guardian_name="Sundaram",
            guardian_relationship="Father",
            mother_tongue="Tamil",
            languages_known=[{"name": "Tamil", "read": True, "write": True, "speak": True}, {"name": "English", "read": True, "write": True, "speak": True}],
            profession="Teaching Faculty",
            date_of_birth=date(1990, 5, 14),
            department=dept,
            designation=desig_assoc,
            date_of_joining=date(2025, 6, 8),
            current_position_joining_date=date(2026, 6, 8),
            employment_status="Active",
        )

        periods = [
            ("jr", "Junior Resident", "VMMCH", date(2020, 6, 8), date(2021, 6, 7), False, "PG Residency (MD/MS)"),
            ("sr", "Senior Resident", "VMMCH", date(2021, 6, 8), date(2023, 8, 5), False, ""),
            ("tutor", "Tutor", "GH Hospital", date(2023, 8, 6), date(2025, 6, 7), False, ""),
            ("asst_prof", "Assistant Professor", "VMMCH", date(2025, 6, 8), date(2026, 6, 7), False, ""),
            ("assoc_prof", "Associate Professor", "VMMCH", date(2026, 6, 8), None, True, ""),
        ]
        for rk, dt_title, inst, fd, td, ongoing, pg in periods:
            EmployeeExperiencePeriod.objects.create(
                employee=emp,
                role_key=rk,
                designation_title=dt_title,
                department="Obstetrics and Gynaecology",
                institution=inst,
                from_date=fd,
                to_date=td,
                is_ongoing=ongoing,
                is_teaching=True,
                pg_residency_type=pg,
                verification_status="Pending",
                is_verified_eligible=None,
            )

        as_of = date(2026, 12, 30)
        summary = summarize_employee_experience(emp, as_of=as_of)

        # Exact calendar assertions
        assert summary["designation_wise"]["jr"]["years"] == 1
        assert summary["designation_wise"]["jr"]["months"] == 0
        assert summary["designation_wise"]["jr"]["days"] == 0
        assert summary["designation_wise"]["asst_prof"]["years"] == 1
        assert summary["designation_wise"]["asst_prof"]["months"] == 0
        assert summary["designation_wise"]["professor"]["years"] == 0
        # PG residency is not auto-verified
        assert summary["total_verified_eligible_teaching_experience"]["years"] == 0

        # Leap year check: 2024-02-29 included in Tutor period
        leap = calculate_calendar_duration(date(2024, 2, 29), date(2025, 2, 28), inclusive_end=True)
        assert leap["years"] == 1 and leap["months"] == 0 and leap["days"] == 1

        # Render original faculty_sr_tutor declaration PDF & verify Question 12 text
        pdf_bytes = render_declaration_pdf(
            employee=emp,
            form_id="faculty_sr_tutor",
            academic_year="2026-2027",
            financial_year="2026-27",
            as_of_date=as_of,
            draft_mode=True,
        )
        reader = PdfReader(io.BytesIO(pdf_bytes))
        full_text = "\n".join(page.extract_text() or "" for page in reader.pages)
        assert "Faculty/ SR/ Tutor/ Demonstrator Declaration Form" in full_text
        assert "12. Details of Teaching experience till date:" in full_text
        assert "VMMCH" in full_text
        assert "GH Hospital" in full_text
        assert "08/06/2020" in full_text
        assert "07/06/2021" in full_text
        assert "30/12/2026" in full_text
        assert "NA" in full_text

        # Page 5 registration-pdf endpoint returns original declaration PDF
        pdf_resp = client.post(
            "/api/v1/employees/registration-pdf/",
            {"mode": "declaration", "form_id": "faculty_sr_tutor", "employee_id": emp.id, "as_of_date": "2026-12-30"},
            content_type="application/json",
        )
        assert pdf_resp.status_code == 200
        assert "Faculty_SR_Tutor_Declaration.pdf" in pdf_resp["Content-Disposition"]

    def test_experience_bulk_import_and_deduplication(self, client):
        call_command("seed_phase182_masters")
        dev, _ = self._make_users()
        client.force_login(dev)

        dept = Department.objects.first()
        desig = Designation.objects.first()
        emp = Employee.objects.create(
            employee_id="EMP18202",
            full_name="Dr. Arjun K",
            date_of_birth=date(1988, 3, 10),
            department=dept,
            designation=desig,
            date_of_joining=date(2024, 1, 1),
        )

        # Template download works
        tpl = client.get("/api/v1/employees/experience-import/template/")
        assert tpl.status_code == 200

        wb = Workbook()
        ws = wb.active
        ws.append([
            "Employee ID", "Designation", "Department", "Institution",
            "Country", "State", "District", "City",
            "From Date", "To Date", "Currently Working", "Teaching Classification", "PG Residency", "Certificate Reference",
        ])
        ws.append(["EMP18202", "Tutor", dept.name, "GH Hospital", "India", "Tamil Nadu", "Nagapattinam", "Nagapattinam", "2021-01-01", "2023-12-31", "No", "Teaching", "", "CERT-01"])
        ws.append(["UNKNOWN999", "Tutor", dept.name, "GH Hospital", "India", "Tamil Nadu", "Nagapattinam", "Nagapattinam", "2021-01-01", "2023-12-31", "No", "Teaching", "", "CERT-02"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        upload = SimpleUploadedFile("exp.xlsx", buf.read(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        res1 = client.post("/api/v1/employees/experience-import/", {"file": upload})
        assert res1.status_code == 200
        assert res1.json()["imported"] == 1
        assert res1.json()["error_count"] == 1

        # Re-importing same file skips duplicates
        buf.seek(0)
        upload2 = SimpleUploadedFile("exp.xlsx", buf.read(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        res2 = client.post("/api/v1/employees/experience-import/", {"file": upload2})
        assert res2.status_code == 200
        assert res2.json()["imported"] == 0
        assert res2.json()["skipped_duplicates"] == 1

        # Never auto-approved
        rec = EmployeeExperiencePeriod.objects.get(employee=emp, institution="GH Hospital")
        assert rec.verification_status == "Pending"
        assert rec.is_verified_eligible is None
