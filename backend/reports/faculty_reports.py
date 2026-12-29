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

FACULTY_COLUMN_SCHEMAS: dict[str, list[dict[str, Any]]] = {
    "unit_wise": [
        {"key": "sr_no", "label": UNIT_WISE_HEADERS[0], "width": 8.0, "center": True, "text": False},
        {"key": "designation", "label": UNIT_WISE_HEADERS[1], "width": 21.0, "center": False, "text": False},
        {"key": "name", "label": UNIT_WISE_HEADERS[2], "width": 27.0, "center": False, "text": False},
        {"key": "joining_date", "label": UNIT_WISE_HEADERS[3], "width": 14.0, "center": True, "text": False},
        {"key": "relieved_retired_working", "label": UNIT_WISE_HEADERS[4], "width": 14.0, "center": True, "text": False},
        {"key": "relieving_retirement_date", "label": UNIT_WISE_HEADERS[5], "width": 16.0, "center": True, "text": False},
        {"key": "attendance", "label": UNIT_WISE_HEADERS[6], "width": 21.0, "center": True, "text": False},
        {"key": "phone_no", "label": UNIT_WISE_HEADERS[7], "width": 15.0, "center": True, "text": True},
        {"key": "email", "label": UNIT_WISE_HEADERS[8], "width": 31.0, "center": False, "text": False},
        {"key": "signature", "label": UNIT_WISE_HEADERS[9], "width": 13.0, "center": False, "text": False},
    ],
    "nmc_faculty": [
        {"key": "sl_no", "label": NMC_FACULTY_HEADERS[0], "width": 9.0, "center": True, "text": False},
        {"key": "faculty_name", "label": NMC_FACULTY_HEADERS[1], "width": 28.0, "center": False, "text": False},
        {"key": "aebas_id", "label": NMC_FACULTY_HEADERS[2], "width": 19.0, "center": True, "text": True},
        {"key": "reg_no", "label": NMC_FACULTY_HEADERS[3], "width": 20.0, "center": True, "text": True},
        {"key": "qualification", "label": NMC_FACULTY_HEADERS[4], "width": 21.0, "center": False, "text": False},
        {"key": "department", "label": NMC_FACULTY_HEADERS[5], "width": 20.0, "center": False, "text": False},
        {"key": "designation", "label": NMC_FACULTY_HEADERS[6], "width": 23.0, "center": False, "text": False},
        {"key": "nature_of_employment", "label": NMC_FACULTY_HEADERS[7], "width": 23.0, "center": True, "text": False},
        {"key": "teaching_experience", "label": NMC_FACULTY_HEADERS[8], "width": 17.0, "center": True, "text": False},
    ],
    "annexure_a": [
        {"key": "sr_no", "label": ANNEXURE_A_HEADERS[0], "width": 10.0, "center": True, "text": False},
        {"key": "name", "label": ANNEXURE_A_HEADERS[1], "width": 34.0, "center": False, "text": False},
        {"key": "designation", "label": ANNEXURE_A_HEADERS[2], "width": 23.0, "center": False, "text": False},
        {"key": "aebas_id", "label": ANNEXURE_A_HEADERS[3], "width": 19.0, "center": True, "text": True},
        {"key": "current_pos_joining_date", "label": ANNEXURE_A_HEADERS[4], "width": 18.0, "center": True, "text": False},
        {"key": "present_college_joining_date", "label": ANNEXURE_A_HEADERS[5], "width": 18.0, "center": True, "text": False},
        {"key": "nmc_teq_status", "label": ANNEXURE_A_HEADERS[6], "width": 21.0, "center": True, "text": False},
        {"key": "signature", "label": ANNEXURE_A_HEADERS[7], "width": 23.0, "center": False, "text": False},
    ],
}


def _resolve_visible_columns(
    report_key: str, visible_columns: list[str] | None
) -> tuple[list[int], list[dict[str, Any]]]:
    schema = FACULTY_COLUMN_SCHEMAS[report_key]
    if not visible_columns:
        return list(range(len(schema))), schema
    requested = {str(k).strip() for k in visible_columns if str(k).strip()}
    indices = [idx for idx, col in enumerate(schema) if col["key"] in requested]
    if not indices:
        return list(range(len(schema))), schema
    return indices, [schema[i] for i in indices]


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
    visible_columns: list[str] | None = None,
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
        search = (filters.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(employee_id__icontains=search)
                | Q(full_name__icontains=search)
                | Q(email__icontains=search)
                | Q(contact_number__icontains=search)
                | Q(department__name__icontains=search)
                | Q(unit__unit_name__icontains=search)
                | Q(designation__title__icontains=search)
            )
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

    col_indices, active_schema = _resolve_visible_columns(report_key, visible_columns)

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
            full_cells = [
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
            full_cells = [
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
            full_cells = [
                idx,
                sal_name,
                desig.title if desig else "",
                aebas,
                _fmt_dot_date(pos_join),
                _fmt_dot_date(emp.date_of_joining),
                emp.nmc_teq_status or "Pending Verification",
                "",  # Signature always blank
            ]

        cells = [full_cells[i] for i in col_indices]
        rows.append({
            "employee_pk": emp.id,
            "employee_code": emp.employee_id,
            "department_name": dept.name if dept else "",
            "unit_name": unit.unit_name if unit else "",
            "designation_title": desig.title if desig else "",
            "employment_status": emp.employment_status or "",
            "cells": cells,
            "missing_fields": missing,
        })

    month_name = calendar.month_name[sub_month].upper()
    unit_label = "________"
    if filters.get("unit_name"):
        unit_label = str(filters["unit_name"])
    elif len({r["cells"][0] for r in rows}) >= 0 and filters.get("unit") and enriched:
        u_obj = enriched[0][4]
        if u_obj:
            unit_label = u_obj.unit_name

    if report_key == "unit_wise":
        headings = [
            (cfg.report_heading if cfg and cfg.report_heading else "Unit-wise faculty and Senior Resident details:"),
            f"Unit no: {unit_label}",
        ]
        sheet_name = "Unit-wise"
    elif report_key == "nmc_faculty":
        headings = [
            (cfg.institution_heading if cfg and cfg.institution_heading else "VINAYAKA MISSIONS MEDICAL COLLEGE - KARAIKAL"),
            (cfg.report_heading if cfg and cfg.report_heading else "LIST OF FULLTIME FACULTIES WORKING AS PER NMC"),
            f"MONTH AND YEAR OF SUBMISSION OF DETAILS : {month_name} - {sub_year}",
        ]
        sheet_name = "NMC Faculty"
    else:
        headings = [
            (cfg.report_heading if cfg and cfg.report_heading else "ANNEXURE - A"),
        ]
        sheet_name = "Annexure A"

    headers = [c["label"] for c in active_schema]
    column_keys = [c["key"] for c in active_schema]
    widths = [c["width"] for c in active_schema]
    center_cols = [i for i, c in enumerate(active_schema, start=1) if c["center"]]
    text_cols = [i for i, c in enumerate(active_schema, start=1) if c["text"]]
    all_columns = [
        {"key": c["key"], "label": c["label"].replace("\n", " "), "default_visible": True}
        for c in FACULTY_COLUMN_SCHEMAS[report_key]
    ]

    return {
        "report_key": report_key,
        "sheet_name": sheet_name,
        "headings": headings,
        "headers": headers,
        "column_keys": column_keys,
        "all_columns": all_columns,
        "widths": widths,
        "center_cols": center_cols,
        "text_cols": text_cols,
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
        head_styles = [
            (14, False, "left", 29.0),
            (12, False, "left", 27.0),
        ]
        header_row_h = 105.0
        body_row_h = 31.0
        header_bold = False
        repeat_rows = "1:3"
        blank_count = 13
    elif key == "nmc_faculty":
        head_styles = [
            (17, True, "center", 32.0),
            (21, True, "center", 36.0),
            (17, True, "center", 32.0),
        ]
        header_row_h = 83.0
        body_row_h = 56.0
        header_bold = True
        repeat_rows = "1:4"
        blank_count = 7
    else:  # annexure_a
        head_styles = [
            (14, True, "right", 29.0),
        ]
        header_row_h = 55.0
        body_row_h = 20.0
        header_bold = True
        repeat_rows = "1:2"
        blank_count = 28

    widths = payload.get("widths") or [c["width"] for c in FACULTY_COLUMN_SCHEMAS[key]]
    center_cols = set(payload.get("center_cols") or [])
    text_cols = set(payload.get("text_cols") or [])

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
                f"<div style='text-align:left;font-size:14pt;margin-bottom:4px;'>{html.escape(str(p['headings'][0]))}</div>"
                f"<div style='text-align:left;font-size:12pt;margin-bottom:8px;'>{html.escape(str(p['headings'][1]))}</div>"
            )
        elif key == "nmc_faculty":
            h_html = (
                f"<div style='text-align:center;font-size:15pt;font-weight:bold;'>{html.escape(str(p['headings'][0]))}</div>"
                f"<div style='text-align:center;font-size:18pt;font-weight:bold;'>{html.escape(str(p['headings'][1]))}</div>"
                f"<div style='text-align:center;font-size:14pt;font-weight:bold;margin-bottom:8px;'>{html.escape(str(p['headings'][2]))}</div>"
            )
        else:
            h_html = f"<div style='text-align:right;font-size:14pt;font-weight:bold;margin-bottom:6px;'>{html.escape(str(p['headings'][0]))}</div>"

        widths = p.get("widths") or [15.0] * max(1, len(p["headers"]))
        total_w = sum(widths) or 1.0
        colgroup = "".join(f"<col style='width:{(w / total_w) * 100:.2f}%;'/>" for w in widths)
        center_cols = set(p.get("center_cols") or [1])

        ths = "".join(
            f"<th>{html.escape(str(h)).replace(chr(10), '<br/>')}</th>" for h in p["headers"]
        )
        trs = []
        for r in p["rows"]:
            tds = []
            for idx, val in enumerate(r["cells"], start=1):
                align = "center" if idx in center_cols else "left"
                tds.append(f"<td style='text-align:{align};'>{html.escape(str(val)) if val is not None else ''}</td>")
            trs.append(f"<tr>{''.join(tds)}</tr>")

        pb = "page-break-before: always;" if s_idx > 0 else ""
        sections_html.append(f"""
        <section style="{pb}">
          {h_html}
          <table>
            <colgroup>{colgroup}</colgroup>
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
