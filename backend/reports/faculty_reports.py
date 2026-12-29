import calendar
import html
import io
import re
from datetime import date
from typing import Any

from django.db.models import Q
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, Side
from openpyxl.utils import get_column_letter
from weasyprint import HTML

from core.calculations import calculate_employee_experience
from declarations.encryption import mask_sensitive
from declarations.services import _duration_from_intervals
from employees.models import Employee, EmployeeAttendance
from .models import FacultyReportTemplateConfig

THIN_SIDE = Side(border_style="thin", color="000000")
GRID_BORDER = Border(left=THIN_SIDE, right=THIN_SIDE, top=THIN_SIDE, bottom=THIN_SIDE)

UNIT_WISE_HEADERS = [
    "Sr. No.",
    "Designation",
    "Name",
    "Joining date",
    "Relieved/ Retired / working",
    "Relieving Date/ Retirement Date",
    "Attendance in days for the year/part of the year * with percentage of total working days** [days ( %)]",
    "Phone No.",
    "E-mail",
    "Signature",
]

NMC_FACULTY_HEADERS = [
    "SL.NO",
    "FACULTY NAME",
    "AEBAS ATTENDANCE ID",
    "MEDICAL COUNCIL REGISTRATION NUMBER",
    "QUALIFICATION",
    "DEPARTMENT",
    "DESIGNATION",
    "NATURE OF EMPLOYMENT\n(PERMANENT / CONTRACTUAL)",
    "TOTAL TEACHING EXP. (IN YEARS)",
]

ANNEXURE_A_HEADERS = [
    "Sr.No.",
    "Name",
    "Designation",
    "AEBAS ID",
    "Date of Joining in current Position",
    "Date of Joining in present college",
    "Fulfilling criteria as per NMC TEQ",
    "Signature",
]


def _safe_excel_text(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def _fmt_dot_date(d: date | None) -> str:
    if not d:
        return ""
    return d.strftime("%d.%m.%Y")


def _format_salutation_name(emp: Employee) -> str:
    name = (emp.full_name or "").strip()
    sal = (emp.salutation or "").strip()
    if sal:
        # Prevent duplicate Dr. or salutation
        if re.match(rf"^\s*{re.escape(sal)}\s+", name, flags=re.IGNORECASE):
            return name
        return f"{sal} {name}".strip()
    return name


def _historical_role_on_date(emp: Employee, as_of: date):
    """Resolve designation, department, unit, and position joining date effective on as_of."""
    promos = list(emp.promotion_history.all())  # ordered -effective_date, -id
    for p in promos:
        if p.effective_date <= as_of and (p.end_date is None or p.end_date >= as_of):
            return (
                p.new_designation,
                p.new_department,
                p.new_unit,
                p.effective_date,
            )
    return (
        emp.designation,
        emp.department,
        emp.unit,
        emp.current_position_joining_date or emp.date_of_joining,
    )


def _employment_status_label(emp: Employee, as_of: date) -> tuple[str, date | None]:
    end_d = emp.relieving_date or emp.retirement_date or emp.employment_end_date
    if emp.retirement_date and emp.retirement_date <= as_of:
        return "Retired", emp.retirement_date
    if emp.employment_status == Employee.EmploymentStatus.RETIRED:
        return "Retired", end_d
    if emp.relieving_date and emp.relieving_date <= as_of:
        return "Relieved", emp.relieving_date
    if emp.employment_status in (Employee.EmploymentStatus.RESIGNED, Employee.EmploymentStatus.INACTIVE, Employee.EmploymentStatus.ARCHIVED):
        if end_d and end_d <= as_of:
            return "Relieved", end_d
        if not end_d:
            return "Relieved", None
    return "Working", None


def _teaching_years_for_nmc(emp: Employee, as_of: date) -> tuple[str, bool]:
    """
    Calculate completed calendar years of verified teaching experience (non-overlapping union).
    Returns (display_text, is_confirmed_zero).
    """
    teaching_ivs: list[tuple[date, date]] = []
    for p in emp.experience_periods.all():
        end_d = as_of if p.is_ongoing else p.to_date
        if p.from_date and end_d and end_d >= p.from_date:
            if p.role_key in ("jr", "jr1", "jr2", "jr3", "sr", "tutor", "asst_prof", "assoc_prof", "professor"):
                teaching_ivs.append((p.from_date, min(end_d, as_of)))

    if emp.is_teaching or emp.employee_category == "Teaching":
        if emp.date_of_joining and emp.date_of_joining <= as_of:
            _, end_d = _employment_status_label(emp, as_of)
            vmch_end = min(as_of, end_d) if end_d else as_of
            if vmch_end >= emp.date_of_joining:
                teaching_ivs.append((emp.date_of_joining, vmch_end))

    if not teaching_ivs:
        if emp.date_of_joining and not (emp.is_teaching or emp.employee_category == "Teaching"):
            return "NIL", True
        return "", False

    years, _ = _duration_from_intervals(teaching_ivs)
    if years == 0:
        return "NIL", True
    if years == 1:
        return "1 YEAR", False
    return f"{years} YEARS", False


def _attendance_for_period(emp: Employee, year: int, month: int | None) -> str:
    recs = list(emp.attendance_records.all())
    if not recs:
        return ""
    match = None
    if month:
        for r in recs:
            if r.year == year and r.month == month:
                match = r
                break
    if not match:
        for r in recs:
            if r.year == year and r.month is None:
                match = r
                break
    if not match:
        for r in recs:
            if r.year == year:
                match = r
                break
    if not match or not match.eligible_working_days:
        return ""
    return match.display_summary


def _qualification_summary(emp: Employee) -> str:
    quals = [q for q in emp.qualifications.all()]
    if quals:
        labels = []
        deg_map = {"mbbs": "MBBS", "md_ms": "MD/MS", "dm_mch": "DM/MCh", "phd": "Ph.D."}
        for q in quals:
            d_label = deg_map.get(q.degree_type, q.degree_type.upper())
            if q.degree_type == "md_ms" and q.subject:
                d_label = f"MD/MS ({q.subject})" if "ms" not in q.subject.lower() else q.subject
            labels.append(d_label)
        return ", ".join(labels)
    return (emp.qualification or "").strip()


def _reg_no_summary(emp: Employee) -> str:
    if (emp.medical_council_reg_no or "").strip():
        return emp.medical_council_reg_no.strip()
    for q in emp.qualifications.all():
        if (q.reg_no or "").strip():
            return q.reg_no.strip()
    return ""


def _aebas_value(emp: Employee, include_sensitive: bool) -> str:
    prof = getattr(emp, "declaration_profile", None)
    raw = (prof.aebas_id if prof else "") or ""
    if not raw:
        return ""
    return raw if include_sensitive else mask_sensitive(raw, 4)


def _completeness_for_report(emp: Employee, report_key: str, aebas: str, reg_no: str, att_str: str) -> list[str]:
    missing = []
    if not (emp.full_name or "").strip():
        missing.append("Employee Name")
    if not emp.date_of_joining:
        missing.append("Joining Date")
    if report_key == "unit_wise":
        if not (emp.contact_number or "").strip():
            missing.append("Phone No.")
        if not (emp.email or "").strip():
            missing.append("E-mail")
        if not att_str:
            missing.append("Attendance Record")
    elif report_key == "nmc_faculty":
        if not aebas:
            missing.append("AEBAS ID")
        if not reg_no:
            missing.append("Medical Council Reg No.")
        if not _qualification_summary(emp):
            missing.append("Qualification")
        if not (emp.nature_of_employment or emp.employment_type):
            missing.append("Nature of Employment")
    elif report_key == "annexure_a":
        if not aebas:
            missing.append("AEBAS ID")
        if not emp.current_position_joining_date:
            missing.append("Current Position Joining Date")
        if emp.nmc_teq_status in ("", "Pending Verification"):
            missing.append("NMC TEQ Verification")
    return missing


def normalize_faculty_report(
    report_key: str,
    filters: dict[str, Any] | None = None,
    selected_ids: list[int] | None = None,
    include_sensitive: bool = False,
) -> dict[str, Any]:
    filters = filters or {}
    FacultyReportTemplateConfig.ensure_defaults()
    cfg = FacultyReportTemplateConfig.objects.filter(report_key=report_key).first()

    as_of_raw = (filters.get("as_of_date") or "").strip()
    as_of = date.fromisoformat(as_of_raw) if as_of_raw else date.today()
    sub_year = int(filters.get("year") or as_of.year)
    sub_month = int(filters["month"]) if str(filters.get("month") or "").isdigit() else as_of.month

    qs = (
        Employee.objects.filter(is_archived=False, report_eligible=True)
        .select_related("department", "unit", "designation", "declaration_profile")
        .prefetch_related("qualifications", "experience_periods", "promotion_history", "attendance_records")
    )

    if selected_ids:
        qs = qs.filter(id__in=[int(x) for x in selected_ids])
    else:
        if filters.get("department"):
            qs = qs.filter(department_id=int(filters["department"]))
        if filters.get("unit"):
            qs = qs.filter(unit_id=int(filters["unit"]))
        if filters.get("designation"):
            qs = qs.filter(designation_id=int(filters["designation"]))
        if filters.get("employee_category"):
            qs = qs.filter(employee_category__iexact=str(filters["employee_category"]).strip())
        if filters.get("employment_status"):
            qs = qs.filter(employment_status=filters["employment_status"])
        if filters.get("employment_type"):
            qs = qs.filter(
                Q(employment_type__iexact=filters["employment_type"])
                | Q(nature_of_employment__iexact=filters["employment_type"])
            )
        if filters.get("nmc_teq_status"):
            qs = qs.filter(nmc_teq_status=filters["nmc_teq_status"])
        if filters.get("date_from"):
            df = date.fromisoformat(filters["date_from"])
            qs = qs.filter(Q(relieving_date__isnull=True) | Q(relieving_date__gte=df))
        if filters.get("date_to"):
            dt = date.fromisoformat(filters["date_to"])
            qs = qs.filter(date_of_joining__lte=dt)
        if report_key == "nmc_faculty":
            qs = qs.filter(Q(full_part_time__icontains="full") | Q(full_part_time=""))
            qs = qs.filter(Q(is_teaching=True) | Q(employee_category="Teaching"))

    # Resolve historical roles & sort by Dept order -> Unit order -> Designation priority -> Pos joining -> Name -> Emp ID
    enriched = []
    for emp in qs:
        desig, dept, unit, pos_join = _historical_role_on_date(emp, as_of)
        status_label, end_d = _employment_status_label(emp, as_of)
        enriched.append((
            (
                dept.display_order if dept else 999,
                dept.name if dept else "",
                unit.display_order if unit else 999,
                unit.unit_name if unit else "",
                desig.priority if desig else 999,
                desig.display_order if desig else 999,
                pos_join or date.max,
                (emp.full_name or "").lower(),
                emp.employee_id,
            ),
            emp, desig, dept, unit, pos_join, status_label, end_d,
        ))
    enriched.sort(key=lambda t: t[0])

    rows = []
    incomplete_employees = []
    for idx, (_, emp, desig, dept, unit, pos_join, status_label, end_d) in enumerate(enriched, start=1):
        sal_name = _format_salutation_name(emp)
        aebas = _aebas_value(emp, include_sensitive)
        reg_no = _reg_no_summary(emp)
        att_str = _attendance_for_period(emp, sub_year, int(filters["month"]) if str(filters.get("month") or "").isdigit() else None)
        teach_exp, _ = _teaching_years_for_nmc(emp, as_of)
        qual_str = _qualification_summary(emp)
        nature = (emp.nature_of_employment or emp.employment_type or "").upper()
        missing = _completeness_for_report(emp, report_key, aebas, reg_no, att_str)
        if missing:
            incomplete_employees.append({
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "full_name": emp.full_name,
                "missing_count": len(missing),
                "missing_fields": missing,
            })

        if report_key == "unit_wise":
            cells = [
                idx,
                desig.title if desig else "",
                sal_name,
                _fmt_dot_date(emp.date_of_joining),
                status_label,
                _fmt_dot_date(end_d) if end_d else "",
                att_str,
                emp.contact_number or "",
                emp.email or "",
                "",  # Signature always blank
            ]
        elif report_key == "nmc_faculty":
            cells = [
                idx,
                sal_name.upper(),
                aebas,
                reg_no,
                qual_str,
                (dept.name if dept else "").upper(),
                (desig.title if desig else "").upper(),
                nature,
                teach_exp,
            ]
        else:  # annexure_a
            cells = [
                idx,
                sal_name,
                desig.title if desig else "",
                aebas,
                _fmt_dot_date(pos_join),
                _fmt_dot_date(emp.date_of_joining),
                emp.nmc_teq_status or "Pending Verification",
                "",  # Signature always blank
            ]

        rows.append({
            "employee_pk": emp.id,
            "employee_code": emp.employee_id,
            "cells": cells,
            "missing_fields": missing,
        })

    month_name = calendar.month_name[sub_month].upper()
    unit_label = "________"
    if filters.get("unit_name"):
        unit_label = str(filters["unit_name"])
    elif len({r["cells"][1] for r in rows}) >= 0 and filters.get("unit") and enriched:
        u_obj = enriched[0][4]
        if u_obj:
            unit_label = u_obj.unit_name

    if report_key == "unit_wise":
        headings = [
            (cfg.report_heading if cfg and cfg.report_heading else "Unit-wise faculty and Senior Resident details:"),
            f"Unit no: {unit_label}",
        ]
        headers = UNIT_WISE_HEADERS
        sheet_name = "Unit-wise"
    elif report_key == "nmc_faculty":
        headings = [
            (cfg.institution_heading if cfg and cfg.institution_heading else "VINAYAKA MISSIONS MEDICAL COLLEGE - KARAIKAL"),
            (cfg.report_heading if cfg and cfg.report_heading else "LIST OF FULLTIME FACULTIES WORKING AS PER NMC"),
            f"MONTH AND YEAR OF SUBMISSION OF DETAILS : {month_name} - {sub_year}",
        ]
        headers = NMC_FACULTY_HEADERS
        sheet_name = "NMC Faculty"
    else:
        headings = [
            (cfg.report_heading if cfg and cfg.report_heading else "ANNEXURE - A"),
        ]
        headers = ANNEXURE_A_HEADERS
        sheet_name = "Annexure A"

    return {
        "report_key": report_key,
        "sheet_name": sheet_name,
        "headings": headings,
        "headers": headers,
        "rows": rows,
        "total_employees": len(rows),
        "incomplete_count": len(incomplete_employees),
        "incomplete_employees": incomplete_employees,
        "as_of_date": as_of.isoformat(),
        "month_name": month_name,
        "year": sub_year,
        "unit_label": unit_label,
    }


def _populate_sheet(ws, payload: dict[str, Any], blank: bool = False):
    key = payload["report_key"]
    headings = payload["headings"]
    headers = payload["headers"]
    ncols = len(headers)
    end_col = get_column_letter(ncols)

    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_margins.left = 0.39
    ws.page_margins.right = 0.39
    ws.page_margins.top = 0.39
    ws.page_margins.bottom = 0.39
    ws.print_options.horizontalCentered = True
    ws.views.sheetView[0].showGridLines = True

    if key == "unit_wise":
        widths = [8.0, 21.0, 27.0, 14.0, 14.0, 16.0, 21.0, 15.0, 31.0, 13.0]
        head_styles = [
            (14, False, "left", 29.0),
            (12, False, "left", 27.0),
        ]
        header_row_h = 105.0
        body_row_h = 31.0
        header_bold = False
        text_cols = {8}  # Phone No.
        center_cols = {1, 4, 5, 6, 7, 8}
        repeat_rows = "1:3"
        blank_count = 13
    elif key == "nmc_faculty":
        widths = [9.0, 28.0, 19.0, 20.0, 21.0, 20.0, 23.0, 23.0, 17.0]
        head_styles = [
            (17, True, "center", 32.0),
            (21, True, "center", 36.0),
            (17, True, "center", 32.0),
        ]
        header_row_h = 83.0
        body_row_h = 56.0
        header_bold = True
        text_cols = {3, 4}  # AEBAS ID, Reg No
        center_cols = {1, 3, 4, 8, 9}
        repeat_rows = "1:4"
        blank_count = 7
    else:  # annexure_a
        widths = [10.0, 34.0, 23.0, 19.0, 18.0, 18.0, 21.0, 23.0]
        head_styles = [
            (14, True, "right", 29.0),
        ]
        header_row_h = 55.0
        body_row_h = 20.0
        header_bold = True
        text_cols = {4}  # AEBAS ID
        center_cols = {1, 4, 5, 6, 7}
        repeat_rows = "1:2"
        blank_count = 28

    for c_idx, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(c_idx)].width = w

    row_num = 1
    for h_idx, h_text in enumerate(headings):
        f_size, is_b, h_align, r_h = head_styles[h_idx]
        ws.merge_cells(f"A{row_num}:{end_col}{row_num}")
        c = ws.cell(row_num, 1, _safe_excel_text(h_text))
        c.font = Font(name="Times New Roman", size=f_size, bold=is_b)
        c.alignment = Alignment(horizontal=h_align, vertical="center")
        ws.row_dimensions[row_num].height = r_h
        row_num += 1

    # Table Header Row
    ws.row_dimensions[row_num].height = header_row_h
    for c_idx, h_label in enumerate(headers, start=1):
        c = ws.cell(row_num, c_idx, _safe_excel_text(h_label))
        c.font = Font(name="Times New Roman", size=10, bold=header_bold)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = GRID_BORDER
    row_num += 1

    data_rows = payload["rows"] if not blank else [
        {"cells": [i] + [""] * (ncols - 1)} for i in range(1, blank_count + 1)
    ]
    for r_obj in data_rows:
        ws.row_dimensions[row_num].height = body_row_h
        for c_idx, val in enumerate(r_obj["cells"], start=1):
            cell_val = val if isinstance(val, int) else _safe_excel_text(val)
            c = ws.cell(row_num, c_idx, cell_val)
            c.font = Font(name="Times New Roman", size=10, bold=False)
            c.alignment = Alignment(
                horizontal="center" if c_idx in center_cols else "left",
                vertical="center",
                wrap_text=True,
            )
            c.border = GRID_BORDER
            if c_idx in text_cols:
                c.number_format = "@"
        row_num += 1

    ws.print_title_rows = repeat_rows


def build_faculty_excel_workbook(payloads: list[dict[str, Any]], blank: bool = False) -> bytes:
    wb = Workbook()
    first = True
    for p in payloads:
        ws = wb.active if first else wb.create_sheet(p["sheet_name"])
        if first:
            ws.title = p["sheet_name"]
            first = False
        _populate_sheet(ws, p, blank=blank)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def build_faculty_pdf(payloads: list[dict[str, Any]]) -> bytes:
    sections_html = []
    for s_idx, p in enumerate(payloads):
        key = p["report_key"]
        h_html = ""
        if key == "unit_wise":
            h_html = (
                f"<div style='text-align:left;font-size:14pt;margin-bottom:4px;'>{p['headings'][0]}</div>"
                f"<div style='text-align:left;font-size:12pt;margin-bottom:8px;'>{p['headings'][1]}</div>"
            )
        elif key == "nmc_faculty":
            h_html = (
                f"<div style='text-align:center;font-size:15pt;font-weight:bold;'>{p['headings'][0]}</div>"
                f"<div style='text-align:center;font-size:18pt;font-weight:bold;'>{p['headings'][1]}</div>"
                f"<div style='text-align:center;font-size:14pt;font-weight:bold;margin-bottom:8px;'>{p['headings'][2]}</div>"
            )
        else:
            h_html = f"<div style='text-align:right;font-size:14pt;font-weight:bold;margin-bottom:6px;'>{p['headings'][0]}</div>"

        ths = "".join(
            f"<th>{str(h).replace(chr(10), '<br/>')}</th>" for h in p["headers"]
        )
        trs = []
        for r in p["rows"]:
            tds = []
            for idx, val in enumerate(r["cells"], start=1):
                align = "center" if idx == 1 else "left"
                if key == "unit_wise" and idx in (1, 4, 5, 6, 7, 8):
                    align = "center"
                elif key == "nmc_faculty" and idx in (1, 3, 4, 8, 9):
                    align = "center"
                elif key == "annexure_a" and idx in (1, 4, 5, 6, 7):
                    align = "center"
                tds.append(f"<td style='text-align:{align};'>{html.escape(str(val)) if val is not None else ''}</td>")
            trs.append(f"<tr>{''.join(tds)}</tr>")

        pb = "page-break-before: always;" if s_idx > 0 else ""
        sections_html.append(f"""
        <section style="{pb}">
          {h_html}
          <table>
            <thead><tr>{ths}</tr></thead>
            <tbody>{''.join(trs)}</tbody>
          </table>
        </section>
        """)

    html_str = f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  @page {{
    size: A4 landscape;
    margin: 10mm;
  }}
  body {{
    font-family: "Times New Roman", "Liberation Serif", serif;
    font-size: 9.5pt;
    color: #000000;
    background: #ffffff;
    margin: 0;
  }}
  table {{
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }}
  thead {{
    display: table-header-group;
  }}
  tr {{
    page-break-inside: avoid;
  }}
  th, td {{
    border: 1px solid #000000;
    padding: 4px 5px;
    vertical-align: middle;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }}
  th {{
    text-align: center;
    font-weight: bold;
    background: #ffffff;
  }}
</style>
</head>
<body>
  {''.join(sections_html)}
</body>
</html>"""
    return HTML(string=html_str).write_pdf()
