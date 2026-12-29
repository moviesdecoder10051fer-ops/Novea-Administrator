import io
from datetime import date

import openpyxl
import pytest
from pypdf import PdfReader
from rest_framework.test import APIClient

from accounts.models import User
from core.models import Department, DepartmentUnit, Designation
from declarations.models import EmployeeDeclarationProfile, EmployeeExperiencePeriod, EmployeeQualification
from employees.models import Employee, EmployeeAttendance, EmployeePromotionHistory
from reports.models import ReportGenerationHistory


@pytest.fixture
def rep_env(db):
    dept, _ = Department.objects.get_or_create(
        code="TGMED", defaults={"name": "TEST General Medicine", "display_order": 1}
    )
    unit1, _ = DepartmentUnit.objects.get_or_create(
        unit_code="TGM-U1", defaults={"unit_name": "Unit I", "department": dept, "display_order": 1}
    )
    unit2, _ = DepartmentUnit.objects.get_or_create(
        unit_code="TGM-U2", defaults={"unit_name": "Unit II", "department": dept, "display_order": 2}
    )
    prof_desig, _ = Designation.objects.get_or_create(
        code="TPROF", defaults={"title": "Professor", "priority": 2, "display_order": 2}
    )
    asst_desig, _ = Designation.objects.get_or_create(
        code="TAP", defaults={"title": "Assistant Professor", "priority": 4, "display_order": 4}
    )

    admin = User.objects.create_user(
        username="rpt_admin", email="rpt_admin@example.invalid", full_name="Report Admin",
        role=User.Role.ADMINISTRATOR, password="TestPassword@123",
    )
    unauth_op = User.objects.create_user(
        username="rpt_unauth", email="rpt_unauth@example.invalid", full_name="Unauth Op",
        role=User.Role.DATA_ENTRY_OPERATOR, password="TestPassword@123",
    )
    view_only_op = User.objects.create_user(
        username="rpt_view_op", email="rpt_view@example.invalid", full_name="View Op",
        role=User.Role.DATA_ENTRY_OPERATOR, password="TestPassword@123",
        can_view_faculty_reports=True, can_view_report_sensitive_ids=False,
    )

    emp1 = Employee.objects.create(
        employee_id="00101",
        salutation="Dr.",
        full_name="Dr. Martin Senior (TEST)",
        date_of_birth=date(1975, 4, 10),
        contact_number="0987654321",
        email="martin.sr.test@example.invalid",
        department=dept,
        unit=unit1,
        designation=prof_desig,
        employee_category="Teaching",
        nature_of_employment="Permanent",
        full_part_time="Full-Time",
        is_teaching=True,
        date_of_joining=date(2018, 6, 10),
        current_position_joining_date=date(2025, 4, 1),
        medical_council_reg_no="0045678",
        nmc_teq_status="Yes",
    )
    p1 = EmployeeDeclarationProfile.objects.create(employee=emp1)
    p1.aebas_id = "09024007"
    p1.save()
    EmployeeQualification.objects.create(employee=emp1, degree_type="mbbs", subject="Medicine", year=2000)
    EmployeeQualification.objects.create(employee=emp1, degree_type="md_ms", subject="General Medicine", year=2005)
    # Overlapping previous experience (2010-01-01..2015-01-01 and 2013-01-01..2016-01-01 -> 6 yrs, not 8)
    EmployeeExperiencePeriod.objects.create(
        employee=emp1, role_key="asst_prof", department="Medicine", institution="Prev A",
        from_date=date(2010, 1, 1), to_date=date(2015, 1, 1),
    )
    EmployeeExperiencePeriod.objects.create(
        employee=emp1, role_key="assoc_prof", department="Medicine", institution="Prev B",
        from_date=date(2013, 1, 1), to_date=date(2016, 1, 1),
    )
    EmployeeAttendance.objects.create(
        employee=emp1, department=dept, unit=unit1, year=2026, month=None,
        eligible_working_days=240, present_days=228, approved_leave_days=8, absent_days=4,
    )

    emp2 = Employee.objects.create(
        employee_id="00102",
        salutation="",
        full_name="=CMD|'/C calc'!A0",  # Formula injection test
        date_of_birth=date(1988, 9, 15),
        contact_number="0912345678",
        email="relieved.test@example.invalid",
        department=dept,
        unit=unit2,
        designation=asst_desig,
        employee_category="Teaching",
        nature_of_employment="Contractual",
        full_part_time="Full-Time",
        is_teaching=True,
        date_of_joining=date(2022, 1, 1),
        relieving_date=date(2026, 6, 30),
        employment_status=Employee.EmploymentStatus.RESIGNED,
        nmc_teq_status="Pending Verification",
    )
    p2 = EmployeeDeclarationProfile.objects.create(employee=emp2)
    p2.aebas_id = "00112233"
    p2.save()

    return {
        "dept": dept, "unit1": unit1, "unit2": unit2,
        "prof_desig": prof_desig, "asst_desig": asst_desig,
        "admin": admin, "unauth_op": unauth_op, "view_only_op": view_only_op,
        "emp1": emp1, "emp2": emp2,
    }


@pytest.mark.django_db
def test_faculty_reports_rbac_and_sensitive_masking(rep_env):
    client = APIClient()
    # Unauthorized operator denied
    client.force_authenticate(user=rep_env["unauth_op"])
    assert client.post("/api/v1/reports/faculty/preview/", {"report_key": "unit_wise"}, format="json").status_code == 403
    assert client.post("/api/v1/reports/faculty/export/", {"report_key": "unit_wise"}, format="json").status_code == 403

    # View-only operator can preview with masked AEBAS ID, cannot export
    client.force_authenticate(user=rep_env["view_only_op"])
    pv = client.post(
        "/api/v1/reports/faculty/preview/",
        {"report_key": "nmc_faculty", "selected_ids": [rep_env["emp1"].id]},
        format="json",
    )
    assert pv.status_code == 200
    assert pv.data["sensitive_included"] is False
    aebas_cell = pv.data["sheets"][0]["rows"][0]["cells"][2]
    assert aebas_cell != "09024007" and "4007" in aebas_cell
    assert client.post("/api/v1/reports/faculty/export/", {"report_key": "nmc_faculty"}, format="json").status_code == 403


@pytest.mark.django_db
def test_unit_wise_nmc_annexure_a_excel_and_pdf_fidelity(rep_env):
    client = APIClient()
    client.force_authenticate(user=rep_env["admin"])

    # 1. Combined 3-sheet Excel export
    res = client.post(
        "/api/v1/reports/faculty/export/?file_format=xlsx",
        {
            "report_key": "all_three",
            "filters": {"department": rep_env["dept"].id, "month": 11, "year": 2026, "as_of_date": "2026-12-28"},
            "selected_ids": [rep_env["emp1"].id, rep_env["emp2"].id],
        },
        format="json",
    )
    assert res.status_code == 200
    assert "no-store" in res["Cache-Control"]
    assert "VMCH_All_Faculty_Reports_November_2026.xlsx" in res["Content-Disposition"]

    wb = openpyxl.load_workbook(io.BytesIO(res.content))
    assert wb.sheetnames == ["Unit-wise", "NMC Faculty", "Annexure A"]

    # Check Unit-wise exact heading, columns, leading zeros, attendance, relieved status, blank signature, formula protection
    ws1 = wb["Unit-wise"]
    assert ws1["A1"].value == "Unit-wise faculty and Senior Resident details:"
    assert str(ws1["A2"].value).startswith("Unit no:")
    assert [ws1.cell(3, c).value for c in range(1, 11)] == [
        "Sr. No.", "Designation", "Name", "Joining date",
        "Relieved/ Retired / working", "Relieving Date/ Retirement Date",
        "Attendance in days for the year/part of the year * with percentage of total working days** [days ( %)]",
        "Phone No.", "E-mail", "Signature",
    ]
    assert ws1.cell(4, 2).value == "Professor"
    assert ws1.cell(4, 3).value == "Dr. Martin Senior (TEST)"  # No duplicate Dr.
    assert ws1.cell(4, 4).value == "10.06.2018"
    assert ws1.cell(4, 5).value == "Working"
    assert ws1.cell(4, 7).value == "228 (95%)"
    assert ws1.cell(4, 8).value == "0987654321"
    assert ws1.cell(4, 10).value in (None, "")  # Blank signature
    assert str(ws1.cell(5, 3).value).startswith("'=CMD")  # Formula injection protected
    assert ws1.cell(5, 5).value == "Relieved"
    assert ws1.cell(5, 6).value == "30.06.2026"
    assert ws1.page_setup.orientation == ws1.ORIENTATION_LANDSCAPE

    # Check NMC Faculty exact headings, dynamic month/year, AEBAS leading zero, non-overlapping teaching years
    ws2 = wb["NMC Faculty"]
    assert ws2["A1"].value == "VINAYAKA MISSIONS MEDICAL COLLEGE - KARAIKAL"
    assert ws2["A2"].value == "LIST OF FULLTIME FACULTIES WORKING AS PER NMC"
    assert ws2["A3"].value == "MONTH AND YEAR OF SUBMISSION OF DETAILS : NOVEMBER - 2026"
    assert ws2.cell(5, 3).value == "09024007"
    assert ws2.cell(5, 4).value == "0045678"
    assert ws2.cell(5, 9).value == "14 YEARS"  # 6 yrs prev (non-overlapping) + 8 yrs VMCH (2018-06..2026-12)

    # Check Annexure A exact heading & separate joining dates
    ws3 = wb["Annexure A"]
    assert ws3["A1"].value == "ANNEXURE - A"
    assert ws3.cell(3, 4).value == "09024007"
    assert ws3.cell(3, 5).value == "01.04.2025"  # Current position joining
    assert ws3.cell(3, 6).value == "10.06.2018"  # Original college joining
    assert ws3.cell(3, 7).value == "Yes"
    assert ws3.cell(4, 7).value == "Pending Verification"
    assert ws3.cell(3, 8).value in (None, "")

    # 2. PDF export (A4 Landscape)
    pdf_res = client.post(
        "/api/v1/reports/faculty/export/?file_format=pdf",
        {"report_key": "all_three", "selected_ids": [rep_env["emp1"].id]},
        format="json",
    )
    assert pdf_res.status_code == 200
    assert pdf_res.content.startswith(b"%PDF-")
    assert len(PdfReader(io.BytesIO(pdf_res.content)).pages) >= 3

    # 3. Blank template download
    blank_res = client.get("/api/v1/reports/faculty/blank-template/?report_key=all_three")
    assert blank_res.status_code == 200
    assert "VMCH_Blank_Report_Templates.xlsx" in blank_res["Content-Disposition"]

    # 4. Report History recorded
    assert ReportGenerationHistory.objects.count() >= 2


@pytest.mark.django_db
def test_promotion_history_and_historical_reporting_date(rep_env):
    client = APIClient()
    client.force_authenticate(user=rep_env["admin"])
    emp = rep_env["emp1"]

    # Record historical promotion: Associate Prof (2022-06-01..2025-04-01) -> Professor (2025-04-01..None)
    EmployeePromotionHistory.objects.create(
        employee=emp,
        previous_designation=rep_env["asst_desig"],
        new_designation=rep_env["asst_desig"],
        previous_department=rep_env["dept"],
        new_department=rep_env["dept"],
        effective_date=date(2022, 6, 1),
        end_date=date(2025, 3, 31),
    )
    EmployeePromotionHistory.objects.create(
        employee=emp,
        previous_designation=rep_env["asst_desig"],
        new_designation=rep_env["prof_desig"],
        previous_department=rep_env["dept"],
        new_department=rep_env["dept"],
        effective_date=date(2025, 4, 1),
        end_date=None,
    )

    # Historical report as of 2023-01-15 must show Assistant Professor, not Professor
    hist = client.post(
        "/api/v1/reports/faculty/preview/",
        {
            "report_key": "annexure_a",
            "filters": {"as_of_date": "2023-01-15"},
            "selected_ids": [emp.id],
        },
        format="json",
    )
    assert hist.status_code == 200
    assert hist.data["sheets"][0]["rows"][0]["cells"][2] == "Assistant Professor"
